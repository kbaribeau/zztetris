'use strict';

// The site serves static files. Hash the exact local payload before the
// commit, then ship the URL in HTML. No extra requests or new startup race.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const labs = ['st', 'lst'];
const sha = (data) => createHash('sha256').update(data).digest('hex');
const read = (file) => fs.readFileSync(path.join(root, file));
const url = /\b(src|href)="((?:[\w-]+\/)*[\w.-]+\.(?:js|css))(?:\?v=[\w-]+)?"/g;

function generate(load = read, lab = 'st') {
  assert(labs.includes(lab));
  const page = lab + '-lab.html',
    worker = lab + '-worker.js';
  const html = load(page).toString('utf8');
  const files = new Set([worker]);
  for (const [, , name] of html.matchAll(url)) files.add(name);
  assert(files.has(lab + '-lab.js'));
  if (lab === 'st') assert(files.has('st-coach-config.js'));
  const js = load(worker).toString('utf8');
  // Include lazy imports as well as the initial graph. Refuse a dynamic
  // dependency instead of silently hashing an incomplete worker.
  assert.equal(
    js.match(/\bimportScripts\s*\(/g)?.length,
    1,
    'Use importAssets for versioned classic imports',
  );
  const calls = [...js.matchAll(/\bimportAssets\(([^()]*)\)/g)];
  assert(
    calls.length > 0 &&
      calls.length === js.match(/\bimportAssets\s*\(/g)?.length,
  );
  for (const [, args] of calls) {
    for (const arg of args.trim().replace(/,$/, '').split(',')) {
      const match = /^(['"])([\w-]+\.js)\1$/.exec(arg.trim());
      assert(match, 'Expected literal worker dependency');
      files.add(match[2]);
    }
  }
  if (lab === 'st')
    assert(files.has('st-planner.js') && files.has('st-search-trace.js'));
  else assert(files.has('lst-coach.js') && files.has('st-rules.js'));
  const sources = [...files].sort().map((f) => [f, sha(load(f))]);
  const version = lab + '-' + sha(JSON.stringify(sources)).slice(0, 24);
  const output = html.replace(
    url,
    (_, attr, name) => attr + '="' + name + '?v=' + version + '"',
  );
  return { page, html, output, version, sources };
}

function main(mode) {
  assert(['--check', '--write', '--staged'].includes(mode));
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, maxBuffer: 16 * 1024 * 1024 });
  const index = mode === '--staged';
  const load = index ? (file) => git('show', ':' + file) : read;
  const pages = labs.map((lab) => generate(load, lab));
  const edits = pages.filter((row) => row.html !== row.output);
  // Check every destination before staging any change to either page.
  for (const { page, html } of edits) {
    assert(
      mode !== '--check',
      'Refresh lab URLs with node scripts/st-asset-hash.cjs --write',
    );
    const file = path.join(root, page);
    assert(fs.lstatSync(file).isFile(), 'Expected a regular lab page');
    assert(
      read(page).equals(Buffer.from(html)),
      'Keep unstaged edits to ' + page + ' separate before refreshing its URLs',
    );
  }
  for (const { page, output } of edits)
    fs.writeFileSync(path.join(root, page), output);
  if (index && edits.length) git('add', '--', ...edits.map((row) => row.page));
  for (const { page, version } of pages) {
    console.log(page, version);
  }
}
if (require.main === module) main(process.argv[2] ?? '--check');
module.exports = { generate };
