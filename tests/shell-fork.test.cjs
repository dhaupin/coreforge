// shell-fork - the docs-shell census (issue #182, part 3).
//
// The census is the migration driver: every tree is `template` (matches the
// shipped layout), `forked` (differs, and the report names the lines), or
// `absent` (no layout at all). It must derive all three from source - a
// hand-copied list would be the thing it is meant to replace.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync, spawnSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
const CENSUS = path.join(REPO, 'lib', 'gates', 'shell-fork.cjs')
const dirs = []
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-fork-')); dirs.push(d); return d }
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

const answers = ['--name', 'acme', '--url', 'https://acme.example.com', '--repo', 'https://github.com/acme/acme']
const stamp = () => {
  const dir = path.join(tmp(), 'site')
  execFileSync(process.execPath, [CLI, 'create', dir, ...answers], { cwd: REPO, encoding: 'utf8' })
  return dir
}
const census = (root, ...args) => spawnSync(process.execPath, [CENSUS, '--root', root, ...args], { encoding: 'utf8' })

test('a stamped tree is the template', () => {
  const r = census(stamp())
  assert.equal(r.status, 0)
  assert.match(r.stdout, /SHELL FORK: template \(docs\/_layouts\/default\.html matches the shell\)/)
})

test('a forked layout names the line delta', () => {
  const dir = stamp()
  const layout = path.join(dir, 'docs', '_layouts', 'default.html')
  const lines = fs.readFileSync(layout, 'utf8').split('\n')
  lines[4] = `${lines[4]}<!-- the site's own head tag -->`
  fs.writeFileSync(layout, lines.join('\n'))
  const r = census(dir)
  assert.equal(r.status, 0, 'a fork is a fact, not a refusal')
  assert.match(r.stdout, /SHELL FORK: forked \(docs\/_layouts\/default\.html differs from the shell at 1 line\(s\): 5\)/)
})

test('a tree with no docs shell is absent', () => {
  const dir = stamp()
  fs.rmSync(path.join(dir, 'docs', '_layouts', 'default.html'))
  const r = census(dir)
  assert.equal(r.status, 0)
  assert.match(r.stdout, /SHELL FORK: absent \(no docs\/_layouts\/default\.html\)/)
})

test('--json is the machine shape railyard renders', () => {
  const dir = stamp()
  const r = census(dir, '--json')
  assert.equal(r.status, 0)
  const out = JSON.parse(r.stdout)
  assert.equal(out.state, 'template')
  assert.equal(out.layout, 'docs/_layouts/default.html')
  assert.deepEqual(out.lines, [])
})

test('a directory with no site.config.js refuses instead of guessing', () => {
  const r = census(tmp())
  assert.equal(r.status, 2)
  assert.match(r.stderr, /not a shell tree/)
})
