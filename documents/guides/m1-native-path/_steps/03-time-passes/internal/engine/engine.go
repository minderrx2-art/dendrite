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
// ceilings.
type Limits struct {
	Pending int // events waiting at once; 0 means 500,000
	Instant int // events run at one instant; 0 means 250,000
}

var (
	// ErrCausality means an event would run before one that has already run: at
	// an earlier instant, or an earlier phase of this one.
	ErrCausality = errors.New("engine: event scheduled before the current instant and phase")
	// ErrLimit means a run went past one of its Limits.
	ErrLimit = errors.New("engine: limit reached")
)

// Stats counts what a run did so far.
type Stats struct {
	Run         uint64
	PeakPending int
}

// Engine owns one run's clock and its future events. Everything that changes
// the simulated world happens inside an event, one at a time on one
// goroutine, so no package built on the engine needs a lock.
type Engine struct {
	// Trace, if set, is called as each event starts.
	Trace func(at model.Time, p Phase, label string)

	now     model.Time
	phase   Phase // of the event running now; 0 between instants
	seq     uint64
	events  queue
	limits  Limits
	stats   Stats
	instant int // events run so far at now
}

func New(l Limits) *Engine {
	if l.Pending <= 0 {
		l.Pending = 500_000
	}
	if l.Instant <= 0 {
		l.Instant = 250_000
	}
	return &Engine{limits: l}
}

func (e *Engine) Now() model.Time { return e.now }

func (e *Engine) Pending() int { return len(e.events) }

func (e *Engine) Stats() Stats { return e.stats }

// Schedule adds an event that runs do at the instant at, in phase p. It
// refuses an instant or phase that has already passed: the event would run
// after events it should have preceded.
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

// After schedules an event d after now.
func (e *Engine) After(
	d time.Duration, p Phase, label string, do func() error,
) error {
	at, err := model.Add(e.now, d)
	if err != nil {
		return fmt.Errorf("engine: %q: %w", label, err)
	}
	return e.Schedule(at, p, label, do)
}

// Run runs events in order, up to and including the instant until, then
// moves the clock there even if nothing happened. A later Run continues from
// there.
//
// Run checks ctx only between events, so a cancelled run leaves the world
// consistent. An error from an event stops the run too.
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
