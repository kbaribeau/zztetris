'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../lst-coach.js');
const R = require('../st-rules.js');
const { check } = require('./support/lst-hands.cjs');

const open71 = {
  stack: [
    'OO.S......',
    'OO.SS.....',
    'LLLZSSS..J',
    'LZZZSS...J',
    'ZZZIIII.JJ',
    'OOLJJJS.ZJ',
  ],
  hand: 'LOSIJZTT',
  doubles: 10,
  quads: 1,
};
const cover72 = {
  stack: [
    '.LL.......',
    'OOLS......',
    'OOLSS.....',
    'LLLZSSS..J',
    'LZZZSS...J',
    'ZZZIIII.JJ',
    'OOLJJJS.ZJ',
  ],
  hand: 'SOIJZTTO',
  doubles: 10,
  quads: 1,
};
const aligned75 = {
  stack: [
    'JJSS......',
    'JSSOO.....',
    'JLLOO.....',
    'OOLS......',
    'OOLSS.....',
    'LLLZSSS..J',
    'LZZZSS...J',
    'ZZZIIII.JJ',
    'OOLJJJS.ZJ',
  ],
  hand: 'ZITTOIZL',
  doubles: 10,
  quads: 1,
};
const pending77 = {
  stack: [
    'JJSS......',
    'JSSOO.....',
    'JLLOO.....',
    'OOLSZZ....',
    'OOLSSZZ...',
    'LLLZSSS..J',
    'OOLJJJS.ZJ',
  ],
  hand: 'TIOIZLSJ',
  doubles: 11,
  quads: 1,
};
const still119 = {
  stack: [
    'LLL.......',
    'LOO.......',
    'IOO.......',
    'IOO.......',
    'IOOS.....J',
    'IZSSS....J',
    'ZZSSSZJ.JJ',
  ],
  hand: 'STOLZITJ',
  doubles: 16,
  quads: 3,
};
const spare85 = {
  stack: [
    '........OO',
    '......JJOO',
    '......JIOO',
    '......JIOO',
    '......IIOO',
    '......IIOO',
    'L.....ILLL',
    'L.....ILSS',
    'LL....ZSSL',
    'LS.ZJIJSOO',
    'LS.ZJOOZZJ',
  ],
  hand: 'JSLSZTIT',
  doubles: 12,
  quads: 1,
};
const lift107 = {
  stack: [
    '.......OOI',
    '.......OOI',
    '.......LLI',
    '.......ZLI',
    '......ZZLJ',
    '......ZSSJ',
    '......SSJJ',
    '......OOII',
    '......OOII',
    'S...ZJJZII',
    'SS.ZZJZZII',
    'LS.ZJJZZOO',
    'LS.LJIZZOO',
    'LS.ZJJLLII',
    'LS.ZOOZZOO',
  ],
  hand: 'LSIOJTOT',
  doubles: 15,
  quads: 1,
};
const quad157 = {
  stack: [
    '........JJ',
    'L.......JI',
    'L....SZZJI',
    'LL.J.SSZZI',
    'OO.JJJSZZI',
    'OO.IIIIJZZ',
    'LS.ZOOZZOO',
    'LS.ZZZJJSS',
    'LS.ZZOOZII',
  ],
  hand: 'ITLSOLTZ',
  doubles: 22,
  quads: 3,
};
const two98 = {
  stack: [
    '.......OO.',
    '.......OO.',
    '.......SS.',
    '......SSJI',
    '......JJJI',
    '......JJJI',
    '......JSSI',
    '......SSOO',
    'L....IJJOO',
    'L....IJIOO',
    'LL...IJIOO',
    'S...ZIIIOO',
    'SS.ZZZIIOO',
    'LS.ZZZILLL',
    'LS.ZJIJSOO',
    'LS.ZJOOZZJ',
  ],
  hand: 'TTSLIOJZ',
  doubles: 13,
  quads: 1,
};
test('A visible repair beside a ready slot can protect the second T', () => {
  const first = check(open71),
    next = check(cover72);
  // Recheck after L is locked. The hand can still change as new pieces appear.
  assert.deepEqual(first.labels, ['L2', 'O2', 'I1', 'S1', 'Z5', 'T7', 'J5']);
  assert.equal(next.advice.role, 'bridge');
  assert.equal(next.advice.actions[0], 'HOLD');
  assert.deepEqual(next.labels, ['O4', 'S2', 'J1', 'Z5', 'T7', 'I1', 'O1']);
  const { state, events, advice } = next;
  assert.equal(advice.expect, 1);
  const begin = R.replay(state, advice.actions);
  assert.equal(begin.state.board[34][4], '.');
  assert.equal(begin.state.board[33][4], 'O');
  assert(events[3].cells.some(([x, y]) => x === 4 && y === 34));
  assert(C.full(events[4]));
  assert.equal(R.replay(state, advice.path.flat()).state.hold, 'T');
  // A route cut before payment is not valid advice.
  assert.equal(
    C.validates(
      state,
      { ...advice, expect: 0, path: advice.path.slice(0, 3) },
      next.progress,
    ),
    false,
  );
});
test('The tuck is still executable on arrival and the I now fits across the shelf', () => {
  const t = check(aligned75),
    after = check(pending77);
  assert.equal(t.advice.role, 'tuck');
  assert.equal(t.labels[0], 'Z5');
  assert(t.events[0].cells.some(([x, y]) => x === 4 && y === 34));
  assert.equal(after.labels[0], 'I1');
  assert.equal(after.advice.actions[0], 'HOLD');
  assert.equal(new Set(after.events[0].cells.map(([, y]) => y)).size, 1);
});
test('A different last preview or a pair already scored keeps its own plan', () => {
  const withI = check({ ...cover72, hand: cover72.hand.slice(0, -1) + 'I' });
  assert.equal(withI.labels[0], 'S4');
  assert.equal(check(two98).advice.expect, 2);
});
test('Do not override an unfinished first slot or a proven I Tetris', () => {
  assert.equal(check(still119).labels[0], 'S5');
  assert.equal(check(spare85).labels[0], 'S1');
  // Replacing the second hook is now possible without opening a gap.
  // The immediate quad stays executable and the lift pays the tall roof.
  const next = check(lift107);
  assert.equal(next.advice.role, 'wide');
  assert.deepEqual(next.labels, ['L8', 'I3', 'O5', 'J4', 'T2', 'O1', 'S5']);
  assert.equal(next.events[1].lines, 4);
  assert(C.full(next.events[4]));
  assert.equal(R.replay(next.state, next.advice.path.flat()).state.hold, 'T');
  assert.equal(check(quad157).advice.role, 'quad');
});

