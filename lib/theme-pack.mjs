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

// The scale references the layout makes: the shell's stylesheets read these
// names, so the pack must declare every one of them. A color token is checked
// by name; a scale token is checked by USE, so adding `var(--space-28)` to the
// layout without teaching the pack about it fails instead of rendering a
// broken declaration.
const SCALE_REF = /var\(--((?:space|radius|text)-\d+|(?:leading|z|dur|ease)-[a-z]+|measure)\)/g

export function scaleRefs(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...new Set([...bare.matchAll(SCALE_REF)].map((m) => m[1]))]
}

export function checkThemePack(css, { layoutCss = '' } = {}) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const problems = []
  for (const token of TOKENS) {
    if (!new RegExp(`--${token}:`).test(bare)) problems.push(`missing token --${token}`)
  }
  const declared = new Set([...bare.matchAll(/--([a-z0-9-]+)\s*:/g)].map((m) => m[1]))
  for (const token of scaleRefs(layoutCss)) {
    if (!declared.has(token)) problems.push(`missing scale token --${token} (the layout reads it)`)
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
