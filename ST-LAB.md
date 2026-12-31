# ST stacking lab

## Development status and known limitations

`main` is the current development baseline. The lab is still being developed toward a polished player release; implementation correctness and player-release acceptance are separate claims.

- Coaching supports normal and mirrored ST under `st-zero-v2` with zero gravity, manual hard-drop lock, SRS+ and unlimited hold swaps. The vision's broader gravity support is not implemented.
- Advice proves only a finite executable continuation within supported geometry and public supply. It can abstain, does not establish impossibility, and does not guarantee arbitrary recovery or indefinite sustainable play.
- Position-only imports leave prior resource history unknown. Native current coaching sessions carry explicit facts; retired historical session/tape formats are not supported.
- ST Lab offers Undo. Redo and full Fumen editing are unavailable in the lab. Use the [external Fumen viewer](https://fumen.sixwi.de/) for diagram review.
- Automated replay/accounting checks establish their tested implementation contracts. Real-browser checks establish only the recorded browser scenarios. Strategic quality and whether explanations improve independent judgment still require player evaluation; see the [acceptance map](docs/st-milestone-acceptance.md).

Planning limits and watchdogs remain operational safeguards, not release-quality targets. Development can continue on `main` with these limitations disclosed.

The lab offers separate bounded opening and maintenance coaching for **normal and mirrored ST stacks**. In both orientations you can choose between **Empty board** (partial construction using visible pieces) and **Stable ST stack** (the existing Independent rebuild position, the default). The other development fixtures remain internal regression inputs, not selectable starts.

Current [opening allocation and delayed quality](docs/st-opening-allocation.md) keep a known missing opening Z and early Center/S/L obligations distinct from optional stack growth. Imported geometry alone does not invent this history or an Extra-Z allowance.

The last selected play mode is saved locally as `stLabMode`; unknown or retired values fall back to Stable ST stack. Snapshot import/export remains a diagnostic tool, not a third preset, and an import does not overwrite the saved mode. Choosing a mode replaces the imported origin.

## Play

[Open ST Lab](https://kbaribeau.github.io/zztetris/) from the site home page or use the [direct lab URL](https://kbaribeau.github.io/zztetris/st-lab.html). Both open the same lab and share saved settings.

- **Mirror ST**, below the field, puts the scoring side on the left. Controls stay physical. Right still moves right and clockwise still turns clockwise. A new visit opens normal ST. Switching sides starts over. After a move or an import, the lab asks you to confirm. Empty-board play keeps the opening bag reflected and draws fresh later bags. Switching away from an imported position starts an empty game. Export first to keep your position.
- In mirrored play the physical scoring side occupies columns 1–3, Center 4–6 and the usual Left build 7–10. Read the strategy terms in this guide and the linked opening diagrams in normal coordinates. A normal J becomes L, L becomes J, S becomes Z and Z becomes S. T, O and I keep their types. The badges and placement explanations follow the displayed board.
- The first badge above the field names **Opening**, **Mid-game**, or **Reset**. A qualifying player Left T starts observed Reset and counts as its first T only after the accepted Opening handoff, independently of advice. The first TSD alone does not end Opening. Selecting new Reset advice still requires known current opening allocation and late Midgame eligibility; unknown or out-of-profile observed Reset does not grant supported advice. Its second actual zero-clear T wholly in Left ends the phase immediately, even if Midgame must rebuild support. Undo and native session checkpoints restore actual progress. A search miss, quad cleanup or Restart does not invent a Reset. Placement explanations remain below the board. See the [Reset contract](docs/st-reset-coach.md).
- **Undo last placement** (configured Undo key, default T) restores the start of the previous completed placement, before its holds, moves and rotations. It also discards any movement of the current piece. Undo is available after a top-out or finite-queue exhaustion. The last 100 placements are retained; restart, mode changes and imports clear this history. Redo is not currently offered in the ST Lab.
- Undo preserves the same generated piece sequence using a private append-only tape and rewindable cursor. It restores public bag evidence, stream position, opening phase and any saved coaching commitment, then requests fresh validation. Private tape/history never enter advice requests or exported snapshots; already-seen future pieces are not treated as currently visible. Late worker replies are rejected by worker identity and request/revision checks; a session import may preserve its saved revision for source-proof replay.

- The gray outline is the ordinary hard-drop ghost. The amber outline is a separately checked coaching target. Follow the explanation, including HOLD when requested; no auto-play button executes the plan for you.
- Keyboard bindings come from Game Settings; on-page buttons provide the same manual actions. Advice defaults to `KeyA` unless rebound. Training display preferences persist in this browser. Reload the lab after changing movement bindings or handling.
- The lab has its own explicit `st-zero-v2` rules: 10×40 board, zero gravity, manual hard-drop lock, SRS+ kicks including 180°, and **unlimited hold swaps**. Existing v1 fixtures and imports explicitly migrate to v2 in the lab; the kernel retains v1 for historical replay. Unlimited hold swaps the same two pieces, not the whole queue. See [rules contract](docs/st-rules-contract.md).
- **Restart current board** restores the starting position, pose, hold, preview and coaching phase, including an imported origin. The configured Reset key (default R) instead starts a fresh random piece sequence from the starting board for built-in starts and plain position imports; for coaching sessions and private practice packages, it restores the imported session and any supplied tape exactly. Both actions reset the footer totals and Undo history. Empty-board advice checks finite legal construction prefixes, then hands off only after an actual canonical clear and a freshly checked maintenance continuation. See [opening scope and limits](docs/st-opening.md).
- **Pieces locked and cleared lines** share a neutral two-column footer attached below the board, separate from phase/resource badges. “Pieces locked” counts actual completed hard-drop placements, including non-clears and a terminal lock—not draws, previews, active pieces or HOLD swaps. “Lines cleared” remains the total actual rows cleared. Both grouped totals share a visible “since start” qualifier for fixtures and empty-board games or “since import” for imported positions/sessions/private practice, without inventing earlier history from an existing heap or imported coaching evidence. Undo restores both totals; Restart and mode changes reset them. Each polite accessible status includes its total and baseline. These session-only statistics are not exported or sent to the coach.
- Snapshot export contains the visible physical position, optional observed bag evidence and the mirrored flag when applicable. Import accepts at most six preview pieces. Missing history remains unknown. [Review packets](docs/st-review-packet-generator.md) include separate Fumen diagrams for viewing and ST Lab snapshots for play.
- Open **Position and session import / export** (collapsed by default), then drop one ST Lab link or JSON file into the dashed target, or use the file chooser. A rejected import shows the exact validator message without changing the game or moving focus. A non-readable link can be downloaded as JSON and dropped as a file. Exports are JSON downloads.
- Diagnostics show checked lock horizon, node count, elapsed time, budget status and executable continuation. A geometric slot or heuristic score is not proof that its required piece will arrive or enter.

## Architecture and information contract

### One ST coach, two orientations

The controller keeps public piece identities, visible preview, bag knowledge, accounting, opening, retained plans, Reset progress and Undo in canonical ST coordinates. The worker receives that same public request and a mirrored flag. The ordinary planner runs in both modes. Keep new strategy logic in this frame and get movement and spawns from `STRules`.

`STRules.withCoordinates` scopes a synchronous decision or input. Spawn and ordered kick offsets are projections of the native rules, including the physical rotation evidence. This applies inside placement enumeration, target searches, T access and all Hold and next-piece successors. A three-wide piece still spawns at physical x=3, which projects to x=4. Fixed opening inputs are adjusted from their reference anchor before the usual checks. The placement search keeps the normal traversal order when a real one-tap shift from spawn reaches the reference anchor. It retains the true spawn as the direct route, and it starts there if that shift is blocked. Extra routes through a spawn that cannot shift to the usual anchor remain eligible. For deeper exploration the same planner prefers paths through aligned spawns when those paths alone fill a diverse beam. Key cached movement proofs by frame with `STRules.movementKey`. A 180° turn from rotation 0 or 2 can select a different kick. The planner can find another route, select a different supported placement or abstain.

`STMirror` converts physical controls, poses, colors, bag masks, targets and player-facing explanations. Player inputs run through the native engine. Before displaying mirrored advice, the page also checks its visible continuation in physical coordinates. Diagnostic proofs and obligation keys use the canonical vocabulary. For paired development checks, reflect the actual deal including Hold, all revealed pieces and future draws in the host. The worker sees only the public position. Compare the normalized locked cells, spin class, clears, supply and subsequent spawn. Matching keystrokes or lifetime scores are not guaranteed.

Stored Left and Center continuations are mostly an optimization, but also a library of known good play. They could be used as an education tool for human players; that feature has not been developed. Catalog lookup does not replace checks of current supply, resource obligations and executable witnesses. See the [vision](docs/st-lab-vision.md#stored-continuations) and [coach-specific Left catalogs](docs/st-left-continuation-sets.md).

`st-rules.js` is an immutable rules/actual-pose reachability kernel. Every recommendation has a replayable sequence of movement, rotation, hold and hard-drop inputs. Rotation evidence is validated; non-T spin-equivalent states are collapsed during search, not geometrically impossible placements invented.

`st-bag.js` retains possible seven-bag remainders. Knowledge is at the **end of the visible preview**, so consuming active/held pieces must not consume it a second time. A future piece is usable only when all remaining possibilities force it. Unknown imports do not require a seed or original history.

`st-fixtures.js` contains legally reconstructed established positions from two independent Fumen sources. Original hold, preview and inputs were not recovered from those files: the validated seven-bag streams and witnesses are synthetic. See [corpus provenance](docs/st-fixture-corpus.md). Fixture IDs, reference answers and private future pieces never enter the planner.

`st-planner.js` evaluates separate left/center/right regions, scoring-channel height, headroom, left roughness, left/center height imbalance, sealed versus reachable cavities and geometric T-double slots. Its explicit initial support profile requires an established left/center stack (including a healthy two-high left base) and lower eighth-column scoring channel. Recovery admission also permits a depleted one-high left base beneath an established center of at least five rows. Admission permits a temporary regional imbalance with the channel still below at least one of the left/center regions; every returned endpoint must restore the stricter separation below both. This avoids rejecting a checked intermediate clear as though it were a new unsupported opening. It is a limited eligibility heuristic, not a complete ST recognizer. The separate `st-structure.js` module adds a small local regional grammar: left platforms, ordered center L/O, O/J, S/L and Z/J preparations/completions, right-wall renewal shapes, and graded crossing/repair burdens. It uses occupancy and actual finishing-placement witnesses, not fixture IDs or exact-board lookup. A missing pattern match means uncertainty, not illegality. Reservoir vacancies are not hard-rejected as holes: a legal cap can temporarily create one and repay it with a double. A canonical cap reservoir receives an exact-cell damage exemption only after a replayed counterfactual T-double reopens it; T supply is still unresolved. See [reservoir review and regression limits](docs/st-cap-reservoir-review.md).

The bounded beam preserves different piece/hold/construction families and verifies continuations over observed pieces. Recognized cycle obligations precede structural-support bands, which precede tactical TSD/slot tie-breakers; an executable hypothetical slot earns only a small tie-break, not the former dominant 24-point bonus. Contextual Left quality then precedes input effort and total lines; this is a lexicographic preference, not permission to override higher safety, cycle, structural-band or verified scoring priorities. Regional obligations identify exact finishing placements and match distinct active/held/visible/forced piece instances. Their supply labels are not promises about arrival order: only the returned executed prefix proves timing and access. Unknown future partners remain searchable, with modest uncertainty cost. Cross-region moves remain legal and checked structural repair can repay their dependency cost. No back-to-back state or scoring is modeled. Geometric slot tie-breaks are only optimistic bounds: promising candidates are lazily checked for an executable hypothetical T-double path before any actual bonus is awarded. A blocked or unverified cavity cannot farm that reward. This hypothetical proof does not assert T availability and is never an eligibility gate for incomplete construction. A T-slot obligation stays unresolved until actual replay proves entry and clear. Only completed deeper iterations replace the prior result; partial work and budget exhaustion never mean “impossible.” See the [planning safeguards and historical evidence](docs/st-temporary-planning-budget.md) for current search budgets and worker watchdog. Assessment can finish just after the soft deadline; operational budgets do not guarantee response latency and are not coach correctness or quality goals or acceptance criteria. Honest abstention is preferable to unsupported advice; lower abstention counts alone do not establish improvement.

`st-worker.js` runs search outside the main thread. The controller terminates superseded workers and checks worker identity, request ID, revision and witness before displaying advice. Exactly following a checked input preserves the same target, including through HOLD; the remaining prefix is replayed before retention. A deviation hides old advice immediately and replans from the actual pose. The main thread performs only short replay/validation, never placement search.

The finite Left-context estimate may recognize an uncovered, unlisted surface
as a temporary allocation when unreserved visible I/O/J pieces can fit a
strictly smoother listed surface within two locks, including actual HOLD/queue
order. It does not assign a community tier to the unlisted starting shape.
Center partners and I pieces required for Right cleanup are not free Left
supply. This remains a secondary geometric tie estimate, not a movement or
resource certificate; original roughness/height priorities and all executable
prefix checks remain in force. Flat, covered and unrepairable unlisted surfaces
receive no new credit.

## Evidence and limits

See the [acceptance map](docs/st-milestone-acceptance.md), [evaluation report](docs/st-evaluation.md) and run `node scripts/evaluate-st.cjs` for a repeatable corpus/closed-loop evaluation. The default demo was measured with real replanning and fresh six-piece preview after every lock: a nonclear filler, full TSD and supported nonclear rebuild, then another full TSD, through 12 locks. The then-production 750 ms budget also completed this cycle; see the [planning allowance](docs/st-temporary-planning-budget.md) for current limits.

This does **not** establish robust indefinite ST play. All five measured starts now produce at least one TSD within 12 locks, after fixing a geometric-slot reward that previously produced inaccessible cavities. A low stack after successful clears can still leave the supported maintenance profile. Finite-prefix legality, corpus success and survivability are separate from strategic quality and human learning. Coaching for left-hand ST stacks, deep stochastic futures, arbitrary damaged-stack recovery, TSTs and PCs are outside this first profile. One small legal filler deviation has a structural recovery case; that is not general recovery evidence.

The regional revision is experimental: existing 36-lock streams regress materially in ending height despite improved first moves, so it is not accepted as a sustainable-play improvement. The eight manually reviewed starts are now development regressions, not untouched generalization evidence. See [regional-feedback comparison](docs/st-regional-feedback.md) and `node scripts/st-regional-comparison.cjs`. See [cap allocation and ordered-pair review](docs/st-cap-pair-review.md) for the subsequent targeted fixes and retained reservoir mechanics tests. No new generalization corpus was added; fresh generalization is reserved for Kevin’s manual playtest.

Automated rules, corpus, planner, closed-loop and actual-page behavior tests are in `npm test`. Real browser pixels, desktop/narrow layout, real worker loading under the deployment host and subjective learning/playtest acceptance remain unverified in this cloud environment. Do not mark the overall milestone fully accepted until those checks pass. No ordinary engine, Fumen recording or legacy rotation file is changed.

## Reviewed scoring-cycle policy

Ordinary-midgame recommendations allow new locks touching Right (columns 8–10) only for actual Z, T or I pieces, including HOLD and cross-boundary placements. This is a necessary eligibility check, not permission to bypass canonical clears, phase, resource, access or budget guards. Nonclearing I Pocket/Well preparation remains eligible; canonical TSDs may touch Center column 7. S/J/L/O Right locks have no later-repair exception. Existing imported cells and manual legality are unchanged; opening and separately verified paired-T recovery retain their own scope.

The coach now recognizes bottom-four-row I cleanup preparation, scoring above an existing cleanup I, and subsequent cap rebuilding as distinct phases. Normal recommendations admit only right-region full T-spin doubles and I tetrises as clears. A zero-clear preparation is still allowed. An executable available Z cap takes precedence over optional filler, and spending a needed scoring T or eligible cleanup I does not become acceptable merely because another letter appears later in preview. Preserving T while doing useful work remains possible; there is no blanket immediate-TSD rule or four-double counter.

The planner retains a shorter compliant prefix if deeper search finds only obligation-diverting continuations, and abstains rather than silently labeling a departure as normal ST. This is not a new recovery mode. Cap-rebuild geometry alone does not establish imminent T timing: an actual I → Z → held-T proof and a bounded visible-filler-prefix extension protect verified preparation from pruning, including the timed fallback. A three-cell wall above an outer cleanup I is cap-pending, not already scoring. An available outer I takes precedence over a Z cap that would seal it only when the ensuing Z placement is actually replayable. Unproved pre-cap T supply conflicts remain unresolved. The previously reviewed L-center first move remains supported, now with an actual I-left/Z/saved-T double continuation instead of T filler. Exact scope, regression results and rollout tradeoffs are documented in [cycle review](docs/st-cycle-review.md).

See [hold and preparation review](docs/st-hold-preparation-review.md) for v2 migration, bounded-proof limits and combined regression checks.

### Column-seven scoring notches

Normal ST advice preserves the two-filled / one-empty column-seven cadence above
(and including) the next scoring arm. The phase comes from recognized scoring-wall
or next-Z-cap geometry, not an absolute height modulo three and not the visibility
of a future T. A solid outer cleanup I is distinguished from a Z roof, including
when the left scoring rows are unfinished. Empty construction cells between the
reserved notches remain allowed.

The planner carries these reserved rows through its executable prefix, translating
exactly through two- and four-line clears. The current T-spin double may occupy and
clear its own arm notch. Other placements filling reserved notches are excluded,
not merely penalized. Planner replay/revalidation checks the same constraint;
manual placement legality is unchanged. An
already-blocked established notch produces an honest no-supported-continuation
result, not a fabricated recovery. A recognized cleanup foundation retains the
next-cap phase, and an empty right
floor is anchored by an actual hypothetical Z-drop witness. Thus replanning after
I preparation or a quad does not forget the phase. Unrecognized right geometry
without a phase witness remains unanchored; this does not certify its sustainability.
The constraint targets ordinary ST double/quad cycles, not deliberate transitions
to another scoring pattern such as the Marathon reference's ending TST.

See [future-notch review](docs/st-future-notch-review.md) for reference checks,
existing-corpus results, and the remaining Marathon rollout tradeoffs.

See [autoplay structural repairs](docs/st-autoplay-repair-review.md) for buried-cycle
phase recognition and the conservative first-lock internal-cavity guard. These
address two observed autoplay failures without claiming indefinite sustainability.

[Verified resource commitments](docs/st-cycle-resource-review.md) preserve checked
T-scoring and I-Pocket routes across actual locks and fresh worker requests.
These ordinary commitments remain distinct from the separate [Reset coach](docs/st-reset-coach.md); its scoped two-T exception does not weaken ordinary scoring obligations.

Ordinary replacement of an executable scoring commitment also preserves the
lock timing of each required TSD and I-quad. A later score needs a fully checked,
equal-horizon comparison with the original saved route: maximum height and
occupied mass must both be no worse and at least one must improve, without
increasing sealed cells, covered Left cells or unresolved Center continuity.
A better blended estimate or cheaper inputs alone does not justify delay.
This conservative endpoint-dominance exception uses the existing shared request
budget and exact certified fallback; an unfinished comparison does not invalidate
the saved goal. It is not an unconditional immediate-score rule, a physical-T
identity reservation, or a promise of better long-term survival. Separately
verified construction contracts and all existing resource/cleanup obligations
remain in force. `disableTimelyScoring` is a diagnostic control, not session
permission or an imported proof. Timing telemetry is descriptive and replayed
witnesses remain the authority.

See [temporary planning budget and measured limits](docs/st-temporary-planning-budget.md). Historical 750 ms experiments remain recorded at their original budget; more compute is not itself better strategy.

A [narrow one-lock level-base re-entry](docs/st-level-base-reentry.md) can restore
a recognized Center from an exact phase-aligned level-two base. It preserves
the same saved goal and strict endpoint checks; it does not broaden general
maintenance readiness, erase existing damage or implement Reset coaching.

[Bounded opening root ambiguity](docs/st-opening-root-ties.md) preserves a small
number of strategically tied public root shapes and may compare one extra
complete lock layer. It leaves ordinary rank, saved repairs and closure priority
intact; incomplete optional work restores the checked nominal choice.

See the [October 24–25 development block review](docs/st-work-block-review-2026-10-24.md)
for retained changes, rejected variants, matched results and publication limits.

[Regional mino accounting](docs/st-regional-mino-ledger.md) is available as offline
simulation analysis, with verified original-bag identities through HOLD and
explicit unknown imports. It does not change the live UI, planner observations,
ranking or resource rules.

### Experimental source-to-first-TSD continuation

This experimental continuation may retain a finite scoring goal after an **actually executed**
seven-lock source opening and its seven-lock conditional second-bag goal. It first
computes ordinary advice with the unchanged normal budget. Only leftover budget
can prove a first Right TSD with the required T/Z allocation, original cap-roof
clear, S/L balance, level Center and the existing three-row regional-peak quality
interpretation (not a numeric rule authored by the community source).

A complete ordinary prefix meeting those checks is preserved; otherwise a bounded
solid-Left, direct-drop filler corridor is searched with the existing comparator.
That corridor is optional, not a universal hole/resource ban. An unsuccessful
proof keeps the already-checked ordinary decision and does not invalidate the
source opening. Exact root-visible inventory and connected executed history bind
retained witnesses; later refills cannot create a previously unproved route.
Imports, stale revisions and disconnected histories cannot grant this authority.
At a new actual lock boundary, this experimental continuation can replace an unexecuted
first-TSD suffix with a complete ordinary A-qualified alternative. It first
revalidates the retained goal and its final access boundary, then spends only
the remaining shared budget on ordinary exploration. The replacement must also
replay from the unchanged original fourteen-lock root supply, with all consumed
steps preserved and at most six total closure locks. Newly observed pieces are
not retroactively added to that root; refill-only alternatives are deliberately
unsupported. Movement/HOLD and repeated same-lock requests retain the precise
target. Sequences end at the first TSD, never a forced post-clear instruction.
If replacement fails or exhausts budget, the exact already-checked retained goal
survives. This experimental continuation is not a sustained-play reliability claim.

The normal actual-clear maintenance handoff and resource diagnostics remain
separate. Publication prioritizes valid source-guided openings; matched development runs
show both improvements and later-play regressions. Sustained play is not certified.

Above the field, four equal badges show the current phase value, Hanging S,
Hanging L and Extra Z in two rows, with no inline resource-status words. A confirmed Hanging S or Hanging L fills its silhouette and gives the badge
a double contour. Extra Z gains this highlight when the settled allowance is
spent. Both an unused allowance and a pending count stay grey. A separate **?** beside
the grey outline means unknown history, not confirmed absent or unused;
**≠** replaces the silhouette and a dashed edge marks evidence outside the
reviewed source profile when there is no confirmed Hanging S/L to show. Any
positive S/L count, including multiple pieces, keeps its silhouette active;
profile limitations remain in the detail without changing planner eligibility.
Hover or keyboard-focus a badge for its description, including the confirmed
S/L count, observed interval and limitations. Zero confirmed pieces with unknown
history is not proof of absence. Escape dismisses that detail
until refocus or pointer re-entry. The badges stay
visible with advice hidden. On game end, they describe historical facts only.

During a known opening, **Z · …** means the allowance is pending with no
early uses. **Z · −1** records one optional Z locked outside Right while
the allowance is pending. The required opening Z, Right caps and Hold
do not count. If the opening qualifies with one early use,
the single allowance covers it and **Extra Z** shows as spent, with zero left.
A T-spin double alone does not earn or renew the allowance. Hover, focus or
tap the badge for the current count.

The diagnostics retain exact Center partner debt, HOLD/draw identities and
source-backed Hanging S/L identities. An import with unknown history cannot
establish an opening allowance. Planning now receives a
current obligation Context with explicit availability and public inventory.
Ordinary routes reject non-scoring T locks and a second non-Right Z; unknown
imports cannot claim an unused Extra Z. Center choices must preserve their exact
partner cells and a bounded actual completion route through
HOLD and the visible queue. Tracked Hanging S requires a checked Left repair.
The supplemental repair search is bounded to four visible locks and 4,000
nodes. Requiring this certificate even without a currently visible T is a
conservative engineering choice, not a source claim that unseen partners make
a construction illegal. These proofs can cause honest abstention; they do not establish sustained
play or a completed Reset. Historical allocation-window analysis and Reset-evidence sidecars have been retired; current Reset progress remains available from the shared Context.

Hanging-S identification accounts for each observed L's consumption independently
of its regional label, including Left/Center crossings. If its same-bag S is still
live, the S is unaccompanied; this does not itself prove a geometric repair.
Supported SL completion and Left accommodation discharge the exact S identity.
Public snapshot bag phase alone does not reconstruct earlier allocations. An
unreviewed crossing-S disposition remains uncertain; projected safety checks
conservatively retain unresolved obligations rather than assume accommodation.

S/L identity accounting begins at the fully observed empty seven-bag origin,
independently of the opener quality checkpoint and Extra-Z baseline. Actual
handoff carries unresolved identities; it does not reset or certify their
allocation. A failed height, flat-Center, or T/Z criterion is not itself evidence
of Hanging S. Already-consumed opener foundation pieces are not retroactive
surplus. A pending exact SL remains construction debt, not Hanging L.

Hanging L is identified when its observed S is accommodated on Left or completes
an exact pair with another bag's L. Actual Left allocation, exact SL completion,
or completed LO accommodation discharges that L identity; LO preparation alone
is still pending. The LO option is described in Shocky's Chapter 10. Unreviewed
accommodation stays uncertain. Hanging L is diagnostic only: it adds no mirrored
repair search, placement prohibition, urgency, or Reset trigger. Newly recognized
Hanging S can invoke the existing bounded repair check, so identification can
affect later recommendations without changing ranking or opener A/B/C rules.

### Current accounting diagnostics

The live page reads shared Context selectors and public inventory. There is no
parallel lifetime piece ledger or historical allocation replay. Active/HOLD/preview
identities, current duties and uncertainty survive transitions and bounded Undo.
Importing a position starts unknown prior accounting; native sessions restore
current facts without claiming a verified historical witness.

## Versioned coaching-session export

The import box accepts either the existing lightweight position JSON or a
`zztetris-st-session` envelope (normal version 2 or mirrored version 3). **Export coaching session**
adds the current recommendation inputs to the visible position; **Export visible
snapshot** uses physical board coordinates and includes `orientation: "mirrored"` only for mirrored play. Neither exports unused hidden future bags/RNG, the Undo stack or
footer totals. Coaching sessions additionally preserve bounded played-history
evidence; visible-snapshot exports do not. Imported play has a
finite visible queue (plus the existing logically forced bag remainder).

The session contains:

- `engineVersion`: an explicit coach compatibility identifier. Bump this when a
  behavior/proof-contract change invalidates saved advice or commitments.
  A different coach version produces a warning and discards those candidates;
  supported current facts and search settings can still be
  imported.
  It is a compatibility version, not a Git SHA or a signature.
- `position`: rules, board, exact active pose/rotation evidence, HOLD, six-piece
  preview, bag frontier, stream cursor, top-out and revision.
- `search`: current shared search time plus depth/width/node settings. Only the
  currently supported production configuration is accepted, with `depth: null`
  using the available public-piece horizon rather than a three-lock cutoff.
  Former production `depth: 3` exports migrate to this setting and discard
  cached advice, preserving current accounting. Imports cannot
  enlarge budgets or install clock/deadline callbacks.
- `coaching`: trusted current obligation Context and public inventory, finite plan
  continuity, opener phase/source/clear/repair, and bounded advice candidates.
  Current notch phase belongs to Context; redundant sidecars cannot override it.

`st-session.js` checks size/depth, versions, current structural consistency,
public inventory/position pairing and bounded opener certificates before changing
state. Saved advice remains a candidate requiring normal movement, resource and
access validation. A different coach version discards advice, not current facts.
Malformed current accounting rejects atomically rather than becoming unknown.

A normal version 2 session or unmarked visible snapshot loads in normal ST even if the checkbox is on. Version 3 sessions require `orientation: "mirrored"` and `coordinates: "canonical-st"`. All session fields, including played inputs and any private practice tail, share the same canonical frame. Loading restores the matching orientation. Older readers reject this new schema. Retired version 1 sessions and obsolete notch tapes remain unsupported. To discard old accounting deliberately,
import a separate position-only JSON, which starts unknown prior allocations.
Current accounting has no lifetime replay requirement. There are no imported
capabilities or authenticity claims.
Actual locks preserve notch translation and sticky broken state. Bounded Undo
remains external to the current accounting state.

Session install is atomic after validation, cancels the old worker and preserves
its exported revision because opener certificates bind exact revisions. Worker
identity prevents a late response from an earlier session with the same revision
being accepted. Restart restores that imported session; Undo begins empty.
Plain position imports retain their existing rules migration and unknown-history
behavior. Selecting a play mode replaces the imported session origin.

### Played-history replay evidence

Optional top-level `replay` (normal version 2 or mirrored version 3 with `orientation: "mirrored"`) records a public origin
position and current obligation checkpoint, accepted movement/HOLD/rotation/HD
inputs, and only the letters actually revealed into preview after each input.
Accepted handoff, Begin Reset and Left-repair accounting markers are recorded
without the associated advice tree. Import and export replay the rules and these
accounting transitions, checking the exact current position and Context. This
establishes internal consistency from the supplied checkpoint, not authenticity,
prior allocation history, strategic quality or a complete game. Saved advice is
still independently untrusted. Neither the tape nor its origin reaches workers.
Version 1 tapes remain verifiable under their original accounting rules. When
extended, a version 2 tape records the length of that original prefix so newly
played actions use the current handoff rule without rewriting archived facts.
If a saved active Reset lacks handoff or the tape proves a false early Reset,
the position opens with obligation accounting unavailable, without that tape
or cached advice in the resumed game. The original save and tape are not edited.

`coverage: from-boundary` means complete only from the stated origin (`start`,
`mode`, `import` or `restart`). Old exports omit replay; parsing returns null,
without synthesizing earlier actions. Continuing an old import starts an explicit
import boundary. Loading a session with a valid tape preserves that tape. Undo
restores the surviving branch, discards the undone actions/reveals and records a
revision boundary. Restart restores the imported prefix (when present) with a
restart boundary, or starts a new origin for a normal board; keyboard fresh-piece
restarts also identify that boundary. Mode changes and position imports start
new origins. The tape is not an Undo capability or a record of abandoned branches.

Retention is bounded to 2,048 entries and 512 Ki JSON characters. At a limit the
next entry starts a checkpointed suffix with `coverage: truncated` and boundary
`limit`; earlier actions are unavailable. If an otherwise valid current checkpoint
cannot fit, `coverage: unavailable` and reason `checkpoint-limit` (or `step-limit`)
preserve the session and gameplay without claiming a replay. Recording may resume
from a later checkpoint as a truncated suffix. The existing 4 MiB session and
structural import limits remain. Malformed or endpoint-mismatched supplied tapes
reject atomically; deleting an optional tape explicitly retains checkpoint-only
import semantics. A valid replay never grants new accounting or advice permission.

`test/st-session-replay.test.cjs` checks actual controller paths, reveals, marker
transitions, branch boundaries, bounded storage and rejection atomicity. Its
minimized seed10331 checkpoints preserve the before-lock65 import and the later
O/hold-T endpoint; only the endpoint's supplied TSD witness is replayed. No
intervening player moves are known or invented.

Tests in `test/st-session.test.cjs` exercise actual-page request round-trips,
source progress through the second bag and first TSD, repair/commitment evidence,
mid-piece movement, stale same-revision replies, rejection atomicity and limits.
Deterministic node-budget comparisons cover recommendation equivalence; ordinary
wall-clock-limited planning may still differ with scheduling and hardware.

## Forced-supply proof retention

See [the forced-bag binding contract](docs/st-forced-bag-binding.md) for consistent
normalization of a publicly deduced piece without weakening history/identity
guards. No handoff budget or placement policy is changed by this correction.

### Experimental finite Left-support priority

A separate optional `left-support` construction can fill an open four-cell Left
support deficit with the current I before covering it, but only when a distinct
already visible I is actually replayed to the original Right preparation column.
All intervening locks are nonclearing Left-only placements with no covered Left
vacancies; Center and Right stay unchanged until that final payment. The route
ends at the replacement I, uses at most seven public locks, and is neither a
scoring proof nor a Reset. This is an engineered supported subset, not a ban on
legitimate accessible overhangs or a general preference for I on the Left.

The ordinary coach decision is fully certified first. This finite alternative
uses only remaining request nodes/time, retaining the exact private incumbent
on failure or unknown proof. The ordinary cleanup-I reservation and resource-goal
comparator are unchanged. A dedicated validator replays the complete original
visible route on admission, HOLD/movement, and every retained lock; copied kind,
consumed or completion flags grant no authority. No Center classifier, S/L weight,
opening allocation or Right-filler policy changes are included.

The generic certificate establishes a useful support fill and finite Right
repayment; it does not prove that every alternative ordering would cover those
cells or be irreparable. The demonstrated no-fill J/L seal is a separate test
case, not a theorem inferred from every selected route. Confirmed Center and
Hanging-S obligations and T collisions must be paid at the certificate endpoint;
old unclassified allocations and deferred Hanging-L diagnostics remain explicit.
Original visibility is bound to the current public inventory and explicit finite
plan-continuity receipt, including draws. A deduced forced-bag search copy is not substituted for that
actual observation during retention.
The dedicated exception waives only the first I's cleanup diversion. Actual cap
availability is independently replayed from the current pose and up to two legal
HOLDs before every step; an available Z cap still forbids optional Left work.
Those finite checks share the original node/deadline budget, and unknown proof
rejects the construction. T and Z are excluded from intermediate fillers.

## Private practice imports

The file chooser and drop target also accept
`zztetris-st-practice` schema version 1. This player-only wrapper carries the matching normal or mirrored session and the remaining pieces in that session’s coordinates.

```json
{
  "format": "zztetris-st-practice",
  "schemaVersion": 1,
  "session": { "...": "a complete zztetris-st-session envelope" },
  "privatePractice": { "tail": ["I", "J", "L", "O", "S", "T", "Z"] }
}
```

The example is schematic, not an importable session. `tail` begins **after** the
six visible preview pieces, in draw order, not placement order. A filled-hold
swap draws nothing; an empty hold draws once. Supply is bounded to 4,096 piece
letters and the entire package to the session's 4 MiB JSON limit. A nonempty tail
requires six preview pieces. Full session validation and seven-bag consistency
at the public preview frontier complete before any game/worker mutation. Missing
bag history is checked over possible preview phases, not fabricated; tail
validation never narrows the public bag or fills missing resource history.

The controller keeps the tail private and only reveals draws into its six-slot
preview. It sends no tail or seed to the coach. The sequence never cycles or
falls back to randomness or forced-bag materialization after it ends; remaining
visible pieces may be played before the finite-supply end message. Restart
(including the reset key) restores the exact imported session and tape. Undo
rewinds the draw cursor alongside the existing public/history checkpoint.
Importing another session or selecting a mode replaces that origin. Both ordinary
export actions remain visible-only and deliberately omit the tail; retain the
original package to share the same exercise. Saved advice from another coach
version remains subject to the usual discard-and-recompute policy, not a
promise that this coach will repeat the recorded continuation.

### Extra-Z continuation ties

Ordinary final continuation selection preserves a known available Extra-Z
allowance only within an otherwise-equivalent group. The root permission must
come from known current accounting with an established opening baseline;
unknown history and a physical Z in HOLD/NEXT do not qualify. No clear or planner
projection renews the allowance.

Equivalence requires equal executed lock horizons and scoring/cleanup schedules, every existing numeric and
Center/opening-quality priority, exact structural score and endpoint damage
metrics, the same current origin knowledge and live piece/bag identities, and settled
cavity, Center, access and resource obligations. The preference does not replace
access/resource admission, required repairs, scoring goals or cleanup protections.
It applies after existing ordering, only by exchanging members of the same
eligible group; unrelated slots, unequal horizons and deterministic ties retain
the existing ordering. Beam expansion/pruning receives no Extra-Z bonus. Before optional challenger
checks, the ordinary incumbent must pass full outer admission and be registered
as the invocation-local fallback. Unfinished optional work cannot revoke it.

### Optional visible cap-and-score preservation

Ordinary maintenance may compare a fully admitted, goal-free Right filler with one narrow finite alternative: the current I/J/O stays on Left, the **next visible Z** occupies the existing cap cells, and the **actually held T** takes a canonical double. A filler loses this opportunity only when its actual nonclearing cells occupy those cap cells; an unrecognized shape label or a failed old T witness alone is insufficient.

This comparison runs after ordinary selection and final admission. It does not change the beam, depth, structural ranking, opening, construction commitments, or existing score goals. Every alternative is replayed and receives the usual phase, cavity, resource and access checks under the original remaining node/deadline budget. Failed or unfinished optional work returns the same privately bound, already-certified incumbent; caller/imported metadata cannot supply that authority. The finite returned cap/T score is retained through normal locks and HOLD. This is not a universal Right-filler ban, a guarantee of sustainability, or permission to bypass a rejected immediate TSD endpoint.

### Experimental certified S/L allocation comparison

The late, default-on S/L comparison is limited to ordinary maintenance with
available current resource accounting, current/held S and an
originally visible positive-identity L. It first privately admits the unchanged,
goal-free incumbent. A candidate must execute the first S's exact supported L
payment, translated through real clears, under all ordinary Right Z/T/I,
canonical-score, notch, cycle, resource, cavity and access checks.

The full paid candidate is compared with that exact incumbent, or its strongest
already-searched exact-prefix descendant, at equal completed locks and literal
public draw identities. A shorter paid candidate likewise needs an existing
complete-layer descendant. There is no new beam, hidden refill or truncation
before payment. Missing/unknown references, unavailable certificates, ties and
budget exhaustion retain the exact admitted incumbent. Optional work uses only
the original remaining request budget; it does not increase completed beam depth.

Promotion requires no worse actual score count/schedule, original obligations,
cleanup progress, queue-aware Left evaluation, Left covered/sealed damage,
headroom, sealed damage, Center continuity or entry/dependency debt; then a
strict existing Left-score gain or an earlier/additional actual canonical score.
Completing S/L alone is not a bonus. The old aggregate structural ranking is
unchanged for ordinary search but is not an absolute veto on this explicit
regional comparison. Telemetry records structural, Center, Right and covered-cell
tradeoffs, exact public inventories, witnesses and reference certificates. This
is a conservative experimental rule, not a claim that all S/L alternatives are
searched, a source theorem, or a sustainability guarantee. Unknown earlier allocations and
Extra-Z permission remain unknown. Long historical S/L paths can
remain valid mechanics without having a comparable ordinary horizon.

### Experimental ordinary S allocation preference

A separate late ordinary-plan comparison recognizes that S may be spent on Left
inside a prefix whose active/held pieces are O/J. It first certifies the ordinary
incumbent, then examines already generated complete-layer alternatives at the
same horizon which keep that observed S available. It may extend a supported S
preparation through an actually executed visible L payment, including a visible
L from a different known bag. A same-bag L already spent Left is not a universal
prohibition; unknown bag identity stays unknown. An unseen eventual L is not a
paid pair, and a visible L cannot discharge two reservations.

Both alternative and strongest bounded incumbent extension must pass ordinary
admission at equal lock/draw horizons, identical placed observed instances and
identical ending active/HOLD/known queue. All original scoring timing, cleanup,
resource, Left covered/sealed damage, headroom, Center continuity and entry debt
checks stay ahead of this preference. A genuine increase in fully paid supported
SL allocations with fewer Left S placements then outranks input effort and the
existing minor Left-tier score difference. Merely swapping two interchangeable
S identities is neutral. Known Hanging-S Left repayment remains unpenalized.

At most four existing alternatives and width-eight reference extensions are
examined within seven literal-known locks and the original remaining request
budget. These are explicit engineered search bounds, not community laws. Unknown
or failed completion/reference proof returns the privately admitted incumbent;
it does not prove that Left S was globally necessary. Real scoring-HOLD pressure
and necessary Left support survive because a competing route must preserve those
actual obligations rather than receiving an S-only bonus. Recomputed SL payment
counts protect a selected paid-SL suffix from replacement with an unrelated LO
completion; imported payment flags confer no authority. This experiment changes
neither the initial ordinary beam comparator nor historical resource permissions.

The existing root-active/held-S preference and first-I Right-preparation support
comparison keep precedence. The new ordinary stage does not intercept their
applicable roots, so an optional failure cannot suppress the established
reference decision.

### Experimental visible I/O tail comparison after completed SL

The experimental ordinary S-allocation branch can compare remaining visible I/O
placements **after** its existing complete-SL selection has been finally
admitted. That exact selected advice is the private fallback, not the earlier
ordinary S-Left route. This does not change the main beam, the Left tier table,
or the ordinary allocation preference itself.

The additional stage considers one or two remaining observed I/O instances,
including an O, within seven total literal-known locks; any other remaining
pieces must be T/Z and remain outside the matched I/O supply. A competing actual
score outside that supply makes the optional comparison decline. Every normal
Center/Right/movement/resource/cavity gate remains applicable; O is not forced
Left and I is not treated as a free Left filler. At most four distinct completed
SL prefix/resource states enter, including the prior selection, and each tail
layer retains at most two states after complete movement enumeration. Omitted
prefixes and layer counts are reported. This is strongest-within-retained search,
not exhaustive optimality.

Each competing completed prefix is re-certified. Every retained terminal node
is entry-qualified before terminal ordering, because qualification can change
its structural band. The local terminal order retains existing safety, Center
continuity, structural-band and scoring priorities, then compares the actual
terminal Left value before input effort. Only the strongest retained reference
and strongest challenger are finally certified; an unfinished or failed proof
cannot substitute an easier, weaker comparison target. Promotion requires a
strict realized Left gain, identical observed placed/drawn supply and ending
inventory, equal actual paid S/L bindings, no original score/cleanup/resource or
explicit quality regression, and an existing resource goal reaching the end of
the selected tail. No additional SL credit is awarded. In the diagnostic route,
the final actual I Right preparation keeps the intervening O→I suffix alive
through the earlier L payment under existing commitment machinery.

All work shares the request's remaining nodes/deadline. Unknown, exhaustion,
rejection or no strict gain returns the exact privately admitted prior SL
advice. `disableVisibleSLTail` isolates this stage for regression controls.
`metrics.ordinarySAllocation.visibleTail` records the prior admission, literal
I/O IDs, retained prefix/endpoint ranks, final two certificates and comparison;
the enclosing ordinary-allocation comparison continues to describe its original
complete-SL proof. Imported telemetry provides no admission authority.

### Finite Left-I scoring foundation

A separate [three-lock scoring-foundation contract](docs/st-left-scoring-foundation.md)
may use a Left I to fill cells in an actual visible Z/T double's scoring rows
when Right has only optional I preparation. Existing cleanup columns, retained
Pocket/scoring commitments and all other resource/access/quality checks remain
protected. It does not relax the ordinary I guard or Center classifier; the
post-score Center motif can remain explicitly uncertain. The original finite
proof is rederived through input, HOLD and each lock under the shared budget.

### Experimental surrounding allocation for an existing pending S/L

A separate late bounded comparison can revisit surrounding Left allocation when
an observed S is already pending its literal-visible L. It does not reward a new
Center S or change the main beam. The ordinary incumbent is privately admitted
first. Up to two already generated penultimate-layer alternatives keep that same
S/L obligation live while extending at most three locks, width two, to an equal
horizon of at most seven literal-known locks. The candidate must actually pay
that L **last**; a canonical score may precede it. This keeps the complete route
under the existing real Center resource goal, without retaining generic filler.
Fresh ordinary planning may still replace its order under the existing checked
same-goal and scoring-timing rules; retention is not a promise of identical next
inputs or execution of the original five-lock diagnostic sequence.

The strongest qualified bounded exact-incumbent extension and candidate must
have identical actual placed identities, public draws, ending active/HOLD/queue,
paid S/L pair and resource binding. A strict realized Left-context gain must also
preserve scoring timing, cleanup obligations, Center continuity, structural band,
headroom, cavity, notch, resource and access checks. Intermediate inventories may
differ; final inventory equality is mandatory. No hidden refill or guessed L is
credited. Unknown enumeration, strongest-endpoint qualification or final proof
returns the exact admitted incumbent, not an easier weaker comparison. Optional
work is capped at 18,000 additional nodes inside the original remaining request
budget and deadline. These explicit engineered bounds establish neither a global
best allocation nor longer survival. Existing I obligations, Right roles, partial
history semantics and Reset classification are unchanged.

### Public reserved-piece repair plans

Experimental midgame advice can recognize a narrow reserved-O completion plan
when an authenticated S/L Center stage and another visible S compete for space.
After ordinary admission, a width-four search may extend that same first move
through at most seven public locks, spending at most 12,000 remaining nodes
within the unchanged shared allowance. O must actually repay tracked covered
cells; the existing S/L stage and extra S accommodation must be resolved by the
finite endpoint. No unseen pieces, future repair guesses or historical spare-Z
permissions are supplied. A failed or interrupted optional search preserves the
admitted incumbent.

A full executed continuation may demonstrate an immediate next J Left exit from
D together with its later actual restoration, rather than requiring the isolated
short J helper to discover the entire repair. All resource, notch, canonical-clear,
covered-cell and access checks still apply. The original public repair witnesses
are replayed across movement, HOLD, actual reveals and line-clear translation.
These engineered bounds and finite certificates are not a guarantee of sustained
play or a Reset policy.

### Visible J Left repair

The existing Left geometry recognizer can identify a J partial repair of a deep
deficit without adding covered cells or exceeding the old Left peak. An actual
replay of that landing with a known piece identity is an ordinary resource goal,
not a promise based on preview membership. Goal comparison protects the same J
and cells; movement, HOLD and post-lock continuation rebuild those facts from
current public history. The goal survives intermediate Center completion and
retires when J lands. Later ordinary balancing receives no waiting credit.

After ordinary admission, a width-four optional search can check up to seven
literal-public locks through non-scoring Center/Right preparations to that J.
It shares the original deadline and uses at most 12,000 remaining nodes. It does
not use a forced unseen bag member, move the target through a clear, replace a
saved commitment or scoring/Pocket goal, or relax cap precedence. Every step
and endpoint retain ordinary resource, notch, Center, covered-cell and movement
checks. Selection also requires better Left roughness than the incumbent, no
increased height or sealing, supported Center continuity, and no lost verified
T entry. Interrupted or unsuccessful optional work preserves the incumbent.
These are conservative finite-proof bounds, not a general instruction to grow
Center while waiting for J or a guarantee of continued play.

### Root-first recorded Left routes

The planner looks up the initial Left contour and public piece supply before
ordinary continuation search. Matching recorded piece/contour sequences get a
bounded first search lane, including weak intermediate shapes and finite cycles.
Until its first certificate, the lane reserves half the remaining request
allowance for ordinary fallback and
never bypasses movement, resource, Center, cycle, covered-cell or access checks.
The default request limits are 5000 ms / 90,000 nodes; explicit nested ceilings remain unchanged.

The J-only D gate, delayed-J/I exceptions and D-specific risk comparison have
been replaced by this general mechanism. D may resolve with L or another actual
recorded continuation; unrelated obligations still apply. See
[recorded contour routes](docs/st-left-context.md#root-first-recorded-contour-routes)
for the exact matching, budget, commitment and evidence boundaries.

### Coaching-session download names

`Export coaching session` requests a JSON download of the **current played session**. **Export visible snapshot** downloads only the visible position. The browser/user controls the final name and destination (including duplicate-file renaming). Optional top-level `suggestedFileName` on a visible snapshot, `zztetris-st-session`, or `zztetris-st-practice` supplies the default download name. A practice wrapper's name overrides its nested session name. Missing/invalid names use `st-lab-coaching-export.json`; names are bounded, stripped of path/control characters and given a `.json` suffix. Normal saves keep the existing schema. Mirrored coaching sessions use version 3.

The name is transport metadata, not a position, Worker input, source hash, or coaching certificate. It survives ordinary play, hold, Undo, Restart and exported-session reimport; selecting a fresh fixture/random start restores the default. Both exports still exclude private future pieces. A coaching export is always a public session, never the imported practice wrapper or stale textarea content.

Builders should pass a descriptive case-based name (for example `R433-frame21-coaching-export.json`) through `STSession.create(state, {...options, suggestedFileName})` or `STPractice.create(session, tail, {suggestedFileName})`. Use `STSession.exportFilename` for the shared sanitizer; do not derive names from hidden future pieces.

## Opt-in single-decision search explorer

Open **Search explorer** and choose **Capture one decision** to inspect a frozen
public starting position without playing or applying a move. This runs a separate
worker using the same visible observation and coaching context. Normal coaching
has no trace collector. Capture is session-local, off until requested, and is
cancelled on movement, context changes, another capture cancellation or page exit.

Expandable entries show actual ordinary/opening beam paths, resulting boards,
priority vectors, policy rejections, deduplication (ordinary beam), and beam
retention/pruning. Priority labels explain lexicographic order; diversity and
proof checks remain separate from rank. The final selected continuation and
returned evidence are retained separately from the bounded event list. Each beam
search records its own frozen root: nested handoff paths are relative to that
projected root, not automatically to the initial lab snapshot.

This is deliberately **not a full search-tree proof**. Nested resource/access
proofs, retained commitments, Reset and special construction families expose only
returned summary evidence, not every internal continuation. A retained beam node
is not necessarily certified or finally selected. An unvisited or pruned path is
not impossible; an unfinished proof remains unknown. Opening enumeration is a
reduced stage envelope. Events are capped (default 1,200, hard maximum 3,000),
with explicit omission/truncation reporting. Capture overhead can change real-time
cutoffs, so compare instrumented runs with care. No hidden queue is supplied and
trace output is never imported as strategic authority.

## Local exception diagnostics

The lab loads `st-diagnostics.js` before its application scripts. Unexpected page errors,
unhandled promise rejections, resource-load failures, and caught/uncaught coach-worker
failures are logged to the browser console and a local bounded report list. The
**Local error reports** panel works independently of coach initialization and provides
Copy, Download and Clear controls, with selectable JSON when clipboard/download APIs
are unavailable. No diagnostic is uploaded automatically.

Reports include error name/message/stack/cause, operation and request identity,
independent page/worker diagnostic build markers, browser user-agent, and the public
failed planning request (including visible queue, hold, board and current obligations).
Private practice future supply, storage dumps and page DOM are not captured. Known
secret-named keys and URL query/hash data are omitted; review reports before sharing
because exception text itself may contain other information. At most 12 reports and
240,000 serialized characters are retained under `zztetris.st.diagnostics.v1`;
individual payloads are bounded and may be marked truncated. Storage failures leave
in-memory viewing/export available. Clear removes this report history only.

Expected search outcomes (timeout, cancellation, unsupported continuation) are not
exceptions and do not produce exception reports. Native error handling is not
suppressed. An OS-killed tab, out-of-memory crash or a recorder load failure cannot
be guaranteed to produce a report. Cross-origin errors may expose limited details.
The build markers identify this diagnostic protocol, not a Git commit; include the
checkout/deployed revision when reporting an issue. Diagnostic data is never fed
back into planning as additional piece knowledge.

### Static asset releases

The ST page and both of its workers share a content hash. LST has its own
hash for its page and worker. The pre-commit hook reads the staged scripts,
styles, worker and imports, including lazy search tracing. A change to a
shared dependency refreshes both labs. Coach changes refresh their URLs
without editing search settings. If you work without the hook, run
`node scripts/st-asset-hash.cjs --write` before staging the page. Run
`node scripts/st-asset-hash.cjs --check` to verify a prepared tree.

Reload the page after deployment. Content-based URLs prevent mismatched cached
imports on a fresh page. They cannot make a server rollout atomic.
If a cached LST page from before versioning loads the new script, it uses
the coach loaded on that page until the next refresh.

`st-worker-asset-version.test.cjs` checks the real page URLs and real classic worker
imports using a minimized public empty-board request from the browser failure.
The regressions include missing-resource and missing-Left-route sensitivity checks
and a minimized public request from the later Left-route failure. A missing
`STLeftRoutes.prepare` binding now fails during initialization with reload/update
guidance rather than a delayed `prepare` TypeError. Worker diagnostics record the
loaded asset version. No browser metadata or private diagnostics are committed.

### Opening checklist and retrieved lookup diagnostics

The Opening tile's hover/focus tooltip shows observed allocation progress: two
non-Right Ts, the required non-Right Z, the initial Right Z cap, and the first
T-spin double. Checkmarks come from current accounting, not the recommended
continuation. Unknown or retired unverified allocation is labeled "not confirmed";
no piece history is added for the display. These four checks are not the entire
handoff eligibility test. A Double that clears the original Z cap early keeps
the observed T and Z counts. The remaining non-clearing placements can
complete the checklist later. Extra Z still waits for [opening quality](docs/st-opening-allocation.md).

Coach diagnostics includes `lookupContinuations`: the distinct Left routes
actually returned for the current root position, in first-returned order, plus
query completion/status. It does not perform an additional lookup. Returned
routes are supply/resource matches, not claims of legal execution or selection.
Future-position searches are excluded. A `not-queried` result differs from a
query that returned no matches, and old routes are not shown as current after
input changes the position.

### Checked immediate maintenance

Midgame decisions may retain a checked one-lock action when broader continuation
search cannot certify a plan: a canonical right Z cap, a full right T-spin
double, or a checked S-shelf repair. This is labeled `immediate`, not `supported`, with a certified horizon of
zero and a legal horizon of one. Existing unresolved obligations are carried by
the shared factual reducer. The local checks reject new or invalidated resource
obligations, structural damage and covered cells; a cap also needs a replayable
geometric T entry and cannot preempt an executable cleanup I. They do not claim
that future repairs, T supply or a post-double rebuild have been proven.

For a hanging S at the Left/Center seam, an I shelf is eligible only with
a replayable J beside it and a subsequent full Right double from literal public
supply. The current notch must survive, no active Center or hanging obligation
may compete, and a cleanup-I position is ineligible. After the I, the coach
checks the J and double again. This local geometry check neither erases earlier
unclassified S/L history nor promises that the crossing will clear on a later bag.

Local validation consumes the same decision budget, before deeper search. A
validated action survives later budget exhaustion. Movement and HOLD recheck
that action under bounded validation; serialized evidence is not authority.
Immediate advice never creates a multi-lock commitment in either browser or
simulator. After the lock, the next decision plans afresh. Opening and active
Reset decisions do not use this lane. `test/st-immediate-maintenance.test.cjs`
covers the M01 pending-L cap, a recorded full TSD, obligation/Undo preservation,
retention, budget limits and scope exclusions without simulated cohorts.

### Targeted Center construction

Lookup-directed maintenance search generates known Center destinations from the
recognized modular construction stage, rather than probing every Center support
pose. Actual active/HOLD roots replay straight-drop templates or the existing
J-first/Z-second slide-under template. These Center requests stop before inverse
kick exploration or movement BFS; literal replay, notch, supply and obligation
checks still apply. Cross-region targets retain normal reachability checks.
Unknown/advanced partial Center shapes (including OSIO) retain ordinary target
inventory. A blocked/moved-pose template falls back to the separate full
placement query, never certifying failure or poisoning its cache.

This optimizes the existing narrow lookup-directed path, not every planner
query. Root enumeration and broad/preview-delayed route search still use the
full placement query so that repairs, competing moves and reusable enumeration
facts are preserved. Direct Center target completeness is only completeness of
that named target set, not all possible moves.

### Non-scoring Left/Center locks

All three coaches treat clears made wholly outside the Right region as out of
scope; ordinary ST scoring remains the checked Right T-spin double or I quad.
During synchronous coach planning, an immutable-board proof now avoids the full
row-clear scan when no complete rows pre-exist and each touched row retains an
empty Right cell. This includes Left/Center-boundary crossings, but never a
Right-touching TSD. Proof facts and aggregate counters live only for the current
request and are not added to saved game or obligation state.

Failure to prove that invariant does not mean a row will clear. Those unusual
positions retain exact physical fallback, and actual noncanonical clears remain
rejected by coaching admission. Manual play, imports, full rows supplied in an
import, and all scoring locks keep their physical clearing behavior. No fake
zero-line events are created. The opt-in diagnostic `R.coachClearMetrics()`
snapshot distinguishes skipped scans, non-Right physical fallbacks, Right scans
and boundary boards checked while a scope is active. Cache-dependent counts
are not added to ordinary advice or mistaken for deterministic play evidence.
