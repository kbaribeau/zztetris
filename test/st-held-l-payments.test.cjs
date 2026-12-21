'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../st-planner');
const M = require('../st-obligation-resources');
const Provider = require('../st-resource-provider');
const R = require('../st-rules');
const S = require('../st-structure');
const {
  separate,
  settle,
  translated,
} = require('./fixtures/held-l-payments.json');

function replay(observation, witnesses) {
  let state = R.createState(observation);
  return witnesses.map((witness) => {
    const result = R.replay(state, witness);
    assert.ok(result.valid && !result.state.topOut);
    assert.equal(result.events.length, 1);
    state = result.state;
    const [event] = result.events;
    assert.ok(S.canonicalClear(event));
    const holdCount = witness.filter((k) => k === 'HOLD').length;
    return {
      event,
      witness,
      target: event.target,
      hold: !!holdCount,
      holdCount,
    };
  });
}

function decide({ observation, options, saved, goals, waiting }, changes = {}) {
  assert.equal(observation.queue.length, 6);
  let commitment = null;
  if (saved) {
    const path = replay(observation, saved);
    for (const [i, p] of path.entries()) p.structuralEvidence = goals[i];
    commitment = {
      observation,
      advice: {
        ...path[0],
        continuation: path,
        evidence: {
          strategy: 'canonical-right-ST',
          cycleDebt: 0,
          pendingLStage: waiting,
        },
      },
    };
  }
  const config = {
    depth: null,
    width: 8,
    maxNodes: 90000,
    timeMs: 5000,
    ...options,
    commitment,
    ...changes,
  };
  const a = P.decide(observation, config);
  assert.ok(a.metrics.nodes <= config.maxNodes);
  return a;
}

// Independently replay the actual Hold flow, keeping the literal inventory.
// A final bag deduction must not supply any of these seven pieces.
function checked(data) {
  const { observation, options } = data,
    a = decide(data);
  assert.equal(a.recommendation.kind, 'supported');
  assert.equal(a.evidence.resourceObligations.status, 'checked');
  assert.ok(P.revalidate(observation, a, options));
  const path = replay(
    observation,
    a.continuation.map((p) => p.witness),
  );
  assert.deepEqual(
    path.map((p) => p.event),
    a.continuation.map((p) => p.event),
  );
  let resource = Provider.startRoute(Provider.prepare(observation, options), {
    horizon: 14,
    extendForced: false,
  });
  const ids = [],
    states = [];
  for (const p of path) {
    const current = p.hold ? resource.hold : resource.active;
    assert.ok(current?.id > 0);
    assert.equal(p.event.type, current.type);
    ids.push(current.id);
    resource = M.step(M.position(resource), p, resource);
    assert.deepEqual(resource.violations, []);
    states.push(resource);
  }
  assert.equal(new Set(ids).size, 7);
  assert.ok(!resource.active && !resource.queue.length);
  return { a, path, states, ids, hold: resource.hold };
}

function wells(resource) {
  const b = M.position(resource).board;
  const h = Array.from({ length: 4 }, (_, x) => {
    const y = b.findIndex((r) => r[x] !== '.');
    return y < 0 ? 0 : b.length - y;
  });
  return h.flatMap((v, i) =>
    Math.min(h[i - 1] ?? Infinity, h[i + 1] ?? Infinity) - v >= 3
      ? [i + 1]
      : [],
  );
}

test('service the first S before the next L while preserving both O roles and the Right I', () => {
  const { a, path, states, ids, hold } = checked(separate);
  assert.ok(a.metrics.contourRoutes.sExposure.selected);
  const old = replay(separate.observation, separate.before);
  assert.deepEqual(ids, [103, 105, 106, 107, 104, 109, 110]);
  assert.equal(hold.id, 108);
  assert.equal(hold.type, 'T');
  assert.equal(states[1].hangingS.length, 0);
  assert.deepEqual(
    path.slice(3, 5).map((p) => p.event),
    old.slice(0, 2).map((p) => p.event),
  );
  assert.deepEqual(path[6], old[6]);
  assert.deepEqual(states[4].pendingCenter, []);
  assert.ok(states.every((r) => !wells(r).length));
});

