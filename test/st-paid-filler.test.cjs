'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('./fixtures/paid-filler.json');
const P = require('../st-planner');
const R = require('../st-rules');
const S = require('../st-structure');
function replay(raw, witnesses) {
  let state = R.createState(raw);
  return witnesses.map((witness) => {
    const r = R.replay(state, witness);
    assert.ok(r.valid && !r.state.topOut);
    assert.equal(r.events.length, 1);
    const [event] = r.events;
    state = r.state;
    assert.ok(S.canonicalClear(event));
    const holdCount = witness.filter((m) => m === 'HOLD').length;
    return {
      event,
      target: event.target,
      hold: !!holdCount,
      holdCount,
      witness,
    };
  });
}
const label = (m) =>
  m
    .map(
      ({ event: e }) =>
        e.type +
        [...new Set(e.cells.map(([x]) => x + 1))]
          .sort((a, b) => a - b)
          .join('') +
        (e.lines ? '!' + e.lines : ''),
    )
    .join(' ');
function decide({ observation, options, saved, goals }) {
  assert.equal(observation.queue.length, 6);
  assert.equal(options.maxNodes, 90000);
  assert.equal(options.timeMs, 5000);
  const prev = saved ? replay(observation, saved) : null;
  if (prev)
    for (const [i, move] of prev.entries()) {
      move.structuralEvidence = goals[i];
      for (const payment of goals[i].centerReservation?.completed || []) {
        assert.equal(payment.piece, move.event.type);
        assert.deepEqual(
          payment.cells.slice().sort(),
          move.event.cells.slice().sort(),
        );
      }
    }
  const commitment = prev
    ? {
        observation,
        advice: {
          ...prev[0],
          continuation: prev,
          evidence: { strategy: 'canonical-right-ST', cycleDebt: 0 },
        },
      }
    : null;
  if (prev?.some((p) => p.structuralEvidence.pairProgress)) {
    assert.ok(P.resourceGoal(prev));
    assert.ok(P.cycleResources(prev).centerPreparations);
  }
  const a = P.decide(observation, { ...options, commitment });
  assert.equal(a.recommendation.kind, 'supported');
  assert.equal(a.evidence.resourceObligations.status, 'checked');
  assert.ok(a.metrics.nodes <= options.maxNodes);
  const m = replay(
    observation,
    a.continuation.map((x) => x.witness),
  );
  assert.deepEqual(
    m.map((x) => x.event),
    a.continuation.map((x) => x.event),
  );
  return { a, m, prev };
}
function charge(a, tag) {
  const note = a.metrics[tag];
  assert.ok(note?.selected);
  assert.ok(note.before < note.after && note.after <= a.metrics.nodes);
  assert.ok(a.evidence.gapAccess.reachable);
}
test('close the active Center S with the held L before the same T double and I quad', () => {
  const d = data.pay,
    { a, m } = decide(d);
  assert.equal(label(m), 'S567 Z910 L567 T789!2 I8!4');
  const original = replay(d.observation, d.expected);
  assert.deepEqual(m.slice(3), original.slice(3, 5));
  assert.equal(m[3].event.spin, 'full');
  assert.equal(a.evidence.cycleResources.centerCompletions, 1);
  assert.equal(a.evidence.resourceObligations.pendingCenter.length, 0);
  assert.ok(!a.evidence.pendingLStage);
  charge(a, 'paidSCheck');
});
test('the same I services c1 immediately after the Left L and preserves the Z cap', () => {
  const d = data.immediate,
    { a, m } = decide(d);
  assert.equal(label(m), 'L234 I1 S234 S123 J234 O34 Z910');
  const old = replay(d.observation, d.expected);
  assert.deepEqual(m[1].event, old[1].event);
  assert.deepEqual(m.at(-1).event, old.at(-1).event);
  const before = R.replay(d.observation, m[0].witness).state.board;
  const floor = Math.max(...m[1].event.cells.map((c) => c[1]));
  for (let y = floor - 2; y <= floor; y++) {
    assert.equal(before[y][0], '.');
    assert.notEqual(before[y][1], '.');
  }
  assert.deepEqual(
    a.assessment.heights.slice(0, 7),
    [8, 10, 12, 12, 11, 11, 11],
  );
  assert.equal(a.evidence.dependencyDebt, 0);
  charge(a, 'immediateI');
});
test('recover the certified twin O prefix only with its complete scoring and cap suffix', () => {
  const d = data.twin,
    { a, m } = decide(d);
  assert.equal(label(m), 'O12 O12 T789!2 Z910');
  const old = replay(d.observation, d.expected);
  assert.equal(label(old), 'O45 O34 T789!2 Z910');
  assert.deepEqual(m.slice(2), old.slice(2));
  assert.equal(a.assessment.center.partnerDeficit, 0);
  assert.equal(a.evidence.resourceObligations.pendingCenter.length, 0);
  charge(a, 'compactTwin');
});
for (const [key, description] of Object.entries({
  laterPayment: 'the L arriving after the two scores is a different decision',
  rightQuad: 'do not spend a real Right quad on a new Left job',
  fundedO: 'keep the already funded O and J on Center',
  alreadyPaid: 'preserve a checked S and L followed by a double and quad',
  retainedI: 'keep the earlier Center payment and both I placements',
  otherWait: 'a wait without the matching pair of scores stays intact',
})) {
  test(description, () => {
    const d = data[key],
      { a, m } = decide(d);
    assert.deepEqual(m, replay(d.observation, d.expected));
    for (const flag of ['paidSCheck', 'immediateI', 'compactTwin'])
      assert.ok(!a.metrics[flag]?.selected);
  });
}
