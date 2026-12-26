// tests/cli.test.cjs - the create CLI's own battery (PRD 6).
//
// The house rule: a new law ships with a fixture that breaks it. The CLI's
// load-bearing promise is "generated green is never shipped" - so we prove
// the round trip (create -> sync -> doctor is PASS) AND the refusals (a
// missing answer set, an unfilled placeholder, a stale derived surface, an
// unknown verb). Temp dirs; the CLI is spawned as a subprocess so the exit
// code is what CI sees.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, writeFileSync, appendFileSync, existsSync, rmSync, readFileSync, mkdirSync, readdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');

const REPO_ROOT = resolve(dirname(__filename), '..');
const CLI = join(REPO_ROOT, 'bin', 'coreforge.mjs');

function tmp() {
  return mkdtempSync(join(tmpdir(), 'coreforge-cli-'));
}
function cli(args, opts = {}) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', ...opts });
}

test('every verb answers --help with help instead of work (issue #316)', () => {
  // `check --help` used to run the whole battery and exit 0, which reads as "the
  // flag was understood". The guard sits before the dispatch, so this covers the
  // verbs that are heavy enough to be worth asking about - and `publish`, which
  // is dispatched before the help block.
  for (const args of [['check', '--help'], ['sync', '--help'], ['build', '--help'], ['doctor', '--help'], ['publish', '--help'], ['check', '-h'], ['-h'], ['--help']]) {
    const res = cli(args);
    assert.equal(res.status, 0, `${args.join(' ')}: ${res.stderr}`);
    assert.match(res.stdout, /^coreforge - the struct-family site shell/, args.join(' '));
    assert.match(res.stdout, /Usage:/, args.join(' '));
    assert.doesNotMatch(res.stdout, /: (PASS|FAIL) /, `${args.join(' ')} ran a gate instead of printing help`);
  }
});

