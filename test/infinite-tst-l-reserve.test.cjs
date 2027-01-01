const assert = require('node:assert/strict');
const test = require('node:test');
const R = require('../st-rules.js');
const C = require('../infinite-tst-random.js');
const S = require('../infinite-tst-simulation.js');

// Public snapshots before the named locks. The caller, never the coach,
// supplies one new preview after each placement in these filled-Hold deals.
function position(active, hold, preview, rows) {
  return R.createState({
    active,
    hold,
    queue: [...preview],
    board: [...Array(40 - rows.length).fill('..........'), ...rows],
  });
}

function follow(state, triples, reveals) {
  const steps = [];
  for (const next of reveals) {
    const advice = C.decide(state, triples);
    assert(C.validates(state, advice));
    const { after, event } = S.lock(state, advice, () => next);
    assert.equal(event.topOut, false);
    if (event.lines || event.type === 'T') {
      assert(C.full(event));
      triples++;
    }
    steps.push({ event, role: advice.role, held: after.hold });
    state = after;
  }
  return steps;
}

test('Build the upper L while keeping a route to both L slots after the turn', () => {
  // 1721952023 before lock 68. Six Triples. Support for both scores is in place.
  const state = position('T', 'L', 'SJOLZS', [
    '....OO....',
    '....OO....',
    '....IJJ.Z.',
    '....IJLZZ.',
    '....IJLZOO',
    '....IZLLOO',
    '....ZZJJSS',
    '....ZZJSSI',
    'JJ..ZZJOOI',
    'J..IZSSOOI',
    'JZ.ISSSZZI',
    'ZZ.IJJSSZZ',
    'Z..IJJJSOO',
    'LL.LLSSTTT',
  ]);
  const turn = C.forTurn(6);
  const move = turn(state);
  assert.equal(move.role, 'tower');
  assert.equal(move.actions[0], 'HOLD');
  assert.equal(move.target.type, 'L');
  const swap = R.move(state, 'HOLD');
  assert.equal(swap.hold, 'T');
  assert.deepEqual(turn(swap, 'HOLD').target, move.target);

  const steps = follow(state, 6, 'ITILOTZJSJSOITLZ');
  assert.equal(steps[4].held, 'L');
  assert(C.full(steps[4].event) && C.full(steps[8].event));
  // Once the direction changes both left Ls fit before the next score.
  const next = steps
    .slice(9, 15)
    .filter((x) => x.role === 'tower' && x.event.type === 'L');
  assert.equal(next.length, 2);
  assert(C.full(steps[15].event));
});

test('Use L for missing right support when it opens the next full Triple', () => {
  // 3947556197 before lock 64. Columns 8 and 9 still need row six.
  const state = position('L', 'Z', 'TSOZJT', [
    '....OOI...',
    '....OOI...',
    '....JJI...',
    '....JSI...',
    '..LLJSS...',
    '...LZZS..I',
    'JJ.LSZZ..I',
    'J..ISSLOOI',
    'JZ.ITSLOOI',
    'ZZ.ITTLLOO',
    'Z..ITSSJOO',
    'LL.LZZLJOO',
  ]);
  const [fill, score] = follow(state, 6, 'IJ');
  assert.equal(fill.role, 'supply');
  assert.equal(fill.event.type, 'L');
  for (const col of [7, 8])
    assert(fill.event.cells.some(([x, y]) => x === col && y === 34));
  assert(C.full(score.event));
});

test('Keep the scoring T when the left L is still blocked behind the I', () => {
  // 278471893 before lock 134. The visible I unlocks the L in preview.
  const state = position('T', 'L', 'SZJILI', [
    '........SS',
    '.......SSZ',
    '....OOOOZZ',
    '....OOOOZI',
    '....OOJJJI',
    '....OOOOJI',
    '....ZZOOSI',
    '....JZZISS',
    '....JJJISS',
    '....JJZISS',
    '....JZZITS',
    '....JZZTTI',
    'JJ..LZZSTI',
    'J...LZSSSI',
    'JZ..LLSSSI',
    'ZZ..SZZSOO',
    'Z...SSZZOO',
    'LL.LJIOOOO',
  ]);
  const moves = follow(state, 14, 'LJSTOZZ');
  assert.equal(moves[0].role, 'supply');
  assert.equal(moves[0].event.type, 'L');
  assert.equal(moves[0].held, 'T');
  assert.deepEqual(
    moves.filter((x) => x.role === 'tower').map((x) => x.event.type),
    ['I', 'L'],
  );
  assert(C.full(moves[6].event));
});

test('Keep ordinary supply choices when the following tower needs only one L', () => {
  // 2726385462 before lock 143. The following tower needs a single L.
  const state = position('L', 'T', 'ZJSZLI', [
    '....OOI...',
    '....OOI...',
    '....JJI...',
    '.Z..JSIOOJ',
    'ZZ..JSSOOJ',
    'Z...OOSZJJ',
    'I...OOZZSS',
    'I...OOZSSI',
    'I.S.OOLLLI',
    'I.SSZZLJJI',
    'L..SIZZJSI',
    'L.LLIOOJSS',
    'LL.LIOOZZS',
  ]);
  const [first] = follow(state, 16, 'J');
  assert.equal(first.role, 'supply');
  assert.equal(first.event.type, 'L');
  assert.equal(first.held, 'T');
});
