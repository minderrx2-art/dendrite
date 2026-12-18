// Package engine advances virtual time. It keeps the future as a queue of
// events and runs them one at a time, in an order fixed before the run
// starts. It knows nothing about services, links or messages: the packages
// built on it schedule their own events.
package engine

import "dendrite/internal/model"

// Phase orders the events that share an instant: every phase-2 event at
// 4 ms runs before any phase-3 event at 4 ms. The numbers come from the
// specification's ordering rules.
type Phase uint8

const (
	PhaseScenario Phase = iota + 1 // 1: scheduled scenario changes
	PhaseExpire                    // 2: expiries, deadlines and request timeouts
	PhaseComplete                  // 3: operation completions and commits
	PhaseArrive                    // 4: packet arrivals, workload emissions, timers
	PhaseAdmit                     // 5: FIFO admission to free slots
	PhaseObserve                   // 6: point assertions and snapshots
)

func (p Phase) String() string {
	names := [...]string{"?", "scenario", "expire", "complete", "arrive", "admit", "observe"}
	if int(p) < len(names) {
		return names[p]
	}
	return "?"
}

// Event is one thing that will happen at a virtual instant.
type Event struct {
	At    model.Time
	Phase Phase
	Seq   uint64       // the order it was scheduled in; breaks every remaining tie
	Label string       // what it is, for traces and test failures
	Do    func() error // what happens when it runs; an error stops the run
}

// less reports whether a must run before b: earlier time first, then lower
// phase, then lower sequence number. No two events share a Seq, so for any
// two different events exactly one of less(a, b) and less(b, a) is true.
//
// TODO(you): write the body, about seven lines. Compare the times; only if
// they are equal, compare the phases; only if those are equal too, compare
// the sequence numbers. Each test in queue_test.go names the rule it checks.
func less(a, b *Event) bool {
	return false
}

// queue is a binary min-heap of events ordered by less: the next event to
// run is always q[0]. It implements heap.Interface; use it only through
// container/heap's Init, Push and Pop, which keep the heap in order.
type queue []*Event

func (q queue) Len() int           { return len(q) }
func (q queue) Less(i, j int) bool { return less(q[i], q[j]) }
func (q queue) Swap(i, j int)      { q[i], q[j] = q[j], q[i] }

// Push and Pop change the slice's length, so they need a pointer receiver.
func (q *queue) Push(x any) { *q = append(*q, x.(*Event)) }

// Pop removes the last element: container/heap has already swapped the
// smallest event there. Clearing the slot lets the garbage collector free
// the event once the engine has run it.
func (q *queue) Pop() any {
	old := *q
	n := len(old) - 1
	e := old[n]
	old[n] = nil
	*q = old[:n]
	return e
}
