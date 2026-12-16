// Lesson 02 · Which request owns this reply?
//
// A sends two requests at 0 ms: a slow one to B and a fast one to C. Each
// reply names the request it answers, and A uses that name to find the call
// it ends. The clock is virtual, so every run prints the same lines:
//
//	go run .              # C's fast answer comes back first
//	go run . -trace t1    # only the lines of the slow request's journey
//	go run . -drop m1     # the slow request is lost on the way to B
//	go run . -drop m4     # B's answer is lost on the way back
//	go run . -cost 25ms   # B answers after A has given up
//	go run . -cost 17ms   # B's answer is ready at the deadline itself
package main

import (
	"cmp"
	"container/heap"
	"flag"
	"fmt"
	"maps"
	"slices"
	"strconv"
	"strings"
	"time"
)

func main() {
	cost := flag.Duration("cost", 5*time.Millisecond, "how long B works on the slow request")
	timeout := flag.Duration("timeout", 20*time.Millisecond, "how long A waits for each answer")
	drop := flag.String("drop", "", "the ID of a message the network loses, such as m1")
	trace := flag.String("trace", "", "print only the lines of one trace, such as t1")
	flag.Parse()

	w := newWorld(*cost, *timeout)
	if *drop != "" {
		w.drop[*drop] = true
	}
	w.request("A", "B", "slow")
	w.request("A", "C", "fast")
	w.run()
	w.print(*trace)
}

// Message is the envelope one service sends another. Trace names the journey
// it belongs to. A reply names the request it answers in Correlation.
type Message struct {
	ID          string
	Trace       string
	Kind        string // "request" or "reply"
	Op          string
	From, To    string
	Correlation string
}

// The states of a call. A call starts pending and leaves that state once.
const (
	pending   = "pending"
	succeeded = "succeeded"
	timedOut  = "timed out"
)

