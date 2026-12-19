package main

import (
	"context"
	"fmt"
	"io"
	"os"
	"os/signal"
)

// interruptible returns a context that the first Ctrl-C cancels, so the run
// stops at its next event and still reports. A second Ctrl-C ends the
// process at once. Call stop when the command is done.
func interruptible(stderr io.Writer) (ctx context.Context, stop func()) {
	ctx, cancel := context.WithCancel(context.Background())
	sigs := make(chan os.Signal, 1) // room for one: Notify drops what it cannot deliver
	signal.Notify(sigs, os.Interrupt)
	go func() {
		select {
		case <-sigs:
			signal.Stop(sigs) // the next Ctrl-C ends the process
			cancel()          // before the message, which the tests wait for
			fmt.Fprintln(stderr, "dendrite: interrupted; stopping at "+
				"the next event, Ctrl-C again to quit at once")
		case <-ctx.Done(): // the command finished first
		}
	}()
	return ctx, func() {
		signal.Stop(sigs)
		cancel()
	}
}
