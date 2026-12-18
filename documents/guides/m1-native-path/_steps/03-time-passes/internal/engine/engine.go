package engine

import (
	"container/heap"
	"context"
	"errors"
	"fmt"
	"time"

	"dendrite/internal/model"
)

// Limits protect the host. The defaults are the specification's proposed
// ceilings: 500,000 pending events, and 250,000 events at a single instant.
type Limits struct {
	Pending int // the most events that may wait at once; 0 means 500,000
	Instant int // the most events that may run at one instant; 0 means 250,000
}

var (
	// ErrCausality means an event would run before something that has
	// already run: an earlier instant, or an earlier phase of this instant.
	ErrCausality = errors.New("engine: event scheduled before the current instant and phase")
	// ErrLimit means a run went past one of its Limits.
	ErrLimit = errors.New("engine: limit reached")
)

// Stats counts what a run did so far.
type Stats struct {
	Run         uint64 // events run
	PeakPending int    // the most events waiting at once
}

// Engine owns one run's clock and its future events. Only one goroutine may
// use it: Run takes the events one at a time, and everything that changes
// the simulated world happens inside an event. That single owner is why no
// package built on the engine needs a lock.
type Engine struct {
	// Trace, if set, is called as each event starts. Tests and reports use
	// it to show what happened, in order.
	Trace func(at model.Time, p Phase, label string)

	now     model.Time
	phase   Phase // the phase of the event running now, or 0 between instants
	seq     uint64
	events  queue
	limits  Limits
	stats   Stats
	instant int // events run so far at now
}

// New returns an engine at time 0 with nothing scheduled.
func New(l Limits) *Engine {
	if l.Pending <= 0 {
		l.Pending = 500_000
	}
	if l.Instant <= 0 {
		l.Instant = 250_000
	}
	return &Engine{limits: l}
}

// Now is the current virtual time.
func (e *Engine) Now() model.Time { return e.now }

// Pending is the number of events waiting to run.
func (e *Engine) Pending() int { return len(e.events) }

// Stats reports what the engine has done so far.
func (e *Engine) Stats() Stats { return e.stats }

// Schedule adds an event that runs do at the instant at, in phase p. It
// refuses an instant in the past, and an earlier phase of the current
// instant: either would run after events it should have preceded.
func (e *Engine) Schedule(
	at model.Time, p Phase, label string, do func() error,
) error {
	if at < e.now || (at == e.now && p < e.phase) {
		return fmt.Errorf("%w: %q at %s (%s) while running %s (%s)",
			ErrCausality, label, model.Format(at), p, model.Format(e.now), e.phase)
	}
	if len(e.events) >= e.limits.Pending {
		return fmt.Errorf("%w: %d pending events", ErrLimit, e.limits.Pending)
	}
	e.seq++
	heap.Push(&e.events, &Event{At: at, Phase: p, Seq: e.seq, Label: label, Do: do})
	e.stats.PeakPending = max(e.stats.PeakPending, len(e.events))
	return nil
}

// After schedules an event d after now. A negative d, or one that would
// overflow the clock, is an error.
func (e *Engine) After(
	d time.Duration, p Phase, label string, do func() error,
) error {
	at, err := model.Add(e.now, d)
	if err != nil {
		return fmt.Errorf("engine: %q: %w", label, err)
	}
	return e.Schedule(at, p, label, do)
}

// Run takes events in order and runs them, up to and including the instant
// until. Then the clock moves to until, even if nothing happened there, and
// Run returns nil; a later Run continues from there.
//
// Run checks ctx between events, never during one, so a cancelled run stops
// with the world in a consistent state and returns ctx's error. An error
// from an event stops the run too, and Run returns it.
func (e *Engine) Run(ctx context.Context, until model.Time) error {
	for {
		if err := ctx.Err(); err != nil {
			return err
		}
		if len(e.events) == 0 || e.events[0].At > until {
			if until > e.now {
				e.now, e.phase, e.instant = until, 0, 0
			}
			return nil
		}
		ev := heap.Pop(&e.events).(*Event)
		if ev.At != e.now {
			e.instant = 0
		}
		e.now, e.phase = ev.At, ev.Phase
		if e.instant++; e.instant > e.limits.Instant {
			return fmt.Errorf("%w: more than %d events at %s; "+
				"is something scheduling itself with no delay?",
				ErrLimit, e.limits.Instant, model.Format(e.now))
		}
		e.stats.Run++
		if e.Trace != nil {
			e.Trace(ev.At, ev.Phase, ev.Label)
		}
		if ev.Do == nil {
			continue
		}
		if err := ev.Do(); err != nil {
			return fmt.Errorf("%s at %s: %w", ev.Label, model.Format(ev.At), err)
		}
	}
}
