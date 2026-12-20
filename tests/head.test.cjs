'use strict'

// tests/head.test.cjs - R?/fix: the baked head, both ways.
//
// The broken shape is copied from the real page: prestruct anchors its tags at
// the first `</head>`, so a comment in head.html that spells the tag out takes
// the injection into the comment and leaks its tail into the document.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const GATE = join(ROOT, 'lib', 'gates', 'check-head.cjs')

const CLEAN = `<!doctype html>
<html><head>
<meta property="og:title" content="ok" />
<script type="application/ld+json">{"@type":"WebSite"}</script>
<!-- a comment that stays inside the head -->
</head>
<body><div id="root"></div></body></html>
`

// The real broken shape, copied from the live page: the injected block carries
// its own `<!-- Open Graph -->`, whose closer ends the outer comment early, so
// the head closes at the literal tag inside the comment and the comment's tail
// renders as body text.
const BROKEN = `<!doctype html>
<html><head>
<!--
  head.html - the site's <head> extras (font preloads, the consent bootstrap,
  analytics). Injected before   <meta name="deploy-id" content="abc" />
    <!-- Open Graph -->
    <meta property="og:type" content="website" />
  </head> by vite.config.js.

  Site-owned: \`update\` never overwrites this file.
-->

</head>
<body><div id="root"></div></body></html>
`

const COMMENTED_OG = `<!doctype html>
<html><head>
<!-- <meta property="og:title" content="gone" /> -->
</head>
<body></body></html>
`

function run(pages) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-head-'))
  mkdirSync(join(root, 'web', 'dist'), { recursive: true })
  for (const [name, html] of Object.entries(pages)) {
    writeFileSync(join(root, 'web', 'dist', name), html)
  }
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('a clean head passes', () => {
  const res = run({ 'index.html': CLEAN })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /HEAD: PASS \(1 baked page/)
})

test('the real broken shape fails: unclosed comment in the head', () => {
  const res = run({ 'index.html': BROKEN })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /unclosed comment/)
  assert.match(res.stderr, /comment text leaked between <\/head> and <body>/)
})

test('a tag that only lives inside a comment fails', () => {
  const res = run({ 'index.html': COMMENTED_OG })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /og:title exists only inside a comment/)
})

test('no build to judge is a skip, not a failure', () => {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-head-'))
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  assert.equal(res.status, 0)
  assert.match(res.stdout, /HEAD: SKIP/)
})

test('a dist with no HTML is a failure, not a pass on zero pages', () => {
  // A prerender that emitted only assets, or a --dist naming the wrong dir,
  // read as "0 baked page(s)" and PASSED - the one audit that grades the
  // shipped bytes was green on an empty tree.
  const root = mkdtempSync(join(tmpdir(), 'coreforge-head-'))
  try {
    mkdirSync(join(root, 'web', 'dist', 'assets'), { recursive: true })
    writeFileSync(join(root, 'web', 'dist', 'assets', 'index.css'), 'body{}')
    const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.equal(res.status, 1, res.stdout + res.stderr)
    assert.match(res.stderr, /HEAD: FAIL \(no \.html under web\/dist - the build emitted nothing, or --dist names the wrong directory\)/)
    assert.doesNotMatch(res.stdout, /PASS/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the live build passes when one is present', () => {
  if (!existsSync(join(ROOT, 'web', 'dist'))) return
  const res = spawnSync(process.execPath, [GATE], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr)
})
