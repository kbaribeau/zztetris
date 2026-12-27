/* Development panel for empty-board Infinite TST. Never invokes the drill. */
'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  assert = require('node:assert/strict');
const R = require('../st-rules.js'),
  C = require('../infinite-tst-random.js'),
  S = require('../infinite-tst-simulation.js');
const hash = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex'),
  read = (p) => JSON.parse(fs.readFileSync(p)),
  save = (p, v) =>
    fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n', { flag: 'wx' });
const sources = () =>
  Object.fromEntries(
    [
      'st-rules.js',
      'lab-player.js',
      'infinite-tst-random.js',
      'infinite-tst-simulation.js',
      'scripts/simulate-infinite-tst.cjs',
      'scripts/infinite-tst-fixed20.json',
    ].map((name) => [
      name,
      hash(fs.readFileSync(path.join(__dirname, '..', name))),
    ]),
  );
const when = () => new Date().toISOString();
// Freeze parsed content as well as recording the exact source file.
// Formatting the cohort must not permit seed substitution or reordering.
const protocolFile = path.join(__dirname, 'infinite-tst-fixed20.json');
const fixedDigest =
  '3add4489c33ea6eee88f23067c173d10a56e9ff033bf37e6904cd841307dd6c9';
function validate(protocol) {
  assert.equal(
    hash(JSON.stringify(protocol)),
    fixedDigest,
    'Changed Infinite TST panel',
  );
  assert.equal(protocol.schema, 'infinite-tst-fixed20-v1');
  assert.equal(protocol.goal, 4);
  assert.equal(protocol.stretch, 8);
  assert.equal(protocol.maxLocks, 120);
  assert.equal(
    protocol.rng,
    'lcg32-1664525-1013904223-labplayer-fisher-yates-shift-v1',
  );
  assert.deepEqual(protocol.bounds, C.limits);
  assert.equal(protocol.seeds.length, 20);
  assert.equal(new Set(protocol.seeds).size, 20);
  for (const seed of protocol.seeds) S.generator(seed);
}
function episode(seed, protocol, file, verify) {
  const input = verify
    ? fs
        .readFileSync(file, 'utf8')
        .trimEnd()
        .split('\n')
        .map((v) => JSON.parse(v))
    : null;
  const draw = S.generator(seed),
    scores = [],
    phases = [],
    rightT = [],
    maxima = [],
    other = [];
  let state = S.initial(draw),
    locks = 0,
    peak = 0,
    stop = 'lock-cap',
    work = 0,
    elapsed = 0,
    decision = 0;
  const consume = (record) => {
    if (verify) assert.deepEqual(record, input[decision]);
    else
      fs.appendFileSync(file, JSON.stringify(record) + '\n', {
        flag: decision ? 'a' : 'wx',
      });
    decision++;
  };
  while (locks < protocol.maxLocks) {
    assert.equal(state.queue.length, 6);
    assert.deepEqual(R.validate(state), []);
    const publicState = R.createState(state),
      start = performance.now();
    // Recompute the recommendation in addition to replaying its inputs.
    // A legal witness alone cannot establish what the coach would say.
    const advice = C.decide(publicState, scores.length);
    const ms = verify ? input[decision].ms : performance.now() - start;
    assert.ok(Number.isFinite(ms) && ms >= 0);
    assert.ok(advice.work.attempts <= C.limits.maxVirtualAttempts);
    assert.ok(advice.work.visited <= C.limits.maxNativeNodes);
    assert.ok(advice.work.depth <= C.limits.maxDepth);
    elapsed += ms;
    work = Math.max(work, ms);
    const record = {
      lock: locks + 1,
      phase: scores.length % 4,
      state: publicState,
      advice,
      ms,
    };
    assert.deepEqual(publicState, R.createState(state));
    if (advice.kind === 'abstain') {
      stop = 'abstention';
      consume(record);
      break;
    }
    const next = S.lock(state, advice, draw),
      e = next.event;
    consume({ ...record, ...next });
    state = next.after;
    locks++;
    peak = Math.max(peak, next.pre.peak);
    maxima[scores.length] = Math.max(maxima[scores.length] || 0, next.pre.peak);
    if (e.type === 'T' && e.cells.every(([x]) => x >= 4)) rightT.push(locks);
    if (e.topOut) {
      stop = 'top-out';
      break;
    }
    if (e.lines && !C.full(e)) {
      other.push(locks);
      stop = 'non-Triple';
      break;
    }
    if (C.full(e)) {
      scores.push(locks);
      phases.push({
        triple: scores.length,
        lock: locks,
        rightT: rightT.length,
        peakThrough: peak,
        phasePeak: maxima[scores.length - 1],
        pre: next.pre,
        post: next.post,
        left: state.board
          .map((r) => r.slice(0, 4).replace(/[^.]/g, '#'))
          .join('')
          .replace(/^\.+/, ''),
      });
      if (scores.length === protocol.stretch) {
        stop = 'eight';
        break;
      }
    }
  }
  if (verify) assert.equal(input.length, decision);
  return {
    seed,
    locks,
    triples: scores.length,
    scores,
    other,
    rightT,
    peak,
    headroom: 20 - peak,
    phases,
    phasePeaks: maxima,
    final: S.right(state.board),
    stop,
    decisions: decision,
    elapsed,
    slowest: work,
    trace: hash(fs.readFileSync(file)),
  };
}
function main(args) {
  const verify = args[0] === '--verify',
    folder = args[1];
  if (args.length !== 2 || !folder || (!verify && args[0] !== '--out'))
    throw Error('Expected --out NEW_DIRECTORY or --verify DIRECTORY');
  const frozen = verify ? read(path.join(folder, 'plan.json')) : null;
  const protocol = read(protocolFile);
  const protocolHash = hash(fs.readFileSync(protocolFile));
  validate(protocol);
  if (verify) {
    assert.deepEqual(frozen.protocol, protocol);
    assert.equal(frozen.protocolHash, protocolHash);
    assert.equal(frozen.node, process.version);
  }
  const files = sources(),
    plan = verify
      ? frozen
      : {
          protocol,
          protocolHash,
          sources: files,
          node: process.version,
          start: when(),
        };
  if (!verify) {
    fs.mkdirSync(folder);
    save(path.join(folder, 'plan.json'), plan);
  }
  assert.deepEqual(files, plan.sources);
  const rows = [];
  for (const seed of protocol.seeds) {
    const row = episode(
      seed,
      protocol,
      path.join(folder, seed + '.jsonl'),
      verify,
    );
    rows.push(row);
    console.log(
      seed,
      row.triples,
      row.locks,
      row.stop,
      row.scores.join(','),
      row.peak,
      row.rightT.length,
    );
  }
  assert.deepEqual(files, sources());
  const result = {
    seeds: rows.length,
    first: rows.filter((x) => x.triples >= 1).length,
    fourth: rows.filter((x) => x.triples >= 4).length,
    eighth: rows.filter((x) => x.triples >= 8).length,
    otherClears: rows.reduce((s, r) => s + r.other.length, 0),
  };
  const file = path.join(folder, 'result.json');
  if (verify) {
    const old = read(file);
    assert.deepEqual(old.rows, rows);
    assert.deepEqual(old.result, result);
    assert.equal(
      old.plan,
      hash(fs.readFileSync(path.join(folder, 'plan.json'))),
    );
  } else
    save(file, {
      finished: when(),
      plan: hash(fs.readFileSync(path.join(folder, 'plan.json'))),
      result,
      rows,
    });
  console.log(verify ? 'Replayed' : 'Measured', JSON.stringify(result));
}
if (require.main === module) main(process.argv.slice(2));
module.exports = { episode, validate };
