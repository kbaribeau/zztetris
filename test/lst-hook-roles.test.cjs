'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../lst-coach.js');
const R = require('../st-rules.js');
const { check } = require('./support/lst-hands.cjs');

const o15 = {
  stack: ['....I.....', 'S.OOIJJ...', 'ISSLLLL.ZJ'],
  hand: 'OTLISZJJ',
  doubles: 2,
  quads: 0,
};
const i17 = {
  stack: ['..LOO.....', '..LOO.....', '..LLI.....', 'S.OOIJJ...', 'ISSLLLL.ZJ'],
  hand: 'ITSZJJTO',
  doubles: 2,
  quads: 0,
};
const j21 = {
  stack: [
    '...I......',
    '...I......',
    '...I......',
    '...I......',
    '..LOO.Z...',
    'S.LOOZZ..J',
    'SSLLIZ...J',
    'SSOOIJJ.JJ',
    'ISSLLLL.ZJ',
  ],
  hand: 'JTTOZILS',
  doubles: 2,
  quads: 0,
};
const anchor = {
  stack: ['....J.....', 'ILS.JJJ...', 'ISSOOZZ.ZJ'],
  hand: 'STLOJZIJ',
  doubles: 2,
  quads: 0,
};
test('One public hand proves the scoring ending and the standing J on the same six landings', () => {
  const before = check(o15),
    { advice: a } = before;
  assert.equal(a.role, 'bridge');
  assert.deepEqual(before.labels, ['O4', 'L3', 'I4', 'S1', 'Z6', 'J9', 'T7']);
  assert.equal(a.path.at(-1)[0], 'HOLD');
  assert(C.full(before.events[6]));
  const firstSix = a.path.slice(0, 6).flat();
  const shared = R.replay(before.state, firstSix);
  assert.deepEqual(shared.state.board, check(j21).state.board);
  assert.equal(shared.state.hold, 'T');
  assert.equal(shared.state.active.type, 'J');
  assert.equal(shared.state.queue.length, 0);
  const other = R.replay(before.state, [
    ...firstSix,
    ...check(j21).advice.actions,
  ]);
  assert(other.valid && !other.state.topOut && other.events.length === 7);
  assert.equal(other.state.hold, 'T');
  assert(other.events.every((e) => !e.lines));
  assert.deepEqual(
    other.events[6].cells.map(([x]) => x + 1).sort(),
    [2, 2, 2, 3],
  );
  const h = (i) => 40 - other.state.board.findIndex((r) => r[i] !== '.');
  assert.equal(h(1), h(2));
});
test('Once T is public, both Js have a job before the full double', () => {
  const x = check(i17);
  assert.deepEqual(x.labels, ['I4', 'S1', 'Z6', 'J9', 'J2', 'T7', 'O2']);
  assert(C.full(x.events[5]));
  assert.equal(x.advice.expect, 1);
  const y = check(j21);
  assert.equal(y.labels[0], 'J2');
  assert(C.full(y.events[1]));
});
test('A second J alone cannot justify discarding a second narrow piece', () => {
  const a = check(anchor);
  assert.deepEqual(a.labels, ['S5', 'L1', 'O1', 'J9', 'Z9', 'I4', 'T7']);
  assert(C.full(a.events[6]));
});
test('One J at the bag boundary is insufficient and a hidden seventh preview has no effect', () => {
  for (const t of 'ILOSTZ') {
    const a = check({ ...o15, hand: 'OTLISZJ' + t });
    assert.equal(a.advice.role, 'wide');
    assert.deepEqual(a.labels, ['O3', 'L3', 'I4', 'S1', 'Z6', 'J9', 'T7']);
    assert(C.full(a.events.at(-1)));
  }
  const b = check(o15);
  for (const t of 'IJLOSTZ') {
    const state = { ...b.state, queue: b.state.queue.concat(t) };
    const z = C.decide(state, b.progress);
    assert.deepEqual(z.path, b.advice.path);
  }
});
test('The shelf made by J has to survive the last visible piece', () => {
  for (const hand of ['ITSZJJTL', 'ITSZJJLT']) {
    const { labels, events, advice } = check({ ...i17, hand });
    assert.equal(labels[0], 'I3');
    assert.equal(advice.expect, 1);
    assert.deepEqual(labels.slice(1, 5), ['S1', 'Z6', 'J9', 'T7']);
    assert(C.full(events[4]));
  }
  // An O really does leave columns 2 and 3 level.
  assert.equal(check(i17).labels[0], 'I4');
});
const capL = {
  stack: [
    '..I.......',
    '..I.......',
    '..I.......',
    '..IJJJ....',
    '..LOOJZ...',
    'S.LOOZZ..J',
    'ISSLLLL.ZJ',
  ],
  hand: 'LTOZISOJ',
  doubles: 3,
  quads: 0,
};
const avoidPair = {
  stack: [
    '........Z.',
    '.....OOZZ.',
    'L..ZZOOZI.',
    'OO.LOOJIII',
    'OO.LLJJISI',
    'LS.ZOOLLZZ',
    'LS.ZSJOOLL',
  ],
  hand: 'SJLOZSJT',
  doubles: 17,
  quads: 2,
};
test('When T has to wait, the low side can keep the second narrow piece', () => {
  for (const held of ['LT', 'TL']) {
    for (const tail of ['OZISOJ', 'ZISOOJ']) {
      const a = check({ ...capL, hand: held + tail });
      assert.equal(a.labels[0], 'L4');
      assert.equal(a.advice.role, 'wide');
      assert.equal(a.advice.expect, 0);
      assert(a.labels.includes('Z9') && a.labels.includes('J9'));
      assert.equal(a.advice.actions.includes('HOLD'), held[0] === 'T');
    }
  }
});
test('Keep the same roof when an immediate double is actually in the plan', () => {
  for (const held of ['LT', 'TL']) {
    const a = check({ ...capL, hand: held + 'OZSIOJ' });
    assert.equal(a.labels[0], 'L6');
    assert.equal(a.advice.role, 'roof');
    assert.equal(a.advice.expect, 1);
    assert(a.events.some(C.full));
  }
});
test('A remote well that is still three cells short rules out a narrow pair', () => {
  const a = check(avoidPair);
  assert.equal(a.labels[0], 'S4');
  assert.equal(a.advice.role, 'wide');
});
