// tests/check-action-pins.test.cjs - the pin guard's own battery (packstruct#69).
//
// Both ways, per the house rule: a floating ref must fail, a pinned ref must
// pass. Temp dirs, no network - the guard is spawned as a subprocess over a
// fixture workflows dir so the exit code is what CI sees.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');

const REPO_ROOT = resolve(dirname(__filename), '..');
const GUARD = join(REPO_ROOT, 'lib', 'check-action-pins.cjs');

const SHA = '11d5960a326750d5838078e36cf38b85af677262';

function runGuard(files) {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-pins-'));
  const wf = join(dir, 'workflows');
  mkdirSync(wf, { recursive: true });
  for (const [name, body] of Object.entries(files)) {
    writeFileSync(join(wf, name), body);
  }
  const res = spawnSync(process.execPath, [GUARD, wf], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return res;
}

test('a SHA-pinned ref with a tag comment passes', () => {
  const res = runGuard({ 'ci.yml': `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@${SHA} # v4\n` });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /PASS/);
});

test('a floating @vN ref fails', () => {
  const res = runGuard({ 'ci.yml': `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n` });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /floating ref/);
});

test('a floating branch ref (ruby/setup-ruby@v1) fails', () => {
  const res = runGuard({ 'ci.yml': `jobs:\n  a:\n    steps:\n      - uses: ruby/setup-ruby@v1\n` });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /floating ref/);
});

test('a docker:// image ref fails (an unpinned image is the same float)', () => {
  const res = runGuard({ 'ci.yml': `jobs:\n  a:\n    steps:\n      - uses: docker://alpine:3\n` });
  assert.equal(res.status, 1);
});

test('a local action (./path) is not required to be pinned', () => {
  const res = runGuard({ 'ci.yml': `jobs:\n  a:\n    steps:\n      - uses: ./.github/actions/setup\n` });
  assert.equal(res.status, 0, res.stderr);
});

test('a pinned ref with no tag comment passes but is flagged as a note', () => {
  const res = runGuard({ 'ci.yml': `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@${SHA}\n` });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /note:/);
});

test('a quoted uses value is unwrapped before the shape check', () => {
  const res = runGuard({ 'ci.yml': `jobs:\n  a:\n    steps:\n      - uses: "actions/checkout@v4"\n` });
  assert.equal(res.status, 1);
});

test('the repo itself is fully SHA-pinned', () => {
  const res = spawnSync(process.execPath, [GUARD], { encoding: 'utf8', cwd: REPO_ROOT });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /all SHA-pinned/);
});

test('the default run makes no tag-comment network check', () => {
  const res = runGuard({ 'ci.yml': `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@${SHA} # v4\n` });
  assert.equal(res.status, 0, res.stderr);
  assert.doesNotMatch(res.stdout, /tag check/);
});

test('--verify-tags degrades to an honest SKIP on an unresolvable ref (offline-safe)', () => {
  // A fake slug cannot resolve, so the leg skips instead of failing - the
  // default gate stays hermetic whether or not the runner has network.
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-pins-'));
  const wf = join(dir, 'workflows');
  mkdirSync(wf, { recursive: true });
  writeFileSync(join(wf, 'ci.yml'), `jobs:\n  a:\n    steps:\n      - uses: fake-org/fake-action@${SHA} # v9\n`);
  const res = spawnSync(process.execPath, [GUARD, wf, '--verify-tags'], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /SKIPPED|verified/);
});

test('the action.yml leg scans the composite Action manifest too (a float there fails)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pins-'));
  const wf = join(dir, 'workflows');
  mkdirSync(wf, { recursive: true });
  writeFileSync(join(wf, 'ci.yml'), `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@${SHA} # v4\n`);
  writeFileSync(join(dir, 'action.yml'), `runs:\n  using: 'composite'\n  steps:\n    - uses: actions/setup-node@v6\n`);
  const res = spawnSync(process.execPath, [GUARD, wf], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /action\.yml.*floating ref/);
});

test('--root points at a tree, and a scan that finds nothing is not a pass', () => {
  // `--root .` used to be filtered out as a flag and `.` taken as the
  // workflows dir, so the scan read the tree's own directory, found no YAML,
  // and printed "0 ref(s) across 0 workflow(s)" - a vacuous PASS on a tree
  // with 67 real refs. mycelium is where it was found.
  const dir = mkdtempSync(join(tmpdir(), 'pins-root-'));
  const wf = join(dir, '.github', 'workflows');
  mkdirSync(wf, { recursive: true });
  writeFileSync(join(wf, 'ci.yml'), `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n`);
  const float = spawnSync(process.execPath, [GUARD, '--root', dir], { encoding: 'utf8' });
  assert.equal(float.status, 1, float.stdout);
  assert.match(float.stderr, /ci\.yml:4: floating ref "actions\/checkout@v4"/);

  writeFileSync(join(wf, 'ci.yml'), `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@${SHA} # v4\n`);
  const pinned = spawnSync(process.execPath, [GUARD, '--root', dir], { encoding: 'utf8' });
  assert.equal(pinned.status, 0, pinned.stderr);
  assert.match(pinned.stdout, /1 ref\(s\) across 1 workflow\(s\)/);

  // No workflows at all: named, not a pass.
  const empty = mkdtempSync(join(tmpdir(), 'pins-empty-'));
  mkdirSync(join(empty, '.github', 'workflows'), { recursive: true });
  const vacuous = spawnSync(process.execPath, [GUARD, '--root', empty], { encoding: 'utf8' });
  assert.equal(vacuous.status, 1, vacuous.stdout);
  assert.match(vacuous.stderr, /no workflow files under .* - a scan that finds nothing is not a pass/);

  // A flag is never a value.
  const missing = spawnSync(process.execPath, [GUARD, '--root', '--verify-tags'], { encoding: 'utf8' });
  assert.equal(missing.status, 2, missing.stdout);
  assert.match(missing.stderr, /--root expects a tree dir/);
  rmSync(dir, { recursive: true, force: true });
  rmSync(empty, { recursive: true, force: true });
});
