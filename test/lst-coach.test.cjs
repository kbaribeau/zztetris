'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const R = require('../st-rules.js'),
  C = require('../lst-coach.js'),
  P = require('../lst-practice.js');
const fixed = require('../scripts/lst-fixed20.json');
const {
  validate,
  label,
  terminal,
  replayKeys,
  summary,
} = require('../scripts/simulate-lst.cjs');

test('LST uses the frozen, ordered development panel and real seven-bags', () => {
  validate(fixed);
  assert.throws(
    () => validate({ ...fixed, seeds: fixed.seeds.toReversed() }),
    /Changed/,
  );
  for (const invalid of [-1, 0x100000000, 1.5, '123', NaN])
    assert.throws(() => P.generator(invalid), /32-bit/);
  for (const seed of fixed.seeds) {
    const draw = P.generator(seed);
    for (let i = 0; i < 5; i++)
      assert.equal(Array.from({ length: 7 }, draw).sort().join(''), 'IJLOSTZ');
  }
  assert.equal(
    Array.from({ length: 21 }, P.generator(0, true)).join(''),
    'ZIOLTSJJTIOLSZSILTJOZ',
  );
  assert.equal(
    Array.from({ length: 7 }, P.generator(2856131948)).join(''),
    'ZTJOLSI',
  );
});

test('LST accepts the live pose and six previews and never reads hidden supply', () => {
  const g = P.session(2856131948),
    hidden = { ...g.state, queue: g.state.queue.slice() };
  const trap = {
    get() {
      assert.fail('Future supply was read');
    },
  };
  for (const key of ['seed', 'draw', 'future', 'bag', 'demo', 'streamCursor'])
    Object.defineProperty(hidden, key, trap);
  Object.defineProperty(hidden.queue, 6, trap);
  const q = C.request(hidden, g.score);
  assert.deepEqual(q, C.request(g.state, g.score));
  assert.equal(q.state.queue.length, 6);
  assert.deepEqual(Object.keys(q.progress).sort(), [
    'doubles',
    'otherLines',
    'quads',
  ]);
  assert.deepEqual(C.decide(hidden, g.score), C.decide(g.state, g.score));
  q.state.queue[0] = 'O';
  assert.equal(g.state.queue[0], 'T');
  assert.equal(
    C.decide({ ...g.state, queue: g.state.queue.slice(0, 5) }).reason,
    'state',
  );
  assert.equal(C.decide({ ...g.state, topOut: true }).reason, 'state');
});

test('A first Hold is an actual separate decision with zero locks and a new public request', () => {
  const g = P.session(2856131948),
    initial = g.state,
    swap = C.decide(g.state, g.score);
  assert.equal(swap.kind, 'reveal');
  assert.deepEqual(swap.actions, ['HOLD']);
  assert(!g.play({ ...swap, actions: ['HOLD', 'HD'] }));
  assert(g.play(swap));
  assert.equal(g.seen, 8);
  assert.equal(g.score.locks, 0);
  assert.equal(g.state.hold, 'Z');
  assert.equal(g.state.active.type, 'T');
  assert.equal(g.state.queue.join(''), 'JOLSIS');
  assert(!g.play(swap));
  const first = C.decide(g.state, g.score);
  assert.equal(first.role, 'bridge');
  assert.equal(first.actions[0], 'HOLD');
  assert(
    !g.play({ ...first, path: [first.actions] }),
    'cannot leave the tuck unpaid',
  );
  assert(g.input('HOLD'));
  assert.equal(g.seen, 8);
  const suffix = C.advance(g.state, first, 'HOLD', g.score);
  assert.deepEqual(suffix.target, first.target);
  assert.deepEqual(suffix.actions, first.actions.slice(1));
  assert(g.play(suffix));
  assert.equal(g.score.locks, 1);
  assert.equal(g.score.wastedAt, null);
  assert(g.undo());
  assert.deepEqual(g.state, initial);
  assert.equal(g.seen, 7);
  assert(g.play(swap));
  assert(g.play(first));
  const roles = [];
  while (g.score.locks < 8) {
    const advice = C.decide(g.state, g.score);
    roles.push([advice.role, advice.target.type]);
    assert(g.play(advice));
  }
  assert(roles.some(([role, t]) => role === 'tuck' && t === 'I'));
  assert.equal(g.score.tLocks, 1);
  assert.equal(g.score.doubles, 1);
});

test('FOUR opening order leads to a real hook, zigzag, hook and a paid tall roof', () => {
  const g = P.session(0, true),
    manual = P.session(0, true);
  const spins = [],
    narrow = [],
    roofs = [];
  for (let n = 1; n <= 57; n++) {
    const a = C.decide(g.state, g.score);
    assert.equal(a.kind, 'supported');
    assert(C.validates(g.state, a, g.score));
    if (n === 54 || n === 56) {
      const cut = { ...a, path: [a.actions], expect: Number(n === 56) };
      assert(!g.play(cut), 'must replay the actual O lift after a tall roof');
    }
    if (a.role === 'narrow') narrow.push([n, a.target.type]);
    if (a.role === 'roof') roofs.push(a.target.type);
    assert.equal(replayKeys(manual, a.actions), 1);
    assert(g.play(a));
    assert.deepEqual(g.state, manual.state);
    const e = g.state.lastEvent;
    if (e.type === 'T') {
      assert.equal(e.spin, 'full');
      assert.equal(e.lines, 2);
      spins.push([n, a.phase]);
    }
    if (n === 57) {
      assert.equal(a.role, 'lift');
      assert.equal(e.type, 'O');
      assert(e.cells.every(([x]) => x >= 8));
    }
  }
  assert.deepEqual(spins.slice(0, 5), [
    [8, 'hook'],
    [15, 'zigzag'],
    [20, 'hook'],
    [27, 'zigzag'],
    [33, 'hook'],
  ]);
  assert.deepEqual(narrow.slice(2, 5), [
    [18, 'J'],
    [23, 'Z'],
    [29, 'J'],
  ]);
  assert(roofs.includes('L') && roofs.includes('Z'));
  assert.equal(g.score.doubles, 8);
  assert.equal(g.score.tLocks, 8);
  assert.equal(g.score.wastedAt, null);
  assert(g.undo());
  assert.equal(g.score.locks, 56);
  assert.equal(C.decide(g.state, g.score).role, 'lift');
});

