package calls_test

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"testing"
	"time"

	"dendrite/internal/calls"
	"dendrite/internal/engine"
	"dendrite/internal/model"
)

const ms = time.Millisecond

// world is a table on a fresh engine, with a log of how calls ended and
// what became of answers: "4 ms m1 succeeded", "12 ms m2 dropped: late".
type world struct {
	t   *testing.T
	eng *engine.Engine
	tab *calls.Table
	log []string
}

func newWorld(t *testing.T) *world {
	e := engine.New(engine.Limits{})
	return &world{t: t, eng: e, tab: calls.New(e)}
}

func (w *world) note(s string) {
	w.log = append(w.log, model.Format(w.eng.Now())+" "+s)
}

// call makes from call to, now, and returns the request. Requests go
// nowhere: each test delivers the answers it wants by hand.
func (w *world) call(from, to string, timeout time.Duration) calls.Message {
	w.t.Helper()
	var req calls.Message
	_, err := w.tab.Start(calls.Ask{From: from, To: to, Op: "echo", Payload: "hello", Timeout: timeout,
		Done: func(c calls.Call) error { w.note(c.ID + " " + c.Status.String()); return nil },
	}, func(m calls.Message) error { req = m; return nil })
	if err != nil {
		w.t.Fatal(err)
	}
	return req
}

func (w *world) reply(req calls.Message) calls.Message {
	w.t.Helper()
	m, err := w.tab.Reply(req, req.Payload)
	if err != nil {
		w.t.Fatal(err)
	}
	return m
}

// answer delivers m at the instant at, as a service handles it: checked on
// arrival, then 1 ms of processing, then settled.
func (w *world) answer(at time.Duration, m calls.Message) {
	w.t.Helper()
	err := w.eng.Schedule(at, engine.PhaseArrive, m.ID+" arrives", func() error {
		if v := w.tab.Check(m); v != calls.Settles {
			w.note(m.ID + " dropped: " + v.String())
			return nil
		}
		return w.eng.After(ms, engine.PhaseComplete, m.ID+" processed", func() error {
			v, err := w.tab.Settle(m)
			if v != calls.Settles {
				w.note(m.ID + " wasted: " + v.String())
			}
			return err
		})
	})
	if err != nil {
		w.t.Fatal(err)
	}
}

func (w *world) run() {
	w.t.Helper()
	if err := w.eng.Run(context.Background(), time.Second); err != nil {
		w.t.Fatal(err)
	}
}

func (w *world) expect(rule string, want ...string) {
	w.t.Helper()
	if !slices.Equal(w.log, want) {
		w.t.Errorf("%s\n got %q\nwant %q", rule, w.log, want)
	}
}

func TestAnswerSettlesItsCall(t *testing.T) {
	w := newWorld(t)
	m1 := w.call("A", "B", 10*ms)
	w.answer(3*ms, w.reply(m1)) // arrives at 3 ms, processed by 4 ms
	w.run()
	w.expect("B's reply arrives at 3 ms and A finishes processing it at 4 ms: that is when the call ends.", "4 ms m1 succeeded")
	c, _ := w.tab.Lookup("m1")
	if c.Latency() != 4*ms || c.Answer.ID != "m2" || w.tab.Pending() != 0 {
		t.Errorf("m1: latency %s, answered by %q, %d pending; want 4 ms, m2, 0", model.Format(c.Latency()), c.Answer.ID, w.tab.Pending())
	}
}

func TestAnswersFindTheirOwnCalls(t *testing.T) {
	w := newWorld(t)
	m1 := w.call("A", "B", 10*ms)
	m2 := w.call("A", "C", 10*ms)
	fromC, fromB := w.reply(m2), w.reply(m1)
	w.answer(3*ms, fromC) // C answers first
	w.answer(5*ms, fromB)
	w.run()
	w.expect("C's answer comes back first. Each answer names the request it answers, so it ends that call and no other.",
		"4 ms m2 succeeded", "6 ms m1 succeeded")
}

func TestSilenceTimesOut(t *testing.T) {
	w := newWorld(t)
	w.call("A", "B", 10*ms) // no answer ever comes
	w.run()
	w.expect("Nobody answers, so the deadline ends the call.", "10 ms m1 timed out")
}

func TestLateAnswerIsDropped(t *testing.T) {
	for _, at := range []time.Duration{10 * ms, 12 * ms} {
		w := newWorld(t)
		m1 := w.call("A", "B", 10*ms)
		w.answer(at, w.reply(m1))
		w.run()
		w.expect("An answer arriving at or after the deadline is dropped before processing.",
			"10 ms m1 timed out", model.Format(at)+" m2 dropped: late")
		if s := w.tab.Stats(); s.Late != 1 || s.Wasted != 0 {
			t.Errorf("arrival at %s, stats = %+v, want Late 1 and Wasted 0", at, s)
		}
	}
}

