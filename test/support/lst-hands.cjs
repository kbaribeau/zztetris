'use strict';
const assert = require('node:assert/strict');
const C = require('../../lst-coach.js');
const R = require('../../st-rules.js');

// These public hands omit empty rows above the stack. Replay all inputs
// in the advice, including the hold action and native scoring events.
function check({ stack, hand, doubles, quads }) {
  const [active, hold, ...queue] = hand;
  assert.equal(queue.length, 6);
  const state = R.createState({
    board: [...Array(40 - stack.length).fill('..........'), ...stack],
    active,
    hold,
    queue,
  });
  const progress = { doubles, quads, otherLines: 0 };
  assert.deepEqual(R.validate(state), []);
  const advice = C.decide(state, progress);
  if (advice.kind === 'abstain') return { advice, state, progress };
  assert.equal(advice.kind, 'supported');
  assert(C.validates(state, advice, progress));
  const replay = R.replay(state, advice.path.flat());
  assert(replay.valid);
  assert.equal(replay.events.length, advice.path.length);
  assert(
    replay.events.every(
      (e) =>
        !e.topOut &&
        ((!e.lines && e.type !== 'T') ||
          C.full(e) ||
          (e.type === 'I' && e.lines === 4)),
    ),
  );
  assert.equal(replay.events.filter(C.full).length, advice.expect);
  const labels = replay.events.map(
    (e) => e.type + (1 + Math.min(...e.cells.map((c) => c[0]))),
  );
  return { advice, labels, state, progress, events: replay.events };
}

module.exports = { check };
