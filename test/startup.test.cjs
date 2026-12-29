const test = require('node:test');
const assert = require('node:assert/strict');
const { ENGINE: page, settings } = require('./support/pages.cjs');
const { withPage, JQUERY } = require('./support/page.cjs');

test(`boot/${page}: shared engine scripts initialize`, () =>
  withPage(page, {}, (g) => {
    const w = g.window;
    assert.equal(w.jQuery.fn.jquery, '3.6.0');
    assert.deepEqual(
      g.requests
        .filter((url) => url.endsWith('.js'))
        .map((url) =>
          url === JQUERY ? 'jquery' : new URL(url).pathname.slice(1),
        ),
      [
        'jquery',
        'rotationSystem.js',
        'training-settings.js',
        'utils.js',
        'tetris-fumen.js',
        'base.js',
        'zztetris.js',
      ],
    );
    assert.equal(w.board.length, 40);
    assert.ok(w.board.every((row) => row.length === 10));
    assert.match(w.piece, /^[ZLOSIJT]$/);
    assert.ok(w.queue.length >= 10);
    assert.ok(w.board.flat().some((cell) => cell.t === 2));
    assert.ok(g.clock.countTimers() > 0);
    assert.equal(g.element('#grav').checked, true);
    assert.equal(g.storage().gravity, undefined);

    const heap = g.snapshot().heap;
    assert.ok(heap.every((row) => row === '..........'));
  }));

test('boot/controls.html: real inline script restores custom config', () => {
  const config = JSON.parse(settings().config);
  config[11] = '185';
  return withPage(
    'controls.html',
    { storage: settings({ config: JSON.stringify(config) }) },
    (g) => {
      assert.equal(g.window.document.title, 'ZZTetris · Game Settings');
      assert.equal(g.element('#das').value, '185');
      assert.equal(g.element('[id="1"]').textContent, 'ArrowLeft');
    },
  );
});
