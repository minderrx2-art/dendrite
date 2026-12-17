package main

import (
	"errors"
	"fmt"
	"time"
)

// ErrNegative is a sentinel: one fixed error value that callers can test for.
var ErrNegative = errors.New("duration is negative")

// add returns its result and an error. Exactly one of them is meaningful.
func add(now, d time.Duration) (time.Duration, error) {
	if d < 0 {
		// Wrap the sentinel, adding detail.
		return 0, fmt.Errorf("%w: %s", ErrNegative, d)
	}
	return now + d, nil
}

// load wraps whatever went wrong below it with what it was doing.
func load() error {
	if _, err := add(0, -time.Millisecond); err != nil {
		return fmt.Errorf("loading pair/project.yaml: %w", err)
	}
	return nil
}

func main() {
	t, err := add(3*time.Millisecond, time.Millisecond)
	fmt.Println("success:", t, err)

	err = load()
	fmt.Println("message:", err)
	fmt.Println("err == ErrNegative:", err == ErrNegative)
	fmt.Println("errors.Is(err, ErrNegative):", errors.Is(err, ErrNegative))

	// %v copies the text but keeps no link to the cause.
	flat := fmt.Errorf("loading: %v", ErrNegative)
	lost := !errors.Is(flat, ErrNegative)
	fmt.Printf("wrapped with %%v, the cause is lost: %t\n", lost)
}
