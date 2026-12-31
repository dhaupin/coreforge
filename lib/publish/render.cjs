'use strict'

// lib/publish/render.cjs - compose the publish lane from the connectors a tree
// declares. The template carries everything that is the same for every tree
// (the docblock, the gate, the release and verify stages); the connectors
// carry the jobs that differ.
//
// The first publisher keeps the historical job name `publish`, because
// `release` and `verify` both need it by name and a rename would churn every
// adopter's lane for nothing. Additional publishers are `publish-<id>`.
//
// A declared publisher with no job fragment is a refusal, not a silent skip:
// a config that claims pypi and a lane that publishes npm is the drift this
// whole model exists to end.

const fs = require('node:fs')
const path = require('node:path')
const yaml = require('js-yaml')
const registry = require('./index.cjs')

// The 0.x refusal was a family policy for one lane, not a safety property, so
// it is a declaration a tree opts into rather than a default it inherits.
const ZERO_REFUSED = `          # A tree that ships 1.0.0+ only says so; the shell no longer assumes it.
          case "$V" in
            0.*) echo "publish gate: refusing $V - this tree declares release.refuseZero"; exit 1 ;;
          esac`
const ZERO_ALLOWED = `          # 0.x is allowed: release.refuseZero is false (the default).`

const LANE = path.join(__dirname, 'lane')
const FLAVORS = {
  shell: 'publish.yml.tmpl',
  adopter: 'publish.adopter.yml.tmpl',
}

function parseEntry(entry) {
  const [id, ...rest] = String(entry).split(':')
  return { id, dist: rest.join(':') || null }
}
const slug = (v) => String(v).toLowerCase().replace(/[^a-z0-9]+/g, '-')

// `cratesPackage` reaches the generated lane as both a single-quoted shell value
// and an unquoted `-p` argument. A release.config.json is data, so a value with
// `'; rm ...` used to render a lane that executes it on the next cut. Cargo's
// package-name grammar is the boundary: alphanumerics, `-` and `_`.
const CARGO_PACKAGE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/
function checkCratesPackage(value, where) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || !CARGO_PACKAGE.test(value)) {
    throw new Error(
      `${where} must be a Cargo package name (letters, digits, - and _ only), got ${JSON.stringify(value)}`,
    )
  }
  return value
}

// A GitHub environment name lands inside a `${{ ... }}` expression in the
// lane, so a quote, brace or newline can break out of it at best and change the
// expression at worst. Allow the characters environment names actually use.
const ENVIRONMENT_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._:/@-]*$/
function checkEnvironmentName(value, where) {
  const name = String(value).trim()
  if (!name || !ENVIRONMENT_NAME.test(name)) {
    throw new Error(`${where} must be a non-empty environment name (letters, digits, space, . _ : / @ -), got ${JSON.stringify(value)}`)
  }
  return name
}

// The dry-run guard belongs to the renderer, not to each fragment. Two classes
// of step must not run when nothing was published, and they are recognised
// differently:
//
//   - a publish step names a publish verb, so the renderer finds it wherever it
//     came from (the fragment that forgot reached pypa/gh-action-pypi-publish on
//     every OS of a dry-run matrix);
//   - a proof step proves a registry serves bytes, and its command belongs to
//     the tree (a maturin wheel is proved by the tree's own script), so no verb
//     can recognise it. The fragment marks it `x-proof: true`; the renderer
//     composes the same guard and strips the marker, because an unknown step key
//     is a workflow error.
//
// Composition runs on the FRAGMENT, never on the assembled lane. The assembled
// text is full of YAML lists - strategy.matrix, `with:` arrays - whose items look
// exactly like steps to a line scan, and a guard spliced into one of those is not
// a workflow, it is a parse error four hundred lines from the cause.
const DRY_RUN = "inputs.mode != 'dry-run'"
// A publish credential is a publish step: `crates-io-auth-action` exists only to
// mint the token `cargo publish` spends, so a dry run must not fetch one - the
// crates.io exchange fails outright when the job does not declare the trusted
// publishing environment, which turned a dry run red on mycelium.
const PUBLISH_VERB = /npm publish|gh-action-pypi-publish|cargo publish|twine upload|crates-io-auth-action|docker push/
const PROOF_MARKER = /^\s*x-proof:\s*true\s*$/

// A fragment is one job, and its `steps:` list is the only list whose items are
// steps. Every other list in the fragment (a matrix, an artifact path array)
// sits deeper inside a step, so the item indent is read once and held.
//
// YAML allows the sequence at the key's own indent (`steps:` then `- name:` at
// the same column) as well as one deeper, so the indent comes from the first
// item rather than from the key. A comment is never structural, and a sibling
// key at the item indent ends the list - otherwise a `timeout-minutes:` after
// the last step would be read as a step that lost its guard.
function stepItems(lines) {
  const stepsAt = lines.findIndex((l) => /^\s*steps:\s*$/.test(l))
  if (stepsAt === -1) return null
  const stepsIndent = lines[stepsAt].match(/^(\s*)/)[1].length
  let first = -1
  for (let i = stepsAt + 1; i < lines.length; i++) {
    const t = lines[i].trim()
    if (!t || t.startsWith('#')) continue
    const ind = lines[i].match(/^(\s*)/)[1].length
    if (ind >= stepsIndent && /^\s*- /.test(lines[i])) first = i
    break
  }
  if (first === -1) return null
  const itemIndent = lines[first].match(/^(\s*)/)[1].length
  const starts = []
  let end = lines.length
  for (let i = first; i < lines.length; i++) {
    const t = lines[i].trim()
    if (!t || t.startsWith('#')) continue
    const ind = lines[i].match(/^(\s*)/)[1].length
    if (ind < itemIndent) {
      end = i
      break
    }
    if (ind === itemIndent) {
      if (/^\s*- /.test(lines[i])) starts.push(i)
      else {
        end = i
        break
      }
    }
  }
  return { end, itemIndent, starts }
}

// A step's `working-directory` may read a step output; a job's `defaults` may
// not - GitHub refuses the whole workflow ("Unrecognized named-value: 'steps'")
// and the lane never runs, not on a tag and not by dispatch. So a packages tree
// writes the package dir onto each step that runs a command, which is the one
// place the context exists. A step that already names a directory keeps it.
function stepPackageDir(text, dir) {
  const lines = text.split('\n')
  const shape = stepItems(lines)
  if (!shape || !shape.starts.length) return text
  const { end, starts } = shape
  // Last to first, so a splice cannot move an earlier step's boundary.
  for (let k = starts.length - 1; k >= 0; k--) {
    const s = starts[k]
    const e = k + 1 < starts.length ? starts[k + 1] : end
    const block = lines.slice(s, e)
    if (block.some((l) => /^\s*working-directory:/.test(l))) continue
    const at = block.findIndex((l) => /^\s*run:/.test(l))
    if (at < 0) continue
    const pad = block[at].match(/^(\s*)/)[1]
    block.splice(at, 0, `${pad}working-directory: ${dir}`)
    lines.splice(s, e - s, ...block)
  }
  return lines.join('\n')
}

