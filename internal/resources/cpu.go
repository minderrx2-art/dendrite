// Package resources models what one service can do at once: a few cores, and
// a bounded first-in, first-out mailbox for requests that arrive while every
// core is busy.
package resources

import (
	"errors"
	"fmt"
	"time"

	"dendrite/internal/engine"
)

// Config sets one service's capacity.
type Config struct {
	Cores   int // jobs that can run at once; at least 1
	Mailbox int // requests that may wait for a core; 0 means none
}

// Job is one operation: it holds a core for Cost, then Done runs.
type Job struct {
	Label  string        // for traces, such as "m1"
	Cost   time.Duration // must be positive
	Done   func() error  // may be nil
	Reject func() error  // runs instead if the mailbox is full; may be nil
}

// Stats counts what a CPU has done so far.
type Stats struct {
	Started     uint64
	Completed   uint64
	Rejected    uint64
	PeakWaiting int
}

var (
	ErrConfig = errors.New("resources: a CPU needs at least 1 core and a mailbox of 0 or more")
	ErrCost   = errors.New("resources: a job must take a positive time")
)

// CPU is one service's cores and mailbox.
type CPU struct {
	eng  *engine.Engine
	name string
	cfg  Config

	busy      int   // cores running a job now
	ready     []Job // continuations waiting for a core, oldest first
	mailbox   []Job // requests waiting for a core, oldest first
	arrived   []Job // requests that arrived at this instant, not yet admitted
	admitting bool  // an admission is scheduled at this instant
	stats     Stats
}

func New(e *engine.Engine, name string, c Config) (*CPU, error) {
	if c.Cores < 1 || c.Mailbox < 0 {
		return nil, fmt.Errorf("%w: %s has %d cores and a mailbox of %d", ErrConfig, name, c.Cores, c.Mailbox)
	}
	return &CPU{eng: e, name: name, cfg: c}, nil
}

func (c *CPU) Busy() int { return c.busy }

// Waiting counts the requests in the mailbox, not running jobs or
// continuations.
func (c *CPU) Waiting() int { return len(c.mailbox) }

func (c *CPU) Stats() Stats { return c.stats }

// Request hands the CPU a new request. It joins this instant's arrivals, and
// the admit phase decides whether it runs, waits or is turned away.
func (c *CPU) Request(j Job) error {
	if err := c.check(j); err != nil {
		return err
	}
	c.arrived = append(c.arrived, j)
	return c.wake()
}

// Continue hands the CPU more work for something it has already accepted,
// such as the reply to a call. A continuation goes before every request, and
// is never turned away.
func (c *CPU) Continue(j Job) error {
	if err := c.check(j); err != nil {
		return err
	}
	c.ready = append(c.ready, j)
	return c.wake()
}

func (c *CPU) check(j Job) error {
	if j.Cost <= 0 {
		return fmt.Errorf("%w: %s: %q costs %s", ErrCost, c.name, j.Label, j.Cost)
	}
	return nil
}

// wake schedules an admission in the admit phase of this instant, after
// every completion and arrival. However many jobs arrive at one instant,
// they share one admission.
func (c *CPU) wake() error {
	if c.admitting {
		return nil
	}
	label := c.name + " admits"
	err := c.eng.Schedule(c.eng.Now(), engine.PhaseAdmit, label, func() error {
		c.admitting = false
		arrived := c.arrived
		c.arrived = nil
		if err := c.admit(arrived); err != nil {
			return err
		}
		c.stats.PeakWaiting = max(c.stats.PeakWaiting, len(c.mailbox))
		return nil
	})
	if err == nil {
		c.admitting = true
	}
	return err
}

// admit hands free cores to continuations, then to the mailbox, then to
// arrived, the requests of this instant, each oldest first. An arrival that
// finds no free core waits if the mailbox has room, and is rejected if not,
// so the last to arrive are the ones turned away.
func (c *CPU) admit(arrived []Job) error {
	for c.busy < c.cfg.Cores && len(c.ready) > 0 {
		if err := c.start(pop(&c.ready)); err != nil {
			return err
		}
	}
	for c.busy < c.cfg.Cores && len(c.mailbox) > 0 {
		if err := c.start(pop(&c.mailbox)); err != nil {
			return err
		}
	}
	// A core still free here means the mailbox is empty, so a new arrival
	// overtakes nobody.
	for _, j := range arrived {
		var err error
		switch {
		case c.busy < c.cfg.Cores:
			err = c.start(j)
		case len(c.mailbox) < c.cfg.Mailbox:
			c.mailbox = append(c.mailbox, j)
		default:
			err = c.reject(j)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

func (c *CPU) start(j Job) error {
	c.busy++
	c.stats.Started++
	label := c.name + " finishes " + j.Label
	return c.eng.After(j.Cost, engine.PhaseComplete, label, func() error {
		return c.finish(j)
	})
}

// finish frees j's core and runs j.Done. If anything is waiting, it asks for
// an admission at this instant, so no core idles while work waits.
func (c *CPU) finish(j Job) error {
	c.busy--
	c.stats.Completed++
	if j.Done != nil {
		if err := j.Done(); err != nil {
			return err
		}
	}
	if len(c.ready) > 0 || len(c.mailbox) > 0 {
		return c.wake()
	}
	return nil
}

func (c *CPU) reject(j Job) error {
	c.stats.Rejected++
	if j.Reject == nil {
		return nil
	}
	return j.Reject()
}

// pop removes the first job. Clearing its slot lets the job be garbage
// collected.
func pop(q *[]Job) Job {
	j := (*q)[0]
	(*q)[0] = Job{}
	*q = (*q)[1:]
	return j
}
