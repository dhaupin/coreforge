// tests/check-nav.test.cjs - the nav gate, both ways, on a real stamp.
//
// The gate exists because monoforge and packstruct shipped a `Kit` nav entry
// with no `/kit` route, so every baked page carried a 404. A fresh stamp must
// pass (the template's nav and routes agree), and a planted link with no route
// must fail naming the label and the target.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = resolve(dirname(__filename), '..');
const CLI = join(REPO, 'bin', 'coreforge.mjs');
const GATE = join(REPO, 'lib', 'gates', 'check-nav.cjs');

const run = (args, cwd = REPO) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });

function stamp() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-nav-'));
  const r = run([CLI, 'create', '--dir', dir, '--name', 'navprobe', '--url', 'https://navprobe.example.com', '--repo', 'dhaupin/navprobe']);
  assert.equal(r.status, 0, `create failed: ${r.stderr || r.stdout}`);
  return dir;
}

test('a fresh stamp has no nav link without a route', () => {
  const dir = stamp();
  try {
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /NAV: PASS \(\d+ internal link/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a nav entry with no route fails, naming the label and the target', () => {
  const dir = stamp();
  try {
    const cfg = join(dir, 'site.config.js');
    const src = readFileSync(cfg, 'utf8');
    const planted = src.replace(/nav:\s*\[/, "nav: [\n    { label: 'Ghost', to: '/ghost', group: 'site' },");
    assert.notEqual(planted, src, 'fixture could not plant a nav entry');
    writeFileSync(cfg, planted);
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /NAV: FAIL/);
    assert.match(r.stderr, /nav: "Ghost" -> \/ghost has no route/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a footer link with no route fails too (footerExtras render on every page)', () => {
  const dir = stamp();
  try {
    const cfg = join(dir, 'site.config.js');
    const src = readFileSync(cfg, 'utf8');
    const planted = src.replace(/footerExtras:\s*\[/, "footerExtras: [\n    { label: 'Imprint', href: '/imprint' },");
    assert.notEqual(planted, src, 'fixture could not plant a footer entry');
    writeFileSync(cfg, planted);
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /footerExtras: "Imprint" -> \/imprint has no route/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a docs nav entry with no page fails, naming the label and the target (#351)', () => {
  // The docs menu renders on every docs page from site.data.nav, and nothing
  // read docs/_data/nav.yml: a dead entry passed check, sync:check, and doctor,
  // and an unparseable one passed them too while Jekyll refused the build.
  const dir = stamp();
  try {
    const file = join(dir, 'docs', '_data', 'nav.yml');
    writeFileSync(file, readFileSync(file, 'utf8') + '\n- title: Ghost\n  items:\n  - title: Dropped\n    url: /no-such-page/\n');
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /docs nav: "Dropped" -> \/no-such-page\/ has no page in docs\//);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('docs.enabled:false leaves an app-owned docs nav alone', () => {
  const dir = stamp();
  try {
    const cfg = join(dir, 'site.config.js');
    const src = readFileSync(cfg, 'utf8');
    const off = src.replace('docs: {\n    enabled: true,', 'docs: {\n    enabled: false,');
    assert.notEqual(off, src, 'fixture could not switch docs off');
    writeFileSync(cfg, off);
    writeFileSync(join(dir, 'docs', '_data', 'nav.yml'), 'items: [\n');
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /NAV: PASS/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an external app owns its nav vocabulary, even with a stale shell route list', () => {
  const dir = stamp();
  try {
    const cfg = join(dir, 'site.config.js');
    const src = readFileSync(cfg, 'utf8');
    const external = src
      .replace(/web:\s*\{\s*mode:\s*'shell',?\s*\},?/, "web: { mode: 'external', root: '.' },")
      .replace(/nav:\s*\[/, "nav: [\n    { label: 'App-only', to: '/app-only' },");
    assert.notEqual(external, src, 'fixture could not switch to an external app');
    writeFileSync(cfg, external);
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /the app owns its route table/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a docs nav.yml that does not parse fails instead of passing the battery (#351)', () => {
  const dir = stamp();
  try {
    writeFileSync(join(dir, 'docs', '_data', 'nav.yml'), 'items: [\n');
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /docs\/_data\/nav\.yml does not parse/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
