#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');

class QueueError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function reject(code, message) {
  throw new QueueError(code, message);
}

function demand(value, code, message) {
  if (!value) reject(code, message);
}

const NOW = () => new Date().toISOString();
const REF = 'refs/heads/main';
const states = new Set(['queued', 'held', 'published']);
const phases = new Set(['testing', 'validated', 'prepush']);
const hasText = (s) =>
  typeof s === 'string' &&
  s.trim() === s &&
  s.length > 0 &&
  !/[\x00-\x1f\x7f]/.test(s);
const validTime = (s) => hasText(s) && Number.isFinite(Date.parse(s));
const validIssue = (s) => hasText(s) && /^ZZ-[1-9]\d*$/.test(s);
const validRemote = (s) => hasText(s) && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(s);
const validHash = (s, len) =>
  typeof s === 'string' && s.length === len && /^[a-f0-9]+$/.test(s);
const stringHash = (s) => createHash('sha256').update(s).digest('hex');
const validClaim = (s) => /^[a-f0-9-]{36}$/.test(s ?? '');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function setOfPaths(list) {
  demand(
    Array.isArray(list) && list.length > 0,
    'scope',
    'Give the exact nonempty file scope.',
  );
  demand(
    list.every(
      (file) =>
        hasText(file) &&
        !file.includes('\\') &&
        file.split('/').every((part) => part && part !== '.' && part !== '..'),
    ),
    'scope',
    'Scope must contain exact repository-relative file paths, not directories or patterns.',
  );
  const sorted = [...new Set(list)].sort();
  demand(
    sorted.length === list.length,
    'scope',
    'File scope contains a duplicate path.',
  );
  return sorted;
}

function createReader(repo, remote = 'origin') {
  demand(validRemote(remote), 'remote', 'Give a configured Git remote name.');
  function git(args) {
    const result = spawnSync(
      'git',
      ['--no-replace-objects', '-C', repo, ...args],
      {
        encoding: 'utf8',
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
        maxBuffer: 1024 * 1024,
        timeout: 20000,
      },
    );
    // Do not echo Git stderr, remote URLs, credentials, or full command arguments.
    demand(
      !result.error && result.status === 0 && !result.signal,
      'git-read',
      `Git ${args[0]} failed. Verify the checkout and authorized remote access, then retry.`,
    );
    return result.stdout;
  }
  const format = git(['rev-parse', '--show-object-format']).trim();
  const length = { sha1: 40, sha256: 64 }[format];
  demand(
    length,
    'object-format',
    'The repository uses an unsupported Git object format.',
  );
  const urls = git(['remote', 'get-url', '--all', remote]).trim().split('\n');
  const pushUrls = git(['remote', 'get-url', '--push', '--all', remote])
    .trim()
    .split('\n');
  demand(
    urls.length === 1 && hasText(urls[0]) && same(urls, pushUrls),
    'remote',
    'Use a single configured remote with identical fetch and push destinations.',
  );
  demand(
    path.isAbsolute(urls[0]) ||
      /^(https:\/\/|ssh:\/\/|file:\/\/|[^/:]+@[^/:]+:)/.test(urls[0]),
    'remote',
    'Use an unambiguous absolute local, HTTPS, or SSH release remote.',
  );

  return {
    format,
    length,
    remote,
    remoteIdentity: stringHash(urls[0]),
    live() {
      const lines = git(['ls-remote', '--refs', '--exit-code', remote, REF])
        .trim()
        .split('\n');
      const [commit, ref] = lines[0].split('\t');
      demand(
        lines.length === 1 && ref === REF && validHash(commit, length),
        'remote-main',
        'The exact remote main tip could not be verified.',
      );
      return commit;
    },
    inspect(child, parent, paths) {
      demand(
        validHash(child, length),
        'candidate',
        'Give the full exact candidate commit.',
      );
      const [commit, tree, parents] = git([
        'show',
        '-s',
        '--format=%H%n%T%n%P',
        child,
        '--',
      ])
        .trim()
        .split('\n');
      demand(
        commit === child && validHash(tree, length) && parents === parent,
        'candidate-parent',
        'Candidate must be one direct child of the exact expected parent.',
      );
      const found = git([
        'diff-tree',
        '-r',
        '--no-commit-id',
        '--name-only',
        '-z',
        '--no-renames',
        parent,
        child,
        '--',
      ])
        .split('\0')
        .filter(Boolean);
      demand(
        found.length > 0 && same(setOfPaths(found), paths),
        'scope-mismatch',
        'The actual candidate file set does not match the intended scope exactly.',
      );
      return { child, tree, paths };
    },
  };
}