function guardFragmentSteps(text, label = 'fragment') {
  const lines = text.split('\n')
  const shape = stepItems(lines)
  // A marker with no step list to compose onto would ride the lane as an unknown
  // step key, so it is refused here rather than by GitHub's parser later.
  if ((!shape || !shape.starts.length) && text.split('\n').some((l) => PROOF_MARKER.test(l))) {
    throw new Error(`${label}: x-proof is marked on a step this fragment does not declare (no steps: list)`)
  }
  if (!shape || !shape.starts.length) return text
  const { end, itemIndent, starts } = shape
  const guarded = []
  // Last to first: a splice inside step k moves nothing at or before step k's
  // own start, so every earlier boundary stays valid.
  for (let k = starts.length - 1; k >= 0; k--) {
    const s = starts[k]
    const e = k + 1 < starts.length ? starts[k + 1] : end
    const block = lines.slice(s, e)
    const isProof = block.some((l) => PROOF_MARKER.test(l))
    const isPublish = PUBLISH_VERB.test(block.join('\n'))
    // The marker never reaches the lane: GitHub rejects an unknown step key.
    for (let i = block.length - 1; i >= 0; i--) if (PROOF_MARKER.test(block[i])) block.splice(i, 1)
    if (isProof || isPublish) {
      const at = block.findIndex((l, i) =>
        i === 0 ? /^\s*- if: /.test(l) : l.match(/^(\s*)/)[1].length === itemIndent + 2 && /^\s*if: /.test(l))
      if (at >= 0) {
        const m = block[at].match(/^(\s*)(- )?if: (.+)$/)
        if (!m[3].includes(DRY_RUN)) block[at] = `${m[1]}${m[2] || ''}if: ${DRY_RUN} && (${m[3]})`
      } else {
        block.splice(1, 0, `${' '.repeat(itemIndent + 2)}if: ${DRY_RUN}`)
      }
      guarded.push(k)
    }
    lines.splice(s, e - s, ...block)
  }
  const out = lines.join('\n')
  // The parser in the loop. Every earlier attempt at this composition found its
  // breakage in an unrelated test four hundred lines away; here the fragment that
  // produced bad YAML names itself, and so does the step that lost its guard.
  assertGuarded(out, label, { steps: starts.length, guarded })
  return out
}

