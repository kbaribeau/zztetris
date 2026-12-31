'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const R = require('../st-rules'),
  M = require('../st-mirror'),
  B = require('../st-bag'),
  F = require('../st-fixtures');
const mirror = (fn) => R.withCoordinates(true, fn),
  normal = (fn) => R.withCoordinates(false, fn);
const sortCells = (cells) => cells.sort(([x, y], [u, v]) => y - v || x - u);
const types = 'IJLOSTZ',
  actions = ['L', 'R', 'CW', 'CCW', 'R180', 'SD', 'HD', 'HOLD'];
const copy = (x) => JSON.parse(JSON.stringify(x));

test('mirror: every anchor, rotation, bag bit and piece tape is reversible', () => {
  assert.equal([...types].map(M.piece).join(''), 'ILJOZTS');
  assert.deepEqual(actions.map(M.action), [
    'R',
    'L',
    'CCW',
    'CW',
    'R180',
    'SD',
    'HD',
    'HOLD',
  ]);
  for (const type of types)
    for (let rotation = 0; rotation < 4; rotation++) {
      const a = {
        type,
        x: 2,
        y: 24,
        rotation,
        lastRotation: { from: (rotation + 1) % 4, to: rotation, kickIndex: 3 },
      };
      assert.deepEqual(M.pose(M.pose(a)), a);
      assert.deepEqual(
        R.cells(M.pose(a)),
        sortCells(R.cells(a).map(([x, y]) => [9 - x, y])),
      );
    }
  const s = R.createState({
    active: 'L',
    hold: 'Z',
    queue: [...'JIZTO'],
    bag: B.fromObserved({ observed: [...'JSI'] }),
  });
  s.board[39] = '.ILJOTSZX#';
  const raw = copy(s),
    flipped = M.position(s);
  assert.equal(flipped.board[39], '#XSZTOLJI.');
  assert.deepEqual(flipped.bag, B.fromObserved({ observed: [...'LZI'] }));
  for (const type of types)
    assert.deepEqual(
      M.position({ ...s, bag: B.consume(s.bag, type) }).bag,
      B.consume(flipped.bag, M.piece(type)),
    );
  assert.deepEqual(M.position(flipped), raw);
  assert.deepEqual(s, raw);
});

test('mirror: physical anchor on spawn, Hold, next lock and blocked T access; nested scopes restore after throws', () => {
  for (const type of types)
    assert.deepEqual(
      mirror(() => M.pose(R.spawn(type))),
      R.spawn(M.piece(type)),
    );
  const board = R.emptyBoard();
  board[19] = '......X...';
  const s = R.createState({
    board,
    active: { ...R.spawn('O'), x: 0, y: 28 },
    queue: ['T', 'J'],
  });
  for (const action of ['HOLD', 'HD']) {
    assert.equal(R.move(s, action).topOut, false);
    const projected = mirror(() => R.move(s, action));
    assert.equal(projected.topOut, true);
    assert.deepEqual(M.position(projected), R.move(M.position(s), action));
  }
  const access = mirror(() => R.tDoubleAccess(board));
  assert.equal(access.reachable, false);
  assert.equal(access.visited, 0);
  assert.throws(
    () =>
      R.withQueries(() =>
        mirror(() => {
          assert.equal(R.spawn('J').x, 4);
          assert.equal(
            normal(() => R.spawn('J').x),
            3,
          );
          throw Error('cancelled');
        }),
      ),
    /cancelled/,
  );
  assert.equal(R.spawn('J').x, 3);
});

test('mirror: movement frontier keeps normal order where reachable and never fakes a fresh spawn', () => {
  for (const type of types) {
    const fresh = () =>
      R.createState({ active: type, hold: 'J', queue: [...'TSOIZL'] });
    const projected = mirror(fresh);
    const found = mirror(() => R.placements(projected));
    const stock = R.placements(fresh());
    assert.deepEqual(
      found.placements.map((p) => p.event),
      stock.placements.map((p) => p.event),
    );
    for (const p of found.placements) {
      const path = p.witness.map(M.action);
      const actual = R.replay(M.position(projected), path);
      assert.ok(actual.valid);
      assert.deepEqual(actual.state, M.position(p.state));
      assert.equal(actual.state.revision, projected.revision + path.length);
      assert.ok(!path.join(',').includes('R,L'));
    }
    const straight = found.placements.find(
      (p) =>
        !p.hold && p.target.x === projected.active.x && p.target.rotation === 0,
    );
    assert.deepEqual(straight.witness, ['HD']);
  }
  const board = R.emptyBoard();
  board[19] = '...X......';
  const fresh = mirror(() => R.createState({ active: 'T', board }));
  assert.equal(
    mirror(() => R.move(fresh, 'L')),
    fresh,
  );
  assert.equal(R.fits(board, R.spawn('T')), false);
  for (const s of [
    fresh,
    { ...fresh, board: R.emptyBoard(), active: { ...fresh.active, y: 18 } },
  ]) {
    const p = mirror(() => R.placements(s, { maxNodes: 1 })).placements[0];
    assert.deepEqual(p.witness, ['HD']);
    assert.deepEqual(M.position(p.state), R.move(M.position(s), 'HD'));
  }
});

