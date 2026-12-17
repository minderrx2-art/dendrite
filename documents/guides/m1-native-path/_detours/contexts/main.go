package main

import (
	"context"
	"errors"
	"fmt"
)

// work does five steps and checks between steps whether it should stop.
// cancel is passed in only so this example can cancel itself midway.
func work(ctx context.Context, cancel context.CancelFunc) error {
	for i := range 5 {
		if err := ctx.Err(); err != nil {
			return fmt.Errorf("stopped before step %d: %w", i, err)
		}
		fmt.Println("step", i)
		if i == 2 {
			cancel() // as Ctrl-C would, in the middle of step 2
		}
	}
	return nil
}

func main() {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel() // always release a context when done with it

	err := work(ctx, cancel)
	fmt.Println(err)
	fmt.Println("errors.Is(err, context.Canceled):",
		errors.Is(err, context.Canceled))

	// A context whose deadline has already passed is done from the start.
	late, stop := context.WithTimeout(context.Background(), 0)
	defer stop()
	fmt.Println("a zero timeout:", late.Err())

	// Deferred calls run as the function returns, the last deferred first.
	for i := range 3 {
		defer fmt.Println("deferred", i)
	}
	fmt.Println("main returns")
}
