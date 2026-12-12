'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const P = require('../st-planner'),
  R = require('../st-rules'),
  B = require('../st-bag'),
  F = require('../st-fixtures'),
  Session = require('../st-session'),
  Sim = require('../scripts/lib/st-simulation.cjs');
const clone = (x) => JSON.parse(JSON.stringify(x));
const untimed = { now: () => 0, deadline: Infinity };
function replay(position, advice) {
  let state = R.createState(position);
  for (const step of advice.continuation) {
    const got = R.replay(state, step.witness);
    assert.equal(got.valid, true);
    assert.deepEqual(got.events, [step.event]);
    state = got.state;
  }
  return state;
}

test('public horizon: default ordinary search passes three locks under the current request node cap', () => {
  const state = F.get('o-filler').observation,
    config = { ...Session.defaults(), ...untimed };
  assert.deepEqual(Session.defaults(), {
    timeMs: 5000,
    depth: null,
    width: 8,
    maxNodes: 90000,
  });
  assert.deepEqual(Sim.CONFIG, Session.defaults());
  const capped = P.plan(state, { ...config, depth: 3 }),
    actual = P.plan(state, config);
  assert.equal(capped.metrics.completedBeamDepth, 3);
  assert.equal(capped.continuation.length, 3);
  assert.ok(actual.metrics.completedBeamDepth > 3);
  assert.ok(actual.continuation.length > 3);
  assert.ok(actual.metrics.nodes <= 90000);
  replay(state, actual);
  const { depth, ...omitted } = config,
    implicit = P.plan(state, omitted);
  assert.deepEqual(implicit.target, actual.target);
  assert.deepEqual(implicit.continuation, actual.continuation);
});

test('public horizon: finite supply, HOLD and forced public deduction do not create hidden draws', () => {
  const source = R.createState(F.get('o-filler').observation);
  for (const extra of [
    { hold: null, queue: ['J', 'L', 'I'] },
    { hold: 'Z', queue: ['J', 'L', 'I'] },
    {
      hold: null,
      queue: ['J', 'L', 'I'],
      bag: B.fromObserved({
        observed: ['I', 'J', 'L', 'O', 'S', 'Z'],
        startPhase: 0,
      }),
    },
  ]) {
    const state = { ...source, ...extra },
      forced = state.bag ? Number(Boolean(B.forcedNext(state.bag))) : 0,
      known = 1 + state.queue.length + Number(Boolean(state.hold)) + forced;
    const config = { ...untimed, width: 1, maxNodes: 45000 },
      a = P.plan(state, config),
      hidden = P.plan(
        {
          ...state,
          seed: 987,
          hiddenQueue: ['T', 'I', 'Z'],
          generator: { future: ['S', 'S', 'S'] },
        },
        config,
      );
    assert.equal(a.metrics.completedBeamDepth, known);
    assert.ok(a.continuation.length <= known);
    assert.ok(a.metrics.nodes <= 45000);
    assert.deepEqual(hidden.continuation, a.continuation);
    assert.deepEqual(hidden.target, a.target);
    const route = require('../st-resource-provider'),
      input = route.prepare(state),
      materialized = require('../st-obligation-resources').position(
        route.startRoute(input, { horizon: 14 }),
      );
    replay(materialized, a);
  }
});

test('public horizon: interrupted deeper search preserves a completed result and respects zero/deadline bounds', () => {
  // Isolate ordinary beam interruption; contour-lane reserve is tested separately.
  const state = F.get('o-filler').observation,
    config = { ...Session.defaults(), ...untimed, disableContourRoutes: true },
    root = P.plan(state, { ...config, depth: 1 }),
    partial = P.plan(state, { ...config, maxNodes: root.metrics.nodes + 100 });
  assert.equal(partial.metrics.completeDepth, 1);
  assert.equal(partial.continuation.length, 1);
  assert.ok(partial.metrics.nodes <= root.metrics.nodes + 100);
  assert.equal(partial.evidence.budgetExhausted, true);
  replay(state, partial);
  assert.equal(
    P.plan(state, { ...config, maxNodes: 0 }).status,
    'budget-exhausted',
  );
  assert.equal(
    P.plan(state, { ...config, deadline: 0 }).status,
    'budget-exhausted',
  );
});

