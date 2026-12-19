// Package entity wires the modules below it into services. A World holds the
// services of one run, the links between them and the calls they make.
package entity

import (
	"errors"
	"fmt"
	"maps"
	"slices"
	"time"

	"dendrite/internal/calls"
	"dendrite/internal/engine"
	"dendrite/internal/model"
	"dendrite/internal/network"
	"dendrite/internal/resources"
)

// Config sets one service's capacity and speed.
type Config struct {
	Cores   int           // operations that can run at once
	Mailbox int           // requests that may wait for a core
	Cost    time.Duration // CPU time per operation: each request, and each answer
}

// Defaults returns the specification's defaults for a service.
func Defaults() Config {
	return Config{Cores: 1, Mailbox: 100, Cost: time.Millisecond}
}

// Handler decides what a service does with a request, once a core has spent
// the request's cost on it. It answers with Reply or Fail.
type Handler func(s *Service, req calls.Message) error

// Echo answers every request with its own payload.
func Echo(s *Service, req calls.Message) error {
	return s.Reply(req, req.Payload)
}

// types is the registry: every type a project may declare, and its handler.
var types = map[string]Handler{
	"compute": Echo,
}

// Types lists the registered types, sorted.
func Types() []string {
	return slices.Sorted(maps.Keys(types))
}

var (
	ErrType      = errors.New("entity: unknown type")
	ErrName      = errors.New("entity: invalid name")
	ErrNoService = errors.New("entity: no such service")
)

// Stats counts what a service has sent and received.
type Stats struct {
	Received   uint64
	Sent       uint64
	Overloaded uint64 // requests turned away with a failure
}

type Service struct {
	Name string
	Type string

	world  *World
	cfg    Config
	cpu    *resources.CPU
	handle Handler
	stats  Stats
}

func (s *Service) Stats() Stats { return s.stats }

func (s *Service) CPU() resources.Stats { return s.cpu.Stats() }

// World is the services of one run, their links and their calls.
type World struct {
	Engine  *engine.Engine
	Network *network.Network
	Calls   *calls.Table

	// Log, if set, is told everything that happens to a message, in order.
	Log func(at model.Time, trace, line string)

	services map[string]*Service
	order    []*Service
}

func NewWorld(e *engine.Engine) *World {
	return &World{Engine: e, Network: network.New(e), Calls: calls.New(e), services: map[string]*Service{}}
}

// Add creates a service of a registered type.
func (w *World) Add(name, typ string, c Config) (*Service, error) {
	handle, ok := types[typ]
	switch {
	case !ok:
		return nil, fmt.Errorf("%w %q for %s: the types are %v", ErrType, typ, name, Types())
	case name == "":
		return nil, fmt.Errorf("%w: a service needs a name", ErrName)
	case w.services[name] != nil:
		return nil, fmt.Errorf("%w: %s is taken", ErrName, name)
	case c.Cost <= 0:
		return nil, fmt.Errorf("%w: %s: each operation costs %s", resources.ErrCost, name, c.Cost)
	}
	cpu, err := resources.New(w.Engine, name, resources.Config{Cores: c.Cores, Mailbox: c.Mailbox})
	if err != nil {
		return nil, err
	}
	s := &Service{Name: name, Type: typ, world: w, cfg: c, cpu: cpu, handle: handle}
	w.services[name] = s
	w.order = append(w.order, s)
	return s, nil
}

func (w *World) Connect(a, b string, c network.Config) error {
	for _, n := range []string{a, b} {
		if w.services[n] == nil {
			return fmt.Errorf("%w: cannot link %s", ErrNoService, n)
		}
	}
	return w.Network.Connect(a, b, c)
}

func (w *World) Service(name string) (*Service, bool) {
	s, ok := w.services[name]
	return s, ok
}

// Services lists every service, in the order they were added.
func (w *World) Services() []*Service { return slices.Clone(w.order) }

