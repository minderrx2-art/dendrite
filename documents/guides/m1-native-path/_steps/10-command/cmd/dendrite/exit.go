package main

import (
	"errors"

	"dendrite/internal/project"
	"dendrite/internal/run"
)

// Exit codes. Scripts and CI read them, so they are part of Dendrite's
// contract, as much as the project format is.
const (
	exitOK          = 0   // the command did what was asked
	exitAssertion   = 1   // the run reached its end, and an assertion failed
	exitUsage       = 2   // bad usage, or a project that cannot run
	exitInfra       = 3   // Dendrite itself could not do the work
	exitInterrupted = 130 // stopped by Ctrl-C: 128 + SIGINT, signal 2
)

// exitCode turns what a command produced into the code a script reads. An
// interrupted run proved nothing, whatever else went wrong, so that comes
// first. An error means there are no results to judge. Only a run that
// reached its end has assertions to count.
func exitCode(rep run.Report, err error) int {
	switch {
	case rep.Status == run.Interrupted:
		return exitInterrupted
	case errors.Is(err, project.ErrInvalid):
		return exitUsage
	case err != nil:
		return exitInfra
	case rep.Status == run.Failed:
		return exitAssertion
	}
	return exitOK
}
