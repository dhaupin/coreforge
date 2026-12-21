'use strict'

// lib/publish/index.cjs - the publish-connector registry.
//
// A registry is a descriptor, not a fork of the lane: the lane is composed from
// the connectors a tree declares (labs/prd-multi-registry-release-lanes.md,
// docs/connectors.md). The shell already has this shape twice - lib/profiles.mjs
// (site types) and packs/public/ (packs) - so this is the same law applied to
// registries: a config declares, the shell validates, a gate proves.
//
// Two laws are enforced here rather than documented and hoped for:
//   - no publish without proof: a connector with no `verify` leg is refused
//   - OIDC only: a publish command naming a secret or token is refused

const fs = require('node:fs')
const path = require('node:path')

const ID = /^[a-z][a-z0-9-]*$/
const TOKEN = /secrets\.|_TOKEN|PASSWORD|_AUTH/i
const WORKFLOW = 'publish.yml'

const DESCRIPTORS = [
  require('./npm.cjs'),
  require('./pypi.cjs'),
  require('./crates.cjs'),
  require('./docker.cjs'),
]

const list = (value) => (Array.isArray(value) ? value : value ? [value] : [])

function validate(d) {
  const problems = []
  const at = (d && d.id) || '(no id)'
  if (!d || !ID.test(d.id || '')) problems.push(`${at}: id must be lowercase letters, digits, and dashes`)
  if (!d || !d.registry) problems.push(`${at}: registry is missing`)
  if (!d || !d.version || !d.version.file) problems.push(`${at}: version.file is missing - the version is read from source, never copied`)
  if (!d || !d.artifacts || !d.artifacts.command) problems.push(`${at}: artifacts.command is missing`)
  const publish = (d && d.publish) || {}
  if (!publish.command) problems.push(`${at}: publish.command is missing`)
  if (publish.command && TOKEN.test(publish.command)) {
    problems.push(`${at}: publish names a secret or token - trusted publishing (OIDC) only`)
  }
  // The OIDC law has exactly one declared exception: a registry that cannot do
  // trusted publishing declares the credential it needs, by name, and says why.
  // An undeclared stored credential is still refused, so the law keeps its
  // teeth where it can be kept and names its one hole where it cannot.
  const cred = (d && d.credentials) || null
  if (cred && cred.kind !== 'oidc') {
    if (cred.kind !== 'stored') {
      problems.push(`${at}: credentials.kind must be "oidc" or "stored", got ${JSON.stringify(cred.kind)}`)
    }
    if (!Array.isArray(cred.names) || !cred.names.length) {
      problems.push(`${at}: credentials.names is empty - a stored credential is declared by name, never assumed`)
    }
    if (!cred.why) problems.push(`${at}: credentials.why is missing - a stored credential has to say why the registry cannot do OIDC`)
  }
  if (!d || !d.verify || !d.verify.leg) {
    problems.push(`${at}: verify leg is missing - a publish without proof is refused`)
  }
  const tp = (d && d.trustedPublisher) || {}
  if (!tp.host) problems.push(`${at}: trustedPublisher.host is missing - a human has to register something`)
  if (tp.workflow && tp.workflow !== WORKFLOW) {
    problems.push(`${at}: trustedPublisher.workflow must be ${WORKFLOW} - the registration binds to that filename`)
  }
  return problems
}

function problems(root) {
  const out = []
  const seen = new Set()
  for (const d of DESCRIPTORS) {
    for (const p of validate(d)) out.push(p)
    if (seen.has(d.id)) out.push(`${d.id}: declared twice`)
    seen.add(d.id)
  }
  if (root) {
    for (const d of DESCRIPTORS) {
      const workflow = path.join(root, '.github', 'workflows', d.trustedPublisher.workflow || WORKFLOW)
      if (!fs.existsSync(workflow)) {
        out.push(`${d.id}: ${d.trustedPublisher.workflow || WORKFLOW} is missing - the registration points at a file that has to exist`)
      }
    }
  }
  return out
}

// A registry the shell does not curate has no connector, and a tree-local
// `publish/<id>.cjs` is not a seam: nothing loads it, and a gate that required
// adopter code would cross a trust boundary a file read does not (this gate runs
// in every adopter's checkout). The refusal names the file when the tree ships
// one, so a tree that read the old promise is told once, by name (#405).
function coverage(registries, root) {
  const known = new Set(DESCRIPTORS.map((d) => d.registry))
  return list(registries)
    .filter((r) => !known.has(r))
    .map((r) => {
      const local = root ? path.join(root, 'publish', `${r}.cjs`) : null
      return local && fs.existsSync(local)
        ? `${r}: publish/${r}.cjs is not loaded - a tree-local connector is not a seam; add one to the shell (lib/publish/${r}.cjs), or move the publish job out of this tree`
        : `${r}: no connector in lib/publish - add one to the shell (lib/publish/${r}.cjs), or move the publish job out of this tree`
    })
}

const get = (id) => DESCRIPTORS.find((d) => d.id === id) || null
const all = () => DESCRIPTORS.map((d) => ({ ...d }))

module.exports = { DESCRIPTORS, get, all, validate, problems, coverage, WORKFLOW }
