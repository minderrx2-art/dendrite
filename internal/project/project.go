// Package project reads a project folder and checks it, so that a mistake
// stops the run before its first event instead of spoiling it halfway.
// It knows files and names, and nothing about simulation.
package project

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"regexp"
	"slices"
	"strings"
	"time"

	"go.yaml.in/yaml/v3"

	"dendrite/internal/model"
)

// File is the project definition inside a project folder.
const File = "project.yaml"

// ErrInvalid means the project cannot run as written. The *Error that
// wraps it lists every problem found.
var ErrInvalid = errors.New("invalid project")

// Types are the entity types a project may name. This guide builds only
// compute; the run refuses the others before the first event.
var Types = []string{
	"cache", "client", "compute", "database", "load_balancer", "queue",
}

// Properties are what a point assertion can observe about an entity.
var Properties = []string{
	"status", "pending", "succeeded", "failed", "timed_out",
}

// Project is a saved experiment: the services, the links between them, the
// requests to make and the checks to run, as project.yaml spells them.
type Project struct {
	Version    int              `yaml:"version"`
	Run        Run              `yaml:"run"`
	Entities   []Entity         `yaml:"entities"`
	Links      []Link           `yaml:"links"`
	Workloads  []Workload       `yaml:"workloads"`
	Scenario   []map[string]any `yaml:"scenario"`
	Assertions []Assertion      `yaml:"assertions"`
}

// Run says how long to run. Every run here is unpaced: it goes as fast as
// the host allows, so Speed is read but not used, and nothing is random
// yet, so neither is Seed.
type Run struct {
	Mode     string   `yaml:"mode"` // only "fixed": stop at Duration
	Duration Duration `yaml:"duration"`
	Seed     int64    `yaml:"seed"`
	Speed    float64  `yaml:"speed"`
}

// Entity is one service.
type Entity struct {
	ID     string `yaml:"id"`
	Type   string `yaml:"type"`
	Config Config `yaml:"config"`
}

// Config overrides a service's defaults. A nil field was not written, and
// keeps the default: one core, 100 waiting places, 1 ms per operation.
type Config struct {
	Cores   *int      `yaml:"cores"`
	Mailbox *int      `yaml:"mailbox"`
	Cost    *Duration `yaml:"cost"`
}

// Link joins two entities in both directions.
type Link struct {
	ID        string   `yaml:"id"`
	From      string   `yaml:"from"`
	To        string   `yaml:"to"`
	Latency   Duration `yaml:"latency"`
	Bandwidth int64    `yaml:"bandwidth"` // bytes per second; 0: unlimited
}

// Workload makes root calls at one instant: Burst requests from From to
// To, each with its own ID.
type Workload struct {
	At      Duration       `yaml:"at"`
	From    string         `yaml:"from"`
	To      string         `yaml:"to"`
	Op      string         `yaml:"op"`
	Payload map[string]any `yaml:"payload"`
	Timeout *Duration      `yaml:"timeout"` // nil: 1 s
	Burst   *int           `yaml:"burst"`   // nil: one request

	// JSON is Payload as Load encoded it, with sorted keys, or {}.
	JSON string `yaml:"-"`
}

// Assertion checks one property of one entity at one instant.
type Assertion struct {
	Entity   string   `yaml:"entity"`
	At       Duration `yaml:"at"`
	Property string   `yaml:"property"`
	Expected string   `yaml:"expected"`
}

// Duration is a length of virtual time written with a unit, such as 1ms.
type Duration time.Duration

// UnmarshalYAML reads a Duration with model.ParseDuration, so a bare 5 is
// an error and not 5 nanoseconds. Returning a *yaml.TypeError lets the
// decoder carry on and report every unreadable value, not just this one.
func (d *Duration) UnmarshalYAML(n *yaml.Node) error {
	t, err := model.ParseDuration(n.Value)
	if err != nil {
		msg := fmt.Sprintf("line %d: %v", n.Line, err)
		return &yaml.TypeError{Errors: []string{msg}}
	}
	*d = Duration(t)
	return nil
}

