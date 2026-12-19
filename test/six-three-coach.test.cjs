const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const C = require('../six-three-coach');
const state = (
  board = R.emptyBoard(),
  active = 'I',
  queue = ['I', 'I', 'O', 'S', 'T', 'Z'],
) => R.createState({ board, active, queue, rules: R.PROFILE.id });
function banks(left, right) {
  const b = R.emptyBoard();
  for (let y = 0; y < 40; y++)
    b[y] = Array.from({ length: 10 }, (_, x) =>
      x === 6 ? '.' : y >= 40 - (x < 6 ? left : right) ? 'X' : '.',
    ).join('');
  return b;
}
test('6–3 coach: equal-volume balanced banks rank above a tall uneven allocation', () => {
  const a = C.features(state(banks(3, 3))),
    b = C.features(state(banks(4, 1)));
  assert(a.cost < b.cost);
  assert.equal(a.balance, 0);
  assert(a.headroom > b.headroom);
});
test('6–3 coach: absolute headroom matters even when the banks are balanced', () => {
  assert(
    C.features(state(banks(3, 3))).cost < C.features(state(banks(15, 15))).cost,
  );
});
test('6–3 coach: blocked well abstains without search; manual clear restores layout', () => {
  const b = R.emptyBoard();
  b[39] = '....JJJJJJ';
  const s = state(b, { type: 'I', x: 0, y: 20, rotation: 0 });
  const a = C.decide(s);
  assert.equal(a.reason, 'blocked-well');
  assert.equal(a.metrics.nodes, 0);
  assert(C.validLayout(R.move(s, 'HD')));
});
test('6–3 coach: bounded absence is explicit, not an impossibility claim', () => {
  assert.equal(C.decide(state(), { maxNodes: 0 }).reason, 'budget');
  const a = C.decide(state(), { maxNodes: 1 });
  assert.equal(a.kind, 'abstain');
});
test('6–3 coach: surplus I can build a bank with native replay and no fabricated refill', () => {
  const s = state(),
    original = JSON.stringify(s),
    a = C.decide(s);
  assert.equal(a.kind, 'supported');
  const v = C.check(s, a);
  assert(v.valid);
  assert.equal(v.events[0].type, 'I');
  assert.equal(v.events[0].lines, 0);
  assert(v.events[0].cells.every(([x]) => x !== 6));
  assert(C.validLayout(v.state));
  assert(a.metrics.nodes + a.metrics.replayActions <= C.DEFAULTS.maxNodes);
  assert.equal(JSON.stringify(s), original);
  assert(!C.check(s, { ...a, path: a.path.slice(0, 1) }).valid);
  assert(!C.check({ ...s, hold: 'T' }, a).valid);
  assert(!C.check({ ...s, queue: ['Z', ...s.queue.slice(1)] }, a).valid);
  assert(!C.check(s, { ...a, target: { ...a.target, x: 9 } }).valid);
});
test('6–3 coach: clear credit uses actual I cells and all four pre-clear well rows', () => {
  const s = state(banks(4, 4));
  const a = C.decide(s);
  assert.equal(a.kind, 'supported');
  const v = C.check(s, a);
  assert(v.valid);
  const quad = v.events.find((e) => e.lines === 4);
  assert(C.eligibleClear(quad));
  assert(quad.cells.every(([x]) => x === 6));
  assert(C.validLayout(v.state));
  assert(
    !C.eligibleClear({
      ...quad,
      cells: quad.cells.map(([x, y]) => [9, y]),
    }),
  );
  assert(!C.eligibleClear({ ...quad, topOut: true }));
  assert(!C.eligibleClear({ ...quad, clearedRows: quad.clearedRows.slice(1) }));
  assert(!C.eligibleClear({ ...quad, lines: 1 }));
  assert(!C.eligibleClear({ ...quad, type: 'T', spin: 'full' }));
});
test('6–3 coach: a literal skim witness cannot be admitted', () => {
  const b = banks(1, 1),
    s = state(b);
  const w = ['R', 'CW', 'HD'];
  const v = R.replay(s, w);
  assert(v.valid);
  assert.equal(v.events[0].lines, 1);
  const root = C.decide(state());
  const a = {
    ...root,
    binding: JSON.stringify(C.publicState(s)),
    horizon: 2,
    path: [w, ['HD']],
    target: v.events[0].target,
  };
  assert.equal(C.check(s, a).reason, 'illegal-or-disallowed-lock');
});

