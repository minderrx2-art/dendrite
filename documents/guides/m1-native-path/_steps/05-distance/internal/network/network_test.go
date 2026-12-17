package network_test

import (
	"context"
	"errors"
	"fmt"
	"math"
	"slices"
	"testing"
	"time"

	"dendrite/internal/engine"
	"dendrite/internal/model"
	"dendrite/internal/network"
)

const ms = time.Millisecond

// world is a network on a fresh engine, with every hop it planned and a
// log of arrivals: "3 ms m1 arrives at B".
type world struct {
	t    *testing.T
	eng  *engine.Engine
	net  *network.Network
	hops map[string]network.Hop
	log  []string
}

func newWorld(t *testing.T) *world {
	t.Helper()
	e := engine.New(engine.Limits{})
	return &world{t: t, eng: e, net: network.New(e), hops: map[string]network.Hop{}}
}

func (w *world) connect(a, b string, c network.Config) {
	w.t.Helper()
	if err := w.net.Connect(a, b, c); err != nil {
		w.t.Fatal(err)
	}
}

// send makes from send a message of the given size at the instant at.
func (w *world) send(at time.Duration, from, to, label string, bytes int64) {
	w.t.Helper()
	err := w.eng.Schedule(at, engine.PhaseArrive, label+" is sent", func() error {
		h, err := w.net.Send(from, to, bytes, label+" arrives", func() error {
			w.log = append(w.log, model.Format(w.eng.Now())+" "+label+" arrives at "+to)
			return nil
		})
		w.hops[label] = h
		return err
	})
	if err != nil {
		w.t.Fatal(err)
	}
}

func (w *world) run() {
	w.t.Helper()
	err := w.eng.Run(context.Background(), time.Second)
	if errors.Is(err, engine.ErrCausality) {
		w.t.Fatalf("%v\nA message was planned to arrive before it was sent. It goes onto the wire no earlier than the moment it is sent, however long the transmitter has been free.", err)
	}
	if err != nil {
		w.t.Fatal(err)
	}
}

// hop formats a plan as "sent 0 ms, wire 0 ms to 1 ms, arrives 3 ms".
func hop(h network.Hop) string {
	return fmt.Sprintf("sent %s, wire %s to %s, arrives %s",
		model.Format(h.Sent), model.Format(h.Start), model.Format(h.Finish), model.Format(h.Arrive))
}

func TestUnlimitedBandwidthCostsOnlyPropagation(t *testing.T) {
	w := newWorld(t)
	w.connect("A", "B", network.Config{Latency: ms}) // the first message's link
	w.send(0, "A", "B", "m1", 200)
	w.send(2*ms, "B", "A", "m2", 200)
	w.run()
	want := []string{"1 ms m1 arrives at B", "3 ms m2 arrives at A"}
	if !slices.Equal(w.log, want) {
		t.Errorf("The first message's link, 1 ms each way and unlimited bandwidth:\n got %q\nwant %q", w.log, want)
	}
}

func TestOneMessageAtATimeOnTheWire(t *testing.T) {
	w := newWorld(t)
	w.connect("A", "B", network.Config{Latency: 2 * ms, Bandwidth: 1_000_000})
	w.send(0, "A", "B", "m1", 1000) // 1,000 B at 1,000,000 B/s: 1 ms on the wire
	w.send(0, "A", "B", "m2", 1000)
	w.run()
	m1, m2 := w.hops["m1"], w.hops["m2"]
	if got, want := hop(m1), "sent 0 ms, wire 0 ms to 1 ms, arrives 3 ms"; got != want {
		t.Errorf("m1: %s\n want %s\n1,000 B at 1,000,000 B/s take 1 ms to put on the wire; then 2 ms to cross.", got, want)
	}
	switch {
	case m2.Start < m1.Finish:
		t.Errorf("m2 went onto the wire at %s, before m1 had finished at %s. Each direction has one transmitter: it sends one message at a time, in order.",
			model.Format(m2.Start), model.Format(m1.Finish))
	case m1.Arrive > m1.Finish && m2.Start >= m1.Arrive:
		t.Errorf("m2 waited until %s, when m1 arrived. The transmitter is free once m1's last byte is on the wire; propagation does not hold it, so messages cross side by side.",
			model.Format(m2.Start))
	}
	if got, want := hop(m2), "sent 0 ms, wire 1 ms to 2 ms, arrives 4 ms"; got != want {
		t.Errorf("m2: %s\n want %s", got, want)
	}
}

func TestEachDirectionHasItsOwnTransmitter(t *testing.T) {
	w := newWorld(t)
	w.connect("A", "B", network.Config{Latency: 2 * ms, Bandwidth: 1_000_000})
	w.send(0, "A", "B", "m1", 1000)
	w.send(0, "A", "B", "m2", 1000)
	w.send(0, "B", "A", "m3", 1000) // the other way, at the same instant
	w.run()
	if got, want := hop(w.hops["m3"]), "sent 0 ms, wire 0 ms to 1 ms, arrives 3 ms"; got != want {
		t.Errorf("m3, going B to A while m1 and m2 go A to B: %s\n want %s\nEach direction has a transmitter of its own.", got, want)
	}
}

func TestAnIdleTransmitterStartsAtOnce(t *testing.T) {
	w := newWorld(t)
	w.connect("A", "B", network.Config{Latency: 2 * ms, Bandwidth: 1_000_000})
	w.send(0, "A", "B", "m1", 1000)    // the transmitter is free again at 1 ms
	w.send(5*ms, "A", "B", "m2", 1000) // long after that
	w.run()
	if got, want := hop(w.hops["m2"]), "sent 5 ms, wire 5 ms to 6 ms, arrives 8 ms"; got != want {
		t.Errorf("m2: %s\n want %s\nThe transmitter has been idle since 1 ms, so m2 starts the moment it is sent: the later of now and the transmitter's free time.", got, want)
	}
}

