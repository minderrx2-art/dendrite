// Package model holds the plain values every other package shares, starting
// with virtual time. It imports only the standard library.
package model

import (
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"
)

// Time is a virtual instant: how long after the start of a run something
// happens. A run starts at 0. Time is a time.Duration, an int64 count of
// nanoseconds, so 4 ms is exactly 4,000,000 and instants compare exactly.
// Nothing in the simulator reads the wall clock or sleeps.
type Time = time.Duration

// Errors from time arithmetic. The engine refuses to schedule with them, so a
// bad configuration stops a run instead of bending its clock.
var (
	ErrNegative = errors.New("duration is negative")
	ErrOverflow = errors.New("time overflows int64 nanoseconds (about 292 years)")
)

// Add returns now + d. It rejects a negative d, which would schedule into the
// past, and a sum too large for an int64, which would wrap round to a negative
// instant instead of failing.
func Add(now Time, d time.Duration) (Time, error) {
	if d < 0 {
		return 0, fmt.Errorf("%w: %s", ErrNegative, d)
	}
	if now > math.MaxInt64-d {
		return 0, ErrOverflow
	}
	return now + d, nil
}

// ParseDuration reads a non-negative duration from a project file.
// Go accepts zero without a unit. Projects use explicit units even for zero.
func ParseDuration(s string) (time.Duration, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, errors.New("empty duration")
	}
	if strings.TrimLeft(s, "+-0123456789.") == "" {
		return 0, fmt.Errorf("duration %q needs a unit, such as 0ms or 5ms", s)
	}
	d, err := time.ParseDuration(s)
	if err != nil {
		return 0, fmt.Errorf("duration %q: use a number and unit, e.g. 5ms", s)
	}
	if d < 0 || strings.HasPrefix(s, "-") {
		return 0, fmt.Errorf("duration %q: %w", s, ErrNegative)
	}
	return d, nil
}

// Format shows t in milliseconds, the unit people read, without rounding:
// 4 ms, 1.5 ms, 0.000001 ms for one nanosecond. Integer arithmetic keeps it
// exact.
func Format(t Time) string {
	// Split first. Negating the smallest int64 directly would overflow.
	whole, frac := int64(t/time.Millisecond), int64(t%time.Millisecond)
	sign := ""
	if t < 0 {
		sign, whole, frac = "-", -whole, -frac
	}
	if frac == 0 {
		return sign + strconv.FormatInt(whole, 10) + " ms"
	}
	digits := strings.TrimRight(fmt.Sprintf("%06d", frac), "0")
	return sign + strconv.FormatInt(whole, 10) + "." + digits + " ms"
}
