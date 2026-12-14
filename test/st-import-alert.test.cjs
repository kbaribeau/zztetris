'use strict';
function expectedDiagnostic(g, pattern, action) {
  const original = g.window.console.error,
    entries = [];
  g.window.console.error = (...args) => entries.push(args);
  try {
    action();
  } finally {
    g.window.console.error = original;
  }
  assert.ok(entries.length > 0, 'Expected exception logged');
  for (const entry of entries) {
    assert.equal(entry[0], '[ZZTetris diagnostic]');
    assert.match(entry[1].error.message, pattern);
  }
}

const test = require('node:test'),
  assert = require('node:assert/strict');
const { withPage } = require('./support/page.cjs');
const clone = (x) => JSON.parse(JSON.stringify(x));
function attempt(g, input) {
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  assert.equal(g.dropStJSON(text).defaultPrevented, true);
  return text;
}
function rejection(g, message) {
  const status = g.element('#st-import-status'),
    result = g.element('#st-import-result'),
    field = g.element('#st-import-drop');
  assert.equal(status.textContent, message);
  assert.equal(result.dataset.result, 'rejected');
  assert.equal(status.getAttribute('role'), 'alert');
  assert.equal(status.getAttribute('aria-live'), 'assertive');
  assert.equal(status.getAttribute('aria-atomic'), 'true');
  assert.equal(g.element('#st-import-error-title').hidden, false);
  assert.equal(g.element('#st-import-error-note').hidden, false);
  assert.equal(g.element('#st-import-options').open, true);
  assert.equal(g.element('#st-import-error-indicator').hidden, false);
  assert.equal(field.getAttribute('aria-invalid'), 'true');
  assert.equal(
    field.getAttribute('aria-describedby'),
    'st-import-drop-help ' + status.id,
  );
  assert.ok(
    field.compareDocumentPosition(result) &
      g.window.Node.DOCUMENT_POSITION_FOLLOWING,
    'result follows drop zone',
  );
  assert.ok(
    result.compareDocumentPosition(g.element('#st-export')) &
      g.window.Node.DOCUMENT_POSITION_FOLLOWING,
    'result precedes export actions',
  );
  assert.equal(
    result.querySelectorAll('button, a').length,
    0,
    'selected A has no Edit JSON or other new action',
  );
  assert.equal(
    [...g.window.document.querySelectorAll('button')].some((b) =>
      /edit json/i.test(b.textContent),
    ),
    false,
  );
}
function notice(g, pattern) {
  const status = g.element('#st-import-status');
  assert.match(status.textContent, pattern);
  assert.equal(status.getAttribute('role'), 'status');
  assert.equal(status.getAttribute('aria-live'), 'polite');
  assert.equal(g.element('#st-import-result').dataset.result, 'notice');
  for (const id of [
    'st-import-error-title',
    'st-import-error-note',
    'st-import-error-indicator',
  ])
    assert.equal(g.element('#' + id).hidden, true);
  assert.equal(
    g.element('#st-import-drop').hasAttribute('aria-invalid'),
    false,
  );
  assert.equal(
    g.element('#st-import-drop').getAttribute('aria-describedby'),
    'st-import-drop-help',
  );
}
test('st-import-drop/closed by default, no paste field, invalid drop preserves game and focus', () =>
  withPage('st-lab.html', {}, (g) => {
    const before = g.snapshot(),
      panel = g.element('#st-import-options');
    assert.equal(panel.open, false);
    assert.equal(panel.querySelector('textarea'), null);
    assert.match(
      panel.querySelector('summary').textContent,
      /Position and session import \/ export/,
    );
    panel.querySelector('summary').click();
    assert.equal(panel.open, true);
    const picker = g.element('#st-import-file');
    picker.focus();
    attempt(g, '{"board":');
    rejection(g, 'Import rejected: Unexpected end of JSON input');
    assert.deepEqual(g.snapshot(), before);
    assert.equal(g.window.document.activeElement, picker);
    assert.match(
      g.element('#st-import-error-note').textContent,
      /current game is unchanged/,
    );
    panel.open = false;
    assert.equal(g.element('#st-import-error-indicator').hidden, false);
  }));
