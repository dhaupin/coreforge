'use strict'

// tests/release-lane.test.cjs - the lane-shape gate's own battery.
//
// The v1.2.0 cut found the drift this gate exists for: the shell's publish
// lane stopped polling the registry for the tarball, the template copy kept
// polling, and nothing compared them. Both ways, per the house rule: a lane
// of the right shape passes, and each way of breaking it fails by name.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const REPO_ROOT = resolve(dirname(__filename), '..')
const GATE = join(REPO_ROOT, 'lib', 'gates', 'check-release-lane.cjs')
const UPLOAD = 'actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02 # v4'
const DOWNLOAD = 'actions/download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093 # v4'

function lane({ poll = false, upload = true, download = true, gh = true, tags = false, needs = 'publish' } = {}) {
  const pollBlock = poll
    ? `          for i in $(seq 1 60); do
            if npm pack pkg@1 --pack-destination "$RUNNER_TEMP" > /dev/null 2>&1; then break; fi
            echo "waiting (attempt $i/60)"; sleep 5
          done
`
    : ''
  const uploadStep = upload ? `      - uses: ${UPLOAD}\n        with: { name: tarball, path: x }\n` : ''
  const downloadStep = download ? `      - uses: ${DOWNLOAD}\n        with: { name: tarball, path: x }\n` : ''
  const ghRun = gh
    ? `          node lib/verify-release.cjs --gh --tag "v$V" --asset "pkg-$V.tgz"`
    : `          echo "no gh ladder"`
  const trigger = tags ? "{ workflow_dispatch: {}, push: { tags: ['v*'] } }" : "{ workflow_dispatch: {} }"
  return `name: publish
on: ${trigger}
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
${uploadStep}      - run: |
          npm publish --provenance
          mkdir -p "$RUNNER_TEMP/ship" && npm pack --pack-destination "$RUNNER_TEMP/ship"
  release:
    needs: ${needs}
    runs-on: ubuntu-latest
    steps:
${downloadStep}      - run: |
          set -e
${pollBlock}          gh release upload "v$V" "$RUNNER_TEMP/ship/pkg-$V.tgz" --clobber
  verify:
    needs: [publish, release]
    runs-on: ubuntu-latest
    steps:
      - run: |
          node lib/verify-release.cjs --npm --version "$V" --allow ""
${ghRun}
`
}

function runGate(files) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-lane-'))
  for (const [rel, body] of Object.entries(files)) {
    const file = join(root, rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, body)
  }
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

const both = (body) => ({
  '.github/workflows/publish.yml': body,
  'templates/adopter/.github/workflows/publish.yml': body,
})

test('a lane of the right shape passes in both copies', () => {
  const res = runGate(both(lane()))
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /PASS/)
})

test('a release job that polls the registry fails by name', () => {
  const res = runGate(both(lane({ poll: true })))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /must not poll the registry/)
})

test('a release that does not wait for every uploader fails by name', () => {
  const res = runGate(both(lane({ needs: '[]' })))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /release must wait for every job that uploads an artifact \(not in needs: publish\)/)
})

test('a publish job with no uploaded artifact fails by name', () => {
  const res = runGate(both(lane({ upload: false })))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /must upload the packed tarball/)
})

test('a release job with no downloaded artifact fails by name', () => {
  const res = runGate(both(lane({ download: false })))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /must download the packed tarball/)
})

test('a verify job missing the GH ladder fails by name', () => {
  const res = runGate(both(lane({ gh: false })))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /no GH-release ladder/)
})

test('one drifted copy fails even when the other is right', () => {
  const res = runGate({
    '.github/workflows/publish.yml': lane(),
    'templates/adopter/.github/workflows/publish.yml': lane({ poll: true }),
  })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /templates\/adopter\/\.github\/workflows\/publish\.yml: release job must not poll/)
})

test('a stamped site passes with one lane and no template copy', () => {
  const res = runGate({
    'package.json': '{"name":"a-site","version":"1.0.0"}\n',
    '.github/workflows/publish.yml': lane(),
  })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /PASS \(1 lanes/)
})

test('a second workflow publishing to npm fails by name', () => {
  const res = runGate({
    ...both(lane()),
    '.github/workflows/hotfix.yml': `name: hotfix
on: { workflow_dispatch: {} }
jobs:
  ship:
    runs-on: ubuntu-latest
    steps:
      - run: npm publish --provenance
`,
  })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /hotfix\.yml, publish\.yml all publish to npm - keep one lane per registry/)
})

test('two workflows minting the release fail by name', () => {
  const res = runGate({
    ...both(lane({ tags: true })),
    '.github/workflows/mirror.yml': `name: mirror
on: { push: { tags: ['v*'] } }
jobs:
  ship:
    runs-on: ubuntu-latest
    steps:
      - run: gh release upload "v$V" x.tgz --clobber
`,
  })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /all mint the GitHub release - one release lane per tree/)
})

