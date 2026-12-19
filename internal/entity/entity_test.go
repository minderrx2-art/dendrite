package entity_test

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"dendrite/internal/calls"
	"dendrite/internal/engine"
	"dendrite/internal/entity"
	"dendrite/internal/model"
	"dendrite/internal/network"
	"dendrite/internal/resources"
)

const (
	ms    = time.Millisecond
	hello = `{"text":"hello"}`
)

// world is a set of services on a fresh engine, with a log such as "3 ms
// echo reply (m2) arrives at A".
type world struct {
	t   *testing.T
	w   *entity.World
	log []string
}

func newWorld(t *testing.T) *world {
	x := &world{t: t, w: entity.NewWorld(engine.New(engine.Limits{}))}
	x.w.Log = func(at model.Time, _, line string) {
		x.log = append(x.log, model.Format(at)+" "+line)
	}
	return x
}

// add creates compute services, with the defaults unless c is given.
func (x *world) add(c entity.Config, names ...string) {
	x.t.Helper()
	for _, n := range names {
		if _, err := x.w.Add(n, "compute", c); err != nil {
			x.t.Fatal(err)
		}
	}
}

func (x *world) link(a, b string, latency time.Duration) {
	x.t.Helper()
	if err := x.w.Connect(a, b, network.Config{Latency: latency}); err != nil {
		x.t.Fatal(err)
	}
}

// call schedules an echo request in the arrive phase, as a workload does.
func (x *world) call(at time.Duration, from, to string, timeout time.Duration) {
	x.t.Helper()
	err := x.w.Engine.Schedule(at, engine.PhaseArrive, from+" calls "+to, func() error {
		_, err := x.w.Call(calls.Ask{From: from, To: to, Op: "echo", Payload: hello, Timeout: timeout})
		return err
	})
	if err != nil {
		x.t.Fatal(err)
	}
}

func (x *world) run(until time.Duration) {
	x.t.Helper()
	err := x.w.Engine.Run(context.Background(), until)
	if errors.Is(err, calls.ErrNotRequest) {
		x.t.Fatalf("%v\nAn answer was handled as a request. Only requests go to a service's handler, or are turned away.", err)
	}
	if err != nil {
		x.t.Fatal(err)
	}
}

func (x *world) expect(rule string, want ...string) {
	x.t.Helper()
	if !slices.Equal(x.log, want) {
		x.t.Errorf("%s\n got:\n\t%s\nwant:\n\t%s", rule, strings.Join(x.log, "\n\t"), strings.Join(want, "\n\t"))
	}
}

// ended reports how each call ended: "m1 succeeded after 4 ms".
func (x *world) ended() []string {
	var out []string
	for _, c := range x.w.Calls.Calls() {
		if c.Status == calls.Pending {
			out = append(out, c.ID+" still pending")
			continue
		}
		out = append(out, fmt.Sprintf("%s %s after %s", c.ID, c.Status, model.Format(c.Latency())))
	}
	return out
}

func (x *world) expectEnded(rule string, want ...string) {
	x.t.Helper()
	if got := x.ended(); !slices.Equal(got, want) {
		x.t.Errorf("%s\n got %q\nwant %q", rule, got, want)
	}
}

func TestFirstMessage(t *testing.T) {
	x := newWorld(t)
	x.add(entity.Defaults(), "A", "B")
	x.link("A", "B", ms)
	x.call(0, "A", "B", time.Second)
	x.run(10 * ms)
	x.expect("The first message: 1 ms on the link each way, and 1 ms of work at each end.",
		"0 ms A sends echo request (m1) to B",
		"1 ms echo request (m1) arrives at B",
		"2 ms B finishes echo request (m1)",
		"2 ms B sends echo reply (m2, answers m1) to A",
		"3 ms echo reply (m2) arrives at A",
		"4 ms A finishes echo reply (m2)",
		"4 ms A ends echo call (m1): succeeded after 4 ms",
	)
	c, _ := x.w.Calls.Lookup("m1")
	if c.Answer.Payload != hello {
		t.Errorf("m1 was answered with %q, want its own payload back: %s", c.Answer.Payload, hello)
	}
	if s := x.w.Network.Stats(); s.Sent != 2 || x.w.Calls.Pending() != 0 {
		t.Errorf("%d messages sent, %d calls pending; want 2 and 0: the reply is never echoed", s.Sent, x.w.Calls.Pending())
	}
}

func TestLongerLinksTakeLonger(t *testing.T) {
	x := newWorld(t)
	x.add(entity.Defaults(), "A", "B")
	x.link("A", "B", 3*ms)
	x.call(0, "A", "B", time.Second)
	x.run(20 * ms)
	x.expectEnded("With 3 ms links, the two crossings take 6 ms and the work 2 ms.", "m1 succeeded after 8 ms")
}