test('st-import-alert/actual multiple position failures retain exact codes and do not cancel a live worker', () =>
  withPage('st-lab.html', {}, (g) => {
    const ws = [];
    g.window.Worker = class {
      constructor() {
        ws.push(this);
      }
      postMessage() {}
      terminate() {
        this.terminated = true;
      }
    };
    g.click('#st-reset');
    g.advance(40);
    const worker = ws.at(-1),
      before = g.snapshot();
    assert.ok(worker);
    const bad = {
      ...clone(before),
      rules: 'st-zero-v99',
      board: [],
      queue: ['Q'],
      hold: 'Q',
      canHold: 'yes',
      revision: -1,
      streamCursor: -1,
    };
    attempt(g, bad);
    rejection(
      g,
      'Import rejected: unsupported-profile; invalid-board; invalid-queue; invalid-hold; invalid-hold-availability; invalid-revision; invalid-stream-cursor',
    );
    assert.deepEqual(g.snapshot(), before);
    assert.equal(worker.terminated, undefined);
    const long = { ...before, queue: ['I', 'J', 'L', 'O', 'S', 'T', 'Z'] };
    attempt(g, long);
    rejection(
      g,
      'Import rejected: Only six visible preview pieces may be imported; bag knowledge must refer to that frontier.',
    );
    assert.deepEqual(g.snapshot(), before);
  }));
test('st-import-alert/session schema, settings and current-accounting rejections remain atomic and exact', () =>
  withPage('st-lab.html', {}, (g) => {
    const before = g.snapshot(),
      saved = clone(g.window.stLab.exportSession());
    const cases = [
      [
        { ...saved, schemaVersion: 99 },
        'Unsupported session format version; legacy sessions must be explicitly imported as positions.',
      ],
      [
        { ...saved, search: { ...saved.search, timeMs: 99999 } },
        'Unsupported session search settings; current coach settings are required.',
      ],
      [
        { ...saved, position: { ...saved.position, board: [] } },
        'Invalid session position.',
      ],
    ];
    const accounting = clone(saved);
    accounting.coaching.obligationContext.inventory.queue[0].id = -1;
    // The typed current-accounting validator supplies the reason; the UI must
    // preserve it rather than downgrade malformed identities into a warning.
    let accountingMessage;
    assert.throws(
      () => g.window.STSession.prepare(accounting),
      (error) => {
        accountingMessage = error.message;
        return /Invalid obligation context/.test(accountingMessage);
      },
    );
    cases.push([accounting, accountingMessage]);
    for (const [bad, message] of cases) {
      attempt(g, bad);
      rejection(g, 'Import rejected: ' + message);
      assert.deepEqual(g.snapshot(), before);
    }
  }));
test('st-import-alert/repeated identical failures generate fresh text mutations without focus or input loss', () =>
  withPage('st-lab.html', {}, async (g) => {
    const status = g.element('#st-import-status'),
      records = [],
      observer = new g.window.MutationObserver((r) => records.push(...r));
    observer.observe(status, { childList: true });
    attempt(g, '{"board":');
    await Promise.resolve();
    const first = records.length;
    assert.ok(first > 0);
    const field = g.element('#st-import-file');
    field.focus();
    attempt(g, '{"board":');
    await Promise.resolve();
    assert.ok(
      records.length > first,
      'a second identical rejection must update the live region',
    );
    rejection(g, 'Import rejected: Unexpected end of JSON input');
    assert.equal(g.window.document.activeElement, field);
    observer.disconnect();
  }));
test('st-import-alert/parser messages containing markup are rendered only as text', () =>
  withPage('st-lab.html', {}, (g) => {
    const bad = '<img src=x onerror="window.importInjected=true">';
    let message;
    try {
      JSON.parse(bad);
    } catch (error) {
      message = error.message;
    }
    attempt(g, bad);
    rejection(g, 'Import rejected: ' + message);
    assert.match(g.element('#st-import-status').textContent, /<img/);
    assert.equal(g.element('#st-import-status').children.length, 0);
    assert.equal(g.window.importInjected, undefined);
  }));
