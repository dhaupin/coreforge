'use strict'

// tests/create-publishers.test.cjs - create writes the declaration and the lane
// together, or it refuses. A stamped tree whose config claims pypi and whose
// lane publishes npm is the drift the connector model exists to end.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const ROOT = resolve(__dirname, '..')

function stamp(args, plant) {
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-create-')), 'site')
  if (plant) {
    mkdirSync(dir, { recursive: true })
    plant(dir)
  }
  const res = spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'create', dir, ...args], {
    encoding: 'utf8',
  })
  return { dir, res }
}

// The template ships `private: true` (a website is not an npm library) and the
// lane refuses a private package at the cut (EPRIVATE), so a stamp that declares
// an npm lane could not reach its first release without a hand-edit DEPLOY.md
// describes. The stamp answers it: declaring npm is asking to publish.
test('create --publishes npm stamps a package that can publish', () => {
  const { dir, res } = stamp(['--name', 'demo', '--url', 'https://demo.example.com', '--repo', 'acme/demo', '--publishes', 'npm'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.equal(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).private, false)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('create with no lane keeps the template private flag', () => {
  const { dir, res } = stamp(['--name', 'demo', '--url', 'https://demo.example.com', '--repo', 'acme/demo'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.equal(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).private, true)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('create --publishes refuses a registry whose artifact the stamp does not write, and writes nothing', () => {
  const { dir, res } = stamp(['--name', 'demo', '--url', 'https://demo.example.com', '--repo', 'acme/demo', '--publishes', 'pypi,crates'])
  try {
    assert.equal(res.status, 1, res.stdout + res.stderr)
    assert.match(res.stderr, /pypi is declared, but nothing in this stamp writes a pyproject\.toml/)
    assert.match(res.stderr, /crates is declared, but nothing in this stamp writes a Cargo\.toml/)
    assert.equal(existsSync(dir), false, 'a refused create leaves nothing behind')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('create --publishes declares the set and renders the lane to match', () => {
  // The pypi and crates jobs read pyproject.toml and Cargo.toml at cut time, so
  // the tree that declares them is a tree that already has them.
  const { dir, res } = stamp(['--name', 'demo', '--url', 'https://demo.example.com', '--repo', 'acme/demo', '--publishes', 'pypi,crates'], (d) => {
    writeFileSync(join(d, 'pyproject.toml'), '[project]\nname = "demo"\nversion = "0.1.0"\n')
    writeFileSync(join(d, 'Cargo.toml'), '[package]\nname = "demo"\nversion = "0.1.0"\n')
  })
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.doesNotMatch(res.stdout + res.stderr, /placeholder residue/)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /release: \{ publishers: \['npm', 'pypi', 'crates'\], refuseZero: false \}/)
    const lane = readFileSync(join(dir, '.github/workflows/publish.yml'), 'utf8')
    assert.match(lane, /^ {2}publish-pypi:$/m)
    assert.match(lane, /^ {2}publish-crates:$/m)
    assert.match(lane, /npx --no-install coreforge verify-release --pypi/)
    assert.doesNotMatch(lane, /__[A-Z_]+__/, 'the lane carries no unfilled placeholder')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// A stamp with no publishers makes no promise to cut, and the CLI's own refusal
// already said so ("drop --publishes to stamp without a lane") while the template
// shipped one anyway. The declaration and the lane now agree on "none".
test('create without --publishes stamps no lane and declares no publisher', () => {
  const { dir, res } = stamp(['--name', 'demo2', '--url', 'https://demo2.example.com', '--repo', 'acme/demo2'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /release: \{ publishers: \[\], refuseZero: false \}/)
    assert.equal(existsSync(join(dir, '.github/workflows/publish.yml')), false, 'no lane without a publisher')
    assert.equal(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).private, true, 'a website stays private')
    assert.match(res.stdout, /no release lane \(no publishers declared\)/)
    // the lane is the one thing that does not land; the rest of the CI does
    for (const lane of ['test.yml', 'docs-deploy.yml', 'staging-ff-sync.yml']) {
      assert.equal(existsSync(join(dir, '.github/workflows', lane)), true, `${lane} still ships`)
    }
    const doctor = spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'doctor', dir], { encoding: 'utf8' })
    assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
    assert.match(doctor.stdout, /LANE: none \(no publishers declared\)/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// The lane is addable later: that is the whole point of declaring rather than
// stamping, and `publish declare` has to render a lane the renderer agrees with.
test('publish declare renders the lane a lane-less stamp opted out of', () => {
  const { dir, res } = stamp(['--name', 'demo4', '--url', 'https://demo4.example.com', '--repo', 'acme/demo4'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const declared = spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'publish', 'declare', '--publishes', 'npm', dir], { encoding: 'utf8' })
    assert.equal(declared.status, 0, declared.stdout + declared.stderr)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /release: \{ publishers: \['npm'\], refuseZero: false \}/)
    assert.equal(existsSync(join(dir, '.github/workflows/publish.yml')), true)
    const check = spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'publish', 'declare', '--check', dir], { encoding: 'utf8' })
    assert.equal(check.status, 0, check.stdout + check.stderr)
    // and the tree is green once the derived surfaces follow the new declaration
    spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'sync', dir], { encoding: 'utf8' })
    const doctor = spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'doctor', dir], { encoding: 'utf8' })
    assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// `update` must not hand the lane back: the lane is a generated file, so it is
// not part of the shell walk, and a tree that opted out stays opted out.
test('update does not write a lane back into a lane-less tree', () => {
  const { dir, res } = stamp(['--name', 'demo5', '--url', 'https://demo5.example.com', '--repo', 'acme/demo5'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const upd = spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'update', dir], { encoding: 'utf8' })
    assert.equal(upd.status, 0, upd.stdout + upd.stderr)
    assert.equal(existsSync(join(dir, '.github/workflows/publish.yml')), false, 'update resurrected the lane')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('create --publishes refuses an uncurated registry by name', () => {
  const { dir, res } = stamp(['--name', 'demo3', '--url', 'https://demo3.example.com', '--repo', 'acme/demo3', '--publishes', 'maven'])
  try {
    assert.equal(res.status, 1)
    assert.match(res.stdout + res.stderr, /maven: no connector in lib\/publish/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// A name the shell accepts must stamp a tree its own `npm run build` accepts.
// poststruct warns under 10 characters and the shipped gate's budget is 0, so
// the home title carries the tagline and a one-character name is refused.
test('a short name gets a title that clears the shipped gate floor', () => {
  const { dir, res } = stamp(['--name', 'Xy', '--url', 'https://xy.example.com', '--repo', 'a/b'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    const home = cfg.match(/title: '([^']+)',\n\s+description:/)
    assert.ok(home, 'the home route carries a title')
    assert.ok(home[1].length >= 10, `home title "${home[1]}" must clear the 10-character floor`)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('a one-character name is refused and stamps nothing', () => {
  const { dir, res } = stamp(['--name', 'X', '--url', 'https://x.example.com', '--repo', 'a/b'])
  try {
    assert.equal(res.status, 1)
    assert.match(res.stderr, /one character/)
    assert.equal(existsSync(dir), false)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// `--template` is an update flag; create accepted it and silently stamped the
// shell's own tree instead of the one the caller pointed at.
test('create refuses --template instead of ignoring it', () => {
  const { dir, res } = stamp(['--name', 'Tpl Co', '--url', 'https://tpl.example.com', '--repo', 'a/b', '--template', join(tmpdir(), 'nope')])
  try {
    assert.equal(res.status, 1)
    assert.match(res.stderr, /--template is an update flag/)
    assert.equal(existsSync(dir), false)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// A padded answer is a shell artifact, not an identity: it lands in one-line
// config/YAML/JSON values and in every title.
test('padded answers are trimmed before they are stamped', () => {
  const { dir, res } = stamp(['--name', '  Padded Co  ', '--url', ' https://padded.example.com ', '--repo', ' a/b '])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /name: 'Padded Co',/)
    assert.match(cfg, /url: 'https:\/\/padded\.example\.com',/)
    assert.doesNotMatch(cfg, /name: ' Padded Co'/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('a blank name is a missing answer, not a blank identity', () => {
  const { dir, res } = stamp(['--name', '   ', '--url', 'https://blank.example.com', '--repo', 'a/b'])
  try {
    assert.equal(res.status, 1)
    assert.match(res.stderr, /missing name/)
    assert.equal(existsSync(dir), false)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('create names the npm expansion instead of widening the set in silence', () => {
  // `--publishes pypi` used to stamp npm publishing the caller never asked for,
  // with no line saying so - and a stamped package is `private`, so the lane it
  // wrote could not cut at all.
  const { dir, res } = stamp(['--name', 'pysite', '--url', 'https://pysite.example.com', '--repo', 'acme/pysite', '--publishes', 'pypi'], (d) => {
    writeFileSync(join(d, 'pyproject.toml'), '[project]\nname = "pysite"\nversion = "0.1.0"\n')
  })
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.match(res.stdout, /npm is declared first in every lane \(the tag gate lives in that job\); pypi rides behind it/)
    assert.match(readFileSync(join(dir, 'site.config.js'), 'utf8'), /publishers: \['npm', 'pypi'\]/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
  // A set that already names npm says nothing extra.
  const plain = stamp(['--name', 'npmsite', '--url', 'https://npmsite.example.com', '--repo', 'acme/npmsite', '--publishes', 'npm'])
  try {
    assert.doesNotMatch(plain.res.stdout, /npm is declared first in every lane/)
  } finally {
    rmSync(join(plain.dir, '..'), { recursive: true, force: true })
  }
})

// docker was added to the connectors after this pre-write check was written, and
// the list of manifests was hand-kept here - so `--publishes docker` stamped a
// tree whose own release-lane gate refused it (no Dockerfile, and nothing in the
// stamp writes one). The list lives with the renderer now.
test('create --publishes docker refuses without a Dockerfile, and writes nothing', () => {
  const { dir, res } = stamp(['--name', 'demo', '--url', 'https://demo.example.com', '--repo', 'acme/demo', '--publishes', 'npm,docker'])
  try {
    assert.equal(res.status, 1, res.stdout + res.stderr)
    assert.match(res.stderr, /docker is declared, but nothing in this stamp writes a Dockerfile/)
    assert.equal(existsSync(dir), false, 'a refused create leaves nothing behind')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('create --publishes docker stamps when the tree brings its own Dockerfile', () => {
  const { dir, res } = stamp(['--name', 'demo', '--url', 'https://demo.example.com', '--repo', 'acme/demo', '--publishes', 'npm,docker'], (d) =>
    writeFileSync(join(d, 'Dockerfile'), 'FROM nginx\n'),
  )
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.match(readFileSync(join(dir, 'site.config.js'), 'utf8'), /publishers: \['npm', 'docker'\]/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// An empty set is a typo, not a request. `--publishes ''` used to widen to npm
// silently and hand back a lane the caller never asked for.
test('create --publishes with nothing in it is refused, not widened to npm', () => {
  const { dir, res } = stamp(['--name', 'demo', '--url', 'https://demo.example.com', '--repo', 'acme/demo', '--publishes', ''])
  try {
    assert.equal(res.status, 1, res.stdout + res.stderr)
    assert.match(res.stderr, /no publishers - pass at least one/)
    assert.equal(existsSync(dir), false, 'a refused create leaves nothing behind')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

// npm validates the package name at publish time, after the tag exists, and a
// display name is not a package name: `--name "Vant OS"` stamped
// `"name": "Vant OS"` and the cut died with `Invalid name: "Vant OS"` (verified
// with npm publish --dry-run). The manifest carries the slug; a bare --npm
// answer names the package the caller already has, and wins.
test('a display name stamps a publishable package name', () => {
  const { dir, res } = stamp(['--name', 'Vant OS', '--url', 'https://vant.example.com', '--repo', 'vant/os', '--publishes', 'npm'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    assert.equal(pkg.name, 'vant-os')
    assert.equal(pkg.private, false)
    // the display name is untouched everywhere a human reads it
    assert.match(readFileSync(join(dir, 'site.config.js'), 'utf8'), /name: 'Vant OS'/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('a bare --npm answer is the package name', () => {
  const { dir, res } = stamp(['--name', 'Vant OS', '--url', 'https://vant.example.com', '--repo', 'vant/os', '--npm', '@vant/os'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.equal(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name, '@vant/os')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('a name that slugs to nothing is refused before anything is written', () => {
  const { dir, res } = stamp(['--name', '日本語', '--url', 'https://jp.example.com', '--repo', 'jp/jp'])
  try {
    assert.equal(res.status, 1, res.stdout + res.stderr)
    assert.match(res.stderr, /package name "" is not a valid npm package name/)
    assert.equal(existsSync(dir), false, 'a refused create leaves nothing behind')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})
