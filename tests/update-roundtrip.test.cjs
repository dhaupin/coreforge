'use strict'

// tests/update-roundtrip.test.cjs - a fresh stamp is a fixed point of update.
//
// `update` re-renders the template with THIS site's identity and compares. If
// the render does not reproduce the stamp, an adopter's first update reports
// work that is not there - and, for site.config.js, does it: it writes the
// re-render over the identity they authored. A root mount (`docs.baseurl: ''`)
// was the case that broke, because `cfg.docs.baseurl || '/<name>'` read a real
// empty answer as a missing one. Every root-mounted site (the custom-domain
// case) had its baseurl rewritten to /<name> and every internal docs link
// rewritten with it, and the tree then failed sync on the stale docs.url.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const ROOT = resolve(__dirname, '..')
const CLI = join(ROOT, 'bin/coreforge.mjs')

function stamp(docsBaseurl, docsUrl) {
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-update-')), 'site')
  const res = spawnSync(
    process.execPath,
    [CLI, 'create', '--dir', dir, '--name', 'qasite', '--url', 'https://qasite.example.com', '--repo', 'qasite/qasite',
      '--author', 'QA Bot', '--npm', 'qasite', '--tagline', 'A QA site',
      '--description', 'A QA site stamped from the shell template to prove the whole ladder runs end to end.',
      '--docsHost', 'https://docs.qasite.example.com', '--docsUrl', docsUrl, '--docsBaseurl', docsBaseurl],
    { encoding: 'utf8' },
  )
  return { dir, res }
}

const update = (dir, ...args) =>
  spawnSync(process.execPath, [CLI, 'update', ...args, dir], { cwd: dir, encoding: 'utf8' })

for (const [label, baseurl, url] of [
  ['a root mount', '', 'https://docs.qasite.example.com'],
  ['a deploy path', '/docs', 'https://docs.qasite.example.com/docs'],
]) {
  test(`a fresh stamp under ${label} is up to date on the first update --check`, () => {
    const { dir, res } = stamp(baseurl, url)
    try {
      assert.equal(res.status, 0, res.stdout + res.stderr)
      const check = update(dir, '--check')
      const out = check.stdout + check.stderr
      assert.equal(check.status, 0, out)
      assert.match(out, /up to date/, out)
      assert.doesNotMatch(out, /^updated:/m, `a fresh stamp reported work: ${out}`)
      assert.doesNotMatch(out, /^conflicts:/m, out)
      // The identity the adopter answered is still the identity on disk.
      const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
      assert.match(cfg, new RegExp(`baseurl: '${baseurl}'`), cfg.slice(cfg.indexOf('docs:')))
    } finally {
      rmSync(join(dir, '..'), { recursive: true, force: true })
    }
  })
}

test('update does not rewrite a root-mounted identity, and sync still agrees', () => {
  const { dir, res } = stamp('', 'https://docs.qasite.example.com')
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const before = readFileSync(join(dir, 'site.config.js'), 'utf8')
    const run = update(dir)
    assert.equal(run.status, 0, run.stdout + run.stderr)
    assert.equal(readFileSync(join(dir, 'site.config.js'), 'utf8'), before, 'update rewrote site.config.js')
    const sync = spawnSync(process.execPath, [CLI, 'sync', '--check', dir], { cwd: dir, encoding: 'utf8' })
    assert.equal(sync.status, 0, sync.stdout + sync.stderr)
    // The stamped docs links carry no prefix on a root mount.
    const why = readFileSync(join(dir, 'docs/why.md'), 'utf8')
    assert.match(why, /\]\(\/what\/\)/, why)
    assert.doesNotMatch(why, /\/qasite\//, 'a root-mounted link grew the site name')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('update on a deploy-path stamp keeps the prefix in its links', () => {
  const { dir, res } = stamp('/docs', 'https://docs.qasite.example.com/docs')
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const run = update(dir)
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const why = readFileSync(join(dir, 'docs/why.md'), 'utf8')
    assert.match(why, /\]\(\/docs\/what\/\)/, why)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// The receipt is the update base: the rows tell `update` which files the shell
// wrote. Generated surfaces (docs/why.md, docs/assets/*.css, the publish lane)
// are written by sync/declare after the template walk, so their rows were
// recorded pre-sync and then dropped by the first update - a tree the verb had
// just called "up to date" came back with a rewritten receipt. A docs-only
// stamp is the shape where most of the tree is generated, so it is the one that
// showed it.
test('the first update leaves the stamp receipt alone', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-update-')), 'site')
  const res = spawnSync(
    process.execPath,
    [CLI, 'create', '--dir', dir, '--name', 'qasite', '--url', 'https://qasite.example.com', '--repo', 'qasite/qasite',
      '--author', 'QA Bot', '--npm', 'qasite', '--tagline', 'A QA site',
      '--description', 'A QA site stamped from the shell template to prove the whole ladder runs end to end.',
      '--docsHost', 'https://docs.qasite.example.com', '--docsUrl', 'https://docs.qasite.example.com',
      '--docsBaseurl', '', '--docs-only', '--publishes', 'npm'],
    { encoding: 'utf8' },
  )
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const receipt = join(dir, '.coreforge/stamp.json')
    const before = readFileSync(receipt, 'utf8')
    assert.match(before, /docs\/why\.md/, 'create no longer records a generated surface')
    assert.match(before, /\.github\/workflows\/publish\.yml/, 'create no longer records the rendered lane')
    const run = update(dir)
    assert.equal(run.status, 0, run.stdout + run.stderr)
    assert.equal(readFileSync(receipt, 'utf8'), before, 'update rewrote the receipt of an up-to-date tree')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})
