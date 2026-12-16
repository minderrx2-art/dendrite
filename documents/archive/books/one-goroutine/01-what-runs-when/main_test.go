package main

import (
	"slices"
	"sync/atomic"
	"testing"
	"time"
)

// TestFanOutKeepsIndexOrder checks that results land at their own index even
// though the later calls finish first.
func TestFanOutKeepsIndexOrder(t *testing.T) {
	got := fanOut(5, func(i int) int {
		time.Sleep(time.Duration(5-i) * time.Millisecond)
		return i * 10
	})
	want := []int{0, 10, 20, 30, 40}
	if !slices.Equal(got, want) {
		t.Fatalf("fanOut(5, …) = %v, want %v", got, want)
	}
}

// TestFanOutRunsCallsAtTheSameTime gives fanOut work that can only finish
// quickly if every call has started. Calls made one after another give up.
func TestFanOutRunsCallsAtTheSameTime(t *testing.T) {
	const n = 8
	var started atomic.Int32
	var gaveUp atomic.Bool
	allIn := make(chan struct{})
	fanOut(n, func(i int) int {
		if started.Add(1) == n {
			close(allIn)
		}
		select {
		case <-allIn:
		case <-time.After(500 * time.Millisecond):
			gaveUp.Store(true)
		}
		return i
	})
	if gaveUp.Load() {
		t.Fatalf("only %d of %d calls were running at the same time", started.Load(), n)
	}
}

// TestFanOutWaitsForEveryCall checks that fanOut does not return early.
func TestFanOutWaitsForEveryCall(t *testing.T) {
	var finished atomic.Int32
	fanOut(8, func(i int) int {
		time.Sleep(20 * time.Millisecond)
		finished.Add(1)
		return i
	})
	if got := finished.Load(); got != 8 {
		t.Fatalf("fanOut returned while %d of 8 calls were still running", 8-got)
	}
}

func TestSpinIsDeterministic(t *testing.T) {
	if spin(1) != spin(1) {
		t.Fatal("spin(1) gave two different answers")
	}
}
