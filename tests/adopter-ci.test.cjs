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
