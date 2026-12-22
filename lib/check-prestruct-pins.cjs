// check-prestruct-pins.cjs - the family house rule "one prestruct floor".
//
// prestruct is the family prerender engine. Every web surface consumes it, and
// the version had drifted: coreforge/govstruct/packstruct declared `^1.0.0`
// (whose lockfiles froze at 1.1.0, missing the 404-head fix), crashtest pinned a
// bare github commit, vant pinned exact 1.1.0, while eyestruct/monoforge/
// poststruct/gistory were on `^1.2.0`. Nothing held the line, so the fleet
// forked - the same drift class the docs-lane consolidation closed for docs.
// This guard makes the floor mechanical: every `prestruct` declaration must be a
// semver spec at or above the family floor (never a bare protocol float), and a
// committed lockfile must resolve at or above it too. A future fork fails in CI,
// not in review.
//
// The floor moves only on proof, and the move is one deliberate edit here.
//
// No dependencies: reads package.json (and its sibling lockfile), matches shape.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
// `--root <dir>` is the family's flag - every other gate takes it, and it is
// what `coreforge check` passes - with a positional kept for the guard's own
// battery. Reading argv[2] blindly made `--root <tree>` resolve to a path named
// `--root`: the walk found nothing and the gate passed with 0 declarations on a
// tree it never opened.
const ARGS = process.argv.slice(2);
const ROOT_IDX = ARGS.indexOf('--root');
if (ROOT_IDX !== -1 && !ARGS[ROOT_IDX + 1]) {
  console.error('PRESTRUCT PINS: FAIL (--root expects a tree dir)');
  process.exit(2);
}
const POSITIONAL = ARGS.filter((a, i) => !a.startsWith('--') && ARGS[i - 1] !== '--root');
const REPO = ROOT_IDX !== -1 ? path.resolve(ARGS[ROOT_IDX + 1]) : POSITIONAL[0] ? path.resolve(POSITIONAL[0]) : ROOT;
if (!fs.existsSync(REPO)) {
  console.error(`PRESTRUCT PINS: FAIL (no such directory: ${REPO}) - a scan that finds nothing is not a pass`);
  process.exit(2);
}

// The family prestruct floor: prestruct >= 1.3.0 - the release that closes the
// 404 head (#33/#42), the react-router-7 prerender seam (#68), and the SSRF
// guard on the opt-in external audit lane.
const FLOOR = { major: 1, minor: 3 };
const FLOOR_LABEL = `^${FLOOR.major}.${FLOOR.minor}.0`;

const { SKIP_DIRS } = require('./skip-dirs.cjs');

function walk(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === 'package.json') out.push(p);
  }
  return out;
}

/** True when a concrete version string is below the family floor. */
function belowFloor(version) {
  const m = String(version).match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  return major < FLOOR.major || (major === FLOOR.major && minor < FLOOR.minor);
}

const problems = [];
let checked = 0;

for (const pkgPath of walk(REPO)) {
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  } catch {
    continue;
  }
  const spec =
    (pkg.devDependencies && pkg.devDependencies.prestruct) ??
    (pkg.dependencies && pkg.dependencies.prestruct);
  if (spec === undefined) continue;
  checked++;
  const rel = path.relative(REPO, pkgPath).replace(/\\/g, '/');

  // 1. The declared spec must be a semver pin (^ / ~ / exact), never a bare
  //    protocol float (github:, file:, git+, workspace:, *, latest).
  const m = String(spec).match(/^([\^~])?(\d+)\.(\d+)\.(\d+)$/);
  if (!m) {
    problems.push(
      `${rel}: prestruct "${spec}" is not a semver pin - the family floor is ${FLOOR_LABEL} (a github:/file:/bare float is unmanaged)`,
    );
    continue;
  }

  // 2. Its floor must be at or above the family floor.
  const major = Number(m[2]);
  const minor = Number(m[3]);
  if (major < FLOOR.major || (major === FLOOR.major && minor < FLOOR.minor)) {
    problems.push(
      `${rel}: prestruct "${spec}" is below the family floor ${FLOOR_LABEL} (the fixes it needs landed in 1.3.0)`,
    );
  }

  // 3. A committed lockfile must resolve at or above the floor too: a fixed spec
  //    with a stale lock still installs the old engine (the ^1.0.0 freeze).
  const lockPath = path.join(path.dirname(pkgPath), 'package-lock.json');
  if (fs.existsSync(lockPath)) {
    let lock = null;
    try {
      lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    } catch {
      lock = null;
    }
    const resolved =
      lock && lock.packages && lock.packages['node_modules/prestruct']
        ? lock.packages['node_modules/prestruct'].version
        : null;
    if (resolved && belowFloor(resolved) === true) {
      problems.push(
        `${path.relative(REPO, lockPath).replace(/\\/g, '/')}: resolves prestruct ${resolved}, below the family floor ${FLOOR_LABEL} - reinstall to refresh the lock`,
      );
    }
  }
}

if (problems.length > 0) {
  console.error(`PRESTRUCT PINS: FAIL (${problems.length} finding(s) - the family floor is ${FLOOR_LABEL})`);
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
// No declaration is not a satisfied floor: a tree that dropped its prestruct
// dependency (or moved package.json) must not read as "pinned and current".
if (checked === 0) {
  console.log(`PRESTRUCT PINS: SKIP (no prestruct declaration in this tree - nothing to hold to ${FLOOR_LABEL})`);
  process.exit(0);
}
console.log(`PRESTRUCT PINS: PASS (${checked} declaration(s), all at or above ${FLOOR_LABEL})`);
