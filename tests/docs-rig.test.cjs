// tests/docs-rig.test.cjs - the docs footer and heading anchors.
//
// Three behaviours, and each has a way to be wrong:
//   - "Edit this page" must be GUARDED, so a tree with no repo renders no
//     dead link;
//   - the link target must be derived from the repo (sync), not hand-written;
//   - heading permalinks must only touch headings that already have an id.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join, dirname, resolve } = require('node:path');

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
  assert.equal(edit[1], `${repo[1].replace(/\.git$/, '').replace(/\/+$/, '')}/edit/main`);
});

test('heading permalinks only touch headings with an id', () => {
  assert.match(LAYOUT, /h2\[id\], \.main h3\[id\]/);
  assert.match(LAYOUT, /a\.href = '#' \+ h\.id/);
  assert.match(LAYOUT, /\.heading-anchor/);
});