test('Changing the third bag changes no move before a different piece is revealed', () => {
  function play(third) {
    const pieces = [...('ZIOLTSJJTIOLSZ' + third)],
      tail = P.generator(0);
    const draw = () => pieces.shift() || tail();
    let s = P.initial(draw),
      score = P.zero();
    const games = [];
    for (let i = 0; i < 23; i++) {
      const q = C.request(s, score),
        a = C.decide(q.state, q.progress);
      assert.equal(a.kind, 'supported');
      assert(C.validates(s, a, score));
      games.push({ q, actions: a.actions });
      const result = R.replay(s, a.actions);
      assert(result.valid);
      score = P.count(score, result.events[0]);
      s = result.state;
      while (s.queue.length < 6) s.queue.push(draw());
    }
    assert.equal(score.wastedAt, null);
    assert.equal(score.doubles, 3);
    return games;
  }
  const a = play('SILTJOZ'),
    b = play('ZJSILTO');
  assert.deepEqual(a.slice(0, 7), b.slice(0, 7));
  assert.equal(a[7].q.state.queue.at(-1), 'S');
  assert.equal(b[7].q.state.queue.at(-1), 'Z');
  assert.notDeepEqual(
    a.map((x) => x.actions),
    b.map((x) => x.actions),
  );
});

test('LST keeps real I quads and reports other clears separately from T utilization', () => {
  const g = P.session(3204862437);
  while (g.score.locks < 51) assert(g.play(C.decide(g.state, g.score)));
  assert.equal(g.state.lastEvent.type, 'I');
  assert.equal(g.state.lastEvent.lines, 4);
  assert.equal(g.score.quads, 1);
  assert.equal(g.score.wastedAt, null);
  assert.equal(g.score.doubles, g.score.tLocks);
  const board = R.emptyBoard();
  board[39] = 'XXX....XXX';
  const single = R.move(
    R.createState({ board, active: 'I', queue: ['O'] }),
    'HD',
  ).lastEvent;
  assert.equal(single.lines, 1);
  const score = P.count(g.score, single);
  assert.equal(score.otherClears, 1);
  assert.equal(score.otherLines, 1);
  assert.equal(score.wastedAt, null);
  assert.equal(score.doubles, g.score.doubles);
  for (const [spin, lines] of [
    ['none', 0],
    ['none', 2],
    ['mini', 2],
    ['full', 0],
    ['full', 1],
    ['full', 3],
  ]) {
    const lost = P.count(score, { type: 'T', spin, lines });
    assert.equal(lost.wastedAt, lost.locks);
    assert.equal(terminal({}, lost), 'wasted-T');
  }
});

test('LST distinguishes a stopped hand, an exhausted budget and a failed T', () => {
  assert.equal(
    label({ kind: 'abstain', reason: 'unsupported' }),
    'no-advice-unsupported',
  );
  for (const reason of ['attempts', 'movement', 'clock'])
    assert.equal(label({ kind: 'abstain', reason }), 'budget-' + reason);
  assert.equal(terminal({ topOut: true }, P.zero()), 'top-out');
  assert.equal(terminal({}, { ...P.zero(), locks: 500 }), 'lock-cap');
  assert.equal(terminal({}, { ...P.zero(), doubles: 50 }), 'double-cap');
  const g = P.session(0, true);
  for (let i = 0; i < 4; i++) assert(g.input('HD'));
  const pending = g.state;
  assert.equal(pending.active.type, 'T');
  assert.equal(g.score.wastedAt, null);
  const e = R.move(pending, 'HD').lastEvent;
  assert(
    !g.play({
      kind: 'supported',
      target: e.target,
      phase: 'hook',
      actions: ['HD'],
      path: [['HD']],
      lines: 0,
      expect: 0,
    }),
  );
  assert(g.input('HD'));
  assert.equal(g.score.wastedAt, 5);
  assert(g.undo());
  assert.deepEqual(g.state, pending);
  assert.equal(g.score.wastedAt, null);
  const empty = summary([
    {
      ...P.zero(),
      peak: 0,
      afterOpening: 0,
      inputs: 0,
      holds: 0,
      standalone: 0,
      decisions: 1,
      proofLocks: 0,
      optionalLimits: 0,
      slowestMs: 0,
      stop: 'no-advice-unsupported',
    },
  ]);
  assert.equal(empty.utilization, null);
  assert.equal(empty.reach[1], 0);
});
