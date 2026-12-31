'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { withPage } = require('./support/page.cjs');
const R = require('../st-rules'),
  M = require('../st-mirror'),
  Session = require('../st-session'),
  Practice = require('../st-practice');
const Sim = require('../scripts/lib/st-simulation.cjs');
const clone = (x) => JSON.parse(JSON.stringify(x));
const hidden = {
  seed: 42,
  storage: { stGuideVisible: 'false', stLabMode: 'empty' },
};
const mirror = (g) => g.element('#st-mirror');
const hand = (s) => [s.active?.type, ...s.queue];
const drop = (g, x) => {
  g.dropStJSON(JSON.stringify(x));
  assert.doesNotMatch(g.element('#st-import-status').textContent, /rejected/i);
};
function session(g) {
  const saved = clone(g.window.stLab.exportSession());
  const prepared = Session.prepare(saved),
    checked = Session.replay.validate(
      saved.replay,
      prepared.state,
      prepared.obligationContext,
    );
  assert.equal(prepared.mirrored, true);
  assert.deepEqual(
    { ...M.position(checked.state), orientation: 'mirrored' },
    g.snapshot(),
  );
  assert.deepEqual(
    clone(g.window.stLab.obligationContext),
    saved.coaching.obligationContext,
  );
  return saved;
}
test('mirror lab: checkbox under board, same starting deal, native actions, Undo and both restart conventions', () =>
  withPage('st-lab.html', hidden, (g) => {
    const lab = g.window.stLab,
      normal = g.snapshot();
    assert.equal(mirror(g).checked, false);
    assert.ok(
      g.element('#b').compareDocumentPosition(mirror(g)) &
        g.window.Node.DOCUMENT_POSITION_FOLLOWING,
    );
    g.click('#st-mirror');
    const start = g.snapshot();
    assert.equal(lab.mirrored, true);
    assert.equal(start.orientation, 'mirrored');
    assert.deepEqual(hand(start), hand(normal).map(M.piece));
    assert.deepEqual(start.active, R.spawn(start.active.type));
    assert.equal(g.element('#st-hanging-s-name').textContent, 'Hanging Z');
    assert.equal(g.element('#st-hanging-l-name').textContent, 'Hanging J');
    assert.match(g.element('#st-extra-z-name').textContent, /S/);
    assert.equal(lab.publicInventory.active.type, start.active.type);
    g.tap('ArrowLeft');
    assert.equal(g.snapshot().active.x, start.active.x - 1);
    lab.act('CW');
    assert.equal(g.snapshot().active.lastRotation.to, 1);
    lab.act('HOLD');
    assert.equal(g.snapshot().hold, start.active.type);
    assert.deepEqual(g.snapshot().active, R.spawn(start.queue[0]));
    assert.deepEqual(
      clone(lab.publicInventory.queue).map((p) => p.type),
      g.snapshot().queue,
    );
    assert.deepEqual(clone(lab.publicInventory.knowledge), g.snapshot().bag);
    const saved = session(g);
    assert.equal(saved.orientation, 'mirrored');
    assert.equal(saved.coordinates, 'canonical-st');
    assert.equal(saved.schemaVersion, 3);
    assert.equal(saved.replay.orientation, 'mirrored');
    lab.act('HD');
    assert.equal(g.element('#st-pieces-value').textContent, '1');
    g.click('#st-undo');
    assert.deepEqual(hand(g.snapshot()), hand(start));
    assert.deepEqual(g.snapshot().board, start.board);
    session(g);
    lab.act('HD');
    const before = g.snapshot();
    g.window.confirm = () => false;
    g.click('#st-mirror');
    assert.ok(mirror(g).checked);
    assert.deepEqual(g.snapshot(), before);
    g.click('#st-reset');
    assert.deepEqual(hand(g.snapshot()), hand(start));
    g.window.Math.random = () => 0;
    g.tap('KeyR');
    assert.notDeepEqual(hand(g.snapshot()), hand(start));
    assert.equal(g.snapshot().active.x, 3);
    assert.ok(mirror(g).checked);
    g.window.confirm = () => true;
    g.click('#st-mirror');
    assert.equal(g.snapshot().orientation, undefined);
    assert.equal(mirror(g).checked, false);
    assert.equal(g.element('#st-hanging-l-name').textContent, 'Hanging L');
  }));

