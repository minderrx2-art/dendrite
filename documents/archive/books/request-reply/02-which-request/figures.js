// Figures for lesson 02 · Which request owns this reply?
'use strict';
(function () {
const { tx, rect, line, svg, box, arrow, lanes, frame, fmt, C } = Book.kit;

// ---------------------------------------------------------------- A's calls at 3 ms
Book.draw('calls', () => {
  let g = tx(320, 30, "A's calls at 3 ms", C.white, 15, 'start', '700');
  g += box(20, 76, 210, 92, 'm3 · reply\nfrom C · trace t2\ncorrelation m2', { size: 15 });
  g += arrow(232, 128, 316, 154, { color: C.mint, label: 'look up m2', labelColor: C.gray, size: 13, dy: -10 });
  const cols = [340, 420, 510, 600, 700];
  ['call', 'target', 'sent', 'deadline', 'status'].forEach((h, i) => { g += tx(cols[i], 62, h, C.gray, 13) });
  [['m1', 'B', '0 ms', '20 ms', 'pending'], ['m2', 'C', '0 ms', '20 ms', 'pending']].forEach((row, r) => {
    const y = 76 + r * 52;
    g += rect(320, y, 480, 40, C.panel, 6);
    if (r === 1) g += '<rect x="320.75" y="' + (y + .75) + '" width="478.5" height="38.5" rx="6" fill="none" stroke="' + C.orange + '" stroke-width="1.5"/>';
    row.forEach((v, i) => { g += tx(cols[i], y + 26, v, i ? C.white : C.orange, 15, 'start', i ? '' : '700') });
  });
  g += tx(20, 214, "Taken in send order, m3 would end m1, the oldest pending call, with C's answer to a question put to B.", C.gray, 13);
  return svg(g, 230);
});

// ---------------------------------------------------------------- the deadline lab
// One call, m1 from A to B, with a 20 ms deadline. The same rules as settle and
// expire in main.go: at the deadline the timer runs first (phase 2), and only a
// pending call can change.
const DEADLINE = 20;
function story(cost, lost) {
  const t = { arriveB: 1, doneB: 1 + cost, arriveA: 2 + cost, doneA: 3 + cost };
  const reaches = lost !== 'm1', answers = reaches && lost !== 'm4';
  const settledAt = answers && t.doneA < DEADLINE ? t.doneA : null;
  return { t, reaches, answers, settledAt, late: answers && settledAt == null };
}
const rows = ['A', 'm1 · A → B', 'B', 'm4 · B → A'];
function deadlineBody(s, cost, lost, at, end) {
  const { t } = s, spans = [[1, 0, 1, lost === 'm1' ? 'lost' : 'm1 crosses', lost === 'm1' ? C.red : C.ice]];
  if (s.reaches) {
    spans.push([2, t.arriveB, t.doneB, 'B works', C.orange]);
    spans.push([3, t.doneB, t.arriveA, lost === 'm4' ? 'lost' : 'm4', lost === 'm4' ? C.red : C.mint]);
    if (s.answers) spans.push([0, t.arriveA, t.doneA, 'A works', s.late ? C.violet : C.orange]);
  }
  const outcome = at < Math.min(DEADLINE, s.settledAt ?? Infinity) ? 'm1 pending' : s.settledAt != null ? 'm1 succeeded after ' + fmt(s.settledAt) + ' ms' : 'm1 timed out at 20 ms';
  const body = lanes(rows, spans, at, end, outcome);
  const x = 160 + 626 * DEADLINE / end, h = rows.length * 42 + 85;
  const mark = line(x, 32, x, h - 50, C.red, 2, '6 5') + tx(x, h - 30, 'deadline', C.red, 13, 'middle');
  return body.replace('</svg>', mark + '</svg>');
}
Book.figure('deadline', {
  title: 'One call against its deadline', kind: 'lab',
  fields: [['B works for', ['5 ms', '16 ms', '17 ms', '25 ms']], ['The network loses', ['nothing', 'm1, the request', 'm4, the reply']]],
  build([costLabel, lostLabel]) {
    const cost = parseFloat(costLabel), lost = lostLabel.startsWith('m1') ? 'm1' : lostLabel.startsWith('m4') ? 'm4' : null;
    const s = story(cost, lost), { t } = s;
    const times = [0, 1, DEADLINE];
    if (s.reaches) times.push(t.doneB, t.arriveA);
    if (s.answers) times.push(t.doneA);
    const sorted = [...new Set(times)].sort((a, b) => a - b), end = Math.ceil((Math.max(...sorted) + 2) / 2) * 2;
    return sorted.map(at => {
      const ev = [];
      if (at === 0) ev.push('A sends m1 to B and sets a timer for the deadline, 20 ms. The call is pending');
      if (at === 1) ev.push(lost === 'm1' ? 'm1 is lost on the link. Nobody is told, so A keeps waiting' : 'm1 arrives at B, which starts ' + fmt(cost) + ' ms of work');
      if (s.reaches && at === t.doneB) ev.push('B finishes and sends m4, correlation m1');
      if (s.reaches && at === t.arriveA) ev.push(lost === 'm4' ? 'm4 is lost on the way back. B has done the work, and A cannot know it' : 'm4 arrives at A, which starts 1 ms of work on it');
      if (at === DEADLINE) ev.push(s.settledAt != null ? 'The timer fires, finds m1 already settled and does nothing' : 'The deadline: m1 is still pending, so the timer ends it as timed out');
      if (s.answers && at === t.doneA) ev.push(s.settledAt != null ? 'A finishes m4. m1 is still pending, so it succeeds after ' + fmt(at) + ' ms'
        : at === DEADLINE ? 'A finishes m4 in the same instant, but the timer ran first, in phase 2. m4 is late: recorded, nothing settled'
          : 'A finishes m4, ' + fmt(at - DEADLINE) + ' ms after the deadline. m4 is late: recorded, nothing settled');
      const status = s.settledAt != null && at >= s.settledAt ? 'succeeded at ' + fmt(s.settledAt) + ' ms' : at >= DEADLINE && s.settledAt == null ? 'timed out at 20 ms' : 'pending';
      const state = {
        Time: fmt(at) + ' ms', 'Call m1': status,
        Timer: at < DEADLINE ? 'due at 20 ms' : s.settledAt != null ? 'fired, found m1 settled' : 'fired, ended m1',
        'Stray replies': s.late && at >= t.doneA ? 'm4, late' : 'none'
      };
      return frame(at, ev.join('. ') + '.', deadlineBody(s, cost, lost, at, end), state);
    });
  },
  start: frames => frames.length - 1,
  pace: 1800
});
})();
