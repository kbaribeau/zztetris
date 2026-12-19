'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('./fixtures/held-j-payment.json');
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
test('keep the held J payment, score and serve the other Left fit with the second public J', () => {
  const { a, m, prev } = decide(data.target);
  assert.equal(label(prev), 'O23 J567');
  assert.equal(label(m), 'O34 J567 S567 Z910 T789!2 L567 J23');
  assert.deepEqual(m[1].event, prev[1].event);
  assert.equal(m[4].event.spin, 'full');
  const original = replay(data.target.observation, data.target.expected);
  assert.deepEqual(
    m.slice(1, 6).map((x) => x.event),
    original.slice(1, 6).map((x) => x.event),
  );
  const paid = a.continuation.flatMap(
    ({ structuralEvidence: e }) => e.centerReservation?.completed || [],
  );
  assert.deepEqual(
    paid.map((x) => x.piece),
    ['J', 'L'],
  );
  for (const [j, i] of [
    [0, 1],
    [1, 5],
  ])
    assert.deepEqual(
      paid[j].cells.slice().sort(),
      m[i].event.cells.slice().sort(),
    );
  const proof = a.metrics.closeLeftWithJ;
  assert.equal(proof.column, 2);
  assert.equal(proof.paid, 'OJSZTLJ');
  assert.equal(proof.proofs.filter((z) => z.protect).length, 1);
  assert.ok(
    proof.proofs.find(
      (z) => z.protect && z.route === proof.paid && z.prior === 'JOSZTJ',
    ),
  );
  assert.equal(proof.after, a.metrics.nodes);
  assert.ok(proof.after > proof.before);
  assert.ok(m[6].event.cells.some(([x, y]) => x === 1 && y === 34));
  assert.ok(m.filter((t) => t.event.type === 'J').length === 2);
  assert.deepEqual(
    a.continuation.map((t) => t.structuralEvidence.allocation),
    [
      'left-filler',
      'center-completion',
      'center-partner-preparation',
      'right-cap-preparation',
      'scoring-double',
      'center-completion',
      'left-filler',
    ],
  );
  assert.equal(a.evidence.resourceObligations.pendingCenter.length, 0);
});
for (const [name, request] of Object.entries(data))
  if (name !== 'target')
    test('preserve existing checked plan for ' + name, () => {
      const { m, a } = decide(request);
      const expected = replay(request.observation, request.expected);
      assert.deepEqual(
        m.map((t) => t.event),
        expected.map((t) => t.event),
      );
      assert.deepEqual(
        m.map((t) => t.witness),
        expected.map((t) => t.witness),
      );
      assert.ok(!a.metrics.closeLeftWithJ);
    });

test('the second J cannot close the low floor from the original O height', () => {
  const { m } = decide(data.target);
  const old = replay(data.target.observation, [
    data.target.saved[0],
    ...m.slice(1).map((p) => p.witness),
  ]);
  assert.deepEqual(
    old.slice(1, 6).map((p) => p.event),
    m.slice(1, 6).map((p) => p.event),
  );
  assert.equal(old[6].event.type, 'J');
  assert.ok(!old[6].event.cells.some(([x, y]) => x === 1 && y === 34));
});
test('skipping either hold leaves the Center S or the low Left cell unpaid', () => {
  const { m, a } = decide(data.target);
  const skip = (i) =>
    replay(
      data.target.observation,
      m.map((p, j) =>
        i === j ? p.witness.filter((t) => t !== 'HOLD') : p.witness,
      ),
    );
  const noL = skip(5),
    noJ = skip(6);
  const [goal] =
    a.continuation[5].structuralEvidence.centerReservation.completed;
  assert.equal(goal.piece, 'L');
  assert.equal(noL[5].event.type, 'J');
  assert.ok(
    !noL
      .slice(5)
      .some(
        (p) =>
          p.event.type === goal.piece &&
          goal.cells.every(([x, y]) =>
            p.event.cells.some(([c, r]) => x === c && r === y),
          ),
      ),
  );
  assert.deepEqual(noJ[5].event, m[5].event);
  assert.equal(noJ[6].event.type, 'S');
  assert.ok(!noJ[6].event.cells.some(([x, y]) => x === 1 && y === 34));
});
