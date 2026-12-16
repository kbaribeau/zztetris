'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  P = require('../st-planner'),
  R = require('../st-rules'),
  S = require('../st-structure');
const fixture = require('./fixtures/level-center-pair.json');
function request() {
  const { observation, options, advice } = structuredClone(fixture);
  return [
    observation,
    {
      ...options,
      commitment: { observation: structuredClone(observation), advice },
    },
  ];
}
function compare(path) {
  return path.map((p) => [p.event, p.holdCount]);
}
test('a checked low Center return keeps the entire paid S/L commitment', () => {
  const [s, options] = request(),
    path = options.commitment.advice.continuation;
  assert.equal(P.assess(s.board).maintenanceScope, false);
  assert.equal(s.queue.length, 6);
  assert.equal(s.hold, 'L');
  const a = P.decide(s, options);
  assert.equal(a.recommendation?.kind, 'supported', a.reason);
  assert.equal(a.evidence.resourceObligations.status, 'checked');
  assert.equal(a.evidence.commitmentRetained, true);
  assert.equal(a.evidence.baseRepairRetained, true);
  assert.equal(a.evidence.verifiedLocks, 4);
  assert.equal(a.evidence.gapAccess.reachable, true);
  assert.deepEqual(compare(a.continuation), compare(path));
  assert.equal(a.metrics.levelBaseReentry.selected, true);
  assert.equal(a.metrics.certifiedHorizon, 4);
  // The original landing enumeration may also prove the second lookup
  // in this decision. Count actual work, never charge that lookup twice.
  assert.ok(
    a.metrics.retainedBaseRepairNodes > 0 ||
      a.metrics.queries?.avoidedNodes > 0,
  );
  assert.ok(
    a.metrics.nodes > a.metrics.retainedBaseRepairNodes &&
      a.metrics.nodes <= options.maxNodes,
  );
  let state = s,
    phase = P.resolvePatternHistory(s, options.patternHistory);
  const roles = [];
  for (const step of a.continuation) {
    const r = R.replay(state, step.witness);
    assert.ok(r.valid && !r.state.topOut);
    assert.deepEqual(r.events, [step.event]);
    const p = { ...step, state: r.state },
      next = S.advanceNotches(state.board, p, phase);
    assert.ok(next.valid);
    roles.push(
      S.transition(state, p, undefined, { notches: phase }).allocation,
    );
    phase = next.pattern;
    state = r.state;
  }
  assert.deepEqual(roles.slice(0, 2), [
    'center-partner-preparation',
    'center-completion',
  ]);
  assert.deepEqual(
    a.continuation.slice(0, 2).map((p) => [p.event.type, p.holdCount]),
    [
      ['S', 0],
      ['L', 1],
    ],
  );
});
test('an uncommitted S still uses one lock and no repair certificate', () => {
  const [s, options] = request();
  delete options.commitment;
  const a = P.decide(s, options);
  assert.equal(a.continuation.length, 1);
  assert.deepEqual(
    a.continuation[0].event.cells.slice().sort(),
    fixture.advice.continuation[0].event.cells.slice().sort(),
  );
  assert.equal(a.evidence.levelBaseReentry.level, 2);
  assert.equal(a.evidence.commitmentRetained, false);
  assert.equal(a.evidence.baseRepairRetained, undefined);
});
test('changed observation, wrong payment or stale suffix cannot be truncated to the S', () => {
  for (const invalidate of [
    (c) => {
      c.observation.hold = 'I';
    },
    (c) => {
      c.observation.queue.push('L');
    },
    (c) => {
      c.advice.evidence.resourceObligations.binding = 'stale';
    },
    (c) => {
      c.advice.continuation[1].holdCount = 0;
    },
    (c) => {
      c.advice.continuation[1].witness.shift();
    },
    (c) => {
      c.advice.continuation.at(-1).witness = ['HD'];
    },
    (c) => {
      c.advice.continuation.at(-1).holdCount = 1;
    },
    (c) => {
      c.advice.continuation.at(-1).event.type = 'Z';
    },
  ]) {
    const [s, options] = request();
    invalidate(options.commitment);
    assert.equal(P.decide(s, options).target, null, String(invalidate));
  }
});
test('level return obeys construction, Hold and budget limits', () => {
  for (const patch of [
    { disableConstruction: true },
    { allowHold: false },
    { deadline: 0 },
    { maxNodes: 10 },
  ]) {
    const [s, options] = request(),
      a = P.decide(s, { ...options, ...patch });
    assert.equal(a.target, null, JSON.stringify(patch));
    assert.ok(a.metrics.nodes <= (patch.maxNodes ?? options.maxNodes));
  }
});
test('checking the S alone cannot spend the remaining budget twice', () => {
  const [s, options] = request(),
    a = P.decide(s, options);
  assert.ok(a.target, a.reason);
  const maxNodes =
    a.metrics.nodes -
    a.metrics.retainedBaseRepairNodes -
    (a.metrics.gapAccessNodes || 0);
  assert.ok(maxNodes > 0);
  const short = P.decide(s, { ...options, maxNodes });
  assert.equal(short.target, null);
  assert.ok(short.metrics.nodes <= maxNodes);
  assert.equal(short.metrics.levelBaseReentry.selected, false);
});
