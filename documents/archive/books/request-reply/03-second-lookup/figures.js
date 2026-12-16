// Figures for lesson 03 · Why is the second lookup faster?
'use strict';
(function () {
const { tx, svg, box, arrow, seq, frame, C } = Book.kit;

// ---------------------------------------------------------------- the app's three waits
Book.draw('waits', () => {
  let g = '';
  const wait = (x, y, title, sub) => box(x, y, 176, 60, title + '\n' + sub, { size: 15, fill: C.panel, stroke: C.ice });
  const done = (x, y, title, sub) => box(x, y, 168, 60, title + '\n' + sub, { size: 15, fill: C.hot, stroke: C.orange });
  g += box(20, 40, 150, 60, 'request m2\nfrom lb', { size: 15 });
  g += wait(222, 40, 'waits for', 'cache get');
  g += done(632, 40, 'answer lb', 'with the hit');
  g += wait(222, 186, 'waits for', 'db read');
  g += wait(428, 186, 'waits for', 'cache set');
  g += done(632, 186, 'answer lb', 'with the kept value');
  g += arrow(170, 70, 220, 70, { color: C.ice, label: 'ask', labelColor: C.gray, size: 13 });
  g += arrow(398, 70, 630, 70, { color: C.mint, label: 'hit', labelColor: C.gray, size: 13 });
  g += arrow(310, 100, 310, 184, { color: C.ice });
  g += tx(320, 140, 'miss: ask the database', C.gray, 13);
  g += arrow(398, 216, 426, 216, { color: C.ice });
  g += tx(400, 262, 'value: ask the cache to store it, and keep it', C.gray, 13, 'middle');
  g += arrow(604, 216, 630, 216, { color: C.mint });
  g += tx(618, 262, 'stored', C.gray, 13, 'middle');
  return svg(g, 280);
});

// ---------------------------------------------------------------- the lookup, step by step
// Each step is one handler run in main.go, at the time it completes.
const cold = [
  [0, 'client', 'lb', 'm1 get', false, 'The client sends m1 to the balancer. Sending at a scheduled instant costs the client nothing.', { decl: '(*World).emit', find: 'w.send(Message{', span: 2 }],
  [2, 'lb', 'app1', 'm2 get', false, 'lb finishes m1 and asks app1, whose turn it is. That is a new call, m2, with its own ID. lb files a step under m2 so that the answer can find m1.', { decl: '(*World).handle', find: 'case "lb":', span: 4 }],
  [4, 'app1', 'cache', 'm3 get', false, 'app1 tries the cache first and files a step under m3: waiting for cache get, on behalf of m2.', { decl: '(*World).ask', find: 's.pending[child.ID]', span: 1 }],
  [6, 'cache', 'app1', 'm4 miss', true, 'Nothing is stored under user:42, so the cache answers miss.', { decl: '(*Cache).get', find: 'if !ok || now >= e.expires', span: 4 }],
  [8, 'app1', 'db', 'm5 read', false, 'app1 takes the step filed under m3. A miss, so it asks the database and files a new step.', { decl: '(*World).resume', find: 'w.ask(app, "db", "read"', span: 1 }],
  [14, 'db', 'app1', 'm6 Alice', true, 'A database read costs 5 ms, the longest piece of work on the path.', { decl: '(*World).handle', find: 'case "db":', span: 3 }],
  [16, 'app1', 'cache', 'm7 set Alice', false, 'app1 asks the cache to store Alice. The step under m7 keeps the value, because the acknowledgement will not carry it.', { decl: '(*World).resume', find: 'case "db read":', span: 2 }],
  [18, 'cache', 'app1', 'm8 stored', true, 'The cache stores user:42 until 18 + 100 = 118 ms and acknowledges.', { decl: '(*World).handle', find: 'until := w.cache.set', span: 3 }],
  [20, 'app1', 'lb', 'm9 Alice', true, 'Only now does app1 answer m2, with the value it kept.', { decl: '(*World).resume', find: 'case "cache set":', span: 2 }],
  [22, 'lb', 'client', 'm10 Alice', true, 'lb takes the step filed under m2 and answers m1 with the same value.', { decl: '(*World).complete', find: 'if s.Name == "lb"', span: 2 }],
  [24, 'client', null, 'settles m1 · 24 ms', false, 'The client settles m1 after 24 ms: ten link crossings of 1 ms, and 14 ms of work, 5 of them in the database.', { decl: '(*World).settle', find: 'delete(w.sent', span: 3 }]
];
const warm = [
  [40, 'client', 'lb', 'm11 get', false, 'The second request leaves at 40 ms, on a new trace.', { decl: '(*World).emit', find: 'w.send(Message{', span: 2 }],
  [42, 'lb', 'app2', 'm12 get', false, "It is app2's turn. app2 has never seen user:42, but the cache is shared.", { decl: '(*World).handle', find: 'case "lb":', span: 4 }],
  [44, 'app2', 'cache', 'm13 get', false, 'app2 tries the cache first, as app1 did.', { decl: '(*World).ask', find: 's.pending[child.ID]', span: 1 }],
  [46, 'cache', 'app2', 'm14 hit Alice', true, 'user:42 is valid until 118 ms, so the cache answers hit.', { decl: '(*Cache).get', find: 'return e.value, true', span: 1 }],
  [48, 'app2', 'lb', 'm15 Alice', true, 'A hit is answered at once. The database never hears of this request.', { decl: '(*World).resume', find: 'if reply.Hit', span: 4 }],
  [50, 'lb', 'client', 'm16 Alice', true, 'lb relays the answer to m11.', { decl: '(*World).complete', find: 'if s.Name == "lb"', span: 2 }],
  [52, 'client', null, 'settles m11 · 12 ms', false, 'The client settles m11 after 12 ms: six crossings and six 1 ms pieces of work. The database read, the store and their four crossings were the other 12 ms.', { decl: '(*World).settle', find: 'delete(w.sent', span: 3 }]
];
Book.figure('lookup', {
  title: 'One lookup, one handler run at a time', kind: 'plate', listing: 'listing-ask',
  fields: [['Request', ['cold, sent at 0 ms', 'warm, sent at 40 ms']]],
  build([which]) {
    const steps = which.startsWith('cold') ? cold : warm, app = which.startsWith('cold') ? 'app1' : 'app2';
    const drawn = steps.map(([, from, to, label, reply]) => to ? { from, to, label, reply } : { from, note: label });
    return steps.map(([t, , , , , note, snippet], k) =>
      frame(t, note, seq({ actors: ['client', 'lb', app, 'cache', 'db'], steps: drawn, active: k, progressive: true, rowH: 34 }), null, { snippet }));
  },
  start: frames => frames.length - 1, // print shows the whole path; Reset or Play steps through it
  pace: 2000
});
})();
