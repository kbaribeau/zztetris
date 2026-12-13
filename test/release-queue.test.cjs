'use strict';

const assert = require('node:assert/strict');
const { execFileSync, execFile, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { promisify } = require('node:util');

const runAsync = promisify(execFile);
const cli = path.resolve(__dirname, '../scripts/release-validation/queue.cjs');

function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function configure(repo) {
  git(repo, 'config', 'user.name', 'ZZ-51 test');
  git(repo, 'config', 'user.email', 'test@example.invalid');
  git(repo, 'config', 'commit.gpgsign', 'false');
}

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-final-validation-'));
  const remote = path.join(root, 'remote.git');
  const repo = path.join(root, 'repo');
  const state = path.join(root, 'queue.json');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  git(root, 'init', '--bare', '--initial-branch', 'main', remote);
  git(root, 'init', '--initial-branch', 'main', repo);
  configure(repo);
  fs.writeFileSync(path.join(repo, 'st-planner.js'), '// stock planner\n');
  git(repo, 'add', 'st-planner.js');
  git(repo, 'commit', '-m', 'stock');
  const base = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'remote', 'add', 'origin', remote);
  git(repo, 'push', 'origin', 'HEAD:refs/heads/main');

  function args(cmd, ...flags) {
    return [cli, cmd, '--repo', repo, '--state', state, ...flags];
  }

  function call(cmd, ...flags) {
    const result = spawnSync(process.execPath, args(cmd, ...flags), {
      encoding: 'utf8',
    });
    if (result.error) throw result.error;
    assert.equal(result.stderr, '');
    const body = JSON.parse(result.stdout);
    assert.equal(result.status, body.ok ? 0 : 1);
    assert.equal(body.authorizesPush, false);
    return body;
  }

  function ok(cmd, ...flags) {
    const result = call(cmd, ...flags);
    assert.equal(result.ok, true, JSON.stringify(result));
    return result;
  }

  function bad(code, cmd, ...flags) {
    const result = call(cmd, ...flags);
    assert.equal(result.ok, false, JSON.stringify(result));
    assert.equal(result.code, code);
  }

  function child(parent, file, line, extra) {
    git(repo, 'checkout', '--detach', parent);
    fs.appendFileSync(path.join(repo, file), `// ${line}\n`);
    git(repo, 'add', file);
    if (extra) {
      fs.writeFileSync(path.join(repo, extra), '// unrelated file\n');
      git(repo, 'add', extra);
    }
    git(repo, 'commit', '-m', line);
    return git(repo, 'rev-parse', 'HEAD');
  }

  function seedQueue() {
    const status = ok('init');
    assert.equal(status.verifiedMain, base);
    assert.equal(status.nextIssue, null);
    ok('enqueue', '--issue', 'ZZ-47', '--path', 'st-planner.js');
    ok('enqueue', '--issue', 'ZZ-43', '--path', 'st-planner.js');
  }

  function claim(issue, parent, candidate, owner = 'validation-runner') {
    return ok(
      'claim',
      '--issue',
      issue,
      '--owner',
      owner,
      '--parent',
      parent,
      '--candidate',
      candidate,
    ).claim;
  }

  function validate(c) {
    return ok(
      'validate',
      '--claim',
      c.id,
      '--tested-parent',
      c.parent,
      '--tested-child',
      c.child,
      '--evidence',
      'verified-matched-panel',
    );
  }

  function prepush(c, commit = c.child) {
    return ok(
      'prepush',
      '--claim',
      c.id,
      '--commit',
      commit,
      '--authorization-ref',
      'verified-owner-approval-for-exact-scope',
    );
  }

  // Test harness only: an outside actor pushes to the temporary bare Git repo.
  function outsidePush(commit) {
    git(repo, 'push', 'origin', `${commit}:refs/heads/main`);
  }

  return {
    root,
    repo,
    remote,
    base,
    state,
    args,
    ok,
    bad,
    child,
    seedQueue,
    claim,
    validate,
    prepush,
    outsidePush,
  };
}

