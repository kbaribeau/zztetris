'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../lst-coach.js');
const R = require('../st-rules.js');
const { check } = require('./support/lst-hands.cjs');

const z49 = {
  stack: [
    '..J.......',
    '..JJJ.....',
    '..IOOS...Z',
    'I.IOOSS.ZZ',
    'I.IOOLS.ZJ',
    'IOOSSLS.ZJ',
    'IILLLLL.ZJ',
    'LSIOOZZ.ZJ',
  ],
  hand: 'IZOLJTZS',
  doubles: 7,
  quads: 0,
};
const o101 = {
  stack: [
    '.....IL.OO',
    '.....IL.OO',
    'S...ZILLZJ',
    'SS.ZZIZZZJ',
    'LS.ZJZZZJJ',
    'LS.ZJZZSLI',
    'LS.ZOOJSSI',
    'LS.ZJZZZZS',
  ],
  hand: 'OLIJSTOZ',
  doubles: 15,
  quads: 1,
};
const j53 = {
  stack: [
    'L.........',
    'L...SS....',
    'LL.SSIOOS.',
    'LS.ZJILZOO',
    'LS.ZOOSZZI',
    'LS.ZOOJIOO',
    'LS.OOZJILI',
  ],
  hand: 'ZJOIOTIJ',
  doubles: 8,
  quads: 0,
};
const j246 = {
  stack: [
    '.JLOO.....',
    '.JLOO.....',
    'JJLLI.....',
    'ILOOI.....',
    'ILOOI.....',
    'ILLSI.....',
    'IZZSSS...Z',
    'OOZZSSS.ZZ',
    'OOOOJLS.ZJ',
    'ISSSILS.ZJ',
    'IOOLZLJ.ZJ',
    'IJJIIZS.ZJ',
  ],
  hand: 'TJZLSIOZ',
  doubles: 35,
  quads: 5,
};
const z50 = {
  stack: [
    '.IIII.....',
    'JJJOOS...Z',
    'OOJOOSS.ZZ',
    'OOSLLLS.ZJ',
    'IJJILLS.ZJ',
    'OOLISSS.ZJ',
    'ISSOOZZ.ZJ',
  ],
  hand: 'ZOIJSTLL',
  doubles: 7,
  quads: 0,
};
// Second witnesses use the identical first input sequence and the same public
// hand. The other scoring order need not be the selected recommendation.
function paidEitherWay(fixture, expected, reverse) {
  const { state, progress, advice, labels, events } = check(fixture);
  assert.deepEqual(labels, expected);
  assert.equal(advice.expect, 1);
  const order = (xs) => xs.filter((e) => e.lines).map((e) => e.type + e.lines);
  const plan = order(events);
  assert.deepEqual(plan.slice().sort(), ['I4', 'T2']);
  assert.deepEqual(reverse[0], advice.actions);
  assert(C.validates(state, { ...advice, path: reverse }, progress));
  const replay = R.replay(state, reverse.flat());
  assert(replay.valid);
  assert.equal(replay.events.length, 7);
  assert(
    replay.events.every((e) => !e.topOut && (e.type !== 'T' || C.full(e))),
  );
  assert.deepEqual(order(replay.events), plan.reverse());
}
test('Held Z can repair the shoulder without fixing the order of the two scores', () => {
  paidEitherWay(
    z49,
    ['Z5', 'O5', 'L1', 'J1', 'T7', 'I8', 'S3'],
    [
      ['HOLD', 'R', 'HD'],
      ['HD'],
      ['CCW', 'L', 'L', 'L', 'HD'],
      ['HOLD', 'CW', 'R', 'R', 'HD'],
      [
        'CW',
        'R',
        'R',
        'R',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'CW',
        'HD',
      ],
      ['HOLD', 'CCW', 'R', 'R', 'R', 'R', 'R', 'HD'],
      ['HOLD', 'CW', 'R', 'R', 'R', 'R', 'HD'],
    ],
  );
});
test('The same choice is playable with O and the channel on the other side', () => {
  paidEitherWay(
    o101,
    ['O9', 'I3', 'J4', 'L7', 'T2', 'S7', 'Z4'],
    [
      ['R', 'R', 'R', 'R', 'HD'],
      ['HOLD', 'CCW', 'R', 'R', 'R', 'HD'],
      ['CCW', 'HD'],
      ['R', 'R', 'R', 'HD'],
      [
        'CCW',
        'L',
        'L',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'SD',
        'CCW',
        'HD',
      ],
      ['R', 'R', 'R', 'HD'],
      ['HOLD', 'CW', 'L', 'L', 'L', 'HD'],
    ],
  );
});
test('Keep existing placements if the channel is in use or there is no shoulder benefit', () => {
  assert.equal(check(j53).labels[0], 'J7');
  const j = check(j246);
  assert.equal(j.advice.role, 'narrow');
  assert.deepEqual(j.labels.slice(0, 2), ['J9', 'T7']);
  assert.equal(check(z50).labels[0], 'Z1');
});

