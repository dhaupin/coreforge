'use strict'

// tests/docs-own-rig.test.cjs - `docs.enabled: false` means "not your docs half".
//
// The defect this pins: every docs leg woke on `docs/` existing, so a tree that
// said in its config that it ships its OWN docs rig was still graded by the
// shell's rules. The two rigs disagree by construction - the shell wants
// `permalink: guides/x` and a rig that links by permalink wants `/guides/x` -
// so no tree satisfied both, and the only way to say "not yours" was to move
// the directory out of the way before the gate run and back afterwards.
//
// The fixture is a real stamp (no mocks): a docs page the frontmatter gate must
// refuse, first with the docs half on, then with `enabled: false`.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = resolve(dirname(__filename), '..')
const CLI = join(REPO, 'bin', 'coreforge.mjs')
const dirs = []
test.after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true })
})

function run(args, cwd = REPO) {
  return spawnSync(process.execPath, args, { cwd, encoding: 'utf8' })
}

function stamp() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-docsrig-'))
  dirs.push(dir)
  const r = run([CLI, 'create', '--dir', dir, '--name', 'docsrig', '--url', 'https://docsrig.example.com', '--repo', 'dhaupin/docsrig'])
  assert.equal(r.status, 0, `create failed: ${r.stderr || r.stdout}`)
  return dir
}

// The adopter's own rig: a config the shell did not write, and a page that
// carries a leading-slash permalink - legal in the rig, refused by the shell.
function ownRig(dir) {
  mkdirSync(join(dir, 'docs'), { recursive: true })
  writeFileSync(join(dir, 'docs', '_config.yml'), 'title: docsrig docs\nbaseurl: /docsrig\n')
  writeFileSync(
    join(dir, 'docs', 'guide.md'),
    ['---', 'permalink: /guide', 'layout: default', 'title: "A guide"', 'description: "The rig links by permalink, so the slash stays."', '---', '', 'body', ''].join('\n'),
  )
}

function docsOff(dir) {
  const cfg = join(dir, 'site.config.js')
  const before = readFileSync(cfg, 'utf8')
  const after = before.replace(/(docs:\s*\{[\s\S]*?)enabled:\s*true/, '$1enabled: false')
  assert.notEqual(after, before, 'the stamp must carry docs.enabled: true to flip')
  writeFileSync(cfg, after)
  // The documented flow is edit the config, then `coreforge sync` - `check`
  // probes the derived surfaces now, so a tree flipped without a sync is red
  // for the right reason and would drown the leg this helper exists to test.
  const synced = run([CLI, 'sync'], dir)
  assert.equal(synced.status, 0, `sync after flipping docs.enabled must pass: ${synced.stdout}${synced.stderr}`)
}

test('docs gates grade docs/ while the docs half is the shell\'s', () => {
  const dir = stamp()
  ownRig(dir)
  const r = run([CLI, 'check'], dir)
  assert.notEqual(r.status, 0, 'the shell\'s frontmatter rule must refuse a leading-slash permalink')
  // A gate that fails reports on stderr (the refusal is evidence, not progress).
  assert.match(r.stdout + r.stderr, /FRONTMATTER: FAIL/)
})

test('docs.enabled: false takes the docs half out of the run', () => {
  const dir = stamp()
  ownRig(dir)
  docsOff(dir)
  const r = run([CLI, 'check'], dir)
  assert.equal(r.status, 0, `check must pass with its own rig: ${r.stdout}${r.stderr}`)
  assert.doesNotMatch(r.stdout + r.stderr, /FRONTMATTER|DOCS LINKS|THEME-PARITY/, 'no docs leg may run for a tree that owns its rig')
})

test('the flag, not the directory, is what the gate table reads', () => {
  const dir = stamp()
  ownRig(dir)
  // A directory alone never silences a gate: the docs half is still the
  // shell's until the config says otherwise.
  const r = run([CLI, 'check'], dir)
  assert.match(r.stdout + r.stderr, /FRONTMATTER: FAIL/)
  docsOff(dir)
  const after = run([CLI, 'check'], dir)
  assert.doesNotMatch(after.stdout + after.stderr, /FRONTMATTER/)
})
