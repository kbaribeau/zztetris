# LST Lab

Open **LST Lab** from any lab or Game Settings. It starts on shuffled seven-bags with unlimited Hold, no gravity and six previews. The board is above the controls. Select **Example** for the three [FOUR flat-top TKI bags](https://www.four.lol/openers/tki/) `ZIOLTSJ / JTIOLSZ / SILTJOZ` followed by a fresh seed-zero stream. The coach plays its own line. **New game** always starts shuffled practice.

In shuffled practice, **Restart** keeps your starting piece and six previews and reshuffles all later bags. The configured **Restart** key deals a fresh first bag. In **Example**, the button and the key both repeat the entire sequence.

## Practice

- Keep a two-column side for alternating hooks and zigzags, a channel for T or a four-line I, and a seven-column stack opposite. When the narrow side is on the left, use L and S there. On the right, use J and Z. The first two full T-spin doubles count as opening. The third starts the LST count.
- Gold outlines the suggested landing. Gray outlines the immediate hard drop. Follow the turns in order or click **Play suggested move** to play one lock. **Play Hold** is a separate opening suggestion. It makes one real swap, reveals a preview, then asks again. A T waiting in Hold has no effect on the score.
- **Undo** restores the start of a turn, including a partial turn, its score and its future draws. The lab remembers up to 500 prior turns. Toggle advice or use the same keys and handling as the other labs. To play by keyboard after using a button, focus the board.
- Every T lock must be a native full double. An I Tetris is fine. Other non-T clears are counted separately. Missing a T ends the strict run. You can undo or keep playing manually. An unsupported position can still have a legal solution.

## Strategy and limits

See [KezDaBez’s guide](https://www.youtube.com/watch?v=R6hlte7RvN8) and [FOUR’s description](https://four.lol/stacking/lst/). The new policy lives in `lst-coach.js`. It uses the native `st-rules.js` movement, rotation and scoring engine. `lst-practice.js` owns the bag generator, state and history. The worker sees the public board, pose, Hold, six previews and observed counters. It receives no seed, draw function, unseen bag or example identifier.

The coach searches both orientations. It scores the state left beside the channel and keeps track of needed narrow pieces. It can build a second narrow piece before a late T. A small gap under a wide piece needs a checked tuck. A taller zigzag overhang can work if an O immediately raises the two narrow columns after the spin. The visible plan must pay those costs in full. The game replays the proposed inputs before displaying or playing them. Every lock gets a fresh decision.

Search covers up to six known locks with empty Hold or seven with occupied Hold. It keeps 180 positions per layer, with an optional tuck search of width 700 before the first double or 260 later. Both passes share 150,000 placement attempts, 24,000 native movement nodes and five seconds. The page stops an unresponsive worker after 6.5 seconds. Advice can stop early, particularly when two Ts coincide or the wide stack crowds out the next overhang. There is no general recovery mode.

## Reproduce the development measurement

Use the Node version in `.nvmrc` with the repository test setup. Keep generated traces outside the checkout. Supply a new directory to the first command.

```sh
node scripts/simulate-lst.cjs --out ../lst-panel
node scripts/simulate-lst.cjs --verify ../lst-panel
node --test --test-concurrency=1 test/lst-coach.test.cjs test/lst-lab.test.cjs
```

The first command plays the frozen LST 20 in order, then the example separately. It saves source hashes, calls, movements, events and terminal public hands. Verification reads the same records and replays the actual keys, including the preview drawn on an empty Hold. It does not rerun the search. Use the same source and Node version.

Count full T-spin doubles through the first stop. Report the number after the first two separately, plus T usage, I quads, all other clears and peak occupied height before clearing. No advice, budget, invalid move, wasted T, top-out and caps have different outcomes. The measurement caps are 50 doubles, 500 locks or 120 seconds per game. Capped runs are lower bounds. The panel has been used for development and cannot estimate the success rate on new deals. Four post-opening doubles on every deal remains a goal.
