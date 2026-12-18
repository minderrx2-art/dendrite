// Package run turns a checked project into one run of the simulator, and
// the run into a report. It knows projects and services, and nothing about
// terminals: the command, the tests and any later server share it.
package run

import (
	"context"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"

	"dendrite/internal/calls"
	"dendrite/internal/engine"
	"dendrite/internal/entity"
	"dendrite/internal/model"
	"dendrite/internal/network"
	"dendrite/internal/project"
)

// How a run ended.
const (
	Passed      = "passed"      // it reached its end, and every assertion held
	Failed      = "failed"      // it reached its end, and an assertion did not
	Interrupted = "interrupted" // it stopped early, so nothing was proved
)

// Report is what one run produced. Its JSON is what dendrite test --json
// prints. Times are virtual nanoseconds.
type Report struct {
	Status     string        `json:"status"`
	Duration   time.Duration `json:"duration_ns"` // how long it was to run
	Ended      time.Duration `json:"ended_ns"`    // how far it got
	Seed       int64         `json:"seed"`
	Calls      Calls         `json:"calls"`
	Assertions []Result      `json:"assertions"`
}

// Calls counts what happened to the root calls the workloads made.
type Calls struct {
	Started      uint64 `json:"started"`
	Succeeded    uint64 `json:"succeeded"`
	Failed       uint64 `json:"failed"`
	TimedOut     uint64 `json:"timed_out"`
	Interrupted  uint64 `json:"interrupted"`
	Incomplete   int    `json:"incomplete"` // pending when the run ended
	Refused      int    `json:"refused"`    // sends with no link: no call
	Wasted       uint64 `json:"wasted"`     // answers processed too late
	PeakInFlight int    `json:"peak_in_flight"`
}

// Result is one assertion and what the run saw.
type Result struct {
	Entity   string        `json:"entity"`
	At       time.Duration `json:"at_ns"`
	Property string        `json:"property"`
	Expected string        `json:"expected"`
	Observed string        `json:"observed"`
	Samples  int           `json:"samples"` // 0 if the run stopped first
	Passed   bool          `json:"passed"`
}

// runner is one run while it is being built and run.
type runner struct {
	world  *entity.World
	log    io.Writer
	report Report
}

// Run builds the world p describes, runs it to its end and reports what
// happened. log, if not nil, gets a line for everything that happens to a
// message. If ctx is cancelled, Run stops between events, ends every
// pending call as interrupted and returns the report so far with ctx's
// error. A project this guide cannot build returns an error that wraps
// project.ErrInvalid; any other error means the run itself broke.
func Run(ctx context.Context, p *project.Project, log io.Writer) (
	Report, error,
) {
	r, err := build(p, log)
	if err != nil {
		return Report{}, err
	}
	w := r.world
	err = w.Engine.Run(ctx, r.report.Duration)
	switch {
	case err != nil && ctx.Err() != nil:
		r.report.Status = Interrupted
		if ierr := w.Calls.Interrupt(); ierr != nil {
			return Report{}, ierr
		}
	case err != nil:
		return Report{}, err
	case r.failed():
		r.report.Status = Failed
	default:
		r.report.Status = Passed
	}
	s := w.Calls.Stats()
	r.report.Ended = w.Engine.Now()
	r.report.Calls.Started, r.report.Calls.Succeeded = s.Started, s.Succeeded
	r.report.Calls.Failed, r.report.Calls.TimedOut = s.Failed, s.TimedOut
	r.report.Calls.Interrupted, r.report.Calls.Wasted = s.Interrupted, s.Wasted
	r.report.Calls.Incomplete = w.Calls.Pending()
	r.report.Calls.PeakInFlight = s.PeakRoots
	return r.report, err
}

// Check builds the world p describes without running it, to find what the
// loader cannot: a type this guide has no handler for yet.
func Check(p *project.Project) error {
	_, err := build(p, nil)
	return err
}

