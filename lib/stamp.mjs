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
  try {
    return JSON.parse(raw)
  } catch (e) {
    const err = new Error(`${STAMP_REL} is not valid JSON (${e.message}) - \`coreforge update --adopt\` re-records the baseline`)
    err.code = 'BAD_STAMP'
    throw err
  }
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
