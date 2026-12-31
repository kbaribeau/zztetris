'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../lst-coach.js');
const R = require('../st-rules.js');
const { check } = require('./support/lst-hands.cjs');

const j40 = {
  stack: [
    '.OO.......',
    '.OOZ......',
    '.LZZ......',
    '.LZ.......',
    '.LLZS.....',
    '.LZZSS....',
    'ILZOOS....',
    'ILLOOS....',
    'IJJSSSS...',
    'IJSSOOS...',
    'IJLLOO....',
    'IILLIJJ...',
    'SIOOIZZ.ZJ',
    'ISSLLLL.ZJ',
  ],
  hand: 'JTTSIJOZ',
  doubles: 4,
  quads: 0,
};
const t41 = {
  stack: [
    '.OO.......',
    '.OOZ......',
    '.LZZ......',
    '.LZ.......',
    '.LLZS.....',
    '.LZZSS....',
    'ILZOOS....',
    'ILLOOS....',
    'IJJSSSS...',
    'IJSSOOS..J',
    'IJLLOO...J',
    'IILLIJJ.JJ',
    'SIOOIZZ.ZJ',
    'ISSLLLL.ZJ',
  ],
  hand: 'TTSIJOZL',
  doubles: 4,
  quads: 0,
};
const t287 = {
  stack: [
    'LOOJ......',
    'LOOJ......',
    'LLJJ......',
    'LLLI.S....',
    'LOOI.SS...',
    'IOOI.ZS..J',
    'IOOIZZ...J',
    'IOOSZJJ.JJ',
    'ZSSSLZZ.ZJ',
    'OOOOLLL.OO',
  ],
  hand: 'STTIOZLJ',
  doubles: 40,
  quads: 7,
};
test('LST uses a visible second J to fill a gap above a full double', () => {
  const { advice, labels, state, events, progress } = check(j40);
  assert.equal(advice.role, 'narrow');
  assert.equal(advice.path.length, 7);
  assert.deepEqual(labels.slice(0, 5), ['J9', 'T7', 'S3', 'I1', 'J4']);
  assert(C.full(events[1]));
  const before = R.replay(state, advice.path[0]).state;
  assert.equal(before.board[29][3], '.');
  assert.notEqual(before.board[28][3], '.');
  const after = R.replay(before, advice.path[1]).state;
  assert.equal(after.board[31][3], '.');
  assert.notEqual(after.board[30][3], '.');
  assert(events[4].cells.some(([x, y]) => x === 3 && y === 31));
  const truncated = { ...advice, path: advice.path.slice(0, 4), expect: 1 };
  assert(!C.validates(state, truncated, progress));
  assert(
    C.validates(
      state,
      { ...advice, path: advice.path.slice(0, 5), expect: 1 },
      progress,
    ),
  );
});
test('LST needs the replacement hook in the public hand', () => {
  for (const hand of ['JTTSILOZ', 'JTTSITOZ']) {
    const { advice, labels } = check({ ...j40, hand });
    assert.equal(advice.role, 'tuck');
    assert.equal(labels[0], 'J4');
    assert.equal(advice.expect, 0);
  }
  assert.equal(check(t41).advice.role, 'double');
  const blocked = check({ ...t41, hand: 'TTSITOZL' }).advice;
  assert.equal(blocked.kind, 'abstain');
  assert.equal(blocked.reason, 'unsupported');
});
test('LST keeps an immediately available T instead of opening a new gap through the spin', () => {
  const { advice, events } = check(t287);
  assert.equal(advice.actions[0], 'HOLD');
  assert(C.full(events[0]));
});

