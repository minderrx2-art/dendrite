// Package network models the links between services: which services may
// talk to each other directly, and how long a message takes to cross. It
// knows nothing about messages or services. It moves a number of bytes from
// one name to another, and runs a function when the last byte arrives.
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

// Config sets one link's timing. Both directions share it.
type Config struct {
	Latency   time.Duration // propagation, each way; must be positive
	Bandwidth int64         // bytes per second, each way; 0 means unlimited
}

// Hop is the plan for one message crossing one link, fixed when it is sent.
type Hop struct {
	Sent   model.Time // when the sender handed it over
	Start  model.Time // when its first byte went onto the wire
	Finish model.Time // when its last byte went onto the wire
	Arrive model.Time // when its last byte reached the far end
}

// Stats counts what a network has carried so far.
type Stats struct {
	Sent     uint64 // messages accepted onto a link
	Bytes    uint64 // their bytes
	Rejected uint64 // sends refused because the services are not neighbours
}

var (
	// ErrLink means a link the network cannot model.
	ErrLink = errors.New("network: invalid link")
	// ErrNotNeighbour means a send between services with no link between them.
	ErrNotNeighbour = errors.New("network: not a neighbour")
)

// direction is one way along a link: a transmitter that puts one message
// on the wire at a time, in the order they were sent.
type direction struct {
	free model.Time // when it finishes putting its last message on the wire
}

type link struct {
	cfg    Config
	ab, ba direction // ab carries messages from the link's first end
}

// pair names a link by its two ends in a fixed order, so that A–B and B–A
// are the same key.
type pair struct{ a, b string }

func key(x, y string) pair {
	if y < x {
		x, y = y, x
	}
	return pair{x, y}
}

// Network is the links of one run. Like everything built on the engine, it
// is used only from inside events, so it needs no lock.
type Network struct {
	eng   *engine.Engine
	links map[pair]*link
	stats Stats
}

// New returns a network with no links.
func New(e *engine.Engine) *Network {
	return &Network{eng: e, links: map[pair]*link{}}
}

// Stats reports what the network has carried so far.
func (n *Network) Stats() Stats { return n.stats }

// Connect adds a link between the services a and b. There is at most one
// link per pair, and none from a service to itself.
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
// is not a neighbour is refused at once: it reserves nothing and schedules
// nothing.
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

// transmission is how long bytes take to go onto a wire that carries
// bytesPerSecond, rounded up to a whole nanosecond: a message never takes
// less time than its size needs. A bandwidth of 0 means unlimited.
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
		ns++ // part of a nanosecond still occupies the wire
	}
	return time.Duration(ns), nil
}

// reserve books this transmitter for a message handed over at now, which
// needs tx on the wire and prop to cross. The message starts once both it
// and the transmitter are ready. The transmitter is free again when the
// last byte is on the wire: propagation does not hold it, so messages
// travel the link side by side.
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
