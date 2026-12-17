package main

import "fmt"

func show(name string, s []int) {
	fmt.Printf("%s: len %d, cap %d, %v\n", name, len(s), cap(s), s)
}

func main() {
	// An array of 4 ints, and a slice viewing the first 3.
	a := make([]int, 3, 4)
	show("a", a)

	b := append(a, 1) // there is room: b uses a's array
	b[0] = 99
	show("a", a) // a sees the 99, because they share an array
	show("b", b)

	// No room: append copies everything into a new, larger array.
	c := append(b, 2)
	c[0] = 7
	show("b", b) // b still has 99: c has an array of its own
	show("c", c)

	// Shortening a slice erases nothing. The element stays in the array,
	// and re-slicing up to the capacity can reach it again.
	events := []*string{ptr("m1"), ptr("m2"), ptr("m3")}
	last := events[len(events)-1]
	events = events[:len(events)-1]
	fmt.Println("popped", *last, "· len now", len(events),
		"· slot 2 still holds", *events[:3][2])
	events[:3][2] = nil // what queue.Pop does with old[n] = nil
	fmt.Println("after clearing it, slot 2 is nil:", events[:3][2] == nil)
}

func ptr(s string) *string { return &s }
