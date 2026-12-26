// tests/blocks.test.cjs - the factory seam: named shell blocks, rendered either
// tokenized (a factory fills its own identity) or with a tree's identity, and
// a --check that refuses a stale copy.
const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = join(__dirname, '..')
const { resolveBlock, BLOCKS } = require(join(ROOT, 'lib/blocks.mjs'))
const { laneFor } = require(join(ROOT, 'lib/publish/render.cjs'))
const { renderPublishLane } = require(join(ROOT, 'lib/publish/render.cjs'))

const read = (files, rel) => files.get(rel).toString('utf8')
const tmp = () => mkdtempSync(join(tmpdir(), 'coreforge-blocks-'))

test('docs-shell is the docs rig, not the docs pages', async () => {
  const { files } = await resolveBlock('docs-shell', { fillIdentity: false })
  for (const rel of ['docs/_layouts/default.html', 'docs/assets/docs-theme.css', 'docs/_includes/apps-menu.html', 'docs/Gemfile', 'docs/icon.svg']) {
    assert.ok(files.has(rel), `docs-shell is missing ${rel}`)
  }
  assert.ok(!files.has('docs/why.md'), 'docs-shell must not carry the site pages')
  assert.ok(!files.has('web/src/pages/Home.jsx'), 'docs-shell must not carry the web half')
  assert.match(read(files, 'docs/assets/docs-theme.css'), /__COREFORGE_CLI__/)
})

test('docs and web are disjoint; site is the site half only', async () => {
  const docs = (await resolveBlock('docs', { fillIdentity: false })).files
  const web = (await resolveBlock('web', { fillIdentity: false })).files
  const site = (await resolveBlock('site', { fillIdentity: false })).files
  assert.ok(docs.has('docs/why.md'))
  assert.ok(web.has('web/src/pages/Home.jsx'))
  assert.ok(!site.has('package.json'), 'the adopter root manifest is not part of the site half')
  assert.ok(site.has('site.config.js'))
})

test('ci carries the site docs/staging lanes and the adopter battery/lane', async () => {
  const { files } = await resolveBlock('ci', { fillIdentity: false })
  for (const rel of [
    '.github/workflows/docs-deploy.yml',
    '.github/workflows/staging-ff-sync.yml',
    '.github/workflows/test.yml',
    '.github/workflows/publish.yml',
  ]) assert.ok(files.has(rel), `ci is missing ${rel}`)
  assert.ok(!files.has('.github/dependabot.yml'), 'dependabot is a site file, not a shell block')
})

test('the same profile renders the same bytes twice', async () => {
  const a = (await resolveBlock('docs-shell', { fillIdentity: false })).files
  const b = (await resolveBlock('docs-shell', { fillIdentity: false })).files
  assert.deepEqual([...a.keys()], [...b.keys()])
  for (const [rel, buf] of a) assert.ok(buf.equals(b.get(rel)), `${rel} is not deterministic`)
})

test('a root fills the identity and leaves no token behind', async () => {
  const { files, site } = await resolveBlock('docs-shell', { root: ROOT })
  assert.equal(site.name, 'coreforge')
  assert.doesNotMatch(read(files, 'docs/_layouts/default.html'), /__[A-Z][A-Z0-9_]*__/)
  assert.doesNotMatch(read(files, 'docs/_layouts/default.html'), /__COREFORGE_CLI__|__LANE_REPO__/)
})

