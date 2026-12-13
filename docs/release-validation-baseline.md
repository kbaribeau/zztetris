# ZZ-50: verified stock baseline shadow pilot

The release decision still uses the existing full fresh comparison. These tools
collect and verify reusable evidence in shadow mode. They never skip an actual
release check, run a timed simulation, alter coaching or budgets, push code, or
grant release approval. If a required identity, control, replay, or endpoint
does not agree, the checker exits 2 with `rerun-stock`.

## What the first historical shadow showed

The tested ZZ-47 candidate `945c8bf…` and published `44a7948…` have the
same exact tree `faf572c…`. All 20 archived candidate executions and the 20
fresh ZZ-40 stock executions matched on 58 source hashes (including the actual
planner/worker and simulation runner), dependency-lock hash, recorded
Node/platform/architecture/CPU, frozen configs and tapes. The stocks also
matched on the played and retained public trajectory, eligible lines, locks,
terminal decision, Reset progression and final observation. Each trace had its
own recorded-clock replay receipts. Raw clock samples are not expected to match.

Both stock references support the same conclusion for ZZ-40: **816 → 876
eligible lines** across 20 tapes (**40.8 → 43.8 per game, +7.35%**) with one win,
19 ties, and zero losses. The changed game, 2375731241, repeated 64 → 124 in both
orders. With that game and timing-sensitive 1634016445 retained as full fresh
controls, 18 primary stock games could have been omitted (40 → 22 primary
executions, two further reverse-order executions in either method). Their actual
recorded game durations sum to **26m 51.49s**; it is an estimate of reducible
game time for this one historical comparison, not achieved wall-time savings.
The historical shadow did not skip anything.

The legacy archives lack a prospectively pinned machine fingerprint, exact Node
binary and installed dependency digest, and a bound verifier/timing receipt.
They confirm the comparison, **not** eligibility for operational stock reuse.
Replay this offline, read-only study from separately extracted, verified private
ZZ-47 and ZZ-40 full archives:

```sh
node scripts/release-validation/baseline-history.cjs /path/to/zz47 /path/to/zz40
```

Recover those exact archives from the respective tracker issues. The script
checks their pinned checksum lists and required evidence before inspecting the
native records; it does not call the simulator or execute anything from the
archives.

## First prospective shadow on the release Mac

Use Node pinned by the clean checkout’s `package.json`, the existing serial
native `simulate-st.cjs --protocol ... --side ...` runner and both independently
verified candidate and published worktrees. Do not change the active
comparison or replace Mac timing with a cloud comparison.

1. Once on that Mac, create a dedicated private stable random **benchmark
   machine ID** outside either checkout, for example:
   `(umask 077; set -C; openssl rand -hex 32 > "$HOME/.zz50-benchmark-machine")`.
   Do not send the ID, use a hardware serial number, or copy the ID to another
   computer. The exporter retains only its fingerprint combined with local
   machine identity, not the raw ID or hostname. A new/reimaged computer needs
   a new ID and a fresh stock baseline.
2. Capture the exact clean stock and candidate worktrees with `snapshot`
   below. Status must be clean and the engine version exact. The exporter
   hashes the complete repo-owned simulation source closure, source tree/commit,
   actual Node binary, lockfile, installed dependency bytes if present, timing
   policy, and the checker/verifier sources. Do not use a label or a version
   string in place of file hashes. Use a separately verified Git/Pages receipt
   to identify the actual published parent.
3. Make a frozen `zz50-plan-v1` JSON before starting the panel (required
   fields below). Use the two snapshots for the `published`, `candidate`, and
   `context` properties; the context must agree. Use the exporter’s `input`
   command on the recorded native protocol’s input JSON for each of the same
   20 seeds to construct the `panel` array. The command also accepts a frozen
   one-seed native protocol directly, before a timed game exists. Support at
   least two fresh stock
   controls, including the known timing-sensitive case, and record the list in
   the plan. Save the plan SHA-256 outside the work directory in the tracker or
   verified receipt before measurements. A pinned digest must be retained
   independently; hashing an untrusted sidecar only after it arrives is not
   provenance.
4. Run the **entire** current workflow on the Mac: all 20 fresh stock and all
   20 candidate runs serially, and repeat consequential differences in the
   opposite order. Wrap each native game or set of unchanged serial games in
   pre/post snapshots from the actual worktree. Keep raw trace/manifest/
   protocol/input/summary and the same snapshots under the evidence directory.
   Run the native command and snapshot from the same unchanged shell with
   coverage, runtime overrides, and other instrumentation off. Capture with
   unrelated work stopped or otherwise in the same isolated timing state;
   checksum equality does not establish equivalent CPU contention. Do not label
   old evidence as a fresh live-clock control.
