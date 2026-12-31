const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules.js');
const M = require('../st-mirror.js');
const C = require('../infinite-tst-random.js');
const S = require('../infinite-tst-simulation.js');
const { withPage } = require('./support/page.cjs');
const { settings } = require('./support/pages.cjs');

test('Right tower: Hold and the native fifth kick earn a full Triple', () => {
  // Deal 2795536139 at lock 21, in physical coordinates.
  const state = R.createState({
    active: 'J',
    hold: 'T',
    queue: [...'ILOSZT'],
    board: [
      ...Array(29).fill('..........'),
      '.S........',
      '.SSZZ...S.',
      '.ISTZZ..SS',
      '.ITTTI...S',
      'LIJJJIJJ.I',
      'LIOOJIJ..I',
      'LLOOTIJZ.I',
      'LLOOTTZZ.I',
      'LLOOTZZ..J',
      'LLOOZZSS.J',
      'LLOOZSS.JJ',
    ],
  });
  const suggest = C.forTurn(0, true);
  const plan = suggest(state);
  assert.equal(plan.role, 'spin');
  assert.equal(plan.actions[0], 'HOLD');
  assert(C.validates(state, plan, 'full', true));
  assert(!C.validates(state, plan, 'full'));
  const pre = R.replay(state, plan.actions.slice(0, -1));
  assert(pre.valid);
  assert.equal(pre.state.active.lastRotation.kickIndex, 4);
  assert(C.full(R.move(pre.state, 'HD').lastEvent));
  const held = R.move(state, 'HOLD');
  const tail = suggest(held, 'HOLD');
  assert.deepEqual(tail.target, plan.target);
  assert.deepEqual(tail.actions, plan.actions.slice(1));
  assert(!C.validates(held, { ...tail, actions: ['HD'] }, 'full', true));
  assert.equal(C.decide({ ...state, queue: [] }, 0, true).kind, 'abstain');
  for (const k of ['seed', 'future', 'bag', 'draw'])
    Object.defineProperty(state, k, {
      get() {
        throw Error('private ' + k);
      },
    });
  assert.deepEqual(C.decide(state, 0, true), plan);
});

test('Mirror TST Tower uses physical controls, preserves Undo and confirms a destructive switch', () =>
  withPage(
    'tst-tower-lab.html',
    { storage: settings(), randomWords: [2795536139, 1532918509] },
    (g) => {
      const snap = () =>
        JSON.parse(JSON.stringify(g.window.InfiniteTst.snapshot()));
      const normal = snap();
      assert.equal(normal.mirrored, false);
      let requests = 0;
      g.window.confirm = () => {
        requests++;
        return false;
      };
      g.click('#tst-mirror');
      const start = snap();
      assert.equal(requests, 0);
      assert(start.mirrored);
      const draw = S.generator(start.seed);
      assert.deepEqual(
        start.state,
        S.initial(() => M.piece(draw())),
      );
      assert.match(
        g.element('#tst-orientation').textContent,
        /tower on the right/,
      );
      assert.match(g.element('#milestone').textContent, /Left peak 0/);
      assert.deepEqual(start.advice.target, M.pose(normal.advice.target));
      assert(C.validates(start.state, start.advice, undefined, true));
      g.tap('ArrowLeft');
      const moved = snap();
      assert.equal(moved.state.active.x, start.state.active.x - 1);
      g.click('#tst-mirror');
      assert.equal(requests, 1);
      assert(g.element('#tst-mirror').checked);
      assert.deepEqual(snap(), moved);
      g.click('#undo');
      assert.deepEqual(snap(), start);
      g.click('#play-advice');
      const locked = snap();
      assert.equal(locked.locks, 1);
      assert.deepEqual(
        locked.state.board,
        R.replay(start.state, start.advice.actions).state.board,
      );
      g.click('#undo');
      g.click('#play-advice');
      assert.deepEqual(snap(), locked);
      g.click('#new');
      assert.deepEqual(snap(), start);
      g.tap('ShiftLeft');
      assert.equal(snap().state.hold, start.state.active.type);
      g.window.confirm = () => true;
      g.click('#tst-mirror');
      assert.deepEqual(snap(), normal);
      assert(g.element('#undo').disabled);
      g.click('#tst-mirror');
      g.click('#random');
      const next = S.generator(1532918509);
      assert.deepEqual(
        snap().state,
        S.initial(() => M.piece(next())),
      );
    },
  ));
