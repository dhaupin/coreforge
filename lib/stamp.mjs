// stamp.mjs - the committed receipt that makes `coreforge update` safe.
//
// A stamp records the coreforge version and a sha256 of every file the stamp
// wrote, after the identity fill. The update compares the site's current file
// against this base: equal means the site never touched it, different means the
// site owns the change and the update must not overwrite it.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'

export const STAMP_REL = '.coreforge/stamp.json'
export const stampPath = (root) => join(root, STAMP_REL)

export function readStamp(root) {
  const p = stampPath(root)
  if (!existsSync(p)) return null
  // A truncated receipt is a real state (an interrupted checkout, a hand edit,
  // a merge marker). The bare parse threw a stack at whoever ran `update`; the
  // message names the file and the one command that re-records it instead.
  let raw
  try {
    raw = readFileSync(p, 'utf8')
  } catch (e) {
    const err = new Error(`could not read ${STAMP_REL} (${e.message})`)
    err.code = 'BAD_STAMP'
    throw err
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (e) {
    const err = new Error(`${STAMP_REL} is not valid JSON (${e.message}) - \`coreforge update --adopt\` re-records the baseline`)
    err.code = 'BAD_STAMP'
    throw err
  }
  assertStampShape(parsed)
  return parsed
}

// A receipt that parses but lies is worse than one that does not parse. The
// update reads `files[rel] === hash` as "the site never touched this file", so
// `"files": []` or a truncated hash made every file read as a site edit: the
// tree reported a wall of phantom conflicts (the failure this receipt exists
// to prevent) and wrote nothing, with no line naming the receipt. Refuse the
// shape by name, the same way the parse refusal does.
export function assertStampShape(stamp) {
  const bad = (why) => {
    const err = new Error(`${STAMP_REL} is malformed (${why}) - \`coreforge update --adopt\` re-records the baseline`)
    err.code = 'BAD_STAMP'
    return err
  }
  if (!stamp || typeof stamp !== 'object' || Array.isArray(stamp)) throw bad('the receipt is not a JSON object')
  if (typeof stamp.coreforge !== 'string' || !stamp.coreforge) throw bad('no "coreforge" version string')
  const files = stamp.files
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw bad('"files" is not an object of file hashes')
  if (!Object.keys(files).length) throw bad('"files" records no file hashes, so every file reads as a site edit')
  for (const [rel, h] of Object.entries(files)) {
    // The hash's VALUE is not held to sha256 shape: a comparison against any
    // string that is not this file's hash already reads as "the site changed
    // it", which is the safe direction, and a placeholder is how a test (or a
    // hand-written receipt) says exactly that.
    if (typeof h !== 'string' || !h) throw bad(`files["${rel}"] is not a hash string (${JSON.stringify(h)})`)
  }
  return stamp
}

// Semver enough for the receipt: a stamp from a NEWER coreforge must not be
// rewritten by an older one, because every comparison in the update assumes the
// site's files came from the same or an older shell.
export function compareVersions(a, b) {
  const parts = (v) => String(v ?? '').split('-')[0].split('.').map((n) => Number(n) || 0)
  const pa = parts(a)
  const pb = parts(b)
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1
  }
  return 0
}

export function writeStamp(root, stamp) {
  const p = stampPath(root)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, JSON.stringify(stamp, null, 2) + '\n')
}