function assertGuarded(text, label, expected) {
  let doc
  try {
    doc = yaml.load(text)
  } catch (e) {
    const flow = /^\s*- \{/m.test(text)
    throw new Error(
      `${label}: the composed fragment does not parse as YAML - ${e.message}` +
        (flow ? ' (a flow-style `- { ... }` step cannot take a composed guard; write it as a block mapping)' : ''),
    )
  }
  const job = doc && Object.values(doc).find((v) => v && typeof v === 'object' && Array.isArray(v.steps))
  const steps = (job && job.steps) || []
  if (expected && steps.length !== expected.steps) {
    throw new Error(`${label}: composed ${expected.steps} step(s) but the parser sees ${steps.length}`)
  }
  steps.forEach((step, i) => {
    if ('x-proof' in step) throw new Error(`${label}: step ${i + 1} still carries the x-proof marker`)
    const text = `${step.uses || ''}\n${step.run || ''}`
    const mustGuard = PUBLISH_VERB.test(text) || (expected && expected.guarded.includes(i))
    if (mustGuard && !String(step.if || '').includes(DRY_RUN)) {
      throw new Error(`${label}: step ${i + 1} (${step.name || step.uses || 'run'}) can reach a publish or a proof in a dry-run - no guard`)
    }
  })
}

// A re-pushed tag must wait for the run in flight: a cut that dies halfway
// leaves a tag with no release object, and the verify leg would then judge a
// half-finished cut.
const CONCURRENCY = `concurrency:
  group: publish-\${{ github.ref }}
  cancel-in-progress: false

`

// A publish job is either a named job or one bound to a GitHub environment:
// the environment is what a protection rule (required reviewers, a wait timer)
// attaches to, and what makes every cut record a deployment. The dry-run leg
// rides the unprotected `dry-run` environment either way, so approval rules
// cannot block a run that publishes nothing.
//
// The name is the registry id unless the tree says otherwise. It has to be
// sayable: a trusted publisher is registered on the registry's side with a
// name the tree cannot rename from here (mycelium's crates.io registration is
// `crates-io`, not `crates`), and a mismatch fails the OIDC exchange at the
// first cut.
// A publisher can name its own gate: `pypi:native` falls back to the registry's
// name (the native wheel and the sdist ship under one project's worth of
// policy today), and a tree whose native project is registered under its own
// environment says so with the full id as the key.
function environmentName(id, environments, declared) {
  const reg = String(id).split(':')[0]
  const named = environments && typeof environments === 'object' ? environments[id] || environments[reg] : null
  if (typeof named === 'string' && named.trim()) return checkEnvironmentName(named, `environments["${id}"]`)
  return checkEnvironmentName(declared || reg, `environment for ${id}`)
}

// A connector that names the environment its trusted publisher is registered
// with has to render it: crates.io's registration is `crates-io` while the
// registry id is `crates`, and a token exchange sends the job's environment -
// a job with none fails the exchange against a registration that has one. So
// the declared name is the default, the tree's map still overrides it, and the
// `environment:` block renders whenever either is set.
function modeGate(id, environments, pad, declared) {
  const expr = `\${{ inputs.mode == 'dry-run' && 'dry-run' || '${environmentName(id, environments, declared)}' }}`
  return environments || declared ? `${pad}environment:\n${pad}  name: ${expr}` : `${pad}name: ${expr}`
}

function renderPublishLane({
  flavor = 'shell',
  publishers,
  refuseZero = false,
  cratesPackage = null,
  tagTrigger = false,
  environments = false,
  binProbe = true,
  packages = [],
  root = null,
} = {}) {
  const template = FLAVORS[flavor]
  if (!template) throw new Error(`${flavor}: unknown lane flavor (${Object.keys(FLAVORS).join(', ')})`)
  // Rendered into the pack gate AND the verify leg (see the replaceAll below).
  const tarballFlags = ` --allow auto${binProbe === false ? ' --no-bin-probe' : ''}`
  const cargoPackage = checkCratesPackage(cratesPackage, 'cratesPackage')
  const declared = Array.isArray(publishers) && publishers.length ? publishers : ['npm']
  if (declared[0] !== 'npm') {
    throw new Error(`${declared[0]}: npm must be declared first - the gate (0.x refused, tag == version) lives in the npm job`)
  }

  // --- packages: one tag names one package --------------------------------
  //
  // A tree may ship several packages (a server plus its dashboard). Each is a
  // package.json in a declared dir, and each release is its own tag: `vX.Y.Z`
  // for the root package (so every existing `v*` flow is untouched) and
  // `<name>@<version>` for a nested one. The lane resolves the tag at run time,
  // so no name or version is copied into a generated file that can drift.
  const pkgs = normalizePackages(packages, 'release.packages')
  if (pkgs.length) {
    if (flavor !== 'adopter') {
      throw new Error('packages: the multi-package lane is the adopter flavor - the shell ships one package')
    }
    const unsupported = declared.filter((entry) => !/^(npm|docker)(:|$)/.test(entry))
    if (unsupported.length) {
      throw new Error(`${unsupported[0]}: does not read packages yet - npm and docker do; declare the rest in a tree of their own`)
    }
    if (root) {
      for (const pkg of pkgs) {
        const dirAbs = pkg.dir === '.' ? root : path.join(root, pkg.dir)
        if (!fs.existsSync(path.join(dirAbs, 'package.json'))) {
          throw new Error(`packages: ${pkg.dir} has no package.json - a declared package is a package`)
        }
        const wantsImage = pkg.docker && declared.some((entry) => /^docker(:|$)/.test(entry))
        if (wantsImage && !fs.existsSync(path.join(dirAbs, 'Dockerfile'))) {
          throw new Error(`packages: ${pkg.dir} would build an image but ships no Dockerfile - write { dir: '${pkg.dir}', docker: false }`)
        }
      }
    }
  }
  const pkgMode = pkgs.length > 0
  // A workspace reifies every member at the root; `npm install` run inside one
  // member installs that member alone, and the build then cannot resolve its
  // siblings. So the Install step runs at the root in a workspace tree, and in
  // the package dir everywhere else.
  const treeIsWorkspace = (() => {
    if (!root) return false
    try {
      const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
      return Array.isArray(manifest.workspaces) ? manifest.workspaces.length > 0 : Boolean(manifest.workspaces)
    } catch {
      return false
    }
  })()
  const installDir = treeIsWorkspace ? '.' : '${{ steps.resolve.outputs.dir }}'
  const tokens = pkgMode
    ? {
        // A job default cannot read `steps.resolve` (GitHub refuses the file), so
        // the directory rides on the steps themselves - see stepPackageDir.
        '{{job_defaults}}': '',
        // The resolve step reads the name of the package the tag named, and the
        // release job titles the release with it. Left off this list, the name
        // never reaches `needs.publish`, so every release in a packages tree was
        // titled " <version>" - no package name, and a leading space.
        '{{resolve_outputs}}':
          '\n      dir: ${{ steps.resolve.outputs.dir }}\n      name: ${{ steps.resolve.outputs.name }}\n      docker: ${{ steps.resolve.outputs.docker }}',
        '{{resolve}}': '\n' + resolveStep(pkgs),
        '{{gate_v}}': "'${{ steps.resolve.outputs.version }}'",
        '{{gate_tag}}': "'${{ steps.resolve.outputs.tag }}'",
        '{{gate_tag_msg}}': "'${{ steps.resolve.outputs.tag }}'",
        '{{docker_if}}': "(github.event_name == 'push' || inputs.mode != 'verify-only') && needs.publish.outputs.docker == 'true'",
        '{{release_if}}': "${{ !cancelled() && !failure() && inputs.mode != 'dry-run' }}",
        '{{docker_defaults}}': '\n    defaults:\n      run:\n        working-directory: ${{ needs.publish.outputs.dir }}',
        '{{notes_root}}': ' --root "${{ needs.publish.outputs.dir }}"',
        '{{verify_cd}}': '          cd "${{ needs.publish.outputs.dir }}"\n',
        '{{vtag}}': '"${{ needs.publish.outputs.tag }}"',
        '{{release_title}}': '${{ needs.publish.outputs.name }}',
        '{{install_dir}}': installDir,
        '{{verify_dir}}': '${{ needs.publish.outputs.dir }}',
      }
    : {
        '{{job_defaults}}': '',
        '{{resolve_outputs}}': '',
        '{{resolve}}': '',
        '{{gate_v}}': `"$(node -p "require('./package.json').version")"`,
        '{{gate_tag}}': '"v$V"',
        '{{gate_tag_msg}}': 'the packaged version v$V',
        '{{docker_if}}': "github.event_name == 'push' || inputs.mode != 'verify-only'",
        '{{release_if}}': "inputs.mode != 'dry-run'",
        '{{docker_defaults}}': '',
        '{{notes_root}}': '',
        '{{verify_cd}}': '',
        '{{vtag}}': '"v$V"',
        '{{release_title}}': '${{ github.event.repository.name }}',
        '{{install_dir}}': '.',
        '{{verify_dir}}': '.',
      }
  // The job ids the rest of the lane refers to by name: `publish` keeps the
  // historical name (the gate and its outputs live there), the rest are
  // `publish-<id>` / `publish-<id>-<dist>`. `release` waits on ALL of them -
  // the job that publishes is also the job that uploads the artifact, and the
  // release attaches whatever has been uploaded when it runs.
  const names = declared.map((entry, i) => {
    const { id, dist } = parseEntry(entry)
    return i === 0 ? 'publish' : dist ? `publish-${id}-${slug(dist)}` : `publish-${id}`
  })
  const jobs = declared.map((entry, i) => {
    const { id, dist } = parseEntry(entry)
    // A tree may own the fragment for its own distribution: a maturin-built
    // wheel has a different build from `python -m build`, and the shell cannot
    // know every build system. A qualified publisher MUST own one: falling back
    // to the shell's job for the same registry composed a second job that built
    // and published the same artifacts (and uploaded under the same artifact
    // name, which the run refuses with a 409), so the fallback is a refusal.
    const owned = dist && root ? path.join(root, 'lib', 'publish', 'lane', 'jobs', `${id}.${slug(dist)}.${flavor}.yml`) : null
    const file = owned && fs.existsSync(owned) ? owned : path.join(LANE, 'jobs', `${id}.${flavor}.yml`)
    if (dist && !(owned && fs.existsSync(owned))) {
      throw new Error(
        `${entry}: no ${flavor} job fragment for this distribution ` +
          `(lib/publish/lane/jobs/${id}.${slug(dist)}.${flavor}.yml) - a qualified publisher builds its own artifacts, so it ships its own job`,
      )
    }
    if (!fs.existsSync(file)) {
      throw new Error(`${entry}: no ${flavor} job fragment in lib/publish/lane/jobs - declared publishers need a lane step`)
    }
    let fragment = fs
        .readFileSync(file, 'utf8')
        .replace(/\n$/, '')
        .replace(/^(\s*)\{\{mode_name\}\}$/m, (_, pad) => {
          const conn = registry.get(id)
          return modeGate(dist ? `${id}:${dist}` : id, environments, pad, (conn && conn.trustedPublisher && conn.trustedPublisher.environment) || null)
        })
        .replaceAll('{{distribution}}', dist || '')
        .replaceAll('{{crates_package}}', cargoPackage || '')
        .replaceAll('{{crates_package_flag}}', cargoPackage ? `-p ${cargoPackage}` : '')
        .replace('{{zero_gate}}', refuseZero ? ZERO_REFUSED : ZERO_ALLOWED)
    // The package tokens are substituted BEFORE the fragment is parsed: a
    // placeholder line is not YAML, and the guard parses every fragment.
    for (const [token, value] of Object.entries(tokens)) fragment = fragment.split(token).join(value)
    const text = guardFragmentSteps(fragment, `${path.relative(root || LANE, file)}`)
    // The package dir goes on the first job's steps only: the others reach it
    // through `needs.publish.outputs.dir`, which a job default may read.
    const placed = i === 0 && pkgMode ? stepPackageDir(text, '${{ steps.resolve.outputs.dir }}') : text
    return i === 0 ? placed : placed.replace(/^  publish:/m, `  ${names[i]}:`)
  })
  const rendered = fs
    .readFileSync(path.join(LANE, template), 'utf8')
    // A nested package is tagged <name>@<version>, so a packages tree triggers
    // on both shapes - `v*` alone would never fire the lane it declares.
    // `*` stops at `/`, and every scoped name has one, so `**` is what a
    // nested tag needs: `*@*` never matched `@scope/name@1.2.3`.
    .replace('{{on_push}}', tagTrigger ? `  push:\n    tags: [${pkgMode ? "'v*', '**@*'" : "'v*'"}]\n` : '')
    .replace('{{concurrency}}', tagTrigger ? CONCURRENCY : '')
    .replace('{{publish_jobs}}', jobs.join('\n'))
    .replaceAll('{{publisher_needs}}', names.join(', '))
    // `release.binProbe: false` is how a tree whose CLI answers no `--version`
    // declares it: the lane is generated, so an adopter cannot add the flag by
    // hand without `publish declare --check` refusing the edit.
    .replaceAll('{{bin_probe_flag}}', binProbe === false ? ' --no-bin-probe' : '')
    // The tarball rules, in ONE place: the pre-publish pack gate and the
    // post-publish verify leg both take them from here, so a cut cannot be
    // judged by one set of rules and reported by another. `--allow auto` reads
    // the exemptions from the tree's own `files`, the field npm publishes from.
    .replaceAll('{{tarball_flags}}', tarballFlags)
  let assembled = rendered
  for (const [token, value] of Object.entries(tokens)) assembled = assembled.split(token).join(value)
  const token = assembled.match(/\{\{[a-z_]+\}\}/)
  if (token) throw new Error(`${token[0]}: the rendered lane still carries a template token`)
  // An artifact name is unique per workflow RUN, and upload-artifact enforces
  // it with a 409 on the second upload - a cut-killer that only shows up on a
  // tag. Two publishers that upload under one name (a tree-owned pypi:native
  // fragment that copied `dist` from the shell's) composed cleanly and then
  // failed mid-cut, so the composition refuses it instead.
  const seenArtifacts = new Map()
  for (const [id, job] of Object.entries((yaml.load(assembled) || {}).jobs || {})) {
    for (const step of (job && job.steps) || []) {
      if (!/^actions\/upload-artifact@/.test(step.uses || '')) continue
      const name = step.with && step.with.name
      if (typeof name !== 'string') continue
      if (seenArtifacts.has(name)) {
        throw new Error(
          `${id}: uploads an artifact named "${name}", which ${seenArtifacts.get(name)} already uploads - ` +
            'one workflow run cannot hold two artifacts under one name; give this job its own name (e.g. "wheels-${{ matrix.os }}")',
        )
      }
      seenArtifacts.set(name, id)
    }
  }
  return assembled
}

// The step that turns a tag into a package. It is the whole multi-package
// contract in one place: read every declared package.json, match the pushed tag
// against v<version> (the root package) or <name>@<version> (a nested one), and
// refuse a tag that names none or two. Nothing is copied into the lane, so the
// resolution cannot drift from the packages it reads.
function resolveStep(pkgs) {
  const dirs = pkgs.map((p) => p.dir).join(' ')
  const dockerDirs = pkgs.filter((p) => p.docker).map((p) => p.dir).join(' ')
  return [
    '      - id: resolve',
    '        name: resolve the package this tag names (one tag, one package)',
    '        # A manual run names no tag, so it can only mean the root package - the',
    '        # shape every tree had before `packages` existed. A tag is unambiguous:',
    '        # v<version> is the root package, <name>@<version> a nested one.',
    '        working-directory: .',
    '        env:',
    '          TAG_REF: ${{ github.ref_name }}',
    '          EVENT_NAME: ${{ github.event_name }}',
    `          PACKAGES: '${dirs}'`,
    `          DOCKER_DIRS: '${dockerDirs}'`,
    '        run: |',
    '          set -e',
    "          DIR='.'",
    '          if [ "$EVENT_NAME" != "push" ]; then',
    '            case " $PACKAGES " in',
    '              *" . "*) : ;;',
    `              *) echo "resolve: a manual run names no tag, so it can only publish the root package - declare { dir: '.' } or run from a tag"; exit 1 ;;`,
    '            esac',
    '          else',
    "            FOUND=''",
    '            for CAND in $PACKAGES; do',
    '              PKG="$CAND/package.json"',
    `              [ -f "$PKG" ] || { echo "resolve: no $PKG - a declared package dir has no package.json (release.packages)"; exit 1; }`,
    `              NAME=$(node -p "require('./$PKG').name")`,
    `              V=$(node -p "require('./$PKG').version")`,
    '              if [ "$CAND" = "." ]; then WANT="v$V"; else WANT="$NAME@$V"; fi',
    '              echo "resolve: $CAND -> $NAME@$V (tag $WANT)"',
    '              if [ "$TAG_REF" = "$WANT" ]; then',
    `                [ -z "$FOUND" ] || { echo "resolve: tag $TAG_REF names two packages ($FOUND and $CAND) - one tag, one package; bump one of them and re-tag"; exit 1; }`,
    '                FOUND="$CAND"',
    '              fi',
    '            done',
    `            [ -n "$FOUND" ] || { echo "resolve: tag $TAG_REF names no declared package (checked: $PACKAGES) - vX.Y.Z is the root package, <name>@<version> a nested one"; exit 1; }`,
    '            DIR="$FOUND"',
    '          fi',
    '          PKG="$DIR/package.json"',
    `          NAME=$(node -p "require('./$PKG').name")`,
    `          V=$(node -p "require('./$PKG').version")`,
    '          case " $DOCKER_DIRS " in',
    '            *" $DIR "*) DOCKER=true ;;',
    '            *) DOCKER=false ;;',
    '          esac',
    '          echo "dir=$DIR" >> "$GITHUB_OUTPUT"',
    '          echo "version=$V" >> "$GITHUB_OUTPUT"',
    '          echo "name=$NAME" >> "$GITHUB_OUTPUT"',
    '          echo "docker=$DOCKER" >> "$GITHUB_OUTPUT"',
    '          if [ "$EVENT_NAME" = "push" ]; then echo "tag=$TAG_REF" >> "$GITHUB_OUTPUT"; else echo "tag=v$V" >> "$GITHUB_OUTPUT"; fi',
    '          echo "resolve: shipping $NAME@$V from $DIR (docker: $DOCKER)"',
  ].join('\n')
}

// The stamped lane is a generated file too: template.mjs owns templates/site,
// this owns the one workflow an adopter ships, so the two cannot disagree.
const ADOPTER_LANE = path.join(__dirname, '..', '..', 'templates', 'adopter', '.github', 'workflows', 'publish.yml')

if (require.main === module) {
  const want = process.argv.slice(2)
  const next = renderPublishLane({ flavor: 'adopter' })
  const prev = fs.existsSync(ADOPTER_LANE) ? fs.readFileSync(ADOPTER_LANE, 'utf8') : null
  if (want.includes('--check')) {
    if (prev !== next) {
      console.error('ADOPTER LANE: FAIL (templates/adopter/.github/workflows/publish.yml is stale - run `npm run template`)')
      process.exit(1)
    }
    console.log('ADOPTER LANE: PASS (the stamped lane matches the renderer)')
  } else if (prev !== next) {
    fs.writeFileSync(ADOPTER_LANE, next)
    console.log('ADOPTER LANE: wrote templates/adopter/.github/workflows/publish.yml')
  } else {
    console.log('ADOPTER LANE: up to date')
  }
}

// create writes both halves or neither: a config that claims pypi and a lane
// that publishes npm is the drift this model exists to end, so the two are
// applied in one step and the step reports whether it found the line.
//
// The release object is read by its braces, not by its line: a formatter (or a
// human) may wrap it, and a single-line regex then answered "no publishers"
// about a tree that declares them - silently in check-release-lane, and as a
// misleading refusal in `publish declare`. The returned text is normalized to
// one line, which is the form every reader below already understands.
function releaseObject(text) {
  const at = text.match(/^ {2}release:\s*\{/m)
  if (!at) return null
  // The span starts at the brace, not at the key: `applyPublishers` writes the
  // object back in place and must leave `  release: ` (and the trailing comma)
  // exactly where the tree had them.
  const start = at.index + at[0].lastIndexOf('{')
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}') {
      depth--
      if (depth === 0) {
        return { start, end: i + 1, text: text.slice(start, i + 1).replace(/\s*\n\s*/g, ' ') }
      }
    }
  }
  return null
}

