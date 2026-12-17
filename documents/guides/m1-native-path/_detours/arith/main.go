// Integer arithmetic: division rounds towards zero, and int64 wraps round
// without a word when a result does not fit.
package main

import (
	"fmt"
	"math"
	"time"
)

// ceil divides and rounds up, for positive numbers, the way the network
// rounds a transmission time: any remainder costs one more nanosecond.
func ceil(a, b int64) int64 {
	q := a / b
	if a%b != 0 {
		q++
	}
	return q
}

func main() {
	// Integer division drops the fraction: towards zero, both signs.
	fmt.Println("7/2 =", 7/2, " -7/2 =", -7/2, " 7%2 =", 7%2)

	// 1 byte at 3 bytes a second: a third of a second, in nanoseconds.
	sec := int64(time.Second)
	fmt.Println("rounded down:", sec/3, " rounded up:", ceil(sec, 3))

	// The usual trick, (a + b - 1) / b, adds before it divides, and the
	// sum can overflow where the division alone would not.
	a, b := int64(math.MaxInt64-1), int64(3)
	fmt.Println("trick:", (a+b-1)/b, " ceil:", ceil(a, b))

	// int64 wraps round: one past the largest value is the smallest.
	biggest := int64(math.MaxInt64)
	fmt.Println("MaxInt64 + 1 =", biggest+1)

	// So check before multiplying. bytes × 1 s fits only below this:
	limit := math.MaxInt64 / sec
	fmt.Println("largest message that fits:", limit, "bytes")
	fmt.Println("one more, times 1 s:", (limit+1)*sec)
}
