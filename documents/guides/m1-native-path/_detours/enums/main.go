package main

import "fmt"

// Phase is a small integer type with named values, as in step 02.
type Phase uint8

// iota is 0 on the first line, so PhaseScenario is 1. A bare name repeats
// the line above with the next iota.
const (
	PhaseScenario Phase = iota + 1
	PhaseExpire
	PhaseComplete
)

// String makes Phase a fmt.Stringer, so fmt prints its name. Index 0 is "?",
// so a phase that was never set stands out.
func (p Phase) String() string {
	names := [...]string{"?", "scenario", "expire", "complete"}
	if int(p) < len(names) {
		return names[p]
	}
	return "?"
}

func main() {
	fmt.Println("PhaseExpire prints as", PhaseExpire)
	c := PhaseComplete
	fmt.Printf("%%v %v · %%d %d · %%s %s\n", c, c, c)

	var p Phase // every type has a zero value; for Phase it is 0
	fmt.Println("the zero value:", p, "· out of range:", Phase(9))
	fmt.Println("phases compare as numbers:", PhaseExpire < PhaseComplete)
}
