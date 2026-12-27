'use strict'

// lib/root.cjs - resolve the SITE root, not the tool's own directory.
//
// The tool lives in the package (lib/); the tree it checks is the adopter's
// site. Resolving the root by walking up to the nearest `site.config.js` keeps
// both shapes working under one rule: the dogfood (config at the repo root,
// gates at lib/gates/) and an installed adopter (config above
// node_modules/coreforge). `--root <dir>` overrides for tests and for callers
// that check a tree other than their own.

const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const underNodeModules = (dir) => dir.split(/[\\/]/).includes('node_modules')

// The tool's own directory names: strip them to reach a tree root when no
// site.config.js is found (the gate may run in a fixture that has no config).
const TOOL_DIRS = new Set(['gates', 'scripts', 'lib', 'bin'])

function resolveRoot(from = __dirname) {
  const i = process.argv.indexOf('--root')
  if (i !== -1) {
    const value = process.argv[i + 1]
    if (!value || value.startsWith('--')) {
      console.error('--root needs a value (got nothing)')
      process.exit(2)
    }
    return path.resolve(value)
  }
  for (let dir = path.resolve(from); ; ) {
    if (!underNodeModules(dir) && fs.existsSync(path.join(dir, 'site.config.js'))) return dir
    const up = path.dirname(dir)
    if (up === dir) break
    dir = up
  }
  let dir = path.resolve(from)
  while (TOOL_DIRS.has(path.basename(dir))) dir = path.dirname(dir)
  return dir
}

const ESM_IN_CJS = /Unexpected token 'export'|Cannot use import statement outside a module/
const CJS_IN_ESM = /module is not defined|require is not defined/

// An uncaught throw prints `stack`; these are one-line refusals, not bugs.
const refusal = (message) =>
  Object.assign(new Error(message), { stack: message, code: (String(message).match(/^(coreforge_\w+)/) || [])[1] })

/** @param {string} rootOrFile a site root, or the config file itself */
async function loadSiteConfig(rootOrFile) {
  const file = /\.(?:js|mjs|cjs)$/.test(rootOrFile) ? rootOrFile : path.join(rootOrFile, 'site.config.js')
  let mod
  try {
    mod = await import(pathToFileURL(file).href)
  } catch (e) {
    // A root that is not a site reached the importer, which reported
    // `Cannot find module .../site.config.js imported from lib/root.cjs` - a
    // Node internal that names the tool, not the tree. Name the tree instead.
    if ((e && (e.code === 'ERR_MODULE_NOT_FOUND' || e.code === 'ENOENT')) && !fs.existsSync(file)) {
      throw refusal(
        `coreforge_no_site_config: no site.config.js at ${file} - this is not a stamped site ` +
          '(run `coreforge create`, or point --root at the directory that holds one)',
      )
    }
    const message = String((e && e.message) || '')
    if (ESM_IN_CJS.test(message)) {
      throw refusal(
        `coreforge_config_esm_in_cjs_tree: ${file} exports with \`export default\`, but the nearest package.json says "type": "commonjs". ` +
          'Write `module.exports =` instead, or set "type": "module" - a tree whose own tool half is CJS keeps commonjs and uses module.exports.',
      )
    }
    if (CJS_IN_ESM.test(message)) {
      throw refusal(
        `coreforge_config_cjs_in_esm_tree: ${file} exports with \`module.exports\`, but the nearest package.json is a module. ` +
          'Write `export default` instead, or set "type": "commonjs".',
      )
    }
    // A syntax error in the identity is the tree's own bug, and the raw
    // `Unexpected token '}'` it throws names neither the file nor the fix -
    // `sync`, `update` and every gate that imports the config reported it as a
    // bare Node stack (or as a one-line gate failure with no path).
    if (e && e.name === 'SyntaxError') {
      // The loader's stack names no line (only Node's uncaught handler prints
      // the caret), so the file is the honest locator here.
      throw refusal(
        `coreforge_bad_site_config: ${file} does not parse (${message.split('\n')[0]}) - ` +
          'fix the syntax in that file, or restore it from git',
      )
    }
    // Anything else is the config throwing while it loads (a typo'd variable, a
    // helper that throws). The raw throw is a Node stack whose tail is loader
    // internals and whose head is the site's own line - keep the line, drop the
    // internals, and make it a refusal every caller can catch by code.
    const frame = String((e && e.stack) || '').split('\n').find((l) => l.includes(file))
    throw refusal(
      `coreforge_site_config_threw: ${file} threw while loading (${message || e})` +
        (frame ? ` - ${frame.trim()}` : '') +
        ' - fix that file, or restore it from git',
    )
  }
  // A commonjs file arrives as `{ default: module.exports }`; a module file's
  // default is the identity object. The unwrap reads both.
  // `?? mod` treated an explicit `export default null` as "no default" and
  // handed the namespace object to every validator. The presence of the key,
  // not its truthiness, is what distinguishes a module default from a CJS
  // export.
  return Object.prototype.hasOwnProperty.call(mod, 'default') ? mod.default : mod
}

/**
 * `docs.enabled: false` says the tree ships its own docs rig - its own Jekyll,
 * its own gates - and the shell's docs half has nothing to grade here. The
 * presence of `docs/` is not the answer: a tree that keeps its own rig in that
 * directory was read as "docs half present", so every docs gate graded a rig
 * it did not write and the only escape was moving the directory aside. The
 * flag is the configuration; the directory is where the adopter's rig lives.
 */
async function docsDisabled(root) {
  const file = path.join(root, 'site.config.js')
  if (!fs.existsSync(file)) return false
  const site = await loadSiteConfig(file)
  return Boolean(site && site.docs && site.docs.enabled === false)
}

module.exports = { resolveRoot, loadSiteConfig, docsDisabled }
