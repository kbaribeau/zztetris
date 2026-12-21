'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../st-planner');
const R = require('../st-rules');
const S = require('../st-structure');
const {
  SEARCH_TIME_MS: timeMs,
  SEARCH_MAX_NODES: maxNodes,
} = require('../st-coach-config');
const {
  early,
  deferral,
  cap,
  finish,
  after,
  pair,
  scoringO,
} = require('./fixtures/held-t-payments.json');

// Each fixture is a public position. Rebuild any saved commitment from
// its actual inputs. No stored assessment or permission is imported.
function play({ observation }, witnesses) {
  let state = R.createState(observation);
  return witnesses.map((witness) => {
    const s = R.replay(state, witness);
    assert(s.valid && !s.state.topOut);
    assert.equal(s.events.length, 1);
    const [event] = s.events;
    assert(S.canonicalClear(event));
    state = s.state;
    const holdCount = witness.filter((x) => x === 'HOLD').length;
    return {
      event,
      witness,
      target: event.target,
      hold: !!holdCount,
      holdCount,
    };
  });
}
function decide(f, opts = {}) {
  const { observation, options, saved } = f;
  let commitment = null;
  if (saved) {
    const continuation = play(f, saved);
    const [owed] = options.obligationContext.state.center.pending;
    const { type: piece, cells } = continuation[0].event;
    assert.deepEqual(owed.alternatives, [{ piece, cells }]);
    continuation[0].structuralEvidence = {
      allocation: 'center-completion',
      centerReservation: { debt: [], completed: [{ piece, cells }] },
    };
    const advice = {
      ...continuation[0],
      continuation,
      evidence: { strategy: 'canonical-right-ST', cycleDebt: 0 },
    };
    commitment = { observation, advice };
  }
  const x = P.decide(observation, {
    ...options,
    depth: null,
    width: 8,
    maxNodes,
    timeMs,
    commitment,
    ...opts,
  });
  assert(x.metrics.nodes <= (opts.maxNodes ?? maxNodes));
  return x;
}
function verify(f, x) {
  assert.equal(x.recommendation?.kind, 'supported');
  assert.equal(x.evidence.resourceObligations.status, 'checked');
  assert(x.evidence.gapAccess.reachable);
  const moves = play(
    f,
    x.continuation.map((p) => p.witness),
  );
  assert.deepEqual(
    moves.map((p) => p.event),
    x.continuation.map((p) => p.event),
  );
  return moves;
}
test('pay Center immediately when a scoreless O detour would use the sole I to close its own well', () => {
  const x = decide(early),
    moves = verify(early, x),
    other = play(early, early.detour);
  assert.deepEqual(
    moves.map((p) => p.witness),
    early.saved,
  );
  assert.equal(moves[0].event.type, 'L');
  assert(moves[0].event.cells.every(([x]) => x >= 4 && x < 7));
  assert.equal(x.evidence.commitmentRetained, true);
  const { deferred, leftI } = x.metrics.immediateSLPayment;
  assert.deepEqual(other[deferred - 1].event, moves[0].event);
  assert.equal(other[0].event.type, 'O');
  assert(other.every((p) => !p.event.lines));
  assert(other.at(-1).event.cells.every(([x]) => x === 3));
  const [i] = early.options.obligationContext.inventory.queue.filter(
    (p) => p.type === 'I',
  );
  assert.equal(leftI, i.id);
});
test('a genuine scoring detour can still pay the same L later', () => {
  const x = decide(deferral),
    moves = verify(deferral, x);
  const c = x.metrics.commitmentComparison;
  assert(c.replacement && c.freshGoalLocks > c.savedGoalLocks);
  assert.equal(x.metrics.immediateSLPayment, undefined);
  assert(moves.some((p) => p.event.type === 'I' && p.event.lines === 4));
});
test('a checked last held-T double survives a stop on a peer without claiming a complete layer', () => {
  const x = decide(cap),
    moves = verify(cap, x),
    m = x.metrics;
  assert.equal(m.completedBeamDepth, 6);
  assert.deepEqual(m.heldCapExtension, { prefix: 6, locks: 7 });
  assert(m.resetOrdinaryProbe.budgetExhausted && m.resetOrdinaryProbe.selected);
  assert.equal(m.resetOrdinaryProbe.preference.kind, 'certified-visible-TSD');
  assert(x.evidence.budgetExhausted);
  assert(moves.slice(0, -1).every((p) => !p.hold && !p.event.lines));
  assert.equal(moves[1].event.type, 'I');
  assert(moves[1].event.cells.every(([x]) => x === 0));
  assert.equal(moves.at(-2).event.type, 'Z');
  assert(moves.at(-1).hold);
  assert.equal(moves.at(-1).event.spin, 'full');
  assert.equal(moves.at(-1).event.lines, 2);
});
test('a shorter search cannot assume the ungenerated held T', () => {
  const x = decide(cap, { depth: 6 });
  assert.equal(x.metrics.heldCapExtension, undefined);
  assert(!x.continuation?.some((p) => p.event.lines === 2));
});
test('same quad and double, but the Left S remains playable after the next public reveal', () => {
  const x = decide(finish),
    steps = verify(finish, x);
  const witnesses = steps.map((p) => p.witness);
  witnesses[steps.length - 2] = finish.centerS;
  const other = play(finish, witnesses);
  assert.equal(steps[0].event.lines, 4);
  assert.deepEqual(other.slice(0, -2), steps.slice(0, -2));
  assert.deepEqual(other.at(-1), steps.at(-1));
  assert.equal(steps.at(-1).event.spin, 'full');
  assert.equal(steps.at(-1).event.lines, 2);
  assert.equal(steps.at(-2).event.type, 'S');
  assert(steps.at(-2).event.cells.every(([x]) => x < 4));
  assert(other.at(-2).event.cells.every(([x]) => x >= 4 && x < 7));
  assert.equal(x.evidence.resourceObligations.pendingCenter.length, 0);
  const follow = (advice) =>
    P.continueCommitment(
      finish.observation,
      after.observation,
      advice,
      steps[0].event,
      after.options,
    );
  const retained = follow(x);
  assert.deepEqual(
    retained.continuation.map((p) => p.witness),
    steps.slice(1).map((p) => p.witness),
  );
  // Replay the original pending-L evidence as well. A geometrically
  // legal score can cease to be a checked commitment on a later reveal.
  assert(P.resourceGoal(other.slice(1)));
  assert.equal(finish.wait.rootId, x.metrics.closedBeforeDouble.sId);
  assert(finish.wait.publicDrawsExhausted);
  assert.equal(
    follow({
      ...x,
      continuation: other,
      evidence: { ...x.evidence, pendingLStage: finish.wait },
    }),
    null,
  );
});
test('a duplicate outstanding O gives way to an admitted J payment and an executable S/L pair', () => {
  const x = decide(pair),
    moves = verify(pair, x);
  assert.deepEqual(x.metrics.retainedCenterPayment, { staged: 5, paid: 6 });
  assert.equal(moves.map((p) => p.event.type).join(''), 'JOOJSLZ');
  assert.deepEqual(
    moves.map((p) => p.hold),
    [true, true, false, false, false, false, false],
  );
  assert.equal(pair.observation.hold, 'J');
  assert.equal(pair.observation.active.type, 'O');
  const left = (p) => p.event.cells.every(([x]) => x < 4);
  const center = (p) => p.event.cells.every(([x]) => x >= 4 && x < 7);
  assert(left(moves[0]) && left(moves[2]));
  for (const j of [1, 3, 4, 5]) assert(center(moves[j]));
  assert.equal(x.evidence.cycleResources.centerCompletions, 2);
  assert.equal(x.evidence.resourceObligations.pendingCenter.length, 0);
  assert(x.continuation.every((p) => !p.structuralEvidence.newlyCovered));
});
test('without a visible L, preserve an active O route with a checked double', () => {
  const x = decide(scoringO),
    moves = verify(scoringO, x);
  assert.equal(scoringO.observation.hold, 'J');
  assert.equal(scoringO.observation.active.type, 'O');
  assert(!scoringO.observation.queue.includes('L'));
  assert.equal(x.metrics.retainedCenterPayment, undefined);
  assert.equal(moves[0].event.type, 'O');
  assert.deepEqual(
    new Set(moves[0].event.cells.map(([x]) => x)),
    new Set([2, 3]),
  );
  assert(moves.some((p) => p.event.spin === 'full' && p.event.lines === 2));
});
