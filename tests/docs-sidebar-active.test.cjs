// tests/docs-sidebar-active.test.cjs - the sidebar's active row (#227).
//
// The layout normalizes both sides to bare path segments and then asks Liquid
// `p_path contains i_path`. The root item normalizes to '', and `contains ''`
// is true for every string, so the unguarded form lit Overview on every page -
// seen live on tresridge's docs at coreforge 1.7.0, two rows highlighted.
//
// The bug is a RENDERED-ONLY one: Liquid parses, Jekyll builds, the deploy is
// green, and the page is wrong. A string assert on the layout would pin the
// shape of the fix without proving it decides anything, so this test runs the
// shipped nav block through a narrow Liquid evaluator (assign / if / elsif /
// else / unless / comment / for / `{{ }}`, the filters this block uses) and
// reads which anchors come out active. The first case is the harness biting:
// the old expression, in a fixture, must report the bug this test exists for.

'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const LAYOUT = path.join(ROOT, 'docs', '_layouts', 'default.html')

// --- the nav block, out of a layout file --------------------------------

const OPEN = '{% for group in site.data.nav %}'
const CLOSE = '{% endfor %}'

function navBlock(file) {
  const src = fs.readFileSync(file, 'utf8')
  const start = src.indexOf(OPEN)
  const end = src.indexOf(CLOSE, start)
  assert.ok(start !== -1 && end !== -1, `${file}: no sidebar nav block`)
  return src.slice(start, end + CLOSE.length)
}

// --- a narrow Liquid evaluator ------------------------------------------
//
// Only what the nav block uses. Deliberately small: a general Liquid engine is
// a dependency and a liability, and this test's job is one rule, not a render.

const FILTERS = {
  remove: (v, a) => String(v).split(String(a)).join(''),
  replace: (v, a, b) => String(v).split(String(a)).join(String(b)),
  append: (v, a) => String(v) + String(a),
  default: (v, a) => (v === undefined || v === null || v === '' ? a : v),
}

function truthy(v) {
  return !(v === undefined || v === null || v === false || v === '')
}

function evalExpr(expr, env) {
  // `a | f: x | g: y` - split on the pipe, evaluate the head, fold the filters.
  const [head, ...filters] = expr.split('|').map((s) => s.trim())
  let value = evalTerm(head, env)
  for (const f of filters) {
    const m = /^(\w+)\s*(?::\s*(.+))?$/.exec(f)
    assert.ok(m && FILTERS[m[1]], `unsupported filter in fixture: ${f}`)
    const args = m[2] ? m[2].split(',').map((a) => evalTerm(a.trim(), env)) : []
    value = FILTERS[m[1]](value, ...args)
  }
  return value
}

// `a.b.c` walks the env; the nav block reads `site.data.nav` and `group.items`.
function lookup(name, env) {
  if (Object.prototype.hasOwnProperty.call(env, name)) return env[name]
  let cur = env
  for (const part of name.split('.')) {
    if (cur === undefined || cur === null) return undefined
    cur = cur[part]
  }
  return cur
}

function evalTerm(term, env) {
  const t = term.trim()
  const cmp = /^(\S+)\s+(contains|==|!=)\s+(.+)$/.exec(t)
  if (cmp) {
    const left = evalTerm(cmp[1], env)
    const right = evalTerm(cmp[3], env)
    if (cmp[2] === 'contains') return String(left).includes(String(right))
    if (cmp[2] === '==') return String(left) === String(right)
    return String(left) !== String(right)
  }
  if (/^'.*'$/.test(t) || /^".*"$/.test(t)) return t.slice(1, -1)
  if (t === 'true') return true
  if (t === 'false') return false
  if (t === 'nil' || t === 'null') return null
  if (/^-?\d+$/.test(t)) return Number(t)
  return lookup(t, env)
}

// Split the block into text and tag tokens, then run it.
function tokenize(src) {
  const out = []
  const re = /\{%-?\s*([\s\S]*?)\s*-?%\}|\{\{-?\s*([\s\S]*?)\s*-?\}\}/g
  let last = 0
  let m
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ text: src.slice(last, m.index) })
    if (m[1] !== undefined) out.push({ tag: m[1].trim() })
    else out.push({ out: m[2].trim() })
    last = re.lastIndex
  }
  if (last < src.length) out.push({ text: src.slice(last) })
  return out
}

