'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../st-planner');
const R = require('../st-rules');
const S = require('../st-structure');
const {
  choice,
  sameDouble,
  moreScoring,
} = require('./fixtures/held-o-flexibility.json');

function play(observation, witnesses) {
  let state = R.createState(observation);
  return witnesses.map((witness) => {
    const result = R.replay(state, witness);
    assert(result.valid && !result.state.topOut);
    assert.equal(result.events.length, 1);
    const [event] = result.events;
    assert(S.canonicalClear(event));
    state = result.state;
    const holdCount = witness.filter((a) => a === 'HOLD').length;
    return {
      event,
      target: event.target,
      witness,
      hold: holdCount > 0,
      holdCount,
      board: state.board,
    };
  });
}

function decide({ observation, options, saved }, withCommitment = true) {
  const continuation = play(observation, saved).map(
    ({ board, ...step }) => step,
  );
  const advice = {
    ...continuation[0],
    continuation,
    evidence: { strategy: 'canonical-right-ST', cycleDebt: 0 },
  };
  const result = P.decide(observation, {
    ...options,
    commitment: withCommitment ? { observation, advice } : null,
  });
  assert.equal(result.recommendation.kind, 'supported');
  assert.equal(result.evidence.resourceObligations.status, 'checked');
  assert(result.metrics.nodes <= options.maxNodes);
  const moves = play(
    observation,
    result.continuation.map((p) => p.witness),
  );
  assert.deepEqual(
    moves.map((p) => p.event),
    result.continuation.map((p) => p.event),
  );
  return {
    moves,
    comparison: result.metrics.commitmentComparison,
    retained: result.evidence.commitmentRetained,
  };
}

function heights(board) {
  return [0, 1, 2, 3].map((x) => {
    const y = board.findIndex((row) => row[x] !== '.');
    return y < 0 ? 0 : board.length - y;
  });
}

test('a tied held O keeps both checked Left I finishes and only commits to the double', () => {
  const { moves, comparison, retained } = decide(choice);
  assert.equal(retained, true);
  assert.deepEqual(
    moves.map((p) => p.witness),
    choice.saved,
  );
  assert.equal(comparison.rankingPreferred, true);
  assert.equal(comparison.replacement, false);
  assert.equal(comparison.delayPrevented, false);
  assert.deepEqual(comparison.leftIChoice, {
    forced: 4,
    columns: [3, 1],
    peak: 11,
  });
  const fresh = play(choice.observation, choice.fresh);
  assert.equal(moves.at(-1).event.lines, 2);
  assert.equal(moves.at(-1).event.spin, 'full');
  assert.deepEqual(moves[3].event, fresh[3].event);
  assert.deepEqual(heights(fresh[4].board), [9, 11, 9, 5]);
  assert(fresh[5].event.cells.every(([x]) => x === 3));
  for (const [index, finish] of choice.finishes.entries()) {
    const line = play(choice.observation, [
      ...choice.saved,
      choice.fifth,
      finish,
    ]);
    assert.deepEqual(heights(line[4].board), [7, 9, 7, 11]);
    assert.equal(line[5].event.type, 'I');
    assert(
      line[5].event.cells.every(
        ([x]) => x + 1 === comparison.leftIChoice.columns[index],
      ),
    );
    assert.equal(
      Math.max(...heights(line[5].board)),
      comparison.leftIChoice.peak,
    );
  }
});

test('a target-order tie without a second visible I keeps the new O placement', () => {
  const { moves, comparison } = decide(sameDouble);
  assert.equal(comparison.replacement, true);
  assert.equal(comparison.leftIChoice, undefined);
  assert.deepEqual(moves[0].witness, ['HOLD', 'L', 'L', 'L', 'L', 'HD']);
  assert.equal(moves[4].event.lines, 2);
});

test('an extra checked double still replaces a held O commitment', () => {
  const { moves, comparison } = decide(moreScoring);
  assert.equal(comparison.replacement, true);
  assert.equal(comparison.leftIChoice, undefined);
  assert.equal(moves[0].event.type, 'J');
  assert.deepEqual(
    moves.filter((p) => p.event.lines).map((p) => p.event.lines),
    [2, 2],
  );
});

test('a visible O and two I pieces alone do not create a preference', () => {
  const { comparison } = decide(choice, false);
  assert.equal(comparison?.leftIChoice, undefined);
});
