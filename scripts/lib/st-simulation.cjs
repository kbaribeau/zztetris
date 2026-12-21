'use strict';
// Evaluation owns the stream; only public worker messages cross the policy boundary.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const R = require('../../st-rules');
const { SEARCH_TIME_MS, SEARCH_MAX_NODES } = require('../../st-coach-config');
const B = require('../../st-bag');
const P = require('../../st-planner');
const S = require('../../st-structure');
const Context = require('../../st-obligation-context');
const Inventory = require('../../st-public-inventory');
const Handoff = require('../../st-handoff-continuity');
const PlanContinuity = require('../../st-plan-continuity');
const LeftPlan = require('../../st-left-plan');
const Tracking = require('../../st-obligation-tracking');
const TrackingMetrics = require('./st-tracking-metrics.cjs');
const Outcomes = require('./st-outcome-metrics.cjs');
const F = require('../../st-fixtures');
const LS = require('./st-left-shape-metrics.cjs');
const CE = require('./st-coach-entry-metrics.cjs');
const root = path.resolve(__dirname, '../..');
const clone = (x) => JSON.parse(JSON.stringify(x));
// P.observe normalizes through createState, which adds lastEvent:null; the page
// intentionally omits that field from its worker message. Match that boundary.
function publicObservation(state) {
  const observation = P.observe(state);
  delete observation.lastEvent;
  return observation;
}
const digest = (x) =>
  crypto
    .createHash('sha256')
    .update(typeof x === 'string' ? x : JSON.stringify(x))
    .digest('hex');
