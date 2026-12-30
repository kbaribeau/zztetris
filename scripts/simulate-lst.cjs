/* Empty board LST development panel. Keep the teaching example separate.
 * --out records the exact public calls to a new directory.
 * --verify replays every real key, without asking the coach again.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const C = require('../lst-coach.js'),
  P = require('../lst-practice.js'),
  R = require('../st-rules.js');
const protocol = require('./lst-fixed20.json');
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const now = () => new Date().toISOString();
function validate(p) {
  assert.equal(
    sha(JSON.stringify(p)),
    '60a60222f0a5180f652e3a975064eace2bde7a324bc722bbf026b0bc24a1b54c',
    'Changed LST panel',
  );
  assert.equal(p.maxDecisionMs, C.limits.ms);
  assert.equal(new Set(p.seeds).size, 20);
}
function sources() {
  return Object.fromEntries(
    [
      'st-rules.js',
      'lab-player.js',
      'lst-coach.js',
      'lst-practice.js',
      'lst-worker.js',
      'lst-lab.js',
      'lst-lab.html',
      'styles/lst-lab.css',
      'scripts/lst-fixed20.json',
      'scripts/simulate-lst.cjs',
    ].map((file) => [
      file,
      sha(fs.readFileSync(path.join(__dirname, '..', file))),
    ]),
  );
}
function terminal(state, score, p = protocol) {
  if (score.wastedAt) return 'wasted-T';
  if (state.topOut) return 'top-out';
  if (score.doubles >= p.maxDoubles) return 'double-cap';
  if (score.locks >= p.maxLocks) return 'lock-cap';
}
function label(a) {
  if (a.kind !== 'abstain') return;
  if (['attempts', 'movement', 'clock'].includes(a.reason))
    return 'budget-' + a.reason;
  return ['shape', 'unsupported'].includes(a.reason)
    ? 'no-advice-' + a.reason
    : 'error-' + a.reason;
}
function replayKeys(game, actions) {
  let locks = 0;
  for (const action of actions) {
    assert(game.input(action), 'Illegal input ' + action);
    if (game.state.lastEvent) locks++;
    assert.equal(game.state.queue.length, 6);
  }
  return locks;
}
function episode(seed, folder, verify) {
  const demo = seed === 'example',
    game = P.session(demo ? 0 : seed, demo);
  const file = path.join(folder, seed + '.jsonl');
  const tape = verify
    ? fs
        .readFileSync(file, 'utf8')
        .trimEnd()
        .split('\n')
        .map((s) => JSON.parse(s))
    : null;
  const start = performance.now(),
    doubles = [],
    quads = [],
    other = [],
    narrow = [],
    lifts = [];
  const trace = [],
    costs = [];
  let peak = 0,
    inputs = 0,
    holds = 0,
    standalone = 0,
    optionalLimits = 0,
    proofLocks = 0;
  let stop,
    elapsed = 0;
  while (!stop) {
    const { state, score } = game;
    stop = terminal(state, score);
    if (stop) break;
    const hand = C.request(state, score),
      saved = tape?.[trace.length];
    const before = performance.now();
    if (verify) {
      assert(saved, 'Missing decision');
      assert.deepEqual(saved.hand, hand);
      assert(saved.elapsed >= elapsed);
    }
    elapsed = verify ? saved.elapsed : before - start;
    if (elapsed >= protocol.maxGameMs) {
      stop = 'game-time-cap';
      trace.push({ hand, elapsed });
      break;
    }
    const advice = verify ? saved.advice : C.decide(hand.state, hand.progress);
    const ms = verify ? saved.ms : performance.now() - before;
    assert(Number.isFinite(ms) && ms >= 0);
    const record = { hand, advice, elapsed, ms };
    trace.push(record);
    costs.push(ms);
    if (['attempts', 'movement', 'clock'].includes(advice.work?.repairStop))
      optionalLimits++;
    if (elapsed + ms >= protocol.maxGameMs) {
      stop = 'game-time-cap';
      break;
    }
    stop = label(advice);
    if (!stop && ms > protocol.maxDecisionMs) stop = 'budget-clock';
    if (stop) break;
    if (!C.validates(state, advice, score)) {
      stop = 'invalid-advice';
      break;
    }
    // Replay in the public hand first. Hypothetical locks never draw pieces.
    const first = R.replay(hand.state, advice.actions);
    assert(first.valid);
    const swap = advice.kind === 'reveal';
    assert.equal(first.events.length, swap ? 0 : 1);
    if (verify) {
      // Refill after each real key, including the first empty Hold.
      assert.equal(replayKeys(game, advice.actions), first.events.length);
    } else assert(game.play(advice));
    inputs += advice.actions.length;
    holds += advice.actions.filter((a) => a === 'HOLD').length;
    proofLocks += advice.path?.length || 0;
    assert.equal(game.state.queue.length, 6);
    assert.deepEqual(game.state.board, first.state.board);
    assert.deepEqual(game.state.active, first.state.active);
    assert.equal(game.state.hold, first.state.hold);
    assert.deepEqual(game.state.lastEvent, first.events[0] || null);
    assert.equal(game.score.locks, score.locks + first.events.length);
    if (swap) {
      standalone++;
      continue;
    }
    const event = game.state.lastEvent,
      lock = game.score.locks;
    record.event = event;
    assert.deepEqual(event.target, advice.target);
    peak = Math.max(peak, ...event.cells.map(([, y]) => R.PROFILE.height - y));
    if (advice.role === 'narrow') narrow.push([lock, event.type]);
    if (advice.role === 'lift') lifts.push(lock);
    if (event.type === 'T') {
      if (event.spin === 'full' && event.lines === 2) doubles.push(lock);
      else stop = 'wasted-T';
    } else if (event.type === 'I' && event.lines === 4) quads.push(lock);
    else if (event.lines) other.push([lock, event.type, event.lines]);
  }
  const score = game.score;
  assert.equal(score.doubles, doubles.length);
  assert.equal(score.quads, quads.length);
  assert.equal(score.otherClears, other.length);
  assert.equal(score.tLocks, doubles.length + Number(Boolean(score.wastedAt)));
  assert.equal(
    score.lines,
    2 * doubles.length + 4 * quads.length + other.reduce((n, r) => n + r[2], 0),
  );
  if (verify) assert.deepEqual(trace, tape);
  else
    fs.writeFileSync(
      file,
      trace.map((r) => JSON.stringify(r)).join('\n') + '\n',
      { flag: 'wx' },
    );
  return {
    seed,
    ...score,
    afterOpening: Math.max(0, score.doubles - 2),
    doublesAt: doubles,
    quadsAt: quads,
    other,
    narrow,
    lifts,
    peak,
    headroom: R.PROFILE.height - R.PROFILE.hiddenRows - peak,
    stop,
    end: C.request(game.state, score),
    inputs,
    holds,
    standalone,
    decisions: costs.length,
    proofLocks,
    optionalLimits,
    thinkingMs: costs.reduce((a, b) => a + b, 0),
    slowestMs: Math.max(0, ...costs),
    trace: sha(fs.readFileSync(file)),
  };
}
function summary(rows) {
  const counts = rows.map((r) => r.doubles).sort((a, b) => a - b);
  const total = (field) => rows.reduce((n, row) => n + row[field], 0);
  const n = counts.length,
    m = Math.floor(n / 2);
  const totals = Object.fromEntries(
    [
      'doubles',
      'afterOpening',
      'tLocks',
      'locks',
      'lines',
      'quads',
      'otherClears',
      'otherLines',
      'inputs',
      'holds',
      'standalone',
      'decisions',
      'proofLocks',
      'optionalLimits',
    ].map((k) => [k, total(k)]),
  );
  return {
    n,
    ...totals,
    mean: totals.doubles / n,
    median: (counts[m] + counts[Math.floor((n - 1) / 2)]) / 2,
    min: counts[0],
    max: counts.at(-1),
    utilization: totals.tLocks ? totals.doubles / totals.tLocks : null,
    reach: Object.fromEntries(
      [1, 2, 3, 5, 6, 10, 20, 50].map((t) => [
        t,
        counts.filter((v) => v >= t).length,
      ]),
    ),
    stops: rows.reduce((s, r) => {
      s[r.stop] = (s[r.stop] || 0) + 1;
      return s;
    }, {}),
    peak: Math.max(...rows.map((r) => r.peak)),
    slowestMs: Math.max(...rows.map((r) => r.slowestMs)),
  };
}
function main(args) {
  const [mode, folder] = args;
  if (args.length !== 2 || !['--out', '--verify'].includes(mode) || !folder)
    throw Error('Expected --out NEW_DIRECTORY or --verify DIRECTORY');
  validate(protocol);
  const verify = mode === '--verify';
  const plan = path.join(folder, 'plan.json'),
    result = path.join(folder, 'result.json');
  const info = {
    protocol,
    sources: sources(),
    node: process.version,
    limits: C.limits,
  };
  const save = (p, v) =>
    fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n', { flag: 'wx' });
  if (verify)
    assert.deepEqual(JSON.parse(fs.readFileSync(plan)).settings, info);
  else {
    fs.mkdirSync(folder);
    save(plan, { started: now(), settings: info });
  }
  const run = (seed) => {
    const r = episode(seed, folder, verify);
    console.log(
      seed,
      r.doubles,
      r.afterOpening,
      r.tLocks,
      r.quads,
      r.otherClears,
      r.locks,
      r.headroom,
      r.stop,
    );
    return r;
  };
  const rows = protocol.seeds.map(run),
    example = run('example');
  const report = {
    plan: sha(fs.readFileSync(plan)),
    summary: summary(rows),
    rows,
    example,
  };
  assert.deepEqual(sources(), info.sources);
  if (verify)
    assert.deepEqual(JSON.parse(fs.readFileSync(result)).report, report);
  else save(result, { finished: now(), report });
  console.log(verify ? 'Replayed' : 'Measured', JSON.stringify(report.summary));
  if ([...rows, example].some((r) => /^invalid|^error-|^wasted-T/.test(r.stop)))
    process.exitCode = 1;
}
if (require.main === module) main(process.argv.slice(2));
module.exports = { validate, terminal, label, replayKeys, summary };
