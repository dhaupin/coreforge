'use strict'

// The docs link gate's page-relative leg (rule #3: a bug caught twice becomes
// a gate).
//
// The gate used to resolve relative links against the SOURCE tree, which
// always holds the file, so a served-broken link never bit. On a
// no-trailing-slash permalink page the browser reads `<baseurl>/foo` as a FILE
// and resolves `./x` / `../x` one level off - a real 404 (the gistory +
// poststruct discussions break, family-wide 2026-11-04). Internal links are
// root-absolute; this leg proves the gate refuses the relative shape by name
// and still passes the root-absolute one.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const GATE = path.join(__dirname, '..', 'lib', 'gates', 'check-docs-links.cjs')

function fixture(body, baseurl = '/demo') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-links-'))
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(root, 'docs', '_config.yml'), `baseurl: ${baseurl}\n`)
  fs.writeFileSync(path.join(root, 'docs', 'index.md'),
    '---\npermalink: /\nlayout: default\ntitle: "Home"\n---\n\n# Home\n\n' + body + '\n')
  fs.writeFileSync(path.join(root, 'docs', 'guide.md'),
    '---\npermalink: /guide\nlayout: default\ntitle: "Guide"\n---\n\n# Guide\n')
  // The menu is a required surface: a page it does not reach fails the gate, so
  // every fixture ships a menu that lists its pages (the rule has its own legs).
  fs.mkdirSync(path.join(root, 'docs', '_data'), { recursive: true })
  fs.writeFileSync(path.join(root, 'docs', '_data', 'nav.yml'),
    '- title: Start\n  items:\n  - title: Home\n    url: /\n  - title: Guide\n    url: /guide\n')
  return root
}

function run(root) {
  const r = spawnSync('node', [GATE, '--root', root], { encoding: 'utf8' })
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` }
}

test('a root-absolute link to a real page passes', () => {
  const r = run(fixture('See [guide](/demo/guide).'))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /DOCS LINKS: PASS/)
})

test('a page-relative link is refused by name', () => {
  const r = run(fixture('See [release](./announcing-v1.0.0).'))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /relative/)
})

test('a parent-relative link is refused too (the ../../test/ shape)', () => {
  const r = run(fixture('See [spec](../../test/x.test.js).'))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /relative/)
})

test('an external link is the author\'s business (not refused)', () => {
  const r = run(fixture('See [gh](https://github.com/dhaupin/coreforge).'))
  assert.equal(r.code, 0, r.out)
})

// The prefix is a PATH prefix. With baseurl /r, the old check read
// `/release-lanes/` as "prefix /r, then /elease-lanes" and called a real page a
// bad permalink. The same blind spot hid the opposite bug: a link that names a
// real permalink but omits the prefix 404s in production, and the gate passed
// it - which is how the dogfood shipped /release-lanes/ and /connectors/ dead.
test('a page under a one-letter prefix is not read as a stripped prefix', () => {
  const root = fixture('See [guide](/r/guide).')
  fs.writeFileSync(path.join(root, 'docs', '_config.yml'), 'baseurl: /r\n')
  fs.writeFileSync(path.join(root, 'docs', 'release-lanes.md'),
    '---\npermalink: /release-lanes/\nlayout: default\ntitle: "Release"\n---\n\n# Release\n')
  fs.writeFileSync(path.join(root, 'docs', 'index.md'),
    '---\npermalink: /\nlayout: default\ntitle: "Home"\n---\n\n# Home\n\nSee [release](/r/release-lanes/).\n')
  fs.writeFileSync(path.join(root, 'docs', '_data', 'nav.yml'),
    '- title: Start\n  items:\n  - title: Home\n    url: /\n  - title: Guide\n    url: /guide\n  - title: Release\n    url: /release-lanes/\n')
  const r = run(root)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /DOCS LINKS: PASS/)
})

test('a link that omits the site prefix is refused by name', () => {
  const r = run(fixture('See [guide](/guide).'))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /missing site prefix - use \/demo\/guide/)
})

// The baseurl is a YAML scalar and sync quotes it, so the gate has to read the
// VALUE, not the token. Reading the token made a root-mounted stamped site
// refuse every one of its own links ("use \"\"/why/") on its first `doctor`,
// and made a quoted deploy path disable the missing-prefix check silently.
test('a quoted empty baseurl is a root mount, not the string ""', () => {
  const r = run(fixture('See [guide](/guide).', '""'))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /DOCS LINKS: PASS/)
})

test('baseurl / is a root mount too', () => {
  const r = run(fixture('See [guide](/guide).', '/'))
  assert.equal(r.code, 0, r.out)
})

test('a quoted deploy path still refuses a link that omits it', () => {
  const r = run(fixture('See [guide](/guide).', '"/demo"'))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /missing site prefix - use \/demo\/guide/)
})

test('a quoted deploy path still accepts a link that carries it', () => {
  const r = run(fixture('See [guide](/demo/guide).', '"/demo"'))
  assert.equal(r.code, 0, r.out)
})

// Issue #309: the shell ships its docs links through Jekyll's resolver, so a
// path-mounted site does not inherit a link that only works at the mount the
// dogfood happens to use. Two halves: the form renders under any baseurl, and
// the gate actually reads it (a Liquid link used to fall through the URL regex
// and was never checked at all).

test('a relative_url link passes at a root mount', () => {
  const r = run(fixture("See [guide]({{ '/guide/' | relative_url }}).", '""'))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /DOCS LINKS: PASS/)
})

test('a relative_url link passes at a path mount (the adopter case)', () => {
  const r = run(fixture("See [guide]({{ '/guide/' | relative_url }}).", '"/demo"'))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /DOCS LINKS: PASS/)
})

test('a site.baseurl link passes at a root mount and a path mount', () => {
  for (const base of ['""', '"/demo"']) {
    const r = run(fixture('See [guide]({{ site.baseurl }}/guide/).', base))
    assert.equal(r.code, 0, `${base}: ${r.out}`)
    assert.match(r.out, /DOCS LINKS: PASS/, `${base}: ${r.out}`)
  }
})

test('a site.baseurl link to a missing page is refused, and a title does not hide it', () => {
  const r = run(fixture('See [gone]({{ site.baseurl }}/gone/ "Gone").', '"/demo"'))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /BROKEN \(bad permalink\) in index\.md/, r.out)
})

test('a relative_url link to a page that does not exist is refused', () => {
  const r = run(fixture("See [gone]({{ '/gone/' | relative_url }}).", '"/demo"'))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /BROKEN \(bad permalink\) in index\.md/)
})

test('a bare root-absolute link is still refused at a path mount, next to a Liquid one', () => {
  const r = run(fixture("See [guide]({{ '/guide/' | relative_url }}) and [bare](/guide).", '"/demo"'))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /missing site prefix - use \/demo\/guide/)
})

test('a markdown title after the URL does not hide the link', () => {
  const r = run(fixture('See [gone](/demo/gone "a title").', '"/demo"'))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /BROKEN \(bad permalink\)/)
})

test('a finding in a generated projection names the file to edit', () => {
  // The banner says "edit that file, then run npm run sync", so a finding that
  // points at the generated copy contradicts the file it is printed in: sync
  // rewrites it on the next run. The source is the cause, so the source is named.
  const root = fixture('See [nowhere](/demo/nowhere).')
  fs.writeFileSync(path.join(root, 'docs', 'alpha-guide.md'),
    '---\npermalink: alpha/guide/\nlayout: default\ntitle: "Alpha guide"\nsection: alpha\n---\n' +
    '<!-- GENERATED by coreforge sync from packages/alpha/docs/guide.md - edit that file, then run `npm run sync`. -->\n\n' +
    '# Alpha guide\n\nSee [nowhere](/demo/nowhere).\n')
  const r = run(root)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /alpha-guide\.md \(generated from packages\/alpha\/docs\/guide\.md - edit that file\)/)
})

test('a fragment may ride outside the resolver', () => {
  // The writers put the fragment outside (`{{ '/x/' | relative_url }}#why`):
  // relative_url maps a path, and a fragment never reaches the server.
  const root = fixture('See [guide]({{ \'/guide\' | relative_url }}#top).')
  const ok = run(root)
  assert.equal(ok.code, 0, ok.out)

  const bad = run(fixture('See [nope]({{ \'/nope\' | relative_url }}#top).'))
  assert.equal(bad.code, 1, bad.out)
  assert.match(bad.out, /bad permalink/)
})