test('an answers file renders for a factory target with no site.config.js', async () => {
  const dir = tmp()
  try {
    const answers = join(dir, 'answers.json')
    writeFileSync(answers, JSON.stringify({
      name: 'factoria',
      url: 'https://factoria.example.com',
      repo: 'dhaupin/factoria',
      docsUrl: 'https://docs.factoria.example.com/factoria',
    }))
    const { files, site } = await resolveBlock('docs-shell', { answers })
    assert.equal(site.name, 'factoria')
    assert.equal(site.docsUrl, 'https://docs.factoria.example.com/factoria')
    assert.doesNotMatch(read(files, 'docs/_layouts/default.html'), /__[A-Z][A-Z0-9_]*__/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('a broken answers file is refused before a file is written', async () => {
  const dir = tmp()
  try {
    const answers = join(dir, 'answers.json')
    writeFileSync(answers, JSON.stringify({ name: 'only-a-name' }))
    await assert.rejects(() => resolveBlock('docs-shell', { answers }), /name, url and repo/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('a root with an invalid identity is refused before it renders', async () => {
  const dir = tmp()
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'broken', version: '1.0.0' }))
    writeFileSync(join(dir, 'site.config.js'), `module.exports = {
  name: 'broken',
  url: 'https://broken.example.com',
  repo: 'https://github.com/dhaupin/broken',
  docs: { host: 'docs.broken.example.com', baseurl: '/broken', url: 'https://docs.broken.example.com/broken' },
}
`)
    await assert.rejects(() => resolveBlock('docs-shell', { root: dir }), /site identity is not valid.*docs\.host/)

    const nullDir = tmp()
    try {
      writeFileSync(join(nullDir, 'package.json'), JSON.stringify({ name: 'nullish', version: '1.0.0' }))
      writeFileSync(join(nullDir, 'site.config.js'), 'module.exports = []\n')
      await assert.rejects(() => resolveBlock('docs-shell', { root: nullDir }), /must export an identity object/)
      writeFileSync(join(nullDir, 'site.config.js'), 'module.exports = null\n')
      await assert.rejects(() => resolveBlock('docs-shell', { root: nullDir }), /must export an identity object|expected an object/)
    } finally { rmSync(nullDir, { recursive: true, force: true }) }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('publish renders the lane the tree declares, not the static template', async () => {
  const { files } = await resolveBlock('publish', { root: ROOT })
  assert.equal(read(files, '.github/workflows/publish.yml'), laneFor(ROOT))
  assert.equal(read(files, '.github/workflows/publish.yml'), renderPublishLane({ flavor: 'shell', publishers: ['npm'] }))
})

test('publish refuses a tree that declares no publishers', async () => {
  const dir = tmp()
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'quiet', version: '1.0.0' }))
    writeFileSync(join(dir, 'site.config.js'), "module.exports = { name: 'quiet', url: 'https://quiet.example.com', repo: 'https://github.com/dhaupin/quiet', release: { publishers: [] } }\n")
    await assert.rejects(() => resolveBlock('publish', { root: dir }), /declares no release publishers/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('the CLI writes a block, checks it clean, and refuses drift', async () => {
  const dir = tmp()
  try {
    const out = join(dir, 'out')
    const run = (args) => spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'blocks', ...args], { encoding: 'utf8' })
    const wrote = run(['--profile', 'docs-shell', '--out', out])
    assert.equal(wrote.status, 0, wrote.stderr)
    assert.ok(existsSync(join(out, 'docs/_layouts/default.html')))
    const clean = run(['--profile', 'docs-shell', '--out', out, '--check'])
    assert.equal(clean.status, 0, clean.stderr)

    const staleFile = join(out, 'stale.txt')
    writeFileSync(staleFile, 'not in the render\n')
    const stale = run(['--profile', 'docs-shell', '--out', out, '--check'])
    assert.equal(stale.status, 2)
    assert.match(stale.stderr, /stale\.txt is stale/)
    rmSync(staleFile)

    const layout = join(out, 'docs/_layouts/default.html')
    rmSync(layout)
    const missing = run(['--profile', 'docs-shell', '--out', out, '--check'])
    assert.equal(missing.status, 2)
    assert.match(missing.stderr, /docs\/_layouts\/default\.html is missing/)

    const restored = run(['--profile', 'docs-shell', '--out', out])
    assert.equal(restored.status, 0, restored.stderr)
    writeFileSync(layout, 'hand edit\n')
    const drifted = run(['--profile', 'docs-shell', '--out', out, '--check'])
    assert.equal(drifted.status, 2)
    assert.match(drifted.stderr, /has drifted/)

    const file = join(dir, 'not-a-directory')
    writeFileSync(file, 'x\n')
    const badOut = run(['--profile', 'docs-shell', '--out', file])
    assert.equal(badOut.status, 2)
    assert.match(badOut.stderr, /exists and is not a directory/)
    const badCheck = run(['--profile', 'docs-shell', '--out', file, '--check'])
    assert.equal(badCheck.status, 2)
    assert.match(badCheck.stderr, /exists and is not a directory/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('the CLI names an unknown profile and an unknown flag', () => {
  const run = (args) => spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'blocks', ...args], { encoding: 'utf8' })
  const profile = run(['--profile', 'nope'])
  assert.equal(profile.status, 2)
  assert.match(profile.stderr, /unknown block profile/)
  const flag = run(['--profile', 'docs-shell', '--frobnicate'])
  assert.equal(flag.status, 2)
  assert.match(flag.stderr, /unknown flag/)
})

test('the profile table is the documented contract', () => {
  assert.deepEqual(Object.keys(BLOCKS), ['site', 'docs', 'docs-shell', 'web', 'ci', 'adopter', 'publish', 'all'])
  for (const [name, spec] of Object.entries(BLOCKS)) assert.ok(spec.summary, `${name} has no summary`)
})
