'use strict'

// The update model's battery: the ownership contract, the stamp receipt, and
// the two promises that make an update safe - an unmodified shell file moves,
// a modified one never does, and a site-owned file is never overwritten.
// Temp dirs; the CLI is spawned as a subprocess so the exit code is the test.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, cpSync, appendFileSync,
} = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const REPO_ROOT = resolve(dirname(__filename), '..')
const CLI = join(REPO_ROOT, 'bin', 'coreforge.mjs')
const TEMPLATES = join(REPO_ROOT, 'templates')
const PKG_VERSION = require('../package.json').version
const { sha256 } = require('../lib/scaffold.mjs')

const tmp = (prefix) => mkdtempSync(join(tmpdir(), prefix))
const cli = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })

function stamp(dir, name) {
  // A lane-declaring tree: `update`'s lane interactions (generated, never a
  // conflict, never rewritten) only exist for a tree that asked for one.
  writeFileSync(join(dir, 'site.json'), JSON.stringify({
    name, url: `https://${name}.example`, repo: `https://github.com/example/${name}`, publishes: 'npm',
  }))
  const r = cli(['create', dir])
  assert.equal(r.status, 0, r.stdout + r.stderr)
}

function newTemplate() {
  const d = tmp('coreforge-new-')
  cpSync(TEMPLATES, join(d, 'templates'), { recursive: true })
  return { root: d, templates: join(d, 'templates') }
}

test('ownership classifies the shell, the site, and the generated surfaces', async () => {
  const { ownership } = await import('../lib/ownership.mjs')
  assert.equal(ownership('web/src/components/Nav.jsx'), 'shell')
  // The stamped battery lane is the tree's to grow (its own comment says so);
  // the publish lane is rendered from the tree's release line.
  assert.equal(ownership('.github/workflows/test.yml'), 'site')
  assert.equal(ownership('.github/workflows/publish.yml'), 'generated')
  assert.equal(ownership('packs/README.md'), 'shell')
  assert.equal(ownership('site.config.js'), 'site')
  assert.equal(ownership('web/src/pages/Home.jsx'), 'site')
  assert.equal(ownership('web/src/pages/routes.jsx'), 'site')
  assert.equal(ownership('web/src/pages.css'), 'site')
  assert.equal(ownership('web/head.html'), 'site')
  assert.equal(ownership('web/src/data/lexicon.js'), 'site')
  assert.equal(ownership('web/functions/api/health.js'), 'site')
  assert.equal(ownership('web/scripts/og.mjs'), 'site')
  assert.equal(ownership('web/src/hooks/usePageMeta.js'), 'shell')
  assert.equal(ownership('web/src/hooks/my-hook.js'), 'site')
  assert.equal(ownership('README.md'), 'site')
  assert.equal(ownership('packs/public/my-pack/pack.json'), 'site')
  assert.equal(ownership('docs/_config.yml'), 'generated')
  assert.equal(ownership('web/public/site.webmanifest'), 'generated')
})

