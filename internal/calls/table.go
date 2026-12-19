package calls

import (
	"errors"
	"fmt"
	"strconv"
	"time"

	"dendrite/internal/engine"
	"dendrite/internal/model"
)

// Status is where a call is in its life. Every call starts Pending and
// leaves that state exactly once.
type Status uint8

const (
	Pending     Status = iota + 1
	Succeeded          // a reply ended it
	Failed             // a failure ended it
	TimedOut           // its deadline came first
	Interrupted        // the run stopped while it was pending
)

func (s Status) String() string {
	switch s {
	case Pending:
		return "pending"
	case Succeeded:
		return "succeeded"
	case Failed:
		return "failed"
	case TimedOut:
		return "timed out"
	case Interrupted:
		return "interrupted"
	}
	return "Status(" + strconv.Itoa(int(s)) + ")"
}

// Call is the caller's record of one request: who must answer, and by when.
// Its ID is the ID of its request message, which is what an answer's
// Correlation names.
type Call struct {
	ID       string
	Trace    string
	Parent   string // the call this one was made for; "" for a root call
	Caller   string
	Target   string // the only service whose answer can end it
	Op       string
	Start    model.Time
	Deadline model.Time
	Status   Status
	Ended    model.Time // when it stopped being pending
	Answer   Message    // the reply or failure that ended it, if one did

	done func(Call) error
}

// Latency is how long the call was pending. It is 0 while it still is.
func (c Call) Latency() time.Duration {
	if c.Status == Pending {
		return 0
	}
	return c.Ended - c.Start
}

// Ask describes a call to make: what the caller asks, of whom, and how long it will wait.
type Ask struct {
	From, To    string
	Op, Payload string
	Parent      string           // the call this one is made for; "" for a root call
	Timeout     time.Duration    // how long the caller waits; must be positive
	Done        func(Call) error // runs once, when the call stops being pending; may be nil
}

// Verdict is what an answer can do.
type Verdict uint8

const (
	Settles   Verdict = iota + 1 // it matches a pending call at the time of this check
	Late                         // its call has already timed out or been interrupted
	Duplicate                    // its call has already been answered
	Orphan                       // it answers no call this table holds, from its sender to its receiver
)

func (v Verdict) String() string {
	switch v {
	case Settles:
		return "matches a pending call"
	case Late:
		return "late"
	case Duplicate:
		return "duplicate"
	case Orphan:
		return "orphan"
	}
	return "Verdict(" + strconv.Itoa(int(v)) + ")"
}

// Stats counts what a table has seen so far.
type Stats struct {
	Started, Succeeded, Failed, TimedOut, Interrupted uint64

	Late, Duplicate, Orphan uint64 // answers that ended nothing
	Wasted                  uint64 // of those, answers processed before they were found out

	PeakPending int // the most calls pending at once
	PeakRoots   int // the most root calls pending at once
}

var (
	// ErrTimeout means a call that would wait no time at all.
	ErrTimeout = errors.New("calls: a call needs a positive timeout")
	// ErrParent means a call made for a call this table does not hold.
	ErrParent = errors.New("calls: unknown parent call")
	// ErrNotRequest means an answer to something that is not a request.
	ErrNotRequest = errors.New("calls: only a request can be answered")
)

// Table numbers every message of a run and keeps every call. Like
// everything built on the engine, it is used only from inside events.
type Table struct {
	eng    *engine.Engine
	ids    uint64 // the last message number handed out
	traces uint64 // the last trace number handed out
	calls  map[string]*Call
	order  []*Call // every call, in the order it started

	pending, roots int
	stats          Stats
}

// New returns an empty table.
func New(e *engine.Engine) *Table {
	return &Table{eng: e, calls: map[string]*Call{}}
}

func (t *Table) next() string {
	t.ids++
	return "m" + strconv.FormatUint(t.ids, 10)
}

// Start makes the request r asks for, hands it to send to put it on its
// way, and opens the call that waits for its answer. It returns a copy of
// the new call: only the table changes the record itself. If send refuses
// the request, nothing changes: no call is opened, and no number is taken.
func (t *Table) Start(r Ask, send func(Message) error) (Call, error) {
	if r.Timeout <= 0 {
		return Call{}, fmt.Errorf("%w: %s → %s %s: %s", ErrTimeout, r.From, r.To, r.Op, r.Timeout)
	}
	trace := "t" + strconv.FormatUint(t.traces+1, 10) // taken only if the send is accepted
	if r.Parent != "" {
		p, ok := t.calls[r.Parent]
		if !ok {
			return Call{}, fmt.Errorf("%w: %s", ErrParent, r.Parent)
		}
		trace = p.Trace
	}
	now := t.eng.Now()
	deadline, err := model.Add(now, r.Timeout)
	if err != nil {
		return Call{}, err
	}
	id := "m" + strconv.FormatUint(t.ids+1, 10)
	m := Message{ID: id, Trace: trace, Parent: r.Parent, From: r.From, To: r.To, Kind: Request, Op: r.Op, Payload: r.Payload}
	if err := send(m); err != nil {
		return Call{}, err
	}
	t.ids++
	if r.Parent == "" {
		t.traces++
	}
	c := &Call{ID: m.ID, Trace: trace, Parent: r.Parent, Caller: r.From, Target: r.To, Op: r.Op,
		Start: now, Deadline: deadline, Status: Pending, done: r.Done}
	err = t.eng.Schedule(deadline, engine.PhaseExpire, c.ID+" deadline", func() error {
		return t.expire(c)
	})
	if err != nil {
		return Call{}, err
	}
	t.calls[c.ID] = c
	t.order = append(t.order, c)
	t.stats.Started++
	t.pending++
	t.stats.PeakPending = max(t.stats.PeakPending, t.pending)
	if c.Parent == "" {
		t.roots++
		t.stats.PeakRoots = max(t.stats.PeakRoots, t.roots)
	}
	return *c, nil
}