func TestReplyReservesLinkBeforeNewWorkload(t *testing.T) {
	x := newWorld(t)
	x.add(entity.Defaults(), "A", "B")
	// Each direction can transmit one copy of hello per millisecond.
	link := network.Config{Latency: ms, Bandwidth: 1000 * int64(len(hello))}
	if err := x.w.Connect("A", "B", link); err != nil {
		t.Fatal(err)
	}
	x.call(0, "A", "B", 7*ms)
	x.call(3*ms, "B", "A", time.Second)
	x.run(10 * ms)

	// At 3 ms both sends need B's transmitter. The reply (complete) goes first,
	// even though the workload (arrive) was scheduled first.
	x.expectEnded("B's reply must take the wire from 3 to 4 ms, before the new request. "+
		"If the workload runs in the scenario phase, the reply loses a millisecond and misses its deadline.",
		"m1 succeeded after 6 ms", "m3 succeeded after 7 ms")
}

func TestNoWorkloadNoMessages(t *testing.T) {
	x := newWorld(t)
	x.add(entity.Defaults(), "A", "B")
	x.link("A", "B", ms)
	x.run(10 * ms)
	if len(x.log) != 0 || x.w.Network.Stats().Sent != 0 || x.w.Calls.Stats().Started != 0 {
		t.Errorf("with no workload: %q; want nothing. Services only answer: something must ask first.", x.log)
	}
}

func TestOnlyNeighboursCanBeCalled(t *testing.T) {
	x := newWorld(t)
	x.add(entity.Defaults(), "A", "B", "C")
	x.link("A", "B", ms)
	var err error
	if scheduleErr := x.w.Engine.Schedule(0, engine.PhaseArrive, "A calls C", func() error {
		_, err = x.w.Call(calls.Ask{From: "A", To: "C", Op: "echo", Payload: hello, Timeout: time.Second})
		return nil
	}); scheduleErr != nil {
		t.Fatal(scheduleErr)
	}
	x.run(10 * ms)
	if !errors.Is(err, network.ErrNotNeighbour) {
		t.Errorf("A calls C, with no link between them: err = %v, want ErrNotNeighbour", err)
	}
	if x.w.Network.Stats().Rejected != 1 || x.w.Calls.Stats().Started != 0 || len(x.log) != 0 {
		t.Errorf("a refused send must be counted, and open no call: %+v, %q", x.w.Network.Stats(), x.log)
	}
}

func TestFullServiceTurnsRequestsAway(t *testing.T) {
	x := newWorld(t)
	x.add(entity.Defaults(), "A")
	x.add(entity.Config{Cores: 1, Mailbox: 0, Cost: ms}, "B")
	x.link("A", "B", ms)
	x.call(0, "A", "B", time.Second)
	x.call(0, "A", "B", time.Second)
	x.run(10 * ms)
	x.expect("B has one core and no mailbox. m1 takes the core, and B turns m2 away with a failure, which ends A's call at once instead of at its deadline.",
		"0 ms A sends echo request (m1) to B",
		"0 ms A sends echo request (m2) to B",
		"1 ms echo request (m1) arrives at B",
		"1 ms echo request (m2) arrives at B",
		"1 ms B turns echo request (m2) away: overloaded",
		"1 ms B sends echo failure (m3, answers m2) to A",
		"2 ms B finishes echo request (m1)",
		"2 ms B sends echo reply (m4, answers m1) to A",
		"2 ms echo failure (m3) arrives at A",
		"3 ms A finishes echo failure (m3)",
		"3 ms A ends echo call (m2): failed after 3 ms",
		"3 ms echo reply (m4) arrives at A",
		"4 ms A finishes echo reply (m4)",
		"4 ms A ends echo call (m1): succeeded after 4 ms",
	)
	if c, _ := x.w.Calls.Lookup("m2"); c.Answer.Error != "overloaded" {
		t.Errorf("m2 was answered with %+v, want a failure saying overloaded", c.Answer)
	}
}

// busy is a world where A is full when B's answer arrives: A has one core, a
// mailbox of one and 2 ms of work per operation, and C sends it three
// requests.
func busy(t *testing.T) *world {
	x := newWorld(t)
	x.add(entity.Config{Cores: 1, Mailbox: 1, Cost: 2 * ms}, "A")
	x.add(entity.Defaults(), "B", "C")
	x.link("A", "B", ms)
	x.link("A", "C", ms)
	x.call(0, "A", "B", time.Second) // m1
	for range 3 {
		x.call(ms, "C", "A", time.Second) // m2, m3, m4
	}
	x.run(time.Second)
	return x
}

func TestAnswersGoFirst(t *testing.T) {
	x := busy(t)
	x.expectEnded("B's answer m5 reaches A at 3 ms, with m2 running and m3 in the full mailbox. It is not turned away: it takes the core when m2 is done at 4 ms, before m3, so m1 ends at 6 ms and m3 waits until then.",
		"m1 succeeded after 6 ms",
		"m2 succeeded after 5 ms",
		"m3 succeeded after 9 ms",
		"m4 failed after 3 ms",
	)
}

