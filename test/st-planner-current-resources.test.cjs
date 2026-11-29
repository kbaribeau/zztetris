'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  { createRequire } = require('node:module');
const P = require('../st-planner'),
  Provider = require('../st-resource-provider'),
  C = require('../st-obligation-context'),
  M = require('../st-obligation-resources'),
  R = require('../st-rules'),
  PH = require('../st-pattern-history');
const clone = (x) => JSON.parse(JSON.stringify(x)),
  bounds = {
    depth: 3,
    width: 8,
    maxNodes: 45000,
    now: () => 0,
    deadline: Infinity,
  };
function currentRequest(f) {
  const input = Provider.prepare(f.observation, f.options);
  assert.equal(input.status, 'available', input.reason);
  const options = {
    ...f.options,
    ...bounds,
    obligationContext: Provider.exportActual(input),
  };
  delete options.resourceContext;
  return { observation: f.observation, options };
}
function verified(raw, advice) {
  assert(advice.target, advice.reason);
  let state = P.observe(raw);
  for (const step of advice.continuation) {
    const r = R.replay(state, step.witness);
    assert(r.valid);
    assert.deepEqual(r.events, [step.event]);
    state = r.state;
  }
  return state;
}
function knownCap() {
  const { fixtures } = require('./support/st-fixtures.cjs'),
    position = R.createState({
      board: fixtures.cap.before,
      active: 'Z',
      hold: 'T',
      queue: [...'IJLOS'],
      streamCursor: 1,
    });
  const fresh = R.createState({
      active: 'Z',
      queue: [...'IJLOST'],
      streamCursor: 1,
    }),
    raw = C.exportState(C.start(fresh, { fresh: true }));
  raw.inventory.hold = raw.inventory.queue.pop();
  raw.state.sl.foundationOpen = false;
  Object.assign(raw.state.account, {
    firstTsd: true,
    allocationVerified: true,
    opening: null,
  });
  raw.state.account.profile.before = null;
  raw.state.account.profile.capEstablished = true;
  raw.state.account.z.remaining = 1;
  raw.state.safety.notches = PH.start(position);
  return { position, raw };
}
test('current planner: native transport retains the actual paid SL route', () => {
  const f = require('./fixtures/ordinary-sl-allocation.json'),
    native = currentRequest(f),
    old = P.plan(f.observation, { ...f.options, ...bounds }),
    current = P.plan(native.observation, native.options);
  verified(native.observation, current);
  assert.deepEqual(
    current.continuation.map((p) => p.event),
    old.continuation.map((p) => p.event),
  );
  assert.equal(
    current.metrics.ordinarySAllocation?.selected,
    old.metrics.ordinarySAllocation?.selected,
  );
  assert.equal(
    current.evidence.resourceObligations.binding,
    old.evidence.resourceObligations.binding,
  );
  assert(P.revalidate(native.observation, current, native.options));
  const stale = clone(current);
  stale.evidence.resourceObligations.binding += 'stale';
  assert.equal(P.revalidate(native.observation, stale, native.options), null);
  assert.equal(
    P.revalidate(f.observation, stale, { ...f.options, ...bounds }),
    null,
    'native transport cannot make a stale key authoritative',
  );
});
test('current planner: obsolete resource input is rejected without invoking a legacy module', () => {
  const f = require('./fixtures/ordinary-sl-allocation.json');
  const provider = {
    module: { exports: {} },
    require: (name) => {
      assert.doesNotMatch(name, /resource-legacy|resource-history/);
      return require('../' + name.slice(2));
    },
  };
  vm.runInNewContext(
    fs.readFileSync(require.resolve('../st-resource-provider'), 'utf8'),
    provider,
  );
  const requireAt = createRequire(require.resolve('../st-planner')),
    planner = {
      module: { exports: {} },
      require: (name) => {
        assert.doesNotMatch(name, /resource-legacy|resource-history/);
        return name === './st-resource-provider.js'
          ? provider.module.exports
          : requireAt(name);
      },
      Date,
      performance,
    };
  vm.runInNewContext(
    fs.readFileSync(require.resolve('../st-planner'), 'utf8'),
    planner,
  );
  const result = planner.module.exports.plan(f.observation, {
    ...bounds,
    openingPhase: false,
    resourceContext: { origin: f.observation, steps: [] },
  });
  assert.equal(result.target, null);
  assert.equal(result.metrics.nodes, 0);
  assert.equal(result.evidence.resourceObligations.status, 'unavailable');
});
test('current planner: supplied unavailable accounting never falls back to legacy or geometric advice', () => {
  const { position, raw } = knownCap(),
    unavailable = {
      ...raw,
      status: 'unavailable',
      reason: 'Explicit current accounting fault',
      state: null,
    };
  for (const obligationContext of [null, {}, unavailable]) {
    const advice = P.decide(position, {
      ...bounds,
      openingPhase: false,
      obligationContext,
    });
    assert.equal(advice.target, null);
    assert.equal(advice.evidence.resourceObligations.status, 'unavailable');
    assert.equal(advice.metrics.nodes, 0);
  }
  const input = Provider.prepare(position, { obligationContext: unavailable }),
    again = P.plan(position, { ...bounds, resourceInput: input });
  assert.equal(again.target, null);
  assert.match(again.reason, /Explicit current accounting fault/);
});
test('current planner: aggregate L uncertainty is disclosed without inventing named historical pieces', () => {
  const { position, raw } = knownCap();
  raw.state.sl.uncertainty.L[0] = 2;
  const advice = P.plan(position, {
    ...bounds,
    openingPhase: false,
    disableConstruction: true,
    obligationContext: raw,
  });
  verified(position, advice);
  assert.equal(advice.evidence.resourceObligations.uncertainty.L.count, 2);
  assert.deepEqual(advice.evidence.resourceObligations.unclassifiedL, []);
  assert.match(
    advice.reason,
    /2 additional L accommodations \(identity unavailable\)/,
  );
});
test('current planner: original outstanding duties survive identity compaction in SL comparisons', () => {
  const path = [
      {
        event: { type: 'O', lines: 0, cells: [] },
        structuralEvidence: { cavityRepair: { cells: [] } },
      },
    ],
    assessment = {
      leftContext: { score: 1 },
      structure: { left: { covered: 0 }, center: {}, right: {} },
      right: {},
      maxHeight: 8,
      regionalSupport: true,
      leftSealed: 0,
      sealed: 0,
      covered: 0,
      damageSealed: 0,
      damageCovered: 0,
    };
  const node = {
    path,
    assessment,
    resources: { extraZ: 'unknown', originalOutstanding: [] },
    rank: [1, 1, 0, 1],
    structuralScore: 4,
    centerContinuity: 0,
    dependencyDebt: 0,
    entryDebt: 0,
    continuationChecked: true,
    qualified: true,
    notchValid: true,
    cycleDebt: 0,
    cavityDebt: [],
    centerDebt: [],
  };
  const candidate = clone(node);
  candidate.assessment.leftContext.score = 2;
  candidate.resources.originalOutstanding = ['L:37'];
  const draw = { draws: 1, drawn: [2] };
  const comparison = P.supportedSLComparison(candidate, node, {
    candidateDraw: draw,
    referenceDraw: draw,
    initialResources: { pendingCenter: [], hangingS: [], hangingL: [] },
  });
  assert.equal(comparison.reason, 'original-resource-obligation-regression');
  assert.deepEqual(comparison.candidate.originalOutstanding, ['L:37']);
});
test('current planner: public draw comparison uses literal observed identities before forced supply', () => {
  const f = require('./fixtures/forced-bag-resource-binding.json'),
    input = Provider.prepare(f.observation, f.options),
    root = Provider.startRoute(input);
  assert.equal(root.queue.length, input.facts.instances.queue.length + 1);
  assert(root.queue.at(-1).id < 0);
  let state = M.position(root);
  const path = f.advice.continuation.map((step) => {
    const r = R.replay(state, step.witness);
    assert(r.valid);
    state = r.state;
    return { ...step, state };
  });
  const horizon = P.publicDrawHorizon(f.observation, path, input.facts);
  assert(horizon);
  assert(horizon.placed.every((id) => id > 0));
  assert(horizon.queue.every((p) => p.id > 0));
  assert.equal(input.facts.instances.queue.length, 6);
});
test('current planner: allocation equivalence excludes independently checked geometry but preserves SL consequences', () => {
  const position = R.createState({
      active: 'O',
      queue: [...'IJLSTZ'],
      streamCursor: 1,
    }),
    current = C.exportState(C.start(position, { fresh: true }));
  position.board[39] = 'X.........';
  const root = Provider.startRoute(
      Provider.prepare(position, { obligationContext: current }),
      { extendForced: false },
    ),
    covered = M.step(position, { witness: ['L', 'L', 'L', 'L', 'HD'] }, root),
    clear = M.step(position, { witness: ['L', 'L', 'HD'] }, root);
  assert.notDeepEqual(M.position(covered).board, M.position(clear).board);
  assert.notDeepEqual(
    covered.route.projection.state.safety,
    clear.route.projection.state.safety,
  );
  assert.notEqual(
    M.binding(covered),
    M.binding(clear),
    'Full node binding still separates safety consequences',
  );
  assert.equal(
    M.allocationBinding(covered),
    M.allocationBinding(clear),
    'Equal accounting may compare different Left endpoints; this does not admit either route',
  );
  const changed = clone(current);
  changed.state.sl.uncertainty.L[0] = 1;
  const uncertain = Provider.startRoute(
    Provider.prepare(position, { obligationContext: changed }),
    { extendForced: false },
  );
  assert.notEqual(
    M.allocationBinding(root),
    M.allocationBinding(uncertain),
    'Anonymous current SL consequences cannot disappear from the allocation class',
  );
  assert.throws(
    () =>
      M.allocationBinding({ ...clear, introducedUnclassified: ['L:unknown'] }),
    /current projected resource required/,
    'Copied introduced-uncertainty metadata cannot supply a trusted allocation class',
  );
});

