'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const P = require('../st-planner');
const S = require('../st-structure');
const Context = require('../st-obligation-context');
const Provider = require('../st-resource-provider');
const Resources = require('../st-obligation-resources');

// Two recorded public decisions. The worker sees the authentic forecast,
// accounting and visible supply. No later draws are part of either fixture.
const [cap, other] = require('./fixtures/cap-cycle.json');
function request(input, overrides = {}) {
  const q = structuredClone(input);
  let clock = 0;
  const result = P.decide(q.observation, {
    ...q.options,
    ...overrides,
    now: () => Math.floor(clock++ / 1024),
  });
  assert.deepEqual(q, input);
  assert.equal(result.recommendation.kind, 'supported');
  assert.equal(
    result.evidence.openingHandoff.decision,
    'fresh-supported-maintenance',
  );
  const { nodes, handoffWork, certifiedHorizon } = result.metrics;
  const { fresh } = handoffWork;
  assert.equal(fresh.selected, true);
  assert.ok(fresh.nodes <= fresh.remainingNodes);
  assert.equal(
    nodes,
    (overrides.maxNodes ?? input.options.maxNodes) -
      fresh.remainingNodes +
      fresh.nodes,
  );
  assert.equal(certifiedHorizon, result.continuation.length);
  return result;
}

function replay(input, advice) {
  const raw = input.observation;
  const frame = Provider.projectHandoff(Provider.prepare(raw, input.options));
  let current = Provider.startRoute(frame, { horizon: 14 });
  assert.equal(advice.evidence.resourceObligations.status, 'checked');
  assert.equal(
    advice.evidence.resourceObligations.binding,
    Resources.rootBinding(current),
  );
  for (const step of advice.continuation) {
    const before = Resources.position(current);
    const r = R.replay(before, step.witness);
    assert.ok(r.valid);
    assert.deepEqual(r.events, [step.event]);
    assert.ok(S.canonicalClear(step.event));
    assert.equal(r.state.topOut, false);
    current = Resources.step(before, step, current);
  }
  return current;
}

test('A deeper handoff keeps its already checked cap and double when another plan would spend the extra Z', () => {
  const normal = request(cap, { maxNodes: 45000 });
  const longer = request(cap, { usageTelemetry: true });
  assert.equal(normal.metrics.protectedCycle, undefined);
  const {
    protectedCycle: kept,
    handoffWork: { fresh },
  } = longer.metrics;
  assert.equal(kept.selected, true);
  assert.ok(kept.alternative > kept.chosen);
  assert.equal(kept.chosen, longer.continuation.length);
  assert.equal(kept.total, fresh.nodes);
  assert.ok(kept.total > kept.initialProofWork);
  assert.equal(fresh.usage.families.visibleCyclePreparation.selected, 1);
  assert.deepEqual(fresh.usage.selected.rank, longer.evidence.structuralRank);
  assert.equal(fresh.usage.selected.locks, kept.chosen);
  const actions = (x) =>
    x.continuation.map((t) => [t.event, t.witness, t.resultContext]);
  assert.deepEqual(actions(longer), actions(normal));
  assert.equal(
    longer.continuation[0].structuralEvidence.allocation,
    'right-cap-preparation',
  );
  assert.equal(longer.evidence.cycleResources.tsds, 1);
  assert.equal(
    longer.evidence.preparationProof.kind,
    'visible-cycle-T-conservation',
  );
  const endpoint = replay(cap, longer);
  assert.equal(endpoint.extraZ, 'available');
  assert.equal(endpoint.hold.type, 'J');
  assert.equal(endpoint.pendingCenter[0].family, 'LO');
  assert.equal(endpoint.hangingS[0].id, 26);
  const opts = {
    ...cap.options,
    openingPhase: false,
    openingClear: null,
    openingForecast: null,
  };
  assert.equal(P.revalidate(cap.observation, longer, opts), null);
  const marked = Context.handoff(
    Context.importState(opts.obligationContext, { position: cap.observation }),
    { position: cap.observation },
  );
  assert.ok(
    P.revalidate(cap.observation, longer, {
      ...opts,
      obligationContext: Context.exportState(marked.context),
    }),
  );
});

test('Unrelated fresh handoff can take the deeper non-scoring route', () => {
  const result = request(other);
  assert.equal(result.metrics.protectedCycle, undefined);
  assert.equal(
    result.continuation.map((t) => t.event.type).join(''),
    'OIZLSOI',
  );
  assert.equal(result.evidence.cycleResources.lines, 0);
  replay(other, result);
});

test('The same position in ordinary maintenance cannot claim the handoff preference', () => {
  const position = cap.observation;
  const marked = Context.handoff(
    Context.importState(cap.options.obligationContext, { position }),
    { position },
  );
  let clock = 0;
  const advice = P.decide(position, {
    ...cap.options,
    now: () => Math.floor(clock++ / 1024),
    openingPhase: false,
    openingClear: null,
    openingForecast: null,
    obligationContext: Context.exportState(marked.context),
  });
  assert.equal(advice.evidence.strategy, 'canonical-right-ST');
  assert.equal(advice.metrics.firstCertified.locks, 5);
  assert.equal(advice.metrics.protectedCycle, undefined);
  assert.equal(advice.evidence.resourceObligations.extraZ, 'used');
  assert.equal(
    advice.continuation.map((t) => t.event.type).join(''),
    'ZJIJLSZ',
  );
  replay(cap, advice);
});
