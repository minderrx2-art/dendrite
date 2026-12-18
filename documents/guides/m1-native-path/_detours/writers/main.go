package main

import (
	"bytes"
	"fmt"
	"io"
	"os"
	"strings"
)

// logf writes one line to any io.Writer: a terminal, a file or memory.
func logf(w io.Writer, at, line string) {
	fmt.Fprintf(w, "%-5s %s\n", at, line)
}

// watcher is a bytes.Buffer that also notices one line. Embedding gives it
// every method of Buffer; declaring its own Write replaces that one.
type watcher struct {
	bytes.Buffer
	line string
	seen bool
}

func (w *watcher) Write(b []byte) (int, error) {
	if strings.Contains(string(b), w.line) {
		w.seen = true
	}
	return w.Buffer.Write(b) // the embedded Buffer's own Write
}

func main() {
	logf(os.Stdout, "0 ms", "straight to the terminal")

	var buf bytes.Buffer
	logf(&buf, "1 ms", "into memory")
	fmt.Printf("buf holds %d bytes: %q\n", buf.Len(), buf.String())

	w := &watcher{line: "m2 arrives"}
	logf(w, "3 ms", "m2 arrives at A")
	fmt.Printf("watcher saw it: %v, and holds %d bytes\n", w.seen, w.Len())

	logf(io.Discard, "4 ms", "nobody reads this")
	fmt.Println("io.Discard swallowed a line")
}