test('Keep the original S when it has a paid line through the first T', () => {
  const next = check({ ...cover72, hand: 'SOIJZTTL' });
  assert.deepEqual(next.labels, ['S3', 'I1', 'J2', 'Z5', 'T7', 'O1', 'L6']);
  assert.equal(next.advice.role, 'wide');
  assert.equal(next.advice.expect, 1);
  assert(C.full(next.events[4]));
  for (const locks of [5, 7]) {
    const { state: s } = R.replay(
      next.state,
      next.advice.path.slice(0, locks).flat(),
    );
    const heights = Array.from({ length: 7 }, (_, i) =>
      s.board.reduce(
        (h, row, j) => (row[i] === '.' ? h : Math.max(h, 40 - j)),
        0,
      ),
    );
    assert(heights[6] >= 3);
    assert(heights.slice(0, 6).every((h) => h >= 4));
    if (locks === 7) assert.equal(s.hold, 'T');
  }
});

const blocked96 = {
  stack: [
    '.Z........',
    'ZZIS.L....',
    'ZZISSL....',
    'ZZIJSLL...',
    'ZLIJOO....',
    'LLJJOOL...',
    'LLLSLLL..J',
  ],
  hand: 'OTZSJZIO',
  doubles: 13,
  quads: 2,
};
const one101 = {
  stack: [
    '..OO.....Z',
    '.ZOO....ZZ',
    'ZZIS.L..ZJ',
    'ZZISSL...J',
    'ZZIJSLL.JJ',
    'LLLSLLL.ZJ',
  ],
  hand: 'ISOLTIOJ',
  doubles: 14,
  quads: 2,
};
const one102 = {
  stack: [
    '....I.....',
    '..OOI....Z',
    '.ZOOI...ZZ',
    'ZZISIL..ZJ',
    'ZZISSL...J',
    'ZZIJSLL.JJ',
    'LLLSLLL.ZJ',
  ],
  hand: 'OSLTIOJL',
  doubles: 14,
  quads: 2,
};
const one103 = {
  stack: [
    '...OO.....',
    '...OO.....',
    '....I.....',
    '..OOI....Z',
    '.ZOOI...ZZ',
    'ZZISIL..ZJ',
    'ZZISSL...J',
    'ZZIJSLL.JJ',
    'LLLSLLL.ZJ',
  ],
  hand: 'LSTIOJLZ',
  doubles: 14,
  quads: 2,
};
const one211 = {
  stack: [
    'OO........',
    'OO........',
    'IJJ.......',
    'IJS.......',
    'IJSS......',
    'IZZS......',
    'OOZZ.....Z',
    'OOLI....ZZ',
    'LLLIIL..ZJ',
    'IOOIIL...J',
    'IOOIILL.JJ',
    'LLLSSLS.ZJ',
    'JJILLLS.ZJ',
    'ISSILLL.ZJ',
  ],
  hand: 'LITSOZJJ',
  doubles: 30,
  quads: 4,
};
const weak94 = {
  stack: [
    '.........J',
    '...LL....J',
    '...IL...JJ',
    '.OOILS...Z',
    'SOOIISS.ZZ',
    'SSSIILS.ZJ',
  ],
  hand: 'ZSLTOZLS',
  doubles: 13,
  quads: 2,
};
test('Only cover the well with a checked tuck now and two full wide rows after the next spin', () => {
  const { advice: a, labels, events, state, progress } = check(one102);
  assert.equal(a.role, 'bridge');
  assert.deepEqual(labels, ['O4', 'L2', 'T7', 'I1', 'O2', 'S6', 'L6']);
  const begin = R.replay(state, a.actions);
  assert.equal(begin.state.board[33][3], '.');
  assert.equal(begin.state.board[32][3], 'O');
  assert(events[1].cells.some(([x, y]) => x === 3 && y === 33));
  assert(C.full(events[2]));
  assert.equal(a.expect, 1);
  assert(!C.validates(state, { ...a, path: [a.actions], expect: 0 }, progress));
  assert.equal(check(one103).advice.role, 'tuck');
  const end = R.replay(state, a.path.flat()).state;
  assert.equal(end.hold, 'J');
  // Floor two, then zigzag. Six occupied cells in every wide
  // column suffice for two further pairs of rows after this plan.
  for (let col = 0; col < 6; col++)
    assert(end.board.slice(-6).every((r) => r[col] !== '.'));
  assert.notEqual(end.board[35][6], '.');
  const extra = R.createState({ ...state, queue: [...state.queue, 'S', 'T'] });
  assert.deepEqual(C.decide(extra, progress).path, a.path);
});
test('Keep the paid route when the same construction is facing the other way', () => {
  const map = {
    '.': '.',
    S: 'Z',
    Z: 'S',
    J: 'L',
    L: 'J',
    I: 'I',
    O: 'O',
    T: 'T',
  };
  const exchange = (s) => [...s].map((x) => map[x]).join('');
  const stack = one102.stack.map((r) => exchange([...r].reverse().join('')));
  const other = check({ ...one102, stack, hand: exchange(one102.hand) });
  assert.deepEqual(other.labels.slice(0, 3), ['O6', 'J7', 'T2']);
  assert(C.full(other.events[2]));
  assert.equal(R.replay(other.state, other.advice.path.flat()).state.hold, 'L');
});
test('A paid next spin is insufficient when the middle then becomes too low', () => {
  const keep = check(weak94);
  assert.equal(keep.advice.role, 'wide');
  assert.equal(keep.labels[0], 'Z1');
  assert(C.full(keep.events[2]));
});
test('Protect the earlier O, alternative reveals and an existing ordinary score', () => {
  assert.equal(check(blocked96).labels[0], 'O3');
  assert.equal(check(one101).labels[0], 'I5');
  assert.equal(check(one211).labels[0], 'L3');
  for (const [last, w] of [
    ['Z', 'O3'],
    ['S', 'S3'],
    ['T', 'O3'],
  ]) {
    assert.equal(
      check({ ...one102, hand: one102.hand.slice(0, -1) + last }).labels[0],
      w,
    );
  }
});
