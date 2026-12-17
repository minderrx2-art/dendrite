// A program is package main with a func main. It imports shapes by its
// import path: the module path, detours, then the folder, packages/shapes.
package main

import (
	"fmt"

	"detours/packages/shapes"
)

func main() {
	r := shapes.Rect{W: 3, H: 2}
	fmt.Println("area:", r.Area())
	fmt.Println(shapes.Describe(r))
	// Unexported names do not exist outside their package: uncommenting
	// the next line fails to compile with "undefined: shapes.perimeter".
	// fmt.Println(shapes.perimeter(r))
}