5. For each existing native game already run, `record` checks the same
   actual checkout, context, source map and run metadata, independently calls
   the exact native **recorded-action replay** (`--replay`, not `--rerun`), checks
   native witness and commitment replay, and recounts the eligible ST clears.
   It writes a strict replay sidecar tied to the exact game and trace, not an
   operator-asserted boolean. The current exporter accepts complete natural
   abstentions only; other or ambiguous stop classes use full fresh stock.
   The six original provenance refs are sealed and checked alongside the
   trace and strict replay, so a partial artifact cannot be promoted later.
   Validate every emitted game and repeat before building the pinned index.
6. Seal one 20-primary archived stock index, one candidate primary+reverse
   index, and one fresh stock primary+reverse index in their evidence
   directories. Pin their exact SHA-256s independently with the artifact. The
   earliest future native-to-native shadow requires an older prospective stock
   index from this instrumented capture process. An exact candidate tree may
   become that archived stock index only after independent confirmation that
   those same bytes/tree were published. The very first instrumented recording
   therefore establishes stock evidence, without claiming a complete reuse
   shadow on archives that lack those fields.
7. Run `baseline.cjs shadow` with the four externally pinned documents.
   Inspect both per-seed comparisons, stop/Reset outcomes, and estimated game
   time. `plan` only preflights the archive, and `assess` only verifies partial
   controls; neither replaces `shadow` or the release gate. Test outputs labeled
   `synthetic-test-v1` are not execution evidence. Keep full fresh results
   authoritative even on `shadow-agrees`; this tool never enables stock reuse.

```sh
node scripts/release-validation/baseline-native.cjs snapshot "$WORKTREE" "$MACHINE_ID" > "$EVIDENCE/pre.json"
# Existing fixed-protocol simulator invocation on the measured Mac goes here.
node scripts/release-validation/baseline-native.cjs snapshot "$WORKTREE" "$MACHINE_ID" > "$EVIDENCE/post.json"
node scripts/release-validation/baseline-native.cjs input "$NATIVE_GAME/input.json"
node scripts/release-validation/baseline-native.cjs record "$WORKTREE" "$MACHINE_ID" \
  "$EVIDENCE/pre.json" "$EVIDENCE/post.json" "$NATIVE_RUN" "$NATIVE_GAME" "$STUDY_ID" \
  primary "$EVIDENCE" > "$EVIDENCE/game-record.json"
node scripts/release-validation/baseline-native.cjs index "$EVIDENCE/index.json" \
  "$EVIDENCE/records/"*.json
node scripts/release-validation/baseline.cjs shadow "$PLAN" "$PLAN_SHA256" \
  "$ARCHIVE" "$ARCHIVE_SHA256" "$CANDIDATE_GAMES" "$CANDIDATE_SHA256" \
  "$FRESH_STOCK" "$FRESH_STOCK_SHA256"
```

Each game record uses its own output and nonexisting audit filename. Set its
phase to `reverse` for a fresh opposite-order repeat of a material difference.
`$NATIVE_RUN` is the simulator’s individual run directory containing
`manifest.json` and `protocol.json`; `$NATIVE_GAME` is its one `empty-SEED`
subdirectory. The sealed index must be in the same evidence root used when
writing the game records so references remain relocatable. Keep snapshots and
records outside simulation worktrees. Commands will not overwrite an index or
strict replay sidecar. Do not commit private evidence or the benchmark ID.

Frozen plan fields (fill them from the release and observed snapshots, not from
an old scorecard):

```text
schema: "zz50-plan-v1"
evidenceFormat: "native-v1"
id: unique study string used by record
openedAt: canonical UTC ISO timestamp, frozen before fresh runs
published: captured build for verified main
candidate: captured build with published commit as direct parent
context: same observed runner context for both arms
panel: exactly 20 unique { seed, startSha256, revealSha256 } entries
controls: [2375731241, 1634016445] (example only; select study-specific guards)
timingSensitive: [1634016445] (at least one member of controls)
protocol:
  start: "native-empty"
  rng: "mulberry32-seven-bag-v1"
  visiblePreview: 6
  hold: true
  depth: null
  lineCap: null
  stop: "natural-or-fixed-lock-limit"
  scoring: "eligible-st-lines-v1"
  width: 8
  nodes: 90000
  deadlineMs: 5000
  watchdogMs: 6500
  episodeMs: 600000
  locks: 2000
```

`node --test test/release-baseline.test.cjs` tests the actual CLI and the tape
exporter’s pure normalization. The historical replay study consumed already
verified Mac results. Neither is a new real-time measurement. A prospective Mac
capture and full fresh shadow with the new provenance format remain the required
installation check. If any evidence is denied, incomplete or inconsistent,
record why and keep the pre-existing full stock run; do not fabricate a receipt.
