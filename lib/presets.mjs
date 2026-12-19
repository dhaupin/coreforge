/**
 * presets.mjs - the site recipe frame, and the packs that name a recipe.
 *
 * Three layers, one validator (coreforge#287):
 *
 *   frame   this file: the switches a site can be built from
 *   pack    packs/public/<ns>-preset-<name>/preset.mjs: a curated call into it
 *   site    site.config.js, or a pack in packs/local/, using the frame directly
 *
 * A pack may NARROW the frame and never widen it: `preset()` validates the
 * object with the same function `create` runs, so a pack cannot name a switch
 * that does nothing, and a pack's recipe and the equivalent flags cannot
 * diverge. A capability the frame lacks is a coreforge change, not a pack.
 *
 * Slice 1 is switches only (routes, docsOnly, hydrate, theme, layout). The
 * carrier layer - custom fields and hooks, stamped tree-relative - is slice 2.
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'

// The frame: every key a preset may set, with the type it must hold. Adding a
// key here is a shell change; a pack can only use what is listed.
export const FRAME_KEYS = {
  routes: 'array',
  docsOnly: 'boolean',
  hydrate: 'boolean',
  theme: 'string',
  layout: 'string',
}

export const FRAME_NAMES = Object.keys(FRAME_KEYS)

export class PresetError extends Error {
  constructor(message) {
    super(message)
    this.code = 'coreforge_preset'
  }
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/**
 * Validate one preset object and return it normalized (only the keys it sets).
 * `where` names the caller in the error, so a pack's failure reads as the
 * pack's rather than as the CLI's.
 */
export function normalizePreset(raw, where = 'preset') {
  if (!isPlainObject(raw)) {
    throw new PresetError(`${where}: a preset must be a plain object, got ${Array.isArray(raw) ? 'an array' : typeof raw}`)
  }
  const out = {}
  const unknown = Object.keys(raw).filter((k) => !(k in FRAME_KEYS))
  if (unknown.length) {
    throw new PresetError(
      `${where}: unknown key${unknown.length > 1 ? 's' : ''} ${unknown.map((k) => `"${k}"`).join(', ')} - the frame carries ${FRAME_NAMES.join(', ')}. ` +
        'A preset narrows the frame; a switch the frame does not carry is a coreforge change, not a pack.',
    )
  }
  for (const [key, type] of Object.entries(FRAME_KEYS)) {
    if (!(key in raw)) continue
    const value = raw[key]
    if (type === 'array') {
      if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) {
        throw new PresetError(`${where}: "${key}" must be an array of route paths, got ${JSON.stringify(value)}`)
      }
      const bad = value.filter((v) => !v.startsWith('/'))
      if (bad.length) {
        throw new PresetError(`${where}: "${key}" must hold absolute route paths - ${bad.map((v) => JSON.stringify(v)).join(', ')} has no leading slash`)
      }
      out[key] = [...value]
      continue
    }
    if (typeof value !== type) {
      throw new PresetError(`${where}: "${key}" must be a ${type}, got ${typeof value}`)
    }
    out[key] = value
  }
  if (Object.keys(out).length === 0) {
    throw new PresetError(`${where}: the preset is empty - a recipe that sets nothing is a typo, not a preset`)
  }
  return out
}

/** What a pack's entry calls. Same validator, so the layers cannot diverge. */
export function preset(raw) {
  return normalizePreset(raw, 'preset()')
}

/**
 * Resolve a preset pack by name. Flat and namespaced, like every other pack:
 * `packs/public/<name>/preset.mjs`, then `packs/local/<name>/preset.mjs`, in
 * each root in order. A directory that exists without a preset.mjs is its own
 * refusal - the pack is there, the recipe is not.
 */
export function resolvePreset(name, roots) {
  const looked = []
  let bare = []
  for (const root of roots) {
    for (const visibility of ['public', 'local']) {
      const dir = join(root, 'packs', visibility, name)
      const file = join(dir, 'preset.mjs')
      looked.push(file)
      if (!existsSync(dir)) continue
      if (existsSync(file)) return { name, file, dir, visibility, looked }
      bare.push(dir)
    }
  }
  return { name, file: null, looked, bare }
}

/**
 * Fold a preset into the answer set. Explicit answers win - the preset fills
 * what the caller did not say - so `--preset static --theme coreforge-ledger`
 * is a static site with the ledger palette rather than a conflict.
 *
 * `hydrate: false` rides the existing `static` profile (the ssr adapter reads
 * `profile === 'static'`), which is the honest slice-1 mapping: the switch is
 * real, and the profile name is how a stamped tree records it today.
 */
export function applyPreset(frame, answers) {
  const applied = []
  const set = (key, value, label) => {
    if (answers[key] !== undefined && answers[key] !== null && answers[key] !== '') return
    answers[key] = value
    applied.push(label)
  }
  if (frame.routes) applied.push(`routes: ${frame.routes.join(' ')}`)
  if (frame.docsOnly === true) {
    set('docsOnly', true, 'docsOnly: true')
    // The profile is how a stamped tree records the type; a docs-only preset
    // that left `profile: landing` would describe two different sites.
    set('profile', 'docs', 'profile: docs')
  }
  if (frame.hydrate === false) set('profile', 'static', 'hydrate: false (profile static)')
  if (frame.hydrate === true) set('profile', 'landing', 'hydrate: true (profile landing)')
  if (frame.theme) set('theme', frame.theme, `theme: ${frame.theme}`)
  if (frame.layout) set('layout', frame.layout, `layout: ${frame.layout}`)
  return applied
}
