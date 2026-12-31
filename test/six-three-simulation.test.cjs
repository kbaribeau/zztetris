const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const S = require('../six-three-simulation');
const C = require('../six-three-coach');
const R = require('../st-rules');
const { withPage } = require('./support/page.cjs');
const plain = (s) => JSON.parse(JSON.stringify(s));

test('6–3 simulator: checked native lock, seeded public reveals and rejected stale proof never draw', () => {
  const draw = S.generator(2026121801),
    state = S.initial(draw);
  const advice = C.decide(C.publicState(state));
  const original = plain(state);
  let reveals = 0;
  const next = S.lock(state, advice, () => {
    reveals++;
    return draw();
  });
  assert(next.valid);
  assert.equal(next.state.queue.length, 6);
  assert.equal(reveals, next.reveals.length);
  assert.deepEqual(state, original);
  assert(C.validLayout(next.state));
  assert.deepEqual(next.event, R.replay(state, advice.path[0]).events[0]);
  const wrong = R.move(state, 'L');
  assert.equal(
    S.lock(wrong, advice, () => {
      throw Error('Unseen draw');
    }).valid,
    false,
  );
  assert.equal(
    S.lock(state, { ...advice, path: [['HD']] }, () => {
      throw Error('Unseen draw');
    }).valid,
    false,
  );
  assert.throws(() => S.generator(-1));
});

test('6–3 simulator: actual page Step/Run/Pause, stale reply, manual interruption and honest cap', async () => {
  await withPage('six-three.html', {}, (g) => {
    const workers = [];
    g.window.Worker = class {
      constructor(url) {
        assert.equal(url, 'six-three-worker.js');
        workers.push(this);
      }
      postMessage(message) {
        this.message = message;
      }
      terminate() {}
    };
    const click = (id) => g.element(id).click();
    const finish = (worker = workers.at(-1), override) =>
      worker.onmessage({
        data: {
          id: worker.message.id,
          advice: override || C.decide(plain(worker.message.state)),
        },
      });
    assert.equal(g.window.SixThree.simulation().mode, 'manual');
    assert(g.element('#sim-run').disabled);
    g.element('#run-mode').value = 'simulation';
    g.element('#sim-cap').value = '2';
    click('#new');
    const initial = plain(g.window.SixThree.snapshot());
    assert.deepEqual(initial, S.initial(S.generator(2026121801)));
    const first = workers.at(-1);
    assert.equal('seed' in first.message.state, false);
    assert.equal('future' in first.message.state, false);
    click('#sim-run');
    finish(); // A checked lock is queued but has not played yet.
    click('#restart');
    finish(first, { kind: 'abstain', reason: 'work-limit' });
    g.advance(150);
    assert.deepEqual(plain(g.window.SixThree.snapshot()), initial);
    assert.equal(g.window.SixThree.simulation().running, false);
    assert.equal(g.window.SixThree.simulation().status, 'Ready');
    assert.equal(g.window.SixThree.simulation().trace.length, 0);
    click('#sim-step');
    finish();
    g.advance(100);
    assert.equal(g.window.SixThree.simulation().locks, 1);
    assert.equal(g.window.SixThree.simulation().running, false);
    click('#sim-run');
    const beforePause = plain(g.window.SixThree.snapshot());
    click('#sim-pause');
    finish();
    g.advance(1000);
    assert.deepEqual(plain(g.window.SixThree.snapshot()), beforePause);
    click('#sim-run');
    click('[data-action="L"]');
    assert.equal(g.window.SixThree.simulation().running, false);
    const beforeStale = plain(g.window.SixThree.snapshot());
    finish(first);
    g.advance(1000);
    assert.deepEqual(plain(g.window.SixThree.snapshot()), beforeStale);
    for (let i = 0; i < 10; i++) click('[data-action="L"]');
    const atWall = plain(g.window.SixThree.snapshot());
    click('#sim-run');
    click('[data-action="L"]');
    assert.deepEqual(plain(g.window.SixThree.snapshot()), atWall);
    assert.match(
      g.element('#sim-status').textContent,
      /Paused by manual input/,
    );
    assert(g.element('#sim-pause').disabled);
    click('#new');
    click('[data-action="L"]');
    click('#sim-step');
    finish();
    g.advance(100);
    click('#undo');
    assert.deepEqual(plain(g.window.SixThree.snapshot()), initial);
    click('#new');
    click('#sim-run');
    finish();
    g.advance(100);
    finish();
    g.advance(100);
    assert.equal(g.window.SixThree.simulation().locks, 2);
    assert.match(g.element('#sim-status').textContent, /Stopped: lock cap/);
    assert.equal(g.window.SixThree.simulation().running, false);
    assert(g.element('#sim-run').disabled);
    assert(!g.element('[data-action="L"]').disabled);
    const capped = plain(g.window.SixThree.snapshot());
    g.element('#sim-seed').value = '-1';
    click('#new');
    assert.deepEqual(plain(g.window.SixThree.snapshot()), capped);
    g.element('#sim-seed').value = '2026121801';
    click('#new');
    click('#sim-run');
    finish(workers.at(-1), { kind: 'abstain', reason: 'work-limit' });
    g.advance(100);
    assert.equal(g.window.SixThree.simulation().locks, 0);
    assert.match(g.element('#sim-status').textContent, /Stopped: work-limit/);
    assert.equal(g.window.STPlanner, undefined);
  });
});

