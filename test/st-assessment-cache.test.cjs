'use strict';
const { SEARCH_TIME_MS } = require('../st-coach-config');
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const R = require('../st-rules'),
  S = require('../st-structure'),
  P = require('../st-planner'),
  F = require('../st-fixtures');
const source = fs.readFileSync(require.resolve('../st-planner.js'), 'utf8');
// Only the test realm can call nodeFor or supply rules for a nested plan.
function load(rules = R) {
  const module = { exports: {} };
  assert.equal(
    source.split('return Object.freeze({').length,
    2,
    'review the private export seam after a planner refactor',
  );
  const text = source.replace(
    'return Object.freeze({',
    'return Object.freeze({nodeFor,',
  );
  vm.runInNewContext(text, {
    module,
    require: (id) =>
      id === './st-rules.js' ? rules : require(id.replace('./', '../')),
    Date,
    performance,
  });
  return module.exports;
}
// Normalize realm prototypes without changing primitive values such as -0.
const plain = (value) =>
  Array.isArray(value)
    ? Array.from(value, plain)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value).map(([key, child]) => [key, plain(child)]),
        )
      : value;
const freeze = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const boards = () => [
  R.emptyBoard(),
  ...F.list.map((f) => f.observation.board),
];

test('st-assessment/exact full facts preserve scalar identity, ordering and frozen input', () => {
  const read = load().assess;
  for (const board of boards()) {
    freeze(board);
    const before = board.join(''),
      expected = P.assess(board);
    assert.deepEqual(
      expected.heights,
      Array.from({ length: 10 }, (_, x) => {
        const first = board.findIndex((row) => row[x] !== '.');
        return first < 0 ? 0 : 40 - first;
      }),
    );
    assert.deepEqual(plain(read(board)), expected);
    assert.deepEqual(plain(read(board.slice())), expected);
    assert.equal(board.join(''), before);
  }
});

test('st-assessment/candidates own independent nested facts', () => {
  const board = F.get('direct-double').observation.board,
    read = P.assess,
    a = read(board),
    b = read(board.slice()),
    expected = plain(a);
  assert.notEqual(a, b);
  assert.notEqual(a.heights, b.heights);
  assert.notEqual(a.right, b.right);
  assert.notEqual(a.obligations, b.obligations);
  a.heights[0] = 99;
  a.channel.height = 99;
  a.center.profile[0] = 99;
  a.sealedCells.push([99, 99]);
  a.assumptions.push('changed');
  a.structure = { unrelated: true };
  assert.ok(a.right.slots.length);
  a.right.slots[0].x = 99;
  a.obligations[0].demands.push('BAD');
  a.obligations[0].at[0] = 99;
  assert.deepEqual(plain(b), expected);
  assert.deepEqual(read(board), expected);
  const colored = board.map((row) => row.replace(/[^.]/g, 'I'));
  const alternate = read(freeze(colored));
  assert.deepEqual(alternate.heights, expected.heights);
  alternate.heights[0] = 99;
  assert.deepEqual(read(colored.slice()), plain(load().assess(colored)));
  assert.deepEqual(read(board), expected);
});

test('st-assessment/same-board candidates retain independent phase and supply annotations', () => {
  const api = load(),
    state = P.observe(require('./support/st-user-o-partner-phase.json')),
    next = R.move(state, 'HD');
  const placement = () => ({
    state: R.createState(next),
    event: plain(next.lastEvent),
    target: plain(next.lastEvent.target),
    witness: ['HD'],
    hold: false,
    holdCount: 0,
  });
  // createState intentionally clears lastEvent; nodeFor uses the supplied event.
  const normal = S.notchPattern(state.board),
    alternate = {
      status: 'established',
      anchorRow: 27,
      protectedRows: [27, 24, 21, 18, 15, 12, 9, 6, 3, 0],
      blockedRows: [],
    };
  const results = [];
  for (const notches of [normal, alternate])
    for (const emptySupply of [false, true]) {
      const initial = { ...P.assess(state.board), state, notches },
        a = placement();
      if (emptySupply) {
        a.state = {
          ...a.state,
          active: null,
          hold: null,
          queue: [],
          bag: null,
        };
      }
      results.push(api.nodeFor(a, null, initial, 0));
    }
  assert.equal(results.length, 4);
  const snapshots = results.map(plain);
  results[0].assessment.structure.center.profile[0] = 99;
  results[0].assessment.obligations.push({ kind: 'mutated' });
  for (let i = 1; i < results.length; i++)
    assert.deepEqual(plain(results[i]), snapshots[i]);
  assert.notDeepEqual(
    snapshots[0].assessment.structure.supply,
    snapshots[1].assessment.structure.supply,
  );
  assert.notDeepEqual(snapshots[0].notches, snapshots[2].notches);
});

test('st-assessment/a nested plan leaves the outer and next decisions intact', () => {
  const options = {
    depth: 3,
    width: 8,
    maxNodes: 45000,
    timeMs: SEARCH_TIME_MS,
    now: () => 0,
  };
  const facts = ({ target, witness, continuation, assessment }) => {
    assert.ok(target);
    return plain({ target, witness, continuation, assessment });
  };
  const outer = F.get('center-j').observation,
    inner = F.get('direct-double').observation;
  const expected = facts(P.plan(outer, options)),
    expectedNested = facts(P.plan(inner, options));
  let started = false,
    nested;
  const api = load({
    ...R,
    placements(state, settings) {
      if (!started) {
        started = true;
        nested = facts(api.plan(inner, options));
      }
      return R.placements(state, settings);
    },
  });
  assert.deepEqual(facts(api.plan(outer, options)), expected);
  assert.deepEqual(nested, expectedNested);
  assert.deepEqual(facts(api.plan(outer, options)), expected);
});
