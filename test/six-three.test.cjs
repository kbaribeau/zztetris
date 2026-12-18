const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../st-rules');
const P = require('../six-three');
const { withPage } = require('./support/page.cjs');
test('6–3: empty and partial banks, active and ghost do not block coaching', () => {
  const board = R.emptyBoard();
  board[39] = 'OO........';
  const s = R.createState({ board, active: 'T' });
  assert.equal(P.validLayout(s), true);
  let calls = 0;
  assert.equal(
    P.recommendation(s, () => {
      calls++;
      return 'normal';
    }),
    'normal',
  );
  assert.equal(calls, 1);
});
test('6–3: settled well blocks advice but manual clears restore the normal gate', () => {
  const board = R.emptyBoard();
  board[39] = '....JJJJJJ';
  const s = R.createState({
    board,
    active: { type: 'I', x: 0, y: 20, rotation: 0 },
    queue: ['O'],
    rules: R.LEGACY_PROFILE.id,
  });
  let calls = 0;
  const coach = () => {
    calls++;
    return 'normal';
  };
  assert.equal(P.recommendation(s, coach), null);
  assert.equal(calls, 0);
  const next = R.move(s, 'HD');
  assert.equal(next.lastEvent.lines, 1);
  assert.equal(P.validLayout(next), true);
  assert.equal(P.recommendation(next, coach), 'normal');
  assert.equal(calls, 1);
});
test('6–3: actual vertical I cells clear four well rows without pausing', () => {
  const board = R.emptyBoard();
  for (let y = 36; y < 40; y++) board[y] = 'JJJJJJ.JJJ';
  const s = R.createState({
    board,
    active: { type: 'I', x: 4, y: 20, rotation: 1 },
    queue: ['O'],
  });
  const next = R.move(s, 'HD');
  assert.equal(next.lastEvent.lines, 4);
  assert.deepEqual(next.lastEvent.cells, [
    [6, 36],
    [6, 37],
    [6, 38],
    [6, 39],
  ]);
  assert.deepEqual(next.lastEvent.clearedRows, [36, 37, 38, 39]);
  assert.equal(P.validLayout(next), true);
});
test('6–3: real page enables manual inputs without loading ST coach', () =>
  withPage('six-three.html', {}, (g) => {
    assert.match(g.element('#status').textContent, /General coach not built/);
    assert.equal(g.window.STPlanner, undefined);
    g.element('[data-action="HD"]').click();
    assert.ok(!g.element('[data-action="L"]').disabled);
    g.element('#new').click();
    assert.equal(g.element('#lines').textContent, '0');
  }));

test('6–3 and ST: actual pages share fixed-input movement, Hold, rotation, lock, undo and reset', async () => {
  await withPage('st-lab.html', {}, async (st) => {
    await withPage('six-three.html', {}, (six) => {
      st.window.Math.random = six.window.Math.random = () => 0.5;
      st.element('#st-fixture').value = 'empty';
      st.element('#st-fixture').dispatchEvent(new st.window.Event('change'));
      six.element('#new').click();
      const canonical = (s) =>
        JSON.parse(
          JSON.stringify(
            Object.fromEntries(
              [
                'rules',
                'board',
                'active',
                'hold',
                'canHold',
                'queue',
                'streamCursor',
                'topOut',
              ].map((k) => [k, s[k]]),
            ),
          ),
        );
      const check = () =>
        assert.deepEqual(
          canonical(six.window.SixThree.snapshot()),
          canonical(st.window.stLab.snapshot()),
        );
      check();
      for (const code of [
        'ShiftLeft',
        'ShiftLeft',
        'KeyC',
        'ArrowLeft',
        'KeyZ',
        'Space',
        'ArrowRight',
        'KeyX',
        'Space',
        'KeyT',
        'Space',
        'KeyR',
      ]) {
        for (const g of [st, six]) {
          g.key('keydown', code);
          g.key('keyup', code);
        }
        check();
      }
      for (const g of [st, six]) {
        g.key('keydown', 'ArrowRight');
        g.clock.tick(240);
        g.key('keyup', 'ArrowRight');
      }
      check();
      assert.equal(six.window.STPlanner, undefined);
    });
  });
});