// The shell ships the shell flavor (its lane calls its own lib/); an adopter
// ships the adopter flavor (it calls the installed tool). `declare` used to
// hardcode the adopter flavor while `--check` auto-detected, so running
// `declare` in the coreforge repo rewrote its curated lane with the stamped one
// and every later `--check` failed. One reader, both callers.
function flavorFor(root) {
  try {
    if (JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).name === 'coreforge') return 'shell'
  } catch {}
  return 'adopter'
}

// A declared registry is a promise the lane keeps at cut time: the pypi job
// reads pyproject.toml, the crates job asks cargo metadata, the npm job reads
// package.json, the docker job builds the Dockerfile. Declaring one without its
// manifest reds AFTER another publisher has already shipped, so both the writer
// here and the gate that reads a hand-edited declaration refuse it by name.
const NEEDS_MANIFEST = { npm: 'package.json', pypi: 'pyproject.toml', crates: 'Cargo.toml', docker: 'Dockerfile' }
function missingManifests(root, publishers) {
  const out = []
  for (const entry of publishers || []) {
    // A tree-owned distribution (pypi:native) builds from its own project and
    // ships its own fragment; only the root-level publishers are checked here.
    if (String(entry).includes(':')) continue
    const manifest = NEEDS_MANIFEST[entry]
    if (manifest && !fs.existsSync(path.join(root, manifest))) out.push({ publisher: entry, manifest })
  }
  return out
}
// The verbs refuse with this; the renderer only renders (a synthetic tree in a
// unit test has no manifests and is not declaring anything).
const missingManifestError = (missing) =>
  `${missing.map((m) => `the "${m.publisher}" publisher needs ${m.manifest}`).join(', ')} and the tree has none - ` +
  `the job reads it at cut time, which fails after another registry already published; add the file, then declare the publisher`

