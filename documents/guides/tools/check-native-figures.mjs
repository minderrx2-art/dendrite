// Check the teaching examples against the timelines in the Go tests. Markup
// validation alone cannot catch a missed deadline or a reversed pair of events.
import assert from 'node:assert/strict';

export function checkNativeFigures(book) {
  const { clock, e1, trace, tie, mailbox, link, deadline } = book.figures;
  const times = frames => Array.from(frames, f => f.time);
  assert.deepEqual(times(e1.build()), [0, 1, 2, 3, 4]);
  assert.deepEqual(times(clock.build(['1 ms']).slice(1)), [0, 1, 2, 3, 4]);
  assert.deepEqual(times(clock.build(['3 ms']).slice(1)), [0, 3, 4, 7, 8]);
  const steps = trace.build();
  assert.deepEqual(Array.from(steps, f => f.label),
    ['0 ms', '0 ms', '1 ms', '1–2 ms', '2 ms', '3 ms', '3 ms', '3–4 ms', '4 ms']);
  for (const f of steps) {
    assert.match(f.snippet.file, /\/_gaps\//);
    assert.ok(book.snippetLines(f.snippet).lines.length);
    assert.notEqual(f.snippet.decl, 'World.deliver');
  }

  // Check direct Go imports, excluding test harnesses and exercise copies.
  const imports = new Map();
  for (const [file, text] of Object.entries(book.gen.sources)) {
    const pkg = file.match(/^\d\d-[^/]+\/internal\/(\w+)\/[^/]+\.go$/)?.[1];
    if (!pkg || file.endsWith('_test.go')) continue;
    if (!imports.has(pkg)) imports.set(pkg, new Set());
    for (const [, name] of text.matchAll(/"dendrite\/internal\/([^"]+)"/g)) imports.get(pkg).add(name);
  }
  assert.equal(imports.size, 6);
  for (const upto of ['01', '02', '03', '04', '05', '06', '07', '13']) {
    const map = book.draws.where({ dataset: { upto } });
    for (const [pkg, deps] of imports) assert.deepEqual(new Set(map.items[pkg].related), deps, pkg);
    assert.equal(map.html.includes('class="pkg-focus"'), upto !== '13');
  }

  const order = settings => tie.build(settings).at(-1).state['Run order'];
  for (const rule of tie.fields[0][1]) for (const first of tie.fields[1][1]) {
    const result = order([rule, first, 'each pop']);
    assert.equal(order([rule, first, 'each pop and swap']), result);
    if (rule === 'time, phase, then sequence') {
      assert.equal(result, 'm5 arrives, m1 deadline, m2 completion, m7 arrives, m8 arrives');
    }
  }
  assert.notEqual(order(['time only', 'the reply']), order(['time only', 'the timeout']));

  // TestBurstIntoTwoCores and TestRepliesCanDelayTheOldestRequest.
  const burst = mailbox.build(['2', '2', mailbox.fields[2][1][0]]);
  assert.equal(burst[2].state.Cores, 'r1, r2');
  assert.equal(burst[2].state.Mailbox, 'r3, r4');
  assert.equal(burst[2].state.Rejected, 'r5, r6');
  const priority = mailbox.build(mailbox.presets[0][1]);
  assert.deepEqual(Array.from(priority.filter(f => f.state.Phase.includes('Admit')), f => f.state.Cores),
    ['r1', 'c1', 'c2', 'c3', 'r2']);
  assert.equal(priority.at(-1).time, 5);
  assert.match(priority.at(-1).items.r2.text, /Waited 4 ms/);

  // The return direction owns a different transmitter. Unlimited bandwidth
  // removes transmission and waiting while preserving propagation.
  for (const bw of link.fields[0][1]) for (const p of link.fields[1][1]) for (const dir of link.fields[2][1]) {
    const tx = { '1,000,000 B/s': 1, '500,000 B/s': 2, unlimited: 0 }[bw];
    const end = link.build([bw, p, dir]).at(-1);
    const expected = [1, 2, dir === 'B to A' ? 1 : 3].map(n => 'arrived at ' + (n * tx + parseInt(p)) + ' ms');
    assert.deepEqual(Object.values(end.state), expected);
  }

  // A must finish strictly before expiry. Only work already started can be wasted.
  for (const d of deadline.fields[0][1]) for (const cost of deadline.fields[1][1]) for (const answer of deadline.fields[2][1]) {
    const frames = deadline.build([d, cost, answer]);
    const arrival = answer === 'never' ? Infinity : 2 + parseInt(cost);
    const due = parseInt(d), success = arrival + 1 < due;
    const outcome = success ? 'succeeded at ' + (arrival + 1) + ' ms' : 'timed out at ' + d;
    const end = frames.at(-1);
    assert.equal(end.state['The call'], outcome);
    assert.ok(end.body.includes(outcome));
    assert.equal(end.state['Wasted CPU time'], arrival + 1 === due ? '1 ms' : '0 ms');
    assert.equal(end.state['A spent'], arrival < due ? '1 ms' : '0 ms');
    if (answer === 'twice') assert.ok(end.note.includes(success ? 'duplicate' : 'late'));
    for (const f of frames) {
      if (f.time < Math.min(arrival + 1, due)) assert.equal(f.state['The call'], 'pending');
    }
  }
}
