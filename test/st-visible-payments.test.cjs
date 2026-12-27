'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../st-planner');
const R = require('../st-rules');
const S = require('../st-structure');
const M = require('../st-obligation-resources');
const Provider = require('../st-resource-provider');
const positions = require('./fixtures/visible-payments.json');

// Rebuild the saved plan from public witnesses. No recorded planner
// result, generated supply or private future is used.
function replay(observation, witnesses) {
  let state = R.createState(observation);
  return witnesses.map((witness) => {
    const r = R.replay(state, witness);
    assert.ok(r.valid && !r.state.topOut);
    assert.equal(r.events.length, 1);
    const [event] = r.events;
    assert.ok(S.canonicalClear(event));
    state = r.state;
    const holdCount = witness.filter((m) => m === 'HOLD').length;
    return {
      event,
      witness,
      holdCount,
      hold: !!holdCount,
      target: event.target,
    };
  });
}
function probes({ observation, options, saved, goals }, override = {}) {
  assert.equal(observation.queue.length, 6);
  const prior = saved && replay(observation, saved);
  if (prior) {
    let board = R.createState(observation);
    prior.forEach((p, i) => {
      board = R.replay(board, p.witness).state;
      p.structuralEvidence = { ...goals[i] };
      // A saved preparation only counts on a reusable Center surface.
      // Evaluate it on the replayed board instead of copying its grade.
      if (goals[i].pairProgress) {
        p.structuralEvidence.structure = { center: S.assess(board).center };
        assert.ok(P.cycleResources(prior.slice(0, i + 1)).centerPreparations);
      }
    });
    assert.ok(P.resourceGoal(prior));
  }
  const commitment = prior
    ? {
        observation,
        advice: {
          ...prior[0],
          continuation: prior,
          evidence: { strategy: 'canonical-right-ST', cycleDebt: 0 },
        },
      }
    : null;
  const config = {
    depth: null,
    width: 8,
    timeMs: 5000,
    maxNodes: 90000,
    ...options,
    commitment,
    ...override,
  };
  const a = P.decide(observation, config);
  assert.ok(a.metrics.nodes <= config.maxNodes);
  return { a, config, prior };
}
function checked(data) {
  const { observation } = data,
    { a, config, prior } = probes(data);
  assert.equal(a.recommendation.kind, 'supported');
  assert.equal(a.evidence.resourceObligations.status, 'checked');
  assert.ok(P.revalidate(observation, a, config));
  const path = replay(
    observation,
    a.continuation.map((p) => p.witness),
  );
  assert.deepEqual(
    path.map((p) => p.event),
    a.continuation.map((p) => p.event),
  );
  let state = Provider.startRoute(Provider.prepare(observation, data.options), {
    horizon: 14,
    extendForced: false,
  });
  const states = [],
    ids = [];
  for (const p of path) {
    const current = p.hold ? state.hold : state.active;
    assert.ok(current?.id > 0);
    assert.equal(current.type, p.event.type);
    ids.push(current.id);
    state = M.step(M.position(state), p, state);
    assert.deepEqual(state.violations, []);
    states.push(state);
  }
  assert.equal(new Set(ids).size, ids.length);
  return { a, prior, path, ids, states };
}
const cols = (p) =>
  [...new Set(p.event.cells.map(([x]) => x + 1))]
    .sort((a, b) => a - b)
    .join('');
function wells(board) {
  const heights = Array.from({ length: 4 }, (_, x) => {
    const top = board.findIndex((r) => r[x] !== '.');
    return top < 0 ? 0 : board.length - top;
  });
  return heights.flatMap((v, i) =>
    Math.min(heights[i - 1] ?? Infinity, heights[i + 1] ?? Infinity) - v >= 3
      ? [i + 1]
      : [],
  );
}
const noNewWell = (states) =>
  assert.ok(states.every((r) => !wells(M.position(r).board).length));

