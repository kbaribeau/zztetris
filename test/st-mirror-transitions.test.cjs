'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const M = require('../st-mirror');
const P = require('../st-planner');
const Reset = require('../st-reset-coach');
const Session = require('../st-session');
const Practice = require('../st-practice');
const { withPage } = require('./support/page.cjs');

test('Mirrored Opening hands off only after a real full double and a playable maintenance proof', () => {
  const f = require('./support/st-opening-handoff.json');
  const physical = M.position(f.before);
  assert.equal(M.play(f.before, 'SD'), f.before);
  const after = R.move(physical, 'HD');
  assert.deepEqual(M.position(M.play(f.before, 'HD')), after);
  assert.equal(after.lastEvent.spin, 'full');
  assert.equal(after.lastEvent.lines, 2);
  assert.deepEqual(after.lastEvent, M.event(f.event));
  assert.deepEqual(after.active, R.spawn(after.active.type));
  after.queue.push(M.piece(f.after.queue.at(-1)));
  const visible = M.position(after);
  assert.deepEqual(visible.board, f.after.board);
  const opening = { active: true, clear: null };
  R.withCoordinates(true, () => {
    const clear = P.updateOpeningSession(
      opening,
      f.before,
      visible,
      visible.lastEvent,
    );
    assert.ok(clear.active && clear.clear);
    const advice = P.plan(visible, {
      openingPhase: true,
      openingClear: clear.clear,
      maxNodes: 20000,
      openingDepth: 3,
      openingWidth: 4,
      now: () => 0,
    });
    assert.equal(advice.phase, 'maintenance');
    assert.ok(M.verified(visible, advice));
    const display = M.advice(advice);
    const played = R.withCoordinates(false, () =>
      R.replay(after, display.witness),
    );
    assert.ok(played.valid);
    assert.deepEqual(display.target, played.events[0].target);
    assert.deepEqual(display.continuation[0].event, played.events[0]);
    assert.equal(P.acceptOpeningResult(clear, advice).active, false);
  });
  const noTurn = {
    ...physical,
    active: { ...physical.active, lastRotation: null },
  };
  const unearned = R.move(noTurn, 'HD');
  assert.equal(unearned.lastEvent.spin, 'none');
  assert.equal(unearned.lastEvent.lines, 2);
  unearned.queue.push(M.piece(f.after.queue.at(-1)));
  assert.deepEqual(unearned.board, after.board);
  assert.deepEqual(unearned.queue, after.queue);
  assert.deepEqual(unearned.active, after.active);
  assert.equal(
    R.withCoordinates(true, () =>
      P.updateOpeningSession(
        opening,
        M.position(noTurn),
        M.position(unearned),
        M.event(unearned.lastEvent),
      ),
    ).clear,
    null,
  );
});

test('The Reset coach proves the mirrored first T in the physical right region without spending it', () => {
  const f = require('./support/st-reset-live-cycle.json');
  const s = R.createState(f.initial);
  const context = structuredClone(f.obligationContext);
  const plan = R.withCoordinates(true, () =>
    Reset.plan(s, { obligationContext: context, now: () => 0 }),
  );
  assert.equal(plan.evidence.strategy, 'reset-coach');
  assert.ok(M.verified(s, plan));
  const physical = M.advice(plan);
  const played = R.replay(M.position(s), physical.witness);
  assert.ok(played.valid);
  assert.equal(physical.witness[0], 'HOLD');
  assert.equal(played.events[0].type, 'T');
  assert.equal(played.events[0].lines, 0);
  assert.ok(played.events[0].cells.every(([x]) => x >= 6));
  assert.deepEqual(played.events[0], physical.continuation[0].event);
  assert.deepEqual(context, f.obligationContext);
});

test('Mirrored Reset credits two distinct physical right Ts, retains the obligation through a quad and restores it on Undo', () =>
  withPage('st-lab.html', { storage: { stGuideVisible: 'false' } }, (g) => {
    const f = require('./support/st-reset-live-cycle.json');
    const lab = g.window.stLab;
    const state = R.createState(f.initial);
    const checkpoint = Session.create(state, {
      mirrored: true,
      obligationContext: f.obligationContext,
    });
    const draws = f.steps.flatMap((s) => s.actions.flatMap((a) => a.revealed));
    g.dropStJSON(JSON.stringify(Practice.create(checkpoint, draws)));
    assert.match(g.element('#st-import-status').textContent, /imported/i);
    assert.ok(lab.mirrored);
    const phase = () => g.element('#st-phase').dataset.phase;
    const inventory = M.inventory(f.obligationContext.inventory);
    assert.deepEqual(
      JSON.parse(JSON.stringify(lab.publicInventory)),
      inventory,
    );
    const firstId = inventory.hold.id;
    assert.equal(phase(), 'maintenance');
    for (const [index, step] of f.steps.entries()) {
      // Recompute the route from this physical spawn.
      const before = g.snapshot();
      const expected = M.event(step.event);
      const hold = step.actions.some((a) => a.action === 'HOLD');
      const { placements } = R.targetedPlacements(before, [expected.target]);
      const choice = placements.find(
        (p) =>
          p.event.spin === expected.spin && p.witness.includes('HOLD') === hold,
      );
      assert.ok(choice, 'physical lock ' + (index + 1));
      assert.deepEqual(choice.event, expected);
      if (index === f.steps.length - 1) {
        assert.equal(lab.publicInventory.active.type, 'T');
        assert.notEqual(lab.publicInventory.active.id, firstId);
        assert.notEqual(lab.publicInventory.active.bag, inventory.hold.bag);
      }
      for (const key of choice.witness) lab.act(key);
      const actual = g.snapshot();
      assert.deepEqual(actual.board, choice.state.board);
      assert.deepEqual(actual.active, R.spawn(actual.active.type));
      assert.equal(lab.resources.availability, 'known');
      if (expected.type === 'T')
        assert.ok(expected.cells.every(([x]) => x >= 6));
      if (index < f.steps.length - 1) {
        assert.equal(phase(), 'reset');
        assert.equal(lab.resources.reset.progress, 1);
        assert.equal(
          lab.obligationContext.state.account.reset.firstTId,
          firstId,
        );
      }
    }
    assert.deepEqual(g.snapshot().board, M.board(f.final.board));
    assert.equal(phase(), 'maintenance');
    assert.equal(lab.resources.reset.status, 'inactive');
    assert.equal(lab.resources.extraZ.remaining, 2);
    g.click('#st-undo');
    assert.equal(phase(), 'reset');
    assert.equal(lab.resources.reset.progress, 1);
    assert.equal(lab.resources.extraZ.remaining, 1);
    assert.equal(lab.obligationContext.state.account.reset.firstTId, firstId);
    assert.notEqual(lab.publicInventory.active.id, firstId);
    const saved = JSON.parse(JSON.stringify(lab.exportSession()));
    g.dropStJSON(JSON.stringify(saved));
    assert.match(g.element('#st-import-status').textContent, /imported/i);
    assert.ok(lab.mirrored);
    assert.equal(phase(), 'reset');
    assert.equal(lab.obligationContext.state.account.reset.firstTId, firstId);
  }));