test('ZZ-43 waits for overlapping ZZ-47, then uses the exact verified new main', (t) => {
  const f = fixture(t);
  f.seedQueue();
  const candidate47 = f.child(f.base, 'st-planner.js', 'keep checked double');
  const exploratory43 = f.child(
    f.base,
    'st-planner.js',
    'left-well exploratory',
  );
  f.bad(
    'predecessor-unresolved',
    'claim',
    '--issue',
    'ZZ-43',
    '--owner',
    'second',
    '--parent',
    f.base,
    '--candidate',
    exploratory43,
  );

  const c = f.claim('ZZ-47', f.base, candidate47);
  f.bad(
    'phase',
    'prepush',
    '--claim',
    c.id,
    '--commit',
    candidate47,
    '--authorization-ref',
    'separate-approval',
  );
  f.validate(c);
  const tree = git(f.repo, 'rev-parse', `${candidate47}^{tree}`);
  const final47 = git(
    f.repo,
    'commit-tree',
    tree,
    '-p',
    f.base,
    '-m',
    'ZZ-47 final release message',
  );
  assert.notEqual(final47, candidate47);
  assert.equal(f.prepush(c, final47).tree, tree);
  f.bad(
    'publication-unverified',
    'published',
    '--claim',
    c.id,
    '--commit',
    final47,
  );
  assert.equal(
    git(f.remote, 'rev-parse', 'main'),
    f.base,
    'prepush has no write side effect',
  );

  f.outsidePush(final47);
  const status = f.ok('status');
  assert.equal(status.verifiedMain, final47);
  assert.equal(status.pendingPublishedConfirmation, true);
  assert.equal(status.claim.id, c.id);
  f.bad(
    'confirm-existing-push',
    'claim',
    '--issue',
    'ZZ-43',
    '--owner',
    'second',
    '--parent',
    final47,
    '--candidate',
    exploratory43,
  );
  f.ok(
    'published',
    '--claim',
    c.id,
    '--commit',
    final47,
    '--deployment-ref',
    'verified-pages-run',
  );

  f.bad(
    'expected-parent',
    'claim',
    '--issue',
    'ZZ-43',
    '--owner',
    'second',
    '--parent',
    f.base,
    '--candidate',
    exploratory43,
  );
  const final43 = f.child(final47, 'st-planner.js', 'left-well second study');
  assert.equal(f.claim('ZZ-43', final47, final43).parent, final47);
  assert.equal(
    f.ok('status').entries[0].result.deployment,
    'verified-pages-run',
  );
});

test('a deliberate hold frees the lane without changing the exact baseline', (t) => {
  const f = fixture(t);
  f.seedQueue();
  const candidate47 = f.child(f.base, 'st-planner.js', 'uncertain');
  const c = f.claim('ZZ-47', f.base, candidate47);
  f.bad(
    'stale-or-foreign-claim',
    'hold',
    '--issue',
    'ZZ-47',
    '--reason',
    'Result did not repeat',
  );
  f.ok(
    'hold',
    '--issue',
    'ZZ-47',
    '--claim',
    c.id,
    '--reason',
    'Result did not repeat',
  );
  f.ok('enqueue', '--issue', 'ZZ-47', '--path', 'st-planner.js');
  const candidate43 = f.child(f.base, 'st-planner.js', 'left-well');
  assert.equal(f.claim('ZZ-43', f.base, candidate43).parent, f.base);
  assert.deepEqual(
    f.ok('status').entries.map((e) => [e.issue, e.status]),
    [
      ['ZZ-47', 'held'],
      ['ZZ-43', 'queued'],
      ['ZZ-47', 'queued'],
    ],
  );
});

test('an external advance preserves earlier evidence and requires a fresh claim', (t) => {
  const f = fixture(t);
  f.seedQueue();
  const candidate = f.child(f.base, 'st-planner.js', 'tested');
  const c = f.claim('ZZ-47', f.base, candidate);
  f.validate(c);
  const independent = f.child(f.base, 'st-planner.js', 'external work');
  f.outsidePush(independent);
  f.bad(
    'main-moved',
    'prepush',
    '--claim',
    c.id,
    '--commit',
    candidate,
    '--authorization-ref',
    'separate-approval',
  );
  const status = f.ok('status');
  assert.equal(status.verifiedMain, independent);
  assert.equal(status.claim, null);
  assert.equal(status.nextIssue, 'ZZ-47');
  assert.equal(status.retiring.claimId, c.id);
  assert.equal(status.history.at(-1).kind, 'stale-claim');
  assert.equal(status.history.at(-1).claim.parent, f.base);
  assert.equal(status.history.at(-1).claim.evidence, 'verified-matched-panel');

  const updated = f.child(independent, 'st-planner.js', 'new exact child');
  f.bad(
    'awaiting-stale-retirement',
    'claim',
    '--issue',
    'ZZ-47',
    '--owner',
    'runner',
    '--parent',
    independent,
    '--candidate',
    updated,
  );
  f.bad(
    'wrong-stale-claim',
    'retire-stale',
    '--claim',
    '0'.repeat(36),
    '--terminal-ref',
    'wrong claim',
  );
  f.bad('argument', 'retire-stale', '--claim', c.id);
  f.ok(
    'retire-stale',
    '--claim',
    c.id,
    '--terminal-ref',
    'verified original task and all child jobs exited',
  );
  assert.equal(f.ok('status').history.at(-1).kind, 'stale-retired');
  const next = f.claim('ZZ-47', independent, updated);
  f.bad(
    'stale-or-foreign-claim',
    'validate',
    '--claim',
    c.id,
    '--tested-parent',
    f.base,
    '--tested-child',
    candidate,
    '--evidence',
    'old-evidence',
  );
  assert.notEqual(c.id, next.id);
});

