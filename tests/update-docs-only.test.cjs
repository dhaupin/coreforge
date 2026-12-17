// update must respect docsOnly the way sync does.
//
// sync skips every web/* target on a docs-only tree. update did not, so
// adopting a docs-only site and running an update would materialize a full
// React landing rig the site never asked for - and the --check preview listed
// those files as "added" on a tree with no web/ at all.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')

const DOCS_ONLY_CONFIG = `module.exports = {
  name: 'railprobe',
  wordmark: { accent: 'rail', rest: 'probe' },
  description: 'A docs-only probe.',
  url: 'https://railprobe.example.org',
  docsOnly: true,
  repo: 'https://github.com/example/railprobe',
  npm: 'https://www.npmjs.com/package/railprobe',
  author: 'example',
  maker: { label: 'Example', url: 'https://example.org' },
  org: { name: 'Example', url: 'https://example.org' },
  docs: {
    enabled: true,
    title: 'railprobe docs',
    url: 'https://docs.example.org/railprobe',
    host: 'https://docs.example.org',
    baseurl: '/railprobe',
  },
  theme: { themeKey: 'site-theme', schemeKey: 'site-paint-scheme', defaultMode: 'light', defaultScheme: 'petrol' },
  apps: [],
}
`

function fixture() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-update-docsonly-'))
  for (const rel of ['bin', 'lib', 'packs', 'docs', 'web', 'templates', 'package.json']) {
    fs.cpSync(path.join(REPO, rel), path.join(tmp, rel), { recursive: true })
  }
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(tmp, 'node_modules'))
  const pkgPath = path.join(tmp, 'package.json')
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  delete pkg.type
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
  fs.writeFileSync(path.join(tmp, 'site.config.js'), DOCS_ONLY_CONFIG)
  return tmp
}

const run = (tmp, ...args) =>
  spawnSync(process.execPath, [path.join(tmp, 'lib', 'update.mjs'), ...args], { cwd: tmp, encoding: 'utf8' })

test('adopting a docs-only tree records no web baseline', () => {
  const tmp = fixture()
  try {
    const adopt = run(tmp, '--adopt')
    assert.equal(adopt.status, 0, adopt.stderr)
    const stamp = JSON.parse(fs.readFileSync(path.join(tmp, '.coreforge', 'stamp.json'), 'utf8'))
    // Two things in web/ are not the build surface: the shared prose the docs
    // half projects, and the apps-menu sheet the docs layout's header links.
    // `create` always kept both, so a filter that dropped the sheet deleted a
    // stylesheet the layout loads on the tree's first update.
    const KEEPS = (rel) => rel.startsWith('web/src/shared/') || rel === 'web/src/apps-menu.css'
    const web = Object.keys(stamp.files).filter((rel) => rel.startsWith('web/') && !KEEPS(rel))
    assert.deepEqual(web, [], 'a docs-only tree has no web build surface to baseline')
    assert.ok(
      Object.keys(stamp.files).includes('web/src/apps-menu.css'),
      'the sheet the docs layout links is stamped',
    )
    assert.ok(
      Object.keys(stamp.files).some((rel) => rel.startsWith('web/src/shared/')),
      'the shared page sources are content, not a build surface, and still land',
    )
    assert.ok(Object.keys(stamp.files).length > 0, 'the docs surfaces are still baselined')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('checking a docs-only tree never offers to add a web rig', () => {
  const tmp = fixture()
  try {
    assert.equal(run(tmp, '--adopt').status, 0)
    const check = run(tmp, '--check')
    const out = check.stdout + check.stderr
    const webAdditions = out.split('\n').filter((line) => line.includes('web/'))
    assert.deepEqual(webAdditions, [], `no web/ path may appear in the update preview:\n${out}`)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('a docs-only stamp keeps the apps-menu sheet through an update', () => {
  // `create` has always kept exactly one file from web/ on a docs-only tree -
  // the apps-menu sheet the docs layout's header links - while update's filter
  // kept only web/src/shared/. The first update therefore deleted the sheet and
  // left the layout's .apps-menu rules pointing at a file that was gone.
  const tmp = fixture()
  try {
    assert.equal(run(tmp, '--adopt').status, 0)
    const sheet = path.join(tmp, 'web/src/apps-menu.css')
    assert.ok(fs.existsSync(sheet), 'the fixture starts with the sheet')
    const check = run(tmp, '--check')
    const out = check.stdout + check.stderr
    assert.ok(!/removed:.*apps-menu/.test(out), out)
    assert.equal(run(tmp).status, 0, 'the real update runs')
    assert.ok(fs.existsSync(sheet), 'the sheet survives the update')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
