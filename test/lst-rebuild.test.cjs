'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules.js');
const C = require('../lst-coach.js');
const { check } = require('./support/lst-hands.cjs');

const stack = [
  'L.........',
  'L.........',
  'LLJJJ.....',
  'OOZZJ.....',
  'OOIZZS....',
  'OOILSSS...',
  'OOILSSS..J',
  'OOILLS...J',
  'OOSLLJJ.JJ',
  'IILLLZZ.ZJ',
  'SJJZSOO.ZJ',
  'JJJILLS.OO',
];

function hand() {
  const board = [...Array(28).fill('..........'), ...stack];
  let state = R.createState({
    board,
    active: 'Z',
    hold: 'O',
    queue: [...'ITOITS'],
  });
  const progress = { doubles: 18, quads: 2, otherLines: 0 };
  return {
    play(reveal) {
      const a = C.decide(state, progress);
      assert.equal(a.kind, 'supported');
      assert(C.validates(state, a, progress));
      const result = R.replay(state, a.actions);
      assert(result.valid);
      assert.equal(result.events.length, 1);
      const [event] = result.events;
      state = result.state;
      assert(!state.topOut);
      if (event.type === 'T') {
        assert(C.full(event));
        progress.doubles++;
      } else if (event.lines) {
        assert.equal(event.type, 'I');
        assert.equal(event.lines, 4);
        progress.quads++;
      }
      state.queue.push(reveal);
      assert.equal(state.queue.length, 6);
      return event;
    },
    heights() {
      const board = state.board;
      return [5, 6].map((i) => 40 - board.findIndex((r) => r[i] !== '.'));
    },
  };
}

test('LST keeps the inner roof reachable on all three reveals', () => {
  for (const last of 'JLZ') {
    const g = hand();
    const o = g.play(last);
    assert.equal(o.type, 'O');
    assert.deepEqual([...new Set(o.cells.map(([x]) => x))].sort(), [1, 2]);
    const i = g.play(last === 'J' ? 'L' : 'J');
    assert.equal(i.type, 'I');
    assert.deepEqual(g.heights(), [8, 7]);
    assert(C.full(g.play(last === 'Z' ? 'L' : 'Z')));
    assert.deepEqual(g.heights(), [6, 5]);
  }
});

test('LST can use the other notch and score a third full double after fresh reveals', () => {
  const g = hand();
  let doubles = 0;
  for (const next of 'LZJTIJLOSZIJLOSTZ') {
    if (C.full(g.play(next))) doubles++;
    if (doubles === 3) break;
  }
  assert.equal(doubles, 3);
});

test('LST still places I beside the lip if it supplies the next wide rows', () => {
  const { events } = check({
    stack: [
      '......J...',
      '......J...',
      '.....JJZ..',
      '.....IZZ..',
      '...L.IZZS.',
      '...L.IZZSS',
      '...LLIZLLS',
      'S...JJJILJ',
      'SS.OOSJILJ',
      'LS.OOSSIJJ',
      'LS.OOZJOOI',
    ],
    hand: 'ILTOIZJL',
    doubles: 11,
    quads: 1,
  });
  assert.equal(events[0].type, 'I');
  assert(events[0].cells.every(([x]) => x === 4));
  assert(C.full(events[1]));
});
