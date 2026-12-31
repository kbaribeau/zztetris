const test = require('node:test'),
  assert = require('node:assert/strict');
const P = require('../pc-practice'),
  C = require('../pc-coach'),
  R = require('../st-rules');
const { withPage } = require('./support/page.cjs');
const clone = (x) => JSON.parse(JSON.stringify(x));
test('PC scoring requires ten real locks, four aggregate lines and empty board, not a prediction or early clear', () => {
  const empty = R.createState({ active: 'I', queue: ['O'] });
  assert.equal(
    P.count({ ...P.zero(), cycleLocks: 9, cycleLines: 3 }, { lines: 1 }, empty)
      .pcs,
    1,
  );
  for (const [locks, lines, cleared] of [
    [8, 3, 1],
    [9, 2, 1],
    [4, 0, 2],
    [9, 4, 1],
  ]) {
    const s = P.count(
      { ...P.zero(), cycleLocks: locks, cycleLines: lines },
      { lines: cleared },
      empty,
    );
    assert.equal(s.pcs, 0);
  }
  const occupied = clone(empty);
  occupied.board[39] = 'I.........';
  assert.equal(
    P.count(
      { ...P.zero(), cycleLocks: 9, cycleLines: 3 },
      { lines: 1 },
      occupied,
    ).pcs,
    0,
  );
});
test('PC native empty-board first cycle, uninterrupted supply, unlimited Hold, Undo and Restart', () => {
  const g = P.session(123),
    start = clone(g.state),
    replay = P.session(123),
    actions = [];
  for (let i = 0; g.score.pcs < 1 && i < 12; i++) {
    const a = C.decide(g.state, g.score);
    assert(C.validates(g.state, a, g.score));
    actions.push(...a.actions);
    assert(g.play(a));
  }
  assert.equal(g.score.pcs, 1);
  assert.equal(g.score.locks, 10);
  assert.equal(g.score.lines, 4);
  assert(C.empty(g.state.board));
  for (const a of actions) assert(replay.input(a));
  assert.deepEqual(g.state, replay.state);
  assert.deepEqual(g.score, replay.score);
  const after = clone(g.state),
    seen = g.seen;
  assert(seen > 7);
  assert(g.input('HOLD'));
  assert(g.input('HOLD'));
  assert.equal(g.seen, seen);
  assert.deepEqual(g.state.queue, after.queue);
  assert(g.undo());
  assert.deepEqual(g.state, after);
  assert.equal(g.score.pcs, 1);
  assert(g.undo());
  assert.equal(g.score.pcs, 0);
  assert.equal(g.score.locks, 9);
  g.restart();
  assert.deepEqual(g.state, start);
  assert.deepEqual(g.score, P.zero());
  assert.equal(g.seen, 7);
});
test('PC request strips private future and caps public preview; incomplete search never claims impossibility', () => {
  const g = P.session(123);
  const raw = { ...g.state };
  Object.defineProperty(raw, 'seed', {
    get() {
      throw Error('hidden seed');
    },
  });
  Object.defineProperty(raw, 'future', {
    get() {
      throw Error('hidden tape');
    },
  });
  const q = C.request(raw, g.score);
  assert.equal(q.state.queue.length, 6);
  assert(!('seed' in q.state));
  g.input('HOLD');
  const a = C.decide(g.state, g.score, { attempts: 0 });
  assert.equal(a.kind, 'abstain');
  assert.equal(a.oracle, 'unknown');
});
test('PC actual page starts empty, settings controls work and advice does not count a PC', () =>
  withPage('pc-lab.html', { randomWords: [123, 617, 1] }, (g) => {
    const snap = () => clone(g.window.PCLab.snapshot());
    const start = snap();
    assert(C.empty(start.state.board));
    assert.equal(start.score.pcs, 0);
    assert.equal(start.advice.kind, 'reveal');
    g.click('#coach-toggle');
    g.tap('ShiftLeft');
    g.tap('ShiftLeft');
    assert.equal(snap().state.active.type, start.state.active.type);
    assert.equal(snap().seen, 8);
    g.tap('KeyC');
    assert.equal(snap().state.active.rotation, 2);
    g.tap('KeyT');
    assert.deepEqual(snap().state, start.state);
    g.tap('Space');
    assert.equal(snap().score.locks, 1);
    g.click('#new');
    assert.deepEqual(snap().state, start.state);
    assert.deepEqual(snap().score, P.zero());
    assert.equal(snap().seen, 7);
    assert(g.element('#undo').disabled);
    g.tap('KeyR');
    assert.equal(snap().seed, 617);
    assert.deepEqual(snap().state, P.session(617).state);
    g.click('#random');
    assert.equal(snap().seed, 1);
    assert.deepEqual(snap().state, P.session(1).state);
    assert(C.empty(snap().state.board));
    assert.equal(snap().score.pcs, 0);
  }));