test('an unknown flag is refused by name, for every verb (issue #404)', () => {
  // `create` refused one; every other verb took the typo and exited 0, which
  // reads as "the flag was understood" - the one input where the exit code lies
  // for an agent driving the tool. One guard, before the dispatch, reading one
  // table; the verb list is the dispatcher's, so a new verb cannot skip it.
  const src = readFileSync(CLI, 'utf8');
  const dispatched = [...new Set([...src.matchAll(/cmd === '([a-z][a-z-]*)'/g)].map((m) => m[1]))].filter((v) => v !== 'help');
  const dir = tmp();
  try {
    for (const verb of dispatched) {
      const args = verb === 'publish' ? ['publish', 'declare', '--nope'] : [verb, '--nope'];
      const res = cli(args, { cwd: dir });
      assert.equal(res.status, 2, `${args.join(' ')}: ${res.stdout}${res.stderr}`);
      assert.match(res.stderr, new RegExp(`coreforge ${verb}: FAIL \\(unknown flag: --nope\\)`), verb);
      assert.match(res.stderr, /the flags are: --/, `${verb} did not name the flags it takes`);
      assert.doesNotMatch(res.stderr, /node:internal/, `${verb} leaked a stack trace`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
});

test('--root and --dir without a value are refused before the verb runs', () => {
  const dir = tmp();
  try {
    for (const args of [['check', '--root'], ['sync', '--dir'], ['build', '--root', '--check'], ['doctor', '--root'], ['release-notes', '--root']]) {
      const res = cli(args, { cwd: dir });
      assert.equal(res.status, 2, `${args.join(' ')}: ${res.stdout}${res.stderr}`);
      assert.match(res.stderr, /--(?:root|dir) needs a value \(got nothing\)/, args.join(' '));
      assert.doesNotMatch(res.stderr, /node:internal/, `${args.join(' ')} leaked a stack trace`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
});

test('a value flag cannot swallow the next flag', () => {
  // `create --name --url https://x --repo owner/x` read `--url` as the name and
  // then reported "two destinations" for the URL; the missing-value shape was
  // invisible. `publish --publishes` fell through to "no publishers". Both are
  // usage errors before a verb runs.
  const cases = [
    ['create', '--name'],
    ['create', '--name', '--url', 'https://x.example.com', '--repo', 'dhaupin/x'],
    ['create', '--dir', '--name', 'x'],
    ['publish', 'declare', '--publishes'],
  ];
  for (const args of cases) {
    const res = cli(args);
    assert.equal(res.status, 2, `${args.join(' ')}: ${res.stdout}${res.stderr}`);
    assert.match(res.stderr, /needs a value/, args.join(' '));
    assert.doesNotMatch(res.stderr, /two destinations|no publishers/, `${args.join(' ')} misread the flag`);
    assert.doesNotMatch(res.stderr, /node:internal/, `${args.join(' ')} leaked a stack trace`);
  }
});

test('a known flag still reaches its verb (the guard is a gate, not a wall)', () => {
  // Run in an empty tree: the verb then fails for its own reason (no tree, no
  // args). The point is which sentence answers - a refusal from the guard means
  // a legitimate flag was refused.
  const known = {
    check: ['--all'],
    doctor: ['--resolve'],
    sync: ['--check'],
    build: ['--root', '.'],
    update: ['--check'],
    create: ['--name', 'x'],
    publish: ['declare', '--check'],
    'verify-release': ['--npm'],
    release: ['cut', '--date', '2026-12-21'],
    'release-notes': ['--root', '.'],
    'lint-packs': ['--deep'],
    prose: ['--check'],
    blocks: ['--profile', 'docs-shell'],
    app: ['list', '--json'],
  };
  const src = readFileSync(CLI, 'utf8');
  const dispatched = [...new Set([...src.matchAll(/cmd === '([a-z][a-z-]*)'/g)].map((m) => m[1]))].filter((v) => v !== 'help');
  for (const verb of dispatched) {
    assert.ok(known[verb], `no known-flag leg for \`coreforge ${verb}\` - add one beside the verb`);
  }
  const dir = tmp();
  try {
    for (const [verb, flags] of Object.entries(known)) {
      const res = cli([verb, ...flags], { cwd: dir, timeout: 120000 });
      assert.doesNotMatch(res.stderr, /unknown flag/, `${verb} ${flags.join(' ')} was refused: ${res.stderr}`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
});

test('`--` ends the flags, so a forwarded argument is not read as one', () => {
  // `npm run x -- --check` forwards `--check`, and a caller may forward a path
  // that starts with a dash. Everything after `--` is positional.
  const res = cli(['prose', '--', '--nope']);
  assert.doesNotMatch(res.stderr, /unknown flag/, res.stderr);
});

test('the check table names every gate on disk (issue #403)', () => {
  // `coreforge check` is documented as "the verb CI calls", but its table only
  // knew `lib/gates/`: the two receipts beside them (action pins, prestruct
  // pins) never ran through the verb, so a tree with a floating `uses:` ref
  // passed `coreforge check` and failed the battery. A gate on disk that the
  // table does not name is the same bug, so this leg refuses one.
  const src = readFileSync(CLI, 'utf8');
  const from = src.indexOf('const legs = [');
  const table = src.slice(from, src.indexOf('\n  ]', from));
  const named = new Set([...table.matchAll(/'(?:gates\/)?(check-[a-z0-9-]+\.(?:cjs|mjs))'/g)].map((m) => m[1]));
  const disk = [join(REPO_ROOT, 'lib', 'gates'), join(REPO_ROOT, 'lib')]
    .flatMap((d) => readdirSync(d).filter((f) => /^check-.*\.(cjs|mjs)$/.test(f)));
  const missing = [...new Set(disk)].filter((f) => !named.has(f));
  assert.deepEqual(missing, [], `coreforge check never runs: ${missing.join(', ')}`);
  for (const must of ['check-action-pins.cjs', 'check-prestruct-pins.cjs']) {
    assert.ok(named.has(must), `the table lost ${must}`);
  }
});

test('the help table names every verb the dispatcher handles', () => {
  // `publish declare` shipped in 1.4 and the help table never learned it: the
  // verb was reachable, documented in DEPLOY.md, and absent from the one place
  // a reader looks for the verb list. Read the dispatch, not a hand-kept list.
  const src = readFileSync(CLI, 'utf8');
  const dispatched = [...new Set([...src.matchAll(/cmd === '([a-z][a-z-]*)'/g)].map((m) => m[1]))].filter((v) => v !== 'help');
  assert.ok(dispatched.includes('publish'), 'the dispatcher still handles publish');
  const res = cli(['--help']);
  assert.equal(res.status, 0, res.stderr);
  for (const verb of dispatched) {
    assert.match(res.stdout, new RegExp(`coreforge ${verb}\\b`), `--help does not name \`coreforge ${verb}\``);
  }
});

test('the CLI reference has a row for every verb the dispatcher handles', () => {
  const src = readFileSync(CLI, 'utf8');
  const dispatched = [...new Set([...src.matchAll(/cmd === '([a-z][a-z-]*)'/g)].map((m) => m[1]))].filter((v) => v !== 'help');
  const page = readFileSync(join(REPO_ROOT, 'docs', 'shell-cli.md'), 'utf8');
  for (const verb of dispatched) {
    assert.match(page, new RegExp(`\\| \`coreforge ${verb}\\b`), `docs/shell-cli.md has no row for \`coreforge ${verb}\``);
  }
});

test('create refuses a missing answer set (no name/url/repo)', () => {
  const dir = tmp();
  try {
    const res = cli(['create', dir]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /missing name, url, repo/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('create + sync + doctor is a clean round trip', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
    }));
    const created = cli(['create', dir]);
    assert.equal(created.status, 0, created.stderr);
    assert.match(created.stdout, /create: wrote/);
    // The tool-coupled test lane is stamped here; the publish lane is not, because
    // this stamp declared no publisher (`publish declare` adds it later).
    assert.ok(existsSync(join(dir, '.github', 'workflows', 'test.yml')));
    assert.ok(!existsSync(join(dir, '.github', 'workflows', 'publish.yml')));
    // The stamped lane must not write poststruct.config.json: the SHIPPED gate
    // arms the prose pack itself, and a config left in the tree made the gate
    // hand poststruct the same pack twice (T009-CORE-XBV7G).
    const lane = require('node:fs').readFileSync(join(dir, '.github', 'workflows', 'test.yml'), 'utf8');
    assert.doesNotMatch(lane, /> poststruct\.config\.json/);
    assert.match(created.stdout, /no release lane \(no publishers declared\)/);
    // The identity is filled (no surviving token) and the wordmark is the adopter's.
    const cfg = require('node:fs').readFileSync(join(dir, 'site.config.js'), 'utf8');
    assert.doesNotMatch(cfg, /__[A-Z][A-Z_]*__/);
    assert.match(cfg, /name: 'acme'/);

    // The stamped docs caller points at the ONE lane in dhaupin/freestruct -
    // never at the adopter's own author (the __AUTHOR__ token would rewrite
    // `dhaupin` and break the ref). The lane repo is fixed for every adopter.
    const caller = require('node:fs').readFileSync(join(dir, '.github', 'workflows', 'docs-deploy.yml'), 'utf8');
    assert.doesNotMatch(caller, /__[A-Z][A-Z_]*__/, 'the stamped caller must carry no token');
    assert.match(caller, /uses: dhaupin\/freestruct\/\.github\/workflows\/docs-lane\.yml@[0-9a-f]{40}/);
    assert.ok(!existsSync(join(dir, '.github', 'workflows', 'docs-build.yml')),
      'the adopter must not receive a forked docs lane');

    const synced = cli(['sync', dir]);
    assert.equal(synced.status, 0, synced.stderr);
    assert.ok(existsSync(join(dir, 'docs', '_config.yml')));
    assert.ok(existsSync(join(dir, 'web', 'ssr.config.js')));

    // The stamped package.json carries the release gate: `prepublishOnly`
    // (what the stamped publish.yml documents as riding every publish) plus
    // the packstruct wrapper verb the stamped battery calls.
    const pkg = JSON.parse(require('node:fs').readFileSync(join(dir, 'package.json'), 'utf8'));
    assert.match(pkg.scripts.prepublishOnly, /check/, 'the stamped site must gate its publish on the battery');
    assert.equal(pkg.scripts['lint:packs'], 'coreforge lint-packs');
    assert.equal(pkg.private, true, 'a stamped site is private until the adopter opts into the registry');

    const doc = cli(['doctor', dir]);
    assert.equal(doc.status, 0, doc.stdout + doc.stderr);
    assert.match(doc.stdout, /doctor: 0 fail\(s\) - PASS/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a --repo that is neither owner/name nor a URL refuses before a file is written', () => {
  // `--repo dhaupin` passed create's pre-write validation (which holds the
  // url/docs subset and the answer rules, not the whole identity), stamped 98
  // files, and then died in the derived-surface pass: `repo: must be an http(s)
  // URL`. The tree it left behind failed its own doctor.
  const dir = join(tmp(), 'tree');
  try {
    const r = cli(['create', dir, '--name', 'Bare Repo', '--url', 'https://bare-repo.test', '--repo', 'dhaupin']);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /create: FAIL \(the answers are not a valid identity/);
    assert.match(r.stderr, /repo must be owner\/name or an absolute http\(s\) URL, got "dhaupin"/);
    assert.equal(existsSync(dir), false, 'a refused answer set stamps nothing');
  } finally {
    rmSync(dirname(dir), { recursive: true, force: true });
  }
});

test('check probes the derived surfaces, so a hand-rolled lane cannot be green on a stale tree', () => {
  // `check` is the verb a CI lane copies. The stamped lane also runs
  // `sync --check`, but a lane that copied only this verb graded a stale tree
  // green - the web bundle imports web/src/site.config.js, so an identity
  // edited without `coreforge sync` renders the OLD site in silence.
  const dir = tmp();
  try {
    const created = cli(['create', dir, '--name', 'Sync Probe', '--url', 'https://sync-probe.test', '--repo', 'dhaupin/sync-probe']);
    assert.equal(created.status, 0, created.stderr);
    const cfg = join(dir, 'site.config.js');
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("name: 'Sync Probe'", "name: 'Sync Probed'"));
    const stale = cli(['check', dir]);
    assert.equal(stale.status, 1, stale.stdout + stale.stderr);
    assert.match(stale.stdout, /SYNC: FAIL \(\d+ drifted file\(s\) - run `coreforge sync`\)/);
    assert.match(stale.stdout, /web\/src\/site\.config\.js has DRIFTED/);
    assert.match(stale.stderr, /coreforge check: sync FAILED/);
    assert.equal(cli(['sync', '--root', dir]).status, 0);
    const fresh = cli(['check', dir]);
    assert.equal(fresh.status, 0, fresh.stdout + fresh.stderr);
    assert.match(fresh.stdout, /SYNC: PASS \(the derived surfaces match site\.config\.js\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a path-less --docsUrl means the origin root, not a guessed slug path', () => {
  // `--docsUrl` names the whole mount: its origin is the host and its path the
  // baseurl. A path-less one fell back to `/{slug}` while the answer stayed as
  // written, so the identity refused the pair - docs on a subdomain root could
  // only be stamped by adding `--docsBaseurl ''`.
  const root = tmp();
  const path = tmp();
  try {
    const rootCreate = cli(['create', root, '--name', 'Root Docs', '--url', 'https://root-docs.test', '--repo', 'dhaupin/root-docs', '--docsUrl', 'https://docs.root-docs.test']);
    assert.equal(rootCreate.status, 0, rootCreate.stderr);
    const rootCfg = readFileSync(join(root, 'site.config.js'), 'utf8');
    assert.match(rootCfg, /url: 'https:\/\/docs\.root-docs\.test',\n    host: 'https:\/\/docs\.root-docs\.test',\n    baseurl: '',/);
    assert.match(readFileSync(join(root, 'docs', '_config.yml'), 'utf8'), /^baseurl: ""/m);
    // A path still becomes the baseurl, unchanged.
    const pathCreate = cli(['create', path, '--name', 'Path Docs', '--url', 'https://path-docs.test', '--repo', 'dhaupin/path-docs', '--docsUrl', 'https://docs.path-docs.test/guide']);
    assert.equal(pathCreate.status, 0, pathCreate.stderr);
    assert.match(readFileSync(join(path, 'docs', '_config.yml'), 'utf8'), /^baseurl: \/guide/m);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(path, { recursive: true, force: true });
  }
});

test('create never clobbers an existing file', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
    }));
    assert.equal(cli(['create', dir]).status, 0);
    // The adopter edits their config, then a re-create must leave it alone.
    const cfgPath = join(dir, 'site.config.js');
    writeFileSync(cfgPath, '// host-authored\n' + require('node:fs').readFileSync(cfgPath, 'utf8'));
    const again = cli(['create', dir]);
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stdout, /skipped/);
    // The tree already has the receipt, so the partial-stamp block (which
    // exists for a FIRST create into an existing repo) must not fire - its
    // `update --adopt` would re-record a receipt that is already correct.
    assert.doesNotMatch(again.stdout, /NO RECEIPT/);
    assert.match(again.stdout, /the receipt is already in place/);
    assert.match(require('node:fs').readFileSync(cfgPath, 'utf8'), /^\/\/ host-authored/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a re-stamp follows the tree\'s own profile, and refuses one that disagrees', () => {
  const dir = tmp();
  try {
    const docs = cli(['create', dir, '--name', 'Docs One', '--url', 'https://docs-one.test', '--repo', 'dhaupin/docs-one', '--profile', 'docs']);
    assert.equal(docs.status, 0, docs.stderr);
    const webFiles = () => readdirSync(join(dir, 'web', 'src')).sort();
    const before = webFiles();
    // The default plan is `landing`; a re-stamp must not read that as a request
    // to add the web half a docs-only config says the tree does not have.
    const again = cli(['create', dir, '--name', 'Docs One', '--url', 'https://docs-one.test', '--repo', 'dhaupin/docs-one']);
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(webFiles(), before, 'the docs-only tree keeps its web half unchanged');
    assert.equal(existsSync(join(dir, 'web', 'src', 'pages', 'Home.jsx')), false);
    // Naming the other profile is a contradiction, not an upgrade: refuse before
    // a file is written and say which two things disagree.
    const conflict = cli(['create', dir, '--name', 'Docs One', '--url', 'https://docs-one.test', '--repo', 'dhaupin/docs-one', '--profile', 'landing']);
    assert.equal(conflict.status, 1);
    assert.match(conflict.stderr, /--profile landing disagrees with this tree's own profile, docs/);
    assert.equal(existsSync(join(dir, 'web', 'src', 'pages', 'Home.jsx')), false, 'a refusal writes nothing');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('create into a repo that already has files names the missing receipt and its fix', () => {
  const dir = tmp();
  try {
    // The shape a real repo has before `create` ever runs (#302): files that
    // are the site's, so create skips them and has no single base to record.
    writeFileSync(join(dir, 'package.json'), '{"name":"acme","private":true}\n');
    writeFileSync(join(dir, 'README.md'), '# acme\n');
    const created = cli(['create', dir, '--name', 'acme', '--url', 'https://acme.creadev.org', '--repo', 'acme/acme']);
    assert.equal(created.status, 0, created.stdout + created.stderr);
    assert.match(created.stdout, /create: NO RECEIPT \(2 existing file\(s\) were skipped/);
    assert.match(created.stdout, /skipped: .*README\.md/);
    assert.match(created.stdout, /skipped: .*package\.json/);
    assert.match(created.stdout, /coreforge update --adopt/);
    assert.ok(!existsSync(join(dir, '.coreforge', 'stamp.json')), 'a partial stamp writes no receipt');
    // The hint has to be true: adopt baselines the tree, the first update
    // merges the shell keys the skipped package.json never got, and the next
    // update agrees the tree is current instead of calling it a fossil.
    const adopted = cli(['update', '--adopt', dir]);
    assert.equal(adopted.status, 0, adopted.stdout + adopted.stderr);
    assert.ok(existsSync(join(dir, '.coreforge', 'stamp.json')), '--adopt writes the baseline receipt');
    const merged = cli(['update', dir]);
    assert.equal(merged.status, 0, merged.stdout + merged.stderr);
    assert.match(merged.stdout, /merged: package\.json/);
    const check = cli(['update', '--check', dir]);
    assert.equal(check.status, 0, check.stdout + check.stderr);
    assert.doesNotMatch(check.stdout + check.stderr, /predates the update model/);
    assert.match(check.stdout, /up to date/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('create leaves a doctor-clean tree without a manual sync step', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
    }));
    const created = cli(['create', dir]);
    assert.equal(created.status, 0, created.stderr);
    // create derives the surfaces itself, so doctor is green on the fresh stamp
    // with no separate `sync` - the adopter never lands a stale first commit.
    assert.match(created.stdout, /sync: PASS/);
    const doc = cli(['doctor', dir]);
    assert.equal(doc.status, 0, doc.stdout + doc.stderr);
    assert.match(doc.stdout, /doctor: 0 fail\(s\) - PASS/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('create refuses a scheme-less docsHost (the docs-link trap)', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
      docsHost: 'docs.creadev.org',
    }));
    const res = cli(['create', dir]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /docs\.host: must carry a scheme/);
    // The refusal lands before the stamp: no half-written tree is left behind.
    assert.ok(!existsSync(join(dir, 'site.config.js')), 'a rejected identity must not stamp a tree');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('create decouples the npm package URL from the docs baseurl', () => {
  // The npm URL embeds the package name; the docs baseurl is a different fact.
  // Before the __NPM_URL__ token the name/baseurl tokens clipped the URL into
  // `package__DOCS_BASEURL__`, so an adopter whose baseurl differed from their
  // package name stamped a dead npm link. The two must move independently.
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
      docsBaseurl: '/widgets', npm: 'https://www.npmjs.com/package/@scope/acme',
    }));
    const res = cli(['create', dir]);
    assert.equal(res.status, 0, res.stderr);
    const cfg = require('node:fs').readFileSync(join(dir, 'site.config.js'), 'utf8');
    assert.doesNotMatch(cfg, /__[A-Z][A-Z_]*__/, 'no token may survive the stamp');
    assert.match(cfg, /const npmUrl = 'https:\/\/www\.npmjs\.com\/package\/@scope\/acme'/,
      'the npm url must be the package name, not the docs baseurl');
    assert.match(cfg, /npm: npmUrl,/, 'the identity must read the one npmUrl constant');
    assert.doesNotMatch(cfg, /package\/widgets/, 'the npm url must not borrow the docs baseurl');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('create derives the docs host from the site url, and an explicit one wins', () => {
  const derived = tmp();
  try {
    writeFileSync(join(derived, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://www.acme.example.com', repo: 'https://github.com/acme/acme',
    }));
    assert.equal(cli(['create', derived]).status, 0);
    const cfg = readFileSync(join(derived, 'site.config.js'), 'utf8');
    assert.match(cfg, /host: 'https:\/\/docs\.acme\.example\.com'/, 'the docs host follows the site domain');
    assert.doesNotMatch(cfg, /creadev/, 'a stamped site must not point its docs at the shell author');
  } finally {
    rmSync(derived, { recursive: true, force: true });
  }

  const explicit = tmp();
  try {
    writeFileSync(join(explicit, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.example.com', repo: 'https://github.com/acme/acme',
      docsHost: 'https://docs.example.org',
    }));
    assert.equal(cli(['create', explicit]).status, 0);
    assert.match(readFileSync(join(explicit, 'site.config.js'), 'utf8'), /host: 'https:\/\/docs\.example\.org'/);
  } finally {
    rmSync(explicit, { recursive: true, force: true });
  }
});

test('sync refuses a scheme-less docs.host in the committed config', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
    }));
    assert.equal(cli(['create', dir]).status, 0);
    const cfg = join(dir, 'site.config.js');
    const text = require('node:fs').readFileSync(cfg, 'utf8')
      .replace(/host: 'https:\/\/[^']+'/, "host: 'docs.acme.creadev.org'");
    writeFileSync(cfg, text);
    const res = cli(['sync', dir]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /docs\.host: must carry a scheme/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('doctor names itself when it refuses an identity, and stops before its advice (coreforge#482)', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
    }));
    assert.equal(cli(['create', dir]).status, 0);
    // A config that LOADS but fails validation. `doctor` used to load it without
    // validating, so the gate runner refused in `check`'s name - a verb the
    // reader never typed - and doctor then printed "run `coreforge sync`", which
    // the broken identity makes impossible.
    const cfg = join(dir, 'site.config.js');
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/wordmark:\s*\{[^}]*\},/, 'wordmark: {},'));
    const doc = cli(['doctor', dir]);
    assert.equal(doc.status, 1);
    assert.match(doc.stderr, /^doctor: FAIL \(site\.config\.js is invalid/);
    assert.doesNotMatch(doc.stderr, /^check: FAIL/m, 'doctor must not refuse in check\'s name');
    assert.doesNotMatch(doc.stdout, /derived surfaces are stale/, 'advice the broken identity makes impossible');
    assert.doesNotMatch(doc.stdout, /gate\(s\) failed/, 'no gate ran, so none failed');
    // `check` keeps its own name on the same tree.
    const chk = cli(['check', dir]);
    assert.equal(chk.status, 1);
    assert.match(chk.stderr, /^check: FAIL \(site\.config\.js is invalid/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('doctor refuses a stale derived surface (generated green is never shipped)', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
    }));
    assert.equal(cli(['create', dir]).status, 0);
    // create synced the surfaces; hand-delete one to simulate the drift class
    // the check exists to catch (a generated file edited or removed by hand).
    rmSync(join(dir, 'docs', '_config.yml'));
    const doc = cli(['doctor', dir]);
    assert.equal(doc.status, 1);
    assert.match(doc.stdout, /derived surfaces are stale/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('doctor refuses placeholder residue (the FORGE-TODO law)', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
    }));
    assert.equal(cli(['create', dir]).status, 0);
    assert.equal(cli(['sync', dir]).status, 0);
    appendFileSync(join(dir, 'web', 'index.html'), '\n<!-- FORGE-TODO -->\n');
    const doc = cli(['doctor', dir]);
    assert.equal(doc.status, 1);
    assert.match(doc.stdout, /placeholder residue/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an unknown verb exits 2 and prints the help', () => {
  const res = cli(['frobnicate']);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /unknown verb/);
});

test('--version answers the packaged version', () => {
  const res = cli(['--version']);
  assert.equal(res.status, 0);
  const pkg = JSON.parse(require('node:fs').readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
  assert.equal(res.stdout.trim(), pkg.version);
});

// #302 items 2, 4 and 5: the dogfood's landing went live while the docs page
// 404'd, and nothing said which file owns the landing's nav or that the stamp
// carries two deploy lanes. The map is printed where the tree is fresh.
test('create says where a page goes, and which seams are the site\'s', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.creadev.org', repo: 'https://github.com/acme/acme',
    }));
    const created = cli(['create', dir]);
    assert.equal(created.status, 0, created.stderr);
    assert.match(created.stdout, /create: where a page goes \(two lanes, two deploy targets\)/);
    assert.match(created.stdout, /landing\s+web\/src\/pages\/<Name>\.jsx .*-> web\/ \(prestruct/);
    assert.match(created.stdout, /docs\s+docs\/<name>\.md .*-> docs\/ \(Jekyll via docs-deploy\.yml\)/);
    assert.match(created.stdout, /shared\s+web\/src\/shared\/<name>\.md renders on both/);
    assert.match(created.stdout, /web\/src\/pages\/nav\.js\s+the landing's own nav extras/);
    assert.match(created.stdout, /web\/src\/pages\/routes\.jsx\s+one \{ path, element \} per page/);
    assert.match(created.stdout, /web\/src\/pages\.css\s+site CSS/);
    // The stamped nav.yml teaches the shape where the edit happens.
    const nav = readFileSync(join(dir, 'docs', '_data', 'nav.yml'), 'utf8');
    assert.match(nav, /^# - title: Guides$/m);
    assert.match(nav, /^#\s+url: \/install\/$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a docs-only create names one lane, not two', () => {
  const dir = tmp();
  try {
    const created = cli([
      'create', dir, '--docs-only',
      '--name', 'docsonly', '--url', 'https://docs.example.com', '--repo', 'acme/docsonly',
    ]);
    assert.equal(created.status, 0, created.stderr);
    assert.match(created.stdout, /create: where a page goes \(docs lane\)/);
    assert.match(created.stdout, /shared\s+web\/src\/shared\/<name>\.md renders in the docs half/);
    assert.doesNotMatch(created.stdout, /landing\s+web\/src\/pages/, 'a docs-only tree has no landing lane');
    assert.doesNotMatch(created.stdout, /web\/src\/pages\/nav\.js/, 'a docs-only tree ships no landing seams');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('prose refuses a directory by name (a readFileSync stack names fs, not the argument)', () => {
  const dir = tmp();
  try {
    const res = cli(['prose', dir]);
    assert.equal(res.status, 2, res.stdout + res.stderr);
    assert.match(res.stderr, /is a directory - pass the \.md files/);
    assert.doesNotMatch(res.stderr, /node:fs|readFileSync/);
  } finally { rmSync(dir, { recursive: true, force: true }) }
});

test('check fails at cause when the identity is invalid (not one gate symptom at a time)', () => {
  // Each gate loads site.config.js itself, so a config missing a dozen fields
  // used to surface as the FIRST gate's symptom ("DOCS URL: FAIL (docs.url is
  // empty)") and the real list never appeared. The identity is checked once now.
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'package.json'), '{"name":"x","version":"0.1.0"}');
    writeFileSync(join(dir, 'site.config.js'), "module.exports = { name: 'x' }\n");
    const res = cli(['check', dir]);
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /site\.config\.js is invalid \(\d+ error\(s\)\) - the site gates cannot run/);
    assert.match(res.stderr, /url: must be an http\(s\) origin/);
    assert.doesNotMatch(res.stdout + res.stderr, /DOCS URL: FAIL/, 'a gate ran and reported a symptom of the invalid identity');
  } finally { rmSync(dir, { recursive: true, force: true }) }
});

test('a config that throws while loading is a refusal, not a Node stack', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'package.json'), '{"name":"x","version":"0.1.0"}');
    writeFileSync(join(dir, 'site.config.js'), "throw new Error('boom')\n");
    const res = cli(['sync', dir]);
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /coreforge_site_config_threw: .*site\.config\.js threw while loading \(boom\)/);
    assert.match(res.stderr, /site\.config\.js:1:7/, 'the site own line survives the refusal');
    assert.doesNotMatch(res.stderr, /node:internal/, 'loader internals leaked');
    const checked = cli(['check', dir]);
    assert.equal(checked.status, 1, checked.stdout + checked.stderr);
    assert.match(checked.stderr, /coreforge_site_config_threw/);
    assert.doesNotMatch(checked.stderr, /node:internal/);
  } finally { rmSync(dir, { recursive: true, force: true }) }
});

