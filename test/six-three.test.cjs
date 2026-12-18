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
    assert.match(
      g.element('#status').textContent,
      /No checked advice|Checking/,
    );
    assert.match(
      g.window.document.body.textContent,
      /Experimental bank-balance/,
    );
    assert.equal(g.window.STPlanner, undefined);
    g.element('[data-action="HD"]').click();
    assert.ok(!g.element('[data-action="L"]').disabled);
    g.element('#new').click();
    assert.equal(g.element('#lines').textContent, '0');
  }));

for (const remapped of [false, true]) {
  test(
    '6–3 and ST: exact Hold/180/input parity, ' +
      (remapped ? 'saved keys and timing' : 'defaults'),
    async () => {
      const config = [
        'KeyQ',
        'ArrowRight',
        'ArrowDown',
        'Space',
        'ShiftLeft',
        'KeyX',
        'KeyZ',
        'KeyC',
        'KeyR',
        'KeyT',
        'KeyY',
        '100',
        '20',
        '15',
        '20',
        '100',
      ];
      const options = remapped
        ? { storage: { config: JSON.stringify(config) } }
        : {};
      await withPage('st-lab.html', options, async (st) => {
        await withPage('six-three.html', options, (six) => {
          for (const g of [st, six]) {
            // Same native shuffle, chosen to expose I active, T/O next.
            const draws = [
              2.1 / 7,
              2.1 / 6,
              4.1 / 5,
              1.1 / 4,
              1.1 / 3,
              1.1 / 2,
            ];
            let cursor = 0;
            g.window.Math.random = () => draws[cursor++ % draws.length];
          }
          st.element('#st-fixture').value = 'empty';
          st.element('#st-fixture').dispatchEvent(
            new st.window.Event('change'),
          );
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
          const snapshot = () => six.window.SixThree.snapshot();
          const check = () =>
            assert.deepEqual(
              canonical(snapshot()),
              canonical(st.window.stLab.snapshot()),
            );
          const press = (code) => {
            for (const g of [st, six]) {
              g.key('keydown', code);
              g.key('keyup', code);
            }
            check();
          };
          check();
          assert.equal(snapshot().active.type, 'I');
          assert.deepEqual(Array.from(snapshot().queue.slice(0, 2)), [
            'T',
            'O',
          ]);
          press('ShiftLeft');
          press('ShiftLeft');
          assert.equal(snapshot().active.type, 'I');
          assert.equal(snapshot().hold, 'T');
          assert.equal(snapshot().queue[0], 'O');
          press('KeyC');
          assert.equal(snapshot().active.rotation, 2);
          assert.equal(snapshot().hold, 'T');
          const key = remapped ? 'KeyQ' : 'ArrowLeft';
          const das = remapped ? 100 : 160,
            arr = remapped ? 20 : 30;
          const initialX = snapshot().active.x;
          for (const g of [st, six]) g.key('keydown', key);
          check();
          assert.equal(snapshot().active.x, initialX - 1);
          for (const g of [st, six]) g.advance(das - 1);
          check();
          assert.equal(snapshot().active.x, initialX - 1);
          for (const g of [st, six]) g.advance(1);
          check();
          assert.equal(snapshot().active.x, initialX - 2);
          for (const g of [st, six]) g.advance(arr);
          check();
          assert.equal(snapshot().active.x, initialX - 3);
          for (const g of [st, six]) g.key('keyup', key);
          const released = canonical(snapshot());
          for (const g of [st, six]) g.advance(500);
          check();
          assert.deepEqual(canonical(snapshot()), released);
          for (const code of [
            'KeyZ',
            'Space',
            'ArrowRight',
            'KeyX',
            'Space',
            'KeyT',
            'Space',
            'KeyR',
          ])
            press(code);
          assert.equal(six.window.STPlanner, undefined);
        });
      });
    },
  );
}
