# Writing a Dendrite build guide

A guide is one long HTML page that builds one milestone of Dendrite, step by step, in the reader's own repository. [CLAUDE.md](CLAUDE.md) says what to teach. This file says how a guide is put together and checked.

## Layout

```
documents/
├── go.mod                       the documents module: dendrite.local/documents, stdlib only
├── spec/dendrite.html           the project specification
├── design/                      the design handbook
├── archive/books/               the earlier topic books, frozen
└── guides/
    ├── CLAUDE.md                the teaching brief
    ├── AUTHORING.md             this file
    ├── index.html               the guides, in milestone order
    ├── assets/guide.css         shared styles
    ├── assets/guide.js          shared runtime: sidebar, listings, captured runs, figures, step ticks
    ├── tools/guidegen/          Go: build generated.js, assemble and check every step
    ├── tools/check-figures.mjs  Node: run every figure with every setting, check the glossary
    ├── glossary.js              every concept, shared by the guides: hover panels and "Words used"
    └── m1-native-path/
        ├── index.html           the guide
        ├── figures.js           its drawings, plates and labs
        ├── diagrams.css         responsive layouts and print styles for its diagrams
        ├── generated.js         built by guidegen: never edit
        ├── _detours/            the Go detours' programs: a module of their own (module detours)
        │   ├── go.mod
        │   └── slices/main.go …  one folder per detour, each a program or a package with tests
        └── _steps/
            ├── 01-virtual-time/  the files step 01 adds, at their paths in the reader's repository
            │   ├── go.mod
            │   └── internal/model/time.go …
            ├── 02-same-instant/
            │   ├── internal/engine/queue.go        the reference
            │   ├── internal/engine/queue_test.go
            │   └── _gaps/internal/engine/queue.go  the same file with the reader's gap
            ├── 03-time-passes/
            └── …                 one folder per step, in order: 04-work-waits/, 05-distance/ …
```

`_steps` starts with an underscore so the documents module's Go tooling ignores it; the reference has its own `go.mod` (`module dendrite`) in step 01. `_drafts/` holds code and prose waiting for a later step; nothing checks it. `_detours/` is a separate module, never part of the reader's repository: guidegen publishes its files, runs its commands and checks it like a step.

## Steps are overlays

The reference repository after step N is steps 01 to N copied over each other in order. A step folder holds only the files that step adds or changes, each at its path in the reader's repository.

A step that adds a module dependency, as the native path's step 08 adds `go.yaml.in/yaml/v3`, puts its new `go.mod` and `go.sum` in its folder and tells the reader to run the same `go get` with an exact version. Ask the user before the download. Fetch it once into the module cache; after that every check runs offline as usual. Prefer the standard library: add a module only where writing its job would teach nothing the guide is about.

- **Adding** a file: put it in the step folder.
- **Changing** a file from an earlier step: put the whole new version in the step folder. The page shows only what changed, normally the changed declarations by `data-decl`, and says "replace `X` in `path` with:".
- **Removing** a file is not supported. Design the steps so it is never needed.

Every step must stand on its own: after step N the reader's tree is gofmt-clean, passes `go vet ./...` and passes `go test -race ./...`. `guidegen check` proves it for every step.

## One module per part

A guide is built in **parts**, and each part builds one Go package, a module of Dendrite, from nothing to finished, with its own tests. A part may take several steps, but they are consecutive.

- **Later parts import a finished module and never edit it.** A step after a module's part may not contain any file under that module's folder. Design each module's API so later parts need nothing more from it: the M1 engine records `Stats` and offers a `Trace` hook from the start because step 12 and the reports need them.
- **Within a part, prefer adding files to changing them.** Step 03 adds `engine.go` and leaves step 02's `queue.go` untouched, so step 02's types must already be final.
- **Each module is tested on its own**, against the finished modules below it, never against a stub of a module above it.
- **Order the parts by imports**, so each module imports only modules from earlier parts. The `where` drawing in `figures.js` lists each module with the steps that build it and the arrows between them.
- **The last parts add only evidence**: example projects and tests, no module changes.

If the specification's proposed package boundaries differ from the guide's modules, say so on the page with the reason, as M1's "a different cut" callout does.

## Gaps: the reader's part

A gap is a function whose body the reader writes. Put the file with the gap at `_steps/NN-slug/_gaps/<path>`, beside the reference at `_steps/NN-slug/<path>`.

