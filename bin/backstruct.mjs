#!/usr/bin/env node
// backstruct - the rewind schema (SPEC 1). One registry, one annotation form,
// seven gates, six verbs. No dependencies: the whole tool is this file plus
// node:fs. See SPEC.md.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, dirname, relative, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const argv = process.argv.slice(2)
const verb = argv.find((a) => !a.startsWith('-')) || 'check'
const flag = (n, d = null) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d }
const has = (n) => argv.includes(n)
const ROOT = resolve(flag('--root', '.'))
const REGISTRY = resolve(ROOT, flag('--registry', 'back.json'))
const TODAY = flag('--today', new Date().toISOString().slice(0, 10))
const JSON_OUT = has('--json')
const VERSION = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version } catch { return '0.0.0' } })()

const die = (msg, code = 2) => { console.error(`backstruct: ${msg}`); process.exit(code) }

function loadRegistry() {
  if (!existsSync(REGISTRY)) die(`no registry at ${REGISTRY} - SPEC 1 section 2`)
  let raw
  try { raw = readFileSync(REGISTRY, 'utf8') } catch (e) { die(`cannot read ${REGISTRY} (${e.message})`) }
  let reg
  try { reg = JSON.parse(raw) } catch (e) { die(`${REGISTRY} is not valid JSON (${e.message})`) }
  if (reg.spec !== 1) die(`${REGISTRY}: spec ${reg.spec} is not SPEC 1`)
  reg.entries ||= []
  reg.tombstones ||= []
  reg.scan ||= []
  reg.untilScheme ||= 'semver'
  return reg
}

const projectVersion = () => {
  const v = flag('--version')
  if (v) return v
  const p = join(ROOT, 'package.json')
  if (existsSync(p)) { try { return JSON.parse(readFileSync(p, 'utf8')).version || '0.0.0' } catch { /* ignore */ } }
  return '0.0.0'
}
const semver = (v) => String(v ?? '').split('-')[0].split('.').map((n) => Number(n) || 0)
const cmp = (a, b) => { const x = semver(a); const y = semver(b); for (let i = 0; i < 3; i += 1) { if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1 } return 0 }
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ''))

