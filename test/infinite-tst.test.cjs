const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../st-rules.js');
const C = require('../infinite-tst-coach.js');
const { withPage } = require('./support/page.cjs');
const { settings } = require('./support/pages.cjs');

test('Infinite TST: empty start replays the first four reference Triples', () => {
  let state = C.newDrill();
  assert.ok(state.board.every((row) => row === '..........'));
  assert.equal(C.stream.length % 7, 0);
  for (let i = 0; i < C.stream.length; i += 7)
    assert.equal(
      C.stream
        .slice(i, i + 7)
        .sort()
        .join(''),
      'IJLOSTZ',
    );
  const reference = require('../references/infinite-tst/IkI7pnpRIrg.json');
  const load = vm.runInNewContext(
    fs.readFileSync(require.resolve('../tetris-fumen.js'), 'utf8'),
    { window: {}, console },
  );
  const { Field } = load(2);
  const field = Field.create();
  const clears = [];
  for (let i = 0; i < C.stepCount; i++) {
    const advice = C.decide(state, i);
    assert.equal(advice.kind, 'supported', 'step ' + (i + 1));
    const replay = R.replay(state, advice.actions);
    assert.equal(replay.valid, true);
    assert.equal(replay.events.length, 1);
    const event = replay.events[0];
    assert.equal(event.topOut, false);
    const p = reference.placements[i];
    const mino = Field.create();
    mino.fill(p.operation);
    const expected = [];
    for (let y = 0; y < 23; y++)
      for (let x = 0; x < 10; x++)
        if (mino.at(x, y) !== '_') expected.push([x, 39 - y]);
    assert.deepEqual(R.cells(event.target).sort(), expected.sort());
    assert.equal(event.lines, p.cleared_rows.length);
    field.fill(p.operation);
    field.clearLine();
    for (let y = 0; y < 23; y++)
      assert.equal(
        replay.state.board[39 - y],
        Array.from({ length: 10 }, (_, x) => field.at(x, y))
          .join('')
          .replaceAll('_', '.'),
      );
    if (event.lines)
      clears.push([i + 1, event.lines, event.spin, event.target.rotation]);
    else assert.equal(event.spin, 'none');
    state = replay.state;
    const next = C.stream[i + 7];
    if (next) state.queue.push(next);
  }
  assert.deepEqual(clears, [
    [21, 3, 'full', 1],
    [23, 3, 'full', 1],
    [35, 3, 'full', 3],
    [39, 3, 'full', 3],
  ]);
  assert.equal(state.queue.length, 6);
  assert.match(C.decide(state, C.stepCount).reason, /complete/);
});
test('Infinite TST: abstains off-route and rejects mismatched outcomes', () => {
  const initial = C.newDrill();
  const dirty = R.createState(initial);
  dirty.board[32] =
    dirty.board[32].slice(0, 8) + 'I' + dirty.board[32].slice(9);
  assert.equal(C.decide(dirty, 0).kind, 'abstain');
  const early = R.createState(initial);
  early.queue[0] = 'Z';
  assert.equal(C.decide(early, 0).kind, 'abstain');
  const advice = C.decide(initial, 0);
  const event = R.replay(initial, advice.actions).events[0];
  assert.equal(C.matchesDrillLock({ ...event, spin: 'full' }, 0), false);
  assert.equal(C.matchesDrillLock({ ...event, topOut: true }, 0), false);
});
test('Infinite TST page: can play advice, keep playing off-route, undo and restart', () =>
  withPage('infinite-tst.html', { storage: settings() }, (g) => {
    const snap = () => g.window.InfiniteTst.snapshot();
    assert.match(g.element('#status').textContent, /Build the first tower/);
    assert.equal(g.element('#tst-target').children.length, 4);
    assert.ok(snap().state.board.every((row) => row === '..........'));
    for (const action of snap().advice.actions)
      g.element(`[data-action="${action}"]`).click();
    assert.equal(snap().locks, 1);
    assert.equal(snap().broken, false);
    assert.equal(snap().triples, 0);
    assert.equal(snap().lines, 0);
    g.element('#undo').click();
    assert.equal(snap().locks, 0);
    assert.equal(snap().triples, 0);

    g.element('[data-action="HD"]').click();
    assert.equal(snap().locks, 1);
    assert.equal(snap().broken, true);
    assert.match(g.element('#status').textContent, /Off the checked route/);
    assert.equal(g.element('#play-advice').disabled, true);
    assert.equal(g.element('#tst-target').children.length, 0);
    assert.equal(g.element('[data-action="HD"]').disabled, false);

    g.element('#undo').click();
    assert.equal(snap().broken, false);
    assert.equal(g.element('#play-advice').disabled, false);
    for (let i = 0; i < C.stepCount; i++) g.element('#play-advice').click();
    assert.equal(snap().locks, C.stepCount);
    assert.equal(snap().lines, 12);
    assert.equal(snap().triples, 4);
    assert.match(g.element('#status').textContent, /Drill complete/);
    assert.equal(g.element('#play-advice').disabled, true);
    assert.equal(g.element('[data-action="HD"]').disabled, false);
    g.element('#new').click();
    assert.equal(snap().locks, 0);
    assert.ok(snap().state.board.every((row) => row === '..........'));
    assert.equal(g.element('#play-advice').disabled, false);
  }));
