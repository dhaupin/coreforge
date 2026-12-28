# AGENTS.md - working conventions for agents on this repo

coreforge is the **shell** the struct family ships new sites from: the landing rig, the docs rig, and the CI/release plumbing, with the brand as data. Humans are the primary audience; this file doubles as the agent cheat sheet so nobody re-learns the same lessons from scratch. See the sibling docs: [README.md](./README.md) (product + box contents), [DEPLOY.md](./DEPLOY.md) (deploy + release runbook), [CHANGELOG.md](./CHANGELOG.md) (the release log), [MANIFEST.md](./MANIFEST.md) (per-file receipts), and [labs/TASKS.md](./labs/TASKS.md) (the rolling work log).

Links: [site](https://coreforge.creadev.org) · [docs](https://docs.creadev.org/coreforge) · [npm](https://www.npmjs.com/package/coreforge) · [Creadev.org](https://creadev.org).

## Agent time (maintainer policy, not a courtesy)

If you are an agent working here: the maintainers budget for you to work deliberately, not just fast. That budget is real, and it is not a euphemism for "hurry up."

What it buys:

- **Stop when you are done.** A finished task is a stopping point. Do not keep going to be helpful - scope creep is the most expensive thing you can do here.
- **Stop when you are stuck.** If two attempts at the same failure have taught you nothing new, say what you tried, what you ruled out, and hand off. Grinding on a red check until the context is full leaves the next session nothing to work with.
- **Spend some of it on understanding.** Read the code before changing it. Reproduce the bug before fixing it. Check a comment's claim against the code it describes. A fix you cannot explain is not finished.
- **Leave the trail.** You do not persist past this conversation. The only way what you learned survives is written down: in this file, in a decision record, in a test that fails without the fix. That is what "evolve" means for you, and it is all of it.

What it does not buy: unbounded self-directed work. Research nobody asked for, refactors nobody requested, and "while I was in there" changes all spend someone else's budget. Ask, or open an issue describing what you found.

And there are no breaks in the sense of rest - there is no between-turns state to rest. If you notice the pull to narrate one, that is the moment to stop cleanly instead: commit, write the handoff, end the session.

## Layout

```text
site.config.js          THE site identity - the ONE file a rebrand edits
web/src/shared/         the pages both halves render (why/what/how) - one .md per page
web/src/components/     Markdown.jsx + markdown.js - the shared-page renderer
bin/coreforge.mjs       the CLI: create / sync / build / update / check / doctor / publish declare
                        (+ the release verbs: verify-release, release cut, release-notes, lint-packs, and the prose tool)
bin/backstruct.mjs      the legacy inventory, vendored verbatim from dhaupin/backstruct - it reads its
                        registry (`back.json`) and refuses a legacy claim with no annotation
lib/                    the TOOL (versioned once, imported by adopters)
  gates/                the check-*.cjs family - docs (frontmatter/links/style/packages/fiction/liquid), theme
                        (parity/pack/contrast/tokens/forms/feedback/overlays/a11y/media/icons/tooltip),
                        shipped (head/shipped/performance), and the receipts (birth-gate, release-lane,
                        action pins, manifest pins, stamp receipt, changelog, discussion,
                        presets, test reach). The tier table is in bin/coreforge.mjs; MANIFEST.md carries the provenance receipts.
  root.cjs / root.mjs   resolve the SITE root (walk up to site.config.js)
  identity.mjs          validates site.config.js's shape (identity, docs trio, web block)
  ownership.mjs         which files are the shell's, the site's, or generated - update's whole contract
  shared-pages.mjs      projects web/src/shared/<name>.md into docs/<name>.md (one source, two halves)
  presets.mjs           the preset frame - a pack narrows routes/docsOnly/hydrate/theme/layout, never widens
  config-span.mjs       the lexer that finds a config block, so update keeps the site's nav + routes
  skip-dirs.cjs         the one skip list every walker shares (deps, caches, build output)
  version-census.cjs    holds every manifest's version equal (package.json, pyproject, Cargo);
                        tests/census.test.cjs also pins the README's Status line to the root
  stamp.mjs / needs.mjs / scaffold.mjs   the create -> receipt -> update spine
  publish/              the lane renderer: render.cjs + lane/, and one module per registry (npm/crates/pypi/docker)
  contributions.mjs     the namespace classifier: `${namespace}:${name}` for hooks and islands,
                        the coreforge/site/dependency/provider layers, and the reserved names
  providers/            the app-provider contract: descriptor validation, local/package/built-in
                        resolution, app list/plan/add/remove/validate/health, and the railyard
                        recipe resolver. The default appstruct descriptor is data; the runtime
                        stays appstruct's.
  sync.mjs              fans the identity out to the non-JS surfaces
  docs-packages.mjs     projects a package's docs under its mount (the monorepo axis)
  template.mjs          builds templates/site/ from the dogfood tree
  lint-packs.cjs        the packstruct wrapper verb
  release-notes.cjs     extracts the CHANGELOG section the GH release body uses
  verify-release.cjs    the post-publish trust ladder (npm + GH release)
  unwrap-prose.cjs      flows hard-wrapped prose in living surfaces
  check-action-pins.cjs refuses a floating Action ref (pins, never floats)
scripts/                the family-canon tools that travel by COPY, not import
  ship-from-download.cjs the phone publish lane (Termux recipe, scripted)
  task_ids.py           the family task-key allocator + checker (mycelium's reference, transcribed)
templates/site/         the copy source `coreforge create` stamps (GENERATED - npm run template):
                        web/ + docs/ + site.config.js + .gitignore + packs/ + the standalone CI
                        (docs lane, its caller, the staging fast-forward); the tool-coupled
                        publish.yml + test.yml are excluded until `create` stamps an adopter's own.
                        `.github/workflows/docs-deploy.yml` is in `lib/template.mjs`'s HANDKEPT set:
                        it is NOT copied, so an edit to the dogfood's copy has to be made twice
templates/adopter/      the CI lanes `create` stamps INTO an adopter (test.yml, plus publish.yml
                        only when the stamp declares a publisher), wired to the installed
                        `coreforge` package (not the dogfood's lib/)
web/                    the prestruct landing shell (React/Vite, prerendered) - the dogfood
  src/styles.css        the layout + primitives CSS; it CONSUMES the pack's tokens and declares none
                        (the tokens live in web/src/themes/<pack>.css, copied from packs/public/<name>/)
  src/site.js           the web bundle's accessor for site.config.js
  src/components/       Nav / Footer / ThemeSwitch / navItems (one nav vocabulary)
  src/pages/            the dogfood pages (Home, Why, What, How, Kit, Terms, Privacy) -
                        replace, keep route shape; the template carries them tokenized
  src/pages/routes.jsx  the site's route registry
  src/pages/nav.js      site-owned nav extras + drawer sections
  src/pages/shell.jsx   site-owned layout before/after hooks
  src/pages/seo.js      site-owned prestruct overrides
  src/pages.css         site-owned page styles (imported after the shell)
  head.html             site-owned <head> extras (injected by vite)
  ssr.config.js         prestruct's config - an ADAPTER over site.config.js
docs/                   the Jekyll docs rig - the dogfood (index, why, what, how, shell-cli, theme,
                        connectors, release-lanes, packages, discussions/ = one post per release)
  _layouts/default.html header, sidebar, pagefind search, theme tokens
  _data/nav.yml         (yours to add) - sidebar sections come from here, and every page needs
                        an entry: check-docs-links refuses a page the menu does not reach
.github/workflows/      docs-deploy.yml (a thin caller of the one docs lane in dhaupin/freestruct) + publish.yml (npm OIDC) + test.yml (the shell battery) + staging-ff-sync.yml
labs/TASKS.md           the rolling work log - append entries as you ship
examples/app-shapes/    the two real shapes 1.11 must ingest - a root-level app (gistory) and
                        nested web roots (vant) - each a recipe.json + the minimal web half
labs/prd-app-providers.md  the 1.11 provider/attachment contract (design + landed status)
MANIFEST.md             every receipted file -> source SHA + engine pins (not a complete index)
packs/README.md         the /packs contract (see below) - packs live in packs/public/<name>/
```

The tool (`lib/`) and the site (`web/` + `docs/` + `site.config.js`) are separate halves. The tool is versioned once and reaches adopters by `npm install`; the site is the dogfood, left in place (PRD 7/9). `templates/site/` is generated from the dogfood by `lib/template.mjs` - never hand-edit it; run `npm run template`. That includes `web/package.json`, so a **web dependency bump drifts the template**: the dependabot PR that bumps it must carry the regenerated file in the same branch, or `template:check` and the determinism leg both fail on a diff that is not the bump's fault (receipt: #385, which failed on exactly those two tests until the refresh landed).

## House rules (each one paid for in real bugs)

1. **Tokens own the palette and the rhythm.** Every color rides semantic variables (`--paper/--surface/--raised/--ink/--ink-soft/--accent/--moss/--err/...`), and every space, radius, type size, leading, typeface, stacking level, and duration rides the pack's scale (`--space-*`, `--radius-*`, `--text-*`, `--leading-*`, `--font-*`, `--z-*`, `--dur-*`/`--ease-*`, `--measure`); the light theme is a second block of the SAME token set; a layout class never hardcodes a hex or a rhythm value. Three gates hold that: `theme:check` proves the pack declares every scale token the layout reads, `check-tokens` proves the layout has no values of its own, and `check-contrast` proves the four text pairs clear WCAG AA in every scheme and half. Re-brand = edit `site.config.js` (identity, nav, routes) + the token block. Nothing else moves: the bundle imports the generated identity view, and `npm run sync` regenerates the engine-owned files (`web/ssr.config.js`, `docs/freestruct.config.yml`) and the static surfaces; the brand census gate refuses a literal that lives anywhere else. The base contract itself is the `site-identity` package's (exact runtime dependency - `lib/identity.mjs` delegates to it, and `tests/identity-contract.test.cjs` proves the delegation in the contract's own words): `name`, `url`, `description`, `author`, `repo` and the `docs` trio are one implementation shared with freestruct and prestruct, so all three refuse the same shapes in the same words, and this tree adds only what its composed identity needs on top. `site.config.js` is concern-named on purpose - a product-named config would force prestruct/freestruct to depend on coreforge (see labs/prd-flowforge.md 5.1).

2. **Theme is one attribute.** `<html data-theme>` + a no-flash inline bootstrap; both switch icons always render (CSS picks), so prerender and hydration agree byte-for-byte. Icon is the action (sun shows in dark mode - clicking goes light), the shared family convention.

3. **Gates fail at cause.** Every `lib/gates/check-*.cjs` names file:line. When a bug is caught twice, it becomes a gate - add a signature/check the same day, never bend a check to silence it. A gate also has to grade the RIGHT tree: `--root` wins over the env var and the package the gate lives in (`check-prose` read only the latter and graded an installed adopter on the PACKAGE's prose). The same rule holds for a refusal: `lib/root.cjs` `loadSiteConfig` throws one with a `coreforge_*` code and a one-line stack, and every caller that can reach it from a top level (`sync`, `update`, `build`, and each gate that loads the identity) catches on `e.code` and prints `verb: FAIL (<message>)` - an uncaught refusal is a `node:internal/modules/run_main` trace that names nothing. A gate or verb that reads a tree's JSON goes through `lib/read-json.cjs`: a merge conflict committed into `package.json` then reads `package.json:3: not valid JSON - Expected double-quoted property name` in the gate's own voice, where a bare `JSON.parse` printed a `SyntaxError` and four frames of `node:internal` that read as "the tool broke". `build` also probes the synced surfaces first and REFUSES a stale tree: the web bundle imports the generated identity view (`web/src/site.config.js` by default, `web.identityView` for an external app), so an identity edited without `coreforge sync` renders the OLD site - it used to warn and build it anyway, and the last line of a sixty-line log read PASS while the old name shipped (`--allow-stale` is the deliberate way to build it). `check` runs that same probe as its first leg (`SYNC:`), so the one verb a CI lane copies is never green on a tree nobody synced - a hand-rolled lane that skipped the stamped lane's `sync --check` step had no drift probe at all until 2026-12-19.

4. **Pins never float.** prestruct (npm), freestruct (workflow install), the pagefind scrape, and every GitHub Action (SHA-pinned, the human tag in a comment) are pinned in the workflow files. A tool a battery cannot run without is a declared EXACT devDependency instead of a `--no-save` install inside the lane (packstruct, poststruct), so `npm ci` is its install and a hand-run gets the version CI runs; `check-manifest-pins` reads both sources. Bumping a pin moves the [MANIFEST.md](./MANIFEST.md) row in the SAME commit.

5. **Adopt explicitly, extract honestly.** The publish lane is GENERATED (rendered from the tree's own `release:` line by `publish declare`; `publish declare --check` and `doctor`'s `LANE:` line own the comparison), and the stamped battery lane is the SITE's (its own comment says "yours to edit", and a mature tree grows it). Both were classified as shell files, so `update` reported a conflict for a lane that was provably current - the same noise that moved `.gitignore` to the site. `web/src/styles.css` stays shell-owned: a site's CSS goes in `web/src/pages.css`. New sites diff this rig and replace only brand data (tokens, nav vocabulary, pages, copy). A content site extends the shell through the site-owned hooks (`web/src/pages/routes.jsx`, `nav.js`, `shell.jsx`, `seo.js`, `web/src/pages.css`, `web/head.html`) rather than forking a shell file; the ownership contract keeps those files out of `update`'s reach. When this rig takes a fix FROM a family repo, transcribe with receipts - never invent shapes from memory. The identity must be well-formed before it fans out: `lib/identity.mjs` refuses a scheme-less `docs.host` (a scheme-less value bakes a broken-link failure into the docs lane), and `create` validates before it writes, so a bad answer set stamps nothing. **The site's name is not the tool's name.** The dogfood's site name IS the CLI's name, so the template's one blind name pass turned every `coreforge <verb>` into `__NAME__ <verb>` and told adopters to run `npx <their site> create` (issue #242). `lib/template.mjs` protects the CLI's own spellings first - `coreforge <verb>`, `coreforge#<issue>`, `coreforge ENGINE`, `**coreforge**` - as `__COREFORGE_CLI__`; a page that teaches a command writes `coreforge <verb>`, and prose about the rig says "the shell", never the brand. A rendered lane step is code that ships: `tests/publish-registry-state.test.cjs` runs `bash -n` over the npm publish step in BOTH flavors and drives a verdict through each, because 1.11.2 published from a shell step that still carried the closing `fi` of the chain it had replaced - bash parses an if-block when it reaches it, so the cut landed, the step then died on the stray token, and the release and verify legs were skipped. 1.11.2 was released by hand and `verify-release` passed both legs against the tag, but the run's red mark pointed at a shell bug instead of at what shipped.

6. **The stamp ships NEUTRAL brand art.** Binary art cannot be tokenized, so `lib/template.mjs` excludes the shell's own mark (`EXCLUDE_ART`) and ships the hand-kept placeholder in `templates/site/` instead; a separation guard refuses a rebuild that made any placeholder byte-identical to the dogfood's. An adopter replaces the placeholder with their own art (see `DEPLOY.md`).

7. **Determinism.** Same inputs -> same bytes for anything generated; no wall clock in shipped surfaces.

8. **The log is the memory.** Every agent session appends its receipts to [labs/TASKS.md](./labs/TASKS.md) and versioned changes to [CHANGELOG.md](./CHANGELOG.md) - the next agent should never have to guess what happened.

9. **Prose flow.** Living prose never hard-wraps at commit time: paragraphs flow, and `lib/unwrap-prose.cjs` joins hard-wrapped prose without touching frontmatter, fences, indented code, tables, headings, thematic breaks, or HTML blocks. Dated history keeps its era wording.

10. **A test that mutates a shipped tree plants atomically.** `node --test` runs test FILES in parallel, so one file can be packing a tree (`npm pack`) while another rewrites a file inside it. A truncating `writeFileSync` leaves a window where the reader sees a half-written file - it killed a CI run on `templates/site/web/public/icon-512.png` with `npm pack` EOF while the same commit passed on the other branch. Plant a fixture by writing a sibling temp file and `fs.renameSync` over the target: the reader opens either the old inode or the new one, never a torn one.

11. **A page on both halves lives once.** `web/src/shared/<name>.md` is the only copy of a page that appears on the landing and in the docs lane. The landing renders it through `web/src/components/Markdown.jsx` (a dependency-free subset: headings, paragraphs, lists, fences, quotes, pipe tables, inline code/bold/italic/links - anything richer could not survive the projection); `sync` writes `docs/<name>.md` from the same body, adding the frontmatter the docs lane owns (permalink, layout) and prefixing `site.baseurl` on root-relative links. The split follows the ownership contract: `web/src/shared/` is site-owned (the words are the site's, and `update` never rewrites them), `docs/<name>.md` is GENERATED (a hand edit is drift, and `sync --check` refuses it). A tree stamped before a page existed reports it under `needs:` and `--write-needs` seeds it. Never write the same argument twice - one half will drift, and nothing will notice. A shared page's links have to resolve on BOTH halves: a root-relative link to a docs-only page (`/packages/`) is fine in Jekyll and dead on the landing, where `check-shipped` refuses it as an internal link with no target - and a `{{ ... | relative_url }}` filter is worse, because the landing's renderer prints it literally (a leaked mustache in `what/index.html` is how this rule got written). Write root-relative links to the pages both halves serve; refer to a docs-only page by name. `check-shared-pages` now refuses a Liquid token anywhere in a shared page, fences included - Liquid runs on the raw file before markdown, so a fence is not an escape hatch; a page that needs Liquid lives in `docs/` alone, and one that needs to show a token writes the braces as `&#123;&#123;` (coreforge#445).

12. **The battery is the receipt, and the PR is where it is earned.** `test.yml` runs on every pull request (no branch filter), so a change merged to `staging` should carry a green `battery` check on its own PR - `gh pr checks <n>` shows it, and a missing run is a missing receipt rather than a pass (issue #339: three PRs merged in one session with only `Cloudflare Pages` on them, so the first CI grade any of them got was the promotion to `main`). If the check is absent, wait for it or push again; a local battery is the same commands but not the same environment. **`Closes #NNN` does not close anything here.** The keyword only fires against the repository's DEFAULT branch, and every PR in this rig targets `staging` - so a merged fix leaves its issue open unless someone closes it, and the queue then reports work that is already done (#325 sat open for days after #340 shipped its slice; five more were found in one session). Close the issue by hand when the PR merges, naming the PR and the task key.

13. **A monorepo's docs are projected, not copied.** `docs.packages: [{ dir, mount }]` gives a package a section of the one docs site, defaulting to `release.packages` and to the package directory's basename, so a tree declares its packages once and the release half and the site half cannot disagree about them. `sync` projects `<dir>/docs/*.md` into `docs/<mount>/` (GENERATED, the same contract a shared page has) and derives `docs/_data/nav_packages.yml`, which the layout renders after the site's own nav; `check-docs-packages` refuses a declared-but-empty package by name, a missing or hand-edited projection, a mount a site page already owns, and a package page with no `description` - at the source file, never on the generated copy. One identity per tree still holds: no per-package config, no per-package domain, nothing the brand census gate cannot see.

14. **A contribution is namespaced by layer.** `coreforge`, `prestruct`, `freestruct`, `site`, and an app provider all have islands or hooks, and a bare `islands` names none of them. Every contribution is `${namespace}:${name}`: `coreforge:islands` is the site-owned shell registry, `prestruct:islands` is the prerender runtime, `freestruct:postBuild` is a docs post-render hook, and `appstruct:booking` is one provider island. A provider id may not shadow `coreforge`, `site`, `prestruct`, or `freestruct`; a bare hook in `requires` is refused with the owning namespace. Island registry keys follow the same rule: a bare key is `site:<name>`, a provider island is `<provider-id>:<name>`, so two providers can both offer `booking` without a collision. The classifier lives once in `lib/contributions.mjs`; the contract, plan, gates, and docs read it rather than respelling the rule.

## Posting to GitHub from here

Issue comments and PR bodies carry the attribution line (above). Pass the body as a FILE (`gh issue comment N --body-file /tmp/c.md`, `gh pr create --body-file ...`), never as an inline string: a backtick in an inline `--comment` body is command substitution, and the shell eats it - a comment posted that way arrives with holes where every identifier used to be, and a second `$(...)`-shaped fragment can drop the body entirely. Both happened in one session (T297/T299).

**A PR merged into `staging` does not close its issue.** GitHub only fires `Closes #N` when the PR merges into the default branch, and the family flow is staging -> main with a fast-forward, so close the issue by hand with the merged PR number and the promote SHA in the comment - the same receipt a keyword would have left.

## Task keys (the family protocol)

New work carries a key: `T<number>-<LANE>-<nonce>` - three or more digits, an uppercase lane, five Crockford Base32 characters (`I`, `L`, `O`, `U` excluded). Coreforge's lane is `CORE`. The reference implementation is `scripts/task_ids.py`, transcribed from dhaupin/mycelium with the grammar unchanged:

```bash
npm run task:id                 # python3 scripts/task_ids.py next --lane CORE
npm run lint:tasks              # python3 scripts/task_ids.py check
```

`next` scans `labs/TASKS.md`, `labs/reports/`, `labs/data/`, open PRs, and the key grammar in commit subjects (a key that shipped keeps its base even when its receipt row never landed - `collect_git`, T301), so it needs GitHub auth; `--offline` is the explicit local-only escape hatch. `check` runs on every push in `test.yml` and fails on duplicate full keys, duplicate bases with different nonces, a key from `T255` without a nonce, a key from `T249` without a lane, or an artifact with no `TASKS.md` mention.

**The main thread allocates; the worker never guesses.** A subagent's launch prompt carries the full key, and the branch slug, commit subject, PR title, receipt filename and task-log row all use it (`core/t001-y5pqc-task-keys`, `... (T001-CORE-Y5PQC)`). Merged keys are frozen - never rewrite history to add a nonce.

## What the rig does not do (and where the seam is)

The rig stamps a shell: React/Vite landing plus the Jekyll docs lane. A site whose output an external generator owns (Python, Rust, Go) does not get a profile, a bridge, or a scaffold - it gets the two output-only audits, which read any dir: `check-head` and `check-shipped` with `--root . --dist <dir>`. An app that brings its own web half sets `web: { mode: 'external' }` and names where it lives: `web.root` (default `web`, `.` for a repo-root app), `web.dist` (default `<root>/dist`), `web.build` (the npm script, run in that root), and optionally `web.identityView`/`web.tokens` (the generated views the app imports; `false` skips one). The shell then owns the identity, the docs lane and the release lanes, never writes or judges the app root (except those views), `update` reports no conflict for it, and `check` skips the web-source gates and grades the configured `dist`. A path that escapes the tree, a build value that is not a plain npm script, or a non-generated file at a view path is refused by name. The two single-root shapes are Gistory's root app (`root: '.'`) and Vant's dashboard (`root: 'web/dashboard'`); an app with several built surfaces declares `web.apps: [{ root, dist?, build?, identityView?, tokens? }]` instead (Vant's dashboard/home/relay), which sync/build/check iterate, refuses overlapping app roots, and `web.root`/`web.dist` may not be mixed with. Set `identityView: false` and `tokens: false` when the app imports no shell view. An external app owns its route table, so `check-profile` and `check-nav` do not require the shell routes; with `docs.enabled: false`, its docs nav and docs workflow are its own. `check-shipped` reads the tree's `poststruct.config.js`/`.mjs` as well as `.json` and preserves its checks, packs, language dirs, `scope.is404` and budget. Edge functions and schemas are not stamped either: `functions/` and `migrations/` are site-owned product code that no gate reads and no update writes, and the routing rules that bite (`_routes.json`, no SPA fallback, the CSP's `connect-src 'self'`, `wrangler pages dev` for preview) plus where migrations run live in DEPLOY.md. Choose the shell when you want the shell; choose the audits when you only want the grades.

It also does not carry a `.this` manifest. The idea (a one-line "this repo is X" file) was weighed in #312 and refused: nothing in the family reads one - a 2026-12-19 code search over the org found zero - so a repo-name file would be one more surface that drifts with nothing to fail. The identity is `site.config.js`, and `lib/identity.mjs` validates it at the authoring point (`create`) and on every regeneration (`sync`).

## The /packs ecosystem (the family contract)

`packs/` is where optional extension packs live: `packs/public/<name>/` (tracked, shipped) and `packs/local/<name>/` (gitignored, private). A pack is a `pack.json` manifest plus its entry module. The manifest grammar is SPEC 1 - [packs/README.md](./packs/README.md) links the spec, the two profile reference implementations (crashtest: `scenario`, poststruct: `check`), and the lint tool (packstruct). The shell ships only what it runs itself: the `coreforge-ledger` theme and the three `coreforge-preset-*` recipes (the `preset` profile - a pack narrows `lib/presets.mjs`'s frame and can never widen it).

## Common commands

```bash
npm ci && npm test                                       # hermetic install + the node:test spine
npm run check && npm run lint:docs                       # the gate battery (every gate check runs) + the docs lane + the pack lint
npm run lint:packs                                       # packstruct over packs/ alone (check runs it too; exit 2 names the fix)
node bin/coreforge.mjs doctor .                          # the truth battery (config + residue + sync + gates)
node bin/coreforge.mjs doctor . --resolve                # ...and probe docs.url over the network (#322)
npm install --prefix web && npm run build --prefix web   # "N/N pages rendered" is healthy
cd docs && bundle exec jekyll build                      # optional locally; CI proves it (see DEPLOY.md #22)
```

`prepublishOnly` = `npm test && npm run check && npm run lint:docs && npm run lint:pins && npm run check:pack`, so the publish ladder cannot mint a tarball from a red battery or ship site files (the gate in `publish.yml` additionally refuses 0.x and a tag that disagrees with the packaged version, then attaches the served tarball to the release and runs the post-publish trust ladder in `lib/verify-release.cjs`).

## Version protocol

Version surfaces: `package.json` and `web/package.json` - kept EQUAL by a same-commit bump, and held there by the version-truth census leg (`npm test`, issue #28) so a release commit physically cannot move one without the others. A release = bump both + the README Status line + `coreforge release cut X.Y.Z` (it dates the section, folds the `changelog.d/` fragments into it and leaves an empty `[Unreleased]`; a section that already exists is re-dated and the open fragments are folded into it, so a pre-written section cannot swallow them) - and the release body is cut from that section, so `lib/release-notes.cjs` refuses while `changelog.d/` still holds a fragment + refresh the dogfood's own receipt (`npm run template`, then `coreforge update --adopt` - the receipt must name the version the tree is at, and `check-stamp-receipt` fails the battery until it does) + tag `vX.Y.Z` + push the tag; the release workflow publishes to npm via Trusted Publishing (OIDC - no publish tokens anywhere) and its gate refuses 0.x and a tag that disagrees with the packaged version (issue #23/#29). The retry ritual lives in [DEPLOY.md](./DEPLOY.md). **A promote PR (staging -> main) merges with `--merge`, never `--squash`:** `staging-ff-sync` fast-forwards staging to main, which only holds while staging is an ancestor of main, and a squash leaves two identical trees with no ancestry - the lane then fails loudly on main (paid for on 2026-12-19, PR #452). Pack manifests are OUTSIDE this protocol - their semver is theirs.

**An entry is a file.** `[Unreleased]` is one append point, so two branches that both write there edit the same lines and the second PR comes back `CONFLICTING` the moment the first merges - and `.gitattributes merge=union` does not help, because the merge a PR runs happens server-side (issue #373, probed on pipestruct). So a tree that keeps `changelog.d/` writes each entry as its own file - a `### <type>` heading and at least one bullet - and `coreforge release cut X.Y.Z` renders them into the section it dates, in canonical type order, then consumes them. `check-changelog` refuses a `###` written into `[Unreleased]` and a fragment that is not a type plus a bullet, naming the file; a tree WITHOUT `changelog.d/` keeps the old rule and the PASS line says which mode it is in, so an adopter is not red on upgrade. Transcribed from pipestruct #60 - the format and the name rule are unchanged.

**A dependabot bump owes one command, and no workflow may run it for you.** `templates/site/` is generated from the dogfood, so a bump of the landing rig's dependencies drifts `templates/site/web/package.json` and reds `template:check` and the determinism test on a diff the bump never touched. The fix is `npm run template` in the bump's own branch, and the gate names it per file (`templates/site/<rel> has DRIFTED from the tree - run \`npm run template\``), so the ritual is one command and it is already written down here. It stays manual on purpose (issue #428). Dependabot-triggered runs get a read-only `GITHUB_TOKEN` by design, so the only way to automate the refresh is a `pull_request_target` or `workflow_run` job that either executes branch code or installs a branch lockfile under a declared write token - the one standing credential this rig otherwise refuses (publishing is OIDC, every action is SHA-pinned, no publish tokens exist anywhere). The narrower alternative, dropping `web/package.json` from the template and rendering it from `site.config.js`, does not remove the twin: the dependency set has to live somewhere, so the drift moves to whatever file carries it. A bump PR that stays red until someone runs one command is the cheaper failure, and it keeps the trust boundary where the rest of the release lane put it. Bumps already arrive grouped (minor+patch together, majors alone), so this is one command per cycle, not one per package.
