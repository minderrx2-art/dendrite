/* M1 guide · figures. Drawings and labs use Book.kit from ../assets/guide.js. */
'use strict';
(function () {
const { tx, rect, line, svg, box, chip, arrow, lanes, frame, fmt, table, C } = Book.kit;

// ---------------------------------------------------------------- where: the modules so far
// data-upto="NN" draws the repository after step NN: finished modules solid,
// the module this step builds in orange, later ones dashed. Each module is
// built in one part and never edited afterwards; arrows point from a module to
// one it imports. Every module but cmd/dendrite lives under internal/.
const PKGS = [
  // name, x (centre), y (top), steps that build it
  ['cmd/dendrite', 410, 12, ['10', '11']],
  ['run', 410, 74, ['09']],
  ['project', 200, 136, ['08']],
  ['entity', 560, 136, ['07']],
  ['resources', 400, 198, ['04']],
  ['network', 560, 198, ['05']],
  ['calls', 720, 198, ['06']],
  ['engine', 560, 260, ['02', '03']],
  ['model', 300, 322, ['01']]
];
const IMPORTS = [['cmd/dendrite', 'run'], ['run', 'project'], ['run', 'entity'], ['entity', 'resources'], ['entity', 'network'], ['entity', 'calls'],
  ['resources', 'engine'], ['network', 'engine'], ['calls', 'engine'], ['engine', 'model'], ['project', 'model']];
Book.draw('where', el => {
  const upto = (el.dataset && el.dataset.upto) || '13', W = 150, H = 38;
  const at = new Map(PKGS.map(p => [p[0], p]));
  const state = p => p[3].includes(upto) ? 'now' : p[3][0] <= upto ? 'built' : 'later';
  let g = '';
  for (const [a, b] of IMPORTS) {
    const p = at.get(a), q = at.get(b), live = state(p) !== 'later' && state(q) !== 'later';
    const x2 = q[1] === p[1] ? q[1] : q[1] + Math.sign(p[1] - q[1]) * Math.min(Math.abs(p[1] - q[1]) * .25, 65);
    g += arrow(p[1], p[2] + H, x2, q[2] - 1, { color: live ? C.gray : C.dim, dash: live ? '' : '4 5' });
  }
  for (const p of PKGS) {
    const s = state(p), o = { size: 16 };
    Object.assign(o, s === 'now' ? { fill: C.orange, color: C.ink, weight: '600' } : s === 'built' ? { fill: C.panel, stroke: C.mint } : { fill: C.ink, stroke: C.dim, dash: '5 5', color: C.gray });
    g += box(p[1] - W / 2, p[2], W, H, p[0], o);
  }
  g += rect(24, 222, 18, 14, C.orange, 3) + tx(50, 234, 'this step', C.gray, 14) + rect(24, 246, 18, 14, C.panel, 3) + tx(50, 258, 'finished', C.gray, 14) +
    '<rect x="24.5" y="270.5" width="17" height="13" rx="3" fill="none" stroke="' + C.dim + '" stroke-dasharray="3 3"/>' + tx(50, 282, 'later', C.gray, 14) +
    tx(806, 366, 'every module but cmd/dendrite is in internal/', C.gray, 12, 'end');
  const rows = PKGS.slice().reverse().map(p => [p[0] === 'cmd/dendrite' ? p[0] : 'internal/' + p[0], 'step' + (p[3].length > 1 ? 's ' : ' ') + p[3].join(' and '),
    state(p) === 'now' ? 'this step' : state(p) === 'built' ? 'finished' : 'later']);
  return { svg: svg(g, 376), table: table(['Module', 'Built in', 'After step ' + upto], rows) };
});

// ---------------------------------------------------------------- why: the chain of reasons (start here)
// Every module exists because of one need. The left branch makes runs
// repeatable; the right branch puts the causes of latency into the model.
Book.draw('why', () => {
  const L = 215, R = 615, W = 330, H = 52;
  const node = (cx, y, label, o = {}) => box(cx - W / 2, y, W, H, label, Object.assign({ fill: C.panel, stroke: C.ice, size: 15 }, o));
  let g = box(150, 10, 520, 46, 'Explain every result from the events that caused it', { fill: C.orange, color: C.ink, weight: '600', size: 16 });
  g += arrow(330, 56, L, 89) + arrow(490, 56, R, 89);
  g += node(L, 90, 'Same project, same answer\nso nothing may depend on the host', { stroke: C.mint });
  g += node(R, 90, 'The causes are in the model\nso every delay has a source', { stroke: C.mint });
  const left = [['Virtual time: the clock jumps', 'step 01 · model'], ['A heap in time, phase, sequence order', 'step 02 · engine'], ['One loop owns every change', 'step 03 · engine']];
  const right = [['Cores and a bounded FIFO mailbox', 'step 04 · resources: work waits'], ['Links: transmission, then propagation', 'step 05 · network: distance'], ['Messages and calls with IDs', 'step 06 · calls: who answers whom']];
  left.forEach(([a, b], i) => { const y = 170 + i * 72; g += arrow(L, y - 20, L, y - 1) + node(L, y, a + '\n' + b) });
  g += line(R - W / 2, 116, R - W / 2 - 14, 116, C.gray, 2) + line(R - W / 2 - 14, 115, R - W / 2 - 14, 170 + 144 + H / 2, C.gray, 2);
  right.forEach(([a, b], i) => { const y = 170 + i * 72; g += arrow(R - W / 2 - 14, y + H / 2, R - W / 2 - 1, y + H / 2) + node(R, y, a + '\n' + b) });
  g += arrow(L, 366, L, 393) + arrow(R, 366, R, 393);
  g += box(150, 394, 520, 50, 'Services, projects, runs and the command\nsteps 07–11 put the finished modules together', { fill: C.panel, stroke: C.gray, size: 15 });
  const rows = [['Repeatable runs', 'Virtual time', '01'], ['Repeatable runs', 'A total order of events', '02'], ['Repeatable runs', 'One owner of all changes', '03'],
    ['Causes in the model', 'Limited cores, a bounded mailbox', '04'], ['Causes in the model', 'Link delays', '05'], ['Causes in the model', 'Messages and calls with IDs', '06'],
    ['Both', 'Composition: services, projects, runs, command', '07–11']];
  return { svg: svg(g, 454), table: table(['Need', 'Answered by', 'Step'], rows) };
});

// ---------------------------------------------------------------- e1: the first message, as a timeline
Book.draw('e1', () => lanes(['A', 'link A→B', 'B', 'link B→A'],
  [[0, 0, .08, '', C.orange], [1, 0, 1, 'm1 travels', C.ice], [2, 1, 2, 'B works', C.mint], [3, 2, 3, 'm2 travels', C.ice], [0, 3, 4, 'A works', C.mint]],
  4, 4, 'A sends m1 at 0 ms and settles it at 4 ms: two link trips and two 1 ms operations'));

// ---------------------------------------------------------------- clock: the clock jumps (step 02)
// The E1 exchange as a hand-run event list. Each frame takes the earliest
// event, moves the clock to its time and runs it.
Book.figure('clock', {
  title: 'The clock jumps',
  fields: [['Propagation each way', ['1 ms', '3 ms']]],
  start: () => 0,
  build([prop]) {
    const p = parseFloat(prop), frames = [];
    const plan = [
      [0, 'A sends m1 to B', [[p, 'm1 arrives at B']]],
      [p, 'm1 arrives at B; B starts 1 ms of work', [[p + 1, 'B finishes m1']]],
      [p + 1, 'B finishes m1 and sends the reply m2', [[2 * p + 1, 'm2 arrives at A']]],
      [2 * p + 1, 'm2 arrives at A; A starts 1 ms of work', [[2 * p + 2, 'A finishes m2']]],
      [2 * p + 2, 'A finishes m2: the call m1 is settled', []]
    ];
    let future = [[0, 'A sends m1 to B']], clock = 0, ran = 'nothing yet', events = 0;
    const draw = () => {
      let g = tx(24, 40, 'VIRTUAL CLOCK', C.gray, 13) + tx(24, 94, fmt(clock) + ' ms', C.orange, 52) +
        tx(24, 134, 'events run: ' + events, C.gray, 14) + tx(24, 158, 'wall time waited: 0 s', C.gray, 14) +
        tx(330, 40, 'FUTURE EVENTS, EARLIEST FIRST', C.gray, 13);
      future.forEach(([t, what], i) => { g += rect(330, 56 + i * 44, 466, 36, i ? C.panel : C.hot) + tx(346, 80 + i * 44, fmt(t) + ' ms', i ? C.ice : C.orange, 15) + tx(430, 80 + i * 44, what, C.white, 15) });
      if (!future.length) g += tx(330, 82, 'empty: the run is over', C.gray, 15);
      return svg(g, 186);
    };
    frames.push(frame(0, 'Before the run: one event waits at 0 ms. The clock reads 0.', draw(), { Clock: '0 ms', 'Future events': future.map(f => fmt(f[0]) + ' ms ' + f[1]).join('; ') }));
    for (const [t, what, next] of plan) {
      future.shift(); clock = t; ran = what; events++;
      future = future.concat(next).sort((a, b) => a[0] - b[0]);
      const note = 'The clock jumps to ' + fmt(t) + ' ms. ' + what + (next.length ? ', which schedules "' + next[0][1] + '" at ' + fmt(next[0][0]) + ' ms.' : '. Nothing is left, so the run ends.');
      frames.push(frame(t, note, draw(), { Clock: fmt(clock) + ' ms', 'Just ran': ran, 'Future events': future.map(f => fmt(f[0]) + ' ms ' + f[1]).join('; ') || 'none' }));
    }
    return frames;
  }
});

// ---------------------------------------------------------------- tie: who goes first at 20 ms? (step 03)
// A real binary heap, as container/heap keeps one, with the chosen ordering.
const RULES = {
  'time only': (a, b) => a.at < b.at,
  'time, then phase': (a, b) => a.at !== b.at ? a.at < b.at : a.ph < b.ph,
  'time, phase, then sequence': (a, b) => a.at !== b.at ? a.at < b.at : a.ph !== b.ph ? a.ph < b.ph : a.seq < b.seq
};
function heapPush(h, e, less) {
  h.push(e);
  let j = h.length - 1;
  while (j > 0) { const i = (j - 1) >> 1; if (!less(h[j], h[i])) break;[h[i], h[j]] = [h[j], h[i]]; j = i }
}
function heapPop(h, less) {
  const n = h.length - 1;
  [h[0], h[n]] = [h[n], h[0]];
  let i = 0;
  for (; ;) {
    const j1 = 2 * i + 1; if (j1 >= n) break;
    let j = j1; const j2 = j1 + 1; if (j2 < n && less(h[j2], h[j1])) j = j2;
    if (!less(h[j], h[i])) break;
    [h[i], h[j]] = [h[j], h[i]]; i = j;
  }
  return h.pop();
}
const PH = ['', 'scenario', 'expire', 'complete', 'arrive', 'admit', 'observe'];
Book.figure('tie', {
  title: 'Who goes first at 20 ms?',
  fields: [['Order by', ['time, phase, then sequence', 'time, then phase', 'time only']], ['Scheduled first', ['the reply', 'the timeout']]],
  build([rule, first]) {
    const less = RULES[rule];
    const tie = [{ at: 20, ph: 3, label: 'reply m2 completes' }, { at: 20, ph: 2, label: 'call m1 times out' }];
    if (first === 'the timeout') tie.reverse();
    const pushes = [{ at: 19, ph: 4, label: 'm5 arrives' }, ...tie, { at: 20, ph: 4, label: 'm7 arrives' }, { at: 20, ph: 4, label: 'm8 arrives' }];
    pushes.forEach((e, i) => { e.seq = i + 1 });
    const h = [], out = [], frames = [];
    pushes.forEach(e => heapPush(h, e, less));
    // The heap fills a 600-wide area: one slot per node on each level, so the
    // third level's two nodes get 150 each. The run order sits to the right.
    const node = (e, x, y, w, hot) => rect(x, y, w, 46, hot ? C.hot : C.panel) + tx(x + 8, y + 19, fmt(e.at) + ' ms · ' + PH[e.ph] + ' · #' + e.seq, hot ? C.orange : C.ice, 12) + tx(x + 8, y + 37, e.label, C.white, 13);
    const draw = () => {
      let g = tx(14, 24, 'THE HEAP · q[0] RUNS NEXT', C.gray, 12) + tx(628, 24, 'RUN ORDER', C.gray, 12);
      const pos = i => { const lvl = Math.floor(Math.log2(i + 1)), k = i + 1 - 2 ** lvl, w = 600 / 2 ** lvl; return [10 + k * w + w / 2, 38 + lvl * 72] };
      const width = i => i < 3 ? 210 : 144;
      h.forEach((e, i) => { if (i) { const [x, y] = pos(i), [px, py] = pos((i - 1) >> 1); g += line(px, py + 46, x, y, C.dim, 2) } });
      h.forEach((e, i) => { const [x, y] = pos(i); g += node(e, x - width(i) / 2, y, width(i), i === 0) });
      if (!h.length) g += tx(14, 60, 'empty: every event has run', C.gray, 14);
      out.forEach((e, i) => { g += tx(628, 52 + i * 28, (i + 1) + '. ' + e.label, e.ph === 2 ? C.mint : e.ph === 3 ? C.orange : C.white, 13) });
      return svg(g, 260);
    };
    frames.push(frame(null, 'Five events were scheduled in this order: m5 at 19 ms, then ' + tie[0].label + ', ' + tie[1].label + ', m7 and m8, all at 20 ms. The heap keeps the next one at the top.', draw(), { Rule: rule }, { label: 'scheduled' }));
    while (h.length) {
      const e = heapPop(h, less); out.push(e);
      const done = !h.length, timeoutFirst = out.findIndex(x => x.ph === 2) < out.findIndex(x => x.ph === 3);
      const arrivals = out.filter(x => x.ph === 4 && x.at === 20).map(x => x.label.slice(0, 2)).join(', ');
      let note = 'Pop ' + out.length + ': ' + e.label + ' at ' + fmt(e.at) + ' ms runs.';
      if (done) note = (timeoutFirst ? 'The timeout ran first: the call ended as timed out, and the reply that completes after it is late. This is the rule.' : 'The reply ran first: the call succeeded after its deadline had already arrived. The rule says the timeout wins this tie.') +
        (rule === 'time, phase, then sequence' ? ' m7 and m8 ran in the order they were scheduled, every time.' : ' Arrivals ran as ' + arrivals + ': with no sequence number the heap decides, and a change elsewhere can change it.');
      frames.push(frame(null, note, draw(), { Rule: rule, 'Run order': out.map(x => x.label).join(' → ') }, { label: 'pop ' + out.length }));
    }
    return frames;
  }
});
})();
