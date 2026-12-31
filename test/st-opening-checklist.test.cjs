const test = require('node:test'),
  assert = require('node:assert/strict');
const O = require('../st-opening-obligations.js');
const { withPage } = require('./support/page.cjs');
const clone = (x) => JSON.parse(JSON.stringify(x));
test('opening checklist uses observed thresholds, verified retired allocation and no predicted placements', () => {
  const s = O.start({ known: true }),
    before = clone(s);
  assert.deepEqual(
    O.checklist(s).map((x) => x.complete),
    [false, false, false, false],
  );
  assert.deepEqual(s, before);
  s.profile.before.t = 1;
  s.profile.before.z = 1;
  s.profile.capEstablished = true;
  assert.equal(O.checklist(s)[0].progress, '1/2');
  assert.deepEqual(
    O.checklist(s).map((x) => x.complete),
    [false, true, true, false],
  );
  s.profile.before.t = 2;
  assert.equal(O.checklist(s)[0].complete, true);
  s.profile.before = null;
  s.firstTsd = true;
  s.allocationVerified = true;
  s.mandatoryZ = true;
  assert.deepEqual(
    O.checklist(s).map((x) => x.complete),
    [true, false, true, true],
  );
  s.mandatoryZ = false;
  assert.ok(O.checklist(s).every((x) => x.complete));
});
test('opening checklist does not invent allocation from unknown or retired unsupported history', () => {
  const s = O.start({ known: false });
  s.firstTsd = true;
  assert.deepEqual(
    O.checklist(s).map((x) => x.complete),
    [false, false, false, true],
  );
  assert.equal(O.checklist(s)[0].progress, 'not confirmed');
  assert.ok(O.checklist(null).every((x) => !x.complete));
  s.profile.before = 'overused';
  assert.equal(O.checklist(s)[0].complete, false);
});
function startStream(g, stream) {
  const random = [];
  for (let k = 0; k < stream.length; k += 7) {
    const desired = stream.slice(k, k + 7);
    desired.push(...[...'IJLOSTZ'].filter((p) => !desired.includes(p)));
    const bag = [...'IJLOSTZ'];
    for (let i = 6; i > 0; i--) {
      const j = bag.indexOf(desired[i]);
      assert.ok(j <= i);
      random.push((j + 0.25) / (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  g.window.Math.random = () => (random.length ? random.shift() : 0.5);
  g.element('#st-fixture').value = 'empty';
  g.element('#st-fixture').dispatchEvent(new g.window.Event('change'));
}
test('opening tile checklist follows actual locks, Undo, fresh restart and session import', () =>
  withPage('st-lab.html', { storage: { stGuideVisible: 'false' } }, (g) => {
    const source = require('./support/st-resource-trial-1.json');
    startStream(g, [
      source.initial.active.type,
      ...source.initial.queue,
      ...source.steps.flatMap((s) => s.revealed),
    ]);
    const detail = () => g.element('#st-phase-detail').textContent,
      initial = detail();
    assert.equal(initial.split('\n').length, 4);
    assert.equal((initial.match(/❌/g) || []).length, 4);
    let last,
      locks = 0;
    for (const step of source.steps) {
      if (locks === 24) break;
      if (step.action === 'HD') last = detail();
      g.window.stLab.act(step.action);
      if (step.action === 'HD') {
        locks++;
        const rows = O.checklist(
          g.window.stLab.exportSession().coaching.obligationContext.state
            .account,
        );
        assert.equal(
          detail(),
          rows
            .map(
              (x) =>
                `${x.complete ? '✅' : '❌'} ${x.label}${x.progress ? ' (' + x.progress + ')' : ''}`,
            )
            .join('\n'),
        );
      }
    }
    const session = g.window.stLab.exportSession(),
      completed = detail();
    assert.match(completed, /✅ First T-spin double/);
    g.window.stLab.act('UNDO');
    assert.equal(detail(), last);
    g.dropStJSON(JSON.stringify(session));
    assert.equal(detail(), completed);
    g.click('#st-reset');
    assert.equal(detail(), completed);
    g.element('#st-fixture').value = 'empty';
    g.element('#st-fixture').dispatchEvent(new g.window.Event('change'));
    assert.equal(detail(), initial);
    assert.equal(
      g.element('#st-phase').getAttribute('aria-describedby'),
      'st-phase-detail',
    );
  }));

test('ZZ-164: clearing the original cap first preserves two independent payments on the page, Undo and session import', () =>
  withPage('st-lab.html', { storage: { stGuideVisible: 'false' } }, (g) => {
    const { tape, locks } = require('./fixtures/st-early-double.json');
    const lab = g.window.stLab,
      detail = () => g.element('#st-phase-detail').textContent,
      checks = () =>
        detail()
          .split('\n')
          .map((s) => s.startsWith('✅')),
      checkpoint = () => clone(lab.exportSession());
    startStream(g, [...tape]);
    let at17;
    for (const [i, row] of locks.entries()) {
      const d = i + 1;
      for (const action of row.split(' ')) lab.act(action);
      if (![4, 8, 10, 17, 18, 20, 21, 25, 33].includes(d)) continue;
      const saved = checkpoint(),
        data = saved.coaching.obligationContext.state;
      assert.deepEqual(
        checks(),
        [d >= 18, d >= 8, true, d >= 10],
        'Opening at lock ' + d,
      );
      assert.ok(
        detail().includes('(' + (d < 17 ? 0 : d === 17 ? 1 : 2) + '/2)'),
      );
      assert.equal(data.account.profile.departure, false);
      assert.equal(data.account.profile.violation, false);
      assert.equal(data.account.allocationVerified, d >= 18);
      assert.equal(data.account.thirdTWindow, false);
      assert.equal(data.account.reset.status, 'inactive');
      assert.equal(data.sl.handoff, false);
      // The checklist is complete at 18, but the S/L imbalance and the
      // pending Center partner still delay the independent allowance.
      assert.equal(data.account.z.remaining, d < 21 ? null : 1);
      const badge = g.element('#st-extra-z');
      assert.equal(
        badge.dataset.state,
        d < 21 ? 'opening-pending' : 'available',
        'Extra Z at lock ' + d,
      );
      if (d < 21) {
        assert.equal(g.element('#st-extra-z-name').textContent, 'Z · …');
        assert.match(
          badge.getAttribute('aria-label'),
          /Opening allowance pending/,
        );
      }
      if (d === 18) assert.equal(data.account.opening.imbalance, 1);
      if (d === 20) assert.equal(data.center.pending.length, 1);
      if (d === 21) assert.equal(data.center.pending.length, 0);
      if (d === 17) at17 = detail();
    }
    const current = checkpoint();
    assert.equal(current.replay.steps.length, 245);
    startStream(g, [...tape]);
    for (const row of locks.slice(0, 18))
      for (const action of row.split(' ')) lab.act(action);
    const paid = checkpoint().coaching.obligationContext.state.account;
    lab.act('UNDO');
    assert.equal(detail(), at17);
    assert.equal(g.element('#st-extra-z').dataset.state, 'opening-pending');
    for (const action of locks[17].split(' ')) lab.act(action);
    assert.deepEqual(checks(), [true, true, true, true]);
    assert.deepEqual(
      checkpoint().coaching.obligationContext.state.account,
      paid,
    );
    const legacy = clone(current);
    // Old v2 ended this exact trace with the cap recorded and the two Ts
    // treated as departures. Only the replay can establish the correction.
    Object.assign(legacy.coaching.obligationContext.state.account, {
      z: { remaining: null, uncredited: 'none' },
      allocationVerified: false,
      qualityCandidate: false,
      opening: null,
      profile: {
        capEstablished: true,
        before: null,
        violation: false,
        departure: true,
      },
    });
    const Session = require('../st-session');
    const restored = Session.prepare(legacy);
    assert.deepEqual(
      restored.obligationContext.state.account,
      current.coaching.obligationContext.state.account,
    );
    assert.equal(restored.replay.steps.length, 245);
    assert.ok(restored.warnings.some((s) => s.includes('verified actions')));
    g.dropStJSON(JSON.stringify(legacy));
    assert.deepEqual(
      checkpoint().coaching.obligationContext,
      current.coaching.obligationContext,
    );
    assert.deepEqual(checks(), [true, true, true, true]);
    assert.equal(
      Session.prepare(checkpoint()).warnings.some((s) =>
        s.includes('verified actions'),
      ),
      false,
    );
    const wrong = clone(legacy);
    wrong.coaching.obligationContext.state.account.z.uncredited = 1;
    assert.throws(() => Session.prepare(wrong), /endpoint accounting mismatch/);
    delete legacy.replay;
    assert.equal(
      O.checklist(Session.prepare(legacy).obligationContext.state.account)[0]
        .progress,
      'not confirmed',
    );
  }));
