'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../lst-coach.js');
const R = require('../st-rules.js');
const { check } = require('./support/lst-hands.cjs');

function checkSeven(stack, hand, doubles, quads) {
  const { advice, labels, state, progress } = check({
    stack,
    hand,
    doubles,
    quads,
  });
  assert.equal(advice.kind, 'supported');
  assert.equal(advice.path.length, 7);
  return { a: advice, labels, state, progress };
}

const lip = ['L.......II', 'L.......II', 'LL.....ZII', 'LS.ZJJJIOO'];

test('LST fills the far notch before using the second J for the channel', () => {
  const { a, labels, state, progress } = checkSeven(
    ['L.......II', 'L....OO.II', 'LL...OOZII', 'LS.ZJJJIOO'],
    'JTZLSJSO',
    2,
    0,
  );
  assert.equal(a.expect, 1);
  assert.equal(a.work.allowGap, true);
  assert.deepEqual(labels, ['J8', 'Z7', 'L6', 'S1', 'J4', 'S9', 'T2']);
  // The second lock bridges over a gap. Its L tuck is a real requirement.
  assert(
    !C.validates(
      state,
      { ...a, path: a.path.slice(0, 2), expect: 0 },
      progress,
    ),
  );
});

test('LST protects the clean O one reveal earlier and retains both visible spins on a tall control', () => {
  const safe = checkSeven(lip, 'OTJZLSJS', 2, 0);
  assert.equal(safe.labels[0], 'O6');
  assert.notEqual(safe.a.role, 'bridge');
  const strong = checkSeven(
    [
      '.LL.......',
      'OOL.......',
      'OOL......J',
      'LLLI.....J',
      'LOOI....JJ',
      'IOOI.S...Z',
      'IOOISSS.ZZ',
      'IOOSSSS.ZJ',
    ],
    'ITOJZLTZ',
    17,
    3,
  );
  assert.equal(strong.a.expect, 2);
  assert.equal(strong.labels[0], 'I5');
});

test('LST can use the held hook first and still score on the same fifth lock', () => {
  const { a, labels } = checkSeven(
    [
      '........Z.',
      '.......ZZ.',
      '.......ZI.',
      '......JJI.',
      '...LOOJII.',
      'OO.LOOJII.',
      'OO.LLJJIS.',
      'LS.ZOOLLZZ',
      'LS.ZSJOOLL',
    ],
    'JLZIOTSL',
    16,
    2,
  );
  assert.equal(a.actions[0], 'HOLD');
  assert.deepEqual(labels.slice(0, 5), ['L1', 'Z4', 'I10', 'O6', 'T2']);
  assert.equal(a.expect, 1);
});

const transfer = {
  stack: ['.....S....', '.JJ..SS...', '.JI..LS..J', '.JIOOL...J', '.ZIOOLL.JJ'],
  hand: 'SLZITLOL',
  doubles: 8,
  quads: 1,
};
const saved = {
  stack: [
    'L...J.....',
    'L...JLL.OO',
    'LL.JJIL.OO',
    'LS.ZJIZOOI',
    'LS.ZJJSSII',
    'LS.LLOOLJI',
    'OO.JJJSZZI',
  ],
  hand: 'SIZSTLOJ',
  doubles: 28,
  quads: 4,
};
test('LST does not remove one low well by deepening the other', () => {
  const { a, labels } = checkSeven(
    transfer.stack,
    transfer.hand,
    transfer.doubles,
    transfer.quads,
  );
  assert.equal(a.actions[0], 'HOLD');
  assert.equal(labels[0], 'L4');
  assert.equal(labels[3], 'T7');
  assert.equal(a.expect, 1);
});
test('LST can spend a held I on the far stack and preserve the upcoming narrow build', () => {
  const { a, labels } = checkSeven(
    saved.stack,
    saved.hand,
    saved.doubles,
    saved.quads,
  );
  assert.equal(a.actions[0], 'HOLD');
  assert.equal(a.lines, 0);
  assert.deepEqual(labels.slice(0, 5), ['I8', 'Z7', 'S1', 'T2', 'L6']);
});

