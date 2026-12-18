/* Dendrite guides · concepts.
 *
 * Every guide loads this file after ../assets/guide.js. A page marks a concept
 * with <a data-term="heap">binary heap</a>; hovering it opens the entry below,
 * and holding still locks the panel so the terms inside it can be hovered too.
 * Every page also lists the entries it uses under "Words used in this guide".
 *
 * Write each entry why-first:
 *   why   one or two sentences: the problem this concept solves, or what goes
 *         wrong without it. Shown first, in bold.
 *   body  what it is and how Dendrite uses it, in a few sentences. May mark other
 *         terms with <a data-term="…">. Numbers must match a cited rule or a test.
 *   step  optional 'guide-slug#section-id': where a guide builds it.
 *   spec  optional [anchor, label]: the specification section that defines it.
 *   go    optional 'guide-slug#detour-id': the Go detour that refreshes it.
 *
 * tools/check-figures.mjs checks every entry; guidegen check fails on a page
 * that marks a term with no entry here. Keep entries in the order a reader
 * meets them.
 */
'use strict';
(function () {
const T = Book.term;

// ---------------------------------------------------------------- the command (steps 01, 10 and 11)
T('exit-code', {
  title: 'Exit code',
  why: `A script or CI job cannot read your messages. When a program ends, the one thing they can rely on is a small number.`,
  body: `Every process hands the operating system an exit code when it ends. 0 means success and anything else is some kind of failure. The shell keeps the last one in <code>$?</code>, and <code>&amp;&amp;</code> runs the next command only after a 0. Dendrite gives each code one meaning: 0 passed, 1 an assertion failed, 2 your command or project is wrong, 3 Dendrite itself failed, and 130 the run was interrupted by a <a data-term="signal">signal</a>. Interruption is checked first: a run stopped after an assertion failed still exits 130, because it proved nothing.`,
  step: 'm1-native-path#step-10',
  spec: ['api-cli', 'CLI']
});
T('stdout-stderr', {
  title: 'stdout and stderr',
  why: `Results and complaints have different readers: results go to another program, complaints to a person. Mixing them corrupts the results.`,
  body: `Every process starts with two output streams. <b>stdout</b> carries results and <b>stderr</b> carries diagnostics. <code>dendrite test examples/pair --json &gt; result.json</code> redirects only stdout, so the file is always valid JSON while errors still reach the screen. Asking for help is a result, so help goes to stdout; every error goes to stderr.`,
  step: 'm1-native-path#step-10',
  spec: ['api-cli', 'CLI']
});
T('signal', {
  title: 'Signal',
  why: `A running program needs a way to be interrupted from outside, for example when you press Ctrl-C.`,
  body: `A signal is a short notice the operating system delivers to a process. Ctrl-C sends <b>SIGINT</b>, signal 2. Unless the program catches it, the process dies and the shell reports <a data-term="exit-code">exit code</a> 128 + 2 = 130. Dendrite catches the first one: a goroutine of its own receives it and cancels the run's <a data-term="cancellation">context</a>, the run stops before its next <a data-term="event">event</a> and reports what it did, and the command exits 130, because an interrupted test must never be reported as passed. Catching it also restores the default, so a second Ctrl-C ends the process at once.`,
  step: 'm1-native-path#step-11',
  spec: ['api-cli', 'CLI'],
  go: 'm1-native-path#detour-signals'
});
T('go-module', {
  title: 'Go module',
  why: `Go needs to know where your code starts, what its import paths are called and which other code it depends on.`,
  body: `A module is a tree of packages with a <code>go.mod</code> file at its root. The module path, here <code>dendrite</code>, is the prefix of every import path inside it, as in <code>dendrite/internal/engine</code>. <code>go.mod</code> also records the Go version and, from step 08, the modules Dendrite depends on.`,
  step: 'm1-native-path#step-01',
  go: 'm1-native-path#detour-packages'
});
T('internal-package', {
  title: 'internal/ packages',
  why: `Code that other people import becomes a promise you cannot change freely. Almost all of Dendrite should stay free to change.`,
  body: `Go refuses to compile an import of a path containing <code>internal/</code> from code outside the tree rooted at that folder's parent. Everything under <code>dendrite/internal/</code> can therefore be renamed or rewritten at will, because only Dendrite can depend on it. The command in <code>cmd/dendrite</code> is the only package outside it.`,
  step: 'm1-native-path#step-01',
  go: 'm1-native-path#detour-packages'
});

// ---------------------------------------------------------------- time (step 01)
T('repeatable', {
  title: 'Repeatable run',
  why: `If the same project can give two different answers, neither answer explains anything, and a failing test cannot be investigated.`,
  body: `A run is repeatable when the same project and seed produce the same events in the same order every time. That rules out anything the simulation does not control: the <a data-term="wall-clock">wall clock</a>, the order in which Go runs <a data-term="goroutine">goroutines</a>, the iteration order of a Go map, and unseeded random numbers. The specification asks for repeatable runs of native services. It does not promise exact replay of arbitrary guest programs, which arrive in the second guide, <em>The isolation trial</em>.`,
  spec: ['kernel-scheduler-5', 'Pacing and reproducibility']
});
T('virtual-time', {
  title: 'Virtual time',
  why: `Waiting in real time is slow, and the operating system's timing errors leak into the results. A simulator needs a clock it controls completely.`,
  body: `Virtual time is a number the simulator owns. It changes only when the simulator takes the next <a data-term="event">event</a> from the <a data-term="future-event-list">future event list</a>, and then it jumps straight to that event's time. Every result Dendrite reports, such as "the call took 4 ms", is in virtual time. Computing it costs far less <a data-term="wall-clock">host time</a>, and none of that host time appears in the result.`,
  step: 'm1-native-path#step-01',
  spec: ['kernel-time-1', 'Three clocks']
});
T('wall-clock', {
  title: 'Host time, the wall clock',
  why: `It is the clock everything outside the simulation runs on, which is exactly why it must not leak into results.`,
  body: `Host time is what your computer actually spends: <code>time.Now</code>, <code>time.Sleep</code>, the seconds a test takes. It depends on the machine, its load and the operating system's scheduler, so it differs between runs. Dendrite spends host time to compute results in <a data-term="virtual-time">virtual time</a>, never the other way round. Step 01 measures how late <code>time.Sleep</code> wakes up on your machine.`,
  step: 'm1-native-path#step-01',
  spec: ['kernel-time-1', 'Three clocks']
});
T('discrete-event', {
  title: 'Discrete-event simulation',
  why: `In a distributed system most moments are idle: a message is in flight, a CPU is busy. Simulating every idle moment wastes nearly all the work.`,
  body: `A discrete-event simulation models only the instants where something changes, each one an <a data-term="event">event</a>. It keeps the events not yet run in a <a data-term="future-event-list">future event list</a>, repeatedly takes the earliest, moves <a data-term="virtual-time">virtual time</a> to it and runs it. Running an event usually schedules more. A <a data-term="time-stepped">time-stepped simulation</a> instead visits every tick whether anything happens or not.`,
  step: 'm1-native-path#step-01',
  spec: ['brief-discrete-event-execution', 'Discrete-event execution']
});
T('time-stepped', {
  title: 'Time-stepped simulation',
  why: `It is the obvious first design: advance the clock one tick and update everything. Knowing why Dendrite avoids it explains the event queue.`,
  body: `A time-stepped simulation advances a fixed tick, say 1 ms, and updates every part of the model at each tick. Games and physics engines work this way because everything moves every frame. For Dendrite it has two costs. Idle services are still visited at every tick, and nothing can happen between ticks: 0.5 ms of work must be rounded to 0 or 1 ms, or the tick made smaller, which multiplies the work. A <a data-term="discrete-event">discrete-event simulation</a> has neither problem.`,
  step: 'm1-native-path#step-01'
});
T('integer-time', {
  title: 'Integer nanoseconds',
  why: `Floating-point arithmetic rounds. Two events that should tie at 0.3 ms can miss each other, and then the tie rules never apply.`,
  body: `In Go the constants <code>0.1 + 0.2</code> add up to exactly 0.3. Put those numbers in two <code>float64</code> variables first and their sum prints as 0.30000000000000004. Dendrite counts whole nanoseconds using Go's <code>time.Duration</code>. Now 100,000 + 200,000 and 300,000 name the same instant. Addition stays exact as long as we check for <a data-term="overflow">overflow</a>.`,
  step: 'm1-native-path#step-01',
  spec: ['engine-ordering', 'Ordering']
});
T('overflow', {
  title: 'Integer overflow',
  why: `A fixed-size integer has a largest value, and Go adds past it without complaint, wrapping round to a large negative number.`,
  body: `<code>math.MaxInt64</code> nanoseconds is about 292 years. Adding past it gives a negative number, so an event scheduled far enough ahead would appear to be due before the run started, and would run first. <code>model.Add</code> checks <code>now &gt; MaxInt64 - d</code> before adding, a test that cannot itself overflow, and returns an error instead.`,
  step: 'm1-native-path#step-01',
  spec: ['engine-ordering', 'Ordering']
});

// ---------------------------------------------------------------- the event queue (step 02)
T('event', {
  title: 'Event',
  why: `The simulator needs one unit for "something happens at a particular time", so that everything that happens can be put in a single order.`,
  body: `An event is a fact or action due at one instant, such as "deliver message m1 to B at 1 ms". It carries the time it is due, a <a data-term="phase">phase</a>, a <a data-term="sequence-number">sequence number</a> and a function to run. Running an event changes the world and usually schedules more: a delivery starts work, the finished work sends a reply.`,
  step: 'm1-native-path#step-02',
  spec: ['kernel-time-0', 'Baseline echo timing']
});
T('future-event-list', {
  title: 'Future event list',
  why: `The simulator's loop asks one question over and over: what happens next? Something has to hold the answer.`,
  body: `The future event list holds every scheduled <a data-term="event">event</a> still waiting to run. The loop needs to add an event and remove the earliest. That makes this a <a data-term="priority-queue">priority queue</a>. At the proposed limit of 500,000 events, an unsorted slice would require scanning every entry. Dendrite uses a <a data-term="heap">binary heap</a> with the earliest event at the top and at most 19 levels to search when restoring order.`,
  step: 'm1-native-path#step-02',
  spec: ['kernel-scale-0', 'Data structures']
});
T('priority-queue', {
  title: 'Priority queue',
  why: `Events are scheduled in one order and must run in another. An ordinary queue hands things out in the order they went in.`,
  body: `A priority queue hands out its smallest element first, whatever order the elements were added in. The name says what it does, not how. A <a data-term="heap">binary heap</a> is the usual implementation; a sorted list or a <a data-term="calendar-queue">calendar queue</a> would also work, at different costs.`
});
T('heap', {
  title: 'Binary heap',
  why: `The event queue must add events and remove the earliest quickly. A sorted slice makes insertion expensive. An unsorted slice makes finding the earliest expensive.`,
  body: `A binary heap keeps each parent no later than its children, so the earliest event is at the top. After a removal, the replacement moves down past the earlier child until the rule holds again. This takes at most one path through the tree, <a data-term="big-o">O(log n)</a> work. Even 500,000 events fit into 19 levels. In the slice, the children of position <i>i</i> sit at 2<i>i</i> + 1 and 2<i>i</i> + 2. Go's <a data-term="container-heap">container/heap</a> does the swapping.`,
  step: 'm1-native-path#step-02',
  spec: ['kernel-scale-0', 'Data structures']
});
T('big-o', {
  title: 'O(n) and O(log n)',
  why: `Two structures that look equally fast with ten events can differ by a factor of thousands with half a million. Big-O notation says how the work grows.`,
  body: `Scanning every event takes linear time, O(n). Double the count and you double the number of entries to check. Following one path through a <a data-term="heap">binary heap</a> takes at most logarithmic time, O(log n). Doubling the count adds only one level. Reading the top event takes constant time, O(1). These bounds describe how work grows. To find the faster implementation for a particular input, measure it.`
});
T('container-heap', {
  title: 'container/heap',
  why: `Heap code is short but easy to get subtly wrong. Go's standard library provides it, so you write only the comparison and the storage.`,
  body: `Why does <code>q.Pop()</code> remove the last event if the earliest sits at the front? <code>heap.Pop(&amp;q)</code> swaps the first and last events, repairs the <a data-term="heap">heap</a> over the remaining events, then calls <code>q.Pop()</code> to remove the last one. Calling <code>q.Pop()</code> directly skips the first two steps. The slice's <code>Push</code> and <code>Pop</code> use a <a data-term="pointer-receiver">pointer receiver</a> because they change its length.`,
  step: 'm1-native-path#step-02',
  go: 'm1-native-path#detour-interfaces'
});
T('pointer-receiver', {
  title: 'Pointer receiver',
  why: `A method that grows or shrinks a slice produces a new slice header. With a value receiver it would change only its own copy, and the caller would never see it.`,
  body: `A slice value is a small header: a pointer to an array, a length and a capacity. <code>func (q queue) Len()</code> receives a copy of that header, which is fine for reading, and even for swapping elements, because the copy points at the same array. <code>func (q *queue) Push(x any)</code> receives a pointer to the caller's variable, so <code>*q = append(*q, e)</code> updates the caller's slice.`,
  step: 'm1-native-path#step-02',
  go: 'm1-native-path#detour-receivers'
});
T('phase', {
  title: 'Phase',
  why: `Two events due at the same instant still need an order, and that order should mean something rather than depend on which was scheduled first.`,
  body: `Every <a data-term="event">event</a> belongs to one of six phases, and at any one instant all events of a lower phase run first: 1 scenario changes, 2 expiries, 3 completions, 4 arrivals, 5 admission, 6 observation. The order encodes rules: a <a data-term="timeout">timeout</a> due at 20 ms beats a reply finishing at 20 ms, and an assertion at 20 ms sees everything else that happened at 20 ms. Within a phase, the <a data-term="sequence-number">sequence number</a> decides.`,
  step: 'm1-native-path#step-02',
  spec: ['kernel-scheduler-1', 'One instant, six phases']
});
T('sequence-number', {
  title: 'Sequence number',
  why: `Even time and phase can tie. Something has to break the last tie, and it must not be the heap's internal layout.`,
  body: `The engine keeps a counter and stamps each <a data-term="event">event</a> with the next value as it is scheduled. No two events share a number, so any two events compare one way or the other, a <a data-term="total-order">total order</a>. Among events with the same time and phase, the one scheduled first runs first.`,
  step: 'm1-native-path#step-02',
  spec: ['kernel-scheduler-0', 'The event key']
});
T('total-order', {
  title: 'Total order',
  why: `If two different events can compare as equal, the heap chooses between them by its internal layout, which changes when unrelated events are added. Results would change for no visible reason.`,
  body: `An order is total when any two different elements compare one way or the other, never equal. Dendrite compares events <b>lexicographically</b>, the way a dictionary orders words: time first, then <a data-term="phase">phase</a> if the times tie, then <a data-term="sequence-number">sequence number</a> if both tie. Unique sequence numbers make the order total.`,
  step: 'm1-native-path#step-02',
  spec: ['kernel-scheduler-0', 'The event key']
});
T('calendar-queue', {
  title: 'Calendar queue',
  why: `If event times are spread evenly, grouping them by time can cut the cost of finding the next event.`,
  body: `A calendar queue puts events into time buckets, like days on a calendar. With a suitable bucket width, the average cost of adding and removing an event can stay roughly constant as the queue grows. Events with identical times all land in one bucket, which can make ordering them expensive. Dendrite uses a <a data-term="heap">heap</a> whose cost is predictable even when many events tie.`
});

// ---------------------------------------------------------------- the loop (step 03)
T('goroutine', {
  title: 'Goroutine',
  why: `Go's way of doing many things at once, and the obvious way to simulate many services: one goroutine each.`,
  body: `A goroutine is a function running independently, scheduled by the Go runtime onto operating-system threads. Goroutines are cheap, so a goroutine per service, talking over channels, is tempting. But the runtime decides which goroutine runs when, differently on each run, so the order of events would not be <a data-term="repeatable">repeatable</a>. Dendrite uses <a data-term="one-owner">one owner</a> instead.`,
  step: 'm1-native-path#step-03'
});
T('one-owner', {
  title: 'One owner',
  why: `If several goroutines changed the simulated world at once, every shared value would need a lock, and the order of changes would depend on the Go scheduler rather than the model.`,
  body: `Dendrite runs every <a data-term="event">event</a> on one goroutine, one at a time. Nothing else changes the world, so the engine needs no locks, and anything inspecting it between events sees a consistent state. The cost is that one run uses one CPU core of your machine. The design records this as a proposed decision, to be revisited if profiling shows the scheduler is the limit. Goroutines remain fine for work that does not change the world, such as compiling or writing telemetry.`,
  step: 'm1-native-path#step-03',
  spec: ['brief-discrete-event-execution', 'Discrete-event execution']
});

T('causality', {
  title: 'Causality rule',
  why: `An event that runs after the events it should have preceded lets an effect appear before its cause, and the timeline stops explaining the result.`,
  body: `The engine refuses to schedule an <a data-term="event">event</a> at an instant before now, or in an earlier <a data-term="phase">phase</a> of the current instant: both would run after things they should have preceded. The specification treats such a request as a bug in the engine or a model, to be reported, never quietly fixed by adding a nanosecond. Positive processing and link costs mean ordinary work always schedules forwards.`,
  step: 'm1-native-path#step-03',
  spec: ['kernel-scheduler-1', 'One instant, six phases']
});
T('horizon', {
  title: 'Horizon',
  why: `A model of a running system never runs out of events on its own: clients keep sending. Something must say when the run ends.`,
  body: `The horizon is the virtual instant a run stops at, such as a test's duration. Events due exactly at the horizon still run, so an assertion at the end of a 10 ms test sees what happened at 10 ms. If nothing is due, the clock moves straight to the horizon, because nothing happening is a result too.`,
  step: 'm1-native-path#step-03',
  spec: ['engine-ordering', 'Ordering']
});
T('data-race', {
  title: 'Data race',
  why: `Two goroutines that change the same value without coordinating can each see the other's half-finished work. The result depends on timing, so the bug comes and goes between runs.`,
  body: `A data race is two <a data-term="goroutine">goroutines</a> using the same memory at the same time, at least one of them writing, with nothing to order them. Suppose Ctrl-C's goroutine ended open calls itself while the loop was settling one: both would change the same table of calls at once. Dendrite avoids this with <a data-term="one-owner">one owner</a>: the signal goroutine only cancels a context, which is safe from any goroutine, and the loop does the rest. <code>go test -race</code> watches memory as the tests run and fails any test where it sees a race.`,
  step: 'm1-native-path#step-11'
});
T('cancellation', {
  title: 'Cancellation',
  why: `Ctrl-C can arrive at any moment, but a run must stop where the world is consistent, never halfway through an event.`,
  body: `Go passes cancellation through a <code>context.Context</code>. Whoever started the work calls <code>cancel</code>, and the work checks <code>ctx.Err()</code> at points where stopping is safe. The engine checks between <a data-term="event">events</a>, so an interrupted run has finished every event it started. Step 11 connects Ctrl-C, a <a data-term="signal">signal</a>, to the same context.`,
  step: 'm1-native-path#step-03',
  spec: ['kernel-scheduler-2', 'Loop and cancellation']
});
T('host-limit', {
  title: 'Host limits',
  why: `A model with a mistake, such as a service that answers itself with no delay, can create events for ever. Without a ceiling the run would exhaust memory or never finish.`,
  body: `The engine refuses more than 500,000 pending <a data-term="event">events</a>, or more than 250,000 events at one instant: the specification's proposed ceilings, subject to the run's memory budget. Going past one stops the run with an error, a failure of the experiment's setup rather than a result. The engine also records the most events that were ever pending, so a run can report how close it came.`,
  step: 'm1-native-path#step-03',
  spec: ['kernel-scale-2', 'Budget and cleanup rules']
});

// ---------------------------------------------------------------- capacity (step 04)
T('cpu-core', {
  title: 'CPU core',
  why: `A real machine does a fixed number of things at once. Without that limit a simulated service would never be busy, and nothing would ever queue.`,
  body: `One operation occupies one core for its configured service time. When every core is busy, a new request needs a place in the <a data-term="mailbox">mailbox</a> or the service turns it away. The cost is in <a data-term="virtual-time">virtual time</a>. Two servers that each reserve a core at 2 ms for 5 ms both finish at 7 ms, however long the host took to compute the result.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
});
T('mailbox', {
  title: 'Mailbox',
  why: `A service can only do so much at once. Work that arrives while it is busy must wait somewhere, be refused, or make the sender wait.`,
  body: `The mailbox holds requests waiting for a free <a data-term="cpu-core">core</a> in <a data-term="fifo">arrival order</a>. It has a fixed number of places. A running job takes no place, so even a service with a zero-place mailbox can accept a request if it can start at once. Handling replies takes priority, which can increase a request's <a data-term="queueing-delay">queueing delay</a>.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
});
T('fifo', {
  title: 'First in, first out',
  why: `When several requests wait, serving the oldest first makes the order easy to predict.`,
  body: `A FIFO queue hands items out in the order they arrived. Dendrite starts the oldest request in the <a data-term="mailbox">mailbox</a> before any newer request. A <a data-term="continuation">continuation</a> uses a separate queue and can go ahead of both. That leaves room for <a data-term="starvation">starvation</a> even with FIFO among requests.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
});
T('queueing-delay', {
  title: 'Queueing delay',
  why: `A request can spend longer waiting for a core than using it. To explain a slow call, measure those times separately.`,
  body: `Subtract the arrival time from the time the request starts on a <a data-term="cpu-core">core</a>. If it starts immediately, the delay is zero. With four cores, 20 ms jobs and no higher-priority work, the last of 100 waiting requests starts within 25 rounds, or 500 ms. Giving replies priority changes that bound.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
});

T('admission', {
  title: 'Admission',
  why: `Several pieces of work can want a free core at the same instant. Something must decide, in an order that is the same on every run, who starts, who waits and who is turned away.`,
  body: `In <a data-term="phase">phase</a> 5 the CPU assigns free cores after all completions and arrivals at that instant. First come <a data-term="continuation">continuations</a>, then requests in the <a data-term="mailbox">mailbox</a>, oldest first, then new requests in <a data-term="sequence-number">sequence</a> order. Any new request still waiting takes a mailbox place if one is free. The CPU rejects the rest.`,
  step: 'm1-native-path#step-04',
  spec: ['kernel-cpu-1', 'Exact admission algorithm']
});
T('continuation', {
  title: 'Continuation',
  why: `A service that has accepted a request must be able to finish it. Turning away its second half, such as handling the reply to a call it made, would strand work already begun.`,
  body: `A continuation is the next piece of work for a request a service already holds. It never enters the <a data-term="mailbox">mailbox</a> and is never rejected; at a free <a data-term="cpu-core">core</a> it goes before every new request. When A calls B and B echoes, A's 1 ms handling the echo, from 3 ms to 4 ms, is a continuation of the call A started.`,
  step: 'm1-native-path#step-04',
  spec: ['kernel-cpu-1', 'Exact admission algorithm']
});
T('overload', {
  title: 'Overload',
  why: `A service sent more work than it can hold must refuse some of it. Refusing quickly, and counting it, beats letting it pile up until everything is late.`,
  body: `At <a data-term="admission">admission</a> a service rejects a new request if it has neither a free core nor a free <a data-term="mailbox">mailbox</a> place. When several arrive together, the last in <a data-term="sequence-number">sequence</a> order lose out. The CPU calls the job's <code>Reject</code> function. In the guide's echo service that sends a failure back to the caller.`,
  step: 'm1-native-path#step-04',
  spec: ['kernel-cpu-1', 'Exact admission algorithm']
});
T('backpressure', {
  title: 'Backpressure',
  why: `When a receiver falls behind, slowing the sender can keep the queue from growing. The cost is that the sender now waits too.`,
  body: `A send on a full Go channel blocks until room becomes available. If the sender has other work to do, that work can stall too. Dendrite models a different response to <a data-term="overload">overload</a>. A request that can neither run nor wait is refused. The sender can keep working, and the simulator counts the refusal.`,
  step: 'm1-native-path#step-04'
});
T('starvation', {
  title: 'Starvation',
  why: `A request can wait indefinitely even at the front of a queue if other work always gets priority.`,
  body: `Imagine a single core that finishes one job every millisecond. Each time it becomes free, another reply needs processing. The CPU always starts that <a data-term="continuation">continuation</a> first. As long as replies keep coming, the oldest request in the <a data-term="mailbox">mailbox</a> never gets a turn. Limiting the queue length alone cannot prevent this.`,
  step: 'm1-native-path#step-04',
  spec: ['kernel-cpu-1', 'Exact admission algorithm']
});
T('offered-load', {
  title: 'Offered load',
  why: `A service can be fully busy whether it receives just enough work or twice as much. Offered load tells us how much work is asking to run.`,
  body: `Count the work arriving, including work the service turns away. At 20 ms per request, 300 requests per second demand six core-seconds each second. Four cores can supply four, so the offered load is 150% of capacity. Actual <a data-term="utilisation">utilisation</a> can only reach 100% with those four cores.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
});
T('utilisation', {
  title: 'Utilisation',
  why: `How much spare capacity does a service have to drain a burst? Measure how long its cores are busy.`,
  body: `Divide busy <a data-term="cpu-core">core</a> time by configured core time over the same interval. Four cores provide four core-seconds each second. If they work for two core-seconds in total, utilisation is 50%. With a fixed core count it can reach 100% even while <a data-term="offered-load">offered load</a> keeps climbing.`,
  step: 'm1-native-path#step-04',
  spec: ['metrics-measurement-rules', 'Measurement rules']
});

// ---------------------------------------------------------------- links (step 05)
T('link', {
  title: 'Link',
  why: `Distance and bandwidth are why calling another machine is slow. A link makes both explicit for each pair of services.`,
  body: `A link joins two services, at most one per pair, and only linked services can send to each other directly: A → B → C never lets A send to C. Each direction has its own <a data-term="transmission">transmission</a> queue, followed by <a data-term="propagation">propagation</a>. A link has no mailbox of its own; a message that reaches the far end goes into the receiver's <a data-term="mailbox">mailbox</a>.`,
  step: 'm1-native-path#step-05',
  spec: ['network-delivery-rules', 'Delivery rules']
});
T('propagation', {
  title: 'Propagation delay',
  why: `A signal takes time to travel, and no amount of bandwidth makes it faster. It sets the floor under every round trip.`,
  body: `Propagation is the fixed time a message spends travelling once it is on the wire, such as the 1 ms each way when A calls B in the guide's first message. Messages propagate in parallel, so two sent one after the other overlap in flight. With 3 ms each way instead of 1 ms, that call settles at 8 ms instead of 4 ms.`,
  step: 'm1-native-path#step-05',
  spec: ['kernel-network-1', 'Direction and timing']
});
T('transmission', {
  title: 'Transmission delay',
  why: `A link pushes bytes at a finite rate, so a large message, or many messages at once, take time just to get onto the wire.`,
  body: `Transmission takes the message's size divided by the link's bandwidth: 1,000 B at 1,000,000 B/s takes 1 ms. Each direction has one transmitter, so messages going the same way queue behind each other. With 2 ms of <a data-term="propagation">propagation</a>, two 1,000 B messages submitted together arrive at 3 ms and 4 ms. A reply going the other way has its own transmitter and does not wait.`,
  step: 'm1-native-path#step-05',
  spec: ['kernel-network-1', 'Direction and timing']
});
T('bandwidth', {
  title: 'Bandwidth',
  why: `A link can only put so many bytes on the wire each second. Big messages, and many at once, pay for it.`,
  body: `Bandwidth is a link's rate, in bytes per second, in each direction. It sets the <a data-term="transmission">transmission</a> time: size divided by bandwidth, rounded up to a whole nanosecond. The specification's default is unlimited, which makes transmission free and leaves only <a data-term="propagation">propagation</a>, as on the links in the guide's first message. A slow link turns a burst of messages into a queue at the sender's transmitter.`,
  step: 'm1-native-path#step-05',
  spec: ['kernel-network-0', 'Scheduling one packet']
});
T('neighbour', {
  title: 'Neighbour',
  why: `A network where anyone can reach anyone hides the topology a design depends on. Requiring a link for every pair that talks makes the topology part of the experiment.`,
  body: `Two services are neighbours when a <a data-term="link">link</a> joins them, and only neighbours may send to each other: A → B → C never gives A a direct path to C. A send to a service that is not a neighbour is rejected at once, with nothing reserved and nothing scheduled, so a mistyped destination is an error rather than a silent loss. To reach C, A must ask B to pass the message on.`,
  step: 'm1-native-path#step-05',
  spec: ['network-delivery-rules', 'Delivery rules']
});
T('duplex', {
  title: 'Full duplex',
  why: `Requests flow one way along a link and replies the other. If they shared one queue, a reply could wait behind the very requests that are waiting for it.`,
  body: `A Dendrite link is two independent one-way channels, each with its own transmitter and its own queue, like a modern Ethernet cable. A reply from B to A never waits behind messages from A to B. A half-duplex link, like a walkie-talkie, makes the two directions take turns; Dendrite does not model that.`,
  step: 'm1-native-path#step-05',
  spec: ['kernel-network-1', 'Direction and timing']
});

// ---------------------------------------------------------------- messages and calls (step 06)
T('message', {
  title: 'Message',
  why: `Services share nothing. The only way one can affect another is to send it something, so every interaction is a message.`,
  body: `A message is an immutable envelope: an ID numbered in the order messages are made, such as m1, the <a data-term="trace">trace</a> it belongs to, the sender and receiver, a kind (request, reply or failure) and a payload. It crosses one <a data-term="link">link</a> at a time. A reply names the request it answers with a <a data-term="correlation-id">correlation ID</a>. Because every message has a recorded cause, any result can be traced back through the messages that produced it.`,
  step: 'm1-native-path#step-06',
  spec: ['network-delivery-rules', 'Delivery rules']
});
T('call', {
  title: 'Call',
  why: `Many messages are questions. The sender needs to know when the answer has arrived, or that it never will.`,
  body: `A call starts pending and ends exactly once. It can succeed, fail, <a data-term="timeout">time out</a> or be interrupted. When A calls B, the reply arrives at 3 ms. It matches the pending request, so A spends 1 ms processing it. If the call is still pending at 4 ms, A records success. A deadline at 4 ms would win the tie.`,
  step: 'm1-native-path#step-06',
  spec: ['kernel-calls-2', 'Settlement and deadlines']
});
T('correlation-id', {
  title: 'Correlation ID',
  why: `A caller may have many requests outstanding at once. Each reply must find the request it answers.`,
  body: `A reply carries the ID of the request it answers, and the caller looks that up among its pending <a data-term="call">calls</a>. The ID alone is not trusted: Dendrite also checks that the reply comes from the service that was asked, goes to the caller, and finds its call still pending. Anything else is a <a data-term="stray-answer">stray</a>, so no call can be ended twice, or by the wrong service.`,
  step: 'm1-native-path#step-06',
  spec: ['kernel-calls-0', 'Identities and routing']
});
T('timeout', {
  title: 'Timeout',
  why: `A reply that never comes would leave the caller waiting forever. A deadline turns silence into a result.`,
  body: `When a <a data-term="call">call</a> starts, the engine schedules an expiry <a data-term="event">event</a> at its deadline. Whichever happens first, the reply finishing or the deadline, settles the call, and the other finds nothing left to do. Expiry is <a data-term="phase">phase</a> 2 and completion phase 3, so a reply that finishes exactly at the deadline loses. A timeout does not stop the receiver, which may still finish the work and send a late reply.`,
  step: 'm1-native-path#step-06',
  spec: ['kernel-calls-2', 'Settlement and deadlines']
});
T('trace', {
  title: 'Trace',
  why: `One request from a user can set off calls to many services. To explain its result, every message it caused must be found again, wherever it went.`,
  body: `A trace is everything one <a data-term="root-call">root call</a> caused. The root gets a new trace ID, such as t1. Every reply, and every <a data-term="call">call</a> a service makes while serving a request, inherits the trace of the request that caused it. Each <a data-term="message">message</a> also names its parent, the message that caused it, so a trace is a tree. When A calls B and B echoes, m1 and m2 are both in t1, and m2's parent is m1.`,
  step: 'm1-native-path#step-06',
  spec: ['kernel-calls-0', 'Identities and routing']
});
T('root-call', {
  title: 'Root call',
  why: `Some calls are made for users, and the rest are made on their behalf. Counting how many users are waiting needs the two kept apart.`,
  body: `A root call is one that no other call caused, such as a call a <a data-term="workload">workload</a> makes. It starts a new <a data-term="trace">trace</a>. A call a service makes while serving a request is a child of that request. The number of root calls pending at once is the number of users waiting at that moment: when B calls C to serve A's request, two calls are pending but only one root.`,
  step: 'm1-native-path#step-06',
  spec: ['kernel-calls-0', 'Identities and routing']
});
T('stray-answer', {
  title: 'Stray answer',
  why: `Answers can arrive after the caller gave up, twice, or from a service that was never asked. Each must be recognised and set aside, or a call could end twice.`,
  body: `An answer is a stray when it can end no pending <a data-term="call">call</a>. It is <b>late</b> if its call already <a data-term="timeout">timed out</a> or was interrupted, a <b>duplicate</b> if its call was already answered, and an <b>orphan</b> if its <a data-term="correlation-id">correlation ID</a> names no call, or it comes from a service other than the one asked, or goes to one other than the caller. A stray is counted and dropped. Caught on arrival it costs nothing. If its call ends while the caller is still processing it, as when it would finish exactly at the deadline, that work was wasted, and is counted too.`,
  step: 'm1-native-path#step-06',
  spec: ['kernel-calls-2', 'Settlement and deadlines']
});

// ---------------------------------------------------------------- services (step 07)
T('service', {
  title: 'Service',
  why: `Cores, links and calls each model one thing. A service is where they meet, so that a request can arrive, wait, be worked on and be answered.`,
  body: `A service has a name on the network, <a data-term="cpu-core">cores</a> with a <a data-term="mailbox">mailbox</a>, and a <a data-term="handler">handler</a> that decides what to do with a request. Its type, looked up in the <a data-term="registry">registry</a>, chooses the handler: a compute service echoes each request's payload back. By default it has one core, a mailbox of 100 and 1 ms of work per operation, answers included. The specification calls a service an entity, and gives it a status, a generation and stores of its own, which later guides add.`,
  step: 'm1-native-path#step-07',
  spec: ['kernel-entities', 'Entities']
});
T('handler', {
  title: 'Handler',
  why: `Services differ in what they do with a request, and in nothing else: queueing, links and calls work the same for all of them. The handler is the one part that changes.`,
  body: `A handler runs once a request has had its time on a <a data-term="cpu-core">core</a>, and answers it with a reply or a failure. Answers never reach it: they end <a data-term="call">calls</a> instead, so two services can never echo an echo back and forth. The compute service's handler is echo: when A calls B, B sends the request's payload back. Here a handler is a Go <a data-term="func-type">function type</a>. The specification defines a one-method <a data-term="interface">interface</a>, and the second guide, <em>The isolation trial</em>, runs handlers compiled to WebAssembly behind it.`,
  step: 'm1-native-path#step-07',
  spec: ['kernel-entities', 'Entities'],
  go: 'm1-native-path#detour-handlers'
});
T('registry', {
  title: 'Registry',
  why: `A project names each service's type as text. Something must turn "compute" into code, and refuse a type it does not know, before the run starts.`,
  body: `The registry maps each type's name to its <a data-term="handler">handler</a>. Adding a service looks its type up there, and an unknown type is refused with a list of the ones that exist. That list is sorted, never left in <a data-term="map-order">map order</a>, so the same mistake gives the same message every time. This guide registers only compute. The third guide, <em>The application path</em>, adds clients, load balancers, caches and databases.`,
  step: 'm1-native-path#step-07',
  spec: ['kernel-scheduler-5', 'Pacing and reproducibility']
});
T('workload', {
  title: 'Workload',
  why: `In the echo example both services wait for someone to call. Without a workload neither sends a message.`,
  body: `A workload starts <a data-term="root-call">root calls</a> at scheduled instants. In the first example, A calls B at 0 ms. Sending the request costs A no CPU time. Handling the reply costs one operation. Workloads run in the arrival <a data-term="phase">phase</a>, so a reply sent by a completion at the same instant gets first use of a shared transmitter.`,
  step: 'm1-native-path#step-07',
  spec: ['engine-workloads-and-pacing', 'Workloads and pacing']
});
T('project', {
  title: 'Project',
  why: `An experiment typed into Go code needs a recompile to change one number, and two runs that differ by one value are hard to compare.`,
  body: `A project is a folder holding <code>project.yaml</code>: the services, the <a data-term="link">links</a> between them, the <a data-term="workload">workloads</a> that start calls, and the assertions to check. Loading reads the file strictly, then checks every name, reference and instant before the first <a data-term="event">event</a>. Change one line, such as a link's latency from <code>1ms</code> to <code>3ms</code>, and the first message settles at 8 ms instead of 4 ms.`,
  step: 'm1-native-path#step-08',
  spec: ['api-project-bundle', 'Project bundle']
});
T('diagnostic', {
  title: 'Diagnostic',
  why: `Reporting one mistake at a time turns a project with five mistakes into five failed attempts.`,
  body: `A diagnostic names one problem and where it is: a path such as <code>workloads[0].to</code>, or a line number when the YAML decoder found it. Loading collects every diagnostic it can before giving up. The command prints them all to <a data-term="stdout-stderr">stderr</a> and exits with <a data-term="exit-code">exit code</a> 2, and the run never starts, so nothing is spoiled halfway.`,
  step: 'm1-native-path#step-08',
  spec: ['api-http-interface-outline', 'HTTP interface outline']
});
T('strict-decoding', {
  title: 'Strict decoding',
  why: `A misspelt key is easy to miss. A decoder that ignores it leaves the default in place, and the run quietly answers a different question.`,
  body: `A strict decoder refuses a key that no field is declared for, a key written twice and a value of the wrong kind, such as text where a number belongs. Dendrite's loader turns on <code>KnownFields</code>, so <code>config: {mailbx: 6000}</code> is an error naming its line, not a service that keeps its default mailbox of 100.`,
  step: 'm1-native-path#step-08',
  go: 'm1-native-path#detour-tags'
});
T('run', {
  title: 'Run',
  why: `A world of services is a model. Something must build it from a project, decide when to stop and say whether the experiment passed, without the model knowing about files or verdicts.`,
  body: `A run builds the world a <a data-term="project">project</a> describes, schedules its <a data-term="workload">workloads</a> in the arrive <a data-term="phase">phase</a> and its <a data-term="assertion">assertions</a> in the observe phase, then runs the engine to the project's end. Outcomes of the model, such as a refused send or a timeout, are counted. A failure of the simulator, such as hitting the <a data-term="host-limit">limit on pending events</a>, stops the run with an error. The result is a <a data-term="report">report</a>.`,
  step: 'm1-native-path#step-09',
  spec: ['workspace-interaction-details', 'Interaction details']
});
T('report', {
  title: 'Report',
  why: `A run that only prints a log leaves you to count outcomes by hand, and a script cannot tell whether the experiment passed.`,
  body: `A report says how a run ended (passed, failed or interrupted), how far it got, what happened to its calls and what each assertion saw. For the first message: 1 call started, 1 succeeded, at most 1 in flight, and B running at 4 ms. Calls still pending when a run reaches its end are counted as incomplete, apart from successes and failures. Times are virtual nanoseconds, so <code>dendrite test --json</code> prints numbers a script can compare.`,
  step: 'm1-native-path#step-09',
  spec: ['metrics-measurement-rules', 'Measurement rules']
});
T('assertion', {
  title: 'Assertion',
  why: `An experiment needs a verdict. Reading a log to decide whether a call succeeded in time does not scale, and cannot fail a script.`,
  body: `An assertion states what should be true of one entity at one instant, such as "A has 1 succeeded call at 4 ms". It runs in the observe <a data-term="phase">phase</a>, the last of its instant, so it sees everything that happened then: at 4 ms the first message's call has just succeeded, and at 3 ms it has not, though the reply has arrived. An assertion the run never reached counts as not passed, so an interrupted run never passes.`,
  step: 'm1-native-path#step-09',
  spec: ['metrics-measurement-rules', 'Measurement rules']
});
T('in-flight', {
  title: 'In flight',
  why: `Every open call costs the simulator memory: a row in the table of calls and a deadline waiting in the event queue. Knowing the most calls ever open at once tells you whether a run fits on your machine.`,
  body: `A root call is in flight from the moment it is accepted until it ends, whether it is crossing a link, waiting in a <a data-term="mailbox">mailbox</a> or being processed. It is not the same as being worked on: when A sends 5,000 requests to B at once, all 5,000 are in flight at 0 ms, though B, with one core, works on one at a time. In a steady flow, in flight ≈ completions per second × time each call takes: 5,000 calls a second that each take 100 ms keep about 500 in flight. A <a data-term="burst">burst</a> reaches its peak at once.`,
  step: 'm1-native-path#step-12',
  spec: ['load-what-to-measure', 'What to measure']
});
T('burst', {
  title: 'Burst',
  why: `Load that arrives all at once behaves differently from the same load spread out, and a burst is the quickest way to put thousands of calls in flight.`,
  body: `A burst is a <a data-term="workload">workload</a> row that sends many requests at the same instant, such as <code>burst: 5000</code>. Here the row is one <a data-term="event">event</a> that sends its requests in order, each its own call with its own ID. All of them reach the receiver together, so a receiver with one core and room for 100 waiting turns most of them away at once. The specification lets a big row run in batches of at most 256, with a check for cancellation between batches.`,
  step: 'm1-native-path#step-12',
  spec: ['load-workload-editor-and-project-rows', 'Workload editor and project rows']
});
T('acceptance-test', {
  title: 'Acceptance test',
  why: `Tests of each package can all pass while the program is still wrong: a flag read wrongly, an error printed to the wrong stream, Ctrl-C never caught. Something must check the promises themselves, the way a user meets them.`,
  body: `An acceptance test runs the finished program as its users do and checks what they would see. Dendrite's build the command once with <code>go build</code>, run it on project files, and read its <a data-term="exit-code">exit code</a> and <a data-term="stdout-stderr">streams</a>: for example, that the first message's call succeeds at 4 ms, that a burst of 5,000 requests puts 5,000 calls <a data-term="in-flight">in flight</a>, and that Ctrl-C exits 130. They are slower than package tests and say less about where a fault is, so there are few of them, one for each promise.`,
  step: 'm1-native-path#step-13'
});
// ---------------------------------------------------------------- Go itself (the Go detours)
T('type-alias', {
  title: 'Type alias',
  why: `Sometimes a type needs a second name that says what it means here, without becoming a new type that needs a conversion at every use.`,
  body: `With <code>type Time = time.Duration</code>, both names refer to the same type. You can add a duration to a <code>Time</code> and keep all the duration methods. Without the <code>=</code>, <code>type Time time.Duration</code> defines a distinct type. You can still add two <code>Time</code> values, but mixing one with a <code>time.Duration</code> variable needs a conversion. The defined type starts without the duration methods.`,
  go: 'm1-native-path#detour-types'
});
T('error-value', {
  title: 'Errors as values',
  why: `A failure has to reach the code that can decide what to do about it, with enough detail to explain it and without losing which failure it was.`,
  body: `A Go function that can fail returns an <code>error</code> as its last result, and <code>nil</code> means success; the caller checks it straight away. A <em>sentinel</em>, such as <code>model.ErrNegative</code>, is one fixed error value that callers can test for. <code>fmt.Errorf</code> with <code>%w</code> wraps an error in more context and keeps it inside, and <code>errors.Is</code> finds it through every layer, where <code>==</code> sees only the outermost.`,
  go: 'm1-native-path#detour-errors'
});
T('table-test', {
  title: 'Table-driven test',
  why: `Twenty near-identical test functions hide the one case that differs. A table puts every case side by side, where a missing one stands out.`,
  body: `A list or map of inputs and expected results, and one loop that checks them all. Adding a case is one line. With <code>t.Run</code> each case becomes a named subtest, so a failure names its case and <code>go test -run</code> can run it alone. Step 01's tests are small tables kept in maps.`,
  go: 'm1-native-path#detour-tests'
});
T('iota', {
  title: 'iota',
  why: `Go has no enum keyword, yet code often needs a small, ordered set of named values, such as the six <a data-term="phase">phases</a>.`,
  body: `Inside a <code>const</code> block, <code>iota</code> is 0 on the first line and one more on each line after it, and a line holding only a name repeats the expression above it. <code>PhaseScenario Phase = iota + 1</code> numbers the phases from 1, leaving 0, the <a data-term="zero-value">zero value</a>, to mean "not set". A <code>String</code> method then makes each value print by name.`,
  go: 'm1-native-path#detour-enums'
});
T('interface', {
  title: 'Interface',
  why: `A library such as <code>container/heap</code> must work with element types it has never seen. An interface says which methods it needs, and any type that has them will do.`,
  body: `An interface type is a list of methods. A type satisfies it just by having those methods: Go has no <code>implements</code>. <code>heap.Interface</code> asks for Len, Less, Swap, Push and Pop. <code>any</code> is the interface with no methods, which every type satisfies, and a type assertion such as <code>x.(*Event)</code> gets the concrete value back out of one.`,
  go: 'm1-native-path#detour-interfaces'
});
T('slice-header', {
  title: 'Slice header',
  why: `Slices look like arrays that grow, but several slices can share one array. Forgetting that makes changes appear in the wrong slice, or vanish.`,
  body: `A slice value is three words: a pointer to an underlying array, a length and a capacity. Copying a slice, or passing it to a function, copies only those three words. <code>append</code> writes into the same array while there is room and moves everything to a new, larger array when there is not, so always keep its result. Shortening a slice leaves the dropped elements in the array, still holding whatever they pointed at.`,
  go: 'm1-native-path#detour-slices'
});
T('zero-value', {
  title: 'Zero value',
  why: `A variable that is declared but never set still has to hold something. Go makes that something useful, so most types work without a constructor.`,
  body: `Numbers start at 0, strings at "", booleans at false, and pointers, slices, maps and functions at nil. A struct starts with every field at its own zero value. <code>var q queue</code> is an empty, ready queue. Where zero cannot be the right setting, Dendrite makes it mean "the default": <code>engine.Limits{}</code> gives the specification's 500,000 pending and 250,000 at one instant.`,
  go: 'm1-native-path#detour-structs'
});
T('closure', {
  title: 'Closure',
  why: `An <a data-term="event">event</a> must carry the work it will do later, together with the values that work needs. A closure packages both.`,
  body: `A function literal that uses variables from the code around it. It captures the variables themselves, not copies of their values, so it sees later changes, and its own changes are seen outside. <code>Event.Do</code> holds one: scheduling an event stores a closure, and the loop calls it when the event's time comes.`,
  go: 'm1-native-path#detour-closures'
});
T('context', {
  title: 'Context',
  why: `Long work must be stoppable from outside, by Ctrl-C or a test's deadline, without every function inventing its own stop flag.`,
  body: `A <code>context.Context</code> carries a stop signal down a chain of calls. Whoever creates it keeps the cancel function; the code doing the work only checks <code>ctx.Err()</code>, which stays nil until the context is cancelled or its deadline passes. By convention it is a function's first parameter, named <code>ctx</code>. <code>Engine.Run</code> checks it between events, never during one: see <a data-term="cancellation">cancellation</a>.`,
  go: 'm1-native-path#detour-contexts'
});
T('defer', {
  title: 'defer',
  why: `Clean-up that must happen however a function returns, such as releasing a <a data-term="context">context</a>, is easy to forget on one of the paths out.`,
  body: `<code>defer f()</code> runs <code>f</code> as the surrounding function returns, whether by <code>return</code> or by a panic. Several deferred calls run last first. Their arguments are evaluated when the <code>defer</code> line runs, not when the call happens. <code>go vet</code> reports a <code>context.WithCancel</code> whose cancel function is not called on every path, and <code>defer cancel()</code> straight after it is the usual cure.`,
  go: 'm1-native-path#detour-contexts'
});
T('slice-queue', {
  title: 'Queue in a slice',
  why: `A <a data-term="fifo">FIFO</a> queue needs cheap adds at the back and cheap removals at the front. A plain slice does both, with two traps to know about.`,
  body: `Push with <code>q = append(q, x)</code> and pop with <code>x, q = q[0], q[1:]</code>. Popping only moves the slice's start: the array still holds the popped element, so clear the slot first, or whatever it points at can never be freed. The space before the start is never reused either, so <code>cap(q)</code> shrinks with each pop until an <code>append</code> finds no room and copies the queue to a new array. For short queues such as a <a data-term="mailbox">mailbox</a> that copy is cheap. <code>container/list</code> or a ring buffer avoid it, at the cost of more code.`,
  go: 'm1-native-path#detour-queues'
});
T('example-test', {
  title: 'Testable example',
  why: `Examples in documentation go stale when the code changes. An example that <code>go test</code> runs cannot.`,
  body: `A function in a <code>_test.go</code> file named <code>Example</code>, <code>ExampleCPU</code> or <code>ExampleCPU_burst</code>, ending with an <code>// Output:</code> comment. <code>go test</code> runs it and compares what it printed with the comment, ignoring spaces at either end; any other difference fails, showing what it got and what it wanted. Without the comment, it is compiled but never run. Steps 04 and 05 end their tests with one, which doubles as a short story of what the package does.`,
  go: 'm1-native-path#detour-examples'
});
T('map-order', {
  title: 'Map iteration order',
  why: `Go leaves the order of a map loop unspecified. Letting that order determine which message goes first can break <a data-term="repeatable">repeatability</a>.`,
  body: `Two passes over the same map may visit the keys in different orders, or happen to agree. Where order matters, sort the keys first with <code>slices.Sorted(maps.Keys(m))</code>. This is why <code>network.Neighbours</code> sorts. Looking up a single key needs no sorting. A missing key gives the <a data-term="zero-value">zero value</a>, and <code>v, ok := m[k]</code> says whether it was there.`,
  go: 'm1-native-path#detour-maps'
});
T('integer-division', {
  title: 'Integer division',
  why: `Dendrite's time is a whole number of nanoseconds, so every division drops a fraction and every multiplication can run past the largest int64.`,
  body: `Go's integer division rounds towards zero: <code>7/2</code> is 3 and <code>-7/2</code> is -3. To round a positive quotient up, add one when the remainder <code>a%b</code> is not zero; the familiar <code>(a+b-1)/b</code> can itself <a data-term="overflow">overflow</a>. Multiplication wraps round as silently as addition, so compare with <code>math.MaxInt64 / b</code> before multiplying by <code>b</code>. The network rounds transmission up, so 1 byte at 3 bytes a second takes 333,333,334 ns.`,
  go: 'm1-native-path#detour-arith'
});
T('pointer-copy', {
  title: 'Pointers and copies',
  why: `A record that changes, such as a pending call, must change in one place and be seen everywhere. Code outside must not be able to change it at all.`,
  body: `Assigning a struct copies it; assigning a pointer shares the struct it points at. The table of calls keeps one <code>*Call</code> per call, reachable through a map by ID and through a slice in start order, so ending a call through one is seen through the other. It hands out copies, <code>*c</code>: a caller can read one, but changing it changes nothing in the table. A copy is a snapshot, so it does not follow later changes either.`,
  go: 'm1-native-path#detour-pointers'
});
T('func-type', {
  title: 'Function type',
  why: `Some behaviour is chosen by name when the program runs, such as a service's handler. Go functions are values, so a map can hold them.`,
  body: `<code>type Handler func(s *Service, req calls.Message) error</code> names a signature. Every function with that signature is a Handler: it can be stored in a map or a field and called like any function. Its <a data-term="zero-value">zero value</a> is nil, and calling nil panics. A one-method <a data-term="interface">interface</a> does the same job and suits behaviour that keeps state in fields. A method on the function type, like <code>net/http</code>'s <code>HandlerFunc</code>, makes every such function satisfy the interface.`,
  go: 'm1-native-path#detour-handlers'
});
T('struct-tag', {
  title: 'Struct tags',
  why: `Go field names follow Go's rules, such as <code>Latency</code> with a capital letter so that it is exported. In the file the key is <code>latency</code>. Something must connect the two.`,
  body: `A tag is a string literal after a field, such as <code>yaml:"latency"</code> in backquotes. The compiler stores it and ignores it. Encoders and decoders read it at run time to find each field's key. <code>yaml:"-"</code> means a field never comes from the file, as with a workload's encoded payload. Without a tag, the YAML decoder uses the field's name in lower case.`,
  go: 'm1-native-path#detour-tags'
});
T('embedding', {
  title: 'Embedding',
  why: `Sometimes a type should be another type with one thing changed, such as a buffer that also notices a line. Copying every method by hand would be tedious and fragile.`,
  body: `Naming a type as a field without a field name, as in <code>struct { bytes.Buffer; line string }</code>, embeds it. Every method of the embedded type can be called on the outer one. Declaring a method with the same name replaces that one, and the outer method can still reach the embedded original as <code>w.Buffer.Write</code>. The run's tests use this for a log that cancels the run when it sees a line.`,
  go: 'm1-native-path#detour-writers'
});
T('flag-package', {
  title: 'The flag package',
  why: `A command needs options, such as <code>--json</code>, and parsing them by hand for every program would be repetitive and inconsistent.`,
  body: `Go's <code>flag</code> package declares options and parses them: <code>fs.Bool("json", false, "…")</code>, then <code>fs.Parse(args)</code>. It accepts <code>-json</code> and <code>--json</code> alike and rejects flags it does not know. It stops at the first argument that is not a flag, so in <code>test examples/pair --json</code> the <code>--json</code> is left over as a second argument, unread. Dendrite reads its arguments by hand so the flag may come after the project directory, as the specification writes it.`,
  go: 'm1-native-path#detour-flags'
});
})();
