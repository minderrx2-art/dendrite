package main

import "fmt"

// stack is a slice type with methods, like step 02's queue.
type stack []int

// Len only reads, so a value receiver, a copy of the slice header, is enough.
func (s stack) Len() int { return len(s) }

// swap writes through the copied header to the shared array, so a value
// receiver works here too.
func (s stack) swap(i, j int) { s[i], s[j] = s[j], s[i] }

// pushCopy appends to its own copy of the header: the caller never sees it.
func (s stack) pushCopy(x int) { s = append(s, x) }

// push receives a pointer to the caller's variable, and stores the new
// header there.
func (s *stack) push(x int) { *s = append(*s, x) }

func main() {
	var s stack
	s.pushCopy(1)
	fmt.Println("after pushCopy(1):", s, "len", s.Len())
	s.push(1)
	s.push(2)
	fmt.Println("after push(1), push(2):", s, "len", s.Len())
	s.swap(0, 1)
	fmt.Println("after swap(0, 1):", s)

	// s.push(3) works because s is a variable, so Go takes its address for
	// you. Written out, it is (&s).push(3).
	(&s).push(3)
	fmt.Println("after (&s).push(3):", s)
}
