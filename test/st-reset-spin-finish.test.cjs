'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const P = require('../st-planner');
const Reset = require('../st-reset-coach');
const Q = require('../st-reset-policy');
const S = require('../st-structure');
const {
  pocket,
  sealed,
  ordinary,
} = require('./fixtures/reset-spin-finish.json');

function lock(state, witness) {
  const r = R.replay(state, witness);
  assert(r.valid && !r.state.topOut);
  assert.equal(r.events.length, 1);
  assert(S.canonicalClear(r.events[0]));
  return { state: r.state, event: r.events[0], witness };
}

// Rebuild only the saved suffix. Retention still has to prove it on the current board.
function saved(fixture) {
  const { observation, savedT: witness } = fixture;
  const { event } = lock(observation, witness);
  assert(Q.qualifies(event));
  const advice = {
    target: event.target,
    witness,
    continuation: [{ event, witness }],
    evidence: {
      strategy: 'reset-coach',
      gapAccess: { steps: [{ cells: [], witnesses: [] }] },
    },
  };
  return { observation, advice };
}
function decide(f, extra = {}) {
  return P.decide(f.observation, {
    ...f.options,
    now: () => 0,
    ...(f.savedT ? { commitment: saved(f) } : {}),
    ...extra,
  });
}
test('a spare held J makes a checked spin pocket for the second Left T, leaving the owed L available', () => {
  const { observation, options } = pocket;
  const prior = Reset.retain(observation, saved(pocket).advice, options);
  assert.equal(prior.continuation[0].event.spin, 'none');
  const a = decide(pocket);
  assert.equal(a.recommendation.kind, 'supported');
  assert.equal(a.evidence.strategy, 'reset-coach');
  assert.equal(a.target.type, 'J');
  assert(!a.retained);
  assert.equal(a.continuation.length, 2);
  assert(
    a.metrics.nodes > prior.metrics.nodes &&
      a.metrics.nodes <= options.maxNodes,
  );
  const setup = lock(observation, a.witness),
    finish = lock(setup.state, a.continuation[1].witness);
  assert.deepEqual(
    a.continuation.map((p) => p.event),
    [setup.event, finish.event],
  );
  assert.deepEqual(setup.event.cells, [
    [0, 31],
    [1, 31],
    [0, 32],
    [0, 33],
  ]);
  assert.equal(setup.event.lines, 0);
  assert.equal(setup.state.hold, 'T');
  assert.equal(finish.event.spin, 'mini');
  assert(Q.qualifies(finish.event));
  const proof = Reset.check(observation, a.continuation, {
    ...options,
    accessProof: a.evidence.gapAccess,
  });
  assert(proof.valid && proof.node.done);
  assert.equal(proof.start.resource.resetProgress, 1);
  assert.equal(proof.node.resource.resetProgress, 2);
  assert.equal(proof.start.resource.hold.id, 159);
  assert.equal(proof.start.resource.active.id, 164);
  assert.deepEqual(proof.node.resource.originalOutstanding, ['L:166']);
  assert.equal(proof.node.resource.active.id, 166);
  assert.deepEqual(proof.repair.steps[0].created, [
    [1, 32],
    [1, 33],
    [1, 34],
  ]);
  assert.deepEqual(proof.repair.outstandingCells, []);
  assert(proof.access.reachable);
  assert.equal(
    a.metrics.nodes,
    a.metrics.revalidationNodes + a.metrics.spinFinishNodes,
  );
  assert.deepEqual(proof.access.steps[0].witnesses, [
    { piece: 'T', witness: finish.witness.slice(1) },
  ]);
  const turn = R.replay(setup.state, finish.witness.slice(0, -1)).state.active;
  assert.equal(R.spin(observation.board, turn), 'none');
  assert.equal(R.spin(setup.state.board, turn), 'mini');
  const short = decide(pocket, { maxNodes: a.metrics.nodes - 1 });
  assert.equal(short.target.type, 'T');
  assert(short.retained && short.evidence.budgetExhausted);
  assert(short.metrics.nodes < a.metrics.nodes);
});
test('the checked T remains available without Hold, outside a new decision or without comparison budget', () => {
  const { observation, options, savedT } = pocket;
  const previous = saved(pocket).advice;
  const prior = decide(pocket, { previous, commitment: null });
  assert(prior.retained);
  assert.deepEqual(prior.witness, savedT);
  const step = R.move(observation, savedT[0]);
  const keep = P.advance(step, previous, savedT[0], options);
  assert.deepEqual(keep.witness, savedT.slice(1));
  for (const extra of [
    { allowHold: false },
    { maxNodes: savedT.length },
    { maxNodes: savedT.length + 1 },
    { depth: 1 },
  ]) {
    const a = decide(pocket, extra);
    assert(a.retained);
    assert.deepEqual(a.witness, savedT);
    assert(a.metrics.nodes <= (extra.maxNodes ?? options.maxNodes));
  }
});
test('a reachable full spin does not excuse a newly sealed cavity', () => {
  const { observation, options, savedT } = sealed;
  const setup = lock(observation, ['HOLD', 'L', 'L', 'CW', 'HD']);
  const finish = lock(setup.state, [
    'HOLD',
    'L',
    'L',
    ...Array(10).fill('SD'),
    'CW',
    'L',
    'SD',
    'SD',
    'SD',
    'CW',
    'HD',
  ]);
  assert(Q.qualifies(finish.event));
  assert.equal(finish.event.spin, 'full');
  assert.deepEqual(
    S.cavityRepairDebt(
      S.cavityFacts(setup.state.board),
      S.cavityFacts(finish.state.board),
      finish.event,
    ),
    [
      [1, 35],
      [1, 36],
    ],
  );
  assert(!Reset.check(observation, [setup, finish], options).valid);
  const a = decide(sealed);
  assert(a.retained);
  assert.deepEqual(a.witness, savedT);
});
test('a scoring T with a held J in ordinary Midgame still takes its double', () => {
  const a = decide(ordinary);
  assert.equal(a.evidence.strategy, 'canonical-right-ST');
  const { event } = lock(ordinary.observation, a.witness);
  assert.equal(event.type, 'T');
  assert.equal(event.spin, 'full');
  assert.equal(event.lines, 2);
});
