#!/usr/bin/env node
/**
 * check-test-reach - a test file that no runner reaches (coreforge#261).
 *
 * The finding: mycelium carried a 1,271-line suite at
 * `integrations/vant/srv/mycelium-sidecar/test_mycelium_sidecar.py` while its
 * `pyproject.toml` said `testpaths = ["tests"]` and every CI job ran a bare
 * `pytest` - 29 tests, zero collected, for as long as the file existed. No
 * other gate could see it: `check` grades content and `check-shipped` grades
 * output, and neither knows what the workflows actually execute.
 *
 * Conservative in ONE direction: a runner it cannot parse contributes no reach
 * (a Makefile, a tox env, a bespoke script may all reach a file this gate calls
 * unreachable), so a deliberate exception is declared in the file's own header
 * (`test-reach: allow`, any comment syntax) rather than in a config file.
 *
 * Tier 3 (`--all`): the first version reads workflow YAML and package.json
 * scripts, which is most trees but not all of them.
 */
const fs = require('fs');
const path = require('path');
const { resolveRoot } = require('../root.cjs');
const { SKIP_DIRS } = require('../skip-dirs.cjs');

const ROOT = resolveRoot();
const TEST_FILE = [/^test_.+\.py$/, /^.+_test\.py$/, /\.(test|spec)\.(mjs|cjs|js|mts|cts|ts|jsx|tsx)$/];
const ALLOW = /test-reach:\s*allow/;

function walk(dir, rel, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.name.startsWith('.') && e.name !== '.github') continue;
    const relPath = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || e.name === 'dist' || e.name === 'build' || e.name === 'coverage') continue;
      walk(path.join(dir, e.name), relPath, out);
      continue;
    }
    if (TEST_FILE.some((re) => re.test(e.name))) out.push(relPath);
  }
  return out;
}

// --- runners -------------------------------------------------------------

function readScripts() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts || {};
  } catch { return {}; }
}

// `npm test` -> the test script's body, `npm run x` -> x's body, depth-capped.
function expandScript(cmd, scripts, depth = 0, seen = new Set()) {
  if (depth > 4) return cmd;
  return cmd.replace(/\bnpm (?:run )?([\w:-]+)/g, (m, name) => {
    if (seen.has(name) || !scripts[name]) return m;
    const next = new Set(seen).add(name);
    return `(${expandScript(scripts[name], scripts, depth + 1, next)})`;
  });
}

function workflowCommands() {
  const dir = path.join(ROOT, '.github', 'workflows');
  const cmds = [];
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)); } catch { return cmds; }
  for (const f of files) {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^\s*-?\s*run:\s*(.*)$/);
      if (!m) continue;
      const inline = m[1].trim();
      if (inline && !/^[|>]/.test(inline)) {
        cmds.push({ where: `${f}:${i + 1}`, cmd: inline });
        continue;
      }
      // a block scalar: every following line indented deeper than the run:
      const indent = lines[i].match(/^\s*/)[0].length;
      const body = [];
      for (let j = i + 1; j < lines.length; j++) {
        const line = lines[j];
        if (line.trim() === '') { body.push(''); continue; }
        if (line.match(/^\s*/)[0].length <= indent) break;
        body.push(line.trim());
      }
      if (body.length) cmds.push({ where: `${f}:${i + 1}`, cmd: body.join('\n') });
    }
  }
  return cmds;
}

