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
  body: `Every process hands the operating system an exit code when it ends. 0 means success and anything else is some kind of failure. The shell keeps the last one in <code>$?</code>, and <code>&amp;&amp;</code> runs the next command only after a 0. Dendrite gives each code one meaning: 0 passed, 1 an assertion failed, 2 your command or project is wrong, 3 Dendrite itself failed, and 130 the run was interrupted by a <a data-term="signal">signal</a>.`,
  spec: ['api-cli', 'CLI']
});
T('stdout-stderr', {
  title: 'stdout and stderr',
  why: `Results and complaints have different readers: results go to another program, complaints to a person. Mixing them corrupts the results.`,
  body: `Every process starts with two output streams. <b>stdout</b> carries results and <b>stderr</b> carries diagnostics. <code>dendrite test pair --json &gt; result.json</code> redirects only stdout, so the file is always valid JSON while errors still reach the screen. Asking for help is a result, so help goes to stdout; every error goes to stderr.`,
  spec: ['api-cli', 'CLI']
});
T('signal', {
  title: 'Signal',
  why: `A running program needs a way to be interrupted from outside, for example when you press Ctrl-C.`,
  body: `A signal is a short notice the operating system delivers to a process. Ctrl-C sends <b>SIGINT</b>, signal 2. Unless the program catches it, the process dies and the shell reports <a data-term="exit-code">exit code</a> 128 + 2 = 130. Dendrite will catch it, stop at a safe point and still exit with 130, because an interrupted test must never be reported as passed.`,
  spec: ['api-cli', 'CLI']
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
  body: `In floating point, 0.1 + 0.2 is 0.30000000000000004. Dendrite instead counts whole nanoseconds in an <code>int64</code>, which is Go's <code>time.Duration</code>: 4 ms is 4,000,000. Integer addition is exact, so instants that should be equal are equal. Displaying milliseconds never needs rounding either: 1,500,000 ns is exactly 1.5 ms. An <code>int64</code> does have a limit, which is why adding checks for <a data-term="overflow">overflow</a>.`,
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
  body: `The future event list holds every <a data-term="event">event</a> that has been scheduled and not yet run. The loop needs two operations from it: add an event, and remove the earliest. That makes it a <a data-term="priority-queue">priority queue</a>, which Dendrite builds as a <a data-term="heap">binary heap</a>. At the specification's proposed ceiling of 500,000 pending events, the choice of structure decides whether taking the next event costs about 19 steps or about 500,000.`,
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
  why: `The event queue must both add events and remove the earliest quickly. A sorted list makes removal cheap and insertion slow; an unsorted one does the reverse.`,
  body: `A binary heap is a tree with one rule: every parent comes before its children. The smallest element is therefore always at the top, and nothing else about the order is promised. Adding or removing an element repairs the rule by swapping along one branch, at most about log₂ n swaps (<a data-term="big-o">O(log n)</a>): 19 for 500,000 elements. It lives in a plain slice, with the children of position <i>i</i> at 2<i>i</i> + 1 and 2<i>i</i> + 2. Go's <a data-term="container-heap">container/heap</a> does the swapping.`,
  step: 'm1-native-path#step-02',
  spec: ['kernel-scale-0', 'Data structures']
});
T('big-o', {
  title: 'O(n) and O(log n)',
  why: `Two structures that look equally fast with ten events can differ by a factor of thousands with half a million. Big-O notation says how the work grows.`,
  body: `O(n) means the work grows in step with the number of elements: scanning 500,000 events takes about 500,000 steps. O(log n) means each step halves what is left, so 500,000 takes about 19 steps, and doubling the count adds one more. O(1) means the work does not depend on the count at all. The notation ignores constant factors, so for small counts, measure instead.`
});
T('container-heap', {
  title: 'container/heap',
  why: `Heap code is short but easy to get subtly wrong. Go's standard library provides it, so you write only the comparison and the storage.`,
  body: `You give a slice type five methods: <code>Len</code>, <code>Less</code> and <code>Swap</code> to compare and move elements, and <code>Push</code> and <code>Pop</code> to grow and shrink the slice. Then you call <code>heap.Push(&amp;q, e)</code> and <code>heap.Pop(&amp;q)</code>, which move elements to keep the <a data-term="heap">heap</a> rule. Calling <code>q.Pop()</code> yourself skips that repair and returns the wrong element. <code>Push</code> and <code>Pop</code> need a <a data-term="pointer-receiver">pointer receiver</a>.`,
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
  why: `When thousands of events fall at one instant, a heap still pays about log₂ n comparisons for each. A structure that buckets events by time can do better.`,
  body: `A calendar queue sorts events into buckets by time, like days on a calendar, and keeps each bucket short. With a well-chosen bucket width, adding and removing cost about the same whatever the number of events. It needs retuning when the spread of event times changes, which a <a data-term="heap">heap</a> never does. Dendrite keeps the heap until measurement shows it is the limit.`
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
  body: `A Dendrite service has a configured number of cores. One operation occupies one core for its configured service time; while every core is busy, new work waits in the <a data-term="mailbox">mailbox</a>. The cost is in <a data-term="virtual-time">virtual time</a>: two servers that each reserve a core at 2 ms for 5 ms both finish at 7 ms, however long the host took to compute them.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
});
T('mailbox', {
  title: 'Mailbox',
  why: `A service can only do so much at once. Work that arrives while it is busy must wait somewhere, be refused, or make the sender wait.`,
  body: `Each service has a mailbox: a <a data-term="fifo">first-in, first-out</a> queue of requests waiting for a free <a data-term="cpu-core">core</a>. It is bounded: when it is full, the next arrival is rejected and counted as <a data-term="overload">overload</a> instead of piling up without limit. Work already running does not count towards the limit. The time a request spends here is its <a data-term="queueing-delay">queueing delay</a>.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
});
T('fifo', {
  title: 'First in, first out',
  why: `When several requests wait, something must decide who goes next. Serving the oldest first is simple, fair and easy to predict.`,
  body: `A FIFO queue hands items out in the order they arrived, so no request waits behind one that came later. Dendrite admits the oldest waiting requests first, then new arrivals in <a data-term="sequence-number">sequence</a> order. Other policies exist. Last in, first out serves the freshest request, which helps when old ones have probably timed out already; priority queues serve important work first. Each changes who waits, not how much work there is.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
});
T('queueing-delay', {
  title: 'Queueing delay',
  why: `Under load, most of a request's latency is not doing the work but waiting to start it.`,
  body: `Queueing delay is the time between a request arriving in a <a data-term="mailbox">mailbox</a> and starting work. With spare capacity it is zero. The specification's example: four slots at 20 ms per operation complete 200 operations a second. At 300 arrivals a second, 100 waiting places fill in roughly one second. After that every admitted request waits behind a full queue, and the excess is rejected.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
});

T('admission', {
  title: 'Admission',
  why: `Several pieces of work can want a free core at the same instant. Something must decide, in an order that is the same on every run, who starts, who waits and who is turned away.`,
  body: `Dendrite admits once per instant, in <a data-term="phase">phase</a> 5, after every arrival of that instant is in. Work that arrives together therefore competes in a fixed order, not in whichever order its events happened to run: <a data-term="continuation">continuations</a> first, then the <a data-term="mailbox">mailbox</a>, oldest first, then the new arrivals in <a data-term="sequence-number">sequence</a> order. Arrivals that find no core wait if the mailbox has room, and are rejected if it has none.`,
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
  body: `A request that arrives to a full <a data-term="mailbox">mailbox</a> is rejected at once and counted. When several arrive together, the last of them in <a data-term="sequence-number">sequence</a> order are the ones rejected. The specification answers each with a best-effort overload response, so the caller learns quickly rather than waiting for its <a data-term="timeout">timeout</a>. The guide's CPU reports a rejection through the job's <code>Reject</code> function and leaves the response to the service that owns the request.`,
  step: 'm1-native-path#step-04',
  spec: ['kernel-cpu-1', 'Exact admission algorithm']
});
T('backpressure', {
  title: 'Backpressure',
  why: `When a receiver is full, its senders could be made to wait instead of having their work refused. That loses nothing, but the wait spreads.`,
  body: `Backpressure slows the sender down: a Go channel send that blocks, or TCP holding back data until the receiver has room. Nothing is lost, but a sender stuck waiting on one busy service cannot serve anyone else, so one slow service can stall the services that call it, and those that call them. Dendrite's <a data-term="mailbox">mailbox</a> does not push back. It <a data-term="overload">rejects</a>, so overload stays at the service that is overloaded and shows up in its counts.`,
  step: 'm1-native-path#step-04'
});
T('utilisation', {
  title: 'Utilisation',
  why: `How busy a service is predicts how long its queue will be. A service that is nearly always busy has no spare time to drain a burst.`,
  body: `Utilisation is the fraction of time the <a data-term="cpu-core">cores</a> are busy: offered work divided by capacity. Four cores at 20 ms per operation can complete 200 operations a second, so 100 a second keeps them half busy. Below full use, a queue forms only when arrivals bunch together, and it drains in the gaps; the busier the cores, the fewer gaps, so <a data-term="queueing-delay">queueing delay</a> grows long before they are full. Above full use, as at 300 a second, the queue grows by 100 a second until the mailbox is full.`,
  step: 'm1-native-path#step-04',
  spec: ['engine-processing-and-capacity', 'Processing and capacity']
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
  body: `A call is a request together with its outcome. It starts pending and ends exactly once: succeeded, failed, <a data-term="timeout">timed out</a> or interrupted. It is settled when the reply finishes processing at the caller, not when the reply arrives. That is why A's call to B in the guide's first message settles at 4 ms rather than 3 ms: A still spends 1 ms handling the reply.`,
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
  why: `Services only ever answer. Without something that starts calls, a run has nothing to do.`,
  body: `A workload makes <a data-term="root-call">root calls</a> at scheduled instants, such as A calling B at 0 ms with the operation echo and the payload {"text":"hello"}. Making the request costs the caller no CPU time. Handling the answer costs one operation, which is why that call settles at 4 ms and not 3 ms. Remove the workload and the same services and links send no message at all. Later guides add steady rates, steps and populations of users.`,
  step: 'm1-native-path#step-07',
  spec: ['engine-workloads-and-pacing', 'Workloads and pacing']
});
// ---------------------------------------------------------------- Go itself (the Go detours)
T('type-alias', {
  title: 'Type alias',
  why: `Sometimes a type needs a second name that says what it means here, without becoming a new type that needs a conversion at every use.`,
  body: `<code>type Time = time.Duration</code> makes <code>Time</code> another name for <code>time.Duration</code>: the same type, with the same methods, mixing freely with it. Without the <code>=</code>, <code>type Time time.Duration</code> is a <em>defined type</em>: the same int64 underneath, but a different type that needs explicit conversions, and that starts with none of Duration's methods, not even the one that prints <code>4ms</code>. <code>model.Time</code> is an alias.`,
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
  why: `A loop over a Go map visits the keys in a different order on different runs. A simulation that acts in that order is no longer <a data-term="repeatable">repeatable</a>.`,
  body: `Go randomises the order a <code>range</code> loop visits a map's keys, on purpose, so that no program comes to depend on it. Where order matters, sort the keys first: <code>slices.Sorted(maps.Keys(m))</code>. <code>network.Neighbours</code> sorts for that reason. Lookups are unaffected: a missing key gives the <a data-term="zero-value">zero value</a>, and <code>v, ok := m[k]</code> says whether the key was there. Any comparable type can be a key, a struct of two strings included.`,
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
})();
