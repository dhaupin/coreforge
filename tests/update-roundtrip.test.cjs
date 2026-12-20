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
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs')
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
    // The stamped docs links carry no prefix on a root mount: the projection
    // writes them through the resolver, so the mount is the config's to carry.
    const why = readFileSync(join(dir, 'docs/why.md'), 'utf8')
    assert.match(why, /\]\(\{\{ '\/what\/' \| relative_url \}\}\)/, why)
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
    // The mount lives in the identity, and the link resolves through it - so a
    // deploy-path stamp keeps its prefix without baking it into the page.
    const why = readFileSync(join(dir, 'docs/why.md'), 'utf8')
    assert.match(why, /\]\(\{\{ '\/what\/' \| relative_url \}\}\)/, why)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /baseurl: '\/docs'/, 'update kept the deploy path in the identity')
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

// `--adopt` writes the baseline receipt for a tree that has none (a partial
// create, or a site that predates the receipt). It recorded the template render
// for every row, including the generated surfaces - whose content on a docs-only
// tree is the site's own projection, not the render - so the very next update
// rewrote the receipt of the tree that had just been adopted.
test('update --adopt is a fixed point on a docs-only tree with no receipt', () => {
  const { createHash } = require('node:crypto')
  const { mkdirSync, writeFileSync } = require('node:fs')
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-adopt-')), 'site')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'README.md'), '# mine\n\nA README that create must not clobber.\n')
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
    assert.equal(existsSync(receipt), false, 'a partial create wrote a receipt')
    const adopt = update(dir, '--adopt')
    assert.equal(adopt.status, 0, adopt.stdout + adopt.stderr)
    const adopted = JSON.parse(readFileSync(receipt, 'utf8'))
    // The generated row names the bytes in the tree, not the template's render.
    const css = createHash('sha256').update(readFileSync(join(dir, 'docs/assets/content.css'))).digest('hex')
    assert.equal(adopted.files['docs/assets/content.css'], css, 'adopt recorded a render that is not in the tree')
    const before = readFileSync(receipt, 'utf8')
    const run = update(dir)
    assert.equal(run.status, 0, run.stdout + run.stderr)
    assert.equal(readFileSync(receipt, 'utf8'), before, 'the update after an adopt rewrote the receipt')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// `--adopt` records the shell's render, so a shell file whose bytes are
// something else is recorded as the site's - the only safe reading, since adopt
// cannot tell an old shell's copy from a hand edit. That decision used to be
// silent: the file was frozen (a later shell change arrives as a staged
// conflict, never an update) and nothing said so. It is named at the moment of
// the decision now, and only there - a standing line on every update would list
// the six files the dogfood itself owns and train people to skip reports.
function adoptIn(dir) {
  return spawnSync(process.execPath, [CLI, 'update', '--adopt', dir], { cwd: dir, encoding: 'utf8' })
}

test('update --adopt names the shell files it records as the site\'s', () => {
  const { appendFileSync } = require('node:fs')
  const { dir, res } = stamp('', 'https://docs.qasite.example.com')
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    appendFileSync(join(dir, 'web/src/components/Footer.jsx'), '\n// a site edit inside a shell-owned component\n')
    rmSync(join(dir, '.coreforge/stamp.json'))
    const adopt = adoptIn(dir)
    const out = adopt.stdout + adopt.stderr
    assert.equal(adopt.status, 0, out)
    assert.match(out, /drifted: web\/src\/components\/Footer\.jsx/, out)
    assert.match(out, /staged conflict, not an update/, out)
    // Named once, at the decision - the update after it is quiet again.
    const check = update(dir, '--check')
    assert.equal(check.status, 0, check.stdout + check.stderr)
    assert.doesNotMatch(check.stdout + check.stderr, /drifted:/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('a clean adopt reports no drift', () => {
  const { dir, res } = stamp('', 'https://docs.qasite.example.com')
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    rmSync(join(dir, '.coreforge/stamp.json'))
    const adopt = adoptIn(dir)
    const out = adopt.stdout + adopt.stderr
    assert.equal(adopt.status, 0, out)
    assert.doesNotMatch(out, /drifted:/, out)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})
