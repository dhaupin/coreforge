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

const LANE = path.join(__dirname, 'lane')
const FLAVORS = {
  shell: 'publish.yml.tmpl',
  adopter: 'publish.adopter.yml.tmpl',
}

function renderPublishLane({ flavor = 'shell', publishers } = {}) {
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
  return fs.readFileSync(path.join(LANE, template), 'utf8').replace('{{publish_jobs}}', jobs.join('\n'))
}

module.exports = { renderPublishLane, FLAVORS }
