// Package examples shows testable examples: functions in a _test.go file
// whose printed output go test checks.
package examples

import (
	"strconv"
	"time"
)

// Millis shows d in milliseconds, as the guide's model.Format does.
func Millis(d time.Duration) string {
	ms := float64(d) / float64(time.Millisecond)
	return strconv.FormatFloat(ms, 'f', -1, 64) + " ms"
}
