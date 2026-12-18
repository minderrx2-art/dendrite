package engine

import (
	"container/heap"
	"math/rand/v2"
	"slices"
	"strings"
	"testing"
	"time"
)

const ms = time.Millisecond

// drain pushes events in the given order and pops them all, returning their
// labels in the order the queue gives them back.
func drain(events ...*Event) string {
	var q queue
	for _, e := range events {
		heap.Push(&q, e)
	}
	var out []string
	for q.Len() > 0 {
		out = append(out, heap.Pop(&q).(*Event).Label)
	}
	return strings.Join(out, " ")
}

func TestEarlierTimeRunsFirst(t *testing.T) {
	got := drain(
		&Event{At: 3 * ms, Phase: PhaseArrive, Seq: 1, Label: "3ms"},
		&Event{At: 1 * ms, Phase: PhaseArrive, Seq: 2, Label: "1ms"},
		&Event{At: 2 * ms, Phase: PhaseArrive, Seq: 3, Label: "2ms"},
	)
	if got != "1ms 2ms 3ms" {
		t.Fatalf("order %q, want %q: compare At first, and return a.At < b.At", got, "1ms 2ms 3ms")
	}
}

// A timeout and a reply completion at the same instant: the timeout wins.
func TestTimeoutWinsATieWithAReply(t *testing.T) {
	got := drain(
		&Event{At: 20 * ms, Phase: PhaseComplete, Seq: 1, Label: "reply"},
		&Event{At: 20 * ms, Phase: PhaseExpire, Seq: 2, Label: "timeout"},
	)
	if got != "timeout reply" {
		t.Fatalf("order %q, want %q: at the same instant the lower phase runs first, even if it was scheduled later", got, "timeout reply")
	}
}

func TestTimeBeatsPhase(t *testing.T) {
	got := drain(
		&Event{At: 2 * ms, Phase: PhaseScenario, Seq: 1, Label: "scenario@2ms"},
		&Event{At: 1 * ms, Phase: PhaseObserve, Seq: 2, Label: "observe@1ms"},
	)
	if got != "observe@1ms scenario@2ms" {
		t.Fatalf("order %q, want %q: compare phases only when the times are equal", got, "observe@1ms scenario@2ms")
	}
}

func TestEventCannotPrecedeItself(t *testing.T) {
	e := &Event{At: ms, Phase: PhaseArrive, Seq: 1}
	if less(e, e) {
		t.Fatal("an event cannot precede itself: check for < rather than <= on the final comparison")
	}
}

func TestSequenceBreaksTheLastTie(t *testing.T) {
	got := drain(
		&Event{At: 5 * ms, Phase: PhaseArrive, Seq: 7, Label: "second"},
		&Event{At: 5 * ms, Phase: PhaseArrive, Seq: 3, Label: "first"},
	)
	if got != "first second" {
		t.Fatalf("order %q, want %q: with equal time and phase, the lower Seq (scheduled earlier) runs first", got, "first second")
	}
}

// TestMatchesASortedList is the property behind every case above: whatever
// order events are pushed in, they come out sorted by (At, Phase, Seq).
func TestMatchesASortedList(t *testing.T) {
	r := rand.New(rand.NewPCG(42, 0)) // a fixed seed: a failure here repeats exactly
	var events []*Event
	for i := range 1000 {
		events = append(events, &Event{
			At:    time.Duration(r.IntN(5)) * ms, // few distinct times, so ties are common
			Phase: Phase(1 + r.IntN(6)),
			Seq:   uint64(i + 1),
		})
	}
	r.Shuffle(len(events), func(i, j int) { events[i], events[j] = events[j], events[i] })
	var q queue
	for _, e := range events {
		heap.Push(&q, e)
	}
	want := slices.Clone(events)
	slices.SortFunc(want, func(a, b *Event) int {
		switch {
		case a.At != b.At:
			return int(a.At - b.At)
		case a.Phase != b.Phase:
			return int(a.Phase) - int(b.Phase)
		}
		return int(a.Seq) - int(b.Seq)
	})
	for i, w := range want {
		if got := heap.Pop(&q).(*Event); got != w {
			t.Fatalf("pop %d gave (%v, %s, seq %d), want (%v, %s, seq %d)", i+1, got.At, got.Phase, got.Seq, w.At, w.Phase, w.Seq)
		}
	}
}
