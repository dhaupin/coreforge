// tests/check-meta.test.cjs - the description window, at config time.
//
// poststruct refuses a baked description outside 70-165 chars, and the shell
// arms it at max-warnings 0, so govstruct's 50-char terms description failed
// the build with a message about HTML. This gate reads the same window from
// site.config.js so the failure names the config.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = resolve(dirname(__filename), '..');
const CLI = join(REPO, 'bin', 'coreforge.mjs');
const GATE = join(REPO, 'lib', 'gates', 'check-meta.cjs');

const run = (args, cwd = REPO) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });

function stamp() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-meta-'));
  const r = run([CLI, 'create', '--dir', dir, '--name', 'metaprobe', '--url', 'https://metaprobe.example.com', '--repo', 'dhaupin/metaprobe']);
  assert.equal(r.status, 0, `create failed: ${r.stderr || r.stdout}`);
  return dir;
}

test('a fresh stamp declares descriptions inside the window', () => {
  const dir = stamp();
  try {
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /META: PASS/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a short route description fails, naming the route and the length', () => {
  const dir = stamp();
  try {
    const cfg = join(dir, 'site.config.js');
    const src = readFileSync(cfg, 'utf8');
    const planted = src.replace(/description: 'Terms of use for the[^']*'/, "description: 'Terms of use.'");
    assert.notEqual(planted, src, 'fixture could not plant a description');
    writeFileSync(cfg, planted);
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /routes \/terms\.meta\.description: description 13 chars/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a long site description fails', () => {
  const dir = stamp();
  try {
    const cfg = join(dir, 'site.config.js');
    const src = readFileSync(cfg, 'utf8');
    const planted = src.replace(/description:\s*'[^']*'/, `description: '${'x'.repeat(200)}'`);
    assert.notEqual(planted, src, 'fixture could not plant a description');
    writeFileSync(cfg, planted);
    const r = run([GATE, '--root', dir]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /site\.description: description 200 chars/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
