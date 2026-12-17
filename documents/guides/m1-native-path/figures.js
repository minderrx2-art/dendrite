/* The native path · figures. Drawings and labs use Book.kit from ../assets/guide.js. */
'use strict';
(function () {
const { tx, rect, line, svg, box, chip, arrow, seq, lanes, frame, fmt, table, C } = Book.kit;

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

// ---------------------------------------------------------------- wiring: the first message through the modules (step 07)
// Each row is one hand-off between finished modules, in the order
// entity.World makes them. Times match TestFirstMessage.
const WIRING = [
  ['0 ms', 'A', 'calls', 'Start: m1, call pending', 'calls', 'the workload starts a root call; no CPU'],
  ['0 ms', 'calls', 'network', 'Send m1, A→B', 'network', 'the call opens only if the send is accepted'],
  ['1 ms', 'network', 'B', 'deliver m1: a request', 'entity', 'a request asks for B’s cores'],
  ['1–2 ms', 'B', 'B', 'Request, 1 ms, then echo', 'resources', 'B’s core works, then the handler runs'],
  ['2 ms', 'B', 'network', 'Reply m2, B→A', 'calls, network', 'the answer names m1 and goes back'],
  ['3 ms', 'network', 'A', 'deliver m2: an answer', 'entity', 'answers never reach a handler'],
  ['3 ms', 'A', 'calls', 'Check m2: settles', 'calls', 'checked before any work is spent'],
  ['3–4 ms', 'A', 'A', 'Continue, 1 ms', 'resources', 'answers go first and are never turned away'],
  ['4 ms', 'A', 'calls', 'Settle: m1 succeeded', 'calls', 'the call ends once, after 4 ms']
];
Book.draw('wiring', () => ({
  svg: seq({ actors: ['B', 'network', 'A', 'calls'], rowH: 40, // B first, so its loop's label has room
    steps: WIRING.map(([t, from, to, what], i) => ({ from, to, label: t + ' · ' + what, reply: i >= 4 && i !== 7 && from !== 'A' })) }),
  table: table(['Time', 'Hand-off', 'Module', 'Why'], WIRING.map(([t, from, to, what, mod, why]) => [t, from === to ? from + ': ' + what : from + ' → ' + to + ': ' + what, mod, why]))
}));

// ---------------------------------------------------------------- clock: the clock jumps (step 02)
// The first message as a hand-run event list. Each frame takes the earliest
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

// ---------------------------------------------------------------- mailbox: where does work wait? (step 04)
// The admission rule of internal/resources, run by hand. Every request costs
// 1 ms. At each instant: completions free cores (phase 3), arrivals join
// (phase 4), then one admission hands out cores (phase 5): the mailbox oldest
// first, then this instant's arrivals in order, which wait or are turned away.
const ARRIVALS = {
  'a burst of 6 at 0 ms': [6],
  '3 every ms, from 0 to 3 ms': [3, 3, 3, 3],
  '2 every ms, from 0 to 3 ms': [2, 2, 2, 2]
};
Book.figure('mailbox', {
  title: 'Where does work wait?',
  fields: [['Cores', ['2', '1', '4']], ['Mailbox places', ['2', '0', '4']], ['Requests arrive', Object.keys(ARRIVALS)]],
  build([coresS, placesS, pattern]) {
    const cores = +coresS, places = +placesS, frames = [];
    const plan = ARRIVALS[pattern];
    const total = plan.reduce((a, b) => a + b, 0);
    let n = 0, running = [], mailbox = [], fates = [], started = 0, done = 0, turned = 0;
    const waited = [];
    const draw = t => {
      let g = tx(24, 26, t == null ? 'NOTHING HAS ARRIVED' : 'ARRIVED AT ' + fmt(t) + ' MS', C.gray, 13) +
        tx(316, 26, 'MAILBOX · ' + places + (places === 1 ? ' PLACE' : ' PLACES'), C.gray, 13) + tx(560, 26, 'CORES', C.gray, 13);
      fates.forEach(([id, fate], i) => {
        const col = fate === 'runs' ? C.mint : fate === 'waits' ? C.ice : C.red;
        g += chip(24 + (i % 3) * 88, 40 + Math.floor(i / 3) * 36, id, col, 52) + tx(80 + (i % 3) * 88, 58 + Math.floor(i / 3) * 36, fate === 'turned away' ? '✕' : '', C.red, 14);
      });
      if (!fates.length && t != null) g += tx(24, 58, 'nothing new', C.gray, 14);
      for (let i = 0; i < Math.max(places, 1); i++) {
        if (!places) { g += tx(316, 58, 'no places: nothing may wait', C.gray, 14); break }
        const y = 40 + i * 36;
        g += mailbox[i] ? chip(316, y, mailbox[i].id + ' · since ' + fmt(mailbox[i].at) + ' ms', C.ice, 200)
          : '<rect x="316.5" y="' + (y + .5) + '" width="199" height="25" rx="12" fill="none" stroke="' + C.dim + '" stroke-dasharray="4 4"/>';
      }
      for (let i = 0; i < cores; i++) {
        const y = 40 + i * 36, j = running[i];
        g += j ? chip(560, y, j.id + ' · until ' + fmt(j.until) + ' ms', C.mint, 236) : box(560, y, 236, 26, 'idle', { fill: C.ink, stroke: C.dim, size: 14, rx: 13 });
      }
      g += tx(24, 212, 'started ' + started + ' · finished ' + done + ' · turned away ' + turned + ' · waiting ' + mailbox.length, C.white, 15);
      g += chip(560, 194, 'runs', C.mint, 60) + chip(628, 194, 'waits', C.ice, 64) + chip(700, 194, 'away', C.red, 64);
      return svg(g, 232);
    };
    const state = t => ({
      Clock: t == null ? 'before the run' : fmt(t) + ' ms',
      Cores: running.map(j => j.id + ' until ' + fmt(j.until) + ' ms').join(', ') + (running.length < cores ? (running.length ? ', ' : '') + (cores - running.length) + ' idle' : ''),
      Mailbox: mailbox.map(j => j.id).join(', ') || 'empty',
      'Turned away so far': turned
    });
    frames.push(frame(null, 'Before the run: ' + cores + (cores === 1 ? ' idle core' : ' idle cores') + ' and an empty mailbox with ' + places + (places === 1 ? ' place' : ' places') + '. ' + total + ' requests will arrive; each needs 1 ms of a core.', draw(null), state(null), { label: 'before' }));
    for (let t = 0; ; t++) {
      const finishing = running.filter(j => j.until === t);
      running = running.filter(j => j.until !== t);
      done += finishing.length;
      const arrived = [];
      for (let k = 0; k < (plan[t] || 0); k++) arrived.push({ id: 'r' + (++n), at: t });
      if (!finishing.length && !arrived.length) {
        if (!running.length && !mailbox.length && t >= plan.length) break;
        continue;
      }
      const fromBox = [];
      fates = [];
      while (running.length < cores && mailbox.length) { const j = mailbox.shift(); j.until = t + 1; running.push(j); started++; fromBox.push(j); waited.push([j.id, t - j.at]) }
      for (const j of arrived) {
        if (running.length < cores) { j.until = t + 1; running.push(j); started++; fates.push([j.id, 'runs']) }
        else if (mailbox.length < places) { mailbox.push(j); fates.push([j.id, 'waits']) }
        else { turned++; fates.push([j.id, 'turned away']) }
      }
      const parts = [];
      if (finishing.length) parts.push(finishing.map(j => j.id).join(' and ') + (finishing.length > 1 ? ' finish' : ' finishes') + ', freeing ' + (finishing.length > 1 ? 'their cores' : 'its core'));
      if (fromBox.length) {
        const same = fromBox.every(j => j.at === fromBox[0].at);
        parts.push(same ? fromBox.map(j => j.id).join(' and ') + (fromBox.length > 1 ? ' leave' : ' leaves') + ' the mailbox first, after waiting ' + fmt(t - fromBox[0].at) + ' ms'
          : fromBox.map(j => j.id + ' (waited ' + fmt(t - j.at) + ' ms)').join(' and ') + ' leave the mailbox first');
      }
      const ran = fates.filter(f => f[1] === 'runs').map(f => f[0]), wait = fates.filter(f => f[1] === 'waits').map(f => f[0]), away = fates.filter(f => f[1] === 'turned away').map(f => f[0]);
      if (arrived.length) {
        let s = arrived.length + ' arrive';
        const bits = [];
        if (ran.length) bits.push(ran.join(', ') + (ran.length > 1 ? ' run' : ' runs'));
        if (wait.length) bits.push(wait.join(', ') + ' ' + (wait.length > 1 ? 'wait' : 'waits'));
        if (away.length) bits.push(away.join(', ') + (away.length > 1 ? ' are' : ' is') + ' turned away: no core, no place');
        parts.push(s + ': ' + bits.join('; '));
      }
      let note = 'At ' + fmt(t) + ' ms, ' + parts.join('. ') + '.';
      if (!running.length && !mailbox.length) note += ' Everything that was admitted has finished.';
      frames.push(frame(t, note.charAt(0).toUpperCase() + note.slice(1), draw(t), state(t)));
      if (t > 20) break;
    }
    const last = frames[frames.length - 1];
    const delays = waited.filter(w => w[1] > 0);
    last.note += ' In all: ' + started + ' ran, ' + turned + ' turned away' + (delays.length ? ', and ' + delays.length + ' waited in the mailbox, the longest for ' + fmt(Math.max(...delays.map(w => w[1]))) + ' ms.' : ', and none waited.');
    return frames;
  }
});

// ---------------------------------------------------------------- link: when does a message arrive? (step 05)
// internal/network's plan for three 1,000 B messages sent at 0 ms: each
// direction is one transmitter, start = max(sent, free), free = finish,
// arrive = finish + propagation.
Book.figure('link', {
  title: 'When does a message arrive?',
  fields: [['Bandwidth', ['1,000,000 B/s', '500,000 B/s', 'unlimited']], ['Propagation', ['2 ms', '1 ms']], ['m3 goes', ['B to A', 'A to B']]],
  build([bw, prop, way]) {
    const tx1 = bw === 'unlimited' ? 0 : 1000 / parseInt(bw.replace(/,/g, ''), 10) * 1000, p = parseFloat(prop);
    const msgs = [['m1', 'A', 'B'], ['m2', 'A', 'B'], way === 'B to A' ? ['m3', 'B', 'A'] : ['m3', 'A', 'B']];
    const free = {};
    const hops = msgs.map(([id, from, to]) => {
      const dir = from + '→' + to, start = Math.max(0, free[dir] || 0), finish = start + tx1;
      free[dir] = finish;
      return { id, from, to, dir, start, finish, arrive: finish + p };
    });
    const end = Math.max(...hops.map(h => h.arrive));
    const names = hops.map(h => h.id + ' ' + h.dir);
    const spans = hops.flatMap((h, i) => [[i, 0, h.start, 'waits', C.gray], [i, h.start, h.finish, 'on the wire', C.orange], [i, h.finish, h.arrive, 'travels', C.ice]]);
    const times = [...new Set([0, ...hops.flatMap(h => [h.start, h.finish, h.arrive])])].sort((a, b) => a - b);
    const caption = 'each message is 1,000 B, and all three are sent at 0 ms';
    const state = t => Object.fromEntries(hops.map(h => [h.id + ' ' + h.dir,
      h.arrive <= t ? 'arrived at ' + fmt(h.arrive) + ' ms' : h.finish <= t ? 'travelling, arrives at ' + fmt(h.arrive) + ' ms' : h.start <= t ? 'on the wire until ' + fmt(h.finish) + ' ms' : 'waiting for the ' + h.dir + ' transmitter']));
    return times.map(t => {
      const bits = [];
      if (t === 0) {
        bits.push('All three are handed to the link at 0 ms');
        if (!tx1) bits.push('With unlimited bandwidth nothing waits: every message goes straight to travelling');
        else for (const h of hops) {
          if (h.start > 0) bits.push(h.id + ' waits: the ' + h.dir + ' transmitter is busy until ' + fmt(h.start) + ' ms');
          else bits.push(h.id + ' goes onto the ' + h.dir + ' wire at once' + (h.dir === 'B→A' ? ': that direction has a transmitter of its own' : ''));
        }
      } else {
        for (const h of hops) {
          if (h.finish === t && tx1) bits.push(h.id + "'s last byte is on the wire, so the " + h.dir + ' transmitter is free again');
          if (h.start === t && t > 0) bits.push(h.id + ' starts at once, while the message ahead of it is still travelling');
          if (h.arrive === t) bits.push(h.id + ' arrives at ' + h.to);
        }
      }
      let note = (t ? 'At ' + fmt(t) + ' ms, ' : '') + bits.join('. ') + '.';
      if (t === end) note += ' Arrivals: ' + hops.map(h => h.id + ' at ' + fmt(h.arrive) + ' ms').join(', ') + '.';
      return frame(t, note, lanes(names, spans, t, end, caption), state(t));
    });
  }
});

// ---------------------------------------------------------------- deadline: who ends the call? (step 06)
// A calls B over 1 ms links, and spends 1 ms processing an answer. At one
// instant the phases run in order: the deadline (2), then completions (3),
// then arrivals (4). The calls package's rules decide every frame.
Book.figure('deadline', {
  title: 'Who ends the call?',
  fields: [['Timeout', ['10 ms', '5 ms', '4 ms', '3 ms', '2 ms']], ["B's work", ['1 ms', '2 ms', '3 ms']], ['B answers', ['once', 'never', 'twice']]],
  build([timeoutS, workS, answers]) {
    const D = parseInt(timeoutS, 10), w = parseInt(workS, 10);
    const sent = 1 + w, R = sent + 1, S = R + 1;
    const replies = answers === 'never' ? [] : answers === 'once' ? [['m2', sent, R]] : [['m2', sent, R], ['m3', sent + 1, R + 1]];
    // Run the rules: deadline first at an instant, then completions, then arrivals.
    let status = 'pending', ended = null, processing = null;
    const events = {};
    const say = (t, text) => (events[t] = events[t] || []).push(text);
    const times = [...new Set([0, 1, sent, D, ...replies.flatMap(r => [r[1], r[2], r[2] + 1])])].sort((a, b) => a - b);
    for (const t of times) {
      if (t === 0) say(t, 'A sends m1 to B and starts the call, with its deadline at ' + D + ' ms');
      if (t === 1) say(t, 'm1 arrives at B, which works on it for ' + w + ' ms');
      if (t === D && status === 'pending') { status = 'timed out'; ended = D; say(t, 'the deadline comes first at this instant: the call is still pending, so it times out and A gives up') }
      if (processing && processing.until === t) {
        if (status === 'pending') { status = 'succeeded'; ended = t; say(t, 'A finishes processing ' + processing.id + ', which ends the call: succeeded after ' + t + ' ms') }
        else say(t, 'A finishes processing ' + processing.id + ', but the call already ' + (ended === t ? 'timed out at this very instant' : status === 'timed out' ? 'timed out at ' + ended + ' ms' : 'succeeded') + ': that work was wasted');
        processing = null;
      }
      for (const [id, at, arr] of replies) {
        if (at === t) say(t, 'B sends ' + id + (id === 'm3' ? ', a second answer to m1' : ', its answer to m1'));
        if (arr === t) {
          if (status === 'pending') { processing = { id, until: t + 1 }; say(t, id + ' arrives at A and answers a pending call, so A starts processing it') }
          else say(t, id + ' arrives, ' + (status === 'timed out' ? 'late' : 'a duplicate') + ': A drops it at once, and spends nothing on it');
        }
      }
      if (answers === 'never' && t === sent) say(t, 'B finishes, and sends no answer');
    }
    const shown = times.filter(t => events[t]), end = shown[shown.length - 1];
    const spans = [[1, 0, 1, 'm1', C.ice], [2, 1, sent, 'B works', C.mint]];
    for (const [id, at, arr] of replies) spans.push([3, at, arr, id, id === 'm2' ? C.ice : C.gray]);
    const first = replies[0];
    if (first && first[2] < D) spans.push([0, first[2], first[2] + 1, first[2] + 1 < D ? 'A works' : 'wasted', first[2] + 1 < D ? C.mint : C.red]);
    spans.push([4, 0, ended, 'pending', C.orange]);
    const caption = 'links 1 ms each way · A spends 1 ms on an answer · deadline at ' + D + ' ms';
    let st = 'pending';
    return shown.map(t => {
      if (ended != null && t >= ended) st = status + ' at ' + ended + ' ms';
      let note = (t ? 'At ' + fmt(t) + ' ms, ' : '') + events[t].join('. ') + '.';
      if (t === end && t !== ended) note += ' The call ' + status + ' at ' + ended + ' ms.';
      return frame(t, note, lanes(['A', 'link A→B', 'B', 'link B→A', 'the call'], spans, t, end, caption), { 'The call': st, Deadline: D + ' ms' });
    });
  }
});
})();
