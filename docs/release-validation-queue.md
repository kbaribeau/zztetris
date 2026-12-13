# ZZTetris final-validation queue

ZZ-51 provides a single final-validation lane for overlapping coach changes.
Exploratory measurements continue independently, but old-parent tests cannot
serve as release evidence. Nothing here changes the matched 20-seed check or
authorizes a repository push.

## Set up one authoritative state

Use one private, persistent state file on the release coordinator's machine
(for example, `~/.local/state/zztetris/release-queue.json`). The directory must
already exist. All release workers coordinate through that **one** coordinator
and state file. Do not create independent copies on the Mac or in release
worktrees. The file records queue order, observed main, claims, predecessors,
and audit history, and belongs outside the repo. Keep a private backup.

Use a normal local checkout with a single configured release remote that
fetches and pushes to the same destination. The tool reads exact
`refs/heads/main` from that remote; it does not use a stale local tracking ref.
Fix the checkout or remote access if verification fails; don't fall back to
test history or a different remote.

```sh
export ZZTETRIS=/absolute/path/to/zztetris
mkdir -p "$HOME/.local/state/zztetris"
q() {
  node "$ZZTETRIS/scripts/release-validation/queue.cjs" "$1" \
    --repo "$ZZTETRIS" --state "$HOME/.local/state/zztetris/release-queue.json" \
    "${@:2}"
}
q init --remote origin                    # once, after confirming origin
q enqueue --issue ZZ-47 --path st-planner.js \
  --path test/st-pending-L-stage.test.cjs --path test/fixtures/double-before-wait.json
q enqueue --issue ZZ-43 --path st-planner.js \
  --path test/st-left-well-double.test.cjs --path test/fixtures/left-well-double.json
q status
```

The function uses Bash argument syntax. Issue numbers and paths above illustrate
the historical queue; only enqueue live work once the scope and ordering are
agreed. Outputs are JSON; errors exit with status 1. The enqueue-time parent is
informational, while the claim's verified parent is binding.

### Adopt an existing final run without restarting it

Leave the existing worker as the only lane owner in the Tracker. If its exact
candidate object, active turn, and parent can be verified, initialize the one
canonical state if needed, enqueue only that issue at the head with its exact
files, and run `q claim ... --existing-run <exact-existing-turn-id>` with the
ordinary verified `--parent` and `--candidate` options. This records the run
only; it does not start a worker, send a message or repeat gameplay. The
returned queue UUID is the ID used for `validate`, `prepush`, `published` and
`hold`; the existing turn ID is distinct historical provenance, recorded once.
Do not substitute a guessed parent or tree. If the old run finishes first or
the candidate cannot be provided, let it conclude under the grandfathered
Tracker rule, verify or hold it, then initialize the empty lane from verified
live main for the next issue. Do not call an unbound lane free while real final
work is still running. Imported runs do not claim measured queue wait.

## Reserve, validate, and verify publication

1. **Reserve before starting final gameplay.** After the predecessor has
   shipped and been verified (or has been explicitly held), fetch current
   main read-only and place the exact issue-scoped candidate commit in the
   coordinator checkout as a Git object, not as a new remote branch. Run
   `q claim --issue ZZ-43 --owner <worker> --parent <full-parent-sha> --candidate <full-candidate-sha>`.
   The returned claim ID stays with this work. Only the queued head can claim;
   the exact parent, one-commit candidate, tree, and changed paths are recorded.
   Do not run the authoritative comparison if the tool reports busy, a
   predecessor, conflicting scope, or an unverified parent. Exploration on
   isolated trees is still allowed.
2. **Record accepted release evidence.** The existing ZZTetris release rules
   still decide whether a comparison is sufficient and whether a measured gain
   qualifies. Link verified evidence only after checking matched settings and
   scope, legality, score, and regressions:
   `q validate --claim <id> --tested-parent <full-parent-sha> --tested-child <full-tested-sha> --evidence <private-issue-or-receipt-ref>`.
   This does not approve publishing.
