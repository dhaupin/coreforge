import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const DEFAULT_KIT = 'default'
export const SLOT_NAMES = ['Nav', 'Main', 'Aside', 'Footer', 'Layout']

// A layout kit is a pack, and packs live flat: `packs/public/<name>/`. The
// `layouts/` wrapper this used to read was a nested directory under the pack
// root, which the pack lint refuses outright (`VIOLATION layouts
// [manifest-missing]`), so a kit could never pass `lint:packs` from there.
export function layoutKitPath(root, kit = DEFAULT_KIT) {
  const local = join(root, 'web', 'src', 'pages', 'layout.jsx')
  if (kit === DEFAULT_KIT) return local
  const pack = join(root, 'packs', 'public', kit, 'layout.jsx')
  return existsSync(pack) ? pack : local
}

export function readLayoutKit(root, kit = DEFAULT_KIT) {
  const p = layoutKitPath(root, kit)
  if (!existsSync(p)) throw new Error(`layout kit not found: ${p}`)
  return readFileSync(p, 'utf8')
}

export function slotsOf(src) {
  const m = src.match(/export const slots\s*=\s*\{([\s\S]*?)\}/)
  if (!m) return []
  return SLOT_NAMES.filter((name) => new RegExp(`\\b${name}\\s*:`).test(m[1]))
}

export function checkLayout(src) {
  const problems = []
  const hasSlots = /export const slots\s*=/.test(src)
  const hasLayout = /export (default )?function Layout|export const Layout/.test(src)
  if (!hasSlots && !hasLayout) problems.push('layout.jsx must export `slots` or a `Layout` component')
  for (const name of slotsOf(src)) {
    if (!new RegExp(`${name}\\s*:\\s*[A-Za-z_(]`).test(src)) problems.push(`slot ${name} is not a component reference`)
  }
  if (slotsOf(src).includes('Nav') && !/SchemeSwitch|ThemeSwitch|theme|replacesShell/.test(src)) {
    problems.push('a custom Nav must render the theme axis (SchemeSwitch/ThemeSwitch) or declare replacesShell')
  }
  return { ok: problems.length === 0, problems, slots: slotsOf(src) }
}