test('PC native acceptance rejects a mismatched target and multiple locks', () => {
  const g = P.session(123);
  g.input('HOLD');
  const a = C.decide(g.state, g.score);
  assert(C.validates(g.state, a, g.score));
  assert(
    !C.validates(g.state, { ...a, target: { ...a.target, x: 99 } }, g.score),
  );
  assert(
    !C.validates(g.state, { ...a, actions: [...a.actions, 'HD'] }, g.score),
  );
});

test('PC continuation proof replays every visible lock and binds a retained finish to its actual state', () => {
  const g = P.session(123);
  let advice = null,
    retained = null,
    checked = 0,
    finishChecked = false;
  for (let i = 0; i < 12 && g.score.pcs < 1; i++) {
    advice = retained || C.decide(g.state, g.score);
    if (advice.kind === 'supported') {
      let state = C.request(g.state, g.score).state;
      for (const step of advice.proof) {
        const r = R.replay(state, step.actions);
        assert(r.valid);
        assert.equal(r.events.length, 1);
        assert(!r.state.topOut);
        assert.deepEqual(r.events[0].target, step.target);
        state = r.state;
        checked++;
      }
      assert.equal(advice.provedDepth, advice.proof.length);
      if (advice.projectedPC) {
        assert(C.empty(state.board));
        assert.equal(g.score.cycleLocks + advice.proof.length, 10);
        finishChecked = true;
      }
    }
    assert(g.play(advice));
    retained = C.follow(g.state, g.score, advice);
    if (retained) {
      const changed = clone(g.state);
      changed.board[39] = 'X.........';
      assert.equal(C.follow(changed, g.score, advice), null);
    }
  }
  assert(checked > 10);
  assert(finishChecked);
  assert.equal(g.score.pcs, 1);
});

test('PC bag-diversity ranking reads no seed, hidden suffix or private remaining bag', () => {
  const game = P.session(123);
  game.input('HOLD');
  const expected = C.decide(game.state, game.score),
    raw = { ...game.state, queue: game.state.queue.slice() };
  for (const key of ['seed', 'future', 'bag'])
    Object.defineProperty(raw, key, {
      get() {
        throw Error('private ' + key);
      },
    });
  Object.defineProperty(raw.queue, '6', {
    get() {
      throw Error('hidden preview');
    },
  });
  const actual = C.decide(raw, game.score);
  assert.deepEqual(actual, expected);
  assert(C.validates(game.state, actual, game.score));
});
test('PC hypothetical-draw ranking is not applied when the remaining cycle pieces are already visible', () => {
  const game = P.session(123);
  while (game.score.cycleLocks < 3) {
    const a = C.decide(game.state, game.score);
    assert(game.play(a));
  }
  assert.equal(10 - game.score.cycleLocks, game.state.queue.length + 1);
  const a = C.decide(game.state, game.score);
  assert.equal(a.coverageWork || 0, 0);
  assert(C.validates(game.state, a, game.score));
});

