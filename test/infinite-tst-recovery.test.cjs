'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const C = require('../infinite-tst-random');
const S = require('../infinite-tst-simulation');
const { seeds } = require('../scripts/infinite-tst-fixed20.json');
const { withPage } = require('./support/page.cjs');
const { settings } = require('./support/pages.cjs');

function page(index, check) {
  return withPage(
    'tst-tower-lab.html',
    {
      storage: settings(),
      randomWords: [seeds[index], seeds[1]],
    },
    (g) => {
      const snap = () =>
        JSON.parse(JSON.stringify(g.window.InfiniteTst.snapshot()));
      const play = (...actions) => {
        for (const action of actions) g.click('[data-action="' + action + '"]');
        return snap();
      };
      check(g, snap, play);
    },
  );
}

function event({ state, advice }) {
  assert.equal(advice.kind, 'supported');
  assert(C.validates(state, advice));
  return R.replay(state, advice.actions).events[0];
}

function fresh(s) {
  assert.deepEqual(s.advice, C.decide(s.state, s.triples));
  return event(s);
}

test('Back at spawn after a legal detour, only the revision changed and the target still plays', () =>
  page(3, (g, snap, play) => {
    const start = snap();
    assert.equal(start.advice.actions[0], 'R');
    const left = play('L');
    assert(!C.validates(left.state, start.advice));
    assert.deepEqual(event(left), event(start));
    const back = play('R');
    assert.deepEqual(back.state, {
      ...start.state,
      revision: start.state.revision + 2,
    });
    assert.deepEqual(event(back), event(start));
    assert.equal(g.element('#tst-target').children.length, 4);
    g.click('#play-advice');
    assert.equal(snap().locks, 1);
    assert.deepEqual(
      snap().state.board,
      R.replay(start.state, start.advice.actions).state.board,
    );
    fresh(snap());
  }));

test('Moving before rotating reaches the same tower placement and Undo restores the previous turn', () =>
  page(0, (g, snap, play) => {
    const start = snap();
    assert.equal(start.advice.actions[0], 'CW');
    for (const key of ['L', 'CW', 'L', 'L', 'L']) {
      const current = play(key);
      assert.deepEqual(event(current), event(start));
      assert.equal(current.advice.role, start.advice.role);
    }
    assert.deepEqual(snap().advice.actions, ['HD']);
    g.click('#undo');
    assert.deepEqual(snap(), start);
    const after = play('L', 'CW', 'L', 'L', 'L', 'HD');
    assert.equal(after.locks, 1);
    fresh(after);
    g.click('#undo');
    assert.deepEqual(snap(), start);
  }));

for (const index of [0, 16]) {
  test(
    'A new preview after ' +
      (index ? 'requested' : 'extra') +
      ' Hold does not redirect a reachable landing',
    () =>
      page(index, (g, snap, play) => {
        const first = snap(),
          held = play('HOLD');
        assert.equal(held.state.hold, first.state.active.type);
        assert.equal(held.state.queue.length, 6);
        assert.deepEqual(
          held.state.queue.slice(0, 5),
          first.state.queue.slice(1),
        );
        assert.notDeepEqual(C.decide(held.state).target, first.advice.target);
        assert(!C.validates(held.state, first.advice));
        assert.deepEqual(event(held), event(first));
        assert.equal(held.advice.actions[0] === 'HOLD', !index);
        assert.deepEqual(event(play('L')), event(first));
        g.click('#play-advice');
        assert.equal(snap().locks, 1);
        fresh(snap());
      }),
  );
}

test('An off-route lock starts a new decision, including after playing with advice off', () =>
  page(0, (g, snap, play) => {
    const first = snap(),
      other = play('R', 'HD');
    assert.notDeepEqual(
      other.state.board,
      R.replay(first.state, first.advice.actions).state.board,
    );
    fresh(other);
    g.click('#undo');
    g.click('#coach-toggle');
    assert.equal(play('L').advice, null);
    g.click('#coach-toggle');
    assert.deepEqual(event(snap()), event(first));
    // Use Undo to compare the identical preview after this off-route lock.
    g.click('#undo');
    assert.deepEqual(snap(), first);
    g.click('#coach-toggle');
    assert.equal(play('R', 'HD').advice, null);
    assert(g.element('#play-advice').disabled);
    g.click('#coach-toggle');
    assert.deepEqual(snap(), other);
    g.click('#random');
    assert.equal(snap().seed, seeds[1]);
    fresh(snap());
  }));

test('A real gap stops advice, then a manual tuck restores it without Undo or restart', () =>
  page(0, (g, snap, play) => {
    const gap = play('HOLD', 'CW', 'HD');
    assert.equal(gap.locks, 1);
    assert.equal(gap.advice.kind, 'abstain');
    assert.equal(gap.advice.reason, C.decide(gap.state).reason);
    assert(g.element('#play-advice').disabled);
    assert.equal(g.element('#tst-target').children.length, 0);
    const repaired = play(
      'HOLD',
      'R',
      'R',
      'R',
      ...Array(20).fill('SD'),
      'L',
      'HD',
    );
    assert.equal(repaired.locks, 2);
    fresh(repaired);
    assert(!g.element('#play-advice').disabled);
    assert.equal(g.element('#tst-target').children.length, 4);
    g.click('#undo');
    assert.deepEqual(snap(), gap);
    g.click('#new');
    assert.equal(snap().locks, 0);
    fresh(snap());
  }));

