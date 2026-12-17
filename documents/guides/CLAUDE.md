# Teach me to build Dendrite, one milestone at a time

Write four build guides, one per backend milestone, [M1 to M4](../design/12-roadmap/README.md). Each guide is one long HTML page of numbered steps. Following a guide to the end leaves the reader's own repository at that milestone, with tests that prove it. Along the way the reader learns why every part works, so they can explain a result from the events that caused it, change the implementation and check their reasoning independently.

The reader can read basic Go and has little experience with operating systems, networking, concurrency or distributed systems. Teach each idea at the point where the code needs it, from first principles.

Use [AUTHORING.md](AUTHORING.md) for the page markup, the step overlays, the gaps and the checks.

## What a guide is

- **A build, not a tour.** Every step adds working, tested code to the reader's repository. After every step the reader's tree compiles and `go test ./...` passes. If an idea does not change what the reader types or how they check it, it belongs in an "On the side" box or nowhere.
- **One module at a time.** A guide is built in parts, and each part builds one Go package from nothing to finished, with its own tests. Later parts import a finished module and never edit it, so the reader always knows which part of the system they are working on. Never spread one feature across bits of many packages. Design each module's API for everything later parts need from it.
- **Why before how.** Every step opens by answering why: the problem in Dendrite's terms, what goes wrong without the piece (a concrete example, or a measurement the reader can repeat), the alternatives with their trade-offs, and why Dendrite chooses this one. Only then the code. A reader who skips the code should still be able to explain the design.
- **Go on demand.** Where a step first leans on a Go feature, add a Go detour, a breakout lesson on Go that opens in a tab of its own. Never slow the main text down to teach Go. See [Go detours](#go-detours-breakout-lessons-on-go).
- **Concepts on demand.** Mark every concept a step relies on with a hover panel that locks and nests, so a reader can dig as deep as they need without the main text slowing down for everyone. See [Hover panels](#hover-panels-concepts-on-demand).
- **The reader types the code.** Each step gives complete files, except a few central functions per guide that the reader writes: the ones that hold a decision, such as event order, admission, link reservation or settlement. Each of those comes with failing tests that name the likely mistake, hints the reader opens one at a time, and a separate solution that explains why it works and when a different approach would be better.
- **Teaching on the side.** Each step answers a question the reader would ask while building Dendrite: "Who goes first at the same instant?", not "Heaps". The concept is taught where it is first needed, with a diagram the reader can reason from and, where stepping or changing a setting reveals something a still image cannot, a lab.
- **An experiment, not just code.** Where it helps, let the reader predict a number, run the code and explain the difference. The guide's own captured output shows what they should see.
- **No page cap.** Keep the prose tight and stop when the reader can do the work. Long files the reader pastes rather than studies, such as tests, are collapsed.

## Go detours: breakout lessons on Go

The reader can read basic Go but may not have written any for months. A Go detour refreshes one Go feature at the point where a step first leans on it, so the step itself never stops to teach Go. A reader who already knows the feature skips it at the cost of one line.

- **When.** Add one where a step's code first relies on a Go feature the reader may have forgotten or never met: modules and packages, errors, slices, maps, interfaces, receivers, `iota`, closures, `context` and `defer`, testable examples, integer arithmetic. One feature per detour, usually one or two per step. Never repeat a detour: later steps and glossary entries link back to the first one.
- **What it holds.** A sentence on why the feature matters here. A small program in the guide's `_detours/` module that mirrors the step's real code, with the same names and the same pattern, cut down. Its real, captured output. Then a few bullets, each tying a line of that output back to the step's code ("as the queue's `Push` does").
- **Show, don't tell.** Let the run demonstrate the trap: the popped slot still holding its value, the map visiting keys in a different order, the sum that overflows. Keep the output deterministic. Print "more than one order: true", never the random order itself. Quote a compiler error or a test failure only after producing it.
- **Where it appears.** In the step, a one-line card naming the feature and its keywords. The detour opens in an in-page tab of its own, with the guide hidden, and "Back to the guide" returns to the same line. Never expand a detour inline. In print, detours follow the guide as an appendix.
- **Fit.** Lines under 78 columns with tabs at 4, gofmt and vet clean. The markup and the tab behaviour are in [AUTHORING.md](AUTHORING.md#go-detours).

## Hover panels: concepts on demand

Every concept a step relies on is a dotted word. Hovering one opens a panel that explains it. Holding still locks the panel, so the reader can move into it and hover the concepts inside it, as deep as they like, as in Paradox strategy games. The main text stays short for the reader who already knows the idea, and the one who does not is never stuck.

- **What to mark.** Each concept the first time a step uses it, and wherever it carries the argument. Never every occurrence: a paragraph of dotted words is unreadable. Go features get panels too, such as slice headers, closures and map order, each linking to its detour.
- **Why first.** Each entry in `glossary.js` opens with why the concept exists: the problem it solves, or what goes wrong without it. Then what it is and how Dendrite uses it, in a few sentences, with numbers from a cited rule, a test or a captured run.
- **Each panel stands alone.** The panels are shared by all four guides and can be opened from anywhere, so never lean on the surrounding page. Spell out an example in the panel itself: write "when A calls B and B echoes", not a name that only the page explains.
- **Nest them.** Mark the other concepts an entry relies on inside its body, so each panel leads to the next and every chain ends in plain words.
- **Link them.** `step` points to where a guide builds the concept, `spec` to the specification section, by its title and never by a code, and `go` to the detour that refreshes the Go feature. A concept mentioned before its step may get an entry early. Add its `step` link when that step is written.
- **Checks.** `check-figures.mjs` and `guidegen check` enforce every field and link. The markup and fields are in [AUTHORING.md](AUTHORING.md#concepts).

## Accuracy

The specification and design serve the learning: they are references that help the reader understand, not something the guide must mirror. Follow their rules where the code depends on them, simplify and label where a step does not need them, and never copy their labels. Reader-facing text, meaning the pages, the glossary, lab text and test messages, never uses the design's codes, such as M1 to M5, E1 to E7 or D04. Say what each one is: "this guide" or "the native path", "the third guide, *The application path*", "the first message", "the decision to run one loop". The codes may appear in these authoring notes and in link targets.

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
