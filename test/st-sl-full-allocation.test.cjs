'use strict';
const { extendPublic } = require('./support/current-resource-test.cjs');
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const P = require('../st-planner'),
  R = require('../st-rules'),
  S = require('../st-structure'),
  M = require('../st-obligation-resources'),
  Current = require('../st-obligation-context'),
  CurrentProvider = require('../st-resource-provider'),
  PH = require('../st-pattern-history'),
  B = require('../st-bag');
const fixture = require('./fixtures/sl-full-allocation.json'),
  clone = (x) => JSON.parse(JSON.stringify(x));
const bounds = {
    depth: 3,
    width: 8,
    maxNodes: 45000,
    now: () => 0,
    deadline: Infinity,
  },
  options = (q) => ({ ...q.options, ...bounds });
// Both routes are legal from the same public state. Certify the inputs
// directly so the resource tests do not depend on which plan wins.
const centerRoute = [
  ['R', 'HD'],
  ['R', 'R', 'R', 'R', 'CW', 'HD'],
  ['HOLD', 'R', 'R180', 'HD'],
];
const leftRoute = [
  ['HOLD', 'L', 'L', 'L', 'CW', 'L', 'HD'],
  ['R', 'R', 'R', 'R', 'CW', 'HD'],
  ['HOLD', 'L', 'L', 'CCW', 'HD'],
];
const current = (q) =>
  Current.importState(q.options.obligationContext, { position: q.observation });
