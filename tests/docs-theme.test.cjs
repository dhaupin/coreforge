// The docs lane paints the pack and does not re-copy it (theme layer R10).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-docs-theme.mjs')
const dirs = []
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

function tree({ tamperTheme = false, hex = false, docsOff = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-docs-'))
  dirs.push(dir)
  for (const rel of ['web/src/themes/default.css', 'docs/assets/docs-theme.css', 'docs/_layouts/default.html']) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.copyFileSync(path.join(REPO, rel), path.join(dir, rel))
  }
  let cfg = fs.readFileSync(path.join(REPO, 'site.config.js'), 'utf8')
  if (docsOff) cfg = cfg.replace(/docs: \{\n\s*enabled: true,/, 'docs: {\n    enabled: false,')
  fs.writeFileSync(path.join(dir, 'site.config.js'), cfg)
  if (tamperTheme) fs.appendFileSync(path.join(dir, 'docs/assets/docs-theme.css'), '\n/* hand edit */\n')
  if (hex) fs.appendFileSync(path.join(dir, 'docs/_layouts/default.html'), '\n<style>html{background:#0a1113}</style>\n')
  return dir
}
function run(dir) {
  try { return { code: 0, out: execFileSync(process.execPath, [GATE, '--root', dir], { encoding: 'utf8' }) } }
  catch (e) { return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') } }
}

test('the live docs lane paints the pack', () => {
  const out = execFileSync(process.execPath, [GATE], { cwd: REPO, encoding: 'utf8' })
  assert.match(out, /DOCS THEME: PASS \(docs lane paints theme\.pack "default"/)
})

test('a drifted generated docs theme bites', () => {
  const r = run(tree({ tamperTheme: true }))
  assert.equal(r.code, 1)
  assert.match(r.out, /docs-theme\.css has DRIFTED from theme\.pack "default"/)
})

test('a hand-copied palette in the layout bites', () => {
  const r = run(tree({ hex: true }))
  assert.equal(r.code, 1)
  assert.match(r.out, /hand-copies a palette \(#0a1113\)/)
})

test('a docs-disabled site has nothing to paint', () => {
  const r = run(tree({ docsOff: true }))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /docs disabled/)
})