test('A matching board and legal old drop do not make changed previews the same turn', () => {
  const first = S.initial(S.generator(seeds[2])),
    other = S.initial(S.generator(seeds[3]));
  const suggest = C.forTurn(0),
    a = suggest(first);
  assert.deepEqual(first.active, other.active);
  assert.deepEqual(first.board, other.board);
  assert.notDeepEqual(first.queue, other.queue);
  assert(C.validates(other, a));
  const b = suggest(other);
  assert.deepEqual(b, C.decide(other));
  assert.notDeepEqual(b.target, a.target);
});

function beforeLock(n) {
  const draw = S.generator(seeds[0]);
  let state = S.initial(draw);
  for (let i = 1; i < n; i++) {
    const next = S.lock(state, C.decide(state, 0), draw);
    assert.equal(next.event.lines, 0);
    state = next.after;
  }
  return state;
}

test('The same T pose without rotation evidence needs a new full-spin witness', () => {
  const s = beforeLock(21),
    suggest = C.forTurn(0),
    advice = suggest(s);
  assert.equal(advice.role, 'spin');
  const at = R.replay(s, advice.actions.slice(0, -1)).state;
  const ready = suggest(at);
  assert.deepEqual(ready.actions, ['HD']);
  const missing = R.createState(at);
  missing.active.lastRotation = null;
  const plain = R.move(missing, 'HD').lastEvent;
  assert.deepEqual(plain.target, advice.target);
  assert.equal(plain.lines, 3);
  assert.equal(plain.spin, 'none');
  assert(!C.validates(missing, ready));
  const recovered = suggest(missing);
  assert.notDeepEqual(recovered.actions, ['HD']);
  assert.deepEqual(
    event({ state: missing, advice: recovered }),
    event({ state: s, advice }),
  );
});

test('When Hold cannot reset a trapped piece, a fresh choice shares the original work limit', () => {
  const state = beforeLock(11);
  state.canHold = false;
  const suggest = C.forTurn(0),
    original = suggest(state);
  const moved = R.replay(state, ['L', 'L', 'L', ...Array(14).fill('SD')]);
  assert(moved.valid);
  const room = R.targetedPlacements(moved.state, [original.target], {
    allowHold: false,
    maxNodes: C.limits.maxNativeNodes,
  });
  assert(room.complete && room.visited > 0 && !room.placements.length);
  const next = suggest(moved.state),
    independent = C.decide(moved.state);
  assert(C.validates(moved.state, next));
  assert.deepEqual(next.target, independent.target);
  assert.notDeepEqual(next.target, original.target);
  assert.equal(next.work.visited, room.visited + independent.work.visited);
  assert(next.work.visited <= C.limits.maxNativeNodes);
  assert(!next.actions.includes('HOLD'));
});

test('Recovery uses visible inputs only and rejects lost permissions, rules or previews', () => {
  const state = S.initial(S.generator(seeds[16])),
    suggest = C.forTurn(0);
  const planned = suggest(state);
  assert.equal(planned.actions[0], 'HOLD');
  const hidden = R.move(state, 'L');
  for (const k of ['seed', 'future', 'bag', 'draw'])
    Object.defineProperty(hidden, k, {
      get() {
        throw Error('private ' + k);
      },
    });
  assert.deepEqual(
    event({ state: hidden, advice: suggest(hidden, 'L') }),
    event({ state, advice: planned }),
  );
  const blocked = { ...state, canHold: false };
  assert(!C.validates(blocked, planned));
  assert.deepEqual(suggest(blocked), C.decide(blocked));
  for (const input of [
    { ...state, rules: 'unsupported' },
    { ...state, queue: state.queue.slice(1) },
    { ...state, topOut: true },
  ])
    assert.equal(suggest(input).kind, 'abstain');
});

test('A recovery deadline stops that advice only and leaves the position retryable', (t) => {
  const start = S.initial(S.generator(seeds[3])),
    suggest = C.forTurn(0),
    first = suggest(start),
    left = R.move(start, 'L');
  // Expire the same decision budget before the first native path attempt.
  let now = 0;
  const clock = t.mock.method(Date, 'now', () => {
    const n = now;
    now += C.limits.maxDecisionMs;
    return n;
  });
  const expired = suggest(left, 'L');
  clock.mock.restore();
  assert.equal(expired.kind, 'abstain');
  assert.equal(expired.work.truncated, true);
  assert.equal(expired.work.visited, 0);
  assert.equal(expired.work.attempts, 0);
  assert.deepEqual(
    event({ state: left, advice: suggest(left) }),
    event({ state: start, advice: first }),
  );
});
