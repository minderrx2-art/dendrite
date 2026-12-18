//go:build unix

package main

import (
	"bufio"
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
)

// TestMain lets a test run this binary as the dendrite command: with
// DENDRITE_MAIN set, the test binary runs main instead of the tests.
func TestMain(m *testing.M) {
	if os.Getenv("DENDRITE_MAIN") == "1" {
		main()
	}
	os.Exit(m.Run())
}

// busy is a project whose run prints far more than a pipe holds.
const busy = `version: 1
run: {mode: fixed, duration: 10s, seed: 1, speed: 1}
entities:
  - {id: A, type: compute}
  - {id: B, type: compute}
links:
  - {id: ab, from: A, to: B, latency: 1ms}
workloads:
  - {at: 0ms, from: A, to: B, op: echo, burst: 5000}
scenario: []
assertions: []
`

// child is the dendrite command running in a process of its own.
type child struct {
	cmd    *exec.Cmd
	stdout *bufio.Reader
	stderr *bufio.Reader
}

// start runs "dendrite run" on the busy project and waits for its first
// line. The test then stops reading stdout, so once the pipe is full the
// run waits inside an event: it cannot finish before the signal lands.
func start(t *testing.T) *child {
	t.Helper()
	dir := t.TempDir()
	err := os.WriteFile(filepath.Join(dir, "project.yaml"), []byte(busy),
		0o644)
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command(os.Args[0], "run", dir)
	cmd.Env = append(os.Environ(), "DENDRITE_MAIN=1")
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
	c := &child{cmd, bufio.NewReader(stdout), bufio.NewReader(stderr)}
	if line, err := c.stdout.ReadString('\n'); err != nil {
		t.Fatalf("no first line: %q, %v", line, err)
	}
	return c
}

// interrupt sends Ctrl-C and waits until the child says it heard it. The
// child cancels the run before it says so.
func (c *child) interrupt(t *testing.T) {
	t.Helper()
	if err := c.cmd.Process.Signal(os.Interrupt); err != nil {
		t.Fatal(err)
	}
	line, err := c.stderr.ReadString('\n')
	if !strings.HasPrefix(line, "dendrite: interrupted; stopping") {
		t.Fatalf("stderr %q, %v; want the interrupt's first line", line,
			err)
	}
}

// finish reads the rest of both streams, then waits for the child.
func (c *child) finish() (stdout, stderr string, err error) {
	out, _ := io.ReadAll(c.stdout)
	errs, _ := io.ReadAll(c.stderr)
	return string(out), string(errs), c.cmd.Wait()
}

// TestCtrlCStopsTheRun sends one Ctrl-C while the burst row is sending.
// The row is one event, so the run finishes it, then stops before the next
// event: every call is open, and every one is interrupted.
func TestCtrlCStopsTheRun(t *testing.T) {
	c := start(t)
	c.interrupt(t)
	stdout, stderr, err := c.finish()
	var exit *exec.ExitError
	if !errors.As(err, &exit) || exit.ExitCode() != exitInterrupted {
		t.Fatalf("wait: %v; want exit 130", err)
	}
	lines := strings.Split(strings.TrimSpace(stdout), "\n")
	want := "interrupted after 0 ms: 0 of 5000 calls succeeded, " +
		"5000 in flight at most"
	if last := lines[len(lines)-1]; last != want {
		t.Errorf("stdout ends %q\nwant %q", last, want)
	}
	if want = "dendrite: interrupted, so nothing was proved\n"; stderr !=
		want {
		t.Errorf("stderr then %q, want %q", stderr, want)
	}
}

// TestSecondCtrlCQuits sends a second Ctrl-C while the run is still stuck
// on a full pipe. The default action ends the process at once.
func TestSecondCtrlCQuits(t *testing.T) {
	c := start(t)
	c.interrupt(t)
	if err := c.cmd.Process.Signal(os.Interrupt); err != nil {
		t.Fatal(err)
	}
	_, _, err := c.finish()
	status, _ := c.cmd.ProcessState.Sys().(syscall.WaitStatus)
	if !status.Signaled() || status.Signal() != syscall.SIGINT {
		t.Errorf("wait: %v; want the process ended by the second "+
			"Ctrl-C itself, as a shell shows with exit 130", err)
	}
}