test('PC fully visible finish preserves a native seven-lock route beyond the narrow beam', () => {
  let state = R.createState({
    board: Array(36)
      .fill('..........')
      .concat(['..........', '..........', '..SS.....L', '.SSIIIILLL']),
    active: 'T',
    hold: 'Z',
    queue: ['O', 'L', 'J', 'S', 'O', 'Z'],
    streamCursor: 45,
  });
  let score = {
    locks: 43,
    lines: 16,
    pcs: 4,
    cycleLocks: 3,
    cycleLines: 0,
    failed: false,
  };
  const advice = C.decide(state, score);
  assert.equal(advice.projectedPC, true);
  assert.equal(advice.proof.length, 7);
  for (const step of advice.proof) {
    const replay = R.replay(state, step.actions);
    assert.equal(replay.valid, true);
    assert.equal(replay.events.length, 1);
    state = replay.state;
    score = P.count(score, replay.events[0], state);
  }
  assert.equal(score.pcs, 5);
  assert.equal(score.locks, 50);
  assert.equal(score.lines, 20);
  assert(C.empty(state.board));
});

test('PC balanced setup completes the previously missed empty-board deal using public decisions', () => {
  const game = P.session(617);
  let retained = null;
  for (let i = 0; game.score.pcs === 0 && i < 12; i++) {
    const advice = retained || C.decide(game.state, game.score);
    assert(C.validates(game.state, advice, game.score));
    assert(game.play(advice));
    retained = C.follow(game.state, game.score, advice);
  }
  assert.equal(game.score.pcs, 1);
  assert.equal(game.score.locks, 10);
  assert.equal(game.score.lines, 4);
  assert(C.empty(game.state.board));
});

test('PC public next-bag coverage changes only a native first move and never treats hypothetical draws as a PC proof', () => {
  const state = R.createState({
    board: Array(36)
      .fill('..........')
      .concat(['..........', '..........', '.......LOO', '.....LLLOO']),
    active: 'I',
    hold: 'L',
    queue: ['S', 'Z', 'J', 'T', 'I', 'Z'],
    streamCursor: 24,
  });
  const score = { ...P.zero(), locks: 22, lines: 8, pcs: 2, cycleLocks: 2 };
  const raw = { ...state, queue: state.queue.slice() };
  for (const key of ['seed', 'future', 'bag'])
    Object.defineProperty(raw, key, {
      get() {
        throw Error('private ' + key);
      },
    });
  Object.defineProperty(raw.queue, '6', {
    get() {
      throw Error('actual hidden draw');
    },
  });
  const advice = C.decide(raw, score);
  assert.equal(advice.setupCases, 5);
  assert.equal(advice.setupSwitch, true);
  assert(advice.setupLower > advice.setupOriginalUpper);
  assert.equal(advice.projectedPC, false);
  assert.equal(advice.proof.length, 1);
  assert.equal(advice.proof[0].before.queue.length, 6);
  assert.equal(advice.proof[0].after.queue.length, 5);
  assert(C.validates(state, advice, score));
  assert.deepEqual(advice.actions, ['R', 'R', 'R', 'HD']);
  assert.equal(advice.setupLower, 5);
  const replay = R.replay(state, advice.actions);
  assert.equal(P.count(score, replay.events[0], replay.state).pcs, 2);
});

