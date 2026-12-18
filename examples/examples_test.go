// Package examples_test runs the burst examples and checks every number the
// guide gives for them.
package examples_test

import (
	"bytes"
	"context"
	"io"
	"os"
	"strings"
	"testing"

	"dendrite/internal/model"
	"dendrite/internal/project"
	"dendrite/internal/run"
)

func load(t *testing.T, dir string) *project.Project {
	t.Helper()
	p, err := project.Load(os.DirFS(dir))
	if err != nil {
		t.Fatal(err)
	}
	return p
}

// report runs p. log is an io.Writer, not a *bytes.Buffer: a nil
// *bytes.Buffer in an io.Writer is not a nil writer, and Run would use it.
func report(t *testing.T, p *project.Project, log io.Writer) run.Report {
	t.Helper()
	rep, err := run.Run(context.Background(), p, log)
	if err != nil {
		t.Fatal(err)
	}
	return rep
}

// TestBurstPeak is the native path's evidence under load: one burst row
// puts 5,000 root calls in flight at once, however B copes with them.
func TestBurstPeak(t *testing.T) {
	for _, dir := range []string{"burst", "roomy"} {
		rep := report(t, load(t, dir), nil)
		held := rep.Assertions[0].Passed
		if rep.Calls.PeakInFlight != 5000 || !held || rep.Status != run.Passed {
			t.Errorf("%s: peak %d in flight, A pending at 0 ms held: %v; "+
				"want 5000, true", dir, rep.Calls.PeakInFlight, held)
		}
	}
}

// TestBurstOutcomes checks how the 5,000 calls end. Every call that starts
// ends exactly one way, so the outcomes add up to 5,000.
func TestBurstOutcomes(t *testing.T) {
	cases := []struct {
		dir  string
		want run.Calls
		why  string
	}{
		{"burst", run.Calls{Started: 5000, Failed: 1997, TimedOut: 3003,
			Wasted: 3003, PeakInFlight: 5000},
			"B refuses 4,899 at once; A spends 1 ms on each answer, " +
				"failures first, so 1,997 fail before 2 s and the rest " +
				"time out, B's 101 replies among them"},
		{"roomy", run.Calls{Started: 5000, Succeeded: 1996, TimedOut: 3004,
			Wasted: 1, PeakInFlight: 5000},
			"B serves one request per ms; A finishes replies at 4 ms, " +
				"5 ms, … 1,999 ms, and the deadline at 2 s ends the rest"},
	}
	for _, c := range cases {
		got := report(t, load(t, c.dir), nil).Calls
		ended := got.Succeeded + got.Failed + got.TimedOut + got.Interrupted +
			uint64(got.Incomplete)
		if got != c.want || ended != got.Started {
			t.Errorf("%s:\ngot  %+v\nwant %+v\n%s", c.dir, got, c.want, c.why)
		}
	}
}

// TestBurstLog counts lines of the run's log that the guide quotes.
func TestBurstLog(t *testing.T) {
	cases := []struct {
		dir, line string
		want      int
		what      string
	}{
		{"burst", "B turns m", 4899, "requests B refuses"},
		{"burst", "is late: dropped", 0, "answers after 2 s"},
		{"burst", "5002 ms t101  A finishes m10000", 1, "A's last answer"},
		{"roomy", "B turns m", 0, "requests B refuses"},
		{"roomy", "is late: dropped", 3003, "answers after 2 s"},
		{"roomy", "5001 ms t5000  B finishes m5000", 1, "B's last request"},
	}
	for _, c := range cases {
		var log bytes.Buffer
		report(t, load(t, c.dir), &log)
		if got := strings.Count(log.String(), c.line); got != c.want {
			t.Errorf("%s, %s: %d lines with %q, want %d", c.dir, c.what,
				got, c.line, c.want)
		}
	}
}

// instants is what A's calls look like at each instant of the two runs:
// pending, succeeded, failed and timed out.
var instants = []struct {
	dir, at                              string
	pending, succeeded, failed, timedOut string
}{
	{"burst", "0ms", "5000", "0", "0", "0"},
	{"burst", "1ms", "5000", "0", "0", "0"},
	{"burst", "2ms", "5000", "0", "0", "0"},
	{"burst", "3ms", "4999", "0", "1", "0"},
	{"burst", "1999ms", "3003", "0", "1997", "0"},
	{"burst", "2000ms", "0", "0", "1997", "3003"},
	{"roomy", "0ms", "5000", "0", "0", "0"},
	{"roomy", "1ms", "5000", "0", "0", "0"},
	{"roomy", "4ms", "4999", "1", "0", "0"},
	{"roomy", "1999ms", "3004", "1996", "0", "0"},
	{"roomy", "2000ms", "0", "1996", "0", "3004"},
}

// TestCallsOverTime checks A's calls at each instant of the table above,
// with assertions in place of the project's own.
func TestCallsOverTime(t *testing.T) {
	for _, dir := range []string{"burst", "roomy"} {
		p := load(t, dir)
		p.Assertions = nil
		for _, row := range instants {
			if row.dir != dir {
				continue
			}
			at, err := model.ParseDuration(row.at)
			if err != nil {
				t.Fatal(err)
			}
			for property, want := range map[string]string{
				"pending": row.pending, "succeeded": row.succeeded,
				"failed": row.failed, "timed_out": row.timedOut,
			} {
				p.Assertions = append(p.Assertions, project.Assertion{
					Entity: "A", At: project.Duration(at),
					Property: property, Expected: want,
				})
			}
		}
		for _, a := range report(t, p, nil).Assertions {
			if !a.Passed {
				t.Errorf("%s at %s: A's %s calls = %s, want %s", dir,
					model.Format(a.At), a.Property, a.Observed, a.Expected)
			}
		}
	}
}
