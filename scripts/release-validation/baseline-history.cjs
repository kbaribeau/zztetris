#!/usr/bin/env node
'use strict';

// Reproducible offline study of the archived ZZ-47 -> ZZ-40 validation.
// This cannot create a production-eligible stock index from legacy data.
const fs = require('node:fs');
const path = require('node:path');
const { canonical, digest, hash } = require('./baseline.cjs');

const archived = '945c8bfc2e04c603125778e8eef028c13eecb0a8';
const published = '44a79480148b05fd901968cb7425cdab61c021a2';
const child = '379cc48cf707365724c18bdc5f25ea28b2c96356';
const stockTree = 'faf572c99eea1a9889cc1329f931e73090049c64';
const childTree = '503e124bc7b6413ebba579e20ef2cdf0e838c928';
const riskControl = 2375731241;
const timingControl = 1634016445;
const settings = [
  'schemaVersion',
  'node',
  'platform',
  'arch',
  'cpu',
  'lockHash',
  'preset',
  'config',
  'locks',
  'rng',
  'lane',
  'parallel',
  'decisionWatchdogMs',
  'execution',
  'episodeMs',
];
const seedList = [
  1634016445, 1053938578, 2375731241, 1875039876, 3747042119, 4019463593,
  2697885143, 3249406315, 4043681554, 2206279320, 1630328898, 3052786162,
  3559013541, 1855007418, 1285733279, 2338082487, 179704044, 2863048836,
  2794855341, 3275557372,
];

