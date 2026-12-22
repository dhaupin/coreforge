'use strict'

// lib/read-json.cjs - the one reader for a tree's JSON, so a malformed file is a
// refusal that names it instead of a `node:internal` stack (house rule 3).
//
// A merge conflict left in package.json is not hypothetical: it is what a
// conflicted rebase looks like when someone commits the markers, and the gate
// that reads the version then died with
//   SyntaxError: Expected double-quoted property name in JSON at position 37
//   at JSON.parse (<anonymous>)
//   at Object.<anonymous> (.../check-changelog.cjs:67:18)
//   at Module._compile (node:internal/modules/cjs/loader:1929:14)
// which reads as "the tool broke", not "your file is broken". The position is
// even there to be turned into a line, so this turns it: `<file>:<line>`.
//
// A gate that reads JSON through `readJsonOrExit` cannot produce a stack for a
// bad file, and the reader is the same one the verbs use, so the message a
// `check` run and a `release cut` print agree.

const fs = require('node:fs')

const lineAt = (text, position) => text.slice(0, position).split('\n').length

function refusal(label, message) {
  const error = new Error(`${label}: ${message}`)
  error.code = 'coreforge_json'
  return error
}

/** Parse `text`, or throw a refusal naming `label` and the line a reader has to open. */
function parseJson(text, label) {
  try {
    return JSON.parse(text)
  } catch (e) {
    const at = /position (\d+)/.exec(e.message || '')
    const where = at ? `:${lineAt(text, Number(at[1]))}` : ''
    const reason = String(e.message || e).replace(/\s*in JSON at position \d+.*$/, '')
    throw refusal(`${label}${where}`, `not valid JSON - ${reason}`)
  }
}

/** Read and parse `file`; `label` is what a reader is shown (default: the path). */
function readJson(file, label = file) {
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch (e) {
    throw refusal(label, e.code === 'ENOENT' ? 'does not exist' : `cannot be read - ${e.message}`)
  }
  return parseJson(text, label)
}

/**
 * For a gate: a malformed file IS the gate's verdict, so it is printed in the
 * gate's own voice (`<GATE>: FAIL (<file>:<line>: ...)`) and the run exits 1.
 * Anything that is not this reader's refusal is rethrown - a broken install is
 * not a verdict on the tree.
 */
function readJsonOrExit(file, label, gate) {
  try {
    return readJson(file, label)
  } catch (e) {
    if (e.code !== 'coreforge_json') throw e
    // stderr, like every other refusal a gate prints for a broken input: the
    // gate's findings can be stdout, but "I could not read your file" is an error.
    console.error(`${gate}: FAIL (${e.message})`)
    process.exit(1)
  }
}

module.exports = { parseJson, readJson, readJsonOrExit }
