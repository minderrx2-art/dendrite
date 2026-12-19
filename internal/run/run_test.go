package run_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"reflect"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"dendrite/internal/project"
	"dendrite/internal/run"
)

const ms = time.Millisecond

// pair is the specification's minimal pair, as in the project tests.
const pair = `version: 1
run: {mode: fixed, duration: 10ms, seed: 42, speed: 1}
entities:
  - {id: A, type: compute}
  - {id: B, type: compute}
links:
  - {id: ab, from: A, to: B, latency: 1ms}
workloads:
  - {at: 0ms, from: A, to: B, op: echo, payload: {text: hello}}
scenario: []
assertions:
  - {entity: B, at: 4ms, property: status, expected: running}
`

// edit returns the pair with each old string replaced by the next new one.
func edit(oldNew ...string) string {
	return strings.NewReplacer(oldNew...).Replace(pair)
}

func load(t *testing.T, src string) *project.Project {
	t.Helper()
	p, err := project.Load(fstest.MapFS{project.File: {Data: []byte(src)}})
	if err != nil {
		t.Fatal(err)
	}
	return p
}

// do runs src to its end and returns the report and the log.
func do(t *testing.T, src string) (run.Report, string) {
	t.Helper()
	var log bytes.Buffer
	rep, err := run.Run(context.Background(), load(t, src), &log)
	if err != nil {
		t.Fatalf("run: %v\nlog so far:\n%s", err, log.String())
	}
	return rep, log.String()
}

func TestPairReport(t *testing.T) {
	rep, log := do(t, pair)
	want := run.Report{
		Status: run.Passed, Duration: 10 * ms, Ended: 10 * ms, Seed: 42,
		Calls: run.Calls{Started: 1, Succeeded: 1, PeakInFlight: 1},
		Assertions: []run.Result{{
			Entity: "B", At: 4 * ms, Property: "status", Expected: "running",
			Observed: "running", Samples: 1, Passed: true,
		}},
	}
	if !reflect.DeepEqual(rep, want) {
		t.Errorf("report =\n%+v\nwant\n%+v", rep, want)
	}
	if !strings.Contains(log, "4 ms  trace 1  A ends echo call (m1): succeeded after 4 ms\n"+
		"4 ms  -        B status is running: held\n") {
		t.Errorf("log =\n%s\nwant the call to end at 4 ms, then the check", log)
	}
}

// The check runs in the observe phase, after everything else at its instant.
// The guide's observe lab is checked against these rows.
func TestAssertionSeesTheWholeInstant(t *testing.T) {
	for _, c := range []struct{ at, property, observed string }{
		{"0ms", "pending", "1"},
		{"0ms", "succeeded", "0"},
		{"3ms", "pending", "1"},
		{"3ms", "succeeded", "0"},
		{"4ms", "pending", "0"},
		{"4ms", "succeeded", "1"},
		{"6ms", "succeeded", "1"},
		{"2ms", "status", "running"},
	} {
		src := edit("{entity: B, at: 4ms, property: status",
			"{entity: A, at: "+c.at+", property: "+c.property)
		rep, _ := do(t, src)
		if got := rep.Assertions[0].Observed; got != c.observed {
			t.Errorf("A %s at %s = %s, want %s: the check must see every "+
				"event at its instant, the workload at 0 ms and the "+
				"settlement at 4 ms included",
				c.property, c.at, got, c.observed)
		}
	}
}

func TestFailedAssertionFailsTheRun(t *testing.T) {
	rep, log := do(t, edit(
		"{entity: B, at: 4ms, property: status, expected: running}",
		"{entity: A, at: 3ms, property: succeeded, expected: 1}"))
	if rep.Status != run.Failed || rep.Assertions[0].Passed {
		t.Errorf("status = %s, want failed: at 3 ms m2 has arrived but A "+
			"has not processed it, so nothing has succeeded yet", rep.Status)
	}
	if !strings.Contains(log, "3 ms  -        A succeeded is 0: expected 1\n") {
		t.Errorf("log =\n%s\nwant the failed check at 3 ms", log)
	}
}

func TestRefusedSendIsCounted(t *testing.T) {
	rep, log := do(t, edit("  - {id: B, type: compute}\n",
		"  - {id: B, type: compute}\n  - {id: C, type: compute}\n",
		"to: B, op", "to: C, op"))
	if rep.Status != run.Passed || rep.Calls.Refused != 1 ||
		rep.Calls.Started != 0 {
		t.Errorf("report = %+v, want passed, 1 refused and no call "+
			"started: a send with no link is a result, not an error", rep)
	}
	if !strings.Contains(log, "0 ms  -        A cannot send to C: no link\n") {
		t.Errorf("log =\n%s\nwant the refusal at 0 ms", log)
	}
}

