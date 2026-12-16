// Lesson 01 · What is running when you write go f()?
//
// Four small experiments in one program:
//
//	go run .                          # fanout: square eight numbers, one goroutine each
//	go run . -mode early              # main returns before its goroutine gets to run
//	go run . -mode memory             # what 10,000 waiting goroutines cost
//	go run . -mode memory -n 100000   # … and 100,000 of them
//	go run . -mode speedup            # the same CPU work at GOMAXPROCS 1, 2, 4 …
//
// Add -json to memory or speedup for machine-readable output. The book's
// charts are drawn from it. Those two modes measure your machine, so their
// numbers change from run to run. fanout prints the same line every time.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"runtime"
	"sync"
	"time"
)

func main() {
	mode := flag.String("mode", "fanout", "fanout, early, memory or speedup")
	n := flag.Int("n", 10_000, "memory mode: how many goroutines to park")
	asJSON := flag.Bool("json", false, "memory and speedup modes: print JSON")
	flag.Parse()

	switch *mode {
	case "fanout":
		squares := fanOut(8, func(i int) int {
			time.Sleep(time.Duration(8-i) * time.Millisecond) // later calls finish first
			return i * i
		})
		fmt.Println("squares:", squares)
	case "early":
		earlyExit()
	case "memory":
		used := parkedCost(*n)
		if *asJSON {
			printJSON(map[string]int64{"goroutines": int64(*n), "bytes": used})
			return
		}
		fmt.Printf("%d waiting goroutines use %.1f MB, about %.2f KB each\n",
			*n, float64(used)/1e6, float64(used)/float64(*n)/1e3)
	case "speedup":
		rows := speedup()
		if *asJSON {
			printJSON(rows)
			return
		}
		fmt.Println("GOMAXPROCS   batch time   speed-up")
		for _, r := range rows {
			fmt.Printf("%10d   %7.0f ms   %7.1f×\n", r.Procs, r.Millis, rows[0].Millis/r.Millis)
		}
	default:
		fmt.Fprintf(os.Stderr, "unknown -mode %q (want fanout, early, memory or speedup)\n", *mode)
		os.Exit(2)
	}
}

// fanOut calls work(0) … work(n-1), each in a goroutine of its own, and
// returns the results in index order. It returns only after every call has
// finished.
func fanOut(n int, work func(i int) int) []int {
	results := make([]int, n)
	var wg sync.WaitGroup
	for i := range n {
		wg.Go(func() {
			results[i] = work(i) // each goroutine writes only its own element
		})
	}
	wg.Wait()
	return results
}

// earlyExit starts a goroutine and returns straight away. main returns right
// after it, and when main returns the whole program ends, so the new
// goroutine usually never gets to print.
func earlyExit() {
	go fmt.Println("hello from a new goroutine")
	fmt.Println("main: returning")
}

// parkedCost starts n goroutines that each wait on a channel, measures how
// much more memory the Go runtime holds while they wait, then lets them go.
func parkedCost(n int) int64 {
	release := make(chan struct{})
	var wg sync.WaitGroup
	before := inUse()
	for range n {
		wg.Go(func() { <-release }) // blocks until release is closed
	}
	during := inUse()
	close(release)
	wg.Wait()
	return during - before
}

// inUse reports the bytes the runtime holds for goroutine stacks and heap
// objects, measured straight after a garbage collection.
func inUse() int64 {
	runtime.GC()
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	return int64(m.StackInuse + m.HeapInuse)
}

// spin does a fixed amount of arithmetic and returns a checksum, so the
// compiler cannot skip the work. It never waits for anything.
func spin(seed int) int {
	x := seed
	for range 20_000_000 {
		x = x*1103515245 + 12345
		x ^= x >> 16
	}
	return x
}

type timing struct {
	Procs  int     `json:"procs"`
	Millis float64 `json:"ms"`
}

// speedup runs the same batch of 16 spin calls with GOMAXPROCS set to 1, 2,
// 4 … up to the number of CPU cores, and times each batch.
func speedup() []timing {
	var rows []timing
	for procs := 1; ; procs *= 2 {
		procs = min(procs, runtime.NumCPU())
		old := runtime.GOMAXPROCS(procs) // returns the previous setting
		start := time.Now()
		fanOut(16, spin)
		elapsed := time.Since(start)
		runtime.GOMAXPROCS(old)
		rows = append(rows, timing{Procs: procs, Millis: float64(elapsed.Microseconds()) / 1e3})
		if procs == runtime.NumCPU() {
			return rows
		}
	}
}

func printJSON(v any) {
	b, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	fmt.Println(string(b))
}
