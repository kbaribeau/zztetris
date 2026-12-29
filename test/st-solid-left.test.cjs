'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  workerPlanner,
  validateAdvice,
  CONFIG,
} = require('../scripts/lib/st-simulation.cjs');
const { observation, options } = require('./fixtures/solid-left.json');
const R = require('../st-rules');
const S = require('../st-structure');
const P = require('../st-planner');
const M = require('../st-obligation-resources');
const Provider = require('../st-resource-provider');

function plan(overrides = {}) {
  return workerPlanner()({
    type: 'plan',
    id: 1,
    observation,
    previous: null,
    commitment: null,
    options: { ...CONFIG, ...options, ...overrides },
  });
}
test('a covered Left L has a supported solid sibling only after the distinct S jobs and Center L are proved', () => {
  const a = plan();
  validateAdvice(observation, a);
  const { queue } = options.obligationContext.inventory;
  const [early, late] = queue.filter((x) => x.type === 'S');
  assert.notEqual(early.bag, late.bag);
  assert.equal(a.recommendation.kind, 'supported');
  assert.deepEqual(a.metrics.solidLeft, {
    center: early.id,
    left: late.id,
    locks: 7,
  });
  assert.ok(a.metrics.nodes <= CONFIG.maxNodes);
  assert.equal(a.evidence.resourceObligations.status, 'checked');
  assert.equal(a.evidence.gapAccess.reachable, true);
  assert.equal(a.evidence.cycleDebt, 0);
  assert.equal(a.evidence.verifiedLocks, 7);
  assert.equal(a.evidence.knownPieceHorizon, 7);
  const route = a.continuation;
  assert.equal(route[0].event.type, 'L');
  assert.ok(route[0].event.cells.every(([x]) => x < 2));
  assert.deepEqual(
    route
      .filter((p) => p.event.type === 'S')
      .map((p) => p.structuralEvidence.allocation),
    ['center-partner-preparation', 'left-filler'],
  );
  assert.ok(route.some((p) => p.event.spin === 'full' && p.event.lines === 2));
  assert.equal(route.at(-1).structuralEvidence.allocation, 'center-completion');
  const root = Provider.startRoute(
    Provider.prepare(P.observe(observation), { ...CONFIG, ...options }),
    { horizon: 14, extendForced: false },
  );
  let s = M.position(root),
    phase = P.resolvePatternHistory(s, options.patternHistory);
  for (const p of route) {
    const r = R.replay(s, p.witness);
    assert.ok(r.valid && !r.state.topOut);
    assert.deepEqual(r.events, [p.event]);
    const next = S.advanceNotches(s.board, { ...p, state: r.state }, phase);
    assert.ok(next.valid && S.canonicalClear(p.event));
    assert.equal(p.structuralEvidence.newlyCovered, 0);
    s = r.state;
    phase = next.pattern;
  }
  const proof = M.checkPath(M.position(root), route, root);
  assert.ok(proof.valid);
  for (const field of ['pendingCenter', 'hangingS', 'hangingL', 'violations'])
    assert.deepEqual(proof.resource[field], []);
});
test('a shorter horizon cannot claim the two extra payments', () => {
  const a = plan({ depth: 5 });
  assert.equal(a.metrics.solidLeft, undefined);
  assert.ok((a.continuation?.length || 0) <= 5);
});
