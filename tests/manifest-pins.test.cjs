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
  assert.match(res.stderr, /crashtest is installed at more than one version/);
  assert.match(res.stderr, /1\.4\.0 vs .*adopter.*test\.yml:5 1\.3\.0/);
});

test('an engine a lane installs with no table row fails', () => {
  const res = runGate({ ...AGREEING, 'MANIFEST.md': manifest([['packstruct', '1.1.5'], ['crashtest', '1.4.0'], ['freestruct', '1.5.0']]) });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /poststruct is installed by a lane .* but MANIFEST\.md has no pin row/);
});

test('a table row no lane installs fails', () => {
  const res = runGate({ ...AGREEING, 'MANIFEST.md': manifest([['packstruct', '1.1.5'], ['crashtest', '1.4.0'], ['poststruct', '1.5.0'], ['freestruct', '1.5.0'], ['eyestruct', '1.5.0']]) });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /eyestruct has a pin row \(1\.5\.0\) but no lane installs it/);
});

test('a stamped site with no MANIFEST.md skips instead of failing', () => {
  const files = { ...AGREEING };
  delete files['MANIFEST.md'];
  const res = runGate(files);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /SKIP \(no MANIFEST\.md/);
});
