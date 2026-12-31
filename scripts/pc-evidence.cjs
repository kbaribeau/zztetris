'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const L = require('../lab-player');
const C = require('../pc-coach');
const root = path.resolve(__dirname, '..');
const seeds = Object.freeze([
  123, 617, 20261230, 123456789, 362436069, 521288629, 88675123, 5783321,
  6615241, 987654321, 135791357, 246802468, 314159265, 271828182, 161803398,
  141421356, 173205080, 223606797, 244948974, 264575131,
]);
const dependencies = Object.freeze([
  'st-rules.js',
  'lab-player.js',
  'pc-coach.js',
  'pc-practice.js',
  'pc-worker.js',
  'pc-lab.js',
  'pc-lab.html',
  'scripts/simulate-pc.cjs',
  'scripts/pc-evidence.cjs',
]);
const schema = 'pc-four-line-primary-v1';
const policy = Object.freeze({
  id: 'pc-visible-native-revealed-finish-v8',
  rules: R.PROFILE.id,
  generator: 'lcg32-1664525-1013904223-fisher-yates-IJLOSTZ-v1',
  preview: 6,
  hold: 'unlimited-swap',
  start: 'empty',
  count: 'actual-empty-board-after-ten-locks-and-four-aggregate-rows',
  capPCs: 7,
  capLocks: 70,
  capDecisions: 79,
  limits: C.limits,
  oracle: 'unknown-unless-separately-complete',
});
const hash = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const jsonHash = (obj) => hash(JSON.stringify(obj));
const clone = (obj) => JSON.parse(JSON.stringify(obj));
function source() {
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const files = Object.fromEntries(
    dependencies.map((p) => [p, hash(fs.readFileSync(path.join(root, p)))]),
  );
  let dirty = git('status', '--porcelain', '--untracked-files=no') !== '';
  for (const p of dependencies) {
    try {
      if (
        hash(
          execFileSync('git', ['show', `HEAD:${p}`], {
            cwd: root,
            stdio: ['ignore', 'pipe', 'ignore'],
          }),
        ) !== files[p]
      )
        dirty = true;
    } catch {
      dirty = true;
    }
  }
  return {
    commit: git('rev-parse', 'HEAD'),
    tree: git('rev-parse', 'HEAD^{tree}'),
    dirty,
    files,
    fingerprint: jsonHash(files),
  };
}
// Independent deterministic input reader. It is audit-only; never sent to advice.
function inputStream(seed) {
  let rng = seed,
    bag = [],
    observed = [];
  function draw() {
    if (!bag.length)
      bag = L.bag(() => {
        rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
        return rng / 4294967296;
      });
    const p = bag.shift();
    observed.push(p);
    return p;
  }
  return {
    draw,
    identity: () => ({
      seed,
      algorithm: policy.generator,
      drawn: observed.length,
      bagIndex: Math.floor(observed.length / 7),
      bagOffset: observed.length % 7,
      rngState: rng,
      remainingBag: bag.slice(),
      observed: observed.slice(),
      sha256: jsonHash(observed),
    }),
  };
}
function inputIdentity(seed, drawn) {
  const stream = inputStream(seed);
  for (let i = 0; i < drawn; i++) stream.draw();
  return stream.identity();
}
function summarize(rows) {
  const values = rows.map((r) => r.pcs).sort((a, b) => a - b),
    n = rows.length;
  return {
    games: n,
    mean: n ? values.reduce((a, b) => a + b, 0) / n : 0,
    median: n
      ? (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2
      : 0,
    min: n ? values[0] : 0,
    reaches: Object.fromEntries(
      [1, 2, 7].map((k) => [k, values.filter((x) => x >= k).length]),
    ),
    capped: rows.filter((r) => r.stop === 'pc-cap').length,
    stops: rows.reduce((a, r) => ((a[r.stop] = (a[r.stop] || 0) + 1), a), {}),
    locks: rows.reduce((n, r) => n + r.locks, 0),
    lines: rows.reduce((n, r) => n + r.lines, 0),
    controls: rows.reduce(
      (n, r) => n + r.trace.reduce((n, t) => n + t.actions.length, 0),
      0,
    ),
  };
}
function work(advice) {
  return {
    attempts: advice.attempts || 0,
    depth: advice.depth || 0,
    capped: !!advice.capped,
    nativeNodes: advice.nativeWork || 0,
    coverageAttempts: advice.coverageWork || 0,
    proofPaths: advice.checkedPaths || 0,
    finishAttempted: !!advice.finishAttempted,
    finishRecovered: !!advice.finishRecovered,
    nativeDepth: advice.provedDepth || 0,
    provedPC: !!advice.projectedPC,
    retained: !!advice.retained,
    conditionalCases: advice.conditionalProofs?.length || 0,
    conditionalActivated: !!advice.conditionalActivated,
    setupCases: advice.setupCases || 0,
    setupSwitch: !!advice.setupSwitch,
    setupLower: advice.setupLower || 0,
    setupOriginalUpper: advice.setupOriginalUpper || 0,
    setupUnknown: advice.setupUnknown || 0,
  };
}
function verifyEpisode(
  row,
  cap = policy.capPCs,
  { terminal = true, policyReplay = true } = {},
) {
  assert(
    Number.isInteger(row.seed) && row.seed >= 0 && row.seed <= 0xffffffff,
    'seed',
  );
  assert(
    Array.isArray(row.trace) && row.trace.length <= cap * 11 + 2,
    'decision cap',
  );
  const stream = inputStream(row.seed),
    draw = stream.draw;
  let state = R.createState({
    active: draw(),
    streamCursor: 1,
    queue: Array.from({ length: 6 }, draw),
  });
  let score = {
    locks: 0,
    lines: 0,
    pcs: 0,
    cycleLocks: 0,
    cycleLines: 0,
    failed: false,
  };
  assert.deepEqual(
    row.initial,
    { state, input: stream.identity() },
    'empty initial inputs',
  );
  const boundaries = [];
  let retained = null;
  for (const [i, t] of row.trace.entries()) {
    assert(
      score.pcs < cap && !score.failed && !state.topOut,
      'actions after stop',
    );
    assert.deepEqual(t.before, state, `before ${i}`);
    assert(
      Array.isArray(t.actions) &&
        t.actions.length > 0 &&
        t.actions.length <= 16002,
      'actions',
    );
    const expectedAdvice = policyReplay
      ? retained || C.decide(state, score)
      : null;
    if (policyReplay) {
      assert(
        ['supported', 'reveal'].includes(expectedAdvice.kind),
        'coach did not support this move',
      );
      assert.deepEqual(t.actions, expectedAdvice.actions, 'coach actions');
      assert.deepEqual(t.target, expectedAdvice.target || null, 'coach target');
      assert.deepEqual(t.work, work(expectedAdvice), 'coach work/proof');
    }
    let events = [];
    for (const [j, action] of t.actions.entries()) {
      const next = R.move(state, action);
      assert.notStrictEqual(next, state, `illegal input ${i}/${j}`);
      assert(!next.topOut, 'top-out');
      state = next;
      if (state.lastEvent) {
        assert.equal(j, t.actions.length - 1, 'lock must end recommendation');
        events.push(clone(state.lastEvent));
        score.locks++;
        score.lines += state.lastEvent.lines;
        score.cycleLocks++;
        score.cycleLines += state.lastEvent.lines;
        const empty = state.board.every((r) => r === '..........');
        if (score.cycleLocks === 10 && score.cycleLines === 4 && empty) {
          score.pcs++;
          boundaries.push({
            decision: i,
            lock: score.locks,
            lines: score.lines,
            pc: score.pcs,
          });
          score.cycleLocks = 0;
          score.cycleLines = 0;
        } else if (
          score.cycleLocks >= 10 ||
          score.cycleLines >= 4 ||
          (score.cycleLines > 0 && empty)
        )
          score.failed = true;
      }
      while (state.queue.length < 6) state.queue.push(draw());
    }
    if (!events.length)
      assert.deepEqual(t.actions, ['HOLD'], 'only reveal may be lock-free');
    assert(events.length <= 1, 'multiple locks');
    assert.deepEqual(t.events, events, 'native events');
    if (events.length)
      assert.deepEqual(t.target, events[0].target, 'native target');
    else assert.equal(t.target, null, 'reveal target');
    assert.deepEqual(t.after, state, `after ${i}`);
    assert.deepEqual(t.score, score, `score ${i}`);
    assert(score.locks <= cap * 10, 'lock cap');
    if (policyReplay) retained = C.follow(state, score, expectedAdvice);
  }
  assert.deepEqual(
    row.final,
    { state, score, input: stream.identity() },
    'final state/input identity',
  );
  assert.deepEqual(row.boundaries, boundaries, 'PC boundaries');
  for (const k of ['pcs', 'locks', 'lines'])
    assert.equal(row[k], score[k], `total ${k}`);
  assert.equal(row.replay, 'pass');
  if (score.pcs === cap) assert.equal(row.stop, 'pc-cap');
  else if (score.failed) assert.equal(row.stop, 'failed-cycle');
  else if (row.trace.length === cap * 11 + 2)
    assert.equal(row.stop, 'decision-cap');
  else {
    assert(
      [
        'no-geometric-continuation',
        'search-cap',
        'no-native-continuation',
        'native-search-cap',
        'outside-four-line-field',
      ].includes(row.stop),
      'unknown terminal',
    );
    if (terminal) {
      const a = C.decide(state, score);
      assert.equal(a.kind, 'abstain', 'premature stop');
      assert.equal(row.stop, a.reason, 'terminal reason');
    }
  }
  return {
    seed: row.seed,
    pcs: row.pcs,
    locks: row.locks,
    lines: row.lines,
    stop: row.stop,
    boundaries,
    inputsSha256: row.final.input.sha256,
    traceSha256: jsonHash(row.trace),
    replay: 'pass',
    policyReplay: policyReplay ? 'pass' : 'not-run',
  };
}
function verifyPrimary(packet) {
  assert.equal(packet.schema, schema, 'schema');
  assert.equal(packet.complete, true, 'incomplete panel');
  assert.deepEqual(packet.policy, policy, 'policy/limits');
  assert.deepEqual(packet.seeds, seeds, 'frozen seed order');
  assert.equal(packet.rows.length, 20, 'fixed20');
  assert.equal(packet.runtime.node, 'v24.22.0', 'pinned runtime');
  const actual = source();
  assert.equal(actual.dirty, false, 'dirty verifier checkout');
  assert.deepEqual(packet.source, actual, 'exact source identity');
  const rows = packet.rows.map((r, i) => {
    assert.equal(r.seed, seeds[i], 'row order');
    return verifyEpisode(r);
  });
  assert.deepEqual(packet.summary, summarize(packet.rows), 'summary');
  return {
    schema: 'pc-four-line-verification-v1',
    source: actual,
    policy,
    complete: true,
    primarySha256: jsonHash(packet),
    summary: packet.summary,
    rows,
  };
}
module.exports = {
  seeds,
  dependencies,
  schema,
  policy,
  hash,
  jsonHash,
  source,
  clone,
  inputIdentity,
  summarize,
  work,
  verifyEpisode,
  verifyPrimary,
};
