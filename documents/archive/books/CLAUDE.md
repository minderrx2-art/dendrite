# Teach me to build Dendrite

Write for a programmer who can read basic Go and has little experience with operating systems, networking, concurrency or distributed systems. Help the reader build and test Dendrite's simulation backend through [milestone M4](../../design/12-roadmap/README.md). By the end they should be able to explain a result from the events that caused it, change the implementation and check their reasoning independently.

**Each complete book or standalone blog post has a maximum of 40 A4 pages.** There is no minimum, target length or word count. The limit covers the entire publication across all its HTML files. Follow the [print check](AUTHORING.md#check-the-complete-publication). Stop when the reader can do the work.

## Choose what to teach

Start with a question the reader will face while implementing Dendrite. Keep a topic if it helps them build a component, make a design choice, avoid a specific bug or explain an observation. Teach the prerequisite at the point of use. For instance, show how a busy link delays the next packet. Skip a tour of the TCP/IP stack.

Before writing, read the relevant [specification](../../spec/dendrite.html), [design chapter](../../design/README.md), [decision register](../../design/decisions/README.md) and [worked experiment](../../design/11-testing/experiments.md). Check the [library](index.html) against the actual files. A planned lesson or a link on a cover does not establish that the material exists.

Use the owning design chapter for the rules, including event order, operation costs and metric denominators. Flag disagreements with an example. Keep confirmed requirements, proposals awaiting validation, predictions and measurements distinct. Label any rule simplified for teaching and explain what the full engine must add.

## Build each explanation around an experiment

For example, ask **"Why does a request take 4 ms over a 1 ms link?"** Let the reader predict the answer. Draw the trip and show where time goes.

```text
virtual time     0 ms         1 ms          2 ms         3 ms          4 ms
                  A sends ───► B receives ──► B replies ──► A receives ──► A settles
                     link          B works       link          A works
```

Run the Go example. Change only the propagation delay to 3 ms each way. Ask the reader to explain the new 8 ms result and write a test that catches a simulator which stops timing at reply arrival. Connect the test to [E1](../../spec/dendrite.html#experiments-e1-first-message). This is the level of detail to aim for throughout.

Every publication needs the following, woven into the explanation where useful.

- **A diagram the reader can reason from.** Label time, units, ownership or state changes. Explain what to look for. Use interactive figures when stepping through events or changing a setting reveals something a still image cannot. Make the printed explanation work on its own.
- **Runnable Go examples.** Explain the important decisions, show the command and capture real output. Use small numbers to work through the result by hand. Introduce equations only after defining each quantity and its units.
- **An experiment and an exercise.** Let the reader predict, change an input and explain the difference. Give them a meaningful piece to implement, a test that exposes a likely error, hints they can uncover and a separate reference solution. Explain why the solution works and when a different approach would be useful.
- **A concrete connection to Dendrite.** Link to the relevant specification section. End with something the reader can now implement or verify in their simulator.

Keep lessons independently runnable. State what the reader needs from earlier material and supply a small working starting point. Use the milestone challenges to bring the pieces together.

## Suggested books and chapter questions

Use this as an editorial map. Reuse the [existing simulation book](simulation-engine/index.html) and [concurrency lesson](one-goroutine/01-what-runs-when/index.html) where they help. Condense, merge, reorder or split material as needed. Each question below can be a section within a larger story. A short standalone post can answer a single question.

### 1. Building a simulation engine

- **How can a read take 5 ms without sleeping?** Start with a hand-written event list and jump the virtual clock to the next event. Separate the engine's scheduling decisions from the service's behaviour.
- **Who goes first at the same instant?** Move from scanning the list to a heap ordered by time, phase and sequence. Test a deadline tied with a response. Show how a fixed seed and stable ordering help reproduce a failure.
- **Where does work wait?** Draw a first-in, first-out queue feeding limited CPU slots. Ask the reader to implement admission and test simultaneous arrivals when a slot becomes free.

Build a [scheduler](../../spec/dendrite.html#kernel-scheduler) and a [service with limited capacity](../../spec/dendrite.html#kernel-cpu).

### 2. Simulating distributed systems

- **When does a packet arrive?** Connect neighbouring services. Draw transmission and propagation separately. Send two packets in one direction and one in reverse to expose independent link reservations.
- **Which request owns this reply?** Trace an echo, then return two replies out of order. Use request IDs to find pending calls and trace IDs to follow the whole journey. Exercise loss, timeout and a late reply.
- **Why is the second lookup faster?** Follow a client through a balancer and Compute to a cache and database. Implement the pending state for a miss, wait for the cache write acknowledgement and test expiry at equality.

Build the [message path](../../spec/dendrite.html#kernel-network) and [asynchronous handlers](../../spec/dendrite.html#kernel-async). Use native Go handlers first. Revisit the lookup with guest callbacks at M3.

### 3. Running a simulation from the command line

Keep this book short. A headless run is one goroutine, so M1–M4 need only the command around it and a clean stop. The existing lesson 01 on goroutines stays as background.

- **How do you run a saved experiment?** Validate a project against the entity registry before any event runs, freeze its starting state and run it unpaced to a report. Make invalid input (2), a failed assertion (1) and an infrastructure failure (3) end with different exit codes.
- **How does a run stop cleanly?** Catch Ctrl-C on its own goroutine and let it only ask the run loop to stop. Stop between events, mark unresolved calls unfinished, record the partial horizon and exit with 130. Never report an interrupted test as passed.

Build the [headless entry point](../../spec/dendrite.html#api-cli) and the [exit path](../../spec/dendrite.html#kernel-world).

**Deferred to M5 (browser workspace).** One owner goroutine with a command mailbox and immutable snapshots, locks and channels in depth, pause, resume and pacing to the wall clock, and slow stream readers with bounded rings. Add these lessons to book 3 when M5 starts, not before.

### 4. Running programmable services

- **What may a handler do?** Translate a native handler into [SDK callbacks](../../spec/dendrite.html#sdk). Draw the boundary between a guest's staged actions and a host commit. Test a fault after a staged write.
- **What keeps a faulty handler from stopping the run?** Explain the proposed WebAssembly and WASI bridge through one invocation. Separate compiler isolation, guest resource limits and host cancellation. Show what happens when isolation is unavailable.
- **How do you stop work that is already running?** Introduce `context.Context` here, where it is first needed. Give a build a deadline, interrupt a runaway guest call, discard its staged effects and check that no goroutine leaks.

Design an [isolation trial](../../spec/dendrite.html#security). Keep core lessons runnable with trusted examples and a test double. Clearly separate any Linux runtime trial and its dependencies. A test double cannot establish containment. Never fall back to executing untrusted code without isolation.

### 5. Simulating failures and recovery

- **What survives a crash?** Compare a crash before, at and after commit. Track volatile and durable state within a run, then start a fresh run. Invalidate stale completions on restart.
- **Did a timed-out write happen?** Drop an acknowledgement or partition a link. Explain what the caller can infer. Try a retry and demonstrate why repeating the same logical operation can have unintended effects.
- **Can two workers receive the same job?** Draw the lease timeline. Implement redelivery, reject an old token and make duplicate processing safe.

Build [scheduled faults](../../spec/dendrite.html#kernel-faults) and a [durable job queue](../../spec/dendrite.html#kernel-entities-4).

### 6. Performance and workload simulation

- **What does 5,000 mean?** Compare a burst, a fixed population and a rate using small inputs first. Derive capacity from slots and service time. Use Little's Law only for a stable flow.
- **What does the median hide?** Compute a percentile by hand. Measure queue wait and successful root latency over a declared window. Keep totals correct when trace details are discarded.
- **Will more database connections help?** Run [E7](../../design/04-simulation-engine/load.md#e7--find-the-bottleneck) with 8 and 64 connections, changing nothing else. Compare the latency distributions with request 5,000's trace. Profile host time and memory separately from simulated performance.

Build a [workload runner](../../spec/dendrite.html#kernel-workloads) and [metrics report](../../spec/dendrite.html#metrics). Treat 5,000 concurrent requests as a target requiring evidence.

## Cumulative challenges

Give each challenge a starting point, observable acceptance tests and a separate worked solution. Carry forward the reader's simulator and rerun earlier checks. The order below lets the reader reach the first working echo before tackling the full application.

| Milestone | Use | Evidence the reader should produce |
| --- | --- | --- |
| M1 · Native path | Book 1, the echo path in 2 and the CLI and clean stop in 3 | Load a two-node project. Match E1, reject a non-neighbour and record peak in-flight roots for a native burst. |
| M2 · Isolation trial | Book 4, including its cancellation lesson | Use E6 to check rejected builds, discarded effects, cancellation, restart and continued healthy traffic. Report any isolation checks still unverified. |
| M3 · Application path | Lookup from 2 and callbacks from 4 | Reproduce E2. Explain why the cold request takes 24 ms and the warm one sent at 40 ms settles at 52 ms. Check the returned value and database read count under both routing policies. |
| M4 · Failure laboratory | Books 5 and 6 | Check outage, saturation and lease recovery against E3–E5. Make a CLI assertion fail deliberately. Use E7 as a follow-on investigation and report measured limits. |

## Before handing over

Use [AUTHORING.md](AUTHORING.md) for the HTML, Go exercises, figures and checks. Verify that diagrams, code, captured runs and explanations agree. Check the full publication in print and on screen. Report what was tested, the page count and any unverified claims. Leave the reader with the next useful experiment.
