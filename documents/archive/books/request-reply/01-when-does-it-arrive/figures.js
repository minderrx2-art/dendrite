// Figures for lesson 01 · When does a packet arrive?
'use strict';
(function () {
const { tx, rect, line, dot, svg, chip, lanes, frame, fmt, num, chart, table, C } = Book.kit;

// ---------------------------------------------------------------- the E1 echo, still
const echoSpans = p => [
  [1, 0, p, 'm1 crosses', C.ice],
  [2, p, p + 1, 'B works', C.orange],
  [3, p + 1, 2 * p + 1, 'm2 crosses', C.ice],
  [0, 2 * p + 1, 2 * p + 2, 'A works', C.orange]
];
const echoRows = ['A', 'link A → B', 'B', 'link B → A'];
Book.draw('e1', () => lanes(echoRows, echoSpans(1), 4, 4, 'latency = 1 + 1 + 1 + 1 = 4 ms'));

// ---------------------------------------------------------------- the link lab
// The same rule as reserve in main.go: start at the later of the send time and
// the transmitter's free time, free it at the finish, arrive after propagation.
function plan(bw, prop, traffic) {
  const size = 1000, tx = bw ? size * 1000 / bw : 0; // milliseconds
  const sends = traffic === 'all three A → B' ? [['m1', 'A → B', 0], ['m2', 'A → B', 0], ['m3', 'A → B', 0]]
    : traffic === 'm2 sent at 1.5 ms' ? [['m1', 'A → B', 0], ['m2', 'A → B', 1.5], ['m3', 'B → A', 0]]
      : [['m1', 'A → B', 0], ['m2', 'A → B', 0], ['m3', 'B → A', 0]];
  const free = { 'A → B': 0, 'B → A': 0 };
  // Reserve in the order the packets are sent; the program sends m1, m2, m3 in that order at equal times.
  const order = sends.map((s, i) => [s, i]).sort((a, b) => a[0][2] - b[0][2] || a[1] - b[1]);
  const rows = [];
  for (const [[id, dir, sent], i] of order) {
    const waitedFor = free[dir] > sent ? free[dir] : null;
    const start = Math.max(sent, free[dir]), finish = start + tx;
    free[dir] = finish;
    rows[i] = { id, dir, sent, start, finish, arrival: finish + prop, waitedFor };
  }
  return { rows, tx };
}
function linkBody(rows, t, end) {
  const L = 190, W = 600, X = v => L + W * v / end, top = 62, rowH = 44;
  let g = tx(20, 28, fmt(t) + ' ms', C.orange, 20, 'start', '700');
  // Figure text can render in a monospaced face, so space the key by a generous 8.5 units a character.
  const key = [['waiting', C.violet], ['on the wire', C.orange], ['crossing', C.ice], ['arrived', C.mint]];
  let kx = 190; for (const [k, col] of key) { g += rect(kx, 17, 14, 14, col, 3) + tx(kx + 20, 29, k, C.gray, 13); kx += 44 + k.length * 8.5 }
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    g += tx(20, y + 19, r.id + ' · ' + r.dir, t >= r.sent ? C.white : C.dim, 15) + rect(L, y, W, 28, '#1f3854', 4);
    const span = (a, b, col, label) => {
      const w = X(Math.min(t, b)) - X(a);
      if (t < a || w <= 0) return;
      g += rect(X(a), y, w, 28, col, 4);
      if (w > label.length * 7.6 + 10) g += tx(X(a) + w / 2, y + 19, label, C.ink, 13, 'middle');
    };
    span(r.sent, r.start, C.violet, 'waits');
    span(r.start, r.finish, C.orange, 'on the wire');
    span(r.finish, r.arrival, C.ice, 'crossing');
    if (t >= r.arrival) g += dot(X(r.arrival), y + 14, 7, C.mint);
  });
  const axisY = top + rows.length * rowH + 4;
  for (let v = 0; v <= end + 1e-9; v += end > 12 ? 2 : 1) g += line(X(v), axisY, X(v), axisY + 5, C.axis, 1) + tx(X(v), axisY + 19, fmt(v), C.gray, 12, 'middle');
  g += tx(L + W, axisY + 36, 'virtual time (ms)', C.gray, 12, 'end');
  g += line(X(t), top - 8, X(t), axisY, C.orange, 2);
  return svg(g, axisY + 44);
}
Book.figure('link', {
  title: 'One link, two transmitters', kind: 'lab',
  fields: [['Bandwidth', ['1,000,000 B/s', 'unlimited', '250,000 B/s']], ['Propagation', ['2 ms', '5 ms', '1 ms']], ['Traffic', ['m1, m2 → and m3 ←', 'all three A → B', 'm2 sent at 1.5 ms']]],
  build([bwLabel, propLabel, traffic]) {
    const bw = bwLabel === 'unlimited' ? 0 : Number(bwLabel.replace(/[^0-9]/g, '')), prop = parseFloat(propLabel);
    const { rows, tx: txms } = plan(bw, prop, traffic);
    const end = Math.max(...rows.map(r => r.arrival));
    const times = [...new Set(rows.flatMap(r => [r.sent, r.start, r.finish, r.arrival]))].sort((a, b) => a - b);
    const freeAt = (dir, t) => {
      // The transmitter is busy while one of its packets is on the wire.
      const busy = rows.filter(r => r.dir === dir && r.start <= t && t < r.finish);
      return busy.length ? 'busy until ' + fmt(busy[0].finish) + ' ms' : 'free';
    };
    return times.map(t => {
      const ev = [];
      for (const r of rows) {
        if (r.sent === t) ev.push(r.waitedFor != null ? r.id + ' is sent, but the ' + r.dir + ' transmitter is busy until ' + fmt(r.start) + ' ms, so it waits'
          : r.id + ' is sent and the ' + r.dir + ' transmitter is free, so it goes onto the wire at once' + (txms ? '' : ' and takes no time there'));
        if (r.start === t && r.start > r.sent) ev.push(r.id + ' starts: the transmitter has just finished the packet ahead of it');
        if (r.finish === t && txms && r.finish > r.start) ev.push(r.id + "'s last byte is on the wire, so the " + r.dir + ' transmitter is free again');
        if (r.arrival === t) ev.push(r.id + ' arrives, ' + fmt(r.arrival - r.sent) + ' ms after it was sent');
      }
      const note = ev.join('. ') + '.'; // each sentence starts with a message ID, which stays lower case
      const state = { Time: fmt(t) + ' ms', 'A → B transmitter': freeAt('A → B', t), 'B → A transmitter': freeAt('B → A', t) };
      for (const r of rows) state[r.id] = t < r.sent ? 'not sent yet' : t < r.start ? 'waiting' : t < r.finish ? 'on the wire' : t < r.arrival ? 'crossing, arrives at ' + fmt(r.arrival) + ' ms' : 'arrived at ' + fmt(r.arrival) + ' ms';
      return frame(t, note, linkBody(rows, t, end), state);
    });
  },
  start: frames => frames.length - 1,
  pace: 1600
});

