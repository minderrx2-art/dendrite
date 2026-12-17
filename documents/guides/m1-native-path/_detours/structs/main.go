package main

import "fmt"

// Limits has exported fields: callers set only the ones they care about.
type Limits struct {
	Pending int
	Instant int
}

// Engine's fields are unexported: code outside this package cannot touch
// them.
type Engine struct {
	limits Limits
	now    int64
}

// New fills in a default for every field left at its zero value.
func New(l Limits) *Engine {
	if l.Pending <= 0 {
		l.Pending = 500_000 // underscores make long numbers readable
	}
	if l.Instant <= 0 {
		l.Instant = 250_000
	}
	return &Engine{limits: l}
}

func main() {
	var zero Limits
	fmt.Printf("var zero Limits     %+v\n", zero)
	fmt.Printf("Limits{Pending: 2}  %+v\n", Limits{Pending: 2})
	fmt.Printf("New: Limits{}       %+v\n", New(Limits{}).limits)
	two := New(Limits{Pending: 2})
	fmt.Printf("New: Pending 2      %+v\n", two.limits)

	// &Engine{...} builds a struct and returns its address. Copying the
	// pointer copies the address, not the engine.
	e := New(Limits{})
	same := e
	same.now = 5
	fmt.Println("e.now after setting same.now = 5:", e.now)
}
