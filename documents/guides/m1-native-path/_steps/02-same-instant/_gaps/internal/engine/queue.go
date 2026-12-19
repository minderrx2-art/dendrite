// Package engine advances virtual time by running queued events one at a
// time, in a fixed order. Packages built on it schedule their own events.
package engine

import "dendrite/internal/model"

// Phase orders the events that share an instant, following the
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
	Seq   uint64       // scheduling order; breaks every remaining tie
	Label string       // for traces and test failures
	Do    func() error // an error stops the run
}

// less reports whether a must run before b: by time, then phase, then
// sequence number. No two events share a Seq, so the order is total.
//
// TODO(you): write the body, about seven lines. Compare the times; only if
// they are equal, compare the phases; only if those are equal too, compare
// the sequence numbers. Each test in queue_test.go names the rule it checks.
func less(a, b *Event) bool {
	return false
}

// queue is a min-heap ordered by less, so q[0] is the next event to run. Use
// it only through container/heap, which keeps it in order.
type queue []*Event

func (q queue) Len() int           { return len(q) }
func (q queue) Less(i, j int) bool { return less(q[i], q[j]) }
func (q queue) Swap(i, j int)      { q[i], q[j] = q[j], q[i] }

func (q *queue) Push(x any) { *q = append(*q, x.(*Event)) }

// Pop removes the last element, where container/heap has put the smallest
// event. Clearing the slot lets the event be garbage collected.
func (q *queue) Pop() any {
	old := *q
	n := len(old) - 1
	e := old[n]
	old[n] = nil
	*q = old[:n]
	return e
}
