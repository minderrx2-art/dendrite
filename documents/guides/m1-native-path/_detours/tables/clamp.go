// Package tables shows how Go tests are written.
// Clamp is the code under test.
package tables

// Clamp limits v to the range lo to hi, inclusive.
func Clamp(v, lo, hi int) int { return min(max(v, lo), hi) }
