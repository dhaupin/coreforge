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
  return JSON.parse(readFileSync(p, 'utf8'))
}

export function writeStamp(root, stamp) {
  const p = stampPath(root)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, JSON.stringify(stamp, null, 2) + '\n')
}