// Diagnostic is one problem and where it is: a path such as
// workloads[0].to, or a line number from the decoder.
type Diagnostic struct {
	Path    string
	Message string
}

func (d Diagnostic) String() string {
	if d.Path == "" {
		return d.Message
	}
	return d.Path + ": " + d.Message
}

// Error lists every problem found in a project file. It wraps ErrInvalid.
type Error struct {
	Diagnostics []Diagnostic
}

func (e *Error) Error() string {
	lines := make([]string, len(e.Diagnostics))
	for i, d := range e.Diagnostics {
		lines[i] = File + ": " + d.String()
	}
	return strings.Join(lines, "\n")
}

func (e *Error) Unwrap() error { return ErrInvalid }

// Load reads File from fsys, the project folder, and checks it. It returns
// the project, or an *Error listing every problem found. Any other error
// means the folder could not be read at all.
func Load(fsys fs.FS) (*Project, error) {
	src, err := fs.ReadFile(fsys, File)
	if errors.Is(err, fs.ErrNotExist) {
		msg := "not found: is this a project folder?"
		return nil, &Error{[]Diagnostic{{Message: msg}}}
	}
	if err != nil {
		return nil, err
	}
	p, err := decode(src)
	if err != nil {
		return nil, err
	}
	if found := p.check(); len(found) > 0 {
		return nil, &Error{found}
	}
	return p, nil
}

// decode reads the file strictly. An unknown field, a repeated key or a
// value of the wrong kind is an error, never quietly ignored. A file that
// is not YAML at all stops at its first broken line.
func decode(src []byte) (*Project, error) {
	dec := yaml.NewDecoder(bytes.NewReader(src))
	dec.KnownFields(true)
	var p Project
	err := dec.Decode(&p)
	var te *yaml.TypeError
	switch {
	case errors.Is(err, io.EOF):
		return nil, &Error{[]Diagnostic{{Message: "the file is empty"}}}
	case errors.As(err, &te):
		found := make([]Diagnostic, len(te.Errors))
		for i, msg := range te.Errors {
			found[i] = Diagnostic{Message: msg}
		}
		return nil, &Error{found}
	case err != nil:
		msg := strings.TrimPrefix(err.Error(), "yaml: ")
		return nil, &Error{[]Diagnostic{{Message: msg}}}
	}
	return &p, nil
}

