package main

import (
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// These checks run your fanOut. Each failure says what most often causes it.

func TestFanOutReturnsEveryResultInIndexOrder(t *testing.T) {
	got := fanOut(5, func(i int) int {
		time.Sleep(time.Duration(5-i) * time.Millisecond) // later calls finish first
		return i * 10
	})
	want := []int{0, 10, 20, 30, 40}
	zeros := 0
	for _, v := range got[min(1, len(got)):] {
		if v == 0 {
			zeros++
		}
	}
	switch {
	case len(got) != len(want):
		t.Fatalf("fanOut(5, …) returned %d results, want 5. Make the slice with make([]int, n) and return it.", len(got))
	case zeros > 0:
		t.Fatalf("fanOut(5, …) = %v, want %v. Some answers are still 0, so fanOut returned before those calls finished. Call wg.Wait() before returning.", got, want)
	case !slices.Equal(got, want):
		t.Fatalf("fanOut(5, …) = %v, want %v. Store each answer at results[i], its own index, not in the order the calls finish.", got, want)
	}
}

func TestFanOutRunsCallsAtTheSameTime(t *testing.T) {
	const n = 8
	var started atomic.Int32
	var gaveUp atomic.Bool
	allIn := make(chan struct{})
	fanOut(n, func(i int) int {
		if started.Add(1) == n {
			close(allIn)
		}
		if gaveUp.Load() {
			return i // one timeout is enough evidence; don't wait again
		}
		select {
		case <-allIn:
		case <-time.After(500 * time.Millisecond):
			gaveUp.Store(true)
		}
		return i
	})
	switch s := started.Load(); {
	case s == 0:
		t.Fatalf("fanOut never called work. Call work(i) once for every i from 0 to n-1.")
	case gaveUp.Load():
		t.Fatalf("the calls ran one after another: call 0 waited for others that had not started. Start each call in a goroutine of its own, for example wg.Go(func() { results[i] = work(i) }).")
	case s != n:
		t.Fatalf("work was called %d times, want %d.", s, n)
	}
}

func TestFanOutWaitsForEveryCall(t *testing.T) {
	var finished atomic.Int32
	fanOut(8, func(i int) int {
		time.Sleep(20 * time.Millisecond)
		finished.Add(1)
		return i
	})
	switch got := finished.Load(); {
	case got == 0 && len(calls(t)) == 0:
		t.Fatalf("fanOut returned without calling work at all.")
	case got != 8:
		t.Fatalf("fanOut returned while %d of 8 calls were still running. Call wg.Wait() before you return the results.", 8-got)
	}
}

// calls reports which indexes fanOut passes to work, once every call is done.
func calls(t *testing.T) []int {
	t.Helper()
	var seen []int
	var mu sync.Mutex
	fanOut(3, func(i int) int {
		mu.Lock()
		seen = append(seen, i)
		mu.Unlock()
		return i
	})
	time.Sleep(50 * time.Millisecond) // give any stray goroutines time to report
	mu.Lock()
	defer mu.Unlock()
	return seen
}