const seg = (s) => (s === '**' ? '\u0000' : s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*'))
const globRe = (glob) => new RegExp(`^${glob.split('/').map(seg).join('/').replace(/\u0000\/?/g, '(?:[^/]+/)*')}$`)

function walk(dir, out = []) {
  let entries
  try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return out }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git') continue
    const full = join(dir, e.name)
    if (e.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}
const relOf = (f) => { const r = relative(ROOT, f).split(sep).join('/'); return r.startsWith('..') ? f : r }

// Every BACKSTRUCT annotation in the tree, with the line it sits on.
function scanAnnotations(reg) {
  const files = walk(ROOT)
  const found = []
  for (const rule of reg.scan) {
    const rx = globRe(rule.glob)
    for (const f of files) {
      const rel = relOf(f)
      if (!rx.test(rel)) continue
      const text = readFileSync(f, 'utf8')
      text.split('\n').forEach((line, i) => {
        for (const m of line.matchAll(/BACKSTRUCT(?:-TOMBSTONE)?:\s*([a-z][a-z0-9-]{2,40})/g)) found.push({ id: m[1], where: `${rel}:${i + 1}` })
      })
    }
  }
  return found
}

function gates(reg) {
  const version = projectVersion()
  const findings = []
  const add = (gate, where, msg) => findings.push({ gate, where, msg })
  const ids = new Set(reg.entries.map((e) => e.id))
  const dead = new Set(reg.tombstones.map((t) => t.id))
  const deadWhat = new Set(reg.tombstones.map((t) => String(t.what ?? '').trim()))
  const annotations = scanAnnotations(reg)

  for (const e of reg.entries) {
    const at = `${relOf(REGISTRY)}:${e.id}`
    // back-dates
    if (!e.until) add('back-dates', at, 'no until - an entry without a death date is not legacy, it is the product')
    else if (reg.untilScheme === 'date' ? !isDate(e.until) : !/^\d+\.\d+\.\d+$/.test(String(e.until))) add('back-dates', at, `until "${e.until}" is not a ${reg.untilScheme}`)
    else if (!e.decision) {
      const passed = reg.untilScheme === 'date' ? String(e.until) <= TODAY : cmp(version, e.until) >= 0
      if (passed) add('back-dates', at, `until ${e.until} passed (at ${reg.untilScheme === 'date' ? TODAY : version}) with no decision`)
    }
    // back-code: both directions
    for (const loc of e.code || []) {
      const rel = loc.split(':')[0]
      const path = join(ROOT, rel)
      if (!existsSync(path)) { add('back-code', at, `code location ${loc} does not exist`); continue }
      // A directory entry owns everything under it, and the registry's scan
      // globs need not cover it (a shell script is not a module) - so look
      // there directly instead of consulting the glob scan.
      if (statSync(path).isDirectory()) {
        const rx = new RegExp(`BACKSTRUCT(?:-TOMBSTONE)?:\\s*${e.id}\\b`)
        const hit = walk(path).some((f) => rx.test(readFileSync(f, 'utf8')))
        if (!hit) add('back-code', at, `no BACKSTRUCT: ${e.id} annotation under ${rel}/`)
        continue
      }
      if (!annotations.some((a) => a.id === e.id && a.where.startsWith(`${rel}:`))) add('back-code', at, `no BACKSTRUCT: ${e.id} annotation in ${loc}`)
    }
    // back-proof
    if (!e.proof) add('back-proof', at, 'no proof - a legacy path nobody can run is a rumour')
    else {
      const p = e.proof.split('#')[0]
      if (!/^[a-z]+:\/\//.test(p) && !existsSync(join(ROOT, p)) && !existsSync(join(ROOT, p, 'index.md'))) add('back-proof', at, `proof ${p} not found`)
    }
    // back-fixture: a declared fixture must have a receipt, and the receipt must match the bytes
    for (const f of e.fixtures || []) {
      const key = `${e.id}:${f.registry}:${f.spec}`
      const rec = fixtureReceipt().fixtures[key]
      if (!rec) { add('back-fixture', at, `no receipt for ${f.registry}:${f.spec} - run \`backstruct fixtures\``); continue }
      const abs = join(ROOT, rec.file)
      if (!existsSync(abs)) { add('back-fixture', at, `fixture ${rec.file} is gone - re-run \`backstruct fixtures\``); continue }
      const digest = createHash('sha256').update(readFileSync(abs)).digest('hex')
      if (digest !== rec.sha256) add('back-fixture', at, `fixture ${rec.file} does not match its receipt (${digest.slice(0, 12)} != ${rec.sha256.slice(0, 12)})`)
    }
    // back-target
    if (e.replace) {
      const rep = String(e.replace).trim()
      if (dead.has(rep.replace(/^.*\//, '')) || deadWhat.has(rep)) add('back-target', at, `replace "${e.replace}" is itself retired`)
    }
    // back-silent-alias
    if (e.kind === 'alias' && e.resolves !== false && !/^-/.test(String(e.what))) add('back-silent-alias', at, `alias of an owned name must not resolve - it must fail and name ${e.replace}`)
    // back-tombstone: a retired id cannot still be an entry
    if (dead.has(e.id)) add('back-tombstone', at, `retired in a tombstone but still an entry`)
  }

  for (const a of annotations) if (!ids.has(a.id) && !dead.has(a.id)) add('back-code', a.where, `BACKSTRUCT: ${a.id} has no entry`)

  for (const t of reg.tombstones) {
    const at = `${relOf(REGISTRY)}:${t.id} (tombstone)`
    if (!t.died) add('back-tombstone', at, 'no died version')
    if (!('replace' in t) || t.replace === null || String(t.replace).trim() === '') add('back-tombstone', at, 'no replace - a tombstone must say what took its place')
    if (t.died && t.until && cmp(t.died, t.until) < 0 && !t.decision) add('back-order', at, `retired at ${t.died} before its until ${t.until}, with no decision`)
  }
  return { findings, version, annotations }
}

function render(findings) {
  if (JSON_OUT) { console.log(JSON.stringify({ ok: findings.length === 0, findings }, null, 2)); return }
  if (!findings.length) { console.log('backstruct check: PASS (every entry has a date, a code claim, and a proof)'); return }
  for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
  console.log(`backstruct check: ${findings.length} finding(s) across ${new Set(findings.map((f) => f.gate)).size} gate(s)`)
}

function plan(reg) {
  const { version } = gates(reg)
  const rows = []
  for (const e of reg.entries) {
    const due = reg.untilScheme === 'date' ? String(e.until) <= TODAY : cmp(version, e.until) >= 0
    const proofPath = e.proof ? e.proof.split('#')[0] : null
    const proofLive = proofPath ? existsSync(join(ROOT, proofPath)) : false
    rows.push({ id: e.id, kind: e.kind, until: e.until, due, proofLive, blocked: !due ? 'not due' : proofLive ? 'proof still runs' : null })
  }
  if (JSON_OUT) { console.log(JSON.stringify(rows, null, 2)); return }
  const ready = rows.filter((r) => r.due && !r.blocked)
  console.log(`backstruct plan: ${ready.length} retirable now, ${rows.length - ready.length} carried`)
  for (const r of rows) console.log(`  ${r.blocked ? 'carried ' : 'RETIRE  '} ${r.id.padEnd(18)} ${r.kind.padEnd(9)} until ${String(r.until).padEnd(9)}${r.blocked ? ` - ${r.blocked}` : ''}`)
}

function trace(reg, q) {
  const hits = [
    ...reg.entries.map((e) => ({ ...e, state: 'live' })),
    ...reg.tombstones.map((t) => ({ ...t, state: 'retired' })),
  ].filter((e) => [e.id, e.what, e.replace, e.why].filter(Boolean).some((v) => String(v).includes(q)))
  if (JSON_OUT) { console.log(JSON.stringify(hits, null, 2)); return }
  if (!hits.length) { console.log(`backstruct trace: nothing knows "${q}" - which is not the same as it never existed, it means nobody wrote it down`); return }
  for (const h of hits) console.log(`${h.state === 'retired' ? 'died' : 'live'} ${h.id}: ${h.what} -> ${h.replace ?? 'nothing'}${h.state === 'retired' ? ` (died ${h.died}, ${h.decision || 'no decision recorded'})` : ` until ${h.until}`}`)
}

function retire(reg, id) {
  const version = flag('--version')
  if (!version) die('retire needs --version <the version that removes it>')
  const i = reg.entries.findIndex((e) => e.id === id)
  if (i < 0) die(`no entry "${id}" - try \`backstruct trace ${id}\``)
  if (!reg.entries[i].replace) die(`${id} has no replace - a tombstone must say what took its place; add one to the entry first`)
  const e = reg.entries[i]
  const proofPath = e.proof ? e.proof.split('#')[0] : null
  if (proofPath && existsSync(join(ROOT, proofPath)) && !has('--force')) die(`proof ${proofPath} still exists - the old path is still exercised; delete the proof first, or --force`)
  reg.tombstones.push({ id: e.id, kind: e.kind, what: e.what, replace: e.replace ?? null, died: version, decision: flag('--decision', null), retiredBy: flag('--by', e.owner ?? null), proof: e.proof ?? null, why: flag('--why', e.why ?? null) })
  reg.entries.splice(i, 1)
  writeFileSync(REGISTRY, `${JSON.stringify(reg, null, 2)}\n`)
  console.log(`backstruct retire: ${id} died at ${version}; tombstone written`)
  console.log(`  next: leave BACKSTRUCT-TOMBSTONE: ${id} -> ${e.replace ?? 'nothing'}, died ${version} where the code was, and a stub at the old URL`)
}

function page(reg) {
  const dir = join(ROOT, 'back')
  mkdirSync(dir, { recursive: true })
  const live = reg.entries.map((e) => `| \`${e.id}\` | ${e.kind} | ${e.what} | ${e.replace ?? '-'} | ${e.until} |`).join('\n')
  const dead = reg.tombstones.map((t) => `| \`${t.id}\` | ${t.kind} | ${t.what} | ${t.replace ?? '-'} | ${t.died} |`).join('\n')
  const body = `# /back - what ${reg.project} still carries, and what it has retired

Generated by \`backstruct page\`. Do not edit: the registry is \`back.json\`, this page is its human face.

## Carried (dies on the date)

| id | kind | what | replace | until |
| --- | --- | --- | --- | --- |
${live || '| - | - | - | - | - |'}

## Tombstones (already dead - an old name still answers here)

| id | kind | what | replace | died |
| --- | --- | --- | --- | --- |
${dead || '| - | - | - | - | - |'}

${reg.tombstones.length ? 'A tombstone is append-only: it is never edited, only superseded. If you are reading this because something you used has gone, the row above names what took its place and the version it left in.' : 'Nothing has been retired yet.'}
`
  writeFileSync(join(dir, 'index.md'), body)
  console.log(`backstruct page: wrote ${relOf(join(dir, 'index.md'))} (${reg.entries.length} carried, ${reg.tombstones.length} tombstones)`)
  const mdOut = flag('--md')
  if (mdOut) {
    const front = `---\npermalink: back/\nlayout: default\ntitle: /back - carried and retired\ndescription: What ${reg.project} still carries for compatibility, and what it has retired. Generated from back.json by backstruct page - do not edit.\nnav_order: 3\n---\n\n`
    mkdirSync(dirname(resolve(mdOut)), { recursive: true })
    writeFileSync(resolve(mdOut), front + body.replace(/^# .*\n+/, ''))
    console.log(`backstruct page: wrote ${mdOut} (docs page, frontmatter + tables)`)
  }
  const htmlOut = flag('--html')
  if (!htmlOut) return
  const tr = (cells) => `<tr>${cells.map((c) => `<td>${String(c ?? '-')}</td>`).join('')}</tr>`
  const liveRows = reg.entries.map((e) => tr([`<code>${e.id}</code>`, e.kind, e.what, e.replace ?? '-', e.until])).join('\n')
  const deadRows = reg.tombstones.map((t) => tr([`<code>${t.id}</code>`, t.kind, t.what, t.replace ?? '-', `<strong>${t.died}</strong>`])).join('\n')
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>/back - ${reg.project}</title>
<style>
:root{--paper:#fbfaf7;--surface:#fff;--ink:#1b1a17;--ink-soft:#5b5850;--line:#e3ded2;--accent:#8a5a2b;--moss:#3f6b4a}
@media (prefers-color-scheme:dark){:root{--paper:#14130f;--surface:#1c1a15;--ink:#efeae0;--ink-soft:#a9a396;--line:#332f26;--accent:#d8a05c;--moss:#8fbf9c}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:56rem;margin:0 auto;padding:4rem 1.5rem 6rem}
pre{background:var(--surface);border:1px solid var(--line);border-radius:.5rem;padding:1rem 1.25rem;overflow-x:auto;font-size:.86rem;line-height:1.7}
pre code{font-size:1em}
h1{font-size:2rem;line-height:1.15;margin:0 0 .5rem;letter-spacing:-.02em}
p.lede{color:var(--ink-soft);margin:0 0 3rem;max-width:42rem}
h2{font-size:.8rem;text-transform:uppercase;letter-spacing:.12em;color:var(--accent);margin:3rem 0 .75rem}
table{width:100%;border-collapse:collapse;font-size:.94rem;background:var(--surface);border:1px solid var(--line);border-radius:.5rem;overflow:hidden}
th,td{text-align:left;padding:.6rem .75rem;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:.72rem;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-soft);font-weight:600}
tr:last-child td{border-bottom:0}code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.86em}
.note{margin-top:2.5rem;padding:1rem 1.25rem;border-left:3px solid var(--moss);background:var(--surface);color:var(--ink-soft);font-size:.92rem}
footer{margin-top:4rem;color:var(--ink-soft);font-size:.82rem}
a{color:var(--accent)}
</style></head><body><main>
<h1>/back</h1>
<p class="lede">What <strong>${reg.project}</strong> still carries for compatibility's sake, and what it has retired. Generated by <code>backstruct page</code> from <code>back.json</code> - never hand-edited.</p>
<pre><code>npm i -D backstruct          # or: node bin/backstruct.mjs
backstruct check             # seven gates: dates, code, proofs, targets, aliases, order, tombstones
backstruct plan              # what is retirable now, and what blocks each
backstruct page --html out/index.html</code></pre>
<h2>Carried (dies on the date)</h2>
<table><thead><tr><th>id</th><th>kind</th><th>what</th><th>replace</th><th>until</th></tr></thead><tbody>
${liveRows || '<tr><td colspan="5">nothing carried</td></tr>'}
</tbody></table>
<h2>Tombstones (already dead - an old name still answers here)</h2>
<table><thead><tr><th>id</th><th>kind</th><th>what</th><th>replace</th><th>died</th></tr></thead><tbody>
${deadRows || '<tr><td colspan="5">nothing retired yet</td></tr>'}
</tbody></table>
<div class="note">A tombstone is append-only: never edited, only superseded. If something you used has gone, its row names what took its place and the version it left in. Spec: <a href="https://github.com/dhaupin/backstruct/blob/main/SPEC.md">SPEC 1</a>.</div>
<footer>backstruct ${VERSION} - SPEC ${reg.spec} - the rewind schema</footer>
</main></body></html>
`
  writeFileSync(resolve(htmlOut), html)
  console.log(`backstruct page: wrote ${htmlOut}`)
}

const FIXTURE_DIR = () => resolve(ROOT, flag('--dir', '.backstruct/fixtures'))
function fixtureReceipt() {
  const p = join(FIXTURE_DIR(), 'receipt.json')
  try { return JSON.parse(readFileSync(p, 'utf8')) } catch { return { fixtures: {} } }
}

// A fixture is the old version itself, materialized and digested. The receipt is
// what makes it checkable offline: the artifact plus the digest it had when it
// arrived. An unreachable past is a finding, not a skip.
function fixtures(reg) {
  const dir = FIXTURE_DIR()
  mkdirSync(dir, { recursive: true })
  const receipt = fixtureReceipt()
  const findings = []
  for (const e of reg.entries) {
    for (const f of e.fixtures || []) {
      const id = `${e.id}--${f.registry}`
      const target = join(dir, id)
      mkdirSync(target, { recursive: true })
      const args = f.registry === 'npm' ? ['pack', f.spec, '--pack-destination', target, '--silent']
        : f.registry === 'pypi' ? ['download', f.spec, '-d', target, '--no-deps', '-q']
        : null
      if (!args) { findings.push({ gate: 'back-fixture', where: e.id, msg: `registry ${f.registry} is not supported yet (npm, pypi)` }); continue }
      const bin = f.registry === 'npm' ? 'npm' : 'pip'
      const r = spawnSync(bin, args, { cwd: ROOT, encoding: 'utf8' })
      if (r.status !== 0) { findings.push({ gate: 'back-fixture', where: e.id, msg: `cannot materialize ${f.registry}:${f.spec} - ${(r.stderr || r.stdout || r.error || 'no output').toString().trim().split('\n').filter(Boolean).pop()}` }); continue }
      const file = readdirSync(target).filter((x) => /\.(tgz|whl|tar\.gz)$/.test(x)).pop()
      if (!file) { findings.push({ gate: 'back-fixture', where: e.id, msg: `${bin} produced nothing for ${f.spec}` }); continue }
      const digest = createHash('sha256').update(readFileSync(join(target, file))).digest('hex')
      receipt.fixtures[`${e.id}:${f.registry}:${f.spec}`] = { file: relative(ROOT, join(target, file)), sha256: digest, resolvedAt: TODAY }
      if (!JSON_OUT) console.log(`fixtures: ${e.id} <- ${f.registry}:${f.spec} (${file}, ${digest.slice(0, 12)})`)
    }
  }
  writeFileSync(join(dir, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`)
  if (JSON_OUT) { console.log(JSON.stringify({ ok: findings.length === 0, findings }, null, 2)); return findings }
  for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
  console.log(`backstruct fixtures: ${Object.keys(receipt.fixtures).length} materialized, ${findings.length} finding(s)`)
  return findings
}

// A release is a claim (the version) with a receipt (the notes and the post).
// Same shape as a stamp receipt: the claim and the receipt cannot disagree.
function release() {
  const pkgRel = flag('--pkg', 'package.json')
  const clRel = flag('--changelog', 'CHANGELOG.md')
  const discRel = flag('--discussions', 'docs/discussions')
  const findings = []
  const add = (gate, where, msg) => findings.push({ gate, where, msg })
  let version = null
  try { version = JSON.parse(readFileSync(join(ROOT, pkgRel), 'utf8')).version } catch { add('release-pkg', pkgRel, 'no package.json version to check against') }
  let cl = ''
  try { cl = readFileSync(join(ROOT, clRel), 'utf8') } catch { add('release-changelog', clRel, 'no changelog - a published version with no notes is a version nobody can trust or find') }
  if (cl) {
    const top = cl.match(/^##\s*\[?(\d+\.\d+\.\d+)\]?\s*-\s*(\d{4}-\d{2}-\d{2})/m)
    if (!top) add('release-changelog', clRel, 'no dated version heading (## [x.y.z] - YYYY-MM-DD)')
    else if (version && top[1] !== version) add('release-changelog', clRel, `top heading is ${top[1]}, the package is ${version}`)
    const un = cl.match(/^##\s*\[?Unreleased\]?\s*$/m)
    if (un) {
      const rest = cl.slice(un.index + un[0].length)
      const next = rest.search(/^##\s/m)
      const body = (next < 0 ? rest : rest.slice(0, next)).replace(/^###.*$/gm, '').replace(/\s+/g, '')
      if (body.length > 0 && /^##\s*\[?\d/m.test(cl.slice(un.index))) add('release-unreleased', clRel, 'Unreleased still carries entries while a dated version exists - move them or drop them')
    }
  }
  if (version) {
    const want = version.replace(/\./g, '-')
    let hit = false
    try { hit = readdirSync(resolve(ROOT, discRel)).some((f) => f.includes(`v${version}`) || f.includes(`v${want}`)) } catch { /* no dir */ }
    if (!hit) add('release-post', discRel, `no post for v${version} - every version gets an announcement`)
  }
  if (JSON_OUT) { console.log(JSON.stringify({ ok: findings.length === 0, findings }, null, 2)); return findings }
  if (!findings.length) { console.log(`backstruct release: ${version} has a dated changelog entry and an announcement`); return findings }
  for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
  console.log(`backstruct release: ${findings.length} finding(s)`)
  return findings
}

function drift(reg) {
  const statePath = flag('--state')
  if (!statePath) die('drift needs --state <state-doc.md>')
  const doc = readFileSync(resolve(ROOT, statePath), 'utf8')
  const maxBehind = Number(flag('--max-behind', '25'))
  const findings = []
  const add = (gate, msg) => findings.push({ gate, where: statePath, msg })
  const commit = (doc.match(/^\s*(?:stone\s+)?commit:?\s*`?([0-9a-f]{7,40})`?/mi) || [])[1]
  const version = (doc.match(/^\s*version:?\s*`?v?(\d+\.\d+\.\d+)`?/mi) || [])[1]
  if (!commit) add('drift-provenance', 'the state doc names no commit - a stone that cannot be compared cannot be trusted')
  if (!version) add('drift-provenance', 'the state doc names no version')
  if (commit) {
    const r = spawnSync('git', ['-C', ROOT, 'rev-list', '--count', `${commit}..HEAD`], { encoding: 'utf8' })
    if (r.status !== 0) add('drift-commit', `unknown revision ${commit} - it is not in this tree's history`)
    else {
      const behind = Number(r.stdout.trim())
      if (behind > maxBehind) add('drift-commit', `${behind} commit(s) behind HEAD (max ${maxBehind}) - refresh the stone`)
    }
  }
  if (version) {
    const at = projectVersion()
    if (at !== version) add('drift-version', `state doc says ${version}, the tree is at ${at}`)
  }
  if (JSON_OUT) { console.log(JSON.stringify({ ok: findings.length === 0, findings }, null, 2)); return findings }
  if (!findings.length) { console.log(`backstruct drift: ${statePath} agrees with ${ROOT} (commit ${commit}, version ${version})`); return findings }
  for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
  console.log(`backstruct drift: ${findings.length} finding(s)`)
  return findings
}

// drift is about a state doc, not a registry: a repo with no back.json can
// still have a stone that has drifted. Load the registry only where it is used.
switch (verb) {
  case 'check': { const { findings } = gates(loadRegistry()); render(findings); process.exit(findings.length ? 1 : 0) }
  case 'plan': plan(loadRegistry()); break
  case 'trace': { const q = argv[argv.indexOf('trace') + 1]; if (!q) die('trace needs a name'); trace(loadRegistry(), q); break }
  case 'retire': { const id = argv[argv.indexOf('retire') + 1]; if (!id) die('retire needs an id'); retire(loadRegistry(), id); break }
  case 'page': page(loadRegistry()); break
  case 'drift': { const f = drift(null); process.exit(f.length ? 1 : 0) }
  case 'fixtures': { const f = fixtures(loadRegistry()); process.exit(f.length ? 1 : 0) }
  case 'release': { const f = release(); process.exit(f.length ? 1 : 0) }
  default: die(`unknown verb "${verb}" - check, plan, trace, retire, page`)
}
