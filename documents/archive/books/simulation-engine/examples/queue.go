// One station with a fixed number of cores and a first-in, first-out
// queue, fed by seeded random arrivals. A companion to lookup.go.
// Run with Go 1.22+. Try -cores 2, -service-dist exp, -arrivals even
// or -seed 7. The same flags and seed always print the same numbers.
package main

import (
	"container/heap"
	"flag"
	"fmt"
	"math"
	"math/rand/v2"
	"os"
	"slices"
	"time"
)

type Kind int

const (
	finish Kind = iota // at equal times, free a core before admitting new work
	arrive
)

type Event struct {
	At   time.Duration
	Kind Kind
	Seq  int
	ID   int // request number: 0, 1, 2, ...
}

type Events []Event

func (q Events) Len() int { return len(q) }
func (q Events) Less(i, j int) bool {
	a, b := q[i], q[j]
	if a.At != b.At {
		return a.At < b.At
	}
	if a.Kind != b.Kind {
		return a.Kind < b.Kind
	}
	return a.Seq < b.Seq
}
func (q Events) Swap(i, j int) { q[i], q[j] = q[j], q[i] }
func (q *Events) Push(x any)   { *q = append(*q, x.(Event)) }
func (q *Events) Pop() any {
	old := *q
	last := len(old) - 1
	e := old[last]
	*q = old[:last]
	return e
}

// Request is the scaffold's record of one request.
type Request struct {
	Arrived, Started, Done time.Duration
	Work                   time.Duration // service demand, drawn on arrival
}

type Sim struct {
	now    time.Duration
	future Events
	seq    int

	// The station. Your arrive and finish change busy and waiting.
	cores, busy int
	waiting     []int // request IDs, oldest first

	// Everything below belongs to the scaffold.
	reqs                      []Request
	limit, arrived, completed int
	nextGap, nextWork         func() time.Duration
	inSystemArea, busyArea    int64 // count × nanoseconds, for time averages
	latestStart, overtaken    int
}

// Your part: arrive and finish below decide what the station does. To
// check your work, compare the theory line with the simulated mean:
//
//	go run queue.go                                         # M/D/1: 3ms
//	go run queue.go -service-dist exp                       # M/M/1: 5ms
//	go run queue.go -service-dist exp -cores 2 -rate 1600   # M/M/2: 2.78ms
//
// If an invariant breaks, the message names the most likely mistake.

// arrive runs at the instant request id reaches the station.
//
// TODO(you): admit the request or make it wait. About four lines.
//
//   - A core is free when s.busy < s.cores. Take it with s.busy++ and
//     call s.start(id), which records the start time and schedules the
//     finish event.
//   - Otherwise add id to the end of s.waiting.
//   - Never call s.later or draw random numbers here. The scaffold owns
//     the clock and the randomness, so every correct version prints the
//     same numbers for the same seed.
//
// Think about: this queue never fills up. What should happen to a request
// that arrives when 1,000 are already waiting? (Chapter 9 rejects it.)
func (s *Sim) arrive(id int) {
}

// finish runs at the instant a core completes request id.
//
// TODO(you): give the core back, then keep it busy if anyone is waiting.
// About six lines.
//
//   - Release the core with s.busy-- and call s.complete(id).
//   - If s.waiting is not empty, remove the OLDEST request from the front,
//     take the core again and start it.
//   - s.waiting = s.waiting[1:] removes the front. That is fine here, but
//     recall Chapter 4's Pop: what does it leave behind in the array?
//
// Think about: serving the NEWEST request first (LIFO) leaves the average
// latency about the same over a long run. What happens to p99? Try it:
// the report says whether the cores really served requests in order.
func (s *Sim) finish(id int) {
}

// later schedules an event d after now. A negative d would rewrite the past.
func (s *Sim) later(d time.Duration, kind Kind, id int) {
	if d < 0 {
		panic("causality: event scheduled in the past")
	}
	s.seq++
	heap.Push(&s.future, Event{At: s.now + d, Kind: kind, Seq: s.seq, ID: id})
}