test('6–3 UI: stale/invalid replies and watchdog cannot leak targets or disable manual play', async () => {
  const { withPage } = require('./support/page.cjs');
  await withPage('six-three.html', {}, (g) => {
    const workers = [];
    g.window.Worker = class {
      constructor() {
        workers.push(this);
      }
      postMessage(m) {
        this.message = m;
      }
      terminate() {
        this.terminated = true;
      }
    };
    g.element('#new').click();
    const old = workers.at(-1);
    g.element('[data-action="L"]').click();
    const current = workers.at(-1);
    old.onmessage({
      data: { id: old.message.id, advice: C.decide(old.message.state) },
    });
    assert.equal(g.element('#six-target').children.length, 0);
    current.onmessage({
      data: { id: current.message.id, advice: C.decide(current.message.state) },
    });
    assert.equal(g.element('#six-target').children.length, 4);
    g.element('[data-action="R"]').click();
    const malformed = workers.at(-1),
      a = C.decide(malformed.message.state);
    malformed.onmessage({
      data: {
        id: malformed.message.id,
        advice: { ...a, target: { ...a.target, x: 9 } },
      },
    });
    assert.equal(g.element('#six-target').children.length, 0);
    assert.match(g.element('#status').textContent, /validation-rejected/);
    g.element('[data-action="L"]').click();
    g.advance(5000);
    g.advance(1500);
    assert.match(g.element('#status').textContent, /worker-timeout/);
    assert(!g.element('[data-action="HD"]').disabled);
  });
});

test('6–3 coach: a closer average skyline cannot justify the literal O bridge over two holes', () => {
  const board = R.emptyBoard();
  board.splice(36, 4, 'JJJJJJ....', 'JJJJJJ....', 'JJJJJJ...L', 'JJJJJJ...L');
  const root = state(board, 'O', ['I', 'T', 'J', 'L', 'S', 'Z']);
  const flat = R.replay(root, ['R', 'R', 'R', 'HD']);
  const bridge = R.replay(root, ['R', 'R', 'R', 'R', 'HD']);
  for (const replay of [flat, bridge]) {
    assert(replay.valid);
    assert.equal(replay.events.length, 1);
    assert.equal(replay.events[0].type, 'O');
    assert.equal(replay.events[0].lines, 0);
    assert(C.validLayout(replay.state));
  }
  const heights = (s) =>
    [7, 8, 9].map((x) => {
      const y = s.board.findIndex((row) => row[x] !== '.');
      return y < 0 ? 0 : 40 - y;
    });
  assert.deepEqual(heights(flat.state), [2, 2, 2]);
  assert.deepEqual(heights(bridge.state), [0, 4, 4]);
  const a = C.features(flat.state),
    b = C.features(bridge.state);
  assert.equal(a.peak, b.peak);
  assert(b.balance < a.balance);
  assert.equal(a.holes, 0);
  assert.equal(b.holes, 2);
  assert(a.cost < b.cost);
});

test('6–3 horizon: six checked public locks never consult hidden tail fields', () => {
  const s = state();
  const a = C.decide(s);
  assert.equal(a.horizon, 6);
  assert.equal(a.path.length, 6);
  assert.equal(a.metrics.completedDepth, 6);
  assert(C.check(s, a).valid);
  assert.deepEqual(
    C.decide({ ...s, seed: 1, future: ['Z', 'Z', 'Z'], hiddenQueue: ['T'] }),
    a,
  );
  assert(!C.check(s, { ...a, horizon: 7 }).valid);
  assert(!C.check(s, { ...a, path: a.path.slice(0, 5) }).valid);
  const short = C.decide(state(R.emptyBoard(), 'I', ['O']));
  assert.equal(short.kind, 'abstain');
  assert(short.metrics.completedDepth < 6);
  assert.equal(C.decide(s, { depth: 7 }).reason, 'invalid-horizon');
});

test('6–3 horizon: matched two-lock control uses the same bounded policy and exact proof length', () => {
  const s = state(),
    a = C.decide(s, { depth: 2 });
  assert.equal(a.horizon, 2);
  assert.equal(a.path.length, 2);
  assert(C.check(s, a).valid);
  assert(a.metrics.nodes + a.metrics.replayActions <= C.DEFAULTS.maxNodes);
});
