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
('use strict');
const test = require('node:test'),
  assert = require('node:assert/strict');
const { withPage } = require('./support/page.cjs'),
  R = require('../st-rules');
const clone = (x) => JSON.parse(JSON.stringify(x));
const badge = (g, id, status, observed) => {
  const el = g.element('#' + id);
  assert.equal(el.dataset.state, status);
  assert.equal(el.dataset.observed, String(observed));
  assert.equal(el.hidden, false);
  assert.equal(el.tabIndex, 0);
  assert.equal(el.getAttribute('role'), 'status');
  assert.equal(el.getAttribute('aria-live'), 'polite');
  assert.equal(el.getAttribute('aria-describedby'), id + '-detail');
  assert.equal(
    g.element('#' + id + '-piece').hidden,
    status === 'out-of-profile',
  );
  assert.equal(
    g.element('#' + id + '-symbol').textContent,
    status === 'unknown' ? '?' : status === 'out-of-profile' ? '≠' : '',
  );
  assert.equal(
    g.element('#' + id + '-name').textContent,
    {
      'st-hanging-s': 'Hanging S',
      'st-hanging-l': 'Hanging L',
      'st-extra-z': status === 'opening-pending' ? 'Z · …' : 'Extra Z',
    }[id],
  );
  assert.ok(
    g
      .element('#' + id + '-detail')
      .textContent.startsWith(el.getAttribute('aria-label')) ||
      g
        .element('#' + id + '-detail')
        .textContent.startsWith('Game ended; historical facts only.'),
  );
  if (id !== 'st-extra-z') {
    const count =
      g.window.stLab.resources[id === 'st-hanging-s' ? 'hangingS' : 'hangingL']
        .evidence.length;
    for (const text of [
      el.getAttribute('aria-label'),
      g.element('#' + id + '-detail').textContent,
    ])
      assert.match(text, new RegExp(`confirmed count: ${count}(?:\\D|$)`));
    assert.equal(observed, count > 0);
  }
};
function select(g, value) {
  g.element('#st-fixture').value = value;
  g.element('#st-fixture').dispatchEvent(new g.window.Event('change'));
}
function imported(g, state) {
  g.dropStJSON(JSON.stringify(state));
  assert.match(g.element('#st-import-status').textContent, /Snapshot imported/);
}
// Reproduce retained public test supply through the real controller's shuffle,
// not by injecting a resource sidecar or replacing its resolver.
function freshStream(g, stream) {
  const random = [];
  for (let k = 0; k < stream.length; k += 7) {
    const desired = stream.slice(k, k + 7);
    desired.push(...'IJLOSTZ'.split('').filter((p) => !desired.includes(p)));
    const a = 'IJLOSTZ'.split('');
    for (let i = 6; i > 0; i--) {
      const j = a.indexOf(desired[i]);
      assert.ok(j <= i);
      random.push((j + 0.25) / (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  }
  g.window.Math.random = () => (random.length ? random.shift() : 0.5);
  select(g, 'empty');
}
function play(g, n, until) {
  const f = require('./support/st-resource-trial-' + n + '.json');
  freshStream(g, [
    f.initial.active.type,
    ...f.initial.queue,
    ...f.steps.flatMap((s) => s.revealed),
  ]);
  const run = { f, index: 0, locks: 0 };
  advance(g, run, until);
  return run;
}
function advance(g, run, until) {
  for (; run.index < run.f.steps.length && run.locks < until; run.index++) {
    const s = run.f.steps[run.index];
    g.window.stLab.act(s.action);
    if (s.action === 'HD') run.locks++;
  }
}
const hidden = { storage: { stGuideVisible: 'false' } };
test('resource badges: unknown history retains dim outlined pieces beside separate accessible-detail markers', () =>
  withPage('st-lab.html', hidden, (g) => {
    const check = () => {
      for (const id of ['st-hanging-s', 'st-hanging-l', 'st-extra-z']) {
        badge(g, id, 'unknown', false);
        const piece = g.element('#' + id + '-piece'),
          symbol = g.element('#' + id + '-symbol');
        assert.equal(piece.closest('[hidden]'), null);
        assert.notEqual(g.window.getComputedStyle(piece).display, 'none');
        assert.ok(piece.querySelector('svg'));
        assert.equal(
          g.window.getComputedStyle(g.element('#' + id)).color,
          'rgb(170, 170, 170)',
        );
        assert.notEqual(symbol.parentElement, piece.parentElement);
        assert.equal(symbol.getAttribute('aria-hidden'), 'true');
        assert.notEqual(g.window.getComputedStyle(symbol).display, 'none');
        assert.match(g.element('#' + id + '-detail').textContent, /unknown/);
      }
    };
    check();
    imported(g, g.snapshot());
    check();
  }));
test('resource badges: initial, empty, and imported unknown are distinct from an observed negative', () =>
  withPage('st-lab.html', hidden, (g) => {
    badge(g, 'st-hanging-s', 'unknown', false);
    badge(g, 'st-extra-z', 'unknown', false);
    select(g, 'empty');
    badge(g, 'st-hanging-s', 'none-observed', false);
    badge(g, 'st-hanging-l', 'none-observed', false);
    assert.equal(g.element('#st-extra-z').dataset.state, 'opening-pending');
    assert.equal(g.element('#st-extra-z-name').textContent, 'Z · …');
    assert.equal(g.window.stLab.resources.extraZ.status, 'unknown');
    assert.match(
      g.element('#st-extra-z').getAttribute('aria-label'),
      /Opening allowance pending/,
    );
    assert.match(
      g.element('#st-hanging-l-detail').textContent,
      /normal Center SL awaiting its L is separate; no L repair strategy is implied/,
    );
    const run = play(g, 2, 23);
    assert.equal(run.locks, 23);
    badge(g, 'st-hanging-s', 'none-observed', false);
    badge(g, 'st-extra-z', 'available', false);
    assert.match(
      g.element('#st-hanging-s').getAttribute('aria-label'),
      /none currently observed/,
    );
    assert.match(
      g.element('#st-extra-z').getAttribute('aria-label'),
      /available in the current account/,
    );
    assert.ok(
      g.window.stLab.resources.center.pending.length,
      'ordinary SL debt is not itself Hanging S',
    );
    badge(g, 'st-hanging-l', 'none-observed', false);
    assert.match(
      g.element('#st-resource-summary').textContent,
      /Hanging L: none currently observed/,
    );
  }));
test('resource badges: actual Z use highlights, movement/HOLD does not spend, Undo restores pre-turn allocation', () =>
  withPage('st-lab.html', hidden, (g) => {
    const run = play(g, 1, 20),
      before = g.snapshot();
    badge(g, 'st-extra-z', 'available', false);
    advance(g, run, 21);
    badge(g, 'st-extra-z', 'used', true);
    assert.match(
      g.element('#st-extra-z').getAttribute('aria-label'),
      /spent in the current account/,
    );
    g.window.stLab.act('UNDO');
    assert.deepEqual(g.snapshot().board, before.board);
    badge(g, 'st-extra-z', 'available', false);
    for (const a of ['HOLD', 'HOLD', 'R', 'CW']) g.window.stLab.act(a);
    badge(g, 'st-extra-z', 'available', false);
  }));
test('resource badges: observed S highlights until actual Left accommodation; Undo restores it', () =>
  withPage('st-lab.html', hidden, (g) => {
    const run = play(g, 2, 16);
    badge(g, 'st-hanging-s', 'hanging', true);
    badge(g, 'st-extra-z', 'opening-pending', false);
    advance(g, run, 19);
    badge(g, 'st-hanging-s', 'none-observed', false);
    g.window.stLab.act('UNDO');
    badge(g, 'st-hanging-s', 'hanging', true);
  }));
test('resource badges: observed opener L surplus survives HOLD and clears only on actual allocation; Undo restores it', () =>
  withPage('st-lab.html', hidden, (g) => {
    play(g, 1, 0);
    assert.equal(g.snapshot().active.type, 'S');
    for (const action of ['L', 'L', 'L', 'HD']) g.window.stLab.act(action);
    badge(g, 'st-hanging-l', 'hanging', true);
    badge(g, 'st-extra-z', 'opening-pending', false);
    assert.equal(g.window.stLab.resources.hangingL.evidence[0].lId, 2);
    assert.match(
      g.element('#st-hanging-l-detail').textContent,
      /no L repair strategy is implied/,
    );
    for (const action of ['HOLD', 'HOLD']) g.window.stLab.act(action);
    badge(g, 'st-hanging-l', 'hanging', true);
    for (const action of ['L', 'L', 'L', 'HD']) g.window.stLab.act(action);
    badge(g, 'st-hanging-l', 'none-observed', false);
    g.window.stLab.act('UNDO');
    badge(g, 'st-hanging-l', 'hanging', true);
    imported(g, g.snapshot());
    badge(g, 'st-hanging-l', 'unknown', false);
  }));
test('resource badges: an identical imported board loses history; restarts and mode changes do not invent allowance', () =>
  withPage('st-lab.html', hidden, (g) => {
    play(g, 1, 24);
    badge(g, 'st-hanging-s', 'hanging', true);
    badge(g, 'st-extra-z', 'used', true);
    const s = g.snapshot();
    imported(g, {
      ...s,
      resources: {
        extraZ: { status: 'available' },
        hangingS: { status: 'hanging' },
      },
    });
    assert.deepEqual(g.snapshot().board, s.board);
    badge(g, 'st-hanging-s', 'unknown', false);
    badge(g, 'st-extra-z', 'unknown', false);
    play(g, 1, 24);
    g.click('#st-reset');
    badge(g, 'st-hanging-s', 'none-observed', false);
    badge(g, 'st-hanging-l', 'none-observed', false);
    badge(g, 'st-extra-z', 'opening-pending', false);
    play(g, 1, 24);
    g.tap('KeyR');
    badge(g, 'st-hanging-s', 'none-observed', false);
    badge(g, 'st-hanging-l', 'none-observed', false);
    badge(g, 'st-extra-z', 'opening-pending', false);
    play(g, 1, 24);
    select(g, 'marathon-rebuild');
    badge(g, 'st-hanging-s', 'unknown', false);
    badge(g, 'st-extra-z', 'unknown', false);
  }));
test('resource badges: outside-profile keeps confirmed hanging pieces active and retains its caveat in details', () =>
  withPage('st-lab.html', hidden, (g) => {
    play(g, 5, Infinity);
    assert.ok(g.window.stLab.resources.hangingS.evidence.length > 0);
    assert.equal(g.window.stLab.resources.hangingS.status, 'out-of-profile');
    badge(g, 'st-hanging-s', 'hanging', true);
    badge(g, 'st-extra-z', 'out-of-profile', false);
    assert.equal(g.window.stLab.resources.extraZ.status, 'unknown');
    assert.match(
      g.element('#st-hanging-s').getAttribute('aria-label'),
      /outside the reviewed source profile/,
    );
  }));
for (const type of ['S', 'L'])
  test(`resource badges: Hanging ${type} count 0, 1 and 2 follows actual allocations, HOLD, repayment and Undo`, () =>
    withPage('st-lab.html', hidden, (g) => {
      const partner = type === 'S' ? 'L' : 'S',
        key = 'hanging' + type,
        id = 'st-hanging-' + type.toLowerCase(),
        pieceId = type.toLowerCase() + 'Id';
      // Two legal seven-bags: retain the first S/L in HOLD and allocate both of
      // its partners on Left. The second surplus identity arrives in preview.
      // Literal fillers test accounting, not recommended strategy or eligibility.
      freshStream(g, [type, partner, ...'IJOTZ', partner, ...'IJOTZ', type]);
      const check = (ids, status) => {
        assert.deepEqual(
          clone(g.window.stLab.resources[key].evidence.map((e) => e[pieceId])),
          ids,
        );
        badge(g, id, status, ids.length > 0);
        if (ids.length) {
          const color = () =>
            g.window.getComputedStyle(g.element('#' + id)).color;
          assert.equal(color(), 'rgb(170, 170, 170)');
          g.click('#st-toggle');
          assert.equal(color(), 'rgb(221, 190, 255)');
          g.click('#st-toggle');
        }
      };
      check([], 'none-observed');
      g.window.stLab.act('HOLD');
      check([], 'none-observed');
      const witnesses = [
        ['L', 'L', 'L', 'HD'],
        ['CW', 'R', 'R', 'R', 'HD'],
        ['HD'],
        ['L', 'L', 'L', 'HD'],
        ['R', 'R', 'R', 'HD'],
        ['HD'],
        ['L', 'L', 'L', 'HD'],
      ];
      for (let i = 0; i < witnesses.length; i++) {
        for (const action of witnesses[i]) g.window.stLab.act(action);
        check(i === 6 ? [1, 14] : [1], 'hanging');
      }
      assert.equal(
        g.window.stLab.resources[key].status,
        'out-of-profile',
        'Display count must not alter planner/profile semantics',
      );
      assert.match(
        g.element('#' + id + '-detail').textContent,
        /outside the reviewed source profile/,
      );
      assert.equal(g.snapshot().hold, type);
      assert.ok(g.snapshot().queue.includes(type));
      g.window.stLab.act('UNDO');
      check([1], 'hanging');
      for (const action of witnesses[6]) g.window.stLab.act(action);
      check([1, 14], 'hanging');
      g.window.stLab.act('HOLD');
      check([1, 14], 'hanging');
      for (const action of ['L', 'L', 'L', 'HD']) g.window.stLab.act(action);
      check([14], 'hanging');
      g.window.stLab.act('UNDO');
      check([1, 14], 'hanging');
      imported(g, g.snapshot());
      check([], 'unknown');
      g.click('#st-reset');
      check([], 'unknown');
      select(g, 'empty');
      check([], 'none-observed');
    }));
test('resource badges: advice hidden, hypothetical worker allocations, stale/error results never replace actual history', () =>
  withPage('st-lab.html', hidden, (g) => {
    const all = [];
    g.window.Worker = class {
      constructor() {
        all.push(this);
      }
      postMessage(m) {
        this.m = clone(m);
      }
      terminate() {}
      respond() {
        this.onmessage({
          data: {
            type: 'result',
            id: this.m.id,
            revision: this.m.observation.revision,
            result: {
              status: 'no-supported-continuation-found',
              reason: 'No checked continuation.',
              evidence: {
                resourceObligations: { extraZ: 'available', hangingS: [] },
              },
            },
          },
        });
      }
    };
    play(g, 1, 24);
    const state = g.snapshot(),
      facts = clone(g.window.stLab.resources);
    g.click('#st-toggle');
    g.advance(40);
    const stale = all.at(-1);
    g.window.stLab.act('R');
    g.advance(40);
    stale.respond();
    all.at(-1).respond();
    badge(g, 'st-hanging-s', 'hanging', true);
    badge(g, 'st-extra-z', 'used', true);
    g.window.stLab.act('L');
    g.advance(40);
    expectedDiagnostic(g, /Worker failed/, () =>
      all.at(-1).onerror({ preventDefault() {} }),
    );
    g.click('#st-toggle');
    assert.equal(g.element('#st-status').hidden, true);
    badge(g, 'st-hanging-s', 'hanging', true);
    badge(g, 'st-extra-z', 'used', true);
    assert.deepEqual(g.snapshot().board, state.board);
    assert.equal(
      g.window.stLab.resources.extraZ.remaining,
      facts.extraZ.remaining,
    );
    assert.deepEqual(
      clone(g.window.stLab.resources.hangingL),
      facts.hangingL,
      'Hypothetical or stale worker results cannot replace actual L allocation facts',
    );
  }));
test('resource badges: keyboard focus exposes descriptions without gameplay, Escape dismisses until refocus', () =>
  withPage('st-lab.html', hidden, (g) => {
    for (const id of [
      'st-phase',
      'st-hanging-s',
      'st-hanging-l',
      'st-extra-z',
    ]) {
      const el = g.element('#' + id),
        before = g.snapshot();
      el.focus();
      const tap = (code) => {
        for (const type of ['keydown', 'keyup'])
          el.dispatchEvent(
            new g.window.KeyboardEvent(type, { code, bubbles: true }),
          );
      };
      assert.ok(
        g.element('#' + el.getAttribute('aria-describedby')).textContent,
      );
      for (const key of ['ArrowRight', 'Space', 'ShiftLeft', 'KeyA']) tap(key);
      assert.deepEqual(g.snapshot(), before);
      assert.equal(g.window.TrainingSettings.guideVisible, false);
      tap('Escape');
      assert.equal(el.dataset.detailDismissed, 'true');
      el.blur();
      el.focus();
      assert.equal(el.dataset.detailDismissed, undefined);
    }
  }));
test('resource badges: top-out is explicitly historical even with advice hidden; Undo removes terminal qualifier', () =>
  withPage('st-lab.html', hidden, (g) => {
    const board = R.emptyBoard();
    board[20] = 'XXXXXXXXX.';
    imported(g, R.createState({ board, active: 'O', queue: [] }));
    g.window.stLab.act('HD');
    assert.equal(g.element('#st-resource-terminal').hidden, false);
    for (const id of ['st-hanging-s', 'st-hanging-l', 'st-extra-z'])
      assert.match(
        g.element('#' + id + '-detail').textContent,
        /Game ended; historical facts only/,
      );
    g.window.stLab.act('UNDO');
    assert.equal(g.element('#st-resource-terminal').hidden, true);
    for (const id of ['st-hanging-s', 'st-hanging-l', 'st-extra-z'])
      assert.doesNotMatch(
        g.element('#' + id + '-detail').textContent,
        /Game ended/,
      );
  }));

function importPendingZ(g, { mandatory = false, spent = 'none' } = {}) {
  const f = clone(require('./fixtures/opening-pending-extra-z.json')),
    Context = require('../st-obligation-context'),
    Session = require('../st-session');
  f.obligationContext.state.account.mandatoryZ = mandatory;
  f.obligationContext.state.account.z.uncredited = spent;
  const current = Context.importState(f.obligationContext, {
    position: f.position,
  });
  g.dropStJSON(
    JSON.stringify(
      Session.create(f.position, {
        obligationContext: current,
        openingPhase: true,
      }),
    ),
  );
  assert.equal(g.element('#st-extra-z').dataset.state, 'opening-pending');
  return f;
}
test('resource badges: known opening optional Z spending is compact without changing eligibility; settlement and Undo update it', () =>
  withPage('st-lab.html', hidden, (g) => {
    const f = importPendingZ(g);
    assert.equal(g.element('#st-extra-z-name').textContent, 'Z · …');
    assert.equal(g.element('#st-extra-z-symbol').textContent, '');
    assert.equal(g.element('#st-extra-z').dataset.observed, 'false');
    assert.equal(g.window.stLab.resources.extraZ.status, 'unknown');
    g.window.stLab.act('HOLD');
    g.window.stLab.act('HOLD');
    assert.equal(g.element('#st-extra-z-name').textContent, 'Z · …');
    for (const a of f.witnesses[0]) g.window.stLab.act(a);
    assert.equal(g.element('#st-extra-z-name').textContent, 'Z · −1');
    assert.match(
      g.element('#st-extra-z-detail').textContent,
      /1 confirmed optional early Z spend/,
    );
    assert.equal(g.window.stLab.resources.extraZ.remaining, null);
    assert.equal(
      g.window.stLab.obligationContext.state.account.z.uncredited,
      1,
    );
    g.window.stLab.act('UNDO');
    assert.equal(g.element('#st-extra-z-name').textContent, 'Z · …');
    for (const w of f.witnesses) for (const a of w) g.window.stLab.act(a);
    badge(g, 'st-extra-z', 'used', true);
    assert.equal(g.window.stLab.resources.extraZ.remaining, 0);
  }));
test('resource badges: required opening Z is not optional spending; exact multiple debits and outside-profile stay truthful', () =>
  withPage('st-lab.html', hidden, (g) => {
    const required = importPendingZ(g, { mandatory: true });
    for (const a of required.witnesses[0]) g.window.stLab.act(a);
    assert.equal(g.element('#st-extra-z-name').textContent, 'Z · …');
    assert.equal(
      g.window.stLab.obligationContext.state.account.z.uncredited,
      'none',
    );
    const multiple = importPendingZ(g, { spent: 2 });
    assert.equal(g.element('#st-extra-z-name').textContent, 'Z · −2');
    for (const a of multiple.witnesses[0]) g.window.stLab.act(a);
    assert.equal(g.element('#st-extra-z-name').textContent, 'Z · −3');
    for (const w of multiple.witnesses.slice(1))
      for (const a of w) g.window.stLab.act(a);
    badge(g, 'st-extra-z', 'out-of-profile', false);
    imported(g, g.snapshot());
    badge(g, 'st-extra-z', 'unknown', false);
  }));
test('resource badges: opening Z tooltip focus, tap activation, Escape and outside pointer dismissal preserve accounting', () =>
  withPage('st-lab.html', hidden, (g) => {
    select(g, 'empty');
    const z = g.element('#st-extra-z'),
      before = JSON.stringify(g.window.stLab.obligationContext);
    z.focus();
    assert.equal(g.window.document.activeElement, z);
    assert.equal(z.dataset.detailDismissed, undefined);
    z.dispatchEvent(
      new g.window.KeyboardEvent('keydown', { code: 'Escape', bubbles: true }),
    );
    assert.equal(z.dataset.detailDismissed, 'true');
    g.click('#st-extra-z');
    assert.equal(z.dataset.detailDismissed, undefined);
    assert.equal(g.window.document.activeElement, z);
    g.window.document.body.dispatchEvent(
      new g.window.Event('pointerdown', { bubbles: true }),
    );
    assert.notEqual(g.window.document.activeElement, z);
    assert.equal(JSON.stringify(g.window.stLab.obligationContext), before);
    assert.match(
      g.element('#st-resource-summary').textContent,
      /Opening allowance pending/,
    );
  }));
test('resource badges: opening Z at 34 locks is one pending spend after two doubles, settled by a Left S control', () =>
  withPage('st-lab.html', hidden, (g) => {
    // ZZ-136. Retained inputs and whole observed bags from an empty start.
    // The export omits discarded inputs. Exercise Undo at the same boundary
    // by reversing the first optional spend, then replay the recorded turn.
    freshStream(g, [...'TJZSLOIJOLISZTZOSILTJOZLJISTZLJOITSLTZSOJI']);
    const turns = [
      'HOLD CW CW L',
      'HOLD CW L L L L R',
      'R',
      'CW CW R',
      'R R R R ' + 'SD '.repeat(20) + 'L L L',
      'CW L L L L L ' + 'SD '.repeat(19) + 'CW',
      'HOLD CW R R R R',
      'HOLD CW HOLD',
      'HOLD CW CW R',
      'CW L L L L L',
      'R',
      'HOLD CW CW R',
      'CCW L',
      'L L L',
      'L L',
      'R',
      'CW L L L L L',
      'CW CW L R R L L L L R',
      'CW R R R R L ' + 'SD '.repeat(18) + 'CW',
      'L L',
      'HOLD CW R R R R',
      'HOLD L L',
      'CW CW R',
      'CCW L L L',
      'CW L L L L L',
      'R',
      'CW R R R R L ' + 'SD '.repeat(17) + 'CW',
      'CW R R R R',
      'CCW L CW R R CW CW',
      'HOLD CW R',
      'HOLD CW',
      'HOLD L L',
      'L HOLD CW L L',
    ];
    const lab = g.window.stLab,
      account = () => lab.obligationContext.state.account,
      name = () => g.element('#st-extra-z-name').textContent,
      play = (actions) => {
        for (const a of actions.split(' ')) lab.act(a);
      };
    for (const [i, actions] of turns.entries()) {
      const n = i + 1;
      play(actions);
      if (n === 30) {
        assert.equal(lab.snapshot().active.type, 'Z');
        assert.equal(lab.snapshot().hold, 'J');
        assert.equal(name(), 'Z · …');
      }
      lab.act('HD');
      assert.equal(account().z.remaining, null);
      assert.equal(account().z.uncredited, n < 30 ? 'none' : 1);
      if (n === 14) assert.equal(account().profile.before.z, 1);
      if (n === 19 || n === 27) {
        assert.equal(account().firstTsd, true);
        assert.equal(account().allocationVerified, true);
        assert.equal(account().mandatoryZ, false);
        assert.equal(account().opening.kind, 'quality');
        assert.equal(
          g.element('#st-lines-value').textContent,
          n === 19 ? '2' : '4',
        );
      }
      if (n === 30) {
        lab.act('UNDO');
        assert.equal(lab.snapshot().hold, 'Z');
        assert.equal(account().z.uncredited, 'none');
        assert.equal(name(), 'Z · …');
        play(actions + ' HD');
      }
    }
    const at34 = () => {
      assert.equal(g.element('#st-pieces-value').textContent, '34');
      assert.equal(g.element('#st-lines-value').textContent, '4');
    };
    const pending = () => {
      assert.equal(account().opening.kind, 'quality');
      assert.equal(account().opening.imbalance, 0);
      assert.equal(lab.resources.hangingS.status, 'hanging');
      assert.equal(lab.resources.hangingL.status, 'none-observed');
      assert.equal(account().z.uncredited, 1);
      assert.equal(lab.resources.extraZ.remaining, null);
      assert.equal(name(), 'Z · −1');
    };
    play('R HD CW CW R');
    at34();
    pending();
    const saved = lab.exportSession();
    assert.equal(saved.replay.steps.length, 254);
    assert.equal(saved.replay.steps[231].boundary, 'undo');

    // Same S, Hold, preview and four lines. On the Left the S balances
    // actual S/L use without opening a new Center target. One minus one.
    lab.act('UNDO');
    play('L L L HD');
    at34();
    assert.equal(lab.resources.hangingS.status, 'none-observed');
    assert.equal(lab.resources.extraZ.status, 'used');
    assert.equal(lab.resources.extraZ.remaining, 0);
    assert.equal(account().z.uncredited, 'none');

    g.dropStJSON(JSON.stringify(saved));
    assert.match(
      g.element('#st-import-status').textContent,
      /Session imported/,
    );
    pending();
    g.click('#st-reset');
    pending();
  }));
