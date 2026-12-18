// Dedicated 6–3 development panel; never passes private draws into the coach.
'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const R = require('../st-rules'),
  C = require('../six-three-coach'),
  L = require('../lab-player');
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
const source = Object.fromEntries(
  [
    'st-rules.js',
    'lab-player.js',
    'six-three-coach.js',
    'six-three-worker.js',
    'scripts/simulate-six-three.cjs',
  ].map((f) => [f, hash(fs.readFileSync(path.join(__dirname, '..', f)))]),
);
function generator(seed) {
  let value = seed >>> 0,
    bag = [];
  const random = () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
  return () => {
    if (!bag.length) bag = L.bag(random);
    return bag.shift();
  };
}
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function initial(draw) {
  const s = R.createState({
    rules: R.PROFILE.id,
    active: draw(),
    streamCursor: 1,
  });
  while (s.queue.length < 6) s.queue.push(draw());
  return s;
}
function verify(directory) {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(directory, 'result.json')),
  );
  if (!equal(source, manifest.source)) throw Error('Source mismatch');
  let locks = 0,
    quads = 0;
  for (const row of manifest.results) {
    const file = path.join(directory, `${row.seed}.jsonl`);
    const bytes = fs.readFileSync(file);
    if (hash(bytes) !== row.sha256) throw Error('Trace digest mismatch');
    const draw = generator(row.seed);
    let s = initial(draw),
      lines = 0;
    for (const line of bytes.toString().trim().split('\n').filter(Boolean)) {
      const t = JSON.parse(line);
      if (!equal(C.publicState(s), t.request))
        throw Error('Request/identity mismatch');
      if (!C.check(s, t.advice).valid)
        throw Error('Invalid public certificate');
      const replay = R.replay(s, t.advice.path[0]);
      if (!replay.valid || replay.events.length !== 1)
        throw Error('Invalid physical path');
      const e = replay.events[0];
      if (!equal(e, t.event)) throw Error('Clear/event mismatch');
      if (!C.validLayout(replay.state) || (e.lines && !C.eligibleClear(e)))
        throw Error('Disallowed lock');
      const reveals = [];
      s = replay.state;
      while (s.queue.length < 6) {
        const piece = draw();
        s.queue.push(piece);
        reveals.push(piece);
      }
      if (!equal(reveals, t.reveals) || !equal(C.publicState(s), t.after))
        throw Error('Reveal/state mismatch');
      lines += e.lines;
      locks++;
      if (e.lines) quads++;
    }
    if (lines !== row.lines || row.quads !== lines / 4)
      throw Error('Score mismatch');
  }
  const receipt = {
    verified: true,
    games: manifest.results.length,
    locks,
    quads,
    source,
  };
  fs.writeFileSync(
    path.join(directory, 'replay.json'),
    JSON.stringify(receipt, null, 2),
  );
  console.log(JSON.stringify(receipt));
}
function run(protocolFile, directory) {
  if (process.version !== 'v24.22.0') throw Error('Use pinned Node 24.22.0');
  const bytes = fs.readFileSync(protocolFile),
    protocol = JSON.parse(bytes);
  if (protocol.seeds.length !== 20 || new Set(protocol.seeds).size !== 20)
    throw Error('Exactly twenty distinct frozen seeds required');
  if (
    protocol.seeds.some(
      (s) => !Number.isSafeInteger(s) || s < 0 || s > 0xffffffff,
    ) ||
    protocol.preview !== 6 ||
    protocol.rules !== R.PROFILE.id ||
    protocol.search.rootNodes !== C.DEFAULTS.rootNodes ||
    protocol.search.beam !== C.DEFAULTS.beam ||
    ![2, 6].includes(protocol.search.depth)
  )
    throw Error('Protocol/engine mismatch');
  fs.mkdirSync(directory);
  fs.writeFileSync(path.join(directory, 'protocol.json'), bytes);
  const result = {
    protocolHash: hash(bytes),
    source,
    node: process.version,
    generator:
      'LCG32 1664525/1013904223; shared LabPlayer Fisher-Yates seven-bag; shift order',
    started: new Date().toISOString(),
    results: [],
    unrun: [],
    milestone: false,
  };
  const end = Date.now() + protocol.batchWallLimitMinutes * 60000;
  for (const seed of protocol.seeds) {
    if (Date.now() >= end) {
      result.unrun.push(seed);
      continue;
    }
    const draw = generator(seed);
    let s = initial(draw);
    const traceFile = path.join(directory, `${seed}.jsonl`);
    fs.writeFileSync(traceFile, '');
    const row = {
      seed,
      lines: 0,
      quads: 0,
      locks: 0,
      stop: 'lock-cap',
      decisions: 0,
      cappedDecisions: 0,
      nodes: 0,
      replayActions: 0,
      abstention: null,
      latenciesMs: [],
    };
    while (row.locks < protocol.episode.maxLocks) {
      if (Date.now() >= end) {
        row.stop = 'batch-wall-limit';
        break;
      }
      const start = Date.now(),
        request = C.publicState(s),
        advice = C.decide(request, {
          maxNodes: protocol.search.maxNodes,
          depth: protocol.search.depth,
        });
      const elapsed = Date.now() - start;
      row.latenciesMs.push(elapsed);
      row.decisions++;
      row.nodes += advice.metrics.nodes;
      row.replayActions += advice.metrics.replayActions;
      if (advice.metrics.incompleteEnumerations) row.cappedDecisions++;
      if (elapsed > protocol.search.workerWatchdogMs) {
        row.stop = 'watchdog';
        break;
      }
      if (advice.kind !== 'supported') {
        row.stop = 'abstention';
        row.abstention = { reason: advice.reason, metrics: advice.metrics };
        break;
      }
      if (!C.check(request, advice).valid)
        throw Error('Coach returned invalid certificate');
      const replay = R.replay(s, advice.path[0]);
      if (!replay.valid || replay.events.length !== 1)
        throw Error('Invalid lock');
      const event = replay.events[0];
      if (event.topOut) {
        row.stop = 'topout';
        break;
      }
      if (
        !C.validLayout(replay.state) ||
        (event.lines && !C.eligibleClear(event))
      ) {
        row.stop = 'disallowed-lock';
        break;
      }
      s = replay.state;
      const reveals = [];
      while (s.queue.length < 6) {
        const piece = draw();
        s.queue.push(piece);
        reveals.push(piece);
      }
      fs.appendFileSync(
        traceFile,
        JSON.stringify({
          request,
          advice,
          elapsedMs: elapsed,
          event,
          reveals,
          after: C.publicState(s),
        }) + '\n',
      );
      row.locks++;
      row.lines += event.lines;
      if (event.lines) row.quads++;
      if (row.lines >= 100) {
        row.stop = 'milestone';
        break;
      }
    }
    const content = fs.readFileSync(traceFile);
    row.sha256 = hash(content);
    result.results.push(row);
    result.milestone =
      result.results.length === 20 &&
      result.results.every((r) => r.stop === 'milestone' && r.quads === 25) &&
      !result.unrun.length;
    fs.writeFileSync(
      path.join(directory, 'result.json'),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(row));
  }
  result.finished = new Date().toISOString();
  fs.writeFileSync(
    path.join(directory, 'result.json'),
    JSON.stringify(result, null, 2),
  );
  verify(directory);
}
const args = process.argv.slice(2);
if (args[0] === '--verify' && args.length === 2) verify(args[1]);
else if (args.length === 2) run(args[0], args[1]);
else
  throw Error(
    'Usage: node scripts/simulate-six-three.cjs PROTOCOL_JSON NEW_OUTPUT_DIRECTORY | --verify OUTPUT_DIRECTORY',
  );
