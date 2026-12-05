import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const DEFAULT_PACK = 'default'

export const TOKENS = [
  'paper', 'surface', 'raised', 'ink', 'ink-soft', 'accent', 'accent-deep',
  'accent-contrast', 'moss', 'err', 'line', 'code-bg', 'nav-bg',
]

export function themePackPath(root, pack = DEFAULT_PACK) {
  return join(root, 'web', 'src', 'themes', `${pack}.css`)
}

export function readThemePack(root, pack = DEFAULT_PACK) {
  const p = themePackPath(root, pack)
  if (!existsSync(p)) throw new Error(`theme pack not found: ${p}`)
  return readFileSync(p, 'utf8')
}

export function schemesOf(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...new Set([...bare.matchAll(/html\[data-scheme="([a-z0-9-]+)"\]/g)].map((m) => m[1]))]
}

export function checkThemePack(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const problems = []
  for (const token of TOKENS) {
    if (!new RegExp(`--${token}:`).test(bare)) problems.push(`missing token --${token}`)
  }
  const schemes = schemesOf(bare)
  if (!schemes.length) problems.push('no [data-scheme] preset')
  for (const scheme of schemes) {
    const dark = new RegExp(`html\\[data-scheme="${scheme}"\\][^{]*\\{`).test(bare)
    const light = new RegExp(`html\\[data-scheme="${scheme}"\\]\\[data-theme="light"\\]`).test(bare)
    if (!dark || !light) problems.push(`scheme "${scheme}" must ship both halves`)
  }
  return { ok: problems.length === 0, problems, schemes }
}
