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

// ParseDuration reads a duration from a project file. Unlike
// time.ParseDuration it insists on a unit, so "5" is an error rather than a
// silent five nanoseconds, and it rejects negative values.
func ParseDuration(s string) (time.Duration, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, errors.New("empty duration")
	}
	if strings.TrimLeft(s, "0123456789.") == "" {
		return 0, fmt.Errorf("duration %q needs a unit, such as %sms", s, s)
	}
	d, err := time.ParseDuration(s)
	if err != nil {
		return 0, fmt.Errorf("duration %q: use a number and a unit, such as 5ms or 1.5s", s)
	}
	if d < 0 {
		return 0, fmt.Errorf("duration %q: %w", s, ErrNegative)
	}
	return d, nil
}

// Format shows t in milliseconds, the unit people read, without rounding:
// 4 ms, 1.5 ms, 0.000001 ms for one nanosecond. Integer arithmetic keeps it
// exact.
func Format(t Time) string {
	sign := ""
	if t < 0 {
		sign, t = "-", -t
	}
	whole, frac := int64(t/time.Millisecond), int64(t%time.Millisecond)
	if frac == 0 {
		return sign + strconv.FormatInt(whole, 10) + " ms"
	}
	digits := strings.TrimRight(fmt.Sprintf("%06d", frac), "0")
	return sign + strconv.FormatInt(whole, 10) + "." + digits + " ms"
}