test('st-import-alert/success, accepted-session warnings, exports and mode changes clear only rejection presentation', () =>
  withPage('st-lab.html', {}, (g) => {
    const position = g.snapshot(),
      session = clone(g.window.stLab.exportSession());
    attempt(g, '{');
    attempt(g, position);
    notice(g, /^Snapshot imported\.$/);
    attempt(g, '{');
    attempt(g, { ...session, engineVersion: 'older-readable-coach' });
    notice(
      g,
      /^Session imported\..*different coach version.*accounting and settings are preserved/,
    );
    assert.deepEqual(
      g.snapshot(),
      session.position,
      'accepted warning still installs validated position',
    );
    attempt(g, '{');
    attempt(g, session);
    notice(g, /^Session imported\. Advice will be revalidated\.$/);
    for (const [button, pattern] of [
      ['#st-export', /^Download requested for the visible snapshot/],
      [
        '#st-export-session',
        /^Download requested for the current coaching session/,
      ],
    ]) {
      attempt(g, '{');
      g.click(button);
      notice(g, pattern);
      assert.doesNotThrow(() => JSON.parse(g.downloads.at(-1).text));
    }
    // Export availability is a notice, not a false claim that an import failed.
    attempt(g, '{');
    const original = g.window.STSession;
    g.window.STSession = {
      ...original,
      create() {
        throw new Error('test export unavailable');
      },
    };
    expectedDiagnostic(g, /test export unavailable/, () =>
      g.click('#st-export-session'),
    );
    notice(g, /^Session export unavailable: test export unavailable$/);
    g.window.STSession = original;
    attempt(g, '{');
    const mode = g.element('#st-fixture');
    mode.value = 'empty';
    mode.dispatchEvent(new g.window.Event('change'));
    notice(g, /^$/);
    assert.ok(g.snapshot().board.every((row) => row === '..........'));
  }));

async function selectedFile(g, file) {
  const field = g.element('#st-import-file');
  Object.defineProperty(field, 'files', {
    configurable: true,
    value: file ? [file] : [],
  });
  field.dispatchEvent(new g.window.Event('change', { bubbles: true }));
  await Promise.resolve();
  await Promise.resolve();
}

test('st-import-file/native session and legacy snapshot use the same validation; same file can retry', () =>
  withPage('st-lab.html', {}, async (g) => {
    const session = clone(g.window.stLab.exportSession());
    g.window.stLab.act('L');
    const file = { size: 100, text: async () => JSON.stringify(session) };
    await selectedFile(g, file);
    assert.deepEqual(g.snapshot(), session.position);
    assert.equal(g.element('#st-import-file').value, '');
    g.window.stLab.act('R');
    await selectedFile(g, file);
    assert.deepEqual(g.snapshot(), session.position);
    const legacy = { ...session.position, rules: 'st-zero-v1' };
    await selectedFile(g, {
      size: 100,
      text: async () => JSON.stringify(legacy),
    });
    assert.equal(g.snapshot().rules, 'st-zero-v2');
    assert.match(g.element('#st-import-status').textContent, /migrated/);
  }));

test('st-import-file/cancel, read failure, malformed and oversized files leave the live game intact', () =>
  withPage('st-lab.html', {}, async (g) => {
    const before = clone(g.window.stLab.exportSession());
    await selectedFile(g, null);
    for (const file of [
      {
        size: 1,
        text: async () => {
          throw Error('unreadable');
        },
      },
      { size: 1, text: async () => '{' },
      {
        size: 1,
        text: async () => JSON.stringify({ ...before, schemaVersion: 999 }),
      },
      {
        size: g.window.STSession.LIMITS.bytes + 1,
        text: () => {
          assert.fail('oversized file must not be read');
        },
      },
    ]) {
      await selectedFile(g, file);
      assert.deepEqual(clone(g.window.stLab.exportSession()), before);
      assert.equal(
        g.element('#st-import-file').getAttribute('aria-invalid'),
        'true',
      );
      assert.equal(
        g.element('#st-import-drop').hasAttribute('aria-invalid'),
        false,
      );
      assert.equal(
        g.element('#st-import-status').getAttribute('role'),
        'alert',
      );
    }
  }));

test('st-import-file/late read cannot overwrite play, newer drop, newer file or cancellation', () =>
  withPage('st-lab.html', {}, async (g) => {
    const initial = clone(g.window.stLab.exportSession());
    for (const invalidate of [
      () => g.window.stLab.act('L'),
      () => attempt(g, JSON.stringify(initial)),
      () =>
        g
          .element('#st-import-file')
          .dispatchEvent(new g.window.Event('cancel')),
      () =>
        selectedFile(g, { size: 1, text: async () => JSON.stringify(initial) }),
    ]) {
      let resolve;
      await selectedFile(g, {
        size: 1,
        text: () =>
          new Promise((r) => {
            resolve = r;
          }),
      });
      await invalidate();
      const before = clone(g.window.stLab.exportSession()),
        status = g.element('#st-import-status').textContent;
      resolve('{'); // A stale failure must not replace the current success/status either.
      await Promise.resolve();
      await Promise.resolve();
      assert.deepEqual(clone(g.window.stLab.exportSession()), before);
      assert.equal(g.element('#st-import-status').textContent, status);
    }
  }));

