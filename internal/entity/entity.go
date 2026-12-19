// Package entity puts the finished modules together into services. Each
// service has a name on the network, cores and a mailbox, and a handler
// that decides what to do with a request. A World holds the services of
// one run, the links between them and the calls they make. Every decision
// was made in an earlier module; this one only wires them up.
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

// Defaults returns the specification's defaults for a service: one core,
// 100 places in the mailbox and 1 ms per operation.
func Defaults() Config {
	return Config{Cores: 1, Mailbox: 100, Cost: time.Millisecond}
}

// Handler decides what a service does with a request, once a core has
// spent the request's cost on it. It answers through the service, with
// Reply or Fail.
type Handler func(s *Service, req calls.Message) error

// Echo answers every request with its own payload.
func Echo(s *Service, req calls.Message) error {
	return s.Reply(req, req.Payload)
}

// types is the registry: every type of service a project may declare, and
// the handler its requests get.
var types = map[string]Handler{
	"compute": Echo,
}

// Types lists the types of service a project may declare, sorted.
func Types() []string {
	return slices.Sorted(maps.Keys(types))
}

var (
	// ErrType means a type of service the registry does not know.
	ErrType = errors.New("entity: unknown type")
	// ErrName means a service name that is empty or already taken.
	ErrName = errors.New("entity: invalid name")
	// ErrNoService means a name that no service has.
	ErrNoService = errors.New("entity: no such service")
)

// Stats counts what a service has sent and received.
type Stats struct {
	Received   uint64 // messages that arrived at it
	Sent       uint64 // messages it put on a link
	Overloaded uint64 // requests it turned away with a failure
}

// Service is one simulated service.
type Service struct {
	Name string
	Type string

	world  *World
	cfg    Config
	cpu    *resources.CPU
	handle Handler
	stats  Stats
}

// Stats reports what the service has sent and received.
func (s *Service) Stats() Stats { return s.stats }

// CPU reports what the service's cores have done.
func (s *Service) CPU() resources.Stats { return s.cpu.Stats() }

// World is the services of one run, the links between them and the calls
// they make.
type World struct {
	Engine  *engine.Engine
	Network *network.Network
	Calls   *calls.Table

	// Log, if set, is told everything that happens to a message, in order,
	// with the trace the message belongs to.
	Log func(at model.Time, trace, line string)

	services map[string]*Service
	order    []*Service
}

// NewWorld returns a world with no services, on engine e.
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

// Connect links two services that both exist.
func (w *World) Connect(a, b string, c network.Config) error {
	for _, n := range []string{a, b} {
		if w.services[n] == nil {
			return fmt.Errorf("%w: cannot link %s", ErrNoService, n)
		}
	}
	return w.Network.Connect(a, b, c)
}

// Service returns the service called name.
func (w *World) Service(name string) (*Service, bool) {
	s, ok := w.services[name]
	return s, ok
}

// Services lists every service, in the order they were added.
func (w *World) Services() []*Service { return slices.Clone(w.order) }

// Call makes a root call now, as a workload does: the request leaves at
// once, and making it costs the caller no CPU. Handling the answer will.
// A call to a service that is not a neighbour is refused, and opens no call.
func (w *World) Call(a calls.Ask) (calls.Call, error) {
	s, ok := w.services[a.From]
	if !ok {
		return calls.Call{}, fmt.Errorf("%w: %s cannot call", ErrNoService, a.From)
	}
	done := a.Done
	a.Done = func(c calls.Call) error {
		w.logf(c.Trace, "%s ends %s: %s after %s", c.Caller, c.ID, c.Status, model.Format(c.Latency()))
		if done == nil {
			return nil
		}
		return done(c)
	}
	return w.Calls.Start(a, s.send)
}

// Reply answers req with payload.
func (s *Service) Reply(req calls.Message, payload string) error {
	m, err := s.world.Calls.Reply(req, payload)
	if err != nil {
		return err
	}
	return s.send(m)
}

// Fail answers req with a failure saying why.
func (s *Service) Fail(req calls.Message, reason string) error {
	m, err := s.world.Calls.Fail(req, reason)
	if err != nil {
		return err
	}
	return s.send(m)
}

// send puts m on the link to its receiver. Its size on the wire is its
// payload's.
func (s *Service) send(m calls.Message) error {
	w := s.world
	size := int64(len(m.Payload))
	label := m.ID + " arrives at " + m.To
	_, err := w.Network.Send(m.From, m.To, size, label, func() error {
		r := w.services[m.To]
		r.stats.Received++
		w.logf(m.Trace, "%s arrives at %s", m.ID, r.Name)
		return w.deliver(r, m)
	})
	if err != nil {
		return err
	}
	s.stats.Sent++
	w.logf(m.Trace, "%s sends %s to %s · %s %s", m.From, m.ID, m.To, m.Op, m.Kind)
	return nil
}

// deliver runs when m arrives at s. A request asks s's cores for time: once
// it has had its cost, s serves it; if the mailbox is full, s refuses it.
// An answer is checked first. If it can no longer end its call, it is
// dropped, and costs nothing. Otherwise it goes before every request, is
// never turned away, and can settle its call if still pending at completion.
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

// serve runs s's handler on a request it has finished processing.
func (s *Service) serve(req calls.Message) error {
	s.world.logf(req.Trace, "%s finishes %s", s.Name, req.ID)
	return s.handle(s, req)
}

// refuse answers a request s has no room for with a failure.
func (s *Service) refuse(req calls.Message) error {
	s.stats.Overloaded++
	s.world.logf(req.Trace, "%s turns %s away: overloaded", s.Name, req.ID)
	return s.Fail(req, "overloaded")
}

// drop records an answer that can end nothing. Nothing is spent on it.
func (w *World) drop(m calls.Message, v calls.Verdict) error {
	w.logf(m.Trace, "%s is %s: dropped", m.ID, v)
	return nil
}

// settle ends the call an answer is for, once s has processed the answer.
// If something else ended the call while the answer waited or ran, the
// work on it was wasted.
func (s *Service) settle(m calls.Message) error {
	w := s.world
	w.logf(m.Trace, "%s finishes %s", s.Name, m.ID)
	v, err := w.Calls.Settle(m)
	if err == nil && v != calls.Settles {
		w.logf(m.Trace, "%s was %s: the work on it is wasted", m.ID, v)
	}
	return err
}

func (w *World) logf(trace, format string, args ...any) {
	if w.Log != nil {
		w.Log(w.Engine.Now(), trace, fmt.Sprintf(format, args...))
	}
}
