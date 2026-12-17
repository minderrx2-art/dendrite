package main

import (
	"container/heap"
	"fmt"
)

// ints implements heap.Interface. Nothing says so: having the five methods
// is enough. Go interfaces are satisfied implicitly.
type ints []int

func (h ints) Len() int           { return len(h) }
func (h ints) Less(i, j int) bool { return h[i] < h[j] }
func (h ints) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }
func (h *ints) Push(x any)        { *h = append(*h, x.(int)) }
func (h *ints) Pop() any {
	old := *h
	n := len(old) - 1
	x := old[n]
	*h = old[:n]
	return x
}

// A compile-time check: the build fails here if *ints ever stops
// satisfying heap.Interface.
var _ heap.Interface = (*ints)(nil)

func main() {
	h := &ints{}
	for _, x := range []int{5, 1, 8, 3, 2} {
		heap.Push(h, x)
	}
	fmt.Println("the smallest is on top:", (*h)[0])
	fmt.Println("the slice as stored:", *h)
	fmt.Print("popped in order:")
	for h.Len() > 0 {
		fmt.Print(" ", heap.Pop(h))
	}
	fmt.Println()

	// any can hold a value of any type. A type assertion gets it back out.
	var v any = 42
	n := v.(int)        // this form panics if v does not hold an int
	s, ok := v.(string) // the comma-ok form reports instead of panicking
	fmt.Printf("v.(int) = %d · v.(string) = %q, ok = %t\n", n, s, ok)
}