// build makes the world, then schedules every workload and assertion. A
// type with no handler yet is reported like any other project mistake.
func build(p *project.Project, log io.Writer) (*runner, error) {
	w := entity.NewWorld(engine.New(engine.Limits{}))
	r := &runner{world: w, log: log, report: Report{
		Duration:   time.Duration(p.Run.Duration),
		Seed:       p.Run.Seed,
		Assertions: make([]Result, len(p.Assertions)),
	}}
	if log != nil {
		w.Log = r.logf
	}
	var unbuilt []project.Diagnostic
	for i, e := range p.Entities {
		_, err := w.Add(e.ID, e.Type, config(e.Config))
		if errors.Is(err, entity.ErrType) {
			unbuilt = append(unbuilt, project.Diagnostic{
				Path: fmt.Sprintf("entities[%d].type", i),
				Message: fmt.Sprintf("%q is not built yet; this guide has %s",
					e.Type, strings.Join(entity.Types(), ", ")),
			})
			continue
		}
		if err != nil {
			return nil, err
		}
	}
	if len(unbuilt) > 0 {
		return nil, &project.Error{Diagnostics: unbuilt}
	}
	for _, l := range p.Links {
		c := network.Config{
			Latency: time.Duration(l.Latency), Bandwidth: l.Bandwidth,
		}
		if err := w.Connect(l.From, l.To, c); err != nil {
			return nil, err
		}
	}
	for _, wl := range p.Workloads {
		if err := r.workload(wl); err != nil {
			return nil, err
		}
	}
	for i, a := range p.Assertions {
		if err := r.assertion(i, a); err != nil {
			return nil, err
		}
	}
	return r, nil
}

// config starts from the defaults and applies what the project wrote.
func config(c project.Config) entity.Config {
	cfg := entity.Defaults()
	if c.Cores != nil {
		cfg.Cores = *c.Cores
	}
	if c.Mailbox != nil {
		cfg.Mailbox = *c.Mailbox
	}
	if c.Cost != nil {
		cfg.Cost = time.Duration(*c.Cost)
	}
	return cfg
}

// workload schedules one event that makes a row's calls, in order, in the
// arrive phase. A send the network refuses is a result of the model, not a
// broken run: it is counted and the run goes on.
func (r *runner) workload(wl project.Workload) error {
	count, timeout := 1, time.Second
	if wl.Burst != nil {
		count = *wl.Burst
	}
	if wl.Timeout != nil {
		timeout = time.Duration(*wl.Timeout)
	}
	ask := calls.Ask{
		From: wl.From, To: wl.To, Op: wl.Op, Payload: wl.JSON,
		Timeout: timeout,
	}
	label := fmt.Sprintf("%s calls %s ×%d", wl.From, wl.To, count)
	at := time.Duration(wl.At)
	return r.world.Engine.Schedule(at, engine.PhaseArrive, label, func() error {
		for range count {
			_, err := r.world.Call(ask)
			if errors.Is(err, network.ErrNotNeighbour) {
				r.report.Calls.Refused++
				r.logf(r.world.Engine.Now(), "-",
					wl.From+" cannot send to "+wl.To+": no link")
				continue
			}
			if err != nil {
				return err
			}
		}
		return nil
	})
}

// assertion schedules a check in the observe phase, the last of its
// instant, so it sees everything that happens at that instant.
func (r *runner) assertion(i int, a project.Assertion) error {
	at := time.Duration(a.At)
	r.report.Assertions[i] = Result{
		Entity: a.Entity, At: at, Property: a.Property, Expected: a.Expected,
	}
	label := "check " + a.Entity + " " + a.Property
	observe := func() error {
		res := &r.report.Assertions[i]
		res.Observed, res.Samples = r.observe(a.Entity, a.Property), 1
		res.Passed = res.Observed == res.Expected
		verdict := "held"
		if !res.Passed {
			verdict = "expected " + res.Expected
		}
		r.logf(at, "-", fmt.Sprintf("%s %s is %s: %s",
			a.Entity, a.Property, res.Observed, verdict))
		return nil
	}
	return r.world.Engine.Schedule(at, engine.PhaseObserve, label, observe)
}

// statuses maps the counting properties to the call status they count.
var statuses = map[string]calls.Status{
	"pending": calls.Pending, "succeeded": calls.Succeeded,
	"failed": calls.Failed, "timed_out": calls.TimedOut,
}

// observe reads one property of one entity now. Every service here is
// running: nothing in this guide can stop one.
func (r *runner) observe(id, property string) string {
	if property == "status" {
		return "running"
	}
	want, n := statuses[property], 0
	for _, c := range r.world.Calls.Calls() {
		if c.Caller == id && c.Parent == "" && c.Status == want {
			n++
		}
	}
	return strconv.Itoa(n)
}

func (r *runner) failed() bool {
	for _, a := range r.report.Assertions {
		if !a.Passed {
			return true
		}
	}
	return false
}

func (r *runner) logf(at model.Time, trace, line string) {
	if r.log != nil {
		fmt.Fprintf(r.log, "%-5s %s  %s\n", model.Format(at), trace, line)
	}
}
