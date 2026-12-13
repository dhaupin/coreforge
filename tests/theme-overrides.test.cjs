// The customization seam: a site's own tokens win over the pack.
//
// A re-stamp replaces the shell and the pack stays the pack, so a site that
// wants its own palette (mycelium's inks, a tree's AA-tuned values) must not
// have to fork the layout to get it. theme.overrides is appended after the
// pack in BOTH generated surfaces, so web and docs cannot disagree.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')

function fixture(overridesBlock) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-overrides-'))
  for (const rel of ['bin', 'lib', 'packs', 'docs', 'web', 'templates', 'package.json']) {
    fs.cpSync(path.join(REPO, rel), path.join(tmp, rel), { recursive: true })
  }
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(tmp, 'node_modules'))
  const cfg = fs.readFileSync(path.join(REPO, 'site.config.js'), 'utf8')
  fs.writeFileSync(
    path.join(tmp, 'site.config.js'),
    cfg.replace(/(\n\s*theme: \{\n)/, `$1${overridesBlock}\n`),
  )
  return tmp
}

const run = (tmp) => spawnSync(process.execPath, [path.join(tmp, 'lib', 'sync.mjs')], { cwd: tmp, encoding: 'utf8' })

test('a site override lands after the pack in both generated surfaces', () => {
  const tmp = fixture(`    overrides: { '--paper': '#0a1113', '--accent': '#8894f4' },`)
  try {
    const sync = run(tmp)
    assert.equal(sync.status, 0, sync.stderr)
    for (const rel of ['web/src/themes/active.css', 'docs/assets/docs-theme.css']) {
      const css = fs.readFileSync(path.join(tmp, rel), 'utf8')
      const packPaper = css.indexOf('--paper:')
      const overrideBlock = css.indexOf('site overrides (site.config.js theme.overrides)')
      assert.ok(overrideBlock > 0, `${rel} must carry the override block`)
      assert.ok(overrideBlock > packPaper, `${rel} must place overrides after the pack`)
      const last = css.slice(css.lastIndexOf('--paper:'))
      assert.match(last, /--paper:\s*#0a1113/, `${rel}: the override must be the last word`)
      assert.match(css, /--accent:\s*#8894f4/)
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('an override that is not a custom property is refused by name', () => {
  const tmp = fixture(`    overrides: { paper: '#0a1113' },`)
  try {
    const sync = run(tmp)
    assert.equal(sync.status, 1)
    assert.match(sync.stderr, /theme\.overrides\["paper"\] must be a CSS custom property/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('an override carrying CSS structure is refused, not written', () => {
  const tmp = fixture(`    overrides: { '--paper': '#fff; } body { display: none' },`)
  try {
    const sync = run(tmp)
    assert.equal(sync.status, 1)
    assert.match(sync.stderr, /must be a non-empty string with no ; \{ \}/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
