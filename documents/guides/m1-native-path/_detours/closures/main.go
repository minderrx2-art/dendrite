package main

import (
	"errors"
	"fmt"
)

// action is a function type, like the func() error an engine event runs.
type action func() error

func main() {
	// A closure captures variables themselves, not copies of their values.
	count := 0
	tick := func() error { count++; return nil }
	tick()
	tick()
	fmt.Println("count after two ticks:", count)

	// Functions are values: store them now, run them later.
	var queue []action
	for _, name := range []string{"m1", "m2"} {
		queue = append(queue, func() error {
			fmt.Println("deliver", name)
			return nil
		})
	}
	queue = append(queue, func() error { return errors.New("handler failed") })
	queue = append(queue, func() error { panic("never runs") })
	for _, do := range queue {
		if err := do(); err != nil {
			fmt.Println("stop:", err)
			break
		}
	}

	// A function that returns a function builds a chain, as
	// TestEventsScheduleEvents does: each step runs, then calls the next.
	then := func(label string, next action) action {
		return func() error { fmt.Println(label); return next() }
	}
	done := func() error { return nil }
	then("send", then("arrive", then("reply", done)))()

	// A closure that calls itself must be declared before it is assigned,
	// so its body can refer to its own name.
	var countdown func(n int)
	countdown = func(n int) {
		if n == 0 {
			fmt.Println("done")
			return
		}
		fmt.Print(n, " ")
		countdown(n - 1)
	}
	countdown(3)
}
