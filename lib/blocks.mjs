/**
 * blocks.mjs - render the shell one named block at a time.
 *
 * `create` stamps the whole tree; a factory that already owns a repo shape
 * needs the shell's pieces without the shell's landing or its pages. A block
 * is a named, stable subset of the templates, rendered either as the raw
 * tokenized source (for a factory that fills its own identity) or with a
 * tree's identity applied.
 *
 *   node lib/blocks.mjs --profile docs-shell --out /tmp/shell
 *   node lib/blocks.mjs --profile ci --root ./my-site --out /tmp/shell
 *   node lib/blocks.mjs --profile publish --root ./my-site --json
 *
 * The names and paths are the contract. A block never writes outside --out,
 * and --check refuses a directory that is not the render it would write.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadSiteConfig } from './root.mjs'
import { siteFromAnswers, siteFromConfig, fill, isBinary, hashFor, walkTemplate, templateSource } from './scaffold.mjs'
import { validateAnswers, validateIdentity, validateMount, validateRenderable } from './identity.mjs'
import * as publish from './publish/render.cjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = resolve(HERE, '..')
const pkg = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8'))

const DOCS_SHELL = [
  'docs/Gemfile',
  'docs/_freestruct/',
  'docs/_includes/',
  'docs/_layouts/',
  'docs/assets/',
  'docs/icon.svg',
]

export const BLOCKS = {
  site: {
    summary: 'the whole site template (both halves, tokenized)',
    source: 'site',
  },
  docs: {
    summary: 'every docs page and docs asset',
    source: 'site',
    prefixes: ['docs/'],
  },
  'docs-shell': {
    summary: 'the docs rig (layout, includes, freestruct hook, assets, Gemfile, icon)',
    source: 'site',
    prefixes: DOCS_SHELL,
  },
  web: {
    summary: 'the web half',
    source: 'site',
    prefixes: ['web/'],
  },
  ci: {
    summary: 'the CI lanes (site docs/staging + adopter test/publish)',
    source: 'both',
    prefixes: ['.github/workflows/'],
  },
  adopter: {
    summary: 'the adopter half (root docs, package, labs, CI)',
    source: 'adopter',
  },
  publish: {
    summary: 'the publish lane rendered from a tree release declaration',
    generated: 'publish',
  },
  all: {
    summary: 'every template file the shell would stamp',
    source: 'both',
  },
}

const matches = (rel, prefixes) => !prefixes || prefixes.some((p) => rel === p || rel.startsWith(p))
const dotted = (rel) => rel.replace(/(^|\/)(gitignore|gitattributes)\.txt$/, (m, dir, name) => `${dir}.${name}`)

function templateRoot() {
  return join(PKG_ROOT, 'templates')
}

function collect(profile) {
  const spec = BLOCKS[profile]
  if (!spec) throw new Error(`unknown block profile "${profile}" (known: ${Object.keys(BLOCKS).join(', ')})`)
  if (spec.generated) return new Map()
  const dirs = spec.source === 'both' ? ['site', 'adopter'] : [spec.source]
  const out = new Map()
  for (const dir of dirs) {
    const root = join(templateRoot(), dir)
    for (const packedRel of walkTemplate(root, '')) {
      const rel = dotted(packedRel)
      if (!matches(rel, spec.prefixes)) continue
      // The adopter wins on a collision, which is the profile chain's own rule.
      out.set(rel, templateSource(rel, root, root))
    }
  }
  return out
}

function readJson(file, label) {
  let raw
  try {
    raw = readFileSync(file, 'utf8')
  } catch (e) {
    throw new Error(`${label} cannot be read (${e.message})`)
  }
  try {
    return JSON.parse(raw)
  } catch (e) {
    throw new Error(`${label} is not valid JSON (${e.message})`)
  }
}

async function identityFor({ root, answers }) {
  if (answers) {
    const a = readJson(answers, `answers file ${answers}`)
    if (!a.name || !a.url || !a.repo) throw new Error('the answers file needs name, url and repo')
    if (/^[\w.-]+\/[\w.-]+$/.test(String(a.repo))) a.repo = `https://github.com/${a.repo}`
    const site = siteFromAnswers(a, pkg.version)
    const errors = [
      ...validateMount({ url: site.url, docs: { host: site.docsHost, url: site.docsUrl, baseurl: site.docsBaseurl } }),
      ...validateAnswers(site),
    ]
    if (errors.length) throw new Error(`the answers are not a valid identity - ${errors.join('; ')}`)
    return site
  }
  if (!root) return null
  const cfg = await loadSiteConfig(root)
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
    throw new Error(`${join(root, 'site.config.js')} must export an identity object`)
  }
  const errors = [...validateIdentity(cfg), ...validateRenderable(cfg)]
  if (errors.length) throw new Error(`the site identity is not valid - ${errors.join('; ')}`)
  const pkgFile = join(root, 'package.json')
  const pkgJson = existsSync(pkgFile) ? readJson(pkgFile, `package.json at ${root}`) : null
  const siteVersion = pkgJson && typeof pkgJson.version === 'string' && pkgJson.version ? pkgJson.version : '0.1.0'
  return siteFromConfig(cfg, pkg.version, siteVersion)
}

function generatedPublish(root) {
  if (!root) throw new Error('profile "publish" needs --root: the lane is rendered from the tree release declaration')
  const lane = publish.laneFor(root)
  if (lane === null) throw new Error(`${root} declares no release publishers - nothing to render for profile "publish"`)
  return lane
}

export async function resolveBlock(profile, { root = null, answers = null, fillIdentity = true } = {}) {
  const spec = BLOCKS[profile]
  if (!spec) throw new Error(`unknown block profile "${profile}" (known: ${Object.keys(BLOCKS).join(', ')})`)
  const site = fillIdentity && !spec.generated ? await identityFor({ root, answers }) : null
  const files = new Map()
  if (spec.generated === 'publish') {
    files.set('.github/workflows/publish.yml', Buffer.from(generatedPublish(root), 'utf8'))
    return { profile, site, files }
  }
  const sources = collect(profile)
  for (const [rel, src] of sources) {
    // A generated lane belongs to the renderer, not to the adopter's static
    // template. In filled mode it is regenerated from the target declaration;
    // a tree that declared no publishers simply has no lane.
    if (rel === '.github/workflows/publish.yml' && site) {
      const lane = root ? publish.laneFor(root) : null
      if (lane === null) continue
      files.set(rel, Buffer.from(lane, 'utf8'))
      continue
    }
    const raw = readFileSync(src)
    if (isBinary(rel) || !site) files.set(rel, raw)
    else files.set(rel, Buffer.from(fill(raw.toString('utf8'), site, rel), 'utf8'))
  }
  if (site) {
    for (const [rel, buf] of files) {
      if (isBinary(rel)) continue
      const m = buf.toString('utf8').match(/__[A-Z][A-Z0-9_]*__/)
      if (m) throw new Error(`${rel} still carries ${m[0]} after the identity fill`)
    }
  }
  return { profile, site, files }
}

function assertOutDir(out) {
  if (existsSync(out) && !statSync(out).isDirectory()) {
    throw new Error(`--out ${out} exists and is not a directory`)
  }
}

function writeBlock(files, out) {
  if (!out) return
  assertOutDir(out)
  mkdirSync(out, { recursive: true })
  for (const [rel, buf] of files) {
    const dest = join(out, rel)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, buf)
  }
}

function checkBlock(files, out) {
  if (!out) throw new Error('--check needs --out: point it at the directory a previous render wrote')
  assertOutDir(out)
  let bad = 0
  const want = new Set(files.keys())
  for (const [rel, buf] of files) {
    const dest = join(out, rel)
    if (!existsSync(dest)) {
      console.error(`blocks: ${rel} is missing from ${out}`)
      bad++
    } else if (!readFileSync(dest).equals(buf)) {
      console.error(`blocks: ${rel} has drifted from the render`)
      bad++
    }
  }
  if (existsSync(out)) {
    const have = []
    walk(out, '', have)
    for (const rel of have) {
      if (!want.has(rel)) {
        console.error(`blocks: ${rel} is stale (not in the render)`)
        bad++
      }
    }
  }
  if (bad) throw new Error(`${bad} block file(s) differ from the render`)
}

function walk(dir, rel, acc) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) walk(join(dir, e.name), r, acc)
    else acc.push(r)
  }
}

function parse(argv) {
  const out = { profile: null, root: null, answers: null, out: null, json: false, check: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--json') out.json = true
    else if (a === '--check') out.check = true
    else if (a === '--profile' || a === '--root' || a === '--answers' || a === '--out' || a === '--dir') {
      const v = argv[++i]
      if (!v || v.startsWith('--')) throw new Error(`${a} needs a value`)
      if (a === '--dir') out.root = v
      else out[a.slice(2)] = v
    } else if (!a.startsWith('--')) {
      if (out.root) throw new Error(`two trees: ${out.root} and ${a}`)
      out.root = a
    } else {
      throw new Error(`unknown flag ${a}`)
    }
  }
  if (!out.profile) throw new Error('--profile is required')
  return out
}

async function main() {
  const opts = parse(process.argv.slice(2))
  const root = opts.root ? resolve(opts.root) : null
  const answers = opts.answers ? resolve(opts.answers) : null
  const out = opts.out ? resolve(opts.out) : null
  const result = await resolveBlock(opts.profile, { root, answers })
  if (opts.check) checkBlock(result.files, out)
  else writeBlock(result.files, out)
  const manifest = {
    profile: result.profile,
    root,
    filled: Boolean(result.site),
    files: [...result.files].map(([rel, buf]) => ({ path: rel, sha256: hashFor(rel, buf), bytes: buf.length })),
  }
  if (opts.json) console.log(JSON.stringify(manifest, null, 2))
  else {
    for (const f of manifest.files) console.log(f.path)
    console.log(`blocks: ${manifest.files.length} file(s), profile ${manifest.profile}${manifest.filled ? ', identity filled' : ', tokenized'}`)
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().then(() => process.exit(0), (e) => {
    console.error(`blocks: FAIL (${e.message})`)
    process.exit(2)
  })
}
