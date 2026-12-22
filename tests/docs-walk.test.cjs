'use strict'

// tests/docs-walk.test.cjs - a gate that reads the site's pages does not read
// someone else's.
//
// `check-docs-frontmatter`, `check-docs-links` and `check-docs-style` each
// walked `docs/` with a hand-written three-name skip list (`_data`,
// `_layouts`, `_freestruct`). Every other walker in the tool reads
// `lib/skip-dirs.cjs`, so a tree that installed its docs toolchain the normal
// way - `bundle install --path vendor/bundle` - had 49 gem READMEs audited as
// site pages: "no frontmatter block" on addressable's CHANGELOG. The same
// false red would hit `prepublishOnly` on any machine that had ever built the
// docs, and `docs/_site` was one build away from the same treatment.
//
// The heading walk already had the right rule; these three now share it.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const GATES = ['check-docs-frontmatter.cjs', 'check-docs-links.cjs', 'check-docs-style.cjs'].map(
  (name) => path.join(__dirname, '..', 'lib', 'gates', name),
)

const PAGE = '---\npermalink: /\nlayout: default\ntitle: "Home"\ndescription: "a real description"\n---\n\n# Home\n\nA sentence.\n'

// A page and three trees that are not the site: a gem checkout, a build
// output, and Jekyll's own private directories.
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-walk-'))
  const write = (rel) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    fs.writeFileSync(path.join(root, rel), '# third party\n\nA gem README with no frontmatter.\n')
  }
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0' }))
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(root, 'docs', 'index.md'), PAGE)
  fs.mkdirSync(path.join(root, 'docs', '_data'), { recursive: true })
  fs.writeFileSync(path.join(root, 'docs', '_data', 'nav.yml'),
    '- title: Start\n  items:\n    - title: Home\n      url: /\n')
  write('docs/vendor/bundle/ruby/3.3.0/gems/addressable-2.10.0/README.md')
  write('docs/_site/index.md')
  write('docs/node_modules/dep/README.md')
  return root
}

function run(gate, root) {
  const r = spawnSync('node', [gate, '--root', root], { encoding: 'utf8' })
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` }
}

test('the docs walkers read the site page and none of the toolchain', () => {
  const root = fixture()
  for (const gate of GATES) {
    const r = run(gate, root)
    const name = path.basename(gate)
    assert.doesNotMatch(r.out, /vendor|_site|node_modules/, `${name} read a skipped tree: ${r.out}`)
    assert.equal(r.code, 0, `${name} failed on an honest tree: ${r.out}`)
  }
})

test('the frontmatter walker still bites on a page of the site', () => {
  const root = fixture()
  fs.writeFileSync(path.join(root, 'docs', 'bare.md'), '# no frontmatter\n')
  const r = run(GATES[0], root)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /docs\/bare\.md: no frontmatter block/)
})
