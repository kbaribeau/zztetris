const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { ALL_PAGES, settings } = require('./support/pages.cjs');
const { withPage } = require('./support/page.cjs');

const oldTower = 'infinite-tst.html';
const pages = [...ALL_PAGES.map((p) => p.page), 'controls.html'];
const expected = [
  ['ST Lab', 'st-lab.html'],
  ['6–3 Lab', 'six-three.html'],
  ['TST Tower Lab', 'tst-tower-lab.html'],
  ['LST Lab', 'lst-lab.html'],
  ['Game Settings', null],
  ['About', 'https://github.com/kbaribeau/mino-lab#readme'],
];

// jsdom does not navigate. Execute the real entry script with only the browser
// location boundary substituted, then boot its destination in the page matrix.
for (const root of ['/', '/zztetris/', '/mino-lab/']) {
  test(`navigation/home: ${root} opens ST Lab without losing search or hash`, () => {
    const html = fs.readFileSync(
      path.join(__dirname, '..', 'index.html'),
      'utf8',
    );
    const dom = new JSDOM(html);
    try {
      const doc = dom.window.document;
      assert.equal(doc.querySelector('a').getAttribute('href'), 'st-lab.html');
      assert.equal(doc.scripts.length, 1);
      for (const suffix of [
        '',
        'index.html?via=menu%2Bhome#st-import=Ab_C-1',
      ]) {
        const url = new URL(root + suffix, 'https://zztetris.test');
        const targets = [];
        const location = {
          search: url.search,
          hash: url.hash,
          replace: (value) => targets.push(new URL(value, url).href),
        };
        vm.runInNewContext(doc.scripts[0].textContent, { location });
        assert.deepEqual(targets, [
          url.origin + root + 'st-lab.html' + url.search + url.hash,
        ]);
      }
    } finally {
      dom.window.close();
    }
  });
}

test('navigation/inventory: every shipped HTML screen has behavioral coverage', () => {
  assert.deepEqual(
    fs
      .readdirSync(path.join(__dirname, '..'))
      .filter((f) => f.endsWith('.html'))
      .sort(),
    ['index.html', ...pages, oldTower].sort(),
  );
});

test('navigation/TST Tower Lab: old bookmarks retain the site prefix, query and fragment', () => {
  const { JSDOM } = require('jsdom');
  const { runInNewContext } = require('node:vm');
  const html = fs.readFileSync(path.join(__dirname, '..', oldTower), 'utf8');
  const { window } = new JSDOM(html);
  try {
    const { document } = window;
    for (const selector of ['link[rel="canonical"]', 'a'])
      assert.equal(
        document.querySelector(selector).getAttribute('href'),
        'tst-tower-lab.html',
      );
    const script = document.querySelector('script').textContent;
    for (const suffix of ['', '?view=a%20b&x=2#piece%2F1']) {
      const location = new URL(
        'https://example.org/zztetris/' + oldTower + suffix,
      );
      const redirects = [];
      location.replace = (url) => redirects.push(new URL(url, location).href);
      runInNewContext(script, { location });
      assert.deepEqual(redirects, [
        'https://example.org/zztetris/tst-tower-lab.html' + suffix,
      ]);
    }
  } finally {
    window.close();
  }
});

for (const page of pages)
  test(`navigation/${page}: actual runtime menu, destinations, focus and settings activation`, () =>
    withPage(page, { storage: settings(), randomWords: [123] }, (g) => {
      const nav = g.element('nav[aria-label="Main navigation"]');
      assert.equal(nav.querySelector('.app-brand').textContent, 'Mino Lab');
      assert.match(nav.ownerDocument.title, /^Mino Lab/);
      const entries = [...nav.querySelectorAll('a, button')];
      assert.deepEqual(
        entries.map((el) => [el.textContent.trim(), el.getAttribute('href')]),
        expected,
      );
      assert.equal(
        g.window.document.querySelectorAll('nav[aria-label="Main navigation"]')
          .length,
        1,
      );
      assert.equal(
        nav.parentElement,
        g.window.document.body,
        'one top-level section on every page',
      );
      const about = g.element('nav a[href^="https:"]');
      assert.equal(about.target, '_blank');
      assert.ok(about.relList.contains('noopener'));
      const settingsButton = g.element('nav button');
      for (const el of entries) {
        assert.ok(!el.disabled && el.tabIndex >= 0);
        el.focus();
        assert.equal(g.window.document.activeElement, el);
      }
      for (const link of entries.filter((el) =>
        el.getAttribute('href')?.endsWith('.html'),
      )) {
        assert.ok(pages.includes(path.basename(new URL(link.href).pathname)));
        // Observe actual click/default navigation at the host boundary. jsdom does
        // not implement browsing; destination pages themselves boot in this matrix.
        let activation;
        const host = (event) => {
          activation = { href: link.href, prevented: event.defaultPrevented };
          event.preventDefault();
        };
        g.window.addEventListener('click', host, { once: true });
        link.click();
        assert.deepEqual(activation, {
          href: new URL(link.getAttribute('href'), g.window.location.href).href,
          prevented: false,
        });
      }
      const current = nav.querySelectorAll('[aria-current="page"]');
      assert.equal(current.length, 1);
      if (page === 'controls.html') assert.equal(current[0], settingsButton);
      else assert.equal(current[0].getAttribute('href'), page);
      const toggle = nav.ownerDocument.querySelector(
        '#st-toggle,#coach-toggle',
      );
      const visible = toggle?.getAttribute('aria-pressed');
      settingsButton.focus();
      const before = g.snapshot();
      for (const code of ['Space', 'ArrowLeft', 'KeyR', 'KeyA']) {
        settingsButton.dispatchEvent(
          new g.window.KeyboardEvent('keydown', { code, bubbles: true }),
        );
        g.advance(20);
        settingsButton.dispatchEvent(
          new g.window.KeyboardEvent('keyup', { code, bubbles: true }),
        );
      }
      assert.deepEqual(
        g.snapshot(),
        before,
        'focused navigation must not drop, move, restart or toggle the game',
      );
      assert.equal(toggle?.getAttribute('aria-pressed'), visible);
      let opened;
      g.window.open = (...args) => {
        opened = args;
        return { closed: false };
      };
      settingsButton.click();
      if (page === 'controls.html') {
        assert.equal(
          opened,
          undefined,
          'settings never opens another settings popup',
        );
        assert.equal(g.window.document.activeElement, g.element('#das'));
      } else
        assert.deepEqual(opened, [
          'controls.html',
          'popup',
          'width=1200,height=800',
        ]);
      assert.deepEqual(
        g.snapshot(),
        before,
        'navigation focus/settings leaves gameplay unchanged',
      );
    }));

