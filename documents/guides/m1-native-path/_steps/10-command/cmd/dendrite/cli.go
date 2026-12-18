package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"dendrite/internal/model"
	"dendrite/internal/project"
	"dendrite/internal/run"
)

const usage = "usage: dendrite validate DIR | run DIR | test DIR [--json]"

// cli runs one command and returns its exit code. Results go to stdout and
// diagnostics to stderr, so a script can read one without the other.
// Cancelling ctx stops a run between two events.
func cli(ctx context.Context, args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 {
		fmt.Fprintln(stderr, usage)
		return exitUsage
	}
	cmd := args[0]
	switch cmd {
	case "help", "-h", "--help":
		fmt.Fprintln(stdout, usage)
		return exitOK
	case "validate", "run", "test":
	default:
		fmt.Fprintf(stderr, "dendrite: unknown command %q\n%s\n", cmd, usage)
		return exitUsage
	}
	dir, jsonOut, err := parseArgs(cmd, args[1:])
	if err != nil {
		fmt.Fprintf(stderr, "dendrite %s: %v\n%s\n", cmd, err, usage)
		return exitUsage
	}
	rep, err := execute(ctx, cmd, dir, jsonOut, stdout)
	if err != nil {
		explain(stderr, dir, err)
	}
	return exitCode(rep, err)
}

// parseArgs reads one project directory and, for test only, --json. The
// flag may come before or after the directory, as in "test DIR --json".
func parseArgs(cmd string, args []string) (
	dir string, jsonOut bool, err error,
) {
	for _, a := range args {
		switch {
		case (a == "--json" || a == "-json") && cmd == "test":
			jsonOut = true
		case strings.HasPrefix(a, "-"):
			return "", false, fmt.Errorf("unknown flag %s", a)
		case dir != "":
			return "", false, fmt.Errorf(
				"one project directory only, got %s and %s", dir, a)
		default:
			dir = a
		}
	}
	if dir == "" {
		return "", false, errors.New("missing project directory")
	}
	return dir, jsonOut, nil
}

// execute loads the project in dir and does cmd with it, writing results
// to stdout. An interrupted run still writes what it has.
func execute(ctx context.Context, cmd, dir string, jsonOut bool,
	stdout io.Writer,
) (run.Report, error) {
	p, err := project.Load(os.DirFS(dir))
	if err != nil {
		return run.Report{}, err
	}
	if cmd == "validate" {
		if err := run.Check(p); err != nil {
			return run.Report{}, err
		}
		fmt.Fprintf(stdout, "%s is valid\n", dir)
		return run.Report{}, nil
	}
	var log io.Writer
	if cmd == "run" {
		log = stdout // run shows every event; test shows only results
	}
	rep, err := run.Run(ctx, p, log)
	if err != nil && rep.Status != run.Interrupted {
		return rep, err
	}
	if jsonOut {
		enc := json.NewEncoder(stdout)
		enc.SetIndent("", "  ")
		if jerr := enc.Encode(rep); jerr != nil {
			return rep, jerr
		}
		return rep, err
	}
	if cmd == "test" {
		for _, a := range rep.Assertions {
			fmt.Fprintln(stdout, verdict(a))
		}
	}
	fmt.Fprintf(stdout, "%s after %s: %d of %d calls succeeded, "+
		"%d in flight at most\n", rep.Status, model.Format(rep.Ended),
		rep.Calls.Succeeded, rep.Calls.Started, rep.Calls.PeakInFlight)
	return rep, err
}

// verdict is one assertion's line in a test's summary.
func verdict(a run.Result) string {
	at := fmt.Sprintf("at %s, %s %s", model.Format(a.At), a.Entity, a.Property)
	switch {
	case a.Samples == 0:
		return at + " was not checked: the run stopped first"
	case a.Passed:
		return fmt.Sprintf("%s is %s: held", at, a.Observed)
	}
	return fmt.Sprintf("%s is %s: expected %s", at, a.Observed, a.Expected)
}

// explain writes err for a person. A project's problems get a line each,
// starting with the file's path, as a compiler's do.
func explain(stderr io.Writer, dir string, err error) {
	var bad *project.Error
	switch {
	case errors.As(err, &bad):
		path := filepath.Join(dir, project.File)
		for _, d := range bad.Diagnostics {
			fmt.Fprintf(stderr, "%s: %s\n", path, d)
		}
	case errors.Is(err, context.Canceled):
		fmt.Fprintln(stderr, "dendrite: interrupted, so nothing was proved")
	default:
		fmt.Fprintf(stderr, "dendrite: %v\n", err)
	}
}
