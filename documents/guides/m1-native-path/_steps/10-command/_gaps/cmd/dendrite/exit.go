package main

import (
	"dendrite/internal/run"
)

// Exit codes are part of Dendrite's contract: scripts and CI read them.
const (
	exitOK          = 0   // the command did what was asked
	exitAssertion   = 1   // the run reached its end, and an assertion failed
	exitUsage       = 2   // bad usage, or a project that cannot run
	exitInfra       = 3   // Dendrite itself could not do the work
	exitInterrupted = 130 // stopped by Ctrl-C: 128 + SIGINT, signal 2
)

// exitCode turns what a command produced into an exit code. An interrupted
// run proved nothing, whatever else went wrong, so that comes first. After
// any other error there are no results to judge.
//
// TODO(you): return one of the five codes above. The tests in
// cli_test.go name each case. Order matters: an interrupted run also
// returns an error, and a project's error wraps project.ErrInvalid.
func exitCode(rep run.Report, err error) int {
	return exitOK
}
