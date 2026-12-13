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

// Issue #181: a docs-only tree (no web/src, no pack of its own) stamped from
// the template must still get every stylesheet its layout links. The shell's
// default palette is the fallback, the same way the launcher's stylesheet is.
test('a stamped docs-only tree gets every stylesheet its layout links', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-docs-only-'))
  try {
    const site = path.join(tmp, 'site')
    execFileSync(
      process.execPath,
      [path.join(REPO, 'bin', 'coreforge.mjs'), 'create', site, '--name', 'acme', '--url', 'https://acme.example.com', '--repo', 'https://github.com/acme/acme'],
      { encoding: 'utf8' },
    )
    // The shape a docs-only tree brings: no landing rig, and no pack of its own
    // (an existing tree never received the template's copy).
    fs.rmSync(path.join(site, 'web', 'src'), { recursive: true, force: true })
    fs.rmSync(path.join(site, 'packs', 'public', 'default'), { recursive: true, force: true })
    const cfg = path.join(site, 'site.config.js')
    fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace('docsOnly: false', 'docsOnly: true'))
    fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(site, 'node_modules'), 'dir')

    const run = spawnSync(process.execPath, [path.join(REPO, 'bin', 'coreforge.mjs'), 'sync'], { cwd: site, encoding: 'utf8' })
    assert.equal(run.status, 0, (run.stdout || '') + (run.stderr || ''))
    assert.doesNotMatch(run.stderr, /WARN theme\.pack/, 'the shell default must resolve for a docs-only tree')

    const linked = []
    for (const rel of ['docs/_layouts/default.html', 'docs/_includes/apps-menu.html']) {
      const body = fs.readFileSync(path.join(site, rel), 'utf8')
      for (const m of body.matchAll(/['"]\/?assets\/([\w.-]+\.css)['"]/g)) linked.push(m[1])
    }
    assert.ok(linked.includes('docs-theme.css') && linked.includes('content.css'), 'the shell layout links both')
    for (const asset of linked) {
      assert.equal(fs.existsSync(path.join(site, 'docs', 'assets', asset)), true, `assets/${asset} is linked, so sync must write it`)
    }

    const again = spawnSync(process.execPath, [path.join(REPO, 'bin', 'coreforge.mjs'), 'sync', '--check'], { cwd: site, encoding: 'utf8' })
    assert.equal(again.status, 0, (again.stdout || '') + (again.stderr || ''))
    assert.match(again.stdout, /sync:check: PASS/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// The guard: a link nothing writes used to ship as a 404 with a green battery.
test('a stylesheet the docs shell links and nothing writes refuses', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-docs-ghost-'))
  try {
    const site = path.join(tmp, 'site')
    execFileSync(
      process.execPath,
      [path.join(REPO, 'bin', 'coreforge.mjs'), 'create', site, '--name', 'acme', '--url', 'https://acme.example.com', '--repo', 'https://github.com/acme/acme'],
      { encoding: 'utf8' },
    )
    fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(site, 'node_modules'), 'dir')
    const layout = path.join(site, 'docs', '_layouts', 'default.html')
    fs.writeFileSync(
      layout,
      fs.readFileSync(layout, 'utf8').replace(
        '</head>',
        "  <link rel=\"stylesheet\" href=\"{{ '/assets/ghost.css' | relative_url }}\">\n</head>",
      ),
    )

    const run = spawnSync(process.execPath, [path.join(REPO, 'bin', 'coreforge.mjs'), 'sync'], { cwd: site, encoding: 'utf8' })
    assert.equal(run.status, 1, 'sync must refuse a link it cannot satisfy')
    assert.match(run.stderr, /assets\/ghost\.css/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// Issue #182, part 1: the site's own stylesheet. sync writes the stub once,
// never overwrites an edit, and a --check run does not call the site's file
// drift - that file belongs to the site.
test('sync creates site.css once, loads it last, and never overwrites it', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-site-css-'))
  try {
    const site = path.join(tmp, 'site')
    execFileSync(
      process.execPath,
      [path.join(REPO, 'bin', 'coreforge.mjs'), 'create', site, '--name', 'acme', '--url', 'https://acme.example.com', '--repo', 'https://github.com/acme/acme'],
      { encoding: 'utf8' },
    )
    fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(site, 'node_modules'), 'dir')
    const css = path.join(site, 'docs', 'assets', 'site.css')
    assert.equal(fs.existsSync(css), true, 'create runs sync, so the stub is there')

    const layout = fs.readFileSync(path.join(site, 'docs', '_layouts', 'default.html'), 'utf8')
    const links = [...layout.matchAll(/<link rel="stylesheet" href="[^"]*assets\/([\w.-]+\.css)/g)].map((m) => m[1])
    assert.equal(links[links.length - 1], 'site.css', 'the site stylesheet loads last')

    const mine = '.site-thing { color: var(--accent); }\n'
    fs.writeFileSync(css, mine)
    const run = spawnSync(process.execPath, [path.join(REPO, 'bin', 'coreforge.mjs'), 'sync'], { cwd: site, encoding: 'utf8' })
    assert.equal(run.status, 0, (run.stdout || '') + (run.stderr || ''))
    assert.equal(fs.readFileSync(css, 'utf8'), mine, 'sync never overwrites the site stylesheet')

    const check = spawnSync(process.execPath, [path.join(REPO, 'bin', 'coreforge.mjs'), 'sync', '--check'], { cwd: site, encoding: 'utf8' })
    assert.equal(check.status, 0, (check.stdout || '') + (check.stderr || ''))
    assert.doesNotMatch(check.stdout, /site\.css has DRIFTED/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
