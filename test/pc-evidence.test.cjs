'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawnSync } = require('node:child_process');
const E = require('../scripts/pc-evidence.cjs'),
  S = require('../scripts/simulate-pc.cjs');
let row;
function fixture() {
  return E.clone((row ||= S.run(123, 1)));
}
test('PC primary independent native audit counts actual PC and preserves supply across Hold', () => {
  const r = fixture(),
    v = E.verifyEpisode(r, 1);
  assert.equal(v.pcs, 1);
  assert.equal(v.locks, 10);
  assert.equal(v.lines, 4);
  assert.equal(r.initial.input.drawn, 7);
  assert.equal(r.final.input.drawn, 18);
  assert.equal(r.final.input.bagOffset, 4);
  assert.equal(r.boundaries.length, 1);
});
test('PC primary rejects altered actions, state, score, empty-board boundary and bag identity', () => {
  const changes = [
    (r) => r.trace[1].actions.push('HD'),
    (r) => (r.trace[1].actions[0] = 'INVALID'),
    (r) => (r.trace[2].before.board[39] = 'X.........'),
    (r) => (r.trace[2].after.hold = 'I'),
    (r) => r.trace[2].score.pcs++,
    (r) => r.pcs++,
    (r) => r.lines++,
    (r) => r.locks++,
    (r) => (r.boundaries[0].lock = 9),
    (r) => (r.boundaries[0].lines = 2),
    (r) => r.final.input.rngState++,
    (r) => (r.final.input.observed[0] = 'X'),
    (r) => r.final.input.remainingBag.reverse(),
    (r) => r.final.state.queue.reverse(),
    (r) => (r.initial.state.board[39] = 'X.........'),
    (r) => r.initial.input.seed++,
    (r) => (r.trace[1].target.x = 99),
    (r) => (r.trace[1].events[0].lines = 4),
    (r) => (r.stop = 'no-route'),
    (r) => (r.replay = 'unknown'),
  ];
  for (const change of changes) {
    const r = fixture();
    change(r);
    assert.throws(() => E.verifyEpisode(r, 1, { policyReplay: false }));
  }
});
test('PC top-level receipt rejects incomplete, wrong policy, seed order, runtime, source and count', () => {
  const base = {
    schema: E.schema,
    complete: true,
    policy: E.policy,
    seeds: E.seeds,
    rows: Array(20).fill({}),
    runtime: { node: 'v24.22.0' },
    source: {},
    summary: {},
  };
  const mutations = [
    (p) => (p.complete = false),
    (p) => (p.schema = 'other'),
    (p) => (p.policy.capPCs = 2),
    (p) => p.seeds.reverse(),
    (p) => p.rows.pop(),
    (p) => (p.runtime.node = 'v26.0.0'),
    (p) => (p.source.tree = 'wrong'),
  ];
  for (const mutate of mutations) {
    const p = E.clone(base);
    mutate(p);
    assert.throws(() => E.verifyPrimary(p));
  }
});
test('PC CLI --verify fails closed through actual entry point on incomplete primary', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-primary-'));
  try {
    const file = path.join(dir, 'incomplete.json');
    fs.writeFileSync(
      file,
      JSON.stringify({ schema: E.schema, complete: false }),
    );
    const r = spawnSync(
      process.execPath,
      ['scripts/simulate-pc.cjs', '--verify', file],
      { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' },
    );
    assert.equal(r.status, 1);
    assert.match(r.stderr, /incomplete panel/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('PC policy replay rejects a legal but unchosen control sequence that native replay alone accepts', () => {
  const r = fixture();
  r.trace[1].actions.unshift('L', 'R');
  r.trace[1].after.revision += 2;
  for (let i = 2; i < r.trace.length; i++) {
    r.trace[i].before.revision += 2;
    r.trace[i].after.revision += 2;
  }
  r.final.state.revision += 2;
  assert.equal(
    E.verifyEpisode(r, 1, { policyReplay: false }).policyReplay,
    'not-run',
  );
  assert.throws(() => E.verifyEpisode(r, 1), /coach actions/);
});

test('PC policy audit rejects forged hypothetical coverage or a falsely claimed setup switch', () => {
  for (const field of [
    'setupLower',
    'setupOriginalUpper',
    'setupUnknown',
    'setupSwitch',
    'conditionalCases',
    'conditionalActivated',
  ]) {
    const r = fixture(),
      step = r.trace.find((t) => t.work.setupCases > 0);
    assert(step);
    step.work[field] =
      typeof step.work[field] === 'boolean'
        ? !step.work[field]
        : step.work[field] + 1;
    assert.equal(
      E.verifyEpisode(r, 1, { policyReplay: false }).policyReplay,
      'not-run',
    );
    assert.throws(() => E.verifyEpisode(r, 1), /coach work\/proof/);
  }
});
