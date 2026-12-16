'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const S = require('../st-structure');
const P = require('../st-planner');
const { paired, guard } = require('./fixtures/center-pair-double.json');

function play(observation, witnesses) {
  let state = R.createState(observation);
  return witnesses.map((witness) => {
    const replay = R.replay(state, witness);
    assert(replay.valid && !replay.state.topOut);
    assert.equal(replay.events.length, 1);
    const [event] = replay.events;
    assert(S.canonicalClear(event));
    state = replay.state;
    return event;
  });
}

function checked({ observation, options }) {
  assert.equal(observation.queue.length, 6);
  const advice = P.decide(observation, options);
  assert.equal(advice.recommendation.kind, 'supported');
  assert.equal(advice.evidence.strategy, 'canonical-right-ST');
  assert.equal(advice.evidence.resourceObligations.status, 'checked');
  assert(advice.metrics.nodes <= options.maxNodes);
  const path = advice.continuation;
  assert.deepEqual(
    play(
      observation,
      path.map((p) => p.witness),
    ),
    path.map((p) => p.event),
  );
  return advice;
}

test('a Center L/O and Left J keep the same double with one I for two prospective Left wells', () => {
  const result = checked(paired);
  const path = result.continuation;
  assert.deepEqual(result.witness, ['HOLD', 'CW', 'HD']);
  const route = result.metrics.visibleCenterRoute;
  assert.equal(route.needed, 2);
  assert.equal(route.supply, 1);
  assert(route.flush);
  assert.equal(route.protectedScore, 5);
  assert.deepEqual(
    path.map((p) => p.event.type),
    ['L', 'O', 'J', 'Z', 'T', 'S', 'I'],
  );
  assert(
    path
      .slice(0, 2)
      .every((p) => p.event.cells.every(([x]) => x >= 4 && x < 7)),
  );
  assert.equal(path[1].structuralEvidence.allocation, 'center-completion');
  assert(path[2].event.cells.every(([x]) => x === 2 || x === 3));
  assert.equal(path[4].event.spin, 'full');
  assert.equal(path[4].event.lines, 2);
  assert(path[6].event.cells.every(([x]) => x === 0));
  const other = play(paired.observation, [
    ['HOLD', 'L', 'L', 'CCW', 'HD'],
    ['HD'],
    ['R', 'R180', 'HD'],
    path[3].witness,
    path[4].witness,
  ]);
  assert.deepEqual(other.slice(3), [path[3].event, path[4].event]);
});

test('an existing Center L/O keeps its Left I payment and full double without the J detour', () => {
  const result = checked(guard);
  assert.equal(result.metrics.visibleCenterRoute, undefined);
  const path = result.continuation;
  assert.deepEqual(
    path.map((p) => p.event.type),
    ['L', 'O', 'Z', 'S', 'I', 'T'],
  );
  assert.equal(path[1].structuralEvidence.allocation, 'center-completion');
  assert(path[4].event.cells.every(([x]) => x === 3));
  assert.equal(path[5].event.spin, 'full');
  assert.equal(path[5].event.lines, 2);
});
