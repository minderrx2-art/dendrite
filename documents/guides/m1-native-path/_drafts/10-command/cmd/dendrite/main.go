// Command dendrite runs Dendrite simulations from the command line.
//
//	dendrite validate DIR      check a saved project without running it
//	dendrite run DIR           run it to its configured end; Ctrl-C stops it
//	dendrite test DIR --json   run it unpaced and report its assertions
//
// The exit code says what happened: 0 success, 1 an assertion failed, 2 bad
// usage or an invalid project, 3 Dendrite itself failed, 130 interrupted.
package main

import "os"

func main() {
	os.Exit(cli(os.Args[1:], os.Stdout, os.Stderr))
}
