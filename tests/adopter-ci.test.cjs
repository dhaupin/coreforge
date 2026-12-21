// tests/adopter-ci.test.cjs - the stamped lane has to run the tree gate.
//
// The gate exists (34 of them, tiered) but a workflow that never calls it
// leaves an adopter green while its tree drifts. This asserts the stamped
// lane invokes `coreforge check`, and that it does so after the build, so the
// dist-reading gates have something to read. Both ways: a lane without the
// step must be reported missing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join, dirname, resolve } = require('node:path');
const yaml = require('js-yaml');

const REPO = resolve(dirname(__filename), '..');
const LANE = join(REPO, 'templates/adopter/.github/workflows/test.yml');

function steps(workflowText) {
  const doc = yaml.load(workflowText);
  return Object.values(doc.jobs).flatMap((job) => job.steps || []);
}

function indexOfStep(stepsList, needle) {
  return stepsList.findIndex((s) => typeof s.run === 'string' && s.run.includes(needle));
}

test('the stamped lane runs coreforge check', () => {
  const list = steps(readFileSync(LANE, 'utf8'));
  const check = indexOfStep(list, 'coreforge check');
  assert.notEqual(check, -1, 'the stamped lane never invokes coreforge check');
  const build = indexOfStep(list, 'npm run build --prefix web');
  assert.notEqual(build, -1, 'the stamped lane no longer builds the web surface');
  assert.ok(check > build, 'the tree gate must run after the build, not before');
});

test('a lane without the tree gate reads as missing', () => {
  const list = steps('jobs:\n  test:\n    steps:\n      - name: x\n        run: npm test\n');
  assert.equal(indexOfStep(list, 'coreforge check'), -1);
});

// A docs-only stamp keeps web/src/shared/ (the docs half projects it) and no
// web/package.json, so every app-surface step in this lane died with an npm
// ENOENT on the adopter's first push. The guard is the same hashFiles idiom the
// optional tools already use.
test('the app-surface steps are guarded - a docs-only stamp has no web/package.json', () => {
  const list = steps(readFileSync(LANE, 'utf8'));
  for (const name of ['Install web deps', 'Web build (prestruct prerender)']) {
    const step = list.find((s) => s.name === name);
    assert.ok(step, `the lane no longer has the "${name}" step`);
    assert.match(String(step.if || ''), /hashFiles\('web\/package\.json'\) != ''/, `"${name}" runs on a tree with no web/package.json`);
  }
});

// A tree with packages under lib/ was green while its code did not typecheck:
// vitest strips types without checking them, and the only tsc ran in
// prepublishOnly - on the tag, on the runner. The stamped lane now builds the
// packages and runs the tree's own release rehearsal, both arm-gated on
// lib/*/package.json so a tree without packages keeps a green battery.
test('the stamped battery compiles the packages and rehearses the cut', () => {
  const all = steps(readFileSync(LANE, 'utf8'));
  for (const [name, run] of [
    ['Build the packages', /npm run build:lib/],
    ['Release rehearsal', /npm run release:check/],
  ]) {
    const step = all.find((s) => String(s.name || '').startsWith(name));
    assert.ok(step, `the stamped lane has no "${name}" step`);
    assert.match(String(step.run), run);
    assert.match(String(step.if), /hashFiles\('lib\/\*\/package\.json'\)/, `${name} must arm-gate on lib packages`);
  }
});


// A promotion PR's head IS staging, and the push trigger already runs the same
// tree - so one commit produced four runs (two events x two lanes) and every
// job appeared twice in the PR's check list (#383). The guard keeps the PR
// trigger for real PRs and for a fork whose branch happens to be called
// staging, which is why the repo half of the test is part of the receipt.
test('a PR whose head is this repo\'s staging does not run the lane twice (#383)', () => {
  const lanes = [
    LANE,
    join(REPO, '.github/workflows/test.yml'),
    join(REPO, '.github/workflows/docs-deploy.yml'),
    join(REPO, 'templates/site/.github/workflows/docs-deploy.yml'),
  ];
  for (const lane of lanes) {
    const doc = yaml.load(readFileSync(lane, 'utf8'));
    // js-yaml reads the bare key `on:` as boolean true (YAML 1.1).
    const triggers = doc.on || doc[true] || {};
    assert.ok('pull_request' in triggers, `${lane} lost its pull_request trigger (#339)`);
    for (const [id, job] of Object.entries(doc.jobs)) {
      const cond = String(job.if || '');
      assert.match(cond, /github\.event_name == 'push'/, `${lane} job ${id} has no dedupe guard`);
      assert.match(cond, /pull_request\.head\.repo\.full_name == github\.repository/, `${lane} job ${id} would skip a fork's staging PR`);
      assert.match(cond, /pull_request\.head\.ref == 'staging'/, `${lane} job ${id} does not name the head it dedupes`);
    }
  }
});