test('different paths, tree, tested child and extra parent commits are rejected', (t) => {
  const f = fixture(t);
  f.seedQueue();
  const extra = f.child(
    f.base,
    'st-planner.js',
    'extra scope',
    'unapproved.json',
  );
  f.bad(
    'scope-mismatch',
    'claim',
    '--issue',
    'ZZ-47',
    '--owner',
    'runner',
    '--parent',
    f.base,
    '--candidate',
    extra,
  );
  const good = f.child(f.base, 'st-planner.js', 'good');
  const grandchild = f.child(good, 'st-planner.js', 'extra parent');
  f.bad(
    'candidate-parent',
    'claim',
    '--issue',
    'ZZ-47',
    '--owner',
    'runner',
    '--parent',
    f.base,
    '--candidate',
    grandchild,
  );
  const c = f.claim('ZZ-47', f.base, good);
  f.bad(
    'tested-build',
    'validate',
    '--claim',
    c.id,
    '--tested-parent',
    f.base,
    '--tested-child',
    grandchild,
    '--evidence',
    'wrong',
  );
  f.validate(c);
  f.bad('argument', 'prepush', '--claim', c.id, '--commit', good);
  const changed = f.child(
    f.base,
    'st-planner.js',
    'different content, same path',
  );
  f.bad(
    'tested-tree',
    'prepush',
    '--claim',
    c.id,
    '--commit',
    changed,
    '--authorization-ref',
    'separate-approval',
  );
});

test('concurrent claims cannot create two authoritative runs', async (t) => {
  const f = fixture(t);
  f.seedQueue();
  const candidate = f.child(f.base, 'st-planner.js', 'same candidate');
  const racers = await Promise.all(
    ['alpha', 'beta'].map(async (owner) => {
      const args = f.args(
        'claim',
        '--issue',
        'ZZ-47',
        '--owner',
        owner,
        '--parent',
        f.base,
        '--candidate',
        candidate,
      );
      try {
        return JSON.parse((await runAsync(process.execPath, args)).stdout);
      } catch (error) {
        return JSON.parse(error.stdout);
      }
    }),
  );
  assert.equal(racers.filter((result) => result.ok).length, 1);
  assert.equal(
    racers.filter((result) => ['lane-busy', 'busy'].includes(result.code))
      .length,
    1,
  );
  const status = f.ok('status');
  assert.equal(status.history.filter((e) => e.kind === 'claimed').length, 1);
});

test('a lingering lock or a different remote cannot silently open a second lane', (t) => {
  const f = fixture(t);
  f.seedQueue();
  const lock = `${f.state}.lock`;
  fs.mkdirSync(lock);
  f.bad('busy', 'status');
  fs.rmdirSync(lock);

  git(
    f.repo,
    'remote',
    'set-url',
    '--push',
    'origin',
    path.join(f.root, 'unrelated.git'),
  );
  f.bad('remote', 'status');
  git(
    f.repo,
    'remote',
    'set-url',
    'origin',
    path.join(f.root, 'unrelated.git'),
  );
  f.bad('remote-mismatch', 'status');
});

test('advance after prepush cannot be mistaken for an approved publication', (t) => {
  const f = fixture(t);
  f.seedQueue();
  const tested = f.child(f.base, 'st-planner.js', 'tested and checked');
  const c = f.claim('ZZ-47', f.base, tested);
  f.validate(c);
  f.prepush(c);
  const tree = git(f.repo, 'rev-parse', `${tested}^{tree}`);
  const alternative = git(
    f.repo,
    'commit-tree',
    tree,
    '-p',
    f.base,
    '-m',
    'another message',
  );
  f.bad(
    'prepush-already-bound',
    'prepush',
    '--claim',
    c.id,
    '--commit',
    alternative,
    '--authorization-ref',
    'old-approval',
  );
  const external = f.child(
    f.base,
    'st-planner.js',
    'external changes after latest check',
  );
  f.outsidePush(external);
  f.bad('main-moved', 'published', '--claim', c.id, '--commit', tested);
  const status = f.ok('status');
  assert.equal(status.entries[0].status, 'queued');
  assert.equal(status.history.at(-1).claim.prepush.commit, tested);
  assert.equal(status.claim, null);
  assert.equal(status.retiring.claimId, c.id);
});

test('grandfathering an existing run records it, never starts it, and cannot be replayed', (t) => {
  const f = fixture(t);
  f.ok('init');
  f.ok('enqueue', '--issue', 'ZZ-43', '--path', 'st-planner.js');
  const child = f.child(f.base, 'st-planner.js', 'existing run');
  const flags = [
    '--issue',
    'ZZ-43',
    '--owner',
    'release coordinator',
    '--parent',
    f.base,
    '--candidate',
    child,
    '--existing-run',
    'exact existing worker turn',
  ];
  const { claim } = f.ok('claim', ...flags);
  assert.equal(claim.child, child);
  assert.equal(claim.existingRun, 'exact existing worker turn');
  assert.notEqual(claim.id, claim.existingRun);
  assert.equal(claim.queueWaitMs, null);
  assert.equal(claim.predecessorWaitMs, null);
  assert.equal(git(f.remote, 'rev-parse', 'main'), f.base);
  f.bad('lane-busy', 'claim', ...flags);
  f.ok(
    'hold',
    '--issue',
    'ZZ-43',
    '--claim',
    claim.id,
    '--reason',
    'No repeatable gain',
  );
  f.ok('enqueue', '--issue', 'ZZ-43', '--path', 'st-planner.js');
  f.bad('existing-run-already-recorded', 'claim', ...flags);
});
