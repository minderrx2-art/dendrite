package main

import (
	"fmt"
	"time"
)

// Two ways to give time.Duration a new name.
type Alias = time.Duration // the same type under a second name
type Defined time.Duration // a new type with the same underlying int64

func main() {
	d := 4 * time.Millisecond
	fmt.Println(d, "is stored as", int64(d), "nanoseconds")

	var a Alias = d // no conversion: Alias is time.Duration
	// Defined is a different type, so a conversion is required.
	var x Defined = Defined(d)
	fmt.Println("as Alias:", a, "· as Defined:", x)

	// An untyped constant takes the type of whatever it meets.
	const n = 3
	fmt.Println("n * time.Millisecond =", n*time.Millisecond)

	// A variable already has a type. k * time.Millisecond would not compile:
	// int and time.Duration are different types. Convert first.
	k := 3
	fmt.Println("time.Duration(k) * time.Millisecond =",
		time.Duration(k)*time.Millisecond)

	fmt.Println("1500 * time.Microsecond =", 1500*time.Microsecond)
}
