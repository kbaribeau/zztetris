'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const cli = path.resolve(
  __dirname,
  '../scripts/release-validation/baseline.cjs',
);
const native = path.resolve(
  __dirname,
  '../scripts/release-validation/baseline-native.cjs',
);
const { digest, hash } = require(cli);

function testStudy(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zz50-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (file, data, asText = false) => {
    const bytes = asText ? data : JSON.stringify(data) + '\n';
    fs.writeFileSync(path.join(root, file), bytes);
    return { file, sha256: hash(bytes) };
  };
  const h = (x) => hash(String(x));
  const iso = (n) =>
    new Date(Date.UTC(2026, 11, 13, 17, 0, 0) + n).toISOString();
  const files = [
    'st-planner.js',
    'st-worker.js',
    'st-rules.js',
    'scripts/simulate-st.cjs',
    'scripts/lib/st-simulation.cjs',
    'scripts/lib/st-simulation-runner.cjs',
    'scripts/lib/st-source-files.cjs',
  ];
  const published = {
    commit: '1'.repeat(40),
    tree: 'a'.repeat(40),
    assets: Object.fromEntries(files.map((f) => [f, h(f)])),
  };
  const candidate = {
    commit: '2'.repeat(40),
    tree: 'b'.repeat(40),
    parent: published.commit,
    assets: { ...published.assets, 'st-planner.js': h('candidate bytes') },
  };
  const context = {
    machineSha256: h('local Mac fixture identity'),
    runtimeBinarySha256: h('node binary'),
    installedDepsSha256: h('deps'),
    dependencyLockSha256: h('dep lock'),
    runnerSha256: h('runner'),
    verifierSha256: h('strict verifier'),
    timingPolicySha256: h('timing policy'),
    osRelease: '25.6.0',
    node: 'v24.22.0',
    platform: 'darwin',
    arch: 'arm64',
    lane: 'production-wall-clock',
    parallel: 1,
  };
  const protocol = {
    start: 'native-empty',
    rng: 'mulberry32-seven-bag-v1',
    visiblePreview: 6,
    hold: true,
    depth: null,
    lineCap: null,
    stop: 'natural-or-fixed-lock-limit',
    scoring: 'eligible-st-lines-v1',
    width: 8,
    nodes: 90000,
    deadlineMs: 5000,
    watchdogMs: 6500,
    episodeMs: 600000,
    locks: 2000,
  };
  const panel = Array.from({ length: 20 }, (_, i) => ({
    seed: i,
    startSha256: h('empty'),
    revealSha256: h('stream ' + i),
  }));
  const plan = {
    schema: 'zz50-plan-v1',
    evidenceFormat: 'synthetic-test-v1',
    id: 'prospective experiment',
    openedAt: iso(0),
    published,
    candidate,
    context,
    protocol,
    panel,
    controls: [0, 1],
    timingSensitive: [1],
  };
  function game(slot, seed, side, start, phase = 'primary') {
    const id = slot + '-' + seed;
    const baseline = side !== 'candidate';
    const winningCandidate = !baseline && seed === 0;
    const rows = [
      { locks: 40, lines: 10 },
      { locks: 60, lines: 20 },
    ];
    const dims = rows[winningCandidate ? 1 : 0];
    const g = {
      schema: 'zz50-game-v1',
      evidenceFormat: 'synthetic-test-v1',
      id,
      study: side === 'archive' ? 'prior published experiment' : plan.id,
      arm: side === 'stock' ? 'stock' : 'candidate',
      phase,
      seed,
      build:
        side === 'archive'
          ? { ...published, commit: '9'.repeat(40) }
          : baseline
            ? published
            : candidate,
      context,
      protocol,
      input: panel[seed],
      startedAt: iso(start),
      finishedAt: iso(start + 500),
      elapsedMs: 450,
      result: {
        ...dims,
        stopReason: 'abstention',
        stopCategory: 'abstention/not-reported',
        censored: false,
        outerTimeouts: 0,
        watchdogs: 0,
        resets: { starts: 1, completions: 1, resumptions: 0 },
        endSha256: h('endpoint ' + seed + ':' + dims.locks),
        trajectorySha256: h('trajectory ' + seed + ':' + dims.locks),
      },
      trace: put(id + '.jsonl', 'separate execution evidence ' + id, true),
    };
    return seal(g);
  }
  function seal(record) {
    const { audit: _removed, ...g } = record;
    return {
      ...g,
      audit: put(g.id + '.audit.json', {
        schema: 'zz50-strict-replay-v1',
        gameSha256: digest(g),
        traceSha256: g.trace.sha256,
        verifierSha256: g.context.verifierSha256,
        mode: 'recorded-actions-clock-tape-v1',
        complete: true,
        verified: true,
        revealsVerified: true,
        legalStScoring: true,
        commitmentsVerified: true,
        endpointSha256: g.result.endSha256,
        trajectorySha256: g.result.trajectorySha256,
        actions: g.result.locks * 3,
        locks: g.result.locks,
        eligibleLines: g.result.lines,
        adviceAdvanceMismatches: 0,
        invalidMoves: 0,
      }),
    };
  }
  const archive = panel.map(({ seed }) =>
    game('archive', seed, 'archive', -25000 + seed * 1000),
  );
  const candidates = panel.map(({ seed }) =>
    game('candidate', seed, 'candidate', 500 + seed * 1000),
  );
  const stock = panel.map(({ seed }) =>
    game('stock', seed, 'stock', seed * 1000),
  );
  candidates.push(game('reverse-c', 0, 'candidate', 21000, 'reverse'));
  stock.push(game('reverse-s', 0, 'stock', 21500, 'reverse'));
  const run = (mode, opts = {}) => {
    const docs = [
      put('plan.json', plan),
      put('archive.json', { schema: 'zz50-index-v1', games: archive }),
    ];
    if (mode !== 'plan')
      docs.push(
        put('candidate.json', { schema: 'zz50-index-v1', games: candidates }),
        put('stock.json', { schema: 'zz50-index-v1', games: stock }),
      );
    if (opts.undoPin) docs[0].sha256 = h('wrong');
    const x = spawnSync(
      process.execPath,
      [cli, mode, ...docs.flatMap((d) => [path.join(root, d.file), d.sha256])],
      { encoding: 'utf8' },
    );
    assert.equal(x.signal, null);
    return { status: x.status, doc: JSON.parse(x.stdout) };
  };
  return { run, root, plan, archive, candidates, stock, seal, h, iso };
}

