#!/usr/bin/env node
/**
 * check-presets - every preset pack in the tree names a recipe the frame can
 * read, and its manifest agrees about which file that recipe lives in.
 *
 * The failure this prevents: a pack whose `preset.mjs` throws, or names a
 * switch the frame does not carry, is only discovered by the `create` that
 * tries to use it - after the caller has typed every answer. The frame
 * validates here, once, for every pack in the tree.
 *
 * Exit 1 on any pack that does not load or does not normalize. A tree with no
 * preset packs (a fresh stamp) passes.
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { resolveRoot } = require('../root.cjs');
const { SKIP_DIRS } = require('../skip-dirs.cjs');

const ROOT = resolveRoot();
const problems = [];
let packs = 0;

function collect(dir, rel, acc) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (SKIP_DIRS.has(e.name)) continue;
    const relDir = path.join(rel, e.name);
    const abs = path.join(dir, e.name);
    if (fs.existsSync(path.join(abs, 'preset.mjs'))) acc.push({ rel: relDir, abs });
    collect(abs, relDir, acc);
  }
  return acc;
}

(async () => {
  const found = [];
  for (const visibility of ['public', 'local']) {
    const base = path.join(ROOT, 'packs', visibility);
    if (fs.existsSync(base)) collect(base, path.join('packs', visibility), found);
  }
  packs = found.length;
  // The frame ships with the gate; a vendored tree may keep the gate without
  // lib/, so the package subpath is the fallback.
  const localFrame = path.join(__dirname, '..', 'presets.mjs');
  const { normalizePreset } = fs.existsSync(localFrame)
    ? await import(pathToFileURL(localFrame).href)
    : await import('coreforge/presets');
  for (const pack of found) {
    const manifestPath = path.join(pack.abs, 'pack.json');
    if (fs.existsSync(manifestPath)) {
      let manifest = null;
      try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch (e) {
        problems.push(`${manifestPath}:1: pack.json is not valid JSON (${e.message})`);
      }
      if (manifest && manifest.entry && manifest.entry !== 'preset.mjs') {
        problems.push(`${manifestPath}:1: "entry" is ${JSON.stringify(manifest.entry)} but the recipe is preset.mjs - a preset pack's entry IS its recipe`);
      }
    }
    let mod;
    try {
      mod = await import(pathToFileURL(path.join(pack.abs, 'preset.mjs')).href);
    } catch (e) {
      problems.push(`${path.join(pack.rel, 'preset.mjs')}:1: the pack did not load (${e.message})`);
      continue;
    }
    try {
      normalizePreset(mod.default, `pack "${path.basename(pack.abs)}"`);
    } catch (e) {
      problems.push(`${path.join(pack.rel, 'preset.mjs')}:1: ${e.message}`);
    }
  }
  if (problems.length) {
    console.error(`PRESETS: FAIL (${problems.length} problem${problems.length === 1 ? '' : 's'} in ${packs} pack${packs === 1 ? '' : 's'})`);
    for (const p of problems) console.error(' ' + p);
    process.exit(1);
  }
  console.log(`PRESETS: PASS (${packs} preset pack${packs === 1 ? '' : 's'})`);
})();
