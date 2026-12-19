const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules.js');
const C = require('../infinite-tst-coach.js');
const { withPage } = require('./support/page.cjs');
const { settings } = require('./support/pages.cjs');

test('Infinite TST: native physics replays two cycles, no off-route clear', () => {
  let state = C.newDrill();
  const clears = [];
  for (let i = 0; i < C.stream.length; i++) {
    const advice = C.decide(state, i);
    assert.equal(advice.kind, 'supported', 'step ' + (i + 1));
    const replay = R.replay(state, advice.actions);
    assert.equal(replay.valid, true);
    assert.equal(replay.events.length, 1);
    const event = replay.events[0];
    assert.equal(event.topOut, false);
    if (event.lines)
      clears.push([event.lines, event.spin, event.target.rotation]);
    else assert.equal(event.spin, 'none');
    state = replay.state;
    const next = C.stream[i + 7];
    if (next) state.queue.push(next);
  }
  assert.deepEqual(
    clears,
    [3, 3, 1, 1, 3, 3, 1, 1].map((r) => [3, 'full', r]),
  );
});
test('Infinite TST: abstains off-route and rejects non-TST outcomes', () => {
  const initial = C.newDrill();
  const dirty = R.createState(initial);
  dirty.board[32] =
    dirty.board[32].slice(0, 8) + '.' + dirty.board[32].slice(9);
  assert.equal(C.decide(dirty, 0).kind, 'abstain');
  const early = R.createState(initial);
  early.queue[0] = 'I';
  assert.equal(C.decide(early, 0).kind, 'abstain');
  const advice = C.decide(initial, 0);
  const event = R.replay(initial, advice.actions).events[0];
  assert.equal(C.matchesDrillLock({ ...event, spin: 'none' }, 0), false);
  assert.equal(C.matchesDrillLock({ ...event, topOut: true }, 0), false);
});
test('Infinite TST page: can play advice, keep playing off-route, undo and restart', () =>
  withPage('infinite-tst.html', { storage: settings() }, (g) => {
    const snap = () => g.window.InfiniteTst.snapshot();
    assert.match(g.element('#status').textContent, /upper Triple/);
    assert.equal(g.element('#tst-target').children.length, 4);
    g.element('#play-advice').click();
    assert.equal(snap().triples, 1);
    assert.equal(snap().lines, 3);
    g.element('#undo').click();
    assert.equal(snap().locks, 0);
    assert.equal(snap().triples, 0);

    g.element('[data-action="HD"]').click();
    assert.equal(snap().locks, 1);
    assert.equal(snap().broken, true);
    assert.match(g.element('#status').textContent, /Off the prepared route/);
    assert.equal(g.element('#play-advice').disabled, true);
    assert.equal(g.element('#tst-target').children.length, 0);
    assert.equal(g.element('[data-action="HD"]').disabled, false);

    g.element('#undo').click();
    assert.equal(snap().broken, false);
    assert.equal(g.element('#play-advice').disabled, false);
    for (let i = 0; i < C.stream.length; i++) g.element('#play-advice').click();
    assert.equal(snap().locks, C.stream.length);
    assert.equal(snap().lines, 24);
    assert.equal(snap().triples, 8);
    assert.match(g.element('#status').textContent, /Drill complete/);
    g.element('#new').click();
    assert.equal(snap().locks, 0);
    assert.equal(g.element('#play-advice').disabled, false);
  }));