function initState(reader) {
  return {
    version: 1,
    rev: 0,
    remote: reader.remote,
    remoteIdentity: reader.remoteIdentity,
    objectFormat: reader.format,
    main: reader.live(),
    entries: [],
    claim: null,
    retiring: null,
    history: [],
  };
}

function checkState(s) {
  demand(
    s && s.version === 1 && Number.isSafeInteger(s.rev) && s.rev >= 0,
    'state',
    'Unrecognized queue state.',
  );
  const len = { sha1: 40, sha256: 64 }[s.objectFormat];
  demand(
    len &&
      validRemote(s.remote) &&
      validHash(s.remoteIdentity, 64) &&
      validHash(s.main, len) &&
      Array.isArray(s.entries) &&
      Array.isArray(s.history),
    'state',
    'The queue state is missing required metadata.',
  );
  try {
    const liveIssues = new Set();
    let lastId = 0;
    for (const entry of s.entries) {
      if (
        !validIssue(entry.issue) ||
        !Number.isSafeInteger(entry.id) ||
        entry.id <= lastId ||
        !states.has(entry.status) ||
        !validHash(entry.enqueueParent, len) ||
        !validTime(entry.at) ||
        (entry.status !== 'queued' && !validTime(entry.result?.at)) ||
        !same(entry.paths, setOfPaths(entry.paths)) ||
        liveIssues.has(entry.issue)
      )
        throw new Error('entry');
      if (entry.status === 'queued' || entry.status === 'published')
        liveIssues.add(entry.issue);
      lastId = entry.id;
    }
    const c = s.claim;
    const retiring = s.retiring;
    if (
      retiring !== null &&
      (!retiring ||
        c !== null ||
        !validClaim(retiring.claimId) ||
        head(s)?.issue !== retiring.issue ||
        !validTime(retiring.at))
    )
      throw new Error('retiring');
    if (c !== null) {
      const entry = head(s);
      if (
        !entry ||
        entry.id !== c.entryId ||
        entry.issue !== c.issue ||
        !validClaim(c.id) ||
        !hasText(c.owner) ||
        !phases.has(c.phase) ||
        c.parent !== s.main ||
        !validHash(c.child, len) ||
        !validHash(c.tree, len) ||
        !same(c.paths, entry.paths) ||
        (c.phase !== 'testing' && !hasText(c.evidence)) ||
        (c.phase === 'prepush' &&
          (!validHash(c.prepush?.commit, len) ||
            !hasText(c.prepush?.authorization)))
      )
        throw new Error('claim');
    }
  } catch {
    reject(
      'state',
      'Queue entries or the active claim are inconsistent. Do not continue until restored.',
    );
  }
}

function loadState(filename) {
  let state;
  try {
    if (!fs.lstatSync(filename).isFile()) {
      reject(
        'state',
        'Use the canonical regular queue state file, not a link.',
      );
    }
    state = JSON.parse(fs.readFileSync(filename, 'utf8'));
  } catch (err) {
    if (err instanceof QueueError) throw err;
    if (err.code === 'ENOENT')
      reject('no-state', 'Initialize this exact queue state first.');
    reject(
      'state',
      'Queue state cannot be read as JSON. Do not reset it or start a second lane.',
    );
  }
  checkState(state);
  return state;
}