// ---------------------------------------------------------------- the echo, step by step
Book.figure('echo', {
  title: 'The echo, one event at a time', kind: 'plate', listing: 'listing-send',
  fields: [['Propagation', ['3 ms', '1 ms']]],
  build([propLabel]) {
    const p = parseFloat(propLabel), end = 2 * p + 2, spans = echoSpans(p);
    const at = (t, extra) => lanes(echoRows, spans, t, end, extra);
    const steps = [
      [0, 'A sends m1. send first checks that B is a neighbour; a stranger would be rejected here, before anything is reserved.', { decl: '(*World).send', find: 'w.link(m.From, m.To)', span: 4 }, 'nothing reserved yet'],
      [0, 'm1 is 87 B, but bandwidth is unlimited, so it takes no time on the wire. The A → B transmitter is free, so m1 starts now and arrives one propagation delay later, at ' + fmt(p) + ' ms.', { decl: '(*World).send', find: 'bytes := w.size(m)', span: 3 }, 'm1 arrives at ' + fmt(p) + ' ms'],
      [p, 'm1 arrives at B. B is free, so admit starts the work and schedules its completion 1 ms from now.', { decl: '(*World).admit', find: 's.busy = true', span: 2 }, 'B busy until ' + fmt(p + 1) + ' ms'],
      [p + 1, 'B finishes and replies: a new message, m2, with the same payload and correlation m1. It needs the B → A transmitter, which is free.', { decl: '(*World).complete', find: 'case m.Kind == "request"', span: 3 }, 'm2 arrives at ' + fmt(2 * p + 1) + ' ms'],
      [2 * p + 1, 'm2 arrives at A. The call is not over: A still has to work on the reply, so A starts 1 ms of work.', { decl: '(*World).arrive', find: 's.waiting = append', span: 2 }, 'A busy until ' + fmt(end) + ' ms'],
      [end, 'A finishes the reply, so settle ends the call that m2 names. Latency = now − sent = ' + fmt(end) + ' ms: propagation twice and 1 ms of work at each end.', { decl: '(*World).settle', find: 'delete(w.pending', span: 3 }, 'latency ' + fmt(p) + ' + 1 + ' + fmt(p) + ' + 1 = ' + fmt(end) + ' ms']
    ];
    return steps.map(([t, note, snippet, extra]) => frame(t, note, at(t, extra), null, { snippet }));
  },
  start: frames => frames.length - 1, // print shows the whole timeline; Reset or Play steps through it
  pace: 2200
});

// ---------------------------------------------------------------- ten packets at once
Book.draw('burst', () => {
  const runs = [['250,000 B/s', '-mode burst -n 10 -bw 250000 -json'], ['1,000,000 B/s', '-mode burst -n 10 -json'], ['unlimited', '-mode burst -n 10 -bw 0 -json']]
    .map(([name, args]) => ({ name, r: Book.record(args) }));
  const c = chart.line({
    h: 240,
    x: { label: 'packet number', min: 1, max: 10, ticks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    y: { label: 'arrives at (ms)', unit: 'ms' },
    series: runs.map(({ name, r }) => ({ name, points: r.arrivals_ms.map((a, i) => [i + 1, a]), markers: true })),
    tipFmt: (s, p) => [fmt(p[1]) + ' ms', s.name + ' · packet ' + p[0]]
  });
  return { svg: c.svg, table: table(['Packet'].concat(runs.map(x => x.name + ' (ms)')), runs[0].r.arrivals_ms.map((_, i) => [String(i + 1)].concat(runs.map(x => fmt(x.r.arrivals_ms[i]))))) };
});
})();