test('st-import-file/a valid delayed file cannot roll back a move made while reading', () =>
  withPage('st-lab.html', {}, async (g) => {
    const saved = clone(g.window.stLab.exportSession());
    let resolve;
    await selectedFile(g, {
      size: 1,
      text: () =>
        new Promise((r) => {
          resolve = r;
        }),
    });
    g.window.stLab.act('L');
    const moved = clone(g.window.stLab.exportSession());
    resolve(JSON.stringify(saved));
    await Promise.resolve();
    await Promise.resolve();
    assert.deepEqual(clone(g.window.stLab.exportSession()), moved);
  }));

test('st-import-drop/a file takes precedence over its attachment URL, multiple drops are rejected', () =>
  withPage('st-lab.html', {}, async (g) => {
    const saved = g.snapshot();
    g.window.stLab.act('L');
    g.element('#st-import-options').open = true;
    const file = { size: 100, text: async () => JSON.stringify(saved) };
    const transfer = {
      getData: () => 'https://files.oaiusercontent.com/signed/attachment',
      files: [file],
    };
    assert(g.dropStTransfer(transfer).defaultPrevented);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(
      { ...g.snapshot(), revision: 0 },
      { ...saved, revision: 0 },
    );
    assert(g.dropStTransfer({ files: [file, file] }).defaultPrevented);
    assert.match(
      g.element('#st-import-status').textContent,
      /one link or JSON file/,
    );
    assert.deepEqual(
      { ...g.snapshot(), revision: 0 },
      { ...saved, revision: 0 },
    );
  }));

test('st-import-drop/direct HTTPS links read bounded JSON without sending credentials', () =>
  withPage('st-lab.html', {}, async (g) => {
    const saved = g.snapshot();
    g.window.stLab.act('L');
    const calls = [];
    g.window.fetch = async (url, options) => {
      calls.push([url, options]);
      return new Response(JSON.stringify(saved), {
        headers: { 'content-type': 'application/json' },
      });
    };
    assert(
      g.dropStLink('https://files.example.com/practice.json').defaultPrevented,
    );
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(
      { ...g.snapshot(), revision: 0 },
      { ...saved, revision: 0 },
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], 'https://files.example.com/practice.json');
    assert.equal(calls[0][1].credentials, 'omit');
    assert.equal(calls[0][1].redirect, 'error');
    assert.equal(calls[0][1].referrerPolicy, 'no-referrer');
    g.dropStLink('https://other.example/st-lab.html#st-import=ew');
    assert.match(
      g.element('#st-import-status').textContent,
      /not an ST Lab import link/,
    );
    g.dropStLink('javascript:alert(1)');
    assert.match(
      g.element('#st-import-status').textContent,
      /HTTPS import link/,
    );
    assert.equal(calls.length, 1);
    assert.deepEqual(
      { ...g.snapshot(), revision: 0 },
      { ...saved, revision: 0 },
    );
  }));

test('st-import-drop/an unreadable or oversized link offers the file path and leaves the game alone', () =>
  withPage('st-lab.html', {}, async (g) => {
    const before = g.snapshot(),
      target = 'https://files.example.com/practice.json';
    g.window.fetch = async () => {
      throw new Error('private URL or CORS');
    };
    g.dropStLink(target);
    await new Promise((r) => setImmediate(r));
    assert.match(
      g.element('#st-import-status').textContent,
      /Download the JSON/,
    );
    g.window.fetch = async () =>
      new Response('{}', {
        headers: {
          'content-length': String(g.window.STSession.LIMITS.bytes + 1),
        },
      });
    g.dropStLink(target);
    await new Promise((r) => setImmediate(r));
    assert.match(
      g.element('#st-import-status').textContent,
      /exceeds size limit/,
    );
    assert.deepEqual(g.snapshot(), before);
  }));
