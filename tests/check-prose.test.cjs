// The prose-flow law had a tool and no gate: `lib/unwrap-prose.cjs` joins
// hard-wrapped paragraphs, and nothing in the battery ran it, so the shell's own
// README/docs/shared pages were hard-wrapped while the rule said they could not
// be. It also had no `--check`, so it could not be a gate at all - and a flag
// read as a path died in readFileSync with a raw ENOENT.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-prose.cjs')
const CLI = path.join(REPO, 'lib', 'unwrap-prose.cjs')

const WRAPPED = 'A paragraph that somebody hard-wrapped at\nseventy-two columns, which is the habit\nthe rule retires.\n'
const FLOWING = 'A paragraph that flows on one line, however long it runs, because the convention is that it does.\n'
const JOINED = 'A paragraph that somebody hard-wrapped at seventy-two columns, which is the habit the rule retires.\n'

function tree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-prose-'))
  // MANIFEST.md is the shell marker: the gate skips an adopter tree.
  files = { 'MANIFEST.md': FLOWING, ...files }
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, body)
  }
  return dir
}

const gate = (dir) => spawnSync(process.execPath, [GATE], { env: { ...process.env, COREFORGE_ROOT: dir }, encoding: 'utf8' })
const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })

test('a hard-wrapped living file fails at cause', () => {
  const dir = tree({ 'README.md': WRAPPED, 'docs/page.md': FLOWING })
  try {
    const r = gate(dir)
    assert.equal(r.status, 1)
    assert.match(r.stdout, /README\.md:1: hard-wrapped prose/)
    assert.match(r.stderr, /PROSE: FAIL \(1 of 3 living file\(s\)/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a cache directory is not this tree\'s prose', () => {
  // A local `pytest` run leaves `.pytest_cache/README.md`, and a virtualenv
  // leaves a thousand third-party READMEs. The gate kept its own skip list, so
  // the first graded the cache and the second would have graded faiss.
  const dir = tree({
    'README.md': FLOWING,
    '.pytest_cache/README.md': WRAPPED,
    '.venv/lib/site-packages/faiss/README.md': WRAPPED,
    'node_modules/pkg/README.md': WRAPPED,
  })
  try {
    const r = gate(dir)
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.match(r.stdout, /PROSE: PASS \(2 living file\(s\) flow/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('flowing prose passes', () => {
  const dir = tree({ 'README.md': FLOWING, 'docs/page.md': FLOWING })
  try {
    const r = gate(dir)
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /PROSE: PASS \(3 living file\(s\) flow/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('dated history keeps its era wrapping', () => {
  // CHANGELOG and labs/TASKS.md are receipts, not prose. A gate that re-flowed
  // them would rewrite every past release's line breaks in one commit.
  const dir = tree({ 'CHANGELOG.md': WRAPPED, 'labs/TASKS.md': WRAPPED, 'README.md': FLOWING })
  try {
    const r = gate(dir)
    assert.equal(r.status, 0, r.stderr)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('--check reports without writing, and the flow writes', () => {
  const dir = tree({ 'README.md': WRAPPED })
  const file = path.join(dir, 'README.md')
  try {
    const check = cli('--check', file)
    assert.equal(check.status, 1)
    assert.match(check.stdout, /would flow/)
    assert.equal(fs.readFileSync(file, 'utf8'), WRAPPED, '--check must not write')

    const flow = cli(file)
    assert.equal(flow.status, 0, flow.stderr)
    assert.equal(fs.readFileSync(file, 'utf8'), JOINED)

    const again = cli('--check', file)
    assert.equal(again.status, 0)
    assert.match(again.stdout, /1 file\(s\) flow/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a flag is never a path, and no paths is never a pass', () => {
  const unknown = cli('--dry-run', 'README.md')
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /unknown flag --dry-run - known: --check, --help/)

  const empty = cli()
  assert.equal(empty.status, 2)
  assert.match(empty.stderr, /no files given - a run with no paths is not a pass/)

  const missing = cli('--check', '/tmp/coreforge-no-such-file.md')
  assert.equal(missing.status, 2)
  assert.match(missing.stderr, /no such file/)
})

// The gate read `COREFORGE_ROOT` and the package it lives in, and ignored the
// `--root` every caller passes: an installed adopter was graded on the
// PACKAGE's prose ("65 living files flow") while its own tree was never read.
// A non-shell tree is a SKIP - not a pass over somebody else's words.
test('--root decides the tree: an adopter tree is a SKIP, not a pass over the package', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-prose-root-'))
  fs.writeFileSync(path.join(dir, 'README.md'), WRAPPED)
  const r = spawnSync(process.execPath, [GATE, '--root', dir], { encoding: 'utf8' })
  fs.rmSync(dir, { recursive: true, force: true })
  const out = `${r.stdout}${r.stderr}`
  assert.equal(r.status, 0, out)
  assert.match(out, /PROSE: SKIP \(not the shell/)
  assert.doesNotMatch(out, /living file/, 'the package\'s own prose is not what --root asked for')
})

test('a CRLF file flows and stays CRLF, so the check converges', () => {
  // Splitting on '\n' left a \r on every line: the joined paragraphs lost theirs
  // and the blank lines kept theirs, so a Windows checkout came back with mixed
  // endings - and `--check` then failed forever, because the rewrite never
  // produced the file it had just written.
  const dir = tree({ 'README.md': WRAPPED.replaceAll('\n', '\r\n') })
  try {
    const write = cli(path.join(dir, 'README.md'))
    assert.equal(write.status, 0, write.stderr)
    const text = fs.readFileSync(path.join(dir, 'README.md'), 'utf8')
    assert.equal(text.replaceAll('\r\n', '').includes('\n'), false, 'a bare LF was left in a CRLF file')
    assert.equal(text.replaceAll('\r\n', '\n'), JOINED)
    const check = cli('--check', path.join(dir, 'README.md'))
    assert.equal(check.status, 0, check.stdout + check.stderr)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
