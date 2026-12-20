#!/usr/bin/env node
/**
 * Docs link checker (ported from vant's scripts/check-docs-links.js,
 * adapted to crashtest's baseurl).
 *
 * Validates every markdown link in docs/:
 * - <baseurl>/<permalink> links must match a real frontmatter permalink
 *   (this is the gate that would have caught the /crashtest/crashtest
 *   doubled-prefix class and packs.md's dead module-plan link)
 * - other absolute links must match a permalink or resolve under docs/
 * - page-relative links are refused by name: they resolve against the SERVED
 *   page URL, so on a no-trailing-slash permalink page '../x'/'./x' lands one
 *   level off and 404s (internal links are root-absolute <baseurl>/...)
 * Skips code fences, inline code, external URLs, and pure anchors.
 * Exit 1 on any broken link.
 */
const fs = require('fs');
const path = require('path');
const { resolveRoot } = require('../root.cjs');
const ROOT = resolveRoot();
const DOCS = path.join(ROOT, 'docs');
// The docs baseurl is NOT tool data: read it from the generated docs/_config.yml
// (the one surface that already derives it from site.config.js), so the gate
// carries no adopter's brand. Falls back to '/' when the config is absent.
const SITE_PREFIX = (() => {
  let raw = '';
  try {
    const m = fs.readFileSync(path.join(DOCS, '_config.yml'), 'utf8').match(/^baseurl:\s*(\S+)/m);
    // The value is a YAML scalar, and sync quotes it: `""` for a root mount,
    // `"/sub"` for a deploy path. Reading the raw token made the prefix the two
    // characters `""` - truthy, so every root-absolute link on a stamped site
    // was refused with "use \"\"/why/", and a quoted `/sub` never matched a
    // real link, which silently disabled the missing-prefix check the whole
    // leg exists for. Strip the quotes; `/` and '' both mean "no prefix".
    raw = m ? m[1].replace(/^["']|["']$/g, '') : '';
  } catch {}
  return raw === '/' ? '' : raw;
})();
// normalize: leading slash, no trailing slash ('' -> '/')
const norm = (s) => {
  s = '/' + String(s).replace(/^\/+|\/+$/g, '');
  return s === '/' ? '/' : s;
};
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = d + '/' + f.name;
    if (f.isDirectory() && f.name !== '_data' && f.name !== '_layouts' && f.name !== '_freestruct') walk(p);
    else if (f.name.endsWith('.md')) files.push(p);
  }
})(DOCS);
const perm = new Set();
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  const m = t.match(/^permalink: (\S+)/m);
  if (m) perm.add(norm(m[1]));
}
let broken = 0;
for (const f of files) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const parts = line.split('`');
    for (let s = 0; s < parts.length; s += 2) { // outside inline code only
      for (const m of parts[s].matchAll(/\]\(([^)]*)\)/g)) {
        // A link written through Jekyll's resolver renders correctly under ANY
        // baseurl: `{{ '/x/' | relative_url }}` is `/x/` at a root mount and
        // `<baseurl>/x/` at a path mount. It is the form the shell ships, so the
        // gate reads the path inside it and checks the permalink - not the
        // rendered URL, which it cannot know (issue #309). It used to fall
        // through the URL regex entirely, which meant Liquid links were never
        // checked at all.
        const liquid = m[1].trim().match(/^\{\{\s*'(\/[^']*)'\s*\|\s*relative_url\s*\}\}$/);
        if (liquid) {
          const key = norm(liquid[1]);
          if (!perm.has(key) && !fs.existsSync(path.join(DOCS, liquid[1]))) {
            console.log('BROKEN (bad permalink) in', f.replace(DOCS + '/', ''), '->', m[0]);
            broken++;
          }
          continue;
        }
        // A markdown title follows the URL after whitespace; the URL is the
        // first token.
        let u = m[1].trim().split(/\s+/)[0];
        if (/^(https?:|mailto:)/.test(u)) continue;
        const anchor = u.includes('#') ? u.slice(u.indexOf('#')) : '';
        u = anchor ? u.slice(0, u.length - anchor.length) : u;
        if (!u) continue; // pure anchor
        const rel = f.replace(DOCS + '/', '');
        // A prefix is a PATH prefix, not a string prefix: with baseurl `/r`,
        // `/release-lanes/` starts with `/r` and the old check stripped two
        // characters and called a real page a bad permalink. Boundary or nothing.
        const underPrefix = SITE_PREFIX && (u === SITE_PREFIX || u.startsWith(SITE_PREFIX + '/'));
        if (SITE_PREFIX && u.startsWith(SITE_PREFIX + SITE_PREFIX + '/')) {
          console.log('BROKEN (doubled site prefix) in', rel, '->', m[1]);
          broken++;
          continue;
        }
        if (underPrefix) {
          const key = norm(u.slice(SITE_PREFIX.length));
          if (!perm.has(key) && !fs.existsSync(path.join(DOCS, u))) {
            console.log('BROKEN (bad permalink) in', rel, '->', m[1]);
            broken++;
          }
          continue;
        }
        if (u.startsWith('/')) {
          const key = norm(u);
          // The page is served under <baseurl>, so a link that names a real
          // permalink but omits the prefix 404s in production. The old code
          // called this "fine" for every page the prefix check skipped, which
          // is how the dogfood shipped two dead links (/release-lanes/ and
          // /connectors/) with a green gate.
          if (SITE_PREFIX && perm.has(key)) {
            console.log('BROKEN (missing site prefix - use ' + SITE_PREFIX + u + ') in', rel, '->', m[1]);
            broken++;
            continue;
          }
          if (!perm.has(key) && !fs.existsSync(path.join(DOCS, u))) {
            console.log('BROKEN (abs) in', rel, '->', m[1]);
            broken++;
          }
          continue;
        }
        // A page-relative link resolves against the SERVED page URL, not the
        // source tree: on a no-trailing-slash permalink page the browser reads
        // <baseurl>/foo as a file, so '../x'/'./x' lands one level off and 404s
        // (the gistory/poststruct discussions break, family-wide 2026-11-04).
        // The old resolution checked the SOURCE tree, which always has the
        // file, so it never bit. Internal links are root-absolute (<baseurl>/...).
        console.log('BROKEN (relative - use a root-absolute ' + (SITE_PREFIX || '') + '/ link) in', rel, '->', m[1]);
        broken++;
      }
    }
  }
}
console.log(broken === 0
  ? 'DOCS LINKS: PASS (' + files.length + ' files)'
  : 'DOCS LINKS: FAIL (' + broken + ' broken)');
process.exit(broken === 0 ? 0 : 1);
