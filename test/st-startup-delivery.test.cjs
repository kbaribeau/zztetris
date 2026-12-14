'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/page.cjs');

test('startup retries HTTP 200 empty scripts before their dependents and hands the fresh URL to the worker', async () => {
  const game = await boot('st-lab.html', {
    startupAssetFaults: {
      'st-resource-search.js': 'once',
      'st-opening.js': 'once',
    },
  });
  try {
    assert.ok(game.window.stLab.snapshot().active);
    const requests = game.requests.map((u) => new URL(u));
    for (const p of ['st-resource-search.js', 'st-opening.js']) {
      const matches = requests.filter((u) => u.pathname === '/' + p);
      assert.equal(matches.length, 2);
      assert.deepEqual(
        matches.map((u) => u.searchParams.get('st-retry')),
        [null, '1'],
      );
      assert.equal(
        matches[0].searchParams.get('v'),
        matches[1].searchParams.get('v'),
      );
    }
    assert.equal(game.element('#st-startup-retry').hidden, true);
    let workerURL;
    game.window.Worker = class {
      constructor(url) {
        workerURL = url;
      }
      postMessage() {}
      terminate() {}
    };
    game.click('#st-reset');
    game.advance(40);
    assert.match(workerURL, /st-worker\.js\?v=.+&st-retry=1$/);
  } finally {
    game.dispose();
  }
});
test('startup stops before dependents if a required script remains empty after one retry', async () => {
  const game = await boot('st-lab.html', {
    startupAssetFaults: { 'st-obligation-tracking.js': 'always' },
    expectStartupFailure: true,
  });
  try {
    const result = game.element('#st-status');
    assert.equal(result.dataset.result, 'startup-unavailable');
    assert.match(result.textContent, /Reload the page/);
    assert.equal(game.element('#st-startup-retry').hidden, false);
    assert.equal(game.window.stLab, undefined);
    assert.equal(
      game.requests.filter((u) => u.includes('/st-obligation-tracking.js?'))
        .length,
      2,
    );
    assert.equal(
      game.requests.some((u) => u.includes('/st-lab.js?')),
      false,
    );
    assert.match(
      game.window.STDiagnostics.list().at(-1).error.message,
      /Could not load st-obligation-tracking\.js/,
    );
  } finally {
    game.dispose({ checkErrors: false });
  }
});

test('startup with advice disabled still initializes and accepts manual input', async () => {
  const game = await boot('st-lab.html', {
    storage: { stGuideVisible: 'false' },
    startupAssetFaults: { 'st-obligation-tracking.js': 'once' },
  });
  try {
    const before = game.snapshot();
    assert.equal(game.element('#st-status').hidden, true);
    assert.equal(game.element('#st-startup-retry').hidden, true);
    game.tap('ArrowLeft');
    assert.equal(game.snapshot().active.x, before.active.x - 1);
  } finally {
    game.dispose();
  }
});
