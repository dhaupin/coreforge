// check-docs-headings - the docs half's H1 count (coreforge#437).
//
// A doubling shipped through twelve passing docs-packages tests and survived a
// release, because nothing counted headings on the docs half: poststruct grades
// "one h1" on the web half's dist. These legs run the gate over fixture trees
// (real files, real walk, real fences) and over the dogfood itself.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-docs-headings.cjs')
const dirs = []
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-headings-')); dirs.push(d); return d }
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

// files: { 'docs/x.md': 'content' }
function run(files) {
  const root = tmp()
  for (const [rel, body] of Object.entries(files)) {
    const dest = path.join(root, rel)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, body)
  }
  try {
    const out = execFileSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    return { code: 0, out }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

const page = (title, body) => `---\ntitle: ${title}\npermalink: ${title.toLowerCase()}/\nlayout: default\ndescription: A page for the headings gate to grade.\n---\n\n${body}\n`

test('one H1 per page passes', () => {
  const { code, out } = run({ 'docs/a.md': page('A', '# A page\n\nBody.') })
  assert.equal(code, 0, out)
  assert.match(out, /HEADINGS: PASS \(1 page\(s\), one H1 each\)/)
})

test('a page with no H1 fails by name', () => {
  const { code, out } = run({ 'docs/a.md': page('A', 'Body with no heading at all.') })
  assert.equal(code, 1, out)
  assert.match(out, /docs\/a\.md: no H1/)
})

test('two H1s fail and both lines are named', () => {
  const { code, out } = run({ 'docs/a.md': page('A', '# First\n\nText.\n\n# Second') })
  assert.equal(code, 1, out)
  assert.match(out, /docs\/a\.md:8: 2 H1s \(line 8, 12\)/)
})

test('a hash inside a fence is code, not a heading', () => {
  const { code, out } = run({ 'docs/a.md': page('A', '```bash\n# not a heading\n```\n\nBody.') })
  assert.equal(code, 1, out)
  assert.match(out, /docs\/a\.md: no H1/)
})

test('a fenced page with its own H1 passes', () => {
  const { code, out } = run({ 'docs/a.md': page('A', '# Real\n\n```bash\n# comment\n```') })
  assert.equal(code, 0, out)
})

test('a setext H1 counts, so mixing shapes is two', () => {
  const { code, out } = run({ 'docs/a.md': page('A', 'Setext\n======\n\n# Also') })
  assert.equal(code, 1, out)
  assert.match(out, /2 H1s/)
})

test('a frontmatter hash is not a heading', () => {
  const body = '---\ntitle: A\n# a yaml comment\npermalink: a/\nlayout: default\ndescription: A page for the headings gate to grade.\n---\n\n# Real\n'
  const { code, out } = run({ 'docs/a.md': body })
  assert.equal(code, 0, out)
})

test('CRLF pages are counted the same', () => {
  const { code, out } = run({ 'docs/a.md': page('A', '# Real\r\n\r\nBody.\r\n') })
  assert.equal(code, 0, out)
})

test('jekyll private directories are not pages', () => {
  const { code, out } = run({ 'docs/_includes/fragment.md': 'no heading by design\n', 'docs/a.md': page('A', '# Real') })
  assert.equal(code, 0, out)
  assert.match(out, /1 page\(s\)/)
})

test('a tree with no docs half skips', () => {
  const { code, out } = run({ 'README.md': '# A readme, not a docs page\n' })
  assert.equal(code, 0, out)
  assert.match(out, /HEADINGS: SKIP \(no docs\//)
})

test('the dogfood docs carry one H1 each', () => {
  const out = execFileSync(process.execPath, [GATE], { cwd: REPO, encoding: 'utf8' })
  assert.match(out, /HEADINGS: PASS \((\d+) page\(s\), one H1 each\)/)
  assert.ok(Number(/PASS \((\d+) page/.exec(out)[1]) >= 40, out)
})
