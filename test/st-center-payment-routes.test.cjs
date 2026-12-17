'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('./fixtures/center-payment-routes.json');
const P = require('../st-planner');
const R = require('../st-rules');
const S = require('../st-structure');
const A = require('../st-access');

// Use only the public position and saved witnesses. Recreate every event with the rules engine.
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
function leftProfiles(before, path) {
  let state = R.createState(before);
  return path.map(({ witness }) => {
    state = R.replay(state, witness).state;
    return Array.from({ length: 4 }, (_, x) => {
      const top = state.board.findIndex((row) => row[x] !== '.');
      return top < 0 ? 0 : state.board.length - top;
    });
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
  assert.equal(options.width, 8);
  assert.equal(options.depth, null);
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

test('keep the Right Tetris while L pays Center and S repairs the covered Left cells', () => {
  const { m, a } = decide(data.spare),
    o = data.spare.observation;
  assert.deepEqual(m, replay(o, data.spare.plan));
  assert.equal(label(m), 'S567 O12 J12 I8!4 L567 S23');
  assert.deepEqual(m[3].event, replay(o, data.spare.expected)[3].event);
  assert.equal(a.metrics.houseVisiblePair.selected, true);
  assert.deepEqual(
    a.continuation.map((p) => p.structuralEvidence.dependencyDebt),
    [0, 0, 6, 6, 6, 2],
  );
  assert.equal(
    a.continuation[4].structuralEvidence.allocation,
    'center-completion',
  );
  assert.deepEqual(a.evidence.cavityRepair.outstandingCells, []);
  const seen = [];
  let before = R.createState(o);
  for (const p of m) {
    before = R.replay(before, p.witness).state;
    seen.push(A.covered(before.board).filter(([x]) => x < 4));
  }
  assert.deepEqual(seen[2], [
    [1, 27],
    [1, 28],
  ]);
  assert.deepEqual(seen[3], [
    [1, 31],
    [1, 32],
  ]);
  assert.deepEqual(seen[4], seen[3]);
  assert.deepEqual(seen[5], []);
  assert.equal(m[5].witness.length, 17);
  assert.equal(before.hold, 'T');
});

test('a legal alternate S does not pay the overlay', () => {
  const { observation, plan, otherS, options } = data.spare;
  assert.equal(otherS.length, 6);
  for (const s of otherS) {
    const m = replay(observation, [...plan.slice(0, 5), s]);
    assert.ok(!P.checkedCoveredRepair(observation, m, options));
  }
});

test('replacing L with a Left filler breaks the exact S landing', () => {
  const { observation, plan, otherL } = data.spare;
  assert.equal(otherL.length, 13);
  const expected = replay(observation, plan)[5].event;
  for (const w of otherL) {
    let state = R.createState(observation);
    for (const v of [...plan.slice(0, 4), w]) {
      const q = R.replay(state, v);
      assert.ok(q.valid && q.events.length === 1);
      state = q.state;
    }
    const z = R.replay(state, plan[5]);
    if (z.valid && z.events.length === 1)
      assert.notDeepEqual(z.events[0], expected);
  }
});

test('exit a tracked D through the retained Left S and actual J payment while using the known I input', () => {
  const { a, m, prev } = decide(data.saveLeft),
    before = data.saveLeft.observation,
    prior = replay(before, data.saveLeft.expected);
  assert.ok(
    data.saveLeft.options.obligationContext.state.dPending &&
      S.leftSurface.isD(before.board),
  );
  assert.equal(label(prev), 'S34 J567');
  assert.equal(label(prior), 'O23 J567 S567 Z910 I4 T789!2 L567');
  assert.equal(label(m), 'S34 J567 L56 Z910 I4 T789!2 O67');
  assert.deepEqual(
    m.slice(0, 2).map((p) => p.event),
    prev.map((p) => p.event),
  );
  for (const i of [1, 3, 5]) assert.deepEqual(m[i], prior[i]);
  assert.deepEqual(m[4].witness, prior[4].witness);
  assert.ok(m[4].event.cells.every(([x]) => x === 3));
  assert.equal(a.evidence.resourceObligations.pendingCenter.length, 0);
  assert.equal(a.evidence.cycleResources.centerCompletions, 2);
  assert.ok(a.evidence.gapAccess.reachable);
  assert.equal(a.evidence.cycleResources.iFillers, 1);
  assert.ok(
    a.metrics.savedLeftJobs.selected && a.metrics.savedLeftJobs.original === 2,
  );
  assert.ok(a.metrics.savedLeftJobs.after > a.metrics.savedLeftJobs.before);
  assert.deepEqual(leftProfiles(before, prior)[0], [12, 15, 15, 12]);
  assert.deepEqual(leftProfiles(before, m)[0], [12, 13, 15, 14]);
  assert.ok(
    leftProfiles(before, m).every((h) =>
      h.every(
        (v, x) =>
          Math.min(x ? h[x - 1] : Infinity, x === 3 ? Infinity : h[x + 1]) - v <
          3,
      ),
    ),
  );
  assert.deepEqual(
    a.continuation.map((t) => t.structuralEvidence.crossRegion),
    [false, false, false, false, false, true, false],
  );
  assert.ok(a.continuation.every((t) => !t.structuralEvidence.newlyCovered));
});

test('repay a held S before the same double if both Left fillers would need a missing I', () => {
  const { a, m, prev } = decide(data.repayS),
    before = data.repayS.observation;
  assert.equal(label(prev), 'L234 S234 T789!2');
  assert.equal(label(m), 'S567 L567 T789!2');
  assert.deepEqual(
    {
      ...m[2],
      structuralEvidence: {
        allocation: a.continuation[2].structuralEvidence.allocation,
      },
    },
    prev[2],
  );
  assert.equal(a.evidence.resourceObligations.pendingCenter.length, 0);
  assert.equal(a.evidence.cycleResources.centerCompletions, 1);
  assert.ok(a.evidence.gapAccess.reachable);
  assert.ok(
    a.metrics.spareSL.selected &&
      a.metrics.spareSL.needed === 1 &&
      a.metrics.spareSL.valid === 1,
  );
  assert.ok(a.metrics.spareSL.after > a.metrics.spareSL.before);
  assert.deepEqual(leftProfiles(before, prev)[2], [5, 9, 10, 10]);
  assert.deepEqual(leftProfiles(before, m)[2], [5, 7, 7, 7]);
  assert.deepEqual(
    a.continuation.map((t) => t.structuralEvidence.crossRegion),
    [false, false, true],
  );
  assert.ok(a.continuation.every((t) => !t.structuralEvidence.newlyCovered));
});

// These public controls cover the original S and I service choices, paid J
// and O commitments and wells where the existing continuation still works.
for (const key of [
  'sameS',
  'cleanup',
  'repair',
  'heldO1',
  'heldO2',
  'heldO3',
  'heldO4',
  'paidLeftI',
  'otherLeftI',
  'otherWells',
]) {
  test('preserve the checked plan for ' + key, () => {
    const request = data[key];
    const { m, a } = decide(request);
    assert.deepEqual(m, replay(request.observation, request.expected));
    assert.ok(!a.metrics.houseVisiblePair?.selected);
    assert.ok(!a.metrics.savedLeftJobs?.selected);
    assert.ok(!a.metrics.spareSL?.selected);
    if (['paidLeftI', 'otherLeftI', 'otherWells'].includes(key))
      assert.ok(!a.metrics.spareSL);
  });
}
