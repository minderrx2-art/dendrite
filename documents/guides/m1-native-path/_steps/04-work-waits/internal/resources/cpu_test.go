package resources_test

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"testing"
	"time"

	"dendrite/internal/engine"
	"dendrite/internal/model"
	"dendrite/internal/resources"
)

const ms = time.Millisecond

// world is one CPU, called B, on a fresh engine, with a log of what
// happened to its jobs: "1 ms r1 done", "0 ms r5 rejected".
type world struct {
	t   *testing.T
	eng *engine.Engine
	cpu *resources.CPU
	log []string
}

func newWorld(t *testing.T, c resources.Config) *world {
	t.Helper()
	e := engine.New(engine.Limits{})
	cpu, err := resources.New(e, "B", c)
	if err != nil {
		t.Fatal(err)
	}
	return &world{t: t, eng: e, cpu: cpu}
}

func (w *world) note(label, what string) {
	w.log = append(w.log, model.Format(w.eng.Now())+" "+label+" "+what)
}

// job costs cost and logs when it finishes or is turned away.
func (w *world) job(label string, cost time.Duration) resources.Job {
	return resources.Job{
		Label:  label,
		Cost:   cost,
		Done:   func() error { w.note(label, "done"); return nil },
		Reject: func() error { w.note(label, "rejected"); return nil },
	}
}

// request makes a new request arrive at the instant at, as a message
// would: in the arrive phase.
func (w *world) request(at time.Duration, label string, cost time.Duration) {
	w.t.Helper()
	err := w.eng.Schedule(at, engine.PhaseArrive, label+" arrives", func() error {
		return w.cpu.Request(w.job(label, cost))
	})
	if err != nil {
		w.t.Fatal(err)
	}
}

// reply makes a continuation arrive at the instant at, as the reply to a
// call the service made would.
func (w *world) reply(at time.Duration, label string, cost time.Duration) {
	w.t.Helper()
	err := w.eng.Schedule(at, engine.PhaseArrive, label+" arrives", func() error {
		return w.cpu.Continue(w.job(label, cost))
	})
	if err != nil {
		w.t.Fatal(err)
	}
}

func (w *world) run(until time.Duration) {
	w.t.Helper()
	if err := w.eng.Run(context.Background(), until); err != nil {
		w.t.Fatal(err)
	}
}

func (w *world) expect(rule string, want ...string) {
	w.t.Helper()
	if !slices.Equal(w.log, want) {
		w.t.Errorf("%s\n got %q\nwant %q", rule, w.log, want)
	}
}

func TestBurstIntoTwoCores(t *testing.T) {
	w := newWorld(t, resources.Config{Cores: 2, Mailbox: 2})
	for i := range 6 {
		w.request(0, fmt.Sprintf("r%d", i+1), ms)
	}
	w.run(0)
	if w.cpu.Busy() != 2 || w.cpu.Waiting() != 2 {
		t.Errorf("after admission at 0 ms: %d busy, %d waiting; want 2 busy, 2 waiting", w.cpu.Busy(), w.cpu.Waiting())
	}
	w.run(time.Second)
	w.expect("Six requests arrive at once; two cores, two places in the mailbox. Two run, two wait, and the last two to arrive are turned away.",
		"0 ms r5 rejected", "0 ms r6 rejected", "1 ms r1 done", "1 ms r2 done", "2 ms r3 done", "2 ms r4 done")
	want := resources.Stats{Started: 4, Completed: 4, Rejected: 2, PeakWaiting: 2}
	if got := w.cpu.Stats(); got != want {
		t.Errorf("stats = %+v, want %+v", got, want)
	}
}

func TestMailboxIsFirstInFirstOut(t *testing.T) {
	w := newWorld(t, resources.Config{Cores: 1, Mailbox: 4})
	w.request(0, "r1", 2*ms) // runs from 0 to 2 ms
	w.request(1*ms, "r2", ms)
	w.request(2*ms, "r3", ms) // arrives as r1 finishes
	w.run(time.Second)
	w.expect("r2 has waited since 1 ms; r3 arrives at 2 ms, as the core comes free. Requests already in the mailbox get a free core before new arrivals.",
		"2 ms r1 done", "3 ms r2 done", "4 ms r3 done")
}