// Minimized public post-clear fixture from an autonomous seeded run. The test
// rebuilds a certificate through ordinary revalidation; it carries no hidden tail.
function postClearBaseRepair() {
  const fixture = {
    observation: {
      rules: 'st-zero-v2',
      board: [
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '....LLL...',
        '....LSS...',
        '...ISS...Z',
        '...ILLL.ZZ',
      ],
      active: {
        type: 'J',
        x: 3,
        y: 17,
        rotation: 0,
        lastRotation: null,
      },
      hold: 'L',
      canHold: true,
      queue: ['S', 'O', 'O', 'L', 'Z', 'J'],
      revision: 520,
      streamCursor: 61,
      topOut: false,
      bag: {
        remaining: [49],
        observedCount: 67,
        provenance: 'known-phase',
      },
    },
    options: {
      obligationContext: {
        schemaVersion: 1,
        status: 'available',
        reason: null,
        inventory: {
          schemaVersion: 1,
          status: 'available',
          originKnown: true,
          nextId: 68,
          streamCursor: 61,
          active: {
            id: 61,
            type: 'J',
            observedOrder: 60,
            bag: 8,
          },
          hold: {
            id: 59,
            type: 'L',
            observedOrder: 58,
            bag: 8,
          },
          queue: [
            {
              id: 62,
              type: 'S',
              observedOrder: 61,
              bag: 8,
            },
            {
              id: 63,
              type: 'O',
              observedOrder: 62,
              bag: 8,
            },
            {
              id: 64,
              type: 'O',
              observedOrder: 63,
              bag: 9,
            },
            {
              id: 65,
              type: 'L',
              observedOrder: 64,
              bag: 9,
            },
            {
              id: 66,
              type: 'Z',
              observedOrder: 65,
              bag: 9,
            },
            {
              id: 67,
              type: 'J',
              observedOrder: 66,
              bag: 9,
            },
          ],
          frontier: {
            bag: 9,
            seenMask: 78,
          },
          knowledge: {
            remaining: [49],
            observedCount: 67,
            provenance: 'known-phase',
          },
        },
        state: {
          schemaVersion: 2,
          availability: 'known',
          center: {
            pending: [],
            debt: [],
          },
          sl: {
            schemaVersion: 1,
            status: 'known',
            foundationOpen: false,
            firstBagReview: 'reviewed',
            handoff: true,
            residuals: [],
            uncertainty: {
              S: [0, 0, 0, 0],
              L: [0],
            },
          },
          account: {
            schemaVersion: 1,
            known: true,
            firstTsd: true,
            allocationVerified: true,
            mandatoryZ: false,
            thirdTWindow: false,
            qualityCandidate: false,
            opening: null,
            profile: {
              violation: false,
              departure: false,
              before: null,
              capEstablished: true,
            },
            z: {
              remaining: 1,
              uncredited: 'none',
            },
            reset: {
              status: 'inactive',
            },
          },
          safety: {
            notches: {
              version: 2,
              status: 'established',
              anchorRow: 38,
              blockedRows: [],
              source: 'recognized-scoring-wall',
            },
            coveredCells: [],
          },
          dPending: false,
          leftGoals: [],
        },
        boundary: {
          firstBagLocks: 7,
          sourcePatternSeen: true,
        },
      },
      patternHistory: {
        version: 2,
        status: 'established',
        anchorRow: 38,
        blockedRows: [],
        source: 'recognized-scoring-wall',
      },
      openingPhase: false,
    },
    advice: {
      target: {
        type: 'J',
        x: 1,
        y: 36,
        rotation: 1,
      },
      context:
        '["st-zero-v2",["..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","....LLL...","....LSS...","...ISS...Z","...ILLL.ZZ"],"L",true,["S","O","O","L","Z","J"],{"remaining":[49],"observedCount":67,"provenance":"known-phase"},"J"]',
      witness: ['L', 'L', 'CW', 'HD'],
      hold: false,
      holdCount: 0,
      continuation: [
        {
          target: {
            type: 'J',
            x: 1,
            y: 36,
            rotation: 1,
          },
          hold: false,
          holdCount: 0,
          witness: ['L', 'L', 'CW', 'HD'],
          event: {
            type: 'J',
            target: {
              type: 'J',
              x: 1,
              y: 36,
              rotation: 1,
            },
            cells: [
              [2, 37],
              [3, 37],
              [2, 38],
              [2, 39],
            ],
            lines: 0,
            clearedRows: [],
            spin: 'none',
            topOut: false,
          },
          resultContext:
            '["st-zero-v2",["..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","....LLL...","..JJLSS...","..JISS...Z","..JILLL.ZZ"],"L",true,["O","O","L","Z","J"],{"remaining":[49],"observedCount":67,"provenance":"known-phase"},"S"]',
          structuralEvidence: {
            pairFamily: null,
            pairProgress: null,
            allocation: 'left-filler',
            centerReservation: {
              debt: [],
              completed: [],
            },
            leftRepair: null,
            coveredRepair: {
              created: [],
              outstanding: [],
              required: false,
              stage: false,
            },
          },
        },
        {
          target: {
            type: 'S',
            x: 4,
            y: 33,
            rotation: 0,
          },
          hold: false,
          holdCount: 0,
          witness: ['R', 'HD'],
          event: {
            type: 'S',
            target: {
              type: 'S',
              x: 4,
              y: 33,
              rotation: 0,
            },
            cells: [
              [5, 34],
              [6, 34],
              [4, 35],
              [5, 35],
            ],
            lines: 0,
            clearedRows: [],
            spin: 'none',
            topOut: false,
          },
          resultContext:
            '["st-zero-v2",["..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........",".....SS...","....SS....","....LLL...","..JJLSS...","..JISS...Z","..JILLL.ZZ"],"L",true,["O","L","Z","J"],{"remaining":[49],"observedCount":67,"provenance":"known-phase"},"O"]',
          structuralEvidence: {
            pairFamily: 'SL',
            pairProgress: {
              orderedPieces: ['S', 'L'],
              step: 1,
              status: 'partner-placement-checked',
              placedCells: [
                [5, 34],
                [6, 34],
                [4, 35],
                [5, 35],
              ],
              completion: {
                piece: 'L',
                family: null,
                target: {
                  type: 'L',
                  x: 4,
                  y: 31,
                  rotation: 2,
                },
                cells: [
                  [4, 33],
                  [5, 33],
                  [6, 33],
                  [4, 34],
                ],
                witness: ['R180', 'R', 'HD'],
                access: 'hypothetical-spawn-straight-drop',
                resultProfile: [7, 7, 7],
                resultStatus: 'level',
                patternSupport: 'reference-supported',
                preserveCells: [
                  [4, 33],
                  [5, 33],
                  [6, 33],
                  [4, 34],
                ],
              },
            },
            allocation: 'center-partner-preparation',
            centerReservation: {
              debt: [],
              completed: [],
            },
            leftRepair: null,
            coveredRepair: {
              created: [],
              outstanding: [],
              required: false,
              stage: false,
            },
          },
        },
        {
          target: {
            type: 'O',
            x: -1,
            y: 37,
            rotation: 0,
          },
          hold: false,
          holdCount: 0,
          witness: ['L', 'L', 'L', 'L', 'HD'],
          event: {
            type: 'O',
            target: {
              type: 'O',
              x: -1,
              y: 37,
              rotation: 0,
            },
            cells: [
              [0, 38],
              [1, 38],
              [0, 39],
              [1, 39],
            ],
            lines: 0,
            clearedRows: [],
            spin: 'none',
            topOut: false,
          },
          resultContext:
            '["st-zero-v2",["..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........",".....SS...","....SS....","....LLL...","..JJLSS...","OOJISS...Z","OOJILLL.ZZ"],"L",true,["L","Z","J"],{"remaining":[49],"observedCount":67,"provenance":"known-phase"},"O"]',
          structuralEvidence: {
            pairFamily: null,
            pairProgress: null,
            allocation: 'left-filler',
            centerReservation: {
              debt: [],
              completed: [],
            },
            leftRepair: null,
            coveredRepair: {
              created: [],
              outstanding: [],
              required: false,
              stage: false,
            },
          },
        },
        {
          target: {
            type: 'L',
            x: 4,
            y: 31,
            rotation: 2,
          },
          hold: true,
          holdCount: 1,
          witness: ['HOLD', 'R', 'R180', 'HD'],
          event: {
            type: 'L',
            target: {
              type: 'L',
              x: 4,
              y: 31,
              rotation: 2,
            },
            cells: [
              [4, 33],
              [5, 33],
              [6, 33],
              [4, 34],
            ],
            lines: 0,
            clearedRows: [],
            spin: 'none',
            topOut: false,
          },
          resultContext:
            '["st-zero-v2",["..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","..........","....LLL...","....LSS...","....SS....","....LLL...","..JJLSS...","OOJISS...Z","OOJILLL.ZZ"],"O",true,["Z","J"],{"remaining":[49],"observedCount":67,"provenance":"known-phase"},"L"]',
          structuralEvidence: {
            pairFamily: null,
            pairProgress: null,
            allocation: 'center-completion',
            centerReservation: {
              debt: [],
              completed: [
                {
                  piece: 'L',
                  cells: [
                    [4, 33],
                    [5, 33],
                    [6, 33],
                    [4, 34],
                  ],
                },
              ],
            },
            leftRepair: null,
            coveredRepair: {
              created: [],
              outstanding: [],
              required: false,
              stage: false,
            },
          },
        },
      ],
      evidence: {},
      status: 'recommended-with-verified-prefix',
      metrics: {},
      reason:
        'Build within the Left four columns. Place here without clearing a line. The end position still needs rebuilding on the Right. Continued ST play is not established.',
      sources: [
        {
          url: 'https://docs.google.com/document/d/1oqu0zqANYqorEf3tRpWuoMQ8FIJPWCi13uJSjgjrvbA/edit',
          section:
            'Chapters 3.3: The Left; 5: The Inconvenient I Piece; 6: The Pesky O Piece',
          id: 'SHOCKY-LEFT',
          label: "Shocky's ST Stacking Guide",
          scope:
            'Normal Left is not fully flat; local O-friendly surfaces matter; horizontal I placements are exceptional.',
        },
      ],
    },
  };
  const options = { ...fixture.options, ...bounds, depth: null };
  const advice = P.revalidate(fixture.observation, fixture.advice, options);
  assert(advice, 'ordinary verifier accepts the complete visible repair');
  return {
    observation: fixture.observation,
    options,
    commitment: { observation: clone(fixture.observation), advice },
  };
}
test('current planner: exact retained repair restores a sparse post-clear base', () => {
  const f = postClearBaseRepair();
  assert.equal(P.assess(f.observation.board).maintenanceScope, false);
  const advice = P.decide(f.observation, {
    ...f.options,
    commitment: f.commitment,
  });
  assert.equal(advice.evidence.baseRepairRetained, true);
  assert.deepEqual(
    advice.continuation.map((s) => s.event),
    f.commitment.advice.continuation.map((s) => s.event),
  );
  const end = verified(f.observation, advice);
  assert.equal(P.assess(end.board).regionalSupport, true);
  assert.deepEqual(advice.evidence.resourceObligations.pendingCenter, []);
  assert.deepEqual(advice.evidence.resourceObligations.hangingS, []);
  assert.deepEqual(advice.evidence.resourceObligations.hangingL, []);
});
test('current planner: sparse-base retention fails closed on invalid proof', () => {
  const source = postClearBaseRepair();
  const mutations = {
    missing: (f) => delete f.commitment,
    nullStep: (f) => (f.commitment.advice.continuation = [null]),
    emptyStep: (f) => (f.commitment.advice.continuation = [{}]),
    nonArray: (f) => (f.commitment.advice.continuation = 'invalid'),
    stale: (f) => f.commitment.observation.revision++,
    invalid: (f) => (f.commitment.advice.continuation[0].witness = ['HD']),
    wrongBinding: (f) =>
      (f.commitment.advice.evidence.resourceObligations.binding += 'stale'),
    wrongLedger: (f) =>
      (f.options.obligationContext.state.account.z.remaining = 0),
    nonRepairing: (f) =>
      (f.commitment.advice.continuation =
        f.commitment.advice.continuation.slice(0, 1)),
    unpaidEndpoint: (f) =>
      (f.commitment.advice.continuation =
        f.commitment.advice.continuation.slice(0, 3)),
    wrongEndpoint: (f) =>
      f.commitment.advice.continuation.at(-1).event.cells[0][0]++,
    missingBinding: (f) =>
      delete f.commitment.advice.evidence.resourceObligations.binding,
  };
  for (const [name, mutate] of Object.entries(mutations)) {
    const f = clone(source);
    mutate(f);
    const advice = P.decide(f.observation, {
      ...f.options,
      ...bounds,
      depth: null,
      commitment: f.commitment,
    });
    assert.equal(advice.target, null, name);
  }
});
test('current planner: retained base repair respects its remaining work allowance', () => {
  const f = postClearBaseRepair();
  for (const maxNodes of [0, 1, 1000, 45000]) {
    const advice = P.decide(f.observation, {
      ...f.options,
      commitment: f.commitment,
      maxNodes,
    });
    assert(advice.metrics.nodes <= maxNodes);
    if (maxNodes === 0) assert.equal(advice.target, null);
    if (advice.target) {
      const end = verified(f.observation, advice);
      assert(P.assess(end.board).regionalSupport);
      assert.equal(
        advice.metrics.nodes,
        advice.metrics.retainedBaseRepairNodes,
      );
      assert(advice.evidence.resetSelection);
      assert.deepEqual(
        advice.continuation.map((p) => p.event),
        f.commitment.advice.continuation.map((p) => p.event),
      );
    }
  }
});
test('current planner: retained base repair rejects excessive and misleading certificates', () => {
  const source = postClearBaseRepair();
  for (const change of [
    (f) =>
      f.commitment.advice.continuation.push(
        ...clone(f.commitment.advice.continuation),
      ),
    (f) => f.commitment.advice.continuation[1].witness.unshift('HOLD'),
    (f) => (f.commitment.advice.evidence.strategy = 'reset-coach'),
    (f) =>
      (f.commitment.advice.continuation[0].structuralEvidence = {
        leftRepair: { fabricated: true },
      }),
  ]) {
    const f = clone(source);
    change(f);
    const advice = P.decide(f.observation, {
      ...f.options,
      ...bounds,
      depth: null,
      commitment: f.commitment,
    });
    assert.equal(advice.target, null);
  }
});
test('current planner: retained base repair reports current work, not saved search sentinels', () => {
  const f = postClearBaseRepair(),
    clean = P.decide(f.observation, { ...f.options, commitment: f.commitment });
  Object.assign(f.commitment.advice.metrics, {
    nodes: 900001,
    roots: 900002,
    accessNodes: 900003,
    firstCertified: { nodes: 900004 },
    proofScheduling: { nodes: 900005, unfinished: 900006 },
    searchStops: { count: 900007 },
    searchCompletion: { stopped: true },
    contourRoutes: { selected: true, nodes: 900008 },
  });
  Object.assign(f.commitment.advice.evidence, {
    verifiedLocks: 900009,
    tsdAt: 900010,
    rootEnumerationComplete: false,
    budgetExhausted: true,
    searchIncomplete: true,
    informationBoundary: true,
    knownPieceHorizon: 900011,
    initialSealed: 900012,
    gapAccess: { visited: 900013, steps: [{ historical: true }] },
    resetSelection: { status: 'historical-sentinel' },
  });
  const actual = P.decide(f.observation, {
    ...f.options,
    commitment: f.commitment,
  });
  assert.deepEqual(actual.continuation, clean.continuation);
  assert.equal(actual.metrics.nodes, clean.metrics.nodes);
  for (const key of [
    'accessNodes',
    'firstCertified',
    'proofScheduling',
    'searchStops',
    'searchCompletion',
  ])
    assert.equal(actual.metrics[key], undefined, key);
  assert.equal(actual.metrics.roots, 0);
  assert.notEqual(actual.metrics.contourRoutes.selected, true);
  assert.equal(actual.evidence.verifiedLocks, actual.continuation.length);
  assert.equal(actual.evidence.tsdAt, null);
  for (const key of [
    'rootEnumerationComplete',
    'budgetExhausted',
    'searchIncomplete',
    'informationBoundary',
    'knownPieceHorizon',
    'initialSealed',
  ])
    assert.equal(actual.evidence[key], undefined, key);
  assert.notEqual(actual.evidence.resetSelection.status, 'historical-sentinel');
  assert.deepEqual(
    verified(f.observation, actual),
    verified(f.observation, clean),
  );
});