// Call is the caller's record of one request: who must answer, and by when.
// Its ID is the request's message ID, which is what a reply's Correlation
// names.
type Call struct {
	ID       string
	Trace    string
	Caller   string
	Target   string // the only service whose reply can settle the call
	Sent     time.Duration
	Deadline time.Duration
	Status   string
	Ended    time.Duration // when the call stopped being pending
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
// numbers: at the same time, a deadline expires before work completes, and
// work completes before a packet arrives.
const (
	phaseExpire     = 2
	phaseCompletion = 3
	phaseArrival    = 4
)

type event struct {
	at    time.Duration
	phase int
	seq   int    // the order events were scheduled in, to break the last ties
	kind  string // "arrive", "complete" or "expire"
	msg   Message
}

// queue is a min-heap of events, ordered by time, then phase, then sequence.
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

// World is everything the simulation knows, including every call A has made.
type World struct {
	now      time.Duration
	events   queue
	seq      int
	ids      int // the last message number handed out
	traces   int // the last trace number handed out
	services map[string]*Service
	links    map[string]time.Duration // "A–B" → propagation delay
	timeout  time.Duration
	drop     map[string]bool  // the messages the network will lose
	calls    map[string]*Call // every call, by request ID
	strays   map[string]int   // replies that settled nothing, by kind
	lines    []line
}

type line struct{ trace, text string }

// newWorld builds the lesson's three services. A is linked to B and to C, and
// each link takes 1 ms to cross. Every operation costs 1 ms except B's, which
// costs cost.
func newWorld(cost, timeout time.Duration) *World {
	w := &World{
		services: map[string]*Service{},
		links:    map[string]time.Duration{},
		timeout:  timeout,
		drop:     map[string]bool{},
		calls:    map[string]*Call{},
		strays:   map[string]int{},
	}
	for _, s := range []*Service{{Name: "A", Cost: time.Millisecond}, {Name: "B", Cost: cost}, {Name: "C", Cost: time.Millisecond}} {
		w.services[s.Name] = s
	}
	w.links[linkName("A", "B")] = time.Millisecond
	w.links[linkName("A", "C")] = time.Millisecond
	return w
}

// linkName names the link between two services the same way whichever end
// is asking.
func linkName(a, b string) string {
	if a > b {
		a, b = b, a
	}
	return a + "–" + b
}

// send gives m the next message ID and schedules its arrival one propagation
// delay later. Bandwidth is unlimited, as in the specification's experiments,
// so nothing waits for a transmitter.
func (w *World) send(m Message) Message {
	prop, ok := w.links[linkName(m.From, m.To)]
	if !ok {
		panic(m.To + " is not a neighbour of " + m.From)
	}
	w.ids++
	m.ID = "m" + strconv.Itoa(w.ids)
	w.schedule(w.now+prop, phaseArrival, "arrive", m)
	about := m.Op + " " + m.Kind
	if m.Kind == "reply" {
		about += " for " + m.Correlation
	}
	w.logf(m.Trace, "%s sends %s to %s · %s", m.From, m.ID, m.To, about)
	return m
}

// request starts a journey: a new trace, a request message and a call that
// waits for the answer. The call's timeout is scheduled at once, in the
// expiry phase, so at the deadline it runs before any work that completes at
// the same instant.
func (w *World) request(from, to, op string) *Call {
	w.traces++
	m := w.send(Message{Trace: "t" + strconv.Itoa(w.traces), Kind: "request", Op: op, From: from, To: to})
	c := &Call{ID: m.ID, Trace: m.Trace, Caller: from, Target: to, Sent: w.now, Deadline: w.now + w.timeout, Status: pending}
	w.calls[c.ID] = c
	w.schedule(c.Deadline, phaseExpire, "expire", m)
	return c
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

// run takes the events in order until none are left.
func (w *World) run() {
	for w.events.Len() > 0 {
		e := heap.Pop(&w.events).(event)
		w.now = e.at
		switch e.kind {
		case "arrive":
			w.arrive(e.msg)
		case "complete":
			w.complete(e.msg)
		case "expire":
			w.expire(e.msg.ID)
		}
	}
}

// arrive hands a delivered message to its destination, unless the network
// lost it on the way. A lost message simply never arrives: nobody is told.
func (w *World) arrive(m Message) {
	if w.drop[m.ID] {
		w.logf(m.Trace, "%s is lost on the way to %s", m.ID, m.To)
		return
	}
	s := w.services[m.To]
	note := s.Name + " starts work"
	if s.busy {
		note = "waits: " + s.Name + " is busy"
	}
	w.logf(m.Trace, "%s arrives at %s · %s", m.ID, m.To, note)
	s.waiting = append(s.waiting, m)
	w.admit(s)
}

// admit starts the oldest waiting message if the service is free.
func (w *World) admit(s *Service) {
	if s.busy || len(s.waiting) == 0 {
		return
	}
	m := s.waiting[0]
	s.waiting = s.waiting[1:]
	s.busy = true
	w.schedule(w.now+s.Cost, phaseCompletion, "complete", m)
}

// complete runs when a service finishes working on m. A request is answered
// with a reply on the same trace whose Correlation is the request's ID. A
// reply goes to settle.
func (w *World) complete(m Message) {
	s := w.services[m.To]
	s.busy = false
	if m.Kind == "request" {
		w.logf(m.Trace, "%s finishes %s", s.Name, m.ID)
		w.send(Message{Trace: m.Trace, Kind: "reply", Op: m.Op, From: m.To, To: m.From, Correlation: m.ID})
	} else {
		w.settle(m)
	}
	w.admit(s)
}

// settle runs when the caller has finished working on reply. The reply ends
// the call its Correlation names, but only if that call is still pending and
// the reply comes from the service the call was sent to. Any other reply is a
// stray: recorded, and nothing else.
func (w *World) settle(reply Message) {
	c, ok := w.calls[reply.Correlation]
	switch {
	case !ok || reply.From != c.Target:
		w.stray(reply, "orphan")
	case c.Status == timedOut:
		w.stray(reply, "late")
	case c.Status == succeeded:
		w.stray(reply, "duplicate")
	default:
		c.Status, c.Ended = succeeded, w.now
		w.logf(reply.Trace, "%s finishes %s · %s settled after %s", reply.To, reply.ID, c.ID, ms(c.Ended-c.Sent))
	}
}

// expire runs at a call's deadline. If the call is still pending, the
// timeout ends it. If a reply settled it first, the timer is stale and does
// nothing.
func (w *World) expire(id string) {
	c := w.calls[id]
	if c.Status != pending {
		return
	}
	c.Status, c.Ended = timedOut, w.now
	w.logf(c.Trace, "%s gives up on %s · timed out after %s", c.Caller, c.ID, ms(c.Ended-c.Sent))
}

// stray records a reply that settles nothing. It changes no call and runs no
// callback: a log line and a count are all it leaves.
func (w *World) stray(reply Message, kind string) {
	w.strays[kind]++
	w.logf(reply.Trace, "%s finishes %s · %s reply for %s, recorded, nothing settled", reply.To, reply.ID, kind, reply.Correlation)
}

func (w *World) logf(trace, format string, args ...any) {
	w.lines = append(w.lines, line{trace, fmt.Sprintf("%6s  %s  %s", ms(w.now), trace, fmt.Sprintf(format, args...))})
}

// print writes the log, or one trace's part of it, then how each call ended.
func (w *World) print(trace string) {
	for _, l := range w.lines {
		if trace == "" || l.trace == trace {
			fmt.Println(l.text)
		}
	}
	var ends []string
	for _, id := range slices.Sorted(maps.Keys(w.calls)) {
		if c := w.calls[id]; trace == "" || c.Trace == trace {
			ends = append(ends, c.ID+" "+c.Status+" after "+ms(c.Ended-c.Sent))
		}
	}
	fmt.Println("calls: " + strings.Join(ends, " · "))
	strays := "none"
	if len(w.strays) > 0 {
		var kinds []string
		for _, k := range slices.Sorted(maps.Keys(w.strays)) {
			kinds = append(kinds, fmt.Sprintf("%d %s", w.strays[k], k))
		}
		strays = strings.Join(kinds, " · ")
	}
	fmt.Println("stray replies: " + strays)
}

// ms formats virtual time in milliseconds: 4 ms, 1.5 ms.
func ms(d time.Duration) string {
	return strconv.FormatFloat(float64(d)/float64(time.Millisecond), 'f', -1, 64) + " ms"
}
