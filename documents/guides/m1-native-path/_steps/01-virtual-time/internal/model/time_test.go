package model

import (
	"errors"
	"math"
	"testing"
	"time"
)

func TestAdd(t *testing.T) {
	if got, err := Add(3*time.Millisecond, time.Millisecond); err != nil || got != 4*time.Millisecond {
		t.Errorf("Add(3ms, 1ms) = %v, %v; want 4ms", got, err)
	}
	if _, err := Add(time.Millisecond, -time.Nanosecond); !errors.Is(err, ErrNegative) {
		t.Errorf("Add with a negative duration: err = %v, want ErrNegative", err)
	}
	// One nanosecond past the largest instant would wrap to a negative time.
	if _, err := Add(math.MaxInt64, time.Nanosecond); !errors.Is(err, ErrOverflow) {
		t.Errorf("Add past the largest instant: err = %v, want ErrOverflow", err)
	}
}

func TestParseDuration(t *testing.T) {
	good := map[string]time.Duration{"5ms": 5 * time.Millisecond, "1.5s": 1500 * time.Millisecond, "250us": 250 * time.Microsecond, "0ms": 0}
	for in, want := range good {
		if got, err := ParseDuration(in); err != nil || got != want {
			t.Errorf("ParseDuration(%q) = %v, %v; want %v", in, got, err, want)
		}
	}
	for _, in := range []string{"5", "0", "+0", "-0", "", "-1ms", "-0.1ns", "5 parsecs"} {
		if _, err := ParseDuration(in); err == nil {
			t.Errorf("ParseDuration(%q) accepted it; a project needs a non-negative number with a unit", in)
		}
	}
}

func TestFormat(t *testing.T) {
	cases := map[Time]string{
		0:                       "0 ms",
		4 * time.Millisecond:    "4 ms",
		1500 * time.Microsecond: "1.5 ms",
		1:                       "0.000001 ms",
		-2 * time.Millisecond:   "-2 ms",
		math.MinInt64:           "-9223372036854.775808 ms",
	}
	for in, want := range cases {
		if got := Format(in); got != want {
			t.Errorf("Format(%d ns) = %q, want %q", int64(in), got, want)
		}
	}
}

// BenchmarkSleep1ms measures what virtual time avoids: how late a real
// one-millisecond sleep wakes up on this machine. go test ./... never runs
// benchmarks; run this one with
//
//	go test -run '^$' -bench Sleep -benchtime 200x ./internal/model
func BenchmarkSleep1ms(b *testing.B) {
	var late, worst time.Duration
	for b.Loop() {
		start := time.Now()
		time.Sleep(time.Millisecond)
		over := time.Since(start) - time.Millisecond
		late += over
		worst = max(worst, over)
	}
	b.ReportMetric(float64(late)/float64(b.N)/1e3, "µs-late/op")
	b.ReportMetric(float64(worst)/1e3, "µs-worst")
}
