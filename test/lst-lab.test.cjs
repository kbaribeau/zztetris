'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { withPage } = require('./support/page.cjs');
const { settings, DEFAULT_CONFIG } = require('./support/pages.cjs');
const P = require('../lst-practice.js');
const page = 'lst-lab.html';
const copy = (x) => JSON.parse(JSON.stringify(x));
function driver(g) {
  const snap = () => copy(g.window.LstLab.snapshot());
  const status = () => g.element('#move').textContent;
  const targets = () =>
    g.window.document.querySelectorAll('#lst-target rect').length;
  return { snap, status, targets };
}

test('LST page offers a Hold step, actual swaps, shuffled starts and fixed examples', () =>
  withPage(
    page,
    { storage: settings(), randomWords: [2856131948, 3204862437] },
    (g) => {
      const { snap, status, targets } = driver(g),
        start = snap();
      assert.equal(start.seed, 2856131948);
      assert.equal(start.demo, false);
      assert.match(status(), /Hold Z/);
      assert.equal(targets(), 0);
      assert.equal(g.element('#play-advice').textContent, 'Play Hold');
      g.click('#play-advice');
      assert.equal(snap().seen, 8);
      assert.equal(snap().score.locks, 0);
      assert.equal(targets(), 4);
      const first = snap().advice;
      g.click('[data-action="HOLD"]');
      assert.equal(snap().state.hold, 'T');
      assert.equal(snap().state.active.type, 'Z');
      assert.deepEqual(snap().advice.target, first.target);
      assert.deepEqual(snap().advice.actions, first.actions.slice(1));
      g.click('#play-advice');
      const after = snap();
      assert.equal(after.score.locks, 1);
      assert.equal(g.element('#pieces').textContent, '1');
      g.click('#undo');
      assert.deepEqual(snap(), start);
      g.click('#play-advice');
      g.click('#play-advice');
      assert.deepEqual(snap(), after);
      g.click('#new');
      assert.deepEqual(snap(), start);
      g.click('#example');
      assert(snap().demo);
      assert.match(g.element('#mode').textContent, /fixed continuation/);
      g.click('#random');
      assert(!snap().demo);
      assert.equal(snap().seed, 3204862437);
      assert.equal(snap().score.locks, 0);
    },
  ));

test('LST page follows the actual spin actions after partial moves and restores score on undo', () =>
  withPage(page, { storage: settings(), randomWords: [0] }, (g) => {
    const { snap, targets } = driver(g);
    g.click('#example');
    const first = snap();
    const mutation = g.window.LstLab.snapshot();
    mutation.state.queue.length = 0;
    mutation.advice.actions.pop();
    assert.deepEqual(snap(), first);
    const manual = P.session(0, true);
    for (let i = 1; i <= 33; i++) {
      const { advice } = snap();
      assert.equal(advice.kind, 'supported');
      if (i === 8) {
        for (const action of advice.actions) {
          assert(manual.input(action));
          g.click('[data-action="' + action + '"]');
          if (action !== 'HD')
            assert.deepEqual(snap().advice.target, advice.target);
        }
      } else {
        assert(manual.play(advice));
        g.click('#play-advice');
      }
      assert.deepEqual(snap().state, manual.state);
      assert.deepEqual(snap().score, manual.score);
      assert.equal(targets(), 4);
    }
    assert.equal(g.element('#lines').textContent, '10');
    assert.equal(g.element('#doubles').textContent, '5');
    assert.equal(g.element('#after').textContent, '3');
    const saved = snap();
    g.click('#undo');
    assert.equal(snap().score.doubles, 4);
    g.click('#play-advice');
    assert.deepEqual(snap(), saved);
    g.click('#new');
    assert.deepEqual(snap(), first);
    g.tap('KeyR');
    assert.deepEqual(snap(), first);
    for (let i = 0; i < 33; i++) g.click('#play-advice');
    assert.deepEqual(snap(), saved);
  }));

test('Programmatic LST restart keeps a seeded tail even after a partial bag', () => {
  const game = P.session(2856131948);
  const play = () => {
    for (let i = 0; i < 7; i++) assert(game.input('HD'));
    return game.state;
  };
  game.input('HOLD');
  game.restart();
  const first = play();
  assert.equal(first.active.type + first.queue.join(''), 'STOJLZI');
  game.restart();
  assert.deepEqual(play(), first);
});