test('6–3 Restart and its shortcut replay the active simulator, ignoring draft settings', () =>
  withPage('six-three.html', {}, (g) => {
    const run = () => plain(g.window.SixThree.simulation());
    g.element('#run-mode').value = 'simulation';
    g.element('#sim-seed').value = '0';
    g.element('#sim-cap').value = '12';
    g.tap('KeyR');
    assert.equal(run().mode, 'manual');
    g.click('#new');
    const start = run();
    assert.equal(start.seed, 0);
    assert.equal(start.cap, 12);
    assert.deepEqual(g.snapshot(), S.initial(S.generator(0)));
    const play = () => {
      g.tap('ShiftLeft');
      for (let i = 0; i < 6; i++) g.tap('Space');
      return g.snapshot();
    };
    const second = play();
    g.element('#sim-seed').value = '17';
    g.element('#sim-cap').value = '8';
    g.click('#restart');
    assert.deepEqual(run(), start);
    assert.deepEqual(play(), second);
    g.tap('KeyR');
    assert.deepEqual(run(), start);
    assert.deepEqual(play(), second);
    g.click('#new');
    assert.equal(run().seed, 17);
    assert.equal(run().cap, 8);
    assert.deepEqual(g.snapshot(), S.initial(S.generator(17)));
  }));

test('6–3 simulator CLI: single seed runs and independently verifies through the actual command', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'six-simulation-'));
  const out = path.join(dir, 'run');
  try {
    execFileSync(process.execPath, [
      'scripts/simulate-six-three.cjs',
      '--seed',
      '2026121801',
      '--max-locks',
      '2',
      '--out',
      out,
    ]);
    execFileSync(process.execPath, [
      'scripts/simulate-six-three.cjs',
      '--verify',
      out,
    ]);
    const result = JSON.parse(fs.readFileSync(path.join(out, 'result.json')));
    assert.equal(result.results.length, 1);
    assert.equal(result.results[0].locks, 2);
    assert.equal(result.results[0].stop, 'lock-cap');
    assert.equal(result.milestone, false); // Single run is never a 20/20 claim.
    const trace = fs.readFileSync(path.join(out, '2026121801.jsonl'), 'utf8');
    const rows = trace.trim().split('\n').map(JSON.parse);
    rows[0].event.lines = 4;
    fs.writeFileSync(
      path.join(out, '2026121801.jsonl'),
      rows.map(JSON.stringify).join('\n') + '\n',
    );
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          ['scripts/simulate-six-three.cjs', '--verify', out],
          { stdio: 'pipe' },
        ),
      /Trace digest mismatch/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
