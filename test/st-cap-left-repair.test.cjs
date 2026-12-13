'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../st-planner');
const R = require('../st-rules');
const S = require('../st-structure');
const Context = require('../st-obligation-context');
const Provider = require('../st-resource-provider');
const Resources = require('../st-obligation-resources');

// Public observations only. Both the competing repair and every control
// must be found by the actual planner under their original search limits.
const [repair, ordinary, scoring] = require('./fixtures/cap-left-repair.json');

function decide(input, options = {}) {
  const q = structuredClone(input);
  let ticks = 0;
  const advice = P.decide(q.observation, {
    ...q.options,
    ...options,
    now: () => Math.floor(ticks++ / 1024),
  });
  assert.deepEqual(q, input);
  assert.equal(advice.recommendation.kind, 'supported');
  assert.ok(advice.metrics.nodes <= q.options.maxNodes);
  assert.equal(advice.metrics.certifiedHorizon, advice.continuation.length);
  return advice;
}
function replay(input, result) {
  const frame = Provider.prepare(input.observation, input.options);
  const atBoundary =
    result.evidence.openingHandoff?.decision === 'fresh-supported-maintenance';
  let m = Provider.startRoute(
    atBoundary ? Provider.projectHandoff(frame) : frame,
    { horizon: 14 },
  );
  assert.equal(result.evidence.resourceObligations.status, 'checked');
  assert.equal(
    Resources.rootBinding(m),
    result.evidence.resourceObligations.binding,
  );
  const states = [];
  for (const step of result.continuation) {
    const before = Resources.position(m);
    const literal = R.replay(before, step.witness);
    assert.ok(literal.valid);
    assert.deepEqual(literal.events, [step.event]);
    assert.equal(literal.state.topOut, false);
    assert.ok(S.canonicalClear(step.event));
    m = Resources.step(before, step, m);
    states.push(m);
  }
  return states;
}

test('A fresh Right cap can keep its checked J repair at the same draw frontier', () => {
  const result = decide(repair, { usageTelemetry: true });
  const {
    protectedRepair: proof,
    handoffWork: { fresh },
    nodes,
  } = result.metrics;
  assert.equal(
    result.evidence.openingHandoff.decision,
    'fresh-supported-maintenance',
  );
  assert.equal(proof.selected, true);
  assert.equal(proof.chosen, result.continuation.length);
  assert.ok(proof.chosen < proof.alternative);
  assert.ok(proof.proofWork < proof.total);
  assert.equal(proof.total, fresh.nodes);
  assert.equal(
    nodes,
    repair.options.maxNodes - fresh.remainingNodes + fresh.nodes,
  );
  assert.equal(fresh.usage.selected.locks, proof.chosen);
  assert.deepEqual(fresh.usage.selected.rank, result.evidence.structuralRank);
  assert.equal(result.evidence.cycleResources.lines, 0);
  assert.equal(result.evidence.cycleResources.leftRepairs, 1);
  assert.equal(result.continuation.map((t) => t.event.type).join(''), 'ZJOIL');
  const [cap, payment] = result.continuation;
  assert.equal(cap.structuralEvidence.allocation, 'right-cap-preparation');
  const goal = payment.structuralEvidence.leftRepair;
  assert.equal(goal.pieceId, 20);
  assert.equal(goal.piece, 'J');
  assert.deepEqual(goal.beforeProfile, [4, 6, 5, 7]);
  assert.deepEqual(goal.resultProfile, [7, 7, 5, 7]);
  assert.deepEqual(payment.event.cells, goal.cells);
  const states = replay(repair, result),
    end = states.at(-1);
  assert.equal(states[0].active.id, goal.pieceId);
  assert.equal(end.active.type, 'J');
  assert.equal(end.hold.type, 'Z');
  assert.deepEqual(end.pendingCenter, []);
  assert.deepEqual(end.hangingL, []);
  assert.deepEqual(end.hangingS, []);
  assert.equal(end.extraZ, 'available');
  assert.equal(
    result.assessment.right.entry.status,
    'reachable-if-T-available',
  );
});

test('The handoff preference does not carry over to the identical ordinary request', () => {
  const { observation, options } = repair;
  const marked = Context.handoff(
    Context.importState(options.obligationContext, { position: observation }),
    { position: observation },
  );
  const input = {
    observation,
    options: {
      ...options,
      openingPhase: false,
      openingClear: null,
      openingForecast: null,
      obligationContext: Context.exportState(marked.context),
    },
  };
  const x = decide(input);
  assert.equal(x.metrics.protectedRepair, undefined);
  assert.equal(x.evidence.cycleResources.tsds, 1);
  assert.equal(x.evidence.cycleResources.leftRepairs, 0);
  const steps = replay(input, x);
  assert.equal(steps[4].pendingCenter[0].family, 'OJ');
  assert.equal(steps[4].pendingCenter[0].rootId, 21);
  assert.deepEqual(steps[5].pendingCenter, []);
});

test('A real Center O and J payment following a capped double still works', () => {
  const advice = decide(ordinary);
  assert.equal(advice.metrics.protectedRepair, undefined);
  assert.equal(advice.continuation[1].event.lines, 2);
  assert.equal(advice.continuation[2].event.type, 'O');
  assert.equal(advice.continuation[3].event.type, 'J');
  const steps = replay(ordinary, advice);
  assert.equal(steps[2].pendingCenter[0].family, 'OJ');
  assert.equal(steps[2].pendingCenter[0].rootId, 47);
  assert.deepEqual(steps[3].pendingCenter, []);
});

test('A distinct fresh cap preserves its checked T-spin double', () => {
  const advice = decide(scoring);
  assert.equal(
    advice.evidence.openingHandoff.decision,
    'fresh-supported-maintenance',
  );
  assert.equal(advice.metrics.protectedRepair, undefined);
  assert.equal(advice.evidence.cycleResources.tsds, 1);
  assert.equal(advice.continuation.at(-1).event.lines, 2);
  replay(scoring, advice);
});
