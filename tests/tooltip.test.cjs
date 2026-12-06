// The tooltip contract (theme layer R6): described, dismissible, persistent.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-tooltip.mjs')
const dirs = []
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

function tree(edit = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-tip-'))
  dirs.push(dir)
  for (const rel of ['web/src/components/Tooltip.jsx', 'web/src/styles.css', 'web/src/pages/Kit.jsx']) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.copyFileSync(path.join(REPO, rel), path.join(dir, rel))
  }
  for (const [rel, fn] of Object.entries(edit)) {
    const p = path.join(dir, rel)
    fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8')))
  }
  return dir
}
function run(dir) {
  try { return { code: 0, out: execFileSync(process.execPath, [GATE, '--root', dir], { encoding: 'utf8' }) } }
  catch (e) { return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') } }
}
const TIP = 'web/src/components/Tooltip.jsx'
const CSS = 'web/src/styles.css'

test('the live tooltip satisfies 1.4.13', () => {
  const out = execFileSync(process.execPath, [GATE], { cwd: REPO, encoding: 'utf8' })
  assert.match(out, /TOOLTIP: PASS \(described, dismissible, persistent/)
})

test('a labelling tooltip bites (it would replace the trigger name)', () => {
  const r = run(tree({ [TIP]: (s) => s.replace("'aria-describedby': id", "'aria-label': label") }))
  assert.equal(r.code, 1)
  assert.match(r.out, /must be DESCRIBED/)
  assert.match(r.out, /aria-label on the trigger would replace its own name/)
})

test('a conditionally rendered bubble bites (it drops the description)', () => {
  const r = run(tree({ [TIP]: (s) => s.replace('      <span className={`tooltip__bubble', '      {open && <span className={`tooltip__bubble') }))
  assert.equal(r.code, 1)
  assert.match(r.out, /must stay in the DOM/)
})

test('a tooltip with no Escape bites', () => {
  const r = run(tree({ [TIP]: (s) => s.replace(/onKeyDown=\{[^}]*\}/, '') }))
  assert.equal(r.code, 1)
  assert.match(r.out, /Escape must dismiss/)
})

test('a display:none hidden state bites', () => {
  const r = run(tree({ [CSS]: (s) => s.replace('  opacity: 0;\n  visibility: hidden;', '  display: none;') }))
  assert.equal(r.code, 1)
  assert.match(r.out, /display:none/)
})

test('a placement the prop accepts but the CSS does not ship bites', () => {
  const r = run(tree({ [CSS]: (s) => s.replace(/\.tooltip__bubble--right \{[^}]*\}/, '') }))
  assert.equal(r.code, 1)
  assert.match(r.out, /no \.tooltip__bubble--right placement/)
})

test('a native title= on a control bites', () => {
  const r = run(tree({ 'web/src/pages/Kit.jsx': (s) => s.replace('<section className="section">', '<button title="native tooltip">x</button>\n<section className="section">') }))
  assert.equal(r.code, 1)
  assert.match(r.out, /native title= on an interactive element is not a tooltip/)
})
