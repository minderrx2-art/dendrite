/* The native path · pure drawings and experiments, rendered by Book. */
'use strict';
(function () {
const { frame, esc, table, seq } = Book.kit;
const scene = body => '<div class="scene">' + body + '</div>';
const ms = t => t + ' ms';
const list = names => names.join(', ') || 'none';
const pick = (id, label, cls = '') => '<button class="' + cls + '" data-pick="' + esc(id) + '">' + label + '</button>';
const seek = (i, active, body) => '<button data-seek="' + i + '" aria-pressed="' + active + '">' + body + '</button>';

// The package map uses the same direct imports for its lines, inspector and table.
// Packages built after the last written step would show as planned.
const WRITTEN = '13';
const packages = [
  ['model', ['01'], 'Represent time and check duration arithmetic.', []],
  ['engine', ['02', '03'], 'Order events and advance the virtual clock.', ['model']],
  ['resources', ['04'], 'Decide who runs, waits or gets turned away.', ['engine']],
  ['network', ['05'], 'Reserve a transmitter and schedule each arrival.', ['engine', 'model']],
  ['calls', ['06'], 'Match replies to pending calls and enforce deadlines.', ['engine', 'model']],
  ['entity', ['07'], 'Connect the services, their CPUs, links and calls.', ['resources', 'network', 'calls', 'engine', 'model']],
  ['project', ['08'], 'Read and validate the saved project.', ['model']],
  ['run', ['09'], 'Build the world and collect the results.', ['project', 'entity', 'calls', 'network', 'engine', 'model']],
  ['cmd/dendrite', ['10', '11'], 'Run a project from a terminal.', ['run', 'project', 'model']]
];
const uses = {
  model: 'time arithmetic', engine: 'scheduling', network: 'message delivery',
  resources: 'CPU time', calls: 'pending calls', project: 'configuration', entity: 'the simulated world', run: 'running a project'
};
const positions = {
  'cmd/dendrite': [50, 0], run: [50, 1], project: [12, 2], entity: [57, 2],
  resources: [32, 3], network: [57, 3], calls: [82, 3], engine: [43, 4], model: [57, 5]
};
// Extra paths round the outside keep the longer imports clear of intervening nodes.
const routes = {
  'entity-engine': 'H 22 V 272 H 43', 'entity-model': 'H 98 V 340 H 57',
  'calls-model': 'V 339 H 57', 'network-model': 'V 339', 'project-model': 'V 339 H 57',
  'run-calls': 'H 82 V 204', 'run-network': 'H 70 V 204 H 57', 'run-engine': 'H 22 V 272 H 43', 'run-model': 'H 98 V 340 H 57',
  'cmd/dendrite-project': 'H 12 V 136', 'cmd/dendrite-model': 'H 2 V 340 H 57'
};
Book.draw('where', el => {
  const upto = el.dataset.upto || '13';
  const current = packages.find(([, steps]) => steps.includes(upto));
  const status = steps => steps[0] > WRITTEN ? 'planned' : steps.includes(upto) ? 'current' : steps[0] > upto ? 'later' : 'built';
  const stepText = steps => (steps.length > 1 ? 'Steps ' : 'Step ') + steps.join(' and ');
  const path = name => name === 'cmd/dendrite' ? name : 'internal/' + name;
  const items = {}, rows = [];
  let nodes = '', lines = '';
  for (const [name, steps, what, deps] of packages) {
    const [x, y] = positions[name], state = status(steps);
    const parents = packages.filter(p => p[3].includes(name)).map(p => p[0]);
    const links = steps.map(s => s > WRITTEN ? s : '<a href="#step-' + s + '">' + s + '</a>').join(' and ');
    items[name] = {
      related: deps,
      text: '<strong>' + path(name) + '</strong> · ' + (steps.length > 1 ? 'Steps ' : 'Step ') + links +
        ' · ' + state + '<br/>' + what + '<br/><b>Imports</b> ' +
        (deps.map(d => d + ' for ' + uses[d]).join(', ') || 'only the standard library') +
        '<br/><b>Used by</b> ' + list(parents)
    };
    rows.push([path(name), stepText(steps), state, list(deps), what]);
    nodes += '<button data-pick="' + name + '" class="' + state + '" style="--x:' + x + '%;--y:' + (y * 68) + 'px">' +
      name + '<span>' + state + '</span></button>';
    for (const d of deps) {
      const [dx, dy] = positions[d];
      const route = routes[name + '-' + d] || ' L' + dx + ' ' + (68 * dy);
      lines += '<path data-from="' + name + '" class="' + state + '" d="M' + x + ' ' + (y * 68) + route + '"/>';
    }
  }
  const graph = '<div class="pkg-graph"><svg viewBox="0 -22 100 384" preserveAspectRatio="none" aria-hidden="true">' +
    lines + '</svg>' + nodes + '</div>';
  const full = '<div class="pkg-key">Select a package to highlight its direct imports.</div>' + graph;
  let content = full;
  if (current) {
    const [name, , what, deps] = current;
    content = '<div class="pkg-focus">' + pick(name, name, 'current') + '<div>' + what +
      '<div class="pkg-deps">Imports ' + (deps.map(d => pick(d, d)).join('') || 'only the standard library') + '</div></div></div>' +
      '<details class="pkg-more"><summary>Explore all nine packages</summary>' + full + '</details>';
  }
  return { html: scene(content), items, selected: current ? null : 'entity',
    table: table(['Package', 'Built in', 'Status', 'Direct project imports', 'Responsibility'], rows) };
});

// Two independent questions lead to the same working exchange.
Book.draw('why', () => {
  const branches = [
    ['Can we repeat the run?', [
      ['Virtual time', 'The clock jumps to each event. Sleeping would let a busy host change the timing.'],
      ['An ordered heap', 'Time, phase and sequence break ties. Without that rule, a change to the queue could turn a timeout into a success.'],
      ['One event loop', 'One loop makes every change. If services ran independently, the host could choose which one acted first.']
    ]],
    ['Where did the time go?', [
      ['Cores and a FIFO mailbox', 'Limited cores make work wait. Without a queue, the model would miss the time a request spends waiting for a turn.'],
      ['Transmission and propagation', 'A busy transmitter can delay a message before it travels. A fixed delay alone would hide that competition.'],
      ['Messages and calls with IDs', 'Each reply names its request. Without that link we could attribute the delay to a different call.']
    ]]
  ];
  const rows = [];
  const columns = branches.map(([question, parts], col) =>
    '<div><strong>' + question + '</strong>' + parts.map(([concept, explanation], i) => {
      const n = col * 3 + i + 1, step = '0' + n, pkg = packages.find(p => p[1].includes(step))[0];
      rows.push([question, concept, step + ' · ' + pkg]);
      return '<details><summary><span>' + step + ' · ' + pkg + '</span>' + concept +
        '</summary>' + explanation + ' <a href="#step-' + step + '">Open step ' + step + ' →</a></details>';
    }).join('') + '</div>').join('');
  rows.push(['Both', 'Services exchange a message', '07 · entity'], ['Then', 'Projects, runs and the command line', '08–11 · project, run, cmd/dendrite'],
    ['Evidence', 'A burst of 5,000 and the acceptance tests', '12–13']);
  return { html: scene('<div class="why-head">Explain a result from the events that caused it</div>' +
    '<div class="why-columns">' + columns + '</div><div class="why-end"><a href="#step-07">07 · Services</a> bring both together in the first exchange.' +
    '<br/><a href="#step-08">08–11</a> · a project file, runs and the command line · <a href="#step-12">12–13</a> · the evidence</div>'), table: table(['Question', 'Idea', 'Step'], rows) };
});

// The same four intervals drive the static overview and its replay.
const journey = [
  ['A sends m1', 'A starts the call. Sending is an event at 0 ms and takes no CPU time.'],
  ['m1 travels', 'm1 travels from A to B. B receives it at 1 ms.'],
  ['B works', 'B spends 1 ms on a core and sends the echo m2 at 2 ms.'],
  ['m2 travels', 'm2 reaches A at 3 ms. It matches m1, but A still has to process it.'],
  ['A works', 'A finishes at 4 ms. Two link trips and two operations took 1 ms each.']
];
Book.figure('e1', {
  title: 'The first message', label: 'Trace', start: frames => frames.length - 1, pace: 1900,
  build() {
    const rows = journey.map(([name, text], i) => [ms(i), name, text]);
    return journey.map(([name, note], k) => {
      const service = (letter, active, status) => '<div class="endpoint' + (active ? ' hot' : '') +
        '"><b>Service ' + letter + '</b><span>' + status + '</span></div>';
      const route = '<div class="roundtrip">' +
        service('A', k === 0 || k === 4, ['Send m1', 'Waiting', 'Waiting', 'Receive m2', 'Finish m2'][k]) +
        '<div class="roads"><span class="' + (k === 1 ? 'outbound' : '') + '">m1 →</span>' +
        '<span class="' + (k === 3 ? 'inbound' : '') + '">← m2</span></div>' +
        service('B', k === 2, ['Idle', 'Receive m1', 'Echo m1', 'Idle', 'Idle'][k]) + '</div>';
      const strip = journey.slice(1).map(([label], j) => seek(j + 1, j + 1 === k,
        '<span>' + j + '–' + (j + 1) + ' ms</span><strong>' + label + '</strong>')).join('');
      return frame(k, note, scene(route + '<div class="trip-edge">' + seek(0, k === 0, '◆ Send at 0 ms') +
        '<b>' + (k === 4 ? 'Succeeded at 4 ms' : 'Pending at ' + ms(k)) + '</b></div><div class="trip-strip">' + strip + '</div>'),
        { Clock: ms(k), Event: name, 'Call m1': k === 4 ? 'succeeded' : 'pending' }, { table: table(['Time', 'Event', 'Effect'], rows) });
    });
  }
});

// In this first model each service starts work as soon as the message arrives.
Book.figure('clock', {
  title: 'The clock jumps', fields: [['Propagation each way', ['1 ms', '3 ms']]],
  build([prop]) {
    const p = parseInt(prop, 10);
    const plan = [
      [0, 'A sends m1 to B'], [p, 'm1 arrives at B', 'B starts 1 ms of work.'],
      [p + 1, 'B finishes m1', 'B sends the reply m2.'], [2 * p + 1, 'm2 arrives at A', 'A starts 1 ms of work.'],
      [2 * p + 2, 'A finishes m2', 'The call succeeds. The queue is empty.']
    ];
    return Array.from({ length: plan.length + 1 }, (_, count) => {
      const [now, ran, action] = plan[count - 1] || [0, 'Nothing yet'];
      const next = plan[count], wait = next ? next[0] - now : 0;
      const note = count ? 'At ' + ms(now) + ', ' + ran + '. ' + (action || 'The link takes ' + prop + '.') :
        'One event waits at 0 ms. The loop can run it without advancing the clock.';
      const body = '<div class="clock-face"><div>Virtual clock<b>' + ms(now) + '</b>' + count +
        (count === 1 ? ' event' : ' events') + ' run · 0 s slept</div><div>Next event' + (next ? '<strong>' + ms(next[0]) + ' · ' + next[1] + '</strong>' +
          (wait ? 'Jump forward ' + ms(wait) + ' without sleeping.' : 'Run at the current instant.') :
          '<strong>Queue empty</strong>No more clock jumps.') + '</div></div>';
      return frame(now, note, scene(body), { Clock: ms(now), 'Just ran': ran, 'Future events': next ? ms(next[0]) + ' ' + next[1] : 'none' },
        { table: table(['Time', 'Event', 'Effect'], plan.map(([t, label, work]) => [ms(t), label, work || 'Send over a ' + prop + ' link.'])) });
    });
  }
});

const WIRING = [
  ['0 ms', 'A', 'calls', 'Start m1', 'calls', 'A starts a root call without using a core'],
  ['0 ms', 'calls', 'network', 'Send m1, A→B', 'network', 'The call opens only if the network accepts the send'],
  ['1 ms', 'network', 'B', 'deliver m1: a request', 'entity', 'B receives a request and asks its CPU for a core'],
  ['1–2 ms', 'B', 'B', 'Request, 1 ms, then echo', 'resources', 'B spends 1 ms on a core, then runs the echo handler'],
  ['2 ms', 'B', 'network', 'Reply m2, B→A', 'calls, network', 'B sends m2 back to A with m1 as its correlation ID'],
  ['3 ms', 'network', 'A', 'deliver m2: an answer', 'entity', 'A receives an answer. The echo handler only handles requests'],
  ['3 ms', 'A', 'calls', 'Check: m2 matches m1', 'calls', 'm2 matches m1. The call stays pending while A processes the reply'],
  ['3–4 ms', 'A', 'A', 'Continue, 1 ms', 'resources', 'A continues work it already accepted. A reply takes priority over new requests'],
  ['4 ms', 'A', 'calls', 'Settle: m1 succeeded', 'calls', 'The table checks m2 again. The call is still pending, so it succeeds at 4 ms']
];
Book.draw('wiring', () => ({
  svg: seq({ actors: ['B', 'network', 'A', 'calls'], rowH: 40, // B first, so its loop's label has room
    steps: WIRING.map(([t, from, to, what], i) => ({ from, to, label: t + ' · ' + what, reply: i >= 4 && i !== 7 && from !== 'A' })) }),
  table: table(['Time', 'Hand-off', 'Module', 'Why'], WIRING.map(([t, from, to, what, mod, why]) => [t, from === to ? from + ': ' + what : from + ' → ' + to + ': ' + what, mod, why]))
}));

// Read the same files the learner has at this point. Never open deliver's solution.
const handoffs = [
  ['entity', 'World.Call', 'return w.Calls.Start', 1],
  ['entity', 'Service.send', 'size := int64', 3],
  ['resources', 'CPU.Request', 'c.arrived = append', 2],
  ['entity', 'Echo', 'func Echo', 3],
  ['entity', 'Service.Reply', 'm, err := s.world.Calls.Reply', 5],
  ['entity', 'Service.send', 'r := w.services', 4],
  ['calls', 'Table.Check', 'func (t *Table) Check', 7],
  ['resources', 'CPU.Continue', 'c.ready = append', 2],
  ['entity', 'Service.settle', 'v, err := w.Calls.Settle', 1]
];
const paths = {
  entity: '07-services/_gaps/internal/entity/entity.go',
  calls: '06-who-answers/_gaps/internal/calls/table.go',
  resources: '04-work-waits/_gaps/internal/resources/cpu.go'
};
Book.figure('trace', {
  kind: 'plate', title: 'Follow the first call into the code', label: 'Trace', pace: 3200,
  jumps: [['1 · Send', () => 0], ['2 · Echo', () => 3], ['3 · Settle', () => 6]],
  build() {
    return WIRING.map(([at, , , action, , why], k) => {
      const [pkg, decl, find, span] = handoffs[k], stage = Math.floor(k / 3);
      const body = WIRING.map(([time, a, b, label], i) => seek(i, i === k,
        '<span>' + time + '</span><b>' + (a === b ? a : a + ' → ' + b) + '</b><span>' + label + '</span>')).join('');
      return frame(null, why + '.', scene('<div class="handoffs" data-stage="' + stage + '">' + body + '</div>'), null,
        { label: at, stage, snippet: { file: paths[pkg], decl, find, href: 'source-' + pkg, span },
          extra: 'Hand-off ' + (k + 1) + ' of 9 · ' + action + ' · ' + pkg + '.' + decl });
    });
  }
});

// The same sift-down as the Go heap. The optional snapshots exclude the
// outgoing event in the last slot and never change which child wins.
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
function heapPop(h, less, beforeSwap) {
  const n = h.length - 1;
  [h[0], h[n]] = [h[n], h[0]];
  let i = 0;
  for (; ;) {
    const j1 = 2 * i + 1; if (j1 >= n) break;
    let j = j1; const j2 = j1 + 1; if (j2 < n && less(h[j2], h[j1])) j = j2;
    if (!less(h[j], h[i])) break;
    if (beforeSwap) beforeSwap(h.slice(0, n), i, j);
    [h[i], h[j]] = [h[j], h[i]]; i = j;
  }
  return h.pop();
}
const PH = ['', 'scenario', 'expire', 'complete', 'arrive', 'admit', 'observe'];

function decision(a, b, rule) {
  if (a.at !== b.at) return ['time', ms(a.at) + ' comes before ' + ms(b.at) + '.'];
  if (rule !== 'time only' && a.ph !== b.ph)
    return ['phase', 'Same time. Phase ' + a.ph + ' (' + PH[a.ph] + ') runs before phase ' + b.ph + ' (' + PH[b.ph] + ').'];
  if (rule === 'time, phase, then sequence')
    return ['sequence', 'Same time and phase. #' + a.seq + ' was scheduled before #' + b.seq + '.'];
  return ['tie', 'The selected rule leaves these events tied. Their positions in the heap decide the order.'];
}
Book.figure('tie', {
  title: 'Who goes first at 20 ms?',
  fields: [['Order by', ['time, phase, then sequence', 'time, then phase', 'time only']],
    ['Scheduled first', ['the reply', 'the timeout']], ['Show', ['each pop', 'each pop and swap']]],
  build([rule, first, detail]) {
    const less = RULES[rule], h = [], out = [], frames = [];
    const tie = [{ at: 20, ph: 3, label: 'm2 completion' }, { at: 20, ph: 2, label: 'm1 deadline' }];
    if (first === 'the timeout') tie.reverse();
    const pushes = [{ at: 19, ph: 4, label: 'm5 arrives' }, ...tie,
      { at: 20, ph: 4, label: 'm7 arrives' }, { at: 20, ph: 4, label: 'm8 arrives' }];
    const items = {};
    pushes.forEach((e, i) => {
      e.seq = i + 1;
      heapPush(h, e, less);
      items[e.seq] = { text: '<b>#' + e.seq + ' · ' + e.label + '</b> at ' + ms(e.at) +
        ' · phase ' + e.ph + ' (' + PH[e.ph] + ') · scheduled ' + ['first', 'second', 'third', 'fourth', 'fifth'][i] };
    });
    function snapshot(q, note, swap) {
      // The earlier child is a useful comparison with the root. When the rule
      // is incomplete it can also show that the keys are indistinguishable.
      const a = swap ? q[swap[1]] : q[0];
      const b = swap ? q[swap[0]] : q[2] && less(q[2], q[1]) ? q[2] : q[1];
      const [key, why] = b ? decision(a, b, rule) : ['', a ? 'One event left.' : 'All five events have run.'];
      const node = e => pick(e.seq, '<b>' + e.label + '</b><span>' + ms(e.at) +
        ' · ' + PH[e.ph] + ' · #' + e.seq + '</span>', e === a ? 'winner' : e === b ? 'other' : '');
      const tree = '<div class="heap-tree"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
        ['M50 17 L25 50', 'M50 17 L75 50', 'M25 50 L13 84', 'M25 50 L38 84'].slice(0, Math.max(0, q.length - 1))
          .map(d => '<path d="' + d + '"/>').join('') + '</svg>' + q.map(node).join('') + '</div>';
      const order = out.map((e, i) => pick(e.seq, (i + 1) + '. ' + e.label)).join('');
      const cmp = [a, b].filter(Boolean).map(e => '<div><b>' + e.label + '</b>' +
        [ms(e.at), e.ph + ' ' + PH[e.ph], '#' + e.seq].map((v, i) => '<span class="' +
          (['time', 'phase', 'sequence'][i] === key ? 'decides' : i > rule.split(',').length - 1 ? 'unused' : '') + '">' + v + '</span>').join('') + '</div>').join('');
      const body = '<div class="heap-view"><div><b>' + (swap ? 'Repair the heap' : 'Heap · root runs next') + '</b>' +
        (q.length ? tree : '<div class="empty-heap">Empty heap</div>') + '</div><div><b>Run order</b>' + order + '</div></div>' +
        '<div class="compare"><div><b>' + (swap ? 'Swap these' : 'Compare') + '</b><span>Time</span><span>Phase</span><span>Seq.</span></div>' +
        cmp + '</div><div class="verdict">' + why + '</div>';
      const state = { Rule: rule, Heap: list(q.map(e => e.label)), 'Run order': list(out.map(e => e.label)) };
      frames.push(frame(null, note, scene(body), state, { items, label: swap ? 'swap' : out.length ? 'pop ' + out.length : 'scheduled',
        table: table(['Run', 'Event', 'Time', 'Phase', 'Sequence'], pushes.map(e =>
          [out.includes(e) ? out.indexOf(e) + 1 : 'waiting', e.label, ms(e.at), PH[e.ph], e.seq])) }));
    }
    snapshot(h, 'Select an event to inspect its key. The first pop removes m5 at 19 ms, leaving four events tied at 20 ms.');
    while (h.length) {
      const e = h[0];
      out.push(e);
      heapPop(h, less, detail === 'each pop and swap' ? (q, i, j) => {
        snapshot(q, 'After removing ' + e.label + ', swap ' + q[i].label + ' with its earlier child, ' + q[j].label + '.', [i, j]);
      } : null);
      const winner = out.find(x => x.ph === 2 || x.ph === 3);
      let note = 'Pop ' + out.length + ' · ' + e.label + ' at ' + ms(e.at) + '.';
      if (e.ph === 2) note += winner === e ? ' The pending call times out.' : ' The call has already succeeded. The timer does nothing.';
      if (e.ph === 3) note += winner === e ? ' The reply wins under this rule.' : ' The deadline already ended the call.';
      if (!h.length) {
        const arrivals = out.filter(x => x.ph === 4 && x.at === 20).map(x => x.label.slice(0, 2));
        note = (winner.ph === 2 ? 'The deadline won. The reply was late.' : 'The reply won. This breaks the deadline rule.') +
          ' Arrivals ran in order ' + arrivals.join(' → ') + (rule === 'time, phase, then sequence' ? ' because sequence broke the tie.' : ' because of the heap layout.');
      }
      snapshot(h, note);
    }
    return frames;
  }
});

// All jobs in this experiment need one millisecond. Keep a record after
// completion so a reader can still select a job and reconstruct its wait.
const burst = '6 at 0 ms', priority = '2 at 0 ms + 3 replies';
const arrivals = {
  [burst]: [6], '3 every ms, from 0 to 3 ms': [3, 3, 3, 3],
  '2 every ms, from 0 to 3 ms': [2, 2, 2, 2], [priority]: [2]
};
Book.figure('mailbox', {
  title: 'Where does work wait?',
  fields: [['Cores', ['2', '1', '4']], ['Mailbox places', ['2', '0', '1', '4']], ['Requests arrive', Object.keys(arrivals)]],
  presets: [['Priority example', ['1', '1', priority]], ['Original burst', ['2', '2', burst]]],
  build([coreCount, capacity, pattern]) {
    const jobs = [], cores = Array(+coreCount).fill(null), queue = [], frames = [];
    const plan = arrivals[pattern], replies = pattern === priority ? 3 : 0;
    const ids = group => list(group.map(j => j.id));
    const status = j => j.rejected ? 'rejected' : j.done ? 'finished' : j.start != null ? 'running' : j.queued ? 'waiting' : 'arrived';
    const wait = (j, t) => j.rejected ? 'no place' : ms((j.start ?? t) - j.at);
    function snapshot(t, phase, note, incoming = []) {
      const items = {}, rows = [];
      for (const j of jobs) {
        const times = j.rejected ? 'Rejected on arrival. No core or mailbox place was free.' : j.start != null ?
          'Waited ' + wait(j, t) + '. Started on core ' + j.core + ' at ' + ms(j.start) + '. ' +
          (j.done ? 'Finished at ' : 'Due at ') + ms(j.start + 1) + '.' : 'Waited ' + wait(j, t) + ' so far.';
        items[j.id] = { text: '<b>' + j.id + ' · ' + (j.reply ? 'reply' : 'request') + '</b> arrived at ' + ms(j.at) + '. ' + times };
        rows.push([j.id, ms(j.at), wait(j, t), j.start == null ? '–' : ms(j.start), j.done ? ms(j.start + 1) : '–', status(j)]);
      }
      const started = jobs.filter(j => j.start != null).length;
      const done = jobs.filter(j => j.done), rejected = jobs.filter(j => j.rejected);
      const group = (name, body) => '<div><b>' + name + '</b>' + body + '</div>';
      const chip = (j, text = '') => pick(j.id, '<b>' + j.id + '</b>' + text, status(j));
      const slots = (array, title, render) => array.map((j, i) => j ? render(j, i) : '<span>' + title + '</span>').join('');
      const places = Array.from({ length: +capacity }, (_, i) => queue[i]);
      const phaseName = ['Before the run', '3 · Complete', '4 · Arrive', '5 · Admit'];
      const stage = '<div class="phase-line"><b>' + (phase ? ms(t) : 'Ready') + '</b>' +
        phaseName.slice(1).map((s, i) => '<span class="' + (phase === i + 1 ? 'current' : '') + '">' + s + '</span>').join('') + '</div>';
      const board = '<div class="cpu-grid">' +
        group(phase === 3 ? 'Decisions' : 'Arrivals', incoming.map(j =>
          chip(j, ' · ' + (j.reply ? 'reply' : status(j)))).join('') || '<span>None</span>') +
        group('FIFO · ' + queue.length + '/' + capacity, slots(places, 'Free place', j => chip(j, ' · since ' + ms(j.at))) || '<span>No places</span>') +
        group('Cores', slots(cores, 'Idle', j => chip(j, ' · until ' + ms(j.start + 1)))) + '</div>';
      const log = [done, rejected].map((group, i) => group.length ?
        '<div class="job-log">' + (i ? 'Rejected' : 'Finished') + group.map(j => chip(j)).join('') + '</div>' : '').join('');
      const counts = '<div class="cpu-counts">' + started + ' started · ' + done.length + ' finished · ' +
        rejected.length + ' rejected · ' + queue.length + ' waiting</div>';
      const state = { Clock: phase ? ms(t) : 'before the run', Phase: phaseName[phase], Cores: ids(cores.filter(Boolean)),
        Mailbox: ids(queue), Finished: ids(done), Rejected: ids(rejected) };
      frames.push(frame(t, note, scene(stage + board + counts + log), state, {
        label: phase ? ms(t) + ' · ' + phaseName[phase].split(' · ')[1] : 'before', items,
        table: rows.length ? table(['Job', 'Arrived', 'Wait', 'Started', 'Finished', 'Status'], rows) : ''
      }));
    }
    snapshot(0, 0, replies ? 'Two requests arrive together. A reply arrives at each of 1, 2 and 3 ms. Watch r2.' :
      plan.reduce((a, b) => a + b) + ' requests will arrive. Each needs a core for 1 ms. Follow a job to see how long it waits.');
    let n = 0;
    for (let t = 0; t < plan.length || t <= replies || queue.length || cores.some(Boolean); t++) {
      const finished = cores.filter(Boolean);
      for (const j of finished) { j.done = true; cores[j.core - 1] = null }
      if (finished.length) snapshot(t, 1, 'Finished ' + ids(finished) + '. The cores are free for admission.');
      const incoming = Array.from({ length: plan[t] || 0 }, () => ({ id: 'r' + (++n), at: t }));
      if (t > 0 && t <= replies) incoming.push({ id: 'c' + t, reply: true, at: t });
      jobs.push(...incoming);
      if (incoming.length) snapshot(t, 2, 'New work at ' + ms(t) + ' · ' + ids(incoming) + '. Admission waits for all arrivals at this instant.', incoming);
      if (!queue.length && !incoming.length) continue;
      const run = [], refused = [], waiting = [];
      function start(j) {
        const i = cores.indexOf(null);
        j.start = t; j.core = i + 1; cores[i] = j; run.push(j);
      }
      // This workload supplies at most one continuation per instant.
      for (const j of incoming) if (j.reply) start(j);
      while (queue.length && cores.includes(null)) start(queue.shift());
      for (const j of incoming) {
        if (j.reply) continue;
        if (cores.includes(null)) start(j);
        else if (queue.length < +capacity) { queue.push(j); waiting.push(j); j.queued = true }
        else { j.rejected = true; refused.push(j) }
      }
      const actions = ['Start ' + run.map(j => j.id + (j.queued ? ' after ' + wait(j, t) : '')).join(', ') + '.'];
      if (waiting.length) actions.push('Queue ' + ids(waiting) + '.');
      if (refused.length) actions.push('Reject ' + ids(refused) + '. No room to wait.');
      if (run[0].reply && queue.length) actions.push('The reply has priority over ' + queue[0].id + '.');
      snapshot(t, 3, actions.join(' '), incoming);
    }
    const waited = jobs.filter(j => j.queued);
    frames.at(-1).note += waited.length ? ' ' + waited.length + ' waited. The longest wait was ' +
      ms(Math.max(...waited.map(j => j.start - j.at))) + '.' : ' Nobody waited.';
    return frames;
  }
});

// One scale for all the rows in a frame. A mark denotes an instant, a bar
// denotes elapsed time. The short labels fit even at ten ticks on a phone.
function timeline(rows, now, end, deadline) {
  const pos = n => (100 * n / end) + '%';
  const ticks = Array.from({ length: end + 1 }, (_, t) => '<span class="' + (now === t ? 'now' : '') + '">' + t + '</span>').join('');
  const axis = '<div class="track"><b>Time · ms</b><div class="ticks">' + ticks + '</div></div>';
  const bar = ([from, to, label, colour, short]) => {
    if (to <= from) return '';
    return '<span class="interval ' + colour + '" style="left:' + pos(from) + ';width:' + pos(to - from) + '">' +
      '<span>' + label + '</span><i>' + (short || label) + '</i></span>';
  };
  return '<div class="time-chart" style="--now:' + pos(now) + ';--unit:' + pos(1) + '">' + axis +
    rows.map(([name, spans, id]) => '<div class="track">' + (id ? pick(id, name) : '<b>' + name + '</b>') +
      '<div class="rail">' + spans.map(bar).join('') +
      (deadline != null ? '<span class="limit" style="left:' + pos(deadline) + '"></span>' : '') + '</div></div>').join('') + '</div>';
}

Book.figure('link', {
  title: 'When does a message arrive?',
  fields: [['Bandwidth', ['1,000,000 B/s', '500,000 B/s', 'unlimited']], ['Propagation', ['2 ms', '1 ms']], ['m3 goes', ['B to A', 'A to B']]],
  build([bw, prop, way]) {
    const tx = bw === 'unlimited' ? 0 : 1000 / parseInt(bw.replace(/,/g, ''), 10) * 1000, p = parseInt(prop, 10);
    const free = { 'A→B': 0, 'B→A': 0 }, items = {};
    const hops = ['A→B', 'A→B', way === 'B to A' ? 'B→A' : 'A→B'].map((dir, i) => {
      const id = 'm' + (i + 1), start = free[dir], finish = start + tx, arrive = finish + p;
      free[dir] = finish;
      items[id] = { text: '<b>' + id + ' · ' + dir + '</b> &nbsp; ' + ms(start) + ' waiting + ' + ms(tx) +
        ' transmitting + ' + ms(p) + ' travelling. Arrival at <b>' + ms(arrive) + '</b>.' };
      return { id, dir, start, finish, arrive };
    });
    const grid = table(['Message', 'Wait', 'Transmit', 'Propagate', 'Arrival'], hops.map(h =>
      [h.id + ' ' + h.dir, ms(h.start), ms(tx), ms(p), ms(h.arrive)]));
    const end = Math.max(...hops.map(h => h.arrive));
    const times = [...new Set(hops.flatMap(h => [h.start, h.finish, h.arrive]))].sort((a, b) => a - b);
    const rows = Object.keys(free).map(dir => [dir + ' wire', hops.filter(h => h.dir === dir).map(h =>
      [h.start, h.finish, h.id, 'send'])]);
    for (const h of hops) rows.push([h.id + ' ' + h.dir,
      [[0, h.start, 'Wait', 'wait', 'W'], [h.start, h.finish, 'Send', 'send', 'S'], [h.finish, h.arrive, 'Travel', 'travel', 'T']], h.id]);
    return times.map(t => {
      const events = [], state = {};
      for (const h of hops) {
        const { id, dir, start, finish, arrive } = h;
        state[id + ' ' + dir] = t < start ? 'waiting until ' + ms(start) : t < finish ? 'transmitting until ' + ms(finish) :
          t < arrive ? 'travelling until ' + ms(arrive) : 'arrived at ' + ms(arrive);
        if (tx && t === finish) events.push(id + ' releases the ' + dir + ' wire.');
        if (tx && t === start) events.push(id + ' starts transmitting ' + dir + '.');
        if (t === arrive) events.push(id + ' arrives at ' + dir.at(-1) + '.');
      }
      const note = t === end ? 'Arrivals · ' + hops.map(h => h.id + ' at ' + ms(h.arrive)).join(', ') + '.' :
        !tx ? 'Unlimited bandwidth makes transmission instantaneous. All three messages start travelling at once.' :
        'At ' + ms(t) + ', ' + events.join(' ');
      const caption = '<div class="track-head"><b>Link reservations · ' + ms(t) + '</b><span>3 × 1,000 B sent at 0 ms</span></div>';
      const key = '<div class="track-key"><b>W</b> Wait <b>S</b> Send <b>T</b> Travel · Select a message</div>';
      return frame(t, note, scene(caption + timeline(rows, t, end) + key), state, { items, selected: 'm2', table: grid });
    });
  }
});

// One frame per instant. Within it, resolve expiry, completions and arrivals
// in that order. Each frame owns a snapshot of the call and its elapsed work.
Book.figure('deadline', {
  title: 'Who ends the call?', range: { field: 0, min: 2, initial: 10 },
  fields: [['Timeout', Array.from({ length: 9 }, (_, i) => ms(i + 2))],
    ["B's work", ['1 ms', '2 ms', '3 ms']], ['B answers', ['once', 'never', 'twice']]],
  presets: [['Success', ['5 ms', '1 ms', 'once'], true], ['Completion tie', ['4 ms', '1 ms', 'once'], true],
    ['Arrival tie', ['3 ms', '1 ms', 'once'], true], ['No answer', ['5 ms', '1 ms', 'never'], true],
    ['Duplicate', ['10 ms', '1 ms', 'twice'], true]],
  build([timeout, work, answers]) {
    const deadline = parseInt(timeout, 10), sent = 1 + parseInt(work, 10);
    const replies = answers === 'never' ? [] : answers === 'twice' ? [sent, sent + 1] : [sent];
    const end = Math.max(deadline, sent, ...replies.map(t => t + 1));
    const times = [...new Set([0, 1, sent, deadline, ...replies.flatMap(t => [t, t + 1, t + 2])])].sort((a, b) => a - b);
    const frames = [], log = [];
    let status = 'pending', ended, started, wasted = 0;
    for (const t of times) {
      const events = [];
      function record(phase, text) {
        log.push([ms(t), phase, text]);
        events.push([phase, text]);
      }
      if (t === deadline && !ended) {
        status = 'timed out'; ended = t;
        record('2 · Expire', 'The deadline ends m1. A gives up.');
      }
      if (started != null && t === started + 1) {
        if (!ended) {
          status = 'succeeded'; ended = t;
          record('3 · Complete', 'A finishes m2 while m1 is pending. The call succeeds.');
        } else {
          wasted = 1;
          record('3 · Complete', 'A finishes m2 too late. Its 1 ms of work was wasted.');
        }
      }
      if (t === sent && !replies.length) record('3 · Complete', 'B finishes m1 without answering.');
      replies.forEach((at, i) => {
        if (at === t) record('3 · Complete', i ? 'B sends a second answer, m3.' : 'B finishes m1 and sends m2.');
      });
      if (t === 0) record('4 · Arrive', 'A sends m1 with a deadline at ' + timeout + '.');
      if (t === 1) record('4 · Arrive', 'B receives m1 and starts ' + work + ' of work.');
      replies.forEach((at, i) => {
        if (at + 1 !== t) return;
        if (!ended) {
          started = t;
          record('4 · Arrive', 'm2 matches m1. A starts processing it. The call is still pending.');
        } else record('4 · Arrive', 'A drops m' + (i + 2) + (status === 'timed out' ? ' as late.' : ' as a duplicate.') + ' No CPU time is used.');
      });
      if (!events.length) continue;
      const span = (a, b, label, style, short) => [a, Math.min(t, b), label, style, short];
      const rows = [
        ['A → B', [span(0, 1, 'm1', 'travel')]],
        ['B works', [span(1, sent, 'm1', 'work')]],
        ['B → A', replies.map((at, i) => span(at, at + 1, 'm' + (i + 2), i ? 'wait' : 'travel'))],
        ['A works', started == null ? [] : [span(started, started + 1, wasted ? 'Lost' : 'm2', wasted ? 'lost' : 'work', wasted ? '×' : 'm2')]],
        ['Call open', [span(0, ended || t, '', 'open')]]
      ];
      const result = status + (ended ? ' at ' + ms(ended) : '');
      const head = '<div class="track-head"><b class="' + (wasted || status === 'timed out' ? 'failure' : ended ? 'success' : '') +
        '">m1 · ' + result + '</b><span class="deadline-label">┆ Deadline ' + timeout + '</span></div>';
      const details = '<div class="race"><b>At ' + ms(t) + '</b>' + events.map(([phase, text]) =>
        '<div><b>' + phase + '</b><span>' + text + '</span></div>').join('') + '</div>';
      const state = { 'The call': result, Deadline: timeout, 'A spent': ms(started == null ? 0 : Math.min(t - started, 1)), 'Wasted CPU time': ms(wasted) };
      const note = 'At ' + ms(t) + ' · ' + events.map(e => e[1]).join(' ');
      frames.push(frame(t, note, scene(head + timeline(rows, t, end, deadline) + details +
        '<div class="cpu-counts">A spent ' + state['A spent'] + ' · Wasted ' + ms(wasted) + ' · Links 1 ms each way</div>'),
        state, { table: table(['Time', 'Phase', 'Event'], log) }));
    }
    return frames;
  }
});
// The same edits and messages as TestEachMistakeIsNamed and
// TestUnlinkedWorkloadIsValid in project_test.go. Lines count from 1.
const PAIR = `version: 1
run: {mode: fixed, duration: 10ms, seed: 42, speed: 1}
entities:
  - {id: A, type: compute}
  - {id: B, type: compute}
links:
  - {id: ab, from: A, to: B, latency: 1ms}
workloads:
  - {at: 0ms, from: A, to: B, op: echo, payload: {text: hello}}
scenario: []
assertions:
  - {entity: B, at: 4ms, property: status, expected: running}`;
const B_LINE = '  - {id: B, type: compute}\n';
const MISTAKES = {
  'None': [[], [], '', '', 'The minimal pair from the specification. Every key is known, every name resolves and every instant fits in the run.'],
  'Misspelt field': [[['latency: 1ms', 'latncy: 1ms']], [7], 'read', 'line 7: field latncy not found in type project.Link',
    'A link has no field called latncy. Reading stops before the checker can guess what was meant.'],
  'Bare number': [[['latency: 1ms', 'latency: 1']], [7], 'read', 'line 7: duration "1" needs a unit, such as 0ms or 5ms',
    'Go would read a bare 1 as one nanosecond. Duration\u2019s UnmarshalYAML refuses it instead.'],
  'Repeated key': [[['latency: 1ms', 'latency: 1ms, latency: 2ms']], [7], 'read', 'line 7: mapping key "latency" already defined at line 7',
    'Which latency was meant? The decoder refuses to choose.'],
  'Duplicate entity': [[[B_LINE, B_LINE + B_LINE]], [6], 'check', 'entities[2].id: "B" is already an entity',
    'The file reads cleanly. The checker finds two services with one name, so a link to B could mean either.'],
  'Unknown entity': [[['to: B, op', 'to: C, op']], [9], 'check', 'workloads[0].to: unknown entity "C"',
    'No entity is called C, so the request has nowhere to go.'],
  'Late assertion': [[['at: 4ms', 'at: 12ms']], [12], 'check', 'assertions[0].at: 12 ms is after the run ends at 10 ms',
    'A run of 10 ms never reaches 12 ms, so this assertion could never be checked.'],
  'Unlinked workload': [[[B_LINE, B_LINE + '  - {id: C, type: compute}\n'], ['to: B, op', 'to: C, op']], [6, 10], '', '',
    'Every name exists, so the project is valid. A and C have no link, so the network will refuse the send at 0 ms. The run counts that as a result.']
};
Book.figure('project', {
  title: 'Will this project run?', start: frames => frames.length - 1, pace: 1700,
  fields: [['Mistake', Object.keys(MISTAKES)]],
  presets: [['Reading fails', ['Bare number'], true], ['Checking fails', ['Unknown entity'], true], ['Valid, then refused', ['Unlinked workload'], true]],
  build([choice]) {
    const [edits, marks, stage, message, why] = MISTAKES[choice];
    let src = PAIR;
    for (const [from, to] of edits) src = src.replace(from, to);
    const lines = src.split('\n');
    const file = '<ol class="yaml-file">' + lines.map((text, i) => '<li class="' +
      (marks.includes(i + 1) ? (stage ? 'bad' : 'changed') : '') + '"><code>' + esc(text) + '</code></li>').join('') + '</ol>';
    const ok = '<b class="pass">✓</b>', no = '<b class="fail">✗</b>', skip = '<b class="notrun">–</b>';
    const results = [
      [stage === 'read' ? no : ok, '1 · Read', stage === 'read' ? message : 'Every key is a known field and every value has the right kind.'],
      [stage === 'read' ? skip : stage === 'check' ? no : ok, '2 · Check', stage === 'read' ? 'Not reached. A file that cannot be read is not checked.' :
        stage === 'check' ? message : 'Every name is valid and unique, every reference resolves, every instant fits in the run.'],
      [stage ? no : ok, 'Result', stage ? 'Exit status 2. Nothing runs.' : 'Valid. The run can start.']
    ];
    const rows = results.map(([mark, name, text]) => [name, mark === ok ? 'passes' : mark === no ? 'fails' : 'not reached', text]);
    return results.map((_, k) => {
      const stages = '<div class="stages">' + results.map(([mark, name, text], i) =>
        '<div class="' + (i === k ? 'now' : i > k ? 'later' : '') + '">' + mark + '<b>' + name + '</b>' +
        (i <= k ? '<span>' + esc(text) + '</span>' : '') + '</div>').join('') + '</div>';
      const note = k < 2 ? results[k][1] + ': ' + results[k][2] : results[2][2] + ' ' + why;
      return frame(null, note, scene('<div class="loader">' + file + stages + '</div>'),
        { Mistake: choice, Stage: results[k][1], Outcome: results[k][2] },
        { label: results[k][1], table: table(['Stage', 'Outcome', 'Message'], rows) });
    });
  }
});
// The first message by phase. Values follow TestAssertionSeesTheWholeInstant
// in run_test.go, which runs the real project.
const PAIR_EVENTS = [
  [0, 4, 'The workload sends m1. Call m1 opens.'],
  [1, 4, 'm1 arrives at B.'], [1, 5, 'B starts on m1.'],
  [2, 3, 'B finishes m1 and sends m2.'],
  [3, 4, 'm2 arrives at A. It matches m1, which stays pending.'], [3, 5, 'A starts on m2.'],
  [4, 3, 'A finishes m2. Call m1 succeeds.']
];
const EXPECT = { succeeded: '1', pending: '0', status: 'running' };
Book.figure('observe', {
  title: 'What does a check at this instant see?', range: { field: 0, min: 0, initial: 4 },
  fields: [['Check at', Array.from({ length: 7 }, (_, i) => ms(i))], ['Property', ['succeeded', 'pending', 'status']],
    ['The check runs', ['last at its instant', 'first at its instant']]],
  presets: [['Arrived, not settled', ['3 ms', 'succeeded', 'last at its instant'], true],
    ['Settled', ['4 ms', 'succeeded', 'last at its instant'], true], ['Checked too early', ['4 ms', 'succeeded', 'first at its instant'], true]],
  build([when, property, order]) {
    const t = parseInt(when, 10), last = order === 'last at its instant';
    const steps = PAIR_EVENTS.filter(e => e[0] === t).map(([, phase, text]) => ({ phase, text }));
    const check = { phase: last ? 6 : 0, check: true };
    const plan = last ? [...steps, check] : [check, ...steps];
    const observed = done => {
      if (property === 'status') return 'running';
      const opened = t > 0 || done.some(e => e.text.startsWith('The workload'));
      const settled = t > 4 || done.some(e => e.text.includes('succeeds'));
      return String(property === 'succeeded' ? +settled : +(opened && !settled));
    };
    const rows = [['A → B', [[0, Math.min(t, 1), 'm1', 'travel']]], ['B works', [[1, Math.min(t, 2), 'm1', 'work']]],
      ['B → A', [[2, Math.min(t, 3), 'm2', 'travel']]], ['A works', [[3, Math.min(t, 4), 'm2', 'work']]],
      ['Call m1', [[0, Math.min(t, 4), t < 4 ? 'pending' : 'succeeded', 'open']]]];
    const label = property === 'status' ? 'A’s status' : 'A’s ' + property + ' calls';
    return plan.map((step, k) => {
      const done = plan.slice(0, k + 1).filter(e => !e.check);
      const seen = observed(done);
      const name = p => p === 0 ? 'Before any phase' : p + ' · ' + PH[p][0].toUpperCase() + PH[p].slice(1);
      const list = '<div class="race"><b>At ' + ms(t) + '</b>' + plan.map((e, i) =>
        '<div class="' + (i === k ? 'now' : i > k ? 'later' : '') + '"><b>' + (e.check ? (last ? '6 · Observe' : 'First') : name(e.phase)) +
        '</b><span>' + (e.check ? 'The check reads ' + label + '.' : e.text) + '</span></div>').join('') + '</div>';
      const verdict = seen === EXPECT[property] ? 'held' : 'fails: expected ' + EXPECT[property];
      const read = step.check ? '<div class="check-read"><b class="' + (seen === EXPECT[property] ? 'success' : 'failure') + '">' +
        label + ' = ' + seen + '</b> · ' + verdict + '</div>' : '';
      const note = step.check ? 'At ' + ms(t) + ' the check reads ' + label + ' = ' + seen + ', and ' + verdict + '.' :
        'At ' + ms(t) + ', ' + name(step.phase).toLowerCase() + ': ' + step.text;
      return frame(t, note, scene('<div class="track-head"><b>The first message · ' + ms(t) + '</b><span>The check expects ' +
        EXPECT[property] + '</span></div>' + timeline(rows, t, 6) + list + read),
        { Instant: ms(t), Step: step.check ? 'the check' : name(step.phase), Observed: step.check ? seen : '–' },
        { label: ms(t) + ' · ' + (k + 1) + ' of ' + plan.length, table: table(['Order', 'Phase', 'What happens'],
          plan.map((e, i) => [String(i + 1), e.check ? 'check' : name(e.phase), e.check ? 'reads ' + label + ': ' + observed(plan.slice(0, i + 1).filter(x => !x.check)) : e.text])) });
    });
  }
});
// What a command can produce, and the exit code it gets. The cases and codes
// follow TestExitCodes in cmd/dendrite/cli_test.go; the rungs follow exitCode.
const OUTCOMES = {
  'Passed': ['passed', 'nil', 'dendrite test examples/pair'],
  'An assertion failed': ['failed', 'nil', 'dendrite test examples/early'],
  'Invalid project': ['none', 'project.yaml: workloads[0].to: unknown entity "C"', 'dendrite validate examples/broken'],
  'Engine limit': ['none', 'A calls B ×300000 at 0 ms: engine: limit reached: 500000 pending events', 'dendrite test on a burst of 300,000'],
  'Interrupted': ['interrupted', 'context canceled', 'Ctrl-C during a run'],
  'Interrupted after a failed assertion': ['interrupted', 'context canceled', 'Ctrl-C after an assertion failed']
};
const RUNGS = [
  ['Interrupted?', 'The report’s status is interrupted.', 'The run was not interrupted.', 130, 'An interrupted run proves nothing.', ([s]) => s === 'interrupted'],
  ['Cannot run?', 'The error wraps project.ErrInvalid.', 'Nothing says the project cannot run.', 2, 'Fix the project or the command line.', ([, e]) => e.startsWith('project.yaml')],
  ['Any other error?', 'err is not nil.', 'err is nil.', 3, 'Dendrite itself failed, so there are no results.', ([, e]) => e !== 'nil'],
  ['An assertion failed?', 'The report’s status is failed.', 'The status is not failed.', 1, 'The run is sound, and the system it models missed a goal.', ([s]) => s === 'failed'],
  ['Otherwise', 'Nothing went wrong.', '', 0, 'Success.', () => true]
];
Book.figure('exits', {
  title: 'Which exit code does a script see?', start: frames => frames.length - 1, pace: 1400,
  fields: [['What happened', Object.keys(OUTCOMES)]],
  presets: [['Assertion failed', ['An assertion failed'], true], ['Invalid project', ['Invalid project'], true],
    ['Ctrl-C after a failure', ['Interrupted after a failed assertion'], true]],
  build([what]) {
    const out = OUTCOMES[what];
    const stop = RUNGS.findIndex(r => r[5](out));
    const code = RUNGS[stop][3];
    const produced = '<div class="produced"><b>What the command produced</b><div class="pairs"><span>Report status</span><code>' +
      esc(out[0]) + '</code><span>Error</span><code>' + esc(out[1]) + '</code></div><p>' + esc(out[2]) + '</p></div>';
    const rows = RUNGS.slice(0, stop + 1).map(([q, yes, no, c], i) => [q, i === stop ? 'yes → exit ' + c : 'no', i === stop ? yes : no]);
    return RUNGS.slice(0, stop + 1).map((_, k) => {
      const ladder = '<div class="stages">' + RUNGS.map(([q, yes, no, c], i) => {
        const mark = i > k || i > stop ? '<b class="notrun">–</b>' : i === stop ? '<b class="fail">→</b>' : '<b class="pass">no</b>';
        return '<div class="' + (i === k ? 'now' : i > k ? 'later' : '') + '">' + mark + '<b>' + q + '</b>' +
          (i <= k ? '<span>' + esc(i === stop ? yes + ' Exit ' + c + '.' : no) + '</span>' : '') + '</div>';
      }).join('') + '</div>';
      const done = k === stop;
      const result = done ? '<div class="check-read"><b class="' + (code === 0 ? 'success' : 'failure') + '">exit ' + code + '</b> · ' +
        esc(RUNGS[stop][4]) + (code === 0 ? ' A script’s <code>&amp;&amp;</code> runs the next command.' :
        ' A script’s <code>&amp;&amp;</code> stops here, and CI marks the job failed.') + '</div>' : '';
      const note = done ? 'Exit ' + code + '. ' + RUNGS[stop][4] : RUNGS[k][0] + ' No. ' + RUNGS[k][2];
      return frame(null, note, scene('<div class="loader">' + produced + ladder + '</div>' + result),
        { 'What happened': what, Question: RUNGS[k][0], Exit: done ? String(code) : '–' },
        { label: done ? 'exit ' + code : RUNGS[k][0], table: table(['Question', 'Answer', 'Test'], rows) });
    });
  }
});
// Ctrl-C during the burst row, as TestCtrlCStopsTheRun drives it. The quoted
// lines are checked against interrupt.go and interrupt_test.go.
const HANDSHAKE = 'dendrite: interrupted; stopping at the next event, Ctrl-C again to quit at once';
const STOPPED = 'interrupted after 0 ms: 0 of 5000 calls succeeded, 5000 in flight at most';
const CTRLC = [
  [0, 'You press Ctrl-C', 'The terminal asks the operating system to send SIGINT, signal 2, to the process.'],
  [2, 'Inside the burst row', 'The loop is running one event: the row that sends 5,000 requests. It is writing a line to stdout, which is full, so it waits.'],
  [0, 'SIGINT arrives', 'Go’s runtime catches it and puts it on the sigs channel, as signal.Notify asked.'],
  [1, 'Stop, cancel, say so', 'signal.Stop lets a second Ctrl-C end the process. cancel() marks ctx as done. Then stderr: ' + HANDSHAKE],
  [2, 'The event finishes', 'The loop never noticed. It finishes the row: all 5,000 requests are sent, and their calls are open.'],
  [2, 'The check between events', 'Before the next event the loop reads ctx.Err(), finds it cancelled and returns.'],
  [2, 'Every open call is ended', 'Run calls Interrupt on the table of calls: 5,000 lines such as “A ends m1: interrupted after 0 ms”.'],
  [2, 'The report so far', 'stdout: ' + STOPPED + '. stderr: dendrite: interrupted, so nothing was proved.'],
  [2, 'Exit 130', 'exitCode sees the interrupted status first. main calls stop, then os.Exit(130).']
];
const LANES = ['Outside the program', 'Signal goroutine', 'Main goroutine · the loop'];
Book.figure('ctrlc', {
  kind: 'plate', title: 'What happens on Ctrl-C', label: 'Ctrl-C', pace: 2600,
  jumps: [['1 · The signal', () => 0], ['2 · The cancel', () => 3], ['3 · The stop', () => 5]],
  build() {
    const rows = CTRLC.map(([lane, what, text]) => [what, LANES[lane], text]);
    return CTRLC.map(([lane, what, text], k) => {
      const grid = '<div class="lanes"><div class="lane-heads">' + LANES.map((l, i) => '<b class="' + (i === lane ? 'now' : '') + '">' + l + '</b>').join('') + '</div>' +
        CTRLC.map(([l, w, t], i) => '<div class="lane-row ' + (i === k ? 'now' : i > k ? 'later' : '') + '" style="--lane:' + (l + 1) + ';--row:' + (i + 2) + '"><b>' + esc(w) + '</b>' +
          (i <= k ? '<span>' + esc(t) + '</span>' : '') + '<small>' + LANES[l] + '</small></div>').join('') + '</div>';
      return frame(null, what + '. ' + text, scene(grid),
        { Step: (k + 1) + ' of ' + CTRLC.length, Goroutine: LANES[lane], 'Touches the world': lane === 2 && k >= 4 ? 'yes' : 'no' },
        { label: (k + 1) + ' · ' + what, table: table(['Step', 'Where', 'What happens'], rows) });
    });
  }
});
// A's calls at each instant: pending, succeeded, failed, timed out. The
// same rows as the instants table in examples_test.go.
const BURST_ROWS = [
  ['burst', '0ms', 5000, 0, 0, 0], ['burst', '1ms', 5000, 0, 0, 0], ['burst', '2ms', 5000, 0, 0, 0],
  ['burst', '3ms', 4999, 0, 1, 0], ['burst', '1999ms', 3003, 0, 1997, 0], ['burst', '2000ms', 0, 0, 1997, 3003],
  ['roomy', '0ms', 5000, 0, 0, 0], ['roomy', '1ms', 5000, 0, 0, 0], ['roomy', '4ms', 4999, 1, 0, 0],
  ['roomy', '1999ms', 3004, 1996, 0, 0], ['roomy', '2000ms', 0, 1996, 0, 3004]
];
const BURST_SEEN = {};
for (const [dir, at, pending, succeeded, failed, timedout] of BURST_ROWS) (BURST_SEEN[dir] ||= {})[at] = { pending, succeeded, failed, timedout };
// The 5,000-request burst, instant by instant. A's counts follow
// TestCallsOverTime in examples_test.go; the result reads each example's
// recorded report.
const BURSTS = {
  '100 places (the default)': ['burst', [
    ['0ms', 'The burst row is one event. It sends 5,000 requests, and 5,000 calls open: every one is in flight.'],
    ['1ms', 'All 5,000 requests reach B. One takes B’s core and 100 wait in its mailbox. B turns the other 4,899 away at once, each with a failure answer.'],
    ['2ms', 'The 4,899 failure answers reach A. A has one core and spends 1 ms on every answer, failures included, so they wait their turn.'],
    ['3ms', 'A finishes its first answer: a failure. B’s first reply arrives now, behind thousands of failures in A’s queue.'],
    ['1999ms', 'A has worked through 1,997 failures, one per millisecond. B’s 101 replies are still waiting behind the rest.'],
    ['2000ms', 'The deadline. Every call still open times out, the 101 that B answered among them. A goes on working through answers nobody waits for until 5,002 ms.']
  ]],
  '6,000 places': ['roomy', [
    ['0ms', 'The same burst: 5,000 calls in flight.'],
    ['1ms', 'All 5,000 reach B, and B keeps every one: one on its core and 4,999 waiting. Nothing is turned away.'],
    ['4ms', 'B finished the first request at 2 ms. Its reply reached A at 3 ms, and A finishes it now: the first success.'],
    ['1999ms', 'B serves one request per millisecond, and A finishes each reply 2 ms after B: 1,996 successes so far.'],
    ['2000ms', 'The deadline ends the 3,004 calls still open. B goes on working until 5,001 ms, and its 3,003 later replies are dropped when they reach A.']
  ]]
};
const BURST_RECORDS = { burst: 'go run ./cmd/dendrite test examples/burst --json', roomy: 'go run ./cmd/dendrite test examples/roomy --json' };
const OUTCOME_KEYS = [['Pending', 'pending'], ['Succeeded', 'succeeded'], ['Failed', 'failed'], ['Timed out', 'timedout']];
Book.figure('burst', {
  title: 'Where do 5,000 calls go?', start: frames => frames.length - 1, pace: 2400,
  fields: [['B’s mailbox', Object.keys(BURSTS)]],
  presets: [['Default mailbox', ['100 places (the default)'], true], ['Room for all', ['6,000 places'], true]],
  build([mailbox]) {
    const [dir, moments] = BURSTS[mailbox];
    const rep = Book.record(BURST_RECORDS[dir]);
    const n = v => Number(v).toLocaleString('en-US');
    const steps = moments.map(([at, note]) => ({ at, note, counts: null }));
    // Counts at each instant, as the Go test observes them.
    const seen = BURST_SEEN[dir];
    for (const st of steps) st.counts = seen[st.at];
    const c = rep.calls;
    steps.push({ at: 'end', counts: { pending: c.incomplete, succeeded: c.succeeded, failed: c.failed, timedout: c.timed_out },
      note: 'The run ends at ' + n(rep.ended_ns / 1e6) + ' ms. ' + n(c.succeeded) + ' succeeded, ' + n(c.failed) + ' failed and ' +
        n(c.timed_out) + ' timed out; ' + n(c.wasted) + ' answers were processed after their calls had ended. Peak in flight: ' + n(c.peak_in_flight) + '.' });
    const rows = steps.map(st => [st.at === 'end' ? 'End' : ms(parseInt(st.at, 10)), ...OUTCOME_KEYS.map(([, k]) => n(st.counts[k]))]);
    return steps.map((st, k) => {
      const when = st.at === 'end' ? 'the end' : ms(parseInt(st.at, 10));
      const bar = '<div class="callbar">' + OUTCOME_KEYS.map(([label, key]) => st.counts[key] ?
        '<span class="' + key + '" style="width:' + (st.counts[key] / 50) + '%" title="' + label + ' ' + n(st.counts[key]) + '"></span>' : '').join('') + '</div>';
      const key = '<div class="callkey">' + OUTCOME_KEYS.map(([label, k]) => '<span class="' + k + '"><i></i>' + label + ' <b>' + n(st.counts[k]) + '</b></span>').join('') + '</div>';
      const extra = st.at === 'end' ? '<div class="check-read">Peak in flight <b>' + n(c.peak_in_flight) + '</b> · wasted <b>' + n(c.wasted) + '</b> · assertion “A has 5000 pending at 0 ms” ' +
        (rep.assertions[0].passed ? 'held' : 'failed') + '</div>' : '';
      const state = Object.fromEntries([['Instant', when], ...OUTCOME_KEYS.map(([label, key]) => [label, n(st.counts[key])])]);
      return frame(null, st.note, scene('<div class="track-head"><b>A’s 5,000 calls · ' + when + '</b><span>B’s mailbox: ' + mailbox + '</span></div>' + bar + key + extra),
        state, { label: st.at === 'end' ? 'End' : when, table: table(['Instant', ...OUTCOME_KEYS.map(([l]) => l)], rows) });
    });
  }
});
})();
