package engine

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"dendrite/internal/model"
)

// trace records every event the engine runs as "time label".
func trace(e *Engine) *[]string {
	var got []string
	e.Trace = func(at model.Time, p Phase, label string) { got = append(got, model.Format(at)+" "+label) }
	return &got
}

func TestTheClockJumpsToEachEvent(t *testing.T) {
	e := New(Limits{})
	var seen []string
	for _, at := range []model.Time{3 * ms, 1 * ms, 2 * ms} {
		label := "at " + model.Format(at)
		e.Schedule(at, PhaseArrive, label, func() error {
			seen = append(seen, fmt.Sprintf("%s ran with the clock at %s", label, model.Format(e.Now())))
			return nil
		})
	}
	if err := e.Run(context.Background(), 10*ms); err != nil {
		t.Fatal(err)
	}
	want := []string{"at 1 ms ran with the clock at 1 ms", "at 2 ms ran with the clock at 2 ms", "at 3 ms ran with the clock at 3 ms"}
	if strings.Join(seen, "; ") != strings.Join(want, "; ") {
		t.Errorf("got %q\nwant %q", seen, want)
	}
	if e.Now() != 10*ms {
		t.Errorf("after Run(10 ms) the clock reads %s, want 10 ms: a quiet run still reaches its horizon", model.Format(e.Now()))
	}
}

// TestEventsScheduleEvents runs the first message by hand: each event schedules the next,
// and the call settles at 4 ms although nothing ever waits.
func TestEventsScheduleEvents(t *testing.T) {
	e := New(Limits{})
	got := trace(e)
	step := func(label string, d time.Duration, p Phase, next func() error) func() error {
		return func() error { return e.After(d, p, label, next) }
	}
	done := func() error { return nil }
	e.Schedule(0, PhaseArrive, "A sends m1", step("m1 arrives at B", 1*ms, PhaseArrive,
		step("B finishes m1 and sends m2", 1*ms, PhaseComplete,
			step("m2 arrives at A", 1*ms, PhaseArrive,
				step("A finishes m2: settled", 1*ms, PhaseComplete, done)))))
	if err := e.Run(context.Background(), time.Second); err != nil {
		t.Fatal(err)
	}
	want := "0 ms A sends m1 | 1 ms m1 arrives at B | 2 ms B finishes m1 and sends m2 | 3 ms m2 arrives at A | 4 ms A finishes m2: settled"
	if strings.Join(*got, " | ") != want {
		t.Errorf("trace:\n got %s\nwant %s", strings.Join(*got, " | "), want)
	}
	if s := e.Stats(); s.Run != 5 || s.PeakPending != 1 {
		t.Errorf("stats = %+v, want 5 events run and at most 1 pending", s)
	}
}

func TestTheHorizonIsInclusive(t *testing.T) {
	e := New(Limits{})
	got := trace(e)
	e.Schedule(5*ms, PhaseObserve, "at the horizon", nil)
	e.Schedule(5*ms+1, PhaseScenario, "one nanosecond later", nil)
	e.Run(context.Background(), 5*ms)
	if len(*got) != 1 || e.Pending() != 1 {
		t.Fatalf("ran %q with %d pending; want only the event at 5 ms to run", *got, e.Pending())
	}
	e.Run(context.Background(), 6*ms)
	if len(*got) != 2 {
		t.Errorf("a second Run should continue where the first stopped; ran %q", *got)
	}
}

func TestNothingRunsBeforeTheCurrentEvent(t *testing.T) {
	e := New(Limits{})
	var errs []error
	e.Schedule(5*ms, PhaseComplete, "now", func() error {
		errs = append(errs,
			e.Schedule(4*ms, PhaseObserve, "an earlier instant", nil),
			e.Schedule(5*ms, PhaseExpire, "an earlier phase of this instant", nil),
			e.Schedule(5*ms, PhaseComplete, "the same phase, later in sequence", nil),
			e.Schedule(5*ms, PhaseAdmit, "a later phase of this instant", nil),
			e.After(-ms, PhaseArrive, "a negative delay", nil))
		return nil
	})
	if err := e.Run(context.Background(), 10*ms); err != nil {
		t.Fatal(err)
	}
	wantErr := []error{ErrCausality, ErrCausality, nil, nil, model.ErrNegative}
	for i, want := range wantErr {
		if !errors.Is(errs[i], want) {
			t.Errorf("schedule %d: err = %v, want %v", i, errs[i], want)
		}
	}
}

func TestCancellingStopsBetweenEvents(t *testing.T) {
	e := New(Limits{})
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	ran := 0
	for i := range 3 {
		e.Schedule(model.Time(i)*ms, PhaseArrive, "event", func() error {
			ran++
			if ran == 2 {
				cancel() // as Ctrl-C would, in the middle of the second event
			}
			return nil
		})
	}
	err := e.Run(ctx, time.Second)
	if !errors.Is(err, context.Canceled) || ran != 2 || e.Pending() != 1 {
		t.Errorf("err = %v after %d events with %d pending; want context.Canceled after the second event finished, one left", err, ran, e.Pending())
	}
}

func TestAnEventErrorStopsTheRun(t *testing.T) {
	e := New(Limits{})
	broken := errors.New("broken handler")
	e.Schedule(1*ms, PhaseComplete, "B finishes m1", func() error { return broken })
	e.Schedule(2*ms, PhaseArrive, "never runs", nil)
	err := e.Run(context.Background(), time.Second)
	if !errors.Is(err, broken) || !strings.Contains(err.Error(), "B finishes m1 at 1 ms") || e.Pending() != 1 {
		t.Errorf("err = %v, pending %d; want the handler's error, naming the event and its time, and the run stopped", err, e.Pending())
	}
}

func TestLimitsStopRunawayRuns(t *testing.T) {
	e := New(Limits{Pending: 2})
	e.Schedule(1*ms, PhaseArrive, "one", nil)
	e.Schedule(1*ms, PhaseArrive, "two", nil)
	if err := e.Schedule(1*ms, PhaseArrive, "three", nil); !errors.Is(err, ErrLimit) {
		t.Errorf("third event with Pending: 2: err = %v, want ErrLimit", err)
	}

	// An event that reschedules itself with no delay would hold the clock
	// still for ever. The instant limit turns that into an error.
	e = New(Limits{Instant: 100})
	var again func() error
	again = func() error { return e.After(0, PhaseArrive, "again", again) }
	e.Schedule(0, PhaseArrive, "again", again)
	if err := e.Run(context.Background(), time.Second); !errors.Is(err, ErrLimit) || e.Stats().Run != 100 {
		t.Errorf("zero-delay loop: err = %v after %d events; want ErrLimit after 100", err, e.Stats().Run)
	}
}