test('pay S in Center and keep the spare I while filling the visible Left well', () => {
  const d = positions.spare,
    { a, path, ids, states } = checked(d);
  assert.deepEqual(ids, [57, 58, 59, 60, 61, 62, 63]);
  assert.deepEqual(path.map(cols), [
    '123',
    '4',
    '567',
    '567',
    '789',
    '34',
    '34',
  ]);
  assert.equal(a.metrics.spareIForPayment, true);
  assert.equal(path[4].event.lines, 2);
  assert.equal(path[4].event.spin, 'full');
  assert.equal(states[2].pendingCenter[0].rootId, 59);
  assert.equal(states[3].pendingCenter.length, 0);
  assert.equal(d.observation.hold, 'I');
  assert.ok(states.every((r) => r.hold?.id === 56));
  assert.deepEqual(wells(d.observation.board), [4]);
  noNewWell(states.slice(1));
});
test('a second Left shoulder may keep the same Center J and prove the same scoring tail', () => {
  const { a, prior, path, ids, states } = checked(positions.paidJ);
  assert.deepEqual(ids, [65, 66, 67, 68, 69, 64, 70]);
  assert.deepEqual(prior.map(cols), ['123', '567', '123', '23']);
  assert.deepEqual(path.map(cols), [
    '12',
    '567',
    '23',
    '34',
    '910',
    '789',
    '8',
  ]);
  assert.deepEqual(path[1].event, prior[1].event);
  assert.deepEqual(path[1].witness, prior[1].witness);
  assert.equal(states[0].pendingCenter[0].rootId, 62);
  assert.equal(states[1].pendingCenter.length, 0);
  noNewWell(states);
  assert.deepEqual(a.metrics.paidJScoringComparison, {
    savedLocks: 4,
    replayedLocks: 3,
    horizon: 7,
  });
  const old = replay(
    positions.paidJ.observation,
    prior.concat(path.slice(4)).map((k) => k.witness),
  );
  assert.deepEqual(
    old.slice(4).map((k) => k.event),
    path.slice(4).map((k) => k.event),
  );
  assert.equal(a.metrics.commitmentComparison.scoringTiming.allowed, true);
  assert.ok(a.metrics.commitmentComparison.replacement);
});
test('no saved J or insufficient work cannot establish an equal-horizon payment', () => {
  assert.equal(
    probes(positions.paidJ, { commitment: null }).a.metrics.visibleJPayment,
    undefined,
  );
  for (const p of [positions.spare, positions.paidJ]) {
    const { a } = probes(p, { maxNodes: 32 });
    assert.equal(a.metrics.spareIForPayment, undefined);
    assert.equal(a.metrics.visibleJPayment, undefined);
    assert.equal(a.metrics.paidJScoringComparison, undefined);
  }
});

test('the level shoulder keeps the admitted L on its visible S when both I pieces are available', () => {
  const { a, prior, path, ids, states } = checked(positions.level);
  assert.equal(a.metrics.levelLeftPair, true);
  assert.deepEqual(ids, [104]);
  assert.deepEqual(path[0].event, prior[0].event);
  assert.deepEqual(path[0].witness, prior[0].witness);
  assert.equal(states[0].pendingCenter.length, 0);
  assert.equal(a.metrics.commitmentComparison.replacement, false);
  noNewWell(states);
  const { a: short } = probes(positions.level, { maxNodes: 32 });
  assert.equal(short.metrics.levelLeftPair, undefined);
});

test('use the only I in the Left well while completing O/J and S/L without another pending job', () => {
  const d = positions.exit,
    { a, path, ids, states } = checked(d);
  assert.equal(a.metrics.paidFloorPair, true);
  assert.deepEqual(wells(d.observation.board), [4]);
  assert.deepEqual(ids, [165, 163, 166, 168, 167, 170, 171]);
  assert.deepEqual(path.map(cols), [
    '4',
    '34',
    '567',
    '234',
    '567',
    '567',
    '34',
  ]);
  noNewWell(states);
  assert.equal(states[0].pendingCenter[0].rootId, 159);
  assert.equal(states[2].pendingCenter.length, 0);
  assert.equal(states[4].pendingCenter[0].rootId, 167);
  assert.equal(states[5].pendingCenter.length, 0);
  assert.equal(states[6].pendingCenter.length, 0);
  assert.equal(probes(d, { maxNodes: 32 }).a.metrics.paidFloorPair, undefined);
});

