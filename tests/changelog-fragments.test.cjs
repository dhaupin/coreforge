'use strict'

// An entry used to be a bullet under `[Unreleased]`, which is one address in one
// file, so two branches that both added an entry edited the same lines and every
// second PR was CONFLICTING. A merge driver does not fix it - the merge a PR runs
// happens on the server and ignores `.gitattributes` (probed on pipestruct, two
// branches, one line each, `merge=union` declared, still CONFLICTING). So an
// entry is a file in `changelog.d/`, and these are the rules that make that
// safe: a fragment is a type and a bullet, `[Unreleased]` is empty when the
// directory exists, a cut consumes what it folds, and a tree without the
// directory keeps the rule it had.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')

const fragments = require('../lib/changelog-fragments.cjs')

const ROOT = path.join(__dirname, '..')
const GATE = path.join(ROOT, 'lib', 'gates', 'check-changelog.cjs')
const CLI = path.join(ROOT, 'bin', 'coreforge.mjs')

const HEAD =
  '# Changelog\n\nAll notable changes are documented here.\n\nFollows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [SemVer](https://semver.org/).\n\n'

const changelog = (unreleased = '') =>
  `${HEAD}## [Unreleased]\n${unreleased}\n## [1.0.0] - 2026-12-20\n\n### Fixed\n- Something.\n`

const tree = ({ files = {}, text = changelog(), withDir = Object.keys(files).length > 0, version = '1.0.0' } = {}) => {
  const root = mkdtempSync(path.join(tmpdir(), 'changelog-fragments-'))
  writeFileSync(path.join(root, 'CHANGELOG.md'), text)
  writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'fixture', version, files: ['CHANGELOG.md'] }))
  if (withDir) {
    mkdirSync(path.join(root, 'changelog.d'))
    for (const [name, body] of Object.entries(files)) writeFileSync(path.join(root, 'changelog.d', name), body)
  }
  return root
}

