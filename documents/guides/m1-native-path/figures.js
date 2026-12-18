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
// The last three packages describe the planned structure of the project.
const packages = [
  ['model', ['01'], 'Represent time and check duration arithmetic.', []],
  ['engine', ['02', '03'], 'Order events and advance the virtual clock.', ['model']],
  ['resources', ['04'], 'Decide who runs, waits or gets turned away.', ['engine']],
  ['network', ['05'], 'Reserve a transmitter and schedule each arrival.', ['engine', 'model']],
  ['calls', ['06'], 'Match replies to pending calls and enforce deadlines.', ['engine', 'model']],
  ['entity', ['07'], 'Connect the services, their CPUs, links and calls.', ['resources', 'network', 'calls', 'engine', 'model']],
  ['project', ['08'], 'Read and validate the saved project.', ['model']],
  ['run', ['09'], 'Build the world and collect the results.', ['project', 'entity']],
  ['cmd/dendrite', ['10', '11'], 'Run a project from a terminal.', ['run']]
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
  'calls-model': 'V 339 H 57', 'network-model': 'V 339', 'project-model': 'V 339 H 57'
};
Book.draw('where', el => {
  const upto = el.dataset.upto || '13';
  const current = packages.find(([, steps]) => steps.includes(upto));
  const status = steps => steps[0] > '07' ? 'planned' : steps.includes(upto) ? 'current' : steps[0] > upto ? 'later' : 'built';
  const stepText = steps => (steps.length > 1 ? 'Steps ' : 'Step ') + steps.join(' and ');
  const path = name => name === 'cmd/dendrite' ? name : 'internal/' + name;
  const items = {}, rows = [];
  let nodes = '', lines = '';
  for (const [name, steps, what, deps] of packages) {
    const [x, y] = positions[name], state = status(steps);
    const parents = packages.filter(p => p[3].includes(name)).map(p => p[0]);
    const links = steps.map(s => s > '07' ? s : '<a href="#step-' + s + '">' + s + '</a>').join(' and ');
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
  rows.push(['Both', 'Services exchange a message', '07 · entity'], ['Planned', 'Projects, runs and the command line', '08–11']);
  return { html: scene('<div class="why-head">Explain a result from the events that caused it</div>' +
    '<div class="why-columns">' + columns + '</div><div class="why-end"><a href="#step-07">07 · Services</a> bring both together in the first exchange.' +
    '<br/>Planned in steps 08–11 · projects, runs and the command line</div>'), table: table(['Question', 'Idea', 'Step'], rows) };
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
})();