test('public horizon: real worker follows the shared default beyond three locks', () => {
  const observation = R.createState(F.get('o-filler').observation),
    actual = Sim.workerPlanner({ disableSearchTimeout: true })({
      type: 'plan',
      id: 411,
      observation,
      options: Sim.CONFIG,
    });
  assert.ok(actual.metrics.completedBeamDepth > 3);
  assert.ok(actual.continuation.length > 3);
  assert.ok(actual.metrics.nodes <= 90000);
  replay(observation, actual);
});

test('public horizon: old production sessions migrate without losing current accounting or accepting larger budgets', () => {
  const position = R.migrateState(F.get('o-before-double').observation),
    saved = Session.create(position),
    old = clone(saved);
  old.engineVersion = 'st-coach-session-2026-11-07-current-obligations-v1';
  old.search.depth = 3;
  old.coaching.previous = { target: 'old advice' };
  old.coaching.commitment = { advice: 'old commitment' };
  const restored = Session.prepare(old);
  assert.deepEqual(restored.search, Session.defaults());
  assert.deepEqual(restored.state, saved.position);
  assert.deepEqual(
    require('../st-obligation-context').exportState(restored.obligationContext),
    saved.coaching.obligationContext,
  );
  assert.equal(restored.previous, null);
  assert.equal(restored.commitment, null);
  assert.ok(restored.warnings.some((w) => /three-lock/.test(w)));
  assert.equal(Session.create(restored.state, restored).search.depth, null);
  for (const alter of [
    (x) => (x.search.depth = 4),
    (x) => (x.search.width = 9),
    (x) => (x.search.maxNodes = 45001),
    (x) => (x.search.timeMs = 1501),
    (x) => delete x.search.depth,
    (x) => (x.search.extra = true),
  ]) {
    const bad = clone(old);
    alter(bad);
    assert.throws(() => Session.prepare(bad), /search settings/);
  }
});

test('public horizon: Reset explores past three literal locks while retaining its separate proof limit', () => {
  const fs = require('node:fs'),
    vm = require('node:vm'),
    { createRequire } = require('node:module'),
    file = require.resolve('../st-reset-coach'),
    req = createRequire(file),
    f = require('./support/reset-history.cjs')(),
    count = (s) =>
      Number(Boolean(s.active)) + Number(Boolean(s.hold)) + s.queue.length,
    initial = count(f.state);
  let explored = 0;
  // Observe real enumeration depth without replacing moves, proofs or ranking.
  const rules = {
      ...R,
      placements(state, options) {
        explored = Math.max(explored, initial - count(state));
        return R.placements(state, options);
      },
    },
    box = {
      module: { exports: {} },
      require: (name) => (name === './st-rules' ? rules : req(name)),
      Date,
    };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), box);
  const C = box.module.exports;
  const options = {
    obligationContext: f.obligationContext,
    ...untimed,
    width: 1,
    maxNodes: 45000,
  };
  const limited = C.plan(f.state, { ...options, depth: 3 });
  assert.equal(explored, 2);
  assert.ok(limited.target);
  explored = 0;
  const actual = C.plan(f.state, { ...options, depth: null });
  assert.ok(explored >= 3);
  assert.ok(explored < 7);
  assert.ok(actual.metrics.nodes <= 45000);
  assert.ok(C.check(f.state, actual.continuation, options).valid);
});

test('public horizon: historical 45000-node pending-L goal retirement preserves the hint after floor-policy route selection', () => {
  const config = { ...Sim.CONFIG, maxNodes: 45000 },
    f = require('./fixtures/pending-L-expiry.json'),
    session = Sim.createSession({
      scenario: 'stable',
      initial: f.observation,
      obligationContext: f.options.obligationContext,
      future: f.recordedReveals,
    }),
    run = Sim.workerPlanner({ disableSearchTimeout: true });
  for (let lock = 24; lock <= 26; lock++) {
    const request = session.request(lock, config),
      advice = run(request);
    assert.ok(advice.target);
    assert.ok(advice.metrics.nodes <= 45000);
    Sim.validateAdvice(request.observation, advice);
    session.execute(advice);
  }
  const request = session.request(27, config),
    saved = request.commitment?.advice;
  assert.equal(saved, undefined);
  assert.ok(request.options.pendingLHint);
  const next = run(request);
  assert.ok(next.target);
  replay(request.observation, next);
  assert.ok(
    next.continuation.every((p) =>
      require('../st-structure').rightIFloorAllowed(p.event),
    ),
  );
  assert.ok(
    P.revalidate(request.observation, next, { ...request.options, ...untimed }),
  );
});