const check = (options) => {
  const root = tree(options)
  try {
    return spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('an entry is a file, so the gate reads it there and not in the release section', () => {
  const result = check({ files: { '56-a-thing.md': '### Added\n- **A thing** (`src/thing.mjs`): why it exists.\n' } })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /1 fragment open/)
})

test('a fragment that is not a type and a bullet is refused, and the gate says which file', () => {
  const cases = [
    ['unknown-type.md', '### Shiny\n- x\n', /not a Keep a Changelog type/],
    ['no-bullet.md', '### Added\n', /"### Added" has no bullet/],
    ['prose.md', '### Added\nthis is not a bullet\n', /is not a bullet under a "### <type>"/],
    ['orphan.md', '- a bullet with no heading\n', /a bullet before its first "### <type>"/],
    ['empty.md', '', /no "### <type>" section/],
    ['Not-Lowercase.md', '### Added\n- x\n', /a fragment name is lowercase/],
  ]
  for (const [name, body, why] of cases) {
    const result = check({ files: { [name]: body } })
    assert.equal(result.status, 1, `${name} should be refused`)
    assert.match(result.stdout, why, name)
    assert.match(result.stdout, new RegExp(`changelog\\.d/${name.replace('.', '\\.')}`), name)
  }
})

test('[Unreleased] is not a place to write, so a bullet there is refused and pointed at changelog.d', () => {
  const result = check({ text: changelog('\n### Added\n- a bullet that would conflict\n'), withDir: true })
  assert.equal(result.status, 1)
  assert.match(result.stdout, /\[Unreleased\] carries "### Added" - an entry is a file in changelog\.d\//)
})

test('a tree without changelog.d/ keeps the old rule: [Unreleased] may carry entries', () => {
  const result = check({ text: changelog('\n### Added\n- a mid-cycle note\n'), withDir: false })
  assert.equal(result.status, 0, result.stderr)
  // The PASS line is unchanged for a tree that has not opted in - no fragment
  // count, because there is no fragment directory to count.
  assert.doesNotMatch(result.stdout, /fragment/)
})

test('.gitkeep is not a fragment, so a cut cannot disarm the law by emptying the directory', () => {
  const root = tree({ withDir: true })
  try {
    writeFileSync(path.join(root, 'changelog.d', '.gitkeep'), '')
    const read = fragments.read(root)
    assert.deepEqual(read.problems, [])
    assert.deepEqual(read.fragments, [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('two fragments of one type fold into one section, in canonical type order', () => {
  const body = fragments.render([
    { name: 'b.md', blocks: [{ type: 'Fixed', bullets: ['- second'] }] },
    { name: 'a.md', blocks: [{ type: 'Added', bullets: ['- first'] }] },
    { name: 'c.md', blocks: [{ type: 'Added', bullets: ['- third'] }] },
  ])
  assert.equal(body, '### Added\n- first\n- third\n\n### Fixed\n- second\n')
})

test('a fold consumes what it folds, so a cut cannot ship one entry twice', () => {
  const root = tree({ files: { 'a.md': '### Added\n- one\n', 'b.md': '### Changed\n- two\n' } })
  try {
    const first = fragments.fold(root)
    assert.equal(first.count, 2)
    assert.equal(first.body, '### Added\n- one\n\n### Changed\n- two\n')
    assert.deepEqual(readdirSync(path.join(root, 'changelog.d')), [])
    const second = fragments.fold(root)
    assert.equal(second.count, 0)
    assert.equal(second.body, '')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a fold refuses a tree whose fragments are already wrong, before it deletes anything', () => {
  const root = tree({ files: { 'bad.md': '### Shiny\n- x\n' } })
  try {
    assert.throws(() => fragments.fold(root), /not a Keep a Changelog type/)
    assert.deepEqual(readdirSync(path.join(root, 'changelog.d')), ['bad.md'], 'a refused fold keeps its evidence')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a cut dates the section, folds the fragments, consumes them, and leaves [Unreleased] empty', () => {
  const root = tree({
    files: {
      'one.md': '### Added\n- **A thing**: why it exists.\n',
      'two.md': '### Fixed\n- **A bug**: what it did.\n',
    },
  })
  try {
    const result = fragments.cut(root, { version: '1.1.0', date: '2026-12-21' })
    assert.deepEqual(result, { status: 'cut', count: 2, previous: '1.0.0' })
    const text = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    assert.match(text, /## \[Unreleased\]\n\n## \[1\.1\.0\] - 2026-12-21\n\n### Added\n- \*\*A thing\*\*: why it exists\.\n\n### Fixed\n- \*\*A bug\*\*: what it did\.\n\n## \[1\.0\.0\]/)
    assert.deepEqual(readdirSync(path.join(root, 'changelog.d')), [])
    // The gate agrees with the file the cut wrote, which is the whole point: a
    // release commit has to be green.
    writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'fixture', version: '1.1.0', files: ['CHANGELOG.md'] }))
    const checked = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.equal(checked.status, 0, checked.stderr)
    assert.match(checked.stdout, /\[1\.1\.0\] - 2026-12-21 is the top release, 0 fragments open/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a cut is idempotent: a second run at the same version writes nothing and mints no second heading', () => {
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' } })
  try {
    fragments.cut(root, { version: '1.1.0', date: '2026-12-21' })
    const once = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    const again = fragments.cut(root, { version: '1.1.0', date: '2026-12-22' })
    assert.deepEqual(again, { status: 'already', count: 0, previous: null })
    assert.equal(readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), once)
    assert.equal(once.match(/^## \[1\.1\.0\]/gm).length, 1)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a cut carries prose already written under [Unreleased] into the release', () => {
  const root = tree({ text: changelog('\n### Changed\n- a note written before the fragments existed\n'), withDir: true })
  try {
    const result = fragments.cut(root, { version: '1.1.0', date: '2026-12-21' })
    assert.equal(result.count, 0)
    const text = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    assert.match(text, /## \[1\.1\.0\] - 2026-12-21\n\n### Changed\n- a note written before the fragments existed\n/)
    assert.match(text, /## \[Unreleased\]\n\n## \[1\.1\.0\]/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a cut keeps a CRLF file CRLF instead of converting the whole file', () => {
  const root = tree({
    files: { 'one.md': '### Added\n- **A thing**: why.\n' },
    text: changelog().replaceAll('\n', '\r\n'),
  })
  try {
    const result = fragments.cut(root, { version: '1.1.0', date: '2026-12-21' })
    assert.equal(result.status, 'cut')
    const text = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    assert.match(text, /## \[1\.1\.0\] - 2026-12-21\r\n\r\n### Added\r\n- \*\*A thing\*\*: why\.\r\n/)
    assert.equal(text.replaceAll('\r\n', '').includes('\n'), false, 'a stray LF was left in a CRLF file')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the compare-link footer is a footer: it is not folded into the release it follows', () => {
  const root = tree({
    files: { 'one.md': '### Added\n- **A thing**: why.\n' },
    text: `${HEAD}## [Unreleased]\n\n[Unreleased]: https://example.test/compare/v1.0.0...HEAD\n`,
  })
  try {
    fragments.cut(root, { version: '1.1.0', date: '2026-12-21' })
    const text = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    // The section ends where the footer begins, so nothing of the footer is
    // inside the notes a GH release would publish.
    assert.match(text, /## \[1\.1\.0\] - 2026-12-21\n\n### Added\n- \*\*A thing\*\*: why\.\n\n\[Unreleased\]: /)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a first cut points its link at the tag, not at a vnull comparison', () => {
  const root = tree({
    files: { 'one.md': '### Added\n- **A thing**: why.\n' },
    text: `${HEAD}## [Unreleased]\n\n[Unreleased]: https://example.test/compare/v1.0.0...HEAD\n`,
  })
  try {
    // The fixture's package.json carries no repository, so the cut cannot build
    // links at all; give it one.
    writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({ name: 'fixture', version: '1.0.0', files: ['CHANGELOG.md'], repository: { url: 'git+https://example.test/p.git' } }),
    )
    fragments.cut(root, { version: '1.1.0', date: '2026-12-21' })
    const text = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    assert.match(text, /^\[Unreleased\]: https:\/\/example\.test\/p\/compare\/v1\.1\.0\.\.\.HEAD$/m)
    assert.match(text, /^\[1\.1\.0\]: https:\/\/example\.test\/p\/releases\/tag\/v1\.1\.0$/m)
    assert.doesNotMatch(text, /vnull/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a cut with a release behind it still compares against it', () => {
  const root = tree({
    files: { 'one.md': '### Added\n- **A thing**: why.\n' },
    text: `${HEAD}## [Unreleased]\n\n## [1.0.0] - 2026-12-20\n\n### Fixed\n- x\n\n[Unreleased]: https://example.test/p/compare/v1.0.0...HEAD\n`,
  })
  try {
    writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({ name: 'fixture', version: '1.0.0', files: ['CHANGELOG.md'], repository: { url: 'git+https://example.test/p.git' } }),
    )
    fragments.cut(root, { version: '1.1.0', date: '2026-12-21' })
    const text = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    assert.match(text, /^\[1\.1\.0\]: https:\/\/example\.test\/p\/compare\/v1\.0\.0\.\.\.v1\.1\.0$/m)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a fresh stamp with no publisher yet still gets its changelog graded', () => {
  // `create` writes `release: { publishers: [] }` and a starter CHANGELOG.md. The
  // gate used to SKIP that tree, so the one file every new site is handed was the
  // one file nobody graded.
  const root = tree({
    files: {},
    text: '# Changelog\n\n## [Unreleased]\n\n## [0.1.0]\n\n### Added\n- the site\n',
  })
  try {
    writeFileSync(path.join(root, 'release.config.json'), JSON.stringify({ publishers: [] }))
    const result = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /^CHANGELOG: PASS \(no dated release yet - 1\.0\.0 is unreleased, so there is no claim to match\)/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a declaration that is wrong, as opposed to empty, stays the lane gate\'s to name', () => {
  const root = tree({
    files: {},
    text: '# Changelog\n\n## [Unreleased]\n\n## [0.1.0]\n\n### Added\n- the site\n',
  })
  try {
    writeFileSync(path.join(root, 'release.config.json'), JSON.stringify({ publishers: ['nope'] }))
    const result = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.equal(result.status, 0)
    assert.match(result.stdout, /^CHANGELOG: SKIP \(release declaration unreadable - check-release-lane names it: nope: no connector in lib\/publish/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a fragment with no CHANGELOG.md to fold it into is refused, not skipped', () => {
  const root = tree({ files: { 'a.md': '### Added\n- a note nothing will ship\n' }, text: '', withDir: true })
  try {
    rmSync(path.join(root, 'CHANGELOG.md'))
    const result = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stdout + result.stderr, /CHANGELOG: FAIL \(changelog\.d\/ has 1 fragment but there is no CHANGELOG\.md to fold them into\)/)
    // ...and a tree with neither still skips: nothing was adopted there.
    rmSync(path.join(root, 'changelog.d'), { recursive: true })
    const skipped = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.equal(skipped.status, 0)
    assert.match(skipped.stdout, /CHANGELOG: SKIP \(no CHANGELOG\.md in this tree\)/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('an entry written with the wrong extension is refused, not silently dropped', () => {
  const root = tree({ files: { 'ok.md': '### Added\n- a\n', 'Fix.MD': '### Fixed\n- b\n' } })
  try {
    assert.throws(() => fragments.fold(root), /changelog\.d\/Fix\.MD: not a fragment \(a fragment is <name>\.md\)/)
    assert.deepEqual(readdirSync(path.join(root, 'changelog.d')).sort(), ['Fix.MD', 'ok.md'], 'a refused fold keeps its evidence')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a directory named like a fragment is named, not handed to readFileSync', () => {
  const root = tree({ withDir: true })
  try {
    mkdirSync(path.join(root, 'changelog.d', 'sub.md'))
    assert.throws(() => fragments.fold(root), /changelog\.d\/sub\.md: not a file/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a dotfile in changelog.d/ is not a fragment, so .gitkeep and .DS_Store stay quiet', () => {
  const root = tree({ withDir: true })
  try {
    writeFileSync(path.join(root, 'changelog.d', '.gitkeep'), '')
    writeFileSync(path.join(root, 'changelog.d', '.DS_Store'), 'junk')
    assert.deepEqual(fragments.read(root).problems, [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a cut refuses a version that is not semver, a date that is not a day, and a release with nothing in it', () => {
  const root = tree({ withDir: true })
  try {
    assert.throws(() => fragments.cut(root, { version: 'next', date: '2026-12-21' }), (e) => e.code === 'changelog_version')
    assert.throws(() => fragments.cut(root, { version: '1.1.0', date: '21-12-2026' }), (e) => e.code === 'changelog_date')
    assert.throws(() => fragments.cut(root, { version: '1.1.0', date: '2026-12-21' }), (e) => e.code === 'changelog_empty')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a cut refuses a version below the newest section, and leaves the fragment for the right cut', () => {
  // `release cut 0.0.1` on a 0.1.0 tree folded a fragment into a [0.0.1] heading
  // above [0.1.0]: history out of order, the fragment eaten, and a changelog the
  // tree's own gate refuses (top release heading is [0.0.1], but package.json
  // says 0.1.0).
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' } })
  try {
    assert.throws(
      () => fragments.cut(root, { version: '0.9.0', date: '2026-12-21' }),
      (e) => e.code === 'changelog_order' && /0\.9\.0 is not newer than \[1\.0\.0\], the newest section/.test(e.message),
    );
    assert.deepEqual(fragments.read(root).problems, [])
    assert.deepEqual(fragments.read(root).fragments.map((f) => f.name), ['one.md'], 'a refused cut eats nothing')
    // The version the tree is actually at still cuts.
    assert.equal(fragments.cut(root, { version: '1.1.0', date: '2026-12-21' }).status, 'cut')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('coreforge release cut is the verb an adopter runs, and it names what is left', () => {
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' } })
  try {
    const cut = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', root, '--date', '2026-12-21'], { encoding: 'utf8' })
    assert.equal(cut.status, 0, cut.stderr)
    assert.match(cut.stdout, /release cut: \[1\.1\.0\] dated 2026-12-21, folded 1 fragment/)
    // The fixture carries one package.json and no README, no web/package.json and
    // no `template` script, so the advice names only what it has.
    assert.match(cut.stdout, /still to do in one commit: bump package\.json, then tag v1\.1\.0/)
    assert.doesNotMatch(cut.stdout, /web\/package\.json/)
    assert.doesNotMatch(cut.stdout, /npm run template/)
    assert.match(readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), /## \[1\.1\.0\] - 2026-12-21/)

    const again = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', root], { encoding: 'utf8' })
    assert.equal(again.status, 0, again.stderr)
    assert.match(again.stdout, /already has a section - nothing written/)

    const bare = spawnSync(process.execPath, [CLI, 'release', 'cut'], { encoding: 'utf8' })
    assert.equal(bare.status, 2)
    assert.match(bare.stderr, /FAIL \(no version\)/)

    // `--root` is a flag the guard accepts, so it has to select the tree: read as
    // a positional it only worked when a version came first.
    const other = tree({ files: { 'one.md': '### Added\n- **Another thing**: why.\n' } })
    try {
      const viaRoot = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', '--root', other, '--date', '2026-12-21'], { encoding: 'utf8' })
      assert.equal(viaRoot.status, 0, viaRoot.stderr)
      assert.match(readFileSync(path.join(other, 'CHANGELOG.md'), 'utf8'), /## \[1\.1\.0\] - 2026-12-21/)
      const dangling = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', '--root'], { encoding: 'utf8' })
      assert.equal(dangling.status, 2)
      assert.match(dangling.stderr, /FAIL \(--root needs a value \(got nothing\)\)/)
    } finally {
      rmSync(other, { recursive: true, force: true })
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

// The trap this closes: a section can be dated before the cut (a hand-written
// release entry, or a tree that predated changelog.d/), and `cut` used to
// answer "already" and fold nothing - so a release body shipped without the
// open fragments while the gate stayed green. On 2026-12-19 that was twelve
// fragments against a section dated three days ahead.
test('a cut folds open fragments into a section that already exists, and re-dates it', () => {
  const text = `${HEAD}## [Unreleased]\n\n## [1.1.0] - 2026-12-01\n\n### Fixed: a hand-written entry\n\nProse the maintainer wrote.\n\n## [1.0.0] - 2026-12-20\n\n### Fixed\n- Something.\n`
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' }, text, version: '1.1.0' })
  try {
    const result = fragments.cut(root, { version: '1.1.0', date: '2026-12-22' })
    assert.deepEqual(result, { status: 'folded', count: 1, previous: null })
    const after = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    assert.match(after, /^## \[1\.1\.0\] - 2026-12-22$/m, 'the section is re-dated to the cut')
    assert.match(after, /### Added\n- \*\*A thing\*\*: why\./, 'the fragment is in the section')
    assert.match(after, /### Fixed: a hand-written entry/, 'the prose already there is kept')
    assert.equal(after.match(/^## \[1\.1\.0\]/gm).length, 1, 'no second heading')
    assert.deepEqual(readdirSync(path.join(root, 'changelog.d')), [], 'the fragment is consumed')
    assert.match(after, /## \[Unreleased\]\n\n## \[1\.1\.0\]/, '[Unreleased] stays on top and empty')
    const checked = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.equal(checked.status, 0, checked.stderr)
    assert.match(checked.stdout, /0 fragments open/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

// The release body is cut from the dated section, so an entry still sitting in
// changelog.d/ is work in the tarball that the notes omit. `release-notes` is
// the last place that can refuse before the release object is minted.
test('release-notes refuses a body that omits open fragments, and names the fix', () => {
  const notes = path.join(ROOT, 'lib', 'release-notes.cjs')
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' }, version: '1.0.0' })
  try {
    const refused = spawnSync(process.execPath, [notes, '1.0.0', '--root', root], { encoding: 'utf8' })
    assert.equal(refused.status, 1)
    assert.equal(refused.stdout, '', 'no body is written when the body would be incomplete')
    assert.match(refused.stderr, /changelog\.d\/ still holds 1 open fragment\(s\) \(one\.md\)/)
    assert.match(refused.stderr, /coreforge release cut 1\.0\.0/)

    // with the directory empty the body is written as before
    rmSync(path.join(root, 'changelog.d', 'one.md'))
    const ok = spawnSync(process.execPath, [notes, '1.0.0', '--root', root], { encoding: 'utf8' })
    assert.equal(ok.status, 0, ok.stderr)
    assert.match(ok.stdout, /### Fixed\n- Something\./)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the advice after a cut is read from the tree, not assumed', () => {
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' } })
  try {
    // The dogfood shape: a site version, a README status line, a template script.
    writeFileSync(path.join(root, 'README.md'), '# Fixture\n\nStatus: **1.1.0**.\n')
    mkdirSync(path.join(root, 'web'), { recursive: true })
    writeFileSync(path.join(root, 'web', 'package.json'), JSON.stringify({ name: 'fixture-web', version: '1.1.0' }))
    writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({ name: 'fixture', version: '1.0.0', scripts: { template: 'node -e 0' } }),
    )
    const cut = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', root, '--date', '2026-12-21'], { encoding: 'utf8' })
    assert.equal(cut.status, 0, cut.stderr)
    assert.match(cut.stdout, /bump package\.json \+ web\/package\.json and the README status line/)
    assert.match(cut.stdout, /refresh the receipt \(npm run template && coreforge update --adopt\)/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a tree that keeps one version truth is not told to write a second', () => {
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' } })
  try {
    // mycelium's shape: web/package.json exists and carries no version (its own
    // check_release.py fails one), and the README has no status line.
    mkdirSync(path.join(root, 'web'), { recursive: true })
    writeFileSync(path.join(root, 'web', 'package.json'), JSON.stringify({ name: 'fixture-web', private: true }))
    writeFileSync(path.join(root, 'README.md'), '# Fixture\n\nNo status line here.\n')
    const cut = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', root, '--date', '2026-12-21'], { encoding: 'utf8' })
    assert.equal(cut.status, 0, cut.stderr)
    assert.match(cut.stdout, /bump package\.json, then tag v1\.1\.0/)
    assert.doesNotMatch(cut.stdout, /web\/package\.json/)
    assert.doesNotMatch(cut.stdout, /README status line/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('release.afterCut names the derived data a fold leaves stale', () => {
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' } })
  try {
    writeFileSync(
      path.join(root, 'site.config.js'),
      "export default { name: 'fixture', release: { afterCut: ['npm run ledger', 'node scripts/frames.mjs'] } }\n",
    )
    const cut = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', root, '--date', '2026-12-21'], { encoding: 'utf8' })
    assert.equal(cut.status, 0, cut.stderr)
    assert.match(cut.stdout, /regenerate the derived data \(npm run ledger, node scripts\/frames\.mjs\)/)
    assert.match(cut.stdout, /then tag v1\.1\.0/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('--run-after-cut runs the declared steps, and a failing step fails the verb', () => {
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' } })
  try {
    const ok = "node -e \"require('node:fs').writeFileSync('ran.txt','ok')\""
    writeFileSync(path.join(root, 'site.config.js'), `export default { name: 'fixture', release: { afterCut: [${JSON.stringify(ok)}] } }\n`)
    const ran = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', root, '--date', '2026-12-21', '--run-after-cut'], { encoding: 'utf8' })
    assert.equal(ran.status, 0, ran.stderr)
    assert.equal(readFileSync(path.join(root, 'ran.txt'), 'utf8'), 'ok')
    assert.match(ran.stdout, /ran the declared derived data/)

    const bad = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' } })
    try {
      writeFileSync(path.join(bad, 'site.config.js'), "export default { name: 'fixture', release: { afterCut: ['node -e \"process.exit(3)\"'] } }\n")
      const failed = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', bad, '--date', '2026-12-21', '--run-after-cut'], { encoding: 'utf8' })
      assert.equal(failed.status, 1)
      assert.match(failed.stderr, /release\.afterCut step exited 3/)
      // The fold itself is on disk: the step failed, not the notes.
      assert.match(readFileSync(path.join(bad, 'CHANGELOG.md'), 'utf8'), /## \[1\.1\.0\] - 2026-12-21/)
    } finally {
      rmSync(bad, { recursive: true, force: true })
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('--dry-run prints the section it would write and writes nothing', () => {
  const root = tree({ files: { 'one.md': '### Added\n- **A thing**: why.\n' } })
  try {
    const before = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    const dry = spawnSync(
      process.execPath,
      [CLI, 'release', 'cut', '1.1.0', root, '--date', '2026-12-21', '--dry-run'],
      { encoding: 'utf8' },
    )
    assert.equal(dry.status, 0, dry.stderr)
    assert.match(dry.stdout, /would date 2026-12-21 and fold 1 fragment \(dry run, nothing written\)/)
    assert.match(dry.stdout, /## \[1\.1\.0\] - 2026-12-21/)
    assert.match(dry.stdout, /### Added\n- \*\*A thing\*\*: why\./)
    assert.equal(readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), before, 'a dry run leaves the changelog alone')
    assert.deepEqual(readdirSync(path.join(root, 'changelog.d')), ['one.md'], 'a dry run consumes no fragment')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