function summary(q) {
  return CurrentProvider.facts(
    CurrentProvider.prepare(q.observation, {
      obligationContext: Current.exportState(
        Current.importState(q.options.obligationContext, {
          position: q.observation,
        }),
      ),
    }),
  );
}
function path(q, steps) {
  let state = extendPublic(P.observe(q.observation));
  return steps.map((p) => {
    const r = R.replay(state, p.witness);
    assert(r.valid);
    assert.deepEqual(r.events, [p.event]);
    const out = {
      ...clone(p),
      state: r.state,
      target: p.event.target,
      hold: p.witness.includes('HOLD'),
    };
    state = r.state;
    return out;
  });
}
// Build both comparison inputs with the planner's actual transition
// logic. The two continuations have already passed ordinary revalidation.
function node(q, a) {
  const file = require.resolve('../st-planner'),
    module = { exports: {} };
  const source = fs.readFileSync(file, 'utf8');
  const seam = 'return Object.freeze({';
  assert.equal(source.split(seam).length, 2);
  vm.runInNewContext(source.replace(seam, seam + 'nodeFor,'), {
    module,
    require: require('node:module').createRequire(file),
    Date,
    performance,
  });
  const state = extendPublic(P.observe(q.observation));
  const initial = {
    ...P.assess(state.board),
    state,
    notches: PH.resolve(q.observation, q.options.patternHistory),
    resources: M.start(q.observation, current(q)),
  };
  const n = path(q, a.continuation).reduce(
    (prior, p) => module.exports.nodeFor(p, prior, initial, 0),
    null,
  );
  assert(n.notchValid);
  assert.equal(n.cycleDebt, 0);
  assert.deepEqual(
    n.resources,
    M.checkPath(q.observation, a.continuation, current(q)).resource,
  );
  const entry = R.tDoubleAccess(n.state.board, bounds);
  assert(entry.complete && entry.reachable);
  return { ...n, qualified: entry.reachable, continuationChecked: true };
}
function comparisonPair() {
  const q = fixture.equal,
    a = certifiedLiteral('equal'),
    c = node(q, a),
    r = node(q, certifiedLiteral('equal', leftRoute));
  return {
    q,
    a,
    c,
    r,
    opts: {
      candidateDraw: P.publicDrawHorizon(q.observation, c.path, summary(q)),
      referenceDraw: P.publicDrawHorizon(q.observation, r.path, summary(q)),
      initialResources: M.start(q.observation, current(q)),
    },
  };
}
test('SL full allocation: the Center route pays the visible L at an equal public horizon', () => {
  const { q, a, c, r, opts } = comparisonPair();
  const actual = P.supportedSLComparison(c, r, opts);
  assert.equal(actual.reason, 'strict-left-allocation-gain');
  assert.deepEqual(
    Array.from(c.path, (p) => p.event.type),
    ['S', 'Z', 'L'],
  );
  assert.deepEqual(
    Array.from(r.path, (p) => p.event.type),
    ['L', 'Z', 'S'],
  );
  assert.deepEqual(opts.candidateDraw.drawn, opts.referenceDraw.drawn);
  assert.equal(opts.candidateDraw.draws, 3);
  assert(actual.candidate.leftScore > actual.reference.leftScore);
  const resources = opts.initialResources;
  assert.equal(resources.hold.type, 'L');
  assert.equal(resources.active.type, 'S');
  assert.deepEqual(opts.candidateDraw.placed, [
    resources.active.id,
    resources.queue[0].id,
    resources.hold.id,
  ]);
  let before = extendPublic(P.observe(q.observation)),
    res = resources,
    reservation;
  for (const [i, p] of path(q, a.continuation).entries()) {
    if (i === 2) {
      assert.equal(res.hold.id, resources.hold.id);
      assert(p.witness.includes('HOLD'));
      const debt = res.pendingCenter.find((c) => c.rootId === reservation);
      assert(
        debt.alternatives.some(
          (c) =>
            JSON.stringify(c.cells.slice().sort()) ===
            JSON.stringify(p.event.cells.slice().sort()),
        ),
      );
    }
    res = M.step(before, p, res);
    if (!i) {
      reservation = resources.active.id;
      assert(res.pendingCenter.some((c) => c.rootId === reservation));
    }
    before = p.state;
  }
  assert(!res.pendingCenter.some((c) => c.rootId === reservation));
});
test('SL full allocation: non-Left covered tradeoff is explicit, while sealed/Left damage and headroom remain vetoes', () => {
  const { c, r, opts } = comparisonPair(),
    actual = P.supportedSLComparison(c, r, opts);
  assert(actual.allowed);
  assert(actual.candidate.covered > actual.reference.covered);
  assert(actual.candidate.damageCovered > actual.reference.damageCovered);
  assert.equal(actual.candidate.leftCovered, actual.reference.leftCovered);
  assert.equal(actual.candidate.sealed, actual.reference.sealed);
  // Guard-level mutations isolate comparator boundaries; they are not claimed
  // physical routes or admission certificates. The positive above is authentic.
  for (const mutate of [
    (n) => n.assessment.sealed++,
    (n) => n.assessment.damageSealed++,
    (n) => n.assessment.leftSealed++,
    (n) => n.assessment.structure.left.covered++,
    (n) => (n.assessment.maxHeight = r.assessment.maxHeight + 1),
    (n) => n.entryDebt++,
    (n) => n.dependencyDebt++,
    (n) => n.centerContinuity--,
  ]) {
    const bad = clone(c);
    mutate(bad);
    assert.equal(P.supportedSLComparison(bad, r, opts).allowed, false);
  }
  const debt = clone(c);
  debt.cavityDebt.push([0, 39]);
  assert.equal(
    P.supportedSLComparison(debt, r, opts).reason,
    'uncertified-comparison',
  );
});
test('SL comparison: strict better, tie, worse, missing/unknown proof and unequal lock/draw horizons', () => {
  const { c, r, opts } = comparisonPair();
  assert(P.supportedSLComparison(c, r, opts).allowed);
  const tie = clone(c);
  tie.assessment.leftContext.score = r.assessment.leftContext.score;
  tie.key = 'lexically-preferred';
  assert.equal(
    P.supportedSLComparison(tie, r, opts).reason,
    'no-strict-left-or-score-gain',
  );
  const worse = clone(c);
  worse.assessment.leftContext.score = r.assessment.leftContext.score - 1;
  assert.equal(
    P.supportedSLComparison(worse, r, opts).reason,
    'left-allocation-worse',
  );
  assert.equal(
    P.supportedSLComparison(c, null, opts).reason,
    'missing-equal-horizon-reference',
  );
  const unknown = clone(r);
  unknown.continuationChecked = false;
  assert.equal(
    P.supportedSLComparison(c, unknown, opts).reason,
    'uncertified-comparison',
  );
  const short = clone(c);
  short.path.pop();
  assert.equal(
    P.supportedSLComparison(short, r, opts).reason,
    'unequal-lock-horizon',
  );
  assert.equal(
    P.supportedSLComparison(c, r, { ...opts, candidateDraw: null }).reason,
    'unknown-public-draw-horizon',
  );
  assert.equal(
    P.supportedSLComparison(c, r, {
      ...opts,
      candidateDraw: {
        ...opts.candidateDraw,
        draws: opts.candidateDraw.draws + 1,
      },
    }).reason,
    'unequal-public-draw-horizon',
  );
});
test('SL comparison: actual canonical score schedule and original cleanup obligations cannot be traded away', () => {
  const { c, r, opts } = comparisonPair();
  for (const event of [
    { type: 'T', spin: 'full', lines: 2, cells: [] },
    { type: 'I', spin: 'none', lines: 4, cells: [] },
  ]) {
    const saved = clone(r),
      fresh = clone(c);
    saved.path[0].event = event;
    fresh.path[2].event = event;
    assert.equal(
      P.supportedSLComparison(fresh, saved, opts).reason,
      'score-or-original-goal-regression',
    );
  }
  const saved = clone(r);
  saved.path[2].event = { type: 'I', spin: 'none', lines: 0, cells: [] };
  saved.path[2].structuralEvidence.allocation = 'quad-preparation';
  assert.equal(P.supportedSLComparison(c, saved, opts).allowed, false);
});
test('SL horizons: actual empty HOLD consumes an extra public draw and exact prefix includes same-type HOLD identity', () => {
  const state = R.createState({
      active: 'O',
      hold: null,
      queue: ['O', 'J', 'I', 'T', 'S', 'L'],
      canHold: true,
    }),
    q = { observation: state },
    sum = CurrentProvider.facts(
      CurrentProvider.prepare(state, {
        obligationContext: Current.exportState(Current.start(state)),
      }),
    );
  const a = R.replay(state, ['HD']),
    b = R.replay(state, ['HOLD', 'HD']);
  assert(a.valid && b.valid);
  const ap = [{ witness: ['HD'], event: a.events[0], state: a.state }],
    bp = [{ witness: ['HOLD', 'HD'], event: b.events[0], state: b.state }],
    ad = P.publicDrawHorizon(state, ap, sum),
    bd = P.publicDrawHorizon(state, bp, sum);
  assert.equal(ad.draws, 1);
  assert.equal(bd.draws, 2);
  assert.notDeepEqual(ad.placed, bd.placed);
  const n = { path: ap },
    same = clone(n);
  same.path[0].witness = ['HOLD', 'HOLD', 'HD'];
  assert.equal(P.exactAllocationPrefix(n, same), false);
  assert(P.exactAllocationPrefix(n, n));
});
test('SL horizons: untouched uniquely forced public tail is not a hidden extra draw', () => {
  const state = R.createState({
    active: 'O',
    hold: 'J',
    queue: ['I', 'S', 'T', 'Z'],
    canHold: true,
  });
  state.bag = B.fromObserved({
    observed: ['O', 'J', 'I', 'S', 'T', 'Z'],
    startPhase: 0,
  });
  assert.equal(B.forcedNext(state.bag), 'L');
  const sum = CurrentProvider.facts(
      CurrentProvider.prepare(state, {
        obligationContext: Current.exportState(Current.start(state)),
      }),
    ),
    extended = extendPublic(state),
    r = R.replay(extended, ['HD']);
  assert(r.valid);
  const draw = P.publicDrawHorizon(
    state,
    [{ witness: ['HD'], event: r.events[0], state: r.state }],
    sum,
  );
  assert(draw);
  assert.equal(draw.draws, 1);
  assert.equal(draw.queue.length, 3);
});
test('SL retention needs a valid history, visible supply and executable payment', () => {
  const q = fixture.equal,
    a = certifiedLiteral('equal');
  for (const extra of [
    { obligationContext: undefined },
    { obligationContext: {} },
    { deadline: 0 },
  ]) {
    assert.equal(
      P.revalidate(q.observation, a, { ...options(q), ...extra }),
      null,
    );
  }
  const noHold = P.plan(q.observation, { ...options(q), allowHold: false });
  assert(noHold.target);
  assert(!noHold.witness.includes('HOLD'));
  path(q, noHold.continuation);
  const state = {
    ...clone(q.observation),
    hold: 'O',
    queue: q.observation.queue.map((t) => (t === 'L' ? 'O' : t)),
    bag: null,
  };
  assert.equal(
    P.revalidate(state, a, {
      ...options(q),
      obligationContext: Current.exportState(Current.start(state)),
    }),
    null,
  );
  const forged = clone(a);
  forged.continuation.at(-1).witness = ['HD'];
  assert.equal(P.revalidate(q.observation, forged, options(q)), null);
});
test('SL actual partial history stays partial and never mints Extra Z or a forced-L identity', () => {
  const q = fixture.equal,
    s = summary(q),
    a = certifiedLiteral('equal');
  assert.equal(s.availability, 'unknown');
  assert.equal(s.instances.active.bag, null);
  assert.equal(s.instances.hold.bag, null);
  assert.equal(s.extraZ.status, 'unknown');
  assert.equal(a.evidence.resourceObligations.extraZ, 'unknown');
  assert.equal(summary(q).availability, 'unknown');
  const raw = {
      ...clone(q.observation),
      hold: 'O',
      queue: [],
      bag: B.fromObserved({
        observed: ['I', 'J', 'O', 'S', 'T', 'Z'],
        startPhase: 0,
      }),
    },
    history = Current.start(raw);
  assert.equal(B.forcedNext(raw.bag), 'L');
  const publicOnly = CurrentProvider.facts(
    CurrentProvider.prepare(raw, {
      obligationContext: Current.exportState(history),
    }),
  );
  assert.deepEqual(publicOnly.instances.queue, []);
  assert.equal(
    P.publicDrawHorizon(raw, path(q, a.continuation), publicOnly),
    null,
  );
});
test('SL optional repair filter can only reject and does not waive normal grammar', () => {
  const q = fixture.short,
    steps = path(q, q.steps),
    r = M.step(q.observation, steps[0], M.start(q.observation, current(q))),
    notches = S.advanceNotches(
      q.observation.board,
      steps[0],
      PH.resolve(q.observation, q.options.patternHistory),
    ).pattern;
  const normal = M.repair(steps[0].state, r, { ...bounds, notches }),
    same = M.repair(steps[0].state, r, {
      ...bounds,
      notches,
      acceptStep: () => true,
    }),
    denied = M.repair(steps[0].state, r, {
      ...bounds,
      notches,
      acceptStep: () => false,
    });
  assert(normal.valid);
  assert.deepEqual(same.path, normal.path);
  assert.notEqual(denied.valid, true);
  assert.equal(same.scope.additionalStepFilter, true);
});
test('SL retained score commitment preserves the immediate full T-spin double', () => {
  const q = require('./fixtures/timely-scoring.json').request,
    on = P.decide(q.observation, {
      ...options(q),
      commitment: q.commitment,
      previous: q.previous,
    });
  assert.equal(on.continuation[0].event.type, 'T');
  assert.equal(on.continuation[0].event.lines, 2);
  assert.equal(on.continuation[0].event.spin, 'full');
});

