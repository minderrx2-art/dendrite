// Exercise for lesson 03 · Why is the second lookup faster?
//
// (*Cache).get and resume below are empty. Fill them in, then check your work:
//
//	go test                           # the checks name the most likely mistake
//	go run .                          # settles after 24 ms, then after 12 ms
//	go run . -at 0ms,112ms -trace t2  # a lookup at 118 ms misses
//
// Everything else in this file is the lesson's program, unchanged.
package main

import (
	"cmp"
	"container/heap"
	"flag"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

func main() {
	at := flag.String("at", "0ms,40ms", "when the client sends each request, separated by commas")
	ttl := flag.Duration("ttl", 100*time.Millisecond, "how long the cache keeps a value")
	trace := flag.String("trace", "", "print only the lines of one trace, such as t2")
	flag.Parse()

	w := e2(*ttl)
	for _, s := range strings.Split(*at, ",") {
		d, err := time.ParseDuration(strings.TrimSpace(s))
		if err != nil {
			fmt.Fprintln(os.Stderr, "-at:", err)
			os.Exit(2)
		}
		w.emitAt(d)
	}
	w.run()
	w.print(*trace)
}

// Message is the envelope one service sends another.
type Message struct {
	ID          string
	Trace       string
	Kind        string // "request" or "reply"
	Op          string // "get", "read" or "set"
	From, To    string
	Correlation string // a reply names the request it answers
	Key, Value  string
	Hit         bool // in the cache's answer to get: was the key there?
}

// Service works on one message at a time, and each message costs it Cost.
// Messages that arrive while it is busy wait in its inbox.
type Service struct {
	Name    string
	Cost    time.Duration
	busy    bool
	inbox   []Message
	pending map[string]step // what to do with each answer it awaits, by the child call's ID
}

// step is a continuation: the record a service files, under a child call's
// ID, of what to do when that call's answer comes back. It lets the service
// stop working on a request while it waits, and pick it up again later.
type step struct {
	parent     Message // the request this service is answering
	waitingFor string  // "cache get", "db read" or "cache set"; the balancer waits for "app get"
	value      string  // a value to carry across the wait
}

// entry is one cached value and the moment it stops being valid.
type entry struct {
	value   string
	expires time.Duration
}

// Cache keeps each value for ttl after it is stored. It forgets lazily: get
// checks the expiry time when it looks.
type Cache struct {
	ttl     time.Duration
	entries map[string]entry
}

// set stores value under key at now, replacing any older value, and returns
// when it expires.
func (c *Cache) set(key, value string, now time.Duration) time.Duration {
	c.entries[key] = entry{value, now + c.ttl}
	return now + c.ttl
}

// get looks key up at now. An entry is valid until its expiry time and not
// at it: when a lookup and an expiry fall on the same instant, the expiry
// comes first and the lookup misses.
//
// TODO(you): about five lines.
//
//   - A key that is not in c.entries is a miss.
//   - So is an entry whose expiry time has come: at now == e.expires the
//     entry is already gone. Delete it so that the map does not keep it.
func (c *Cache) get(key string, now time.Duration) (string, bool) {
	return "", false
}

// The phases order events that share an instant, using the specification's
// numbers: a workload's emission, then completed work, then arrivals.
const (
	phaseScenario   = 1
	phaseCompletion = 3
	phaseArrival    = 4
)

type event struct {
	at    time.Duration
	phase int
	seq   int    // the order events were scheduled in, to break the last ties
	kind  string // "emit", "arrive" or "complete"
	msg   Message
}

// queue is a min-heap of events, ordered by time, then phase, then sequence.
type queue []event

func (q queue) Len() int { return len(q) }
func (q queue) Less(i, j int) bool {
	a, b := q[i], q[j]
	return cmp.Or(cmp.Compare(a.at, b.at), cmp.Compare(a.phase, b.phase), cmp.Compare(a.seq, b.seq)) < 0
}
func (q queue) Swap(i, j int) { q[i], q[j] = q[j], q[i] }
func (q *queue) Push(x any)   { *q = append(*q, x.(event)) }
func (q *queue) Pop() any {
	old := *q
	e := old[len(old)-1]
	*q = old[:len(old)-1]
	return e
}

// result is one of the client's requests, settled.
type result struct {
	id      string
	latency time.Duration
	value   string
}

// World is everything the simulation knows.
type World struct {
	now      time.Duration
	events   queue
	seq      int
	ids      int // the last message number handed out
	traces   int // the last trace number handed out
	services map[string]*Service
	links    map[string]time.Duration // "app1–cache" → propagation delay
	backends []string                 // the balancer's apps, in link order
	next     int                      // the balancer's round-robin cursor
	cache    *Cache
	db       map[string]string
	sent     map[string]time.Duration // the client's unsettled requests: ID → when sent
	results  []result
	dbReads  int
	hits     int
	misses   int
	lines    []line
}

type line struct{ trace, text string }

// e2 builds experiment E2: client to lb, lb to app1 and app2, and both apps
// to the cache and the database. Every link takes 1 ms to cross, and every
// operation costs 1 ms except a database read, which costs 5 ms. The
// database starts with user:42 = Alice.
func e2(ttl time.Duration) *World {
	w := &World{
		services: map[string]*Service{},
		links:    map[string]time.Duration{},
		backends: []string{"app1", "app2"},
		cache:    &Cache{ttl: ttl, entries: map[string]entry{}},
		db:       map[string]string{"user:42": "Alice"},
		sent:     map[string]time.Duration{},
	}
	for _, name := range []string{"client", "lb", "app1", "app2", "cache", "db"} {
		w.services[name] = &Service{Name: name, Cost: time.Millisecond, pending: map[string]step{}}
	}
	w.services["db"].Cost = 5 * time.Millisecond
	for _, l := range [][2]string{{"client", "lb"}, {"lb", "app1"}, {"lb", "app2"}, {"app1", "cache"}, {"app1", "db"}, {"app2", "cache"}, {"app2", "db"}} {
		w.links[linkName(l[0], l[1])] = time.Millisecond
	}
	return w
}

// linkName names the link between two services the same way whichever end
// is asking.
func linkName(a, b string) string {
	if a > b {
		a, b = b, a
	}
	return a + "–" + b
}

// send gives m the next message ID and schedules its arrival one propagation
// delay later. Bandwidth is unlimited, as in E2.
func (w *World) send(m Message) Message {
	prop, ok := w.links[linkName(m.From, m.To)]
	if !ok {
		panic(m.To + " is not a neighbour of " + m.From)
	}
	w.ids++
	m.ID = "m" + strconv.Itoa(w.ids)
	w.schedule(w.now+prop, phaseArrival, "arrive", m)
	return m
}

// emitAt schedules one of the client's requests.
func (w *World) emitAt(at time.Duration) { w.schedule(at, phaseScenario, "emit", Message{}) }

// emit sends a client request on a new trace. Sending at a scheduled instant
// costs the client no CPU.
func (w *World) emit() {
	w.traces++
	m := w.send(Message{Trace: "t" + strconv.Itoa(w.traces), Kind: "request", Op: "get", From: "client", To: "lb", Key: "user:42"})
	w.sent[m.ID] = w.now
	w.logf(m.Trace, "client", "sends %s to lb · get %s", m.ID, m.Key)
}

// ask sends a child request on the parent's trace and files a step under the
// child's ID, so that the answer can find its way back to parent.
func (w *World) ask(s *Service, to, op string, parent Message, value string) {
	child := w.send(Message{Trace: parent.Trace, Kind: "request", Op: op, From: s.Name, To: to, Key: parent.Key, Value: value})
	s.pending[child.ID] = step{parent: parent, waitingFor: to + " " + op, value: value}
	w.logf(parent.Trace, s.Name, "asks %s: %s %s %s", to, child.ID, op, strings.TrimSpace(parent.Key+" "+value))
}

// reply answers req, sending value back to whoever asked.
func (w *World) reply(s *Service, req Message, value string, hit bool) Message {
	return w.send(Message{Trace: req.Trace, Kind: "reply", Op: req.Op, From: s.Name, To: req.From, Correlation: req.ID, Key: req.Key, Value: value, Hit: hit})
}

// answer replies to req and logs it.
func (w *World) answer(s *Service, req Message, value string) {
	r := w.reply(s, req, value, false)
	w.logf(req.Trace, s.Name, "answers %s: %s %s", req.From, r.ID, value)
}

// schedule adds an event. Virtual time only moves forward, so an event
// before now is a bug in the simulator, not in the simulated system.
func (w *World) schedule(at time.Duration, phase int, kind string, m Message) {
	if at < w.now {
		panic(fmt.Sprintf("%s %s scheduled at %s, before now (%s)", kind, m.ID, ms(at), ms(w.now)))
	}
	w.seq++
	heap.Push(&w.events, event{at: at, phase: phase, seq: w.seq, kind: kind, msg: m})
}

// run takes the events in order until none are left.
func (w *World) run() {
	for w.events.Len() > 0 {
		e := heap.Pop(&w.events).(event)
		w.now = e.at
		switch e.kind {
		case "emit":
			w.emit()
		case "arrive":
			s := w.services[e.msg.To]
			s.inbox = append(s.inbox, e.msg)
			w.admit(s)
		case "complete":
			w.complete(e.msg)
		}
	}
}

// admit starts the oldest message in the inbox if the service is free.
func (w *World) admit(s *Service) {
	if s.busy || len(s.inbox) == 0 {
		return
	}
	m := s.inbox[0]
	s.inbox = s.inbox[1:]
	s.busy = true
	w.schedule(w.now+s.Cost, phaseCompletion, "complete", m)
}

// complete runs when a service finishes working on m. A request goes to the
// service's handler. A reply finds the step filed under the call it answers.
func (w *World) complete(m Message) {
	s := w.services[m.To]
	s.busy = false
	switch {
	case m.Kind == "request":
		w.handle(s, m)
	case s.Name == "client":
		w.settle(m)
	default:
		k, ok := s.pending[m.Correlation]
		if !ok {
			w.logf(m.Trace, s.Name, "%s answers no call of %s's, recorded", m.ID, s.Name)
			break
		}
		delete(s.pending, m.Correlation)
		if s.Name == "lb" {
			w.answer(s, k.parent, m.Value) // relay the app's answer upstream
		} else {
			w.resume(s, k, m)
		}
	}
	w.admit(s)
}

// handle is each service's behaviour when a request is done.
func (w *World) handle(s *Service, m Message) {
	switch s.Name {
	case "lb":
		app := w.backends[w.next%len(w.backends)]
		w.next++
		w.ask(s, app, "get", m, "")
	case "app1", "app2":
		w.ask(s, "cache", "get", m, "") // cache-aside: try the cache first
	case "cache":
		if m.Op == "set" {
			until := w.cache.set(m.Key, m.Value, w.now)
			r := w.reply(s, m, "", false) // an acknowledgement carries no value
			w.logf(m.Trace, s.Name, "stores %s until %s · %s to %s", m.Key, ms(until), r.ID, r.To)
			return
		}
		v, hit := w.cache.get(m.Key, w.now)
		r := w.reply(s, m, v, hit)
		if hit {
			w.hits++
			w.logf(m.Trace, s.Name, "hit %s · %s to %s", v, r.ID, r.To)
		} else {
			w.misses++
			w.logf(m.Trace, s.Name, "miss · %s to %s", r.ID, r.To)
		}
	case "db":
		w.dbReads++
		w.answer(s, m, w.db[m.Key])
	}
}

// resume carries on with the request that step k belongs to, now that reply
// has answered k's child call. A hit is answered at once. A miss reads the
// database, stores what it read in the cache, and answers only when the
// cache has acknowledged the store.
//
// TODO(you): about twelve lines.
//
//   - Switch on k.waitingFor. Each case either asks the next service
//     with w.ask or answers k.parent with w.answer.
//   - After "cache get", a hit (reply.Hit) is answered at once, and a
//     miss reads the database.
//   - After "db read", store what the database returned in the cache.
//     The value you pass to ask is kept in the new step, so you still
//     have it after the next wait.
//   - After "cache set", answer with the kept value.
func (w *World) resume(app *Service, k step, reply Message) {
}

// settle ends one of the client's requests when the client has finished
// working on its answer.
func (w *World) settle(reply Message) {
	sent, ok := w.sent[reply.Correlation]
	if !ok {
		w.logf(reply.Trace, "client", "%s answers no request, recorded", reply.ID)
		return
	}
	delete(w.sent, reply.Correlation)
	w.results = append(w.results, result{reply.Correlation, w.now - sent, reply.Value})
	w.logf(reply.Trace, "client", "%s settled after %s · %s", reply.Correlation, ms(w.now-sent), reply.Value)
}

func (w *World) logf(trace, who, format string, args ...any) {
	w.lines = append(w.lines, line{trace, fmt.Sprintf("%6s  %s  %-6s  %s", ms(w.now), trace, who, fmt.Sprintf(format, args...))})
}

// print writes the log, or one trace's part of it, then the totals.
func (w *World) print(trace string) {
	for _, l := range w.lines {
		if trace == "" || l.trace == trace {
			fmt.Println(l.text)
		}
	}
	var settled []string
	for _, r := range w.results {
		settled = append(settled, r.id+" after "+ms(r.latency))
	}
	fmt.Printf("settled: %s · cache hits %d, misses %d · database reads %d\n", strings.Join(settled, ", "), w.hits, w.misses, w.dbReads)
}

// ms formats virtual time in milliseconds: 4 ms, 1.5 ms.
func ms(d time.Duration) string {
	return strconv.FormatFloat(float64(d)/float64(time.Millisecond), 'f', -1, 64) + " ms"
}
