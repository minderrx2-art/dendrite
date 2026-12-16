package main

import (
	"testing"
	"time"
)

// The checks run from the simplest to the subtlest. Fix the first failure
// first: later checks build on earlier ones.

const msec = time.Millisecond

func cacheWith(value string, expires time.Duration) *Cache {
	return &Cache{ttl: 100 * msec, entries: map[string]entry{"user:42": {value, expires}}}
}

// lookups runs E2 with the client's requests sent at the given times, and
// turns a crash into a readable failure.
func lookups(t *testing.T, at ...time.Duration) *World {
	t.Helper()
	w := e2(100 * msec)
	for _, a := range at {
		w.emitAt(a)
	}
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("the run crashed at %s: %v", ms(w.now), r)
		}
	}()
	w.run()
	return w
}

func TestCacheHitAndMiss(t *testing.T) {
	c := cacheWith("Alice", 118*msec)
	if v, ok := c.get("user:42", 50*msec); !ok || v != "Alice" {
		t.Fatalf("get(user:42) at 50 ms = %q, %v; want Alice, true: the entry is valid until 118 ms", v, ok)
	}
	if v, ok := c.get("user:7", 50*msec); ok || v != "" {
		t.Fatalf(`get(user:7) = %q, %v; want "", false: a key that was never stored is a miss`, v, ok)
	}
}

func TestExpiredEntryIsAMiss(t *testing.T) {
	c := cacheWith("Alice", 118*msec)
	if _, ok := c.get("user:42", 130*msec); ok {
		t.Fatalf("get at 130 ms hit an entry that expired at 118 ms: compare now with e.expires")
	}
	if _, still := c.entries["user:42"]; still {
		t.Fatalf("the expired entry is still in the map: delete it when you find it has expired")
	}
}

func TestExpiryWinsAtEquality(t *testing.T) {
	c := cacheWith("Alice", 118*msec)
	if _, ok := c.get("user:42", 118*msec-1); !ok {
		t.Fatalf("get one nanosecond before 118 ms missed, but the entry is valid until 118 ms")
	}
	if _, ok := c.get("user:42", 118*msec); ok {
		t.Fatalf("get at exactly 118 ms hit. At the expiry instant the entry is already gone: use now >= e.expires, not now > e.expires")
	}
}

func TestWarmRequestIsAnsweredFromTheCache(t *testing.T) {
	w := e2(100 * msec)
	w.cache.set("user:42", "Alice", 0) // valid until 100 ms
	w.emitAt(40 * msec)
	w.run()
	if len(w.results) != 1 {
		t.Fatalf("the request never settled. After a hit, resume should answer the parent with w.answer")
	}
	if r := w.results[0]; r.latency != 12*msec || r.value != "Alice" {
		t.Fatalf("settled after %s with %q, want 12 ms and Alice", ms(r.latency), r.value)
	}
	if w.dbReads != 0 {
		t.Fatalf("a cache hit read the database %d times; it should not read it at all", w.dbReads)
	}
}

func TestMissReadsTheDatabase(t *testing.T) {
	w := lookups(t, 0)
	if w.dbReads != 1 {
		t.Fatalf("database reads = %d, want 1: after a miss, resume should ask the database", w.dbReads)
	}
	if len(w.results) != 1 {
		t.Fatalf("the cold request never settled. After the database read, store the value in the cache; after the store, answer the parent")
	}
}

func TestColdRequestWaitsForTheStore(t *testing.T) {
	w := lookups(t, 0)
	if len(w.results) != 1 {
		t.Fatalf("the cold request never settled: make TestMissReadsTheDatabase pass first")
	}
	if e, ok := w.cache.entries["user:42"]; !ok || e.value != "Alice" || e.expires != 118*msec {
		t.Fatalf("after the cold request the cache holds %+v (found %v); want Alice until 118 ms. After the database read, ask the cache to set the value", e, ok)
	}
	r := w.results[0]
	if r.value != "Alice" {
		t.Fatalf("the cold request returned %q. The cache's acknowledgement carries no value: answer with the value kept in the step, k.value", r.value)
	}
	if r.latency == 20*msec {
		t.Fatalf("settled after 20 ms: the app answered before the cache acknowledged the store. E2 waits for the acknowledgement, which costs 4 ms")
	}
	if r.latency != 24*msec {
		t.Fatalf("settled after %s, want 24 ms", ms(r.latency))
	}
}

// The whole experiment: cold at 0 ms, warm at 40 ms, and at 120 ms after the
// value stored at 18 ms has expired.
func TestE2(t *testing.T) {
	w := lookups(t, 0, 40*msec, 120*msec)
	var got []string
	for _, r := range w.results {
		got = append(got, ms(r.latency))
	}
	if len(got) != 3 || got[0] != "24 ms" || got[1] != "12 ms" || got[2] != "24 ms" {
		t.Fatalf("E2 settled after %v, want [24 ms 12 ms 24 ms]", got)
	}
	if w.dbReads != 2 || w.hits != 1 || w.misses != 2 {
		t.Fatalf("database reads %d, cache hits %d, misses %d; want 2, 1 and 2", w.dbReads, w.hits, w.misses)
	}
}