// start begins serving request id now and schedules its finish.
func (s *Sim) start(id int) {
	if id < s.latestStart {
		s.overtaken++ // a later arrival started first
	}
	s.latestStart = max(s.latestStart, id)
	s.reqs[id].Started = s.now
	s.later(s.reqs[id].Work, finish, id)
}

// complete records that request id has left the station.
func (s *Sim) complete(id int) {
	s.reqs[id].Done = s.now
	s.completed++
}

// emit is the scaffold's half of an arrival. It creates the request, draws
// its service demand, schedules the next arrival and then calls arrive.
func (s *Sim) emit(id int) {
	s.reqs = append(s.reqs, Request{Arrived: s.now, Work: s.nextWork()})
	s.arrived++
	if s.arrived < s.limit {
		s.later(s.nextGap(), arrive, id+1) // only one future arrival at a time
	}
	s.arrive(id)
}

// advance moves the clock to the next event. Nothing changes between
// events, so one rectangle per interval gives exact time-weighted sums.
func (s *Sim) advance(to time.Duration) {
	dt := int64(to - s.now)
	s.inSystemArea += int64(s.arrived-s.completed) * dt
	s.busyArea += int64(s.busy) * dt
	s.now = to
}

func (s *Sim) run() {
	s.later(s.nextGap(), arrive, 0)
	for s.future.Len() > 0 {
		e := heap.Pop(&s.future).(Event)
		s.advance(e.At)
		if e.Kind == arrive {
			s.emit(e.ID)
		} else {
			s.finish(e.ID)
		}
		s.check()
	}
}

// check runs after every event. A correct station never breaks these
// rules, so each message says what probably went wrong.
func (s *Sim) check() {
	inside, held := s.arrived-s.completed, s.busy+len(s.waiting)
	switch {
	case s.busy < 0 || s.busy > s.cores:
		s.fail("busy is %d with %d cores. Is every s.busy++ matched by one s.busy--?", s.busy, s.cores)
	case held < inside:
		s.fail("%d inside the station but only %d on a core or waiting. Did arrive keep the request, and does finish call s.complete?", inside, held)
	case held > inside:
		s.fail("%d inside the station but %d on a core or waiting. Does finish release its core with s.busy--? Was a request both started and queued?", inside, held)
	case s.busy < s.cores && len(s.waiting) > 0:
		s.fail("a core is idle while %d requests wait. Should arrive take a free core first, and finish start the next request?", len(s.waiting))
	}
}

func (s *Sim) fail(format string, args ...any) {
	fmt.Fprintf(os.Stderr, "invariant broken at %v: %s\n", s.now, fmt.Sprintf(format, args...))
	os.Exit(1)
}

func main() {
	rate := flag.Float64("rate", 800, "arrivals per second")
	work := flag.Duration("service", time.Millisecond, "mean service time")
	cores := flag.Int("cores", 1, "requests served at once")
	n := flag.Int("n", 200_000, "requests to simulate")
	seed := flag.Uint64("seed", 1, "random seed")
	arrivals := flag.String("arrivals", "poisson", "poisson (random gaps) or even (equal gaps)")
	shape := flag.String("service-dist", "fixed", "fixed or exp (random, same mean)")
	flag.Parse()
	poisson, random := *arrivals == "poisson", *shape == "exp"
	valid := *rate > 0 && *work > 0 && *cores > 0 && *n > 0 &&
		(poisson || *arrivals == "even") && (random || *shape == "fixed")
	if !valid {
		fmt.Fprintln(os.Stderr, "use positive -rate, -service, -cores and -n, -arrivals poisson|even and -service-dist fixed|exp")
		os.Exit(2)
	}

	// One random stream per component, derived from the seed and a fixed
	// stream number, so one component's draws never shift another's.
	arrivalRNG := rand.New(rand.NewPCG(*seed, 1))
	serviceRNG := rand.New(rand.NewPCG(*seed, 2))
	meanGap := float64(time.Second) / *rate

	s := &Sim{cores: *cores, limit: *n, latestStart: -1}
	s.nextGap = func() time.Duration {
		if !poisson {
			return time.Duration(meanGap)
		}
		return time.Duration(arrivalRNG.ExpFloat64() * meanGap) // a Poisson process
	}
	s.nextWork = func() time.Duration {
		if !random {
			return *work
		}
		return time.Duration(serviceRNG.ExpFloat64() * float64(*work))
	}
	fmt.Printf("model        %s/%s/%d · %d requests at %g/s · mean service %v · seed %d\n",
		kendall(poisson), kendall(random), *cores, *n, *rate, *work, *seed)
	s.run()
	s.report(*rate, *work, poisson, random)
}

