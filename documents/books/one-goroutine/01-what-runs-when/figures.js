// Figures for lesson 01 · What is running when you write go f()?
'use strict';
(function () {
const { tx, rect, line, svg, box, chip, chipWidth, arrow, frame, num, chart, table, C } = Book.kit;

// ---------------------------------------------------------------- G, M and P
Book.draw('gmp', () => {
  let g = '';
  // Goroutines that are ready to run, and goroutines that are waiting.
  g += rect(20, 22, 250, 76, C.panel, 10) + tx(36, 46, 'Global run queue', C.white, 14) + chip(36, 58, 'G7') + chip(84, 58, 'G8');
  g += rect(550, 22, 250, 76, C.panel, 10) + tx(566, 46, 'Waiting: sleep, channel, lock', C.white, 14) + chip(566, 58, 'G5', C.violet) + chip(614, 58, 'G6', C.violet);
  g += arrow(544, 76, 276, 76, { color: C.gray, dash: '5 4', label: 'woken goroutines rejoin a queue', labelColor: C.gray, size: 13, dy: -4 });
  // Two processors, each with a running goroutine and a local queue.
  const P = (x, name, running, queue, note) => {
    let s = rect(x, 128, 290, 108, C.panel, 10) + tx(x + 16, 153, name, C.orange, 16, 'start', '700') + tx(x + 50, 153, 'processor', C.gray, 13);
    s += tx(x + 16, 184, 'running', C.gray, 13) + chip(x + 100, 166, running, C.orange);
    s += tx(x + 16, 220, 'local queue', C.gray, 13);
    if (queue.length) { let cx = x + 100; for (const q of queue) { s += chip(cx, 202, q); cx += chipWidth(q) + 6 } }
    else s += tx(x + 100, 220, note, C.gray, 13);
    return s;
  };
  g += P(60, 'P0', 'G1', ['G2', 'G3'], '');
  g += P(400, 'P1', 'G4', [], 'empty: will steal from P0');
  // Threads. An M needs a P to run Go code. M2 is stuck in the kernel.
  g += line(205, 236, 205, 268, C.gray, 2) + box(125, 268, 160, 40, 'M0 · OS thread', { fill: '#294766', size: 14 });
  g += line(545, 236, 545, 268, C.gray, 2) + box(465, 268, 160, 40, 'M1 · OS thread', { fill: '#294766', size: 14 });
  g += chip(712, 130, 'G9', C.violet) + line(737, 156, 737, 268, C.violet, 2) + box(652, 268, 166, 46, 'M2 · OS thread\nblocked reading a file', { fill: '#294766', size: 14 });
  // Cores.
  const core = (x, label, used) => rect(x, 336, 150, 30, used ? '#2c4f72' : '#1b3350', 6) + tx(x + 75, 356, label, used ? C.white : C.gray, 13, 'middle');
  g += core(60, 'CPU core 1', true) + core(230, 'CPU core 2', false) + core(400, 'CPU core 3', true) + core(570, 'CPU core 4', false);
  g += line(205, 308, 135, 336, C.gray, 1.5) + line(545, 308, 475, 336, C.gray, 1.5);
  const key = (x, letter, meaning) => tx(x, 398, letter, C.orange, 14, 'start', '700') + tx(x + 16, 398, meaning, C.gray, 13);
  g += key(20, 'G', 'goroutine: a function call with its own stack') + key(380, 'M', 'OS thread') + key(500, 'P', 'permit to run Go code');
  return svg(g, 410);
});

// ---------------------------------------------------------------- main returns early
function earlyBody(step, rare) {
  const main = ['running earlyExit', 'executing the go statement', rare ? 'waiting for a core' : 'printing', rare ? 'printing' : 'returned', 'returned'][step];
  const g2 = step < 1 ? 'does not exist yet' : rare ? ['', 'waiting in a run queue', 'printing on another core', 'finished', 'finished'][step] : ['', 'waiting in a run queue', 'still waiting', 'thrown away', ''][step];
  const out = rare ? [[], [], ['hello from a new goroutine'], ['hello from a new goroutine', 'main: returning'], ['hello from a new goroutine', 'main: returning']][step]
    : [[], [], ['main: returning'], ['main: returning'], ['main: returning']][step];
  const exited = rare ? step >= 4 : step >= 3;
  const hot = (s) => /printing|executing|running/.test(s);
  let g = box(20, 28, 330, 66, 'main goroutine\n' + main, { fill: hot(main) ? C.hot : C.panel, stroke: hot(main) ? C.orange : '', size: 15 });
  g += box(20, 122, 330, 66, 'G2 · go fmt.Println(…)\n' + g2, { fill: step < 1 || g2 === 'thrown away' ? '#18304b' : hot(g2) ? C.hot : C.panel, stroke: hot(g2) ? C.orange : g2 === 'thrown away' ? C.red : '', dash: g2 === 'thrown away' ? '5 4' : '', color: step < 1 ? C.gray : C.white, size: 15 });
  g += rect(400, 28, 400, 160, '#0b1626', 10) + tx(418, 52, 'terminal', C.gray, 13);
  out.forEach((l, i) => { g += tx(418, 84 + i * 26, l, C.mint, 15) });
  g += tx(400, 216, exited ? 'process exited · exit status 0' : 'process running', exited ? C.orange : C.gray, 15);
  return svg(g, 232);
}
Book.figure('early', {
  title: 'When main returns, everything stops', kind: 'plate', listing: 'listing-early',
  fields: [['Who gets a core first', ['main (the usual case)', 'the new goroutine (rare)']]],
  build([who]) {
    const rare = who.startsWith('the new');
    const notes = [
      ['main calls earlyExit. The program has exactly one goroutine.', { decl: 'earlyExit', find: 'func earlyExit', span: 2 }],
      ['The go statement creates G2 and puts it on a run queue. That is all go does. G2 has not run a single instruction.', { decl: 'earlyExit', find: 'go fmt.Println', span: 1 }],
      rare ? ['Another processor happens to be free and picks G2 up at once, so the greeting is printed first.', { decl: 'earlyExit', find: 'go fmt.Println', span: 1 }]
        : ['main carries straight on and prints. G2 is still waiting for its turn.', { decl: 'earlyExit', find: 'main: returning', span: 1 }],
      rare ? ['main prints and returns. Both lines appeared this time, but nothing in the program made that happen.', { decl: 'earlyExit', find: 'main: returning', span: 1 }]
        : ['earlyExit returns and so does main. Returning from main ends the process. G2 is thrown away without ever running.', { decl: 'main', find: 'case "early"', span: 2 }],
    ];
    if (rare) notes.push(['main returns and the process ends. With G2 already finished, nothing was lost.', { decl: 'main', find: 'case "early"', span: 2 }]);
    return notes.map(([note, snippet], i) => frame(null, note, earlyBody(i, rare), null, { snippet, extra: rare ? 'A race: which goroutine runs first is up to the scheduler.' : 'The usual outcome: one line of output.' }));
  }
});

// ---------------------------------------------------------------- a toy scheduler
function scripts(count, work) {
  const out = [];
  for (let i = 0; i < count; i++) {
    if (work === 'CPU only') out.push([['run', 2 + (i % 3)]]);
    else if (work === 'Mostly waiting') out.push([['run', 1], ['wait', 8 + (i % 3) * 2], ['run', 1]]);
    else out.push(i % 3 === 1 ? [['run', 1], ['wait', 3], ['run', 2]] : i % 3 === 2 ? [['run', 2], ['wait', 2], ['run', 1]] : [['run', 3 + (i % 2)]]);
  }
  return out;
}
function schedulerFrames(P, count, work) {
  const G = scripts(count, work).map((s, i) => ({ id: 'G' + (i + 1), seg: 0, left: s[0][1], script: s, slice: 0, until: 0 }));
  const procs = Array.from({ length: P }, (_, i) => ({ id: 'P' + i, cur: null, q: [] }));
  procs[0].q = G.slice();
  const global = [], waiting = [], done = [], frames = [];
  let t = 0, busy = 0;
  const names = list => list.map(g => g.id).join(' ') || 'none';
  const draw = () => {
    const rowH = 54, top = 66, H = top + P * rowH + 132;
    let s = tx(20, 30, 'tick ' + t, C.orange, 20, 'start', '700') + tx(140, 30, 'one tick = one slice of work · a goroutine may run 2 ticks before it is preempted', C.gray, 13);
    procs.forEach((p, i) => {
      const y = top + i * rowH;
      s += rect(20, y, 780, rowH - 10, C.panel, 8) + tx(36, y + 28, p.id + ' · M' + i, C.white, 15, 'start', '700');
      s += p.cur ? chip(130, y + 9, p.cur.id, C.orange) : tx(130, y + 28, 'idle', C.gray, 14);
      s += tx(205, y + 28, 'queue', C.gray, 13);
      let x = 255; for (const g of p.q.slice(0, 11)) { s += chip(x, y + 9, g.id); x += chipWidth(g.id) + 5 }
      if (p.q.length > 11) s += tx(x + 4, y + 28, '+' + (p.q.length - 11), C.gray, 13);
    });
    const y2 = top + P * rowH + 4;
    s += tx(20, y2 + 22, 'Global queue', C.gray, 13); let x = 130; for (const g of global) { s += chip(x, y2 + 4, g.id); x += chipWidth(g.id) + 5 }
    if (!global.length) s += tx(130, y2 + 22, 'empty', C.dim, 13);
    s += tx(20, y2 + 62, 'Waiting', C.gray, 13); x = 130; for (const g of waiting) { const l = g.id + ' · ' + (g.until - t); s += chip(x, y2 + 44, l, C.violet); x += chipWidth(l) + 5 }
    if (!waiting.length) s += tx(130, y2 + 62, 'none', C.dim, 13);
    s += tx(20, y2 + 102, 'Finished', C.gray, 13); x = 130; for (const g of done) { s += chip(x, y2 + 84, g.id, C.mint); x += chipWidth(g.id) + 5 }
    return svg(s, H);
  };
  const state = () => {
    const st = { Tick: String(t) };
    procs.forEach(p => { st[p.id] = (p.cur ? 'running ' + p.cur.id : 'idle') + ' · queue ' + names(p.q) });
    st['Global queue'] = names(global); st.Waiting = waiting.map(g => g.id + ' until tick ' + g.until).join(', ') || 'none'; st.Finished = names(done);
    st['Processors busy'] = t ? Math.round(100 * busy / (t * P)) + '%' : '—';
    return st;
  };
  frames.push(frame(0, 'main has just created ' + count + ' goroutines. A new goroutine goes on the local queue of the processor that created it, so they all start on P0.', draw(), state(), { label: 'tick 0' }));
  // An idle processor takes its next goroutine: its own queue first, then the
  // global queue, then half of the longest queue it can steal from.
  const pick = ev => {
    for (const p of procs) {
      if (p.cur) continue;
      if (p.q.length) { p.cur = p.q.shift(); continue }
      if (global.length) { p.cur = global.shift(); ev.push(p.id + ' takes ' + p.cur.id + ' from the global queue'); continue }
      const victim = procs.filter(o => o !== p && o.q.length).sort((a, b) => b.q.length - a.q.length)[0];
      if (victim) {
        const k = Math.ceil(victim.q.length / 2), stolen = victim.q.splice(0, k);
        p.cur = stolen.shift(); p.q.push(...stolen);
        ev.push(p.id + ' has nothing to do, so it steals ' + k + ' from ' + victim.id);
      }
    }
  };
  while (done.length < count && t < 80) {
    t++;
    const ev = [];
    for (const w of waiting.slice()) if (w.until <= t) {
      waiting.splice(waiting.indexOf(w), 1); w.seg++; w.left = w.script[w.seg][1]; global.push(w);
      ev.push(w.id + ' wakes up and joins the global queue');
    }
    pick(ev);
    for (const p of procs) {
      const g = p.cur; if (!g) continue;
      busy++; g.left--; g.slice++;
      if (g.left === 0) {
        g.seg++; g.slice = 0;
        if (g.seg >= g.script.length) { done.push(g); p.cur = null; ev.push(g.id + ' returns, so ' + p.id + ' is free') }
        else if (g.script[g.seg][0] === 'wait') { g.until = t + g.script[g.seg][1]; waiting.push(g); p.cur = null; ev.push(g.id + ' blocks on a channel or a sleep, and ' + p.id + ' moves on') }
        else g.left = g.script[g.seg][1];
      } else if (g.slice >= 2 && p.q.length) {
        g.slice = 0; p.q.push(g); p.cur = null; ev.push(p.id + ' preempts ' + g.id + ' after its time slice')
      }
    }
    pick(ev); // a processor freed during this tick takes new work straight away
    const note = ev.length ? ev.join('. ') + '.' : 'Every processor with work keeps running it.';
    frames.push(frame(t, note.charAt(0).toUpperCase() + note.slice(1), draw(), state(), { label: 'tick ' + t }));
  }
  const last = frames[frames.length - 1];
  last.note += ' All ' + count + ' goroutines are done after ' + t + ' ticks. The processors were busy ' + Math.round(100 * busy / (t * P)) + '% of the time.';
  return frames;
}
Book.figure('sched', {
  title: 'A toy Go scheduler', kind: 'lab',
  fields: [['Processors (GOMAXPROCS)', [2, 1, 3]], ['Goroutines', [6, 9, 3]], ['Work', ['Mixed', 'CPU only', 'Mostly waiting']]],
  build: ([P, n, work]) => schedulerFrames(P, n, work),
  pace: 1400
});

// ---------------------------------------------------------------- fanOut and the WaitGroup
Book.figure('fanout', {
  title: 'Eight goroutines and one counter', kind: 'plate', listing: 'listing-fanout',
  fields: [],
  build() {
    const frames = [], n = 8;
    const draw = (t, phase) => {
      let s = tx(20, 26, 'goroutine', C.gray, 13) + tx(120, 26, 'sleeps 8 − i ms, then stores i × i', C.gray, 13);
      const X = v => 120 + 330 * v / 8;
      for (let i = 0; i < n; i++) {
        const y = 40 + i * 26, end = 8 - i, started = phase >= 1;
        s += tx(20, y + 15, 'G' + i, started ? C.white : C.dim, 14);
        s += rect(120, y + 2, 330, 16, '#1f3854', 4);
        if (started) {
          const w = X(Math.min(t, end)) - X(0);
          if (w > 0) s += rect(120, y + 2, w, 16, t >= end ? C.mint : C.ice, 4);
        }
      }
      if (phase >= 1) s += line(X(t), 34, X(t), 252, C.orange, 2) + tx(X(t), 266, t + ' ms', C.orange, 13, 'middle');
      s += tx(500, 26, 'results', C.gray, 13);
      for (let i = 0; i < n; i++) {
        const filled = phase >= 1 && t >= 8 - i;
        s += rect(500 + i * 38, 38, 34, 34, filled ? C.mint : '#1f3854', 5) + tx(517 + i * 38, 61, filled ? String(i * i) : '', C.ink, 14, 'middle') + tx(517 + i * 38, 90, '[' + i + ']', C.gray, 12, 'middle');
      }
      const count = phase < 1 ? 0 : n - Array.from({ length: n }, (_, i) => t >= 8 - i).filter(Boolean).length;
      s += rect(500, 120, 300, 60, C.panel, 10) + tx(518, 146, 'WaitGroup count', C.gray, 13) + tx(518, 170, String(phase >= 3 ? 0 : count), C.white, 20, 'start', '700');
      const mainState = phase === 0 ? 'making the results slice' : phase === 1 ? 'starting goroutines' : phase === 2 ? 'blocked in wg.Wait()' : 'returned the results';
      s += rect(500, 194, 300, 60, phase === 2 ? C.panel : C.hot, 10) + tx(518, 220, 'fanOut (the caller)', C.gray, 13) + tx(518, 244, mainState, C.white, 15);
      return svg(s, 276);
    };
    frames.push(frame(0, 'fanOut makes a slice with one slot per call. Every slot starts at zero.', draw(0, 0), null, { snippet: { decl: 'fanOut', find: 'results := make', span: 2 } }));
    frames.push(frame(0, 'The loop calls wg.Go eight times. Each call starts a goroutine and adds one to the counter. The loop finishes in microseconds, long before any goroutine is done.', draw(0, 1), null, { snippet: { decl: 'fanOut', find: 'for i := range n', span: 5 } }));
    frames.push(frame(0, 'wg.Wait blocks the caller until the counter is back at zero. The caller now holds no processor, so the goroutines can use them all.', draw(0, 2), null, { snippet: { decl: 'fanOut', find: 'wg.Wait()', span: 1 } }));
    for (let t = 1; t <= 8; t++) {
      const i = 8 - t;
      frames.push(frame(t, 'G' + i + ' wakes, stores ' + i * i + ' in results[' + i + '] and returns. Returning takes one off the counter: ' + (8 - t) + ' left.' + (t === 1 ? ' The last goroutine started is the first to finish.' : ''), draw(t, 2), null, { snippet: { decl: 'fanOut', find: 'results[i] = work(i)', span: 1 } }));
    }
    frames.push(frame(8, 'The counter is zero, so wg.Wait returns. Every slot is filled, in index order, whatever order the goroutines finished in.', draw(8, 3), null, { snippet: { decl: 'fanOut', find: 'return results', span: 1 } }));
    return frames;
  },
  pace: 1800
});

// ---------------------------------------------------------------- measurements
Book.draw('memory', () => {
  const counts = [1000, 10000, 50000, 100000];
  const rows = counts.map(n => Book.record('-mode memory -n ' + n + ' -json'));
  const per = rows[rows.length - 1].bytes / rows[rows.length - 1].goroutines / 1e3;
  const c = chart.line({
    h: 290,
    x: { label: 'goroutines waiting', min: 0, max: 100000 },
    y: { label: 'MB held by the runtime', unit: 'MB' },
    series: [{ name: 'Memory in use', points: rows.map(r => [r.goroutines, r.bytes / 1e6]), markers: true, label: '≈ ' + per.toFixed(1) + ' KB each' }],
    tipFmt: (s, p) => [p[1].toFixed(1) + ' MB', num(p[0]) + ' goroutines waiting']
  });
  return { svg: c.svg, table: table(['Goroutines', 'MB in use', 'KB per goroutine'], rows.map(r => [num(r.goroutines), (r.bytes / 1e6).toFixed(1), (r.bytes / r.goroutines / 1e3).toFixed(2)])) };
});
Book.draw('speedup', () => {
  const rows = Book.record('-mode speedup -json');
  const c = chart.bars({
    h: 290,
    categories: rows.map(r => String(r.procs)),
    series: [{ name: 'Batch time', values: rows.map(r => r.ms) }],
    y: { label: 'ms to run 16 calls of spin', unit: 'ms' },
    x: { label: 'GOMAXPROCS' },
    valueFmt: v => num(v)
  });
  return { svg: c.svg, table: table(['GOMAXPROCS', 'Batch time (ms)', 'Speed-up'], rows.map(r => [String(r.procs), num(r.ms, 1), (rows[0].ms / r.ms).toFixed(1) + '×'])) };
});
})();
