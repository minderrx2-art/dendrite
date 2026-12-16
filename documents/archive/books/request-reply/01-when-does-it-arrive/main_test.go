package main

import (
	"slices"
	"strings"
	"testing"
	"time"
)

const ms1 = time.Millisecond

// echo runs experiment E1 over a link with the given propagation delay and
// returns the finished world.
func echo(t *testing.T, prop time.Duration, change func(w *World)) *World {
	t.Helper()
	w := pair(prop, 0)
	if change != nil {
		change(w)
	}
	if err := w.request("A", "B", "echo", map[string]string{"text": "hello"}); err != nil {
		t.Fatalf("A could not send to its neighbour B: %v", err)
	}
	w.run()
	return w
}

// TestE1Timeline checks the five steps of E1 and their times.
func TestE1Timeline(t *testing.T) {
	w := echo(t, ms1, nil)
	want := []string{
		"0 ms  A sends m1 to B",
		"1 ms  m1 arrives at B",
		"2 ms  B sends m2 to A",
		"3 ms  m2 arrives at A",
		"4 ms  A finishes m2 · m1 settled after 4 ms",
	}
	for _, step := range want {
		if !slices.ContainsFunc(w.lines, func(l string) bool { return strings.Contains(l, step) }) {
			t.Errorf("no line contains %q in\n%s", step, strings.Join(w.lines, "\n"))
		}
	}
	if !slices.Equal(w.latencies, []time.Duration{4 * ms1}) || len(w.pending) != 0 {
		t.Fatalf("latencies %v with %d pending, want [4ms] with 0 pending", w.latencies, len(w.pending))
	}
}

// TestSlowerLinkTakesEightMilliseconds changes only the propagation delay.
// The packet crosses the link twice, so 2 ms more each way adds 4 ms.
func TestSlowerLinkTakesEightMilliseconds(t *testing.T) {
	w := echo(t, 3*ms1, nil)
	if !slices.Equal(w.latencies, []time.Duration{8 * ms1}) {
		t.Fatalf("latencies %v, want [8ms]: 3 ms + 1 ms at B + 3 ms + 1 ms at A", w.latencies)
	}
}

// TestEchoSettlesAfterReplyWork catches a simulator that stops the clock when
// the reply arrives instead of when A has finished working on it. Only A's
// cost changes, so only the last step should grow: 1 + 1 + 1 + 5 = 8 ms. A
// simulator that times the call at arrival still reports 3 ms.
func TestEchoSettlesAfterReplyWork(t *testing.T) {
	w := echo(t, ms1, func(w *World) { w.services["A"].Cost = 5 * ms1 })
	if !slices.Equal(w.latencies, []time.Duration{8 * ms1}) {
		t.Fatalf("latencies %v, want [8ms]: the call ends when A finishes the reply, not when it arrives", w.latencies)
	}
}

// TestStrangerIsRejected sends from A to C, which is linked only to B.
func TestStrangerIsRejected(t *testing.T) {
	w := pair(ms1, 0)
	w.add(&Service{Name: "C", Cost: ms1})
	w.connect(&Link{A: "B", B: "C", Latency: ms1})
	err := w.request("A", "C", "echo", nil)
	if err == nil || !strings.Contains(err.Error(), "not a neighbour") {
		t.Fatalf("A → C returned %v, want a not-a-neighbour error", err)
	}
	if w.events.Len() != 0 || w.ids != 0 || len(w.pending) != 0 {
		t.Fatalf("a rejected send left %d events, %d IDs and %d pending calls behind, want none", w.events.Len(), w.ids, len(w.pending))
	}
	if l, _ := w.link("A", "B"); l.AB.availableAt != 0 {
		t.Fatalf("the A→B transmitter is busy until %v after a rejected send, want 0", l.AB.availableAt)
	}
}

// TestContentionMatchesTheSpecification is the network chapter's example:
// 1,000 bytes at 1,000,000 B/s with 2 ms of propagation.
func TestContentionMatchesTheSpecification(t *testing.T) {
	rows := contention(2*ms1, 1_000_000, 1000)
	var got []time.Duration
	for _, r := range rows {
		got = append(got, r.Arrival)
	}
	if want := []time.Duration{3 * ms1, 4 * ms1, 3 * ms1}; !slices.Equal(got, want) {
		t.Fatalf("arrivals %v, want %v", got, want)
	}
}
