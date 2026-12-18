package project_test

import (
	"errors"
	"fmt"
	"os"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"dendrite/internal/model"
	"dendrite/internal/project"
)

// pair is the specification's minimal pair, line for line. The line
// numbers in the expected messages below count from its first line.
const pair = `version: 1
run: {mode: fixed, duration: 10ms, seed: 42, speed: 1}
entities:
  - {id: A, type: compute}
  - {id: B, type: compute}
links:
  - {id: ab, from: A, to: B, latency: 1ms}
workloads:
  - {at: 0ms, from: A, to: B, op: echo, payload: {text: hello}}
scenario: []
assertions:
  - {entity: B, at: 4ms, property: status, expected: running}
`

// load reads src as project.yaml from a folder held in memory.
func load(src string) (*project.Project, error) {
	folder := fstest.MapFS{project.File: {Data: []byte(src)}}
	return project.Load(folder)
}

// problems returns the diagnostics in err, one string each.
func problems(t *testing.T, err error) []string {
	t.Helper()
	var pe *project.Error
	if !errors.As(err, &pe) {
		t.Fatalf("err = %v, want a *project.Error listing the problems", err)
	}
	if !errors.Is(err, project.ErrInvalid) {
		t.Errorf("errors.Is(err, ErrInvalid) = false: callers rely on it")
	}
	var out []string
	for _, d := range pe.Diagnostics {
		out = append(out, d.String())
	}
	return out
}

func TestMinimalPairLoads(t *testing.T) {
	p, err := load(pair)
	if err != nil {
		t.Fatal(err)
	}
	if p.Version != 1 || p.Run.Mode != "fixed" ||
		time.Duration(p.Run.Duration) != 10*time.Millisecond {
		t.Errorf("run = %+v, want version 1, a fixed run of 10ms", p.Run)
	}
	if len(p.Entities) != 2 || p.Entities[1].ID != "B" {
		t.Errorf("entities = %+v, want A and B", p.Entities)
	}
	if c := p.Entities[0].Config; c.Cores != nil || c.Cost != nil {
		t.Errorf("A's config = %+v, want nothing set: no config was written", c)
	}
	if l := p.Links[0]; time.Duration(l.Latency) != time.Millisecond {
		t.Errorf("link latency = %v, want 1ms", time.Duration(l.Latency))
	}
	w := p.Workloads[0]
	if w.JSON != `{"text":"hello"}` || w.Timeout != nil || w.Burst != nil {
		t.Errorf("workload = %+v, want payload {\"text\":\"hello\"} and "+
			"no timeout or burst written", w)
	}
	a := p.Assertions[0]
	if a.Expected != "running" || time.Duration(a.At) != 4*time.Millisecond {
		t.Errorf("assertion = %+v, want B status running at 4ms", a)
	}
}

// Each change below makes one mistake in the minimal pair, and expects the
// one diagnostic that names it.
func TestEachMistakeIsNamed(t *testing.T) {
	for _, c := range []struct{ name, from, to, want string }{
		{"misspelt field", "latency: 1ms", "latncy: 1ms",
			"line 7: field latncy not found in type project.Link"},
		{"bare number", "latency: 1ms", "latency: 1",
			`line 7: duration "1" needs a unit, such as 0ms or 5ms`},
		{"repeated key", "latency: 1ms", "latency: 1ms, latency: 2ms",
			`line 7: mapping key "latency" already defined at line 7`},
		{"duplicate entity", "  - {id: B, type: compute}\n",
			"  - {id: B, type: compute}\n  - {id: B, type: compute}\n",
			`entities[2].id: "B" is already an entity`},
		{"unknown entity", "to: B, op", "to: C, op",
			`workloads[0].to: unknown entity "C"`},
		{"assertion after the end", "at: 4ms", "at: 12ms",
			"assertions[0].at: 12 ms is after the run ends at 10 ms"},
		{"unknown type", "{id: B, type: compute}", "{id: B, type: vm}",
			`entities[1].type: "vm" is not a type; use one of cache, ` +
				"client, compute, database, load_balancer, queue"},
		{"bad name", "  - {id: B, type: compute}\n",
			"  - {id: B, type: compute}\n  - {id: 2B, type: compute}\n",
			`entities[2].id: "2B" is not a name: use a letter, then up ` +
				"to 63 letters, digits, _ or -"},
		{"second version", "version: 1", "version: 2",
			"version: 2 is not a version this guide reads; use 1"},
		{"continuous run", "mode: fixed", "mode: continuous",
			"run.mode: continuous runs are not supported yet; use fixed"},
		{"self link", "to: B, latency", "to: A, latency",
			"links[0]: a link joins two different entities"},
		{"zero cores", "{id: A, type: compute}",
			"{id: A, type: compute, config: {cores: 0}}",
			"entities[0].config.cores: must be 1 or more, not 0"},
		{"scenario", "scenario: []", "scenario: [{at: 1ms, action: crash}]",
			"scenario: scenario actions are not supported yet; use []"},
		{"unknown property", "property: status", "property: colour",
			`assertions[0].property: "colour" is not a property; use one ` +
				"of status, pending, succeeded, failed, timed_out"},
	} {
		t.Run(c.name, func(t *testing.T) {
			_, err := load(strings.Replace(pair, c.from, c.to, 1))
			got := problems(t, err)
			if !slices.Equal(got, []string{c.want}) {
				t.Errorf("diagnostics =\n%s\nwant just\n%s",
					strings.Join(got, "\n"), c.want)
			}
		})
	}
}

