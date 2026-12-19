// Package model holds the values every other package shares, starting with
// virtual time.
package model

import (
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"
)

// Time is a virtual instant, counted from the start of the run. Integer
// nanoseconds compare exactly. Nothing in the simulator reads the wall clock
// or sleeps.
type Time = time.Duration

// Time arithmetic errors stop a run instead of bending its clock.
var (
	ErrNegative = errors.New("duration is negative")
	ErrOverflow = errors.New("time overflows int64 nanoseconds (about 292 years)")
)

// Add returns now + d. It rejects a negative d, which would schedule into
// the past, and a sum that would wrap round to a negative instant.
func Add(now Time, d time.Duration) (Time, error) {
	if d < 0 {
		return 0, fmt.Errorf("%w: %s", ErrNegative, d)
	}
	if now > math.MaxInt64-d {
		return 0, ErrOverflow
	}
	return now + d, nil
}

// ParseDuration reads a non-negative duration from a project file. Unlike
// Go, it requires a unit even for zero.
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

// Format shows t in milliseconds without rounding: 4 ms, 1.5 ms, 0.000001
// ms.
func Format(t Time) string {
	// Split before negating: negating the smallest int64 would overflow.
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