var name = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_-]{0,63}$`)

// checker collects diagnostics, so one pass reports every problem.
type checker struct {
	found []Diagnostic
	ids   map[string]bool // entity IDs seen so far
	end   time.Duration   // when the run stops
}

func (c *checker) addf(path, format string, args ...any) {
	msg := fmt.Sprintf(format, args...)
	c.found = append(c.found, Diagnostic{path, msg})
}

// check finds every problem in a project that decoded, in file order. It
// also encodes each workload's payload as JSON, once.
func (p *Project) check() []Diagnostic {
	c := &checker{ids: map[string]bool{}, end: time.Duration(p.Run.Duration)}
	if p.Version != 1 {
		c.addf("version", "%d is not a version this guide reads; use 1",
			p.Version)
	}
	switch p.Run.Mode {
	case "fixed":
	case "continuous":
		c.addf("run.mode", "continuous runs are not supported yet; use fixed")
	default:
		c.addf("run.mode", "%q is not a mode; use fixed", p.Run.Mode)
	}
	if c.end <= 0 {
		c.addf("run.duration", "a fixed run needs a duration, such as 10ms")
	}
	for i, e := range p.Entities {
		at := fmt.Sprintf("entities[%d]", i)
		c.name(at+".id", e.ID)
		if c.ids[e.ID] {
			c.addf(at+".id", "%q is already an entity", e.ID)
		}
		c.ids[e.ID] = true
		if !slices.Contains(Types, e.Type) {
			c.addf(at+".type", "%q is not a type; use one of %s",
				e.Type, strings.Join(Types, ", "))
		}
		c.positive(at+".config.cores", e.Config.Cores)
		c.positive(at+".config.mailbox", e.Config.Mailbox)
		if d := e.Config.Cost; d != nil && *d == 0 {
			c.addf(at+".config.cost", "an operation must take some time")
		}
	}
	c.links(p.Links)
	for i := range p.Workloads {
		w := &p.Workloads[i]
		at := fmt.Sprintf("workloads[%d]", i)
		c.within(at+".at", w.At)
		c.entity(at+".from", w.From)
		c.entity(at+".to", w.To)
		if w.Op == "" {
			c.addf(at+".op", "a request needs an operation, such as echo")
		}
		if d := w.Timeout; d != nil && *d == 0 {
			c.addf(at+".timeout", "a call needs time to be answered")
		}
		c.positive(at+".burst", w.Burst)
		w.JSON = c.json(at+".payload", w.Payload)
	}
	if len(p.Scenario) > 0 {
		c.addf("scenario", "scenario actions are not supported yet; use []")
	}
	for i, a := range p.Assertions {
		at := fmt.Sprintf("assertions[%d]", i)
		c.entity(at+".entity", a.Entity)
		c.within(at+".at", a.At)
		if !slices.Contains(Properties, a.Property) {
			c.addf(at+".property", "%q is not a property; use one of %s",
				a.Property, strings.Join(Properties, ", "))
		}
		if a.Expected == "" {
			c.addf(at+".expected", "an assertion needs a value to expect")
		}
	}
	return c.found
}

// links checks each link's names and numbers, and that no pair of entities
// is linked twice, in either direction.
func (c *checker) links(links []Link) {
	ids, pairs := map[string]bool{}, map[[2]string]bool{}
	for i, l := range links {
		at := fmt.Sprintf("links[%d]", i)
		c.name(at+".id", l.ID)
		if ids[l.ID] {
			c.addf(at+".id", "%q is already a link", l.ID)
		}
		ids[l.ID] = true
		c.entity(at+".from", l.From)
		c.entity(at+".to", l.To)
		pair := [2]string{min(l.From, l.To), max(l.From, l.To)}
		switch {
		case l.From == l.To:
			c.addf(at, "a link joins two different entities")
		case pairs[pair]:
			c.addf(at, "%s and %s are already linked", pair[0], pair[1])
		}
		pairs[pair] = true
		if l.Latency == 0 {
			c.addf(at+".latency", "a link needs a latency, such as 1ms")
		}
		if l.Bandwidth < 0 {
			c.addf(at+".bandwidth", "use 0 for unlimited, or bytes per second")
		}
	}
}

func (c *checker) name(path, s string) {
	if !name.MatchString(s) {
		c.addf(path, "%q is not a name: use a letter, then up to 63 "+
			"letters, digits, _ or -", s)
	}
}

func (c *checker) entity(path, id string) {
	if !c.ids[id] {
		c.addf(path, "unknown entity %q", id)
	}
}

func (c *checker) positive(path string, n *int) {
	if n != nil && *n < 1 {
		c.addf(path, "must be 1 or more, not %d", *n)
	}
}

func (c *checker) within(path string, d Duration) {
	if t := time.Duration(d); t > c.end {
		c.addf(path, "%s is after the run ends at %s",
			model.Format(t), model.Format(c.end))
	}
}

// json encodes a payload. encoding/json sorts map keys, so the same payload
// always gives the same bytes, and the same size on the wire.
func (c *checker) json(path string, payload map[string]any) string {
	if payload == nil {
		return "{}"
	}
	b, err := json.Marshal(payload)
	if err != nil {
		c.addf(path, "cannot be sent as JSON: %v", err)
	}
	return string(b)
}
