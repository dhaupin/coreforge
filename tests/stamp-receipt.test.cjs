// tests/stamp-receipt.test.cjs - the dogfood receipt's own battery.
//
// Both ways: a receipt at the tree's version passes, a receipt naming an older
// version fails and names both numbers plus the remedy, and a stamped site (no
// MANIFEST.md) skips rather than inheriting a law about this shell's receipt.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');

const REPO_ROOT = resolve(dirname(__filename), '..');
const GATE = join(REPO_ROOT, 'lib', 'gates', 'check-stamp-receipt.cjs');

function runGate(files) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-stamp-'));
  for (const [rel, body] of Object.entries(files)) {
    const p = join(root, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, typeof body === 'string' ? body : JSON.stringify(body, null, 2) + '\n');
  }
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' });
  rmSync(root, { recursive: true, force: true });
  return res;
}

const shell = (version, stampVersion) => ({
  'MANIFEST.md': '| engine | pin | why |\n',
  'package.json': { name: 'coreforge', version },
  '.coreforge/stamp.json': { coreforge: stampVersion, files: { 'a.txt': 'deadbeef' } },
});

test('a receipt at the tree version passes', () => {
  const res = runGate(shell('1.3.2', '1.3.2'));
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /PASS \(the dogfood receipt is at 1\.3\.2, 1 file/);
});

test('a receipt behind the tree fails, names both numbers and the remedy', () => {
  const res = runGate(shell('1.3.3', '1.1.8'));
  assert.equal(res.status, 1);
  assert.match(res.stderr, /stamp\.json:2 says 1\.1\.8 but package\.json is 1\.3\.3/);
  assert.match(res.stderr, /update --adopt/);
});

test('a shell with no receipt at all fails', () => {
  const files = shell('1.3.2', '1.3.2');
  delete files['.coreforge/stamp.json'];
  const res = runGate(files);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /stamp\.json is missing/);
});

test('a stamped site with no MANIFEST.md skips', () => {
  const res = runGate({ 'package.json': { name: 'their-site', version: '0.1.0' } });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /SKIP \(no MANIFEST\.md/);
});

test('a non-coreforge tree that keeps its own MANIFEST skips too', () => {
  // MANIFEST.md is not proof the tree IS this shell: a factory that adopted the
  // shell keeps its own receipt naming the coreforge it installed (monoforge).
  const res = runGate({
    'MANIFEST.md': '| engine | pin | why |\n',
    'package.json': { name: 'monoforge', version: '1.2.1' },
    '.coreforge/stamp.json': { coreforge: '1.10.5', files: {} },
  });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /SKIP \(package monoforge is not coreforge/);
});
