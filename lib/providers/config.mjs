// lib/providers/config.mjs - the narrow edit `app add` and `app remove` make.
//
// site.config.js is JavaScript, so this is a lexer, not a regex. It preserves
// every other byte of the site's file: comments, spreads, nav, routes, and the
// site's own formatting stay put. A config shape this cannot edit is refused by
// name; coreforge does not reformat a site it does not own.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { valueSpan } from '../config-span.mjs'

const QUOTES = new Set(["'", '"', '`'])

function skipLineComment(src, i) {
  const nl = src.indexOf('\n', i)
  return nl === -1 ? src.length : nl
}

function skipBlockComment(src, i) {
  const close = src.indexOf('*/', i + 2)
  return close === -1 ? -1 : close + 2
}

function skipString(src, i) {
  const q = src[i]
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j]
    if (c === '\\') { j++; continue }
    if (q === '`' && c === '$' && src[j + 1] === '{') {
      const close = matchBracket(src, j + 1)
      if (close === -1) return -1
      j = close
      continue
    }
    if (c === q) return j
    if (q !== '`' && c === '\n') return -1
  }
  return -1
}

function matchBracket(src, i) {
  const open = src[i]
  const close = open === '[' ? ']' : open === '{' ? '}' : ')'
  let depth = 0
  for (let j = i; j < src.length; j++) {
    const c = src[j]
    if (c === '/' && src[j + 1] === '/') { j = skipLineComment(src, j); continue }
    if (c === '/' && src[j + 1] === '*') { j = skipBlockComment(src, j); if (j === -1) return -1; j--; continue }
    if (QUOTES.has(c)) { j = skipString(src, j); if (j === -1) return -1; continue }
    if (c === open) depth++
    else if (c === close) {
      depth--
      if (depth === 0) return j
    }
  }
  return -1
}

const lineIndent = (src, index) => {
  const start = src.lastIndexOf('\n', index - 1) + 1
  return /^[ \t]*/.exec(src.slice(start))[0]
}

function rootObjectSpan(src) {
  for (const re of [/\bexport\s+default\s*\{/, /\bmodule\.exports\s*=\s*\{/]) {
    const match = re.exec(src)
    if (!match) continue
    const brace = match.index + match[0].lastIndexOf('{')
    const close = matchBracket(src, brace)
    if (close === -1) throw new Error('site.config.js: the default export object has no closing brace')
    return { start: brace, end: close + 1 }
  }
  throw new Error('site.config.js: expected `export default { ... }` or `module.exports = { ... }` before app add can edit it')
}

function arrayObjectSpans(src, start, end) {
  const spans = []
  let depth = 0
  let objectStart = -1
  for (let i = start + 1; i < end; i++) {
    const c = src[i]
    if (c === '/' && src[i + 1] === '/') { i = skipLineComment(src, i); continue }
    if (c === '/' && src[i + 1] === '*') { i = skipBlockComment(src, i); if (i === -1) return spans; continue }
    if (QUOTES.has(c)) { i = skipString(src, i); if (i === -1) return spans; continue }
    if (c === '{') {
      if (depth === 0) objectStart = i
      depth++
    } else if (c === '}') {
      depth--
      if (depth === 0 && objectStart !== -1) {
        spans.push({ start: objectStart, end: i + 1 })
        objectStart = -1
      }
    }
  }
  return spans
}

function entryId(src, span) {
  const text = src.slice(span.start, span.end)
  const match = /\bid['"]?\s*:\s*(['"])([a-z][a-z0-9-]*)\1/.exec(text)
  return match ? match[2] : null
}

/** Add one integration object to site.config.js source. */
export function addIntegrationToSource(src, entry) {
  if (!entry || typeof entry.id !== 'string') throw new Error('app add: the integration needs an id')
  const existing = valueSpan(src, 'integrations')
  if (existing) {
    if (src[existing.start] !== '[') throw new Error('site.config.js: integrations is not an array; fix it before app add')
    const close = existing.end - 1
    const before = src.slice(existing.start + 1, close)
    const trimmed = before.replace(/\s+$/, '')
    const indent = lineIndent(src, existing.start)
    const entryIndent = `${indent}  `
    const comma = trimmed && !trimmed.endsWith(',') ? ',' : ''
    const insert = `${comma}\n${entryIndent}${JSON.stringify(entry)},\n${indent}`
    return src.slice(0, close) + insert + src.slice(close)
  }

  const root = rootObjectSpan(src)
  const close = root.end - 1
  const before = src.slice(root.start + 1, close)
  const firstLine = before.match(/\n([ \t]*)\S/)
  const keyIndent = firstLine ? firstLine[1] : '  '
  const entryIndent = `${keyIndent}  `
  const trimmed = before.replace(/\s+$/, '')
  const comma = trimmed && !trimmed.endsWith('{') && !trimmed.endsWith(',') ? ',' : ''
  const insert = `${comma}\n${keyIndent}integrations: [\n${entryIndent}${JSON.stringify(entry)},\n${keyIndent}],\n`
  return src.slice(0, close) + insert + src.slice(close)
}


/** Replace the integration object with this id in site.config.js source. */
export function updateIntegrationToSource(src, id, entry) {
  const span = valueSpan(src, 'integrations')
  if (!span) throw new Error(`site.config.js: no integrations key; ${id} is not declared`)
  const objects = arrayObjectSpans(src, span.start, span.end)
  const found = objects.find((object) => entryId(src, object) === id)
  if (!found) throw new Error(`site.config.js: integration ${JSON.stringify(id)} is not declared`)
  return src.slice(0, found.start) + JSON.stringify(entry) + src.slice(found.end)
}

/** Remove the integration with this id from site.config.js source. */
export function removeIntegrationFromSource(src, id) {
  const span = valueSpan(src, 'integrations')
  if (!span) throw new Error(`site.config.js: no integrations key; ${id} is not declared`)
  if (src[span.start] !== '[') throw new Error('site.config.js: integrations is not an array')
  const objects = arrayObjectSpans(src, span.start, span.end)
  const found = objects.find((object) => entryId(src, object) === id)
  if (!found) throw new Error(`site.config.js: integration ${JSON.stringify(id)} is not declared`)
  let start = found.start
  let end = found.end
  let before = start - 1
  while (before >= span.start && /\s/.test(src[before])) before--
  if (src[before] === ',') {
    start = before
  } else {
    let after = end
    while (after < span.end && /\s/.test(src[after])) after++
    if (src[after] === ',') end = after + 1
  }
  return src.slice(0, start) + src.slice(end)
}

export function siteConfigFile(root) {
  return join(root, 'site.config.js')
}

export function readSiteConfigSource(root) {
  const file = siteConfigFile(root)
  if (!existsSync(file)) throw new Error(`no site.config.js at ${file}`)
  return readFileSync(file, 'utf8')
}

/** Write a site file by sibling temp + rename, so a torn read sees old or new. */
export function writeFileAtomic(file, text) {
  const temp = `${file}.tmp-${process.pid}`
  writeFileSync(temp, text)
  renameSync(temp, file)
}