const raised190 = {
  stack: [
    '..L.......',
    'LLL.......',
    'JJJ.......',
    'OOJ.......',
    'OOZ.......',
    'IZZ.......',
    'IZSS......',
    'ISSL......',
    'ILLL......',
    'OOOO......',
    'OOOO......',
    'LLLJ......',
    'LSSJ......',
    'SSJJLS...Z',
    'OOOOLSS.ZZ',
    'OOOOLLS.ZJ',
    'LZJIILS.ZJ',
    'JSSIJJS.ZJ',
    'LLLIZZS.OO',
  ],
  hand: 'JIZOSTIO',
  doubles: 27,
  quads: 3,
};
const lateQuad50 = {
  stack: [
    '..L.......',
    '..LLL.....',
    'JJLLLS...Z',
    'JJOOLSS.ZZ',
    'JJOOOOS.ZJ',
    'ISSLLZZ.ZJ',
    'ZZIILSS.ZJ',
    'JJOOSSS.ZJ',
  ],
  hand: 'JIOZSITL',
  doubles: 7,
  quads: 0,
};
const cover218 = {
  stack: [
    '......S...',
    '......SSOO',
    '......ISOO',
    '......ILOO',
    '......ILOO',
    '......ILLI',
    '......JJZI',
    '......JZZI',
    '...JJJJZII',
    'S...ZJOOII',
    'SS.ZZZOOII',
    'LS.ZZZJJII',
    'LS.JJJSZZI',
    'LS.ZOOILLL',
    'LS.ZZZOOOO',
  ],
  hand: 'LSJIOZTT',
  doubles: 31,
  quads: 4,
};
const higher112 = {
  stack: [
    '.........L',
    '.......LLL',
    '.......OOI',
    '.......OOI',
    '.......LLI',
    '.......ZLI',
    '......ZZLJ',
    '......ZSSJ',
    '...JJ.SSJJ',
    '...JOOOOII',
    '...JOOOOII',
  ],
  hand: 'OSTLIJSZ',
  doubles: 16,
  quads: 2,
};
const raised196 = {
  stack: [
    '.Z........',
    'ZZ........',
    'ZSS.......',
    'SSL.......',
    'LLL.......',
    'JJJ.......',
    'OOJ.......',
    'OOZ.......',
    'IZZ.......',
    'IZSS......',
    'ISSL......',
    'ILLL......',
    'OOOO......',
    'OOOO.OO...',
    'LLLJJOO...',
    'LSSJJJJ...',
  ],
  hand: 'OIZTIJSL',
  doubles: 28,
  quads: 4,
};
test('A wide J keeps the immediate held quad and a playable lift after the spin', () => {
  const q = check(raised190);
  assert.deepEqual(q.labels, ['J5', 'I8', 'O6', 'S1', 'Z5', 'T7', 'O9']);
  assert.equal(q.advice.role, 'roof');
  assert.equal(q.advice.path[1][0], 'HOLD');
  assert.equal(q.events[1].lines, 4);
  assert(C.full(q.events[5]));
  const replay = R.replay(q.state, q.advice.path.flat());
  assert.equal(replay.state.hold, 'I');
  for (let x = 0; x < 6; x++)
    assert(replay.state.board.slice(-4).every((row) => row[x] !== '.'));
  assert.notEqual(replay.state.board[37][6], '.');
  for (const x of [8, 9])
    assert(replay.state.board.slice(-2).every((row) => row[x] === 'O'));
  // The high roof is a debt. The shorter plan cannot omit its O.
  assert.equal(
    C.validates(
      q.state,
      { ...q.advice, path: q.advice.path.slice(0, -1) },
      q.progress,
    ),
    false,
  );
  const next = R.createState({
    ...q.state,
    queue: [...q.state.queue, 'I', 'L'],
  });
  assert.deepEqual(C.decide(next, q.progress).path, q.advice.path);
});
test('The O is paid in both orientations after replanning at every lock', () => {
  for (const [p, w] of [
    [higher112, 'O1'],
    [raised196, 'O9'],
  ]) {
    const x = check(p);
    assert.equal(x.advice.role, 'lift');
    assert.equal(x.labels[0], w);
    assert.equal(x.events[0].lines, 0);
  }
});
test('Keep an existing late quad and the zigzag that gets to the other T', () => {
  const a = check(lateQuad50),
    b = check(cover218);
  assert.equal(a.labels[0], 'J9');
  assert.equal(a.events[4].lines, 4);
  assert(C.full(a.events[5]));
  assert.equal(b.labels[0], 'S7');
  assert.equal(b.advice.actions[0], 'HOLD');
  assert.equal(b.events[2].lines, 4);
  assert(C.full(b.events[5]));
});
