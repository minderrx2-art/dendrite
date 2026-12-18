// Package acceptance_test holds the native path to its promises. It builds
// the dendrite command once and runs it as a person or a script would.
package acceptance_test

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

var dendrite string // the built command

// TestMain builds the command into a temporary folder, runs the tests,
// then removes the folder.
func TestMain(m *testing.M) {
	dir, err := os.MkdirTemp("", "dendrite-acceptance")
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	dendrite = filepath.Join(dir, "dendrite")
	if runtime.GOOS == "windows" {
		dendrite += ".exe"
	}
	build := exec.Command("go", "build", "-o", dendrite,
		"dendrite/cmd/dendrite")
	build.Stderr = os.Stderr
	code := 1
	if err := build.Run(); err == nil {
		code = m.Run()
	}
	os.RemoveAll(dir)
	os.Exit(code)
}

// command runs dendrite with args and returns what a script would see.
func command(t *testing.T, args ...string) (code int, stdout, stderr string) {
	t.Helper()
	var out, errs bytes.Buffer
	cmd := exec.Command(dendrite, args...)
	cmd.Stdout, cmd.Stderr = &out, &errs
	err := cmd.Run()
	var exit *exec.ExitError
	switch {
	case errors.As(err, &exit):
		code = exit.ExitCode()
	case err != nil:
		t.Fatal(err)
	}
	return code, out.String(), errs.String()
}

// pair writes the minimal pair, changed by each old, new pair of edits, to
// a folder of its own and returns the folder.
func pair(t *testing.T, edits ...string) string {
	t.Helper()
	b, err := os.ReadFile("../examples/pair/project.yaml")
	if err != nil {
		t.Fatal(err)
	}
	src := string(b)
	for i := 0; i+1 < len(edits); i += 2 {
		if strings.Count(src, edits[i]) != 1 {
			t.Fatalf("%q is not in the pair exactly once", edits[i])
		}
		src = strings.Replace(src, edits[i], edits[i+1], 1)
	}
	dir := t.TempDir()
	err = os.WriteFile(filepath.Join(dir, "project.yaml"), []byte(src),
		0o644)
	if err != nil {
		t.Fatal(err)
	}
	return dir
}

// workload is the pair's only workload row.
const workload = "  - {at: 0ms, from: A, to: B, op: echo, " +
	"payload: {text: hello}}\n"

// TestFirstMessage: the first message keeps its timeline. The call
// succeeds at 4 ms.
func TestFirstMessage(t *testing.T) {
	code, stdout, _ := command(t, "run", "../examples/pair")
	want := `0 ms  t1  A sends m1 to B · echo request
1 ms  t1  m1 arrives at B
2 ms  t1  B finishes m1
2 ms  t1  B sends m2 to A · echo reply
3 ms  t1  m2 arrives at A
4 ms  t1  A finishes m2
4 ms  t1  A ends m1: succeeded after 4 ms
4 ms  -  B status is running: held
passed after 10 ms: 1 of 1 calls succeeded, 1 in flight at most
`
	if code != 0 || stdout != want {
		t.Errorf("exit %d, stdout:\n%s\nwant exit 0, stdout:\n%s", code,
			stdout, want)
	}
}

// TestLongerLinks: with 3 ms links, each crossing takes 3 ms, and the call
// succeeds at 3 + 1 + 3 + 1 = 8 ms.
func TestLongerLinks(t *testing.T) {
	dir := pair(t, "latency: 1ms", "latency: 3ms")
	_, stdout, _ := command(t, "run", dir)
	if want := "8 ms  t1  A ends m1: succeeded after 8 ms\n"; !strings.
		Contains(stdout, want) {
		t.Errorf("stdout:\n%s\nwant a line %q", stdout, want)
	}
}

// TestNoWorkloadNoMessages: without its workload, the pair is silent.
func TestNoWorkloadNoMessages(t *testing.T) {
	dir := pair(t, "workloads:\n"+workload, "workloads: []\n")
	_, stdout, _ := command(t, "run", dir)
	want := "4 ms  -  B status is running: held\n" +
		"passed after 10 ms: 0 of 0 calls succeeded, 0 in flight at most\n"
	if stdout != want {
		t.Errorf("stdout:\n%s\nwant:\n%s", stdout, want)
	}
}

