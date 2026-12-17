// Pointers and copies: one record reached two ways, and snapshots that
// cannot change it.
package main

import "fmt"

// Call is a record that changes as time passes, like step 06's.
type Call struct {
	ID     string
	Status string
}

func main() {
	// The table keeps one *Call, reachable by ID through a map and in
	// start order through a slice. Both hold the same pointer.
	byID := map[string]*Call{}
	var order []*Call
	for _, id := range []string{"m1", "m3"} {
		c := &Call{ID: id, Status: "pending"}
		byID[id] = c
		order = append(order, c)
	}

	// An answer finds its call through the map and ends it...
	byID["m3"].Status = "succeeded"
	// ...and a walk in start order sees the change: one record, not two.
	for _, c := range order {
		fmt.Println("in order:", c.ID, c.Status)
	}

	// *p copies the struct. Changing the copy leaves the record alone.
	snap := *byID["m1"]
	snap.Status = "changed"
	fmt.Println("copy:", snap.Status, "· record:", byID["m1"].Status)

	// A copy is a snapshot: it does not follow the record either.
	byID["m1"].Status = "timed out"
	fmt.Println("snapshot:", snap.Status, "· record:", byID["m1"].Status)

	// Handing out the pointer instead lets anyone end a call.
	leak := byID["m1"]
	leak.Status = "succeeded"
	fmt.Println("through a leaked pointer:", byID["m1"].Status)
}
