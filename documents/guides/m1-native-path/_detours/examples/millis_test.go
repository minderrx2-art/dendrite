// An external test package sees only what examples exports, like any client.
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

// A lower-case suffix adds a second example for the same function.
func ExampleMillis_nanosecond() {
	fmt.Println(examples.Millis(time.Nanosecond))
	// Output: 0.000001 ms
}

// With "Unordered output", the lines may come in any order.
func ExampleMillis_unordered() {
	lengths := map[string]time.Duration{"a": time.Millisecond, "b": 0}
	for _, d := range lengths {
		fmt.Println(examples.Millis(d))
	}
	// Unordered output:
	// 0 ms
	// 1 ms
}
