// Package network models the links between services: who may talk to whom,
// and how long a message takes to cross. It moves bytes between names, and
// knows nothing about messages or services.
package network

import (
	"errors"
	"fmt"
	"math"
	"slices"
	"time"

	"dendrite/internal/engine"
	"dendrite/internal/model"
)

// Config sets one link's timing, shared by both directions.
type Config struct {
	Latency   time.Duration // propagation, each way; must be positive
	Bandwidth int64         // bytes per second, each way; 0 means unlimited
}

// Hop is the plan for one message crossing one link, fixed when it is sent.
type Hop struct {
	Sent   model.Time // the sender handed it over
	Start  model.Time // its first byte went onto the wire
	Finish model.Time // its last byte went onto the wire
	Arrive model.Time // its last byte reached the far end
}

// Stats counts what a network has carried so far.
type Stats struct {
	Sent     uint64
	Bytes    uint64
	Rejected uint64 // sends to a service that is not a neighbour
}

var (
	ErrLink         = errors.New("network: invalid link")
	ErrNotNeighbour = errors.New("network: not a neighbour")
)

// direction is one way along a link: a transmitter that puts one message on
// the wire at a time, in sending order.
type direction struct {
	free model.Time // when its last message is all on the wire
}

type link struct {
	cfg    Config
	ab, ba direction // ab carries messages from the link's first end
}

// pair names a link by its two ends in a fixed order, so A–B and B–A are the
// same key.
type pair struct{ a, b string }

func key(x, y string) pair {
	if y < x {
		x, y = y, x
	}
	return pair{x, y}
}

// Network is the links of one run.
type Network struct {
	eng   *engine.Engine
	links map[pair]*link
	stats Stats
}

func New(e *engine.Engine) *Network {
	return &Network{eng: e, links: map[pair]*link{}}
}

func (n *Network) Stats() Stats { return n.stats }

// Connect adds a link between a and b: at most one per pair, and none from a
// service to itself.
func (n *Network) Connect(a, b string, c Config) error {
	switch {
	case a == "" || b == "":
		return fmt.Errorf("%w: a link needs two named ends", ErrLink)
	case a == b:
		return fmt.Errorf("%w: %s cannot link to itself", ErrLink, a)
	case c.Latency <= 0:
		return fmt.Errorf("%w: %s–%s: latency %s must be positive", ErrLink, a, b, c.Latency)
	case c.Bandwidth < 0:
		return fmt.Errorf("%w: %s–%s: bandwidth %d B/s is negative", ErrLink, a, b, c.Bandwidth)
	}
	k := key(a, b)
	if _, ok := n.links[k]; ok {
		return fmt.Errorf("%w: %s and %s are already linked", ErrLink, k.a, k.b)
	}
	n.links[k] = &link{cfg: c}
	return nil
}

// Neighbours returns the services linked to name, sorted by name.
func (n *Network) Neighbours(name string) []string {
	var out []string
	for k := range n.links {
		switch name {
		case k.a:
			out = append(out, k.b)
		case k.b:
			out = append(out, k.a)
		}
	}
	slices.Sort(out)
	return out
}

// Send puts bytes on the link from one service to another and runs deliver
// when the last byte arrives, in the arrive phase. A send to a service that
// is not a neighbour is refused, and reserves nothing.
func (n *Network) Send(from, to string, bytes int64, label string, deliver func() error) (Hop, error) {
	k := key(from, to)
	l, ok := n.links[k]
	if !ok {
		n.stats.Rejected++
		return Hop{}, fmt.Errorf("%w: %s cannot send to %s", ErrNotNeighbour, from, to)
	}
	if bytes < 0 {
		return Hop{}, fmt.Errorf("network: %s: %d bytes is negative", label, bytes)
	}
	tx, err := transmission(bytes, l.cfg.Bandwidth)
	if err != nil {
		return Hop{}, fmt.Errorf("network: %s: %w", label, err)
	}
	d := &l.ab
	if from != k.a {
		d = &l.ba
	}
	h, err := d.reserve(n.eng.Now(), tx, l.cfg.Latency)
	if err != nil {
		return Hop{}, fmt.Errorf("network: %s: %w", label, err)
	}
	if err := n.eng.Schedule(h.Arrive, engine.PhaseArrive, label, deliver); err != nil {
		return Hop{}, err
	}
	n.stats.Sent++
	n.stats.Bytes += uint64(bytes)
	return h, nil
}

// transmission is how long bytes take to go onto the wire, rounded up so
// that a message never takes less time than its size needs. A bandwidth of 0
// means unlimited.
func transmission(bytes, bytesPerSecond int64) (time.Duration, error) {
	if bytesPerSecond == 0 {
		return 0, nil
	}
	if bytes > math.MaxInt64/int64(time.Second) {
		return 0, fmt.Errorf("%d bytes: %w", bytes, model.ErrOverflow)
	}
	scaled := bytes * int64(time.Second)
	ns := scaled / bytesPerSecond
	if scaled%bytesPerSecond != 0 {
		ns++
	}
	return time.Duration(ns), nil
}

// reserve books this transmitter for a message handed over at now, which
// needs tx on the wire and prop to cross. The message starts once the
// transmitter is free. Propagation does not hold the transmitter, so
// messages travel the link side by side.
func (d *direction) reserve(now model.Time, tx, prop time.Duration) (Hop, error) {
	start := max(now, d.free)
	finish, err := model.Add(start, tx)
	if err != nil {
		return Hop{}, err
	}
	arrive, err := model.Add(finish, prop)
	if err != nil {
		return Hop{}, err
	}
	d.free = finish // only now: a plan that overflows books nothing
	return Hop{Sent: now, Start: start, Finish: finish, Arrive: arrive}, nil
}