func TestTransmissionRoundsUp(t *testing.T) {
	w := newWorld(t)
	w.connect("A", "B", network.Config{Latency: ms, Bandwidth: 3})
	w.send(0, "A", "B", "one byte", 1)
	w.send(0, "B", "A", "nothing", 0)
	w.run()
	if got := w.hops["one byte"].Finish; got != 333_333_334 {
		t.Errorf("1 B at 3 B/s finished on the wire after %d ns, want 333,333,334: a third of a second, rounded up", got)
	}
	if got := w.hops["nothing"].Finish; got != 0 {
		t.Errorf("0 B finished on the wire after %d ns, want 0", got)
	}
}

func TestOnlyNeighboursMaySend(t *testing.T) {
	w := newWorld(t)
	w.connect("A", "B", network.Config{Latency: ms})
	w.connect("B", "C", network.Config{Latency: ms})
	for _, to := range []string{"C", "X", "A"} {
		if _, err := w.net.Send("A", to, 100, "m", nil); !errors.Is(err, network.ErrNotNeighbour) {
			t.Errorf("A sends to %s: err = %v, want ErrNotNeighbour", to, err)
		}
	}
	if w.eng.Pending() != 0 {
		t.Errorf("%d events pending after refused sends; a refused send schedules nothing", w.eng.Pending())
	}
	if _, err := w.net.Send("A", "B", 100, "m", nil); err != nil {
		t.Errorf("A sends to its neighbour B: %v", err)
	}
	if got, want := w.net.Stats(), (network.Stats{Sent: 1, Bytes: 100, Rejected: 3}); got != want {
		t.Errorf("stats = %+v, want %+v", got, want)
	}
}

func TestConnectChecksLinks(t *testing.T) {
	w := newWorld(t)
	w.connect("A", "B", network.Config{Latency: ms})
	bad := []struct {
		a, b string
		c    network.Config
	}{
		{"A", "A", network.Config{Latency: ms}},
		{"", "B", network.Config{Latency: ms}},
		{"A", "C", network.Config{}},
		{"A", "C", network.Config{Latency: -ms}},
		{"A", "C", network.Config{Latency: ms, Bandwidth: -1}},
		{"B", "A", network.Config{Latency: ms}}, // A–B exists already
	}
	for _, x := range bad {
		if err := w.net.Connect(x.a, x.b, x.c); !errors.Is(err, network.ErrLink) {
			t.Errorf("Connect(%q, %q, %+v): err = %v, want ErrLink", x.a, x.b, x.c, err)
		}
	}
}

func TestNeighboursAreSorted(t *testing.T) {
	w := newWorld(t)
	for _, b := range []string{"D", "B", "C"} {
		w.connect("A", b, network.Config{Latency: ms})
	}
	w.connect("C", "D", network.Config{Latency: ms})
	if got := w.net.Neighbours("A"); !slices.Equal(got, []string{"B", "C", "D"}) {
		t.Errorf("Neighbours(A) = %q, want [B C D]", got)
	}
	if got := w.net.Neighbours("C"); !slices.Equal(got, []string{"A", "D"}) {
		t.Errorf("Neighbours(C) = %q, want [A D]", got)
	}
	if got := w.net.Neighbours("Z"); len(got) != 0 {
		t.Errorf("Neighbours(Z) = %q, want none", got)
	}
}

func TestTimeCannotOverflow(t *testing.T) {
	w := newWorld(t)
	w.connect("A", "B", network.Config{Latency: 2 * ms, Bandwidth: 1_000_000})
	late := model.Time(math.MaxInt64 - int64(ms))
	if err := w.eng.Run(context.Background(), late); err != nil {
		t.Fatal(err)
	}
	if _, err := w.net.Send("A", "B", 0, "m", nil); !errors.Is(err, model.ErrOverflow) {
		t.Errorf("a send 1 ms before the end of time, over a 2 ms link: err = %v, want ErrOverflow.\nThe arrival does not fit in an int64. model.Add reports that; plain + wraps round to a negative time.", err)
	}
	if _, err := w.net.Send("B", "A", math.MaxInt64/2, "m", nil); !errors.Is(err, model.ErrOverflow) {
		t.Errorf("a send of %d B: err = %v, want ErrOverflow", int64(math.MaxInt64/2), err)
	}
}

// Two messages leave A for B at the same instant, and one leaves B for A.
// The link carries 1,000,000 bytes a second each way and takes 2 ms to
// cross. Every message is 1,000 bytes.
func ExampleNetwork() {
	e := engine.New(engine.Limits{})
	nw := network.New(e)
	nw.Connect("A", "B", network.Config{Latency: 2 * time.Millisecond, Bandwidth: 1_000_000})
	for _, m := range []struct{ id, from, to string }{{"m1", "A", "B"}, {"m2", "A", "B"}, {"m3", "B", "A"}} {
		h, _ := nw.Send(m.from, m.to, 1000, m.id+" arrives at "+m.to, nil)
		fmt.Printf("%s %s→%s  on the wire %s to %s\n", m.id, m.from, m.to, model.Format(h.Start), model.Format(h.Finish))
	}
	e.Trace = func(at model.Time, p engine.Phase, label string) {
		fmt.Printf("%-5s %s\n", model.Format(at), label)
	}
	e.Run(context.Background(), time.Second)
	// Output:
	// m1 A→B  on the wire 0 ms to 1 ms
	// m2 A→B  on the wire 1 ms to 2 ms
	// m3 B→A  on the wire 0 ms to 1 ms
	// 3 ms  m1 arrives at B
	// 3 ms  m3 arrives at A
	// 4 ms  m2 arrives at B
}