function applyPublishers(root, publishers, refuseZero = null, transform = null, cratesPackage = null, knobs = null) {
  const cfgFile = path.join(root, 'site.config.js')
  const laneFile = path.join(root, '.github', 'workflows', 'publish.yml')
  const bareFile = path.join(root, RELEASE_FILE)
  // A la carte: a tree with no site keeps the same declaration in
  // release.config.json, and `declare` creates that file when the tree has
  // neither (a product repo asking for the lane and nothing else).
  if (!fs.existsSync(cfgFile)) {
    const existed = fs.existsSync(bareFile)
    let raw = {}
    if (existed) {
      try {
        raw = JSON.parse(fs.readFileSync(bareFile, 'utf8'))
      } catch (e) {
        throw new Error(`${RELEASE_FILE}: not valid JSON - ${String(e.message).split('\n')[0]}`)
      }
    }
    raw.publishers = publishers
    // A product repo's release IS a tag, so a freshly created declaration
    // starts armed (a stamped site does not: it is private, and a private
    // package cannot cut). An existing file keeps whatever it declares.
    if (!existed && !(knobs && knobs.tagTrigger !== null && knobs.tagTrigger !== undefined)) raw.tagTrigger = true
    if (refuseZero !== null) raw.refuseZero = refuseZero === true
    if (cratesPackage) raw.cratesPackage = cratesPackage
    if (knobs && knobs.tagTrigger !== null && knobs.tagTrigger !== undefined) raw.tagTrigger = !!knobs.tagTrigger
    if (knobs && knobs.environments !== undefined && knobs.environments !== null) raw.environments = knobs.environments
    const values = configValues({ kind: 'file', file: bareFile, raw })
    // Unlike the site path (which only rewrites a lane it already stamped), the
    // a la carte path CREATES the lane: a product repo asking for the lane has
    // no .github/workflows yet, and that is the request.
    const lane = renderPublishLane({
      flavor: flavorFor(root),
      publishers: values.publishers,
      refuseZero: values.refuseZero,
      cratesPackage: values.cratesPackage,
      tagTrigger: values.tagTrigger,
      environments: values.environments,
      binProbe: values.binProbe,
      packages: values.packages,
      root,
    })
    const next = transform ? transform(lane) : lane
    // Render before writing either half: a refused request leaves the tree
    // exactly as it found it.
    fs.mkdirSync(path.dirname(laneFile), { recursive: true })
    fs.writeFileSync(bareFile, JSON.stringify(raw, null, 2) + '\n')
    fs.writeFileSync(laneFile, next)
    return true
  }
  const cfg = fs.readFileSync(cfgFile, 'utf8')
  const found = releaseObject(cfg)
  if (!found) return false
  // Rewrite only the fields this call owns: a tree's own keys (cratesPackage,
  // and anything it adds later) survive a declare untouched.
  let line = found.text.replace(/publishers: \[[^\]]*\]/, `publishers: [${publishers.map((p) => `'${p}'`).join(', ')}]`)
  if (refuseZero !== null) line = line.replace(/refuseZero: (?:true|false)/, `refuseZero: ${refuseZero ? 'true' : 'false'}`)
  // A key the object does not carry yet goes in before its closing brace,
  // whatever whitespace and trailing comma the line already has: a naive
  // append after `..., }` wrote `..., , key: true }` and the tree stopped
  // parsing, which is the destructive path this model exists to end.
  // The object text ends at its closing brace (the trailing comma stays in the
  // file), so the anchor is the brace, not a brace-plus-comma.
  const appendKey = (text, entry) => text.replace(/,?\s*\}$/, `, ${entry} }`)
  if (cratesPackage) {
    line = /cratesPackage: '[^']*'/.test(line)
      ? line.replace(/cratesPackage: '[^']*'/, `cratesPackage: '${cratesPackage}'`)
      : appendKey(line, `cratesPackage: '${cratesPackage}'`)
  }
  const setBool = (key, value) => {
    if (value === null || value === undefined) return
    line = new RegExp(`${key}: (?:true|false)`).test(line)
      ? line.replace(new RegExp(`${key}: (?:true|false)`), `${key}: ${value ? 'true' : 'false'}`)
      : appendKey(line, `${key}: ${value ? 'true' : 'false'}`)
  }
  setBool('tagTrigger', knobs && knobs.tagTrigger)
  // `environments` is a switch OR a map of registry id -> environment name. A
  // map is the tree's own answer (its trusted publisher is registered on the
  // registry's side under a name it cannot change here), so a bare
  // --environments leaves it alone; only --no-environments replaces it.
  const ENVIRONMENTS = /environments: (true|false|\{[^}]*\})/
  const setEnvironments = (value) => {
    if (value === null || value === undefined) return
    const m = line.match(ENVIRONMENTS)
    if (!m) return void (line = appendKey(line, `environments: ${value ? 'true' : 'false'}`))
    const isMap = m[1].startsWith('{')
    if (value === false) line = line.replace(ENVIRONMENTS, 'environments: false')
    else if (!isMap) line = line.replace(ENVIRONMENTS, 'environments: true')
  }
  setEnvironments(knobs && knobs.environments)
  const flag = (key) => {
    const m = line.match(new RegExp(`${key}: (true|false)`))
    return m ? m[1] === 'true' : false
  }
  const environments = () => {
    const m = line.match(ENVIRONMENTS)
    if (!m) return false
    if (m[1] === 'true' || m[1] === 'false') return m[1] === 'true'
    const map = {}
    for (const part of m[1].replace(/^\{|\}$/g, '').split(',')) {
      const kv = part.match(/([A-Za-z0-9_.:-]+)\s*:\s*['"]?([^'"]+?)['"]?\s*$/)
      if (kv) map[kv[1]] = kv[2]
    }
    return Object.keys(map).length ? map : true
  }
  let next = null
  if (fs.existsSync(path.dirname(laneFile))) {
    const lane = renderPublishLane({
      flavor: flavorFor(root),
      publishers,
      refuseZero: flag('refuseZero'),
      cratesPackage,
      tagTrigger: flag('tagTrigger'),
      environments: environments(),
      binProbe: !/binProbe: false/.test(line),
      packages: normalizePackages(parsePackagesText(line), 'release.packages'),
      root,
    })

    next = transform ? transform(lane) : lane
    // The dry run against mycelium found this: the template carried __NAME__ in
    // the release title, so an unfilled render stamped a placeholder into a
    // workflow. The adopter lane has no identity token now; this stays as the
    // net for any future one.
    const residue = next.match(/__[A-Z_]{3,}__/)
    if (residue && !transform) {
      throw new Error(`${residue[0]}: the rendered lane still carries a template token - pass the site fill`)
    }
  }
  // A failed render above leaves both the config and the lane untouched; the
  // write is the last thing a declare does, not the first.
  fs.writeFileSync(cfgFile, cfg.slice(0, found.start) + line + cfg.slice(found.end))
  if (next !== null) fs.writeFileSync(laneFile, next)
  return true
}