func TestUnbuiltTypeIsInvalid(t *testing.T) {
	p := load(t, edit("{id: B, type: compute}", "{id: B, type: cache}"))
	want := `project.yaml: entities[1].type: "cache" is not built yet; ` +
		"this guide has compute"
	_, err := run.Run(context.Background(), p, nil)
	for _, err := range []error{err, run.Check(p)} {
		if !errors.Is(err, project.ErrInvalid) || err.Error() != want {
			t.Errorf("err = %v\nwant %s\nwrapping project.ErrInvalid: "+
				"Run and Check refuse it before the first event", err, want)
		}
	}
}

func TestUnfinishedCallsAreIncomplete(t *testing.T) {
	rep, _ := do(t, edit("duration: 10ms", "duration: 3ms",
		"at: 4ms", "at: 2ms"))
	if rep.Status != run.Passed || rep.Calls.Incomplete != 1 ||
		rep.Ended != 3*ms {
		t.Errorf("report = %+v, want passed at 3 ms with 1 incomplete "+
			"call: the run ended before m1 could settle", rep)
	}
}

// stopAt cancels the run as soon as the log mentions line.
type stopAt struct {
	bytes.Buffer
	line   string
	cancel context.CancelFunc
}

func (s *stopAt) Write(b []byte) (int, error) {
	if strings.Contains(string(b), s.line) {
		s.cancel()
	}
	return s.Buffer.Write(b)
}

func TestInterruptedRunNeverPasses(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	log := &stopAt{line: "echo reply (m2) arrives at A", cancel: cancel}
	rep, err := run.Run(ctx, load(t, pair), log)
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("err = %v, want context.Canceled", err)
	}
	if rep.Status != run.Interrupted || rep.Ended != 3*ms ||
		rep.Calls.Interrupted != 1 || rep.Calls.Incomplete != 0 {
		t.Errorf("report = %+v, want interrupted at 3 ms with m1 "+
			"interrupted: the loop stops between events", rep)
	}
	if a := rep.Assertions[0]; a.Passed || a.Samples != 0 {
		t.Errorf("assertion = %+v, want not passed and no samples: "+
			"the run never reached 4 ms", a)
	}
	end := "3 ms  trace 1  A ends echo call (m1): interrupted after 3 ms\n"
	if !strings.HasSuffix(log.String(), end) {
		t.Errorf("log =\n%s\nwant m1 to end as interrupted", log.String())
	}
}

func TestBurstIsNumberedInOrder(t *testing.T) {
	rep, log := do(t, edit("op: echo,", "op: echo, burst: 3,"))
	for i, id := range []string{"m1", "m2", "m3"} {
		line := fmt.Sprintf("0 ms  trace %d  A sends echo request (%s) to B", i+1, id)
		if !strings.Contains(log, line) {
			t.Errorf("log =\n%s\nwant %q: each request in a burst gets "+
				"its own ID and trace, in order", log, line)
		}
	}
	if rep.Calls.Started != 3 || rep.Calls.Succeeded != 3 ||
		rep.Calls.PeakInFlight != 3 {
		t.Errorf("calls = %+v, want 3 started, 3 succeeded, "+
			"3 in flight at once", rep.Calls)
	}
}

func TestSameProjectSameReport(t *testing.T) {
	src := edit("op: echo,", "op: echo, burst: 50,")
	rep1, log1 := do(t, src)
	rep2, log2 := do(t, src)
	if !reflect.DeepEqual(rep1, rep2) || log1 != log2 {
		t.Errorf("two runs of one project differ: a run must be repeatable")
	}
}

func ExampleRun() {
	p, err := project.Load(os.DirFS("../../examples/pair"))
	if err != nil {
		fmt.Println(err)
		return
	}
	rep, err := run.Run(context.Background(), p, os.Stdout)
	if err != nil {
		fmt.Println(err)
		return
	}
	fmt.Printf("%s: %d of %d calls succeeded, %d in flight at most\n",
		rep.Status, rep.Calls.Succeeded, rep.Calls.Started,
		rep.Calls.PeakInFlight)
	// Output:
	// 0 ms  trace 1  A sends echo request (m1) to B
	// 1 ms  trace 1  echo request (m1) arrives at B
	// 2 ms  trace 1  B finishes echo request (m1)
	// 2 ms  trace 1  B sends echo reply (m2, answers m1) to A
	// 3 ms  trace 1  echo reply (m2) arrives at A
	// 4 ms  trace 1  A finishes echo reply (m2)
	// 4 ms  trace 1  A ends echo call (m1): succeeded after 4 ms
	// 4 ms  -        B status is running: held
	// passed: 1 of 1 calls succeeded, 1 in flight at most
}
