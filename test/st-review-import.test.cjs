const test = require('node:test'),
  assert = require('node:assert/strict');
const { JSDOM } = require('jsdom'),
  { withPage } = require('./support/page.cjs');
const Import = require('../scripts/lib/st-review-import.cjs'),
  S = require('../st-session'),
  P = require('../st-practice'),
  R = require('../st-rules'),
  B = require('../st-bag');
function sample() {
  const s = R.createState({
    active: 'I',
    queue: ['J', 'L', 'O', 'S', 'T', 'Z'],
    streamCursor: 1,
  });
  s.bag = B.fromObserved({ observed: ['I', ...s.queue], startPhase: 0 });
  return S.create(s);
}
test('review packet offers only named long practice and preserves its complete payload', () => {
  const session = sample(),
    practice = Import.create(
      session,
      ['I', 'J', 'L', 'O', 'S', 'T', 'Z'],
      'R433-before-36',
    );
  const dom = new JSDOM(
      Import.controls(practice, 'R433-before-36-long-practice'),
    ),
    d = dom.window.document;
  assert.equal(d.querySelectorAll('button, textarea').length, 0);
  assert.equal(d.querySelectorAll('a[download]').length, 1);
  const link = d.querySelector('#import-R433-before-36-long-practice');
  assert.equal(link.draggable, true);
  const copied = JSON.parse(
    Buffer.from(
      new URL(link.href).hash.slice('#st-import='.length),
      'base64url',
    ),
  );
  assert.deepEqual(copied, practice);
  assert.deepEqual(copied.session, session);
  assert.equal(
    P.prepare(copied).session.suggestedFileName,
    'R433-before-36-coaching-export.json',
  );
  assert.throws(() => Import.create(session, [], '../unsafe'), /ID/);
  assert.throws(() => Import.controls(practice, '"bad'), /ID/);
  assert.throws(
    () => Import.controls(P.create(session, []), 'old'),
    /filename/,
  );
  dom.window.close();
});
test('review packet dropped import exports the named current session without private future', () =>
  withPage('st-lab.html', {}, (g) => {
    const practice = Import.create(
        sample(),
        ['I', 'J', 'L', 'O', 'S', 'T', 'Z'],
        'R353-candidate-before-15',
      ),
      requests = [];
    g.window.Worker = class {
      postMessage(m) {
        requests.push(JSON.stringify(m));
      }
      terminate() {}
    };
    g.dropStJSON(JSON.stringify(practice));
    assert.doesNotMatch(g.element('#st-import-status').textContent, /rejected/);
    g.window.stLab.act('HD');
    g.advance(40);
    g.click('#st-export-session');
    const download = g.downloads.at(-1),
      saved = JSON.parse(download.text);
    assert.equal(
      download.filename,
      'R353-candidate-before-15-coaching-export.json',
    );
    assert.deepEqual(saved.position, g.snapshot());
    S.prepare(saved);
    for (const value of [download.text, ...requests])
      assert(!/privatePractice|"tail"/.test(value));
    assert(!requests.join('').includes('suggestedFileName'));
  }));

for (const slug of ['zztetris', 'mino-lab'])
  test(`review import accepts the ${slug} public link without fetching or changing its format`, () =>
    withPage('st-lab.html', {}, (g) => {
      const session = sample();
      const link = `https://kbaribeau.github.io/${slug}/st-lab.html#st-import=${Buffer.from(JSON.stringify(session)).toString('base64url')}`;
      g.window.fetch = () => {
        throw new Error('Embedded links must not fetch');
      };
      g.dropStLink(link);
      assert.doesNotMatch(
        g.element('#st-import-status').textContent,
        /rejected/i,
      );
      assert.equal(g.window.stLab.exportSession().format, session.format);
      assert.deepEqual(g.snapshot().board, session.position.board);
    }));
