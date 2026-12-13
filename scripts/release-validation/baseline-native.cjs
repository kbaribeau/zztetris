#!/usr/bin/env node
'use strict';

// Capture fresh provenance and replay the existing native simulator outputs.
// There is deliberately no command that starts a search or replaces a release check.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { canonical, digest, hash, validateResult } = require('./baseline.cjs');
const { projectRecord } = require('./baseline-history.cjs');

const HEX = /^[a-f0-9]{64}$/;
function need(ok, msg) {
  if (!ok) throw new Error(msg);
}
function equal(a, b) {
  return canonical(a) === canonical(b);
}
function read(file) {
  return JSON.parse(fs.readFileSync(file));
}
function hashFile(file) {
  return hash(fs.readFileSync(file));
}
function regularWithin(root, rel) {
  need(
    typeof rel === 'string' &&
      !path.isAbsolute(rel) &&
      !rel.includes('\\') &&
      rel.split('/').every((p) => p && p !== '.' && p !== '..'),
    'unsafe relative path',
  );
  const file = path.join(root, rel);
  need(
    fs.realpathSync(file) === file && fs.statSync(file).isFile(),
    'file must be regular and in its declared directory',
  );
  return file;
}
function streamPath(root, file) {
  const rel = path.relative(root, path.resolve(file)).split(path.sep).join('/');
  regularWithin(root, rel);
  return { file: rel, sha256: hashFile(file) };
}
function taggedFile(file) {
  need(fs.realpathSync(file) === file, 'input must not be a symlink');
  return hashFile(file);
}
function runtimeDeps(root) {
  // Native sim declares no external packages. If node_modules is present,
  // bind its actual installed bytes too, never infer them from lockfile name.
  const base = path.join(root, 'node_modules');
  if (!fs.existsSync(base))
    return digest({ nativeBuiltins: true, installed: false });
  need(fs.realpathSync(base) === base, 'dependency tree may not be a symlink');
  const entries = [];
  function add(folder) {
    for (const item of fs
      .readdirSync(folder, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const p = path.join(folder, item.name);
      const rel = path.relative(base, p).split(path.sep).join('/');
      if (item.isDirectory()) add(p);
      else if (item.isFile()) entries.push([rel, hashFile(p)]);
      else if (item.isSymbolicLink()) {
        const resolved = fs.realpathSync(p);
        need(
          resolved.startsWith(base + path.sep),
          'dependency symlink exits the installed tree',
        );
        entries.push([rel, 'symlink', fs.readlinkSync(p)]);
      } else throw new Error('unsupported path in installed dependencies');
    }
  }
  add(base);
  return digest(entries);
}
function git(root, args) {
  return execFileSync('git', ['-C', root, ...args], {
    encoding: 'utf8',
    timeout: 10000,
  }).trim();
}
function snapshot(checkout, machineFile) {
  const root = fs.realpathSync(checkout);
  const machinePath = fs.realpathSync(machineFile);
  need(
    process.platform === 'darwin' && process.arch === 'arm64',
    'capture must run on the measured Mac',
  );
  need(
    process.execArgv.length === 0 &&
      [
        'NODE_OPTIONS',
        'NODE_PATH',
        'NODE_V8_COVERAGE',
        'DYLD_INSERT_LIBRARIES',
      ].every((key) => !process.env[key]),
    'unset runtime injection/coverage overrides before collecting timing evidence',
  );
  need(
    machinePath === path.resolve(machineFile) &&
      !machinePath.startsWith(root + path.sep) &&
      (fs.statSync(machinePath).mode & 0o077) === 0,
    'machine ID file must be private, nonsymlinked and outside the checkout',
  );
  const machine = fs.readFileSync(machinePath, 'utf8').trim();
  need(
    HEX.test(machine),
    'machine ID must be a preexisting local random 32-byte hex value',
  );
  need(
    git(root, ['status', '--porcelain=v1', '--untracked-files=all']) === '',
    'simulation checkout must be clean',
  );
  const pkg = read(regularWithin(root, 'package.json'));
  need(
    pkg.engines?.node && process.version === 'v' + pkg.engines.node,
    'use the exact Node version required by the source',
  );
  const sha = (args) => git(root, ['rev-parse', ...args]);
  // Read only the clean committed module's exported closure; do not reuse a
  // hand-typed list or a release/version label as observed bytes.
  const files = require(regularWithin(root, 'scripts/lib/st-source-files.cjs'));
  need(
    Array.isArray(files) &&
      files.length >= 7 &&
      new Set(files).size === files.length,
    'runtime source closure unavailable',
  );
  const assets = Object.fromEntries(
    files.map((x) => [x, hashFile(regularWithin(root, x))]),
  );
  const nodeHash = taggedFile(fs.realpathSync(process.execPath));
  const { build, context } = {
    build: {
      commit: sha(['HEAD']),
      tree: sha(['HEAD^{tree}']),
      parent: sha(['HEAD^']),
      assets,
    },
    context: {
      platform: process.platform,
      arch: process.arch,
      osRelease: os.release(),
      node: process.version,
      machineSha256: digest([machine, os.hostname(), os.machine()]),
      runtimeBinarySha256: nodeHash,
      dependencyLockSha256: hashFile(regularWithin(root, 'package-lock.json')),
      installedDepsSha256: runtimeDeps(root),
      runnerSha256: digest([
        assets['scripts/simulate-st.cjs'],
        assets['scripts/lib/st-simulation-runner.cjs'],
      ]),
      verifierSha256: digest([
        assets['scripts/lib/st-evaluation.cjs'],
        assets['scripts/lib/st-simulation.cjs'],
        hashFile(__filename),
        hashFile(require.resolve('./baseline.cjs')),
        hashFile(require.resolve('./baseline-history.cjs')),
      ]),
      timingPolicySha256: digest([
        assets['st-coach-config.js'],
        assets['scripts/lib/st-simulation-runner.cjs'],
        assets['scripts/simulate-st.cjs'],
        'serial-production-wall-clock-v1',
      ]),
      lane: 'production-wall-clock',
      parallel: 1,
    },
  };
  return {
    schema: 'zz50-native-snapshot-v1',
    capturedAt: new Date().toISOString(),
    build,
    context,
  };
}
function studyInput(input) {
  need(
    input.scenario === 'empty' &&
      Number.isInteger(input.seed) &&
      input.rng === 'mulberry32-seven-bag-v1' &&
      Array.isArray(input.initial?.board) &&
      input.initial.board.length > 0 &&
      input.initial.board.every((row) => /^\.+$/.test(row)) &&
      Array.isArray(input.future) &&
      input.future.length > 0 &&
      input.future.every((p) => /^[IJLOSTZ]$/.test(p)),
    'not a valid native empty-board tape',
  );
  return {
    seed: input.seed,
    startSha256: digest(input.initial),
    revealSha256: digest(input.future),
  };
}
function inputOf(doc) {
  if (doc?.kind !== 'st-evaluation-protocol') return studyInput(doc);
  const pairs = doc.cohorts.flatMap((c) => c.pairs);
  need(
    pairs.length === 1,
    'fingerprint one predeclared native seed protocol at a time',
  );
  return studyInput(pairs[0].input);
}
function gameProtocol(m) {
  need(
    m.config.depth === null &&
      m.parallel === 1 &&
      m.lane === 'production-wall-clock' &&
      m.execution === 'rapid-uninterrupted-actual-witness-v1' &&
      m.rng === 'mulberry32-seven-bag-v1',
    'not an approved native serial timed protocol',
  );
  return {
    start: 'native-empty',
    rng: m.rng,
    visiblePreview: 6,
    hold: true,
    depth: m.config.depth,
    lineCap: null,
    stop: 'natural-or-fixed-lock-limit',
    scoring: 'eligible-st-lines-v1',
    width: m.config.width,
    nodes: m.config.maxNodes,
    deadlineMs: m.config.timeMs,
    watchdogMs: m.decisionWatchdogMs,
    episodeMs: m.episodeMs,
    locks: m.locks,
  };
}
function endpoint(traceRows, summary) {
  const locks = traceRows.filter((e) => e.kind === 'lock');
  let lines = 0;
  for (const [i, row] of locks.entries()) {
    const e = row.event;
    need(
      row.lock === i + 1 &&
        row.after?.queue?.length === 6 &&
        Object.hasOwn(row.after, 'hold') &&
        Array.isArray(row.actions) &&
        e &&
        [0, 2, 4].includes(e.lines) &&
        (e.lines !== 2 || (e.type === 'T' && e.spin === 'full')) &&
        (e.lines !== 4 || e.type === 'I'),
      'unexpected lock/clear outside eligible ST play',
    );
    lines += e.lines;
    need(row.metrics.lines === lines, 'counted clear trail is inconsistent');
  }
  const stops = traceRows.filter((e) => e.kind === 'stop');
  need(
    traceRows[0]?.commitmentReplay === 'clock-tape-v1' &&
      traceRows.at(-1)?.kind === 'summary' &&
      equal(traceRows.at(-1).summary, summary) &&
      summary.locks === locks.length &&
      summary.lines === lines &&
      summary.invalidRecommendations === 0 &&
      summary.censored === false &&
      summary.stop === 'abstention' &&
      stops.length === 1 &&
      stops[0].decisionOutcome &&
      Array.isArray(summary.reset.completions) &&
      Array.isArray(summary.reset.starts),
    'no complete natural-stop native evidence',
  );
  const stop = stops[0].decisionOutcome;
  const resets = {
    starts: summary.reset.starts.length,
    completions: summary.reset.completions.length,
    resumptions: summary.reset.completions.filter((c, i) => {
      const next = summary.reset.starts.find(
        (x) => x.firstLock > c.completedAt,
      );
      const boundary = next?.firstLock ?? Infinity;
      const nextCompletion =
        summary.reset.completions[i + 1]?.completedAt ?? Infinity;
      return locks.some(
        (row) =>
          row.lock > c.completedAt &&
          row.lock < boundary &&
          row.lock < nextCompletion &&
          row.event.lines > 0,
      );
    }).length,
  };
  return {
    lines,
    locks: locks.length,
    stopReason: summary.stop,
    censored: summary.censored,
    stopCategory: [
      summary.stop,
      stop.status,
      stop.exhaustion,
      stop.nodeLimitReached,
      stop.timeLimitReached,
    ].join('/'),
    outerTimeouts: traceRows.filter(
      (e) => e.decisionOutcome?.status === 'planner-timeout',
    ).length,
    watchdogs: traceRows.filter(
      (e) => e.decisionOutcome?.disposition === 'watchdog',
    ).length,
    endSha256: digest(summary.finalObservation),
    trajectorySha256: digest(traceRows.slice(0, -1).map(projectRecord)),
    resets,
  };
}
function record(
  checkout,
  machineFile,
  beforePath,
  afterPath,
  runDir,
  gameDir,
  study,
  phase,
  evidenceDir,
) {
  const root = fs.realpathSync(checkout);
  const dir = fs.realpathSync(evidenceDir);
  const before = read(beforePath),
    after = read(afterPath);
  const now = snapshot(root, machineFile);
  need(
    [before, after].every(
      (s) =>
        s.schema === now.schema &&
        equal(s.build, now.build) &&
        equal(s.context, now.context),
    ),
    'pre-run/post-run/verification snapshots do not agree',
  );
  const gameRoot = fs.realpathSync(gameDir);
  const nativeRoot = fs.realpathSync(runDir);
  need(
    path.dirname(gameRoot) === nativeRoot &&
      gameRoot.startsWith(dir + path.sep),
    'game is not inside the given native run and evidence directory',
  );
  const m = read(path.join(nativeRoot, 'manifest.json'));
  const start = Date.parse(m.startedAt),
    finish = Date.parse(m.finishedAt);
  const p = read(path.join(nativeRoot, 'protocol.json'));
  const input = read(path.join(gameRoot, 'input.json'));
  const stream = studyInput(input);
  const summary = read(path.join(gameRoot, 'summary.json'));
  const trace = streamPath(dir, path.join(gameRoot, 'trace.jsonl'));
  const rows = fs
    .readFileSync(path.join(dir, trace.file), 'utf8')
    .trimEnd()
    .split('\n')
    .map(JSON.parse);
  const phaseSide = m.evaluationBinding?.side;
  need(
    m.complete === true &&
      m.dirty === false &&
      m.exitCode === 0 &&
      m.commit === now.build.commit &&
      m.node === now.context.node &&
      m.platform === now.context.platform &&
      m.arch === now.context.arch &&
      m.lockHash === now.context.dependencyLockSha256 &&
      equal(m.sources, now.build.assets) &&
      ['baseline', 'candidate'].includes(phaseSide) &&
      m.evaluationBinding.boundBeforePlanner === true &&
      equal(p.sources[phaseSide], now.build.assets) &&
      p.cohorts.flatMap((c) => c.pairs).length === 1 &&
      equal(studyInput(p.cohorts[0].pairs[0].input), stream) &&
      equal(m.evaluationBinding.inputHashes, [
        p.cohorts[0].pairs[0].inputHash,
      ]) &&
      equal(m.evaluationBinding.protocol, p) &&
      equal(m.evaluationBinding.execution, p.execution) &&
      Date.parse(before.capturedAt) <= start &&
      start < finish &&
      finish <= Date.parse(after.capturedAt) &&
      ['primary', 'reverse'].includes(phase),
    'native execution bytes, tape, capture window or registered protocol do not match',
  );
  const sim = regularWithin(root, 'scripts/simulate-st.cjs');
  const replay = JSON.parse(
    execFileSync(process.execPath, [sim, '--replay', gameRoot], {
      cwd: root,
      encoding: 'utf8',
      timeout: 180000,
      maxBuffer: 8 * 1024 * 1024,
    }),
  );
  const result = endpoint(rows, summary);
  need(
    replay.mode === 'recorded-action-replay' &&
      replay.commitmentReplay === 'clock-tape-v1' &&
      replay.verified === true &&
      replay.locks === result.locks &&
      equal(replay.finalObservation, summary.finalObservation) &&
      Array.isArray(replay.adviceAdvanceMismatches) &&
      replay.adviceAdvanceMismatches.length === 0 &&
      trace.sha256 === hashFile(path.join(dir, trace.file)),
    'strict run replay disagrees',
  );
  const body = {
    schema: 'zz50-game-v1',
    evidenceFormat: 'native-v1',
    id: m.id,
    study,
    arm: phaseSide === 'baseline' ? 'stock' : 'candidate',
    phase,
    seed: stream.seed,
    build: now.build,
    context: now.context,
    protocol: gameProtocol(m),
    input: stream,
    startedAt: m.startedAt,
    finishedAt: m.finishedAt,
    elapsedMs: Math.round(summary.elapsedMs),
    result,
    trace,
    nativeFiles: [
      beforePath,
      afterPath,
      path.join(nativeRoot, 'manifest.json'),
      path.join(nativeRoot, 'protocol.json'),
      path.join(gameRoot, 'input.json'),
      path.join(gameRoot, 'summary.json'),
    ].map((f) => streamPath(dir, f)),
  };
  validateResult(body, body.protocol);
  const audit = {
    schema: 'zz50-strict-replay-v1',
    gameSha256: digest(body),
    traceSha256: trace.sha256,
    verifierSha256: now.context.verifierSha256,
    mode: 'recorded-actions-clock-tape-v1',
    complete: true,
    verified: true,
    revealsVerified: true,
    legalStScoring: true,
    commitmentsVerified: true,
    endpointSha256: result.endSha256,
    trajectorySha256: result.trajectorySha256,
    actions: rows.reduce((n, row) => n + (row.actions?.length ?? 0), 0),
    locks: result.locks,
    eligibleLines: result.lines,
    adviceAdvanceMismatches: 0,
    invalidMoves: 0,
    nativeReplay: replay,
  };
  const auditFile = path.join(gameRoot, 'zz50-audit.json');
  fs.writeFileSync(auditFile, JSON.stringify(audit) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  return { ...body, audit: streamPath(dir, auditFile) };
}
function sealedIndex(output, files) {
  need(files.length > 0 && files.length <= 100, 'index needs game records');
  const out =
    JSON.stringify({ schema: 'zz50-index-v1', games: files.map(read) }) + '\n';
  fs.writeFileSync(output, out, { flag: 'wx', mode: 0o600 });
  return { created: path.basename(output), sha256: hash(out) };
}

if (require.main === module) {
  const [command, ...args] = process.argv.slice(2);
  try {
    let value;
    if (command === 'snapshot' && args.length === 2) value = snapshot(...args);
    else if (command === 'input' && args.length === 1)
      value = inputOf(read(args[0]));
    else if (command === 'record' && args.length === 9) value = record(...args);
    else if (command === 'index' && args.length >= 2)
      value = sealedIndex(args[0], args.slice(1));
    else
      throw new Error(
        'native usage: snapshot CHECKOUT MACHINE_ID | input INPUT_JSON | record CHECKOUT MACHINE_ID BEFORE AFTER RUN GAME STUDY PHASE EVIDENCE_ROOT | index OUT GAME_JSON...',
      );
    console.log(JSON.stringify(value, null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 2;
  }
}
module.exports = { endpoint, gameProtocol, studyInput, inputOf, sealedIndex };
