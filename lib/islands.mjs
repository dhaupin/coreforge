// lib/islands.mjs - the site-owned island registry, read and edited narrowly.
//
// The registry is JavaScript, so a regex cannot find where an entry ends. This
// lexer handles comments, quoted keys, template strings, and nested braces; it
// preserves every other byte of AppIslands.jsx.

const QUOTES = new Set(["'", '"', '`'])

const skipLine = (src, i) => {
  const nl = src.indexOf('\n', i)
  return nl === -1 ? src.length : nl
}
const skipBlock = (src, i) => {
  const close = src.indexOf('*/', i + 2)
  return close === -1 ? -1 : close + 2
}
const skipString = (src, i) => {
  const q = src[i]
  for (let j = i + 1; j < src.length; j++) {
    if (src[j] === '\\') { j++; continue }
    if (src[j] === q) return j
    if (q !== '`' && src[j] === '\n') return -1
  }
  return -1
}
const matchBracket = (src, i) => {
  const open = src[i]
  const close = open === '[' ? ']' : open === '{' ? '}' : ')'
  let depth = 0
  for (let j = i; j < src.length; j++) {
    const c = src[j]
    if (c === '/' && src[j + 1] === '/') { j = skipLine(src, j); continue }
    if (c === '/' && src[j + 1] === '*') { j = skipBlock(src, j); if (j === -1) return -1; j--; continue }
    if (QUOTES.has(c)) { j = skipString(src, j); if (j === -1) return -1; continue }
    if (c === open) depth++
    else if (c === close) {
      depth--
      if (depth === 0) return j
    }
  }
  return -1
}

const exportAt = (src) => /export\s+const\s+islands\s*=\s*\{/.exec(src)

export function islandObjectSpan(src) {
  const match = exportAt(src)
  if (!match) throw new Error('expected `export const islands = { ... }`')
  const start = match.index + match[0].lastIndexOf('{')
  const end = matchBracket(src, start)
  if (end === -1) throw new Error('the islands object has no closing brace')
  return { start, end: end + 1 }
}

const keyRe = /(?:^|\n)\s*(?:['"]([a-z][a-z0-9-]*)['"]|([a-z][a-z0-9-]*))\s*:/g

/** Every registered name, in source order (duplicates included). */
export function islandNames(src) {
  const span = islandObjectSpan(src)
  return [...src.slice(span.start + 1, span.end - 1).matchAll(keyRe)].map((m) => m[1] || m[2])
}

function propertySpans(src, start, end) {
  const spans = []
  let i = start + 1
  while (i < end - 1) {
    while (i < end - 1 && /[\s,]/.test(src[i])) i++
    if (i >= end - 1) break
    if (src[i] === '/' && src[i + 1] === '/') { i = skipLine(src, i); continue }
    if (src[i] === '/' && src[i + 1] === '*') { i = skipBlock(src, i); if (i === -1) break; continue }
    const keyStart = i
    let name = null
    if (QUOTES.has(src[i])) {
      const close = skipString(src, i)
      if (close === -1) break
      name = src.slice(i + 1, close)
      i = close + 1
    } else {
      const match = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, end))
      if (!match) { i++; continue }
      name = match[0]
      i += match[0].length
    }
    while (i < end && /\s/.test(src[i])) i++
    if (src[i] !== ':') { i++; continue }
    i++
    let valueEnd = i
    while (valueEnd < end) {
      const c = src[valueEnd]
      if (c === ',' && valueEnd === i) { i++; break }
      if (c === ',' && valueEnd > i) break
      if (c === '/' && src[valueEnd + 1] === '/') { valueEnd = skipLine(src, valueEnd); continue }
      if (c === '/' && src[valueEnd + 1] === '*') { valueEnd = skipBlock(src, valueEnd); if (valueEnd === -1) break; continue }
      if (QUOTES.has(c)) { valueEnd = skipString(src, valueEnd); if (valueEnd === -1) break; continue }
      if (c === '{' || c === '[' || c === '(') {
        valueEnd = matchBracket(src, valueEnd)
        if (valueEnd === -1) break
      }
      valueEnd++
    }
    let spanEnd = valueEnd
    while (spanEnd < end && /\s/.test(src[spanEnd])) spanEnd++
    if (src[spanEnd] === ',') spanEnd++
    spans.push({ name, start: keyStart, end: spanEnd })
    i = spanEnd
  }
  return spans
}

/** Add a lazy registration. The path is relative to AppIslands.jsx. */
export function addIslandRegistration(src, { name, importFrom}) {
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error(`island name ${JSON.stringify(name)} must be lowercase`)
  if (!importFrom || typeof importFrom !== 'string') throw new Error(`island ${name} needs an import path`)
  const existing = islandNames(src)
  if (existing.includes(name)) throw new Error(`island ${JSON.stringify(name)} is already registered`)
  const span = islandObjectSpan(src)
  const close = span.end - 1
  const body = src.slice(span.start + 1, close)
  const firstLine = body.match(/\n([ \t]*)\S/)
  const indent = firstLine ? firstLine[1] : '  '
  const closeIndent = indent.length >= 2 ? indent.slice(2) : ''
  const entry = `${indent}${JSON.stringify(name)}: { load: () => import(${JSON.stringify(importFrom)}) },`
  const trimmed = body.replace(/\s+$/, '')
  const comma = trimmed && !trimmed.endsWith(',') ? ',' : ''
  const nextBody = trimmed
    ? `${trimmed}${comma}\n${entry}\n${closeIndent}`
    : `\n${entry}\n${closeIndent}`
  return src.slice(0, span.start + 1) + nextBody + src.slice(close)
}

/** Remove a registration by name, preserving every other byte. */
export function removeIslandRegistration(src, name) {
  const span = islandObjectSpan(src)
  const found = propertySpans(src, span.start, span.end).find((item) => item.name === name)
  if (!found) throw new Error(`island ${JSON.stringify(name)} is not registered`)
  let start = found.start
  let end = found.end
  // The property parser includes a following comma; if there was none, remove
  // the preceding comma instead so the object stays valid.
  if (src[end - 1] !== ',') {
    let before = start - 1
    while (before >= span.start && /\s/.test(src[before])) before--
    if (src[before] === ',') start = before
  }
  const lineStart = src.lastIndexOf('\n', start - 1) + 1
  if (/^\s*$/.test(src.slice(lineStart, start))) start = lineStart
  while (end < src.length && /[ \t]/.test(src[end])) end++
  if (src[end] === '\n') end++
  return src.slice(0, start) + src.slice(end)
}
