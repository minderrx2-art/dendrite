// Maps: struct keys, the comma-ok form, and an iteration order that Go
// makes different on purpose.
package main

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

// pair is a link's two ends in a fixed order, so A–B and B–A are one key.
// A struct of comparable fields can be a map key.
type pair struct{ a, b string }

func key(x, y string) pair {
	if y < x {
		x, y = y, x
	}
	return pair{x, y}
}

func main() {
	links := map[pair]int{} // latency in ms, by link
	links[key("A", "B")] = 1
	links[key("C", "B")] = 3
	fmt.Println("B–A is the same link as A–B:", links[key("B", "A")])

	// A missing key gives the zero value. The comma-ok form says which.
	fmt.Println("A–C:", links[key("A", "C")])
	ms, ok := links[key("A", "C")]
	fmt.Println("A–C with comma-ok:", ms, ok)

	// Go randomises the order a range over a map visits its keys, so that
	// no program can come to depend on it. Run the same loop 100 times:
	names := map[string]bool{"A": true, "B": true, "C": true, "D": true}
	orders := map[string]bool{}
	for range 100 {
		var seen []string
		for n := range names {
			seen = append(seen, n)
		}
		orders[strings.Join(seen, "")] = true
	}
	fmt.Println("more than one order in 100 loops:", len(orders) > 1)

	// When order matters, sort the keys first. Same answer every time.
	fmt.Println("sorted:", slices.Sorted(maps.Keys(names)))
}
