// tests/check-changelog-packages.test.cjs - a nested package's release needs a
// receipt of its own.
//
// `release.packages` ships one tag per package, so the changelog gate grades N
// claims, not one. Before this, a nested package could publish on
// `<name>@<version>` with no notes while the gate passed, because it read the
// root package.json and the root CHANGELOG.md and nothing else.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = resolve(dirname(__filename), '..');
const GATE = join(REPO, 'lib/gates/check-changelog.cjs');

const rootChangelog = (extra = '') =>
  `# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - 2026-01-01\n\n### Fixed: a real bug (#326)\n${extra}`;

function plant(dir, rel, body) {
  const abs = join(dir, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, body);
}

// One tree, one nested package. `own` and `heading` pick the receipt shape; both
// absent is the silent failure this gate exists for.
function fixture({ own = false, heading = null, nestedVersion = '2.0.0', files = ['CHANGELOG.md'] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-changelog-'));
  plant(dir, 'package.json', JSON.stringify({ name: 'fixture', version: '1.0.0', files: ['CHANGELOG.md'] }, null, 2));
  plant(dir, 'CHANGELOG.md', rootChangelog(heading ? `\n## [${heading}] - 2026-02-01\n` : ''));
  plant(
    dir,
    'release.config.json',
    JSON.stringify({ publishers: ['npm'], packages: [{ dir: 'packages/one' }] }, null, 2),
  );
  plant(
    dir,
    'packages/one/package.json',
    JSON.stringify({ name: '@x/one', version: nestedVersion, files }, null, 2),
  );
  if (own) {
    plant(
      dir,
      'packages/one/CHANGELOG.md',
      `# Changelog\n\n## [Unreleased]\n\n## [${nestedVersion}] - 2026-02-01\n`,
    );
  }
  return dir;
}

const gate = (dir) => spawnSync(process.execPath, [GATE, '--root', dir], { encoding: 'utf8' });

function withFixture(opts, fn) {
  const dir = fixture(opts);
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a nested package with no receipt fails, and names the dir and the version', () => {
  withFixture({}, (dir) => {
    const r = gate(dir);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /CHANGELOG: FAIL/);
    assert.match(r.stdout, /packages\/one ships @x\/one@2\.0\.0 with no receipt/);
  });
});

test('a heading in the root changelog is a receipt', () => {
  withFixture({ heading: '@x/one@2.0.0' }, (dir) => {
    const r = gate(dir);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /CHANGELOG: PASS/);
    assert.match(r.stdout, /1 package receipt\(s\)/);
  });
});

test('a changelog in the package dir is a receipt, graded by the same rules', () => {
  withFixture({ own: true }, (dir) => {
    const r = gate(dir);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /1 package receipt\(s\)/);
  });
});

test('a package changelog missing from that package files fails', () => {
  withFixture({ own: true, files: ['dist'] }, (dir) => {
    const r = gate(dir);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /packages\/one\/package\.json: "files" does not carry CHANGELOG\.md/);
  });
});

test('a nested bump with no receipt for the new version fails', () => {
  withFixture({ heading: '@x/one@2.0.0', nestedVersion: '2.0.1' }, (dir) => {
    const r = gate(dir);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /@x\/one@2\.0\.1 with no receipt/);
  });
});

test('two receipts for one release is refused, not silently accepted', () => {
  withFixture({ own: true, heading: '@x/one@2.0.0' }, (dir) => {
    const r = gate(dir);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /carries two receipts/);
  });
});

test('a tree that declares no packages is graded exactly as before', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-changelog-'));
  try {
    plant(dir, 'package.json', JSON.stringify({ name: 'fixture', version: '1.0.0', files: ['CHANGELOG.md'] }));
    plant(dir, 'CHANGELOG.md', rootChangelog());
    const r = gate(dir);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /CHANGELOG: PASS \(\[1\.0\.0\]/);
    assert.doesNotMatch(r.stdout, /package receipt/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
