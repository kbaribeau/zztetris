const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../st-rules.js');
const C = require('../infinite-tst-coach.js');
const { seeds } = require('../scripts/infinite-tst-fixed20.json');
const S = require('../infinite-tst-simulation.js');
const { withPage } = require('./support/page.cjs');
const { settings, DEFAULT_CONFIG } = require('./support/pages.cjs');

test('Infinite TST: empty start replays the first eight reference Triples', () => {
  let state = C.newDrill();
  assert.ok(state.board.every((row) => row === '..........'));
  assert.equal(C.stream.length % 7, 0);
  for (let i = 0; i < C.stream.length; i += 7)
    assert.equal(
      C.stream
        .slice(i, i + 7)
        .sort()
        .join(''),
      'IJLOSTZ',
    );
  const reference = require('../references/infinite-tst/IkI7pnpRIrg.json');
  const load = vm.runInNewContext(
    fs.readFileSync(require.resolve('../tetris-fumen.js'), 'utf8'),
    { window: {}, console },
  );
  const { Field } = load(2);
  const field = Field.create();
  const clears = [];
  const holds = [];
  let cursor = 7;
  for (let i = 0; i < C.stepCount; i++) {
    const advice = C.decide(state, i);
    assert.equal(advice.kind, 'supported', 'step ' + (i + 1));
    if (advice.actions[0] === 'HOLD') holds.push(i + 1);
    const replay = R.replay(state, advice.actions);
    assert.equal(replay.valid, true);
    assert.equal(replay.events.length, 1);
    const event = replay.events[0];
    assert.equal(event.topOut, false);
    const p = reference.placements[i];
    const mino = Field.create();
    mino.fill(p.operation);
    const expected = [];
    for (let y = 0; y < 23; y++)
      for (let x = 0; x < 10; x++)
        if (mino.at(x, y) !== '_') expected.push([x, 39 - y]);
    assert.deepEqual(R.cells(event.target).sort(), expected.sort());
    assert.equal(event.lines, p.cleared_rows.length);
    field.fill(p.operation);
    field.clearLine();
    for (let y = 0; y < 23; y++)
      assert.equal(
        replay.state.board[39 - y],
        Array.from({ length: 10 }, (_, x) => field.at(x, y))
          .join('')
          .replaceAll('_', '.'),
      );
    if (event.lines)
      clears.push([i + 1, event.lines, event.spin, event.target.rotation]);
    else assert.equal(event.spin, 'none');
    state = replay.state;
    while (state.queue.length < 6) state.queue.push(C.stream[cursor++]);
  }
  assert.deepEqual(clears, [
    [21, 3, 'full', 1],
    [23, 3, 'full', 1],
    [35, 3, 'full', 3],
    [39, 3, 'full', 3],
    [55, 3, 'full', 1],
    [59, 3, 'full', 1],
    [65, 3, 'full', 3],
    [76, 3, 'full', 3],
  ]);
  assert.deepEqual(holds, [40, 47, 55, 63, 70]);
  assert.equal(state.queue.length, 6);
  assert.match(C.decide(state, C.stepCount).reason, /complete/);
});
test('Infinite TST: abstains off-route and rejects mismatched outcomes', () => {
  const initial = C.newDrill();
  const dirty = R.createState(initial);
  dirty.board[32] =
    dirty.board[32].slice(0, 8) + 'I' + dirty.board[32].slice(9);
  assert.equal(C.decide(dirty, 0).kind, 'abstain');
  const early = R.createState(initial);
  early.queue[0] = 'Z';
  assert.equal(C.decide(early, 0).kind, 'abstain');
  const advice = C.decide(initial, 0);
  const event = R.replay(initial, advice.actions).events[0];
  assert.equal(C.matchesDrillLock({ ...event, spin: 'full' }, 0), false);
  assert.equal(C.matchesDrillLock({ ...event, topOut: true }, 0), false);
});
const page = (check) =>
  withPage(
    'tst-tower-lab.html',
    { storage: settings(), randomWords: seeds.slice(0, 3) },
    check,
  );