test('pay the active S, keep the cap and both scores, and account for the new S as an unproved wait', () => {
  const { a, path, states, ids, hold } = checked(settle);
  assert.ok(a.metrics.closedSL.selected);
  assert.deepEqual(ids, [130, 127, 132, 131, 133, 134, 136]);
  assert.equal(hold.id, 135);
  assert.equal(hold.type, 'O');
  const old = replay(settle.observation, settle.before);
  let prior = Provider.startRoute(
    Provider.prepare(settle.observation, settle.options),
    { horizon: 14, extendForced: false },
  );
  for (const p of old.slice(0, 2)) prior = M.step(M.position(prior), p, prior);
  assert.deepEqual(wells(prior), [1, 4]);
  assert.deepEqual(path.slice(2, 5), old.slice(2, 5));
  assert.equal(path[3].event.spin, 'full');
  assert.deepEqual(
    path.map((p) => p.event.lines),
    [0, 0, 0, 2, 4, 0, 0],
  );
  assert.deepEqual(
    states[0].pendingCenter.map((p) => p.rootId),
    [130],
  );
  assert.deepEqual(states[1].pendingCenter, []);
  assert.deepEqual(wells(states.at(-1)), []);
  assert.deepEqual(
    states.at(-1).pendingCenter.map((p) => p.rootId),
    [134],
  );
  assert.equal(a.evidence.pendingLStage.rootId, 134);
  assert.equal(a.evidence.pendingLStage.arrival, 'not-established');
  assert.equal(a.evidence.pendingLStage.publicDrawsExhausted, true);
});
test('a translated S target pays the generated L before the next Center pair and full double', () => {
  const { a, path, states, ids } = checked(translated);
  const { observation, options } = translated;
  const stages = options.obligationContext.state.center.pending;
  const [first] = path;
  const target = S.geometry(observation.board).center.completions.find((c) =>
    S.supportedCenterCompletion(c, stages),
  );
  assert.equal(stages[0].rootId, 345);
  assert.equal(target.patternSupport, 'unrecognized');
  assert.equal(S.supportedCenterCompletion(target), false);
  assert.deepEqual(
    target.cells.slice().sort(),
    first.event.cells.slice().sort(),
  );
  const rootMove = {
    ...first,
    state: R.replay(observation, first.witness).state,
  };
  assert.equal(
    P.ordinaryCenterEligible(
      observation,
      rootMove,
      P.resolvePatternHistory(observation, options.patternHistory),
    ),
    false,
  );
  assert.deepEqual(ids, [350, 348, 352, 351, 353, 355, 356]);
  assert.deepEqual(states[0].pendingCenter, []);
  assert.deepEqual(
    states[1].pendingCenter.map((p) => p.rootId),
    [348],
  );
  assert.deepEqual(states[4].pendingCenter, []);
  assert.equal(
    a.continuation[0].structuralEvidence.allocation,
    'center-completion',
  );
  assert.equal(
    a.continuation[4].structuralEvidence.allocation,
    'center-completion',
  );
  assert.equal(path[6].event.spin, 'full');
  assert.equal(path[6].event.lines, 2);
  const context = structuredClone(options.obligationContext);
  context.state.center.pending = [];
  assert.equal(
    P.revalidate(observation, a, { ...options, obligationContext: context }),
    null,
  );
  const without = decide(translated, { obligationContext: context });
  assert.notDeepEqual(without.continuation?.[0]?.event, first.event);
});

for (const [name, data, nodes] of [
  ['separate', separate, 34774],
  ['settle', settle, 62167],
]) {
  test(name + ' requires Hold and headroom in the same node allowance', () => {
    const limited = decide(data, { maxNodes: nodes }),
      without = decide(data, { allowHold: false, commitment: null });
    for (const a of [limited, without]) {
      assert.ok(!a.metrics.contourRoutes?.sExposure?.selected);
      assert.ok(!a.metrics.closedSL?.selected);
    }
    assert.equal(without.witness.includes('HOLD'), false);
    const mismatch = structuredClone(data.options.obligationContext);
    mismatch.inventory.hold.type = 'J';
    const blocked = decide(data, { obligationContext: mismatch });
    assert.equal(blocked.status, 'no-supported-continuation-found');
    assert.equal(blocked.metrics.nodes, 0);
    const before = replay(data.observation, data.before);
    assert.deepEqual(limited.continuation[0].event, before[0].event);
  });
}

test('the saved scoring commitment survives when the paid alternative is unavailable', () => {
  const retained = decide(settle, { allowHold: false });
  assert.ok(retained.evidence.commitmentRetained);
  assert.ok(!retained.metrics.closedSL?.selected);
  assert.deepEqual(retained.witness, settle.saved[0]);
  assert.deepEqual(
    retained.continuation.map((p) => p.event),
    replay(settle.observation, settle.saved).map((p) => p.event),
  );
});