test('mirror lab: import preserves recorded frame, signed rotation, finite private bag and replay; reject mixed frames safely', () =>
  withPage('st-lab.html', hidden, (g) => {
    const lab = g.window.stLab,
      normal = g.snapshot(),
      old = clone(lab.exportSession());
    assert.equal(old.schemaVersion, 2);
    assert.equal('orientation' in old, false);
    g.click('#st-mirror');
    lab.act('CW');
    const physical = g.snapshot(),
      saved = session(g);
    assert.equal(saved.position.active.rotation, 3);
    assert.equal(saved.position.active.lastRotation.to, 3);
    drop(g, old);
    assert.equal(lab.mirrored, false);
    assert.deepEqual(g.snapshot(), normal);
    drop(g, saved);
    assert.deepEqual(g.snapshot(), physical);
    assert.ok(mirror(g).checked);
    const had = clone(lab.obligationContext);
    for (const invalid of [
      { ...saved, orientation: 'normal' },
      { ...saved, orientation: undefined },
      { ...saved, coordinates: 'physical' },
      { ...saved, replay: old.replay },
      { ...old, orientation: 'mirrored' },
      { ...physical, orientation: 'unknown' },
    ]) {
      g.dropStJSON(JSON.stringify(invalid));
      assert.match(g.element('#st-import-status').textContent, /rejected/i);
      assert.deepEqual(g.snapshot(), physical);
      assert.deepEqual(clone(lab.obligationContext), had);
    }
    const practice = Practice.create(saved, [...'LTSJZOI']);
    drop(g, practice);
    lab.act('HD');
    assert.equal(g.snapshot().queue.at(-1), 'J');
    const after = session(g);
    assert.equal(after.privatePractice, undefined);
    assert.equal(after.position.queue.length, 6);
    g.click('#st-reset');
    assert.deepEqual(g.snapshot(), physical);
    drop(g, normal);
    assert.equal(lab.mirrored, false);
    drop(g, physical);
    assert.equal(lab.mirrored, true);
    assert.deepEqual(g.snapshot().active, physical.active);
    assert.deepEqual(hand(g.snapshot()), hand(physical));
    const noBag = { ...physical };
    delete noBag.bag;
    drop(g, noBag);
    assert.equal(lab.publicInventory.knowledge, null);
    g.window.confirm = () => false;
    g.click('#st-mirror');
    assert.equal(lab.mirrored, true);
    g.window.confirm = () => true;
    g.click('#st-mirror');
    assert.equal(lab.mirrored, false);
    assert.deepEqual(g.snapshot().board, R.emptyBoard());
  }));

test('mirror lab: real worker path, stale side response, physical target and no hidden supply; later corrupt spin suppresses advice', () =>
  withPage(
    'st-lab.html',
    { seed: 42, storage: { stLabMode: 'empty' } },
    (g) => {
      const lab = g.window.stLab,
        workers = [];
      g.window.Worker = class {
        constructor() {
          workers.push(this);
        }
        postMessage(request) {
          this.request = clone(request);
        }
        terminate() {
          this.stopped = true;
        }
        respond(result) {
          this.onmessage({
            data: {
              type: 'result',
              id: this.request.id,
              revision: this.request.observation.revision,
              result,
            },
          });
        }
      };
      g.click('#st-reset');
      g.advance(40);
      const old = workers.at(-1);
      g.click('#st-mirror');
      g.advance(40);
      const current = workers.at(-1);
      assert.ok(old.stopped);
      old.respond({ target: {} });
      assert.equal(lab.result, null);
      assert.equal(current.request.mirrored, true);
      assert.deepEqual(
        hand(current.request.observation),
        hand(g.snapshot()).map(M.piece),
      );
      assert.equal(current.request.observation.queue.length, 6);
      for (const field of ['seed', 'future', 'rng', 'privatePractice'])
        assert.ok(
          !(field in current.request) &&
            !(field in current.request.observation),
        );
      const planner = Sim.workerPlanner(),
        advice = planner(current.request);
      assert.ok(advice.continuation.length >= 2);
      current.respond(clone(advice));
      const real = clone(lab.result),
        s = g.snapshot();
      assert.ok(real?.target);
      const predicted = R.replay(s, real.witness);
      assert.ok(predicted.valid);
      assert.deepEqual(real.target, predicted.events[0].target);
      assert.deepEqual(real.continuation[0].event, predicted.events[0]);
      assert.deepEqual(real.continuation[0].board, predicted.state.board);
      const rects = [...g.element('#st-target').children].map((p) => [
        (+p.getAttribute('x') - 2) / 20,
        (+p.getAttribute('y') - 2) / 20 + 18,
      ]);
      assert.deepEqual(rects, predicted.events[0].cells);
      for (const action of real.witness) lab.act(action);
      assert.deepEqual(g.snapshot().board, predicted.state.board);
      session(g);
      g.click('#st-reset');
      g.advance(40);
      const next = workers.at(-1);
      const bad = planner(next.request);
      bad.continuation[1].event.spin = 'full';
      next.respond(bad);
      assert.equal(lab.result, null);
      assert.equal(g.element('#st-target').children.length, 0);
      assert.equal(g.element('#st-status').dataset.result, 'invalid-witness');
    },
  ));
