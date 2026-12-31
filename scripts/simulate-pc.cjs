// Dedicated frozen panel: no tuning seeds or hidden suffix enter the coach.
const fs = require('node:fs');
const P = require('../pc-practice'),
  C = require('../pc-coach');
const E = require('./pc-evidence.cjs'),
  { seeds } = E;
function run(seed, cap = 7) {
  const game = P.session(seed),
    trace = [],
    initial = {
      state: E.clone(game.state),
      input: E.inputIdentity(seed, game.seen),
    },
    boundaries = [];
  let stop = 'pc-cap',
    retained = null;
  const start = performance.now();
  while (game.score.pcs < cap && trace.length < cap * 11 + 2) {
    const before = JSON.parse(JSON.stringify(game.state)),
      previousPCs = game.score.pcs;
    const advice = retained || C.decide(game.state, game.score);
    if (!['supported', 'reveal'].includes(advice.kind)) {
      stop = advice.reason;
      break;
    }
    if (!game.play(advice)) throw Error('Invalid advice');
    retained = C.follow(game.state, game.score, advice);
    if (game.score.pcs > previousPCs)
      boundaries.push({
        decision: trace.length,
        lock: game.score.locks,
        lines: game.score.lines,
        pc: game.score.pcs,
      });
    trace.push({
      before,
      target: advice.target || null,
      events: game.state.lastEvent ? [E.clone(game.state.lastEvent)] : [],
      actions: advice.actions,
      after: JSON.parse(JSON.stringify(game.state)),
      score: { ...game.score },
      work: E.work(advice),
    });
    if (game.score.failed) {
      stop = 'failed-cycle';
      break;
    }
    if (game.state.topOut) {
      stop = 'top-out';
      break;
    }
  }
  if (game.score.pcs < cap && stop === 'pc-cap') stop = 'decision-cap';
  // Independently drive actual inputs, without querying the coach or trusting targets.
  const replay = P.session(seed);
  for (const row of trace) {
    if (JSON.stringify(replay.state) !== JSON.stringify(row.before))
      throw Error('before mismatch');
    for (const action of row.actions)
      if (!replay.input(action)) throw Error('illegal input');
    if (
      JSON.stringify(replay.state) !== JSON.stringify(row.after) ||
      JSON.stringify(replay.score) !== JSON.stringify(row.score)
    )
      throw Error('replay mismatch');
  }
  return {
    seed,
    initial,
    boundaries,
    final: {
      state: E.clone(game.state),
      score: { ...game.score },
      input: E.inputIdentity(seed, game.seen),
    },
    pcs: game.score.pcs,
    locks: game.score.locks,
    lines: game.score.lines,
    stop,
    ms: performance.now() - start,
    replay: 'pass',
    oracle: {
      failedState: 'unknown — no complete oracle run',
      cycleStart: 'unknown — bounded live search is not an oracle',
    },
    failure:
      stop === 'pc-cap' ? null : { state: game.state, score: game.score },
    trace,
  };
}
function main(args) {
  if (process.version !== 'v24.22.0') throw Error('Use pinned Node v24.22.0');
  if (
    args.length % 2 ||
    args.some(
      (v, i) =>
        i % 2 === 0 && !['--out', '--verify', '--summary-out'].includes(v),
    ) ||
    new Set(args.filter((_, i) => i % 2 === 0)).size !== args.length / 2
  )
    throw Error('Unknown, duplicate or incomplete CLI option');
  const get = (flag) => {
    const i = args.indexOf(flag);
    return i < 0 ? null : args[i + 1];
  };
  const out = get('--out'),
    verify = get('--verify'),
    summary = get('--summary-out');
  if (
    summary &&
    require('node:path').resolve(summary) ===
      require('node:path').resolve(out || verify || '')
  )
    throw Error('Summary output must differ from primary');
  if (verify) {
    if (out) throw Error('Choose --out or --verify');
    const bytes = fs.readFileSync(verify),
      packet = JSON.parse(bytes);
    const result = { ...E.verifyPrimary(packet), fileSha256: E.hash(bytes) };
    if (summary)
      fs.writeFileSync(summary, JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify(result));
    return;
  }
  if (!out)
    throw Error(
      'Usage: node scripts/simulate-pc.cjs --out PRIMARY.json [--summary-out COMPACT.json] OR --verify PRIMARY.json [--summary-out COMPACT.json]',
    );
  const source = E.source();
  if (source.dirty)
    throw Error('Commit exact source before measuring primary evidence');
  const packet = {
    schema: E.schema,
    complete: false,
    policy: E.policy,
    seeds,
    source,
    runtime: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
    },
    startedAt: new Date().toISOString(),
    rows: [],
  };
  for (const seed of seeds) {
    const r = run(seed);
    E.verifyEpisode(r, E.policy.capPCs, { policyReplay: false });
    packet.rows.push(r);
    console.log(seed, r.pcs, r.stop);
    fs.writeFileSync(out, JSON.stringify(packet, null, 2) + '\n');
  }
  packet.summary = E.summarize(packet.rows);
  packet.complete = true;
  packet.finishedAt = new Date().toISOString();
  const result = E.verifyPrimary(packet),
    bytes = JSON.stringify(packet, null, 2) + '\n';
  fs.writeFileSync(out, bytes);
  if (summary)
    fs.writeFileSync(
      summary,
      JSON.stringify({ ...result, fileSha256: E.hash(bytes) }, null, 2) + '\n',
    );
  console.log(packet.summary);
}
if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(e.stack);
    process.exitCode = 1;
  }
}
module.exports = { seeds, run, main };
