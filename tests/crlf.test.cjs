'use strict'

// A Windows checkout writes CRLF: `core.autocrlf=true` is the Git for Windows
// default, and Notepad writes CRLF too. The stamp is a hash and every generated
// surface is compared to a render, so a CRLF tree used to fail three docs gates,
// report every derived surface as drifted, and never take a shell fix again.
// The tree is the same tree; the comparisons normalize.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..')
const CLI = path.join(ROOT, 'bin', 'coreforge.mjs')
const TEXT = /\.(m?js|cjs|jsx|json|md|ya?ml|html|css|txt|webmanifest)$/

const crlf = (dir) => {
  let n = 0
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !TEXT.test(entry.name)) continue
    const file = path.join(entry.parentPath || entry.path, entry.name)
    const buf = fs.readFileSync(file)
    if (buf.includes('\r\n')) continue
    fs.writeFileSync(file, buf.toString('utf8').replace(/\n/g, '\r\n'))
    n++
  }
  return n
}

test('a CRLF checkout is the same tree: sync, the docs gates and update agree', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-crlf-')), 'site')
  try {
    const created = spawnSync(process.execPath, [CLI, 'create', dir, '--name', 'Acme',
      '--url', 'https://acme.example.com', '--repo', 'acme/acme'], { encoding: 'utf8' })
    assert.equal(created.status, 0, created.stdout + created.stderr)
    assert.ok(crlf(dir) > 40, 'the fixture converts the tree')

    const sync = spawnSync(process.execPath, [path.join(ROOT, 'lib', 'sync.mjs'), '--check'], { cwd: dir, encoding: 'utf8' })
    assert.equal(sync.status, 0, sync.stdout + sync.stderr)

    const frontmatter = spawnSync(process.execPath, [path.join(ROOT, 'lib', 'gates', 'check-docs-frontmatter.cjs'), '--root', dir], { encoding: 'utf8' })
    assert.equal(frontmatter.status, 0, frontmatter.stdout + frontmatter.stderr)

    const update = spawnSync(process.execPath, [CLI, 'update', '--check', dir], { encoding: 'utf8' })
    assert.doesNotMatch(update.stdout, /^conflicts:/m, 'a CRLF file is not a site edit')
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

test('the stamp carries .gitattributes, so a clone is LF', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-attrs-')), 'site')
  try {
    const created = spawnSync(process.execPath, [CLI, 'create', dir, '--name', 'Acme',
      '--url', 'https://acme.example.com', '--repo', 'acme/acme'], { encoding: 'utf8' })
    assert.equal(created.status, 0, created.stdout + created.stderr)
    const attrs = fs.readFileSync(path.join(dir, '.gitattributes'), 'utf8')
    assert.match(attrs, /^\* text=auto eol=lf$/m)
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})
