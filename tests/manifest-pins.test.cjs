// tests/manifest-pins.test.cjs - the MANIFEST pin table's own battery.
//
// Both ways, per the house rule: the table must pass when it agrees with the
// lanes, and fail naming BOTH sides when it does not. The two failure shapes
// are different bugs - a table that lies about CI, and lanes that disagree with
// each other - so each gets its own fixture. Temp dirs, no network: the gate is
// spawned as a subprocess so the exit code is what CI sees.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');

const REPO_ROOT = resolve(dirname(__filename), '..');
const GATE = join(REPO_ROOT, 'lib', 'gates', 'check-manifest-pins.cjs');

const shellTest = (packstruct, crashtest, poststruct) => `jobs:
  a:
    steps:
      - run: npm install --no-save --no-audit --no-fund poststruct@${poststruct}
      - run: npm install --no-save --no-audit --no-fund packstruct@${packstruct}
      - run: npm install --no-save --no-audit --no-fund crashtest@${crashtest}
`;

const adopterTest = (packstruct, crashtest) => `jobs:
  a:
    steps:
      - run: npm install --no-save --no-audit --no-fund packstruct@${packstruct}
      - run: npm install --no-save --no-audit --no-fund crashtest@${crashtest}
`;

const docsDeploy = (freestruct) => `jobs:
  lane:
    uses: org/repo/.github/workflows/docs-lane.yml@abc
    with:
      freestruct-version: '${freestruct}'
`;

const manifest = (rows) => [
  '| engine     | pin | why |',
  '| ---------- | --- | --- |',
  ...rows.map(([name, version]) => `| ${name} | \`${version}\` (npm; test.yml) | why |`),
  '',
].join('\n');

function runGate(files) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-manifest-'));
  for (const [rel, body] of Object.entries(files)) {
    const p = join(root, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, body);
  }
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' });
  rmSync(root, { recursive: true, force: true });
  return res;
}

const AGREEING = {
  '.github/workflows/test.yml': shellTest('1.1.5', '1.4.0', '1.5.0'),
  'templates/adopter/.github/workflows/test.yml': adopterTest('1.1.5', '1.4.0'),
  '.github/workflows/docs-deploy.yml': docsDeploy('1.5.0'),
  'MANIFEST.md': manifest([['packstruct', '1.1.5'], ['crashtest', '1.4.0'], ['poststruct', '1.5.0'], ['freestruct', '1.5.0']]),
};

test('a table that agrees with every lane passes', () => {
  const res = runGate(AGREEING);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /PASS/);
});

test('a stale table row fails and names both sides', () => {
  const res = runGate({ ...AGREEING, 'MANIFEST.md': manifest([['packstruct', '1.1.0'], ['crashtest', '1.4.0'], ['poststruct', '1.5.0'], ['freestruct', '1.5.0']]) });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /MANIFEST\.md:3: packstruct says 1\.1\.0 but .*test\.yml:5 installs 1\.1\.5/);
});

test('lanes that disagree with each other fail, even when the table matches one', () => {
  const res = runGate({ ...AGREEING, 'templates/adopter/.github/workflows/test.yml': adopterTest('1.1.5', '1.3.0') });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /crashtest is pinned at more than one version/);
  assert.match(res.stderr, /1\.4\.0 vs .*adopter.*test\.yml:5 1\.3\.0/);
});

test('an engine a lane installs with no table row fails', () => {
  const res = runGate({ ...AGREEING, 'MANIFEST.md': manifest([['packstruct', '1.1.5'], ['crashtest', '1.4.0'], ['freestruct', '1.5.0']]) });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /poststruct is pinned by .* but MANIFEST\.md has no pin row/);
});

test('a table row no lane installs fails', () => {
  const res = runGate({ ...AGREEING, 'MANIFEST.md': manifest([['packstruct', '1.1.5'], ['crashtest', '1.4.0'], ['poststruct', '1.5.0'], ['freestruct', '1.5.0'], ['eyestruct', '1.5.0']]) });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /eyestruct has a pin row \(1\.5\.0\) but nothing pins it/);
});

test('a stamped site with no MANIFEST.md skips instead of failing', () => {
  const files = { ...AGREEING };
  delete files['MANIFEST.md'];
  const res = runGate(files);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /SKIP \(no MANIFEST\.md/);
});

// ---- the manifest is a pin source too -----------------------------------
// A tool the battery cannot run without is a devDependency, so `npm ci` is its
// install and a hand-run gets what CI gets. The receipt table has to read that
// declaration, or the row reads as an orphan the day the `--no-save` install
// leaves the lane - which is exactly what happened to packstruct.

const pkgJson = (deps) => `${JSON.stringify({ name: 'toy', version: '1.0.0', devDependencies: deps }, null, 2)}\n`;

test('a devDependency pin counts as a pin, with no lane install at all', () => {
  const res = runGate({
    'package.json': pkgJson({ packstruct: '1.1.5' }),
    '.github/workflows/test.yml': 'jobs:\n  a:\n    steps:\n      - run: npm run lint:packs\n',
    'MANIFEST.md': manifest([['packstruct', '1.1.5']]),
  });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /PASS/);
  assert.match(res.stdout, /1 manifest\(s\)/);
});

test('a pin in the landing web manifest counts as a pin', () => {
  const res = runGate({
    'web/package.json': pkgJson({ prestruct: '1.8.0' }),
    '.github/workflows/test.yml': 'jobs:\n  a:\n    steps:\n      - run: npm run build --prefix web\n',
    'MANIFEST.md': manifest([['prestruct', '1.8.0']]),
  });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /PASS/);
});

test('a devDependency that disagrees with the table fails naming both sides', () => {
  const res = runGate({
    'package.json': pkgJson({ packstruct: '1.1.4' }),
    '.github/workflows/test.yml': 'jobs:\n  a:\n    steps:\n      - run: npm run lint:packs\n',
    'MANIFEST.md': manifest([['packstruct', '1.1.5']]),
  });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /MANIFEST\.md:3: packstruct says 1\.1\.5 but package\.json:5 declares 1\.1\.4/);
});

test('the shell and the stamped site declaring different pins fail, even when the table matches one', () => {
  const res = runGate({
    'package.json': pkgJson({ poststruct: '1.6.0' }),
    'templates/adopter/package.json': pkgJson({ poststruct: '1.5.0' }),
    '.github/workflows/test.yml': 'jobs:\n  a:\n    steps:\n      - run: node lib/gates/check-shipped.cjs\n',
    'MANIFEST.md': manifest([['poststruct', '1.6.0']]),
  });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /poststruct is pinned at more than one version/);
  assert.match(res.stderr, /package\.json:5 1\.6\.0 vs .*adopter\/package\.json:5 1\.5\.0/);
});

test('a range in a manifest is a floor, not a pin, so the table is not asked for it', () => {
  const res = runGate({
    'package.json': pkgJson({ prestruct: '^1.3.0' }),
    '.github/workflows/test.yml': 'jobs:\n  a:\n    steps:\n      - run: npm run lint:packs\n',
    'MANIFEST.md': manifest([['packstruct', '1.1.5']]),
  });
  // prestruct is not a pin here, and packstruct has no source at all, so the
  // only finding is the orphan row - never a demand for a prestruct row.
  assert.equal(res.status, 1);
  assert.match(res.stderr, /packstruct has a pin row \(1\.1\.5\) but nothing pins it/);
  assert.ok(!/prestruct/.test(res.stderr), `a range must not become a pin claim: ${res.stderr}`);
});