test('navigation/controls: popup mode links retain native navigation, saved settings and Save & Close', async () => {
  let saved;
  await withPage('controls.html', { storage: settings() }, (g) => {
    g.window.opener = {
      closed: false,
      location: { assign: () => assert.fail('must not redirect opener') },
    };
    const originalClose = g.window.close;
    let closed = 0;
    g.window.close = () => closed++;
    try {
      g.input('#das', '185');
      g.click('#bag-boundaries');
      for (const link of g
        .element('nav')
        .querySelectorAll('a[href$=".html"]')) {
        let activation;
        g.window.addEventListener(
          'click',
          (event) => {
            activation = { href: link.href, prevented: event.defaultPrevented };
            event.preventDefault();
          },
          { once: true },
        );
        link.click();
        assert.deepEqual(activation, {
          href: new URL(link.getAttribute('href'), g.window.location.href).href,
          prevented: false,
        });
        assert.equal(closed, 0);
      }
      saved = g.storage();
      assert.equal(JSON.parse(saved.config)[11], '185');
      assert.equal(saved.bagBoundaries, 'true');
      const save = [...g.window.document.querySelectorAll('button')].find(
        (el) => el.textContent.trim() === 'Save & Close',
      );
      assert.ok(save);
      save.click();
      assert.equal(closed, 1);
    } finally {
      g.window.close = originalClose;
    }
  });
  await withPage('st-lab.html', { storage: saved }, (g) => {
    assert.equal(g.window.DAS, 185);
    assert.equal(g.window.TrainingSettings.bagBoundaries, true);
  });
});

test('navigation/controls: modified and middle clicks retain native behavior in popup', () =>
  withPage('controls.html', { storage: settings() }, (g) => {
    g.window.opener = {
      closed: false,
      location: { assign: () => assert.fail('must not redirect opener') },
    };
    const originalClose = g.window.close;
    let closed = 0;
    g.window.close = () => closed++;
    try {
      for (const init of [
        { ctrlKey: true },
        { metaKey: true },
        { shiftKey: true },
        { altKey: true },
        { button: 1 },
      ]) {
        const type = init.button === 1 ? 'auxclick' : 'click';
        let prevented;
        g.window.addEventListener(
          type,
          (event) => {
            prevented = event.defaultPrevented;
            event.preventDefault();
          },
          { once: true },
        );
        g.element('nav a[href="st-lab.html"]').dispatchEvent(
          new g.window.MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            ...init,
          }),
        );
        assert.equal(prevented, false);
        assert.equal(closed, 0);
      }
    } finally {
      g.window.close = originalClose;
    }
  }));

for (const { page } of ALL_PAGES)
  test(`navigation/${page}: releasing a held movement over the menu stops repeat`, () =>
    withPage(page, { storage: settings(), randomWords: [123] }, (g) => {
      const start = g.snapshot().active.x;
      g.key('keydown', 'ArrowRight');
      assert.equal(g.snapshot().active.x, start + 1);
      const entry = g.element('nav button');
      entry.focus();
      entry.dispatchEvent(
        new g.window.KeyboardEvent('keyup', {
          code: 'ArrowRight',
          bubbles: true,
        }),
      );
      g.advance(250);
      assert.equal(g.snapshot().active.x, start + 1);
    }));