// npm is the gate's home, so it is always first; a caller that lists it later
// gets it moved rather than an error, because the intent is unambiguous.
function normalizePublishers(value) {
  const list = String(value || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  // `pypi:` with nothing after the colon means the plain connector; a trailing
  // empty qualifier is a typo, not a second distribution.
  const normalized = list.map((e) => {
    const [id, ...rest] = e.split(':')
    const dist = rest.join(':')
    return dist ? `${id}:${dist}` : id
  })
  // An empty set is a typo, not a request: `--publishes ''` used to widen to npm
  // silently, and the caller got a publish lane it never asked for.
  if (!normalized.length) {
    // A fresh stamp declares `publishers: []` until the site picks a registry. The
    // lane renderer must refuse that; a gate that only reads the declaration to
    // find nested packages may proceed, so the refusal carries a code to tell the
    // two readers apart.
    const error = new Error('no publishers - pass at least one (npm, pypi, crates, docker)')
    error.code = 'coreforge_release_empty'
    throw error
  }
  const ids = [...new Set(['npm', ...normalized])]
  const known = new Set(require('./index.cjs').DESCRIPTORS.map((d) => d.id))
  // a qualified entry (pypi:native) is known by its connector, not its whole string
  const unknown = ids.filter((id) => !known.has(id.split(':')[0]))
  if (unknown.length) {
    throw new Error(`${unknown.join(', ')}: no connector in lib/publish (known: ${[...known].join(', ')}) - add one to the shell (lib/publish/<id>.cjs), or move the publish job out of this tree`)
  }
  return ids
}

// The lane this tree's config renders to, without writing anything.
// `publish declare --check` compares it to the file on disk, so a hand-edited
// or stale lane cannot sit in a tree that claims to be at this tool's version.
// --- a la carte: where a release config lives -------------------------------
//
// A stamped site keeps its `release:` block in site.config.js. A tree that
// wants ONLY the lane - a product repo with its own web/docs, or a server that
// will never be a site - declares the same object in release.config.json and
// nothing else. The lane renderer never needed more than this object: it reads
// the file as text, pulls the block, and renders. So the a la carte seam is a
// file name, not a second schema.
const RELEASE_FILE = 'release.config.json'
const RELEASE_KEYS = ['publishers', 'refuseZero', 'binProbe', 'cratesPackage', 'tagTrigger', 'environments', 'packages']
// `packages` is the multi-package declaration: one tag names one package. A
// nested package is tagged <name>@<version>, the root package keeps v<version>,
// so every existing `v*` flow keeps working and a tree gains a second package
// without inventing a second workflow.
function normalizePackages(list, where) {
  if (list === undefined || list === null) return []
  if (!Array.isArray(list)) throw new Error(`${where}: packages must be an array - got ${JSON.stringify(list)}`)
  const out = []
  const seen = new Set()
  for (const entry of list) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`${where}: each package must be an object like { dir: '.' } - got ${JSON.stringify(entry)}`)
    }
    for (const key of Object.keys(entry)) {
      if (key !== 'dir' && key !== 'docker') {
        throw new Error(`${where}: unknown package key "${key}" (only dir and docker are read)`)
      }
    }
    if (typeof entry.dir !== 'string' || !entry.dir.trim()) {
      throw new Error(`${where}: a package needs a dir - { dir: '.' } is the root package`)
    }
    const dir = path.posix.normalize(entry.dir.replace(/\\/g, '/').replace(/^\.\//, '')).replace(/\/+$/, '') || '.'
    // The dir becomes the job's `working-directory`, which GitHub resolves
    // against the checkout: a path that escapes it either fails at the cut or,
    // on a runner with a sibling directory, publishes something that is not in
    // the repo at all. Refuse it here, where the config is read.
    if (path.posix.isAbsolute(dir) || dir === '..' || dir.startsWith('../')) {
      throw new Error(`${where}: package dir "${entry.dir}" escapes the tree - a declared package lives inside the repo, so dir is relative to the root`)
    }
    // The dir travels into the lane's `PACKAGES` env as a space-separated word
    // list and into a `case` match, so a space, quote or shell metacharacter
    // cannot be expressed: `a b` renders a lane whose resolve step can never
    // match the package (it looks like two), and `it's` breaks the YAML scalar.
    // Both are typos, not intentions - refuse them where the config is read.
    if (dir !== '.' && !/^[A-Za-z0-9._@+-]+(?:\/[A-Za-z0-9._@+-]+)*$/.test(dir)) {
      throw new Error(
        `${where}: package dir "${entry.dir}" is not a plain relative path - letters, digits, . _ @ + - and / only, ` +
          'because the lane carries it as a word in the resolve step',
      )
    }
    if (seen.has(dir)) throw new Error(`${where}: package dir "${dir}" is declared twice`)
    seen.add(dir)
    if (entry.docker !== undefined && typeof entry.docker !== 'boolean') {
      throw new Error(`${where}: packages[].docker is true or false - got ${JSON.stringify(entry.docker)}`)
    }
    out.push({ dir, docker: entry.docker !== false })
  }
  return out
}

