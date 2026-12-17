// Package shapes is a tiny package to import. A package's doc comment, like
// this one, starts with "Package" and its name.
package shapes

import "fmt"

// Rect is exported: its name starts with a capital letter, so any package
// that imports shapes can use it, and its exported fields W and H.
type Rect struct{ W, H float64 }

// Area is exported, so other packages can call it.
func (r Rect) Area() float64 { return r.W * r.H }

// perimeter is unexported: only code in package shapes can call it.
func perimeter(r Rect) float64 { return 2 * (r.W + r.H) }

// Describe is exported, and may use unexported helpers inside the package.
func Describe(r Rect) string {
	return fmt.Sprintf("%g × %g: area %g, perimeter %g",
		r.W, r.H, r.Area(), perimeter(r))
}