test('create writes a white-label stamp, the receipt, and the repo scaffolding', () => {
  const dir = tmp('coreforge-stamp-')
  try {
    stamp(dir, 'zephyrforge')
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /badge: ''/)
    assert.match(cfg, /const npmUrl = ''/)
    assert.match(cfg, /tagline: 'A struct-family site.'/)
    assert.doesNotMatch(cfg, /the shell the struct family ships sites from/)
    assert.match(cfg, /title: 'zephyrforge'/)

    const docsHome = readFileSync(join(dir, 'docs', 'index.md'), 'utf8')
    assert.match(docsHome, /starter docs home/)
    assert.ok(!existsSync(join(dir, 'docs', 'discussions', 'announcing-v1.0.0.md')),
      'a fresh stamp must not ship the shell\'s fake v1.0.0 announcement')

    for (const rel of ['README.md', 'CHANGELOG.md', 'DEPLOY.md', 'LICENSE', 'AGENTS.md', 'labs/TASKS.md']) {
      assert.ok(existsSync(join(dir, rel)), `the stamp must carry ${rel}`)
    }

    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    assert.equal(pkg.scripts.test, 'npm run check')
    assert.equal(pkg.scripts.update, 'coreforge update')
    assert.equal(pkg.version, '0.1.0')
    assert.equal(pkg.devDependencies.coreforge, PKG_VERSION, 'the coreforge pin is exact')
    assert.ok(pkg.engines.node, 'the stamp must pin the Node floor')

    const stampJson = JSON.parse(readFileSync(join(dir, '.coreforge', 'stamp.json'), 'utf8'))
    assert.equal(stampJson.coreforge, PKG_VERSION)
    assert.ok(stampJson.files['web/src/components/Nav.jsx'])
    assert.ok(stampJson.files['site.config.js'])
    assert.ok(!stampJson.files['docs/_config.yml'], 'the generated surfaces are not the receipt\'s base')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('update moves an unmodified shell, conflicts a modified one, and never clobbers the site', () => {
  const dir = tmp('coreforge-upd-')
  const nt = newTemplate()
  try {
    stamp(dir, 'quuxforge')
    const t = nt.templates
    appendFileSync(join(t, 'site', 'web', 'src', 'components', 'Footer.jsx'), '\n// new footer\n')
    appendFileSync(join(t, 'site', 'web', 'src', 'components', 'Nav.jsx'), '\n// new nav\n')
    appendFileSync(join(t, 'adopter', 'README.md'), '\nnew template readme\n')
    writeFileSync(join(t, 'site', 'web', 'src', 'components', 'Smoke.jsx'), '// smoke\n')

    const cfgPath = join(t, 'site', 'site.config.js')
    let cfg = readFileSync(cfgPath, 'utf8').trimEnd()
    assert.ok(cfg.endsWith('}'))
    cfg = cfg.slice(0, -1) + '  apps: [],\n}\n'
    writeFileSync(cfgPath, cfg)

    const pkgPath = join(t, 'adopter', 'package.json')
    const tpkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    tpkg.scripts.smoke = 'echo smoke'
    writeFileSync(pkgPath, JSON.stringify(tpkg, null, 2) + '\n')

    appendFileSync(join(dir, 'web', 'src', 'components', 'Nav.jsx'), '\n// site local\n')
    appendFileSync(join(dir, 'README.md'), '\nsite local\n')

    const check = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9', '--check'])
    assert.equal(check.status, 1, check.stdout + check.stderr)
    assert.match(check.stdout, /conflicts: web\/src\/components\/Nav\.jsx/)
    assert.ok(!existsSync(join(dir, '.coreforge', 'updates')), '--check must not write')

    const up = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9'])
    assert.equal(up.status, 0, up.stdout + up.stderr)
    assert.match(up.stdout, /updated: .*site\.config\.js, web\/src\/components\/Footer\.jsx/)
    assert.match(up.stdout, /added: web\/src\/components\/Smoke\.jsx/)
    assert.match(up.stdout, /conflicts: web\/src\/components\/Nav\.jsx/)
    assert.match(up.stdout, /site-owned drift \(kept\): README\.md/)
    assert.match(up.stdout, /merged: package\.json: .*scripts\.smoke/)

    assert.match(readFileSync(join(dir, 'web', 'src', 'components', 'Footer.jsx'), 'utf8'), /new footer/)
    assert.match(readFileSync(join(dir, 'web', 'src', 'components', 'Nav.jsx'), 'utf8'), /site local/)
    assert.doesNotMatch(readFileSync(join(dir, 'web', 'src', 'components', 'Nav.jsx'), 'utf8'), /new nav/)
    assert.match(readFileSync(join(dir, '.coreforge', 'updates', 'web', 'src', 'components', 'Nav.jsx'), 'utf8'), /new nav/)
    assert.match(readFileSync(join(dir, 'README.md'), 'utf8'), /site local/)
    assert.doesNotMatch(readFileSync(join(dir, 'README.md'), 'utf8'), /new template readme/)
    assert.ok(existsSync(join(dir, 'web', 'src', 'components', 'Smoke.jsx')))
    assert.match(readFileSync(join(dir, 'site.config.js'), 'utf8'), /apps: \[\]/)

    const sitePkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    assert.equal(sitePkg.scripts.smoke, 'echo smoke')
    assert.equal(sitePkg.devDependencies.coreforge, '9.9.9')
    assert.equal(JSON.parse(readFileSync(join(dir, '.coreforge', 'stamp.json'), 'utf8')).coreforge, '9.9.9')

    // The conflict is still unresolved, so the next run must still say so: the
    // receipt moves past the file (the tree keeps its own copy), which used to
    // make this a clean "up to date" over a file that still differs from the
    // shell - while doctor, counting the same directory, kept naming it.
    const after = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9', '--check'])
    assert.equal(after.status, 1, after.stdout + after.stderr)
    assert.match(after.stdout, /staged: \.coreforge\/updates\/web\/src\/components\/Nav\.jsx/, after.stdout)
    assert.doesNotMatch(after.stdout, /^up to date$/m, after.stdout)
    const doc = cli(['doctor', dir])
    assert.match(doc.stdout, /conflict file\(s\) in \.coreforge\/updates/, doc.stdout)

    // Resolving it is what clears the line, and nothing else.
    rmSync(join(dir, '.coreforge', 'updates'), { recursive: true, force: true })
    const resolved = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9', '--check'])
    assert.equal(resolved.status, 0, resolved.stdout + resolved.stderr)
    assert.match(resolved.stdout, /up to date/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(nt.root, { recursive: true, force: true })
  }
})

test('update --check and the write run name site-owned drift the same way and leave the bytes alone', () => {
  const dir = tmp('coreforge-site-drift-')
  const nt = newTemplate()
  try {
    stamp(dir, 'driftforge')
    const readme = join(dir, 'README.md')
    appendFileSync(readme, '\nsite local\n')
    const kept = readFileSync(readme)
    appendFileSync(join(nt.templates, 'adopter', 'README.md'), '\nshell template moved\n')

    const check = cli(['update', dir, '--template', nt.templates, '--check'])
    assert.equal(check.status, 1, check.stdout + check.stderr)
    const checkLine = check.stdout.split('\n').find((line) => line.startsWith('site-owned drift (kept):'))
    assert.ok(checkLine, check.stdout)
    assert.match(checkLine, /README\.md/)
    assert.doesNotMatch(check.stdout, /would change|siteChanged/)
    assert.match(check.stdout, /next: run coreforge update to re-baseline the receipt/)

    const dry = cli(['update', dir, '--template', nt.templates, '--dry-run'])
    assert.equal(dry.status, 0, dry.stdout + dry.stderr)
    const dryLine = dry.stdout.split('\n').find((line) => line.startsWith('site-owned drift (kept):'))
    assert.equal(dryLine, checkLine)

    const up = cli(['update', dir, '--template', nt.templates])
    assert.equal(up.status, 0, up.stdout + up.stderr)
    const writeLine = up.stdout.split('\n').find((line) => line.startsWith('site-owned drift (kept):'))
    assert.equal(writeLine, checkLine)
    assert.deepEqual(readFileSync(readme), kept, 'a site-owned file must keep its bytes')

    const after = cli(['update', dir, '--template', nt.templates, '--check'])
    assert.equal(after.status, 0, after.stdout + after.stderr)
    assert.doesNotMatch(after.stdout, /site-owned drift/)
    assert.match(after.stdout, /up to date/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(nt.root, { recursive: true, force: true })
  }
})

test('a shell file already at the new content converges instead of conflicting', () => {
  const dir = tmp('coreforge-upd-converge-')
  const nt = newTemplate()
  try {
    stamp(dir, 'convergeforge')
    const rel = ['site', 'web', 'src', 'components', 'Footer.jsx']
    appendFileSync(join(nt.templates, ...rel), '\n// shell fix\n')
    // The site hand-applied the same fix (a cherry-pick, or a re-stamp by hand).
    appendFileSync(join(dir, 'web', 'src', 'components', 'Footer.jsx'), '\n// shell fix\n')

    const up = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9'])
    assert.equal(up.status, 0, up.stdout + up.stderr)
    assert.doesNotMatch(up.stdout, /conflicts:/)
    assert.ok(!existsSync(join(dir, '.coreforge', 'updates')), 'an already-current file is not a conflict')
    assert.match(readFileSync(join(dir, '.coreforge', 'stamp.json'), 'utf8'), /Footer\.jsx/)

    const after = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9', '--check'])
    assert.equal(after.status, 0, after.stdout + after.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(nt.root, { recursive: true, force: true })
  }
})

test('update migrates the shell\'s old build script and adds build:web', () => {
  const dir = tmp('coreforge-upd-build-')
  const nt = newTemplate()
  try {
    stamp(dir, 'quuxforge')
    const pkgPath = join(dir, 'package.json')
    // A site stamped before 1.2.0 carries the old build script and no build:web.
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    pkg.scripts.build = 'npm run build --prefix web'
    delete pkg.scripts['build:web']
    delete pkg.scripts['build:verify']
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')

    const up = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9'])
    assert.equal(up.status, 0, up.stdout + up.stderr)
    assert.match(up.stdout, /merged: package\.json: .*scripts\.build=coreforge build/)

    const after = JSON.parse(readFileSync(pkgPath, 'utf8'))
    assert.equal(after.scripts.build, 'coreforge build', 'the old shell script follows the shell')
    assert.equal(after.scripts['build:web'], 'npm run build --prefix web', 'the lifecycle needs its web leg')

    // A site that wrote its own build keeps it: only the exact old value moves.
    after.scripts.build = 'npm run build --prefix web && echo mine'
    writeFileSync(pkgPath, JSON.stringify(after, null, 2) + '\n')
    assert.equal(cli(['update', dir, '--template', nt.templates, '--version', '9.9.9']).status, 0)
    assert.equal(
      JSON.parse(readFileSync(pkgPath, 'utf8')).scripts.build,
      'npm run build --prefix web && echo mine',
      'a site-owned build script is never rewritten',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(nt.root, { recursive: true, force: true })
  }
})

test('update creates a missing docs tree instead of crashing', () => {
  const dir = tmp('coreforge-docs-')
  const nt = newTemplate()
  try {
    stamp(dir, 'quuxdocs')
    rmSync(join(dir, 'docs'), { recursive: true, force: true })
    const up = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9'])
    assert.equal(up.status, 0, up.stdout + up.stderr)
    assert.ok(existsSync(join(dir, 'docs', 'Gemfile')), 'docs/Gemfile must be written')
    assert.ok(existsSync(join(dir, 'docs', '_layouts', 'default.html')), 'nested docs dirs must be written')
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(nt.root, { recursive: true, force: true })
  }
})

test('update --adopt baselines a site stamped before the receipt existed', () => {
  const dir = tmp('coreforge-adopt-')
  try {
    stamp(dir, 'quuxadopt')
    rmSync(join(dir, '.coreforge'), { recursive: true, force: true })
    const adopt = cli(['update', dir, '--adopt'])
    assert.equal(adopt.status, 0, adopt.stdout + adopt.stderr)
    assert.ok(existsSync(join(dir, '.coreforge', 'stamp.json')))
    const check = cli(['update', dir, '--check'])
    assert.equal(check.status, 0, check.stdout + check.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the adopter lanes and docs carry the update contract', () => {
  const adopter = join(REPO_ROOT, 'templates', 'adopter')
  const pkg = JSON.parse(readFileSync(join(adopter, 'package.json'), 'utf8'))
  assert.equal(pkg.scripts.test, 'npm run check')
  assert.equal(pkg.devDependencies.coreforge, '__COREFORGE_VERSION__', 'the adopter pin is exact (no caret)')
  assert.ok(pkg.engines.node)

  const battery = readFileSync(join(adopter, '.github', 'workflows', 'test.yml'), 'utf8')
  assert.match(battery, /crashtest@1\.4\.0/)
  assert.match(battery, /npm test/)

  const publish = readFileSync(join(adopter, '.github', 'workflows', 'publish.yml'), 'utf8')
  assert.doesNotMatch(publish, /^  push:/m, 'a private stamp must not tag-trigger the registry cut by default')

  const caller = readFileSync(join(REPO_ROOT, 'templates', 'site', '.github', 'workflows', 'docs-deploy.yml'), 'utf8')
  assert.match(caller, /sync-check:/)
  assert.match(caller, /needs: sync-check/)
})

test('a modified site.config.js conflict names the new keys', () => {
  const dir = tmp('coreforge-cfg-')
  const nt = newTemplate()
  try {
    stamp(dir, 'cfgforge')
    appendFileSync(join(dir, 'site.config.js'), '\n// site local\n')
    const t = join(nt.templates, 'site', 'site.config.js')
    let cfg = readFileSync(t, 'utf8').trimEnd()
    assert.ok(cfg.endsWith('}'))
    cfg = cfg.slice(0, -1) + "  testKey: true,\n}\n"
    writeFileSync(t, cfg)
    const r = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9', '--check'])
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stdout, /conflicts: site\.config\.js \(new keys: testKey\)/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(nt.root, { recursive: true, force: true })
  }
})

test('the dogfood package never depends on itself', () => {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'))
  assert.equal(pkg.name, 'coreforge')
  assert.equal(pkg.devDependencies?.coreforge, undefined)
})


test('doctor names a publish lane this coreforge would not render', () => {
  const dir = tmp('coreforge-doctor-lane-')
  try {
    // A stamped tree, not a bare `release:` object: doctor validates the
    // identity before it reports anything (coreforge#482), and a site.config.js
    // carrying only `release:` is a half-identity the battery refuses - a tree
    // that wants a lane and no site keeps `release.config.json` instead.
    stamp(dir, 'demo')

    const current = cli(['doctor', dir])
    // `^LANE:` is doctor's own line; `RELEASE LANE: PASS` is the gate's, and it
    // now runs in every tree that ships a lane.
    assert.doesNotMatch(current.stdout, /^LANE:/m, current.stdout)

    appendFileSync(join(dir, '.github', 'workflows', 'publish.yml'), '\n# hand edit\n')
    const stale = cli(['doctor', dir])
    assert.match(stale.stdout, /LANE: the publish lane is not the lane this coreforge renders/, stale.stdout)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('create and update agree: a fresh stamp is already up to date', () => {
  // They did not. `update` re-renders site.config.js from the template, and the
  // fill map carried no profile / theme.pack / layout.kit, so the first update
  // of a fresh stamp blanked all three (fill treats a missing key as ''), and
  // `update --check` on a tree seconds old said "updated: site.config.js".
  const dir = tmp('coreforge-agree-')
  stamp(dir, 'agreeforge')
  const check = cli(['update', '--check', dir])
  assert.equal(check.status, 0, check.stdout + check.stderr)
  assert.match(check.stdout, /up to date/, check.stdout)

  const wrote = cli(['update', dir])
  assert.equal(wrote.status, 0, wrote.stdout + wrote.stderr)
  const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
  assert.match(cfg, /^ {2}profile: 'landing',$/m)
  assert.match(cfg, /^ {4}kit: 'default',$/m)
  assert.match(cfg, /^ {4}pack: 'default',$/m)
  const again = cli(['update', '--check', dir])
  assert.match(again.stdout, /up to date/, again.stdout)
  rmSync(dir, { recursive: true, force: true })
})

test('update --check says what it would do, and writes nothing', () => {
  // A read-only run printed `updated: web/src/components/Nav.jsx` and left the
  // file alone - the one line a user reads claiming a write that did not
  // happen. The mode is in the header now and the mutations read as futures.
  const dir = tmp('coreforge-check-honest-')
  try {
    stamp(dir, 'checkforge')
    const rel = 'web/src/components/Nav.jsx'
    const p = join(dir, rel)
    // The tree holds content its receipt records while the shell has moved on:
    // sh === old, nh !== old - the `updated` path, not a conflict.
    const older = readFileSync(p, 'utf8') + '\n// an older shell\n'
    writeFileSync(p, older)
    const stampFile = join(dir, '.coreforge', 'stamp.json')
    const st = JSON.parse(readFileSync(stampFile, 'utf8'))
    st.files[rel] = sha256(older)
    writeFileSync(stampFile, JSON.stringify(st, null, 2))
    const before = readFileSync(p, 'utf8')

    const r = cli(['update', '--check', dir])
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stdout, /\(check: nothing is written\)/, r.stdout)
    assert.match(r.stdout, /would update: .*Nav\.jsx/, r.stdout)
    assert.doesNotMatch(r.stdout, /^updated:/m, r.stdout)
    assert.match(r.stdout, /next: run coreforge update to write those/, r.stdout)
    assert.equal(readFileSync(p, 'utf8'), before, 'a check writes nothing')

    const d = cli(['update', '--dry-run', dir])
    assert.equal(d.status, 0, d.stdout + d.stderr)
    assert.match(d.stdout, /\(dry run: nothing is written\)/, d.stdout)
    assert.match(d.stdout, /would update: .*Nav\.jsx/, d.stdout)
    assert.equal(readFileSync(p, 'utf8'), before, 'a dry run writes nothing')

    const w = cli(['update', dir])
    assert.equal(w.status, 0, w.stdout + w.stderr)
    assert.match(w.stdout, /^updated: .*Nav\.jsx/m, w.stdout)
    assert.doesNotMatch(w.stdout, /would update/, w.stdout)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a re-declared publish lane is not a conflict', () => {
  // The lane is rendered from the tree's own release line, so it is generated,
  // not a shell file. Classified as shell, the npm-only template render
  // disagreed with any tree declaring more than npm and `update --check`
  // reported `conflicts: .github/workflows/publish.yml` for a lane that
  // `publish declare --check` calls current.
  const dir = tmp('coreforge-lane-')
  stamp(dir, 'laneforge')
  const lane = join(dir, '.github/workflows/publish.yml')
  assert.ok(existsSync(lane), 'create stamps the lane')
  appendFileSync(lane, '# re-declared by a later coreforge\n')
  const r = cli(['update', '--check', dir])
  assert.ok(!/conflicts: .*publish\.yml/.test(r.stdout), r.stdout)
  assert.ok(!/updated: .*publish\.yml/.test(r.stdout), r.stdout)
  rmSync(dir, { recursive: true, force: true })
})

test('a tree that grew its own battery lane keeps it, without a conflict', () => {
  // The stamped lane's own comment says it is "yours to edit", and mycelium
  // runs ten jobs through it. Shell-owned read that edit as a conflict on every
  // update - noise that trains people to skip the `conflicts:` line.
  const dir = tmp('coreforge-battery-')
  stamp(dir, 'batteryforge')
  const lane = join(dir, '.github/workflows/test.yml')
  writeFileSync(lane, 'name: test\non: [push]\njobs:\n  mine:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo mine\n')
  const r = cli(['update', '--check', dir])
  assert.ok(!/conflicts: .*test\.yml/.test(r.stdout), r.stdout)
  assert.match(readFileSync(lane, 'utf8'), /echo mine/, 'the tree\'s lane is untouched')
  rmSync(dir, { recursive: true, force: true })
})

// The staged-conflict directory keeps a self-ignore marker so the copies never
// show up as untracked noise. doctor counted that marker as a conflict file and
// named it: "merge or delete them: .coreforge/updates/.gitignore" - and deleting
// it puts every staged file back in `git status`.
test('doctor does not count the updates-dir marker as a staged conflict', () => {
  const dir = tmp('coreforge-doctor-marker-')
  try {
    const created = cli(['create', dir, '--name', 'Marker', '--url', 'https://marker.example.com', '--repo', 'a/b'])
    assert.equal(created.status, 0, created.stderr)
    mkdirSync(join(dir, '.coreforge', 'updates', 'web'), { recursive: true })
    writeFileSync(join(dir, '.coreforge', 'updates', '.gitignore'), '*\n')
    writeFileSync(join(dir, '.coreforge', 'updates', 'web', 'index.html'), 'staged\n')

    const doc = cli(['doctor', dir])
    assert.match(doc.stdout, /UPDATE: 1 conflict file\(s\)/)
    assert.match(doc.stdout, /\.coreforge\/updates\/web\/index\.html/)
    assert.doesNotMatch(doc.stdout, /merge or delete them: .*\.coreforge\/updates\/\.gitignore/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// The package merge reads the site's manifest, and a truncated merge conflict
// there used to unwind through mergePackage as a bare JSON.parse stack. It is a
// named refusal at the same level as a broken receipt.
test('a package.json that is not JSON is a named failure, not a stack', () => {
  const dir = tmp('coreforge-badpkg-')
  try {
    assert.equal(cli(['create', dir, '--name', 'Bad Package', '--url', 'https://bp.example.com', '--repo', 'a/b']).status, 0)
    writeFileSync(join(dir, 'web', 'package.json'), '{ "name": "bad",\n')
    const up = cli(['update', '--check', dir])
    assert.equal(up.status, 1)
    assert.match(up.stderr, /web\/package\.json:2: not valid JSON - /)
    assert.doesNotMatch(up.stderr, /at .*\.mjs:/, 'no stack trace')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// A receipt is a file like any other: it can be truncated by an interrupted
// checkout, a merge marker, or a hand edit. `update` used to die on a bare
// JSON.parse stack, which names neither the file nor the fix.
test('a receipt that is not JSON is a named failure, not a stack', () => {
  const dir = tmp('coreforge-badstamp-')
  try {
    assert.equal(cli(['create', dir, '--name', 'Bad Stamp', '--url', 'https://bs.example.com', '--repo', 'a/b']).status, 0)
    writeFileSync(join(dir, '.coreforge', 'stamp.json'), '{not json\n')
    const up = cli(['update', dir])
    assert.equal(up.status, 1)
    assert.match(up.stderr, /stamp\.json is not valid JSON/)
    assert.match(up.stderr, /--adopt/)
    assert.doesNotMatch(up.stderr, /at .*\.mjs:/, 'no stack trace')
    const doc = cli(['doctor', dir])
    assert.match(doc.stdout, /FAIL the stamp receipt is unreadable/)
    assert.equal(doc.status, 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// The message a corrupt receipt prints names `--adopt` as the fix, so --adopt
// has to run over one. It did not: the read happened before the adopt branch,
// so a corrupt receipt answered its own advice with itself and the only exit
// was deleting the file by hand.
test('--adopt re-records a baseline over a receipt too broken to read', () => {
  const dir = tmp('coreforge-adopt-broken-')
  try {
    assert.equal(cli(['create', dir, '--name', 'Adopt Broken', '--url', 'https://ab.example.com', '--repo', 'a/b']).status, 0)
    const stampFile = join(dir, '.coreforge', 'stamp.json')
    for (const broken of ['{not json\n', '{"coreforge":"1.0.0","files":[]}', '{"coreforge":"1.0.0","files":{"a.md":123}}']) {
      writeFileSync(stampFile, broken)
      const up = cli(['update', dir, '--adopt'])
      assert.equal(up.status, 0, `${broken}: ${up.stdout}${up.stderr}`)
      const after = JSON.parse(readFileSync(stampFile, 'utf8'))
      assert.equal(after.coreforge, PKG_VERSION)
      assert.ok(Object.keys(after.files).length > 0, 'the adopted receipt records files')
      for (const h of Object.values(after.files)) assert.match(h, /^[0-9a-f]{64}$/)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// A receipt that parses but lies is worse than one that does not: every file
// whose hash is missing or truncated reads as a site edit, so the update
// reports a wall of phantom conflicts and writes nothing - the exact failure
// the receipt exists to prevent, with no line naming the receipt.
test('a receipt that parses but is the wrong shape is refused by name', () => {
  const dir = tmp('coreforge-shape-badstamp-')
  try {
    assert.equal(cli(['create', dir, '--name', 'Shape Stamp', '--url', 'https://ss.example.com', '--repo', 'a/b']).status, 0)
    const stampFile = join(dir, '.coreforge', 'stamp.json')
    const cases = [
      ['{"coreforge":"1.0.0","files":[]}', /"files" is not an object/],
      ['{"coreforge":"1.0.0","files":{}}', /records no file hashes/],
      ['{"coreforge":"1.0.0","files":{"a.md":123}}', /files\["a\.md"\] is not a hash string/],
      ['[]', /not a JSON object/],
      ['{"files":{}}', /no "coreforge" version string/],
    ]
    for (const [broken, re] of cases) {
      writeFileSync(stampFile, broken)
      const up = cli(['update', dir, '--check'])
      assert.equal(up.status, 1, broken)
      assert.match(up.stderr, /stamp\.json is malformed/, broken)
      assert.match(up.stderr, re, broken)
      assert.match(up.stderr, /--adopt/, 'the refusal names the fix')
      assert.doesNotMatch(up.stderr, /at .*\.mjs:/, 'no stack trace')
      assert.doesNotMatch(up.stdout, /conflicts:/, 'no phantom conflict report')
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// Every comparison in the update assumes the tree came from this shell or an
// older one. An older shell over a newer tree reads the newer files as site
// edits (staged conflicts) or rewrites them with older content.
test('update removes a generated lane the config no longer declares (issue #298)', () => {
  // 1.6 stamped publish.yml unconditionally. A tree whose config now declares
  // no publishers carried a lane the release-lane gate refuses, and the walk
  // could not reconcile it: generated surfaces are sync's and declare's, so the
  // loop skips them and the lane outlived every update.
  const dir = tmp('coreforge-lane-')
  try {
    stamp(dir, 'lane-site')
    const lane = join(dir, '.github', 'workflows', 'publish.yml')
    assert.ok(existsSync(lane), 'the stamp declared npm, so the lane exists')
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/publishers:\s*\[[^\]]*\]/, 'publishers: []'))

    const check = cli(['update', dir, '--check'])
    assert.equal(check.status, 1, check.stdout + check.stderr)
    assert.match(check.stdout, /publish\.yml/, 'a check names the lane it would remove')
    assert.ok(existsSync(lane), '--check never writes')

    const up = cli(['update', dir])
    assert.equal(up.status, 0, up.stdout + up.stderr)
    assert.ok(!existsSync(lane), 'the undeclared lane is gone')
    assert.match(up.stdout, /removed: .*publish\.yml/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('update rewrites inbound links to a page it moved (issue #298)', () => {
  // A shell page that moved URL has to carry the site-owned pages that linked
  // to it, or the tree eats a docs-links failure for a change it never made.
  const dir = tmp('coreforge-links-')
  const nt = newTemplate()
  try {
    stamp(dir, 'links-site')
    // The pre-rename shape: the page is docs/cli.md, byte-identical to what the
    // shell wrote, so the receipt still calls it ours and the move fires.
    writeFileSync(join(dir, 'docs', 'cli.md'), readFileSync(join(dir, 'docs', 'shell-cli.md')))
    rmSync(join(dir, 'docs', 'shell-cli.md'))
    const stampFile = join(dir, '.coreforge', 'stamp.json')
    const st = JSON.parse(readFileSync(stampFile, 'utf8'))
    st.files['docs/cli.md'] = st.files['docs/shell-cli.md']
    delete st.files['docs/shell-cli.md']
    writeFileSync(stampFile, JSON.stringify(st, null, 2) + '\n')
    // discussions/ is site-owned; a link there is the site's own prose.
    const page = join(dir, 'docs', 'discussions', 'index.md')
    mkdirSync(dirname(page), { recursive: true })
    appendFileSync(page, '\nSee the [CLI](/links-site/cli/).\n')

    const up = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9'])
    assert.equal(up.status, 0, up.stdout + up.stderr)
    assert.match(up.stdout, /links rewritten \/cli\/ -> \/shell-cli\//)
    assert.match(readFileSync(page, 'utf8'), /\/links-site\/shell-cli\//)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('update refuses a tree stamped by a newer coreforge', () => {
  const dir = tmp('coreforge-downgrade-')
  try {
    assert.equal(cli(['create', dir, '--name', 'Newer', '--url', 'https://newer.example.com', '--repo', 'a/b']).status, 0)
    const stampFile = join(dir, '.coreforge', 'stamp.json')
    const stamp = JSON.parse(readFileSync(stampFile, 'utf8'))
    stamp.coreforge = '99.0.0'
    writeFileSync(stampFile, JSON.stringify(stamp, null, 2) + '\n')
    const before = readFileSync(join(dir, 'docs', 'index.md'), 'utf8')

    for (const args of [['update', dir], ['update', dir, '--check']]) {
      const r = cli(args)
      assert.equal(r.status, 1, r.stdout + r.stderr)
      assert.match(r.stderr, /stamped by coreforge 99\.0\.0; this is/)
      assert.match(r.stderr, /cannot update a newer tree/)
    }
    assert.equal(readFileSync(join(dir, 'docs', 'index.md'), 'utf8'), before, 'nothing was written')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('compareVersions orders the receipt versions', () => {
  const { compareVersions } = require('../lib/stamp.mjs')
  assert.equal(compareVersions('1.8.4', '1.8.3'), 1)
  assert.equal(compareVersions('1.8.3', '1.8.4'), -1)
  assert.equal(compareVersions('1.8.4', '1.8.4'), 0)
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1)
  assert.equal(compareVersions('2.0.0', '10.0.0'), -1)
  assert.equal(compareVersions('1.8.4-beta.1', '1.8.4'), 0)
})

// A site that pins an unpublished build (`npm i -D coreforge@file:../coreforge-1.8.4.tgz`)
// is testing on purpose. The shell's pin rule used to rewrite that to the bare
// version, and the next `npm ci` died with ETARGET on a version that does not
// exist yet.
test('update leaves a non-registry coreforge spec alone and says so', () => {
  const dir = tmp('coreforge-spec-')
  try {
    stamp(dir, 'specpin')
    const pkgPath = join(dir, 'package.json')
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    pkg.devDependencies.coreforge = 'file:../coreforge-1.8.4.tgz'
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
    const r = cli(['update', dir, '--check'])
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.match(r.stdout, /ignored: package\.json: devDependencies\.coreforge=file:\.\.\/coreforge-1\.8\.4\.tgz/)
    assert.match(r.stdout, /up to date/)
    assert.equal(JSON.parse(readFileSync(pkgPath, 'utf8')).devDependencies.coreforge, 'file:../coreforge-1.8.4.tgz')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// A registry spec still follows the shell: that is what keeps a pin current.
test('update still moves a registry coreforge spec to the shell version', () => {
  const dir = tmp('coreforge-spec-move-')
  try {
    stamp(dir, 'specmove')
    const pkgPath = join(dir, 'package.json')
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    pkg.devDependencies.coreforge = '1.0.0'
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
    const r = cli(['update', dir, '--check'])
    assert.equal(r.status, 1, r.stdout + r.stderr)
    // --check writes nothing, so the merge is a future, not a fact.
    assert.match(r.stdout, new RegExp(`would merge: package\\.json: devDependencies\\.coreforge=${PKG_VERSION.replace(/\./g, '\\.')}`))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('update does not seed packs/public/.gitkeep into a directory that has packs', () => {
  // The placeholder exists to keep an EMPTY directory in git. pipestruct's
  // `update` dropped one beside six real packs, and three of its gates walked
  // packs/public/* and read the placeholder as a pack with no manifest.
  const dir = tmp('coreforge-gitkeep-')
  stamp(dir, 'gitkeep')
  const packDir = join(dir, 'packs', 'public', 'my-pack')
  mkdirSync(packDir, { recursive: true })
  writeFileSync(join(packDir, 'pack.json'), JSON.stringify({ id: 'my-pack', version: '0.1.0', entry: 'index.js' }))
  rmSync(join(dir, 'packs', 'public', '.gitkeep'), { force: true })

  const r = cli(['update', '--root', dir])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.equal(existsSync(join(dir, 'packs', 'public', '.gitkeep')), false, 'a populated slot keeps no placeholder')
  assert.equal(existsSync(join(packDir, 'pack.json')), true, 'the pack is untouched')
  rmSync(dir, { recursive: true, force: true })
})

test('update still seeds packs/public/.gitkeep when the slot is empty', () => {
  const dir = tmp('coreforge-gitkeep-empty-')
  stamp(dir, 'gitkeep-empty')
  rmSync(join(dir, 'packs', 'public'), { recursive: true, force: true })

  const r = cli(['update', '--root', dir])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.equal(existsSync(join(dir, 'packs', 'public', '.gitkeep')), true, 'an empty slot still needs its placeholder')
  rmSync(dir, { recursive: true, force: true })
})

test('a new shell doc that claims a destination the site already serves is a conflict, not an addition', () => {
  const dir = tmp('coreforge-upd-permalink-')
  const nt = newTemplate()
  try {
    stamp(dir, 'collideforge')
    // The site renamed the shell's page and kept the old path as a redirect -
    // backstruct's `cli-page-rename`, the shape issue #335 was filed on.
    rmSync(join(dir, 'docs', 'shell-cli.md'))
    writeFileSync(join(dir, 'docs', 'cli.md'), '---\ntitle: CLI\npermalink: cli/\nredirect_from:\n  - shell-cli/\n---\n\nThe site\'s own CLI page.\n')
    writeFileSync(join(nt.templates, 'site', 'docs', 'shell-cli.md'), '---\ntitle: Shell CLI\npermalink: shell-cli/\n---\n\nThe shell\'s new page.\n')
    writeFileSync(join(nt.templates, 'site', 'docs', 'extra.md'), '---\ntitle: Extra\npermalink: extra/\n---\n\nA page nothing serves yet.\n')

    const check = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9', '--check'])
    assert.equal(check.status, 1, check.stdout + check.stderr)
    assert.match(check.stdout, /conflicts: docs\/shell-cli\.md \(claims shell-cli\/, already served by docs\/cli\.md\)/)
    assert.match(check.stdout, /would add: docs\/extra\.md/)
    assert.ok(!existsSync(join(dir, 'docs', 'shell-cli.md')), '--check must not write')

    const up = cli(['update', dir, '--template', nt.templates, '--version', '9.9.9'])
    assert.equal(up.status, 0, up.stdout + up.stderr)
    assert.match(up.stdout, /conflicts: docs\/shell-cli\.md \(claims shell-cli\/, already served by docs\/cli\.md\)/)
    assert.ok(!existsSync(join(dir, 'docs', 'shell-cli.md')), 'the site\'s redirect owns shell-cli/ - the shell must not add a page there')
    assert.ok(existsSync(join(dir, '.coreforge', 'updates', 'docs', 'shell-cli.md')), 'the offer is staged for a human')
    assert.ok(existsSync(join(dir, 'docs', 'extra.md')), 'a doc nothing claims is still added')
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(nt.root, { recursive: true, force: true })
  }
})