// Evaluate a token list. `emit` receives rendered text; `scope` is a mutable
// { active } recorder the caller can read per item.
function run(tokens, env, emit) {
  let i = 0

  // Collect a branch body: tokens until the matching elsif/else/endif/endunless.
  function body(stop) {
    const out = []
    let depth = 0
    while (i < tokens.length) {
      const tk = tokens[i]
      if (tk.tag) {
        const word = tk.tag.split(/\s+/)[0]
        if (word === 'if' || word === 'unless' || word === 'for') depth++
        if (depth === 0 && stop.includes(word)) return out
        if (word === 'endif' || word === 'endunless' || word === 'endfor') depth--
      }
      out.push(tk)
      i++
    }
    return out
  }

  while (i < tokens.length) {
    const tk = tokens[i]
    if (tk.text !== undefined) {
      emit(tk.text)
      i++
      continue
    }
    if (tk.out !== undefined) {
      const v = evalExpr(tk.out, env)
      emit(v === undefined || v === null ? '' : String(v))
      i++
      continue
    }
    const words = tk.tag.split(/\s+/)
    const head = words[0]

    if (head === 'comment') {
      while (i < tokens.length && !/^endcomment/.test(tokens[i].tag || '')) i++
      i++
      continue
    }
    if (head === 'assign') {
      const m = /^assign\s+(\w+)\s*=\s*([\s\S]+)$/.exec(tk.tag)
      assert.ok(m, `unparsed assign: ${tk.tag}`)
      env[m[1]] = evalExpr(m[2], env)
      i++
      continue
    }
    if (head === 'for') {
      const m = /^for\s+(\w+)\s+in\s+([\s\S]+)$/.exec(tk.tag)
      assert.ok(m, `unparsed for: ${tk.tag}`)
      i++
      const inner = body(['endfor'])
      i++ // endfor
      const list = evalExpr(m[2], env) || []
      for (const v of list) {
        const saved = env[m[1]]
        env[m[1]] = v
        run(inner, env, emit)
        env[m[1]] = saved
      }
      continue
    }
    if (head === 'if' || head === 'unless') {
      const branches = []
      let cond = tk.tag.slice(head.length).trim()
      i++
      for (;;) {
        const inner = body(['elsif', 'else', 'endif', 'endunless'])
        branches.push({ cond, inner })
        const stop = tokens[i] && tokens[i].tag
        if (!stop) break
        i++
        if (/^elsif\s/.test(stop)) {
          cond = stop.slice('elsif'.length).trim()
          continue
        }
        if (/^else$/.test(stop)) {
          branches.push({ cond: null, inner: body(['endif', 'endunless']) })
          i++
        }
        break
      }
      for (const b of branches) {
        const ok = b.cond === null ? true : truthy(evalExpr(b.cond, env)) === (head === 'if')
        if (ok) {
          run(b.inner, env, emit)
          break
        }
      }
      continue
    }
    i++
  }
}

// Render one page's sidebar and report the active item titles.
function activeFor(block, groups, pageUrl) {
  let html = ''
  run(tokenize(block), { site: { data: { nav: groups } }, page: { url: pageUrl } }, (s) => {
    html += s
  })
  const active = []
  const re = /<a\b[^>]*class="active"[^>]*>([\s\S]*?)<\/a>/g
  let m
  while ((m = re.exec(html))) active.push(m[1].trim())
  return active
}

// --- the cases ----------------------------------------------------------

const GROUPS = [
  {
    title: 'Getting Started',
    items: [
      { title: 'Overview', url: '/' },
      { title: 'CLI', url: '/shell-cli/' },
    ],
  },
  {
    title: 'Reference',
    items: [
      { title: 'Reference Index', url: '/reference/' },
      { title: 'Attacks', url: '/reference/attacks/' },
      { title: 'Theme', url: '/theme/' },
      { title: 'Upstream', url: 'https://example.test/docs' },
    ],
  },
]

const CASES = [
  ['/', ['Overview']],
  ['/shell-cli/', ['CLI']],
  ['/theme/', ['Theme']],
  ['/reference/', ['Reference Index']],
  ['/reference/attacks/', ['Attacks', 'Reference Index']],
]

test('the shipped sidebar lights the right row and only the right row', () => {
  const block = navBlock(LAYOUT)
  for (const [url, expected] of CASES) {
    const active = activeFor(block, GROUPS, url)
    assert.deepEqual(active.sort(), expected.slice().sort(), `page ${url} active rows`)
  }
})

test('an external item is never active', () => {
  const block = navBlock(LAYOUT)
  assert.ok(!activeFor(block, GROUPS, '/reference/attacks/').includes('Upstream'))
})

test('the harness bites: the unguarded containment form lights Overview everywhere', () => {
  // The pre-fix expression, verbatim from coreforge 1.7.0. If the evaluator
  // cannot see this bug, the three cases above prove nothing.
  const old = navBlock(LAYOUT).replace(
    /(\{%-?\s*assign p_path[\s\S]*?endunless\s*-?%\})/,
    `{%- assign p_path = page.url | remove: 'index.html' | replace: '/', '' -%}{%- endunless -%}`,
  )
  const patched = old.replace(
    /<a href="\{\{ item_href \}\}"[\s\S]*?>/,
    '<a href="{{ item_href }}"{% if external %} target="_blank" rel="noopener"{% else %}{% if p_path != \'\' and p_path contains i_path %} class="active"{% endif %}{% endif %}>',
  )
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-sidebar-'))
  const file = path.join(dir, 'default.html')
  try {
    fs.writeFileSync(file, `${OPEN}${patched}${CLOSE}`)
    const active = activeFor(navBlock(file), GROUPS, '/reference/attacks/')
    assert.ok(active.includes('Overview'), 'the old form must light the root item on a nested page')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
