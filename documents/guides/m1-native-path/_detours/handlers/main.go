// Function types and one-method interfaces: two ways to plug behaviour
// into a service.
package main

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

type Message struct{ ID, Payload string }

// Handler is a function type: every function with this signature is one.
type Handler func(m Message) string

func Echo(m Message) string  { return m.Payload }
func Shout(m Message) string { return strings.ToUpper(m.Payload) }

// A registry maps a type's name to its handler, as step 07's does.
var types = map[string]Handler{"compute": Echo, "loud": Shout}

// Behaviour is the other way: a one-method interface.
type Behaviour interface{ Handle(m Message) string }

// counter keeps state between messages, in its fields.
type counter struct{ seen int }

func (c *counter) Handle(m Message) string {
	c.seen++
	return fmt.Sprintf("%s is message %d", m.ID, c.seen)
}

// A method on the function type makes every Handler a Behaviour too.
func (h Handler) Handle(m Message) string { return h(m) }

func main() {
	m := Message{ID: "m1", Payload: "hello"}
	h, ok := types["compute"]
	fmt.Println("compute:", h(m), ok)
	_, ok = types["cache"]
	fmt.Println("cache registered:", ok)
	fmt.Println("types:", slices.Sorted(maps.Keys(types)))

	for _, b := range []Behaviour{Handler(Shout), &counter{}} {
		fmt.Printf("%T: %s · %s\n", b, b.Handle(m), b.Handle(m))
	}

	var none Handler // the zero value of a function type is nil
	fmt.Println("nil handler:", none == nil)
}
