// Newer Go that this guide uses, with the release that added each feature.
package main

import (
	"fmt"
	"maps"
	"math/rand/v2"
	"slices"
)

func main() {
	// Go 1.21: min and max are built in, for any ordered type.
	fmt.Println("max(3, 7, 5) =", max(3, 7, 5))
	fmt.Println("min(2.5, 1.5) =", min(2.5, 1.5))

	// Go 1.21: the slices and maps packages in the standard library.
	phases := []string{"scenario", "expire", "complete"}
	fmt.Println("contains expire:", slices.Contains(phases, "expire"))
	fmt.Println("index of complete:", slices.Index(phases, "complete"))

	// Go 1.22: range over an integer counts from 0 up to, not including, it.
	for i := range 3 {
		fmt.Print("tick ", i, "  ")
	}
	fmt.Println()

	// Go 1.22: every loop iteration has its own copy of the loop variable,
	// so closures made in a loop see different values. Before Go 1.22 this
	// loop printed 3 3 3, because all three closures shared one i.
	var later []func() int
	for i := 0; i < 3; i++ {
		later = append(later, func() int { return i })
	}
	fmt.Println("closures made in a loop:",
		later[0](), later[1](), later[2]())

	// Go 1.22: math/rand/v2. A generator with a fixed seed gives the same
	// numbers on every run, which keeps step 02's shuffled test repeatable.
	r := rand.New(rand.NewPCG(42, 0))
	fmt.Println("seeded random numbers:",
		r.IntN(100), r.IntN(100), r.IntN(100))

	// Go 1.23: range over a function, an iterator. maps.Keys returns one,
	// and slices.Sorted collects it into a sorted slice.
	cost := map[string]int{"read": 5, "echo": 1, "link": 1}
	fmt.Println("sorted keys:", slices.Sorted(maps.Keys(cost)))
}
