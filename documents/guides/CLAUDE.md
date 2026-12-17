# Teach me to build Dendrite, one milestone at a time

Write four build guides, one per backend milestone, [M1 to M4](../design/12-roadmap/README.md). Each guide is one long HTML page of numbered steps. Following a guide to the end leaves the reader's own repository at that milestone, with tests that prove it. Along the way the reader learns why every part works, so they can explain a result from the events that caused it, change the implementation and check their reasoning independently.

The reader can read basic Go and has little experience with operating systems, networking, concurrency or distributed systems. Teach each idea at the point where the code needs it, from first principles.

Use [AUTHORING.md](AUTHORING.md) for the page markup, the step overlays, the gaps and the checks.

## What a guide is

- **A build, not a tour.** Every step adds working, tested code to the reader's repository. After every step the reader's tree compiles and `go test ./...` passes. If an idea does not change what the reader types or how they check it, it belongs in an "On the side" box or nowhere.
- **One module at a time.** A guide is built in parts, and each part builds one Go package from nothing to finished, with its own tests. Later parts import a finished module and never edit it, so the reader always knows which part of the system they are working on. Never spread one feature across bits of many packages. Design each module's API for everything later parts need from it.
- **Why before how.** Every step opens by answering why: the problem in Dendrite's terms, what goes wrong without the piece (a concrete example, or a measurement the reader can repeat), the alternatives with their trade-offs, and why Dendrite chooses this one. Only then the code. A reader who skips the code should still be able to explain the design.
- **Go on demand.** The reader may not have written Go for months. Where a step first leans on a Go feature, such as slice headers, interfaces, `context` or closures, add a Go detour: a small, tested program in `_detours/`, its captured output, and what it shows about the step's code. A detour is a side road: the step shows only a one-line card, and the detour opens in a tab of its own, never inline. Never slow the main text down to teach Go.
- **Concepts on demand.** Mark every concept a step relies on with a hover panel (`<a data-term>`, entries in `glossary.js`). Each entry is why-first and may open further concepts, so a reader can dig as deep as they need without the main text slowing down for everyone.
- **The reader types the code.** Each step gives complete files, except a few central functions per guide that the reader writes: the ones that hold a decision, such as event order, admission, link reservation or settlement. Each of those comes with failing tests that name the likely mistake, hints the reader opens one at a time, and a separate solution that explains why it works and when a different approach would be better.
- **Teaching on the side.** Each step answers a question the reader would ask while building Dendrite: "Who goes first at the same instant?", not "Heaps". The concept is taught where it is first needed, with a diagram the reader can reason from and, where stepping or changing a setting reveals something a still image cannot, a lab.
- **An experiment, not just code.** Where it helps, let the reader predict a number, run the code and explain the difference. The guide's own captured output shows what they should see.
- **No page cap.** Keep the prose tight and stop when the reader can do the work. Long files the reader pastes rather than studies, such as tests, are collapsed.

## Accuracy

Before writing a step, read the relevant [specification](../spec/dendrite.html) section, [design chapter](../design/README.md), [decision register](../design/decisions/README.md) and [worked experiment](../design/11-testing/experiments.md).

- The owning design chapter is the rule: event order, operation costs, metric denominators. Implement it, and link to it from the step.
- Flag any disagreement between sources with an example, in the guide and to the user.
- Label every simplification made for teaching, and say what the full engine must add and in which guide.
- Keep confirmed requirements, proposals awaiting validation, predictions and measurements distinct. A timing in the specification is a prediction; a captured run is a measurement of this code on one machine.
- Every number in the prose must match a captured run, a test or a cited rule.

## The four guides

Each guide continues from the previous guide's final tree. It states that at the start and gives the command to assemble it.

| Guide | Builds | Evidence at the end |
| --- | --- | --- |
| **M1 · The native path** | In ten parts, one module each: `model` (virtual time), `engine` (event queue and loop), `resources` (cores, FIFO mailbox), `network` (links), `calls` (messages, calls, deadlines), `entity` (services, echo), `project` (loader), `run` (runs and reports), `cmd/dendrite` (exit codes, Ctrl-C), then evidence only: a 5,000-request burst and the acceptance tests | E1 matches its timeline; 3 ms links give 8 ms; a send to a non-neighbour is rejected; a removed workload sends nothing; exit codes 0, 1, 2, 3 and 130 each happen when they should; the burst reports its peak in-flight roots |
| **M2 · The isolation trial** | The guest SDK and staged effects, a native handler through the SDK, a WebAssembly (WASI reactor) handler under wazero, `context.Context` cancellation of a runaway call, instance restart | E6: rejected builds, discarded effects, cancellation, restart and healthy traffic continuing. Report every isolation check still unverified. A test double cannot establish containment; never fall back to running untrusted code without isolation |
| **M3 · The application path** | Client, load balancer (round robin and SelectBackend), cache (TTL, LRU), database, the cache-aside handler as a guest | E2: the cold request settles at 24 ms, the warm one sent at 40 ms at 52 ms; the returned value and database read count under both routing policies |
| **M4 · The failure laboratory** | Scenario actions (crash, restart, disconnect, partition), generations and stale completions, the durable queue with leases, capacity and saturation, rate and step workloads, windowed assertions, CLI reports | E3 to E5, including boundary checks; a deliberately failing CLI assertion; E7 as a follow-on, with measured limits reported |

M2 needs two things this machine may not have: a download of wazero, and a Linux environment for the sandboxed compiler. Ask the user before either.

The browser workspace, M5, is out of scope: live streaming, pacing to the wall clock, pause and resume, slow readers. Everything here runs from the command line and Go tests.

## Reuse the archived books

The [archived topic books](../archive/books/index.html) hold tested explanations and figures. Fold in what helps, adapted to the step; never link the reader away to finish a step.

| Archived material | Goes into |
| --- | --- |
| Book 1 (*One request, ten packets*), chapters on the clock, the heap and the loop | M1 steps 01–03 |
| Book 1's `queue.go` (FIFO and cores) | M1 step 04 |
| Book 1's cache-miss chapters; Book 2 lesson 03 | M3 |
| Book 2 lesson 01 (link timing) | M1 step 05 |
| Book 2 lesson 02 (pending calls, timeout, late replies) | M1 step 06 |
| Book 3 lesson 01 (goroutines, data races) | M1 step 11, briefly |

## Before handing over

Run every check in [AUTHORING.md](AUTHORING.md#build-check-look). Verify that diagrams, code, captured runs and prose agree. Report what was tested, the printed page count, any disagreement with the specification and any unverified claim. End each guide with the next useful experiment.