test('TST Tower Lab opens directly in random practice with the play controls after the field', () =>
  page((g) => {
    const { document, Node } = g.window;
    assert.equal(document.title, 'ZZTetris · TST Tower Lab');
    assert.equal(g.element('h1').textContent, 'TST Tower Lab');
    const snap = () => g.window.InfiniteTst.snapshot();
    assert.equal(
      document.querySelector(
        'main form, main input:not(#tst-mirror), main select, #seed, #drill',
      ),
      null,
    );
    assert.doesNotMatch(document.body.textContent, /drill|seed/i);
    assert.equal(g.window.InfiniteTstCoach, undefined);
    assert.ok(
      !g.requests.some((url) => url.endsWith('/infinite-tst-coach.js')),
    );
    const actions = Array.from(
      document.querySelectorAll('[data-action]'),
      (b) => b.dataset.action,
    );
    assert.deepEqual(actions.sort(), [
      'CCW',
      'CW',
      'HD',
      'HOLD',
      'L',
      'R',
      'R180',
      'SD',
    ]);
    const field = g.element('.lab-field');
    for (const control of document.querySelectorAll(
      'main button, #tst-mirror',
    )) {
      assert.ok(!field.contains(control));
      assert.ok(
        field.compareDocumentPosition(control) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }
    assert.equal(g.element('#status').getAttribute('aria-live'), 'polite');
    assert.equal(g.element('#tst-target').children.length, 4);
    assert.equal(
      g.element('#h').getAttribute('aria-label'),
      'Held piece: none',
    );
    assert.equal(
      g.element('#n').getAttribute('aria-label'),
      'Next pieces: ' + snap().state.queue.join(' '),
    );
    assert.equal(g.element('#undo').disabled, true);
    const start = snap();
    g.tap('KeyA');
    assert.equal(
      g.element('#coach-toggle').getAttribute('aria-pressed'),
      'false',
    );
    assert.equal(g.element('#tst-target').children.length, 0);
    assert.equal(g.element('#play-advice').disabled, true);
    g.tap('KeyA');
    assert.deepEqual(snap(), start);

    g.tap('ShiftLeft');
    assert.equal(snap().state.hold, start.state.active.type);
    assert.equal(
      g.element('#h').getAttribute('aria-label'),
      'Held piece: ' + start.state.active.type,
    );
    assert.equal(g.element('#undo').disabled, false);
    g.click('#undo');
    assert.deepEqual(snap(), start);
    for (const action of start.advice.actions)
      g.click('[data-action="' + action + '"]');
    assert.equal(snap().locks, 1);
    assert.equal(snap().broken, false);
    assert.equal(g.element('#pieces').textContent, '1');
    g.tap('KeyT');
    assert.deepEqual(snap(), start);

    g.click('[data-action="HD"]');
    assert.equal(snap().broken, true);
    assert.equal(snap().advice.kind, 'abstain');
    assert.match(
      g.element('#status').textContent,
      /outside the supported tower shapes/,
    );
    assert.equal(g.element('#tst-target').children.length, 0);
    assert.equal(g.element('#play-advice').disabled, true);
    assert.equal(g.element('[data-action="HD"]').disabled, false);
    g.click('#undo');
    assert.deepEqual(snap(), start);
  }));

test('New game and the Restart key deal fresh bags while Restart keeps the opening', () =>
  page((g) => {
    const snap = () => g.window.InfiniteTst.snapshot();
    const checkDeal = (seed) => {
      const { state, locks, lines, triples, broken, advice } = snap();
      assert.equal(snap().seed, seed);
      assert.deepEqual(
        JSON.parse(JSON.stringify(state)),
        S.initial(S.generator(seed)),
      );
      assert.deepEqual([locks, lines, triples, broken], [0, 0, 0, false]);
      assert.equal(advice.kind, 'supported');
      assert.equal(g.element('#pieces').textContent, '0');
      assert.equal(g.element('#lines').textContent, '0');
      assert.equal(g.element('#undo').disabled, true);
    };
    checkDeal(seeds[0]);
    g.click('#play-advice');
    g.tap('KeyR');
    checkDeal(seeds[1]);
    g.click('#play-advice');
    g.click('#random');
    assert.equal(g.window.document.activeElement, g.element('#b'));
    checkDeal(seeds[2]);
    g.click('#play-advice');
    const afterNew = snap();
    g.click('#new');
    assert.equal(g.window.document.activeElement, g.element('#b'));
    checkDeal(seeds[2]);
    g.click('#play-advice');
    assert.deepEqual(snap().state.board, afterNew.state.board);
    assert.equal(snap().locks, 1);
  }));

test('TST Tower Lab shows and uses custom keys, then allows Undo after topping out manually', () => {
  const config = DEFAULT_CONFIG.with(4, 'KeyV').with(9, 'KeyU');
  return withPage(
    'tst-tower-lab.html',
    {
      storage: settings({ config: JSON.stringify(config) }),
      randomWords: [seeds[0]],
    },
    (g) => {
      const snap = () => g.window.InfiniteTst.snapshot();
      const start = snap();
      assert.match(g.element('#controls').textContent, /V Hold/);
      assert.match(g.element('#controls').textContent, /U Undo/);
      g.tap('KeyV');
      assert.equal(snap().state.hold, start.state.active.type);
      g.tap('KeyU');
      assert.deepEqual(snap(), start);
      let before;
      for (let i = 0; i < 40 && !snap().state.topOut; i++) {
        before = snap();
        g.tap('Space');
      }
      assert.ok(snap().state.topOut);
      assert.match(g.element('#status').textContent, /Game over/);
      assert.equal(g.element('#play-advice').disabled, true);
      assert.equal(g.element('[data-action="HD"]').disabled, true);
      g.click('#undo');
      assert.deepEqual(snap(), before);
      assert.equal(g.element('[data-action="HD"]').disabled, false);
      g.click('#new');
      assert.deepEqual(snap(), start);
    },
  );
});
