package main

import (
	"flag"
	"fmt"
	"io"
	"strings"
)

// parse reads args the way a command built on the flag package would.
func parse(args []string) {
	fs := flag.NewFlagSet("test", flag.ContinueOnError)
	fs.SetOutput(io.Discard) // keep flag's own messages out of the run
	jsonOut := fs.Bool("json", false, "print the report as JSON")
	line := fmt.Sprintf("%-24s", strings.Join(args, " "))
	if err := fs.Parse(args); err != nil {
		fmt.Println(line, "error:", err)
		return
	}
	fmt.Printf("%s json=%-5v left=%v\n", line, *jsonOut, fs.Args())
}

func main() {
	parse([]string{"--json", "examples/pair"})
	parse([]string{"-json", "examples/pair"})
	parse([]string{"examples/pair", "--json"}) // flags stop at a non-flag
	parse([]string{"--verbose", "examples/pair"})
}
