# Experimental 6–3 bank-balance coach

This is one separate policy using the shared `st-zero-v2` manual physics.
It does not load the ST planner or its obligations, opening, Reset or scoring
rules. Column 7 must be empty in the settled board. Empty and partial banks
are valid. Blockage suppresses advice, never manual controls; restoration
re-enables normal advice, not a repair mode.

Every recommendation contains six native replay-checked locks using only the
current active piece, Hold and at most six visible previews. A clear is allowed
only when the locked I's four actual cells occupy column 7 and match all four
pre-clear removed rows. Smaller clears, spins, off-well quads and top-out are
rejected. The client binds advice to the current public request, independently
replays it, discards stale replies and terminates a stalled Worker after 6.5s.

The initial ranking compares checked endpoints using holes, absolute height,
relative mean bank height, roughness and deep pits. Stable enumeration order breaks equal-cost ties. It does not reward elapsed time or
an earlier clear in isolation. The weights are an engineering hypothesis,
not proof of sustained play. Search is bounded at 90,000 combined enumeration-node and verification-action
units, with a 4,000-node root allocation, eight retained endpoints and a six-lock
public horizon. Duplicate endpoints retain board, pose, Hold, queue order,
stream cursor and rules; action-count revision alone does not change future
reachability. Each depth has a reserved share of remaining work. No shorter
partial plan is returned as a completed six-lock result. A two-lock diagnostic
option uses the same search and budget for comparison. Incomplete enumeration is reported separately from returned advice.
Client replay validation is additional bounded verification, not search.

Advice is experimental and may abstain. Moving a piece triggers a fresh
request; stable-target retention is not implemented. Advice ON/OFF hides both
target and explanation. Manual invalid clears permanently disqualify the
current run's milestone, even if the well is restored or the placement undone.
Restart or New run resets that qualification. Ordinary line totals remain visible.

## Development evidence

Before tuning, freeze twenty dedicated seeds and the protocol outside Git.
Run on pinned Node 24.22.0:

```
node scripts/simulate-six-three.cjs PROTOCOL_JSON NEW_OUTPUT_DIRECTORY
node scripts/simulate-six-three.cjs --verify OUTPUT_DIRECTORY
```

The native seven-bag uses the shared shuffle and a recorded LCG32 generator.
Private draws remain in the runner; only normal public reveals enter requests.
Source hashes, exact requests, witnesses, actual clears, reveals, stop reasons
and per-decision budget limits are retained. Replay verification does not
rerun the coach. The baseline is a new 6–3 development cohort, not the ST panel.

The milestone remains **20/20 from empty, each earning 100 eligible lines via
25 column-7 Tetrises**. Abstentions, incomplete runs and safety caps do not pass.
Passing unit tests or a short browser trace does not meet this milestone.
No merge or deployment is implied by this development branch.

## First longer-horizon comparison

On the twenty development seeds frozen before tuning (2026121801–2026121820),
the six-lock build reached the 100-line cap in all twenty games: 500 actual
column-7 I Tetrises and 5,065 native replay-verified locks. The original two-lock
12,000-unit baseline scored 504 lines and the same-search two-lock 90,000-unit
control scored 560; neither completed the target. The six-lock build scored
2,000 lines with twenty wins against each control, no losses or prohibited
clears. The lower quartile including ties was 100 lines; all twenty results
were capped at that value.

Cloud advice latency was median 130 ms / p95 176 ms / max 477 ms, versus median 21 ms / p95
43 ms for the same-budget two-lock control. Twelve of 5,065 six-lock decisions
had incomplete placement enumerations; every returned path was checked in
full. This is a finite development-cohort result, not an unseen-seed test,
indefinite-play guarantee or player-device latency promise. No ranking weights
were tuned during these runs. The historical baseline also differs in work
allowance and beam structure; use the matched 90,000-unit control when assessing
lookahead depth.

## Watch or simulate the coach

In manual practice, **Restart** keeps the original active piece and six previews
and reshuffles later bags. Use the **Restart** key or **New run** to shuffle
from the start. In the simulator, both controls return to the beginning of the
current seed and pause. Only **New run** applies changes to mode,
seed or lock cap.

The browser entry point is **six-three.html → Mode: 6–3 coach simulator → New
run → Run coach**. Enter a seed and lock cap before New run. Step plays exactly
one checked placement; Pause stops automatic play, and manual input also pauses
it. Manual practice remains the default. There is no ST/6–3 strategy switch
inside a run and no ST planner is loaded. The existing ST simulator is a CLI,
not a browser simulator panel.

The simulator uses the same six-three Worker and native lock/replay boundary
as practice, with only active/Hold/six previews passed to the coach. Hidden
seven-bag draws stay in the execution host. Each selected first lock is checked
again before execution; subsequent advice is computed from the genuinely
revealed successor. It stops on abstention, invalid advice, top-out, disallowed
lock, 100 eligible lines or the selected lock cap. A Worker timeout is a stop,
not a successful game. The browser's 6.5-second Worker watchdog remains active.
Background tabs can delay simulation; displayed progress is not a latency
benchmark. Manual intervention or Undo is practice, not a from-empty benchmark.

For one reproducible run on pinned Node, without creating a twenty-seed panel:

```
node scripts/simulate-six-three.cjs --seed 2026121801 --max-locks 1000 --out /tmp/six-three-run
node scripts/simulate-six-three.cjs --verify /tmp/six-three-run
```

The output directory must be new. It contains protocol/source hashes, JSONL
requests/advice/actual events/reveals, result totals and a replay receipt. The
CLI has a 30-minute single-run safety bound and checks elapsed decision time
against 6.5 seconds after each synchronous call; unlike the browser Worker,
it cannot interrupt a stuck synchronous call. One run is never labelled the
20/20 milestone. The existing frozen-panel command is unchanged. Neither CLI
mode changes ST simulation defaults or consumes ST proof/state.
