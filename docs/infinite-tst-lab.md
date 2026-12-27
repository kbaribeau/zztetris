# Infinite TST Lab (ZZ-84, ZZ-87, ZZ-89, ZZ-90)

Open `infinite-tst.html` through shared navigation, or serve the checkout
(e.g. `python3 -m http.server 8000`) and visit
`http://localhost:8000/infinite-tst.html`.

## Teaching drill

The drill starts on an empty board and reaches eight full T-spin Triples in
two cycles for 24 lines in 76 locks. The recorded placements follow the
[Nilgiri306 Sprint reference](../references/infinite-tst/README.md#second-reference-tst-perpetual-engine-sprint).
It preserves the first 39 locks of ZZ-84; the old synthetic preview tail is
replaced so the sequence can continue. Start a fresh drill rather than
expecting an already-open four-Triple run to gain the extended route.

The fixed sequence uses valid seven-bags, with an independently reconstructed
draw order and five explicitly coached Hold actions. These Hold actions prove
a playable route, not the source player's exact Hold inputs. It is a repeatable
drill, not a particular game's PRNG seed or arbitrary random-seed coverage.

Each suggestion is checked through native SRS+ reachability and must match
the expected clear, spin, and public inventory. Hold can be performed manually
or as part of the suggested move. Players can play manually, play a checked
suggestion, undo a lock, or restart from empty. The coach abstains outside the
recorded route and does not give recovery advice. After the eighth Triple,
manual play remains available.

The lab tests compare every played footprint and resulting board against the
reference prefix, validate the eight native full-TST classifications, and
verify manual/assisted Hold, Undo, and Restart.

Focused verification: `node --test test/infinite-tst.test.cjs test/navigation.test.cjs`.

## Random seven-bags

Select **Random bags** to start from an empty field. Leave the seed blank for a
new deal, or enter a whole number from 0 through 4294967295 to reproduce a
deal. **Restart bags** repeats the displayed seed. **Teaching drill** returns
to the reference sequence. These modes share Hold, manual moves, advice and
Undo. Focus the board to play with your keyboard after using a button.
Undo during a partial move in random practice rewinds that move.

The host deals one seven-bag at a time. Only the board, active piece, Hold,
six previews, current rules and number of Triples inform advice. The coach
projects four tower phases and a solid supply stack in columns 5 through 10.
It protects the lower T entrance in column 4. It can spend a T on the right
to support a score. Among otherwise similar plans it prefers to save that T.
A setup checks the next placement only. The coach can run out of supported
moves. Manual play remains available, and Undo or Restart returns to the
suggested route. This is a finite practice benchmark with no claim of
indefinite play or recovery coaching.

The [fixed panel](../scripts/infinite-tst-fixed20.json) is separate from the
teaching drill and other labs. Its first goal is four full native T-spin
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