const context = (s) =>
  JSON.stringify([
    s.rules,
    s.board,
    s.hold,
    s.canHold,
    s.queue,
    s.bag ?? null,
    s.active?.type,
  ]);
function certifiedLiteral(name, route = centerRoute) {
  const q = fixture[name];
  let current = extendPublic(P.observe(q.observation)),
    notches = PH.resolve(q.observation, q.options.patternHistory),
    debt = [];
  const inputs =
    name === 'equal' ? route.map((witness) => ({ witness })) : q.steps;
  const steps = inputs.map((saved) => {
    const before = current,
      r = R.replay(current, saved.witness);
    assert(r.valid);
    assert.equal(r.events.length, 1);
    const p = { ...saved, event: r.events[0] };
    if (saved.event) assert.deepEqual(r.events, [saved.event]);
    const check = S.advanceNotches(
        before.board,
        { event: r.events[0], state: r.state },
        notches,
      ),
      centerReservation = P.centerReservationStep(
        before,
        { event: r.events[0], state: r.state },
        debt,
        notches,
      );
    debt = centerReservation.debt;
    const structure = S.assess(r.state, { notches: check.pattern }),
      structuralEvidence = {
        ...S.transition(
          before,
          { event: r.events[0], state: r.state },
          structure,
          { notches },
        ),
        structure,
        centerReservation,
      };
    notches = check.pattern;
    current = r.state;
    return {
      ...clone(p),
      target: p.event.target,
      hold: p.witness.includes('HOLD'),
      resultContext: context(r.state),
      structuralEvidence,
    };
  });
  const first = steps[0],
    raw = {
      target: first.target,
      witness: first.witness,
      hold: first.hold,
      holdCount: first.witness.filter((x) => x === 'HOLD').length,
      continuation: steps,
      context: context(q.observation),
      assessment: P.assess(current.board),
      evidence: { cycleDebt: 0 },
      metrics: {},
    };
  const checked = P.revalidate(q.observation, raw, options(q));
  assert(
    checked,
    'the literal fixture must independently pass finite-path certification',
  );
  return checked;
}
test('SL mechanics: actual six-lock translated L payment remains valid without an unequal-horizon selection oracle', () => {
  const q = fixture.translated,
    a = certifiedLiteral('translated'),
    steps = path(q, a.continuation);
  assert.equal(a.continuation.length, 6);
  assert.match(a.reason, /later places L to complete/);
  let resource = M.start(q.observation, current(q)),
    before = extendPublic(P.observe(q.observation)),
    rootId,
    originalCells;
  for (const [i, p] of steps.entries()) {
    if (i === 5) {
      const pending = resource.pendingCenter.find((c) => c.rootId === rootId);
      assert(pending);
      assert.notDeepEqual(pending.alternatives[0].cells, originalCells);
      assert(
        pending.alternatives.some(
          (c) =>
            JSON.stringify(c.cells.slice().sort()) ===
            JSON.stringify(p.event.cells.slice().sort()),
        ),
      );
    }
    resource = M.step(before, p, resource);
    if (!i) {
      rootId = resource.pendingCenter.find((c) => c.family === 'SL').rootId;
      originalCells = clone(
        resource.pendingCenter.find((c) => c.rootId === rootId).alternatives[0]
          .cells,
      );
    }
    before = p.state;
  }
  assert.equal(steps[3].event.lines, 2);
  assert.equal(steps[5].event.type, 'L');
  assert(!resource.pendingCenter.some((c) => c.rootId === rootId));
  const trimmed = clone(a);
  trimmed.continuation.pop();
  assert.doesNotMatch(
    P.advicePresentation(trimmed.continuation, trimmed.assessment).reason,
    /later places L to complete/,
  );
  const unpaid = M.checkPath(q.observation, trimmed.continuation, current(q));
  assert(unpaid.resource.pendingCenter.some((c) => c.rootId === rootId));
  for (const mutate of [
    (v) => (v.continuation.at(-1).witness = ['HD']),
    (v) => (v.continuation.at(-1).event.cells[0][0] = 0),
  ]) {
    const bad = clone(a);
    mutate(bad);
    assert.equal(P.revalidate(q.observation, bad, options(q)), null);
  }
  const held = certifiedLiteral('held'),
    heldResources = M.checkPath(
      fixture.held.observation,
      held.continuation,
      current(fixture.held),
    );
  assert.equal(held.continuation.at(-1).event.type, 'J');
  assert(heldResources.resource.pendingCenter.some((c) => c.family === 'SL'));
  assert.doesNotMatch(held.reason, /later places L to complete/);
});
test('SL retention: directly certified original and translated paths keep the actual L through HOLD and every real lock', () => {
  for (const name of ['equal', 'translated']) {
    const q = fixture[name];
    let state = clone(q.observation),
      history = Current.importState(q.options.obligationContext, {
        position: state,
      }),
      patterns = q.options.patternHistory,
      advice = certifiedLiteral(name),
      locks = 0,
      holds = 0;
    const expected = advice.continuation.map((p) => p.event);
    while (advice) {
      const before = clone(state),
        original = advice;
      for (const action of original.witness) {
        const prior = state;
        state = R.move(state, action);
        history = Current.applyActual(history, {
          before: prior,
          action: action,
          after: state,
        }).context;
        const opt = {
          ...bounds,
          patternHistory: patterns,
          obligationContext: Current.exportState(history),
        };
        if (action === 'HD') {
          assert.deepEqual(state.lastEvent, expected[locks]);
          locks++;
          patterns = PH.update(patterns, prior, state, state.lastEvent);
          advice = P.continueCommitment(
            before,
            state,
            original,
            state.lastEvent,
            { ...opt, patternHistory: patterns },
          );
          if (locks < expected.length)
            assert(
              advice,
              'lost actual L goal after ' + name + ' lock ' + locks,
            );
        } else {
          if (action === 'HOLD') holds++;
          advice = P.advance(state, advice, action, opt);
          assert(advice, 'lost actual prefix during ' + name + ' ' + action);
        }
      }
    }
    assert.equal(locks, expected.length);
    assert(holds);
    assert(
      !CurrentProvider.facts(
        CurrentProvider.prepare(state, {
          obligationContext: Current.exportState(history),
        }),
      ).center.pending.some((c) => c.family === 'SL'),
    );
  }
});
test('SL session and actual page preserve a certified Center payment through import, HOLD and Undo', () => {
  const Session = require('../st-session'),
    q = fixture.equal,
    a = certifiedLiteral('equal'),
    history = Current.importState(q.options.obligationContext, {
      position: q.observation,
    }),
    saved = Session.create(q.observation, {
      obligationContext: history,
      patternHistory: q.options.patternHistory,
      openingPhase: false,
      previous: a,
      search: Session.defaults(),
    }),
    raw = JSON.stringify(saved),
    restored = Session.parse(raw);
  assert.deepEqual(restored.state, q.observation);
  assert.equal(saved.engineVersion, Session.ENGINE);
  return require('./support/page.cjs').withPage('st-lab.html', {}, (g) => {
    const workers = [];
    g.window.Worker = class {
      constructor() {
        workers.push(this);
      }
      postMessage(message) {
        this.message = clone(message);
      }
      terminate() {}
      respond(result) {
        this.onmessage({
          data: {
            type: 'result',
            id: this.message.id,
            revision: this.message.observation.revision,
            result: clone(result),
          },
        });
      }
    };
    g.dropStJSON(raw);
    assert.match(
      g.element('#st-import-status').textContent,
      /^Session imported\./,
    );
    const request = () => {
        g.advance(40);
        return workers.at(-1).message;
      },
      respond = () => {
        const req = request(),
          previous = req.previous || req.commitment?.advice;
        assert(previous);
        const advice = P.revalidate(req.observation, previous, {
          ...req.options,
          ...bounds,
        });
        assert(advice);
        workers.at(-1).respond(advice);
        return advice;
      };
    let advice = respond();
    for (const action of advice.witness) g.window.stLab.act(action);
    advice = respond();
    const afterFirst = clone(g.snapshot());
    for (const action of advice.witness) g.window.stLab.act(action);
    advice = respond();
    assert.equal(advice.continuation[0].event.type, 'L');
    assert.equal(advice.witness[0], 'HOLD');
    g.window.stLab.act('HOLD');
    const held = request();
    assert.equal(held.observation.active.type, 'L');
    assert(held.previous?.continuation.some((p) => p.event.type === 'L'));
    g.click('#st-undo');
    const undo = request();
    assert.deepEqual(
      { ...undo.observation, revision: afterFirst.revision },
      afterFirst,
    );
    assert.equal(undo.options.openingPhase, false);
    assert(
      undo.commitment.advice.continuation.some((p) => p.event.type === 'L'),
    );
    g.click('#st-export-session');
    const round = Session.parse(g.downloads.at(-1).text);
    assert.deepEqual(round.state, undo.observation);
  });
});
test('SL strongest reference: one unknown proof never falls through to a weaker exact-prefix descendant', () => {
  const { r } = comparisonPair(),
    incumbent = { path: r.path.slice(0, 1) },
    strong = clone(r),
    weak = clone(r);
  strong.key = 'strong';
  weak.key = 'weak';
  strong.rank[3]++;
  weak.rank[3]--;
  // Both records carry the same authentic replayed L/Z/S descendant. The
  // artificial rank contrast isolates orchestration, not two physical outcomes.
  assert(P.exactAllocationPrefix(strong, incumbent));
  assert(P.exactAllocationPrefix(weak, incumbent));
  for (const outcome of [false, null, undefined]) {
    const calls = [];
    const reference = P.certifyStrongestAllocation([weak, strong], (n) => {
      calls.push(n.key);
      return n === strong ? outcome : true;
    });
    assert.equal(reference, null);
    assert.deepEqual(calls, ['strong']);
  }
  const calls = [];
  assert.equal(
    P.certifyStrongestAllocation([weak, strong], (n) => {
      calls.push(n.key);
      return true;
    }),
    strong,
  );
  assert.deepEqual(calls, ['strong']);
  assert.equal(
    P.certifyStrongestAllocation([], () => {
      throw Error('no reference exists');
    }),
    null,
  );
});