test('a complete Center pair can leave the scoring route and both Left I services intact', () => {
  const d = positions.balance,
    { a, prior, path, ids, states } = checked(d);
  const { prefix, leftPeak, boardPeak, structuralBand, timing } =
    a.metrics.paidAboveLeft;
  assert.equal(prefix, 5);
  assert.deepEqual(leftPeak, [13, 12]);
  assert.deepEqual(boardPeak, [13, 15]);
  assert.deepEqual(structuralBand, [-2, -4]);
  assert.ok(a.metrics.commitmentComparison.rankingPreferred && timing.allowed);
  assert.deepEqual(timing.delayed, []);
  assert.deepEqual(ids, [169, 173, 172, 175, 176, 174, 177]);
  assert.deepEqual(path.map(cols), ['23', '789', '910', '1', '4', '56', '567']);
  assert.equal(path[1].event.spin, 'full');
  assert.equal(path[1].event.lines, 2);
  assert.deepEqual(wells(M.position(states[0]).board), [1]);
  assert.deepEqual(wells(M.position(states[2]).board), [1]);
  noNewWell(states.slice(3));
  assert.equal(states[5].pendingCenter[0].rootId, 174);
  assert.equal(states[6].pendingCenter.length, 0);
  assert.equal(states[6].hold.id, 178);
  assert.ok(a.metrics.commitmentComparison.replacement && prior.length);
  assert.equal(probes(d, { maxNodes: 32 }).a.metrics.paidAboveLeft, undefined);
  assert.equal(
    probes(d, { commitment: null }).a.metrics.paidAboveLeft,
    undefined,
  );
});

test('a proved double and both Center partners can keep the second S for Left when D is pending', () => {
  const d = positions.screen,
    { a, path, ids, states } = checked(d);
  assert.equal(d.options.obligationContext.state.dPending, true);
  assert.ok(a.metrics.proofScheduling.paidCenterFirst > 0);
  assert.deepEqual(ids, [203, 192, 205, 206, 204]);
  assert.deepEqual(path.map(cols), ['789', '567', '567', '56', '567']);
  assert.equal(path[0].event.spin, 'full');
  assert.equal(path[0].event.lines, 2);
  assert.equal(states[1].pendingCenter[0].rootId, 192);
  assert.equal(states[2].pendingCenter.length, 0);
  assert.equal(states[3].pendingCenter[0].rootId, 206);
  assert.equal(states[4].pendingCenter.length, 0);
  assert.equal(states[4].hold.id, 207);
  assert.equal(states[4].hold.type, 'S');
  assert.deepEqual(
    a.evidence.resourceObligations.hangingS.map((x) => x.id),
    [207],
  );
  noNewWell(states);
  assert.equal(
    probes(d, { maxNodes: 32 }).a.metrics.proofScheduling?.paidCenterFirst,
    undefined,
  );
});

test('the only visible I can finish the Left J pair without stranding a new I-only well', () => {
  const d = positions.pair,
    { a, prior, path, ids, states } = checked(d);
  assert.deepEqual(ids, [85, 86, 87]);
  assert.deepEqual(prior.map(cols), ['34', '2', '56']);
  assert.deepEqual(path.map(cols), ['123', '1', '56']);
  assert.deepEqual(path[2].event, prior[2].event);
  assert.deepEqual(path[2].witness, prior[2].witness);
  const old = R.replay(
    R.createState(d.observation),
    prior.slice(0, 2).flatMap((p) => p.witness),
  );
  assert.deepEqual(wells(old.state.board), [1]);
  noNewWell(states);
  assert.equal(states[2].pendingCenter[0].family, 'LO');
  assert.equal(a.metrics.leftPairFinish.priorLocks, 3);
  assert.ok(a.metrics.commitmentComparison.scoringTiming.allowed);
  assert.ok(a.metrics.commitmentComparison.replacement);
});
test('deferred S proof completes only after a visible I and L can settle it', () => {
  const { a, ids, states, path } = checked(positions.exchange);
  assert.deepEqual(ids, [125, 126, 128, 129, 130]);
  assert.deepEqual(path.map(cols), ['567', '12', '34', '910', '123']);
  assert.ok(a.metrics.proofScheduling.deferredSL > 0);
  assert.ok(
    states.every(
      (r) => r.pendingCenter.length === 1 && r.pendingCenter[0].rootId === 125,
    ),
  );
  noNewWell(states);
});
test('no commitment means no replayed Left pair, and tiny budgets cannot assert a completed comparison', () => {
  assert.equal(
    probes(positions.pair, { commitment: null }).a.metrics.leftPairFinish,
    undefined,
  );
  for (const p of [positions.pair, positions.exchange]) {
    const { a } = probes(p, { maxNodes: 32 });
    assert.equal(a.metrics.leftPairFinish, undefined);
    assert.equal(a.metrics.proofScheduling?.deferredSL, undefined);
  }
});
