// An external test package: it imports examples like any other client
// would, and sees only what examples exports.
package examples_test

import (
	"fmt"
	"time"

	"detours/examples"
)

// ExampleMillis is the example for Millis: the name says which.
func ExampleMillis() {
	fmt.Println(examples.Millis(4 * time.Millisecond))
	fmt.Println(examples.Millis(1500 * time.Microsecond))
	// Output:
	// 4 ms
	// 1.5 ms
}

// A suffix after an underscore, starting with a lower-case letter, adds a
// second example for the same function.
func ExampleMillis_nanosecond() {
	fmt.Println(examples.Millis(time.Nanosecond))
	// Output: 0.000001 ms
}

// With "Unordered output", the lines may come in any order. The guide's
// examples never need it: their order is fixed.
func ExampleMillis_unordered() {
	lengths := map[string]time.Duration{"a": time.Millisecond, "b": 0}
	for _, d := range lengths {
		fmt.Println(examples.Millis(d))
	}
	// Unordered output:
	// 0 ms
	// 1 ms
}