test('PC exhausted hypothetical coverage keeps the ordinary move and reports unknown cases', () => {
  const fs = require('node:fs'),
    vm = require('node:vm');
  const source = fs
    .readFileSync(require.resolve('../pc-coach'), 'utf8')
    .replace('setupTotalAttempts: 32000000', 'setupTotalAttempts: 0');
  assert(source.includes('setupTotalAttempts: 0'));
  const context = { module: { exports: {} }, require: () => R };
  vm.runInNewContext(source, context);
  const limited = context.module.exports;
  const state = R.createState({
    board: Array(36)
      .fill('..........')
      .concat(['..........', '..........', '.......LOO', '.....LLLOO']),
    active: 'I',
    hold: 'L',
    queue: ['S', 'Z', 'J', 'T', 'I', 'Z'],
    streamCursor: 24,
  });
  const score = { ...P.zero(), locks: 22, lines: 8, pcs: 2, cycleLocks: 2 };
  const ordinary = C.decide(state, score, { attempts: C.limits.attempts }),
    actual = limited.decide(state, score);
  assert.equal(actual.setupSwitch, false);
  assert.equal(actual.setupUnknown, 5);
  assert.equal(actual.setupOriginalUpper, 5);
  assert.equal(actual.setupLower, 0);
  assert.equal(actual.capped, true);
  assert.deepEqual(clone(actual.actions), ordinary.actions);
  assert.deepEqual(clone(actual.target), ordinary.target);
  assert.equal(actual.projectedPC, false);
});

test('PC conditional finish activates only after a real matching preview and replays the whole known suffix', () => {
  const state = R.createState({
    board: Array(36)
      .fill('..........')
      .concat(['..........', '..........', '.......LOO', '.....LLLOO']),
    active: 'I',
    hold: 'L',
    queue: ['S', 'Z', 'J', 'T', 'I', 'Z'],
    streamCursor: 24,
  });
  const score = { ...P.zero(), locks: 22, lines: 8, pcs: 2, cycleLocks: 2 };
  const advice = C.decide(state, score);
  assert.equal(advice.projectedPC, false);
  assert.equal(advice.proof.length, 1);
  assert.equal(advice.conditionalProofs.length, 5);
  const first = R.replay(state, advice.actions),
    next = P.count(score, first.events[0], first.state);
  assert.equal(
    C.follow(first.state, next, advice),
    null,
    'unrevealed preview cannot select a branch',
  );
  const actual = clone(first.state);
  actual.queue.push('J');
  const retained = C.follow(actual, next, advice);
  assert(retained);
  assert.equal(retained.conditionalActivated, true);
  assert.equal(retained.projectedPC, true);
  assert.equal(retained.proof.length, 7);
  let current = actual,
    progress = next;
  for (const step of retained.proof) {
    const r = R.replay(current, step.actions);
    assert(r.valid);
    assert.equal(r.events.length, 1);
    progress = P.count(progress, r.events[0], r.state);
    current = r.state;
  }
  assert.equal(progress.pcs, 3);
  assert.equal(progress.locks, 30);
  assert.equal(progress.lines, 12);
  assert(C.empty(current.board));
  for (const mutate of [
    (s) => (s.queue[5] = 'I'),
    (s) => (s.queue[0] = 'O'),
    (s) => (s.hold = 'T'),
    (s) => s.streamCursor++,
    (s) => (s.canHold = false),
    (s) => (s.board[0] = 'X.........'),
    (s) => s.active.x++,
  ]) {
    const wrong = clone(actual);
    mutate(wrong);
    assert.equal(C.follow(wrong, next, advice), null);
  }
  assert.equal(
    C.follow(actual, { ...next, cycleLocks: next.cycleLocks + 1 }, advice),
    null,
  );
  assert.equal(
    C.follow(actual, { ...next, cycleLines: next.cycleLines + 1 }, advice),
    null,
  );
  const matching = advice.conditionalProofs.findIndex(
    (p) => p[0].before.queue.join('') === actual.queue.join(''),
  );
  assert(matching >= 0);
  const corrupted = clone(advice);
  corrupted.conditionalProofs[matching][0].actions = ['TELEPORT'];
  assert.equal(C.follow(actual, next, corrupted), null);
  const duplicate = clone(advice);
  duplicate.conditionalProofs.push(
    clone(duplicate.conditionalProofs[matching]),
  );
  assert.equal(C.follow(actual, next, duplicate), null);
});
