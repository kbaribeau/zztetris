'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules'),
  P = require('../st-planner'),
  S = require('../st-structure'),
  Provider = require('../st-resource-provider'),
  Resources = require('../st-obligation-resources');
const [well, other, payment] = require('./fixtures/left-well-double.json');

function decide(q, options = {}) {
  const copy = structuredClone(q);
  let i = 0;
  const answer = P.decide(copy.observation, {
    ...copy.options,
    ...options,
    now: () => Math.floor(i++ / 1024),
  });
  assert.deepEqual(copy, q);
  assert.equal(answer.recommendation.kind, 'supported');
  assert.equal(answer.evidence.strategy, 'canonical-right-ST');
  assert.equal(answer.evidence.resourceObligations.status, 'checked');
  assert.ok(answer.metrics.nodes <= (options.maxNodes ?? q.options.maxNodes));
  let m = Provider.startRoute(Provider.prepare(q.observation, q.options), {
    horizon: 14,
  });
  assert.equal(
    Resources.rootBinding(m),
    answer.evidence.resourceObligations.binding,
  );
  for (const placement of answer.continuation) {
    const pos = Resources.position(m),
      game = R.replay(pos, placement.witness);
    assert.ok(game.valid);
    assert.deepEqual(game.events, [placement.event]);
    assert.ok(S.canonicalClear(placement.event));
    assert.equal(game.state.topOut, false);
    m = Resources.step(pos, placement, m);
  }
  return { answer, endpoint: m };
}
test('An already checked double can pay a deep Left well without spending the next I', () => {
  const { answer: short } = decide(well, { maxNodes: 45000 });
  const { answer, endpoint } = decide(well, { usageTelemetry: true });
  assert.equal(short.metrics.protectedWell, undefined);
  const w = answer.metrics.protectedWell;
  assert.equal(w.selected, true);
  assert.equal(w.column, 3);
  assert.equal(w.alternativeColumn, 2);
  assert.equal(w.total, answer.metrics.nodes);
  assert.ok(w.total > w.proofWork);
  assert.ok(w.alternative > w.chosen);
  assert.equal(w.chosen, answer.continuation.length);
  assert.equal(answer.metrics.certifiedHorizon, w.chosen);
  const proof = (t) =>
    t.continuation.map((z) => [z.event, z.witness, z.resultContext]);
  assert.deepEqual(proof(answer), proof(short));
  assert.equal(answer.evidence.cycleResources.tsds, 1);
  assert.equal(answer.evidence.cycleResources.iFillers, 1);
  assert.equal(endpoint.extraZ, 'used');
  assert.equal(endpoint.hold.type, 'I');
  assert.equal(endpoint.hold.id, 29);
  assert.equal(endpoint.pendingCenter.length, 0);
  assert.deepEqual(
    answer.assessment.heights.slice(0, 7),
    [12, 10, 10, 10, 10, 10, 10],
  );
  assert.equal(answer.metrics.usage.selected.locks, w.chosen);
});
test('A vertical Left I may still bypass a deep slot without a competing checked double', () => {
  const { answer } = decide(other);
  assert.equal(answer.metrics.protectedWell, undefined);
  assert.ok(answer.continuation[0].event.cells.every(([x]) => x === 3));
  assert.equal(answer.evidence.cycleResources.tsds, 0);
});
test('A longer checked scoring plan that pays the slot retains its own proof', () => {
  const { answer } = decide(payment);
  assert.equal(answer.metrics.protectedWell, undefined);
  assert.equal(answer.evidence.cycleResources.tsds, 1);
  assert.ok(answer.continuation[0].event.cells.every(([x]) => x === 3));
  assert.equal(
    answer.continuation.map((u) => u.event.type).join(''),
    'IOOTJZS',
  );
});