// pytest's own collection roots, so a bare `pytest` is not read as "everything".
function pytestRoots() {
  const roots = [];
  const readIni = (file, key) => {
    let text = '';
    try { text = fs.readFileSync(path.join(ROOT, file), 'utf8'); } catch { return; }
    const m = text.match(new RegExp(`${key}\\s*=\\s*(.+)`));
    if (!m) return;
    try {
      const arr = JSON.parse(m[1].trim().replace(/'/g, '"'));
      if (Array.isArray(arr)) roots.push(...arr.map((s) => String(s).trim()));
    } catch { roots.push(m[1].trim()); }
  };
  readIni('pyproject.toml', 'testpaths');
  readIni('pytest.ini', 'testpaths');
  readIni('setup.cfg', 'testpaths');
  return roots.filter(Boolean);
}

// --- reach ---------------------------------------------------------------

// One pass, because the chained version rewrote its own replacement: `**/`
// became `(?:.*/)?`, and the next replace turned that group's `.*` and `?` into
// `[^/]*` and `[^/]`, so a `**/` glob matched nothing.
function globToRe(glob) {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      out += '(?:.*/)?';
      i += glob[i + 2] === '/' ? 2 : 1;
      continue;
    }
    if (c === '*') { out += '[^/]*'; continue; }
    if (c === '?') { out += '[^/]'; continue; }
    out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`);
}

function reachOf(commands, scripts) {
  const pytestDefault = pytestRoots();
  const reach = [];
  const add = (what, how) => reach.push({ what, how });
  for (const { where, cmd } of commands) {
    const expanded = expandScript(cmd, scripts);
    for (const rawLine of expanded.split(/[\n;&|]+/)) {
      // expandScript wraps a nested npm script in parens; they are grouping,
      // not arguments, and a target with a trailing ")" never matches a path.
      const line = rawLine.trim().replace(/^\(+/, '').replace(/\)+$/, '').trim();
      if (!line) continue;
      // pytest / python -m pytest / python -m unittest
      const pytest = line.match(/\b(?:python[\d.]* -m )?pytest\b(.*)$/);
      if (pytest) {
        const args = pytest[1].replace(/--?\w[\w-]*(=\S+)?/g, ' ').trim();
        const paths = args.split(/\s+/).filter((a) => a && !a.startsWith('-'));
        if (paths.length) paths.forEach((p) => add(p.replace(/^\.\//, ''), `${where}: pytest ${p}`));
        else (pytestDefault.length ? pytestDefault : ['.']).forEach((p) => add(p, `${where}: pytest (testpaths)`));
        continue;
      }
      const unittest = line.match(/\bunittest\s+discover\b(.*)$/);
      if (unittest) {
        const s = unittest[1].match(/-s\s+(\S+)/);
        add(s ? s[1] : '.', `${where}: unittest discover`);
        continue;
      }
      // vitest / jest. A bare run collects the tool's own default include,
      // which both ship as any *.test.* / *.spec.* (plus __tests__/) under the
      // root; a positional path narrows it. Without this branch a JS tree on
      // vitest read as "no runner at all", which is how a monorepo's component
      // tests turned up unreached while `npm test` ran every one of them.
      const jsRunner = line.match(/\b(npx\s+|npm\s+exec\s+)?(vitest|jest)\b(.*)$/);
      if (jsRunner) {
        const tool = jsRunner[2];
        const paths = jsRunner[3].split(/\s+/).filter((a) => a && !a.startsWith('-'));
        if (paths.length) {
          paths.forEach((p) => add(p.replace(/^\.\//, ''), `${where}: ${tool} ${p}`));
        } else {
          add('**/*.test.*', `${where}: ${tool} (default include)`);
          add('**/*.spec.*', `${where}: ${tool} (default include)`);
          add('**/__tests__/**', `${where}: ${tool} (default include)`);
        }
        continue;
      }
      // node --test <targets> / node --test <glob>
      const nodeTest = line.match(/\bnode\s+--test\b(.*)$/);
      if (nodeTest) {
        const targets = nodeTest[1].split(/\s+/).filter((a) => a && !a.startsWith('-'));
        if (!targets.length) add('.', `${where}: node --test (no target)`);
        targets.forEach((t) => add(t, `${where}: node --test ${t}`));
        continue;
      }
      // A bare `node scripts/x.test.cjs` is a runner too: railyard's six guard
      // self-tests each ran in their own workflow step, and the gate called all
      // six unreached because it only parsed `node --test`.
      const bareNode = line.match(/(?:^|[\s;&|])node(?:\s+)([^;&|]+)$/);
      if (bareNode) {
        const args = bareNode[1].match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
        const targets = [];
        for (let i = 0; i < args.length; i++) {
          const arg = args[i];
          if (['-e', '--eval', '-p', '--print'].includes(arg)) break;
          if (arg.startsWith('-')) {
            if (/^--(?:loader|require|import|experimental-loader)$/.test(arg)) i++;
            continue;
          }
          const target = arg.replace(/^['"]|['"]$/g, '').replace(/^\.\//, '');
          // Only a named test path (or a test glob) is reach. A helper script
          // is not evidence that a suite runs, and counting it would be the
          // same false pass this gate exists to prevent.
          if (TEST_FILE.some((re) => re.test(path.basename(target))) || /[*?]/.test(target)) targets.push(target);
        }
        targets.forEach((t) => add(t, `${where}: node ${t}`));
      }
    }
  }
  return reach;
}

function isReached(file, reach) {
  for (const { what } of reach) {
    const target = what.replace(/\/+$/, '');
    if (!target || target === '.') return true;
    if (target.includes('*') || target.includes('?')) {
      if (globToRe(target).test(file)) return true;
      continue;
    }
    if (file === target || file.startsWith(`${target}/`)) return true;
  }
  return false;
}

// --- main ----------------------------------------------------------------

const candidates = walk(ROOT, '', []);
const commands = workflowCommands();
const scripts = readScripts();
const reach = reachOf(commands, scripts);
const unreachable = [];
for (const file of candidates) {
  let head = '';
  try { head = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n').slice(0, 5).join('\n'); } catch { continue; }
  if (ALLOW.test(head)) continue;
  if (!isReached(file, reach)) unreachable.push(file);
}

if (unreachable.length) {
  console.error(`TEST REACH: FAIL (${unreachable.length} test file${unreachable.length === 1 ? '' : 's'} no runner reaches)`);
  for (const f of unreachable) console.error(` ${f}:1: nothing in .github/workflows or package.json runs this file`);
  console.error(` (runners considered: ${reach.length ? reach.map((r) => r.how).join('; ') : 'none found'})`);
  console.error(' (fix the runner or its testpaths, or declare it deliberate with a `test-reach: allow` line in the file header)');
  process.exit(1);
}
// A tree with no test files has nothing to reach; PASS would read as "the
// runner covers everything" when there is no runner and nothing to cover.
if (candidates.length === 0) {
  console.log('TEST REACH: SKIP (no test file(s) in this tree - nothing to reach)');
  process.exit(0);
}
console.log(`TEST REACH: PASS (${candidates.length} test file(s), ${reach.length} runner target(s))`);
