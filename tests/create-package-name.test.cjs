// The stamped manifests carry PACKAGE names, not the display name.
//
// `web/package.json` is site-owned - `update` never rewrites it - so a name the
// stamp gets wrong is wrong for the life of the tree. npm forbids capitals and
// spaces in a package name, and the root manifest already rode the slug token
// (`__PACKAGE_NAME__`), while the web one rode the blind display-name pass:
// `coreforge-site` became `__NAME__-site`, so `create --name "Bob's Site"`
// stamped `"name": "Bob's Site-site"` (and a tarball name with a space in it).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
const dirs = []
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-pkgname-')); dirs.push(d); return d }
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

function create(name) {
  const dir = path.join(tmp(), 'site')
  try {
    const out = execFileSync(process.execPath, [CLI, 'create', dir, '--name', name, '--url', 'https://acme.example.com', '--repo', 'https://github.com/acme/acme'], { cwd: REPO, encoding: 'utf8' })
    return { dir, code: 0, out }
  } catch (e) {
    return { dir, code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

const pkg = (dir, rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8'))
// npm's rule for a new package name: lowercase, no spaces, no leading . or _.
const NPM_NAME = /^[a-z0-9][a-z0-9._~-]*$/

test('a display name with a space and an apostrophe stamps npm-legal package names', () => {
  const { dir, code, out } = create("Bob's Site")
  assert.equal(code, 0, out)
  const root = pkg(dir, 'package.json')
  const web = pkg(dir, 'web/package.json')
  assert.equal(root.name, 'bob-s-site', 'the root manifest rides the slug')
  assert.equal(web.name, 'bob-s-site-site', 'the web manifest rides the same slug, not the display name')
  assert.match(web.name, NPM_NAME, `web/package.json name must be an npm package name, got ${JSON.stringify(web.name)}`)
  // The fix must not touch the identity itself: the display name stays as given.
  assert.match(fs.readFileSync(path.join(dir, 'site.config.js'), 'utf8'), /name: 'Bob\\'s Site'/)
})

test('a one-word name keeps the <slug>-site convention', () => {
  const { dir, code, out } = create('acme')
  assert.equal(code, 0, out)
  assert.equal(pkg(dir, 'package.json').name, 'acme')
  assert.equal(pkg(dir, 'web/package.json').name, 'acme-site')
})