func TestDeadlineWinsATie(t *testing.T) {
	w := newWorld(t)
	m1 := w.call("A", "B", 10*ms)
	w.answer(9*ms, w.reply(m1)) // arrives in time, but is processed by 10 ms: the deadline
	w.run()
	w.expect("A finishes processing the answer at 10 ms, the deadline itself. Deadlines run first at an instant, so the call has timed out and the work on the answer was wasted.",
		"10 ms m1 timed out", "10 ms m2 wasted: late")
	if s := w.tab.Stats(); s.Late != 1 || s.Wasted != 1 {
		t.Errorf("stats = %+v, want Late 1 and Wasted 1", s)
	}
}

func TestOnlyTheTargetMayAnswer(t *testing.T) {
	w := newWorld(t)
	m1 := w.call("A", "B", 10*ms)
	w.answer(1*ms, calls.Message{ID: "x1", Kind: calls.Reply, Correlation: m1.ID, From: "C", To: "A"})   // the wrong sender
	w.answer(2*ms, calls.Message{ID: "x2", Kind: calls.Reply, Correlation: m1.ID, From: "B", To: "C"})   // the wrong receiver
	w.answer(3*ms, calls.Message{ID: "x3", Kind: calls.Reply, Correlation: "m99", From: "B", To: "A"})   // no such call
	w.answer(4*ms, calls.Message{ID: "x4", Kind: calls.Request, Correlation: m1.ID, From: "B", To: "A"}) // not an answer
	w.answer(5*ms, w.reply(m1))
	w.run()
	w.expect("Each stray names m1, or a call that does not exist. A name is not proof: only an answer from B to A can end A's call to B, and it does.",
		"1 ms x1 dropped: orphan", "2 ms x2 dropped: orphan", "3 ms x3 dropped: orphan", "4 ms x4 dropped: orphan", "6 ms m1 succeeded")
}

func TestSecondAnswerIsADuplicate(t *testing.T) {
	w := newWorld(t)
	m1 := w.call("A", "B", 10*ms)
	w.answer(3*ms, w.reply(m1)) // m2
	w.answer(3*ms, w.reply(m1)) // m3: B answered twice, at the same instant
	w.answer(6*ms, w.reply(m1)) // m4: and once more, later
	w.run()
	w.expect("Only one answer ends a call. m3 was being processed when m2 ended the call, so its work was wasted; m4 arrived after, and was dropped.",
		"4 ms m1 succeeded", "4 ms m3 wasted: duplicate", "6 ms m4 dropped: duplicate")
}

func TestFailureFailsTheCall(t *testing.T) {
	w := newWorld(t)
	m1 := w.call("A", "B", 10*ms)
	f, err := w.tab.Fail(m1, "overloaded")
	if err != nil {
		t.Fatal(err)
	}
	w.answer(3*ms, f)
	w.run()
	w.expect("A failure answers the request too: it ends the call as failed.", "4 ms m1 failed")
	if c, _ := w.tab.Lookup("m1"); c.Answer.Error != "overloaded" {
		t.Errorf("m1 was answered with %+v, want the failure saying overloaded", c.Answer)
	}
}

func TestMessagesAreNumberedAndTraced(t *testing.T) {
	w := newWorld(t)
	m1 := w.call("A", "B", 10*ms)
	r := w.reply(m1)
	var child calls.Message
	_, err := w.tab.Start(calls.Ask{From: "B", To: "C", Op: "read", Parent: m1.ID, Timeout: 5 * ms},
		func(m calls.Message) error { child = m; return nil })
	if err != nil {
		t.Fatal(err)
	}
	m4 := w.call("A", "B", 10*ms)
	for _, c := range []struct{ what, got, want string }{
		{"the first request", fmt.Sprint(m1.ID, " ", m1.Trace, " ", m1.Kind), "m1 t1 request"},
		{"its reply", fmt.Sprint(r.ID, " ", r.Trace, " parent ", r.Parent, " answers ", r.Correlation, " ", r.From, "→", r.To), "m2 t1 parent m1 answers m1 B→A"},
		{"a call B makes for m1", fmt.Sprint(child.ID, " ", child.Trace, " parent ", child.Parent), "m3 t1 parent m1"},
		{"a new root call", fmt.Sprint(m4.ID, " ", m4.Trace), "m4 t2"},
	} {
		if c.got != c.want {
			t.Errorf("%s: %s, want %s", c.what, c.got, c.want)
		}
	}
}

func TestRefusedSendOpensNoCall(t *testing.T) {
	w := newWorld(t)
	refused := errors.New("no link to C")
	_, err := w.tab.Start(calls.Ask{From: "A", To: "C", Op: "echo", Timeout: 10 * ms},
		func(calls.Message) error { return refused })
	if !errors.Is(err, refused) {
		t.Fatalf("err = %v, want the send's own error", err)
	}
	if w.tab.Pending() != 0 || w.eng.Pending() != 0 || len(w.tab.Calls()) != 0 {
		t.Errorf("after a refused send: %d calls pending, %d events, %d calls; want none", w.tab.Pending(), w.eng.Pending(), len(w.tab.Calls()))
	}
	if m := w.call("A", "B", 10*ms); m.ID != "m1" || m.Trace != "t1" {
		t.Errorf("the next request is %s in %s, want m1 in t1: a refused send takes no number", m.ID, m.Trace)
	}
}

