'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { generate } = require('../scripts/st-asset-hash.cjs');
const { withPage } = require('./support/page.cjs');
const { settings } = require('./support/pages.cjs');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file));
const published = generate(read, 'lst');

test('LST page, worker and its two imports use the exact resolved content URL', () =>
  withPage(
    'lst-lab.html',
    { storage: settings(), randomWords: [480506785] },
    (g) => {
      const version = published.version;
      assert.equal(published.output, published.html);
      assert.match(version, /^lst-[0-9a-f]{24}$/);
      const expected = '?v=' + version;
      for (const tag of g.window.document.querySelectorAll(
        'script[src],link[rel="stylesheet"]',
      )) {
        const url = new URL(tag.src || tag.href);
        assert.equal(url.search, expected, url.href);
      }
      let request, worker;
      g.window.Worker = class {
        constructor(url) {
          worker = new URL(
            url,
            'https://example.invalid/zztetris/lst-lab.html',
          );
        }
        postMessage(data) {
          request = structuredClone(data);
        }
        terminate() {}
      };
      g.click('#example');
      assert.equal(worker.pathname, '/zztetris/lst-worker.js');
      assert.equal(worker.search, expected);
      const imports = [],
        messages = [];
      const realm = vm.createContext({
        Date: { now: () => 0 },
        self: {
          location: worker,
          postMessage: (data) => messages.push(structuredClone(data)),
        },
        importScripts: (...names) => {
          for (const name of names) {
            const url = new URL(name, worker);
            assert.equal(url.origin, worker.origin);
            assert.equal(url.search, expected);
            assert.match(url.pathname, /^\/zztetris\/[\w-]+\.js$/);
            const f = url.pathname.split('/').pop();
            imports.push(f);
            vm.runInContext(read(f).toString(), realm, { filename: url.href });
          }
        },
      });
      vm.runInContext(read('lst-worker.js').toString(), realm);
      realm.self.onmessage({ data: request });
      assert.deepEqual(imports, ['st-rules.js', 'lst-coach.js']);
      assert.equal(messages[0].id, request.id);
      assert.equal(messages[0].advice.kind, 'supported');
    },
  ));
test('Staged content changes refresh every dependent lab and leave unrelated URLs alone', () => {
  const onEdit = (lab, name) =>
    generate(
      (file) =>
        file === name
          ? Buffer.concat([read(file), Buffer.from('\n')])
          : read(file),
      lab,
    );
  for (const lab of ['st', 'lst']) {
    const original = generate(read, lab);
    assert.deepEqual(onEdit(lab, 'README.md'), original);
    for (const [name] of original.sources) {
      const changed = onEdit(lab, name);
      assert.notEqual(changed.version, original.version, name);
      assert(!changed.output.includes(original.version));
      assert(changed.output.includes('?v=' + changed.version));
    }
  }
  assert.deepEqual(onEdit('lst', 'st-planner.js'), published);
  assert.deepEqual(onEdit('st', 'lst-coach.js'), generate(read, 'st'));
  for (const lab of ['st', 'lst'])
    for (const shared of ['st-rules.js', 'lab-player.js'])
      assert.notEqual(onEdit(lab, shared).version, generate(read, lab).version);
});
test('Cached LST HTML without a token still plays with the coach it loaded', (t) => {
  // Keep the current scripts, but serve the pre-hash HTML URLs to this page.
  const filename = path.join(__dirname, '..', 'lst-lab.html');
  const original = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (file, ...args) => {
    const data = original(file, ...args);
    return file === filename && typeof data === 'string'
      ? data.replaceAll('?v=' + published.version, '')
      : data;
  });
  return withPage(
    'lst-lab.html',
    { storage: settings(), randomWords: [480506785] },
    (g) => {
      const snap = () => g.window.LstLab.snapshot();
      assert.equal(
        new URL(g.element('script[src="lst-lab.js"]').src).search,
        '',
      );
      let starts = 0;
      g.window.Worker = class {
        constructor() {
          starts++;
        }
      };
      g.click('#example');
      assert.equal(starts, 0);
      assert.equal(snap().pending, false);
      assert.ok(['supported', 'reveal'].includes(snap().advice.kind));
      if (snap().advice.kind === 'reveal') g.click('#play-advice');
      g.click('#play-advice');
      assert.equal(snap().score.locks, 1);
      assert.equal(starts, 0);
    },
  );
});
