package tables

import "testing"

// TestClamp is table-driven: one loop runs every case, and each case is a
// named subtest, so a failure says which case broke.
func TestClamp(t *testing.T) {
	cases := []struct {
		name      string
		v, lo, hi int
		want      int
	}{
		{"inside", 5, 0, 10, 5},
		{"below", -3, 0, 10, 0},
		{"above", 42, 0, 10, 10},
		{"on the edge", 10, 0, 10, 10},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := Clamp(c.v, c.lo, c.hi); got != c.want {
				t.Errorf("Clamp(%d, %d, %d) = %d, want %d",
					c.v, c.lo, c.hi, got, c.want)
			}
		})
	}
}

// BenchmarkClamp times Clamp. b.Loop runs the body as many times as it
// takes to measure it reliably; go test runs benchmarks only with -bench.
func BenchmarkClamp(b *testing.B) {
	for b.Loop() {
		Clamp(42, 0, 10)
	}
}