function saveState(filename, state) {
  checkState(state);
  const temp = `${filename}.${randomUUID()}.tmp`;
  let fd;
  try {
    fd = fs.openSync(temp, 'wx', 0o600);
    fs.writeFileSync(fd, `${JSON.stringify(state, null, 2)}\n`);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temp, filename);
    // Confirm the directory entry on platforms permitting directory fsync.
    const directory = fs.openSync(path.dirname(filename), 'r');
    try {
      fs.fsyncSync(directory);
    } finally {
      fs.closeSync(directory);
    }
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    fs.rmSync(temp, { force: true });
  }
}

function withLock(filename, work) {
  const lock = `${filename}.lock`;
  try {
    fs.mkdirSync(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code === 'EEXIST') {
      reject(
        'busy',
        'This queue state is locked. Retry after the owning operation ends.',
      );
    }
    throw error;
  }
  try {
    return work();
  } finally {
    fs.rmdirSync(lock);
  }
}

function head(state) {
  return state.entries.find((entry) => entry.status === 'queued');
}

function event(state, kind, details) {
  state.history.push({ kind, at: NOW(), ...details });
}

function commitState(filename, state) {
  state.rev++;
  saveState(filename, state);
}

function syncMain(state, live) {
  if (live === state.main)
    return { changed: false, pendingConfirmation: false };
  const c = state.claim;
  // A normal status check must not discard a successful push before it is recorded.
  if (c?.phase === 'prepush' && c.prepush.commit === live) {
    return { changed: false, pendingConfirmation: true };
  }
  const prior = state.main;
  state.main = live;
  if (c) {
    event(state, 'stale-claim', {
      previousMain: prior,
      observedMain: live,
      claim: c,
    });
    state.retiring = { claimId: c.id, issue: c.issue, at: NOW() };
    state.claim = null;
  } else {
    event(state, 'main-advanced', { previousMain: prior, observedMain: live });
  }
  return { changed: true, stale: Boolean(c), pendingConfirmation: false };
}

function claimById(state, id) {
  demand(
    validClaim(id) && state.claim?.id === id,
    'stale-or-foreign-claim',
    'The claim is not the active one. Check status; old evidence may not authorize a release.',
  );
  return state.claim;
}

function statusOutput(state, live, sync) {
  return {
    ok: true,
    rev: state.rev,
    verifiedMain: live,
    expectedMain: state.main,
    pendingPublishedConfirmation: Boolean(sync.pendingConfirmation),
    nextIssue: head(state)?.issue ?? null,
    claim: state.claim,
    retiring: state.retiring,
    entries: state.entries,
    history: state.history,
    authorizesPush: false,
  };
}

const baseOptions = { state: { type: 'string' }, repo: { type: 'string' } };
const str = { type: 'string' };
const options = {
  init: { remote: str },
  status: {},
  enqueue: { issue: str, path: { type: 'string', multiple: true } },
  claim: {
    issue: str,
    owner: str,
    parent: str,
    candidate: str,
    'existing-run': str,
  },
  validate: {
    claim: str,
    'tested-parent': str,
    'tested-child': str,
    evidence: str,
  },
  prepush: { claim: str, commit: str, 'authorization-ref': str },
  published: { claim: str, commit: str, 'deployment-ref': str },
  hold: { issue: str, claim: str, reason: str },
  'retire-stale': { claim: str, 'terminal-ref': str },
};

function required(value, key) {
  demand(hasText(value), 'argument', `Missing or invalid --${key}.`);
  return value;
}