// TestUnconnectedSendIsRefused: A can only send over a link, so a send to a
// service it is not linked to is refused, and no call starts.
func TestUnconnectedSendIsRefused(t *testing.T) {
	dir := pair(t,
		"  - {id: B, type: compute}\n",
		"  - {id: B, type: compute}\n  - {id: C, type: compute}\n",
		"to: B, op: echo", "to: C, op: echo")
	_, stdout, _ := command(t, "run", dir)
	if want := "0 ms  -  A cannot send to C: no link\n"; !strings.
		Contains(stdout, want) {
		t.Errorf("stdout:\n%s\nwant a line %q", stdout, want)
	}
	_, stdout, _ = command(t, "test", dir, "--json")
	var rep struct {
		Calls struct{ Started, Refused int }
	}
	if err := json.Unmarshal([]byte(stdout), &rep); err != nil ||
		rep.Calls.Started != 0 || rep.Calls.Refused != 1 {
		t.Errorf("report %+v, %v; want 0 started, 1 refused", rep, err)
	}
}

// TestExitCodes: each code happens when it should, and a failure explains
// itself on stderr only.
func TestExitCodes(t *testing.T) {
	huge := pair(t, workload, "  - {at: 0ms, from: A, to: B, op: echo, "+
		"burst: 300000}\n")
	cases := []struct {
		name   string
		args   []string
		code   int
		stderr string // its first line
	}{
		{"passed", []string{"test", "../examples/pair"}, 0, ""},
		{"an assertion failed", []string{"test", "../examples/early"}, 1, ""},
		{"bad usage", nil, 2,
			"usage: dendrite validate DIR | run DIR | test DIR [--json]"},
		{"invalid project", []string{"validate", "../examples/broken"}, 2,
			`../examples/broken/project.yaml: workloads[0].to: ` +
				`unknown entity "C"`},
		{"engine limit", []string{"test", huge}, 3,
			"dendrite: A calls B ×300000 at 0 ms: engine: limit reached: " +
				"500000 pending events"},
	}
	for _, c := range cases {
		code, stdout, stderr := command(t, c.args...)
		first, _, _ := strings.Cut(stderr, "\n")
		if code != c.code || first != c.stderr ||
			(c.code > 1 && stdout != "") {
			t.Errorf("%s: exit %d, stderr %q, stdout %q\nwant exit %d, "+
				"stderr %q", c.name, code, first, stdout, c.code, c.stderr)
		}
	}
}

// TestCtrlCExits130: one Ctrl-C during a run stops it at its next event,
// and the command reports and exits 130. The run cannot finish first: the
// test stops reading stdout until the command says it heard Ctrl-C.
func TestCtrlCExits130(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("Windows cannot send Ctrl-C to another process")
	}
	dir := pair(t, workload, "  - {at: 0ms, from: A, to: B, op: echo, "+
		"burst: 5000}\n")
	cmd := exec.Command(dendrite, "run", dir)
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	out, errs := bufio.NewReader(stdout), bufio.NewReader(stderr)
	if _, err := out.ReadString('\n'); err != nil {
		t.Fatal(err)
	}
	if err := cmd.Process.Signal(os.Interrupt); err != nil {
		t.Fatal(err)
	}
	if line, _ := errs.ReadString('\n'); !strings.HasPrefix(line,
		"dendrite: interrupted; stopping") {
		t.Fatalf("stderr %q; want the interrupt's first line", line)
	}
	rest, _ := io.ReadAll(out)
	io.Copy(io.Discard, errs)
	err = cmd.Wait()
	lines := strings.Split(strings.TrimSpace(string(rest)), "\n")
	want := "interrupted after 0 ms: 0 of 5000 calls succeeded, " +
		"5000 in flight at most"
	if code := cmd.ProcessState.ExitCode(); code != 130 ||
		lines[len(lines)-1] != want {
		t.Errorf("exit %d (%v), stdout ends %q\nwant exit 130, %q", code,
			err, lines[len(lines)-1], want)
	}
}

// TestBurstPeak: a burst of 5,000 requests puts 5,000 root calls in flight
// at once, and the report says so.
func TestBurstPeak(t *testing.T) {
	code, stdout, _ := command(t, "test", "../examples/burst", "--json")
	var rep struct {
		Calls struct {
			PeakInFlight int `json:"peak_in_flight"`
		}
	}
	if err := json.Unmarshal([]byte(stdout), &rep); err != nil || code != 0 ||
		rep.Calls.PeakInFlight != 5000 {
		t.Errorf("exit %d, report %+v, %v; want exit 0 and a peak of 5000",
			code, rep, err)
	}
}