// Reply makes the answer to req, from the service req was sent to.
func (t *Table) Reply(req Message, payload string) (Message, error) {
	return t.answer(req, Reply, payload, "")
}

// Fail makes a failure answering req, saying why.
func (t *Table) Fail(req Message, reason string) (Message, error) {
	return t.answer(req, Failure, "", reason)
}

func (t *Table) answer(
	req Message, k Kind, payload, reason string,
) (Message, error) {
	if req.Kind != Request {
		err := fmt.Errorf("%w: %s is a %s", ErrNotRequest, req.ID, req.Kind)
		return Message{}, err
	}
	return Message{
		ID: t.next(), Trace: req.Trace, Parent: req.ID, Correlation: req.ID,
		From: req.To, To: req.From, Kind: k, Op: req.Op,
		Payload: payload, Error: reason,
	}, nil
}

// Check runs when an answer arrives at its caller, before any work is spent
// on it. If the answer can no longer end its call, Check records it as a
// stray, and the caller drops it.
func (t *Table) Check(m Message) Verdict {
	_, v := t.match(m)
	if v != Settles {
		t.stray(v)
	}
	return v
}

// Settle runs when the caller has finished processing an answer. If the
// answer's call is still pending, the answer ends it. If something else
// ended it in the meantime, such as its deadline, the answer is a stray,
// and the work spent on it was wasted.
func (t *Table) Settle(m Message) (Verdict, error) {
	c, v := t.match(m)
	if v != Settles {
		t.stray(v)
		t.stats.Wasted++
		return v, nil
	}
	c.Answer = m
	s := Succeeded
	if m.Kind == Failure {
		s = Failed
	}
	return v, t.end(c, s)
}

// match finds the call an answer is for, and decides what the answer can
// do. A correlation alone proves nothing: the answer must also come from
// the call's target and go to its caller, or it is an orphan. Only a
// pending call can be settled. An answer to a call that has timed out or
// been interrupted is late; one to a call already answered is a duplicate.
// The call comes back with every verdict but Orphan.
func (t *Table) match(m Message) (*Call, Verdict) {
	c, ok := t.calls[m.Correlation]
	switch {
	case !ok || m.Kind == Request || m.From != c.Target || m.To != c.Caller:
		return nil, Orphan
	case c.Status == Pending:
		return c, Settles
	case c.Status == TimedOut || c.Status == Interrupted:
		return c, Late
	default: // Succeeded or Failed: an earlier answer ended it
		return c, Duplicate
	}
}

// expire runs at a call's deadline. If an answer has ended the call
// already, this timer is stale and does nothing.
func (t *Table) expire(c *Call) error {
	if c.Status != Pending {
		return nil
	}
	return t.end(c, TimedOut)
}

// Interrupt ends every pending call as interrupted, in the order they
// started. A run that stops early calls it, so that no call is left
// pending without a reason.
func (t *Table) Interrupt() error {
	for _, c := range t.order {
		if c.Status == Pending {
			if err := t.end(c, Interrupted); err != nil {
				return err
			}
		}
	}
	return nil
}

// end moves c out of Pending and runs its Done with a copy of the ended
// call. Every caller checks first that c is pending, so this happens once
// per call.
func (t *Table) end(c *Call, s Status) error {
	c.Status, c.Ended = s, t.eng.Now()
	t.pending--
	if c.Parent == "" {
		t.roots--
	}
	switch s {
	case Succeeded:
		t.stats.Succeeded++
	case Failed:
		t.stats.Failed++
	case TimedOut:
		t.stats.TimedOut++
	case Interrupted:
		t.stats.Interrupted++
	}
	if c.done == nil {
		return nil
	}
	return c.done(*c)
}

func (t *Table) stray(v Verdict) {
	switch v {
	case Late:
		t.stats.Late++
	case Duplicate:
		t.stats.Duplicate++
	case Orphan:
		t.stats.Orphan++
	}
}

// Pending is the number of calls waiting for an answer.
func (t *Table) Pending() int { return t.pending }

// Lookup returns a copy of the call with this ID.
func (t *Table) Lookup(id string) (Call, bool) {
	c, ok := t.calls[id]
	if !ok {
		return Call{}, false
	}
	return *c, true
}

// Calls returns a copy of every call so far, in the order they started.
func (t *Table) Calls() []Call {
	out := make([]Call, len(t.order))
	for i, c := range t.order {
		out[i] = *c
	}
	return out
}

// Stats reports what the table has seen so far.
func (t *Table) Stats() Stats { return t.stats }