- The gap file is the reference with the gap functions' bodies replaced by a placeholder (`return false`, `return nil`, or nothing) and a `TODO(you):` paragraph added to each gap's doc comment. Nothing else may differ. The import block may differ if the placeholder needs fewer imports.
- The step's tests must fail with the gap file in place and pass with the reference. Write each failure message to name the rule that was broken, so the message works as a hint.
- Give at most one gap per step, and only for a central decision: ordering, admission, reservation, settlement. Never make boilerplate a gap.
- Mutation-test each gap: write the two or three likely wrong answers and check that each fails with a message that points at its mistake. The hints on the page must name the test that really catches each mistake.

## Anatomy of the page

```html
<body data-page="guide" data-guide="m1-native-path" data-guide-title="M1 · The native path" data-guide-short="M1 · The native path">
<main><article>
<div class="coverBook">…</div>                                         <!-- title, lede, two links -->
<section id="start" class="chapter" data-title="Start here">…</section>
<section id="step-01" class="chapter step" data-step="01-virtual-time" data-part="Part 1 · model" data-title="Virtual time">
  <span class="stepno">Part 1 · model · Step 01</span>
  <h2 id="step-01-q">How can a read take 5 ms without sleeping?</h2>   <!-- a question -->
  <figure class="chartbox where" data-draw="where" data-upto="01"></figure>
  …
</section>
<section id="glossary" class="chapter" data-title="Words used in this guide">
  <h2 id="glossary-h">Words used in this guide</h2><p>…</p><div class="glossary" data-glossary></div>
</section>
</article></main>
<script src="../assets/guide.js"></script><script src="../glossary.js"></script><script src="generated.js"></script><script src="figures.js"></script>
```

- Every `<section data-step>` names a folder under `_steps`, and every step folder has exactly one section. `data-part` names the part, and so the module, the step belongs to; the sidebar groups steps under it. `guide.js` adds the "Step NN works in my repository" box at the end of each step.
- Every `<h2>` and `<h3>` has an id, so search results and links can land on it.
- The page ends with the glossary section, which `guide.js` fills, and loads `../glossary.js` after `guide.js`. `guidegen check` requires both.

### Why before how

Every step opens with why, before any code. Answer four things, in the reader's terms:

