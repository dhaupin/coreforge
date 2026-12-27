'use strict'

// tests/shipped.test.cjs - check-shipped, both ways, against the real tool.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync, readFileSync, cpSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const GATE = join(ROOT, 'lib', 'gates', 'check-shipped.cjs')

function fixture(dist) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-shipped-'))
  if (dist) {
    mkdirSync(join(root, 'web', 'dist'), { recursive: true })
    for (const [name, html] of Object.entries(dist)) writeFileSync(join(root, 'web', 'dist', name), html)
  }
  return root
}

function run(root, extra = []) {
  const res = spawnSync(process.execPath, [GATE, '--root', root, ...extra], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('the live tree passes once it has been built', (t) => {
  if (!existsSync(join(ROOT, 'web', 'dist', 'index.html'))) {
    t.skip('no web/dist - the build has not run in this checkout')
    return
  }
  const res = spawnSync(process.execPath, [GATE], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stdout + res.stderr)
  assert.match(res.stdout, /SHIPPED: PASS/)
})

test('a page with no head fails by the tool it names', () => {
  const res = run(fixture({ 'index.html': '<!doctype html><html><head></head><body><p>bare</p></body></html>' }))
  assert.equal(res.status, 1)
  assert.match(res.stdout, /FAIL index\.html: missing <title>/)
  assert.match(res.stderr, /SHIPPED: FAIL \(poststruct refused the baked tree\)/)
})

test('a tree with no build skips instead of failing', () => {
  const res = run(fixture(null))
  assert.equal(res.status, 0)
  assert.match(res.stdout, /SHIPPED: SKIP \(no web\/dist/)
})

// The budget is the whole point of the pin: the prose pack reports at warn, so
// without a budget a filler word is a green build. The fixture is the live
// page with one sentence added, which is exactly the regression the gate is
// supposed to catch, and the second run proves the budget is a knob and not a
// second refusal.
test('a filler word fails at the default budget and passes when the budget allows it', (t) => {
  const live = join(ROOT, 'web', 'dist', 'index.html')
  if (!existsSync(live)) {
    t.skip('no web/dist - the build has not run in this checkout')
    return
  }
  // A copy of the live tree, not a lone page: a fixture with no sitemap or
  // 404 fails for reasons that have nothing to do with the budget.
  const copy = () => {
    const root = mkdtempSync(join(tmpdir(), 'coreforge-shipped-'))
    cpSync(join(ROOT, 'web', 'dist'), join(root, 'web', 'dist'), { recursive: true })
    const page = readFileSync(join(root, 'web', 'dist', 'index.html'), 'utf8').replace('</body>', '<p>We actually shipped it.</p></body>')
    writeFileSync(join(root, 'web', 'dist', 'index.html'), page)
    return root
  }
  const strict = run(copy())
  assert.equal(strict.status, 1, strict.stdout + strict.stderr)
  assert.match(strict.stdout, /WARN index\.html: 1 filler word: "actually"/)
  assert.match(strict.stderr, /1 warning\(s\) over the --max-warnings budget of 0/)
  assert.match(strict.stderr, /SHIPPED: FAIL \(poststruct refused the baked tree\)/)

  const lenient = run(copy(), ['--max-warnings', '1'])
  assert.equal(lenient.status, 0, lenient.stdout + lenient.stderr)
  assert.match(lenient.stdout, /max-warnings 1/)
})

// Gistory and Vant ship a poststruct.config.js because comments and
// scope.is404 are part of the contract. The gate used to read only .json, so
// it replaced the site's budget and checks with the shell defaults; the JS
// wrapper now imports the tree's config and leaves its numbers in place.
test('a JS poststruct config owns its budget and checks', (t) => {
  const live = join(ROOT, 'web', 'dist', 'index.html')
  if (!existsSync(live)) {
    t.skip('no web/dist - the build has not run in this checkout')
    return
  }
  const root = mkdtempSync(join(tmpdir(), 'coreforge-shipped-'))
  cpSync(join(ROOT, 'web', 'dist'), join(root, 'web', 'dist'), { recursive: true })
  const page = readFileSync(join(root, 'web', 'dist', 'index.html'), 'utf8').replace('</body>', '<p>We actually shipped it.</p></body>')
  writeFileSync(join(root, 'web', 'dist', 'index.html'), page)
  writeFileSync(join(root, 'poststruct.config.js'), 'export default { maxWarnings: 1 }\n')
  const res = run(root)
  assert.equal(res.status, 0, res.stdout + res.stderr)
  assert.match(res.stdout, /site poststruct\.config\.js is authoritative/)
})

// A JS config may already name the family prose pack. The wrapper must see
// that name and not arm the shell path beside it; two different installs of
// the same pack collide by name inside poststruct.
test('a JS config that names the prose pack itself is armed once', (t) => {
  const packDir = join(ROOT, 'node_modules', 'poststruct', 'packs', 'public', 'prose')
  const live = join(ROOT, 'web', 'dist', 'index.html')
  if (!existsSync(live) || !existsSync(packDir)) {
    t.skip('no web/dist or poststruct pack - build/install first')
    return
  }
  const root = mkdtempSync(join(tmpdir(), 'coreforge-shipped-'))
  cpSync(join(ROOT, 'web', 'dist'), join(root, 'web', 'dist'), { recursive: true })
  writeFileSync(join(root, 'poststruct.config.js'), `export default { maxWarnings: 0, packs: [${JSON.stringify(packDir)}] }\n`)
  const res = run(root)
  const out = `${res.stdout}\n${res.stderr}`
  assert.equal(res.status, 0, out)
  assert.doesNotMatch(out, /pack name "prose" collides/, out)
})

// The budget is a tree's ratchet, declared once (issue #206). The shell's leg
// and the tree's own `poststruct audit` must read one number, so a tree with a
// backlog does not have to order its gates around this one - and demoting a
// rule it agrees with would hide the next finding, which is why the budget
// exists at all.
test('the budget comes from the tree config, the flag overrides it, and a bad shape refuses', () => {
  const root = fixture({
    'index.html': '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Probe</title></head><body><h1>Probe</h1><p>This is very simple.</p></body></html>',
  })
  try {
    writeFileSync(join(root, 'poststruct.config.json'), JSON.stringify({ maxWarnings: 999 }, null, 2))
    const fromConfig = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.match(fromConfig.stdout, /\(max-warnings 999, from poststruct\.config\.json\)/)
    assert.doesNotMatch(fromConfig.stderr, /over the --max-warnings budget/, 'the config number reached poststruct')

    const flagged = spawnSync(process.execPath, [GATE, '--root', root, '--max-warnings', '1'], { encoding: 'utf8' })
    assert.match(flagged.stdout, /\(max-warnings 1\)/)
    assert.match(flagged.stderr, /warning\(s\) over the --max-warnings budget of 1/)

    const badFlag = spawnSync(process.execPath, [GATE, '--root', root, '--max-warnings', 'nope'], { encoding: 'utf8' })
    assert.equal(badFlag.status, 1)
    assert.match(badFlag.stderr, /--max-warnings must be a non-negative integer \(got "nope"\)/)

    // A string would read as truthy and quietly arm a budget nobody declared.
    writeFileSync(join(root, 'poststruct.config.json'), JSON.stringify({ maxWarnings: '34' }, null, 2))
    const bad = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.equal(bad.status, 1)
    assert.match(bad.stderr, /maxWarnings must be a non-negative integer \(got "34"\)/)

    for (const [body, message] of [
      ['null\n', /must be a JSON object \(got null\)/],
      ['[]\n', /must be a JSON object \(got \[\]\)/],
      ['{"packs":"prose"}\n', /packs must be an array of pack paths or names/],
      ['{"packs":[null]}\n', /packs must name strings/],
    ]) {
      writeFileSync(join(root, 'poststruct.config.json'), body)
      const malformed = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
      assert.equal(malformed.status, 1, malformed.stdout + malformed.stderr)
      assert.match(malformed.stderr, message)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

// A site may list the prose pack in its own poststruct.config.json - the
// stamped lane used to write exactly that file, so trees in the wild carry
// one. The gate's default and the site's entry are the same path; poststruct
// refuses a duplicate pack by name, so the composition must be a set.
//
// The fixture is not a finished site, so the audit itself may fail on content
// rules. What it must never say is that the pack collides with itself.
test('a site that lists the prose pack itself does not collide with the gate', (t) => {
  const packDir = join(ROOT, 'node_modules', 'poststruct', 'packs', 'public', 'prose')
  if (!existsSync(packDir)) {
    t.skip('poststruct is not installed in this checkout')
    return
  }
  const root = fixture({
    'index.html': '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Probe page</title></head><body><h1>Probe</h1></body></html>',
    'sitemap.xml':
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://probe.example.com/</loc></url></urlset>',
  })
  writeFileSync(join(root, 'poststruct.config.json'), JSON.stringify({ packs: [packDir] }) + '\n')
  const res = run(root)
  assert.doesNotMatch(res.stdout + res.stderr, /pack name "prose" collides/)
})

// A site may name the family prose pack in its own poststruct.config.json -
// that is the documented way to demote a rule, and the adopter template used
// to write exactly that file. Arming it twice handed poststruct the same
// directory under one name, and poststruct <= 1.6.0 refused the pair
// ("pack name \"prose\" collides"), so a tree with nothing wrong with it was
// red on every push (coreforge#323). The composition is a set of resolved
// paths, so the same directory is one entry - and this proves it by the
// absence of the refusal, whatever else the fixture's content trips.
test('a site that names the prose pack itself is armed once, not twice', (t) => {
  const packDir = join(ROOT, 'node_modules', 'poststruct', 'packs', 'public', 'prose')
  if (!existsSync(packDir)) {
    t.skip('poststruct is not installed in this checkout')
    return
  }
  const root = fixture({ 'index.html': '<!doctype html><html lang="en"><head><title>Fixture</title><meta name="description" content="A fixture page."></head><body><main><h1>Fixture</h1></main></body></html>' })
  writeFileSync(join(root, 'poststruct.config.json'), JSON.stringify({ packs: [packDir] }, null, 2) + '\n')
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  const out = `${res.stdout}\n${res.stderr}`
  assert.match(out, /SHIPPED: prose pack armed from/, out)
  assert.doesNotMatch(out, /pack name "prose" collides/, out)
})