func TestEveryProblemIsReported(t *testing.T) {
	_, err := load(`version: 1
run: {mode: fixed, duration: 10ms}
entities:
  - {id: A, type: compute}
  - {id: A, type: compute}
links:
  - {id: ab, from: A, to: C, latency: 1ms}
workloads:
  - {at: 12ms, from: A, to: C, op: echo}
assertions:
  - {entity: B, at: 4ms, property: status, expected: running}
`)
	want := []string{
		`entities[1].id: "A" is already an entity`,
		`links[0].to: unknown entity "C"`,
		"workloads[0].at: 12 ms is after the run ends at 10 ms",
		`workloads[0].to: unknown entity "C"`,
		`assertions[0].entity: unknown entity "B"`,
	}
	if got := problems(t, err); !slices.Equal(got, want) {
		t.Errorf("diagnostics =\n%s\nwant every problem, in file order:\n%s",
			strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestEveryUnreadableValueIsReported(t *testing.T) {
	src := strings.Replace(pair, "latency: 1ms", "latncy: 1ms", 1)
	src = strings.Replace(src, "at: 4ms", "at: 4", 1)
	want := []string{
		"line 7: field latncy not found in type project.Link",
		`line 12: duration "4" needs a unit, such as 0ms or 5ms`,
	}
	_, err := load(src)
	if got := problems(t, err); !slices.Equal(got, want) {
		t.Errorf("diagnostics =\n%s\nwant both, not just the first:\n%s",
			strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestUnlinkedWorkloadIsValid(t *testing.T) {
	src := strings.Replace(pair, "  - {id: B, type: compute}\n",
		"  - {id: B, type: compute}\n  - {id: C, type: compute}\n", 1)
	src = strings.Replace(src, "to: B, op", "to: C, op", 1)
	if _, err := load(src); err != nil {
		t.Errorf("A calls C with no link between them: err = %v, want "+
			"none. Every name exists; the run refuses the send itself", err)
	}
}

func TestPayloadBecomesJSON(t *testing.T) {
	for _, c := range []struct{ payload, want string }{
		{"payload: {text: hello}", `{"text":"hello"}`},
		{"payload: {text: hi, n: 2, tags: [a, b]}",
			`{"n":2,"tags":["a","b"],"text":"hi"}`},
		{"", `{}`},
	} {
		src := strings.Replace(pair, "payload: {text: hello}", c.payload, 1)
		src = strings.Replace(src, "echo, }", "echo}", 1)
		p, err := load(src)
		if err != nil {
			t.Fatalf("%s: %v", c.payload, err)
		}
		if got := p.Workloads[0].JSON; got != c.want {
			t.Errorf("%q gives %s, want %s: keys sorted, {} if none",
				c.payload, got, c.want)
		}
	}
}

func TestConfigSetsOnlyWhatItNames(t *testing.T) {
	src := strings.Replace(pair, "{id: B, type: compute}",
		"{id: B, type: compute, config: {mailbox: 6000}}", 1)
	p, err := load(src)
	if err != nil {
		t.Fatal(err)
	}
	c := p.Entities[1].Config
	if c.Cores != nil || c.Cost != nil ||
		c.Mailbox == nil || *c.Mailbox != 6000 {
		t.Errorf("config = %+v, want only the mailbox set, to 6000", c)
	}
}

func TestMissingFileIsInvalid(t *testing.T) {
	_, err := project.Load(fstest.MapFS{})
	want := []string{"not found: is this a project folder?"}
	if got := problems(t, err); !slices.Equal(got, want) {
		t.Errorf("diagnostics = %q, want %q", got, want)
	}
}

// ExampleLoad reads the example project from disk, as the command will.
func ExampleLoad() {
	p, err := project.Load(os.DirFS("../../examples/pair"))
	if err != nil {
		fmt.Println(err)
		return
	}
	ms := func(d project.Duration) string {
		return model.Format(time.Duration(d))
	}
	fmt.Printf("version %d, %s run of %s\n",
		p.Version, p.Run.Mode, ms(p.Run.Duration))
	for _, e := range p.Entities {
		fmt.Println(e.ID, e.Type)
	}
	for _, l := range p.Links {
		fmt.Printf("%s joins %s and %s: %s\n",
			l.ID, l.From, l.To, ms(l.Latency))
	}
	for _, w := range p.Workloads {
		fmt.Printf("at %s %s asks %s: %s %s\n",
			ms(w.At), w.From, w.To, w.Op, w.JSON)
	}
	for _, a := range p.Assertions {
		fmt.Printf("at %s expect %s %s = %s\n",
			ms(a.At), a.Entity, a.Property, a.Expected)
	}
	// Output:
	// version 1, fixed run of 10 ms
	// A compute
	// B compute
	// ab joins A and B: 1 ms
	// at 0 ms A asks B: echo {"text":"hello"}
	// at 4 ms expect B status = running
}