func TestInterruptEndsWhatIsPending(t *testing.T) {
	w := newWorld(t)
	w.call("A", "B", 10*ms)
	m2 := w.call("A", "B", 10*ms)
	w.call("A", "B", 10*ms)
	w.answer(1*ms, w.reply(m2))
	if err := w.eng.Run(context.Background(), 5*ms); err != nil {
		t.Fatal(err)
	}
	if err := w.tab.Interrupt(); err != nil {
		t.Fatal(err)
	}
	w.expect("The run stops at 5 ms with m1 and m3 still pending. Interrupt ends both, in the order they started.",
		"2 ms m2 succeeded", "5 ms m1 interrupted", "5 ms m3 interrupted")
}

func TestPeaksCountWhatWasPendingAtOnce(t *testing.T) {
	w := newWorld(t)
	m1 := w.call("A", "B", 10*ms)
	w.call("A", "B", 10*ms)
	_, err := w.tab.Start(calls.Ask{From: "B", To: "C", Op: "read", Parent: m1.ID, Timeout: 5 * ms},
		func(calls.Message) error { return nil })
	if err != nil {
		t.Fatal(err)
	}
	w.run()
	if s := w.tab.Stats(); s.PeakPending != 3 || s.PeakRoots != 2 {
		t.Errorf("peaks: %d pending, %d roots; want 3 calls, 2 of them roots: B's call is made for m1, not by a user", s.PeakPending, s.PeakRoots)
	}
}

func TestOnlyRequestsAreAnswered(t *testing.T) {
	w := newWorld(t)
	r := w.reply(w.call("A", "B", 10*ms))
	if _, err := w.tab.Reply(r, "again"); !errors.Is(err, calls.ErrNotRequest) {
		t.Errorf("replying to a reply: err = %v, want ErrNotRequest. Answering answers would echo for ever.", err)
	}
	if _, err := w.tab.Fail(r, "no"); !errors.Is(err, calls.ErrNotRequest) {
		t.Errorf("failing a reply: err = %v, want ErrNotRequest", err)
	}
}

func TestCallsAreChecked(t *testing.T) {
	w := newWorld(t)
	send := func(calls.Message) error { return nil }
	for _, d := range []time.Duration{0, -ms} {
		if _, err := w.tab.Start(calls.Ask{From: "A", To: "B", Timeout: d}, send); !errors.Is(err, calls.ErrTimeout) {
			t.Errorf("timeout %s: err = %v, want ErrTimeout", d, err)
		}
	}
	if _, err := w.tab.Start(calls.Ask{From: "A", To: "B", Timeout: ms, Parent: "m99"}, send); !errors.Is(err, calls.ErrParent) {
		t.Errorf("parent m99: err = %v, want ErrParent", err)
	}
}

// A calls B, which replies. The reply arrives at 3 ms, and A finishes
// processing it at 4 ms.
func ExampleTable() {
	e := engine.New(engine.Limits{})
	t := calls.New(e)
	var req calls.Message
	t.Start(calls.Ask{From: "A", To: "B", Op: "echo", Payload: `{"text":"hello"}`, Timeout: 100 * time.Millisecond,
		Done: func(c calls.Call) error {
			fmt.Printf("%s: %s %s after %s\n", model.Format(e.Now()), c.ID, c.Status, model.Format(c.Latency()))
			return nil
		},
	}, func(m calls.Message) error { req = m; return nil })
	fmt.Printf("%s %s %s → %s %s %s\n", req.ID, req.Trace, req.From, req.To, req.Op, req.Kind)

	reply, _ := t.Reply(req, req.Payload)
	fmt.Printf("%s %s %s → %s answers %s\n", reply.ID, reply.Trace, reply.From, reply.To, reply.Correlation)
	e.Schedule(3*time.Millisecond, engine.PhaseArrive, "m2 arrives", func() error {
		if v := t.Check(reply); v != calls.Settles {
			return fmt.Errorf("%s dropped: %s", reply.ID, v)
		}
		fmt.Printf("%s: %s matches pending call %s\n", model.Format(e.Now()), reply.ID, reply.Correlation)
		return e.After(time.Millisecond, engine.PhaseComplete, "A processes m2", func() error {
			_, err := t.Settle(reply)
			return err
		})
	})
	e.Run(context.Background(), time.Second)
	// Output:
	// m1 t1 A → B echo request
	// m2 t1 B → A answers m1
	// 3 ms: m2 matches pending call m1
	// 4 ms: m1 succeeded after 4 ms
}
