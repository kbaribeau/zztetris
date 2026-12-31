'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../st-planner');
const R = require('../st-rules');
const M = require('../st-mirror');
const S = require('../st-structure');
const C = require('../st-obligation-context');
const fixture = require('./fixtures/st-crossing-s.json');

function options(obligationContext, extra = {}) {
  return {
    obligationContext,
    patternHistory: obligationContext.state.safety.notches,
    openingPhase: false,
    now: () => 0,
    maxNodes: 600,
    width: 8,
    depth: null,
    ...extra,
  };
}

// ZZ-116, normal fixed 20 on 2026-12-31. Count chosen crossing I locks
// over the hanging S. Published 0 of 6,180. After the fix 0 of 6,180.
// Both runs crossed with I at seed 1630328898, lock 17, without the S pocket.
// Keep Kevin's actual pre-I decision here to exercise the repair directly.
for (const mirrored of [false, true])
  test(
    'ZZ-116: checked crossing I, held J payment and full double' +
      (mirrored ? ' (mirror)' : ''),
    () => {
      R.withCoordinates(mirrored, () => {
        let state = R.createState(fixture.observation);
        let current = C.importState(fixture.obligationContext, {
          position: state,
        });
        const uncertainty = structuredClone(current.state.sl.uncertainty);
        for (const [index, type] of [...'IJT'].entries()) {
          const advice = P.decide(state, options(C.exportState(current)));
          assert.equal(advice.target?.type, type, advice.reason);
          assert.equal(advice.recommendation.kind, 'immediate');
          assert.equal(advice.metrics.certifiedHorizon, 0);
          assert.equal(advice.metrics.legalHorizon, 1);
          assert.ok(advice.metrics.nodes <= 600);
          assert.equal(advice.continuation.length, 1);
          if (mirrored) assert.ok(M.verified(state, advice));
          if (index < 2) {
            assert.equal(
              advice.evidence.immediatePlacement.kind,
              'crossing-S-repair',
            );
            assert.match(advice.reason, /unresolved/i);
            const proof = advice.evidence.crossingRepair;
            assert.equal(
              proof.map((p) => p.event.type).join(''),
              'IJT'.slice(index),
            );
            const replay = R.replay(
              state,
              proof.flatMap((p) => p.witness),
            );
            assert.ok(replay.valid);
            assert.deepEqual(
              replay.events,
              proof.map((p) => p.event),
            );
            assert.deepEqual(
              replay.events.map((e) => e.lines),
              [0, 0, 2].slice(index),
            );
            assert.equal(replay.events.at(-1).spin, 'full');
            if (!index) {
              assert.deepEqual(proof[0].event.cells, [
                [3, 33],
                [4, 33],
                [5, 33],
                [6, 33],
              ]);
              assert.deepEqual(proof[1].event.cells, [
                [2, 32],
                [3, 32],
                [2, 33],
                [2, 34],
              ]);
              assert.equal(proof[1].witness[0], 'HOLD');
            }
          }
          let retained = advice;
          for (const action of advice.witness) {
            const before = state;
            state = R.move(before, action);
            current = C.applyActual(current, {
              before,
              action,
              after: state,
            }).context;
            if (action !== 'HD' && type === 'J') {
              retained = P.advance(
                state,
                retained,
                action,
                options(C.exportState(current)),
              );
              assert.deepEqual(retained?.target, advice.target);
            }
          }
          assert.deepEqual(state.lastEvent, advice.continuation[0].event);
          assert.equal(state.topOut, false);
          assert.equal(current.state.safety.notches.status, 'established');
          assert.deepEqual(current.state.safety.coveredCells, []);
          assert.deepEqual(current.state.center, { pending: [], debt: [] });
          assert.deepEqual(current.state.sl.uncertainty, uncertainty);
        }
      });
    },
  );

test('ZZ-116: no bridge proof on missing payment, blocked exit, cleanup demand or exhausted budget', () => {
  const { observation, obligationContext } = fixture;
  function check(state, extra = {}) {
    assert.deepEqual(R.validate(state), []);
    const result = P.decide(state, options(obligationContext, extra));
    assert.ok(!result.evidence?.crossingRepair);
    assert.ok(result.metrics.nodes <= (extra.maxNodes ?? 600));
  }
  check(observation, { allowHold: false });
  check(observation, { maxNodes: 1 });
  function block(cells) {
    const state = structuredClone(observation);
    for (const [x, y] of cells) {
      const row = state.board[y];
      state.board[y] = row.slice(0, x) + 'X' + row.slice(x + 1);
    }
    return state;
  }
  check(block([[2, 32]]));
  check(block([[7, 30]]));
  const cleanup = block([
    [9, 37],
    [9, 38],
    [9, 39],
  ]);
  assert.deepEqual(S.geometry(cleanup.board).right.cycle.cleanupColumns, [7]);
  check(cleanup);
});
