// tests/gate-registry.test.cjs - one gate registry, and CI runs it.
//
// The shell had two lists: the tiered array in `bin/coreforge.mjs` (what an
// adopter's `coreforge check` runs) and the hand-written chain in
// `package.json`'s `check` script (what this repo's CI runs). A gate added to
// one was invisible to the other - `check-nav` and `check-meta` landed in the
// tiered flow and CI would never have run them, and `check-profile` sat in
// tier 3 so no adopter ran it at all.
//
// Two rules, both checkable:
//   1. every file in lib/gates/ is reachable from the tiered registry (one
//      source), except the census tools named below, which answer a question
//      rather than gate a build;
//   2. every tier-1 and tier-2 gate is reachable from the CI surface (the
//      `check` and `lint:docs` scripts, expanded through their `npm run`
//      references, plus the workflow's explicit gate steps).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join, dirname, resolve } = require('node:path');

const REPO = resolve(dirname(__filename), '..');
const pkg = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8'));
const bin = readFileSync(join(REPO, 'bin', 'coreforge.mjs'), 'utf8');
const workflow = readFileSync(join(REPO, '.github', 'workflows', 'test.yml'), 'utf8');

// Tools that answer a question (a census, a fork report) and always exit 0.
const NOT_A_GATE = new Set(['shell-fork.cjs']);

const legs = [...bin.matchAll(/\['gates\/([\w.-]+)',\s*'[^']*',\s*(\d)/g)].map((m) => ({ file: m[1], tier: Number(m[2]) }));
const registry = new Set(legs.map((l) => l.file));

function expand(name, seen = new Set()) {
  if (seen.has(name)) return '';
  seen.add(name);
  const body = pkg.scripts[name] || '';
  return [body, ...[...body.matchAll(/npm run ([\w:-]+)/g)].map((m) => expand(m[1], seen))].join(' ');
}

const ciSurface = [expand('check'), expand('lint:docs'), workflow].join(' ');

test('every gate file is reachable from the tiered registry', () => {
  const files = readdirSync(join(REPO, 'lib', 'gates')).filter((f) => /\.(cjs|mjs)$/.test(f));
  const orphans = files.filter((f) => !registry.has(f) && !NOT_A_GATE.has(f));
  assert.deepEqual(orphans, [], `gate(s) no tiered check can run: ${orphans.join(', ')}`);
});

test('every tier-1 and tier-2 gate runs in CI', () => {
  const missing = legs
    .filter((l) => l.tier <= 2)
    .filter((l) => !ciSurface.includes(l.file))
    .map((l) => l.file);
  assert.deepEqual(missing, [], `gate(s) CI never runs: ${missing.join(', ')}`);
});