1. **The problem**, in Dendrite's terms: what a run would get wrong without this piece.
2. **What goes wrong without it**, with a concrete example or, better, a measurement the reader can repeat (step 01's sleep benchmark).
3. **The alternatives** and their trade-offs. Where several compete, compare them in a "This, not that" table: `<table class="versus">` with the chosen row as `<tr class="chosen">` marked ✓.
4. **Why Dendrite chooses this one**, and what it costs.

Write each why as an `<h3>` that asks it ("Why a heap?"), then the how `<h3>`s that build it. A decision inside the code that a reader could reasonably make differently gets its why next to the listing.

### Step order

A step follows this order. Leave out a part only when it has nothing to say.

1. **Where we are:** the module map with this step's module in orange.
2. **The question**, then a short paragraph placing it in the module being built.
3. **Why:** one or more "Why …?" sections, as above.
4. **An experiment** where it helps: a lab or plate, a prediction in a `checkpoint`.
5. **On the side:** the concept from first principles, in a `side` box.
6. **The code**, in the order the reader types it: `mkdir`, then each file, with the decisions explained after each listing.
7. **★ Your turn** for a gap: the gap listing, the tests, the failing run, hints, the solution.
8. **Check it:** captured `go test` and `dendrite` output.
9. **In the specification:** a callout linking the sections this step implements, with any simplification labelled.
10. At the end of a part, a `recap` box listing the finished module's API, and a `runnote` saying no later step changes it.

## Markup reference

### Listings

```html
<pre class="listing" data-src="02-same-instant/internal/engine/queue.go"></pre>                   <!-- the whole file -->
<pre class="listing" data-src="02-same-instant/internal/engine/queue.go" data-decl="less"></pre>  <!-- one declaration -->
<pre class="listing" data-src="…/queue.go" data-decl="queue.Len,(*queue).Pop"></pre>               <!-- several, joined by // … -->
<pre class="listing" data-src="02-same-instant/_gaps/internal/engine/queue.go"></pre>             <!-- the file with the gap -->
<pre class="listing" data-src="…/queue_test.go" data-full data-summary="Show the tests"></pre>    <!-- collapsed -->
```

`data-src` is the key under `_steps`: the step folder, then the path. The label shows the reader's path without the step folder, and marks gap files "with your gap". `.yaml`, `.json` and `go.mod` files are shown unhighlighted. Use `data-full` for long files the reader can paste rather than study, such as tests.

### Commands and captured output

```html
<pre class="commands">mkdir -p internal/engine</pre>               <!-- shown, never run -->
<pre class="run" data-cmd="go test ./..."></pre>                     <!-- run in the tree after this step -->
<pre class="run" data-cmd="go test ./internal/engine" data-gaps></pre>  <!-- …with this step's gap files in place -->
<pre class="run" data-cmd="go run ./cmd/dendrite test examples/pair --json"></pre>
<pre class="run" data-cmd="go test -bench . ./internal/engine" data-volatile></pre>
```

- `data-cmd` must start with `go`. It runs in the tree assembled through the enclosing step, offline (`GOPROXY=off`, `-mod=readonly`) and uncached (`-count=1`).
- Captured output drops test timings, temporary paths and the home directory. `go run` prints `exit status N` itself for a non-zero exit.
- Mark output that depends on the machine with `data-volatile`; the page adds a note.
- `data-record="go run ./cmd/… -json"` on a figure captures JSON for `Book.record(cmd)`. Its command must exit 0 and be unique on the page.

### Concepts

```html
<a data-term="heap">binary heap</a>            <!-- any concept with an entry in ../glossary.js -->
<a data-term="internal-package"><code>internal/</code></a>
```

A marked concept is a dotted link. Hovering it opens a panel with the entry; holding still for 0.9 s locks the panel, so the reader can move into it and hover the concepts inside, as deep as they like. Clicking locks at once, the keyboard works (Tab, Enter or Space, Escape), and print shows the glossary section instead. `guide.js` adds the `href` (`#term-heap`), so the link also works without scripts.

- Mark a concept the first time each step uses it, and wherever it carries the argument. Never mark every occurrence: a paragraph of dotted words is unreadable.
- Never put a term inside a `<summary>`: clicking it would toggle the `<details>`.
- Entries live in `guides/glossary.js`, shared by all four guides:

```js
T('heap', {
  title: 'Binary heap',
  why: `The problem it solves, or what goes wrong without it. One or two sentences.`,
  body: `What it is and how Dendrite uses it. May mark other terms: <a data-term="big-o">O(log n)</a>.`,
  step: 'm1-native-path#step-02',            // optional: where a guide builds it
  spec: ['kernel-scale-0', 'Data structures'], // optional: [anchor, label] in the specification
  go: 'm1-native-path#detour-interfaces'      // optional: the Go detour that refreshes it
});
```

- Write every entry why-first, in a few sentences. Numbers follow the same rule as the page: a cited rule, a test or a captured run.
- Add an entry when a step first needs it, and update `step` links when steps move. `check-figures.mjs` fails on a missing title, why or body, malformed HTML, an unknown nested term, a spec anchor, step section or Go detour that does not exist, or a duplicate id. `guidegen check` fails on a page that marks a term with no entry.

### Boxes

```html
<div class="side"><small>On the side · a binary heap</small><p>…</p></div>
<div class="callout"><small>In the specification</small><p>…</p></div>
<details class="checkpoint"><summary>Predict: …?</summary><div><p>…</p></div></details>
<div class="exercise" id="step-03-turn"><small>★ Your turn</small><h3 id="…">Write <code>less</code></h3>
  … <details><summary>Hint 1 · the shape</summary>…</details> …
  <details><summary>Solution, and why it works</summary>…</details>
</div>
```

The solution explains why it works and when a different approach would be better.

### Go detours

The reader knows basic Go but may not have written any for months. A Go detour refreshes one Go feature at the point where the guide first leans on it, with a small program and its real output. It is a side road, not part of the step: on screen the step shows a one-line card, and the detour opens in a tab of its own. A reader who knows the feature skips it at the cost of one line.

```html
<details class="detour" id="detour-slices"><summary><small>Go detour</small><b>Slices are views of arrays</b><span>header · len and cap · append</span></summary>
<div class="detour-body">
<p>Why this matters here, in a sentence or two.</p>
<pre class="listing" data-src="detours/slices/main.go"></pre>
<pre class="run" data-detour data-cmd="go run ./slices"></pre>
<ul><li>What the output shows, one point per bullet, each tied back to the step's code.</li></ul>
</div>
</details>
```

- One Go feature per detour, placed just before or after the paragraph that first needs it. The `<span>` lists the keywords it covers, so a reader can tell at a glance whether they need it.
- The program lives in `_detours/<name>/`, inside the guide's detours module. Its `data-src` starts with `detours/`; its run carries `data-detour` and executes in that module, not in a step's tree. Keep lines under 78 columns with tabs at 4, so the code fits a laptop screen and a printed page without wrapping.
- Mirror the step's real code: the same names, the same pattern, cut down. Point at where the step uses it ("as the queue's `Push` does"). Never claim behaviour the run does not show; quote compiler errors only after producing them.
- Every detour needs an `id="detour-…"`. `guide.js` lists them all where the page has `<ul class="detourlist" data-detour-list></ul>`, search results inside one open it, and a glossary entry's `go:` field links its panel to one.
- Write the markup above; `guide.js` (`setupDetours`) does the rest at load. It replaces each `<details>` with a card (`id="at-detour-…"`) and moves the detour into a page of its own that takes over its id, so every link to `#detour-…` opens that page in a tab under the header and hides the guide. The detour page says which step uses it, linking back to the card, and ends with "Back to the guide" and "Close this detour". Each tab keeps its own scroll position, the open tabs survive a reload, and every switch is a history entry. Without JavaScript the `<details>` stays and opens in place.
- In print the guide comes first, whole, with each card reading "In the appendix, Go detours", and every detour follows once, in an appendix after "Words used in this guide".

## Figures

Figures live in the guide's `figures.js`, which runs after `guide.js` and uses `Book.kit`. The global keeps the name `Book` so figures from the archived books can be reused.

```js
'use strict';
(function () {
const { tx, rect, line, svg, box, chip, arrow, lanes, frame, chart, table, fmt, C } = Book.kit;
Book.draw('e1', el => { … return { svg, table } });   // a static diagram or chart; el is its <figure>
Book.figure('tie', { … });                             // a plate or a lab
})();
```

Keep every figure a pure function of its settings: no `Math.random()` without a seeded generator, no `Date.now()`. `check-figures.mjs` runs every combination of settings and fails on exceptions, empty frames, malformed SVG, or `NaN`, `undefined` and `Infinity` anywhere in the output. A lab that shows an algorithm should run the algorithm, as the tie lab runs a real binary heap, so what the reader sees is what the code does.

### Plates and labs

```js
Book.figure('key', {
  title: 'Who goes first at 20 ms?',         // shown in the figure's top bar
  kind: 'plate',                             // 'plate' shows code per frame; a lab (the default) shows "Inspect state"
  fields: [['Order by', ['time, phase, then sequence', 'time only']]],  // selects; the first option is the default
  build(values) { return frames },           // values are the chosen options, in field order
  pace: 1800,                                // ms per frame when playing (optional)
  start: frames => 0,                        // the first frame to show (optional)
  listing: 'listing-id',                     // a plate's snippet links to this listing id
});
```

A frame is `frame(time, note, body, state, more)`:

- `time` is a number shown as "12 ms", or `null` for "Step n". `more.label` overrides it.
- `note` is one or two sentences saying what just happened and why. Screen readers read it, so it must make sense without the picture.
- `body` is an SVG string from `svg(…)` or a responsive HTML diagram wrapped in `<div class="scene">`. Static drawings can return `{ html, table }` in place of `{ svg, table }`. Keep the markup balanced, including self-closing tags like `<br/>`.
- `state` appears under "Inspect state". Use `more.table` for a text alternative. Print shows the final frame with the current settings, then restores the reader's position.
- A button with `data-seek="2"` moves to frame 2, counting from zero. A button with `data-pick="r2"` pauses playback and shows the corresponding `items.r2.text` in the figure. Put `items` in the drawing result or the frame's `more`. Use the same keys across frames to follow a job. Keep the text specific to the current frame.
- In the figure definition, `presets` takes entries of the form `[name, fieldValues, showLastFrame]`. A `range` such as `{ field: 0, min: 2, initial: 10 }` turns one field into an integer slider. List the field options in ascending order, one per tick.
- `more.snippet` (plates) picks code: `{ file: '03-time-passes/internal/engine/engine.go', decl: 'Engine.Run', find: 'heap.Pop', span: 2 }`.

### The kit

| Helper | What it draws |
|---|---|
| `svg(body, h, w = 820)` | the outer SVG. Every figure is 820 units wide; choose the height |
| `tx(x, y, text, colour = C.white, size = 15, anchor = 'start', weight = '')` | text, escaped |
| `rect(x, y, w, h, fill, rx = 6)`, `dot(x, y, r, colour)`, `line(x1, y1, x2, y2, colour, width = 2, dash = '')` | shapes |
| `arrow(x1, y1, x2, y2, { color, width, dash, head, label, labelColor, size, dx, dy })` | a line with a head and an optional label |
| `box(x, y, w, h, 'Title\nsubtitle', { fill, stroke, dash, color, sub, size, weight, rx })` | a labelled box |
| `chip(x, y, label, colour = C.ice, w)` | a pill for a message or job |
| `lanes(names, spans, at, end, extra, unit)` | timelines, one row per name; spans are `[row, from, to, label, colour]` |
| `seq({ actors, steps: [{ from, to, label, reply, note }], active, progressive })` | a sequence diagram |
| `tree({ nodes: [{ id, label, parent, fill, stroke }] })` | a tree |
| `chart.line`, `chart.bars`, `chart.hist`, `chart.heat` | charts; each returns `{ svg, table }` (options are documented in `guide.js`) |
| `table(headers, rows)`, `num(n, digits)`, `fmt(n)`, `esc(s)` | helpers |

The `where` drawing in each guide's `figures.js` draws the package map; give it the packages each step touches.

### Colour

Figures sit on a dark surface in light and dark mode alike. **Orange** is the thing acting now or this step's package. **Ice blue** is ready or waiting. **Violet** is blocked. **Mint** is done, delivered or already built. **Red** is lost, failed or wrong. Text is `C.white` or `C.gray`; dark text (`C.ink`) goes on orange and on chips. Charts colour series with `SERIES` in order and always provide a table view.

## Voice

- British spelling. No em dashes. A space between a number and its unit (4 ms, 1,000 B), thousands separators (5,000).
- Each step's `<h2>` is a question the reader would ask while building Dendrite.
- Bold a term where it is defined, once.
- Short sentences. No filler: "simply", "just", "basically", "of course".
- Say what the specification requires, what this guide simplifies, what is a prediction and what was measured. Keep them distinct.

## Build, check, look

From `documents/`:

```
go run ./guides/tools/guidegen build m1          # regenerate generated.js (runs every data-cmd)
go run ./guides/tools/guidegen check m1          # every step: gofmt, vet, test -race; gaps; listings; links; _detours
node guides/tools/check-figures.mjs             # figures, native path examples and glossary
go run ./guides/tools/guidegen assemble m1 -through 03 -out /tmp/m1-03          # the reference after step 03
go run ./guides/tools/guidegen assemble m1 -through 03 -gaps -out /tmp/m1-03g   # the reader's starting point
```

Then look at the page through a local server (`python3 -m http.server 8000 --bind 127.0.0.1` from `documents/`):

- the browser console is clear of errors;
- a concept panel opens on hover, locks after the bar fills, opens a nested panel from inside, and closes when the pointer leaves;
- a Go detour opens in its own tab from its card, from the list at the start, from a search hit, from a concept panel's "Go detour" link and from `#detour-…` in the address; the Guide tab, "Back to the guide" and the browser's Back button return to the same line; closing the last tab hides the tab strip;
- typing in the search box while scrolled deep into the page leaves the page where it is;
- every listing and captured run renders, and every lab works at its extreme settings;
- dark mode, and a 400 px wide window with nothing overflowing;
- a step tick survives a reload;
- the sidebar's links to the guides, the specification and the archive work.

Print the page to count its pages and report the number. There is no page limit, but a step that prints far longer than its neighbours is a sign of padding.

## Before you call a step done

- [ ] `guidegen check` and `check-figures` pass, and `generated.js` is fresh.
- [ ] The step opens with why, and its module is finished by the end of its part, or will be in the next step of the same part.
- [ ] Every concept the step relies on is marked once and has a why-first glossary entry.
- [ ] Every Go feature the step uses that a reader returning to Go might have forgotten has a detour, or an earlier one it can rely on.
- [ ] Following only the page, a reader at the previous step's tree reaches this step's tree: every new file is listed, every changed declaration is shown, and every command is given.
- [ ] A gap's likely mistakes were mutation-tested, and the hints name the tests that really catch them.
- [ ] Every number in the prose matches a captured run, a test or a cited rule.
- [ ] The specification links land on the right sections, and every simplification is labelled.
