'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const R = require('../st-rules'),
  O = require('../st-opening'),
  P = require('../st-planner'),
  C = require('../st-obligation-context');
const player = require('./support/current-player.cjs');
const fixture = require('./fixtures/opening-repair-before-final-admission.json');

function request({ staleRepair = false } = {}) {
  const origin = P.observe(fixture.repairOrigin);
  let state = origin;
  const path = fixture.witnesses.map((witness) => {
    const replay = R.replay(state, witness);
    assert.ok(replay.valid);
    assert.equal(replay.events.length, 1);
    state = replay.state;
    const event = replay.events[0],
      holdCount = witness.filter((a) => a === 'HOLD').length;
    return {
      board: state.board,
      target: event.target,
      witness,
      event,
      hold: holdCount > 0,
      holdCount,
    };
  });
  const repair = R.withCoachNoClear(() => O.repairCertificate(origin, path));
  assert.ok(repair);
  repair.consumed = 1;
  if (staleRepair) repair.origin.hold = 'O';
  return {
    type: 'plan',
    id: 23,
    observation: fixture.position,
    options: {
      openingPhase: true,
      obligationContext: fixture.obligationContext,
      patternHistory: fixture.patternHistory,
      openingRepair: repair,
      maxNodes: 45000,
      width: 8,
      timeMs: 1500,
      usageTelemetry: true,
    },
  };
}

function worker({ interruptReplacement = true, staleRepair = false } = {}) {
  const messages = [],
    interrupted = [],
    root = path.resolve(__dirname, '..'),
    realm = vm.createContext({
      Date: class extends Date {
        static now() {
          return 0;
        }
      },
      performance,
      request: request({ staleRepair }),
      interruptReplacement,
      interrupted,
      self: {
        postMessage(message) {
          messages.push(JSON.parse(JSON.stringify(message)));
        },
      },
    });
  const load = (file) =>
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), realm, {
      filename: file,
    });
  realm.importScripts = (...files) => {
    for (const file of files) {
      load(file);
      if (file === 'st-resource-provider.js' && interruptReplacement)
        // Interrupt only the real final admission of a multi-lock Z-spending
        // alternative. Search and pre-admission keep the real guards and budget.
        // Use the existing node-bound check, not elapsed time or a fake invalid cue.
        vm.runInContext(
          `{
            const real = STResourceProvider;
            globalThis.STResourceProvider = {
              ...real,
              checkOpeningZPrefix(value, steps, bounds) {
                if (value.kind === 'current' && steps.length > 1 &&
                    steps.some(step => step.event.type === 'Z' &&
                      step.event.cells.every(([x]) => x < 7))) {
                  const result = real.checkOpeningZPrefix(value, steps, {
                    ...bounds, maxNodes: 0,
                  });
                  interrupted.push(result.reason);
                  return result;
                }
                return real.checkOpeningZPrefix(value, steps, bounds);
              },
            };
          }`,
          realm,
        );
    }
  };
  load('st-worker.js');
  vm.runInContext('self.onmessage({data:request})', realm);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].type, 'result', JSON.stringify(messages[0]));
  return { result: messages[0].result, interrupted };
}

test('Opening repair: an admitted Center L survives the later route exhausting final Z proof work', () => {
  const old = JSON.stringify(fixture);
  const { result, interrupted } = worker();
  assert.deepEqual(interrupted, ['opening-Z-check-budget']);
  assert.equal(result.phase, 'opening');
  assert.equal(result.status, 'recommended-with-verified-prefix');
  assert.deepEqual(result.target, { type: 'L', x: 4, y: 26, rotation: 2 });
  assert.equal(result.hold, true);
  assert.equal(result.metrics.openingRepairFallback.selected, true);
  assert.ok(result.metrics.nodes <= 45000);
  assert.equal(result.metrics.certifiedHorizon, 1);
  assert.equal(result.metrics.repairRetained, true);
  assert.equal(result.metrics.usage.selected.path, 'retained-repair');
  assert.equal(result.metrics.usage.families.handoff.selected, 0);
  assert.equal(result.metrics.usage.families.retainedRepair.selected, 1);
  assert.equal(result.evidence.opening.handoffCandidate, null);
  assert.equal(result.evidence.searchIncomplete, true);
  const a = player(fixture.position, { snapshot: fixture.obligationContext });
  a.lock(result.witness);
  assert.deepEqual(a.position.lastEvent, result.continuation[0].event);
  assert.equal(a.context.status, 'available');
  assert.deepEqual(a.state.center.pending, []);
  assert.equal(a.state.account.z.uncredited, 'none');
  assert.equal(a.state.sl.handoff, false);
  assert.equal(JSON.stringify(fixture), old);
});

test('Opening repair: completed stronger admission still wins; an unbound saved repair cannot become fallback', () => {
  const completed = worker({ interruptReplacement: false }).result;
  assert.ok(completed.target, completed.reason);
  assert.ok(completed.evidence.opening.handoffCandidate);
  assert.equal(completed.metrics.openingRepairFallback, undefined);

  const { result, interrupted } = worker({ staleRepair: true });
  assert.deepEqual(interrupted, ['opening-Z-check-budget']);
  assert.equal(result.target, null);
  assert.equal(result.status, 'budget-exhausted');
  assert.equal(result.metrics.openingRepairFallback, undefined);
});