test('public horizon: 90000-node successor goal retains exact pending-L debt after the double', () => {
  const f = require('./fixtures/pending-L-expiry.json'),
    session = Sim.createSession({
      scenario: 'stable',
      initial: f.observation,
      obligationContext: f.options.obligationContext,
      future: f.recordedReveals,
    }),
    run = Sim.workerPlanner({ disableSearchTimeout: true });
  let lastAdvice, lastRequest, lastEvent, beforeDouble;
  for (let lock = 24; lock <= 26; lock++) {
    const request = session.request(lock, Sim.CONFIG),
      advice = run(request);
    assert.ok(advice.target);
    assert.ok(advice.metrics.nodes <= 90000);
    Sim.validateAdvice(request.observation, advice);
    assert.equal(
      request.options.obligationContext.inventory.active.id,
      lock + 1,
    );
    assert.equal(request.options.obligationContext.inventory.hold.id, 24);
    if (lock === 26)
      beforeDouble = clone(
        request.options.obligationContext.state.center.pending,
      );
    const executed = session.execute(advice);
    assert.equal(executed.event.type, ['J', 'S', 'T'][lock - 24]);
    assert.equal(executed.event.lines, lock === 26 ? 2 : 0);
    lastAdvice = advice;
    lastRequest = request;
    lastEvent = executed.event;
  }
  assert.equal(lastEvent.spin, 'full');
  const request = session.request(27, Sim.CONFIG),
    saved = request.commitment?.advice;
  assert.ok(saved, 'A still-unplayed public Tetris goal remains');
  assert.deepEqual(request.commitment.observation, request.observation);
  assert.deepEqual(
    saved.continuation.map((p) => p.event),
    lastAdvice.continuation.slice(1).map((p) => p.event),
  );
  assert.equal(saved.evidence.cycleResources.tsds, 0);
  assert.equal(saved.evidence.cycleResources.quads, 1);
  assert.ok(P.resourceGoal(saved.continuation));
  assert.deepEqual(
    saved.continuation.map((p) => p.event.type),
    ['I', 'O', 'Z', 'J', 'I'],
  );
  assert.deepEqual(
    request.options.obligationContext.inventory.queue
      .slice(0, 4)
      .map((p) => [p.id, p.type]),
    [
      [29, 'O'],
      [30, 'Z'],
      [31, 'J'],
      [32, 'I'],
    ],
  );
  assert.equal(request.options.obligationContext.inventory.active.id, 28);
  const pending = request.options.obligationContext.state.center.pending;
  assert.equal(pending.length, 1);
  assert.equal(pending[0].rootId, 26);
  assert.equal(pending[0].id, beforeDouble[0].id);
  assert.deepEqual(
    pending[0].alternatives,
    beforeDouble[0].alternatives.map((a) => ({
      ...a,
      cells: a.cells.map(([x, y]) => [x, y + 2]),
    })),
  );
  assert.equal(request.options.pendingLHint.rootId, 26);
  assert.equal(request.options.pendingLHint.arrival, 'not-established');
  const checked = P.revalidate(request.observation, saved, {
    ...request.options,
    ...untimed,
  });
  assert.ok(
    checked,
    'Retained suffix passes complete current identity/resource/access checks',
  );
  const endpoint = replay(request.observation, saved);
  assert.equal(endpoint.lastEvent.lines, 4);
  assert.equal(
    checked.evidence.resourceObligations.pendingCenter[0].rootId,
    26,
  );
  assert.equal(
    checked.evidence.resourceObligations.pendingCenter[0].alternatives[0].piece,
    'L',
  );
  const wrong = clone(request.options.obligationContext);
  wrong.inventory.hold.id += 1000;
  assert.equal(
    P.revalidate(request.observation, saved, {
      ...request.options,
      ...untimed,
      obligationContext: wrong,
    }),
    null,
  );
  assert.equal(
    P.continueCommitment(
      lastRequest.observation,
      request.observation,
      lastAdvice,
      { ...lastEvent, type: 'L' },
      { ...request.options, ...untimed },
    ),
    null,
  );
});