// A high public board from 4019463593 D287. No seed, private tape or result
// is sent to the worker. Some extra starts only work in the reflected frame.
test('mirror: offset-only spawns stay legal without displacing a shared seven-lock route', () => {
  const freshWorker =
    require('../scripts/lib/st-simulation.cjs').workerPlanner();
  const source = require('./fixtures/st-mirror-spawn.json');
  const query = { ...copy(source), type: 'plan', id: 1 };
  const stock = freshWorker(query);
  const s = query.observation;
  s.active = mirror(() => R.spawn(s.active.type));
  const projected = freshWorker({ ...query, mirrored: true });
  assert.equal(stock.continuation.length, 7);
  assert.deepEqual(
    projected.continuation.map((p) => p.event),
    stock.continuation.map((p) => p.event),
  );
  assert.ok(M.verified(s, projected));
  const extra = mirror(() =>
    R.placements(R.createState(s)).placements.filter((p) =>
      R.requiresOffsetSpawn(p.state),
    ),
  );
  assert.ok(extra.length > 0);
  for (const p of extra) {
    const real = R.replay(M.position(s), p.witness.map(M.action));
    assert.ok(real.valid && !real.state.topOut);
    assert.deepEqual(real.state.active, R.spawn(real.state.active.type));
    assert.equal(R.fits(p.state.board, R.spawn(p.state.active.type)), false);
  }
});

test('mirror: the real 180 kick winner need not reflect the original 180 destination', () => {
  const board = R.emptyBoard();
  board[30] = '...X......';
  board[28] = '....X.....';
  const s = R.createState({ board, active: { ...R.spawn('L'), y: 27 } });
  assert.deepEqual(R.validate(s), []);
  const stock = R.move(s, 'R180').active,
    physical = R.move(M.position(s), 'R180').active;
  assert.equal(stock.lastRotation.kickIndex, 4);
  assert.equal(physical.lastRotation.kickIndex, 4);
  assert.notEqual(M.pose(stock).x, physical.x);
  assert.deepEqual(
    mirror(() => M.pose(R.move(s, 'R180').active)),
    physical,
  );
});

test('mirror: full, mini and no spin depend on native rotation evidence, including a fifth kick', () => {
  const board = R.emptyBoard();
  board[36] = '...#.#....';
  board[38] = '...#......';
  for (const [lastRotation, spin] of [
    [null, 'none'],
    [{ from: 1, to: 2, kickIndex: 0 }, 'mini'],
    [{ from: 1, to: 2, kickIndex: 4 }, 'full'],
    [{ from: 0, to: 2, kickIndex: 4 }, 'mini'],
  ]) {
    const a = { type: 'T', x: 3, y: 35, rotation: 2, lastRotation };
    assert.equal(R.spin(M.board(board), M.pose(a)), spin);
    assert.equal(R.spin(board, a), spin);
  }
});

test('mirror: native differential after every legal input across wall, high, grounded and rotated poses', () => {
  let tested = 0;
  const boards = [
    R.emptyBoard(),
    F.get('direct-double').observation.board,
    F.get('marathon-rebuild').observation.board,
  ];
  for (const board of boards)
    for (const type of types)
      for (let rotation = 0; rotation < 4; rotation++)
        for (const x of [-2, -1, 0, 3, 6, 7, 8, 9])
          for (const y of [17, 24, 32, 36, 37, 38]) {
            const active = { type, x, y, rotation, lastRotation: null };
            if (!R.fits(board, active)) continue;
            const s = R.createState({
              board,
              active,
              hold: 'L',
              queue: [...'ZIOJST'],
            });
            const p = M.position(s);
            for (const input of actions) {
              const native = R.move(p, input),
                projected = mirror(() => R.move(s, M.action(input)));
              assert.equal(native === p, projected === s);
              assert.deepEqual(M.position(projected), native);
              tested++;
            }
          }
  assert.ok(tested > 5000);
});

