// Lesson 01 · When does a packet arrive?
//
// One program, four experiments. The clock is virtual, so every run prints the
// same lines:
//
//	go run .                          # E1: A sends "hello" to B, and B echoes it back
//	go run . -prop 3ms                # the same echo over a slower link
//	go run . -mode stranger           # A tries to send to C, which is not its neighbour
//	go run . -mode contention         # m1 and m2 go A→B, m3 goes B→A, all at 0 ms
//	go run . -mode contention -bw 0   # … over a link with unlimited bandwidth
//	go run . -mode burst -n 10        # ten packets leave A at once
//
// Add -json to burst for machine-readable output. The page's chart is drawn
// from it.
package main

import (
	"cmp"
	"container/heap"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

func main() {
	mode := flag.String("mode", "echo", "echo, stranger, contention or burst")
	prop := flag.Duration("prop", 0, "propagation delay (default 1ms for echo and stranger, 2ms for contention and burst)")
	bw := flag.Int64("bw", -1, "bandwidth in bytes per second, 0 for unlimited (default unlimited for echo, 1000000 otherwise)")
	size := flag.Int64("size", 1000, "contention and burst: bytes in every packet")
	n := flag.Int("n", 10, "burst: how many packets leave A at once")
	asJSON := flag.Bool("json", false, "burst: print JSON")
	flag.Parse()

	or := func(d, fallback time.Duration) time.Duration { return cmp.Or(d, fallback) }
	bandwidth := func(fallback int64) int64 {
		if *bw < 0 {
			return fallback
		}
		return *bw
	}
	switch *mode {
	case "echo":
		w := pair(or(*prop, time.Millisecond), bandwidth(0))
		w.request("A", "B", "echo", map[string]string{"text": "hello"})
		w.run()
		w.print()
	case "stranger":
		w := pair(or(*prop, time.Millisecond), bandwidth(0))
		w.add(&Service{Name: "C", Cost: time.Millisecond})
		w.connect(&Link{A: "B", B: "C", Latency: time.Millisecond})
		fmt.Println("links: A–B and B–C")
		w.request("A", "C", "echo", map[string]string{"text": "hello"})
		w.request("A", "B", "echo", map[string]string{"text": "hello"})
		for _, l := range w.lines {
			fmt.Println(l)
		}
	case "contention":
		rows := contention(or(*prop, 2*time.Millisecond), bandwidth(1_000_000), *size)
		fmt.Printf("link A–B · %s · %s propagation · every packet %s B\n\n", rate(bandwidth(1_000_000)), ms(or(*prop, 2*time.Millisecond)), comma(*size))
		printPlan(rows, []string{"A → B", "A → B", "B → A"})
	case "burst":
		p, b := or(*prop, 2*time.Millisecond), bandwidth(1_000_000)
		rows := burst(*n, p, b, *size)
		if *asJSON {
			arrivals := make([]float64, len(rows))
			for i, r := range rows {
				arrivals[i] = float64(r.Arrival) / float64(time.Millisecond)
			}
			printJSON(map[string]any{"bw": b, "prop_ms": float64(p) / float64(time.Millisecond), "size": *size, "arrivals_ms": arrivals})
			return
		}
		fmt.Printf("%d packets leave A at 0 ms · %s · %s propagation · %s B each\n\n", *n, rate(b), ms(p), comma(*size))
		printPlan(rows, nil)
	default:
		fmt.Fprintf(os.Stderr, "unknown -mode %q (want echo, stranger, contention or burst)\n", *mode)
		os.Exit(2)
	}
}

// Message is the envelope one service sends to another. A reply names the
// request it answers in Correlation.
type Message struct {
	ID          string            `json:"id"`
	Kind        string            `json:"kind"` // "request" or "reply"
	Op          string            `json:"op"`
	From        string            `json:"from"`
	To          string            `json:"to"`
	Correlation string            `json:"correlation,omitempty"`
	Payload     map[string]string `json:"payload"`
}

// Direction is one way along a link: a transmitter that puts one packet on
// the wire at a time, in the order the packets were sent.
type Direction struct {
	availableAt time.Duration // when the transmitter has finished its last packet
}

// Link joins two neighbours. Each direction has its own transmitter, and both
// share the same propagation delay and bandwidth.
type Link struct {
	A, B           string
	Latency        time.Duration // propagation: how long a bit takes to cross
	BytesPerSecond int64         // bandwidth; 0 means unlimited
	AB, BA         Direction
}

// direction returns the transmitter that carries packets sent by from.
func (l *Link) direction(from string) *Direction {
	if from == l.A {
		return &l.AB
	}
	return &l.BA
}

// hop is the plan for one packet crossing one link.
type hop struct {
	Sent    time.Duration // when the sender handed the packet over
	Start   time.Duration // when its first byte went onto the wire
	Finish  time.Duration // when its last byte went onto the wire
	Arrival time.Duration // when its last byte reached the other end
}

// transmission is how long bytes take to go onto a wire that carries
// bytesPerSecond, rounded up to a whole nanosecond. 0 means unlimited.
func transmission(bytes, bytesPerSecond int64) time.Duration {
	if bytesPerSecond == 0 {
		return 0
	}
	ns := (bytes*int64(time.Second) + bytesPerSecond - 1) / bytesPerSecond // division that rounds up
	return time.Duration(ns)
}

// reserve books the transmitter for a packet sent at now that needs tx on the
// wire and prop to cross. The transmitter is free again once the last byte is
// on the wire: propagation does not hold it.
func (d *Direction) reserve(now, tx, prop time.Duration) hop {
	start := max(now, d.availableAt)
	finish := start + tx
	d.availableAt = finish
	return hop{Sent: now, Start: start, Finish: finish, Arrival: finish + prop}
}

// Service works on one message at a time, and each message costs it Cost of
// virtual time. Messages that arrive while it is busy wait in arrival order.
type Service struct {
	Name    string
	Cost    time.Duration
	busy    bool
	waiting []Message
}

// The phases order events that share an instant, using the specification's
// numbers: an operation that completes at 3 ms runs before a packet that
// arrives at 3 ms.
const (
	phaseCompletion = 3
	phaseArrival    = 4
)

type event struct {
	at    time.Duration
	phase int
	seq   int    // the order events were scheduled in, to break the last ties
	kind  string // "arrive" or "complete"
	msg   Message
}

// queue is a min-heap of events, ordered by time, then phase, then sequence.
// Book 1, chapter 4, explains how container/heap uses these five methods.
type queue []event

func (q queue) Len() int { return len(q) }
func (q queue) Less(i, j int) bool {
	a, b := q[i], q[j]
	return cmp.Or(cmp.Compare(a.at, b.at), cmp.Compare(a.phase, b.phase), cmp.Compare(a.seq, b.seq)) < 0
}
func (q queue) Swap(i, j int) { q[i], q[j] = q[j], q[i] }
func (q *queue) Push(x any)   { *q = append(*q, x.(event)) }
func (q *queue) Pop() any {
	old := *q
	e := old[len(old)-1]
	*q = old[:len(old)-1]
	return e
}

// World is everything the simulation knows: the virtual clock, the events
// still to come, the services and the links between them.
type World struct {
	now       time.Duration
	events    queue
	seq, ids  int
	services  map[string]*Service
	links     []*Link
	fixedSize int64                    // when positive, every packet is this many bytes
	pending   map[string]time.Duration // request ID → when it was sent
	latencies []time.Duration          // one per settled request
	rejected  int
	lines     []string
}

// pair builds the world of experiment E1: services A and B, each with one
// slot and a 1 ms operation, joined by one link.
func pair(prop time.Duration, bytesPerSecond int64) *World {
	w := &World{services: map[string]*Service{}, pending: map[string]time.Duration{}}
	w.add(&Service{Name: "A", Cost: time.Millisecond})
	w.add(&Service{Name: "B", Cost: time.Millisecond})
	w.connect(&Link{A: "A", B: "B", Latency: prop, BytesPerSecond: bytesPerSecond})
	return w
}

func (w *World) add(s *Service)  { w.services[s.Name] = s }
func (w *World) connect(l *Link) { w.links = append(w.links, l) }

// link finds the link that joins from and to. Only direct neighbours may
// send to each other: being linked to a service that is linked to to is not
// enough.
func (w *World) link(from, to string) (*Link, error) {
	for _, l := range w.links {
		if (l.A == from && l.B == to) || (l.A == to && l.B == from) {
			return l, nil
		}
	}
	return nil, fmt.Errorf("%s is not a neighbour of %s", to, from)
}

// size is the number of bytes m occupies on the wire: its JSON encoding, or a
// fixed size when an experiment sets one to keep the arithmetic round.
func (w *World) size(m Message) int64 {
	if w.fixedSize > 0 {
		return w.fixedSize
	}
	b, err := json.Marshal(m)
	if err != nil {
		panic(err)
	}
	return int64(len(b))
}

// send checks that the destination is a neighbour, gives the message an ID,
// reserves its direction of the link and schedules its arrival. A rejected
// send returns at once: it gets no ID and reserves no time on the link.
func (w *World) send(m Message) (Message, hop, error) {
	l, err := w.link(m.From, m.To)
	if err != nil {
		return m, hop{}, err
	}
	w.ids++
	m.ID = "m" + strconv.Itoa(w.ids)
	bytes := w.size(m)
	h := l.direction(m.From).reserve(w.now, transmission(bytes, l.BytesPerSecond), l.Latency)
	w.schedule(h.Arrival, phaseArrival, "arrive", m)
	w.logf("%s sends %s to %s · %s %s · %d B", m.From, m.ID, m.To, m.Op, m.Kind, bytes)
	return m, h, nil
}

// request sends a new request and remembers when it left, so that the reply
// can settle it later.
func (w *World) request(from, to, op string, payload map[string]string) error {
	m, _, err := w.send(Message{Kind: "request", Op: op, From: from, To: to, Payload: payload})
	if err != nil {
		w.rejected++
		w.logf("%s → %s rejected: %v · nothing reserved", from, to, err)
		return err
	}
	w.pending[m.ID] = w.now
	return nil
}

// schedule adds an event. Virtual time only moves forward, so an event
// before now is a bug in the simulator, not in the simulated system.
func (w *World) schedule(at time.Duration, phase int, kind string, m Message) {
	if at < w.now {
		panic(fmt.Sprintf("%s %s scheduled at %s, before now (%s)", kind, m.ID, ms(at), ms(w.now)))
	}
	w.seq++
	heap.Push(&w.events, event{at: at, phase: phase, seq: w.seq, kind: kind, msg: m})
}

// run takes the events in order until none are left. The clock jumps
// straight to each event's time: nothing sleeps.
func (w *World) run() {
	for w.events.Len() > 0 {
		e := heap.Pop(&w.events).(event)
		w.now = e.at
		switch e.kind {
		case "arrive":
			w.arrive(e.msg)
		case "complete":
			w.complete(e.msg)
		}
	}
}

// arrive hands a delivered message to its destination. If the service is
// busy, the message waits its turn.
func (w *World) arrive(m Message) {
	s := w.services[m.To]
	note := s.Name + " starts work"
	if s.busy {
		note = "waits: " + s.Name + " is busy"
	}
	w.logf("%s arrives at %s · %s", m.ID, m.To, note)
	s.waiting = append(s.waiting, m)
	w.admit(s)
}

// admit starts the oldest waiting message if the service is free. The work
// completes Cost later.
func (w *World) admit(s *Service) {
	if s.busy || len(s.waiting) == 0 {
		return
	}
	m := s.waiting[0]
	s.waiting = s.waiting[1:]
	s.busy = true
	w.schedule(w.now+s.Cost, phaseCompletion, "complete", m)
}

// complete runs when a service finishes working on m. An echo request is
// answered with a reply that carries the same payload. A reply settles the
// request it names, so the call ends only after the caller has done its own
// work on the reply.
func (w *World) complete(m Message) {
	s := w.services[m.To]
	s.busy = false
	switch {
	case m.Kind == "request" && m.Op == "echo":
		w.logf("%s finishes %s", s.Name, m.ID)
		w.send(Message{Kind: "reply", Op: m.Op, From: m.To, To: m.From, Correlation: m.ID, Payload: m.Payload})
	case m.Kind == "reply":
		w.settle(m)
	}
	w.admit(s)
}

// settle ends the call that reply answers and records how long it took.
func (w *World) settle(reply Message) {
	sent, ok := w.pending[reply.Correlation]
	if !ok {
		w.logf("%s finishes %s · no pending request %s", reply.To, reply.ID, reply.Correlation)
		return
	}
	delete(w.pending, reply.Correlation)
	w.latencies = append(w.latencies, w.now-sent)
	w.logf("%s finishes %s · %s settled after %s", reply.To, reply.ID, reply.Correlation, ms(w.now-sent))
}

// contention is the specification's example: m1 and m2 leave A for B at
// 0 ms, and m3 leaves B for A at the same instant.
func contention(prop time.Duration, bytesPerSecond, size int64) []hop {
	w := pair(prop, bytesPerSecond)
	w.fixedSize = size
	var rows []hop
	for _, from := range []string{"A", "A", "B"} {
		to := map[string]string{"A": "B", "B": "A"}[from]
		_, h, err := w.send(Message{Kind: "request", Op: "data", From: from, To: to})
		if err != nil {
			panic(err)
		}
		rows = append(rows, h)
	}
	return rows
}

// burst sends n packets from A to B at 0 ms and returns their plans.
func burst(n int, prop time.Duration, bytesPerSecond, size int64) []hop {
	w := pair(prop, bytesPerSecond)
	w.fixedSize = size
	rows := make([]hop, n)
	for i := range n {
		_, rows[i], _ = w.send(Message{Kind: "request", Op: "data", From: "A", To: "B"})
	}
	return rows
}

func (w *World) logf(format string, args ...any) {
	w.lines = append(w.lines, fmt.Sprintf("%6s  %s", ms(w.now), fmt.Sprintf(format, args...)))
}

func (w *World) print() {
	for _, l := range w.lines {
		fmt.Println(l)
	}
	fmt.Printf("%d settled · %d rejected · %d pending\n", len(w.latencies), w.rejected, len(w.pending))
}

// printPlan prints one row per packet. dirs names each packet's direction;
// nil means every packet goes from A to B.
func printPlan(rows []hop, dirs []string) {
	fmt.Println("packet  direction  sent  starts  finishes  arrives")
	for i, r := range rows {
		dir := "A → B"
		if dirs != nil {
			dir = dirs[i]
		}
		fmt.Printf("%-6s  %-9s  %-4s  %-6s  %-8s  %s\n", "m"+strconv.Itoa(i+1), dir, ms(r.Sent), ms(r.Start), ms(r.Finish), ms(r.Arrival))
	}
}

// ms formats virtual time in milliseconds: 4 ms, 1.5 ms.
func ms(d time.Duration) string {
	return strconv.FormatFloat(float64(d)/float64(time.Millisecond), 'f', -1, 64) + " ms"
}

func rate(bytesPerSecond int64) string {
	if bytesPerSecond == 0 {
		return "unlimited bandwidth"
	}
	return comma(bytesPerSecond) + " B/s"
}

// comma writes n with thousands separators: 1,000,000.
func comma(n int64) string {
	s := strconv.FormatInt(n, 10)
	var b strings.Builder
	for i, c := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			b.WriteByte(',')
		}
		b.WriteRune(c)
	}
	return b.String()
}

func printJSON(v any) {
	b, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	fmt.Println(string(b))
}
