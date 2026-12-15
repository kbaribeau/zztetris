'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const P = require('../st-planner');
const S = require('../st-structure');
const { well, double } = require('./fixtures/contour-well.json');

function checked({ observation, options }, maxNodes = options.maxNodes) {
  const result = P.decide(observation, { ...options, maxNodes });
  assert.equal(result.recommendation.kind, 'supported');
  assert.equal(result.evidence.resourceObligations.status, 'checked');
  assert(result.metrics.nodes <= maxNodes);
  assert.equal(result.continuation.length, result.evidence.verifiedLocks);
  let state = R.createState(observation);
  for (const { witness, event } of result.continuation) {
    const r = R.replay(state, witness);
    assert(r.valid && !r.state.topOut && S.canonicalClear(event));
    assert.deepEqual(r.events, [event]);
    state = r.state;
  }
  return result;
}

test('a later admitted double survives an early non-scoring O/J contour', () => {
  const result = checked(double);
  const lane = result.metrics.contourRoutes;
  assert(lane.selected);
  assert.equal(lane.wellPair, undefined);
  assert.equal(result.continuation[5].event.lines, 2);
  assert.equal(result.continuation[5].event.spin, 'full');
  assert.equal(result.continuation[5].event.type, 'T');
});

test('a complete contour remains available if checking the open well is interrupted', () => {
  // Enough work for the entire six-lock contour, too little for the alternative.
  const result = checked(well, 60000);
  const lane = result.metrics.contourRoutes;
  assert(lane.selected && lane.certifiedFallback);
  assert.deepEqual(
    result.continuation.map((p) => p.event.type),
    ['O', 'J', 'L', 'S', 'S', 'J'],
  );
  assert(result.evidence.contourRoute);
  assert(lane.wellPair?.incomplete);
  assert(result.evidence.searchIncomplete && result.evidence.budgetExhausted);
});

test('a visible I fills the deep Left well while O and J finish Center', () => {
  const result = checked(well);
  assert.equal(result.hold, false);
  assert.equal(result.continuation[0].event.type, 'S');
  const lane = result.metrics.contourRoutes;
  assert(lane.certifiedFallback && !lane.selected);
  assert(lane.wellPair.nodes > 0 && !lane.wellPair.incomplete);
  assert.equal(result.evidence.contourRoute, undefined);
  assert.equal(
    result.evidence.verifiedLocks,
    well.observation.queue.length + 1,
  );
  assert.equal(result.evidence.endpointTEntry, 'reachable-if-T-available');
  assert(result.evidence.gapAccess.reachable);
  const center = result.continuation.filter(({ event: e }) =>
    e.cells.every(([x]) => x >= 4 && x < 7),
  );
  assert.deepEqual(
    center.map((p) => p.event.type),
    ['O', 'J'],
  );
  assert.equal(center[1].structuralEvidence.allocation, 'center-completion');
  const fills = result.continuation.filter(({ event: e }) => e.type === 'I');
  assert.equal(fills.length, 1);
  assert(fills[0].event.cells.every(([x]) => x === 0));
  assert.equal(result.evidence.cycleResources.lines, 0);
  assert.equal(result.evidence.cycleResources.centerCompletions, 1);
  assert(
    !result.evidence.unresolvedObligations.some(
      (t) => t.kind === 'left-surface',
    ),
  );
});
