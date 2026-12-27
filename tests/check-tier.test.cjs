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

test('the brand census runs in the plain gate: a planted identity literal fails it', () => {
  const dir = stamp();
  try {
    const nav = join(dir, 'web', 'src', 'components', 'Nav.jsx');
    const src = readFileSync(nav, 'utf8');
    // The stamp's own name, hardcoded where the shell reads the identity from
    // site.config.js. Tier 3 meant an adopter's CI never asked - the dogfood's
    // own check script did, so the law graded the tree that cannot rebrand and
    // skipped every tree that can.
    writeFileSync(nav, `${src}\nexport const plantedBrand = 'tierprobe'\n`);
    const r = run([CLI, 'check', dir]);
    assert.notEqual(r.status, 0, 'an identity literal in a structural surface must fail the plain gate');
    assert.match(r.stdout + r.stderr, /brand census FAILED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A product repo that took the a la carte lane has no site.config.js and never
// will. `coreforge check` used to fail four site gates about that missing file,
// so the one tree that declares a lane could not run the gate that judges it.
test('a la carte tree runs the lane gate and skips the site gates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-bare-'));
  try {
    writeFileSync(join(dir, 'package.json'), '{"name":"bare","version":"1.0.0","private":false}\n');
    const declare = run([CLI, 'publish', 'declare', '--publishes', 'npm', dir]);
    assert.equal(declare.status, 0, declare.stdout + declare.stderr);
    const res = run([CLI, 'check', dir]);
    const out = res.stdout + res.stderr;
    assert.equal(res.status, 0, out);
    assert.match(out, /RELEASE LANE: PASS/, out);
    assert.match(out, /no site\.config\.js - the site gates are skipped/, out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ...but a tree that WAS stamped keeps the question: its receipt is the evidence
// that it should have an identity, so a vanished site.config.js still reds.
test('a stamped tree that lost its site.config.js still fails the site gates', () => {
  const dir = stamp();
  try {
    rmSync(join(dir, 'site.config.js'));
    const res = run([CLI, 'check', dir]);
    const out = res.stdout + res.stderr;
    assert.notEqual(res.status, 0, out);
    assert.match(out, /not a stamped site/, out);
    const build = run([CLI, 'build', dir]);
    const bout = build.stdout + build.stderr;
    assert.notEqual(build.status, 0, bout);
    assert.match(bout, /has a coreforge stamp but no site\.config\.js/, bout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