test('Manual detour gets a real abstention. A later wasted T is a separate failure', () =>
  withPage(page, { storage: settings(), randomWords: [123] }, (g) => {
    const { snap, status, targets } = driver(g);
    g.click('#example');
    const before = snap();
    g.click('[data-action="HD"]');
    const one = snap();
    g.click('[data-action="HD"]');
    assert.equal(snap().advice.kind, 'abstain');
    assert.equal(snap().score.wastedAt, null);
    assert.equal(targets(), 0);
    assert.match(status(), /No checked/);
    assert(g.element('#play-advice').disabled);
    g.click('#undo');
    assert.deepEqual(snap(), one);
    for (let i = 0; i < 4; i++) g.click('[data-action="HD"]');
    assert.equal(snap().score.wastedAt, 5);
    assert.match(status(), /missed a full double/);
    assert.equal(snap().advice, null);
    assert(g.element('#play-advice').disabled);
    g.click('#undo');
    assert.equal(snap().score.wastedAt, null);
    g.click('#new');
    assert.deepEqual(snap(), before);
  }));

test('LST respects configured keys, advice toggle and held-key release across restart', () =>
  withPage(
    page,
    {
      storage: settings({
        stAdviceKey: 'KeyQ',
        config: JSON.stringify(DEFAULT_CONFIG.with(0, 'KeyB')),
      }),
      randomWords: [0, 1],
    },
    (g) => {
      const { snap, targets } = driver(g),
        start = snap();
      g.tap('KeyA');
      assert(snap().enabled);
      g.tap('KeyQ');
      assert(!snap().enabled);
      assert.equal(targets(), 0);
      assert(g.element('#play-advice').disabled);
      g.tap('ArrowLeft');
      assert.deepEqual(snap().state, start.state);
      g.key('keydown', 'KeyB');
      g.advance(250);
      assert(snap().state.active.x < start.state.active.x - 1);
      g.tap('KeyR');
      g.advance(300);
      g.key('keyup', 'KeyB');
      assert.deepEqual(snap().state, P.initial(P.generator(1)));
      assert(!snap().enabled);
      g.tap('KeyQ');
      const fresh = snap();
      assert(fresh.enabled);
      g.tap('KeyT');
      assert.deepEqual(snap(), fresh);
    },
  ));

test('LST worker ignores stale results and stops cleanly on timeout or error', () =>
  withPage(page, { storage: settings(), randomWords: [0] }, (g) => {
    const { snap, targets, status } = driver(g),
      w = g.window,
      jobs = [];
    w.Worker = class {
      constructor(name) {
        assert.equal(
          name,
          'lst-worker.js?v=' +
            require('../scripts/st-asset-hash.cjs').generate(undefined, 'lst')
              .version,
        );
      }
      postMessage(data) {
        jobs.push({ worker: this, data });
      }
      terminate() {
        this.stopped = true;
      }
    };
    g.click('#example');
    assert(snap().pending);
    assert(g.element('#play-advice').disabled);
    const old = jobs[0];
    assert.deepEqual(Object.keys(old.data).sort(), ['id', 'progress', 'state']);
    assert.equal(old.data.state.queue.length, 6);
    const advice = w.LstCoach.decide(old.data.state, old.data.progress);
    g.click('#new');
    assert(old.worker.stopped);
    old.worker.onmessage({ data: { id: old.data.id, advice } });
    assert(snap().pending);
    assert.equal(targets(), 0);
    const live = jobs[1];
    live.worker.onmessage({ data: { id: live.data.id, advice } });
    assert(!snap().pending);
    assert.equal(targets(), 4);
    g.click('#play-advice');
    g.advance(4000);
    g.advance(2501);
    assert.equal(snap().advice.reason, 'watchdog');
    assert.match(status(), /verified/);
    assert(jobs[2].worker.stopped);
    assert.equal(targets(), 0);
    g.click('#coach-toggle');
    g.click('#coach-toggle');
    jobs[3].worker.onerror();
    assert.match(status(), /unavailable/);
    g.click('[data-action="HOLD"]');
    assert.equal(snap().state.hold, 'O');
    g.click('#coach-toggle');
    assert(!snap().enabled);
  }));