// The menu is the only way into most docs pages, and nothing proved a page was
// in it: the starter nav linked 3 of the 8 pages the template ships (six
// unlisted in every stamp), and the dogfood's own menu had dropped connectors
// and release-lanes. Those two linked each other, so an inbound-link rule would
// have called both found - the rule is menu membership, not reachability.
function addPage(root, rel, permalink, extra = '') {
  const file = path.join(root, 'docs', rel)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `---\npermalink: ${permalink}\nlayout: default\ntitle: "T"\ndescription: "d"${extra}\n---\n\n# T\n`)
}

test('a page the menu does not reach is refused, by file and permalink', () => {
  const root = fixture('See [guide](/demo/guide).')
  try {
    addPage(root, 'extra.md', '/extra')
    const r = run(root)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /UNLISTED \(no docs\/_data\/nav\.yml entry\) in extra\.md -> \/extra/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a page under a listed section is found through its index', () => {
  const root = fixture('See [guide](/demo/guide).')
  try {
    fs.writeFileSync(path.join(root, 'docs', '_data', 'nav.yml'),
      '- title: Start\n  items:\n  - title: Home\n    url: /\n  - title: Guide\n    url: /guide\n  - title: Posts\n    url: /posts/\n')
    addPage(root, 'posts/one.md', '/posts/one/')
    const r = run(root)
    assert.equal(r.code, 0, r.out)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('noindex: true is the escape for a page meant to be served and not surfaced', () => {
  const root = fixture('See [guide](/demo/guide).')
  try {
    addPage(root, 'thanks.md', '/thanks/', '\nnoindex: true')
    const r = run(root)
    assert.equal(r.code, 0, r.out)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the template tree passes its own gate - every page it ships is in its menu', () => {
  const r = run(path.join(__dirname, '..', 'templates', 'site'))
  assert.equal(r.code, 0, r.out)
  assert.doesNotMatch(r.out, /UNLISTED/)
})

test('a titled link through the resolver is checked, not read as `{{`', () => {
  // The projection writes `{{ '/x/' | relative_url }} "Title"` for a titled
  // link. The resolver pattern anchored on `}}`, so the title fell through to the
  // plain-URL branch, the destination was read as `{{`, and a link the writer had
  // just corrected came back BROKEN.
  const ok = run(fixture('See [guide]({{ \'/guide\' | relative_url }} "The guide"), '
    + '[frag]({{ \'/guide\' | relative_url }}#frag "Frag"), and [query]({{ \'/guide\' | relative_url }}?q=1 "Q").'))
  assert.equal(ok.code, 0, ok.out)
  assert.match(ok.out, /DOCS LINKS: PASS/)

  const bad = run(fixture('See [gone]({{ \'/gone\' | relative_url }} "Gone").'))
  assert.equal(bad.code, 1)
  assert.match(bad.out, /BROKEN \(bad permalink\).*\{\{ '\/gone' \| relative_url \}\}/)
})
