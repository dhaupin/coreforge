// tests/docs-rig.test.cjs - the docs footer and heading anchors.
//
// Three behaviours, and each has a way to be wrong:
//   - "Edit this page" must be GUARDED, so a tree with no repo renders no
//     dead link;
//   - the link target must be derived from the repo (sync), not hand-written;
//   - heading permalinks must only touch headings that already have an id.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join, dirname, resolve } = require('node:path');
const { tmpdir } = require('node:os');
const { spawnSync } = require('node:child_process');

const REPO = resolve(dirname(__filename), '..');
const LAYOUT = readFileSync(join(REPO, 'docs/_layouts/default.html'), 'utf8');
const CONFIG = readFileSync(join(REPO, 'docs/_config.yml'), 'utf8');

const EDIT_GUARD = /\{%-?\s*if site\.edit_url\s*-?%\}\s*\n\s*<a[^>]*page\.path/;
const UPDATED_GUARD = /\{%-?\s*if doc_updated\s*%\}/;

test('the edit link is guarded and points at page.path', () => {
  assert.match(LAYOUT, EDIT_GUARD, 'the edit link must sit inside {% if site.edit_url %}');
  // both ways: the same check must fail once the guard is removed
  const unguarded = LAYOUT.replace(/\{%-?\s*if site\.edit_url\s*-?%\}/, '');
  assert.doesNotMatch(unguarded, EDIT_GUARD);
});

test('the last-updated line renders nothing without metadata', () => {
  assert.match(LAYOUT, /site\.data\.updated\[page\.path\]/);
  assert.match(LAYOUT, UPDATED_GUARD);
});

test('edit_url is derived from the repo', () => {
  const repo = CONFIG.match(/^repo:\s*"?([^"\n]+)"?$/m);
  assert.ok(repo, 'the docs config no longer carries repo:');
  const edit = CONFIG.match(/^edit_url:\s*"?([^"\n]*)"?$/m);
  assert.ok(edit, 'the docs config no longer carries edit_url:');
  assert.equal(edit[1], `${repo[1].replace(/\.git$/, '').replace(/\/+$/, '')}/edit/main/docs`);
});

test('heading permalinks only touch headings with an id', () => {
  assert.match(LAYOUT, /h2\[id\], \.main h3\[id\]/);
  assert.match(LAYOUT, /a\.href = '#' \+ h\.id/);
  assert.match(LAYOUT, /\.heading-anchor/);
});

test('docs search treats the query, result title, and URL as data, not markup', () => {
  // The search modal writes into innerHTML. The query is free text and the
  // pagefind payload comes from indexed page content, so neither may be
  // interpolated as HTML; the excerpt keeps only its <mark> highlight.
  assert.match(LAYOUT, /function message\(text\)/)
  assert.match(LAYOUT, /div\.textContent = text/)
  assert.match(LAYOUT, /title\.textContent = \(data\.meta && data\.meta\.title\)/)
  assert.match(LAYOUT, /href\.origin !== window\.location\.origin/)
  assert.match(LAYOUT, /excerptNode\(data\.excerpt\)/)
  assert.doesNotMatch(LAYOUT, /Searching for "\s*\+\s*q\s*\+\s*"/)
  assert.doesNotMatch(LAYOUT, /No results for "\s*\+\s*q\s*\+\s*"/)
  assert.doesNotMatch(LAYOUT, /html \+= '<div class="search-result-title">'/)
})

test('a repo slug still yields an absolute edit link', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-edit-'));
  try {
    const r = spawnSync(process.execPath, [join(REPO, 'bin/coreforge.mjs'), 'create', '--dir', dir,
      '--name', 'slugprobe', '--url', 'https://slugprobe.example.com', '--repo', 'dhaupin/slugprobe'],
      { cwd: REPO, encoding: 'utf8' });
    assert.equal(r.status, 0, `create failed: ${r.stderr || r.stdout}`);
    const cfg = readFileSync(join(dir, 'docs/_config.yml'), 'utf8');
    const edit = cfg.match(/^edit_url:\s*"?([^"\n]*)"?$/m);
    assert.ok(edit, 'no edit_url in the generated docs config');
    assert.equal(edit[1], 'https://github.com/dhaupin/slugprobe/edit/main/docs');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
