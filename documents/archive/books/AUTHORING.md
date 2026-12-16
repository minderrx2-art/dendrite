# Writing a Dendrite book or blog post

Read [the teaching brief](CLAUDE.md) for the learning path, audience and project experiments. This guide covers the HTML, Go examples, exercises, figures and verification tools. Use the same framework for a standalone post and for lessons in a book.

**A whole book or standalone blog post may be at most 40 A4 pages.** There is no minimum length or word count. Use [the first concurrency lesson](one-goroutine/01-what-runs-when/index.html) as a technical example. Choose the amount of explanation and number of figures the reader needs. [Check the complete publication](#check-the-complete-publication) before handing it over.

## Layout

```
documents/
├── go.mod                        one module for every book: dendrite.local/documents, Go 1.26, stdlib only
├── design/                       the design handbook: the rules each book teaches
├── spec/dendrite.html            the project specification
└── books/
    ├── CLAUDE.md                 the teaching brief
    ├── AUTHORING.md              this file
    ├── index.html                the library: every book in reading order
    ├── assets/book.css           shared styles
    ├── assets/book.js            shared runtime: page chrome, listings, runs, figures, charts
    ├── tools/bookgen/            Go: build generated files, check everything
    ├── tools/check-figures.mjs   Node: run every figure with every setting
    ├── simulation-engine/        book 1, self-contained (it does not use this framework)
    │   ├── index.html            the whole book on one page
    │   └── examples/             its companion Go programs
    └── <book>/
        ├── index.html            the cover: who it is for, what you build, contents, glossary, reading
        ├── cover.js              the cover's drawings (optional)
        ├── manifest.js           generated: lessons, headings, search text
        └── NN-slug/              one lesson
            ├── index.html        the page
            ├── main.go           the complete program (package main)
            ├── main_test.go      its tests
            ├── figures.js        the page's plates, labs and drawings
            ├── generated.js      generated: sources, declaration ranges, captured runs and records
            └── exercise/
                ├── main.go       main.go with TODO(you) gaps for the reader
                └── exercise_test.go   checks that name the likely mistake
```

Lesson folders are named `NN-slug`, for example `04-one-owner`. A lesson may have more Go files than `main.go`. Each non-test file in `exercise/` must have a file of the same name in the lesson folder.

## The reader

The reader writes code and can read Go (functions, structs, slices, maps, methods, errors). They have not studied operating systems, networks or concurrency. They are reading to understand, not to pass an exam, and they will run every program.

So:

- Explain from first principles, in the order the reader needs it. Name the problem before the solution.
- Define every term the first time you use it, in **bold**, in the same words as the book's glossary. After that, use it plainly. Never use a term before it is defined.
- Prefer one concrete example with real numbers to a general statement. "Ten goroutines each add 1,000, and the counter ends at 9,412" beats "updates can be lost".
- Every claim about Go must be true for Go 1.26. Check it with `go doc` or show it with the lesson's program. If a behaviour depends on the platform or the version, say so.
- Show what goes wrong, not only what works. A program mode that demonstrates the bug is worth more than a paragraph about it.

## Voice

Match book 1 and lesson 01.

- Second person and present tense: "You start a goroutine. It waits in a queue."
- Prefer short sentences and one idea per paragraph.
- British spelling in prose: behaviour, colour, analyse, utilisation, realise. Go identifiers and quotations stay as they are.
- No em dashes. Use a comma, colon, full stop or parentheses instead. Use an en dash only for ranges: 01–03, 2–5 ms.
- Numbers: thousands separators (10,000), a space before units (10 ms, 2 KB, 64 MiB), × for speeds and multiples (2×).
- No filler: never "simply", "just", "obviously", "of course", "easy", "basically", "note that", "it's worth noting".
- Code identifiers in `<code>`. Write channel arrows and comparisons as HTML entities in the page source: `&lt;-ch`, `a &amp;&amp; b`.
- h1 is a question. h2s are short phrases or questions in sentence case.
- When you quote Go's documentation, the Go specification or Dendrite's specification, quote it exactly and link to it.

## Anatomy of a lesson page

Copy `one-goroutine/01-what-runs-when/index.html` and keep its skeleton:

```html
<body data-page="lesson" data-lesson="04-one-owner">
<a href="#lesson" class="skip">Skip to the lesson</a>
<main id="top"><article>
<section class="chapter" id="lesson" data-title="One owner" data-summary="One sentence for the contents page.">
<small>Lesson 04 &nbsp; / &nbsp; One owner</small>
<h1>Who may change the world?</h1>
<p>Opening: where the last lesson left the reader, and the problem this lesson solves, told through Dendrite.</p>
… h2 sections …
<div class="callout"><small>In Dendrite</small> … </div>
<div class="exercise"><small>Your turn</small><h2 id="your-turn">…</h2> … </div>
<h2 id="mistakes">Mistakes almost everyone makes once</h2>   (when there are some)
<div class="recap"><small>Recap</small><ul> … </ul></div>
<div class="turn" data-auto></div>
</section>
</article></main>
<script src="../../assets/book.js"></script>
<script src="../manifest.js"></script>
<script src="generated.js"></script>
<script src="figures.js"></script>
</body>
```

The page has no `<aside>` or `<header>`: `book.js` builds the sidebar, the header bar, search, the previous and next links, and the contents of the cover from `manifest.js`.

Open with a problem the reader will encounter in Dendrite. Give each `h2` an `id` for the contents and search tools. Link the implementation decision to the relevant specification section.

Use listings from the Go source by declaration name and show real captured runs. Pair a diagram with an experiment that changes a meaningful input. Let the reader predict the effect, then explain the result. Use interactive plates, labs, charts, checkpoints and mistake tables where they clarify the mechanism.

Each lesson folder needs a checked exercise. A chapter within that lesson can be as short as the explanation needs. Close with what the reader can now build or test. Avoid repeating the same material in a recap.

## Markup reference

**Listings.** `book.js` fills these from `generated.js`, so they always match the file.

```html
<pre class="listing" data-decl="fanOut"></pre>                     <!-- one declaration, with its doc comment -->
<pre class="listing" data-decl="parkedCost,inUse"></pre>           <!-- several, joined by // … -->
<pre class="listing" data-decl="(*Owner).loop"></pre>              <!-- a method: (*T).m, T.m or (T).m -->
<pre class="listing" data-src="exercise/main.go" data-decl="fanOut"></pre>
<pre class="listing" data-lines="12-30"></pre>                     <!-- avoid: line numbers drift -->
<pre class="listing" data-full data-summary="Read the whole program"></pre>   <!-- collapsible full file -->
<pre class="listing" data-label="The same loop before Go 1.25">for i := range n {
	wg.Add(1)
}</pre>                                                            <!-- an inline sketch, not from a file -->
```

Give a listing an `id` when a plate links to it (`listing: 'listing-fanout'` in the figure).

**Runs.** Captured by `bookgen build` and shown as a terminal.

```html
<pre class="run" data-run=""></pre>                        <!-- go run . -->
<pre class="run" data-run="-mode racy -n 1000"></pre>      <!-- go run . -mode racy -n 1000 -->
<pre class="run" data-run="-mode memory" data-volatile></pre>
<pre class="run" data-cmd="go test -run TestLostUpdate -v ."></pre>
<pre class="run" data-cmd="go run -race . -mode racy" data-volatile></pre>
```

- `data-run` runs the lesson's built program with those arguments. A non-zero exit appears as "exit status N".
- `data-cmd` runs a `go` command in the lesson folder. It must start with `go`.
- Mark a run `data-volatile` when its output changes between runs: timings, memory, addresses, goroutine IDs, scheduling order. The page then says "Captured when this page was built … yours will differ". Every run without `data-volatile` must print the same bytes every time.
- Output is sanitised: the lesson path, your home folder and temporary build folders are removed. Never print other personal details.
- Each run has a five-minute limit, but keep every run under three seconds. A run must never wait for input, a signal from outside or the network.

**Charts and diagrams.**

```html
<figure class="chartbox" data-draw="memory" data-alt="What the chart shows, in one sentence."
        data-record="-mode memory -n 1000 -json; -mode memory -n 10000 -json">
  <figcaption><b>The finding, as a sentence.</b> How the numbers were made.</figcaption>
</figure>
```

`data-draw` names a `Book.draw` in `figures.js`. `data-record` lists program runs, separated by `;`, whose JSON output `Book.record(args)` returns. A recorded run must exit 0 and print one JSON value, or one JSON value per line (returned as an array). Mark the figure `data-volatile` if the numbers are measurements.

**Plates and labs.**

```html
<div class="lab" data-figure="fanout"></div>
```

**Checkpoints, callouts, exercise and recap.**

```html
<details class="checkpoint"><summary><small>Predict the result</small>The question?</summary><div>The answer, with the reason.</div></details>

<div class="callout"><small>In Dendrite</small><p>… <a href="../../../../spec/dendrite.html#architecture">architecture</a> …</p></div>

<div class="exercise"><small>Your turn</small>
<h2 id="your-turn">Write <code>fanOut</code> yourself</h2>
<p>What to do, and how you will know it works.</p>
<pre class="listing" data-src="exercise/main.go" data-decl="fanOut"></pre>
<pre class="commands">cd books/one-goroutine/01-what-runs-when/exercise
go test
go test -race</pre>
<details><summary>Hint 1 · the shape</summary><p>…</p></details>
<details><summary>Hint 2 · when the test says …</summary><p>…</p></details>
</div>

<div class="recap"><small>Recap</small><ul><li>…</li></ul></div>
```

From a lesson folder, link to the specification with `../../../../spec/dendrite.html#kernel-world`, book 1 with `../../simulation-engine/index.html#lab-cpu` or another lesson with `../01-what-runs-when/index.html`. From a cover, drop one `../`. Use existing destinations and check the anchors. Plain tables use `<div class="scroll table" tabindex="0"><table>…</table></div>`.

## The program

- `main.go` is `package main`, uses only the standard library, and runs with `go run .`.
- Start the file with a comment that names the lesson and lists the commands to try.
- Use flags such as `-mode`, `-n` and `-json` when the experiment needs them. The default run should tell the main story and finish quickly with deterministic output.
- Each concept the page explains should be a declaration the page can list by name: a small function, a type, a method. Doc comments are part of the listing, so write them for the reader.
- Comments explain why, briefly. The page carries the long explanation.
- Modes that demonstrate a bug (a data race, a deadlock, a leak) must still terminate, and must not hang `bookgen build`. Guard deadlock demonstrations with a timeout, or let the Go runtime detect them ("all goroutines are asleep") and show that output with `data-cmd`.
- Measurements print text by default and JSON with `-json` for charts.
- Use Go 1.26 freely and say when something is recent: `sync.WaitGroup.Go` (1.25), `testing/synctest` (1.25), per-iteration loop variables (1.22), `for range n` (1.22), `min` and `max` (1.21), timers that need no draining (1.23), `t.Context()` (1.24).
- It must build and run on macOS and Linux. Signals: use `os.Interrupt` and `syscall.SIGTERM`.
- `gofmt` clean, `go vet` clean, and `go test -race` passes for `main_test.go`.

## The exercise

Choose a meaningful implementation decision for the reader to make. Remove the relevant function bodies from the exercise copy of the program. Keep the reference solution in the lesson folder and point to it separately after the task and hints.

- A gap is a whole function body. Its doc comment keeps the original text and adds a paragraph that starts with `TODO(you)`: roughly how many lines, then hints in bullet points. The body returns zero values (`return nil`, `return 0, nil`) so the file compiles.
- Everything else must be byte-for-byte identical to `main.go`, except the file's header comment and the import block. bookgen splices the reference bodies (and imports) back in to prove the exercise is solvable, and reports any other difference.
- `exercise_test.go` holds the checks. They must fail on the empty gaps and pass with the reference bodies. Write each failure message so it names the most likely mistake and how to fix it: "fanOut returned while 3 of 8 calls were still running. Call wg.Wait() before you return the results." Order the checks from the simplest to the subtlest.
- Put `//bookgen:race` in `exercise_test.go` when the checks should run with `-race` (for anything about shared memory).
- Tests that involve time should use `testing/synctest` so they run instantly and never flake. Never assert on wall-clock timing with tight margins.
- The page shows the gap with `data-src="exercise/main.go"`, gives commands and offers hints in `<details>` tied to likely test failures. Let the reader try the exercise before revealing the solution.

## Figures

Figures live in the lesson's `figures.js`, which runs after `book.js` and uses `Book.kit`:

```js
'use strict';
(function () {
const { tx, rect, line, svg, box, chip, arrow, frame, chart, table, num, C } = Book.kit;
Book.draw('memory', el => { … return { svg, table } });   // a static diagram or chart
Book.figure('fanout', { … });                                // a plate or a lab
})();
```

Keep every figure a pure function of its settings: no `Math.random()` without a seeded generator, no `Date.now()`. `check-figures.mjs` runs every combination of settings and fails on exceptions, empty frames, malformed SVG, or `NaN`, `undefined` and `Infinity` anywhere in the output.

### Plates and labs

```js
Book.figure('key', {
  title: 'Eight goroutines and one counter',   // shown in the figure's top bar
  kind: 'plate',                                 // 'plate' shows code per frame; 'lab' shows "Inspect state"
  fields: [['Processors', [2, 1, 3]], ['Work', ['Mixed', 'CPU only']]],  // selects; the first option is the default
  build(values) { return frames },               // values are the chosen options, in field order
  pace: 1800,                                    // ms per frame when playing (optional)
  unit: 'ms',                                    // suffix for frame.time in the step label (default ms)
  jumps: [['Show the lost update', frames => frames.findIndex(f => f.lost)]],  // optional buttons
  start: frames => 0,                            // the first frame to show (optional)
  listing: 'listing-fanout',                     // a plate's snippet links to this listing id
});
```

A frame is `frame(time, note, body, state, more)`:

- `time` is a number shown as "12 ms", or `null` for "Step n". `more.label` overrides it, for example `'tick 3'`.
- `note` is one or two sentences saying what just happened and why. It is read aloud by screen readers, so it must make sense without the picture.
- `body` is an SVG string from `svg(…)`.
- `state` is an object shown under "Inspect state" (labs). Keep values short strings.
- `more.snippet` (plates) picks the code to show: `{ decl: 'fanOut', find: 'wg.Wait()', span: 1 }` shows `span` lines starting at the first line of `fanOut` that contains `find`. `{ decl: 'fanOut' }` shows the whole declaration. Add `file: 'other.go'` for another file.
- `more.extra` is a line of text under the snippet. `more.table` is an HTML table for this frame's table view.

A plate walks through a piece of code step by step. Keep the sequence short enough to follow. A lab lets the reader change a setting and see the consequence.

### The kit

| Helper | What it draws |
|---|---|
| `svg(body, h, w = 820)` | the outer SVG. Every figure is 820 units wide; choose the height |
| `tx(x, y, text, colour = C.white, size = 15, anchor = 'start', weight = '')` | text, escaped |
| `rect(x, y, w, h, fill, rx = 6)`, `dot(x, y, r, colour)` | shapes |
| `line(x1, y1, x2, y2, colour, width = 2, dash = '')` | a line |
| `arrow(x1, y1, x2, y2, { color, width, dash, head, label, labelColor, size, dx, dy })` | a line with a head at the end and an optional label above its middle |
| `box(x, y, w, h, 'Title\nsubtitle', { fill, stroke, dash, color, sub, size, weight, rx })` | a labelled box; a second line is smaller and grey |
| `chip(x, y, label, colour = C.ice, w)`, `chipWidth(label)` | a 26-unit-high pill for a goroutine, job or message |
| `block(x, y, w, label, colour, h = 40)`, `stats([[label, value, colour]], y)` | book 1's coloured blocks and big-number row |
| `lanes(names, spans, at, end, extra, unit)` | timelines, one row per name; spans are `[row, from, to, label, colour]`, `at` is the cursor |
| `seq({ actors, steps: [{ from, to, label, reply, note }], active, progressive })` | a sequence diagram |
| `tree({ nodes: [{ id, label, parent, fill, stroke }] })` | a tree, for example of contexts |
| `anim(x, y, u, v)`, `motion(x, y, u, v)` | a dot or envelope that moves when the frame appears (still under reduced motion) |
| `chart.line`, `chart.bars`, `chart.hist`, `chart.heat` | charts; each returns `{ svg, table }` |
| `table(headers, rows)`, `num(n, digits)`, `fmt(n)`, `cdf(samples)`, `esc(s)` | helpers |

Chart options (see the comments in `book.js` for every field):

```js
chart.line({ x: { label, min, max, fmt }, y: { label, unit, min, max }, series: [{ name, points: [[x, y]], step, area, markers, label }],
             refs: [{ y: 100, label: 'capacity 100' }], cursor: { x, label }, tipFmt: (series, point) => [value, label] })
chart.bars({ categories: ['1', '2'], series: [{ name, values }], y: { label, unit }, x: { label }, valueFmt, refs })
chart.hist({ bins: [{ lo, hi, count }], x: { label, unit }, y: { label }, marks: [{ x, label }] })
chart.heat({ rows, cols, value: (r, c) => v, max, fmt, rowLabel, colLabel })
```

A `Book.draw` that returns `{ svg, table }` gets a "Table view" under the figure. Give every chart one.

### Colour and layout

Figures always sit on a dark surface (`#102239`), in light and dark mode alike.

- Diagrams use `C`, with fixed meanings across every book. **Orange** is the thing acting now: the running goroutine, the current step. **Ice blue** is ready or waiting its turn. **Violet** is blocked on something: a channel, a lock, a timer. **Mint** is done or delivered. **Red** is lost, failed or wrong. `C.panel` fills boxes and `C.hot` fills the highlighted box.
- Text uses `C.white` for primary text and `C.gray` for secondary text, never a series or status colour. Dark text (`C.ink`) goes on chips.
- Charts colour series with `SERIES` in order, from the first. They follow the dataviz rules built into the helpers: 2-unit lines, bars at most 24 wide with rounded tops, a hairline grid, a legend for two or more series, a direct label on line ends that do not collide, a hover and focus readout on every mark, and a table view.
- `STATUS` (good, warning, serious, critical) only means status, and always comes with a word.
- Text is at least 12 units, normally 13–15. Labels must not overlap anything at any frame of any setting: check the extremes.
- Keep plates under about 420 units high so the code stays on screen beside them.

## Build, check, look

From `documents/`, substitute the lesson you are editing for the example below.

```
lesson=one-goroutine/01-what-runs-when
go run ./books/tools/bookgen build "$lesson"   # generated.js and the book's manifest.js
go run ./books/tools/bookgen check "$lesson"   # structure, listings, figures, exercise, links
node books/tools/check-figures.mjs "$lesson"   # every figure, every setting
go test -race "./books/$lesson/"               # the lesson's own tests
gofmt -l "books/$lesson" && go vet "./books/$lesson/..."
```

Rebuild after changes to Go sources, captured runs or page content. `check` detects stale Go sources. Verify links in the cover and library as well. Leave planned destinations as plain text until they exist.

From the same directory, run `python3 -m http.server 8000 --bind 127.0.0.1` and read the lesson in a browser. Step through the figures and check the extreme settings. Check the console, dark mode, a 400-pixel-wide window and print preview.

## Check the complete publication

1. Open the finished HTML in a browser. Wait for the listings, captured output and diagrams to render. Expand instructional details, including hints, answers, full listings and worked solutions. Make sure a printed diagram and its caption convey the result without playback.
2. Print to PDF on A4 portrait paper at 100% scale with default margins and browser headers and footers off. Include the cover, contents, all lessons, diagrams, code, exercises, solutions, glossary and any other published material. Count what is printed, including code presented in the publication. Companion source files on disk do not add pages of their own.
3. For a multi-file book, print each part once in reading order and sum the PDF page counts. Check for clipped code, illegible diagrams and missing explanations. Record the total in the handover. If print verification was unavailable, say so. A word count cannot verify the limit.
4. If the total exceeds **35 pages**, remove repetition and tangents first. If the remaining material needs more room, split it into independently useful publications with their own learning outcomes. Keep the type readable and retain the exercises and explanations.

## Before you call a lesson done

- [ ] The h1 is a question, and the opening paragraph says why it matters in Dendrite.
- [ ] Every term is in bold where it is defined and matches the glossary on the book's cover.
- [ ] Every listing comes from the code by declaration name. No pasted copies of code that exists in `main.go`.
- [ ] Every run without `data-volatile` is deterministic. `bookgen build` twice gives the same `generated.js`, measurements aside.
- [ ] The default `go run .` finishes in under a second, and no run can hang.
- [ ] Diagrams explain the mechanism, figures have titles and captions, and charts have table views.
- [ ] The reader can change an input and explain the observed result.
- [ ] The "In Dendrite" callout links to the right part of `dendrite.html`.
- [ ] The exercise fails as given, passes with the reference, and every failure message names a likely mistake.
- [ ] `bookgen check`, `check-figures.mjs`, `go vet`, `gofmt` and `go test -race` are all clean.
- [ ] The reader can identify what they can now implement or test in Dendrite.
- [ ] The complete book or standalone post passes the print check.