test('mirror: each orientation discovers the same physical outcomes, including targeted spins and held roots', () => {
  const signature = (p) =>
    JSON.stringify([
      p.event,
      p.state.hold,
      p.state.queue,
      p.state.streamCursor,
    ]);
  for (const name of [
    'direct-double',
    'held-t-double',
    'empty-hold',
    'actual-pose-double',
  ]) {
    const observation = F.get(name).observation;
    const s = R.createState(observation);
    s.active = mirror(() => R.spawn(s.active.type));
    if (name === 'actual-pose-double') s.active = observation.active;
    const physical = M.position(s);
    const projected = mirror(() => R.placements(s)),
      native = R.placements(physical);
    assert.ok(projected.complete && native.complete);
    const matched = new Set();
    for (const p of projected.placements) {
      const proof = R.replay(physical, p.witness.map(M.action));
      assert.ok(proof.valid);
      assert.deepEqual(proof.state, M.position(p.state));
      matched.add(signature({ event: proof.events[0], state: proof.state }));
    }
    assert.deepEqual(matched, new Set(native.placements.map(signature)));
    const candidates = projected.placements.filter(
      (p) => p.event.spin === 'full' && p.event.lines === 2,
    );
    if (name === 'direct-double' || name === 'held-t-double')
      assert.ok(candidates.length);
    const targets = [...candidates, ...projected.placements.slice(0, 3)].map(
      (p) => ({ ...p.target, spin: p.event.spin }),
    );
    const directed = mirror(() => R.targetedPlacements(s, targets));
    assert.ok(directed.placements.length);
    for (const p of directed.placements)
      assert.deepEqual(
        R.replay(physical, p.witness.map(M.action)).state,
        M.position(p.state),
      );
    if (candidates.length)
      assert.ok(
        directed.placements.some(
          (p) => p.event.spin === 'full' && p.event.lines === 2,
        ),
      );
  }
});

test('mirror: hypothetical T access and actual native spin search agree across all ST boards', () => {
  for (const f of F.list) {
    const board = f.observation.board;
    const access = mirror(() => R.tDoubleAccess(board));
    const physical = R.createState({
      board: M.board(board),
      active: 'T',
      canHold: false,
    });
    const native = R.placements(physical, { allowHold: false });
    assert.ok(native.complete);
    assert.equal(
      access.reachable,
      native.placements.some(
        (p) => p.event.spin === 'full' && p.event.lines === 2,
      ),
      f.id,
    );
    if (access.reachable) {
      const played = R.replay(physical, access.witness.map(M.action));
      assert.ok(played.valid);
      assert.equal(played.events[0].spin, 'full');
      assert.equal(played.events[0].lines, 2);
    }
  }
});

test('mirror: switching sides cannot reuse fresh-spawn partner or roof proofs from the other side', () => {
  const S = require('../st-structure'),
    A = require('../st-access');
  for (const board of [
    R.emptyBoard(),
    F.get('direct-double').observation.board,
    F.get('held-t-double').observation.board,
  ]) {
    const check = () => {
      const center = S.geometry(board).center.completions,
        left = S.leftSubstitutes(board).map((route) => route.steps[0]);
      const access = A.access(board, [[0, 39]]);
      const rows = [...center, ...left, ...access.witnesses];
      assert.ok(rows.length);
      for (const p of rows) {
        const s = R.createState({ board, active: p.piece, canHold: false });
        const played = R.replay(s, p.witness);
        assert.ok(played.valid);
        assert.deepEqual(played.events[0].target, p.target);
      }
      return rows;
    };
    const initial = normal(check);
    const switched = mirror(check);
    assert.deepEqual(normal(check), initial);
    S.clearCache();
    A.clearCache();
    assert.deepEqual(mirror(check), switched);
    assert.deepEqual(normal(check), initial);
  }
});

test('mirror: Buri 06 opening keeps the target by changing inputs and rejects invalid later steps', () => {
  const opening = require('../st-opening-sources');
  const bag = [...'TZILJSO'];
  const start = () =>
    R.createState({
      active: bag[0],
      queue: bag.slice(1),
      streamCursor: 1,
      bag: B.fromObserved({ observed: bag, startPhase: 0 }),
    });
  const normalPath = opening.solve(start()).candidate.steps;
  const s = mirror(start),
    canonical = mirror(() => opening.solve(s)).candidate.steps;
  assert.ok(canonical.length >= 5);
  assert.deepEqual(
    canonical.map((p) => p.event),
    normalPath.map((p) => p.event),
  );
  assert.notDeepEqual(canonical[0].witness, normalPath[0].witness);
  const advice = { ...canonical[0], continuation: canonical };
  assert.ok(M.verified(s, advice));
  const physical = M.position(s);
  assert.notDeepEqual(
    R.replay(physical, normalPath[0].witness.map(M.action)).events[0],
    M.event(normalPath[0].event),
  );
  for (const mutate of [
    (p) => (p.event.spin = 'full'),
    (p) => (p.board[39] = '..........'),
    (p) => (p.hold = !p.witness.includes('HOLD')),
    (p) => (p.holdCount = 3),
    (p) => (p.witness = ['HD']),
    (p) => p.target.x++,
  ]) {
    const corrupted = copy(advice);
    mutate(corrupted.continuation[1]);
    assert.equal(M.verified(s, corrupted), false);
  }
});

test('mirror: coach instructions use physical names, sides and columns', () => {
  assert.equal(
    M.message(
      'Place Z on the Right in the Pocket (column 10). Keep SL in Center (columns 5–7) and J in the Left.',
    ),
    'Place S on the Left in the Pocket (column 1). Keep ZJ in Center (columns 4–6) and L in the Right.',
  );
  assert.equal(
    M.message('Extra Z · non-Right · CW · c7 · ST'),
    'Extra S · non-Left · CCW · c4 · ST',
  );
});
