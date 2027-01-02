# ZZTetris

[Kevin’s fork](https://github.com/kbaribeau/zztetris) of [swng’s ZZTetris](https://github.com/swng/zztetris) adds coaching during live play. You move the pieces. The labs show placements to try and explain how a move fits the stack. The coaches look only a limited distance ahead and can run out of checked moves. You can keep playing manually.

**[Open ST Lab](https://kbaribeau.github.io/zztetris/)** to start. The [direct ST Lab link](https://kbaribeau.github.io/zztetris/st-lab.html) also works.

## Choose a lab

- **[ST Lab](https://kbaribeau.github.io/zztetris/st-lab.html)** — Build a right-hand ST stack from an empty board or start on a stable stack. Look for the amber target and follow any Hold instruction. The gray outline shows where your piece would land on hard drop. [ST rules and controls](ST-LAB.md#play)
- **[6–3 Lab](https://kbaribeau.github.io/zztetris/six-three.html)** — Stack on both sides of column 7. The experimental coach suggests ways to keep the well open for a four-line clear. You can play manually or step through the simulator. [How the 6–3 coach works](docs/six-three-coach.md)
- **[TST Tower Lab](https://kbaribeau.github.io/zztetris/tst-tower-lab.html)** — Build a T-spin Triple tower on the left and fill on the right. Try the gold target manually or play one suggested move. The Restart button keeps the first seven pieces and reshuffles later bags. Use New game or the Restart key for a fresh first bag. [Tower practice and limits](docs/infinite-tst-lab.md)

Use **Game Settings** in the menu to edit keys, handling and training displays. Changes save on this site in the current browser profile. **Save & Close** closes the popup. Reload an open lab to use new movement bindings or handling. Redo, cell size and audio values are saved for compatibility. The labs use Undo and their own board layout. The ST guide and bag-boundary display update while you play. You can also open [Game Settings](https://kbaribeau.github.io/zztetris/controls.html) on its own.

The initial [Perfect Clear Lab](pc-lab.html) starts empty and explores consecutive four-line PCs with native shuffled bags. Its bounded coach can miss solutions; [scope, controls and measurement](docs/perfect-clear-lab.md).

## Practice and experimentation

ZZTetris is designed to help players develop sustainable stacking strategies. The goal is to understand which decisions lead to long, stable games, rather than simply survive the next few placements.

- **Unlimited Hold swaps:** Swap the active and held pieces as often as you like before locking a piece. This makes it easier to explore alternative placements and think through the best order in which to use your pieces, without changing the underlying seven-bag sequence.
- **Undo:** Rewind a placement and explore a different decision without starting over. If a stack becomes difficult to maintain, you can go back, try another approach and see how it affects future scoring opportunities.

Together with live coaching and zero-gravity play, these features encourage deliberate practice. The coach helps you explore a strategy, but you remain in control of every placement.

<!-- coach-performance:start -->

<!-- prettier-ignore-start -->

## Current coach performance

The coaches are evaluated on separate fixed panels of 20 seven-bag seeds, starting from empty boards and following only recommended moves.

| Coach | Current measured performance |
|---|---|
| ST Lab | 115.3 eligible lines/game (median 106, range 40–192); 1.35 completed resets/game. 10/20 reached 100 lines. |
| TST Tower Lab | 31.6 full T-spin Triples/game (median 33, range 8–50). 5/20 reached the 50-Triple cap. Capped results are lower bounds. |
| 6–3 Lab | 20/20 reached the 100-line benchmark using only Tetrises in column 7. Runs were capped at 100 lines. |
| [LST Lab](https://kbaribeau.github.io/zztetris/lst-lab.html) | 34.75 full T-spin doubles/game (median 36, range 16–50). All 695 T placements scored full doubles. 100 I Tetrises across the panel. 3/20 reached a cap. Capped results are lower bounds. |
| [Perfect Clear Lab](https://kbaribeau.github.io/zztetris/pc-lab.html) | 6.7 consecutive four-line Perfect Clears/game (median 7, range 3–7). 18/20 reached the cap of 7. |

ST measured January 1, 2027; TST Tower endurance measured January 1; 6–3 measured January 1; LST measured January 1; Perfect Clear measured January 1. These are development benchmarks, not guarantees on unseen seeds or of indefinite play.

<!-- prettier-ignore-end -->

<!-- coach-performance:end -->

## Review a position

In ST Lab, expand **Position and session import / export**. Drop a lab link or choose a JSON file. Export a visible snapshot to share a playable position, or export a coaching session to preserve the additional coaching context. These downloads exclude hidden future pieces. To repeat a sequence supplied in a private practice package, use **Restart current board**.

[Review packets](docs/st-review-packet-generator.md) pair playable lab snapshots with diagrams you can open in the external [Fumen viewer](https://fumen.sixwi.de/).

## History and credits

This project is a direct fork of [swng/zztetris](https://github.com/swng/zztetris), which was forked from [aznguymp4/schoolTeto](https://github.com/aznguymp4/schoolTeto). Fio’s four-tris also inspired ZZTetris. Kevin’s fork makes the practice labs the main way to learn and test stacking decisions as you play.

[MIT license](LICENSE) · Original copyright © 2022 swng, aznguymp4, g3ner1c and nur-hafiz.

## Development

This is a static site. Serve the repository root over HTTP, for example with `python3 -m http.server 8000`, and open [localhost:8000](http://localhost:8000/). No build step is required.

Use the Node version in `.nvmrc` and follow [TESTING.md](TESTING.md) to install dependencies and run `npm test`. See [known ST limitations](ST-LAB.md#development-status-and-known-limitations) and the [milestone acceptance map](docs/st-milestone-acceptance.md) for what has been tested and what still needs player feedback.