function run(argv) {
  const [cmd, ...args] = argv;
  demand(
    Object.hasOwn(options, cmd),
    'usage',
    'Use init, status, enqueue, claim, validate, prepush, published, hold or retire-stale.',
  );
  const { values: v } = parseArgs({
    args,
    options: { ...baseOptions, ...options[cmd] },
    strict: true,
  });
  const filename = path.resolve(required(v.state, 'state'));
  const repo = path.resolve(required(v.repo, 'repo'));
  return withLock(filename, () => {
    if (cmd === 'init') {
      demand(
        !fs.existsSync(filename),
        'already-initialized',
        'Do not overwrite the existing release queue.',
      );
      const reader = createReader(repo, v.remote);
      const state = initState(reader);
      commitState(filename, state);
      return statusOutput(state, state.main, {});
    }

    const state = loadState(filename);
    const reader = createReader(repo, state.remote);
    demand(
      reader.remoteIdentity === state.remoteIdentity &&
        reader.format === state.objectFormat,
      'remote-mismatch',
      'This checkout does not match the queue’s pinned release remote/object format.',
    );
    const live = reader.live();
    const sync = syncMain(state, live);
    if (sync.changed) commitState(filename, state);
    if (cmd === 'status') return statusOutput(state, live, sync);
    demand(
      !sync.stale,
      'main-moved',
      'Remote main moved and the old evidence was archived. Verify that the old run exited and retire its claim before another final run.',
    );
    demand(
      !sync.pendingConfirmation || cmd === 'published',
      'confirm-existing-push',
      'The checked commit is already on main. Record verified publication before more queue work.',
    );
    demand(
      !state.retiring || cmd === 'retire-stale' || cmd === 'enqueue',
      'awaiting-stale-retirement',
      'The old run may still be active. Confirm its exact claim is terminal before using the lane again.',
    );

    let result;
    if (cmd === 'retire-stale') {
      const retiring = state.retiring;
      demand(
        validClaim(v.claim) && retiring?.claimId === v.claim,
        'wrong-stale-claim',
        'This is not the exact stale claim awaiting a terminal check.',
      );
      const terminal = required(v['terminal-ref'], 'terminal-ref');
      event(state, 'stale-retired', { ...retiring, at: NOW(), terminal });
      state.retiring = null;
      result = {
        retired: retiring.claimId,
        nextIssue: head(state)?.issue ?? null,
      };
    } else if (cmd === 'enqueue') {
      demand(validIssue(v.issue), 'argument', 'Give an exact ZZ issue ID.');
      const previous = state.entries.findLast(
        (entry) => entry.issue === v.issue,
      );
      demand(
        !previous || previous.status === 'held',
        'already-queued',
        'This issue is already queued, active or published.',
      );
      const entry = {
        id: (state.entries.at(-1)?.id ?? 0) + 1,
        issue: v.issue,
        status: 'queued',
        paths: setOfPaths(v.path),
        enqueueParent: live,
        at: NOW(),
      };
      state.entries.push(entry);
      event(state, 'enqueued', {
        entryId: entry.id,
        issue: entry.issue,
        parent: live,
      });
      result = { entry };
    } else if (cmd === 'claim') {
      demand(
        !state.claim,
        'lane-busy',
        'Finish, hold or invalidate the existing final-validation claim first.',
      );
      const entry = head(state);
      demand(
        entry && entry.issue === v.issue,
        'predecessor-unresolved',
        `Only the queue head can reserve the lane (${entry?.issue ?? 'none queued'}).`,
      );
      demand(
        v.parent === live,
        'expected-parent',
        'Expected parent does not match freshly verified remote main.',
      );
      const checked = reader.inspect(v.candidate, live, entry.paths);
      const existingRun =
        v['existing-run'] === undefined
          ? null
          : required(v['existing-run'], 'existing-run');
      demand(
        !existingRun ||
          !state.history.some(
            (e) => e.kind === 'claimed' && e.existingRun === existingRun,
          ),
        'existing-run-already-recorded',
        'This existing run has already been recorded; it is not a new attempt.',
      );
      const recordedAt = NOW();
      const prior = state.entries.findLast((other) => other.id < entry.id);
      const waitMs = (until) =>
        Math.max(0, Date.parse(until) - Date.parse(entry.at));
      state.claim = {
        id: randomUUID(),
        entryId: entry.id,
        issue: entry.issue,
        owner: required(v.owner, 'owner'),
        parent: live,
        ...checked,
        phase: 'testing',
        recordedAt,
        startedAt: existingRun ? null : recordedAt,
        existingRun,
        queueWaitMs: existingRun ? null : waitMs(recordedAt),
        predecessorWaitMs: existingRun
          ? null
          : prior
            ? waitMs(prior.result.at)
            : 0,
      };
      event(state, 'claimed', {
        claimId: state.claim.id,
        issue: entry.issue,
        parent: live,
        child: checked.child,
        existingRun,
      });
      result = { claim: state.claim };
    } else if (cmd === 'validate') {
      const c = claimById(state, v.claim);
      demand(
        c.phase === 'testing',
        'phase',
        'Only the testing claim can record a first accepted validation.',
      );
      demand(
        c.parent === v['tested-parent'] && c.child === v['tested-child'],
        'tested-build',
        'Evidence must name the exact parent and child bound at claim.',
      );
      c.evidence = required(v.evidence, 'evidence');
      c.phase = 'validated';
      event(state, 'validated', {
        claimId: c.id,
        issue: c.issue,
        evidence: c.evidence,
      });
      result = { claim: c };
    } else if (cmd === 'prepush') {
      const c = claimById(state, v.claim);
      demand(
        c.phase === 'validated' || c.phase === 'prepush',
        'phase',
        'Complete the existing validation and attach its accepted evidence first.',
      );
      const checked = reader.inspect(v.commit, live, c.paths);
      demand(
        checked.tree === c.tree,
        'tested-tree',
        'The proposed commit tree differs from the exact tested tree.',
      );
      demand(
        c.phase !== 'prepush' || c.prepush.commit === checked.child,
        'prepush-already-bound',
        'This claim already checked a different exact commit. Resolve or hold the earlier release attempt first.',
      );
      c.phase = 'prepush';
      c.prepush = {
        commit: checked.child,
        authorization: required(v['authorization-ref'], 'authorization-ref'),
        at: NOW(),
      };
      event(state, 'prepush-checked', {
        claimId: c.id,
        issue: c.issue,
        commit: checked.child,
      });
      result = {
        scopeMatches: true,
        liveParent: live,
        commit: checked.child,
        tree: c.tree,
      };
    } else if (cmd === 'published') {
      const c = claimById(state, v.claim);
      demand(
        c.phase === 'prepush' &&
          c.prepush.commit === v.commit &&
          live === v.commit,
        'publication-unverified',
        'The exact prechecked commit is not yet verified at remote main.',
      );
      const checked = reader.inspect(v.commit, c.parent, c.paths);
      demand(
        checked.tree === c.tree,
        'tested-tree',
        'Published bytes differ from the tested tree.',
      );
      const entry = head(state);
      entry.status = 'published';
      entry.result = {
        commit: checked.child,
        tree: checked.tree,
        evidence: c.evidence,
        ...(v['deployment-ref'] && {
          deployment: required(v['deployment-ref'], 'deployment-ref'),
        }),
        at: NOW(),
      };
      event(state, 'published', { claim: c, result: entry.result });
      state.main = live;
      state.claim = null;
      result = { entry, nextIssue: head(state)?.issue ?? null };
    } else {
      const entry = head(state);
      demand(
        entry && entry.issue === v.issue,
        'predecessor-unresolved',
        `Decide the queue head first (${entry?.issue ?? 'none queued'}).`,
      );
      if (state.claim || v.claim) claimById(state, v.claim);
      const c = state.claim;
      entry.status = 'held';
      entry.result = {
        reason: required(v.reason, 'reason'),
        retainedMain: live,
        at: NOW(),
      };
      event(state, 'held', {
        entryId: entry.id,
        issue: entry.issue,
        result: entry.result,
        claim: c,
      });
      state.claim = null;
      result = { entry, nextIssue: head(state)?.issue ?? null };
    }

    commitState(filename, state);
    return { ok: true, rev: state.rev, ...result, authorizesPush: false };
  });
}

if (require.main === module) {
  try {
    console.log(JSON.stringify(run(process.argv.slice(2))));
  } catch (error) {
    const known =
      error instanceof QueueError ||
      error?.code?.startsWith?.('ERR_PARSE_ARGS');
    console.log(
      JSON.stringify({
        ok: false,
        code: known ? error.code : 'queue-io',
        message: known
          ? error.message
          : 'Could not complete the queue operation. Check the state and lock before retrying.',
        authorizesPush: false,
      }),
    );
    process.exitCode = 1;
  }
}

module.exports = { run };