const g76 = {
  stack: [
    '..OO......',
    '..OO......',
    '..S.......',
    '..SS......',
    '.OOS......',
    '.OOJI.....',
    'LLLJIS....',
    'LZJJISS...',
    'ZZSSILS..J',
    'ZSSZIL...J',
    'OOZZILL.JJ',
    'IJILLLS.ZJ',
  ],
  hand: 'TLZOTISJ',
  doubles: 10,
  quads: 1,
};
const g78 = {
  stack: [
    '..OO......',
    '..OO......',
    '..S.......',
    '..SS......',
    '.OOS......',
    '.OOJI.....',
    'LLLJIS...Z',
    'LZJJISS.ZZ',
    'ZZSSILS.ZJ',
    'IJILLLS.ZJ',
  ],
  hand: 'OLTISJLI',
  doubles: 11,
  quads: 1,
};
const g79 = {
  stack: [
    '..OO......',
    '..OO......',
    '..OO......',
    '..OO......',
    '..S.......',
    '..SS......',
    '.OOS......',
    '.OOJI.....',
    'LLLJIS...Z',
    'LZJJISS.ZZ',
    'ZZSSILS.ZJ',
    'IJILLLS.ZJ',
  ],
  hand: 'TLISJLIS',
  doubles: 11,
  quads: 1,
};
test('Only fully disproved prefixes can be dropped while a tuck is due', () => {
  const before = check(g76),
    next = check(g78),
    paid = check(g79);
  assert(C.full(before.events[0]));
  assert.equal(before.advice.role, 'double');
  assert.deepEqual(next.labels, ['O3', 'L3', 'I1', 'S5', 'J4']);
  assert.equal(next.advice.work.repairStop, 'movement');
  assert(next.advice.work.visited <= C.limits.maxNativeNodes);
  // O does not pay. The player sees one more S before the held L.
  const after = R.replay(next.state, next.advice.actions).state;
  assert.deepEqual(after.board, paid.state.board);
  assert.equal(after.active.type, paid.state.active.type);
  assert.equal(after.hold, paid.state.hold);
  assert.deepEqual(after.queue, paid.state.queue.slice(0, -1));
  assert.equal(paid.advice.role, 'tuck');
  assert.equal(paid.advice.actions[0], 'HOLD');
  assert.equal(paid.labels[0], 'L4');
  assert.equal(paid.state.board[32][3], '.');
  assert(paid.events[0].cells.some(([x, y]) => x === 3 && y === 32));
  assert(paid.advice.work.visited <= C.limits.maxNativeNodes);
  assert.equal(R.queryMetrics(), null);
});
test('An earlier request must not hide a viable tuck on the next call', () => {
  const original = check(g79);
  check(g78);
  assert.deepEqual(check(g79).advice, original.advice);
});