func TestRepliesGoBeforeRequests(t *testing.T) {
	w := newWorld(t, resources.Config{Cores: 1, Mailbox: 2})
	w.request(0, "r1", ms)
	w.request(1*ms, "r2", ms) // arrives first at 1 ms
	w.reply(1*ms, "c1", ms)   // then a reply, at the same instant
	w.run(time.Second)
	w.expect("At 1 ms the core is free, and a new request r2 and a reply c1 both want it. A continuation belongs to work already accepted: it goes before every new request.",
		"1 ms r1 done", "2 ms c1 done", "3 ms r2 done")
}

func TestRepliesCanDelayTheOldestRequest(t *testing.T) {
	w := newWorld(t, resources.Config{Cores: 1, Mailbox: 1})
	w.request(0, "r1", ms)
	w.request(0, "r2", ms)
	for i := 1; i <= 3; i++ {
		w.reply(time.Duration(i)*ms, fmt.Sprintf("c%d", i), ms)
	}
	w.run(5 * ms)
	w.expect("r2 has the only mailbox place. Each reply takes the next free core, so r2 waits until 4 ms.",
		"1 ms r1 done", "2 ms c1 done", "3 ms c2 done", "4 ms c3 done", "5 ms r2 done")
}

func TestRepliesAreNeverTurnedAway(t *testing.T) {
	w := newWorld(t, resources.Config{Cores: 1, Mailbox: 0})
	w.request(0, "r1", 2*ms)
	w.request(1*ms, "r2", ms)
	w.reply(1*ms, "c1", ms)
	w.run(time.Second)
	w.expect("The mailbox holds nothing, so r2 is turned away; but the reply c1 never uses the mailbox. It waits for the core, whatever the mailbox's size.",
		"1 ms r2 rejected", "2 ms r1 done", "3 ms c1 done")
}

func TestFreeCoresComeBeforeTheMailbox(t *testing.T) {
	w := newWorld(t, resources.Config{Cores: 2, Mailbox: 0})
	for _, r := range []string{"r1", "r2", "r3"} {
		w.request(0, r, ms)
	}
	w.run(time.Second)
	w.expect("Two cores are free and the mailbox holds nothing. Free cores are handed out before the mailbox's size matters, so r1 and r2 run and only r3 is turned away.",
		"0 ms r3 rejected", "1 ms r1 done", "1 ms r2 done")
}

func TestJobsMustTakeTime(t *testing.T) {
	w := newWorld(t, resources.Config{Cores: 1})
	for _, cost := range []time.Duration{0, -ms} {
		if err := w.cpu.Request(resources.Job{Label: "free", Cost: cost}); !errors.Is(err, resources.ErrCost) {
			t.Errorf("Request with cost %s: err = %v, want ErrCost", cost, err)
		}
		if err := w.cpu.Continue(resources.Job{Label: "free", Cost: cost}); !errors.Is(err, resources.ErrCost) {
			t.Errorf("Continue with cost %s: err = %v, want ErrCost", cost, err)
		}
	}
}

func TestConfigIsChecked(t *testing.T) {
	for _, c := range []resources.Config{{Cores: 0}, {Cores: -1}, {Cores: 1, Mailbox: -1}} {
		if _, err := resources.New(engine.New(engine.Limits{}), "B", c); !errors.Is(err, resources.ErrConfig) {
			t.Errorf("New(%+v): err = %v, want ErrConfig", c, err)
		}
	}
}

// A burst of six requests reaches a service with two cores and two places
// in its mailbox. Each request takes 1 ms of work.
func ExampleCPU() {
	e := engine.New(engine.Limits{})
	e.Trace = func(at model.Time, p engine.Phase, label string) {
		fmt.Printf("%-5s %-9s %s\n", model.Format(at), p, label)
	}
	cpu, _ := resources.New(e, "B", resources.Config{Cores: 2, Mailbox: 2})
	for i := range 6 {
		r := fmt.Sprintf("r%d", i+1)
		cpu.Request(resources.Job{Label: r, Cost: time.Millisecond, Reject: func() error {
			fmt.Printf("%-5s %-9s %s is turned away\n", model.Format(e.Now()), "", r)
			return nil
		}})
	}
	e.Run(context.Background(), time.Second)
	// Output:
	// 0 ms  admit     B admits
	// 0 ms            r5 is turned away
	// 0 ms            r6 is turned away
	// 1 ms  complete  B finishes r1
	// 1 ms  complete  B finishes r2
	// 1 ms  admit     B admits
	// 2 ms  complete  B finishes r3
	// 2 ms  complete  B finishes r4
}
