package main

import (
	"testing"
	"time"
)

const msec = time.Millisecond

// lookups runs E2 with the client's requests sent at the given times.
func lookups(at ...time.Duration) *World {
	w := e2(100 * msec)
	for _, t := range at {
		w.emitAt(t)
	}
	w.run()
	return w
}

func latencies(w *World) []time.Duration {
	var out []time.Duration
	for _, r := range w.results {
		out = append(out, r.latency)
	}
	return out
}

func TestE2ColdThenWarm(t *testing.T) {
	w := lookups(0, 40*msec)
	got := latencies(w)
	if len(got) != 2 || got[0] != 24*msec || got[1] != 12*msec {
		t.Fatalf("latencies %v, want [24ms 12ms]", got)
	}
	for _, r := range w.results {
		if r.value != "Alice" {
			t.Errorf("%s returned %q, want Alice", r.id, r.value)
		}
	}
	if w.dbReads != 1 || w.hits != 1 || w.misses != 1 {
		t.Errorf("database reads %d, hits %d, misses %d; want 1, 1, 1", w.dbReads, w.hits, w.misses)
	}
}

// The value is stored at 18 ms and expires at 118 ms. A request sent at
// 112 ms reaches the cache at exactly 118 ms, so it misses; one sent a
// millisecond earlier hits.
func TestExpiryAtEquality(t *testing.T) {
	if got := latencies(lookups(0, 112*msec)); got[1] != 24*msec {
		t.Errorf("request at 112 ms took %s, want 24 ms: a lookup at the expiry instant must miss", ms(got[1]))
	}
	if got := latencies(lookups(0, 111*msec)); got[1] != 12*msec {
		t.Errorf("request at 111 ms took %s, want 12 ms: the value is still valid at 117 ms", ms(got[1]))
	}
}
