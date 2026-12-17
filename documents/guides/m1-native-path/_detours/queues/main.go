// A first-in, first-out queue in a slice: push appends at the back, pop
// takes from the front.
package main

import "fmt"

type job struct{ name string }

// pop removes and returns the first job, as the CPU's pop does. It clears
// the slot first: the slice stops reaching it, but the array would not.
func pop(q *[]*job) *job {
	j := (*q)[0]
	(*q)[0] = nil
	*q = (*q)[1:]
	return j
}

func show(what string, q []*job) {
	names := make([]string, len(q))
	for i, j := range q {
		names[i] = j.name
	}
	fmt.Printf("%-10s %v  len %d cap %d\n", what, names, len(q), cap(q))
}

func main() {
	q := make([]*job, 0, 4)
	for _, n := range []string{"r1", "r2", "r3"} {
		q = append(q, &job{n})
	}
	show("queued", q)

	// array is a second header on the same array, to look behind the queue.
	array := q[:cap(q)]
	first := pop(&q)
	show("popped "+first.name, q)
	fmt.Println("the array's first slot is empty:", array[0] == nil)

	// The front of the array is behind the queue now, so the room is
	// all at the back: one free slot.
	q = append(q, &job{"r4"})
	show("pushed r4", q)

	// No room left: append copies the queue to a new array. The old one,
	// with its empty first slot, is garbage.
	q = append(q, &job{"r5"})
	show("pushed r5", q)
	fmt.Println("same array as before:", &q[0] == &array[1])
}
