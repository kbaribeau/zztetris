# Infinite TST Lab (ZZ-84, ZZ-87)

Open `infinite-tst.html` through shared navigation, or serve the checkout
(e.g. `python3 -m http.server 8000`) and visit
`http://localhost:8000/infinite-tst.html`.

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
