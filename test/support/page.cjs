const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole, requestInterceptor } = require('jsdom');
const FakeTimers = require('@sinonjs/fake-timers');
const { ALL_PAGES, ENGINE, SEED } = require('./pages.cjs');

const ROOT = path.resolve(__dirname, '../..');
const { generate } = require('../../scripts/st-asset-hash.cjs');
const assetQueries = new Map(
  ['st', 'lst'].map((lab) => {
    const { page, version } = generate(undefined, lab);
    return [page, '?v=' + version];
  }),
);
const ORIGIN = 'https://zztetris.test/';
const JQUERY =
  'https://ajax.googleapis.com/ajax/libs/jquery/3.6.0/jquery.min.js';
// Keep the original engine lifecycle, listeners and seeded natural replay
// exercised without publishing a game screen or copying the old editor.
const engineHTML = `<!doctype html>
  <script src="${JQUERY}"></script>
  <script src="rotationSystem.js"></script>
  <script src="training-settings.js"></script>
  <script src="utils.js"></script>
  <script src="tetris-fumen.js"></script>
  <script defer src="base.js"></script>
  <script defer src="zztetris.js"></script>
  <body>
    <canvas id="h" width="90" height="60"></canvas>
    <canvas id="b"></canvas>
    <canvas id="n" width="90" height="360"></canvas>
    <div id="notif"></div>
    <input id="grav" type="checkbox" checked>
    <div id="tcc">${['un', 're', 'hd', 'h', 'dr', 'cc', 'c', 'd', 'r', 'l']
      .map((key) => `<button id="tc-${key}"></button>`)
      .join('')}</div>
  </body>`;
const files = [
  ...new Set([
    'rotationSystem.js',
    'base.js',
    'utils.js',
    'tetris-fumen.js',
    'zztetris.js',
    ...ALL_PAGES.flatMap(({ engine, mode }) => [engine, mode]),
    'st-sl-obligations.js',
    'st-opening-obligations.js',
    'st-left-obligations.js',
    'st-left-plan.js',
    'st-obligation-state.js',
    'st-obligation-context.js',
    'st-obligation-inverse.js',
    'st-obligation-projection.js',
    'st-obligation-assessment.js',
    'st-obligation-route.js',
    'st-obligation-resources.js',
    'st-opening-eligibility.js',
    'st-plan-continuity.js',
    'st-resource-provider.js',
    'st-obligation-tracking.js',
    'st-diagnostics.js',
    'st-diagnostics-ui.js',
    'st-session.js',
    'st-practice.js',
    'st-coach-config.js',
    'st-reset-policy.js',
    'st-reset-coach.js',
    'st-public-inventory.js',
    'st-center-obligations.js',
    'st-handoff-continuity.js',
    'st-obligation-admission.js',
    'st-resource-search.js',
    'st-binding.js',
    'lab-player.js',
    'infinite-tst-random.js',
    'infinite-tst-simulation.js',
    'lst-coach.js',
    'lst-practice.js',
    'pc-coach.js',
    'pc-practice.js',
    'six-three-coach.js',
    'six-three-simulation.js',
    'st-bag.js',
    'st-mirror.js',
    'st-fixtures.js',
    'st-access.js',
    'st-pattern-history.js',
    'st-left-foundation.js',
    'st-left-contours.js',
    'st-left-dependencies.js',
    'st-left-routes.js',
    'st-left-context.js',
    'st-midgame-coaches.js',
    'st-planner.js',
    'st-paired-repair.js',
    'st-opening-patterns.js',
    'st-opening-continuations.js',
    'st-opening-sources.js',
    'st-source-scoring.js',
    'st-opening.js',
    'st-structure.js',
    'training-settings.js',
    'styles/st-lab.css',
    'styles/six-three.css',
    'styles/infinite-tst.css',
    'styles/lst-lab.css',
    'navigation.js',
    'styles/navigation.css',
  ]),
];
const resources = new Map(
  files.map((file) => [new URL(file, ORIGIN).href, path.join(ROOT, file)]),
);
resources.set(JQUERY, require.resolve('jquery/dist/jquery.js'));
const spriteFiles = ['grid', 'z', 'l', 'o', 's', 'i', 'j', 't', 'm'].map(
  (name) => `assets/pieceSprite/${name}.png`,
);
const audioFiles = [
  'Move',
  'Rotate',
  'Hold',
  'HardDrop',
  'ClearTetra',
  'PerfectClear',
].map((name) => `assets/sfx/${name}.wav`);

