'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const S = require('../st-structure');
const P = require('../st-planner');
const { active, held, guard } = require('./fixtures/left-support-s.json');

function checked({ observation, options }) {
  assert.equal(observation.queue.length, 6);
  const a = P.decide(observation, options);
  assert.equal(a.recommendation?.kind, 'supported', a.reason);
  assert.equal(a.evidence.strategy, 'canonical-right-ST');
  assert.equal(a.evidence.resourceObligations.status, 'checked');
  assert.ok(a.metrics.nodes <= options.maxNodes);
  let state = R.createState(observation);
  for (const p of a.continuation) {
    const r = R.replay(state, p.witness);
    assert.ok(r.valid && !r.state.topOut);
    assert.deepEqual(r.events, [p.event]);
    assert.ok(S.canonicalClear(p.event));
    state = r.state;
  }
  return a;
}
function columns(p) {
  return [...new Set(p.event.cells.map(([x]) => x + 1))].sort((a, b) => a - b);
}

test('active S can use the checked Left landing without paying the held S', () => {
  const result = checked(active),
    path = result.continuation;
  const m = result.metrics.leftSupportS;
  assert.equal(m.owed, active.options.obligationContext.inventory.hold.id);
  assert.equal(m.paidInBranch, false);
  assert.deepEqual(
    path.map((p) => p.event.type),
    ['L', 'Z', 'S', 'J', 'L', 'T', 'I'],
  );
  assert.deepEqual(columns(path[0]), [3, 4]);
  assert.deepEqual(columns(path[2]), [2, 3]);
  assert.ok(path.every((p) => !p.witness.includes('HOLD')));
  assert.equal(path[5].event.spin, 'full');
  assert.equal(path[5].event.lines, 2);
  assert.deepEqual(
    result.evidence.resourceObligations.hangingS.map((x) => x.id),
    [m.owed],
  );
});
test('using held L first can pay its own S on Left before O and J build Center', () => {
  const result = checked(held),
    p = result.continuation,
    m = result.metrics.leftSupportS;
  assert.equal(m.owed, held.options.obligationContext.inventory.active.id);
  assert.equal(m.paidInBranch, true);
  assert.deepEqual(
    p.slice(0, 4).map((k) => k.event.type),
    ['L', 'S', 'O', 'J'],
  );
  assert.deepEqual(columns(p[0]), [3, 4]);
  assert.deepEqual(columns(p[1]), [1, 2, 3]);
  assert.ok(p.slice(0, 2).every((k) => k.witness[0] === 'HOLD'));
  assert.equal(p[3].structuralEvidence.allocation, 'center-completion');
  assert.deepEqual(result.evidence.resourceObligations.hangingS, []);
  assert.deepEqual(result.evidence.resourceObligations.pendingCenter, []);
});
test('a different support deficit keeps the Center L and checked Right double', () => {
  const result = checked(guard),
    p = result.continuation;
  assert.equal(result.metrics.leftSupportS, undefined);
  assert.deepEqual(columns(p[0]), [5, 6]);
  assert.equal(p[0].event.type, 'L');
  assert.equal(p[3].event.spin, 'full');
  assert.equal(p[3].event.lines, 2);
});
