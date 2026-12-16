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

function renderPublishLane({ flavor = 'shell', publishers, refuseZero = false } = {}) {
  const template = FLAVORS[flavor]
  if (!template) throw new Error(`${flavor}: unknown lane flavor (${Object.keys(FLAVORS).join(', ')})`)
  const declared = Array.isArray(publishers) && publishers.length ? publishers : ['npm']
  if (declared[0] !== 'npm') {
    throw new Error(`${declared[0]}: npm must be declared first - the gate (0.x refused, tag == version) lives in the npm job`)
  }
  const jobs = declared.map((id, i) => {
    const file = path.join(LANE, 'jobs', `${id}.${flavor}.yml`)
    if (!fs.existsSync(file)) {
      throw new Error(`${id}: no ${flavor} job fragment in lib/publish/lane/jobs - declared publishers need a lane step`)
    }
    const text = fs.readFileSync(file, 'utf8').replace(/\n$/, '')
    return i === 0 ? text : text.replace(/^  publish:/m, `  publish-${id}:`)
  })
  return fs
    .readFileSync(path.join(LANE, template), 'utf8')
    .replace('{{publish_jobs}}', jobs.join('\n'))
    .replace('{{zero_gate}}', refuseZero ? ZERO_REFUSED : ZERO_ALLOWED)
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

module.exports = { renderPublishLane, FLAVORS }