test('same exact tree and executed content, despite a different archived commit, passes a full shadow', (t) => {
  const x = testStudy(t);
  const r = x.run('shadow');
  assert.equal(r.status, 0);
  assert.equal(r.doc.decision, 'shadow-agrees');
  assert.equal(r.doc.evidenceFormat, 'synthetic-test-v1');
  assert.equal(r.doc.liveReuseAuthorized, false);
  assert.equal(r.doc.fullFreshComparison.stockTotal, 200);
  assert.equal(r.doc.fullFreshComparison.candidateTotal, 210);
  assert.deepEqual(r.doc.consequential, [0]);
  assert.deepEqual(r.doc.freshControlsVerified, [0, 1]);
  assert.equal(r.doc.fullFreshComparison.rows.length, 20);
  assert.equal(r.doc.timing.primaryGamesInModeledReuse, 22);
  assert.equal(r.doc.timing.observedOmittableStockGameMs, 18 * 450);
  assert.equal(r.doc.timing.actualSavingsInShadowMs, 0);
});
test('plan demands compatible complete archive without launching anything', (t) => {
  const x = testStudy(t);
  const r = x.run('plan');
  assert.equal(r.status, 0);
  assert.equal(r.doc.decision, 'shadow-plan-only');
  assert.equal(r.doc.requireFullCandidate.length, 20);
  assert.deepEqual(r.doc.requireFreshStock, [0, 1]);
});
test('small fresh control set can produce compatible evidence but not a full shadow', (t) => {
  const x = testStudy(t);
  x.stock.splice(2, 18);
  assert.equal(x.run('assess').doc.decision, 'compatible-evidence-only');
  assert.match(x.run('shadow').doc.reason, /entire 20-game primary/);
});
test('stale bytes despite same Git tree or a release token do not qualify', (t) => {
  const x = testStudy(t);
  x.archive[2] = x.seal({
    ...x.archive[2],
    build: {
      ...x.archive[2].build,
      assetLabel: 'same label',
      assets: {
        ...x.archive[2].build.assets,
        'st-planner.js': x.h('other planner bytes'),
      },
    },
  });
  const r = x.run('plan');
  assert.equal(r.status, 2);
  assert.match(r.doc.reason, /tree or executed asset bytes changed/);
});
test('cold fallback detects dirty-tape manifest, missing environment identity and missing pin', (t) => {
  const x = testStudy(t);
  assert.equal(x.run('plan', { undoPin: true }).status, 2);
  x.archive[2] = x.seal({
    ...x.archive[2],
    context: { ...x.archive[2].context, runtimeBinarySha256: null },
  });
  assert.match(x.run('plan').doc.reason, /missing exact Mac/);
  x.archive[2] = x.seal({
    ...x.archive[2],
    context: x.plan.context,
    input: { ...x.archive[2].input, revealSha256: x.h('wrong tape') },
  });
  assert.match(x.run('plan').doc.reason, /reveal tape changed/);
});
test('equal lines with a changed stop or watchdog do not count as stable stock', (t) => {
  const x = testStudy(t);
  const row = x.stock[1];
  x.stock[1] = x.seal({
    ...row,
    result: { ...row.result, stopCategory: 'abstention/node-limit' },
  });
  assert.match(x.run('shadow').doc.reason, /fresh stock drift/);
  x.stock[1] = x.seal({ ...row, result: { ...row.result, watchdogs: 1 } });
  assert.match(x.run('shadow').doc.reason, /timeout or watchdog/);
});
test('equal lines and stop with different action/public-state trajectory fail the fresh control', (t) => {
  const x = testStudy(t);
  const row = x.stock[1];
  x.stock[1] = x.seal({
    ...row,
    result: { ...row.result, trajectorySha256: x.h('different legal replay') },
  });
  assert.match(x.run('shadow').doc.reason, /fresh stock drift/);
});
test('an apparent gain that flips when order is reversed remains unverified', (t) => {
  const x = testStudy(t);
  x.candidates[20] = x.seal({ ...x.candidates[20], result: x.stock[0].result });
  assert.match(x.run('shadow').doc.reason, /not reproduced in both orders/);
});
test('material regression is included and not silently vetoed after reproducing it', (t) => {
  const x = testStudy(t);
  const c = x.candidates[0].result;
  for (const i of [0, 20])
    x.candidates[i] = x.seal({
      ...x.candidates[i],
      result: { ...c, lines: 4 },
    });
  const r = x.run('shadow');
  assert.equal(r.status, 0);
  assert.equal(r.doc.fullFreshComparison.losses, 1);
  assert.equal(r.doc.fullFreshComparison.metricVerdict, 'no-positive-mean');
  assert.equal(r.doc.liveReuseAuthorized, false);
});
test('missing seed, missing evidence, symlink, or bad checksum fail closed', (t) => {
  const x = testStudy(t);
  const last = x.archive.pop();
  assert.match(x.run('plan').doc.reason, /entire 20-game primary/);
  x.archive.push(last);
  const p = path.join(x.root, x.archive[0].trace.file);
  fs.renameSync(p, p + '.original');
  assert.equal(x.run('plan').status, 2);
  fs.symlinkSync(p + '.original', p);
  assert.match(x.run('plan').doc.reason, /symlink/);
  fs.unlinkSync(p);
  fs.writeFileSync(p, 'tampered');
  assert.match(x.run('plan').doc.reason, /evidence bytes do not match/);
});
test('valid hashes cannot rescue an audit for another game; archives cannot stand in for fresh controls', (t) => {
  const x = testStudy(t);
  const old = x.archive[10];
  x.archive[10] = { ...old, audit: x.archive[11].audit };
  assert.match(x.run('plan').doc.reason, /strict independent replay/);
  x.archive[10] = old;
  x.stock[0] = x.seal({
    ...x.stock[0],
    startedAt: x.iso(-10000),
    finishedAt: x.iso(-9500),
  });
  assert.match(x.run('shadow').doc.reason, /wrong capture window/);
});
test('a concurrent staging run is not a valid serial-timing comparison', (t) => {
  const x = testStudy(t);
  x.candidates[0] = x.seal({
    ...x.candidates[0],
    startedAt: x.stock[0].startedAt,
    finishedAt: x.stock[0].finishedAt,
  });
  assert.match(x.run('shadow').doc.reason, /not serial/);
});
test('native tape fingerprints come from bytes and scoped seed identity, not a raw label', (t) => {
  const x = testStudy(t);
  const input = path.join(x.root, 'input.json');
  const value = {
    scenario: 'empty',
    seed: 19,
    rng: 'mulberry32-seven-bag-v1',
    initial: { board: ['..........'], hold: null },
    future: ['I', 'J', 'L'],
  };
  fs.writeFileSync(input, JSON.stringify(value));
  const r = spawnSync(process.execPath, [native, 'input', input], {
    encoding: 'utf8',
  });
  assert.equal(r.status, 0);
  assert.deepEqual(JSON.parse(r.stdout), {
    seed: 19,
    startSha256: digest(value.initial),
    revealSha256: digest(value.future),
  });
  value.initial.board[0] = 'J.........';
  fs.writeFileSync(input, JSON.stringify(value));
  assert.equal(
    spawnSync(process.execPath, [native, 'input', input], { encoding: 'utf8' })
      .status,
    2,
  );
});
test('native endpoint recounts eligible events and rejects a single or an unproved score', () => {
  const { endpoint } = require(native);
  const after = { queue: ['J', 'O', 'I', 'T', 'S', 'Z'], hold: 'L' };
  const stop = {
    disposition: 'abstention',
    status: 'no-supported-continuation-found',
    exhaustion: 'not-reported',
    nodeLimitReached: false,
    timeLimitReached: false,
  };
  const summary = {
    locks: 1,
    lines: 2,
    invalidRecommendations: 0,
    censored: false,
    stop: 'abstention',
    reset: { starts: [], completions: [] },
    finalObservation: after,
  };
  const rows = [
    { kind: 'tracking-start', commitmentReplay: 'clock-tape-v1' },
    {
      kind: 'lock',
      lock: 1,
      after,
      actions: [{ action: 'HD' }],
      event: { type: 'T', spin: 'full', lines: 2 },
      metrics: { lines: 2 },
    },
    { kind: 'stop', lock: 1, decisionOutcome: stop },
    { kind: 'summary', summary },
  ];
  assert.equal(endpoint(rows, summary).lines, 2);
  rows[1].event.lines = 1;
  assert.throws(() => endpoint(rows, summary), /outside eligible ST play/);
  rows[1].event.lines = 2;
  summary.lines = 4;
  assert.throws(() => endpoint(rows, summary), /no complete natural-stop/);
});
test('native index seals evidence without replacing an existing manifest', (t) => {
  const x = testStudy(t);
  const output = path.join(x.root, 'sealed.json');
  const game = path.join(x.root, 'one.json');
  fs.writeFileSync(game, JSON.stringify(x.archive[0]));
  const cmd = () =>
    spawnSync(process.execPath, [native, 'index', output, game], {
      encoding: 'utf8',
    });
  const r = cmd();
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).sha256, hash(fs.readFileSync(output)));
  assert.equal(cmd().status, 2);
});
test('native records cannot be promoted with missing or tampered original provenance', (t) => {
  const x = testStudy(t);
  x.plan.evidenceFormat = 'native-v1';
  for (const [i, row] of x.archive.entries())
    x.archive[i] = x.seal({ ...row, evidenceFormat: 'native-v1' });
  assert.match(x.run('plan').doc.reason, /incomplete native provenance files/);
  const nativeFiles = Array.from({ length: 6 }, (_, i) => ({
    file: 'native-' + i + '.json',
    sha256: x.h('original'),
  }));
  x.archive[0] = x.seal({ ...x.archive[0], nativeFiles });
  assert.equal(x.run('plan').status, 2);
  for (const ref of nativeFiles)
    fs.writeFileSync(path.join(x.root, ref.file), 'original');
  fs.writeFileSync(path.join(x.root, nativeFiles[3].file), 'tampered');
  assert.match(
    x.run('plan').doc.reason,
    /evidence bytes do not match: native-3.json/,
  );
  fs.writeFileSync(path.join(x.root, nativeFiles[3].file), 'original');
  assert.match(
    x.run('plan').doc.reason,
    /actual native replay receipt is missing/,
  );
});
