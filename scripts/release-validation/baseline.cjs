#!/usr/bin/env node
'use strict';

// Evidence checker only. Never launches a simulator or authorizes a release.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const HEX = /^[a-f0-9]{64}$/;
const GIT = /^[a-f0-9]{40}$/;
const TEXT = /^[a-zA-Z0-9_.:/@+ -]{1,160}$/;
const requiredAssets = [
  'st-planner.js',
  'st-worker.js',
  'st-rules.js',
  'scripts/simulate-st.cjs',
  'scripts/lib/st-simulation.cjs',
  'scripts/lib/st-simulation-runner.cjs',
  'scripts/lib/st-source-files.cjs',
];

function need(value, reason) {
  if (!value) throw new Error(reason);
}
function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(value[k]))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(value);
}
function digest(value) {
  return hash(canonical(value));
}
function equal(a, b) {
  return canonical(a) === canonical(b);
}
function object(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}
function integer(v, low = 0, high = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(v) && v >= low && v <= high;
}
function str(v, rule) {
  return typeof v === 'string' && rule.test(v);
}
function cleanRelative(file) {
  return (
    typeof file === 'string' &&
    file.length <= 1024 &&
    !file.includes('\\') &&
    !path.isAbsolute(file) &&
    file
      .split('/')
      .every((p) => p && p !== '.' && p !== '..' && !p.includes('\0'))
  );
}
function pinJson(filepath, expected) {
  need(str(expected, HEX), 'an independently retained SHA-256 pin is required');
  const data = fs.readFileSync(filepath);
  need(
    hash(data) === expected,
    'pinned document bytes do not match: ' + path.basename(filepath),
  );
  return JSON.parse(data.toString('utf8'));
}
function bytesAt(dir, ref) {
  need(
    object(ref) && cleanRelative(ref.file) && str(ref.sha256, HEX),
    'missing or unsafe evidence descriptor',
  );
  const root = fs.realpathSync(dir);
  let p = root;
  for (const part of ref.file.split('/')) {
    p = path.join(p, part);
    need(
      !fs.lstatSync(p).isSymbolicLink(),
      'symlink not allowed in evidence: ' + ref.file,
    );
  }
  need(fs.statSync(p).isFile(), 'expected regular file: ' + ref.file);
  const bytes = fs.readFileSync(p);
  need(hash(bytes) === ref.sha256, 'evidence bytes do not match: ' + ref.file);
  return bytes;
}
function build(b, label) {
  need(
    object(b) && str(b.commit, GIT) && str(b.tree, GIT) && object(b.assets),
    label + ': missing commit, tree or runtime assets',
  );
  need(
    requiredAssets.every((k) => Object.hasOwn(b.assets, k)) &&
      Object.entries(b.assets).every(
        ([k, v]) => cleanRelative(k) && str(v, HEX),
      ),
    label + ': incomplete executed asset map',
  );
}
function context(c, label) {
  need(
    object(c) &&
      c.lane === 'production-wall-clock' &&
      c.parallel === 1 &&
      c.platform === 'darwin' &&
      str(c.arch, TEXT) &&
      str(c.osRelease, TEXT) &&
      str(c.node, TEXT) &&
      [
        'machineSha256',
        'runtimeBinarySha256',
        'installedDepsSha256',
        'dependencyLockSha256',
        'runnerSha256',
        'verifierSha256',
        'timingPolicySha256',
      ].every((k) => str(c[k], HEX)),
    label + ': missing exact Mac/runner/dependency/timing identity',
  );
}
function protocol(p) {
  need(
    object(p) &&
      p.start === 'native-empty' &&
      p.rng === 'mulberry32-seven-bag-v1' &&
      p.visiblePreview === 6 &&
      p.hold === true &&
      p.depth === null &&
      p.lineCap === null &&
      p.stop === 'natural-or-fixed-lock-limit' &&
      p.scoring === 'eligible-st-lines-v1' &&
      [
        'width',
        'nodes',
        'deadlineMs',
        'watchdogMs',
        'episodeMs',
        'locks',
      ].every((k) => integer(p[k], 1)) &&
      p.watchdogMs >= p.deadlineMs &&
      p.episodeMs >= p.watchdogMs,
    'incomplete frozen gameplay protocol',
  );
}
function instant(s) {
  const n = typeof s === 'string' ? Date.parse(s) : NaN;
  need(
    Number.isFinite(n) && new Date(n).toISOString() === s,
    'timestamp must be in canonical UTC ISO format',
  );
  return n;
}
function planOf(plan) {
  need(
    object(plan) &&
      plan.schema === 'zz50-plan-v1' &&
      str(plan.id, TEXT) &&
      ['native-v1', 'synthetic-test-v1'].includes(plan.evidenceFormat),
    'bad frozen plan',
  );
  instant(plan.openedAt);
  build(plan.published, 'published stock');
  build(plan.candidate, 'candidate');
  need(
    plan.candidate.parent === plan.published.commit &&
      plan.candidate.tree !== plan.published.tree,
    'candidate is not the isolated child of the published parent',
  );
  context(plan.context, 'plan');
  protocol(plan.protocol);
  need(
    Array.isArray(plan.panel) && plan.panel.length === 20,
    'the fixed panel must contain all 20 seeds',
  );
  const panel = new Map();
  for (const row of plan.panel) {
    need(
      object(row) &&
        integer(row.seed, 0, 0xffffffff) &&
        !panel.has(row.seed) &&
        str(row.startSha256, HEX) &&
        str(row.revealSha256, HEX),
      'missing, invalid or duplicate frozen seed input',
    );
    panel.set(row.seed, row);
  }
  need(
    Array.isArray(plan.controls) &&
      new Set(plan.controls).size === plan.controls.length &&
      plan.controls.length >= 2 &&
      plan.controls.every((seed) => panel.has(seed)),
    'declare at least two distinct fresh stock controls',
  );
  need(
    Array.isArray(plan.timingSensitive) &&
      plan.timingSensitive.length > 0 &&
      plan.timingSensitive.every((seed) => plan.controls.includes(seed)),
    'declare at least one timing-sensitive fresh stock control',
  );
  return panel;
}
function validateResult(g, protocol) {
  const r = g.result;
  need(
    object(r) &&
      integer(r.lines) &&
      integer(r.locks, 0, protocol.locks) &&
      r.lines <= 4 * r.locks &&
      typeof r.stopReason === 'string' &&
      typeof r.stopCategory === 'string' &&
      integer(r.outerTimeouts) &&
      integer(r.watchdogs) &&
      r.censored === false &&
      str(r.endSha256, HEX) &&
      str(r.trajectorySha256, HEX) &&
      object(r.resets) &&
      integer(r.resets.starts, 0, r.locks) &&
      integer(r.resets.completions, 0, r.resets.starts) &&
      integer(r.resets.resumptions, 0, r.resets.completions) &&
      integer(g.elapsedMs, 1, protocol.episodeMs),
    'missing or incomplete gameplay result',
  );
  need(
    r.outerTimeouts === 0 && r.watchdogs === 0,
    'timeout or watchdog is not reusable evidence',
  );
  need(
    ['abstention', 'top-out', 'lock-cap'].includes(r.stopReason) &&
      r.stopCategory.startsWith(r.stopReason) &&
      (r.stopReason !== 'lock-cap' || r.locks === protocol.locks),
    'unknown/malformed stop or endpoint',
  );
}
function strongestResult(r) {
  return [
    r.lines,
    r.locks,
    r.stopReason,
    r.stopCategory,
    r.outerTimeouts,
    r.watchdogs,
    r.censored,
    r.resets,
    r.endSha256,
    r.trajectorySha256,
  ];
}
function material(a, b) {
  // Retention/movement-only changes are interesting even when lines tie. To avoid
  // rerunning every equally scored middle trajectory, require an extra pair only
  // when the endpoint/outcome changed. Fresh STOCK controls still check trajectory.
  return !equal(
    strongestResult(a).slice(0, -1),
    strongestResult(b).slice(0, -1),
  );
}
function sameOutcome(a, b) {
  return equal(strongestResult(a), strongestResult(b));
}
function archiveBinding(g, plan, panel, root, variant) {
  need(
    object(g) &&
      g.schema === 'zz50-game-v1' &&
      g.evidenceFormat === plan.evidenceFormat &&
      str(g.id, TEXT) &&
      str(g.study, TEXT) &&
      ['primary', 'reverse'].includes(g.phase) &&
      panel.has(g.seed),
    'bad game evidence record',
  );
  const fresh = variant !== 'archive';
  const expectCandidate = variant.startsWith('candidate');
  const expected = expectCandidate ? plan.candidate : plan.published;
  need(
    g.arm === (expectCandidate ? 'candidate' : 'stock') ||
      (!fresh && g.arm === 'candidate'),
    'wrong game arm',
  );
  build(g.build, 'run ' + g.id);
  need(
    g.build.tree === expected.tree && equal(g.build.assets, expected.assets),
    'tree or executed asset bytes changed: ' + g.id,
  );
  // A tested candidate may be promoted after an identical-tree publication;
  // fresh runs always reference the exact expected parent or candidate commit.
  if (fresh)
    need(
      g.build.commit === expected.commit && g.study === plan.id,
      'fresh game uses the wrong study or commit',
    );
  context(g.context, 'run ' + g.id);
  need(
    equal(g.context, plan.context) && equal(g.protocol, plan.protocol),
    'incompatible runner, settings or timing: ' + g.id,
  );
  need(
    equal(g.input, panel.get(g.seed)),
    'starting state or reveal tape changed: ' + g.id,
  );
  const start = instant(g.startedAt);
  const stop = instant(g.finishedAt);
  const boundary = instant(plan.openedAt);
  need(
    stop > start && (fresh ? start >= boundary : stop < boundary),
    'wrong capture window: ' + g.id,
  );
  need(
    g.elapsedMs <= stop - start + 50,
    'elapsed time exceeds recorded run window: ' + g.id,
  );
  validateResult(g, plan.protocol);
  const trace = bytesAt(root, g.trace);
  need(trace.length > 0, 'empty replay trace: ' + g.id);
  if (g.evidenceFormat === 'native-v1' || g.nativeFiles !== undefined) {
    need(
      Array.isArray(g.nativeFiles) &&
        g.nativeFiles.length === 6 &&
        new Set(g.nativeFiles.map((f) => f?.file)).size ===
          g.nativeFiles.length,
      'incomplete native provenance files',
    );
    for (const ref of g.nativeFiles) bytesAt(root, ref);
  }
  const audit = JSON.parse(bytesAt(root, g.audit).toString('utf8'));
  const { audit: _unused, ...body } = g;
  need(
    audit.schema === 'zz50-strict-replay-v1' &&
      audit.gameSha256 === digest(body) &&
      audit.traceSha256 === g.trace.sha256 &&
      audit.verifierSha256 === g.context.verifierSha256 &&
      audit.mode === 'recorded-actions-clock-tape-v1' &&
      audit.complete === true &&
      audit.verified === true &&
      audit.revealsVerified === true &&
      audit.legalStScoring === true &&
      audit.commitmentsVerified === true &&
      audit.endpointSha256 === g.result.endSha256 &&
      audit.trajectorySha256 === g.result.trajectorySha256 &&
      integer(audit.actions, g.result.locks) &&
      audit.locks === g.result.locks &&
      audit.eligibleLines === g.result.lines &&
      audit.adviceAdvanceMismatches === 0 &&
      audit.invalidMoves === 0,
    'strict independent replay is missing or disagrees: ' + g.id,
  );
  if (g.evidenceFormat === 'native-v1')
    need(
      audit.nativeReplay?.mode === 'recorded-action-replay' &&
        audit.nativeReplay.commitmentReplay === 'clock-tape-v1' &&
        audit.nativeReplay.verified === true &&
        Array.isArray(audit.nativeReplay.adviceAdvanceMismatches) &&
        !audit.nativeReplay.adviceAdvanceMismatches.length &&
        audit.nativeReplay.locks === g.result.locks &&
        digest(audit.nativeReplay.finalObservation) === g.result.endSha256,
      'actual native replay receipt is missing or disagrees: ' + g.id,
    );
  return { ...g, start, stop };
}
function readGames(file, pin, plan, panel, variant) {
  const set = pinJson(file, pin);
  need(
    set.schema === 'zz50-index-v1' &&
      Array.isArray(set.games) &&
      set.games.length <= 100,
    'bad sealed game index',
  );
  const rows = set.games.map((g) =>
    archiveBinding(g, plan, panel, path.dirname(file), variant),
  );
  for (const phase of ['primary', 'reverse']) {
    const seeds = rows.filter((r) => r.phase === phase).map((r) => r.seed);
    need(
      new Set(seeds).size === seeds.length,
      'duplicated seed/phase in game index',
    );
  }
  need(
    new Set(rows.map((r) => r.id)).size === rows.length &&
      new Set(rows.map((r) => r.trace.sha256)).size === rows.length,
    'duplicated run ID or trace',
  );
  return rows;
}
function phases(rows, phase) {
  return new Map(rows.filter((r) => r.phase === phase).map((r) => [r.seed, r]));
}
function fullPrimary(rows, panel) {
  const map = phases(rows, 'primary');
  need(
    map.size === panel.size && [...panel.keys()].every((seed) => map.has(seed)),
    'an entire 20-game primary panel is required',
  );
  return map;
}
function order(a, b) {
  if (a.stop <= b.start) return 'stock-first';
  if (b.stop <= a.start) return 'candidate-first';
  throw new Error('stock and candidate ran concurrently on seed ' + a.seed);
}
function assertSerial(rows) {
  const byTime = [...rows].sort((a, b) => a.start - b.start);
  need(
    new Set(rows.map((r) => r.id)).size === rows.length &&
      new Set(rows.map((r) => r.trace.sha256)).size === rows.length,
    'game or trace reused as fresh evidence',
  );
  for (let i = 1; i < byTime.length; i += 1)
    need(byTime[i - 1].stop <= byTime[i].start, 'fresh games were not serial');
}
function reportPairs(seeds, stock, candidates) {
  const rows = seeds.map((seed) => {
    const s = stock.get(seed).result;
    const c = candidates.get(seed).result;
    return {
      seed,
      stock: {
        lines: s.lines,
        locks: s.locks,
        stop: s.stopCategory,
        resets: s.resets,
      },
      candidate: {
        lines: c.lines,
        locks: c.locks,
        stop: c.stopCategory,
        resets: c.resets,
      },
      delta: c.lines - s.lines,
    };
  });
  const stockTotal = rows.reduce((n, x) => n + x.stock.lines, 0);
  const candidateTotal = rows.reduce((n, x) => n + x.candidate.lines, 0);
  const cutoff = rows.map((x) => x.stock.lines).sort((a, b) => a - b)[4];
  return {
    stockTotal,
    candidateTotal,
    stockMean: stockTotal / rows.length,
    candidateMean: candidateTotal / rows.length,
    pairedMeanDelta: (candidateTotal - stockTotal) / rows.length,
    relativeDeltaPct: stockTotal
      ? (100 * (candidateTotal - stockTotal)) / stockTotal
      : null,
    wins: rows.filter((x) => x.delta > 0).length,
    ties: rows.filter((x) => !x.delta).length,
    losses: rows.filter((x) => x.delta < 0).length,
    bottomFiveWithTies: rows.filter((x) => x.stock.lines <= cutoff),
    metricVerdict:
      candidateTotal > stockTotal ? 'positive-mean' : 'no-positive-mean',
    rows,
  };
}
function run(
  mode,
  [
    planFile,
    planPin,
    archivedFile,
    archivedPin,
    candidateFile,
    candidatePin,
    stockFile,
    stockPin,
  ],
) {
  const plan = pinJson(planFile, planPin);
  const panel = planOf(plan);
  const seeds = [...panel.keys()];
  const archivedRows = readGames(
    archivedFile,
    archivedPin,
    plan,
    panel,
    'archive',
  );
  need(
    archivedRows.every((r) => r.phase === 'primary'),
    'only primary archive games may be promoted',
  );
  const archived = fullPrimary(archivedRows, panel);
  assertSerial(archivedRows);
  if (mode === 'plan')
    return {
      decision: 'shadow-plan-only',
      evidenceFormat: plan.evidenceFormat,
      liveReuseAuthorized: false,
      requireFreshStock: plan.controls,
      requireFullCandidate: seeds,
      requirement:
        'At minimum collect fresh controls; run both orders on each material difference. Full fresh stock remains the shadow verdict.',
    };
  const candidateRows = readGames(
    candidateFile,
    candidatePin,
    plan,
    panel,
    'candidate',
  );
  const stockRows = readGames(stockFile, stockPin, plan, panel, 'stock');
  assertSerial([...candidateRows, ...stockRows]);
  const candidates = fullPrimary(candidateRows, panel);
  const stocks = phases(stockRows, 'primary');
  const cReverse = phases(candidateRows, 'reverse');
  const sReverse = phases(stockRows, 'reverse');
  const required = new Set(plan.controls);
  const consequential = [];
  for (const seed of seeds) {
    const old = archived.get(seed);
    if (material(old.result, candidates.get(seed).result)) {
      consequential.push(seed);
      required.add(seed);
    }
    if (stocks.has(seed))
      need(
        sameOutcome(old.result, stocks.get(seed).result),
        'fresh stock drift on seed ' + seed,
      );
  }
  for (const seed of required)
    need(stocks.has(seed), 'missing fresh stock control on seed ' + seed);
  for (const seed of consequential) {
    const s = stocks.get(seed),
      c = candidates.get(seed),
      sr = sReverse.get(seed),
      cr = cReverse.get(seed);
    need(
      sr &&
        cr &&
        Math.max(s.stop, c.stop) <= Math.min(sr.start, cr.start) &&
        order(s, c) !== order(sr, cr) &&
        sameOutcome(s.result, sr.result) &&
        sameOutcome(c.result, cr.result),
      'material difference is not reproduced in both orders on seed ' + seed,
    );
  }
  const archivedReport = reportPairs(seeds, archived, candidates);
  const result = {
    decision: 'compatible-evidence-only',
    evidenceFormat: plan.evidenceFormat,
    liveReuseAuthorized: false,
    consequential,
    freshControlsVerified: [...required].sort((a, b) => a - b),
    archivedComparison: archivedReport,
  };
  if (mode === 'shadow') {
    const freshReport = reportPairs(
      seeds,
      fullPrimary(stockRows, panel),
      candidates,
    );
    need(
      equal(archivedReport, freshReport),
      'archived and all-fresh conclusions disagree',
    );
    const omittedStock = seeds.filter((seed) => !required.has(seed));
    result.decision = 'shadow-agrees';
    result.fullFreshComparison = freshReport;
    result.timing = {
      primaryGamesAtFullBaseline: 40,
      primaryGamesInModeledReuse: 20 + required.size,
      observedOmittableStockGameMs: omittedStock.reduce(
        (n, seed) => n + stocks.get(seed).elapsedMs,
        0,
      ),
      omittedStock,
      actualSavingsInShadowMs: 0,
      note: 'Sum of observed stock game times hypothetically omitted; excludes overhead, reruns, and queue time. Full stock was actually run.',
    };
  }
  return result;
}

if (require.main === module) {
  const [mode, ...args] = process.argv.slice(2);
  try {
    need(
      (mode === 'plan' && args.length === 4) ||
        (['assess', 'shadow'].includes(mode) && args.length === 8),
      'usage: baseline.cjs plan PLAN PLAN_SHA ARCHIVE ARCHIVE_SHA | assess|shadow PLAN PLAN_SHA ARCHIVE ARCHIVE_SHA CANDIDATE CANDIDATE_SHA FRESH_STOCK FRESH_STOCK_SHA',
    );
    console.log(JSON.stringify(run(mode, args), null, 2));
  } catch (e) {
    console.log(
      JSON.stringify(
        {
          decision: 'rerun-stock',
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
module.exports = { canonical, digest, hash, run, validateResult };
