# TST Tower Lab

Choose **TST Tower Lab** in the main navigation. For local practice, serve
the checkout with `python3 -m http.server 8000` and open
`http://localhost:8000/tst-tower-lab.html`.

Bookmarks to `infinite-tst.html` open the same page and keep the query and fragment.

## Random practice

The board starts empty with a shuffled seven-bag. Build the tower in the
shaded columns on the left and fill the rows on the right. Gold outlines
the suggested placement. Gray outlines the hard drop from your current
position.

Below the board, **Play suggested move** plays one checked placement.
Use **Advice** to hide or show the suggestion. You can also follow the
moves manually, including Hold. Focus the board to play with your
keyboard after using a button.

- **Undo** rewinds the current partial move or the last locked piece.
- **Restart** clears the board, keeps the first seven pieces and reshuffles later bags.
- **New game** or the configured **Restart** key starts with a fresh first bag.

You can move and rotate in a different order. The coach first looks for
a legal way to reach the gold outline from the piece’s current position.
A new preview after Hold alone won’t move that outline. A Triple still
requires a full spin. The same T shape in the slot without the finishing
rotation can clear three lines without scoring a T-spin Triple.

If the placement is out of reach, the coach checks for another move.
When it has no suggestion, you can play manually. Each lock starts a fresh
check of the board and visible pieces. Advice returns automatically once
the coach finds a supported move, provided advice is on.

The host deals one seven-bag at a time. Only the board, active piece, Hold,
six previews, current rules and number of Triples inform advice. The coach
projects four tower phases and a solid supply stack in columns 5 through 10.
It protects the lower T entrance in column 4. It can spend a T on the right
to support a score. Among otherwise similar plans it prefers to save that T.
A setup checks the next placement only. The coach can run out of supported
moves. The coach still uses the same tower patterns and search limits.
Some positions can remain unsupported. The practice benchmark measures
eight Triples and does not establish indefinite play.

## Deterministic checks

The [reference sequence](../references/infinite-tst/README.md#second-reference-tst-perpetual-engine-sprint)
remains an internal regression fixture. Its eight full Triples use 76 locks
and five reconstructed Hold actions. The page tests supply known random
deals through the test host and exercise the real controls. Players do
not need to select a mode or enter a seed.

The [fixed panel](../scripts/infinite-tst-fixed20.json) is separate from
the reference sequence and other labs. Its first goal is four full native T-spin
Triples on every seed with no other clears. The experiment follows each game
until eight Triples, abstention, a disallowed clear, top-out or 120 locks.
Use a fresh local output folder outside the repository with Node 24.22.0.

```sh
node scripts/simulate-infinite-tst.cjs --out ../tst-run
node scripts/simulate-infinite-tst.cjs --verify ../tst-run
node --test test/infinite-tst*.test.cjs test/navigation.test.cjs
```

Verification rebuilds the bags, reruns advice and plays its native actions.
The plan records source identities and settings. The result records the seed,
score locks, stops, right-side T locks, pre-clear peaks, headroom relative to
the 20 visible rows, and settled heights after each Triple. Compare the same
tower phase, such as Triple four to eight. One wholly right-side piece adds
four cells and one Triple removes eighteen right-side cells. A temporary
rise can be part of completing the tower. Keep all traces and results local.