// The site kind is read as text (the block is normalized to one line by
// `releaseObject`), so `packages` is parsed from that line by its braces. An
// entry may hold `docker: false`; a nested object (a custom Dockerfile path) is
// refused by name rather than half-read.
function parsePackagesText(line) {
  const m = line.match(/packages:\s*\[([\s\S]*?)\]/)
  if (!m) return []
  const body = m[1].trim()
  if (!body) return []
  const entries = []
  for (const raw of body.split(/\}\s*,/)) {
    const chunk = raw.includes('{') ? raw.slice(raw.indexOf('{')) : raw
    if (!chunk.trim()) continue
    if (/\{\s*$/.test(chunk) === false && !chunk.includes('{')) {
      throw new Error(`release.packages: each entry is an object like { dir: '.' } - got ${chunk.trim()}`)
    }
    const dir = (chunk.match(/dir:\s*'([^']*)'/) || chunk.match(/dir:\s*"([^"]*)"/) || [])[1]
    if (dir === undefined) throw new Error(`release.packages: an entry has no dir - { dir: '.' } is the root package`)
    if (/docker:\s*\{/.test(chunk)) {
      throw new Error('release.packages: docker is true or false here - a custom Dockerfile path is not read yet (name the file Dockerfile in the package dir, or docker: false)')
    }
    const docker = /docker:\s*false/.test(chunk) ? false : true
    entries.push({ dir, docker })
  }
  return entries
}

function readReleaseConfig(root) {
  const siteFile = path.join(root, 'site.config.js')
  if (fs.existsSync(siteFile)) {
    const found = releaseObject(fs.readFileSync(siteFile, 'utf8'))
    if (!found) return null
    return { kind: 'site', file: siteFile, text: found.text, found }
  }
  const bare = path.join(root, RELEASE_FILE)
  if (!fs.existsSync(bare)) return null
  let raw
  try {
    raw = JSON.parse(fs.readFileSync(bare, 'utf8'))
  } catch (e) {
    throw new Error(`${RELEASE_FILE}: not valid JSON - ${String(e.message).split('\n')[0]}`)
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${RELEASE_FILE}: the file is the release object itself - { "publishers": ["npm"] }`)
  }
  for (const key of Object.keys(raw)) {
    if (!RELEASE_KEYS.includes(key)) {
      throw new Error(`${RELEASE_FILE}: unknown key "${key}" (read: ${RELEASE_KEYS.join(', ')})`)
    }
  }
  return { kind: 'file', file: bare, raw }
}

function configValues(cfg) {
  if (cfg.kind === 'file') {
    const raw = cfg.raw
    // A DECLARED empty list is a state, not a typo: `create` stamps
    // `publishers: []` on purpose ("no release lane (no publishers declared)"),
    // so `laneFor` can answer null and the readers can say "nothing to publish".
    // The empty-set refusal in `normalizePublishers` is for a caller that asked
    // for a lane and gave it nothing (`--publishes ''`), which is a different
    // question and a different verb.
    const rawPubs = Array.isArray(raw.publishers) ? raw.publishers.join(',') : raw.publishers
    const publishers = rawPubs === undefined || rawPubs === null || String(rawPubs).trim() === '' ? [] : normalizePublishers(rawPubs)
    for (const key of ['refuseZero', 'binProbe', 'tagTrigger']) {
      if (raw[key] !== undefined && typeof raw[key] !== 'boolean') {
        throw new Error(`${RELEASE_FILE}: ${key} is true or false - got ${JSON.stringify(raw[key])}`)
      }
    }
    const environments = raw.environments === undefined ? false : raw.environments
    if (typeof environments !== 'boolean' && (typeof environments !== 'object' || Array.isArray(environments))) {
      throw new Error(`${RELEASE_FILE}: environments is true, false, or a { registry: 'name' } map`)
    }
    if (raw.cratesPackage !== undefined && typeof raw.cratesPackage !== 'string') {
      throw new Error(`${RELEASE_FILE}: cratesPackage is a package name string`)
    }
    const cratesPackage = checkCratesPackage(raw.cratesPackage, `${RELEASE_FILE} cratesPackage`)
    return {
      publishers,
      refuseZero: raw.refuseZero === true,
      binProbe: raw.binProbe !== false,
      tagTrigger: raw.tagTrigger === true,
      environments: environments && Object.keys(environments).length ? environments : environments === true,
      cratesPackage,
      packages: normalizePackages(raw.packages, RELEASE_FILE),
    }
  }
  const line = cfg.text
  // A typo in this one line silently changes what publishes, so each knob is
  // refused by name rather than read as its default. `publishers: 'npm'` (a
  // string) used to fall through the array regex and read as "no publishers",
  // and `tagTrigger: 'yes'` used to read as false.
  if (/publishers:/.test(line) && !/publishers: \[/.test(line)) {
    const raw = (line.match(/publishers:\s*([^,}]+)/) || [])[1] || ''
    throw new Error(`release.publishers must be an array literal - got ${raw.trim()}; write publishers: ['npm','pypi']`)
  }
  const boolKnob = (key) => {
    if (!new RegExp(`${key}:`).test(line)) return
    if (!new RegExp(`${key}: (true|false)(?![A-Za-z0-9_])`).test(line)) {
      const raw = (line.match(new RegExp(`${key}:\\s*([^,}]+)`)) || [])[1] || ''
      throw new Error(`release.${key} must be true or false - got ${raw.trim()}`)
    }
  }
  boolKnob('tagTrigger')
  boolKnob('refuseZero')
  boolKnob('binProbe')
  if (/environments:/.test(line) && !/environments: (true|false|\{)/.test(line)) {
    const raw = (line.match(/environments:\s*([^,}]+)/) || [])[1] || ''
    throw new Error(`release.environments must be true, false, or a { registry: 'name' } map - got ${raw.trim()}`)
  }
  const pubs = line.match(/publishers: \[([^\]]*)\]/)
  const pubsInner = pubs ? pubs[1].replace(/['\s]/g, '') : ''
  const publishers = pubsInner ? normalizePublishers(pubsInner) : []
  const bool = (key) => {
    const m = line.match(new RegExp(`${key}: (true|false)`))
    return m ? m[1] === 'true' : false
  }
  let environments = false
  const env = line.match(/environments: (true|false|\{[^}]*\})/)
  if (env) {
    if (env[1] === 'true' || env[1] === 'false') environments = env[1] === 'true'
    else {
      const map = {}
      for (const part of env[1].replace(/^\{|\}$/g, '').split(',')) {
        const kv = part.match(/([A-Za-z0-9_.:-]+)\s*:\s*['"]?([^'"]+?)['"]?\s*$/)
        if (kv) map[kv[1]] = kv[2]
      }
      environments = Object.keys(map).length ? map : true
    }
  }
  return {
    publishers,
    refuseZero: bool('refuseZero'),
    binProbe: !/binProbe: false/.test(line),
    tagTrigger: bool('tagTrigger'),
    environments,
    cratesPackage: checkCratesPackage((line.match(/cratesPackage:\s*'([^']+)'/) || [])[1] || null, 'release.cratesPackage'),
    packages: normalizePackages(parsePackagesText(line), 'release.packages'),
  }
}

function laneFor(root) {
  const cfg = readReleaseConfig(root)
  if (!cfg) return null
  const values = configValues(cfg)
  if (!values.publishers.length) return null
  return renderPublishLane({
    flavor: flavorFor(root),
    publishers: values.publishers,
    refuseZero: values.refuseZero,
    binProbe: values.binProbe,
    cratesPackage: values.cratesPackage,
    tagTrigger: values.tagTrigger,
    environments: values.environments,
    packages: values.packages,
    root,
  })
}

// The declaration lives in site.config.js's `release:` block or in the a la
// carte release.config.json, and a reader that knows only one of them goes
// quiet in exactly the trees the other one exists for (the lane gate read only
// the site, so a product repo's docker/pypi/crates declaration was never
// checked against its manifests).
function declaredRelease(root) {
  const cfg = readReleaseConfig(root)
  return cfg ? configValues(cfg) : null
}

// Whether the tree asks for a lane at all. `declaredRelease` normalizes, and an
// empty set is refused there (a lane needs at least one registry) - so a tree
// that deliberately declares none is read here, as the data it is.
function declaresPublishers(root) {
  const cfg = readReleaseConfig(root)
  if (!cfg) return false
  if (cfg.kind === 'file') return Array.isArray(cfg.raw.publishers) ? cfg.raw.publishers.length > 0 : false
  const m = cfg.text.match(/publishers: \[([^\]]*)\]/)
  return m ? m[1].split(',').map((p) => p.trim()).filter(Boolean).length > 0 : false
}

module.exports = { renderPublishLane, applyPublishers, normalizePublishers, guardFragmentSteps, laneFor, releaseObject, flavorFor, FLAVORS, declaredRelease, declaresPublishers, missingManifests, missingManifestError }
