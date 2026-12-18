// Check the teaching examples against the timelines in the Go tests. Markup
// validation alone cannot catch a missed deadline or a reversed pair of events.
import assert from 'node:assert/strict';

export function checkNativeFigures(book) {
  const { clock, e1, trace, tie, mailbox, link, deadline, project, observe, exits, ctrlc, burst: burstLab } = book.figures;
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

  // A Go file's source with its string concatenations joined.
  const joined = file => book.gen.sources[file].replace(/"\s*\+\s*"/g, '');

  // Check direct Go imports, excluding test harnesses and exercise copies.
  const imports = new Map();
  for (const [file, text] of Object.entries(book.gen.sources)) {
    const pkg = file.match(/^\d\d-[^/]+\/(?:internal\/(\w+)|(cmd\/dendrite))\/[^/]+\.go$/)?.slice(1).find(Boolean);
    if (!pkg || file.endsWith('_test.go')) continue;
    if (!imports.has(pkg)) imports.set(pkg, new Set());
    for (const [, name] of text.matchAll(/"dendrite\/internal\/([^"]+)"/g)) imports.get(pkg).add(name);
  }
  assert.equal(imports.size, 9);
  for (const upto of ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13']) {
    const map = book.draws.where({ dataset: { upto } });
    for (const [pkg, deps] of imports) assert.deepEqual(new Set(map.items[pkg].related), deps, pkg);
    assert.equal(map.html.includes('class="pkg-focus"'), upto < '12'); // evidence steps show every package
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

  // Every lab diagnostic is one that TestEachMistakeIsNamed expects, and
  // only the two clean projects run.
  const tests = book.gen.sources['08-projects/internal/project/project_test.go'];
  for (const mistake of project.fields[0][1]) {
    const frames = project.build([mistake]);
    const valid = frames.at(-1).state.Outcome === 'Valid. The run can start.';
    assert.equal(valid, mistake === 'None' || mistake === 'Unlinked workload', mistake);
    if (valid) continue;
    const failed = frames.slice(0, 2).map(f => f.state.Outcome).find(o => tests.includes(o));
    assert.ok(failed, mistake + ': no diagnostic in the lab matches project_test.go');
  }

  // The observe lab reads what TestAssertionSeesTheWholeInstant expects of
  // the real run, row for row.
  const runTests = book.gen.sources['09-runs/internal/run/run_test.go'];
  const rows = [...runTests.matchAll(/\{"(\d+)ms", "(\w+)", "(\w+)"\}/g)];
  assert.ok(rows.length >= 8);
  for (const [, at, property, observed] of rows) {
    const end = observe.build([at + ' ms', property, 'last at its instant']).at(-1);
    assert.equal(end.state.Observed, observed, property + ' at ' + at + ' ms');
  }
  // Run first at 4 ms, the check misses the settlement.
  assert.equal(observe.build(['4 ms', 'succeeded', 'first at its instant'])[0].state.Observed, '0');

  // The exits lab gives each outcome the code TestExitCodes expects of
  // exitCode, with the cases named alike.
  const exitSrc = book.gen.sources['10-command/cmd/dendrite/exit.go'];
  const codes = Object.fromEntries([...exitSrc.matchAll(/(exit\w+)\s+= (\d+)/g)].map(m => [m[1], m[2]]));
  const cliTests = book.gen.sources['10-command/cmd/dendrite/cli_test.go'];
  const body = cliTests.slice(cliTests.indexOf('func TestExitCodes'), cliTests.indexOf('func dendrite('));
  const want = Object.fromEntries([...body.matchAll(/\{"([^"]+)",[\s\S]*?(exit[A-Z]\w*),/g)].map(m => [m[1], codes[m[2]]]));
  assert.equal(Object.keys(want).length, 7);
  // Its engine failure is the one the acceptance tests provoke.
  const limitError = 'A calls B ×300000 at 0 ms: engine: limit reached: 500000 pending events';
  assert.ok(joined('13-acceptance/acceptance/acceptance_test.go').includes('"dendrite: ' + limitError + '"'));
  assert.ok(exits.build(['Engine limit'])[0].body.includes(limitError));
  for (const what of exits.fields[0][1]) {
    const end = exits.build([what]).at(-1);
    assert.equal(end.state.Exit, want[what.toLowerCase()], what);
  }

  // The Ctrl-C figure quotes the handler's line and the interrupted run's
  // summary exactly as the code prints and the test expects them.
  const frames = ctrlc.build([]).map(f => f.note).join(' ');
  const handshake = 'dendrite: interrupted; stopping at the next event, Ctrl-C again to quit at once';
  const stopped = 'interrupted after 0 ms: 0 of 5000 calls succeeded, 5000 in flight at most';
  assert.ok(joined('11-interrupt/cmd/dendrite/interrupt.go').includes('"' + handshake + '"'));
  assert.ok(joined('11-interrupt/cmd/dendrite/interrupt_test.go').includes('"' + stopped + '"'));
  assert.ok(frames.includes(handshake) && frames.includes(stopped));

  // The burst lab shows, instant by instant, what TestCallsOverTime observes
  // in the real runs, and ends with each example's recorded report.
  const burstTests = book.gen.sources['12-burst/examples/examples_test.go'];
  const observed = [...burstTests.matchAll(/\{"(burst|roomy)", "(\d+)ms", "(\d+)", "(\d+)", "(\d+)", "(\d+)"\}/g)];
  assert.equal(observed.length, 11);
  const shown = new Set();
  for (const room of burstLab.fields[0][1]) {
    const frames = burstLab.build([room]);
    const dir = room.startsWith('100') ? 'burst' : 'roomy';
    for (const f of frames.slice(0, -1)) {
      const at = f.state.Instant.replace(' ms', '');
      const row = observed.find(m => m[1] === dir && m[2] === at);
      assert.ok(row, dir + ' at ' + at + ' ms is not in TestCallsOverTime');
      const counts = ['Pending', 'Succeeded', 'Failed', 'Timed out'].map(k => f.state[k].replace(/,/g, ''));
      assert.deepEqual(counts, row.slice(3), dir + ' at ' + at + ' ms');
      shown.add(dir + at);
    }
    const end = frames.at(-1).state;
    const calls = book.gen.records['go run ./cmd/dendrite test examples/' + dir + ' --json'].calls;
    assert.deepEqual(['Succeeded', 'Failed', 'Timed out'].map(k => Number(end[k].replace(/,/g, ''))),
      [calls.succeeded, calls.failed, calls.timed_out], dir + ' at the end');
  }
  assert.equal(shown.size, observed.length);
}