// Only host effects are substituted. In particular render/checkShift/game stay real.
async function boot(
  page,
  {
    storage = {},
    seed = SEED,
    randomWords,
    autoLoadImages = true,
    startupAssetFaults = {},
    expectStartupFailure = false,
  } = {},
) {
  assert.ok(
    page === ENGINE ||
      page === 'controls.html' ||
      ALL_PAGES.some((p) => p.page === page),
    `Unknown page: ${page}`,
  );
  const errors = [],
    requests = [],
    trace = [],
    images = [],
    sounds = [],
    downloads = [];
  const previewDraws = { n: [], h: [] }; // actual canvas calls, not pixel emulation
  let dom,
    clock,
    window,
    loadTimer,
    navigationExpected = false,
    navigationCount = 0,
    disposed = false;
  let randomState = seed >>> 0,
    randomCalls = 0;
  const fail = (message) => {
    const error = new Error(message);
    errors.push(error);
    throw error;
  };
  const console = new VirtualConsole();
  console.on('jsdomError', (error) => {
    // location.reload is unforgeable in jsdom. Accept exactly this expected host
    // diagnostic during the real Reset onclick; assert it occurred, then re-boot.
    if (
      navigationExpected &&
      error.type === 'not-implemented' &&
      /navigation/i.test(error.message)
    ) {
      navigationCount++;
    } else errors.push(error);
  });
  console.on('error', (...args) => errors.push(new Error(args.join(' '))));
  const clean = () => {
    if (disposed) return;
    disposed = true;
    clearTimeout(loadTimer);
    try {
      clock?.reset();
      clock?.uninstall();
    } finally {
      window?.close();
    }
  };
  const healthy = () => {
    if (errors.length)
      throw new AggregateError(
        errors,
        `Host errors on ${page}: ${errors.map((e) => e.message).join('; ')}`,
      );
  };
  try {
    const html =
      page === ENGINE
        ? engineHTML
        : fs.readFileSync(path.join(ROOT, page), 'utf8');
    dom = new JSDOM(html, {
      url: new URL(page, ORIGIN).href,
      runScripts: 'dangerously', // trusted repository HTML only; enables actual inline handlers
      pretendToBeVisual: true,
      virtualConsole: console,
      resources: {
        interceptors: [
          requestInterceptor((request) => {
            requests.push(request.url);
            const resourceURL = new URL(request.url);
            // Permit only the shipped release token on already allowlisted local assets.
            const releaseQuery = assetQueries.get(page);
            const retry =
              page === 'st-lab.html' &&
              resourceURL.search === releaseQuery + '&st-retry=1';
            if (
              resourceURL.origin === new URL(ORIGIN).origin &&
              (resourceURL.search === releaseQuery || retry)
            )
              resourceURL.search = '';
            const file = resources.get(resourceURL.href);
            if (!file) {
              errors.push(new Error(`Denied resource: ${request.url}`));
              return new Response('Denied', { status: 403 }); // never fall through to network
            }
            const fault = startupAssetFaults[resourceURL.pathname.slice(1)];
            const empty = fault === 'always' || (fault === 'once' && !retry);
            return new Response(empty ? '' : fs.readFileSync(file), {
              headers: {
                'content-type': file.endsWith('.css')
                  ? 'text/css'
                  : 'application/javascript',
              },
            });
          }),
        ],
      },
      beforeParse(w) {
        window = w;
        w.TextDecoder = TextDecoder;
        // Browser download host seam: keep real product Blob/anchor code and
        // capture bytes/name, without claiming a disk save or browser rendering.
        const blobText = new WeakMap(),
          objectURLs = new Map(),
          NativeBlob = w.Blob;
        w.Blob = class extends NativeBlob {
          constructor(parts, options) {
            super(parts, options);
            if (!parts.every((p) => typeof p === 'string'))
              fail('Unsupported download Blob parts');
            blobText.set(this, parts.join(''));
          }
        };
        let nextURL = 0;
        w.URL.createObjectURL = (blob) => {
          const url = `blob:${ORIGIN}${++nextURL}`;
          objectURLs.set(url, blob);
          return url;
        };
        w.URL.revokeObjectURL = (url) => objectURLs.delete(url);
        const anchorClick = w.HTMLAnchorElement.prototype.click;
        w.HTMLAnchorElement.prototype.click = function () {
          if (this.hasAttribute('download') && objectURLs.has(this.href)) {
            const blob = objectURLs.get(this.href);
            downloads.push({
              filename: this.download,
              text: blobText.get(blob),
              type: blob.type,
              url: this.href,
            });
            return;
          }
          return anchorClick.call(this);
        };

        clock = FakeTimers.withGlobal(w).install({
          now: 0,
          loopLimit: 2000,
          toFake: [
            'Date',
            'performance',
            'setTimeout',
            'clearTimeout',
            'setInterval',
            'clearInterval',
            'requestAnimationFrame',
            'cancelAnimationFrame',
          ],
        });
        for (const [key, value] of Object.entries(storage))
          w.localStorage.setItem(key, value);
        // A new seven-bag session draws one unsigned word from Web Crypto.
        // Provide a finite sequence before the real page scripts start.
        if (randomWords) {
          const draws = randomWords.values();
          w.crypto.getRandomValues = (buffer) => {
            assert.ok(buffer instanceof w.Uint32Array);
            assert.equal(buffer.length, 1);
            const draw = draws.next();
            assert.ok(!draw.done, 'Unexpected extra random draw');
            buffer[0] = draw.value;
            return buffer;
          };
        }
        w.Math.random = () => {
          if (++randomCalls > 10000) return fail('Random-call budget exceeded');
          randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
          return randomState / 2 ** 32;
        };
        w.addEventListener('error', (event) =>
          errors.push(event.error || new Error(event.message)),
        );
        w.addEventListener('unhandledrejection', (event) =>
          errors.push(event.reason),
        );
        // Synchronous XHR bypasses jsdom interceptors; forbid ALL explicit network clients.
        w.XMLHttpRequest = class {
          open() {
            fail('XMLHttpRequest forbidden');
          }
          send() {
            fail('XMLHttpRequest forbidden');
          }
        };
        w.WebSocket = class {
          constructor() {
            fail('WebSocket forbidden');
          }
        };
        w.fetch = () => fail('fetch forbidden');
        w.navigator.sendBeacon = () => fail('sendBeacon forbidden');
        w.alert = (text) => trace.push({ alert: String(text) }); // existing first-run 3w/cancelling notice
        w.prompt = () => fail('Unexpected prompt');
        w.open = () => fail('Unexpected popup');
        Object.defineProperty(w.navigator, 'clipboard', {
          value: {
            readText: () => fail('Unexpected clipboard read'),
            writeText: () => fail('Unexpected clipboard write'),
          },
        });
        const asset = (value, allowlist) => {
          const url = new URL(value, w.location.href);
          const name = url.pathname.slice(1);
          if (
            url.origin !== new URL(ORIGIN).origin ||
            !allowlist.includes(name)
          )
            fail(`Denied asset: ${url.href}`);
          fs.accessSync(path.join(ROOT, name));
          return url.href;
        };
        w.Image = class {
          constructor() {
            this.complete = false;
            images.push(this);
          }
          set src(value) {
            this.url = asset(value, spriteFiles);
          }
          get src() {
            return this.url;
          }
        };
        w.Audio = class {
          constructor(src) {
            this.src = asset(src, audioFiles);
            this.volume = 1;
            this.currentTime = 0;
          }
          play() {
            sounds.push({ src: this.src, volume: this.volume });
            return Promise.resolve();
          }
        };
        w.HTMLCanvasElement.prototype.getContext = function (type) {
          if (type !== '2d') fail(`Unsupported canvas context: ${type}`);
          const draws = previewDraws[this.id];
          let path = [];
          return new Proxy(
            {
              fillStyle: '',
              strokeStyle: '',
              lineWidth: 1,
              fillRect() {},
              strokeRect() {},
              clearRect() {
                if (draws) draws.length = 0;
              },
              beginPath() {
                path = [];
              },
              moveTo(x, y) {
                path.push([x, y]);
              },
              lineTo(x, y) {
                path.push([x, y]);
              },
              stroke() {
                if (draws)
                  draws.push({
                    path: [...path],
                    width: this.lineWidth,
                    color: this.strokeStyle,
                  });
              },
              createPattern() {
                return 'test-pattern';
              },
              drawImage(image, x, y) {
                if (!(image instanceof w.Image) || !image.complete)
                  fail('Drawing an unloaded image');
                if (draws)
                  draws.push({
                    piece: new URL(image.src).pathname
                      .match(/\/([a-z])\.png$/)?.[1]
                      ?.toUpperCase(),
                    x,
                    y,
                  });
              },
            },
            {
              get(target, name) {
                if (!(name in target))
                  fail(`Unsupported canvas method: ${String(name)}`);
                return target[name];
              },
              set(target, name, value) {
                if (!(name in target))
                  fail(`Unsupported canvas property: ${String(name)}`);
                target[name] = value;
                return true;
              },
            },
          );
        };
      },
    });
    await new Promise((resolve, reject) => {
      loadTimer = setTimeout(
        () => reject(new Error(`Page load timeout: ${page}`)),
        3000,
      );
      if (page !== 'st-lab.html')
        window.addEventListener('load', resolve, { once: true });
      else if (window.document.documentElement.dataset.stStartup === 'finished')
        resolve();
      else window.addEventListener('st-lab-startup', resolve, { once: true });
    });
    clearTimeout(loadTimer);
    if (!expectStartupFailure) healthy();
    if (autoLoadImages && !expectStartupFailure) {
      for (const image of images) {
        image.complete = true;
        image.onload?.();
      }
      clock.tick(250); // actual sprite onload -> timeout -> game() -> callback()
      healthy();
    }
    const element = (selector) => {
      const result = window.document.querySelector(selector);
      assert.ok(result, `Missing element ${selector} in ${page}`);
      return result;
    };
    const driver = {
      page,
      window,
      clock,
      requests,
      sounds,
      trace,
      images,
      downloads,
      element,
      preview() {
        return JSON.parse(JSON.stringify(previewDraws));
      },
      healthy,
      storage() {
        return Object.fromEntries(
          Object.keys(window.localStorage)
            .sort()
            .map((k) => [k, window.localStorage.getItem(k)]),
        );
      },
      advance(ms) {
        assert.ok(
          Number.isInteger(ms) && ms >= 0 && ms <= 5000,
          'Bounded virtual time required',
        );
        trace.push({ advance: ms });
        clock.tick(ms);
        healthy();
      },
      key(type, code, repeat = false) {
        trace.push({ type, code, repeat });
        window.document.dispatchEvent(
          new window.KeyboardEvent(type, { code, repeat, bubbles: true }),
        );
        healthy();
      },
      tap(code) {
        this.key('keydown', code);
        this.key('keyup', code);
      },
      click(selector) {
        trace.push({ click: selector });
        element(selector).click();
        healthy();
      },
      input(selector, value) {
        trace.push({ input: selector, value });
        const el = element(selector);
        el.value = value;
        el.dispatchEvent(new window.Event('input', { bubbles: true }));
        healthy();
      },
      // A synthetic transfer with the URI/file payload a browser gives the
      // actual drop listener. No test-only import API or network is used.
      dropStTransfer(transfer) {
        const event = new window.Event('drop', {
          bubbles: true,
          cancelable: true,
        });
        Object.defineProperty(event, 'dataTransfer', {
          value: { files: [], getData: () => '', ...transfer },
        });
        element('#st-import-drop').dispatchEvent(event);
        healthy();
        return event;
      },
      dropStLink(href) {
        element('#st-import-options').open = true;
        return this.dropStTransfer({
          getData: (type) => (type === 'text/uri-list' ? href : ''),
        });
      },
      dropStJSON(text) {
        return this.dropStLink(
          'https://kbaribeau.github.io/zztetris/st-lab.html#st-import=' +
            Buffer.from(text, 'utf8').toString('base64url'),
        );
      },
      resetControls() {
        const reset = [...window.document.querySelectorAll('a, button')].find(
          (a) => a.textContent.trim() === 'Reset to Defaults',
        );
        assert.ok(reset);
        const before = navigationCount;
        navigationExpected = true;
        try {
          reset.click();
          healthy();
          assert.equal(navigationCount, before + 1);
        } finally {
          navigationExpected = false;
        }
      },
      snapshot() {
        // A semantic projection of rendered/persisted game state, not a second engine.
        const lab =
          window.stLab ||
          window.SixThree ||
          window.InfiniteTst ||
          window.LstLab ||
          window.PCLab;
        if (lab) {
          const snapshot = lab.snapshot();
          return JSON.parse(
            JSON.stringify(
              window.InfiniteTst || window.LstLab || window.PCLab
                ? snapshot.state
                : snapshot,
            ),
          );
        }
        return JSON.parse(
          JSON.stringify({
            heap: window.board?.map((row) =>
              row.map((c) => (c.t === 1 ? c.c : '.')).join(''),
            ),
            piece: window.piece,
            queue: window.queue,
            hold: window.holdP,
            x: window.xPOS,
            y: window.yPOS,
            rotation: window.rot,
            ghost: [window.xGHO, window.yGHO],
            history: window.histPos,
          }),
        );
      },
      dispose({ checkErrors = true } = {}) {
        try {
          if (checkErrors) healthy();
        } finally {
          clean();
        }
      },
    };
    return driver;
  } catch (error) {
    clean();
    throw error;
  }
}

async function withPage(page, options, check) {
  const game = await boot(page, options);
  let failed = false;
  try {
    await check(game);
    game.healthy();
  } catch (error) {
    failed = true;
    error.message += `\npage=${page} seed=${options?.seed ?? SEED}\ntrace=${JSON.stringify(game.trace)}\nstate=${JSON.stringify(game.snapshot())}`;
    throw error;
  } finally {
    game.dispose({ checkErrors: !failed });
  }
}
module.exports = { boot, withPage, JQUERY };
