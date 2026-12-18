'use strict'
/**
 * Behavior tests for lib/gates/check-theme-parity.cjs (issue #20).
 *
 * The gate reads the repo's real scheme surfaces, so these tests exercise it
 * against the live tree (green) and against synthetic fixtures built in a
 * temp dir (the failure classes it must catch). The gate resolves paths from
 * its own location, so the fixture runs copy the script into the temp tree.
 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const ROOT = path.resolve(__dirname, '..')
const GATE = path.join(ROOT, 'lib', 'gates', 'check-theme-parity.cjs')

// Run the gate FROM THE FIXTURE TREE (it resolves paths from its own location),
// so fixtures must copy the script in - the live-tree test runs the real one.
function runGate(scriptPath) {
  try {
    const out = execFileSync('node', [scriptPath], { encoding: 'utf-8' })
    return { code: 0, out }
  } catch (e) {
    return { code: e.status, out: (e.stdout || '') + (e.stderr || '') }
  }
}

// Build a minimal fixture tree: theme-paper.js + the two surfaces, overridable.
// `pack` writes web/src/themes/active.css - the file an adopter on
// `theme.pack "default"` actually carries (1.5.1: the gate used to read only
// themes/default.css, which no adopter has).
function fixture({ schemes, styles, docs, pack, noDocs }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-parity-'))
  fs.mkdirSync(path.join(dir, 'web', 'src'), { recursive: true })
  if (!noDocs) fs.mkdirSync(path.join(dir, 'docs', '_layouts'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'lib', 'gates'), { recursive: true })
  fs.copyFileSync(path.join(ROOT, 'lib', 'root.cjs'), path.join(dir, 'lib', 'root.cjs'))
  fs.copyFileSync(GATE, path.join(dir, 'lib', 'gates', 'check-theme-parity.cjs'))
  fs.writeFileSync(path.join(dir, 'web', 'src', 'theme-paper.js'),
    `export const SCHEMES = [${schemes.map((s) => `'${s}'`).join(', ')}]\n`)
  if (pack !== undefined) {
    fs.mkdirSync(path.join(dir, 'web', 'src', 'themes'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'web', 'src', 'themes', 'active.css'), pack)
  }
  fs.writeFileSync(path.join(dir, 'web', 'src', 'styles.css'), styles || '')
  if (!noDocs) fs.writeFileSync(path.join(dir, 'docs', '_layouts', 'default.html'), docs)
  return path.join(dir, 'lib', 'gates', 'check-theme-parity.cjs')
}

const DARK = (n) => `html[data-scheme="${n}"] { --accent: #111; --accent-deep: #222; }`
const LIGHT = (n) => `html[data-scheme="${n}"][data-theme="light"] { --accent: #333; --accent-deep: #444; }`
const GOOD = (n) => `${DARK(n)}\n${LIGHT(n)}\n`

test('passes on the live repo tree', () => {
  const r = runGate(GATE)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /THEME-PARITY: PASS/)
})

test('passes when every scheme has both halves in both surfaces', () => {
  const gate = fixture({ schemes: ['petrol', 'jade'], styles: GOOD('jade'), docs: GOOD('jade') })
  const r = runGate(gate)
  assert.equal(r.code, 0, r.out)
})

test('fails when a scheme is missing from one surface', () => {
  const gate = fixture({ schemes: ['petrol', 'jade'], styles: GOOD('jade'), docs: '' })
  const r = runGate(gate)
  assert.equal(r.code, 1)
  assert.match(r.out, /jade.*no \[data-scheme="jade"\] block/)
})

test('fails when the light half is missing (the missing-accent bug)', () => {
  const gate = fixture({ schemes: ['petrol', 'jade'], styles: DARK('jade'), docs: DARK('jade') })
  const r = runGate(gate)
  assert.equal(r.code, 1)
  assert.match(r.out, /jade.*no \[data-scheme="jade"\]\[data-theme="light"\] half/)
})

test('fails when a half omits --accent-deep', () => {
  const noDeep = `html[data-scheme="jade"] { --accent: #111; }\n${LIGHT('jade')}`
  const gate = fixture({ schemes: ['petrol', 'jade'], styles: noDeep, docs: noDeep })
  const r = runGate(gate)
  assert.equal(r.code, 1)
  assert.match(r.out, /jade.*dark half does not set --accent-deep/)
})

test('fails on an orphan scheme block the picker does not offer', () => {
  const gate = fixture({ schemes: ['petrol', 'jade'], styles: GOOD('jade') + DARK('bogus'), docs: GOOD('jade') })
  const r = runGate(gate)
  assert.equal(r.code, 1)
  assert.match(r.out, /"bogus".*orphan/)
})

test('ignores scheme names inside CSS comments', () => {
  const withComment = `/* see [data-scheme="ghost"] for history */\n${GOOD('jade')}`
  const gate = fixture({ schemes: ['petrol', 'jade'], styles: withComment, docs: GOOD('jade') })
  const r = runGate(gate)
  assert.equal(r.code, 0, r.out)
})

// 1.5.1: an adopter's scheme blocks live in themes/active.css (the sync
// projection of the resolved pack), and its styles.css carries none. The gate
// read only themes/default.css, so it fell through to styles.css and reported
// every scheme missing - the false red the family sweep hit on tresridge.
test('passes for the adopter shape: schemes in themes/active.css, none in styles.css', () => {
  const gate = fixture({ schemes: ['petrol', 'jade', 'bestiary'], styles: 'html { color: red; }', docs: GOOD('jade') + GOOD('bestiary'), pack: GOOD('jade') + GOOD('bestiary') })
  const r = runGate(gate)
  assert.equal(r.code, 0, r.out)
})

test('reads themes/active.css, so a scheme missing there fails even if styles.css has it', () => {
  const gate = fixture({ schemes: ['petrol', 'jade'], styles: GOOD('jade'), docs: GOOD('jade'), pack: DARK('jade') })
  const r = runGate(gate)
  assert.equal(r.code, 1)
  assert.match(r.out, /active\.css.*jade.*no \[data-scheme="jade"\]\[data-theme="light"\] half/)
})

// A tree may ship the web half alone (`docs.enabled: false`, no docs/). There is
// no second surface to compare, and reading the layout anyway died with an
// ENOENT stack - a gate that crashes instead of naming the file is the thing
// house rule 3 exists to prevent.
test('a tree with no docs half compares the web surface alone', () => {
  const gate = fixture({ schemes: ['petrol', 'jade'], styles: GOOD('jade'), noDocs: true })
  const r = runGate(gate)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /THEME-PARITY: PASS/)
  assert.doesNotMatch(r.out, /ENOENT/)
})

// ...but a docs half that exists with no theme surface is a tree that forgot to
// sync, and that is still a named failure.
test('a docs half with no theme surface fails by name, not with a stack', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-parity-empty-docs-'))
  fs.mkdirSync(path.join(dir, 'web', 'src'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'lib', 'gates'), { recursive: true })
  fs.copyFileSync(path.join(ROOT, 'lib', 'root.cjs'), path.join(dir, 'lib', 'root.cjs'))
  fs.copyFileSync(GATE, path.join(dir, 'lib', 'gates', 'check-theme-parity.cjs'))
  fs.writeFileSync(path.join(dir, 'web', 'src', 'theme-paper.js'), "export const SCHEMES = ['petrol']\n")
  fs.writeFileSync(path.join(dir, 'web', 'src', 'styles.css'), '')
  const r = runGate(path.join(dir, 'lib', 'gates', 'check-theme-parity.cjs'))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /docs\/: no docs-theme\.css and no _layouts\/default\.html/)
  assert.doesNotMatch(r.out, /ENOENT/)
})