// kendall names a distribution the way queueing theory does:
// M for memoryless (exponential) and D for deterministic (fixed).
func kendall(random bool) string {
	if random {
		return "M"
	}
	return "D"
}

func (s *Sim) report(rate float64, work time.Duration, poisson, random bool) {
	n, span := len(s.reqs), float64(s.now) // the run ends when the last request leaves
	if span == 0 {
		fmt.Println("nothing happened")
		return
	}
	latency := make([]time.Duration, n)
	var sumLatency, sumWait time.Duration
	for i, r := range s.reqs {
		latency[i] = r.Done - r.Arrived
		sumLatency += latency[i]
		sumWait += r.Started - r.Arrived
	}
	slices.Sort(latency)
	rank := func(p float64) time.Duration { return latency[int(math.Ceil(p*float64(n)))-1] }
	short := func(d time.Duration) time.Duration { return d.Round(10 * time.Microsecond) }

	fmt.Printf("utilisation  %.1f%% (offered %.1f%%)\n",
		100*float64(s.busyArea)/(span*float64(s.cores)), 100*rate*work.Seconds()/float64(s.cores))
	fmt.Printf("wait         mean %v\n", short(sumWait/time.Duration(n)))
	fmt.Printf("latency      mean %v · p50 %v · p99 %v · max %v\n",
		short(sumLatency/time.Duration(n)), short(rank(.5)), short(rank(.99)), short(latency[n-1]))
	if w, why := theory(rate, work, s.cores, poisson, random); why == "" {
		fmt.Printf("theory       mean %v for this model in the long run\n", short(w))
	} else {
		fmt.Println("theory       " + why)
	}
	lambda, w := float64(n)/span, float64(sumLatency)/float64(n) // per ns, and ns
	fmt.Printf("little       L = %.4f requests in the system · λ × W = %.4f\n",
		float64(s.inSystemArea)/span, lambda*w)
	if s.overtaken == 0 {
		fmt.Println("order        first-in, first-out")
	} else {
		fmt.Printf("order        not FIFO: %d requests were overtaken by a later arrival\n", s.overtaken)
	}
}

// theory returns the long-run mean latency where a textbook formula exists.
// Evenly spaced arrivals with fixed service never queue while utilisation
// is below 100%. Poisson arrivals with exponential service on c cores
// follow the Erlang C formula. One core with Poisson arrivals and fixed
// service follows Pollaczek–Khinchine: W = S + λ·E[S²] / (2(1 − ρ)).
// If there is none, it says why.
func theory(rate float64, work time.Duration, cores int, poisson, random bool) (time.Duration, string) {
	s := work.Seconds()
	rho := rate * s / float64(cores)
	switch {
	case rho >= 1:
		return 0, "none: at 100% busy or more the queue grows for as long as the run lasts"
	case !poisson && !random:
		return work, ""
	case poisson && random:
		a := rate * s // offered load, in cores
		term, sum := 1.0, 0.0
		for k := range cores {
			sum += term // a^k / k!
			term *= a / float64(k+1)
		}
		top := term / (1 - rho)
		wait := top / (sum + top) / (float64(cores)/s - rate) // P(wait) / (cμ − λ)
		return time.Duration((s + wait) * float64(time.Second)), ""
	case poisson && cores == 1:
		w := s + rate*s*s/(2*(1-rho)) // E[S²] = S² for a fixed service time
		return time.Duration(w * float64(time.Second)), ""
	}
	return 0, "no simple formula for this model"
}
