// tests/docs-url.test.cjs - the docs link has to be the docs URL.
//
// Three shapes are legitimate (subdomain, same-origin path, separate host with
// a path), and all three satisfy one rule: url === host + baseurl. The gate
// checks that rule and nothing else, so a real stamp whose docs live on a
// Pages org domain passes while a mismatched url fails.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = resolve(dirname(__filename), '..');
const CLI = join(REPO, 'bin', 'coreforge.mjs');
const GATE = join(REPO, 'lib/gates/check-docs-url.cjs');

function run(args) {
  return spawnSync(process.execPath, args, { cwd: REPO, encoding: 'utf8' });
}

function stamp(name = 'urlprobe', repo = 'dhaupin/urlprobe') {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-docsurl-'));
  const r = run([CLI, 'create', '--dir', dir, '--name', name, '--url', 'https://urlprobe.example.com', '--repo', repo]);
  assert.equal(r.status, 0, `create failed: ${r.stderr || r.stdout}`);
  return dir;
}

const gate = (dir) => run([GATE, '--root', dir]);

test('a stamped docs url is host + baseurl', () => {
  const dir = stamp();
  try {
    const r = gate(dir);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /DOCS URL: PASS/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a mismatched docs url fails, and a repaired one passes', () => {
  const dir = stamp();
  try {
    const cfg = join(dir, 'site.config.js');
    const src = readFileSync(cfg, 'utf8');
    const broken = src.replace(/(url:\s*'https:\/\/docs\.urlprobe\.example\.com\/urlprobe')/, "url: 'https://docs.urlprobe.example.com/elsewhere'");
    assert.notEqual(broken, src, 'fixture could not break the docs url');
    writeFileSync(cfg, broken);
    const bad = gate(dir);
    assert.notEqual(bad.status, 0, 'a mismatched docs url must fail');
    assert.match(bad.stderr + bad.stdout, /not docs\.host \+ docs\.baseurl/);

    writeFileSync(cfg, src);
    assert.equal(gate(dir).status, 0, 'the repaired url must pass');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('docs disabled is a clean pass', () => {
  const dir = stamp();
  try {
    const cfg = join(dir, 'site.config.js');
    const src = readFileSync(cfg, 'utf8');
    writeFileSync(cfg, src.replace(/enabled:\s*true/, 'enabled: false'));
    const r = gate(dir);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /docs disabled/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a repo slug is completed into an absolute URL, once', () => {
  const dir = stamp('urlprobe', 'dhaupin/sluggy');
  try {
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8');
    assert.match(cfg, /repo: 'https:\/\/github\.com\/dhaupin\/sluggy'/);
    const docs = readFileSync(join(dir, 'docs/_config.yml'), 'utf8');
    assert.match(docs, /^edit_url: https:\/\/github\.com\/dhaupin\/sluggy\/edit\/main\/docs$/m);
    assert.equal(gate(dir).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a display name with a space does not leak into a URL path', () => {
  const dir = stamp('Fresh Forge', 'dhaupin/freshforge');
  try {
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8');
    assert.match(cfg, /baseurl: '\/fresh-forge'/);
    assert.doesNotMatch(cfg, /\/Fresh Forge/);
    assert.equal(gate(dir).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