function need(ok, msg) {
  if (!ok) throw new Error(msg);
}
function eq(a, b) {
  return canonical(a) === canonical(b);
}
function read(file) {
  return JSON.parse(fs.readFileSync(file));
}
function pin(root, sha256) {
  const entry = fs.readFileSync(path.join(root, 'SHA256SUMS'));
  need(hash(entry) === sha256, 'unexpected archive checksum list');
  const allowed = new Map();
  for (const line of entry.toString().trimEnd().split('\n')) {
    const hit = line.match(/^([0-9a-f]{64}) [ *]([^\r]+)$/);
    need(hit, 'unrecognized SHA256SUMS entry');
    const rel = hit[2];
    need(
      !path.isAbsolute(rel) &&
        !rel.includes('\\') &&
        rel.split('/').every((p) => p && p !== '..' && p !== '.') &&
        !allowed.has(rel),
      'unsafe checksum entry',
    );
    const full = path.join(root, rel);
    need(
      fs.realpathSync(full) === full && fs.statSync(full).isFile(),
      'unexpected archive path',
    );
    need(
      hash(fs.readFileSync(full)) === hit[1],
      'archive evidence changed: ' + rel,
    );
    allowed.set(rel, hit[1]);
  }
  return allowed;
}
function singleton(dir) {
  const names = fs.readdirSync(dir);
  need(names.length === 1, 'ambiguous native game directory');
  return path.join(dir, names[0]);
}
function cleanAdvice(a) {
  if (!a) return a;
  const { metrics: _m, evidence: _e, ...semantic } = a;
  return semantic;
}
function projectRecord(ev) {
  const {
    kind,
    lock,
    request,
    event,
    actions,
    after,
    opening,
    draws,
    phaseDiagnostic,
    coachEntries,
    coachTransitions,
    currentCoach,
    coachHistoryScope,
    decisionOutcome,
    advice,
  } = ev;
  let stableRequest = request;
  if (request?.commitment)
    stableRequest = {
      ...request,
      commitment: {
        ...request.commitment,
        advice: cleanAdvice(request.commitment.advice),
      },
    };
  // Per-run clock samples and the clock-bound assertion hash can differ;
  // check each trace against its own independent replay, and compare subsequent
  // recommendations, retained request state, action advancement, events and board.
  return {
    kind,
    lock,
    request: stableRequest,
    event,
    actions,
    after,
    opening,
    draws,
    phaseDiagnostic,
    coachEntries,
    coachTransitions,
    currentCoach,
    coachHistoryScope,
    decisionOutcome,
    advice: cleanAdvice(advice),
  };
}
function inspect(root, checksums, base, stage, side, expectedCommit, legacy) {
  function admitted(file) {
    need(
      checksums.has(path.relative(root, file)),
      'file absent from pinned archive',
    );
    return file;
  }
  const slot = path.join(base, stage);
  const run = singleton(path.join(slot, side));
  const game = singletonWithPrefix(run, 'empty-');
  const m = read(admitted(path.join(run, 'manifest.json')));
  const config = read(admitted(path.join(run, 'protocol.json')));
  const seed = config.cohorts[0].pairs[0].input.seed;
  const s = read(admitted(path.join(game, 'summary.json')));
  const tracePath = admitted(path.join(game, 'trace.jsonl'));
  const trace = fs.readFileSync(tracePath);
  const t = trace.toString().trimEnd().split('\n').map(JSON.parse);
  const rev = read(
    admitted(
      legacy
        ? path.join(slot, 'verified', side + '-replay.json')
        : path.join(slot, side + '-replay.json'),
    ),
  );
  const start = Date.parse(m.startedAt),
    stop = Date.parse(m.finishedAt);
  need(
    m.commit === expectedCommit &&
      m.complete === true &&
      !m.dirty &&
      m.exitCode === 0 &&
      Number.isFinite(start) &&
      Number.isFinite(stop) &&
      stop > start &&
      m.evaluationBinding.boundBeforePlanner === true &&
      eq(config.sources[side], m.sources),
    'native run identity does not match',
  );
  need(
    s.seed === seed &&
      s.stop === 'abstention' &&
      s.censored === false &&
      s.invalidRecommendations === 0 &&
      s.lines === s.tsds * 2 + s.quads * 4 &&
      Number.isFinite(s.elapsedMs) &&
      s.elapsedMs > 0 &&
      s.elapsedMs <= stop - start + 50 &&
      t[0].commitmentReplay === 'clock-tape-v1' &&
      t.filter((x) => x.kind === 'lock').length === s.locks &&
      t.at(-2).kind === 'stop' &&
      t.at(-2).decisionOutcome.timeLimitReached !== true &&
      eq(t.at(-1).summary, s),
    'native stop, audit, score, or cutoff mismatch',
  );
  need(
    rev.verified &&
      rev.locks === s.locks &&
      rev.adviceAdvanceMismatches.length === 0,
    'native independent replay did not pass',
  );
  if (legacy) {
    need(
      rev.traceSha === hash(trace) &&
        rev.source === expectedCommit &&
        rev.seed === seed &&
        rev.side === side &&
        rev.input === config.cohorts[0].pairs[0].inputHash,
      'legacy verifier did not bind the exact game',
    );
  } else {
    need(
      rev.mode === 'recorded-action-replay' &&
        rev.commitmentReplay === 'clock-tape-v1' &&
        eq(rev.finalObservation, s.finalObservation),
      'fresh replay receipt did not prove exact endpoint',
    );
  }
  return {
    seed,
    m,
    s,
    start,
    stop,
    config,
    trajectory: digest(t.slice(0, -1).map(projectRecord)),
    stopEvidence: t.at(-2).decisionOutcome,
  };
}
function singletonWithPrefix(dir, prefix) {
  const a = fs.readdirSync(dir).filter((x) => x.startsWith(prefix));
  need(a.length === 1, 'ambiguous episode directory');
  return path.join(dir, a[0]);
}
function end(a) {
  return {
    lines: a.s.lines,
    locks: a.s.locks,
    stop: a.s.stop,
    stopEvidence: a.stopEvidence,
    resets: a.s.reset,
    final: a.s.finalObservation,
  };
}
function inspectHistory(oldRoot, freshRoot) {
  const old = pin(
    oldRoot,
    'bf73792af211fc48ede89ef6a8fc47721b43322274789f15bc67c58306212ac9',
  );
  const fresh = pin(
    freshRoot,
    '8a036792571ed2e6ab81e8d2a02d2bc4a13d1eb7737f1d91cf9bfecde52071de',
  );
  const p = read(path.join(freshRoot, 'packet/screen-plan.json'));
  const q = read(path.join(oldRoot, 'studies/47/design.json'));
  const sideBySeed = new Map();
  for (const s of seedList) {
    const dirs = ['47', '47e']
      .map((folder) => path.join(oldRoot, 'studies', folder, String(s)))
      .filter((x) => fs.existsSync(x));
    need(
      dirs.length === 1,
      'archived fixed seed is not uniquely available: ' + s,
    );
    sideBySeed.set(s, dirs[0]);
  }
  // Fresh packet is the study that used the published parent; the previous
  // archive design records the candidate tree before publication.
  need(
    p.baseline.commit === published ||
      p.baseline.sha === published ||
      p.baseline.ref === published ||
      p.baseline === published,
    'fresh design did not identify the published stock',
  );
  const data = [];
  let sources;
  for (const seed of seedList) {
    const dir = path.join(freshRoot, 'packet/paired', String(seed));
    const a = inspect(
      oldRoot,
      old,
      sideBySeed.get(seed),
      'initial',
      'candidate',
      archived,
      true,
    );
    const b = inspect(
      freshRoot,
      fresh,
      dir,
      'initial',
      'baseline',
      published,
      false,
    );
    const c = inspect(
      freshRoot,
      fresh,
      dir,
      'initial',
      'candidate',
      child,
      false,
    );
    need(
      [a, b, c].every((x) => x.seed === seed),
      'wrong native history seed',
    );
    need(
      settings.every((k) => eq(a.m[k], b.m[k]) && eq(b.m[k], c.m[k])) &&
        eq(a.m.sources, b.m.sources) &&
        eq(a.config.execution, b.config.execution) &&
        eq(a.config.execution, c.config.execution) &&
        eq(a.config.correctness, b.config.correctness) &&
        eq(a.config.cohorts[0].pairs[0], b.config.cohorts[0].pairs[0]) &&
        eq(b.config.cohorts[0].pairs[0], c.config.cohorts[0].pairs[0]),
      'runner, execution settings, asset, or native tape drift on seed ' + seed,
    );
    if (!sources) sources = a.m.sources;
    else
      need(
        eq(sources, a.m.sources),
        'stock assets differ within archived panel',
      );
    need(
      eq(end(a), end(b)) && a.trajectory === b.trajectory,
      'archived and fresh stock drift on seed ' + seed,
    );
    need(
      a.stop <= Math.min(b.start, c.start),
      'archived game is not older than fresh study',
    );
    data.push({
      seed,
      archivedLines: a.s.lines,
      freshStockLines: b.s.lines,
      candidateLines: c.s.lines,
      archivedLocks: a.s.locks,
      freshStockLocks: b.s.locks,
      candidateLocks: c.s.locks,
      stockStop: b.stopEvidence.exhaustion,
      candidateStop: c.stopEvidence.exhaustion,
      freshStockGameMs: b.s.elapsedMs,
      candidateGameMs: c.s.elapsedMs,
      freshStockManifestMs: b.stop - b.start,
      candidateManifestMs: c.stop - c.start,
      a,
      b,
      c,
    });
  }
  const serial = data
    .flatMap((x) => [x.b, x.c])
    .sort((a, b) => a.start - b.start);
  need(
    serial.every((x, i) => !i || serial[i - 1].stop <= x.start),
    'fresh historical panel was not serial',
  );
  const dir = path.join(freshRoot, 'packet/paired', String(riskControl));
  const sr = inspect(
    freshRoot,
    fresh,
    dir,
    'reverse',
    'baseline',
    published,
    false,
  );
  const cr = inspect(
    freshRoot,
    fresh,
    dir,
    'reverse',
    'candidate',
    child,
    false,
  );
  const first = data.find((x) => x.seed === riskControl);
  need(
    first.b.stop <= first.c.start &&
      first.c.stop <= cr.start &&
      cr.stop <= sr.start &&
      eq(end(first.b), end(sr)) &&
      eq(end(first.c), end(cr)) &&
      first.b.trajectory === sr.trajectory &&
      first.c.trajectory === cr.trajectory,
    'changed seed did not reproduce in both run orders',
  );
  need(
    data
      .filter((x) => !eq(end(x.b), end(x.c)))
      .every((x) => x.seed === riskControl),
    'an additional consequential outcome needs an order check',
  );
  const sum = (xs, key) => xs.reduce((n, r) => n + r[key], 0);
  const count = (...keys) => data.filter((x) => x[keys[0]] > x[keys[1]]).length;
  const keep = [riskControl, timingControl];
  const omitted = data.filter((x) => !keep.includes(x.seed));
  return {
    decision: 'historical-outcomes-agree-not-current-reuse-eligible',
    liveReuseAuthorized: false,
    historicalStock: {
      tested: archived,
      published,
      tree: stockTree,
      sourceCount: Object.keys(sources).length,
      sourceDigest: digest(sources),
      historicalTreeBinding: { archived: q.trees, fresh: p.baseline },
    },
    historicalCandidate: { tested: child, tree: childTree },
    criterion:
      'positive mean total eligible ST lines on the fixed panel; no publication authorization',
    panel: {
      seeds: seedList.length,
      archivedStock: sum(data, 'archivedLines'),
      freshStock: sum(data, 'freshStockLines'),
      candidate: sum(data, 'candidateLines'),
      meanDelta:
        (sum(data, 'candidateLines') - sum(data, 'freshStockLines')) /
        seedList.length,
      wins: count('candidateLines', 'freshStockLines'),
      losses: count('freshStockLines', 'candidateLines'),
      ties:
        seedList.length -
        count('candidateLines', 'freshStockLines') -
        count('freshStockLines', 'candidateLines'),
    },
    controls: {
      freshPrimaryRetained: keep,
      changedSeedOppositeOrderVerified: true,
      sameStockReplayTrajectory: seedList.length,
      sameStockScoreStopResetEndpoint: seedList.length,
    },
    measured: {
      primaryCandidateGameMs: sum(data, 'candidateGameMs'),
      primaryFreshStockGameMs: sum(data, 'freshStockGameMs'),
      omittedGameMsInModel: sum(omitted, 'freshStockGameMs'),
      omittedManifestMsInModel: sum(omitted, 'freshStockManifestMs'),
      actualSavedMs: 0,
      primaryFullExecutions: 40,
      primaryModeledExecutions: 22,
      bothOrderExecutions: 2,
      note: 'Existing archives only. Omitted durations sum the measured games that a two-control model would skip. This is not a new timed stock reduction or whole-job elapsed promise.',
    },
    missingProspectiveEvidence: [
      'independently captured machine fingerprint, exact Node binary and installed-dependency identity',
      'durable common-runner receipt with strict verifier and timing-policy identity, frozen before measurement',
    ],
    rows: data.map(({ a: _a, b: _b, c: _c, ...row }) => row),
  };
}

if (require.main === module) {
  try {
    const [first, second] = process.argv.slice(2);
    need(
      first && second && process.argv.length === 4,
      'usage: baseline-history.cjs EXTRACTED_ZZ47 EXTRACTED_ZZ40',
    );
    console.log(
      JSON.stringify(
        inspectHistory(fs.realpathSync(first), fs.realpathSync(second)),
        null,
        2,
      ),
    );
  } catch (e) {
    console.log(
      JSON.stringify(
        {
          decision: 'historical-evidence-rejected',
          liveReuseAuthorized: false,
          reason: e.message,
        },
        null,
        2,
      ),
    );
    process.exitCode = 2;
  }
}
module.exports = { inspectHistory, projectRecord };