// Call makes a root call now, as a workload does. Making it costs the caller
// no CPU; handling the answer will. A call to a service that is not a
// neighbour is refused, and opens no call.
func (w *World) Call(a calls.Ask) (calls.Call, error) {
	s, ok := w.services[a.From]
	if !ok {
		return calls.Call{}, fmt.Errorf("%w: %s cannot call", ErrNoService, a.From)
	}
	done := a.Done
	a.Done = func(c calls.Call) error {
		w.logf(c.Trace, "%s ends %s call (%s): %s after %s", c.Caller, c.Op, c.ID, c.Status, model.Format(c.Latency()))
		if done == nil {
			return nil
		}
		return done(c)
	}
	return w.Calls.Start(a, s.send)
}

func (s *Service) Reply(req calls.Message, payload string) error {
	m, err := s.world.Calls.Reply(req, payload)
	if err != nil {
		return err
	}
	return s.send(m)
}

func (s *Service) Fail(req calls.Message, reason string) error {
	m, err := s.world.Calls.Fail(req, reason)
	if err != nil {
		return err
	}
	return s.send(m)
}

// send puts m on the link to its receiver. Only the payload counts towards
// its size on the wire.
func (s *Service) send(m calls.Message) error {
	w := s.world
	size := int64(len(m.Payload))
	label := m.ID + " arrives at " + m.To
	_, err := w.Network.Send(m.From, m.To, size, label, func() error {
		r := w.services[m.To]
		r.stats.Received++
		w.logf(m.Trace, "%s arrives at %s", describe(m), r.Name)
		return w.deliver(r, m)
	})
	if err != nil {
		return err
	}
	s.stats.Sent++
	what := describe(m)
	if m.Correlation != "" {
		what = fmt.Sprintf("%s %s (%s, answers %s)", m.Op, m.Kind, m.ID, m.Correlation)
	}
	w.logf(m.Trace, "%s sends %s to %s", m.From, what, m.To)
	return nil
}

// describe names m in the log by what it is, then its ID: "echo request (m1)".
func describe(m calls.Message) string {
	return fmt.Sprintf("%s %s (%s)", m.Op, m.Kind, m.ID)
}

// deliver runs when m arrives at s. A request asks s's cores for time: once
// it has had its cost, s serves it; if the mailbox is full, s refuses it. An
// answer that can no longer end its call is dropped, and costs nothing. Any
// other goes before every request, is never turned away, and settles its
// call if that is still pending at completion.
func (w *World) deliver(s *Service, m calls.Message) error {
	if m.Kind == calls.Request {
		return s.cpu.Request(resources.Job{
			Label:  m.ID,
			Cost:   s.cfg.Cost,
			Done:   func() error { return s.serve(m) },
			Reject: func() error { return s.refuse(m) },
		})
	}
	if v := w.Calls.Check(m); v != calls.Settles {
		return w.drop(m, v)
	}
	return s.cpu.Continue(resources.Job{
		Label: m.ID,
		Cost:  s.cfg.Cost,
		Done:  func() error { return s.settle(m) },
	})
}

func (s *Service) serve(req calls.Message) error {
	s.world.logf(req.Trace, "%s finishes %s", s.Name, describe(req))
	return s.handle(s, req)
}

func (s *Service) refuse(req calls.Message) error {
	s.stats.Overloaded++
	s.world.logf(req.Trace, "%s turns %s away: overloaded", s.Name, describe(req))
	return s.Fail(req, "overloaded")
}

func (w *World) drop(m calls.Message, v calls.Verdict) error {
	w.logf(m.Trace, "%s is %s: dropped", describe(m), v)
	return nil
}

// settle ends the call an answer is for, once s has processed the answer. If
// the call ended in the meantime, the work was wasted.
func (s *Service) settle(m calls.Message) error {
	w := s.world
	w.logf(m.Trace, "%s finishes %s", s.Name, describe(m))
	v, err := w.Calls.Settle(m)
	if err == nil && v != calls.Settles {
		w.logf(m.Trace, "%s was %s: the work on it is wasted", describe(m), v)
	}
	return err
}

func (w *World) logf(trace, format string, args ...any) {
	if w.Log != nil {
		w.Log(w.Engine.Now(), trace, fmt.Sprintf(format, args...))
	}
}