3. **Check again immediately before the separate approved push.** Following
   existing approval rules, record the actual approval reference (including
   scope for new files and any other restricted content) and run
   `q prepush --claim <id> --commit <exact-release-sha> --authorization-ref <verified-approval-ref>`.
   A release commit with a rewritten message can differ in commit SHA, but its
   direct parent, exact tested tree and changed filenames must match. A scope
   match is not proof of approval; the supplied reference is an operator
   attestation, not something the CLI can authorize. Use the existing sole
   publisher and a normal fast-forward of **that exact commit**. Never force or
   follow with an unrelated change. A fresh check is needed after any delay.
   The CLI does not push and cannot reserve the GitHub branch; a normal Git
   push remains responsible for rejecting non-fast-forward race conditions.
4. **Verify the result before advancing.** Run
   `q published --claim <id> --commit <exact-release-sha>` only when remote
   main is the exact checked commit. If deployment was separately verified,
   optionally pass `--deployment-ref <verified-run-url>`. The flag records
   an external receipt; the CLI does not fetch Pages status. Use the existing
   verification steps for release and deployment, and report them separately.
   If a candidate is not being published, instead record a deliberate hold:
   `q hold --issue ZZ-43 --claim <id> --reason 'Measured gain did not repeat'`.
   Omit the claim only if none was made. After a hold, this issue can be
   explicitly added again at the tail.

If main moves independently during validation, `status` or the next attempted
operation preserves the complete old claim and any evidence in history and
records the new main. The stale claim remains a lane blocker until its exact
turn and supervised jobs are verified terminal. Only then run
`q retire-stale --claim <old-claim-id> --terminal-ref <verified-terminal-receipt>`.
This is a coordinator attestation, not a process kill or a shortcut to reuse
the stale result. Keep the same head waiting and rebuild and validate against
the new parent, or hold with the reason after retirement. Read-only planning
and queue proposals can continue while the old run drains.
A different commit cannot replace a pending prepush check silently. If exact
prechecked main appears, the lane waits for explicit `published` confirmation.
Do not update the issue or mark deployment by inference. The status command
can record drift; existing read-only scheduled audits should continue to read
GitHub and the tracker without reserving or modifying queue state.

Atomic lock-directory creation and file replacement keep concurrent
operations on the same state file from double-claiming. A process interruption
may leave a stale `.lock` directory. Verify the operation ended and that no
publisher or timed comparison can still act before the coordinator recovers
it; never recreate, override, delete, or move state to evade a lock. Report
uncertain writes; reread the single authoritative file before retrying.

## Acceptance evidence

`node --test test/release-queue.test.cjs` drives the CLI with real temporary
Git repositories. The ZZ-43 / ZZ-47 scenario blocks one premature final check,
then permits the same issue on the verified new parent. Other cases cover a
deliberate hold, an outside advance (including after prepush), retained stale
evidence, exact stale-claim retirement, adoption without a repeat, scope/parent/
tree mismatch, approval reference requirement, remote mismatch, and simultaneous
claims. The fixture's local push simulates the external publisher; the CLI
itself never pushes.

This scenario shows a stale final check the queue would avoid **when both fixes
are tracked and ordered before launch**. In the actual incident the ZZ-43 test
already began at about 14:44 UTC and ZZ-47 deployed around 15:13 UTC; the old
test finished at 15:58 UTC. Those timestamps show about 29 minutes until the
new baseline, not a measured delay the queue would have imposed or a forecast
of time saved. A later release can still advance main externally. Report
observed queue wait and avoided or invalidated full-panel runs separately in
future uses. The claim records `queueWaitMs` (from enqueue to claim) and
`predecessorWaitMs` (overlap with earlier decisions only). Neither makes an
old or imported worker's delay measurable or guarantees a speed-up.
