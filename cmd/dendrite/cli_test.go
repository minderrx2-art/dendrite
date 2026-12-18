package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"testing/fstest"

	"dendrite/internal/engine"
	"dendrite/internal/project"
	"dendrite/internal/run"
)

// TestExitCodes checks exitCode on each thing a command can produce.
func TestExitCodes(t *testing.T) {
	_, invalid := project.Load(fstest.MapFS{}) // no project.yaml
	limit := fmt.Errorf("%w: 500000 pending events", engine.ErrLimit)
	failed := run.Report{Status: run.Failed}
	cases := []struct {
		name string
		rep  run.Report
		err  error
		want int
		rule string
	}{
		{"passed", run.Report{Status: run.Passed}, nil, exitOK,
			"a run whose assertions all held exits 0"},
		{"an assertion failed", failed, nil, exitAssertion,
			"a run that reached its end with a failed assertion exits 1"},
		{"validated", run.Report{}, nil, exitOK,
			"validate has no report, and no error means exit 0"},
		{"invalid project", run.Report{}, invalid, exitUsage,
			"a project that cannot run exits 2: its error wraps " +
				"project.ErrInvalid, so test it with errors.Is, not =="},
		{"engine limit", run.Report{}, limit, exitInfra,
			"any other error is Dendrite's failure and exits 3, " +
				"even though the report is empty"},
		{"interrupted", run.Report{Status: run.Interrupted},
			context.Canceled, exitInterrupted,
			"an interrupted run exits 130; Run also returns ctx's error, " +
				"so check the status before the error"},
		{"interrupted after a failed assertion",
			run.Report{Status: run.Interrupted, Assertions: []run.Result{
				{Entity: "A", Samples: 1, Passed: false}}},
			context.Canceled, exitInterrupted,
			"an interrupted run proves nothing, so it exits 130 even " +
				"after an assertion failed"},
	}
	for _, c := range cases {
		if got := exitCode(c.rep, c.err); got != c.want {
			t.Errorf("%s: exit %d, want %d: %s",
				c.name, got, c.want, c.rule)
		}
	}
}

// dendrite runs the command as a script would and returns what it saw.
func dendrite(ctx context.Context, args ...string) (
	code int, stdout, stderr string,
) {
	var out, errs bytes.Buffer
	code = cli(ctx, args, &out, &errs)
	return code, out.String(), errs.String()
}

// TestUsage checks that every mistake in a command line exits 2 and
// explains itself on stderr, leaving stdout empty.
func TestUsage(t *testing.T) {
	ctx := context.Background()
	for _, args := range [][]string{
		nil,
		{"launch", "pair"},
		{"validate"},
		{"run", "pair", "other"},
		{"run", "pair", "--json"}, // only test reports JSON
		{"test", "--verbose", "pair"},
	} {
		code, stdout, stderr := dendrite(ctx, args...)
		if code != exitUsage || stdout != "" || stderr == "" {
			t.Errorf("dendrite %s: exit %d, stdout %q, stderr %q; "+
				"want exit 2 and the reason on stderr only",
				strings.Join(args, " "), code, stdout, stderr)
		}
	}
	if code, stdout, _ := dendrite(ctx, "help"); code != exitOK ||
		!strings.HasPrefix(stdout, "usage:") {
		t.Errorf("dendrite help: exit %d, stdout %q", code, stdout)
	}
}

// TestCommands runs each command on the examples and checks the exit
// code and where each line went.
func TestCommands(t *testing.T) {
	ctx := context.Background()
	cases := []struct {
		args   []string
		code   int
		stdout string // the last line of stdout
		stderr string // the first line of stderr
	}{
		{[]string{"validate", "../../examples/pair"}, exitOK,
			"../../examples/pair is valid", ""},
		{[]string{"run", "../../examples/pair"}, exitOK,
			"passed after 10 ms: 1 of 1 calls succeeded, " +
				"1 in flight at most", ""},
		{[]string{"test", "../../examples/early"}, exitAssertion,
			"failed after 10 ms: 1 of 1 calls succeeded, " +
				"1 in flight at most", ""},
		{[]string{"validate", "../../examples/broken"}, exitUsage, "",
			`../../examples/broken/project.yaml: workloads[0].to: ` +
				`unknown entity "C"`},
		{[]string{"test", "../../examples/missing"}, exitUsage, "",
			"../../examples/missing/project.yaml: " +
				"not found: is this a project folder?"},
	}
	for _, c := range cases {
		code, stdout, stderr := dendrite(ctx, c.args...)
		lines := strings.Split(strings.TrimSpace(stdout), "\n")
		last := lines[len(lines)-1]
		first, _, _ := strings.Cut(stderr, "\n")
		if code != c.code || last != c.stdout || first != c.stderr {
			t.Errorf("dendrite %s:\nexit %d, stdout ends %q, stderr %q"+
				"\nwant exit %d, %q, %q", strings.Join(c.args, " "),
				code, last, first, c.code, c.stdout, c.stderr)
		}
	}
}

// TestRunPrintsTheTimeline checks that run shows every event, and test
// only the results.
func TestRunPrintsTheTimeline(t *testing.T) {
	ctx := context.Background()
	_, stdout, _ := dendrite(ctx, "run", "../../examples/pair")
	if want := "4 ms  t1  A ends m1: succeeded after 4 ms\n"; !strings.
		Contains(stdout, want) {
		t.Errorf("run printed:\n%s\nwant a line %q", stdout, want)
	}
	_, stdout, _ = dendrite(ctx, "test", "../../examples/early")
	want := "at 3 ms, A succeeded is 0: expected 1\n" +
		"failed after 10 ms: 1 of 1 calls succeeded, 1 in flight at most\n"
	if stdout != want {
		t.Errorf("test printed:\n%s\nwant:\n%s", stdout, want)
	}
}

// TestJSONIsTheReport checks that test --json prints the report and
// nothing else, so a script can parse stdout.
func TestJSONIsTheReport(t *testing.T) {
	ctx := context.Background()
	code, stdout, stderr := dendrite(ctx,
		"test", "../../examples/early", "--json")
	var rep run.Report
	if err := json.Unmarshal([]byte(stdout), &rep); err != nil {
		t.Fatalf("stdout is not one JSON report: %v\n%s", err, stdout)
	}
	if code != exitAssertion || stderr != "" || rep.Status != run.Failed ||
		rep.Assertions[0].Observed != "0" {
		t.Errorf("exit %d, stderr %q, report %+v", code, stderr, rep)
	}
}

// TestCancelledRunExits130 runs with a context that is already cancelled,
// as if Ctrl-C came before the first event.
func TestCancelledRunExits130(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	code, stdout, stderr := dendrite(ctx, "test", "../../examples/pair")
	want := "at 4 ms, B status was not checked: the run stopped first\n" +
		"interrupted after 0 ms: 0 of 0 calls succeeded, 0 in flight at most\n"
	if code != exitInterrupted || stdout != want ||
		stderr != "dendrite: interrupted, so nothing was proved\n" {
		t.Errorf("exit %d\nstdout:\n%s\nstderr: %q", code, stdout, stderr)
	}
}
