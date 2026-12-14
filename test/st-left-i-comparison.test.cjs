'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const P = require('../st-planner'),
  R = require('../st-rules'),
  S = require('../st-structure');
const {
  observation,
  options,
  saved,
  completion,
} = require('./fixtures/left-i-comparison.json');

function execute(witnesses) {
  let state = R.createState(observation);
  return witnesses.map((witness) => {
    const move = R.replay(state, witness);
    assert.equal(move.valid, true);
    assert.equal(move.events.length, 1);
    state = move.state;
    const event = move.events[0];
    assert.equal(S.canonicalClear(event), true);
    return { event, witness };
  });
}

function decide(witnesses) {
  const continuation = execute(witnesses);
  continuation.at(-1).structuralEvidence = {
    centerReservation: { completed: completion },
  };
  return P.decide(observation, {
    ...options,
    commitment: { observation, advice: { continuation } },
  });
}

test('a different vertical Left I can be compared on the same Center payment and scoring horizon', () => {
  const advice = decide(saved);
  assert.equal(advice.recommendation.kind, 'supported');
  const path = advice.continuation,
    m = advice.metrics.commitmentComparison;
  assert.equal(m.replacement, true);
  assert.equal(m.freshGoalLocks, 4);
  assert.equal(m.savedGoalLocks, 4);
  assert.equal(m.freshHorizon, 7);
  assert.equal(m.savedHorizon, 7);
  assert.equal(m.scoringTiming.allowed, true);
  assert.deepEqual(advice.metrics.leftIScoringComparison, {
    savedLocks: 4,
    replayedLocks: 3,
    horizon: 7,
  });
  assert(advice.metrics.nodes <= options.maxNodes);
  assert(path[1].event.cells.every(([x]) => x === 3));
  const actual = execute(path.map((p) => p.witness));
  const reference = execute([
    ...saved,
    ...path.slice(saved.length).map((p) => p.witness),
  ]);
  assert(reference[1].event.cells.every(([x]) => x === 2));
  assert.deepEqual(
    actual.map((p) => p.event),
    path.map((p) => p.event),
  );
  assert.deepEqual(actual.slice(2), reference.slice(2));
  assert.equal(actual[3].event.type, 'J');
  const score = actual.at(-1).event;
  assert.equal(score.type, 'T');
  assert.equal(score.spin, 'full');
  assert.equal(score.lines, 2);
});

test('the already matching Left I stays on the ordinary saved-prefix path', () => {
  const same = saved.slice();
  same[1] = ['L', 'CCW', 'HD'];
  const advice = decide(same);
  assert.equal(advice.recommendation.kind, 'supported');
  assert.equal(advice.metrics.leftIScoringComparison, undefined);
  assert(advice.continuation[1].event.cells.every(([x]) => x === 3));
  assert.deepEqual(
    advice.continuation.slice(0, 4).map((p) => p.event),
    execute(same).map((p) => p.event),
  );
  assert(advice.metrics.nodes <= options.maxNodes);
});
