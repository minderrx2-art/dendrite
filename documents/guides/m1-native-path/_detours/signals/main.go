package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
)

func main() {
	sigs := make(chan os.Signal, 1) // room for one: none is dropped
	signal.Notify(sigs, os.Interrupt)

	ctx, cancel := context.WithCancel(context.Background())
	cancelled := make(chan struct{})
	go func() { // the only goroutine that hears Ctrl-C
		s := <-sigs
		signal.Stop(sigs)
		cancel() // all it changes
		fmt.Println("signal goroutine: caught", s, "and cancelled")
		close(cancelled)
	}()

	for step := 0; ; step++ {
		if err := ctx.Err(); err != nil { // checked between steps only
			fmt.Println("loop: stopped before step", step, "-", err)
			break
		}
		fmt.Println("loop: step", step)
		if step == 2 {
			me, _ := os.FindProcess(os.Getpid())
			me.Signal(os.Interrupt) // as if you pressed Ctrl-C now
			<-cancelled             // wait, to keep the output in order
			fmt.Println("loop: step 2 still finishes")
		}
	}
}
