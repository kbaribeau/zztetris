# Infinite TST Lab (ZZ-84)

Open `infinite-tst.html` through shared navigation, or serve the checkout
(e.g. `python3 -m http.server 8000`) and visit
`http://localhost:8000/infinite-tst.html`.

The drill starts on an empty board and reaches four full T-spin Triples,
two in each tower orientation, for 12 lines in 39 locks. The fixed piece
sequence follows the first 39 locks of the [Nilgiri306 Sprint reference](../references/infinite-tst/README.md#second-reference-tst-perpetual-engine-sprint).
That prefix fits valid seven-bags without using Hold. The sixth bag is
completed with its remaining pieces and one fixed preview bag follows it.
This is a repeatable sequence, not a particular PRNG seed or a claim of
arbitrary random-seed coverage.

Each suggestion is checked through native SRS+ reachability and must match
the expected clear and spin. Move manually, play a checked suggestion, undo,
or restart from empty. The coach abstains outside the recorded route and does
not give recovery advice. After the fourth Triple, coaching stops and
manual play remains available.

The lab test compares every played footprint and resulting board against the
reference prefix and verifies all four native full-TST classifications.

Focused verification: `node --test test/infinite-tst.test.cjs test/navigation.test.cjs`.
