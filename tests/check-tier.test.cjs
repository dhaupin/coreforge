// tests/check-tier.test.cjs - the tiered tree gate.
//
// Two things are proven here, both for real (a temp stamp, no mocks):
//   1. a freshly stamped site is green - every tier-1 and tier-2 gate that
//      wakes on a fresh tree passes, so the floor is honest;
//   2. the tiers actually run the gates - a planted route drift that no
//      previous `coreforge check` could see now fails the run.
//
// Without (2) the tiering would be a comment: 34 gates reachable from a
// command that never executes them.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = resolve(dirname(__filename), '..');
const CLI = join(REPO, 'bin', 'coreforge.mjs');

function run(args, cwd = REPO) {
  return spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
}

function stamp() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-tier-'));
  const r = run([CLI, 'create', '--dir', dir, '--name', 'tierprobe', '--url', 'https://tierprobe.example.com', '--repo', 'dhaupin/tierprobe']);
  assert.equal(r.status, 0, `create failed: ${r.stderr || r.stdout}`);
  return dir;
}

test('a fresh stamp passes the tiered gate', () => {
  const dir = stamp();
  try {
    const r = run([CLI, 'check', dir]);
    assert.equal(r.status, 0, `fresh stamp failed the gate:\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /coreforge check: \d+ gate\(s\) ran, \d+ skipped/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the tiers run the gates: a planted route drift fails the check', () => {
  const dir = stamp();
  try {
    const cfg = join(dir, 'site.config.js');
    const src = readFileSync(cfg, 'utf8');
    const planted = src.replace(/routes:\s*\[/, "routes: [\n    { path: '/planted', meta: { title: 'Planted' } },");
    assert.notEqual(planted, src, 'fixture could not plant a route');
    writeFileSync(cfg, planted);
    const r = run([CLI, 'check', dir]);
    assert.notEqual(r.status, 0, 'a route drift must fail the gate');
    assert.match(r.stdout + r.stderr, /routes FAILED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
