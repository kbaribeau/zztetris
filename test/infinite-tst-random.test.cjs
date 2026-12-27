'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const C = require('../infinite-tst-random');
const S = require('../infinite-tst-simulation');
const { withPage } = require('./support/page.cjs');
const { settings } = require('./support/pages.cjs');
const fixed = require('../scripts/infinite-tst-fixed20.json');
const { validate } = require('../scripts/simulate-infinite-tst.cjs');

test('TST bags use the frozen seed order and the game keeps future draws private', () => {
  validate(fixed);
  assert.throws(
    () => validate({ ...fixed, seeds: fixed.seeds.toReversed() }),
    /Changed/,
  );
  for (const seed of fixed.seeds) {
    const draw = S.generator(seed);
    for (let k = 0; k < 5; k++)
      assert.equal(Array.from({ length: 7 }, draw).sort().join(''), 'IJLOSTZ');
  }
  for (const bad of [-1, 0x100000000, 1.2, '1', NaN])
    assert.throws(() => S.generator(bad), /32-bit/);
  const initial = S.initial(S.generator(fixed.seeds[0]));
  assert.equal(initial.active.type + initial.queue.join(''), 'LZOJTSI');
  const hidden = { ...initial };
  for (const k of ['bag', 'seed', 'future', 'draw'])
    Object.defineProperty(hidden, k, {
      get() {
        throw Error(k + ' is private');
      },
    });
  const advice = C.decide(initial);
  assert.equal(advice.kind, 'supported');
  assert.deepEqual(C.decide(hidden), advice);
  assert.equal(
    C.decide({ ...initial, queue: [...initial.queue, 'T'] }).kind,
    'abstain',
  );
  assert.equal(
    C.decide({ ...initial, queue: initial.queue.slice(1) }).kind,
    'abstain',
  );
  assert.equal(C.decide({ ...initial, topOut: true }).kind, 'abstain');
  assert.equal(C.decide({ ...initial, rules: 'unknown' }).kind, 'abstain');
  assert.equal(C.decide(initial, -1).kind, 'abstain');
});

test('A setup recommendation must have a genuine native witness with exactly its predicted clear', () => {
  const draw = S.generator(fixed.seeds[0]),
    st = S.initial(draw);
  const a = C.decide(st);
  assert(C.validates(st, a));
  for (const change of [
    { actions: [] },
    { actions: [...a.actions, 'HD'] },
    { actions: ['HD'] },
    { lines: 3 },
    { role: 'spin' },
    { kind: 'abstain' },
    { target: { ...a.target, y: a.target.y - 1 } },
  ])
    assert(!C.validates(st, { ...a, ...change }));
  const bad = R.createState(st);
  bad.board[38] = '........#.';
  assert.equal(C.decide(bad).kind, 'abstain');
  const right = S.right(bad.board);
  assert.deepEqual(
    [right.cells, right.peak, right.headroom, right.holes],
    [1, 2, 18, 1],
  );
});

test('The c4 support can block native T rotation into the lower slot', () => {
  const draw = S.generator(fixed.seeds[0]);
  let state = S.initial(draw);
  for (let i = 0; i < fixed.maxLocks; i++) {
    const next = S.lock(state, C.decide(state), draw);
    state = next.after;
    if (next.event.lines) {
      assert(C.full(next.event));
      break;
    }
  }
  const reachable = (board) =>
    R.targetedPlacements(
      R.createState({ board, active: 'T' }),
      [{ type: 'T', x: 0, y: 35, rotation: 1, spin: 'full' }],
      { allowHold: false, maxNodes: C.limits.maxNativeNodes },
    ).placements.some((p) => C.full(p.event));
  assert(reachable(state.board));
  const blocked = state.board.slice();
  for (let y = 32; y < 36; y++) {
    assert.equal(blocked[y][3], '.');
    blocked[y] = blocked[y].slice(0, 3) + 'I' + blocked[y].slice(4);
  }
  assert(!reachable(blocked));
  assert.equal(C.decide({ ...state, board: blocked }, 1).kind, 'abstain');
});

test('From empty, full Triples are native, with right-side mass conserved across every lock', () => {
  const draw = S.generator(fixed.seeds.at(-1));
  let state = S.initial(draw),
    triples = 0,
    supplyTs = 0;
  for (let i = 0; i < fixed.maxLocks && triples < 8; i++) {
    const before = S.right(state.board),
      advice = C.decide(state, triples);
    assert.equal(advice.kind, 'supported');
    assert.equal(state.queue.length, 6);
    const { after, event: e, pre, post } = S.lock(state, advice, draw);
    assert(!e.topOut);
    assert.equal(
      pre.cells,
      before.cells + e.cells.filter(([x]) => x >= 4).length,
    );
    assert.equal(post.cells, pre.cells - 6 * e.lines);
    assert.equal(post.holes, 0);
    if (e.type === 'T' && e.cells.every(([x]) => x >= 4)) supplyTs++;
    if (e.lines) {
      assert(C.full(e));
      assert.equal(e.target.rotation, triples % 4 < 2 ? 1 : 3);
      triples++;
    }
    state = after;
  }
  assert.equal(triples, 8);
  assert(supplyTs > 0);
});

const page = (f) => withPage('infinite-tst.html', { storage: settings() }, f);
test('Infinite TST page keeps manual Hold on target, allows undo, repeats bags and restores the drill', () =>
  page((g) => {
    const snap = () => g.window.InfiniteTst.snapshot(),
      begin = () => g.click('#random');
    g.element('#seed').value = '4294967296';
    begin();
    assert.equal(snap().seed, null);
    assert(!g.element('#seed-error').hidden);
    const seed = fixed.seeds.at(-1);
    g.element('#seed').value = String(seed);
    begin();
    assert(g.element('#seed-error').hidden);
    assert.equal(snap().seed, seed);
    const start = JSON.stringify(snap());
    assert(g.element('#session-note').textContent.includes(String(seed)));
    assert(!g.element('#play-advice').disabled);
    g.click('#coach-toggle');
    assert.equal(snap().advice, null);
    g.click('#coach-toggle');
    const first = snap().advice;
    first.actions.length = 0;
    assert(snap().advice.actions.length > 0);
    g.click('[data-action="HD"]');
    assert(snap().broken);
    assert(g.element('#play-advice').disabled);
    g.click('#undo');
    assert.equal(JSON.stringify(snap()), start);
    let held = false;
    for (let i = 0; i < fixed.maxLocks && snap().triples < 8; i++) {
      const now = snap(),
        a = now.advice;
      assert.equal(a.kind, 'supported');
      if (!held && a.actions[0] === 'HOLD') {
        held = true;
        g.click('[data-action="HOLD"]');
        assert.deepEqual([...snap().advice.actions], [...a.actions].slice(1));
        assert.equal(snap().state.queue.length, 6);
        assert.deepEqual(snap().advice.target, a.target);
        g.click('#play-advice');
        const later = JSON.stringify(snap());
        g.click('#undo');
        assert.equal(JSON.stringify(snap()), JSON.stringify(now));
        g.click('#play-advice');
        assert.equal(JSON.stringify(snap()), later);
      } else g.click('#play-advice');
      assert.equal(snap().locks, i + 1);
      assert.equal(snap().lines, snap().triples * 3);
    }
    assert(held);
    assert.equal(snap().triples, 8);
    assert.match(g.element('#milestone').textContent, /headroom/);
    g.click('#new');
    assert.equal(JSON.stringify(snap()), start);
    g.click('#drill');
    assert.equal(snap().seed, null);
    assert.match(g.element('#status').textContent, /Build the first tower/);
  }));