const o28 = {
  stack: [
    '...SS.....',
    '..SSOO....',
    '..LLOO....',
    '.ILLIJJ...',
    '.ILLIJ...Z',
    '.ILLIJZ.ZZ',
    'SIOOIZZ.ZJ',
    'ISSLLLL.ZJ',
  ],
  hand: 'OTJISLTZ',
  doubles: 3,
  quads: 0,
};
const j29 = {
  stack: [
    '...OO.....',
    '...OO.....',
    '...SS.....',
    '..SSOO....',
    '..LLOO....',
    '.ILLIJJ...',
    '.ILLIJ...Z',
    '.ILLIJZ.ZZ',
    'SIOOIZZ.ZJ',
    'ISSLLLL.ZJ',
  ],
  hand: 'JTISLTZL',
  doubles: 3,
  quads: 0,
};
const i250 = {
  stack: [
    '.JLOO.....',
    '.JLOOS....',
    'JJLLISS...',
    'ILOOILS..J',
    'ILOOIL...J',
    'ILLSILL.JJ',
    'OOOOJLS.ZJ',
    'ISSSILS.ZJ',
    'IOOLZLJ.ZJ',
    'IJJIIZS.ZJ',
  ],
  hand: 'IZOZTISL',
  doubles: 36,
  quads: 5,
};
test('LST repairs the deep wide well only when the public route can refill its low rows', () => {
  const early = check(o28);
  assert.equal(early.labels[0], 'O4');
  assert.equal(early.advice.role, 'wide');
  const { advice, events, labels, state, progress } = check(j29);
  assert.equal(advice.role, 'bridge');
  assert.equal(advice.path.length, 7);
  assert.deepEqual(labels.slice(0, 6), ['J3', 'I1', 'S1', 'L3', 'T7', 'Z1']);
  assert(C.full(events[4]));
  assert(events[5].cells.some(([x, y]) => x === 2 && y === 34));
  assert(
    !C.validates(
      state,
      { ...advice, path: advice.path.slice(0, 5), expect: 1 },
      progress,
    ),
  );
});
test('LST can take a checked I Tetris before paying the outer well with another I', () => {
  const { advice, events, labels } = check(i250);
  assert.equal(advice.path.length, 7);
  assert.equal(advice.role, 'quad');
  assert.equal(labels[0], 'I8');
  assert.equal(events[0].lines, 4);
  assert(C.full(events[3]));
  assert.equal(labels[4], 'I1');
});

const s57 = {
  stack: ['.....S....', '.JJ..SS...', '.JI..LS..J', '.JIOOL...J', '.ZIOOLL.JJ'],
  hand: 'SLZITLOL',
  doubles: 8,
  quads: 1,
};
const z58 = {
  stack: ['...L.S....', '.JJL.SS...', '.JILLLS..J', '.JIOOL...J', '.ZIOOLL.JJ'],
  hand: 'ZSITLOLO',
  doubles: 8,
  quads: 1,
};
const s141 = {
  stack: ['IJJJ......', 'IOOJJJJ.OO', 'IOOLLLJ.OO', 'OOLZILS.ZJ', 'IOOSSSS.ZJ'],
  hand: 'SJOLZTIS',
  doubles: 20,
  quads: 3,
};
const s15wide = {
  stack: ['....J.....', 'ILS.JJJ...', 'ISSOOZZ.ZJ'],
  hand: 'STLOJZIJ',
  doubles: 2,
  quads: 0,
};
function visibleHeight(data) {
  const { advice, state } = data;
  const {
    state: { board },
  } = R.replay(state, advice.path.flat());
  return Array.from({ length: 10 }, (_, x) => {
    const top = board.findIndex((r) => r[x] !== '.');
    return top < 0 ? 0 : 40 - top;
  });
}
test('Two separated shortages can be reduced to one without giving up the I move or T double', () => {
  const arm = check(z58);
  assert.deepEqual(arm.labels, ['Z3', 'I1', 'T7', 'L6', 'O1', 'L1', 'O1']);
  assert.equal(arm.advice.actions.includes('HOLD'), false);
  assert(C.full(arm.events[2]));
  assert.deepEqual(visibleHeight(arm), [7, 7, 6, 5, 1, 6, 4, 0, 0, 1]);
  // The I at 65 and replacement Z aren't part of this proof.
  assert.equal(arm.advice.path.length, 7);
  const prior = check(s57);
  assert.deepEqual(prior.labels.slice(0, 4), ['L4', 'Z3', 'I1', 'T7']);
});
test('The sixth preview can protect a different payment or a held T', () => {
  const replace = (k) => check({ ...z58, hand: z58.hand.slice(0, -1) + k });
  for (const last of ['I', 'T']) {
    const t = replace(last);
    assert.equal(t.advice.actions[0], 'HOLD');
    assert.deepEqual(t.labels.slice(0, 3), ['S2', 'I1', 'T7']);
    assert(C.full(t.events[2]));
  }
  for (const last of ['J', 'S', 'Z']) {
    const t = replace(last);
    assert.deepEqual(t.labels.slice(0, 3), ['Z3', 'I1', 'T7']);
    assert(C.full(t.events[2]));
  }
});
test('Separated low columns alone do not justify moving the first piece', () => {
  const a = check(s141),
    b = check(s15wide);
  assert.equal(a.labels[0], 'S4');
  assert.equal(b.labels[0], 'S5');
  for (const x of [a, b]) {
    assert.equal(x.advice.path.length, 7);
    assert(C.full(x.events.at(-1)));
  }
});
