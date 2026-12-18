// Command dendrite runs Dendrite projects from the command line.
//
//	dendrite validate DIR       check a project without running it
//	dendrite run DIR            run it to its end, printing what happens
//	dendrite test DIR [--json]  run it and report what it proved
//
// The exit code says what happened: 0 passed, 1 an assertion failed, 2 bad
// usage or an invalid project, 3 Dendrite itself failed, 130 interrupted.
package main

import (
	"context"
	"os"
)

func main() {
	ctx := context.Background()
	os.Exit(cli(ctx, os.Args[1:], os.Stdout, os.Stderr))
}