func TestSameRunTwice(t *testing.T) {
	first, second := busy(t).log, busy(t).log
	if !slices.Equal(first, second) {
		t.Errorf("the same world ran twice and told two stories:\n%q\n%q", first, second)
	}
}

func TestLateAnswersCostNothing(t *testing.T) {
	x := newWorld(t)
	x.add(entity.Defaults(), "A", "B")
	x.link("A", "B", ms)
	x.call(0, "A", "B", 2*ms)
	x.run(10 * ms)
	x.expect("A gives up at 2 ms. B's answer arrives at 3 ms: it can end nothing, so A drops it without spending a core on it.",
		"0 ms A sends echo request (m1) to B",
		"1 ms echo request (m1) arrives at B",
		"2 ms A ends echo call (m1): timed out after 2 ms",
		"2 ms B finishes echo request (m1)",
		"2 ms B sends echo reply (m2, answers m1) to A",
		"3 ms echo reply (m2) arrives at A",
		"3 ms echo reply (m2) is late: dropped",
	)
	a, _ := x.w.Service("A")
	if a.CPU().Started != 0 {
		t.Errorf("A started %d jobs, want 0: a late answer costs nothing", a.CPU().Started)
	}
}

func TestAnswerAtTheDeadlineIsWasted(t *testing.T) {
	x := newWorld(t)
	x.add(entity.Defaults(), "A", "B")
	x.link("A", "B", ms)
	x.call(0, "A", "B", 4*ms)
	x.run(10 * ms)
	x.expectEnded("A would finish the answer at 4 ms, the deadline itself. The deadline goes first.", "m1 timed out after 4 ms")
	if s := x.w.Calls.Stats(); s.Late != 1 || s.Wasted != 1 {
		t.Errorf("stats = %+v, want Late 1 and Wasted 1: the answer arrived in time and was worked on, but finished too late", s)
	}
}

func TestAddIsChecked(t *testing.T) {
	x := newWorld(t)
	x.add(entity.Defaults(), "A")
	for _, c := range []struct {
		what      string
		name, typ string
		cfg       entity.Config
		want      error
	}{
		{"a type nobody registered", "B", "cache", entity.Defaults(), entity.ErrType},
		{"no name", "", "compute", entity.Defaults(), entity.ErrName},
		{"a name that is taken", "A", "compute", entity.Defaults(), entity.ErrName},
		{"no cores", "B", "compute", entity.Config{Mailbox: 1, Cost: ms}, resources.ErrConfig},
		{"work that takes no time", "B", "compute", entity.Config{Cores: 1}, resources.ErrCost},
	} {
		if _, err := x.w.Add(c.name, c.typ, c.cfg); !errors.Is(err, c.want) {
			t.Errorf("%s: err = %v, want %v", c.what, err, c.want)
		}
	}
	if err := x.w.Connect("A", "Z", network.Config{Latency: ms}); !errors.Is(err, entity.ErrNoService) {
		t.Errorf("a link to Z, which does not exist: err = %v, want ErrNoService", err)
	}
	if _, err := x.w.Call(calls.Ask{From: "Z", To: "A", Timeout: ms}); !errors.Is(err, entity.ErrNoService) {
		t.Errorf("a call from Z: err = %v, want ErrNoService", err)
	}
}

func TestTypesAreListed(t *testing.T) {
	if got := entity.Types(); !slices.Equal(got, []string{"compute"}) {
		t.Errorf("Types() = %q, want [compute]: the others arrive in the third guide", got)
	}
}

func ExampleWorld() {
	w := entity.NewWorld(engine.New(engine.Limits{}))
	w.Log = func(at model.Time, trace, line string) {
		fmt.Printf("%-5s %s  %s\n", model.Format(at), trace, line)
	}
	w.Add("A", "compute", entity.Defaults())
	w.Add("B", "compute", entity.Defaults())
	w.Connect("A", "B", network.Config{Latency: time.Millisecond})
	w.Engine.Schedule(0, engine.PhaseArrive, "workload", func() error {
		_, err := w.Call(calls.Ask{
			From: "A", To: "B", Op: "echo",
			Payload: `{"text":"hello"}`, Timeout: time.Second,
		})
		return err
	})
	w.Engine.Run(context.Background(), 10*time.Millisecond)
	// Output:
	// 0 ms  t1  A sends echo request (m1) to B
	// 1 ms  t1  echo request (m1) arrives at B
	// 2 ms  t1  B finishes echo request (m1)
	// 2 ms  t1  B sends echo reply (m2, answers m1) to A
	// 3 ms  t1  echo reply (m2) arrives at A
	// 4 ms  t1  A finishes echo reply (m2)
	// 4 ms  t1  A ends echo call (m1): succeeded after 4 ms
}
