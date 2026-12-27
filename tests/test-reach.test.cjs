// tests/test-reach.test.cjs - a test file that no runner reaches (coreforge#261).
//
// The shape this reproduces is mycelium's: a suite in a subdirectory, a
// `testpaths` that does not include it, and a bare `pytest` in CI - 29 tests
// collected zero times. The gate is conservative in one direction (an
// unparseable runner contributes no reach), so the allow header is proven too.

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve, dirname } = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = resolve(dirname(__filename), '..')
const GATE = join(REPO, 'lib', 'gates', 'check-test-reach.cjs')

function run(root) {
  const r = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  return { code: r.status, out: r.stdout + r.stderr }
}

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-reach-'))
  mkdirSync(join(dir, 'tests'), { recursive: true })
  mkdirSync(join(dir, 'integrations', 'sidecar'), { recursive: true })
  mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
  writeFileSync(join(dir, 'tests', 'test_a.py'), 'def test_a():\n    assert True\n')
  writeFileSync(join(dir, 'integrations', 'sidecar', 'test_sidecar.py'), 'def test_b():\n    assert True\n')
  writeFileSync(join(dir, 'pyproject.toml'), '[tool.pytest.ini_options]\ntestpaths = ["tests"]\n')
  writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'), 'name: ci\njobs:\n  t:\n    steps:\n      - run: python -m pytest -q\n')
  return dir
}

test('a suite outside pytest testpaths is unreachable, and named', () => {
  const dir = fixture()
  try {
    const r = run(dir)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /TEST REACH: FAIL \(1 test file/, r.out)
    assert.match(r.out, /integrations\/sidecar\/test_sidecar\.py:1/, r.out)
    assert.doesNotMatch(r.out, /tests\/test_a\.py:1/, 'the collected suite is reached')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a node test outside the glob is unreachable, and a header allow clears it', () => {
  const dir = fixture()
  try {
    mkdirSync(join(dir, 'js'), { recursive: true })
    writeFileSync(join(dir, 'js', 'orphan.test.mjs'), '// orphan\n')
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'node --test tests/*.test.mjs' } }))
    const first = run(dir)
    assert.equal(first.code, 1, first.out)
    assert.match(first.out, /js\/orphan\.test\.mjs:1/, first.out)

    writeFileSync(join(dir, 'js', 'orphan.test.mjs'), '// test-reach: allow - run by hand, deliberately\n')
    const second = run(dir)
    // the python leg is still unreachable; the allowed node file is gone
    assert.doesNotMatch(second.out, /js\/orphan\.test\.mjs/, second.out)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a bare node invocation reaches the test file it names', () => {
  const dir = fixture()
  try {
    mkdirSync(join(dir, 'scripts'), { recursive: true })
    writeFileSync(join(dir, 'scripts', 'check.test.cjs'), '// reached by a bare node step\n')
    writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'),
      'name: ci\njobs:\n  t:\n    steps:\n      - run: node scripts/check.test.cjs\n      - run: python -m pytest -q\n')
    const r = run(dir)
    assert.match(r.out, /TEST REACH: FAIL \(1 test file/, r.out)
    assert.doesNotMatch(r.out, /scripts\/check\.test\.cjs:1/, r.out)
    assert.match(r.out, /test_sidecar\.py/, r.out)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a glob runner reaches what it matches, and npm test is expanded', () => {
  const dir = fixture()
  try {
    mkdirSync(join(dir, 'js'), { recursive: true })
    writeFileSync(join(dir, 'js', 'a.test.mjs'), '// reached\n')
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'node --test js/*.test.mjs' } }))
    // both runners stay: the point is that `npm test` expands to the glob
    writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'), 'name: ci\njobs:\n  t:\n    steps:\n      - run: npm test\n      - run: python -m pytest -q\n')
    const r = run(dir)
    // only the python sidecar is unreachable now
    assert.match(r.out, /TEST REACH: FAIL \(1 test file/, r.out)
    assert.match(r.out, /test_sidecar\.py/, r.out)
    assert.doesNotMatch(r.out, /js\/a\.test\.mjs/, r.out)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a bare vitest run reaches the default include, so a workspace suite is not orphaned', () => {
  const dir = fixture()
  try {
    mkdirSync(join(dir, 'lib', 'api', 'src'), { recursive: true })
    writeFileSync(join(dir, 'lib', 'api', 'src', 'index.test.ts'), '// reached\n')
    writeFileSync(join(dir, 'lib', 'api', 'src', 'index.ts'), '// not a test\n')
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'vitest --run' } }))
    writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'), 'name: ci\njobs:\n  t:\n    steps:\n      - run: npm test\n      - run: python -m pytest -q\n')
    const r = run(dir)
    assert.doesNotMatch(r.out, /lib\/api\/src\/index\.test\.ts/, r.out)
    assert.doesNotMatch(r.out, /index\.ts:1/, r.out)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a positional vitest path narrows the reach to that path', () => {
  const dir = fixture()
  try {
    mkdirSync(join(dir, 'lib', 'api', 'src'), { recursive: true })
    mkdirSync(join(dir, 'lib', 'web', 'src'), { recursive: true })
    writeFileSync(join(dir, 'lib', 'api', 'src', 'index.test.ts'), '// reached\n')
    writeFileSync(join(dir, 'lib', 'web', 'src', 'index.test.ts'), '// orphaned\n')
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'vitest --run lib/api' } }))
    writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'), 'name: ci\njobs:\n  t:\n    steps:\n      - run: npm test\n      - run: python -m pytest -q\n')
    const r = run(dir)
    assert.match(r.out, /lib\/web\/src\/index\.test\.ts/, r.out)
    assert.doesNotMatch(r.out, /lib\/api\/src\/index\.test\.ts/, r.out)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