test('a release.yml that publishes is refused by name', () => {
  const res = runGate({
    ...both(lane()),
    '.github/workflows/release.yml': `name: release
on: { workflow_run: { workflows: [publish], types: [completed] } }
jobs:
  ship:
    runs-on: ubuntu-latest
    steps:
      - run: npm publish --provenance
`,
  })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /release\.yml: publishes to npm - release\.yml mirrors what publish\.yml shipped/)
})

test('a workflow the gate cannot parse is a problem, not a skip', () => {
  // `catch { continue }` judged nothing and said nothing: a broken lane sat in
  // the tree until a tag.
  const res = runGate({
    '.github/workflows/publish.yml': lane(),
    'templates/adopter/.github/workflows/publish.yml': lane(),
    '.github/workflows/broken.yml': 'name: broken\non: push\njobs:\n  a: [\n',
  })
  assert.equal(res.status, 1, res.stdout)
  assert.match(res.stderr, /\.github\/workflows\/broken\.yml: not valid YAML/)
})

test('two jobs uploading one artifact name are refused by name', () => {
  // upload-artifact answers a duplicate name with a 409 on the second upload,
  // after the first registry already published. The release attaches what the
  // uploaders left, so one name per job is a shape rule.
  const body = lane().replace(
    '  release:',
    `  publish-second:
    needs: publish
    runs-on: ubuntu-latest
    steps:
      - uses: ${UPLOAD}
        with: { name: tarball, path: y }
  release:`,
  )
  const res = runGate(both(body))
  assert.equal(res.status, 1, res.stdout)
  assert.match(res.stderr, /jobs "publish" and "publish-second" both upload an artifact named "tarball"/)
})

test('a release object a formatter wrapped is still read', () => {
  // The single-line regex read a wrapped object as "no publishers", so the
  // manifest rule went quiet about a tree that declares pypi.
  const res = runGate({
    'site.config.js': "export default {\n  release: {\n    publishers: ['npm', 'pypi'],\n    refuseZero: false,\n  },\n}\n",
    '.github/workflows/publish.yml': lane(),
    'templates/adopter/.github/workflows/publish.yml': lane(),
  })
  assert.equal(res.status, 1, res.stdout)
  assert.match(res.stderr, /declares the "pypi" publisher but the tree has no pyproject\.toml/)
})

test('a hand-written lane names the cause: no publishers declared', () => {
  // railyard, stamped at coreforge 1.5.0: a lane with no `publish:` block in
  // site.config.js, so it is not a rendered lane and cannot be judged as one.
  // The ladder messages used to name two missing steps and never the cause.
  const res = runGate(both(lane({ gh: false })))
  assert.equal(res.status, 1, res.stdout)
  assert.match(res.stderr, /verify job has no GH-release ladder \(--gh\) - and site\.config\.js declares no publishers/)
})
test('a lane that reads a secret no connector declares is refused by name', () => {
  // The shell publishes with OIDC. Docker Hub is the one exception and it
  // declares DOCKERHUB_USERNAME/DOCKERHUB_TOKEN by name; anything else is a
  // credential nobody rotates.
  const body = lane().replace(
    '      - run: |\n          npm publish --provenance',
    "      - env: { NPM_TOKEN: '${{ secrets.MY_NPM_TOKEN }}' }\n        run: |\n          npm publish --provenance",
  )
  const res = runGate(both(body))
  assert.equal(res.status, 1, res.stdout)
  assert.match(res.stderr, /reads secrets\.MY_NPM_TOKEN, which no connector declares/)
})

test('a docker lane reading the declared credential passes', () => {
  const body = lane().replace(
    '      - run: |\n          npm publish --provenance',
    "      - env: { T: '${{ secrets.DOCKERHUB_TOKEN }}' }\n        run: |\n          npm publish --provenance",
  )
  const res = runGate(both(body))
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /PASS/)
})

// The a la carte declaration is release.config.json. The gate read only
// site.config.js, so in exactly the trees that file exists for (a product repo
// with no site) the manifest rule never ran: `publish declare --publishes
// npm,docker` produced a lane that passed its own gate and then died at the cut,
// after npm had already shipped.
test('the gate judges a release.config.json declaration, not only a site', () => {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-lane-bare-'))
  try {
    writeFileSync(join(root, 'package.json'), '{"name":"bare","version":"1.0.0","private":false}\n')
    writeFileSync(join(root, 'release.config.json'), JSON.stringify({ publishers: ['npm', 'docker'], tagTrigger: true }, null, 2))
    mkdirSync(join(root, '.github', 'workflows'), { recursive: true })
    writeFileSync(join(root, '.github', 'workflows', 'publish.yml'), '')
    const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    const out = res.stdout + res.stderr
    assert.match(out, /release\.config\.json: release declares the "docker" publisher but the tree has no Dockerfile/, out)
    // ...and the same tree passes once the manifest is there.
    writeFileSync(join(root, 'Dockerfile'), 'FROM nginx\n')
    const after = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.doesNotMatch(after.stdout + after.stderr, /no Dockerfile/, after.stdout + after.stderr)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
