'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const P = require('../st-planner');
const S = require('../st-structure');
const { paired, guard } = require('./fixtures/center-pair-quad.json');
function execute(observation, witnesses) {
  let state = R.createState(observation);
  return witnesses.map((witness) => {
    const r = R.replay(state, witness);
    assert(r.valid && !r.state.topOut);
    assert.equal(r.events.length, 1);
    assert(S.canonicalClear(r.events[0]));
    state = r.state;
    return r.events[0];
  });
}
function verify(fixture) {
  const { observation, options } = fixture;
  const advice = P.decide(observation, options);
  assert.equal(advice.recommendation.kind, 'supported');
  assert.equal(advice.evidence.strategy, 'canonical-right-ST');
  assert.equal(advice.evidence.resourceObligations.status, 'checked');
  assert(advice.metrics.nodes <= options.maxNodes);
  const physical = execute(
    observation,
    advice.continuation.map((p) => p.witness),
  );
  assert.deepEqual(
    physical,
    advice.continuation.map((p) => p.event),
  );
  return advice;
}
test('an ordered Center pair and the admitted Left fallback preserve the same immediate Tetris', () => {
  const result = verify(paired);
  const progress = result.metrics.contourRoutes;
  assert(progress.certifiedFallback);
  assert.equal(progress.selected, false);
  assert.equal(progress.centerPairQuad.locks, 3);
  assert(progress.centerPairQuad.nodes > 0);
  assert.equal(result.evidence.contourRoute, undefined);
  assert.equal(result.evidence.cycleResources.centerCompletions, 1);
  const path = result.continuation;
  assert.deepEqual(
    path.map((p) => p.event.type),
    ['O', 'J', 'I'],
  );
  for (const p of path.slice(0, 2))
    assert(p.event.cells.every(([x]) => x >= 4 && x < 7));
  assert.equal(path[1].structuralEvidence.allocation, 'center-completion');
  assert.equal(path[2].structuralEvidence.allocation, 'quad-cleanup');
  assert.equal(path[2].event.lines, 4);
  const saved = execute(paired.observation, [
    ['L', 'L', 'HD'],
    ['HOLD', 'L', 'L', 'R180', 'HD'],
    path[2].witness,
  ]);
  assert.equal(saved[1].type, 'L');
  assert.deepEqual(saved[2], path[2].event);
});
test('the same Left contour stays selected with S/L Center work still ahead of the I', () => {
  const result = verify(guard);
  assert.equal(result.metrics.contourRoutes.centerPairQuad, undefined);
  assert.equal(result.metrics.contourRoutes.selected, true);
  const path = result.continuation;
  assert.deepEqual(
    path.slice(0, 4).map((t) => t.event.type),
    ['O', 'S', 'L', 'I'],
  );
  assert(path[0].event.cells.every(([x]) => x < 4));
  assert.equal(path[2].structuralEvidence.allocation, 'center-completion');
  assert.equal(path[3].event.lines, 4);
});