test('a tree verb refuses a path that is not a directory, by name (issue #350)', () => {
  // `check /nope` ran the gate battery into an ENOENT stack from inside a gate,
  // and `doctor /nope` reported "no site.config.js" as if the tree were merely
  // unstamped. Both are usage errors: name the path, exit 2.
  for (const verb of ['check', 'sync', 'doctor', 'build']) {
    const res = cli([verb, '/nope-not-a-tree']);
    assert.equal(res.status, 2, `${verb}: ${res.stderr}`);
    assert.match(res.stderr, /no such directory: \/nope-not-a-tree/, verb);
    assert.doesNotMatch(res.stderr, /at Object\.|node:fs:/, `${verb} leaked a stack trace`);
  }
  // create is exempt: a directory that does not exist yet is what it makes.
  const dir = tmp();
  try {
    const res = cli(['create', join(dir, 'fresh'), '--name', 'Fresh', '--url', 'https://fresh.example', '--repo', 'acme/fresh']);
    assert.notEqual(res.status, 2, `create must still scaffold into a new directory: ${res.stderr}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sync refuses a file where a parent of a derived surface belongs', () => {
  const dir = tmp();
  try {
    writeFileSync(join(dir, 'site.config.js'), readFileSync(join(REPO_ROOT, 'site.config.js'), 'utf8'));
    mkdirSync(join(dir, 'web', 'src', 'shared'), { recursive: true });
    writeFileSync(join(dir, 'web', 'src', 'shared', 'why.md'), readFileSync(join(REPO_ROOT, 'web', 'src', 'shared', 'why.md'), 'utf8'));
    writeFileSync(join(dir, 'docs'), 'not a directory\n');
    const res = cli(['sync', dir]);
    assert.equal(res.status, 2, res.stdout + res.stderr);
    assert.match(res.stderr, /a parent of a derived surface is not a directory[\s\S]*docs/);
    assert.doesNotMatch(res.stderr, /node:fs:/, 'sync leaked a stack trace');
    assert.equal(readFileSync(join(dir, 'docs'), 'utf8'), 'not a directory\n', 'the file was left alone');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sync refuses a directory where a derived surface belongs (issue #350)', () => {
  const dir = tmp();
  try {
    // A minimal site: the config, one shared page, and a DIRECTORY where the
    // projection of that page belongs (the shape a bad merge leaves behind).
    writeFileSync(join(dir, 'site.config.js'), readFileSync(join(REPO_ROOT, 'site.config.js'), 'utf8'));
    mkdirSync(join(dir, 'web', 'src', 'shared'), { recursive: true });
    writeFileSync(join(dir, 'web', 'src', 'shared', 'why.md'), readFileSync(join(REPO_ROOT, 'web', 'src', 'shared', 'why.md'), 'utf8'));
    mkdirSync(join(dir, 'docs', 'why.md'), { recursive: true });
    const res = cli(['sync', dir]);
    assert.equal(res.status, 2, res.stdout + res.stderr);
    assert.match(res.stderr, /a derived surface is a directory, not a file[\s\S]*docs\/why\.md/);
    assert.doesNotMatch(res.stderr, /node:fs:/, 'sync leaked a stack trace');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
