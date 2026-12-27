// config-span.mjs - locate a top-level key's value in site.config.js source.
//
// `update` replaces a byte-untouched site.config.js with the shell's render, but
// `nav` and `routes` are the SITE's vocabulary: web/src/pages/routes.jsx and
// nav.js are site-owned and are never re-rendered. A shell default that gained
// routes the tree does not serve therefore failed the route-table gate on a tree
// nobody touched (#298 leg 2). The render keeps every other shell change; these
// blocks stay the tree's.
//
// The config is JavaScript - comments, spreads, conditional expressions - so a
// regex cannot say where `nav: [` ends. This is the smallest lexer that can:
// line/block comments, quoted and template strings, and bracket depth.

const QUOTES = new Set(["'", '"', '`'])

function skipBlockComment(src, i) {
  const close = src.indexOf('*/', i + 2)
  return close === -1 ? -1 : close + 1
}

// The index of the `}` closing the brace opened at i, or -1.
function skipBraces(src, i) {
  let depth = 0
  for (let j = i; j < src.length; j++) {
    const c = src[j]
    if (c === '/' && src[j + 1] === '/') {
      const nl = src.indexOf('\n', j)
      if (nl === -1) return -1
      j = nl
      continue
    }
    if (c === '/' && src[j + 1] === '*') {
      j = skipBlockComment(src, j)
      if (j === -1) return -1
      continue
    }
    if (QUOTES.has(c)) {
      j = skipString(src, j)
      if (j === -1) return -1
      continue
    }
    if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) return j
    }
  }
  return -1
}

// The index of the quote closing the string opened at i, or -1.
function skipString(src, i) {
  const q = src[i]
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j]
    if (c === '\\') {
      j++
      continue
    }
    if (q === '`' && c === '$' && src[j + 1] === '{') {
      const close = skipBraces(src, j + 1)
      if (close === -1) return -1
      j = close
      continue
    }
    if (c === q) return j
    if (q !== '`' && c === '\n') return -1
  }
  return -1
}

// The index of the bracket closing the one opened at i, or -1.
function matchBracket(src, i) {
  const open = src[i]
  const close = open === '[' ? ']' : open === '{' ? '}' : ')'
  let depth = 0
  for (let j = i; j < src.length; j++) {
    const c = src[j]
    if (c === '/' && src[j + 1] === '/') {
      const nl = src.indexOf('\n', j)
      if (nl === -1) return -1
      j = nl
      continue
    }
    if (c === '/' && src[j + 1] === '*') {
      j = skipBlockComment(src, j)
      if (j === -1) return -1
      continue
    }
    if (QUOTES.has(c)) {
      j = skipString(src, j)
      if (j === -1) return -1
      continue
    }
    if (c === open) depth++
    else if (c === close) {
      depth--
      if (depth === 0) return j
    }
  }
  return -1
}

// The `{ start, end }` span of a top-level key's array/object value, or null.
// "Top level" is the exported config object's own keys (depth 1).
export function valueSpan(src, key) {
  let depth = 0
  let atLineStart = true
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (c === '\n') {
      atLineStart = true
      continue
    }
    if (c === '/' && src[i + 1] === '/') {
      const nl = src.indexOf('\n', i)
      i = nl === -1 ? src.length : nl - 1
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      i = skipBlockComment(src, i)
      if (i === -1) return null
      continue
    }
    if (depth === 1 && atLineStart && (c === "'" || c === '"')) {
      const close = skipString(src, i)
      if (close === -1) return null
      const ident = src.slice(i + 1, close)
      let k = close + 1
      while (k < src.length && (src[k] === ' ' || src[k] === '\t')) k++
      if (ident === key && src[k] === ':') {
        let v = k + 1
        while (v < src.length && /\s/.test(src[v])) v++
        if (src[v] !== '[' && src[v] !== '{') return null
        const end = matchBracket(src, v)
        return end === -1 ? null : { start: v, end: end + 1 }
      }
      i = close
      atLineStart = false
      continue
    }
    if (QUOTES.has(c)) {
      i = skipString(src, i)
      if (i === -1) return null
      atLineStart = false
      continue
    }
    if (c === '{' || c === '[' || c === '(') {
      depth++
      atLineStart = false
      continue
    }
    if (c === '}' || c === ']' || c === ')') {
      depth--
      atLineStart = false
      continue
    }
    if (depth === 1 && atLineStart && /[A-Za-z_$]/.test(c)) {
      let j = i
      while (j < src.length && /[\w$]/.test(src[j])) j++
      const ident = src.slice(i, j)
      let k = j
      while (k < src.length && (src[k] === ' ' || src[k] === '\t')) k++
      if (ident === key && src[k] === ':') {
        let v = k + 1
        while (v < src.length && /\s/.test(src[v])) v++
        if (src[v] !== '[' && src[v] !== '{') return null
        const close = matchBracket(src, v)
        return close === -1 ? null : { start: v, end: close + 1 }
      }
      i = j - 1
      atLineStart = false
      continue
    }
    if (!/\s/.test(c)) atLineStart = false
  }
  return null
}

// The render with the site's own values for `keys`, plus which keys were kept.
// A key absent on either side is left as the render has it - this can preserve a
// block, never invent one.
export function keepSpans(renderSource, siteSource, keys) {
  let out = renderSource
  const kept = []
  for (const key of keys) {
    const site = valueSpan(siteSource, key)
    const render = valueSpan(out, key)
    if (!site || !render) continue
    const siteValue = siteSource.slice(site.start, site.end)
    if (siteValue === out.slice(render.start, render.end)) continue
    out = out.slice(0, render.start) + siteValue + out.slice(render.end)
    kept.push(key)
  }
  return { source: out, kept }
}