const SOURCE_FILES = require('./st-source-files.cjs');
const CONFIG = Object.freeze({
  depth: null,
  width: 8,
  maxNodes: SEARCH_MAX_NODES,
  timeMs: SEARCH_TIME_MS,
});
const PRESETS = Object.freeze({
  quick: { seeds: [10331, 20333], locks: 24 },
  research: {
    seeds: Array.from({ length: 16 }, (_, i) => 810001 + i * 997),
    locks: 500,
  },
});
const RNG_VERSION = 'mulberry32-seven-bag-v1';
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function sourceHashes() {
  return Object.fromEntries(
    SOURCE_FILES.map((f) => [
      f,
      digest(fs.readFileSync(path.join(root, f), 'utf8')),
    ]),
  );
}
function makeInput(scenario, seed, locks, { withOrigins = false } = {}) {
  const rng = random(seed);
  const nextBag = () => {
    const bag = [...'IJLOSTZ'];
    for (let i = 6; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
  };
  let state;
  if (scenario === 'empty') {
    const bag = nextBag();
    state = R.createState({
      active: bag[0],
      queue: bag.slice(1),
      streamCursor: 1,
      revision: 1,
      bag: B.fromObserved({ observed: bag, startPhase: 0 }),
    });
  } else if (scenario === 'stable') {
    // Same public stable start, randomized valid continuation, NOT the fixture's prescribed tail.
    state = R.migrateState(F.get('marathon-rebuild').observation);
    state.revision = 1;
  } else throw Error('Unknown scenario: ' + scenario);
  assert.deepEqual(R.validate(state), []);
  assert.deepEqual(B.validate(state.bag), []);
  let mask =
    state.bag.remaining[Math.floor(rng() * state.bag.remaining.length)];
  const initialRemainder = [...'IJLOSTZ'].filter(
    (_, i) => mask & (1 << i),
  ).length;
  const future = [];
  for (let i = 0; i < locks * 7 + 14; i++) {
    if (!mask) mask = 127;
    const choices = [...'IJLOSTZ'].filter((_, j) => mask & (1 << j));
    const piece = choices[Math.floor(rng() * choices.length)];
    mask ^= 1 << 'IJLOSTZ'.indexOf(piece);
    future.push(piece);
  }
  let knowledge = state.bag;
  for (const piece of future) {
    knowledge = B.consume(knowledge, piece);
    assert.deepEqual(B.validate(knowledge), []);
  }
  const input = {
    schemaVersion: 1,
    scenario,
    seed,
    rng: RNG_VERSION,
    locks,
    initial: publicObservation(state),
    future,
    inputHash: digest({ scenario, initial: state, future }),
  };
  // Evaluator-only provenance. Default inputs, RNG draws and worker messages
  // are unchanged; no unobserved piece types are added by this metadata.
  if (withOrigins)
    input.pieceOrigins = {
      schemaVersion: 1,
      initialBagKnown: scenario === 'empty',
      futureFirstBag: initialRemainder ? 0 : 1,
      futureFirstSlot: initialRemainder ? 7 - initialRemainder : 0,
    };
  return input;
}
function workerPlanner({
  timeoutMs = 6500,
  disableSearchTimeout = false,
} = {}) {
  const sources = Object.fromEntries(
    SOURCE_FILES.filter(
      (f) => f.endsWith('.js') && fs.existsSync(path.join(root, f)),
    ).map((f) => [
      f,
      new vm.Script(fs.readFileSync(path.join(root, f), 'utf8'), {
        filename: f,
      }),
    ]),
  );
  return (request) => {
    let response;
    const context = vm.createContext({
      performance: require('node:perf_hooks').performance,
      self: {
        postMessage: (message) => {
          response = clone(message);
        },
      },
    });
    context.importScripts = (...files) => {
      for (const file of files) {
        if (!sources[file]) throw Error('Unexpected worker import ' + file);
        sources[file].runInContext(context, { timeout: timeoutMs });
      }
    };
    sources['st-worker.js'].runInContext(context, { timeout: timeoutMs });
    // Fresh context mirrors the page's fresh Worker and prevents cache/timer leakage.
    context.request = clone(request);
    // Infinity is installed only inside this simulation realm, after JSON cloning.
    // Artifacts retain timeMs:null; browser worker defaults are never changed.
    const invoke =
      (disableSearchTimeout
        ? 'request.options={...(request.options||{}),timeMs:Infinity};'
        : '') + 'self.onmessage({data:request})';
    new vm.Script(invoke).runInContext(
      context,
      disableSearchTimeout ? {} : { timeout: timeoutMs },
    );
    if (
      !response ||
      response.id !== request.id ||
      response.revision !== request.observation.revision
    )
      throw Error('Worker protocol mismatch');
    if (response.type === 'error')
      throw Error('Planner worker: ' + response.message);
    if (response.type !== 'result') throw Error('Unexpected worker response');
    return response.result;
  };
}
function validateAdvice(state, advice) {
  if (
    !advice?.target ||
    !Array.isArray(advice.witness) ||
    !advice.witness.length ||
    advice.witness.at(-1) !== 'HD'
  )
    throw Error('Missing target or final hard drop');
  const proof = R.replay(publicObservation(state), advice.witness);
  if (
    !proof.valid ||
    proof.events.length !== 1 ||
    R.validate(proof.state).length
  )
    throw Error('Invalid actual-pose witness');
  if (Boolean(advice.hold) !== advice.witness.includes('HOLD'))
    throw Error('Hold flag mismatch');
  if (
    advice.holdCount !== undefined &&
    advice.holdCount !== advice.witness.filter((a) => a === 'HOLD').length
  )
    throw Error('Hold count mismatch');
  for (const key of ['type', 'x', 'y', 'rotation'])
    if (proof.events[0].target[key] !== advice.target[key])
      throw Error('Target mismatch: ' + key);
  return proof;
}
function boardMetrics(state) {
  const assessment = P.assess(state.board);
  let parity = 0;
  state.board.forEach((row, y) =>
    [...row].slice(0, 4).forEach((cell, x) => {
      if (cell !== '.') parity += (x + y) % 2 ? 1 : -1;
    }),
  );
  const heights = Array.from({ length: 10 }, (_, x) => {
    const y = state.board.findIndex((row) => row[x] !== '.');
    return y < 0 ? 0 : 40 - y;
  });
  const mass = state.board.join('').replaceAll('.', '').length;
  return {
    height: assessment.maxHeight,
    meanSkylineHeight: heights.reduce((a, b) => a + b, 0) / 10,
    occupiedRowsEquivalent: mass / 10,
    mass,
    sealed: assessment.sealed,
    leftSealed: assessment.leftSealed,
    parity,
    regionalSupport: assessment.regionalSupport,
    maintenanceScope: assessment.maintenanceScope,
  };
}
function accountingFrame(current, position) {
  return {
    status: current.status,
    state: current.state,
    reason: current.reason,
    view: Context.resolve(current, { position }),
  };
}
function importCurrent(snapshot, position) {
  const current = Context.importState(snapshot, { position });
  if (position.bag)
    assert.deepEqual(
      clone(position.bag),
      clone(current.inventory.knowledge),
      'Current public bag disagrees with supplied inventory',
    );
  return Context.forLive(current, { position });
}
// Sample the actual clock at each proof check, including its deadline origin.
// Replay runs the same proofs instead of trusting a recorded keep/drop flag.
function proofClock(recorded, kind) {
  const wall = Date.now,
    replay = recorded !== undefined,
    runs = replay ? clone(recorded) : [];
  if (
    !Array.isArray(runs) ||
    runs.some(
      (r) =>
        !Array.isArray(r) ||
        r.length !== 2 ||
        !Number.isSafeInteger(r[0]) ||
        !Number.isSafeInteger(r[1]) ||
        r[1] < 1,
    ) ||
    runs.reduce((n, r) => n + r[1], 0) > 1000000
  )
    throw Error('Malformed ' + kind.toLowerCase() + ' clock');
  let index = 0,
    used = 0,
    exhausted = false;
  return {
    now() {
      if (replay) {
        if (index >= runs.length) {
          exhausted = true;
          throw Error(kind + ' clock exhausted');
        }
        const value = runs[index][0];
        if (++used === runs[index][1]) {
          index++;
          used = 0;
        }
        return value;
      }
      const value = wall(),
        last = runs.at(-1);
      if (last && last[0] === value) last[1]++;
      else runs.push([value, 1]);
      return value;
    },
    finish() {
      if (replay && (exhausted || index !== runs.length || used))
        throw Error(kind + ' clock consumption diverged');
      return runs;
    },
  };
}
// Local observer only. The synchronous display proof also reads Date.now
// directly to set its deadline. Sample it at the original call sites, with
// identical option keys and unmodified planner, Worker and browser files.
// No clock override is active in planner search, scoring or the UI.
function observeDisplay(clock, call) {
  if (!clock) return call();
  const wall = Date.now;
  try {
    Date.now = clock.now;
    const result = call();
    assert.equal(Date.now, clock.now);
    assert.equal(typeof result?.then, 'undefined');
    return result;
  } finally {
    Date.now = wall;
  }
}
function commitmentResult(advice) {
  const result = clone(advice);
  if (result?.metrics) delete result.metrics.elapsedMs;
  return digest(result);
}
function createSession(input, api = P) {
  if (typeof api.startOpeningSession !== 'function')
    throw Error('Shared opening session API is not available');
  let state = R.createState(clone(input.initial)),
    cursor = 0,
    commitment = null,
    previous = null,
    pendingLHint = null,
    pendingHandoffRecovery = null,
    openingForecast = null,
    planContinuity = null;
  let current = Object.hasOwn(input, 'obligationContext')
    ? importCurrent(input.obligationContext, publicObservation(state))
    : Context.start(publicObservation(state), {
        fresh: input.scenario === 'empty',
      });
  let patternHistory =
      current.status === 'available'
        ? clone(current.state.safety.notches)
        : null,
    actualLocks = 0,
    actualLines = 0;
  const tracking = Tracking.create(),
    effectListeners = new Set();
  let effectFailure = null;
  let opening = api.startOpeningSession(publicObservation(state), {
    emptyMode: input.scenario === 'empty',
  });
  if (
    current.status === 'available' &&
    current.state.account.reset.status === 'active'
  )
    opening = { active: false, clear: null, repair: null, source: null };
  function adoptPlan(advice) {
    const proof = advice?.evidence?.construction;
    planContinuity = proof
      ? PlanContinuity.importState(PlanContinuity.exportState(planContinuity), {
          position: publicObservation(state),
          inventory: current.inventory,
          proof,
        }) ||
        PlanContinuity.start(publicObservation(state), current.inventory, proof)
      : null;
  }
  function resources() {
    return {
      ...Context.resolve(current, { position: publicObservation(state) }),
      instances: {
        active: current.inventory.active,
        hold: current.inventory.hold,
        queue: current.inventory.queue,
      },
      terminal: Boolean(state.topOut || !state.active),
    };
  }
  function installTransition(prior, before, transition, operation, lock) {
    current = transition.context;
    if (current.status === 'available')
      patternHistory = clone(current.state.safety.notches);
    tracking.transition(
      accountingFrame(prior, before),
      accountingFrame(current, publicObservation(state)),
      { operation, effects: transition.effects, lock },
    );
    for (const listener of effectListeners)
      try {
        listener(
          clone({
            operation,
            effects: transition.effects,
            lock,
            lines: actualLines,
          }),
        );
      } catch (error) {
        effectListeners.delete(listener);
        effectFailure ??= String(error?.message ?? error);
      }
  }
  function mark(kind) {
    if (
      current.status !== 'available' ||
      (kind === 'handoff' && current.state.sl.handoff) ||
      (kind === 'begin-reset' &&
        current.state.account.reset.status === 'active')
    )
      return;
    const prior = current,
      before = publicObservation(state),
      transition =
        kind === 'handoff'
          ? Context.handoff(prior, { position: before })
          : Context.beginReset(prior, { position: before, candidate: true });
    installTransition(prior, before, transition, { kind }, actualLocks);
  }
  function replenish() {
    while (state.queue.length < 6) {
      if (cursor >= input.future.length)
        throw Object.assign(Error('Private input exhausted'), {
          code: 'INPUT_EXHAUSTED',
        });
      const type = input.future[cursor++];
      state = {
        ...state,
        queue: [...state.queue, type],
        bag: B.consume(state.bag, type),
      };
      assert.deepEqual(B.validate(state.bag), []);
    }
  }
  return {
    onTrackingEvent: (listener) => tracking.subscribe(listener),
    onObligationEffect(listener) {
      effectListeners.add(listener);
      return () => effectListeners.delete(listener);
    },
    get trackingHealth() {
      return effectFailure
        ? { status: 'failed', reason: effectFailure }
        : tracking.health();
    },
    get publicInventory() {
      return Inventory.exportState(current.inventory);
    },
    get obligationContext() {
      return Context.exportState(current);
    },
    get frame() {
      return accountingFrame(current, publicObservation(state));
    },
    get actualLocks() {
      return actualLocks;
    },
    get resources() {
      return resources();
    },
    get state() {
      return state;
    },
    get cursor() {
      return cursor;
    },
    get opening() {
      return clone(opening);
    },
    request(id, options) {
      const {
        handoffRecovery: ignored,
        pendingLHint: ignoredHint,
        openingForecast: ignoredForecast,
        resourceContext: ignoredLegacy,
        obligationContext: ignoredCurrent,
        resourceInput: ignoredInput,
        planContinuity: ignoredPlan,
        ...settings
      } = options || {};
      return {
        type: 'plan',
        id,
        observation: publicObservation(state),
        previous: previous ? clone(previous) : null,
        commitment: commitment ? clone(commitment) : null,
        options: {
          ...settings,
          ...(planContinuity
            ? { planContinuity: PlanContinuity.exportState(planContinuity) }
            : {}),
          ...(openingForecast
            ? { openingForecast: clone(openingForecast) }
            : {}),
          ...(pendingLHint ? { pendingLHint: clone(pendingLHint) } : {}),
          ...(pendingHandoffRecovery
            ? { handoffRecovery: clone(pendingHandoffRecovery) }
            : {}),
          obligationContext: Context.exportState(current),
          patternHistory: patternHistory ? clone(patternHistory) : null,
          openingPhase: opening.active,
          openingSource: opening.source ? clone(opening.source) : null,
          openingClear: opening.clear ? clone(opening.clear) : null,
          openingRepair: opening.repair ? clone(opening.repair) : null,
        },
      };
    },
    execute(
      advice,
      {
        onCoach = () => {},
        lock = actualLocks + 1,
        commitmentReplay,
        recordDisplay = false,
        displayReplay,
      } = {},
    ) {
      try {
        const proof = validateAdvice(state, advice);
        const requiredDraws = state.queue.length - proof.state.queue.length;
        if (input.future.length - cursor < requiredDraws)
          throw Object.assign(
            Error(
              'Private stream cannot replenish this witness; no actions applied',
            ),
            { code: 'INPUT_EXHAUSTED' },
          );
        pendingHandoffRecovery = null;
        for (const repair of LeftPlan.selectedRepairs(
          publicObservation(state),
          advice,
          { checked: true },
        )) {
          if (current.status !== 'available') break;
          const prior = current,
            before = publicObservation(state),
            transition = Context.acceptLeftRepair(prior, {
              position: before,
              repair,
              checked: true,
            });
          installTransition(
            prior,
            before,
            transition,
            { kind: 'accept-left-repair', repair, checked: true },
            actualLocks,
          );
        }
        adoptPlan(advice);
        if (typeof api.captureOpeningForecast === 'function')
          openingForecast =
            api.captureOpeningForecast(publicObservation(state), advice) ||
            openingForecast;
        const recovery =
          typeof api.captureHandoffRecovery === 'function'
            ? api.captureHandoffRecovery(
                publicObservation(state),
                advice,
                Context.exportState(current),
              )
            : null;
        let recoveryExecution = recovery
          ? Handoff.start(publicObservation(state), current.inventory)
          : null;
        if (advice.evidence?.strategy === 'reset-coach') mark('begin-reset');
        const wasOpening = opening.active;
        opening = api.acceptOpeningResult(opening, advice);
        if (!opening.active) openingForecast = null;
        if (wasOpening && !opening.active) {
          mark('handoff');
          recoveryExecution = Handoff.markHandoff(
            recoveryExecution,
            publicObservation(state),
            current.inventory,
          );
        }
        const coachBeforeLock = CE.phase(opening, resources());
        onCoach(coachBeforeLock, false);
        previous = { ...clone(advice), revision: state.revision };
        pendingLHint = advice.evidence?.pendingLStage
          ? clone(advice.evidence.pendingLStage)
          : null;
        commitment =
          !['risky', 'immediate'].includes(advice.recommendation?.kind) &&
          !advice.evidence?.opening &&
          (advice.evidence?.strategy === 'reset-coach' ||
            api.resourceGoal(advice.continuation || []))
            ? {
                observation: clone(publicObservation(state)),
                advice: clone(advice),
              }
            : null;
        let displayed = advice,
          event = null,
          commitmentCheck = null;
        const actions = [],
          displayClocks = [];
        if (
          displayReplay !== undefined &&
          (!Array.isArray(displayReplay) ||
            displayReplay.length !== advice.witness.length - 1)
        )
          throw Error('Malformed display clock count');
        for (const action of advice.witness) {
          const before = publicObservation(state),
            prior = current,
            next = R.move(state, action);
          if (next === state)
            throw Error('Witness action did not execute: ' + action);
          state = { ...next, revision: state.revision + 1 };
          replenish();
          const after = {
              ...publicObservation(state),
              lastEvent: state.lastEvent,
            },
            transition = Context.applyActual(prior, { before, action, after });
          if (action === 'HD') {
            actualLocks++;
            actualLines += state.lastEvent.lines;
          }
          installTransition(
            prior,
            before,
            transition,
            action === 'HD'
              ? {
                  kind: 'lock',
                  piece: transition.receipt.locked,
                  event: state.lastEvent,
                }
              : { kind: 'observe' },
            action === 'HD' ? actualLocks : actualLocks + 1,
          );
          recoveryExecution = Handoff.advance(
            recoveryExecution,
            before,
            action,
            after,
            transition.receipt,
          );
          planContinuity = PlanContinuity.advance(
            planContinuity,
            before,
            action,
            after,
            transition.receipt,
          );
          if (openingForecast)
            openingForecast =
              typeof api.advanceOpeningForecast === 'function'
                ? api.advanceOpeningForecast(
                    openingForecast,
                    before,
                    publicObservation(state),
                    action,
                  )
                : null;
          if (action === 'HD') {
            event = clone(state.lastEvent);
            previous = null;
            const continuity = Handoff.exportConnected(recoveryExecution);
            pendingHandoffRecovery =
              recovery && continuity
                ? { ...clone(recovery), actualEvent: clone(event), continuity }
                : null;
            recoveryExecution = null;
            opening = api.updateOpeningSession(
              opening,
              before,
              publicObservation(state),
              event,
              transition.effects,
            );
            if (
              transition.effects.some(
                (e) =>
                  e.domain === 'account' &&
                  e.status === 'reset-started' &&
                  e.source === 'observed-left-T',
              )
            )
              pendingHandoffRecovery = null;
            if (!opening.active) openingForecast = null;
            onCoach(CE.phase(opening, resources()), true);
            if (
              commitmentReplay !== undefined &&
              commitmentReplay !== null &&
              (!commitmentReplay ||
                commitmentReplay.version !== 1 ||
                !Array.isArray(commitmentReplay.clock) ||
                typeof commitmentReplay.result !== 'string')
            )
              throw Error('Malformed commitment replay');
            if (commitmentReplay !== undefined)
              assert.equal(
                Boolean(commitment),
                commitmentReplay !== null,
                'Commitment admission diverged',
              );
            const clock = commitment
              ? proofClock(commitmentReplay?.clock, 'Commitment')
              : null;
            const suffix = commitment
              ? api.continueCommitment(
                  commitment.observation,
                  publicObservation(state),
                  commitment.advice,
                  event,
                  {
                    patternHistory,
                    obligationContext: Context.exportState(current),
                    planContinuity: PlanContinuity.exportState(planContinuity),
                    now: clock.now,
                  },
                )
              : null;
            commitmentCheck = clock
              ? {
                  version: 1,
                  clock: clock.finish(),
                  result: commitmentResult(suffix),
                }
              : null;
            if (commitmentReplay !== undefined)
              assert.deepEqual(
                commitmentCheck,
                commitmentReplay,
                'Commitment proof result diverged',
              );
            commitment = suffix
              ? {
                  observation: clone(publicObservation(state)),
                  advice: clone(suffix),
                }
              : null;
            adoptPlan(suffix);
            displayed = null;
          } else {
            // One entry per pre-lock action. A skipped call is null. An
            // executed proof that never reads the clock has an empty tape.
            const tape = displayReplay?.[actions.length];
            if (
              displayReplay !== undefined &&
              (displayed ? !Array.isArray(tape) : tape !== null)
            )
              throw Error('Display clock admission diverged');
            const clock =
              displayed && (recordDisplay || displayReplay !== undefined)
                ? proofClock(tape, 'Display')
                : null;
            const advanced = displayed
              ? observeDisplay(clock, () =>
                  api.advance(publicObservation(state), displayed, action, {
                    patternHistory,
                    openingPhase: opening.active,
                    openingSource: opening.source,
                    obligationContext: Context.exportState(current),
                    planContinuity: PlanContinuity.exportState(planContinuity),
                  }),
                )
              : null;
            if (recordDisplay || displayReplay !== undefined)
              displayClocks.push(clock ? clock.finish() : null);
            if (advanced) {
              displayed = advanced;
              previous = advanced;
            } else displayed = null;
          }
          actions.push({
            action,
            draws: cursor,
            adviceAdvanced: action === 'HD' ? null : Boolean(displayed),
            observationHash: digest(publicObservation(state)),
          });
        }
        assert.deepEqual(event, clone(proof.events[0]));
        assert.deepEqual(state.board, proof.state.board);
        assert.deepEqual(R.validate(state), []);
        return {
          event,
          actions,
          coachBeforeLock,
          commitmentCheck,
          ...(recordDisplay && { displayClocks }),
        };
      } catch (error) {
        pendingHandoffRecovery = null;
        openingForecast = null;
        planContinuity = null;
        throw error;
      }
    },
  };
}
// Evaluator-only cap; never added to a public planner request.
function validatePhaseCap(input) {
  if (input.phaseCap === undefined) return;
  const c = input.phaseCap;
  if (
    !c ||
    Object.keys(c).sort().join(',') !== 'openingLocks,postHandoffLocks' ||
    input.scenario !== 'empty' ||
    !Number.isSafeInteger(c.openingLocks) ||
    c.openingLocks < 1 ||
    !Number.isSafeInteger(c.postHandoffLocks) ||
    c.postHandoffLocks < 1 ||
    input.locks !== c.openingLocks + c.postHandoffLocks
  )
    throw Error('Invalid phase cap');
}
function phaseCapStatus(input, locks, transitions) {
  if (!input.phaseCap) return null;
  const handoff = transitions.find((t) => t.coach !== 'opening');
  const handoffAfterLock = handoff?.afterLock ?? null;
  const reason = handoff
    ? locks >= handoffAfterLock + input.phaseCap.postHandoffLocks
      ? 'post-handoff-lock-cap'
      : null
    : locks >= input.phaseCap.openingLocks
      ? 'opening-lock-cap'
      : null;
  return { reason, handoffAfterLock, ...input.phaseCap };
}
function runEpisode(
  input,
  {
    config = CONFIG,
    planner = workerPlanner({ disableSearchTimeout: config.timeMs === null }),
    onRecord = () => {},
    api = P,
  } = {},
) {
  validatePhaseCap(input);
  const session = createSession(input, api),
    started = performance.now();
  const summary = {
    schemaVersion: 1,
    scenario: input.scenario,
    seed: input.seed,
    inputHash: input.inputHash,
    cap: input.locks,
    config,
    stop: 'lock-cap',
    censored: true,
    locks: 0,
    lines: 0,
    tsds: 0,
    quads: 0,
    invalidRecommendations: 0,
    budgetHits: 0,
    firstTsdAt: null,
    firstQuadAt: null,
    rebuildAfterTsdEvents: 0,
    holds: 0,
    nodes: 0,
    peakHeight: boardMetrics(session.state).height,
    profile: [],
    latencies: [],
  };
  summary.outcomes = Outcomes.create();
  if (input.phaseCap) summary.phaseCap = clone(input.phaseCap);
  summary.reset = {
    starts: [],
    completions: [],
    firstCompletion: null,
    postFirstLines: null,
    postFirstLocks: null,
    intervals: [],
  };
  session.onObligationEffect(({ effects, lock, lines }) => {
    for (const effect of effects) {
      if (effect.domain !== 'account') continue;
      if (effect.status === 'reset-started')
        summary.reset.starts.push({
          at: effect.source === 'observed-left-T' ? lock - 1 : lock,
          firstLock: effect.source === 'observed-left-T' ? lock : lock + 1,
          linesBefore: lines,
        });
      if (effect.status === 'reset-completed') {
        const completion = {
          completedAt: lock,
          lines,
          remainingZ: session.resources.extraZ.remaining,
        };
        summary.reset.completions.push(completion);
        if (summary.reset.firstCompletion === null)
          summary.reset.firstCompletion = completion;
        else {
          const prior = summary.reset.completions.at(-2);
          summary.reset.intervals.push({
            from: prior.completedAt,
            to: lock,
            locks: lock - prior.completedAt,
            lines: lines - prior.lines,
          });
        }
      }
    }
  });
  const coaches = CE.create(CE.phase(session.opening, session.resources), {
    imported: input.scenario !== 'empty',
  });
  const tracking = TrackingMetrics.create(),
    trackingEvents = [];
  session.onTrackingEvent((event) => {
    tracking.record(event);
    trackingEvents.push(event);
  });
  const record = (value) =>
    onRecord({
      ...value,
      ...coaches.snapshot(),
      ...(trackingEvents.length
        ? { trackingEvents: trackingEvents.splice(0) }
        : {}),
    });
  record({
    kind: 'tracking-start',
    schemaVersion: 1,
    commitmentReplay: 'clock-tape-v1',
    displayReplay: 'clock-tape-v1',
    leftLookupSchemaVersion: 1,
  });
  const leftShapes = LS.create(session.state.board),
    leftLookupCounts = LS.lookup.create();
  let notches = S.notchPattern(session.state.board),
    cavityDebt = [],
    centerDebt = [],
    awaitingRebuild = false;
  const stop = (kind, detail) => {
    summary.stop = kind;
    summary.censored = false;
    summary.detail = detail;
  };
  for (let lock = 0; lock < input.locks; lock++) {
    if (session.state.topOut) {
      stop('top-out');
      break;
    }
    if (!session.state.active) {
      stop('input-exhausted');
      break;
    }
    const request = session.request(lock + 1, config),
      before = publicObservation(session.state),
      preAssessment = P.assess(before.board);
    const leftLookup = LS.lookup.classify(before.board);
    LS.lookup.add(leftLookupCounts, leftLookup);
    let advice, elapsedMs;
    try {
      const t = performance.now();
      advice = planner(request);
      elapsedMs = performance.now() - t;
    } catch (error) {
      stop(
        error.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT'
          ? 'planner-timeout'
          : 'planner-error',
        error.message,
      );
      record({
        kind: 'stop',
        lock,
        request,
        leftLookup,
        error: summary.detail,
      });
      break;
    }
    summary.latencies.push(elapsedMs);
    const decisionOutcome = Outcomes.add(
      summary.outcomes,
      Outcomes.decision(advice, config),
    );
    // The final dispatcher result owns the request even when it abstains.
    // Ordinary probes and projected Reset assessments do not enter a coach.
    if (advice?.evidence?.strategy === 'reset-coach')
      coaches.enter('reset', summary.locks, 'reset-dispatch');
    if (!advice?.target) {
      stop('abstention', {
        status: advice?.status || 'missing-result',
        reason: advice?.reason,
      });
      record({
        kind: 'stop',
        lock,
        request,
        leftLookup,
        decisionOutcome,
        advice,
        elapsedMs,
      });
      break;
    }
    try {
      validateAdvice(session.state, advice);
    } catch (error) {
      summary.invalidRecommendations++;
      stop('invalid-recommendation', error.message);
      record({
        kind: 'stop',
        lock,
        request,
        leftLookup,
        decisionOutcome,
        advice,
        error: error.message,
      });
      break;
    }
    let actual;
    try {
      actual = session.execute(advice, {
        recordDisplay: true,
        lock: summary.locks + 1,
        onCoach: (coach, locked) =>
          coaches.enter(
            coach,
            summary.locks + Number(locked),
            locked ? 'actual-lock' : 'accepted-handoff',
          ),
      });
    } catch (error) {
      stop(
        error.code === 'INPUT_EXHAUSTED'
          ? 'input-exhausted'
          : 'execution-error',
        error.message,
      );
      record({
        kind: 'stop',
        lock,
        request,
        leftLookup,
        decisionOutcome,
        advice,
        error: error.message,
      });
      break;
    }
    summary.locks++;
    coaches.enter(
      CE.phase(session.opening, session.resources),
      summary.locks,
      'actual-lock',
    );
    const after = publicObservation(session.state),
      metrics = boardMetrics(after),
      assessment = P.assess(after.board),
      event = actual.event;
    metrics.leftShape = LS.classify(after.board);
    LS.add(leftShapes, metrics.leftShape);
    const check = S.advanceNotches(
        before.board,
        { state: session.state, event },
        notches,
      ),
      fresh = S.notchPattern(after.board);
    cavityDebt = P.cavityRepairDebt(
      preAssessment,
      assessment,
      event,
      cavityDebt,
    );
    centerDebt = P.centerReservationStep(
      before,
      { state: session.state, event },
      centerDebt,
      notches,
    ).debt;
    const flags = [];
    if (!S.canonicalClear(event)) flags.push('noncanonical-clear');
    // Opening has no inherited maintenance cycle. Do not call recognition changes blocked notches.
    if (!request.options.openingPhase && !check.valid)
      flags.push('notch-transition');
    if (cavityDebt.length) flags.push('unrepaired-cavity-debt');
    summary.lines += event.lines;
    summary.tsds += Number(event.lines === 2 && event.spin === 'full');
    summary.quads += Number(event.lines === 4);
    if (event.lines === 2 && event.spin === 'full') {
      if (summary.firstTsdAt === null) summary.firstTsdAt = summary.locks;
      awaitingRebuild = true;
    }
    if (event.lines === 4 && summary.firstQuadAt === null)
      summary.firstQuadAt = summary.locks;
    if (awaitingRebuild && event.lines === 0 && metrics.regionalSupport) {
      summary.rebuildAfterTsdEvents++;
      awaitingRebuild = false;
    }
    summary.holds += advice.witness.filter((a) => a === 'HOLD').length;
    summary.nodes += advice.metrics?.nodes || 0;
    summary.budgetHits += Number(Boolean(advice.evidence?.budgetExhausted));
    summary.peakHeight = Math.max(summary.peakHeight, metrics.height);
    const profile = {
      lock: summary.locks,
      lines: summary.lines,
      tsds: summary.tsds,
      quads: summary.quads,
      ...metrics,
      centerDebt: centerDebt.length,
      cavityDebt: cavityDebt.length,
    };
    summary.profile.push(profile);
    record({
      kind: 'lock',
      lock: summary.locks,
      request,
      leftLookup,
      decisionOutcome,
      advice,
      elapsedMs,
      event,
      actions: actual.actions,
      displayClocks: actual.displayClocks,
      commitmentCheck: actual.commitmentCheck,
      after,
      opening: session.opening,
      draws: session.cursor,
      metrics: profile,
      flags,
      phaseDiagnostic: {
        fresh,
        inherited: check.pattern,
        rawMismatch:
          fresh.anchorRow !== check.pattern.anchorRow ||
          fresh.status !== check.pattern.status,
      },
    });
    notches = check.pattern;
    if (session.state.topOut) {
      stop('top-out');
      break;
    }
    if (
      flags.some((f) => f === 'noncanonical-clear' || f === 'notch-transition')
    ) {
      stop('policy-violation', flags);
      break;
    }
    const boundary = phaseCapStatus(
      input,
      summary.locks,
      coaches.snapshot().coachTransitions,
    );
    if (boundary?.reason) {
      summary.stop = 'phase-cap';
      summary.censored = true;
      summary.detail = boundary;
      record({ kind: 'stop', lock: summary.locks, detail: boundary });
      break;
    }
  }
  if (summary.reset.firstCompletion) {
    summary.reset.postFirstLines =
      summary.lines - summary.reset.firstCompletion.lines;
    summary.reset.postFirstLocks =
      summary.locks - summary.reset.firstCompletion.completedAt;
  }
  summary.reset.finalStatus = session.resources.reset?.status ?? 'unknown';
  summary.reset.finalProgress = session.resources.reset?.progress ?? null;
  Object.assign(summary, coaches.snapshot());
  const interrupted = summary.stop === 'execution-error',
    resourceLock = session.actualLocks;
  summary.tracking =
    session.trackingHealth.status === 'failed'
      ? TrackingMetrics.unavailable(
          'Tracking event delivery failed; recorded totals may be incomplete.',
        )
      : tracking.snapshot({
          scope: interrupted ? 'retained-prefix' : 'entire-run',
          throughLock: resourceLock,
        });
  summary.finalObligations = Tracking.status(session.frame, {
    scope:
      session.frame.status === 'unavailable'
        ? 'unavailable'
        : interrupted
          ? 'partial'
          : 'current',
    throughLock: resourceLock,
    coverage: {
      status: session.frame.view.availability,
      origin: input.obligationContext
        ? 'imported-current'
        : input.scenario === 'empty'
          ? 'fresh'
          : 'unknown-prior',
      throughLock: resourceLock,
    },
    terminal: {
      stop: summary.stop,
      censored: summary.censored,
      cap: input.locks,
      topOut: Boolean(session.state.topOut),
      inputExhausted: !session.state.active,
    },
    ...(interrupted
      ? {
          reason:
            'Execution interrupted; current accounting includes its last accepted action, which may exceed the completed runner lock count.',
        }
      : {}),
  });
  summary.leftShapes = LS.finish(leftShapes);
  summary.leftLookup = LS.lookup.finish(leftLookupCounts);
  summary.elapsedMs = performance.now() - started;
  summary.final = boardMetrics(session.state);
  summary.finalObservation = publicObservation(session.state);
  const times = summary.latencies.slice().sort((a, b) => a - b);
  summary.timing = {
    plans: times.length,
    medianMs: times.length ? times[Math.floor(times.length / 2)] : null,
    p95Ms: times.length ? times[Math.ceil(times.length * 0.95) - 1] : null,
    maxMs: times.at(-1) ?? null,
  };
  delete summary.latencies;
  record({ kind: 'summary', summary });
  return summary;
}
// A retained suffix is re-certified during replay, so its elapsed duration is
// regenerated. Exclude only that measurement, never goals, witnesses or supply.
function replayRequest(request) {
  const value = clone(request);
  if (value.commitment?.advice?.metrics)
    delete value.commitment.advice.metrics.elapsedMs;
  return value;
}
function replayRecords(input, records, api = P) {
  const session = createSession(input, api);
  let locks = 0,
    clockTape = false,
    displayTape = false,
    headerSeen = false;
  const adviceAdvanceMismatches = [];
  // Per-input display retention has a real wall-clock budget. It does not
  // change the recorded uninterrupted witness or the rules state. Keep every
  // action/draw/public-state check strict, but report this timing diagnostic.
  const replayActions = (actions) =>
    actions.map(({ adviceAdvanced, ...action }) => {
      assert.equal(
        action.action === 'HD'
          ? adviceAdvanced === null
          : typeof adviceAdvanced === 'boolean',
        true,
        'Malformed advice advancement diagnostic',
      );
      return action;
    });
  for (const record of records) {
    if (record.kind === 'tracking-start') {
      assert.equal(locks, 0, 'Late replay header');
      assert.equal(headerSeen, false, 'Repeated replay header');
      headerSeen = true;
      if (Object.hasOwn(record, 'displayReplay')) {
        assert.equal(record.displayReplay, 'clock-tape-v1');
        displayTape = true;
      }
      if (record.commitmentReplay !== undefined) {
        assert.equal(record.commitmentReplay, 'clock-tape-v1');
        clockTape = true;
      }
      continue;
    }
    if (record.kind !== 'lock') continue;
    assert.equal(
      Object.hasOwn(record, 'displayClocks'),
      displayTape,
      'Display clock header and record disagree',
    );
    if (displayTape)
      assert(
        Array.isArray(record.displayClocks),
        'Missing display clock record',
      );
    if (clockTape)
      assert.equal(
        Object.hasOwn(record, 'commitmentCheck') &&
          record.commitmentCheck !== undefined,
        true,
        'Missing commitment clock record',
      );
    assert.deepEqual(
      replayRequest(session.request(record.lock, record.request.options)),
      replayRequest(record.request),
      'Public decision state diverged before lock ' + record.lock,
    );
    const actual = session.execute(record.advice, {
      ...(clockTape && { commitmentReplay: record.commitmentCheck }),
      ...(displayTape && { displayReplay: record.displayClocks }),
    });
    assert.deepEqual(actual.event, record.event);
    assert.deepEqual(
      replayActions(actual.actions),
      replayActions(record.actions),
    );
    actual.actions.forEach((action, index) => {
      if (action.adviceAdvanced !== record.actions[index].adviceAdvanced)
        adviceAdvanceMismatches.push({
          lock: record.lock,
          index,
          action: action.action,
          recorded: record.actions[index].adviceAdvanced,
          replayed: action.adviceAdvanced,
        });
    });
    assert.deepEqual(publicObservation(session.state), record.after);
    locks++;
  }
  if (displayTape)
    assert.deepEqual(adviceAdvanceMismatches, [], 'Display retention diverged');
  return {
    mode: 'recorded-action-replay',
    locks,
    verified: true,
    commitmentReplay: clockTape ? 'clock-tape-v1' : 'legacy-live-clock',
    displayReplay: displayTape ? 'clock-tape-v1' : 'legacy-live-clock',
    finalObservation: publicObservation(session.state),
    ignoredVolatileRequestFields: ['commitment.advice.metrics.elapsedMs'],
    ignoredVolatileActionFields: displayTape ? [] : ['adviceAdvanced'],
    adviceAdvanceMismatches,
    note: 'No planner search rerun; exact actions/events/draws/public state and non-timing request data are checked. Recorded display clocks require exact retention flags and clock consumption; only legacy traces report wall-clock retention drift. Regenerated commitment duration is excluded. This verifies rapid uninterrupted recorded witnesses, not slower interactive replanning.',
  };
}
// Trust one current checkpoint and verify only its finite retained action tail.
// Recovery never reconstructs the run's past; obsolete requests are rejected.
function recoverTrackingStatus(record) {
  if (
    record?.kind !== 'lock' ||
    !Number.isSafeInteger(record.lock) ||
    record.lock < 1 ||
    record.request?.id !== record.lock
  )
    throw Error('Invalid retained lock boundary');
  const options = record.request.options || {};
  let state = R.createState(record.request.observation),
    current;
  if (Object.hasOwn(options, 'resourceContext'))
    throw Error('Legacy resource recovery is unsupported.');
  if (Object.hasOwn(options, 'obligationContext'))
    current = importCurrent(options.obligationContext, state);
  else throw Error('No retained current obligation checkpoint');
  for (const repair of LeftPlan.selectedRepairs(state, record.advice, {
    checked: true,
  }))
    if (current.status === 'available')
      current = Context.acceptLeftRepair(current, {
        position: state,
        repair,
        checked: true,
      }).context;
  if (
    record.advice?.evidence?.strategy === 'reset-coach' &&
    current.status === 'available'
  )
    current = Context.beginReset(current, {
      position: state,
      candidate: true,
    }).context;
  if (options.openingPhase) {
    const accepted = P.acceptOpeningResult(
      { active: true, source: options.openingSource ?? null },
      record.advice,
    );
    if (!accepted.active && current.status === 'available')
      current = Context.handoff(current, { position: state }).context;
  }
  if (
    !Array.isArray(record.actions) ||
    !sameActions(
      record.actions.map((a) => a.action),
      record.advice?.witness,
    )
  )
    throw Error('Recorded actions differ from advice');
  const proof = validateAdvice(state, record.advice);
  const needed = 6 - proof.state.queue.length,
    revealed = needed ? record.after?.queue?.slice(-needed) || [] : [];
  if (needed < 0 || needed > 2 || revealed.length !== needed)
    throw Error('Invalid retained reveal suffix');
  let cursor = 0;
  for (const action of record.actions) {
    const before = publicObservation(state),
      next = R.move(state, action.action);
    if (next === state) throw Error('Retained action did not execute');
    state = { ...next, revision: state.revision + 1 };
    while (state.queue.length < 6) {
      const type = revealed[cursor++];
      if (!type) throw Error('Missing retained reveal');
      state = {
        ...state,
        queue: [...state.queue, type],
        bag: B.consume(state.bag, type),
      };
    }
    if (digest(publicObservation(state)) !== action.observationHash)
      throw Error('Retained action hash mismatch');
    current = Context.applyActual(current, {
      before,
      action: action.action,
      after: { ...publicObservation(state), lastEvent: state.lastEvent },
    }).context;
  }
  assert.deepEqual(publicObservation(state), record.after);
  assert.deepEqual(state.lastEvent, record.event);
  if (cursor !== needed) throw Error('Retained lock could not be checked');
  return Tracking.status(accountingFrame(current, publicObservation(state)), {
    scope: current.status === 'unavailable' ? 'unavailable' : 'partial',
    throughLock: record.lock,
    coverage: {
      status:
        current.status === 'available'
          ? current.state.availability
          : 'unavailable',
      origin: 'retained-current-checkpoint',
      throughLock: record.lock,
    },
    terminal: { status: 'unobserved' },
    reason: 'Last checked retained lock; later transitions may be unobserved.',
  });
}
function sameActions(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
module.exports = {
  recoverTrackingStatus,
  validatePhaseCap,
  phaseCapStatus,
  publicObservation,
  CONFIG,
  PRESETS,
  RNG_VERSION,
  SOURCE_FILES,
  clone,
  digest,
  random,
  sourceHashes,
  makeInput,
  workerPlanner,
  validateAdvice,
  boardMetrics,
  createSession,
  runEpisode,
  replayRecords,
};
