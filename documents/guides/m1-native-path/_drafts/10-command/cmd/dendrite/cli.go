package main

import (
	"fmt"
	"io"
	"strings"
)

// Exit codes. Scripts and CI read them, so they are part of Dendrite's
// contract, fixed before any command works.
const (
	exitOK          = 0   // the command did what was asked
	exitAssertion   = 1   // the run finished, but an assertion failed
	exitUsage       = 2   // bad usage, an invalid project or a compile error
	exitInfra       = 3   // Dendrite itself could not do the work
	exitInterrupted = 130 // the user pressed Ctrl-C: 128 + SIGINT (2)
)

const usage = "usage: dendrite validate DIR | run DIR | test DIR [--json]"

// cli runs one command and returns its exit code. Results go to stdout,
// diagnostics to stderr, so a script can pipe one without the other.
func cli(args []string, stdout, stderr io.Writer) int {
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
	dir, _, err := parseArgs(cmd, args[1:])
	if err != nil {
		fmt.Fprintf(stderr, "dendrite %s: %v\n%s\n", cmd, err, usage)
		return exitUsage
	}
	fmt.Fprintf(stderr, "dendrite %s %s: not built yet\n", cmd, dir)
	return exitInfra
}

// parseArgs reads one project directory and, for test only, --json. Flags may
// come before or after the directory, as in "dendrite test DIR --json".
func parseArgs(cmd string, args []string) (dir string, jsonOut bool, err error) {
	for _, a := range args {
		switch {
		case (a == "--json" || a == "-json") && cmd == "test":
			jsonOut = true
		case strings.HasPrefix(a, "-"):
			return "", false, fmt.Errorf("unknown flag %s", a)
		case dir != "":
			return "", false, fmt.Errorf("one project directory only, got %s and %s", dir, a)
		default:
			dir = a
		}
	}
	if dir == "" {
		return "", false, fmt.Errorf("missing project directory")
	}
	return dir, jsonOut, nil
}
