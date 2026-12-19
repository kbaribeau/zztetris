# Infinite TST Lab first slice (ZZ-84)

Open `infinite-tst.html` through the shared navigation, or serve the checkout
(e.g. `python3 -m http.server 8000`) and visit
`http://localhost:8000/infinite-tst.html`.

The lab drills two cycles of the alternating tower, starting from an already
built tower. Each cycle clears two Triples in each orientation. The teaching
queue is scripted, visibly labeled, and intentionally not a random 7-bag.
The filler-side O pieces are part of that prepared exercise. The draft coach
checks native SRS+ reachability and the exact full-TST outcome for each target
from the player's current pose. It only coaches the prepared route. Players
can place pieces manually, play a checked suggestion, undo, or restart.
No opener, arbitrary-board or queue planning, mirroring, or recovery is included.
After the drill, manual play may continue without advice.

The tower geometries and transitions are adapted from the community examples in
[Galactoid's tower diagrams, §15-13](https://howtotetris.com/15-t-spin-triple-tower/).
See [Hard Drop](https://harddrop.com/wiki/Infinite_TST) for other constructions
and the broader technique. The drill does not establish random-seed coverage or
an infinite guarantee.

Focused verification: `node --test test/infinite-tst.test.cjs test/navigation.test.cjs`.