const delay53 = {
  stack: [
    'LLLI......',
    'LOOI......',
    'IOOI......',
    'IOOI......',
    'IOOS......',
    'IZZSS.....',
    'OOZZS.....',
    'OOLLL.....',
    'IJJLLLL...',
    'IJSLLLL...',
    'IJSSJJL...',
    'IZZSJS...Z',
    'OOZZJSS.ZZ',
    'OOLLILS.ZJ',
    'OOIISSS.ZJ',
    'LIOOLLS.ZJ',
    'JJJIIZZ.ZJ',
  ],
  hand: 'ZTIOJSJL',
  doubles: 43,
  quads: 6,
};
const delay189 = {
  stack: [
    'IIII......',
    'IJJJ......',
    'IOOJ......',
    'IOOSJJJ...',
    'ILLSSLJ...',
    'OOLSSL...Z',
    'OOLSSLL.ZZ',
    'LLLZSSS.ZJ',
    'OOLJJJS.ZJ',
  ],
  hand: 'ZTSOLIJO',
  doubles: 11,
  quads: 1,
};
const delay191 = {
  stack: [
    'IIII......',
    'IJJJ......',
    'IOOJ......',
    'IOOSJJJ...',
    'ILLSSLJ...',
    'OOLSSL...Z',
    'OOLSSLL.ZZ',
    'LLLZSSS.ZJ',
    'OOLJJJS.ZJ',
  ],
  hand: 'STZOLIJO',
  doubles: 11,
  quads: 1,
};
const other78 = {
  stack: [
    '.......ZZ.',
    '...J..JIZZ',
    '...JJJJIOO',
    'S...ZJJIOO',
    'SS.ZZISIOO',
    'LS.ZJISSOO',
    'LS.ZJLZZLI',
  ],
  hand: 'TLLOZIST',
  doubles: 11,
  quads: 1,
};
const stable266 = {
  stack: [
    '.S........',
    '.SS.......',
    'ISS.......',
    'ISS.......',
    'ISS.......',
    'ISS.......',
    'JJS.......',
    'JLL.......',
    'JZL.......',
    'ZZLLL.....',
    'ZZJLL.....',
    'ZZJLLOO...',
    'ZJJLLOO...',
    'OOIOOJJ...',
    'OOIOOJ...Z',
    'OOIIIJZ.ZZ',
    'OOIIIZZ.ZJ',
  ],
  hand: 'ITLJOSTZ',
  doubles: 37,
  quads: 6,
};
const stable267 = {
  stack: [
    'I.........',
    'I.........',
    'IS........',
    'ISS.......',
    'ISS.......',
    'ISS.......',
    'ISS.......',
    'ISS.......',
    'JJS.......',
    'JLL.......',
    'JZL.......',
    'ZZLLL.....',
    'ZZJLL.....',
    'ZZJLLOO...',
    'ZJJLLOO...',
    'OOIOOJJ...',
    'OOIOOJ...Z',
    'OOIIIJZ.ZZ',
    'OOIIIZZ.ZJ',
  ],
  hand: 'LTJOSTZS',
  doubles: 37,
  quads: 6,
};
test('A tall zigzag roof can wait a lock for T followed immediately by O', () => {
  for (const [hand, first, tuck, cell] of [
    [delay189, 'Z1', 'L2', [1, 32]],
    [delay191, 'S3', 'L2', [2, 32]],
    [delay53, 'Z1', 'J2', [1, 24]],
  ]) {
    const { labels, state, progress, advice, events } = check(hand);
    assert.deepEqual(labels.slice(0, 4), [first, 'T7', 'O9', tuck]);
    assert.equal(advice.role, 'bridge');
    assert(C.full(events[1]));
    assert(events[3].cells.some(([x, y]) => x === cell[0] && y === cell[1]));
    // The lift alone does not settle the wide gap.
    for (const n of [2, 3]) {
      const partial = { ...advice, path: advice.path.slice(0, n), expect: 1 };
      assert.equal(C.validates(state, partial, progress), false);
    }
    assert(
      C.validates(
        state,
        { ...advice, path: advice.path.slice(0, 4), expect: 1 },
        progress,
      ),
    );
  }
});
test('Use the T immediately when the very next piece covers the lift', () => {
  for (const [sample, hand] of [
    [delay189, 'ZTOSLIJO'],
    [delay191, 'STOZLIJO'],
    [delay53, 'ZTOIJSJL'],
  ]) {
    const { labels, advice, events } = check({ ...sample, hand });
    assert.deepEqual(labels.slice(0, 2), ['T7', 'O9']);
    assert(C.full(events[0]));
    assert.equal(advice.role, 'double');
  }
});
test('A preview with no O cannot promise that lift', () => {
  const { advice } = check({ ...delay189, hand: 'ZTSLJIJS' });
  assert.equal(advice.kind, 'abstain');
});
test('Retain three public setups already paying an O before the change', () => {
  for (const [sample, w] of [
    [other78, ['L7', 'T2', 'O1']],
    [stable266, ['I1', 'L4', 'T7', 'O9']],
    [stable267, ['L4', 'T7', 'O9']],
  ]) {
    const { labels } = check(sample);
    assert.deepEqual(labels.slice(0, w.length), w);
  }
});
