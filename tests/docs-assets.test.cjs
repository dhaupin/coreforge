// The docs shell asks for its assets by linking them.
//
// Two shells live in the family: coreforge's, which links /assets/docs-theme.css,
// /assets/content.css and (through the include) /assets/apps-menu.css, and the
// nine-tree layout, which inlines its styles in a <style> block and links
// nothing. A tree on the inline shell used to get generated assets it never
// loaded, plus a theme.pack warning it could not clear - the pack was only
// needed by the file nothing referenced.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync, execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const ASSETS = ['apps-menu.css', 'content.css', 'docs-theme.css']

function copyTree(tmp) {
  for (const rel of ['lib', 'packs', 'docs', 'web', 'templates', 'site.config.js', 'package.json']) {
    fs.cpSync(path.join(REPO, rel), path.join(tmp, rel), { recursive: true })
  }
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(tmp, 'node_modules'))
}

// A docs-only tree on the inline shell: no landing rig, no theme pack, and a
// shell that links none of the generated assets.
function inlineShellFixture() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-docs-assets-'))
  copyTree(tmp)

  const strip = (rel, re) => {
    const file = path.join(tmp, rel)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(re, ''))
  }
  strip('docs/_includes/apps-menu.html', /\s*<link rel="stylesheet" href="\{\{ '\/assets\/apps-menu\.css' \| relative_url \}\}">/)
  strip('docs/_layouts/default.html', /\n\s*<link rel="stylesheet" href="\{\{ '[^']+' \| relative_url \}\}">/g)

  const cfg = path.join(tmp, 'site.config.js')
  fs.writeFileSync(
    cfg,
    fs.readFileSync(cfg, 'utf8').replace('docsOnly: false', 'docsOnly: true').replace(/\n\s*pack: 'default',/, ''),
  )

  for (const asset of ASSETS) fs.rmSync(path.join(tmp, 'docs', 'assets', asset), { force: true })
  return tmp
}

test('an inline docs shell gets no generated assets and no pack warning', () => {
  const tmp = inlineShellFixture()
  try {
    const run = spawnSync(process.execPath, [path.join(tmp, 'lib', 'sync.mjs')], {
      cwd: tmp,
      encoding: 'utf8',
    })
    assert.equal(run.status, 0, run.stderr)
    assert.doesNotMatch(
      run.stderr,
      /WARN theme\.pack/,
      'a tree with no pack and no consumer must not be warned about the pack',
    )
    for (const asset of ASSETS) {
      assert.equal(
        fs.existsSync(path.join(tmp, 'docs', 'assets', asset)),
        false,
        `${asset} has no consumer, so it must not be written`,
      )
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('a shell that links an asset still gets it', () => {
  const out = execFileSync(process.execPath, [path.join(REPO, 'lib', 'sync.mjs'), '--check'], {
    cwd: REPO,
    encoding: 'utf8',
  })
  for (const asset of ASSETS) assert.match(out, new RegExp(`docs/assets/${asset.replace('.', '\\.')} up to date`))
})
