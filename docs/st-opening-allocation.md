# Observed opening allocation and delayed quality

## Community criteria and scope

[Shocky's guide](https://docs.google.com/document/d/1oqu0zqANYqorEf3tRpWuoMQ8FIJPWCi13uJSjgjrvbA/edit), chapter 2, distinguishes the required opening allocation (two non-Right Ts, one non-Right Z, and the Right Z supporting the third-T first TSD) from additional good-opener quality (balanced S/L use and comparable Left/Center heights). Chapter 7 permits a temporary Hanging S and recommends resolving it promptly. The guide does not explicitly require the non-Right Z or every quality obligation to be finished before the first TSD. The user clarified that mandatory allocation has priority when incompatible with scoring, but either order is valid when both are fulfilled.

This implementation is narrower than a general opening evaluator. Only a complete, replay-verified empty-start history establishes these allocation facts. A board import, source-pattern match, first TSD alone, or serialized status does not. Unknown history retains the existing geometric construction behavior. This is not a Reset detector or an allowance renewal.

## Search behavior

When both non-Right Ts have actually been used, the first Right cap is present, and the opening Z is still owed, checked non-Right Z progress precedes optional structural growth. Existing safety, covered-Left and parity bands remain ahead of this preference. Spending another T outside Right does not count as progress. A checked prefix may score first and pay the Z afterward; one such competitor remains inside the existing beam width so allocation priority does not prune every scoring-first ordering. Scoring alone never erases the outstanding Z obligation.

A known Center partner may lie one lock beyond the ordinary three-lock opening horizon. In that case the search may compare **all retained competitors** at one additional completed layer, using the same beam slots and request allowance. A partner indication only triggers search; legal poses and access still require replay. A partial layer or expired node/time allowance retains the completed nominal result. This does not increase the live 1,500 ms / 45,000-node limits.

After a verified first-TSD allocation, the opening phase protects the exact observed pending Center partner from optional diversion. Once actual quality is observed, a historical handoff still requires a fresh maintenance proof; geometry or a fabricated summary alone cannot trigger it. A narrowly scoped maintenance quality preference reduces observed Center/S/L obligations before optional structural growth. It remains below safety, cycle and reusable-Center priorities, uses the existing resource/access validation, and does not project an Extra-Z allowance into hypothetical play.

## Observed resource checkpoints

The four checklist items can arrive in different orders. When a full Right T-spin double clears both cells of the original Z roof, the account keeps any observed non-Right T and Z placements. If one or both filler Ts are still owed, subsequent non-clearing Ts wholly outside Right pay that balance during Opening. A scoring T or Reset T cannot pay it. The first qualifying non-Right Z pays the opening requirement if it is still owed. Later ones spend Extra Z. A later cap cannot stand in for an unverified original roof.

An early double does not open the third-T retention window. The ordinary two-T-first order retains its existing pre-clear quality checkpoint. A completed checklist alone cannot establish the allowance or a handoff.

If allocation or quality was not yet complete, later canonical TSDs do not expire that obligation. A later **observed** lock may establish the baseline once mandatory allocation is complete and the opening remains in profile. An early optional non-Right Z counts against the eventual allowance and leaves the quality check active. No unresolved Center/S/L obligation may remain, and no Center debt may have been invalidated since the first TSD. The Center must be level, S/L counts balanced, and Left/Center maximum heights within three rows. That numeric tolerance is an engineering interpretation, not a quoted community rule. Eligibility is never granted retrospectively to earlier decisions, from a forecast, or by clearing lines again.

Undo restores the earlier account. When an older session dropped its T and Z counts at an early score, import first checks the previous accounting against the recorded actions and reveals. It can then restore the observed payments and discard stale advice. A board alone or an archive missing the relevant history cannot recover those facts.

## Regression example and limits

The public pre-lock-17 fixture reproduces an opening that had used two Ts outside Right but no Z there. The old recommendation placed S Left and then cleared with T. The new worker discovers a legal Z-Center / TSD / held-S-Left / J-Center prefix, using only the original public inventory. A separate real-worker regression retains the original S/TSD order, then automatically places Z Center and its exact J partner before a replay-certified historical handoff. Actual replanning is checked separately because finding the first move is not proof the controller follows or pays every later obligation.

Tests cover observed accounting, delayed completion, unknown/forged/truncated histories, lost Center debt, Undo, node/clock rollback, causal search ablations and ordinary live-worker behavior. Matched closed-loop measurements are development evidence, not proof of indefinite survival, optimality, or all-opening coverage.

## Pending allowance accounting (current state)

Optional non-Right Z spending no longer discards a live delayed-quality opening
duty. The current account records each early debit exactly in `z.uncredited`
(a positive integer), while `z.remaining` stays unknown until the existing
quality, Center, S/L and mandatory-Z requirements resolve. Establishing the
one-unit allowance settles to `1 - pending debits`, clears the pending count,
and retires the duty once. Zero and negative balances remain exact; they are
not clamped or mistaken for a new unused allowance.

Legacy `none` and `one` values remain readable. Legacy `multiple` is ambiguous
and cannot authorize settlement; no exact history is invented. Unknown-origin
positions likewise cannot earn an opening allowance from geometry alone.
Actual play and hypothetical projection use the same reducer. Handoff carries
this account unchanged, and caller-owned Undo receipts restore the duty and
pending debit together, without adding history to the shared state.

The November 12 checkpoint now supports manual Z-Left / J-Left / L-Left play:
the early Z debit remains pending until L resolves the outstanding obligation,
then the balance becomes zero. The opening recommendation still conservatively
prefers accommodating held L before spending Z. Its ordered-prefix guard is a
coaching restriction, not a requirement for correct factual tracking. Mandatory
opening Z and unknown-origin coaching retain their previous behavior.

This is a checkpoint/recommendation regression, not evidence of its earlier
move history or a general survival-performance improvement.
