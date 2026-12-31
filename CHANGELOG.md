# Changelog

All notable changes to the coreforge shell. The released version lives in `package.json` + `web/package.json` (kept equal by a same-commit bump - the Version protocol lives in [AGENTS.md](./AGENTS.md)). Releases go out on `vX.Y.Z` git tags via npm Trusted Publishing - the runbook is [DEPLOY.md](./DEPLOY.md).

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), [SemVer](https://semver.org/). `packs/<name>/pack.json` manifests carry THEIR OWN semver, independent of the CLI/shell - see [packs/README.md](./packs/README.md).

## [Unreleased]

## [1.11.4] - 2026-12-31

### Changed
- **`release cut` reads the tree, and names the derived data a fold leaves stale**: the post-cut advice was the dogfood's list for every adopter, so a tree that keeps one version truth (`web/package.json` with no version, no README status line, no `template` script) was told to write a second version and run a script it does not have. The advice now names a `web/package.json` only when that file carries a version, the README status line only when the README has one, and the receipt step only when the tree has it. A fold also rewrites CHANGELOG.md, so a tree can declare what reads it as `release.afterCut: [...]` in `site.config.js`; the cut names those steps, `--run-after-cut` runs them (a failing step fails the verb), and `--dry-run` prints the section it would write without touching the file.

### Added
- `tests/publish-pack-gate.test.cjs` runs the rendered gate and publish steps against fixture packages: a `.map` in the `files` set and an import-only root export are both refused with no `npm publish` and no registry read, a clean tarball passes and publishes, the build hook runs before the pack, and both stamped lanes on disk carry the gate in front of the upload.

### Fixed
- **The tarball is judged before the registry sees it, not after** (`lib/publish/lane/jobs/npm.shell.yml`, `lib/publish/lane/jobs/npm.adopter.yml`, `lib/publish/render.cjs`): a published version is immutable, so a tarball found wrong afterwards cannot be fixed on the version that shipped - the fix is a new version. bridgestruct 1.0.0 is that cut: 38 source maps rode the pack, its root export carried no `require` condition, and the ladder only read the tarball in the verify leg, after the mint. The publish job now packs the package and runs the same ladder the verify leg runs (`verify-release --pack`) before `npm publish`: the forbidden suffixes, the files set, the identity, the consumer probes and the bin's `--version`. It reads the packed bytes and needs neither the registry nor the tag to be published, so it refuses the run first; the adopter flavor runs the build hook (`prepublishOnly`) before it packs, the same hook the verify leg runs, so the judged pack is the bytes the publish ships. The rules are one rendered token (`{{tarball_flags}}`) taken by the gate and by the verify leg, so a cut cannot be judged by one set and reported by another, and `release.binProbe: false` reaches both. The gate is not a proof: a dry-run dispatch still reaches it, and only a registry or release leg is skipped there. **Adopters re-render to get it**: the lane is generated, so a tree picks the gate up by running `coreforge publish declare` (or `update --adopt`) against 1.11.4 and committing the rendered `publish.yml` - a tree that stays on its old render keeps the old lane, and the gate is not retroactive. `npm pack --dry-run` printed the file list and asserted nothing about it, which is the gap this closes.

## [1.11.3] - 2026-12-28

### Fixed
- **The shell flavor's publish step parses again** (`lib/publish/lane/jobs/npm.shell.yml`): moving the verdict into the probe left one `fi` past the end of the if-chain it used to close. Bash reached it only after `npm publish` had already run, so 1.11.2 landed on the registry from a script that then died with a syntax error - the publish job red, and the release and verify legs skipped, leaving a shipped version with no release object. The stray token is gone, and `tests/publish-registry-state.test.cjs` now runs `bash -n` over the rendered step in both flavors and drives a verdict through the shell flavor as well, so a step that cannot parse fails the battery instead of a tag cut (T399-CORE-D66QT).

## [1.11.2] - 2026-12-28

### Added
- `tests/publish-registry-state.test.cjs` runs the rendered publish step against a scripted registry and proves the three verdicts, plus the dist-tag, the scoped `--access public`, a lost race, a refusal the registry does not back, and a registry that does not answer. The registry is the only stand-in; the step under test is the shell that ships.

### Fixed
- **A bare `node scripts/x.test.cjs` runner now counts as test reach** (`lib/gates/check-test-reach.cjs`): railyard's six guard self-tests each ran in their own workflow step, but the gate parsed only `node --test`, so it called every one unreached. A positional target that names a test file or test glob now contributes reach, while flags and `-e`/`-p` code stay ignored; a helper script is not evidence a suite runs (T398-CORE-P3MHY).
- **`{{ site.baseurl }}/path` links are validated instead of refused as relative** (`lib/gates/check-docs-links.cjs`): the form renders correctly at a root mount and a path mount, but the gate told the author to hardcode the deploy path in prose. The path after the prefix now goes through the same permalink check as `relative_url`, and a bad target is still refused by name (T398-CORE-P3MHY).
- **The adopter `packs/README.md` no longer claims the shell's packs** (`packs/README.md`): it scopes `coreforge-ledger` and the preset recipes to the shell's own tree, and the example command is `create --preset <name>` so a stamped site is not sent to a pack it does not ship. The template test refuses the adopter copy describing the shell list (T398-CORE-P3MHY).
- **A tombstoned version is refused by name before the upload, and never reported green** (`lib/publish/lane/jobs/npm.adopter.yml`, `lib/publish/lane/jobs/npm.shell.yml`): the step decided "already published" from `npm view <name>@<version> version`, which only reads `versions`. A version that existed once and was unpublished - or that whoever held the name before published and removed - lives in `time` and not in `versions`, so it passed that check and failed at the PUT with npm's "cannot publish over the previously published version", the same sentence a re-cut produces. The adopter lane then matched that wording and printed "already on the registry -- skipping publish", which is a green run for a cut that can never happen; the shell lane failed red without saying why. Both lanes now read `versions` **and** `time` and decide from state, not wording: `published` skips, `tombstoned` refuses before the upload and names the recorded band, `free` publishes. A refusal after the upload is settled by asking the registry whether the version is installable now - a lost race is a skip, anything else is red and says nothing shipped. This is the timestruct 1.0.x cut: `1.0.0` through `1.0.5` are 2019 records under that name, two release runs went at `1.0.0` and `1.0.1` before the band was read, and the number that shipped was `1.0.6` (T399-CORE-D66QT).

## [1.11.1] - 2026-12-27

### Fixed
- **The app page keeps the tool's namespace** (`lib/template.mjs`, `templates/site/docs/apps.md`): the template generator tokenized the CLI verbs but not `app`, and it protected the `coreforge:` namespace but not the dotted contract names. A stamped site therefore read `acme app add`, `acme.provider@1`, and `acme.providers.lock.json` on the page that teaches the provider seam, while the code reads all three as `coreforge.*`. The verb list includes `app` and the generator protects `coreforge.provider`, `coreforge.providers`, `coreforge.plan`, and `coreforge.recipe`; `coreforge.config` in prose stays the site's counterexample. The template test stamps a site and refuses an adopter name in a command or contract.
- **The shared "what" page names the installed tool, not `bin/<site>.mjs`** (`lib/template.mjs`, `web/src/shared/what.md`): a stamped tree read "the tier table lives in `bin/acme.mjs`", a file no stamp writes; the tool's `coreforge.mjs` path is now protected by the template token pass and the page says the tier table lives in the tool's binary. The template test stamps a site and refuses an adopter name in that path (T397-CORE-86RK8).

## [1.11.0] - 2026-12-27

### Added
- **An external app names its own web root** (`web.root`, `web.dist`, `web.build`, `web.identityView`, `web.tokens`): `web.mode: 'external'` claimed the app but still assumed it lived under `web/` - `coreforge build` ran `build:web`, `sync` wrote `web/src/site.config.js` and `web/src/themes/active.css`, and the output gates read `web/dist`. A root-level app (`src/App.tsx`, `index.html`, `vite.config.ts`, `ssr.config.js`, `dist/`) now sets `root: '.'`, `dist: 'dist'` and `build: 'build'` and keeps its tree: `build` runs that npm script in that root, `sync` writes the identity and token views at `identityView`/`tokens` (default `<root>/src/site.config.js` and `<root>/src/themes/active.css`; either may be `false` when the app imports no shell view; explicit paths are relative to `root`), `check` skips the web-source gates and passes the configured `dist` to `check-head`, `check-shipped`, `check-performance` and `check-static-profile`, `check-lock` grades `<root>/package.json` + `<root>/package-lock.json` instead of the hardcoded `web/` pair, and `update` classifies the root app's `src/`, `index.html`, `vite.config.*`, `ssr.config.js`, `functions/` and `migrations/` as the site's. A path field that is absolute, climbs out of the tree or normalizes to the root is refused by name (in `check`, `sync` *and* `build`, so npm never runs a malformed root); `web.build` is a plain npm script name, not shell text; `identityView` and `tokens` cannot name one file, must carry the extension their consumer imports (a JS/TS module and a `.css` file), and `sync` refuses to overwrite a file at either path unless it generated it. `web.root` must already exist as a directory - `sync` refuses before creating it. The fields are only accepted with `web.mode: 'external'`, and a stamp that names none of them runs exactly the pre-477 lifecycle (`npm run build:web` at the repo root, `web/dist`) (issue #477).
- `web.apps` (external mode): one identity, docs lane and release lane with several built web surfaces. Each entry names `root` (required), `dist`, `build`, `identityView` and `tokens` relative to its root; `sync` fans the identity/token views out to every app that asks, `build` runs each app's script in its own root and audits every declared `dist`, `check` runs the head/shipped/performance/static-profile gates per dist and the lock gate over every app manifest/lock pair, and `update` leaves every app root alone. `web.apps` is refused alongside the single-root fields; duplicate roots/dists and missing roots are named (Vant dashboard/home/relay is the reference shape, Vant #816).
- `coreforge blocks --profile <name>` renders one named shell block (`site`, `docs`, `docs-shell`, `web`, `ci`, `adopter`, `publish`, `all`) for a factory that owns its repo shape. `--root` or `--answers` fills the identity; without either the output stays tokenized. `--out` writes the files, `--check` refuses drift, `--json` prints the manifest, and the same contract is exported as `coreforge/blocks` for an in-process factory.
- `coreforge app list`, `app plan`, and `app validate` read a data-only `coreforge.provider@1` descriptor from a local directory, an installed package (`package.json` `coreforge.provider` or `coreforge.provider.json`), or a built-in id. The verbs resolve roles, capabilities, islands, server mounts, env names, required hooks, and descriptor hashes; `plan` prints the `site.config.js` and future provider-lock actions without writing anything. `--json` is the railyard shape.
- `lib/providers/descriptors/appstruct.json` is the first built-in descriptor. It is data shipped with the tool, not an npm dependency: appstruct keeps its own runtime package, and the default connection never imports it.
- `coreforge app add <id|path>` materializes the read-only plan: it appends or replaces the integration in `site.config.js` and writes the committed `coreforge.providers.lock.json` with the descriptor hash, roles, capabilities, files, hooks, and env names. It refuses before either file is touched when the plan is not clean.
- `coreforge app remove <id>` reverses the generated half (config entry plus lock entry) and leaves the provider package and its files alone.
- The config edit is a narrow lexer edit: it preserves the site's comments, spreads, nav, routes, and formatting, and refuses a shape it cannot edit by name. Lock writes use sibling temp + rename.
- `check-integrations` (tier 2): once a site declares `integrations[]`, every provider descriptor resolves and the committed `coreforge.providers.lock.json` matches it field by field. A missing lock, stale lock entry, descriptor drift, missing provider, or malformed lock fails by name; a static tree passes.
- Islands now support lazy registration (`{ load: () => import(...) }`) and serializable `data-pre-props` props. The site-owned `AppIslands.jsx` documents both shapes.
- `check-islands` (tier 2): every literal `<pre-island data-pre-island="name">` has a registry entry, registry names are unique, and `data-pre-load` is one of `eager`, `visible`, `idle`.
- `coreforge app add` now registers a local/package provider's client islands in the site-owned `web/src/AppIslands.jsx` as lazy `{ load: () => import(...) }` loaders. A name the registry already owns refuses before any file is touched; a built-in descriptor (which has no local source) only writes config and the lock, with its existing warning.
- `coreforge app remove` removes the registry entries recorded in the provider lock along with the config and lock entries.
- `lib/islands.mjs` is the one registry lexer shared by `app add`/`app remove` and `check-islands`, so the writer and the gate parse the site file the same way.
- `docs/apps.md` documents the app-provider seam: site config, descriptor, the `app` command ladder, lazy island registration and props, the three web shapes (shell, external root app, nested app), the lock, and the two gates. It is in the docs nav and the site template.
- `labs/prd-app-providers.md` now records the landed layout, phase status at 1.11.0, and the decisions the slices took.
- **Namespaced contributions** (`lib/contributions.mjs`): every hook and island is `${namespace}:${name}`. `coreforge:islands` is the shell's site-owned slot, `prestruct:islands` is the prerender dependency, `freestruct:*` is the docs post-render layer, and a provider island is `<provider-id>:<name>`. A bare `requires: ["islands"]` is refused with the namespace that owns it; a provider id may not shadow `coreforge`, `site`, `prestruct`, or `freestruct`.
- **`coreforge app health [dir]`**: env presence by name (public/private, never values) and declared `server.health` endpoints, with `--resolve` probing them and `--base` setting the origin.
- **`coreforge app recipe <file> [dir]`**: the `coreforge.recipe@1` railyard seam - identity answers, web shape, and providers resolved without writing.
- **App shape examples** (`examples/app-shapes/`): the Gistory repo-root app and the Vant nested `web.apps` tree, each a recipe plus the smallest executable web half.

### Changed
- The CLI docs describe `build`'s stale guard as identity **and** theme, naming the generated token projection alongside the identity view.
- Provider descriptors require namespaced hooks (`coreforge:islands`, `coreforge:functions`, ...); a dependency hook such as `prestruct:islands` is reported as a dependency requirement, never satisfied by the shell.
- Provider island registry keys are namespaced (`booking:checkout`), so two providers can offer a local island name without colliding. A bare site island remains `site:<name>` for classification.
- `app list` prints the namespaced island ids; `app health` and `app recipe` are in the CLI help and the `--json` seam.

### Fixed
- **A nested app's lock is graded at its own root** (`lib/gates/check-lock.cjs`, `bin/coreforge.mjs`): the gate carried `web/package.json` + `web/package-lock.json`, so an external app at `app/` had its pair skipped and `check` could pass with a stale app lock - the same blind spot #480 closed for the root pair. The pair now resolves from `web.root`, and the tier-2 leg wakes on `<root>/package-lock.json` too.
- **MANIFEST pins read the landing's web manifest** (`lib/gates/check-manifest-pins.cjs`): prestruct is declared in `web/package.json`, but the gate only read the root and adopter manifests, so a prestruct row read as an orphan and a web-only pin could not be checked at all. It now reads `web/package.json` and the generated `templates/site/web/package.json` beside the root, and a test proves the landing pin is a pin.
- **`update --check` names the receipt re-baseline, not a write it never performs** (`lib/update.mjs`): a site-owned file whose bytes differ from the receipt was relabelled `would change` in read-only mode and `siteChanged` in the write run, while the write run left every byte alone. Both modes now say `site-owned drift (kept): <files>`, and the read-only advice says `run coreforge update to re-baseline the receipt ... their bytes are left alone` instead of sending the reader to a write that never comes. `--check` still exits 1 because the receipt is stale. The test runs the same fixture through `--check` and the write run, asserts one identical label, asserts no site-owned bytes changed, and asserts the next `--check` is clean (issue #491).
- **Shared pages render their pipe tables on the landing** (`web/src/components/markdown.js`): `what.md` and the other shared pages already carry GFM tables for the docs lane, but the landing renderer had no table branch, so `/what` shipped the raw `| File | What it carries |` rows as paragraphs. The dependency-free renderer now emits `<div class="table-scroll"><table>...` with escaped cells and inline formatting, and the file comment plus `AGENTS.md` name tables as part of the subset. A test renders both leading-pipe and bare GFM tables and checks every shared page that carries one (T368-CORE-657ZY).
- **The QA matrix can report its own failures** (`labs/qa-matrix.sh`): the script printed `CREATE-FAIL` / `DOCTOR-FAIL` but always exited 0, its docs-only fixture used a description shorter than the identity gate's 70-char minimum, and its docs-off edit targeted the old `docs: { host:` shape, so `landing-nodocs` never disabled docs and doctor failed on a tree the script had mislabeled. The script now uses a repo-relative CLI path, updates `enabled: true` directly, and exits non-zero on any bad cell. All 15 cells pass.
- `check-shipped` now reads the tree's `poststruct.config.js` and `.mjs` (poststruct's own precedence), not only `.json`: its `checks`, `packs`, `language.textDirs`, `scope.is404` and `maxWarnings` are preserved instead of being replaced by the shell defaults. Gistory's and Vant's real configs are JS, and Gistory's tree now passes the shipped leg against its own budget and rule overrides.
- An external app with `docs.enabled: false` keeps its own docs nav: `check-nav` no longer grades `docs/_data/nav.yml` against coreforge's permalinks, and `update` no longer adds the docs deploy workflow back.
- `check-profile` no longer requires an external app to duplicate the shell's `/`, `/terms` and `/privacy` routes in `site.config.js`; the app's own route table stays authoritative, and the profile name is still validated.
- Added the dashboard-style nested app (`web.root: 'web/dashboard'`) to the web-root fixture, alongside the Gistory-style root app, so both adoption shapes are held by the battery.
- `check-nav` leaves an external app's nav vocabulary alone, because its route table lives in the app's own `ssr.config.js` (the same seam `check-profile` already honors).
- `build` prechecks/installs every declared app root, not only the first, and `check` names the `web apps ... -> ...` fleet in its external skip line.
- A living-docs and template pass removed claims that no longer matched the tree: the bundle reads its generated identity view rather than `site.config.js` directly; app adoption documents `web.apps` for several roots; `check --all` reports 51 gates (1 skip); the `check-contrast` description no longer fixes the surface count; `MANIFEST.md` no longer calls `web/public/robots.txt` a sync output or pins freestruct at 1.2.0; the docs-deploy path filter, release-step `lint:pins`, and release-lane role wording match the workflows; the adopter template says "bakes the 404" instead of the retired repair step; the root CHANGELOG says coreforge rather than flowforge; and the landing's five-step path matches the shared How page. The root `package-lock.json` version now follows `package.json` at 1.10.5.
- **Generated `docs/freestruct.config.yml` is prose-safe** (`lib/sync.mjs`): the JSON-LD maintainer block emitted `- "@type": Person`, and a tree whose poststruct config audits `docs` (`language.textDirs`) treated the two straight quotes as prose and failed its shipped leg after `coreforge sync`. The key now uses YAML single quotes (`'@type'`), which parses to the same field and stays out of the prose rule.
- **`coreforge build` names a missing app root before npm runs** (`bin/coreforge.mjs`, `lib/build.mjs`): `sync` already refused a missing `web.root`, but `build` could run first and report the app directory as "has no package.json". It now fails with `web root "nope" does not exist as a directory` before prebuild hooks or npm start.
- `publish declare` no longer overwrites a tree's `release.refuseZero` with `false` when re-rendering the lane. It preserved neither the config value nor the gate: every declaration erased a 0.x refusal, and the rendered lane shipped without it. The flag is now left alone unless an explicit caller changes it, and the lane reads the value back from the config it just wrote.
- `check-stamp-receipt` skips a tree whose package is not `coreforge` even when it carries a `MANIFEST.md`. A factory that adopted the shell keeps its own manifest and its receipt names the coreforge it installed, not its own package version; the gate read that as a stale shell receipt and failed a truthful tree (monoforge 1.2.1 at coreforge 1.10.5).
- `coreforge blocks` now validates a `--root` tree's identity before it renders, with the same `validateIdentity`/`validateRenderable` rules `sync` uses, so a malformed `docs.host`, a config that exports no object, or a missing token field is refused by name instead of written into a factory's block; a malformed `package.json` is read through the same JSON helper that names the file rather than surfacing a bare `SyntaxError`.
- `--out` now refuses a path that exists as a file with a named error, and `--check` does the same instead of throwing `ENOTDIR` from the directory walk.
- The `blocks` docs now describe `--out` as the root of the rendered tree and point their examples at block-only directories. The old examples sent `docs-shell` output to `.../docs` (producing `docs/docs/`) and `ci` output to `.../.github` (producing `.github/.github/`), so a factory following them could not pass the documented `--check`.
- `build` now refuses a stale theme projection as well as a stale identity view, and `sync --check` grades every target before it reports a view collision, so an app-owned identity view can no longer mask a generated theme the build would ship old (`build: FAIL (the synced theme is stale ...)`).
- `sync` plans every target before it writes one. A custom view collision no longer leaves earlier generated targets rewritten, and a derived surface whose own path or parent is a file is refused by name before anything is written. The app-owned banner guard also covers an external app's default view path (`web/src/...`), where the shell's generated path and the app's own config can coincide.
- `site.config.js` default-export resolution uses key presence, not truthiness, so an explicit `null`/array/scalar is refused by name in every verb instead of masked by the module namespace; `update` rejects a non-object identity and its malformed `web` block before writing; `build` refuses a stamped tree whose identity file vanished instead of building a fixture shell.
- `--root`/`--dir` without a value are usage errors (exit 2) in the CLI and in the shared root resolvers, and the remaining gate CLIs (`docs-gems`, `jekyll-filters`, `discussion`, `changelog`) read `--root` through the same flag reader as the lock, manifest and stamp gates.
- `check-head`, `check-shipped`, `check-performance` and `check-static-profile` refuse a `--dist` that is a file rather than a directory; `check-performance` and `check-static-profile` now accept `--dist` and reject unknown flags; `check-shipped` refuses a malformed `--max-warnings` and non-string `packs` entries, and validates a JS `poststruct.config.js` (`null`, `packs`, `maxWarnings`) by name instead of letting poststruct fail with a stack.
- `check` uses the same normalized identity loader as the rest of the tool, skips shell-only route/shared/apps/theme-boot gates for a docs-only or external web tree, and a fleet's performance gate skips a dist that is not built while the head/shipped/static gates still fail an explicitly missing one.
- `check` keeps its config-only gates awake on an external or docs-only tree. T380 grouped them with the web-source gates and silently retired two laws that do not read the app's source: the shared-page Liquid check (a page both halves render) and the app-roster order check (which reads `site.config.apps`). Both run again, and the app-roster gate now wakes on a declared roster even when the app owns its menu at another path, with external-app regressions in `tests/web-root.test.cjs`.
- `create` and `publish declare` refuse a value flag with no value instead of consuming the next flag. `create --name --url https://x --repo o/x` used to read `--url` as the name and report "two destinations" for the URL; `publish declare --publishes` fell through to "no publishers". Both now exit 2 with `--flag needs a value`.
- `publish declare` names a malformed `release.config.json` on the write path (`release.config.json: not valid JSON - …`) instead of printing a bare `JSON.parse` message. It also renders the lane before writing either the config or the lane, so a refused declaration leaves the tree exactly as it found it.
- `update` reads a site's `package.json` / `web/package.json` through the named JSON reader: a truncated manifest is `web/package.json:2: not valid JSON - …`, not a `JSON.parse` stack out of `mergePackage`.
- The island registry (`web/src/AppIslands.jsx`) is site-owned. It says "register your island components here", but the classifier read it as a shell file, so `update` could treat a site's island table as a shell edit (and replace it). The engine (`web/src/islands.js`) stays shell-owned; only the registry moves.
- `coreforge app plan`/`app add` no longer require `web/src/AppIslands.jsx` for an external app. An external app owns its client island registration; the plan reports that as a warning and writes only `site.config.js` and the provider lock. Shell sites keep the lazy registry write.
- `lib/islands.mjs` now reads registry names through its property parser instead of a line regex, so a commented-out key (`// 'old': ...`) or a key-shaped string inside a loader is neither counted nor treated as a duplicate. `check-islands` and `app add` share the same read.
- `lib/template.mjs` protects the `coreforge:` namespace, so a stamped docs page keeps `coreforge:islands` instead of rewriting it to the adopter's name.
- An integration id can no longer shadow a layer namespace (`coreforge`, `site`, `prestruct`, `freestruct`), even when its descriptor names the reserved id. Provider descriptors refuse unknown keys, so a `require` typo cannot be silently ignored.
- `app plan` no longer calls two providers' same local island name a collision; the registry key is namespaced (`one:booking`, `two:booking`), and only an already-owned key is refused. `app add` reconciles a hand-declared integration's registry and lock, removes islands the descriptor dropped, refreshes an island whose entry path or source changed, and `check-integrations` now compares the lock's island receipt and the registry entry it names.
- `app health --base` refuses a non-absolute URL instead of throwing out of the URL parser. A recipe provider plan resolves before its host tree exists (the hook is reported as `missing`, not faked).
- `web.apps` refuses overlapping app roots (including a root app at `.` beside another root), so one app cannot be built and audited twice.
- The config-span lexer now finds a quoted top-level key, so `app add` can edit a JSON-shaped `site.config.js` without rewriting its formatting.
- `app add` refreshes a hand-declared provider's registry entries when its source changes and no lock receipt exists; the lock and island imports follow the new source instead of keeping the old package path.
- `app remove` clears every registry entry under the provider's namespace, with or without a lock receipt; a hand-declared provider no longer leaves a stale island that `check-islands` cannot attribute.
- The island registry lexer no longer lets the last property on a single-line `AppIslands.jsx` swallow the object's closing brace, so `app add` and `app remove` keep a one-line registry valid.
- `check-integrations` compares the whole island receipt in `coreforge.providers.lock.json` (id, local name, and import path), not only the namespaced id. A lock that still points at an old provider source now fails at cause and names `coreforge app add` as the fix.
- **The vendored backstruct was a grammar behind, and it kept passing.** `bin/backstruct.mjs` is a copy taken when the tool had seven gates; the copy carried no `rename`/`key`/`alias` field rules, so `npm run back` passed over a ledger the current grammar refuses: `lane-default` and `routes-derive` are `kind: "key"` moves with no `migration`. Re-vendored from backstruct 1.1.0, both entries name the code that reads the old shape (`lib/update.mjs`), and a battery test asks the vendored source for a rule per kind this repo's `back.json` declares.

### Security
- **Docs search no longer writes free text into `innerHTML`** (`docs/_layouts/default.html`): the query was concatenated into the "Searching for ..." and "No results" markup, so a crafted search string could inject HTML. Status text and result titles now use `textContent`; result URLs are resolved and restricted to the docs origin over http(s); pagefind's excerpt is reduced to its `<mark>` highlight before it is inserted.
- **Shared Markdown refuses unsafe link schemes** (`web/src/components/markdown.js`): `[x](javascript:...)`, `data:`, protocol-relative `//host`, and other non-navigable schemes render as `#`; http(s), mailto, tel, root-relative, fragment, and relative links still render. This closes the one raw-HTML path in the dependency-free renderer even though shared pages are site-owned prose.
- The generated publish lane no longer trusts a release config value as shell syntax. `cratesPackage` must be a Cargo package name (letters, digits, `-`, `_`): a `release.config.json` value such as `x'; echo PWNED; #` used to render both a broken `SEL='…'` line and an unquoted `cargo publish -p …`. Environment names are held to the characters GitHub environment names actually use, because they land inside a `${{ … }}` expression.

## [1.10.5] - 2026-12-24

### Changed
- **The family engines move together** (prestruct `1.8.0`, poststruct `1.7.0`, packstruct `1.2.0`, freestruct `1.7.0`): the four pins the battery runs were a minor behind. prestruct 1.8.0 holds the identity to `site-identity` 1.0.1 and adds no engine change for a shell that reads the identity through the derived `ssr.config.js`; poststruct 1.7.0's `audit` and packstruct 1.2.0's `lint` both take every root a tree has (a monorepo's built dirs, a monorepo's packs roots) instead of silently reading the first one; freestruct 1.7.0 validates the identity through `site-identity` at load, so a credential-bearing `url` or an empty `description`/`author` is a fatal config error in the docs lane rather than a silent join into every canonical. The docs lane's reusable-workflow SHA moves with its version input (`b8abfbd` -> `55c6f39`), the adopter manifest takes the poststruct/packstruct pins, and the `MANIFEST.md` prestruct row is corrected - it read `^1.3.0`, a family floor, while the tree had been resolving `1.7.0` since that bump.
- **A tier-3 receipt on the shipped tree**: `coreforge check --all` runs 44 gates with no failure (the default `check` skips 15 of them), and `doctor` reports 51 gates / 1 skipped / 0 fail. Both are recorded here because the release is the first cut since the tier-3 battery last ran whole.

## [1.10.4] - 2026-12-22

### Added
- **`build.postbuild`** (`lib/build.mjs`): a list of commands that runs after `npm run build:web` and before the head/shipped-tree audits, so an adopter can generate an asset from the built tree - a service worker bundled over the `public/` copy, an asset manifest, a search index. `prebuild` cannot do it (the build that produces what it reads has not run, and a write into `dist/` is overwritten by the copy that follows), which left those adopters patching their `build` script around the orchestrator (issue #465). A failing hook is a named `build: FAIL (<cmd>)` carrying the command's own status; the template and the dogfood declare `postbuild: []`, so a tree that does not use it builds byte-identically.
- **`coreforge release cut <version>`** (`bin/coreforge.mjs`, `lib/changelog-fragments.cjs`): the changelog half of a release - date the section about to ship, fold `changelog.d/` into it, leave an empty `[Unreleased]`, and carry prose already written there so a tree that predates the fragments still cuts cleanly. It is idempotent (a second run at the same version writes nothing) and it never touches the version surfaces, which the protocol keeps in one commit by hand.
- **`changelog.d/` in the README's box contents.** The fragment convention, `release cut`, and `check-changelog` shipped without a row in the table that lists what the box carries.
- **`check-docs-headings`** (`lib/gates/check-docs-headings.cjs`): one H1 per docs page, counted on the projected page. Every page under an aggregated docs mount once served two H1s with the same text - the projection minted `# title` in front of a source page that already opened with its own - and it shipped through twelve passing `docs-packages` tests and a release, because nothing on the docs half counted headings (poststruct grades "one h1" on the web half's `dist/`). The gate reads `docs/`, so it grades what the reader gets: a package fragment with no H1 is legitimate (the projection supplies one from `title:`), while zero or two on a projected page fails by `file:line`. It is fence-aware (a `#` in a bash block is code, and the shell's own pages carry several), counts a setext underline and a raw `<h1>` as headings, and skips Jekyll's `_`-prefixed directories. Tier 2 (`coreforge check`), and in `lint:docs`. `tests/check-docs-headings.test.cjs` covers eleven shapes plus the dogfood.
- **The app adopter's edge half is a documented, tested boundary** (`lib/ownership.mjs`, `DEPLOY.md`, `tests/app-boundary.test.cjs`): `functions/` and `migrations/` are now classified site-owned, so `update` never reports a conflict for product code it did not stamp, and a test holds the rest of the contract - a stamped tree carrying `functions/api/health.ts` and `migrations/0001_init.sql` passes `check --all` with no gate naming either file, and the build audits read `web/dist` only, so `/api/*` is never prerendered. DEPLOY.md names the static-output + functions-sibling split (the `_routes.json` include, the absent SPA fallback, the CSP's `connect-src 'self'`, `wrangler pages dev` for preview) and states where a schema runs: the adopter's own lane, never `coreforge build`. No scaffold changes for a static site (issue #466).
- **`check-head` grades mixed content** (`lib/gates/check-head.cjs`): a baked page that fetches an asset over `http://` now fails by `file:line`. A browser blocks active mixed content outright and upgrades or blocks passive content, so the build stays green while the feature silently dies in production - and nothing in the chain compared the shipped HTML with the scheme it is served over (coreforge#444). The leg stays on fetching attributes (`src`, `srcset`, `poster`, `data`, and `href` on a `<link>` whose `rel` fetches, on `<image>` and on `<use>`), so outbound `<a href="http://...">` links, `<link rel=canonical>`, XML namespace URIs, `data:` URIs and commented-out tags are not refused. Three legs in `tests/head.test.cjs`; the dogfood's own build passes unchanged.
- **`check-shared-pages` refuses Liquid in a page both halves render** (`lib/gates/check-shared-pages.cjs`): `web/src/shared/*.md` is one body projected into two renderers, and only one of them has a template engine - the landing prints `{{ site.title }}` and the docs lane evaluates it, so the halves disagree silently in both directions (coreforge#445). Fences are refused as well, because Liquid runs on the raw file before markdown and the obvious fix (wrap it in a fence) is the one that does not work; the message names the two ways out (move the page to `docs/`, or write the braces as HTML entities). Eight legs in `tests/shared-pages.test.cjs`, including the fence case and the dogfood. `AGENTS.md` rule 11 names the gate.
- **`web: { mode: 'external' }`** (`lib/ownership.mjs`, `lib/sync.mjs`, `lib/update.mjs`, `bin/coreforge.mjs`, `lib/identity.mjs`): an app that brings its own web half - entry, layout, routes, `index.html`, vite config, `ssr.config.js` adapter, paper token, boot script, manifest - adopts coreforge for the identity, docs, publish/release lanes and the output audits without the shell replacing or judging its shell. `update` reports no conflict for any `web/` file it did not generate and drops them from the receipt, `needs:` stays silent (the seam list is derived from the shell's import graph, which cannot describe an unseen entry), `sync` stops writing the three web projections while still writing the identity view and token projection the app imports, and `check` names the skip on its own line before running the identity, docs and output gates. `web.mode` is validated as `'shell' | 'external'` and `create` always stamps `'shell'` (issue #464). The template and the dogfood declare `mode: 'shell'`, so nothing changes for a landing site.

### Changed
- **The brand census runs in a plain `check`, and it no longer reads an external web app.** It sat in tier 3, so an adopter's stamped CI (`coreforge check`, no `--all`) never ran the rebrand law while this repo's own `check` script did - the dogfood graded by a rule its adopters were exempt from, which is the shape `tests/gate-registry.test.cjs` exists to refuse (`check-profile` was the first one). Measured before moving it: 38ms on this tree, and a freshly stamped tree passes it cold (21 structural surfaces, 4 literals confined to `site.config.js`). The `when` gains `!externalWeb`, the guard every other gate that reads `web/src` already carries - in that mode the app is the site's own, and its brand belongs there, so the census read a legitimate hardcode as drift. A test plants an identity literal in a fresh stamp's `Nav.jsx` and proves plain `check` fails on it (it fails at tier 3, passes at tier 2).
- **An entry is a file, not a line under `[Unreleased]`** (`changelog.d/<name>.md`): one append point makes every second PR `CONFLICTING`, and a merge driver cannot fix a merge the server runs, so a tree that keeps `changelog.d/` writes each entry as its own file and `release cut` folds them into the dated section in canonical type order and consumes them. `check-changelog` refuses a `###` written into `[Unreleased]` and a fragment that is not a type heading plus at least one bullet, naming the file each time; a tree without the directory keeps the old rule and the PASS line says so, so an adopter is not red on upgrade. Transcribed from pipestruct #60.
- **A dependabot web bump keeps its manual `npm run template` step, recorded as a decision** (`AGENTS.md`, issue #428): `templates/site/web/package.json` is generated from the dogfood, so a bump drifts it and reds `template:check` and the determinism test. Automating the refresh needs a `pull_request_target`/`workflow_run` job running branch code or installing a branch lockfile under a declared write token - the one standing credential this rig otherwise refuses (OIDC publishing, SHA-pinned actions, no publish tokens) - and the narrower "render `web/package.json` from `site.config.js`" shape only moves the twin, it does not remove it. The gate already names the command per drifted file, and bumps arrive grouped, so the cost is one command per cycle.
- **The docs footer reads as one row**: it was six anchors on one unbroken line - their only separation was source whitespace, so `© 2026 Creadev.org Terms Privacy npm Web Edit this page` read as a run of words. It is a wrapping flex row now (links left, `Edit this page` / `Last updated` pushed right) on the pack's space tokens instead of the hand-written `48px`/`18px`/`12px`, and under 900px the provenance group drops its `margin-left: auto` so it rejoins the flow.
- **Docs prose rides `--measure`**: `docs/theme.md` defines the token as "the line length a paragraph is allowed" and the landing applies it, but the docs column ran 860px of `--text-11` - about 95 characters a line. Paragraphs, lists and quotes take the token now; tables and code keep the wider column.
- **The docs lane's type rides the pack scale** (`docs/_layouts/default.html`): `h1`/`h2`/`h3`/`body`/`code`/`pre`/`table` and the header chrome were literal px, so a pack retune moved the landing and left the docs behind - the second half of "all the headers look clean". They are `--text-*`/`--leading-*`/`--space-*` now (the one deliberate step is `h2` 20px -> `--text-15` 22px, which gives h1/h2/h3 a real ladder); only the pagefind widget keeps rem sizes because it sizes against the root font. `tests/typography.test.cjs` refuses a bare px `font-size` in the layout.
- **A malformed gate invocation refuses instead of auditing the default tree** (`lib/gate-flags.cjs`, 16 gates + `lib/update.mjs`): every gate carried its own `argv[argv.indexOf(name) + 1]`, which read three malformed calls as valid - a flag with no value (`--root` at the end) fell back to the gate's own tree, a value that is really the next flag (`--root --dist`) resolved to a directory named `--dist`, and a typo (`--distt x`) was ignored, so the default tree was audited and reported clean. One shared reader now refuses all three (exit 2, naming the flag), and the documented direct-invocation gates (`check-head`, `check-shipped`, `check-theme-pack`, `check-tokens`) refuse an unknown flag by name. `tests/gate-dist.test.cjs` +1 holds the three shapes.
- **A YAML scalar that looks like a number now comes back a string** (`lib/shared-pages.mjs`): `yamlStr` quoted booleans, `#`, colon-space and leading indicators, but left `1.10` unquoted, so the docs lane's Psych read it as the number 1.1 (a version rendered as a different version); `0123` became 123, `1e3` 1000, `0x1f` 31, `.inf` Infinity, and Psych reads `2024-01-01` as a Date. Every shape a YAML resolver claims is quoted now, and the round-trip test asserts the type, not just the rendered text.
- **The docs half's tokens resolve** (`tests/docs-tokens.test.cjs`): `check-tokens` and `check-theme-pack` guard the landing; the docs layout reads ~40 tokens with nothing behind it, so a pack that dropped one left an invalid declaration the browser silently drops. The test holds every `var(--x)` in the layout against each pack (the layout's own aliases count as declared), and refuses a hardcoded colour in the layout.
- **`build` refuses a stale identity instead of shipping the old site** (`lib/build.mjs`): the probe printed a WARN before sixty lines of vite output and then built anyway, so the last line a reader saw was `SHIPPED: PASS` while the old name went to production. It now refuses before doing any work (`--allow-stale` builds it deliberately, and repeats the warning after the gates). Scoped to the drift line on `web/src/site.config.js`, so a tree that does not import the synced surface (an app adopter, a docs-only half) is untouched.
- **A read-only `update` reports futures, not facts** (`lib/update.mjs`): `update --check` printed `updated: web/src/components/Nav.jsx` and wrote nothing. The header now names the mode (`check`/`dry run`: nothing is written), the mutation keys read `would update`/`would add`/`would merge`/..., and the run ends with the command that writes them.
- **A tree that declares no publishers is a verdict, not a declare typo** (`lib/publish/render.cjs`, `bin/coreforge.mjs`): `create` stamps `publishers: []` on purpose ("no release lane (no publishers declared)"), and `publish declare --check` on that tree failed with the DECLARE advice ("pass at least one") - a red mark on a tree the tool itself stamped, phrased as an instruction for another verb, while `laneFor`'s own `null` branch sat unreachable behind a throw. A declared empty list now reads as data: `--check` PASSes and names what it checked when no lane is on disk, and FAILs when a lane is there (it would publish what the tree never declared). The `--publishes ''` typo guard is untouched - that caller asked for a lane and handed it nothing.
- **MANIFEST.md stops claiming to be a complete index** (coreforge#483): the header said every file in the rig was either an extraction or a glue file and that the table named which, "at which SHA" - while 13 of the 42 `lib/gates/check-*.cjs` gates and 18 `lib/*.cjs|mjs` modules had no row at all, so a reader could not tell an unlisted module from an unaudited one. The header now claims what the table is: the receipt ledger for what an adopter diffs against (extractions, pinned engines, and the files whose provenance decided a bug), with the gate inventory pointed at the `legs` table in `bin/coreforge.mjs` and AGENTS.md's layout block. Every row that exists stays a promise; the silence is no longer a promise nobody kept.
- **The display type is drawn, not inherited: the shell now ships its face and the pack names it** (`web/src/styles.css`, `docs/_layouts/default.html`, `web/src/themes/default.css`, `packs/public/coreforge-ledger/theme.css`, `lib/theme-pack.mjs`). Every stack named `Inter` first and nothing ever loaded it, so each machine drew its own fallback - the 800-weight hero came out wide and slab-like on DejaVu and fine on SF Pro, which is why every family site inherited the same chunky lander look. Now: `web/public/fonts/inter-var-latin.woff2` (Inter Variable, latin subset, 48 KB, SIL OFL with its licence beside it) ships in both lanes and is preloaded; `--font-sans`/`--font-display`/`--font-mono` and `--leading-display` are pack tokens, so the layout writes no stack and a pack can swap the display face; `theme:check` refuses a pack that drops a face token the layout reads. The display scale is retuned from a poster to a headline - hero 620/`-0.03em`/`1.06`, section and CTA 640/`-0.02em`, the thesis band 560 with balanced wrapping, and the docs `h1`/`h2` and brand wordmark follow. `tests/typography.test.cjs` holds the tokens, the byte-identical lane copies and the weights.

### Fixed
- **A build hook that is not a list of commands is refused by name**: `postbuild: 'node scripts/sw.mjs'` (a string) iterated its own characters and ran `n`, `o`, `d`… reporting the first missing binary. `prebuild`, `postbuild`, `check` and `verify` are now checked as arrays of non-empty strings before any leg runs.
- **`coreforge check` now probes the derived surfaces first** (`lib/gates/check-sync.mjs`, tier 1): `check` is the verb a CI lane copies, and it graded a tree whose `site.config.js` had been edited without a `sync` against the OLD identity - the web bundle imports `web/src/site.config.js` and the docs lane reads the generated `_config.yml`, so a stale tree shipped the previous name, nav and URL in silence. `doctor` and `build` probed it and the stamped lane runs `sync --check` beside `check`, so the hole was only in a hand-rolled lane that copied the documented verb alone. The leg spawns `sync --check` itself rather than restating its rules, so the gate and the writer cannot disagree about what "current" means, and it prints `SYNC: PASS (the derived surfaces match site.config.js)` or `SYNC: FAIL (N drifted file(s) - run `coreforge sync`)` with each drifted file named. The shell's own `check` chain runs the gate in place of the bare `sync --check` call.
- **The CLI page's `check` and `doctor` sections say what the code does.** `check`'s gate list read as the whole set and named nine gates, two of which - the birth-gate and the brand census - are `--all`-only, so the page promised a law a plain `check` never runs. The paragraph now describes the three tiers, names the eight `--all` gates, and says a gate whose surface is absent reports the skip on its own line. `doctor`'s failure list called a stamp receipt from another version a failure; it is an `UPDATE:` notice, the failure is an unreadable receipt, and an identity that cannot load stops doctor before the gates (`doctor: FAIL (coreforge_bad_site_config: ...)`, exit 1) while one that loads but does not validate is the gates' verdict (`site.config.js is invalid (N error(s)) - the site gates cannot run`).
- **The CLI page counts its release verbs.** `release cut` made the ladder four verbs, and two surfaces still said three: `docs/shell-cli.md`'s opening ("seven site verbs, three release verbs, and one prose tool") and `AGENTS.md`'s layout block, which listed the release verbs without it. Both name the four the help table prints - `verify-release`, `release cut`, `release-notes`, `lint-packs` - and the prose tool beside them.
- **A re-stamp follows the tree's own profile** (`bin/coreforge.mjs`): `create` never clobbers `site.config.js`, so re-running it in a stamped tree keeps the identity it finds - but the file plan came from the flags alone, and a second run with no `--profile` stamped the default landing web half into a docs-only tree whose config said `docsOnly: true`. `check` skips the web gates on that flag, so nothing graded the contradiction. A re-stamp now reads the config's `profile` and stamps that plan, and a caller who names a different profile is refused before a file is written, naming both and the two ways out (`coreforge update`, or delete `site.config.js` to stamp fresh). One leg in `tests/cli.test.cjs`.
- **`release cut` folds into a section that already exists** (`lib/changelog-fragments.cjs`): a dated section can be there before the cut - a hand-written release entry, or a tree that predated `changelog.d/` - and `cut` answered "already" and folded nothing, so a release body shipped without every open fragment while the gate stayed green (2026-12-19: twelve fragments against a section dated three days ahead). The section is now re-dated to the cut and the open fragments are folded into it, prose already there is kept, and with nothing open the run stays the no-op idempotence requires. `lib/release-notes.cjs` refuses a body while `changelog.d/` still holds a fragment and names the fix, so the release object cannot be minted from an incomplete section. Two legs in `tests/changelog-fragments.test.cjs`.
- **`release cut` keeps what it was given**: a CRLF changelog stays CRLF, the compare-link footer is not folded into the release it follows, a first cut links the tag instead of `vnull`, an entry written with the wrong extension is refused instead of silently never shipping, and `--root`/`--dir` select the tree instead of being read as positionals.
- **A fragment with no `CHANGELOG.md` to fold it into is refused**: `check-changelog` used to SKIP such a tree, so an entry could sit in `changelog.d/` shipping never, with the battery green until someone ran `release cut`.
- **Three counts a page remembered, and the CLI disagreed with**: `coreforge --help` lists seven site verbs; the landing said five, its `site.config.js` blurb said six, and the style guide said the pack ships four schemes while it ships five. `web/src/words.js` spells a count from the live list (`VERBS.length`, `SCHEMES.length`), the landing gains the `publish declare` card it was missing, and the CLI page names the two tools it ships (`prose`, `lint-packs`) instead of one.
- **Three docs gates audited the toolchain**: `check-docs-frontmatter`, `check-docs-links` and `check-docs-style` walked `docs/` with a hand-written three-name skip list, so a tree that ran the documented `bundle install --path vendor/bundle` had 49 gem READMEs audited as site pages (`addressable`'s CHANGELOG: "no frontmatter block"), and `docs/_site` was one build away from the same. They read `lib/skip-dirs.cjs` - the list every other walker in the tool already uses - and skip Jekyll's `_`-private directories, as the heading walk did.
- **A path-less `--docsUrl` means the origin root** (`lib/scaffold.mjs`): the derivation fell back to `/{slug}` when the answer carried no path, while `docs.url` stayed exactly as written - so the identity refused the pair it had just built (`docs.url must be docs.host + docs.baseurl`) and docs on a subdomain root (`--docsUrl https://docs.example.com`) could only be stamped by also passing `--docsBaseurl ''`. A `--docsUrl` now names the whole mount as its own comment promised: origin is the host, path (empty included) is the baseurl. One leg in `tests/cli.test.cjs`.
- **`doctor` refuses an invalid identity in its own name** (coreforge#482): the verb loaded `site.config.js` without validating it, so a config that parsed but was incomplete fell through to the gate runner, which refused as `check: FAIL (site.config.js is invalid ...)` - a verb the reader never typed - and `doctor` then printed "derived surfaces are stale - run `coreforge sync`", advice the broken identity makes impossible, over a count of gates that never ran. `doctor` validates first (the `{ validate: true }` flag exists for `build`, which reads one field and must not be refused for the others; `doctor` reads them all) and the gate runner takes the caller's verb, so every line it prints names the verb the reader typed.
- **A fresh stamp gets its changelog graded**: `create` writes `release: { publishers: [] }`, and `check-changelog` treated that as an unreadable declaration and skipped - so the one file every new site is handed was the one file nobody graded, and the SKIP pointed at a lane gate a publisher-less tree never runs. An empty publisher set now grades the root package's notes; a declaration that is actually wrong is still the lane gate's to name.
- **An audit that graded nothing no longer reports PASS, and an explicit `--dist` must exist** (`lib/gates/check-head.cjs`, `lib/gates/check-shipped.cjs`, `lib/gates/check-language.cjs`, `lib/gates/check-test-reach.cjs`, `lib/check-prestruct-pins.cjs`). Two false greens: (1) `check-head`/`check-shipped` with a `--dist` that does not exist printed `SKIP` and exited 0, so a typo'd output path - the documented a-la-carte call for a tree whose generator is external - audited nothing and stayed green; an explicit `--dist` is now a claim that fails when the directory is absent, while the derived default still skips before a build. Their messages also print the absolute path when the directory is outside the audited tree (`../../../tmp/x` named nothing). (2) The language gate, test-reach and prestruct-pins gates printed `PASS (0 ...)` when they read zero input - indistinguishable from a clean tree, and identical to what a moved path produces; they now `SKIP` with the reason. `tests/gate-dist.test.cjs` and `tests/gate-vacuous.test.cjs` hold both shapes.
- **An `http://` identity is refused** (`lib/identity.mjs`): `url` is the base every absolute URL is baked from - canonical, `og:url`, the sitemap, the docs lane's `site.url` - so an http identity advertises http URLs from an https origin. The tree still built, every gate stayed green, and the only symptom was a search engine handed the wrong canonical (coreforge#444's sibling: that leg grades fetched assets, this one grades the identity those URLs are built from). `url`, `docs.host` and `docs.url` must be https now, reported once per cause rather than three times for one derived answer. Loopback stays legal - `localhost`, `127.0.0.1`, `[::1]`, `*.local` and `*.localhost` (a docs dev server is `docs.localhost`) - because a local Jekyll run is http. `create` validates before it writes, so `create --url http://example.com` stamps nothing. One leg in `tests/identity-contract.test.cjs`.
- **A malformed `package.json` is a refusal, not a Node stack** (`lib/read-json.cjs`): a merge conflict committed into a tree JSON file now reads `package.json:3: not valid JSON - Expected double-quoted property name` in the gate's own voice, where `check-changelog`, `check-discussion`, `check-stamp-receipt` and `release-notes` used to print a `SyntaxError` and four frames of `node:internal`.
- **`check-lock` names the pairs it graded, and the ones it did not** (coreforge#480): a root `package.json` declaring a dependency with no lock beside it printed `LOCK: PASS (0 pin(s) agree with their lock)` - a green that reads as agreement rather than as nothing compared. The gate now lists every pair it opened under `graded:` (the root package and the shell's `web/` package, both of which it has read since #478) and names every pair it skipped and why (`package.json has no package-lock.json - not graded`), and a tree with nothing to compare says `nothing to grade` instead of counting zero pins.
- **`release cut` refuses a version below the newest section** (`lib/changelog-fragments.cjs`): the verb dated whatever version it was given, so `release cut 0.0.1` on a tree at `0.1.0` folded a fragment into a `[0.0.1]` heading above `[0.1.0]` - history out of order, the fragment eaten, and a `CHANGELOG.md` the tree's own gate refuses (`top release heading is [0.0.1], but package.json says 0.1.0`). The cut now compares semver against the newest section and refuses with both versions named, leaving every fragment in place for the cut that can ship; an existing section for the same version still folds idempotently.
- **A `--repo` that is neither `owner/name` nor a URL refuses before a file is written** (`lib/identity.mjs`, `validateAnswers`): `create` validated the url/docs subset plus the answer rules, and the `repo` link rule lived only in the whole-identity contract - so `--repo dhaupin` passed validation, stamped 98 files, and then died in the derived-surface pass with `repo: must be an http(s) URL, got "dhaupin"`, leaving a half-stamped tree whose own `doctor` fails. The answer rule now refuses it in the same pre-write pass with both shapes that work named, and `--repo owner/name` still expands to a GitHub URL.
- **A malformed route path fails at cause**: `ROUTE TABLE` compared `site.config.routes` with `routes.jsx` and reported any mismatch as "missing from routes.jsx" - so a path written `kit` (no leading slash, a path no request reaches) sent the reader to add a route that could never work. The gate now refuses a non-root-absolute path and a path listed twice by name, then compares the two tables.
- **A titled link through the resolver is checked, not refused**: #435 taught the projection to rewrite a titled link, which emits `{{ '/x/' | relative_url }} "Title"`. `check-docs-links` anchored its resolver pattern on `}}`, so the title fell through to the plain-URL branch and the destination was read as `{{` - the writer corrected a link the gate then called BROKEN. The pattern now takes an optional markdown title, and an optional query (`?q=1`), which the writers have always put outside the resolver and the gate has never accepted.
- **The stamped web manifest carries a package name, not the display name** (`lib/template.mjs`, `templates/site/web/package.json`): the blind name pass turned the dogfood's `coreforge-site` into `__NAME__-site`, so `coreforge create --name "Bob's Site"` stamped `"name": "Bob's Site-site"` - capitals and spaces, which npm refuses for a package name (and a tarball name with a space in it). The root manifest already rode the slug token (`__PACKAGE_NAME__`); the web one now rides it too, so the same stamp writes `bob-s-site-site` and a one-word name keeps the `acme` / `acme-site` convention. The file is site-owned, so `update` never rewrote it: a tree stamped before this fix keeps the old name until the site edits it. `tests/create-package-name.test.cjs` proves both shapes and that the identity itself is untouched.
- **The generated surfaces keep what they were given**: three writers quietly changed their input. `unwrap-prose` returned a CRLF file with mixed endings (and `--check` never converged on it); the YAML writer let `Ship #1 faster` through unquoted, so YAML read the description as `Ship` and a page titled `No` as a boolean; the prose link writer stopped at the space in a titled link, so `[Why](/why/ "The why")` kept a root-relative href that renders dead on a project-path site while the strict check still passes.

### Fixed: a projected package page served two H1s

A package's `docs/*.md` may open with its own `# heading` - the standalone site
the package was born on had a layout that rendered no heading. The projection
minted `# title` in front of that body regardless, so every page under an
aggregated mount (`/appstruct/security/`, `/appstruct/qos/`, and the rest)
served two H1s with the same text.

The body's leading H1 is now the page heading, and it supplies the front matter
title when the package wrote none. A body with no heading still gets `# title`
from the front matter, which is the shape the shared pages use.

`tests/docs-packages.test.cjs` counts the headings of both shapes.

### Fixed: a release in a packages tree was titled " <version>"

The resolve step reads the name of the package the tag named and writes it as a
step output; the release step titles the release with
`needs.publish.outputs.name`. The job's `outputs:` block never listed `name`, so
the value arrived empty and every release in a packages tree was titled
`" 1.0.0"`, `" 0.3.5"` - a leading space and no package in it. The block carries
`name: ${{ steps.resolve.outputs.name }}` now.

`tests/publish-packages.test.cjs` runs the resolve step against a two-package
tree, asserts the output the job reads, and asserts the release step spends it.

## [1.10.3] - 2026-12-21

### Fixed: the lane that cuts a package in a packages tree

Six failures in cuts of `@creadev.org/api@0.3.3`, each of which reddened a
tarball that was correct:

- A workspace member's `npm install` installs that member alone, so its siblings
  were absent and the build resolved nothing. The install runs at the tree root,
  and a member tree is detected from `workspaces`.
- `--allow auto` read a `files` glob as a literal prefix (`docs/**/*.md`), which
  matches no tarball path; it now reads the glob's static head (`docs/`).
- A version the registry already holds is an answer, not a failure: a re-run of
  a lane whose publish landed now reports it and moves on.
- The verify job packed a fresh checkout where nothing had built, so a package
  whose `dist/` is built packed an empty one and the served tarball's own
  `dist/` came back as extra. The leg now runs the pre-pack hook the publish ran
  (`prepublishOnly`), in the package, after the install at the root.
- A scoped tag (`@scope/name@1.2.3`) never fired the lane: the trigger's `*`
  stops at `/`. A packages tree now triggers on `**@*` as well as `v*`.
- The release leg compared GitHub's source tarball to `git archive` of the
  release commit while standing in `lib/<name>`: one listing was package-rooted
  and the other repository-rooted. It runs from the root now, and the tarball is
  narrowed to `git rev-parse --show-prefix` for anyone who runs it elsewhere.
- The asset check asked the registry about the checkout's own `package.json` -
  the monorepo's `appstruct@1.0.0` - instead of the package being cut. `--name`
  states the package, and the lane passes it with `--version`.

### Fixed: a staging promotion PR no longer runs the battery twice (T326-CORE-SJG5P, #383)

#339 added a bare `pull_request:` trigger so family PRs got a battery receipt, but the family flow is staging -> main: the PR head *is* staging, which the `push` trigger already covers. One promotion commit produced four runs (two events x the battery and the docs lane), and every job appeared twice in the check list.

Every job that runs on a pull request now carries the guard from #383: it skips when the head is *this* repo's `staging`, and keeps running for a fork whose branch happens to be called staging (`head.repo.full_name == github.repository` is part of the test). The push run on staging is the receipt for that commit, so branch protection still sees a `battery` success for the SHA. Applied to the dogfood's `test.yml` and `docs-deploy.yml`, the stamped adopter `test.yml`, and the hand-kept site template `docs-deploy.yml`.

### Fixed: a tree-local publish connector is refused by name, not promised (T325-CORE-WZYCZ, #405)

`labs/prd-multi-registry-release-lanes.md` said a tree "may ship `publish/<id>.cjs` ... held to the same contract", and `lib/publish/index.cjs` repeated it. Nothing loaded one - not the renderer, not the lane gate - so the promise misled twice. The trust boundary is the reason it stays retired: `check-release-lane` runs in every adopter's checkout, and a gate that `require`s adopter code is a different gate than one that reads files.

The refusal now carries the answer. `coverage()` takes the tree, and when `publish/<id>.cjs` exists it names that file as not loaded and points at the shell's own path; without one it names `lib/publish/<id>.cjs` directly. `check-release-lane` passes its root, `docs/connectors.md` says the same where a reader with such a file looks, and the PRD no longer promises a seam that does not exist.

### Fixed: `check` runs the two gates that lived beside the table (T324-CORE-HK67J)

`coreforge check` is documented as "the verb CI calls", but its gate table only globbed `lib/gates/`: `lib/check-action-pins.cjs` (a floating GitHub Action ref) and `lib/check-prestruct-pins.cjs` (a prestruct pin below the family floor) never ran through the verb. A tree with a floating `uses:` ref passed `coreforge check` and failed `npm run check`, so an adopter who wired CI to the documented verb got a green check on a tree the battery refuses. Both are now tier-3 rows, which is where the receipts live: `check --all` runs 48 gates and the sets agree.

The prestruct gate also read `argv[2]` blindly, so the `--root <tree>` that `check` passes resolved to a path named `--root` - the walk found nothing and it passed with 0 declarations on a tree it never opened (the same wrong-tree class as `check-prose`). It takes `--root <dir>` now, refuses a missing value, and refuses a path that is not there. A new leg in `tests/cli.test.cjs` fails when a `check-*.cjs` on disk is missing from the table, so a gate cannot be added without the verb seeing it.

### Fixed: a flag a verb does not take is refused, not ignored (T323-CORE-YX5H4)

`create` refused a flag it did not know, by name, with the list it does know. Every other verb took the typo and exited 0, which reads as "the flag was understood" - `check --strict` ran the whole battery, `sync --dry-run` rewrote the derived surfaces, `update --write` drifted the tree, and all three reported success. For an agent driving the tool the exit code is the answer, so this was the one input where it lied. One guard now sits before the dispatch and reads one table of the flags each verb takes - parsed by the verb, forwarded to a lib script, or read by a gate it runs - and answers `coreforge <verb>: FAIL (unknown flag: --strict)` with a near-miss hint and the flags that verb does take, exit 2 like every other usage error. `create`'s richer refusal is now that same guard (its flag table is also its parser's answer map, so the two cannot disagree). `--` ends the flags, which also fixed `prose`: `unwrap-prose` read a forwarded `--` as an unknown flag and refused a legitimate call.

## [1.10.2] - 2026-12-21

### Fixed: a packages tree renders a lane GitHub accepts

`release.packages` put the package directory in the publish job's
`defaults.run`, read from `steps.resolve`. A job default may not read a step's
output, so GitHub refused the whole file ("Unrecognized named-value: 'steps'")
and the lane never ran - not on a tag, not by dispatch. The directory now rides
each step that runs a command, which is where the context exists; the step that
reads every `package.json` stays at the root.

## [1.10.1] - 2026-12-21

### Fixed: the post-publish ladder outlasts npm's processing, not just its CDN

`v1.10.0` published, created its GitHub release, and then failed `verify` after
60 polls over 354s - the registry indexed the version about eleven minutes
after `npm publish` reported success. The packument budget now defaults to 150
polls (15 minutes) and the tarball's to 80 (8 minutes, matching the CDN window
the code already documented). Both stay overridable, and the failure message
still names the knobs.

### Fixed: a description with a colon-space broke the projected page's YAML

`docs-packages` and the shared-page projection carried an older `yamlStr` - the
one that only quoted when a value failed a permissive character class, so
`description: Paths, headers, and the WAF: what each returns` went out unquoted
and YAML read the `: ` as a nested mapping. The page then failed the frontmatter
gate with no way to fix it: it is generated. All three writers (`sync`,
`shared-pages`, `docs-packages`) now share the hardened scalar writer `sync`
already had.

## [1.10.0] - 2026-12-21

### Docs: DEPLOY's two-lane paragraph matches the lane it describes (T322-CORE-VT5VK)

Same correction as `docs/release-lanes.md`, one file over: the runbook said "`publish.yml` publishes to the registries; `release.yml` mirrors what it shipped and can be re-run on its own". A stamped tree has one `publish.yml` with `publish` -> `release` -> `verify`, `needs:`-chained, and a dispatched re-run is what re-attaches assets and rewrites the notes. The section heading "Edge functions: documented, not shipped" is "Edge functions: if your project needs one" - the facts under it are unchanged and still worth reading before wiring `/api/*`.

### Docs: the release pages describe what ships, not what is missing (T321-CORE-0Z1S9)

A page that says "not shipped yet" is a page that has to be edited on release day, and until then it reads as an apology. Both release pages now state the shipped behavior in one voice.

- `docs/connectors.md`: the "Local connectors" section is gone (the shell curates four connectors; a fifth is a module in `lib/publish/`). The refusal it carried is a behavior worth knowing, so it moved into the add-a-connector flow - an uncurated id is refused at render time with the list the registry knows, which is what names a typo. The "**Status.** Shipped today:" paragraph is now "**What this page describes.**", and the one "for now" in it is gone.
- `docs/release-lanes.md`: the opening states the layout the stamp writes - `publish`, `release` and `verify` in one `publish.yml`, chained with `needs:` - instead of naming a `release.yml` that a fresh tree does not have. The two sections are `## publish: the cut` and `## release: the mirror`, the re-run paragraph describes a dispatched re-run of the lane (the publish job skips a served version, the mirror re-attaches), and the closing paragraph states the shape the gate reads rather than a split that "lands" later. The frontmatter description loses the `release.yml` name with it.

### Docs: the CLI page's exit code and doctor's list of failures (T319-CORE-KW4AP)

Two checkable claims in `docs/shell-cli.md` did not survive being run.

- `publish declare --check` was documented as exiting 2 when the lane differs. It exits **1** (`process.exit(1)` on the first differing line, which it names); 2 is the other refusal - a declaration the renderer cannot read (an unknown registry, no publishers). A script branching on the documented code branched wrong.
- `doctor`'s "It fails on any of these" listed four things; the help text and the code carry six. The publish lane (`LANE:`) and the stamp receipt (`check-stamp-receipt`) were missing from the list, so a red doctor had two causes the page never mentioned.
- The table above it was headed "The release verbs (called by the stamped `publish.yml`)" while carrying `prose`, whose own row says "Not called by a lane". It is "The release verbs, and the prose tool" now.

### Docs: `release-lanes` says the lane is one file before it describes two (T318-CORE-6THSC)

The page opens "Two workflow names, two jobs, no overlap. `publish.yml` is the only file that publishes ... `release.yml` runs after it" - and then, forty lines down, admits the shell's lane is the combined shape. A stamped tree has one `publish.yml` with `publish`, `release` and `verify` chained by `needs:`, and `check-release-lane`'s own comment says it assumes that shape. An adopter reading the top went looking for a `release.yml` no stamp writes.

- The opening now states the shipped shape before the roles: one file, three jobs, chained with `needs:` - the two-file split is the PRD's target.
- The gate's registry list gained the fourth registry it actually matches: `docker.io` (`REGISTRIES` in `check-release-lane.cjs` carries it; the page named three).
- The closing paragraph no longer says "the connector work splits it in two" - the connector work landed; what has not is the split into two files, and it now says so.

The rest of the page was checked against the code and holds: `--pypi --name x` really stops with `--pypi expects a value, got --name`, and `release.binProbe: false` really renders `--no-bin-probe` into the verify step.

### Docs: `connectors` stops promising a tree-local connector (T317-CORE-8659V)

The page's "Local connectors" section described a feature as shipped: "a tree can ship `publish/<id>.cjs` ... `sync` renders it like a built-in". It cannot. `lib/publish/index.cjs` exports four built-in descriptors and `render.cjs` reads that list and nothing else, so a declared id it does not carry is refused - with or without the file.

- The section is now "A connector the shell does not ship": the four the shell curates, the exact refusal (`maven: no connector in lib/publish (known: npm, pypi, crates, docker)`), and the tree-local shape named as the PRD's plan rather than a behavior.
- The contract's `id`/`registry` bullet named three registries while the page documents four; it names `npm`, `pypi`, `crates`, `docker` now, and says `registry` is the index's own name (`crates.io`, `docker.io`).
- "one `publish-<id>` job per connector" was wrong for the first one: a rendered lane names it `publish` and only the connectors after it carry the suffix (`publish`, `publish-pypi`, `publish-crates`), which is what `renderPublishLane` emits.

### Docs: the landing's verb table gains `update`, and stops counting four (T316-CORE-V7FBT)

The landing page that sells the shell to "an agent asked to ship a site" said **four verbs**, then rendered five rows, and `update` - the verb that keeps a stamped tree current, and the fifth step of the docs' own adoption path - was in neither. The identity's app-roster blurb carried the same count.

- `web/src/pages/Home.jsx` renders six site verbs now: `create`, `sync`, `build`, `update`, `check`, `doctor`, with `update`'s row naming `--check` (report) and `--adopt` (record the receipt). The prose says "a verb set and a JSON answer file" - the answer file is the only JSON in that sentence, and it really is JSON.
- `site.config.js`'s roster blurb says "six verbs" rather than four, so the family apps menu and the landing agree with the dispatcher.
- The template's landing is hand-kept (`HANDKEPT` in `lib/template.mjs`) and carries no verb table, so a stamped site inherits nothing stale here.

### Docs: the two receipts the docs pass invalidated (T315-CORE-4EN93)

`MANIFEST.md` is a table of receipts, and two of them described pages this release changed. A receipt that describes a page nobody can find any more is the same failure as a stale doc, one layer down.

- **`docs/index.md`'s row** said "body's three instructional sections kept character-for-character". The page no longer has three instructional sections; it describes the set the docs half ships. The row keeps its 2026-10-25 history and records what replaced it.
- **`docs/_data/nav.yml`'s row** now records `/packages/` joining the sidebar with the monorepo axis, and that the template's own menu is checked for reach.

### Docs: the argument pages stop claiming a JSON output that does not exist (T314-CORE-Q77QS)

The two pages that argue for the shell - `why` and `how` - both told the reader the verbs answer in JSON. None of them does: `check`, `doctor`, `sync` and `update` print human lines, `--json` is ignored where it is not implemented, and the only JSON surfaces are `packstruct`'s lint and `verify-release`'s registry reads. A reader wiring CI to the promise would have found out at the first parse.

- **`why.md`** now says what the verbs actually give a CI job: an exit code, and one line per file or gate touched.
- **`how.md`** says what a gate prints - PASS, FAIL, or SKIP with the reason - and that a refusal names a file and a line.
- **`what.md`'s generated-set table** listed nine of the twelve surfaces `sync` writes. `docs/assets/site.css`, `docs/assets/apps-menu.css` and `docs/_data/nav_packages.yml` (written only when `docs.packages` is declared, now linked to the new page) are in it, with the publish lane called out as the same kind of surface with a different owner (`publish declare` renders it).
- **A shared page cannot link to a docs-only page.** The first draft of that link was a `{{ '/packages/' | relative_url }}` filter, which the landing's dependency-free renderer prints literally - `SHIPPED` refused a leaked mustache in `what/index.html`, and a root-relative `/packages/` was then refused as an internal link with no target on the landing, which has no such route. The page now names the reference instead of linking it, and AGENTS.md rule 11 carries the rule.
- **`what.md`'s gate table** read as the whole gate set. It is the ones a new site meets first; `coreforge check` runs the set and `MANIFEST.md` carries the table, and the page says so.

### Docs: the monorepo axis gets a reference page, and the map gets current (T313-CORE-237ZK)

`docs.packages` is the headline site feature of this release and it shipped with no reference page: the argument lived in the release post and the rules lived in `lib/identity.mjs`. A reader who wanted the config shape had to read the source.

- **`docs/packages.md`** (served at `/packages/`, linked from the docs index, the sidebar, the release post and the template) covers the config shape, the defaults (`docs.packages` -> `release.packages`, `mount` -> the directory's basename), the two kinds of entry (declared is a promise, inherited may be empty), the mount rules, the projection and its sibling-link rewriting, the derived `nav_packages.yml`, the `data-section` hook, the refusals `check-docs-packages` makes, and the fact that a tree with no list is unaffected.
- **`AGENTS.md`'s layout block** described a `lib/` from several releases ago: `bin/backstruct.mjs` and `back.json`, `ownership.mjs`, `shared-pages.mjs`, `presets.mjs`, `config-span.mjs`, `skip-dirs.cjs`, `version-census.cjs`, the `stamp`/`needs`/`scaffold` spine and `publish/` were all missing, and `scripts/task_ids.py` - the file every agent runs to allocate a key - was not in the tree map at all.
- **`README.md`'s verify block** said "js-yaml ... is the one runtime dep" (there are two, and `site-identity` is an exact pin), described `npm run check` as five named steps of an eighty-command chain, and called the prerender "3/3" for a site with seven routes. It also now names the node:test spine rather than two of its suites.
- **`docs/index.md`** still called itself "one sample page" and told readers the starter nav "links only pages the shell actually carries (this page and the release-posts index)" - the sentence #392 corrected in `nav.yml` and left standing here. The page now describes the set the docs half ships and the rule that keeps the menu complete.

### Docs: the reference pages name the verbs and the receipt the tool actually ships (T312-CORE-MTZFF)

A pass over the two places a reader looks for the verb list, checked against the dispatcher instead of against each other.

- **`--help` never listed `publish declare`.** The verb has been reachable since 1.0.0, is documented in DEPLOY.md and is the one that renders the lane a tag publishes from - and the help table jumped from `doctor` to `verify-release`. It is in the table now, and a test reads the dispatch (`cmd === '<verb>'`) and refuses help that does not name every verb it finds, so the next verb cannot ship unlisted.
- **The CLI reference had no `publish` row either**, and its count sentence said "six site verbs" for a command with seven. `docs/shell-cli.md` gains the row and the count, its `description:` names the verbs it documents, and its `doctor` row names the lane and the receipt that the corrected help line names.
- **`--help`'s `doctor` line was two sentences spliced** ("...probes docs.url over the network" + "derived freshness, then check") - the residue of an edit nobody read back.
- **`MANIFEST.md` counted `bin/backstruct.mjs` as "six gates, six verbs"** while the vendored file's own header says seven gates and its dispatch handles eight verbs. The row lists the eight and the gate families now instead of a count that was wrong in two directions.
- **The 1.10.0 post overstated what `update` does to `version:`.** It rewrites the field on a shell page the site never edited - that is where the field comes from - and leaves a page the site wrote to the site. The post and `check-docs-frontmatter`'s finding say that now; the actionable half (the field is optional, and dropping it is a fix) was already true.

### Fixed: the release trail matches the registry, and a gate reads the index (T311-CORE-TWA73)

Three gaps in the trail a reader uses to check what shipped, all found by reading it against the registry instead of against itself.

- **v1.8.3 shipped with no post.** It is on npm, it has a changelog section, and `docs/discussions/index.md` jumped 1.8.2 -> 1.9.0. `announcing-v1.8.3.md` records what that tag contained, written from the published tarball rather than from memory: the adopter's lane template was missing the `mode: dry-run` its shell sibling had, so the first dry-run against a stamped tree was refused by GitHub before a job started, and the guard test rendered only the flavor that worked.
- **`## [1.7.1]` was a section for a release that never happened.** No `v1.7.1` tag, no 1.7.1 on npm, and the 1.8.0 tarball's own `CHANGELOG.md` carries those five entries under `[1.8.0]` - which is where they are again. The 1.8.x headings are dated `2026-12-16` (the registry's dates) rather than `12-05`, in the same pass: `check-changelog` cannot see a date, so nothing else would have caught it.
- **The index's `live` column and its order.** Four rows still said `this cut` or a bare date after the two-form rule landed, the tail ran `1.0.0, 1.0.2, 1.0.1`, and 1.8.3 had no row at all. Every row now carries a registry date, and the table is newest-first.

`check-discussion` reads the index now, which is the part that keeps it true: every post on disk has a row, every row links a post that exists, a row's version column agrees with the file it names, the `live` cell is one of the two forms, and the table runs newest first by version. Each leg fails at `docs/discussions/index.md:LINE`. `nav_order:` also leaves the 27 release posts - #396 took it off the pages and left it in the one place the gate used to demand it.

### Fixed: the release index claimed a version npm was not serving (T309-CORE-VJJYP)

`docs/discussions/index.md` listed 1.10.0 with a date and "this cut" while `npm view coreforge version` answered 1.9.0 and no `v1.10.0` tag existed - a live docs page announcing a release the registry had never made, which is the "fiction by promotion" the index's own Timing rule forbids. The `live` column now has two forms and nothing else: `staged - not on npm yet` while a version is prepared, `<date> on npm` once it is served, and the flip belongs in the commit that first serves it. `DEPLOY.md`'s release sequence says the same thing at the step that writes the row, because the ritual and the convention are the same rule in two files.

The 1.10.0 post also gained the work that landed after it was drafted: a package's docs projected under their own mount (#325), the docs-lane fields and gates that were not reading what they claimed, and the publish/release ladder's own refusals (`--pack`, `--allow auto`, `--access public`, a directory it cannot read). Its Upgrading section states the frontmatter rule the shell enforces now: `version:` is optional, held to the tree's packaged version when a page carries one, and `update` rewrites it.

### Fixed: a docs page the menu does not reach is refused by name (T310-CORE-BM7FS)

The docs menu is the only way into most pages, and nothing proved a page was in it. The starter nav linked 3 of the 8 pages the template ships, so every fresh stamp served six pages that were in the sitemap and reachable only by typing the URL; the dogfood's own menu had dropped `connectors` and `release-lanes` the same way. The two linked each other, so "somebody links it" would have called both found - the rule is menu membership, not reachability.

`check-docs-links` now refuses a page whose permalink is neither a `docs/_data/nav.yml` entry nor under one (a section index covers its own pages, which is how release posts and a package's projected pages are covered), naming the file and the permalink. `noindex: true` is the escape for a page meant to be served and not surfaced - the layout already renders it as a robots tag. Both menus list every page their tree ships, and a test runs the gate against `templates/site` so a shell page that ships unlisted fails the battery.

### Fixed: `nav_order:` is gone, because nothing read it (T308-CORE-F0MYZ)

`check-discussion` required five frontmatter fields from a release post and listed `nav_order:` among them, and the eight docs pages carried one too. Nothing in the lane read the field: the sidebar is `docs/_data/nav.yml`-driven, the layout sorts by nothing, and the one reader that does exist - `lib/docs-packages.mjs`, which sorts a package's projected pages - never sees a hand-written page. So it was a second, silently wrong ordering claim sitting beside the nav that actually decides the sidebar, and an adopter following the template's own instructions (which never mentioned it) got a red gate on its first cut.

The field is removed from the eight pages (three of them generated from `web/src/shared/`, so the source moved with them), from their template copies, and from the gate's required list - a tree that still carries one is not refused, it is inert.

### Docs: the house rules are numbered 1..13, and the numbers mean something (T307-CORE-AZ1J0)

`AGENTS.md` numbered its house rules 1, 2, 3, 4, 5, 6, 7, 8, 10, 9, 11, 12, 12 - two rules claiming `12`, and `9` sitting after `10` - while three other files cite them by number (`check-prose.cjs` names rule 9, `labs/TASKS.md` names rule 10 and rule 12 twice). The list is now 1..13 in order, and the citations still point at the rules they name: prose flow stays 9, the atomic-plant rule stays 10, and the battery rule stays 12 because two recorded sessions cite it by that number - the monorepo projection moved to 13.

Three claims in the same file were stale and are corrected: the `docs/` layout line named six pages while the rig serves nine, the `_data/nav.yml` line did not say that every page needs an entry (which `check-docs-links` now refuses), and the command block called `npm run check` "the five gates" when it runs the whole battery.

### Fixed: a docs page cannot claim a release the tree does not ship (T306-CORE-2WQ4V)

Three docs pages - `theme.md`, `connectors.md`, `release-lanes.md` - still said `version: 1.9.0` on a 1.10.0 tree. The templates carry `version: __SITE_VERSION__`, so the field is stamped at `create` and meant to follow the release, and nothing compared it with `package.json`: the finding surfaced as a conflict file in `.coreforge/updates/` that an `update` proposed and nobody merged, which is the quietest possible way for a page to describe a release that no longer exists. `check-docs-frontmatter` now refuses a `version:` that disagrees with the tree's packaged version, naming both numbers at the page's own path; a page under `docs/discussions/` is exempt because an announcement states the release it announces, and dated history keeps its era wording.

### Added: every gate is proven by a test that runs it (T304-CORE-7QK2M)

The battery's discipline is "a bug caught twice becomes a gate", and nothing checked that a gate still fires. `contracts.test.cjs` asserted that `lib/gates/check-mount.cjs` EXISTED - no test ran it, so the rule (a root-absolute asset breaks under a subpath) could have stopped refusing with every leg green - and the version-census wrapper had no test at all (`tests/version-census.test.cjs` proves the library behind it). Both now have behavioural tests through their own exit codes, and `tests/gate-reach.test.cjs` is the census that keeps the family honest: every `lib/gates/check-*` must be named in a test file that spawns a process, with an explicit allow-list whose entries fail once they grow a test. Proved by moving one test file aside: the census names `check-mount.cjs`.

### Fixed: a broken identity reads the same in every verb (T303-CORE-0H96K)

House rule 3 says a top-level refusal prints `verb: FAIL (code: message)`, and three verbs did not. `check` printed the bare `coreforge_bad_site_config: ...` line with no verb, and only after it had already read the config once for the docs switch; `doctor` printed the same bare line and then carried on into advice (`run coreforge sync`) that a config that cannot parse makes impossible; `build` had a bespoke sentence for a tree with no `web/` and none at all for a broken identity. All five verbs now open with their own name (`check`, `doctor`, `build`, `sync`, `update`), and `doctor` stops at the refusal instead of grading surfaces it cannot read.

The refusal itself is now one function, and it asks only what each verb needs: `check` (and `doctor`) also grade the identity's completeness, while `build` and the derived-surface writers refuse only a config that does not parse - a hand-written identity that carries just the fields a build reads still builds, which is the shape `tests/build-from-tarball` pins.

### Added: the projection is tested against its own gate (T303-CORE-0H96K)

The link gate and the projection writer are two halves of one rule, and they drifted: the writer emitted a fragment inside the resolver, which the gate refused, so the shell produced links its own battery called broken. A round-trip test now writes a package page carrying every shape an author uses - a sibling, a `./deep/` path with a fragment, a `../` back to the section root, a pure anchor, a root-absolute link, an external URL, `mailto:`, an image, and both a fence and an inline span that only LOOK like links - runs `sync`, and asserts the gate accepts the result and that the examples came through untouched. A sibling that names no page is still refused, by the source file's name.

### Fixed: the web lockfile is a version surface too (T302-CORE-C3Z9P)

The 1.10.0 bump moved `package.json` and `web/package.json` and left `web/package-lock.json` claiming `1.9.0` in both of its own `version` fields. Nothing noticed: the version-truth census held the two manifests equal, and the lock's fields are outside npm's install graph, so only an `npm install --prefix web` ever rewrites them. The census now carries a third leg - `version` and `packages[""].version` must equal the root - and the lock is corrected with it, so the release fold no longer has to remember a surface no gate reads.

### Fixed: a package's docs link to each other the way their author writes them (T301-CORE-AQVB1)

`docs.packages` projects a package's pages under its mount, and the projection only rewrote links that were already root-absolute. An author writing where the page lives - `[the guide](guide.md)`, the natural thing in a package's own `docs/` - got a link that resolved against the SERVED URL and 404'd, with a gate finding that pointed at the generated copy the banner forbids editing. `siblingLinks` resolves a filename against the page's own directory and, when it names a page of the same package, rewrites it to that page's permalink, so `guide.md`, `./deep/page.md#top` and `../guide.md` all serve.

Two related repairs came out of the same seam. The writers rewrote links inside fenced examples and inline code, and Jekyll resolves Liquid before markdown, so a sample showing `[a](/what/)` silently rendered a URL where the source wrote a path; `mapProseLinks` skips fences and code spans, the way the link gate already did. And a fragment now rides OUTSIDE the resolver (`{{ '/x/' | relative_url }}#top`) instead of inside the quoted path, with the link gate accepting that form - `relative_url` maps a path, and a fragment never reaches the server.

### Fixed: a docs finding names the file to edit, not the copy (T301-CORE-AQVB1)

Every generated docs page carries `<!-- GENERATED by coreforge sync from <source> -` and says to edit the source, but `check-docs-links` printed the copy's path: the reader was sent to a file the next `sync` rewrites. A finding in a generated page now names both - `alpha/index.md (generated from packages/alpha/docs/index.md - edit that file)` - on all six of its legs.

### Fixed: `task:id` cannot hand out a base that already shipped (T301-CORE-AQVB1)

`next` scanned `labs/TASKS.md`, `labs/reports/`, `labs/data/` and open PRs, so a key whose receipt row never landed was invisible: T300-CORE-N7Q2V shipped in #380 with no `labs/TASKS.md` mention, and the allocator offered T300 again - a second task about to share a base, which is exactly what `lint:tasks` refuses. Commit subjects are now the second ledger: `collect_git` reads the key grammar out of `git log --all` and merges those ids and keys before allocating, silently on a tree with no git or a shallow checkout. `check` stays off the ledger on purpose - CI checks out shallow, where its own commit is all it can see.

### Added: a projected package section has a hook to style itself (#371)

A projected section is part of the one docs site and rides the site's single pack, which is what keeps the brand census possible - but it had no way to differ at all: no class, no attribute, nothing a section-scoped rule could key on. `sync` now writes the mount onto every page it projects as `section:`, and the layout turns that into `<html data-section="<mount>">`, so `docs/assets/site.css` can scope a rule to one package with the pack's tokens like any other rule. The attribute is derived from `site.config.js` (the package's `dir` or its declared `mount`), never authored; a page the site writes itself has no `section` and the attribute is simply absent.

### Fixed: the suite launcher closes on Escape and on an outside click (#374)

The docs launcher is a native `<details>`, which gives away opening (Enter/Space on the summary) and neither closing affordance - the pane stayed open on Escape or a click elsewhere, while the landing's Popover, the same component's other surface, closed on an outside click. `docs/_layouts/default.html` now carries both listeners beside the search-modal handler, transcribed from the adopter trees where the port already shipped them. The include's comment records the CSS decision the issue raised: the shell's `apps-menu.css` is token-only on purpose, and an adopter whose docs theme carries colour tokens only keeps literal rhythm values in its own site-owned copy.

### Fixed: the identity's origin grammar is the package's again (#376)

`lib/identity.mjs` carried its own `isOrigin` regex because `site-identity` 1.0.0 only refused a *scheme-less* host - so a `docs.host` of `https://u:p@docs.example` passed every check and landed verbatim in `docs/_config.yml`'s `url:`, publishing credentials in every canonical link, `og:url` and sitemap entry. `site-identity` 1.0.1 refuses credentials, a query, a fragment and a path in `url` and `docs.host` itself, one sentence per shape, so the shell's copy is gone: the pin moves `1.0.0` -> `1.0.1`, `mountArithmetic` keeps only a `looksHttp` guard (a malformed value must not be re-reported by a rule about arithmetic), and `tests/identity-contract.test.cjs` now asserts the shell's first error IS the package's, byte for byte, for all four shapes - a second implementation cannot grow back unnoticed.

### Fixed: the row rule in `check-docs-style` had never fired

The rule that refuses a line starting with `|` and not ending with one was dead for as long as it existed: its separator guard read `/^|[\s|:-]*$/`, whose empty first alternative matches at position 0 of every string, so `!test(line)` was always false and no row was ever reported (#364). Escaped to `/^\|[\s|:-]*$/`, it does what its comment says - and the first thing it did was fail the fixture that had been asserting its silence, a lone `| not a table` line, which is exactly the broken-table residue the rule names.

Two legs pin it: a row that does not end in a pipe is refused at its line, and a separator row is not mistaken for one. An adopter whose docs carry a stray leading pipe will now see it on the next `check`, named at the line.

### Changed: two `check-changelog` rules were retired, and the gate says so

Two rules this gate enforced until 1.9.x stopped being enforced when #331 extended it to `release.packages` entries - `Unreleased` had to be empty once the packaged version was dated, and every `### Fixed` entry had to link an issue - and the removal was folded into a `### Fixed:` entry, where nobody scanning the changelog for a contract change would find it. This is that entry (#334).

Neither is coming back. Unreleased-empty was redundant: a version whose notes sit in Unreleased has no dated heading, and the top-release finding already fires. Fixed-names-issue forced the family's own sites to rewrite **released** notes - `creadev-security` and `creadev-qos` ship textbook Keep a Changelog with a bare `### Fixed` - and asking a tree to rewrite what it already shipped is the one thing a gate must not do. Traceability belongs in review, where a human can see the diff.

The gate's own docblock listed both rules as if they were live, so the next person reading `check-changelog` would have believed the law was what the comment said. It now states the four rules that do hold, names the two that were retired, and points at `tests/release-docs.test.cjs`, where both behaviours are pinned - so neither can come back by editing the gate alone.

### Fixed: the NAV gate reads the docs menu too

The docs menu renders on every docs page from `site.data.nav`, and nothing read `docs/_data/nav.yml`: an entry pointing at a page that no longer existed passed `check`, `sync --check`, and `doctor`, and so did a file that does not parse at all - the docs build then failed in Jekyll on a `Psych::SyntaxError` while the truth battery said PASS (#351). The landing vocabulary was gated precisely because "a nav entry with no route is a 404 repeated site-wide"; the docs menu is the same link in the other menu, and it was the uncovered one.

The NAV gate now loads the file with the YAML loader the docs rig already depends on and resolves every baseurl-relative `url` against the permalinks in `docs/`. Both findings name the file, the label, and the target: `docs nav: "Dropped" -> /no-such-page/ has no page in docs/ (docs/_data/nav.yml)`, and a file that does not parse says so instead of passing.

### Added: `check-docs-style` refuses a table a paragraph split in two

The gate checked row *shape* - a line starting with `|` must end with `|`, a heading may not carry a pipe - and never that a table was a table. A sentence dropped into the middle of a pipe table passed every gate and rendered as two tables, with the first data row as the second one's header: backstruct shipped that in `docs/cli.md` and `docs/gates.md`, and `check-docs-style` was green on both files the whole time (#363).

A contiguous run of `|` rows is now one table: a run of two or more must carry a separator row at index 1, and a run without one is refused at the row that became a header (`docs/cli.md:10 table has no header row (a paragraph split it?)`). Fenced content is literal data, so it does not fire there. A lone `|` line is not a *table*, but it is still broken-table residue and the row rule refuses it - see the entry below. An adopter's next `update` may surface tables that were already broken - that is the refusal doing its job, and the message names the line.

### Fixed: `verify-release` names the right cause

A relative `--pack` path failed the consumer install: the path was handed to an install that runs in a temp dir, so `--pack out.tgz` failed with npm's own `ENOENT` for a file the tool had just staged - the offline ladder could not pass from a checkout unless the path was spelled absolute. It is resolved once, where the flag is read (#356).

A `404` for the package was reported as `registry unreachable`, which sends the reader to the network - the one cause a re-run cannot fix - and hides the finding: nothing was ever published under that name. The two are now different sentences, and the verdict repeats the reason it skipped (`... does not serve <name> at all (HTTP 404) - nothing was published under this name; no --pack target given, nothing verified`). The propagation retry also names its knobs (`VERIFY_RELEASE_ATTEMPTS` / `VERIFY_RELEASE_DELAY_MS`), so a cut that never landed does not cost six minutes to find out (#356).
### Fixed: the stamped lane derives `--allow` from the tree, not from a hand-kept list

The lane `publish declare` renders for an adopter passed `--allow "web/,docs/,.github/"` - the shell's site shape, kept by hand - while the shell's own lane passes `--allow auto` and derives the prefixes from `files`. A package-shaped adopter (`files: ["bin","examples"]`) was therefore refused on `examples/` by its own verify leg **after the cut had already landed**, and the documented remedy (edit the lane) is discarded by the next `publish declare`, so the tree went back to red on the next cut with nothing recording why (#355).

The stamped lane now passes `--allow auto` too: the derivation is the tree's own declaration, which is the property the shell's lane already relies on. A tree with no `files` list gets a named refusal from the ladder (declare what ships) instead of a silently wrong list. The receipt pins both - the stamped lane says `auto`, and the hand-kept list is gone - so a future render cannot quietly restore it.

### Fixed: the CLI refuses a path it cannot read, and `-h` is help

`check /nope` ran the gate battery into an `ENOENT` stack thrown from inside a gate, and `doctor /nope` reported "no site.config.js" as if the tree were merely unstamped. Both are usage errors: `check`, `sync`, `build`, and `doctor` now name the path and exit 2 before any gate runs (`coreforge check: FAIL (no such directory: /nope)`). `create` stays exempt - a directory that does not exist yet is exactly what it is asked to make (#350).

`sync` had the mirror-image shape: a directory where a derived surface belongs (`mkdir docs/what.md`, the state a bad merge leaves) was read to compare before writing, so it threw `EISDIR` out of the writer. A pre-pass now refuses before anything is written and names every offending path, because a half-written tree is worse than a refused run (#350).

`coreforge -h` was an unknown verb: the guard that answers `--help`/`-h` sat on the *rest* of the argv, so a flag in the verb's position never reached it. `-h` and `--help` in either position print the table and exit 0 (#354).

The command the tool prints for a tree with no lane - `coreforge publish declare npm` - was not the syntax the tool accepts (`publish declare --publishes <list> [dir]`), so following the advice failed with a message about a directory. It now prints the real form, in `create`, in DEPLOY.md, and in the CHANGELOG entry that documented it (#352).

### Changed: the stamped battery compiles the packages and rehearses the cut

A tree with packages under `lib/` was green while its code did not typecheck: vitest strips types without checking them, and the only `tsc` in the tree ran in `prepublishOnly` - on the tag, inside `npm publish`, on the runner. The stamped `test.yml` now carries two arms, gated on `lib/*/package.json` so a tree without packages keeps a green battery: `npm run build:lib`, and the release rehearsal the tree already owns (`npm run release:check` - receipts, dist, tarball). appstruct had both by hand; a stamp should not require knowing to (#349).

The lane's own `mode: dry-run` stays a manual pre-cut step, and DEPLOY.md now says why: its resolve leg needs a tag or a declared package, and on `pull_request` `github.ref_name` is `123/merge`, so the resolve refuses before the dry-run branch is reached. DEPLOY.md also records what a dry-run cannot prove - auth, a taken version, and whether the tarball installs - so nobody oversells it (#349).

### Docs: the battery is the receipt, and the PR is where it is earned

`test.yml` runs on every pull request (no branch filter), so a change merged to `staging` should carry a green `battery` check on its own PR; AGENTS.md house rule 12 says a missing run is a missing receipt rather than a pass, which is the lesson of #339 (three PRs merged in one session with only `Cloudflare Pages` on them, and the first CI grade any of them got was the promotion to `main`).

### Fixed: a scoped package publishes public, an org can own the image, and the declared environment renders

Three defects from the publish lane's own issue queue (#346, #347, #348), all of them invisible until a cut.

npm publishes a scoped name **restricted** unless it is told otherwise: it fails outright on a free plan, and on a paid one it ships a package `npm install @scope/pkg` cannot fetch. The adopter lane now derives `--access public` from the name it already resolves, so no package has to remember `publishConfig.access` (#346).

A Docker Hub organization owns the repository while a *user* authenticates to it (`docker login -u dhaupin` then `docker push creadev/<repo>`), and one variable was doing both jobs - the only way to reach an org namespace was to set `DOCKERHUB_USERNAME` to the org, which then failed the login. The namespace is now `DOCKERHUB_ORG` when that repository variable is set and the account otherwise, so a user-owned repository renders exactly as before. The lane gate checks `vars.` against the connectors' declarations the way it already checked `secrets.`, so a typo is refused instead of resolving to an empty string at cut time (#347).

`pypi` and `crates` declared a trusted-publisher environment the lane never rendered unless `release.environments` turned it on, and the token exchange sends the job's environment: a registration that names one (`crates-io`, not the registry id `crates`) refused a job that had none. A declared environment now renders on its own, the tree's `environments` map still overrides the name, and the dry-run leg still rides `dry-run`. A tree that relied on the old `crates` default and registered under it sets `release.environments: { crates: 'crates' }` to keep it (#348).

The connector's `trustedPublisher.human` hint also gained what the lane needs and nobody said: `--allow-publish` (a registration created after 2026-09-03 only stages by default), the package-must-exist and npm >= 11.15.0 / 2FA prerequisites, and the warning that npm does not verify the configuration when it saves - the same words are in DEPLOY.md now, where a human actually reads them (#348).

### Fixed: `verify-release --pack` takes the path you typed

- **A relative `--pack` path failed the consumer install.** The path was handed to an install that runs in a temp dir, so `--pack out.tgz` failed with npm's own `ENOENT` for a file the tool had just staged - the offline ladder could not pass from a checkout unless the path was spelled absolute. It is resolved once, where the flag is read (coreforge#356).

### Fixed: a package dir the lane cannot express, a root package that refused the tree, and a gate that graded the wrong tree

Five defects from a hardening pass over the surfaces 1.10.0 ships, each one silent before it was loud.

`release.packages[].dir` reached the lane as a word in the `PACKAGES` env list and as a `case` pattern, so `{ dir: 'a b' }` rendered a lane whose resolve step could never match the package (one dir looked like two) and `{ dir: "it's" }` broke the YAML scalar. The config read now refuses a dir outside `[A-Za-z0-9._@+-]` segments - a typo names itself instead of minting a workflow that cannot publish.

`docs.packages` defaults to `release.packages`, and `{ dir: '.' }` is the documented root package - whose mount came out as `.` and was then refused by the mount rule, so a tree that declared its root package could not run `sync`, `create` or `coreforge check` at all. The root package's docs ARE `docs/`; it contributes no section now.

`sync` deleted nothing, so a package page deleted (or a mount renamed, or a shared page dropped) left a projection the site kept serving with nothing behind it - unlinked, indexed, stale forever. A docs page carrying sync's own banner that sync would not write today is now pruned, and `sync --check` reports it as ORPHANED instead of writing.

`check-prose` ignored `--root` and read the package it lives in, so `coreforge check <site>` graded the installed package's prose ("65 living files flow") and never looked at the site. It resolves the tree from `--root` first, and a non-shell tree is the SKIP it was always meant to be.

`coreforge build` interpolated the site root into a shell string, so a checkout under a path with a space, a quote or a `$` broke the quote or had the shell expand the path before node saw it; the shell's own legs now run as an argv from `process.execPath` (a PATH-shadowed `node` no longer decides what grades the site). `check-action-pins`' GitHub probe also had no deadline, so a hung connection stalled the release ladder instead of landing in its `skipped` bucket.

Two gaps closed with them: two docs pages claiming one permalink were invisible (the link gate keeps a set), and the frontmatter gate now names both files; and `docs.packages`' generated sections are covered by a test that deletes a source page and renames a mount.

`docs.host` is now held to an origin. It lands verbatim in `docs/_config.yml`'s `url:`, and `https://u:p@docs.example`, `https://docs.example#top` and `https://docs.example?a=1` all passed every check - so the docs lane published the credentials into every canonical link and sitemap entry, and composed links no page can resolve. A port stays part of an origin (`http://localhost:4000` is a legitimate preview); the site `url` itself is `site-identity`'s to refuse, and it has an issue for the same shapes (dhaupin/site-identity#2).

### Added: a package's docs are projected under its mount, and the nav section is derived (#325)

`release.packages` has given a tree one tag per package since 1.10.0; the site half still said one tree, one site, so a fifteen-package tree published fifteen npm packages and served one undifferentiated docs site - fifteen READMEs with no home, a hand-kept nav that drifts, and no gate that knew a package's docs existed at all. `docs.packages: [{ dir, mount }]` adds the axis on top of the identity model instead of beside it: the list defaults to `release.packages`, `mount` defaults to the package directory's basename, a duplicate mount is refused by name, and one identity per tree stays true - no per-package config, no per-package domain. `sync` projects each `<dir>/docs/*.md` into `docs/<mount>/` as a GENERATED surface (the same contract a shared page has, so a hand edit is drift) and derives `docs/_data/nav_packages.yml`, which the layout renders after the site's own nav; a root-relative link in a package page rides the `relative_url` resolver, so moving a mount rewrites one frontmatter line instead of a tree of links. `check-docs-packages` is the receipt: a package declared in `docs.packages` with no `docs/*.md` fails by name, a package inherited from `release.packages` with none is skipped (the release lane never needed docs), a missing or hand-edited projection fails with the sync command, and a package page with no `description` fails at the SOURCE file while the projection carries a machine default, so one cause cannot light two gates. The release lane is untouched.

### Fixed: a shell doc that claims a served destination is staged, not added (#335)

`update` called every shell file missing from the tree "added", and for three of the four docs a 1.9 stamp had never taken that was true - but `docs/shell-cli.md` declares `permalink: shell-cli/`, and backstruct's own `docs/cli.md` claims that path as a `redirect_from:` (the site renamed the page and kept the old URL). Taking the update would have written a second Jekyll page to one destination: a build warning at best, the wrong page served at worst. The lane reads both sides now - the incoming file's `permalink:`/`redirect_from:` against every destination the site's pages under `docs/` already serve - and a collision is staged in `.coreforge/updates/` and named (`conflicts: docs/shell-cli.md (claims shell-cli/, already served by docs/cli.md)`), leaving the site's page untouched. A doc nothing claims is still added, which keeps the promise the lane already made: a site's decision is never clobbered.

Three additions and two bugs they exposed, then four more fixes that every one of them earned. **A preset is a pack** (`create --preset <name>`), so a site's switches are data that a pack can own and a shell pack cannot invent. **A test file no runner reaches** is a gate now - mycelium's 1,271-line sidecar suite had been collecting zero tests behind `testpaths = ["tests"]`. **Task keys** are the family protocol, transcribed from mycelium's reference allocator with one fix it never needed. The bugs: a subpath-only `exports` map made the release ladder's consumer probe fail on a package that never claimed a root surface, and `check-prose` was grading whatever a local `pytest` run left in the cache. Three sibling-tree findings joined them the same day: `doctor --resolve` asks whether `docs.url` serves anything (#322), `check-shipped` arms the prose pack once when a site names it too (#323), and a nested release carries its own notes (#326).


### Fixed: a nested release carries its own notes (#326)

`check-changelog` read the root `package.json` and the root `CHANGELOG.md`, so on a tree with `release.packages` it graded one of N packages: a nested `components/dashboard` could bump to 1.4.0, publish on `dashboard@1.4.0`, and ship with no notes while the gate stayed green - the exact failure its docblock says it exists to prevent - and the workaround (bumping the root version) reddened a tree whose root had not changed. The lane already extracts notes with `release-notes --root <pkg dir>`, so that is the receipt the gate reads now: every `release.packages` entry needs its own `CHANGELOG.md` whose top dated heading names its `package.json` version, a missing one fails by path, and a `## [<name>@<version>]` heading in the root changelog is refused by name because nothing would read it. A tree with no `release.packages` keeps its verdict byte for byte. The nested file is held to the same rules as the root now (T281-CORE-9PJWT): the rules are one function, so a package changelog with no dated heading for its version, or a declared `files` list that omits `CHANGELOG.md`, fails by its own path - a package with no `files` field ships everything, so it is not refused. The declaration is read through `declaredRelease`, the reader the lane itself uses, so the a-la-carte `release.config.json` shape is graded too and not only a site's `release:` block. Two rules the first cut carried are gone, because the family's own notes proved them wrong: an Unreleased block may hold entries (that is what it is for, and `creadev-security` and `creadev-qos` both keep one), and a `### Fixed` section need not name an issue (qos's shipped 0.3.4 has a bare one, and the only way to satisfy that rule was to rewrite released notes).

### Fixed: a vitest tree reads as having no runner (#332)

`check-test-reach` knew pytest, `unittest discover`, and `node --test`, so a tree on vitest or jest read as having no runner at all and every test file it owned was named unreachable - found on `appstruct`, where fourteen component suites run from one root `npm test` and the gate refused all fourteen. A bare `vitest`/`jest` run now contributes the tool's default include (`**/*.test.*`, `**/*.spec.*`, `**/__tests__/**`) and a positional path narrows it. The same file's `globToRe` chained its replaces and rewrote its own replacement, so `**/` became `(?:.*/)?` and the next pass turned that group's `.*` and `?` into `[^/]*` and `[^/]` - a `**/` glob could never match anything. It is a single pass now. The conservative direction is unchanged: a runner the gate cannot parse still contributes no reach.

### Added: `doctor --resolve` probes `docs.url` (#322)

Every gate reads `docs.url` for consistency - is it an origin, does it agree with `docs.host`, do the links carry the mount - and none of them ask whether the host serves anything. Backstruct declared `https://docs.backstruct.pages.dev`, every gate went green, and that host answers GitHub Pages' 404 on every path; the site's footer and README pointed at it. The probe is opt-in (`--resolve`) because the family keeps the network out of a battery by default, and it is a `doctor` line because doctor is the verb that answers "is this tree actually OK": a 4xx/5xx is a finding that names the URL and the status, an unresolvable host names the cause code, and a tree with no `docs.url` says so instead of passing silently.

### Fixed: the prose pack is armed once when a site names it too (#323)

`check-shipped` prepends the family prose pack to whatever the tree's own `poststruct.config.json` declares. A tree that names the pack itself - the documented way to demote a rule, and what the adopter template's CI step used to write - handed poststruct the same directory twice, and `poststruct` <= 1.6.0 refused the pair by name. The composition is a set of resolved paths now, so the same directory is one entry while two directories with one name still refuse, and a test pins it by the absence of the collision whatever else the fixture's content trips. (poststruct 1.6.1 dedupes the same way; both halves of the fix are in.)

### Fixed: a rehearsal failed where the real publish would have passed (#313)

`npm publish --dry-run` exports `npm_config_dry_run=true` into every lifecycle child, so the `npm pack` a test spawns under `prepublishOnly` is itself a rehearsal: it prints the tarball name and writes no file. `tests/release-verify.test.cjs` had learned this and stripped the variable at three of its four `npm pack` sites; the fourth forgot, and nothing else knew at all - including the two tests that run `npm install --package-lock-only`, which exit 0 under the flag and write no lock, so four tests failed in a rehearsal that a real publish would have passed. Found by running `scripts/ship-from-download.cjs` against the real `v1.9.0` release tree: the lane staged the tree, installed it, and then died inside the tree's own gate for a reason that had nothing to do with the tree. `tests/npm-env.cjs` drops the variable from every test process that spawns npm, so `npm test` now reaches the same verdict under `npm_config_dry_run=true` as without it, and a regression test pins both halves of the mechanism - the raw flag writes no tarball, the guard writes it.

### Fixed: a stamp baked the mount it was cut at (#317)

Backstruct was stamped on 1.9.0, then moved its docs to the root of its own host - and went red on five links in prose it never wrote. `templates/site/docs/index.md` is a hand-kept starter (the generator must never ship the dogfood's copy), so its `[CLI](__DOCS_BASEURL__/shell-cli/)` was filled once by `create` and never rewritten; it links through Jekyll's resolver now. The projection of a shared page had the same shape - `docsProjection` prefixed `site.docs.baseurl` into every root-relative link, so `docs/what.md` carried the old mount until the next `sync` - and it writes `{{ '/how/' | relative_url }}` now, since a docs page is Jekyll-only and the resolver knows the mount at build time. A template never carries a project name in a URL, and a mount move is a config edit rather than a re-sync.

### Fixed: five findings from an adversarial pass (T266-CORE-FV3ZD)

- **`check` and `doctor` fail at cause when the identity is invalid.** Every gate loads `site.config.js` itself, so a config missing a dozen fields surfaced as the first gate that read it reporting a symptom - `DOCS URL: FAIL (docs.enabled is not false, but docs.url is empty)` - and the next run reported the next symptom. The thirteen real errors `sync` prints never appeared. `checkTree` validates once and refuses with the list; `doctor` inherits it.
- **A `site.config.js` that throws while loading is a refusal, not a Node stack.** `loadSiteConfig` wrapped a missing file, a syntax error and an ESM/CJS mismatch, then re-threw everything else - so a config that threw (a typo'd variable, a helper that throws, a corrupt `package.json` it imports) printed the site's line, then ten `node:internal` loader frames. It is `coreforge_site_config_threw` now, naming the site's own `file:line` and dropping the internals, so all four verbs print one line.
- **`coreforge prose <dir>` names the argument.** A directory read as a file was an `EISDIR` stack from `node:fs` - which names fs, not the `docs` the caller meant. It refuses with the glob to use, exit 2, next to the existing no-files and no-such-file refusals.
- **`lint:tasks` was reading zero rows and passing.** `scripts/task_ids.py` carried mycelium's table-row grammar, and this log writes headings (`## T001-CORE-XXXXX 2026-01-01 - title`), so every row-level rule - duplicate key, duplicate base, a recent key with no lane or nonce - was inert. It reads both shapes now and treats a `(cont.)` heading as the same task resumed; the gate immediately found a duplicate it had been ignoring (`T010-CORE-W9JHP`, logged twice across two sessions), and the log parses 12 rows.
- **`check-head` passed on an empty dist.** `HEAD: PASS (0 baked page(s))` - so a prerender that emitted only assets, or the documented a-la-carte call with `--dist` naming the wrong directory, was a false green on the one audit that grades the shipped bytes. An existing dist with no `.html` is a FAIL now, naming the dir (`check-shipped` already refused this through poststruct).

### Fixed: a receipt too broken to read blocked its own repair (T268-CORE-GR5FE)
`coreforge update` names one remedy when `.coreforge/stamp.json` will not parse - `coreforge update --adopt` re-records the baseline. The read ran before the adopt branch, so a corrupt receipt printed that sentence and `--adopt` printed it back: a loop whose only exit was deleting the file by hand. `--adopt` now runs over a receipt it cannot read and says which one it replaced; every other verb still refuses, because comparing a tree against a receipt that cannot be read is a guess. The same reader holds the receipt's shape now: `"files"` must be a non-empty object of hash strings, so a receipt that parses but records nothing (a truncated write, a hand edit, a merge marker) is refused by name instead of reading every file as a site edit and printing a wall of phantom conflicts - the exact failure the receipt exists to prevent. The hash VALUE stays unconstrained on purpose: any string that is not the file's hash already reads as "the site changed it", the safe direction, and a placeholder is how a test says exactly that.

### Changed: poststruct 1.6.1, the release that fixes the pack self-collision (T270-CORE-8SCBM)

`check-shipped` arms the prose pack the tree's own `poststruct.config.json` may already name, and 1.6.0 refused that as `pack name "prose" collides: path:X and path:X` - a red `SHIPPED` on a tree with nothing wrong with it (found from [dhaupin/backstruct](https://github.com/dhaupin/backstruct) #7, fixed in [dhaupin/poststruct](https://github.com/dhaupin/poststruct) #169). 1.6.1 dedupes by resolved path before the name check, so the same directory twice is one pack while two directories with one name still refuse. Both manifests move with the pin - the shell's and the stamped adopter's - because a stamped site inherits this battery.

### Added: the release receipts are gates (#311)

- **`check-changelog` holds the changelog to the version the tree ships.** The top dated heading must name `package.json`'s version, `Unreleased` must be empty once that version is dated, every `### Fixed` section must name its issue (or a task key), and `CHANGELOG.md` must be in `files` so npm ships it. The failure it exists for is the quiet one: a bump that ships no notes, so the release page links a heading nobody wrote.
- **`check-discussion` holds every version to a post in the docs lane.** `docs/discussions/announcing-vX.Y.Z.md` (or the dated form) must exist and its `version:` frontmatter must equal the packaged version - the same claim/receipt pairing as `check-stamp-receipt`. A tree with no docs lane skips by name.
- **Both are tier 3 and both run in CI**, so the shell's own release cannot skip them. `tests/release-docs.test.cjs` proves the refusals, not just the green path.

### Fixed: a path-mounted site's docs links resolve (#309)

- **The shell's docs pages write internal links through Jekyll's resolver** (`{{ '/connectors/' | relative_url }}`), which renders `/connectors/` at a root mount and `<baseurl>/connectors/` at a path mount. A site following the family convention (`docs.baseurl: /<pkg>`) used to inherit root-absolute links that only resolved at the dogfood's mount, so a fresh stamp failed its own `docs links` gate on day one.
- **`check-docs-links` reads that form now.** A Liquid link fell through the URL regex entirely, which meant every link written the correct way was silently unchecked. The gate resolves the path inside the filter against the real permalinks, and the bare root-absolute shape is still refused at a path mount with the exact prefix to use.

### Added: the family task-key protocol (`scripts/task_ids.py`, #284)

- **New work carries a key.** `T<number>-<LANE>-<nonce>` - three or more digits, an uppercase lane (`CORE` here), five Crockford Base32 characters with `I`/`L`/`O`/`U` excluded. `npm run task:id` allocates one (`next` scans `labs/TASKS.md`, `labs/reports/`, `labs/data/` and open PRs; `--offline` is the local escape hatch), and `npm run lint:tasks` checks the tree. CI runs the check on every push, and fails on a duplicate key, a duplicate base with different nonces, a post-`T255` key without a nonce, a post-`T249` key without a lane, or an artifact no `TASKS.md` row mentions.
- **Transcribed, not invented.** `scripts/task_ids.py` and `tests/test_task_ids.py` come from dhaupin/mycelium's reference implementation with the grammar, nonce alphabet and refusal set unchanged; the lane aliases and artifact dirs are coreforge's. The one fix over the reference: `check` on a tree that has not logged a key yet printed `max()` of an empty set and crashed - the first thing a fresh port does. The protocol's launch-prompt rule is in AGENTS.md: the main thread allocates, the worker never guesses.
- **Fixed while adopting it:** the prose gate kept a private skip list, so the first local `pytest` run left `.pytest_cache/README.md` in the tree and `check-prose` graded a third party's prose (and would have graded a virtualenv's thousand READMEs - the exact failure `lib/skip-dirs.cjs` exists to prevent). It reads the shared list now, `.pytest_cache/` is gitignored, and the gate's test proves a cache, a `.venv` and a `node_modules` README are not this tree's prose.

### Added: a gate for the test file no runner reaches (`check-test-reach`, #261)

- **A suite that collects zero times now fails the battery.** The gate reads `.github/workflows/*.yml` `run:` blocks and `package.json` scripts (expanded through `npm run`, depth-capped), resolves what `pytest`, `python -m unittest discover` and `node --test` actually reach - including pytest's own `testpaths` - and names every test file none of them can reach, with the runners it considered. mycelium's 1,271-line sidecar suite sat behind `testpaths = ["tests"]` and a bare `pytest` for as long as the file existed; 29 tests, zero collected, and no gate could see it because `check` grades content and `check-shipped` grades output, and neither knows what the workflows execute.
- **Conservative in one direction.** A runner it cannot parse (a Makefile, a tox env, a bespoke script) contributes no reach, so the gate may miss and never invents: a deliberately unrun fixture declares itself with a `test-reach: allow` line in its own header rather than a config file. Tier 3 (`--all`) to start, and wired into this repo's `check` chain.

### Added: the preset frame, and a pack that names a recipe (`create --preset`)

- **A site recipe is data, and a pack can own it.** `lib/presets.mjs` is the frame - `routes`, `docsOnly`, `hydrate`, `theme`, `layout` - and `create --preset <name>` reads `packs/public/<name>/preset.mjs` (or a private `packs/local/`) and applies the recipe it names over the same switches the flags set. The shell ships `coreforge-preset-landing`, `coreforge-preset-docs`, and `coreforge-preset-static`: one pack per preset, so a site carries its own recipe without touching the shell's, and the flags still win where a caller is explicit (`--preset coreforge-preset-static --theme coreforge-ledger` is a static site with the ledger palette).
- **A pack narrows the frame and never widens it.** The pack's entry calls the frame's own validator (`import { preset } from 'coreforge/presets'`), so an invented switch refuses by name, in the pack, before a file is written - a capability the frame lacks is a coreforge change, not a pack. The new `presets` gate proves every pack in a tree loads and normalizes, and the manifest's `entry` agrees with the recipe, so a broken pack fails `coreforge check` instead of the first `create` that uses it.
- **`coreforge` gained a subpath export** (`./presets`) so a pack can call the frame by package name from the shell and from a stamped tree alike. `verify-release` learned the difference: a subpath-only `exports` map is not a loadable root, so the consumer probe is skipped rather than failing the ladder on a package that never claimed one.

### Fixed: a gate the documented command could not reach

- **`check-fiction-signatures` was registered behind `has('docs/fiction')`**, a path nothing in the shell creates, documents, or ships - so `coreforge check --all` skipped it in every tree, this one included, and the only way to run it was to call the file by hand. mycelium found it the hard way: `check --all` said `38 gate(s) ran, 2 skipped` and exited 0 while the direct run failed with six real hits. The docs half is the condition now (`() => docs`), which is the same rule its neighbours in the docs family use, and `tests/fiction-allow.test.cjs` proves reach through the command rather than through the file (#236).

### Fixed: `--help` is a question, and the census reads the identity's filename as a hardcode (#316, #308)

- **`coreforge check --help` ran the whole battery and exited 0** (#316). The help block keyed on the first argument only, so every verb swallowed the flag: `sync --help` wrote, `build --help` built, `doctor --help` ran the truth battery - and because they exited 0, the flag looked understood. One guard now sits before the dispatch (including `publish`, which dispatches earlier), and `tests/cli.test.cjs` walks six verb/flag pairs asserting help on stdout and no `: PASS`/`: FAIL` line.
- **`BRAND-CENSUS` refused the identity file's own import** (#308). A site whose name is `site.config` - the filename the shell itself chose - tripped the gate on `import site from './site.config.js'` in the three adapters, and no rewrite of the site's prose could fix it. The census now masks the module specifier before scanning and leaves everything else alone: a title or a heading that says the name is still a hardcode. Two tests hold both halves, with the config renamed to `site.config`.

### Added: the legacy inventory is a gate, and four of its claims were wrong (#310, closes #300)

- **`back.json` + `bin/backstruct.mjs` (vendored verbatim from dhaupin/backstruct @ 1c1c39c) + `tests/backstruct.test.cjs`.** Seven entries now carry a `BACKSTRUCT: <id>` annotation at the code that keeps them true, and the battery refuses a stale annotation or an undeclared one. `npm run back` runs it by hand; `npm test` runs it always. A second case builds an entry-free registry with one annotated file and asserts the refusal, so the PASS cannot become a slogan.
- **The registry's claims were checked against the tree, and four did not survive.** `profile-flag` said `--profile` was a deprecated alias for `--preset`; the CLI documents it as first-class, warns nothing, and the test the entry cited does not exist - the entry is dropped, because an intention is not a legacy record. `tree-1.5-1.7` could not be annotated at all: a dot is outside the id grammar (`[a-z][a-z0-9-]{2,40}`), so it is `tree-1-5-1-7` now. `content-alias` claimed `resolves: true`; `--preset content` fails with "does not resolve", so it is `resolves: false`. And three `proof`/`code` claims named things that are not there: `tests/theme-pack.test.cjs` (the rename test is in `tests/pack-resolve.test.cjs`), `labs/fixtures/trees/1.6.0` (a transient tree the matrix script builds and deletes - the runnable artifact is `labs/fixtures/upgrade-matrix.sh`), and `lib/scaffold.mjs` for the route splice (it lives in `lib/update.mjs`).
- **`labs/horcrux-2026-12-20.md` names its commit and version** in a fenced block, so `backstruct drift` can compare the state doc to the tree. Drift stays a hand verb: CI checks out one commit deep, so the stone's revision is not in history there and the comparison would fail for the wrong reason.
- **If `--profile` really is meant to die at 2.0.0**, it needs the deprecation warning and the test the dropped entry already cited; the registry cannot carry the intention on its own.

### Added: the identity contract is a dependency, and the shell is held to it

- **`site-identity` is an exact devDependency and `tests/identity-contract.test.cjs` holds the shipped `site.config.js` to it.** The package is the one implementation of the base contract (`name`, `url`, `description`, `author`, `repo`, the `docs` trio), so the shell, the docs layer and the prerenderer refuse the same shapes in the same words instead of each re-deriving them. The leg also reads `web/ssr.config.js` the way prestruct does and asserts `siteName`, `siteUrl`, `author`, `tagline` and the `og:image` alt still come from the identity - `sync --check` would silently repair a hand edit to that adapter, so a tree that only runs `build` never noticed one.
- **Fixed: `url` is an origin now, not any absolute URL.** The validator accepted `https://x.example/` and every surface joins the value as `${site.url}/x` - so the canonical, the `og:image` and the sitemap all rendered `//x`, which a browser reads as protocol-relative and resolves by replacing the host. The package refused it; the shell did not. Same trap as `docs.baseurl`, one field up, and the same day it was found. `tests/identity-contract.test.cjs` proves the refusal both ways.
- **The validator is one implementation now, and it is the package's.** `validateIdentity` used to re-derive the base contract; it delegates to `validateSite` and keeps only what a composed identity adds (the docs mount the package treats as optional, the link fields, and `docs.url === docs.host + docs.baseurl`). A shape refused by the package is refused here in the package's own sentence - pinned by a test, because a hand-rolled check coming back would read as two sentences for one fact.
- **`create` validates answers, not an identity.** Answers carry no `name` yet and their own rules (the meta window, the npm name), so `create` calls the exported `validateMount` - the contract's `url`/`docs` subset plus the mount arithmetic. Same code path as `sync`, narrower input.
- **`site-identity` is a runtime `dependency`, not a devDependency.** `lib/identity.mjs` ships in the tarball and imports the contract at load, so a consumer install that skipped it produced a bin answering `--version` with nothing. The release ladder's consumer probe caught that, which is what it is for. It stays zero-dependency and exact-pinned.
- **The MANIFEST pin row moved in this commit** (`site-identity` 1.0.0), as the engine-pin rule requires.

### Fixed: the shipped gate arms the prose pack once (T009-CORE-XBV7G)

- **A site that declares the prose pack in its own `poststruct.config.json` no longer fails `SHIPPED`.** The gate prepends the installed pack and then appends the tree's `config.packs` - the same path twice when the site lists it - and poststruct refuses a duplicate pack by name (`pack name "prose" collides: path:X and path:X`). The composition is a set now.
- **The stamped `test.yml` no longer writes that file.** Its `poststruct audit web/dist` step did, before `coreforge check` ran, so a freshly stamped site's first CI run went red on a config the lane itself had just created. The SHIPPED gate audits `web/dist` already; the duplicate step is gone and the comment says why.
- Found by the `site.config` dogfood ([dhaupin/site.config](https://github.com/dhaupin/site.config)): its first push failed exactly this way. Regression: `tests/shipped.test.cjs` builds a fixture whose `poststruct.config.json` lists the pack and asserts poststruct never reports the collision - it fails on the old composition and passes on the set.

### Added: `create` prints the map - two lanes, two deploy targets, the seams you own (#302 items 2/4/5)

- **Where a page goes is now said at birth, not discovered at the 404.** A stamp carries two deploy lanes - `web/src/pages/` (prestruct build into `web/`, any static host) and `docs/*.md` (Jekyll via `docs-deploy.yml`) - plus `web/src/shared/<name>.md`, the one body both halves render. `create` names all three with their targets. A docs-only stamp names the one lane it has.
- **The seams a site owns are named with one line each** - `web/src/pages/nav.js` (the landing's own nav extras + drawer sections), `routes.jsx` (one `{ path, element }` per page), `pages.css` (site CSS, imported after the shell's). `AGENTS.md` carried this list for the shell; an adopter had no equivalent.
- **The stamped `docs/_data/nav.yml` teaches its own shape.** The starter groups stay, and a commented `Guides` group shows the grammar in place: a group is `{ title, items }`, an item is `{ title, url }`, and the url is baseurl-relative. The comment also says what the docs-links gate enforces: point a nav entry at a page that exists.

### Fixed: `update` never resets a site's vocabulary (#298, leg 2)

- **A byte-untouched `site.config.js` is an older shell's render, and its `nav` and `routes` are the SITE's vocabulary.** `web/src/pages/routes.jsx` and `nav.js` are site-owned and are never re-rendered, so replacing the config wholesale made the shell's current defaults real: a 1.6 tree that never edited its config gained `/why /what /how` in the config and failed `ROUTE TABLE` right after a clean update, for routes the tree does not serve. `update` now keeps the tree's `nav` and `routes` blocks, takes every other shell change (new keys, comments, the `release` declaration), and reports it (`site.config.js (kept the site's nav + routes - the shell's default vocabulary differs)`). The receipt records the bytes written, so the next update is a fixed point rather than a re-splice.
- **The blocks are found by a lexer, not a regex.** The config is JavaScript - comments, spreads (`...(npmUrl ? [...] : [])`), template literals - so `lib/config-span.mjs` is the small scanner that says where `nav: [` ends. A key absent on either side is left as the render has it: this can preserve a block, never invent one.
- **Verified on the real past, not a fixture:** the upgrade matrix now passes end to end - 1.5.1, 1.6.0, 1.7.0, 1.8.1, 1.8.3 and 1.9.0 all reach `update=0`, `doctor=0`, `check --all=0` with this shell. Before the fix, 1.5.1/1.6.0/1.7.0 failed `ROUTE TABLE` on routes they never had.

### Fixed: `create` names the receipt it cannot write, and the docs gate states its contract (#302)

- **A partial stamp is told what it left behind.** A real repo already has files, so `create` skips them (never clobbers) and writes no `.coreforge/stamp.json` - and the next `update` then refused a tree stamped minutes ago with "this site predates the update model". The skip was one line in the middle of the log. It is a named block at the end now: the files it skipped, why a partial stamp has no single base, and the one command that baselines (`coreforge update --adopt`). A re-create over an already-stamped tree says the receipt is already in place instead, so `--adopt` is never advised against a receipt that is correct. The test walks the whole recovery - create over an existing `package.json` + `README.md`, adopt, update, `update --check` says up to date - so the hint cannot drift from the truth. (The first update after adopt merges the shell keys the skipped `package.json` never got, which is why `--check` is red until it runs.)
- **The frontmatter refusal states the contract.** The gate knew the four required fields and the permalink rule all along; a failure only counted them, so the contract had to be learned by imitating a page that passes. It now prints the four fields with their one-line rules and a correct example.

### Fixed: a moved shell page carries its inbound links (#298, leg 1)

- `docs/cli.md` became `docs/shell-cli.md`, and the site-owned pages that linked to `/cli/` kept pointing at it - so an upgraded 1.5/1.6 tree failed `docs links` for a URL it never wrote. `update` now rewrites the exact old permalink of a page it moved, in site-owned docs prose only, and names every rewrite (`docs/index.md: links rewritten /cli/ -> /shell-cli/ (the page moved)`). Verified end-to-end on a real 1.6.0 stamp: `DOCS LINKS: PASS` where it was `FAIL (1 broken)`.

### Fixed: an upgrade reconciles the release lane with its declaration (#298, leg 3)

- A tree stamped by 1.5-1.7 carries a `publish.yml` the old shell wrote unconditionally, and the current render writes `release: { publishers: [] }` - so the release-lane gate failed a tree the site never touched, right after a clean `update`. Generated surfaces are `sync`'s and `publish declare`'s, so the update walk skips them and nothing reconciled the two. `update` now removes the shell's lane when the config declares no publishers, names it in the report, and drops its receipt row; `--check` names it without writing, and a tree that declares publishers keeps its lane.
- Found by the upgrade matrix: stamp a site with each published version, upgrade with the current tarball, run the battery. 1.8.1/1.8.3/1.9.0 upgrade clean; 1.5.1/1.6.0/1.7.0 (1,510 downloads a week) land red on three gates. Legs 1 (a moved docs page leaves an inbound link broken in a site-owned page) and 2 (the config re-render invents `routes` from nav that the tree's `routes.jsx` never had) stay open in #298.

## [1.9.0] - 2026-12-19

### Fixed: the token pass split the pack namespace, and the layout slot could not pass the lint

- **`create` shipped `packs/public__DOCS_BASEURL__-ledger`.** The template's token pass replaced the docs baseurl (`/coreforge`) and the brand (`coreforge`) blindly, so the pack's own name - which contains the shell's name - was cut in half in every stamped docs page: a directory that exists nowhere, described in the page that says where the pack lives. A token now matches only as a whole identifier (`[A-Za-z0-9_-]` on both sides), the residue scan uses the same rule, and `tests/template.test.cjs` pins the pack name surviving verbatim.
- **A layout kit is a pack, resolved flat.** `layout.kit` and `create --layout` read `packs/public/layouts/<kit>/`, and a nested directory under the pack root is a hard `lint:packs` refusal (`VIOLATION layouts [manifest-missing]`), so a kit could never pass the battery from there. Kits resolve at `packs/public/<name>/layout.jsx` now, the way every other pack does, and `create` refuses a name with no `layout.jsx` by naming the path it looked at. No fallback: no kit ever shipped from the nested path.

### Changed: packs carry the project that owns them

- **The shell's one pack is `coreforge-ledger`, and the old name breaks with a signpost.** `packs/public/ledger/` became `packs/public/coreforge-ledger/` with `name: "coreforge-ledger"` in the manifest and `renamedFrom: ["ledger"]` as the record. The old name does **not** resolve: `create --theme ledger` and `check-pack` both refuse it and read `renamedFrom` to say where it went (`it was renamed "coreforge-ledger" - pass --theme coreforge-ledger`). No alias map, deliberately - an alias that outlives its rename is a permanent second name for a pack that no longer has that name, and it rots both ends: the old name keeps being written, and the map keeps being maintained. `docs/theme.md` states the rule (`<project>-<pack>`) and why.
- This is the host half of [packstruct#150](https://github.com/dhaupin/packstruct/issues/150): the spec should require a namespaced (flat, dash-separated) pack name, and define `renamedFrom` plus a lint that fails an old name still in the tree. coreforge is the first adopter of the shape it asks for.

### Changed: the release lane is a switch, not a default

- **A stamp with no `--publishes` ships no `publish.yml`.** The CLI's own refusal already said "drop `--publishes` to stamp without a lane", and the template shipped one anyway: an npm lane, to a `"private": true` package, in every three-page site. The declaration and the workflow now agree on "none" - `release: { publishers: [] }`, no lane, `create: no release lane (no publishers declared)` on stdout, and `coreforge publish declare --publishes npm` renders the lane later when the tree decides to cut. The other lanes (test, docs-deploy, staging fast-forward) still stamp.
- **The release line is a token in the template, not the dogfood's value.** `lib/template.mjs` tokenizes `release.publishers` into `__PUBLISHERS__`, so a stamp carries the set it was made with (or `[]`) instead of inheriting `['npm']` from the shell's own config. `siteFromConfig` reads the declaration back, so a re-render round-trips it.
- **`doctor` says "none" instead of failing to render.** A tree that declares no publishers printed `LANE: could not render this tree's lane (no publishers ...)` - a render error for a deliberate state. It now prints `LANE: none (no publishers declared)` and the new `declaresPublishers(root)` reads the raw declaration, since `declaredRelease` refuses an empty set by design.

### Fixed: the help advertised a profile that no longer exists

- **`coreforge create --help` still listed `app`** ("app has no stamp yet") after #281 retired it - a version after the flag stopped existing. The help is the first thing a new site reads; it now names the four profiles that stamp.


### Added: one tree, more than one package (one tag names one package)

- **`release.packages: [{ dir, docker }]` lets a tree ship a server and a dashboard from one lane.** A single tag cannot name two versions, so the tag names the package instead: `vX.Y.Z` is the root package (every existing `v*` flow is untouched) and `<name>@<version>` is a nested one. A resolve step reads each declared `package.json`, matches the pushed tag, and refuses a tag that names none or two - by name, before anything builds. No name or version is copied into the generated lane, so the resolution cannot drift from the packages it reads.
- **The image job runs only for a package that ships one.** `docker: false` opts a package out, the docker job is guarded on the resolved package, and the release job is `!cancelled() && !failure()` so a skipped image job does not skip the release (skipped is not failed). Every `run:` step in the publish and image jobs defaults to the resolved package dir; the verify leg `cd`s into it and judges the tag the resolve step produced; the release notes read `--root` the same dir.
- **A prerelease publishes under `next`, and the ladder reads the tag it wrote.** `0.1.0-alpha.1` sent to `latest` serves an alpha to every plain `npm install`; the publish step derives the dist-tag from the version and `verify-release` compares `dist-tags[next]` for a prerelease instead of `dist-tags[latest]`.
- **npm and docker read `packages`; pypi and crates refuse it by name** rather than half-honouring it - a tree with a wheel and a second package owns its own lane.
- A tree with no `packages` renders the single-package lane it always had (no resolve step, no job defaults, `v*` only, the old `if:` strings), held by a test.

### Fixed: a fresh stamp was not a fixed point of `update`, and three edges around it

A QA pass that stamped real sites from the template, installed the packed tarball into them, and ran the whole ladder. Four findings, each one invisible to the dogfood because the dogfood is the one tree whose values happen to match the defaults.

- **`update` rewrote a root-mounted identity.** `siteFromConfig` read `docs.baseurl` with `||`, so an empty baseurl (a root mount - the custom-domain case, and a *valid* answer) fell back to `/<name>`. The re-render then disagreed with the stamp, so a fresh site's very first `coreforge update` reported `updated: site.config.js, docs/connectors.md, docs/release-lanes.md`, **wrote `/qasite` over the adopter's `''`**, rewrote every internal docs link with the new prefix, and left `docs.url` stale - which `sync` then refused. Now `??`: a real empty answer is not a missing one. This is the same family as the `profile`/`kit`/`pack` loss already in this file: `fill` treats a falsy value as absent, so every default in that map has to be spelled for it.
- **The docs-links gate read the baseurl token, not its value.** `sync` writes `baseurl: ""` for a root mount, and the gate's `(\S+)` captured the two quote characters, making the prefix `""` - truthy - so a freshly stamped site refused all eight of its own links with `use ""/why/`. Worse in the other direction: a quoted `baseurl: "/sub"` never matched a real link, which silently disabled the missing-prefix check that exists to stop dead links shipping (the gate's own comment records the dogfood shipping two). The value is now parsed like `check-docs-frontmatter` already parsed it, and `/` means "no prefix".
- **`verify-release` with no flags printed a Node stack trace** (`node:fs:483`, `readCheckout`) instead of usage, whenever it ran outside a checkout. Usage is answered before the checkout is read, and a missing or malformed `package.json` now fails by name.
- **`publish declare` accepted a package dir that escapes the tree.** `{ "dir": "../outside" }` rendered `working-directory: ../outside` into the lane and `declare --check` called it PASS; GitHub resolves that against the checkout, so it either fails at the cut or publishes something that is not in the repo. The config reader now refuses an absolute dir or one that normalizes above the root, and normalizes the rest (`web/../web/dashboard` -> `web/dashboard`).

- **`create --npm <name>` baked a bare `href` into every page.** The npm field is rendered as `<a href={site.npm}>npm</a>`, so it has to be a URL, and the natural answer to `--npm` is the package name. `--npm qasub` was written verbatim, and `coreforge build` on the fresh stamp then refused the whole tree: `FAIL why/index.html: internal link to missing target: qasub` (poststruct reading `href="qasub"` as a relative link). A bare name now expands to `https://www.npmjs.com/package/<name>`, the same shorthand rule `--repo owner/name` already had; a URL is kept as given. `--org` was the same class one field over - `--org qasub` wrote `org: { url: 'qasub' }` - and a bare `org`, `org.url`, `maker.url`, or `npm` is now refused by name in `create` and in the identity validator, which is the `docs.host` rule ("a missing scheme makes the docs lane read every internal link as a relative path") applied to the three link fields that had escaped it.

- **A docs-only stamp's CI lane was red on the first push.** `create --docs-only` (and `--profile docs`) keeps `web/src/shared/` - the prose the docs half projects - and no `web/package.json`, but the stamped `test.yml` ran `npm install --prefix web`, `npm run build --prefix web`, and the poststruct audit of `web/dist` unconditionally, so each one died with npm's ENOENT and the adopter had no lane at all. The three app-surface steps now carry the same `hashFiles('web/package.json')` guard the optional tools already used; the tree gate and the docs build still run on every shape.

- **`create --publishes` stamped a package that could not publish.** The adopter template ships `"private": true` (a website is not an npm library) and the lane refuses a private package at the cut, by name, after the tag and the GitHub release exist. A tree that asked for publishers asked to publish, so it now gets `"private": false`; the default stamp keeps the flag and `create` prints where the release runbook removes it, instead of the adopter meeting it at the first cut.

- **`update` rewrote the receipt of a tree it called "up to date".** The receipt's rows are the update base, and the generated surfaces - `docs/why.md`/`what.md`/`how.md`, `docs/assets/*.css`, the rendered publish lane - are written by `sync`/`publish declare` *after* the template walk. `create` recorded their pre-sync hashes and `update` dropped the rows entirely (`ownership === 'generated'` was skipped before it was recorded), so the first update changed seven rows on a docs-only stamp and one on a web stamp while reporting no work. `create` now syncs before it writes the receipt and records what is on disk, `update` records the same for a generated row instead of dropping it, and both hash text through one `hashFor` (CRLF-normalized) so a checkout cannot read as a hand-edit.

- **The `app` profile is retired; docs on/off is a switch, not a type.** `app` existed to say "the same shell, no docs half", but it could not be stamped (the template ships `docs/`) and no adopter used it - 15 family repos carry a `site.config.js` and none declares `app`. It was also the *only* way to make `docs.enabled: false` legal: `check-profile` refused docs-off under every other profile, so retiring it alone would have made a supported shape (a landing tree with no docs lane, already covered by `tests/docs-only.test.cjs`) unexpressible. So `docs.enabled` is unconstrained now - any profile may turn the docs half off - while `docsOnly` stays the `docs` type's own declaration, because it decides which half the routes describe. `--profile app` refuses as unknown and names the registry.
- **`check-theme-parity` crashed on a tree with no docs half.** It read `docs/_layouts/default.html` unconditionally, so a docs-less tree died with an `ENOENT` stack instead of a verdict - the one gate standing between that shape and a green `doctor`. It now compares the web surface alone and says so; a docs half that exists with no theme surface is still a named failure ("run `coreforge sync`").
- **The display name was stamped as the npm package name.** npm validates the package name at publish time - after the tag exists - and `--name "Vant OS"` stamped `"name": "Vant OS"`, which `npm publish` refuses with `Invalid name: "Vant OS"` (verified with `npm publish --dry-run`). `package.json` carries the slug (`vant-os`) now, or the package name from a bare `--npm` answer (`--npm @vant/os`); the display name stays everywhere a human reads it. A name that slugs to nothing (no latin characters) is refused before anything is written, naming both remedies.
- **A la carte: the lane gate only knew the site's declaration.** `check-release-lane` read `site.config.js` and nothing else, so in exactly the trees `release.config.json` exists for (a product repo with no site) the manifest rule never ran: `publish declare --publishes npm,docker` rendered a lane that passed its own gate and then died at the cut, after npm had already shipped. The gate now reads both surfaces through the renderer's own reader, and names the file it judged.
- **`create --publishes docker` stamped a tree its own gate refused.** The pre-write manifest check kept a hand-written list of `pypi`/`crates` and went stale the day docker was added, so `--publishes npm,docker` stamped 97 files and then failed `doctor` with "declares the docker publisher but the tree has no Dockerfile". The list lives with the renderer now (`missingManifests`), `create` refuses before it writes anything (a Dockerfile already in the target dir is honoured), and `publish declare` refuses the same way instead of rendering a lane that reds later.
- **`--publishes ''` widened to npm.** An empty set is a typo, not a request: `publish declare --publishes ''` used to hand back an npm lane nobody asked for. It is refused by name now, in both verbs.
- **`coreforge check` failed four gates in a product repo.** A tree with no `site.config.js` - the a la carte shape - got PERF/NAV/META/PROFILE failures about a file it is not supposed to have, so the one tree that declares a lane could not run the gate that judges it in CI. Those gates now skip in an a la carte tree (with a line saying so), and a tree that was stamped keeps the question: its receipt means a vanished `site.config.js` still reds.

- **`update --adopt` silently decided the fate of a drifted tree's shell files.** Adopt records the shell's render, so a shell file whose bytes are something else is recorded as the site's - the only safe reading, since it cannot tell an old shell's copy from a hand edit, but the consequence was invisible: the file is frozen, and the next shell change to it arrives as a staged conflict instead of an update. `--adopt` now names those files (`drifted: ...`) with that consequence and the remedy. It is named once, at the decision, and not on every update: the dogfood itself owns six files that differ from the adopter render, so a standing line would train people to skip the report it belongs to.

- **`update --adopt` wrote a receipt its own next update rewrote.** Adopt recorded the template render for every row, and the generated surfaces are the one place the render is *not* the content: on a docs-only tree `docs/assets/content.css` is the site's own projection, so `--adopt` claimed bytes that were never in the tree and the next `update` corrected the row while reporting no work. Both paths now go through one `receiptHash`, so adopting a tree and updating it is a fixed point on every shape. The dogfood's own receipt is refreshed in this commit for the same reason - the lane row named a render the tree does not carry.

Tests: `tests/update-roundtrip.test.cjs` (the first update leaves the receipt alone, on the docs-only shape where most of the tree is generated; `--adopt` is a fixed point on the same shape), `tests/adopter-ci.test.cjs` (the app-surface steps are guarded), `tests/create-publishers.test.cjs` (a stamp that declares publishers can publish; a plain stamp keeps the template flag), `tests/identity-links.test.cjs` (a bare org/org.url/maker.url/npm refused by name, `--org` with no scheme refused before a file is written, `--npm qanpm` expanded in the stamped config), `tests/update-roundtrip.test.cjs` (a fresh stamp is up to date on its first `update --check` under both a root mount and a deploy path; `update` leaves `site.config.js` byte-identical; the stamped links carry the right prefix), four legs added to `tests/docs-links.test.cjs` (quoted `""`, `/`, quoted `/sub` refusing and accepting), and two to `tests/publish-packages.test.cjs` (four escaping shapes refused, a normalized one rendered clean). The round-trip test fails without the `??` fix - checked by reverting it.

### Fixed: a prerelease could take over every channel at once

- **The Docker job built and pushed `:latest` unconditionally, so tagging `v1.2.0-alpha.1` repointed the image every `docker pull` resolves to.** It now derives `latest` from the version (a prerelease ships as its own tag only) and says so in the log. This is the same bug the npm lane had, one registry over - found by asking what a version means to each channel rather than by a cut going wrong.
- **`gh release create` marked a prerelease as a normal release**, which makes GitHub serve it as the repository's "Latest release". The release step now passes `--prerelease` for a hyphenated version, and `verify-release` asserts the flag matches the version, so a cut that lands in the wrong channel reds the ladder.
- Documented as one rule in `DEPLOY.md` ("Channels: what a version means"): the version's shape decides the npm dist-tag, the docker tags, and the release flag, with no knob - `1.2.0` -> `latest` everywhere, `1.2.0-alpha.1` -> `next` + its own image tag + a prerelease.
- Tests: `tests/publish-channels.test.cjs` executes the derivations (the docker probe against four versions, the push step against a `docker` stub that records its argv, the release-flag case, the npm dist-tag) and pins `distTagFor`.

### Added: a la carte - the lane without a site

- **`release.config.json` is the same declaration for a tree that will never be a site**: `{ "publishers": ["npm","docker"], "packages": [{ "dir": "." }] }`. `coreforge publish declare --publishes npm,docker .` creates it and the lane in a repo that has a `package.json`, with `tagTrigger` armed on a fresh declaration (a product repo's release is a tag). A tree with a `site.config.js` keeps its `release:` block authoritative and the JSON file is ignored.
- `publish declare` and `publish declare --check` no longer require a `site.config.js`: they read whichever surface the tree uses, and refuse a directory that has neither a site nor a package by name. `check-release-lane` reads a bare tree the same way.
- Docs: `DEPLOY.md` carries both sections (multi-package, a la carte).


_1.9.0 folds the staged, never-published 1.8.4 work, so the manifest fix ships with the connector._

### Added: a Docker Hub publisher, the one registry the shell allows a stored credential for

- **`release: { publishers: ['npm', 'docker'] }` renders a second job that builds the image, pushes `<account>/<package>:<version>` and `:latest`, and records the manifest digest the registry minted.** The image name comes from the tree's own `package.json` (scope stripped) and the account the token belongs to, so no image coordinate is copied into a config that can drift from the package.
- **The proof is the digest, not the tag.** A tag is a mutable pointer: the job uploads `image-digest.txt` (the release attaches it) and runs `verify-release --docker <image> --version <tag> --digest <sha256:...>`, which mints a pull token, reads the `Docker-Content-Digest` the registry serves now, and refuses a value the cut did not push. A repointed tag fails at the cut instead of in a user's `docker pull`. Verified live against Docker Hub (`library/hello-world`) in all three shapes: served, repointed, and unknown repository.
- **The OIDC law gains its one declared exception, and keeps its teeth.** Docker Hub has no trusted publishing, so its connector declares `credentials: { kind: 'stored', names: ['DOCKERHUB_USERNAME','DOCKERHUB_TOKEN'], why }`; the registry refuses a stored credential with no names or no reason, and `check-release-lane` refuses a lane that reads *any* secret no connector declares. A dry run builds the image (under a local `dry-run/` name) and never logs in, pushes, or proves; the login fails closed by name when either secret is absent, before anything is built.
- `NEEDS_MANIFEST` gains `docker: 'Dockerfile'`, so a tree that declares the publisher without the file it builds is refused by name, and the lane gate now recognises `docker push` as a publish verb (a dry-run cannot push).
- Docs: `docs/connectors.md` carries the connector, the image naming, the digest proof, and the amended law.

### Fixed: the brand census refused an adopter's own art, by filename

- **The filename leg walked `web/` and `docs/` in every tree and refused any path carrying the site's own name, so railyard's `web/public/railyard-logo.jpg` failed its own census.** That rule earns its keep in the SHELL's tree (the art master shipped as `flowforge-logo.jpg`, and `create` must never stamp the shell's art into a site), but an adopter naming its art after itself is the normal thing to do - and the literal list is derived from the CURRENT config, so the leg could never catch a previous brand in an adopter's tree anyway. It only ever refused a legitimate file.
- The leg is scoped to the shell now (a tree with `MANIFEST.md`), and the PASS line says which half ran. Two legs: the shell still refuses the filename, an adopter's own art passes.

### Fixed: a docs page's `version:` was the shell's, frozen at the release it was written in

- **The token pass matches the shell's CURRENT version, so a docs page written at 1.8.0 shipped `version: 1.8.0` in every stamp cut after the shell moved on.** `templates/site/docs/theme.md` and `release-lanes.md` carried the literal 1.8.0, `connectors.md` carried 1.8.4 - a stamped site advertising a version it does not have, in a frontmatter field the site owns. Found by the 1.9.0 bump: the regenerated template stopped carrying `__SITE_VERSION__` and carried the old number instead, which is the whole signature of a value-matched token.
- The field is structural now: any `version:` in a docs page's frontmatter is tokenized, whatever number it holds, and a template leg refuses a literal in that field (the same shape as the 1.6.0 prose and 1.7.0 dependency-pin collisions - a value match only holds until the value changes).

### Fixed: every light-default site shipped a near-black manifest, the dogfood included

- **`sync` derived `web/public/site.webmanifest`'s colour from the pack's DARK half whatever `theme.defaultMode` said** - `paperMap(...)[first].dark`, hardcoded. A light-default site therefore got `#0a1113` in the manifest and `#edf3f2` on first paint: near-black browser chrome and a dark PWA splash over a pale page. That is the 1.7.1 fix overshooting in the other direction (it removed a pale status bar from every dark site by always taking the dark paper), and the dogfood's own manifest carried it - the shell is `defaultMode: 'light'`, which is why nothing noticed.
- Found by bumping **railyard** from coreforge 1.5.0 to 1.8.3: its committed manifest said the light paper, `sync` wanted to paint it dark, and `doctor` reported it as a stale derived surface rather than a wrong one.
- `prePaintPaper(site, css)` in `lib/theme-paper.mjs` is now the one derivation of "the paper the boot paints before storage is consulted" - the site's default scheme AND mode - and `sync`'s manifest target delegates to it.
- `check-theme-boot` gained the leg that would have caught it: it reads the manifest and refuses a `background_color`/`theme_color` that is not the first-paint paper, naming `web/public/site.webmanifest:<line>`. A pack swap or a `defaultMode` change now fails at cause instead of shipping the wrong splash.
- Consumer action: `coreforge sync` after bumping (the manifest is a derived surface). Light-default adopters get their manifest corrected; dark-default ones are byte-identical.

### Fixed: a hand-written lane was judged as a rendered one, and never told why

- **`check-release-lane` - which now runs in adopter trees - reported "verify job has no npm ladder (--npm)" against a lane that cannot have one.** A tree stamped before the lane was rendered from the release line has no `publish:` block in `site.config.js`, so its `publish.yml` is hand-written and will never match the rendered shape. The two missing steps were the symptom, not the cause, and the fix - declare, then render - was nowhere in the message.
- Found on **railyard**, stamped at coreforge 1.5.0: its lane verifies the registry version, integrity, provenance, the GH release, and the attached tarball by hand. That is real verification and the gate still refuses it, correctly - a hand-rolled copy of the ladder drifts from the tool's - but both ladder messages now end with the cause: "site.config.js declares no publishers, so this lane is hand-written; add a `publish:` block and run `coreforge publish declare`".
- The migration note for a 1.5/1.7 adopter is now readable off the gate output: bump, `coreforge sync` (the manifest is the right half of the pack now), declare publishers, `coreforge publish declare` to re-render the lane - then expect `META` (the 70-165 description window) and `NAV` (a link with no route) to have opinions about content written before those gates existed.


### Fixed: create declared a registry whose artifact it never wrote (and crashed on a qualified one)

- **`create --publishes pypi` (or `crates`) stamped a tree that refused its own `release-lane` gate on the first check**: the declaration named a publisher whose job reads `pyproject.toml` / `Cargo.toml` at cut time, and the template writes neither. The tree said `create: PASS` and then `doctor: FAIL`, with the failure only visible to whoever ran doctor.
- **`create --publishes npm,pypi,pypi:native,crates` threw a raw stack halfway through the stamp** - `pypi:native` builds its own artifacts, so it ships its own job fragment, and a fresh tree has none. 97 files were already on disk when the renderer threw.
- Both are now pre-write refusals naming the file that has to exist first (`pyproject.toml`, `Cargo.toml`, or `lib/publish/lane/jobs/<id>.<dist>.adopter.yml`), so a refused `create` still leaves nothing behind. The documented path works and is tested: a directory that already has the manifest stamps and grades clean (`doctor: 0 fail(s)`).
- `applyPublishers` is wrapped at the create call site as well: a renderer error prints its own message instead of a stack trace.

### Fixed: a stamped tree's packs README linked to a file it does not have, and named a repo with a space in it

- **`packs/README.md` linked `../MANIFEST.md`**, which is the shell's own per-file receipt - a stamped tree does not have one, so the link was dead in every adopter. The related-docs line keeps the two files a tree does carry.
- **`dhaupin/packstruct` shipped as `[Mycelium contributors/packstruct](https://github.com/Mycelium contributors/packstruct)`** - the template tokenized the family owner with `__AUTHOR__`, which is the site's DISPLAY author, so every GitHub URL in the packs contract carried a space and resolved to nothing. The family rigs get their own token (`__FAMILY_OWNER__`, filled with the shell's owner), the way `dhaupin/freestruct` already had `__LANE_REPO__`; `__AUTHOR__` stays the display name in `site.config.js`.
- `tests/template.test.cjs` now stamps a tree and refuses a relative markdown link that does not resolve, a link destination carrying whitespace, and any unfilled token - the three checks that would have caught both.

### Fixed: an update that called four unresolved conflicts "up to date"

- **A staged conflict was reported once and then forgotten.** The receipt advanced to the new content even though the tree kept its own copy, so the next `update` had nothing to stage and printed `up to date` over files that still differ from the shell - and `update --check` exited 0 on them, while `doctor`, counting the same directory, kept naming them. The staging dir is the record now: every run reports `staged: <path>` and `--check` exits 1 until the copy is merged and deleted (which is the only thing that clears it). Found on mycelium, which had four staged copies from an earlier shell and a clean bill of health from `update`.

### Fixed: cuts nothing judged, and two that would have died on the tag

- **`check-release-lane` was skipped in every tree that cuts a release.** It was registered behind `templates/adopter`, so it ran in the shell and nowhere else - the gate that exists to catch a second publishing workflow never ran in the adopter trees where the lanes actually live. It now runs in any tree shipping `.github/workflows/publish.yml`, resolves the connector registry from the installed package (`node_modules/coreforge/lib/publish`), and refuses a workflow it cannot parse instead of skipping it in silence (`catch { continue }` judged nothing and said nothing).
- **Two publisher jobs could upload one artifact name.** `upload-artifact` answers a duplicate name with a 409 on the second upload, which only appears on a tag: a tree-owned `pypi:native` fragment that copied `dist` from the shell's composed cleanly, then died after npm had already published. The composition refuses the duplicate by name, and the gate reports it in a hand-edited lane.
- **A qualified publisher silently fell back to the shell's job for its registry**, so `pypi:native` with no tree-owned fragment rendered a second `pypi` job that built and published the same bytes. It is refused by name now - `create --publishes pypi:native` says so before it writes.
- **The npm skip check read a failed query as "not published".** `npm view ... || true` swallowed auth, network and 5xx failures exactly as it swallowed "no such version", so a registry hiccup published on top of a version that was already there and the cut reded with npm's E403 instead of the real cause. It reads the reason now (E404 is a new cut, anything else refuses), the rule the pypi and crates probes already stated - and their curls carry a 30s bound so a hanging index cannot stall a cut.
- **A `release: { ... }` a formatter wrapped was invisible.** Three readers (`check-release-lane`, `publish declare`, `publish declare --check`) matched the object on one line, so a wrapped one answered "no publishers" - silently in the gate, and as a misleading refusal in `declare`. The object is read by its braces now and written back in place.
- **`publish declare` wrote the wrong flavor in the coreforge repo.** It hardcoded the adopter lane while `--check` auto-detected the shell, so running it here replaced the curated lane with the stamped one and every later `--check` failed. Both readers share one flavor decision, and the shell lane is byte-identical to its render again.
- **`create --publishes pypi` widened the set to npm in silence.** npm is the gate's home so it is always declared, but a stamped package is `"private": true` and npm refuses to publish one - the lane it wrote could not cut at all. The widening is printed, and the npm gate refuses a private package by name before anything ships (a dry-run dispatch still runs: it publishes nothing).

### Fixed: a broken identity named nothing, and a build that rendered the old site

- **A `site.config.js` that does not parse reached the caller as `SyntaxError: Unexpected token '}'` with no path** - or, from `sync`, `update` and `build`, as a bare `node:internal/modules/run_main` stack. `loadSiteConfig` refuses it by name now (`coreforge_bad_site_config: <path> does not parse (...)`), the two script tops catch that refusal, and the eight gates that load the identity (pack, brand-census, docs-theme, apps, theme-boot, ownership, and the ones that already caught it) print `GATE: FAIL (coreforge_bad_site_config: ...)` instead of a Node internals trace.
- **`build` rendered the OLD site when the identity had been edited without `sync`.** The web bundle imports the synced view (`web/src/site.config.js`), so a route added or removed in the root config changed nothing until someone remembered to sync - the prerender happily emitted the previous site. `build` now probes the synced surfaces and warns by name before it renders (`build: WARN the synced identity is stale ... run coreforge sync`); `sync --check` and `doctor` still fail hard on the same drift.

### Fixed: padded answers, and a pin the shell had no business rewriting

- **`create --name '  Padded Co  '` stamped the spaces into the identity.** Answers land in one-line config/YAML/JSON values and in every title, so a padded name, tagline, author or url carried its padding into all of them. Every string answer is trimmed on both paths (flags and `site.json`); a name that is only whitespace is a missing answer, refused before anything is written.
- **`update` rewrote a deliberate non-registry spec.** A site testing an unpublished build pins `"coreforge": "file:../coreforge-1.8.4.tgz"`; the shell-pin rule replaced it with the bare version, and the next `npm ci` died with ETARGET on a version that does not exist yet. Non-registry specs (`file:`, `link:`, `github:`, a path) are left alone and reported as ignored; version, range and dist-tag specs still follow the shell.

### Fixed: the release body would have omitted every fix since the last tag

- **`release-notes` extracted the version's section while `## [Unreleased]` still carried 22 sections.** The publish lane pipes that extraction into `gh release create --notes-file`, so tagging `v1.8.4` as staged would have published a body covering one older section and none of the fifteen fixes above. It refuses now, names the count, and names both fixes (fold them in, or bump the version and date a new one).
- **The `[1.8.4]` section was dated before the work it now carries.** It was never tagged or published (npm stops at 1.8.3, no `v1.8.4` ref), so the section is folded and dated the day it ships.

### Fixed: a name and a flag the shell accepted, and the release verbs that named nothing

- **A short name stamped a tree whose own `npm run build` refused it.** poststruct warns below 10 characters and the shipped gate's budget is zero, so `create --name Xy` produced `Terms | Xy` (10 chars, fine) and a 2-character home title (not fine). The home title now carries the tagline until the name alone clears the floor, and a one-character name - where every page title falls short - is refused by name before anything is written.
- **`create --template <dir>` was parsed and ignored.** It stamped the shell's own 97 files and said nothing about the tree the caller pointed at. It is an `update` flag; `create` refuses it and names `update --adopt`.
- **`release-notes` and `verify-release` in the wrong directory threw a bare `node:fs` ENOENT stack** (`binding.readFileUtf8`). Both name the file and the fix now.
- **`publish declare` in a directory that is not a site reported `ENOENT: ... site.config.js`.** It names the tree now.

### Fixed: `doctor` was not the whole battery, and the docs-only stamp failed one of the gates it skipped

- **`create --docs-only` (and `--profile docs`) stamped a tree that fails its own `check --all`.** A docs-only site keeps one file from `web/`, so `web/src/pages/layout.jsx` is absent by design - and the layout gate threw `layout kit not found` instead of reading the site's own declaration. It skips the way `check-ownership` already does (`docsOnly` or `profile: 'docs'`).
- **`doctor` ran the tier-1/2 slice, so it passed trees that fail `check --all`.** That is how the docs-only failure hid: doctor said PASS, `check --all` said `layout FAILED`. doctor is the verb that answers "is this tree actually OK", so it runs the full battery now (39 gates on the dogfood, ~0.2s more), and `create`'s promise - a fresh stamp is doctor-clean - means the same thing as `check --all`.

### Fixed: the third corner - two destinations, and a root that is not a site

- **`create <dir> --root <other>` wrote one tree and ignored the other.** `--root` won silently. Two destinations is now a refusal that names both, and nothing is written.
- **A root with no `site.config.js` reported a Node internal.** `check` printed `Cannot find module '/x/site.config.js' imported from lib/root.cjs`, and `sync` threw the ESM loader's stack. Both name the tree and the fix now (`no site.config.js at /x/site.config.js - this is not a stamped site`); a refusal carries a `coreforge_*` code so a caller can print one line and a real bug keeps its trace.

### Fixed: the rest of the sweep - the refusals that left a tree, and the receipt that could not be read

- **A refused `--publishes` left a half-stamped tree.** The publisher set was validated after every file was written, so `--publishes npm,rubygems` printed a correct refusal and left a directory with no receipt, no sync, and a `doctor` that failed three ways. It is a choice like the theme now: validated with the others, before anything is written.
- **A bad `site.json` threw a stack, or a TypeError from inside the fill.** `{not json`, `[]`, and `{"name": 42}` all escaped as raw parser or `name.slice` stacks. Each is now a named refusal, and nothing is stamped.
- **`--version 2.1` stamped a tree npm cannot pack.** The publish lane compares the tag to the packaged version; `2.1` is not semver. It is refused by name now, and a leading `v` is stripped (`--version v2.1.0` -> `2.1.0`).
- **A long name derived a description the meta gate refuses.** 200 characters produced a 282-character description against poststruct's 70-165 window. The derived sentence is built to fit (a shorter tail, the name clipped at a word boundary), and a supplied `--description` outside the window is refused with the window named.
- **A receipt that is not JSON threw a stack out of `update` and `doctor`.** An interrupted checkout or a hand edit now reads: `.coreforge/stamp.json is not valid JSON (...) - coreforge update --adopt re-records the baseline`, and `doctor` reports it as a finding.
- **`update` would run an older shell over a newer tree.** Every comparison assumes the tree came from this shell or an older one; an older one reads the newer files as site edits (staged conflicts) or regresses them. A stamp naming a newer version is refused by name, for `update` and `update --check`.

### Fixed: five edges a sweep of `create` and the docs gates turned up

Every one of these stamps a tree that fails its own check, or ships a link that 404s.

- **A pipe in the name broke the page heading.** `--name 'A|B Labs'` wrote `# A|B Labs docs`, and the docs style gate reads a pipe in a heading as a table cell the heading swallowed - so `create` produced a red tree from a legitimate name. The fill escapes the pipe in ATX headings (Markdown renders `\|` as `|`), and the gate now ignores an escaped pipe, which is a character rather than a separator.
- **`--docsUrl` alone produced an identity nobody serves.** It set `docs.url` and left `docs.host`/`docs.baseurl` derived from the site url and the name: `url: https://docs.example.com/x`, `host: https://docs.doc.example.com`, `baseurl: /doc-site`. `create` accepted it and the tree's docs gate refused it. The url now supplies its origin as the host and its path as the baseurl, a trailing slash is trimmed, and `validateIdentity` refuses a trio that disagrees (`docs.url` must be `docs.host + docs.baseurl` - the lane joins the two).
- **A baseurl that is a string prefix of an unrelated path was read as one.** With `baseurl: /r`, `/release-lanes/` started with `/r`, so the link gate stripped two characters and called a real page a bad permalink. The prefix check needs a path boundary now.
- **Two dead links shipped with a green gate.** `docs/connectors.md` linked `/release-lanes/` and `docs/release-lanes.md` linked `/connectors/`, both without the site prefix, so both 404 on the dogfood and on every stamped site. The gate's prefix branch skipped them silently; it now refuses a link that names a real permalink without the prefix and prints the href to use.
- **`.gitattributes` is the site's, not the shell's.** It is a per-repo fact (binary art, linguist rules, eol overrides) exactly like `.gitignore`, and mycelium - which has had its own for longer than the shell has - collected a staged conflict for it on the first update after the shell shipped one.

### Fixed: `create` refuses the three ways its destination or its answers are wrong

Each one used to end in a wrong tree or a raw stack trace:

- **An unknown flag was dropped in silence.** `--docs-baseurl /sub` (the documented spelling is `--docsBaseurl`) stamped `baseurl: '/b'` - the fallback from the name - and said nothing. The parser, the positional scan and the refusal now read one table (`CREATE_FLAGS`), so a flag cannot be accepted by one and ignored by another; an unknown flag fails with the near miss named and the valid set printed. `--dir` is a real alias for the positional target (the test helpers passed it and it only worked by accident).
- **A target that is a file** surfaced as `Error: EEXIST: file already exists, mkdir` with a Node stack trace. It is now `create: FAIL (<path> is a file, not a directory)`.
- **A directory that is already a site** kept the foreign `site.config.js` (create never clobbers) and then failed inside `sync` - `theme.schemeKey is required` - naming a field the caller never wrote. It is now `create: FAIL (<path> already has a site.config.js - it is a site)`, with the `update` path in the hint. A tree with a `.coreforge/stamp.json` is still re-creatable, which is the documented idempotent path.
### Fixed: doctor named the staged-conflict marker as a conflict, and a stale lock named nothing

Found by running a real `update` on a copy of mycelium (1.8.1 -> 1.8.4):

- **`.coreforge/updates/.gitignore` was reported as a conflict file.** It is the self-ignore marker `update` writes so the staged copies never show up as untracked noise; doctor told the reader to "merge or delete" it, and deleting it puts every staged file back in `git status`. The count also disagreed with `update`'s own report (6 vs 5). The marker is skipped now, and the list names how many it truncated (`+N more`).
- **A lock refresh that failed named nothing useful.** npm ends its failure with `A complete log of this run can be found in: ...`, and that was the line `update` reported as `lockStale`. It now names the first real `npm error` line.

### Fixed: an identity value that breaks the surface it lands in

`create` splices the answers into the template as plain text, so a name, tagline, description or author that carries a quote, a backslash, or a colon landed inside a literal it broke:

- **`--name "Bob's Tools"`** wrote `name: 'Bob's Tools'` - a `site.config.js` the next `import()` cannot parse. `create` had already written 96 files, so it left a half-stamped tree and a raw loader stack trace, and its own `doctor` failed. The fill now escapes a value only where it lands **inside** a literal (an odd count of the enclosing quote before the token), in JS and JSON files; a comment keeps the plain value, and prose is untouched.
- **`--name "Acme: Tools"`** wrote `title: Acme: Tools docs` in every docs frontmatter - a YAML mapping, not a string, so the docs lane failed at build time. A frontmatter line whose value YAML would misread is now a quoted scalar (`title: 'Acme: Tools docs'`); the heading and prose keep the plain name.
- **A line break in any rendered answer** stamped the whole tree and then failed in the derived-surface pass. `create` now validates the answers with `validateAnswers` before it writes, so it names `name must be a single line` and stamps nothing.

### Fixed: a Windows checkout is the same tree, and a site stamped from npm keeps its ignore file

Two ways the shell depended on bytes that a real checkout does not have:

- **CRLF.** `core.autocrlf=true` is the Git for Windows default and Notepad writes CRLF, so a Windows clone failed `check-docs-frontmatter` (`---\r` is not the frontmatter opener), `check-docs-theme` and `check-theme-boot` (byte compare against a LF render), reported every derived surface as `DRIFTED`, and never took a shell fix again - the stamp is a byte hash, so every CRLF file read as "the site edited this" and the next shell change arrived as a conflict. The comparisons now normalize to LF (`sync --check`, the three docs gates, `publish declare --check`, doctor's LANE, and `update`'s stamp hash, which stays compatible with every existing LF stamp), and the shell ships a `.gitattributes` (`* text=auto eol=lf`) so a clone is LF in the first place.
- **`.gitignore`.** npm strips a `.gitignore` from every tarball, so a site stamped from the published package got no ignore file at all - `node_modules/`, `dist/` and `.coreforge/updates/` were committable - while a stamp from a checkout got one. The template now carries `gitignore.txt` and `gitattributes.txt`, and the stamp writes them back dotted; the release scan still refuses a dotfile in the tarball.

### Fixed: four surfaces sync writes were read as the shell's

`update` decides what it may replace by asking `lib/ownership.mjs` whether a path is shell-owned, site-owned, or generated. Four files `sync` writes were classified **shell**, so every update compared them against the template render - one valid content among several. A tree that vendored its own pack (`create --theme ledger`) got `docs/assets/docs-theme.css` and `web/src/theme-paper.js` staged as a conflict the moment the shell's default pack changed; a tree that edited its own `web/src/apps-menu.css` or `content.css` got the docs projection staged the same way. Found by running a real update on a copy of mycelium after the tool-name fix changed the default pack's header: `conflicts: docs/assets/docs-theme.css` for a file the shell never wrote.

The four are `generated` now, which is what sync already did with the other eight targets. `tests/ownership.test.cjs` reads `lib/sync.mjs`'s target list and refuses a shell-owned one, so a new sync surface cannot re-open the class.

### Fixed: `build` ended a failing leg in a Node stack trace

`coreforge build` runs the shell's audits (`check-head`, `check-shipped`) as a ladder. A failing audit printed its own named cause - `SHIPPED: FAIL (poststruct refused the baked tree)` with the file and the reason - and then the wrapper died on `execSync`'s throw, so the last fifteen lines of a CI log were `at checkExecSyncError (node:child_process:943:15)` and the cause scrolled off the top. The wrapper now prints `build: FAIL (<leg>)` and exits with the leg's status.

### Fixed: a stamped site was told to run its own name

`create` and the template generator share one blind pass: every occurrence of the dogfood's site name becomes `__NAME__`, and `fill` puts the adopter's name back. The dogfood's site name is also the TOOL's name, so the pass rewrote the commands the shell's own pages teach. A tree stamped with `--name "Acme Tools"` shipped `npx Acme Tools create ./my-site`, `npx Acme Tools sync`, `npx Acme Tools check && npx Acme Tools doctor` and `npx Acme Tools update` - four commands that do not exist, in `docs/how.md`, the page that tells a new site how to run it. The same pass hit the generated headers (`/* Acme Tools shell theme`, `GENERATED by Acme Tools sync`), the release and theme pages (`Acme Tools publish declare --check`, `Acme Tools create <dir> --theme ledger`), the JSX comments on the shared pages, and the /packs contract's rig name.

`lib/template.mjs` protects the CLI's own spellings first - `coreforge <verb>` for the twelve verbs, `coreforge#<issue>`, `coreforge ENGINE`, and `**coreforge**` - as `__COREFORGE_CLI__`, a token `fill` already knew (`coreforge`) and nothing emitted. The plain name pass then only sees the site's name. Prose that described the shell as the site is now neutral at the source: "the shell exists to make that copying a build step", "the shell's default theme", the theme page's owner table, and "an older version of the tool". A stamped tree now reads `npx coreforge create ./my-site` and `The docs for Acme Tools`, and `tests/template.test.cjs` pins both halves (the token and the stamp). The theme header carries no token at all now, so `tests/theme-token.test.cjs` asserts the neutral header instead of the site name - the #204 requirement (a stamped tree never reads a raw scaffold token) holds with nothing left to fill.

### Fixed: what the probes demand, and what a knob typo does

A heavy pass over mycelium (npm + PyPI + native wheels + crates) found four ways the tool could answer a question nobody asked:

- `check-action-pins --root .` scanned the tree's own directory instead of `.github/workflows`, found no YAML, and reported `PASS (0 ref(s) across 0 workflow(s))` on a tree with 67 real refs. The flag was filtered out as a flag and `.` taken as the workflows dir. `--root <dir>` is now the family's flag, and a scan that finds nothing is a **FAIL** - absence of evidence is not evidence.
- `verify-release --pypi --name mycelium-db` made `--name` the dist directory and answered "`--pypi: --name does not exist`". Every value-taking flag now refuses a flag as its value (`--pypi expects a value, got --name`).
- the bin probe demands `--version` from any package with a `bin`, and that contract was documented nowhere and had no opt-out. mycelium's published 0.3.0 CLI answers `mycelium-db: unknown option: --version`, so the ladder refused it - correctly, and with no way to say "this CLI has no version output". `--no-bin-probe` is that way, the SKIP is named, and the refusal names the contract and the opt-out. `docs/release-lanes.md` states all three probe contracts.
- `create` and `update` disagreed about a fresh stamp: `update` re-renders `site.config.js` from the template, and the fill map carried no `profile`, `theme.pack`, or `layout.kit`, so the first update of a tree stamped seconds earlier blanked all three (`fill` treats a missing key as empty). `update --check` on a fresh stamp answered `updated: site.config.js`, and after the write the config read `profile: ''`, `kit: ''`, `pack: ''`. Nothing failed - the gates default an empty value - which is why it survived. Found by stamping a tree, building it (7/7 pages rendered), and running `update --check` on it. The fill map carries them now, and a test pins "a fresh stamp is already up to date".
- `release.binProbe: false` is how a tree whose CLI answers no `--version` declares it. The `--no-bin-probe` flag alone was half a fix: the lane is generated, so an adopter adding the flag by hand gets refused by `publish declare --check`. The knob renders the flag into the verify step. It also caught a second-order bug: the renderer has two readers of the release line (`laneFor` for `--check`, `applyPublishers` for the write) and the knob first reached only one, so `declare` wrote a lane that `--check` refused - the round trip is a test now.
- the prose-flow law (AGENTS rule 9) had a tool and no gate. `lib/unwrap-prose.cjs` joins hard-wrapped paragraphs, nothing in the battery ran it, and the shell's own README, `docs/shell-cli.md` and three `labs/prd-*.md` files were hard-wrapped while the rule said they could not be - 12 of 65 living files when the gate was written. The tool also had no `--check` (so it could not be a gate at all) and read a flag as a path, dying in `readFileSync` with a raw ENOENT. It has `--check`, refuses an unknown flag by name, refuses a run with no paths (a vacuous pass) and refuses a missing file by name; `lib/gates/check-prose.cjs` runs the check over the living surfaces and names file:line; `coreforge prose [--check]` is the verb an adopter uses on their own prose.
- `update` reported two conflicts that were the tool's fault. The publish lane is RENDERED from the tree's own release line, so it can never match the npm-only template render: classified as a shell file, every tree declaring more than npm got `conflicts: .github/workflows/publish.yml` for a lane `publish declare --check` calls current. It is `generated` now. The stamped battery lane says in its own comment that it is "yours to edit", and every mature tree does - shell-owned read that as a conflict on every update, the same noise that moved `.gitignore` to the site. It is site-owned now, and a gate fix still reaches the tree through the installed package.
- `publish declare --check` on a tree with a typo'd release knob either threw a raw stack trace (`rubygems: no connector in lib/publish`) or silently read the typo as the default: `publishers: 'npm'` (a string) read as "no publishers", `tagTrigger: 'yes'` read as false. Each knob is refused by name now, the unknown-registry message lists the known set, and the CLI reports the refusal as a FAIL.

### Fixed: the seam between a pin bump and the lane it renders

`doctor` now says it out loud: if the publish lane on disk is not the lane this coreforge renders, it prints `LANE: ...` next to the `UPDATE:` line. Nothing else in the battery compares the two, so a pin bump used to leave a lane rendered by the old tool with no signal at all - the lane is what publishes, and it was the one shipped surface with no owner check.

`release-notes` takes `--root <dir>` (the family's flag) and refuses an unknown flag by name. A flag read as a version used to produce `no "## [--version]" section in CHANGELOG.md - the tag and the changelog disagree`, which blames the changelog for a caller's mistake.

`verify-release`'s set comparison now names the tree it packed (`packed HEAD abc1234, tree version 1.8.4`) instead of "the release commit", and adds a drift hint when the tree's version is not the version being verified. The check was always right - the lane runs at the tag, so the pack is the release commit - but a hand-run on a tree that has moved read as a registry problem.

`tests/publish-lane-invariants.test.cjs` grew a `bash -n` pass over every `run:` block of all 16 lanes: an unbalanced `if`/`fi` or a `case` with no `esac` in a fragment used to surface only on the runner, after the tag existed.

### Fixed: a refusal is not a missing version, and the lane can be re-run

The pypi probes read `curl -sf`'s exit status, which is non-zero for a 404 (this version is new) and for a 403/429/5xx (the index is declining to answer) alike - so a refusal published over a version that was already served. Both fragments read the status code now: 200 skip, 404 publish, anything else stops the job with the code. Same shape as the crates probe, and the same reason: crates.io refuses a client it does not recognise.

A re-run of the combined lane now rewrites the release notes (`gh release edit`) instead of leaving the first render's notes in place. `release-notes` refuses an *empty* changelog section, not a wrong one, so before this the only way to correct published notes was a manual edit - the doc claimed the job "mints or updates" the release, and it only minted.

`release.environments` can name a publisher's gate by its full id (`pypi:native`), falling back to the registry (`pypi`), so a tree whose native project is registered under its own environment can say so; the map parser also keeps a `:` in the key, which it silently dropped before.

`coreforge publish declare --check` compares the lane on disk to the lane this renderer produces and names the first differing line. A hand-edited lane, or one rendered by an older coreforge, drifts silently otherwise - and the lane is what publishes.

### Fixed: a gate read the virtualenv, and a gate the battery could not run

`coreforge check` failed in any tree with a virtualenv: the fiction-signature walk skipped `node_modules`, `_site`, `.git` and `dist`, and read everything else - so a third-party README inside `.venv/lib/python3.12/site-packages/` was judged as the site's own claim. mycelium's faiss README ("blazingly fast") red the whole battery for a tree that had done nothing wrong. One shared skip list now covers dependencies, caches and build outputs (`.venv`, `site-packages`, `target`, `__pycache__`, `vendor`, ...) and the three gates that walk the tree use it.

The Liquid-filters leg was worse: `coreforge check` passes `--root <tree>` to every gate, and that gate read only `argv[2]` - so the battery ran it against a directory literally named `--root`, found nothing, and exited 0. The tree's Liquid was never scanned by `check` at all, and the silence hid it. It takes `--root` (scanning `<root>/docs`), keeps the positional for its own battery, and says SKIP when there is no `docs/` instead of passing in silence.

### Fixed: crates.io refused the client, and a version census that read two files of five

`verify-release --crates` polled for six minutes and then reported that a version which WAS served was missing. crates.io refuses any request whose `User-Agent` it will not accept, node's default is one it refuses, and the poll read the 403 as propagation lag. Every registry read names the client now (`coreforge-verify/<version>`), and a 401 or 403 fails at once with the refusal in the message - a refusal is not a lag, and retrying it reports the wrong cause. The crates job's probe had the same defect in the other direction: `curl -sf` treats a 403 as "not served", so a re-cut would have published over a served version. It reads the status code and names the refusal.

The version census read `package.json`, a root `pyproject.toml` and a root `Cargo.toml`, and nothing else - so mycelium's five version surfaces were censused as two. A workspace root states its version under `[workspace.package]` and has no `[package]` table, which read as "no version"; the dotted spelling of an inherited field (`version.workspace = true`) was not recognised at all; and the native wheel's own `pyproject.toml` was never opened, though it is a separate PyPI project that can drift from the npm package. All three are read now: the walk covers manifests three levels deep outside sample, fixture, and build directories, a member that inherits resolves to the root's workspace version, and a member that inherits from nothing is still refused rather than guessed.

### Fixed: the release waits for every publisher, and a scope keeps its tarball

The release page carried only the npm tarball on a four-registry cut, and the first fix for that was half a fix. `release` declared `needs: publish`, so it started the moment npm finished and attached whatever had been uploaded by then - the tarball, and sometimes the crate - while the native wheels were still building on four operating systems. Those wheels reached their registries and never reached the release. The renderer waits for every publisher job it composes now (`needs: [publish, publish-pypi, publish-pypi-native, publish-crates]`), and `check-release-lane` refuses a lane whose release does not wait for every job that uploads an artifact, naming the ones it left out.

The verify leg asked for `$NAME-$V.tgz`. npm flattens the scope into the filename it packs (`@acme/widget` -> `acme-widget-1.2.3.tgz`) and the release attaches that basename, so the leg red on the first cut of every scoped package - the name the template itself tells adopters to use. It derives the flattened name.

The verify leg packs the release commit and compares that set to the tarball the registry serves, so the two legs have to pack with the same npm - and they did not. The publish job installed the trusted-publishing floor (`npm@^11`) while the verify job used whatever setup-node's node 22 carries (npm 10). The pack set is npm-version sensitive: mycelium's tarball carries a nested `integrations/vant/README.md` under npm 10 and 11 and loses it under npm 12, so a verify leg on a different major reds a cut that landed. Both lanes install the floor in the verify job now.

The adopter lane's header stopped contradicting its own body. It said the tag trigger was off until you uncomment it, when `release.tagTrigger` renders it; that the file was yours to edit, when a tree that declares publishers re-renders it from the fragments and a hand edit is lost; and it named one adopter's environment gate where the `release.environments` knob now belongs.

### Fixed: the dry run completes - a proof is a step class, not a verb

`mode: dry-run` got partway on a real tree and failed. Two classes of step must not run when nothing was published, and the renderer only knew one of them.

A publish step names a publish verb (`npm publish`, `gh-action-pypi-publish`, `cargo publish`, `twine upload`), so the renderer finds it wherever it came from. A proof step asserts that a registry serves the bytes this build made, and its command belongs to the tree - a maturin wheel is proved by the tree's own script - so no verb can recognise it. On mycelium's lane three proof steps would have run against registries that received nothing: the pypi and crates proofs whenever the version was not already served (0.4.0's case) and the native one unconditionally.

The fragment now declares the class: `x-proof: true` on the step. The renderer composes the same `inputs.mode != 'dry-run'` guard it composes for a publish step, and strips the marker, because an unknown step key is a workflow error.

Two things had to change for that to be safe.

Composition moved from the assembled lane to the fragment. A line scan over the assembled text cannot tell a step from an item of `strategy.matrix` or of a `with:` array, and a guard spliced into one of those is not a workflow - it is a parse error four hundred lines from the cause. A fragment is one job with one `steps:` list, so its items are unambiguous. The indent comes from the first item rather than from the `steps:` key, because YAML allows the list at the key's own indent as well as one deeper; a comment is never structural, and a sibling key after the last step ends the list.

The composer parses what it composed. js-yaml runs on the result, and the fragment that produced bad YAML names itself and the offending line; the same check proves every step it meant to guard carries the guard and that no marker survived. The four earlier attempts at this composition each discovered their breakage in an unrelated test four hundred lines away.

The hand-written guards left the six shipped fragments. A guard written twice is a guard that drifts, and the composer reproduces the shipped lane byte for byte from fragments that no longer carry it.

A publish credential is a publish step too. `crates-io-auth-action` exists only to mint the token `cargo publish` spends, and a dry run must not fetch one: crates.io refuses the exchange when the job does not declare the trusted-publishing environment, which turned mycelium's first real dry run red in the one job the proof fix had already made reachable. It joins the verb class.

### Fixed: the tools the battery runs are declared, not installed mid-lane

`npm run verify` could not pass on a fresh `npm ci`. Its `lint:packs` leg needs packstruct, and packstruct was not a devDependency - the lane installed it `--no-save` inside the step. So the only tree that could run the full ladder was one where someone had already installed the tool by hand, and the failure read as a red tree (`PACKSTRUCT_MISSING`) rather than a missing declaration.

The same shape sat one level out. poststruct was declared and also installed `--no-save` in the step, so the declared pin and the installed one were two facts that happened to agree. A stamped site had both tools only as ad-hoc installs, which meant its battery could not be reproduced locally at all.

packstruct and poststruct are exact devDependencies now - in the shell's manifest and in the stamped site's - so `npm ci` is the install in both trees, and a hand-run gets the version CI runs. The lanes still run the verb, which is what proves the declared version is the one that ran; only the redundant install steps left. crashtest and eyestruct stay install-on-demand: they are arm-gated slots, and installing a browser harness on every push to run nothing is worse than a `--no-save` line that never fires.

`check-manifest-pins` reads both sources now. It derived pins from `npm install <engine>@<version>` lines only, so the first removal would have reported the table's own rows as orphans; a manifest declaration counts as a pin, exact only (a range is a floor, and prestruct's floor is `check-prestruct-pins`' business), and a disagreement between the shell and the stamped manifest fails naming both sides. `coreforge update` already merges missing template keys into a site's `package.json`, so an existing adopter picks the two declarations up without a hand edit.

`npm run check` runs the pack lint too, so a pack manifest that would ride the published tarball cannot break while the local battery is green, and `prepublishOnly` (which calls `check`) refuses the publish. `verify` no longer names the leg twice.

### Fixed: the ladder's allow list is derived, not remembered

The verify job passed `--allow "web/,docs/,tests/,labs/,packs/,templates/,.github/"` as a literal in its `run:` block, and that literal was the only place the exemptions were written down. Two things followed from it.

A hand-run without it reported this shell's own `packs/` as forbidden. The 1.7.0 sign-off ran the ladder by hand, got four forbidden-prefix hits, and read them as a tarball defect - the remedy written down afterwards was to drop `packs` from `files`, which would have taken `create --theme ledger` away from every npm consumer, since the pack it vendors is the one riding that directory. The ladder was not wrong about the file; it was wrong about the tree, because the only statement that `packs/` is deliberate lived in a workflow.

The literal had also rotted. `web/`, `docs/`, `tests/`, `labs/`, and `.github/` are not in `files` and have never been in a published tarball, so five of the seven names described a tree this is not. `packs/` was the one that mattered, and it was the one a careless edit could have dropped.

`--allow auto` derives the prefixes from `package.json`'s `files`: every entry that names a directory becomes a prefix, decided against the tree on disk (a trailing slash decides it for a fixture with no tree behind it). `files` is the declaration npm publishes from, so a list read from it cannot drift from the tarball it describes. The lane passes `auto` now, and DEPLOY's cut sequence names the same command, so the hand-run and CI return one verdict.

Two refusals keep it honest. A wildcard, a negation, or a whole-tree entry is refused by name rather than approximated - `files: ["*"]` would exempt the entire tarball from the prefix rule, which is the opposite of what `--allow` means - and so is a tree with no `files` at all, rather than an empty allow list passing in silence. The suffix and dotfile rules still apply inside an exempted prefix, so a smuggled `.env` or `.map` is still refused.

Three tests. The live tree's own tarball passes with the derived list, which is the receipt the literal never had. The derivation and its two refusals are pinned directly. And a doctored tarball carrying a directory `files` never declared is still refused by name, which is what makes `auto` a derivation and not a blanket pass.

### Fixed: the proof runs the installed tool, and the environment has to be named

The cross-repo pass over mycelium's four-registry lane (`dhaupin/mycelium#122`) found three things a rendered lane could not say for itself. None is a render bug; each is a fact about the world outside the renderer that the lane had assumed.

**An adopter's proof step had nothing to run.** The pypi and crates adopter fragments end with `npx --no-install coreforge verify-release`, and `--no-install` means what it says: with no devDependency on disk it exits `npx canceled due to missing packages and no YES option` (reproduced on a clean clone). The shell never noticed because it runs `node lib/verify-release.cjs` - the shell IS the tree - so the adopter fragments were the only ones that could fail this way, and they fail *after* the publish landed: the cut ships, then reds. Both fragments now carry `actions/setup-node` and the `npm ci`/`npm install` line the publish job already used, and `check-release-lane` refuses the shape: a job that runs the installed tool must install it.

**The environment name belongs to the registry.** `release.environments: true` named every publisher's gate after its registry id, which is a guess about a value the tree cannot change: a trusted publisher is registered on the registry's side, under a name, and mycelium's crates.io registration is `crates-io`. A mismatch does not fail at the render - it fails the OIDC exchange on the first real cut. The knob takes a map now (`{ crates: 'crates-io' }`), the registry id is still the default, and `publish declare` reads and preserves the map: a bare `--environments` leaves a tree's own answer alone, and only `--no-environments` replaces it.

**The adopter's release page carried only the tarball.** The shell's release job has attached every artifact since the multi-artifact shape landed (`mapfile -t ASSETS < <(find ...)`); the adopter template still uploaded `$(ls .../*.tgz)`. An npm-only site cannot tell the difference, which is how it survived: a multi-registry tree's release page silently hid the wheels, the sdist, and the crate. The adopter carries the shell's block verbatim, guard included.

Receipts: `node lib/publish/render.cjs` rewrote the stamped lane, `templates/site` was untouched (the adopter lane renders npm-only), the two byte-for-byte render tests still hold, and the battery is 478 tests with 28 gates green. Two tests are new (the environment map, and "a job that runs the installed tool installs it first") and one changed: "the adopter fragments are the shell fragments plus the installed tool" strips the install block before comparing, because the adopter now needs one step the shell does not.

### Fixed: the dry-run guard is the renderer's job

A dry-run dispatch on a real tree reached `pypa/gh-action-pypi-publish` on four OSes of the native matrix. The shell's publish steps were guarded; the tree-owned fragment was not, and no test could see it - the guard was hand-written per fragment, so a tree that writes its own got nothing and nothing said so.

The renderer composes the guard now. Any step whose `uses` or `run` names a publish verb gets `inputs.mode != 'dry-run'`, wherever the fragment came from, composed into the condition it already carries rather than added beside it. A tree-owned fragment is covered by construction.

Two tests prove it: the dry-run check renders **both flavors**, and a new one renders a synthetic tree fragment with an unguarded publish step and asserts the renderer guards it. The second is the one that would have caught the failure.

Hand-written guards in the shipped fragments are now redundant. They stay for one release because they document the intent, and because removing them and the renderer's coverage in the same commit would leave nothing to compare against.

## [1.8.3] - 2026-12-16

### Fixed: the adopter lane missed the third mode

1.8.2 added `mode: dry-run` to the shell's lane template only. The adopter template - the one every family tree renders - still offered two modes, so the first dispatch against a real tree was refused with `Provided value 'dry-run' for input 'mode' not in the list of allowed values`.

The guard test rendered the shell flavor, so it was green on the half that worked and silent on the half that did not. Both templates now carry the mode, and the test renders **both flavors**: a lane change that reaches only the shell fails the battery.

The same shape of mistake as a floating Action ref: a guard that covers one surface reads as coverage and is not.

## [1.8.2] - 2026-12-16

### Added: `mode: dry-run`

A third dispatch mode. Every declared publisher runs its gates, installs, builds, and package checks; every publish step is skipped; `release` and `verify` skip. `verify-only` judges what is already served, `dry-run` judges what would be.

The probe's skip guard is inverted under the mode, so a dry-run of an already-released version still builds - the normal case, and the whole reason to run one. Job names carry the mode, so a dry-run artifact is never mistaken for a publish artifact.

Every publish step's guard is composed into the condition it already carried (`inputs.mode != 'dry-run' && <existing>`), never a second `if:` key: a duplicate key makes the whole lane unparseable.

Proved on a dispatch: the npm job ran green, release and verify skipped.

### Fixed: the docs and the runbook

`docs/release-lanes.md` and `docs/connectors.md` describe the third mode and the composed-guard rule. `DEPLOY.md` names `.coreforge/stamp.json` as a version surface with the bump sequence - the 1.8.1 cut was refused there after the tag was pushed. And `publish declare` says that it writes the config and the lane but not the derived surfaces, which is how a tree's `web/src/site.config.js` drifts until `sync-check` catches it.

## [1.8.1] - 2026-12-16

### Fixed: everything the first real cut of the lane found

v1.8.0 was the first tag cut by the generated lane, and it earned its keep by failing in four places that only a real cut can reach.

The release job looked for its assets with a `ship/*/*` glob, which was a guess about where `actions/download-artifact` puts files. It finds them with `find` now, and the emptiness check counts rather than testing a string that a failed glob leaves behind.

A draft release is not a shipped release. Deleting and re-pushing a tag after the lane ran orphans the release, and GitHub re-attaches it as a draft; the lane's idempotent branch then said "already exists" forever, and the API hid the draft from a read-only token, so every later run reported the release missing. The release job publishes an existing draft, a freshly created release is asserted published, and the gh ladder names the draft instead of reporting a 404.

The gh ladder also polls for the release object, the way the npm leg already polls for a version. And `mode=verify-only` derives the version from the tree, so a lane can be proved green without cutting a new tag.

### Fixed: two declaration edges

`pypi:` with nothing after the colon was accepted and written back as a second distribution, which would have rendered a job reading a distribution named `''`. It normalizes to `pypi`. And a qualified entry is validated by its connector (`pypi`), not by its whole string, so `pypi:native` is no longer refused as an unknown registry.

## [1.8.0] - 2026-12-16

### Changed: the release lane takes what mycelium's had, minus the weight

mycelium publishes to four registries (pypi, native wheels, npm, crates.io) and its `release.yml` had things the shell's npm lane did not. Two came across, in both copies of the lane:

- `gh release create --verify-tag`. A dispatched publish without it lets `gh` mint the tag from the default branch, so a manual run could cut a release object pointing at whatever `main` happened to be.
- Least-privilege permissions, escalated per job (`contents: read` at the top, `id-token: write` on publish, `contents: write` on release only) instead of granting write and OIDC to the whole workflow.

A third was considered and declined: `environment: npm`, where a protection rule (required reviewers, a wait timer) attaches and every cut records a deployment. A stamped site has no environment configured, so shipping it by default would either fail on a repo that restricts environment creation or add a settings step to every adoption. The docblock says where the line goes and what it buys, so the adopter who wants the gate adds one line.

A fourth, smaller thing did come across: `npm pack --dry-run` runs before the publish. The battery proves the tree and `prepublishOnly` rides the publish, but neither shows the file list that is about to become immutable on the registry, and a `files` mistake is the one class of error a publish cannot undo.

What the shell's lane has that mycelium's does not: the verify leg compares the *served* tarball's sha512 against the registry's own integrity metadata and diffs the GH source tarball against `git archive` of the release commit. mycelium's verify compares local digests against the registry - the same truth for pypi and crates, but it says nothing about the release object. That is the one thing mycelium should take back; the pypi and crates legs themselves are their own version, designed as OIDC connectors rather than a wider default (labs/prd-multi-registry-release-lanes.md).

### Added: qualified distributions, workspace crates, and the adopter's door

The mycelium dry run said the model was registry-shaped and the world is distribution-shaped. Three fixes follow from it.

A publisher entry may name a distribution: `pypi:native` renders `publish-pypi-native`, fills `{{distribution}}` in the fragment, and looks for a tree-owned fragment (`lib/publish/lane/jobs/pypi.native.adopter.yml`) before the shell's. A maturin-built wheel is not a `python -m build` wheel, and the shell cannot know every build system - so the tree that owns the build owns the step.

A crate is selected by package: `release.cratesPackage` puts `-p mycelium-db` on both `cargo package` and `cargo publish`, and the name and version come from `cargo metadata` rather than a TOML read of the root. That is what makes a workspace resolve - the member inherits `[workspace.package]`, which a root manifest read cannot see at all - and a tree with several members is refused by name with the candidates listed.

`coreforge publish declare --publishes npm,pypi,crates [dir]` is the adopter's door: it writes the declaration and renders the lane for a tree already on the shell, with no `create`. The adopter lane no longer carries `__NAME__` (the release title is the repo name), so a declare needs no fill; the residue guard stays as the net for any future token.

### Added: create --publishes

`coreforge create --publishes pypi,crates` writes both halves at once: the declaration into the new tree's `site.config.js`, and that tree's `publish.yml` rendered for the same set. A stamped project can no longer claim a registry its lane does not publish to - the failure this model exists to prevent, caught at birth instead of at the first tag.

Two things the work taught. `npm` is always first, because the tag-equals-version gate lives in its job; a caller who lists it later gets it moved rather than an error, since the intent is unambiguous. And the rendered lane goes through the same `fill()` the rest of the template does - writing the raw render put `__NAME__` back into the stamped file, which the existing placeholder-residue check caught immediately. That check earned its keep.

`tests/create-publishers.test.cjs` stamps three trees: one with pypi and crates, one without the flag, one asking for an uncurated registry. Each asserts what the tree got, and the first also asserts no placeholder survives.

### Added: the adopter lane, and the 0.x refusal as a declaration

The stamped lane is generated now, not authored: `npm run template` writes `templates/adopter/.github/workflows/publish.yml` from the same renderer the shell uses, and `template:check` refuses drift. The adopter fragments for pypi and crates are the shell fragments with `npx --no-install coreforge verify-release` in place of the in-repo script, and a test pins that relationship rather than trusting two copies to stay in step.

The 0.x publish refusal is off by default and opt-in per tree via `release.refuseZero`. It was a family policy for one lane - the OIDC lane serves 1.0.0+, and 0.x was the manual ship lane - not a safety property, and most projects start at 0.x. A tree that ships 1.0.0+ only says so; the shell no longer decides for it. The gate that remains in every lane is the one that matters: on a tag push, the tag must equal the packaged version.

### Added: pypi and crates publish jobs, each proving its own bytes

The lane can now publish to all three registries. `lib/publish/lane/jobs/pypi.shell.yml` builds with `python -m build`, publishes through `pypa/gh-action-pypi-publish` on OIDC, and then runs the `--pypi` verify leg on the served files. `crates.shell.yml` runs `cargo package`, mints a token with `rust-lang/crates-io-auth-action`, publishes, and runs the `--crates` leg on the `.crate` it built. Both actions are SHA-pinned, and both jobs are idempotent: they ask the registry whether the version is already served and skip rather than fail a re-run.

The proof sits inside the publishing job, not only in the verify stage. A lane that can push to PyPI without checking what PyPI serves would break the law the registry states, and a separate job that can be skipped is not a law.

Two rules fell out of writing them. `npm` must be declared first, because the 0.x refusal and the tag-equals-version gate live in its job - the renderer refuses any other order by name. And the release job now downloads every artifact and attaches all of them instead of one hard-coded tarball, so it does not care how many publishers ran; an empty ship directory is refused rather than released.

The pypi and crates legs also poll now, on the same knobs the npm ladder uses: every one of these registries serves a version before the API that answers for it catches up, and calling that first miss a failure would red a cut that landed.

### Added: the lane is rendered from the declaration, and the shell dogfoods it

`lib/publish/render.cjs` composes `publish.yml` from the publisher set a tree declares, and `sync` writes it - the lane is a generated surface like the theme files, with `sync --check` refusing drift. The shell dogfoods it: `release: { publishers: ['npm'] }` in its own `site.config.js` renders its own lane, and `sync` said `up to date` on the first run because the template was split out of that file. The template carries what is the same for every tree (the docblock, the gate, the release and verify stages); a connector carries the job that differs. The first publisher keeps the historical job name `publish`, because `release` and `verify` need it by name and renaming it would churn every adopter's lane for nothing.

The acceptance test is the shipped file: an npm-only render reproduces `.github/workflows/publish.yml` and the stamped adopter copy byte for byte, and the template was derived from those files rather than written fresh, so the generator cannot drift from the lane without a test failing. Two guards keep the render honest: it is shell-only for now (a stamped site's lane is written by `create`/`stamp` from the adopter template), and it only rewrites a lane file that already exists, so a tree that never asked for a lane never grows one. The brand-contract fixture copies `lib/` file by file and had to learn about `lib/publish/` - that was the one thing standing between the renderer and the dogfood.

A declared publisher with no job fragment is refused by name, which is why `pypi` and `crates` are not usable yet: their descriptors exist, their lane jobs do not, and a config that claims pypi while the lane publishes npm is exactly the drift this model exists to end.

### Added: the verify legs, and one version across manifests

`lib/verify-release.cjs` gained the two legs the connectors promised. `--pypi <dist-dir> --name <pkg> --version <v>` compares every local wheel and sdist against the digest the registry publishes and refuses a served file this build did not produce - an sdist that never made it, or a wheel from an older build, is a broken version even when the name and version look right. `--crates <file> --name <crate>` compares the local `.crate` checksum against the version record the registry serves. Both are proven against a real HTTP server in `tests/publish-verify-legs.test.cjs`, so the assertions have a standing receipt instead of living only on release day.

`lib/version-census.cjs` derives one version from `package.json`, `pyproject.toml`, and `Cargo.toml` and refuses a disagreement by name. A Cargo version inherited from the workspace is refused rather than guessed, because the census reads source and never infers. `lib/gates/check-version-census.cjs` is tier 2 with a `when` guard: a tree with one ecosystem prints SKIP, since a check that can never fail proves nothing.

### Added: the publish-connector registry

`lib/publish/` is the registry the connector docs describe, and the first slice of the next version. One descriptor per registry - `npm`, `pypi`, `crates` - declaring where its version lives, what it ships, how it publishes, what proves the served bytes, and what a human must register. Two laws are enforced by the loader rather than documented and hoped for: a connector with no `verify` leg is refused (no publish without proof), and a publish command naming a secret or token is refused (OIDC only). A third is enforced by `check-release-lane`: a tree that publishes to a registry the shell does not know is refused by name, so the registry cannot silently fall behind the lanes.

What is not built yet: the renderer that composes `publish.yml` from `release.publishers`, `create --publishes`, and the `--pypi`/`--crates` verify legs. The descriptors are inert until then, which is the point - the contract is reviewable and testable before anything generates a workflow.

### Docs: the two lanes, and the connector contract

`docs/release-lanes.md` states the split and why it exists - a publish is irreversible and gets the hard gates, a mirror is repeatable and must be cheap to re-run, and `workflow_dispatch` on `release.yml` re-attaches assets and rewrites notes without evoking the publish chain at all. `docs/connectors.md` states the descriptor a registry must satisfy (`version`, `artifacts`, `publish`, `verify`, `trustedPublisher`), works a non-npm OIDC flow through it (Maven Central), and marks what ships today versus what the PRD proposes - one npm lane now, the connector layer next. `DEPLOY.md` points at both.

### Fixed: `check-release-lane` failed every stamped site

The gate hard-coded the shell's two copies - `.github/workflows/publish.yml` and `templates/adopter/.github/workflows/publish.yml` - and required both. A stamped site ships one lane, so the gate refused every adopter with `templates/adopter/...: missing`, a file only the shell ships. It now requires the template copy only where the tree is the shell (the template lane exists, or the package is named `coreforge`).

### Added: one publisher, one mirror

The shape check proves each lane is sound; nothing proved there was only one. mycelium carries the stamped npm lane (dormant on `workflow_dispatch`) and a hand-written `release.yml` that also publishes npm - two answers to "how does a cut happen", and a dispatched run of the stamped lane could mint a second release object for a version that already had one.

Three rules now, in the same gate: no two workflows may publish to the same registry (npm, pypi, crates.io), no two workflows may mint the GitHub release, and `release.yml` may not publish at all - it mirrors what `publish.yml` shipped (labs/prd-multi-registry-release-lanes.md). mycelium fails all three by name, and the third names each registry it should move.

Detection reads `uses:` steps as well as `run:` ones: a pypi publish is an action (`pypa/gh-action-pypi-publish`), not a command, so a scan of `run` alone saw three of mycelium's four registries. `tests/release-lane.test.cjs` covers a stamped site with one lane, a second npm lane, two release minters, and a `release.yml` that publishes.

### Consumer action: run `coreforge sync` after bumping to 1.8.0

The default pack gained `citron`, so the three generated surfaces (`web/src/theme-paper.js`, `web/public/theme-boot.js`, `docs/assets/docs-theme.css`) differ for every site that does not ship its own pack. `check` reports the drift by name and the adopter battery's `sync --check` leg refuses the build, so a stale tree cannot ship - but the fix is one command, and it belongs in the bump, not in the red build that follows it.

### Added: a nav link with no route fails the check

The nav list feeds the header, the burger, and the footer on every page, so one stale entry is a 404 repeated site-wide. `route:check` proved the route table and the client agreed with each other; nothing proved the links the site writes into its own vocabulary exist. Running `check` over the family found it live: monoforge and packstruct both still carried `{ label: 'Kit', to: '/kit' }` after dropping the Kit page, and poststruct counted the broken link twice on every baked page.

`check-nav` (tier 2) walks `nav`, `footerExtras`, and `apps`, takes every `to`/`href`/`url` that starts with a single `/`, and requires a declared route (a parameter route matches by its static prefix). Absolute URLs and anchors stay the site's business. `tests/check-nav.test.cjs` proves a fresh stamp passes and a planted entry fails by label and target.

### Added: the description window is read at config time

The shell arms poststruct at `max-warnings 0`, and poststruct refuses a `<meta name="description">` outside 70-165 chars. So a 50-char description in `site.config.js` failed the build with a message about an HTML file, three gates away from the line that wrote it - govstruct's `/terms` page had one, and its landing description was 176 chars.

`check-meta` (tier 2) reads the same window from `site.description` and each `routes[].meta.description`, and names the route and the length. It is the same rule, moved to where the fix is. `tests/check-meta.test.cjs` proves both directions.

### Fixed: one gate registry, and CI runs all of it

The shell kept two gate lists: the tiered array in `bin/coreforge.mjs` (what `coreforge check` runs for an adopter) and the hand-written `node ... && node ...` chain in `package.json`'s `check` script (what this repo's CI runs). A gate added to one was invisible to the other. `check-nav` and `check-meta` would have landed in the tiered flow and never run in CI, and `check-static-profile` was reachable from `check` but absent from the CI chain.

The CI chain now runs both new gates and the static-profile gate, and `tests/gate-registry.test.cjs` holds the line: every file in `lib/gates/` must be reachable from the tiered registry (except the census tools that answer a question instead of gating), and every tier-1 and tier-2 gate must be reachable from the CI surface, expanding `npm run` references and reading the workflow. Removing one gate from the script makes it fail by name.

### Fixed: `profile:check` runs by default

`profile:check` sat in tier 3, so the default `coreforge check` - the one every adopter's battery runs - never executed it. tresridge has been shipping `profile: 'site'` for three releases: a profile the registry does not define, which `create` would have refused. The gate is tier 2 now, and tresridge's config is corrected to `landing` in its own tree. An unknown profile is a hard config error, not a deep-audit nicety.

### Fixed: the ownership existence rule belongs to the shell

`ownership:check` required every path in the ownership lists to exist in the tree it checked. That is the dogfood's rule - the lists describe what `update` may overwrite, and the shell ships every file it names. Run over an adopter (`check --all`), it failed all eight trees on `web/head.html` and `packs/.gitignore`, files a stamp writes only when the site asks for them, so the gate read as a promise the site had broken. The rule is enforced where the lists live (the tree that ships `templates/site/`) and the gate says so and passes elsewhere.

### Fixed: `create --profile docs` refused itself

The profile registry declares `docs` as docs-only, and `create` then demanded `--docs-only` separately: the two halves of one declaration disagreed, so the profile could not be stamped at all. The profile is the declaration now - `--profile docs` stamps `docsOnly: true` and the fresh tree passes `profile:check`.

`--profile app` still refuses, and says why: the template always ships the docs half, so an app profile has no stamp yet. The refusal used to name `docs.enabled: false`, a config field the CLI has no flag for, which read as a caller mistake rather than a missing feature. `tests/create-theme.test.cjs` covers both.

### Fixed: `create`'s profile refusal printed the known list twice

`checkProfile` already names the known profiles in its message, and `create` appended the list again, so a bad `--profile` read `unknown profile "site" (known: ...) (known: ...)`. One list now.

### Docs: the version protocol names no version

`AGENTS.md` opened the version protocol with "1.4.0 today" while `package.json` read 1.8.0 - three releases of drift in the file an agent reads first. The heading is numberless; the tree and the census hold the number, which is the family's own law for a doc that would otherwise drift.


### Added: a fifth paint scheme, citron

The two lime brands - creadev.org and prestruct - ship nearly the same palette: near-black paper, warm ink, one lime accent. Neither could name it, because the shell shipped one pack with four schemes and those palettes live hand-kept in their own trees (prestruct inline in its docs layout, creadev.org in a 491-line token sheet under different names).

`citron` is that palette as a scheme: `#080808` paper with a `#c8f000` accent in the dark half, and a light half weighted to `#5e7000` because the brands' own `#8aaa00` measures 2.52:1 on pale paper and fails AA. The weighting is the same move the base pack makes for indigo on pale sea paper, and `check-contrast` proves it: five schemes, ten surfaces, four text pairs each, lowest 4.61:1. Both sites switch to `theme.defaultScheme: 'citron'` when they adopt the shell, so neither needs a pack of its own.

The two tests that pinned the scheme list by literal (`shell-layout`, `theme-boot`) now derive it from the pack, so the next scheme is a pack edit and a sync rather than a test edit.

### Fixed: the docs sidebar lit Overview on every page

The layout decides the active row by normalizing the item's url and the page's url to bare segments and asking Liquid `p_path contains i_path`. The root item normalizes to the empty string, and `contains ''` is true for every string, so every docs page highlighted two rows: the real one, and Overview. Seen live on tresridge's docs at 1.7.0.

The root is equality now and everything else keeps containment, so a section page still lights its parent row. `tests/docs-sidebar-active.test.cjs` runs the shipped nav block through a narrow Liquid evaluator instead of asserting on the source, and its third leg replays the 1.7.0 expression in a fixture to prove the harness can still see the bug.

### Added: the why, what, and how pages, on both halves

The shell explained its parts only in passing: the landing listed audiences and verbs, and the docs went straight to the CLI reference. A reader deciding whether to adopt had nowhere to read the argument, and a reader already inside the rig had no single page that draws the line between what `sync` generates and what the site owns.

Three pages now carry that, each on both surfaces: `/why/` is the problem and the four things the shell does about it, `/what/` is the parts list (the identity, the pack, the generated set, the gates, the six hooks a site owns), and `/how/` is the path from an empty repo to a green check, one command per step with the receipt it should print. The landing routes and the docs nav both link them, and the template carries them tokenized, so a stamped site gets the same three pages describing its own shell.

### Fixed: a root-mount site can declare its docs half at `/`

`docs.baseurl` refused `''`, which is the value a site whose docs serve from the domain root has to give: the docs half of dhaupin.github.io lives at `/`, so every internal link joins as `{{site.baseurl}}/x` and an empty base is correct there. The validator only accepted a leading `/`, so that site could not run `sync` at all, and the refusal named no alternative. The rule is now "a path that starts with `/` or is empty": `''` passes, `/` still refuses (it is protocol-relative - a link would read `//x`), and so does a trailing slash or a bare segment. `tests/identity-baseurl.test.cjs` pins all four.

### Fixed: the webmanifest colour is the pack's paper, not a literal

`sync` wrote `background_color` and `theme_color` as `#edf3f2`, the LIGHT paper of the default pack, into every tree's `site.webmanifest`. On a dark site that is a pale status bar and a pale splash screen before first paint - the one colour the pack cannot reach, because the manifest is read by the browser before any CSS parses. The renderer now reads the default scheme's dark paper from the pack (the same value `theme-boot.js` applies pre-paint), falling back to the shell's built-in pack when a tree's own pack does not resolve. The test asserts the manifest equals the pack's `--paper` and is not the light literal.

### Added: shared pages, one source for both halves

The why, what, and how pages shipped twice: a JSX page on the landing and a hand-kept docs page, the same argument written out in both, and nothing that noticed when they disagreed.

A page that appears on both halves now lives once, as `web/src/shared/<name>.md`. The landing renders it through `web/src/components/Markdown.jsx`, a dependency-free subset (headings, paragraphs, lists, fenced code, quotes, inline code/bold/italic/links) chosen so the docs lane can render the same source. `coreforge sync` projects that body into `docs/<name>.md` with the frontmatter the docs lane owns (permalink, layout) plus the page's own title, description, and nav_order. Links are written root-relative and the projection prefixes `site.baseurl`, so one body serves a site at the domain root and a site at a project path.

The ownership split is the point of the seam: `web/src/shared/` is site-owned, so `update` never rewrites the words, and `docs/<name>.md` is GENERATED, so a hand edit is drift and `sync --check` refuses it. A tree stamped before the pages existed reports them under `needs:` and `--write-needs` seeds them with the route entry to add. A docs-only tree keeps `web/src/shared/` with the rest of its content, because those pages are prose, not a build surface.

Action item for a site that has edited its own `docs/why.md`, `docs/what.md`, or `docs/how.md`: those files are generated now. Move the prose into `web/src/shared/<name>.md` before the next sync, or the projection will overwrite it.

### Fixed: the dogfood's own theme pack said `__NAME__`

`web/src/themes/default.css` opened with `/* __NAME__ shell theme`, so the pack the shell's own site ships carried the scaffold token. Generated surfaces were never wrong - `sync` fills the token into `active.css` and `docs-theme.css` - but the source pack read as a template on the site that defines the template. The dogfood pack names `coreforge` now, and the token lives only in `templates/site/`, which is where a stamp copies it from. The battery pins both halves: the template still carries the placeholder (the fill stays load-bearing), and the dogfood's pack names the site.


## [1.7.0] - 2026-12-14

### Changed: the shell's CLI reference ships at `shell-cli/`, and update moves it there

The shell's docs page was `docs/cli.md`, served at `cli/` - the same path every adopter's own CLI page wants. `update` cannot merge two pages onto one permalink: it keeps the site's file and drops the shell's, so six of the nine trees in the 1.5.1 sweep silently lost the reference, and the two that kept it shipped a page they had rewritten. The template now ships `docs/shell-cli.md` at `shell-cli/`, and the docs index and nav link there. The shell's own page moved with it - `docs/shell-cli.md`, `coreforge.dev/shell-cli/` - so the shell serves the route it asks every adopter to serve, and `redirect_from: cli/` keeps the old URL landing. The template copy drops that line: a redirect is the dogfood's history, and shipping it would plant a stub at the site's own `cli/` and overwrite the page it wrote there.

**Action item for an adopter.** A tree whose `docs/cli.md` is still byte-identical to what the shell wrote has it moved, and the report says `moved: docs/cli.md -> docs/shell-cli.md`. A tree that wrote its own page keeps it at `cli/` untouched, and the shell's reference lands beside it at `shell-cli/`. Either way, a hand-written link to `.../cli/` in your own prose now points at your page (or 404s if you never wrote one) - the shell's verbs are under `shell-cli/`.

### Fixed: a staged conflict copy cannot be committed

`update` stages a conflicted shell file under `.coreforge/updates/` for a human to read and delete, and nothing marked that directory: after every update, nine trees' `git status` showed the staged copies as untracked noise, one `git add -A` away from being committed as if they were the site's work. The directory now ignores itself (`.coreforge/updates/.gitignore` holding `*`), so the marker travels with the directory and no adopter has to hand-edit `.gitignore` to be tidy.

### Changed: the identity file's module shape follows the tree

`site.config.js` is the site's file, so its module shape is the site's too - and the shell only ever wrote one shape. A tree whose root `package.json` is `"type": "commonjs"` (its own tool half is CJS, as eyestruct's is) could not load the ESM config `create` stamps: `sync` died on a raw `SyntaxError: Unexpected token 'export'`, and `check` reported it as `MOUNT: FAIL (Unexpected token 'export')`, which names neither the file nor the fix. eyestruct only works because someone hand-converted the file to `module.exports` and nothing recorded the rule.

One reader (`loadSiteConfig` in `lib/root.cjs`, re-exported by `root.mjs`) now serves every verb and gate, reads both shapes, and refuses by name when a config does not match the tree it sits in: `coreforge_config_esm_in_cjs_tree` or `coreforge_config_cjs_in_esm_tree`, each with the one-line fix. `create` reads the target's `package.json` and writes `module.exports` when the tree it is joining is commonjs, and the config's own header says which shape to use.

### Changed: a `.gitignore` is the site's, so update stops staging one

Every tree rewrote the shell's `.gitignore` on day one - it lists that repo's artifacts (`labs/.eyes/`, `.wrangler/`, `coverage/`), and the shell's copy cannot know them. Shell-owned meant `update` staged a conflict copy for `.gitignore`, `web/.gitignore` and `packs/.gitignore` on every run: nine trees, two or three staged copies each, none of them ever merged, which is exactly the noise that teaches people to skip the `conflicts:` line. `create` still writes the shell's copy once; after that the file is the site's, and an update reports it as `siteChanged` at most.

### Fixed: a test's temp file can no longer become a template file

`templates/site/` is walked to enumerate the files `create` writes, and the placeholder-leak fixture planted its clobbered copy there with an atomic write (`.plant-<pid>`, then rename). The battery runs test files in parallel, so a concurrent `create` enumerated that temp name as a page and died on `ENOENT` once the rename landed - a flake with a stack in the wrong file. The walk now skips an atomic-write temp artifact, and the fixture plants into a generated copy (`--out`) instead of the tree.

### Fixed: a dependency pin is not the site's version

The template generator tokenizes the shell's version so a stamped site carries its own, and the pass was blind: `"prestruct": "1.7.0"` in `web/package.json` became `"prestruct": "__SITE_VERSION__"` the moment the shell reached 1.7.0, so every stamp cut from this version would have pinned its engine to the site's own version - a number that is not on npm, and a `npm ci` that fails on the first install. The pass now tokenizes the `version` field of a manifest and leaves dependency pins alone, and the survivor scan (the self-guard that refuses a leaked identity literal) exempts a pin line for the same reason. Pinned by a template leg that asserts the template's prestruct pin equals the shell's.

### Fixed: `--root <dir>` reaches the tree it names

The dispatcher resolved its target from the positional argument only, so `coreforge check --root <tree>` and `coreforge sync --root <tree>` silently acted on the current directory while every lib script underneath honored the flag. The flag now wins for every verb, and `shell-cli` documents it. Pinned by `tests/site-config-shape.test.cjs`, which points `check --root` at a tree the shell cannot load and asserts the failure names that tree, not the dogfood.

### Fixed: the battery's template write leg no longer heals the tree it tests

`tests/template.test.cjs` proved the token pass by regenerating `templates/site/` in place and reading the result, so a drifted template failed once and then reported PASS for every run after - the test repaired its own subject. The generator now takes `--out <dir>`, the leg generates into a temp dir, and a new leg pins it: a `--out` run leaves the repo's `templates/site` byte-identical. `tests/update-moves.test.cjs` pins the rest of this release's behaviour: the shell page's name and permalink, the move, the site-authored page that stays put, and the staging marker.

## [1.6.0] - 2026-12-14

### Changed: freestruct 1.6.0, which can read the identity file

The docs lane moves to freestruct 1.6.0 (npm, the tag SHA pinned in `docs-deploy.yml` and the site template, `freestruct-version` in both). 1.6.0 reads `site.config.js` directly when a tree has no `docs/freestruct.config.yml`, so the derived YAML is a convenience rather than the only way the engine can learn the site's name and url. The shell keeps generating it, because `linkCheck`, `basePath`, `breadcrumb`, `twitter` and `jsonLd` are the shell's decisions and the YAML is where they live; a tree that deletes it now runs instead of refusing, and is told which knobs fell back to their defaults.

The prestruct side needs no equivalent: `web/ssr.config.js` is generated as an adapter that imports the identity and carries the site's own `pages/seo.js` overrides, which no engine can infer. freestruct's config is data and cannot import, which is why the engine reads the identity there and the adapter maps it here.

### Changed: poststruct 1.6.0, so the budget has both faces

The shipped leg reads `maxWarnings` from `poststruct.config.json` (#206). poststruct 1.6.0 reads the same field in its own CLI, so a tree that declares its ratchet once now gets the same number whether the shell drives the audit or the tree runs `poststruct audit` itself. Nothing in the gate changes: it still passes the flag explicitly, which is what keeps a tree on poststruct 1.5.x working.

### Fixed: the shipped gate reads the tree's own warning budget (#206)

`check-shipped` armed the family voice pack at a zero budget and passed no flag, so the moment a tree installed poststruct its own `coreforge check` refused on any warning - while the pack ships its rules at warn precisely so a first run reports a backlog instead of refusing the build. crashtest carried 34 such findings and had to order its tree gate before the poststruct install to keep one budget in one place, which reads like a bug because it is one.

Demoting a rule is the right answer to a rule the tree disagrees with; it is the wrong answer to a backlog the tree agrees to burn down, because it hides the next finding. So a tree now declares its ratchet once, `maxWarnings` in `poststruct.config.json`, and the shipped leg reads it. `--max-warnings` on the gate stays the override, a tree with no config keeps zero, and a value that is not a non-negative integer refuses by name instead of reading as truthy.

### Fixed: a moved pin refreshes its lock, and a gate refuses the pair that drifted (#203)

`update` moves the shell's pins in `web/package.json` and left `web/package-lock.json` at the old version. Nothing in the local loop reads the lock - `npm run build` reuses `node_modules` - so the tree stayed green until a clean `npm ci` refused it: poststruct's 1.1.6 migration built locally and failed on Cloudflare Pages, whose build runs one.

Two mechanisms now hold the pair together. A merge that moved a pin refreshes that package's lock in the same run (`npm install --package-lock-only`, no install, no scripts), and reports it as `lockRefreshed:`; when npm cannot do it, the report says `lockStale:` with the command to run rather than leaving a pair only a clean install refuses. And `check-lock`, wired into `coreforge check` (tier 2) and the shell's own battery, compares every exact and `^`/`~` pin against the lock and names the manifest, the package, and both sides when they disagree. It reads the two files as JSON, so it needs no npm and no install step; a spec it cannot read (a `file:` path, a git URL) is named as unchecked rather than passed as checked.

`tests/lock-sync.test.cjs` pins both halves: the gate refuses a stale pin, a missing entry, and a range the lock falls outside; `update` moves a 1.6.0 pin to 1.7.0 and the lock follows, after which the gate accepts the tree a clean `npm ci` would accept. A third leg runs the update with npm off the PATH and asserts the report names the stale lock and the gate then refuses it.

### Fixed: the generated theme surfaces name the site, not `__NAME__` (#204)

The shell's built-in pack is a scaffold artifact: it carries `__NAME__` where the site's name belongs, and `create` fills it for a fresh stamp. A tree that vendors no pack of its own - every 1.1.x tree, since `update` may not write site-owned files - falls back to that copy, and `sync` copied it verbatim, so all nine migrated adopters shipped `/* __NAME__ shell theme ... */` as the first line of `web/src/themes/active.css`, the one file they are told to read. `sync` now fills the placeholder from `site.config.js` on the way out, for `active.css`, `theme-paper.js`, and `theme-boot.js`. `tests/theme-token.test.cjs` pins all three surfaces, plus the negative control that keeps the fill honest: the built-in pack still carries the token, so the test fails if the token and the fill ever drift apart.

### Fixed: the shipped theme doc names no route, and carries its version (#205)

`templates/site/docs/theme.md` pointed the reader at a live `/kit` render. The template ships a `Kit` page, but `update` cannot add site-owned pages, so a migrated tree receives the doc without the route - nine trees inherited a 404 this pass and were reworded by hand. The doc now describes the style-guide idea without naming a route an adopter may not have. It also carries `version: 1.5.0`: two family docs gates require the field, and the shell's own gate treats it as optional, which is how it went in missing.

### Fixed: check-pack no longer reads every shipped pack as a theme pack (#201)

`check-pack` validated every manifest under `packs/public/`, then ran `check-theme-pack.cjs` against every pack. A valid `check`-profile pack with a JavaScript entry has no theme tokens, so `coreforge check --all` failed on a pack that packstruct had already accepted.

The gate now keeps manifest validation for every shipped pack, and runs the theme token/scale law only when the pack is a theme pack: a CSS `entry`, or a bare pack carrying `theme.css`. Check-profile packs belong to their own profile's gate. `tests/pack-resolve.test.cjs` adds a JS-entry fixture that passes and a missing-entry fixture that still refuses.

### Added: `update` names the site-owned seams it cannot write, and can seed them (#200)

tresridge ran `npm i -D coreforge@1.5.0 && coreforge update && npm run build`. The update reported success and the build died three times, each time on a file the shell's own entry points import: `./pages/routes.jsx` and `./pages/layout.jsx` from `AppLayout`, `./pages.css` from `main.jsx`, then `./pages/shell.jsx`, `./pages/nav.js` and `./pages/seo.js`. Every one of those is site-owned, so `update` was right to refuse to write it - and wrong to say nothing. A tree stamped at 1.1.x has no seams, so the update converged and the build could not.

The update now derives the list from the shell template's own imports (`lib/needs.mjs`) rather than a hand-kept constant, so a seam added to the shell is reported the day it lands. It prints a `needs:` line next to `conflicts:`, naming each file and the shell file that imports it, and `--check` exits 1 on it - a migration starts from a message instead of a vite stack.

`--write-needs` seeds them: the five mechanical seams are copied from the template (`layout.jsx` and `nav.js` and `shell.jsx` and `seo.js` default to empty, `pages.css` to a comment), and `routes.jsx` is drafted from `site.config.js` `routes` plus the components in `web/src/pages/`, never from the template's demo registry. Seeding `[]` would be worse than the failure it replaces: since 1.5 `AppLayout` renders exactly what `routes.jsx` exports, so an empty registry builds and serves NotFound for `/`. A route with no matching component is named for a human to add rather than dropped.

Found on the way: the receipt claimed every site-owned template file, including the ones the site does not have. That phantom entry meant a file the site later authored could read as "site-changed" against a copy it never had. A missing site-owned file is no longer stamped.

Five legs in `tests/update-needs.test.cjs`: the seams derive from the template with their importers, a pre-seam tree reports them and `--check` fails, `--write-needs` seeds all six and drafts the site's own routes, `--write-needs` refuses `--check`, and a site-owned file the site lacks never enters the receipt.

### Fixed: the token pass ate another engine's version when it matched the shell's

`site.config.js` explained the freestruct 1.6 fallback as "Since freestruct 1.6.0 the YAML is optional". The template token pass replaces the shell's own version string wherever it appears as a whole number, so the day the shell reached 1.6.0 that sentence became "Since freestruct `__SITE_VERSION__` the YAML is optional" - and every stamped site would have filled the token with its own version, naming an engine version it does not have. The comment says 1.6 now, the rule lives next to the token list in `lib/template.mjs`, and a leg in `tests/template.test.cjs` refuses the site-version token anywhere in the generated `site.config.js`. `template:check` caught it on the first run after the bump and then the battery's own write leg healed the working tree, which is why it read as two failures that vanished.

## [1.5.1] - 2026-12-14

### Fixed: the paint-scheme parity gate read a file no adopter has

`check-theme-parity.cjs` read `web/src/themes/default.css` and fell back to `web/src/styles.css`. Since 1.5 the scheme blocks live in the theme pack, and an adopter on `theme.pack "default"` receives them as `web/src/themes/active.css` - `default.css` is the shell's own pack source, and only this repo has it. So every adopter that took 1.5.0 failed its own `doctor` with `scheme "bestiary" has no [data-scheme="bestiary"][data-theme="light"] half`, naming a file that holds no scheme block at all. The gate now reads the pack file the tree actually carries: `themes/active.css`, then `themes/default.css`, then the pre-R8 `styles.css`. Two legs prove the adopter shape: schemes in `active.css` with none in `styles.css` passes, and a scheme missing its light half in `active.css` fails even when `styles.css` still carries it.

Found by the family sweep - tresridge updated to 1.5.0 and `coreforge doctor` went red on a tree that had not touched a stylesheet.

### Known, not fixed: the shell's CLI page collides with an adopter's own

`docs/cli.md` ships verbatim at `permalink: cli/`, and all nine adopters already document their own commands at that path, so `update` reports it as a conflict and keeps the site's page - the right outcome, since the site's own CLI reference wins. It never converges: the conflict returns on every update until the page is namespaced, which is a template-shape change rather than a patch. Until then, expect `conflicts: docs/cli.md` on an adopter update; taking it would replace the site's own page.

## [1.5.0] - 2026-12-13

### Added: the site's own stylesheet, and a census that names the forked shells (#182)

The fleet plan re-stamps a site rather than adopting it, and the risk it names is the one that bites: a site's customization has nowhere to live except a forked layout. Two seams now exist, and the third part of the contract - the default pack - shipped with the docs-assets fix above.

`docs/assets/site.css` loads after the shell's stylesheets. `sync` writes a one-line stub the first time and never touches the file again, so an edit is the site's and not drift: `sync:check` stays green, and a re-stamp keeps the file. A component tweak has a home that is not a layout fork; tokens cover palette, this covers the rest.

`node lib/gates/shell-fork.cjs [--root <tree>] [--json]` is the census. It fills the shipped layout with the tree's own identity - the same fill `create` writes - and compares, so every tree reports `template`, `forked` (naming the line delta), or `absent` without anyone keeping a hand list. It exits 0 in every state, because a fork is a fact to migrate rather than a gate to fail, and `--json` is the shape railyard's `doctor` renders.

`docs/theme.md` carries the cascade now - shell, pack, overrides, site file, identity - as a table beside the pack rules, so the order is written down where a site author looks.

### Fixed: a stale paint scheme and the docs first paint

The landing boot accepted any `localStorage` value. An unknown scheme fell back to petrol paper but could leave an existing `data-scheme` attribute in place, and choosing petrol never cleared one. The boot now validates the stored scheme against the generated paper map, falls back to the configured default (then petrol), and deletes the attribute for petrol - so a stale or renamed scheme cannot pin the wrong palette.

The docs layout had the mirror gap: it hardcoded `data-theme="light"` and no `data-scheme`, so a non-light default or a non-petrol default waited for JavaScript. `_config.yml` now carries the pack's `schemes` list, the layout emits the configured `data-theme`/`data-scheme`/`data-schemes` statically, validates the stored scheme against that list, and builds the picker options from it. A custom pack no longer needs a docs-layout edit to appear in the picker. The landing picker now imports the same generated `SCHEMES` list from `theme-paper.js`, and the parity gate reads it there instead of from a hand list in `theme.js`.

`tests/theme-boot.test.cjs` runs the boot against fake DOM/storage for stale, invalid, petrol, and persisted-dark cases; `tests/shell-layout.test.cjs` pins the static docs attributes and generated options.

### Fixed: a docs-only tree ships every stylesheet its layout links (#181)

A tree with no `web/src` - four in the family today, and the shape the fleet's ~30 sites mostly take - got a docs shell that linked `assets/docs-theme.css` and `assets/content.css` and a `sync` that wrote neither: `content.css` returned null because its source was missing, and `docs-theme.css` returned null because `theme.pack "default"` could not resolve without `web/src/themes/`. The docs shipped unstyled, `sync:check` said PASS, and the two 404s were invisible until a browser asked for them.

`content.css` now falls back to the shell's copy, the way the launcher's stylesheet already did. `theme.pack "default"` resolves to the shell's own palette in `templates/site/web/src/themes/default.css` after the site's own file, a pack the tree carries, and an npm package - so a docs-only tree is not asked to ship a pack it never had, and a custom pack name still refuses. And `sync` now holds its own consumers to the standard: every `assets/*.css` the layout or the launcher include quotes must exist once the writes finish, or the run fails naming the link. The next shell edit cannot reintroduce the silent 404.

`check-pack` names a pack that resolves to a file (the shell default) by that file instead of printing a missing directory.

`tests/docs-assets.test.cjs` stamps a docs-only tree, removes its `web/src` and its pack, and asserts every linked asset exists and `sync:check` passes; a second fixture points the layout at a stylesheet nothing writes and asserts the refusal.

### Fixed: a shell hook the update could never reach

### Fixed: a CommonJS site.config.js builds the web lane

Vite inlines `web/src/site.js` into the SSR/client graph. Before the generated ESM view, that graph imported the root `site.config.js` directly, so a CommonJS service tree died at build time with `module is not defined` - after `sync`, `doctor`, and the docs lane had all passed. `sync` now writes `web/src/site.config.js`, and the web bundle, Vite config, and SSR config read that view. The root config stays the one source; `sync:check` refuses a hand-edited view, and the template does not carry it. `tests/site-config-esm.test.cjs` creates a site, converts the root config to CommonJS, syncs, and builds the web lane.

### Fixed: a shell hook the update could never reach

`web/src/hooks/` is site-owned so a site can add its own hooks, but the shell ships one hook of its own there: `usePageMeta.js`, the SPA head-tag glue. The classifier saw the prefix and stopped, so `update` filed the shell's own fixes to that file as `siteChanged` and never delivered them - railyard's build kept printing the `[IMPORT_IS_UNDEFINED]` warning that #183 had already fixed in the template.

The hook now sits in `SHELL_EXACT`, the set that exists for exactly this shape (a shell file inside a site-owned prefix). A site that has edited the hook is still refused, because the shell branch only replaces a file whose hash matches the baseline; `web/src/hooks/my-hook.js` stays site-owned, so the prefix still protects the hooks a site writes itself.

`tests/update.test.cjs` asserts both halves.

### Fixed: an update that could not converge

A shell file already at the new content was a conflict, because the shell branch asked "does the site differ from the baseline?" before "does the site already match the new file?". A site that hand-applied a shell fix - a cherry-pick, a patch copied from the changelog - got a conflict file for its trouble, and the conflict file then made the next `update` refuse. The branch now converges: identical content is recorded as current and nothing is written.

`tests/update.test.cjs` pins it, and fails without the fix.

### Fixed: a generated asset nobody loads, and a warning nobody can clear

`sync` wrote three docs assets on the assumption that every shell links them. Nine of the family's trees do not: their layout carries a `<style>` block and no `<link>`, so `docs/assets/apps-menu.css` was generated, committed, and never fetched - and the tree got a `theme.pack "default" does not resolve` warning on every run, for a pack that only the unread file needed. A warning that can never be cleared is a warning people learn to skip, which is worse than no warning at all.

The consumer is now the test. `sync` emits a docs asset only when the shell asks for it by quoting its path in a link (`'<asset>'` or `'/<asset>'`); a comment that merely names the path does not count. Coreforge's own shell links all three and is unaffected, and a tree on the inline shell gets no assets and no pack warning.

`tests/docs-assets.test.cjs` reproduces the inline shell - docsOnly, no pack, links stripped - and asserts both halves: nothing written, and no `WARN theme.pack` on stderr.

### Fixed: four edges an adopter meets on the way in

Adopting the shell as a docs-only tree (railyard's shape) turned up four defects that the shell's own tree cannot see, because its own tree has a React rig, a published package, and an identity that was authored rather than migrated.

**`doctor` demanded a React icon shell from a docs-only tree.** The icons gate woke on `web/public` alone, but it reads `web/src/components/Icon.jsx`. A docs-only tree with one public asset - a logo - failed a gate it had no way to satisfy short of growing a whole landing rig. It now wakes on `web/src`, like every other React gate.

**The frontmatter gate named a sibling's path.** Its permalink rule tested for the literal string `crashtest`, so a tree that baked *its own* baseurl into a permalink passed, and the refusal told every adopter the site composes `/crashtest/<permalink>`. The rule now reads `docs/_config.yml`'s `baseurl` and speaks the site's own path, which also catches the case it was written for.

**A missing identity field crashed the render.** `sync` interpolates `wordmark.accent` and friends unguarded, so omitting one surfaced as a `TypeError` from inside the write loop with a stack trace and no field name. `validateRenderable` now refuses first, naming every missing field. It is deliberately separate from `validateIdentity`, which `create` calls with the narrower shape it was handed; `wordmark.rest` may be empty (a one-word brand), and `npm` is optional - a fresh site has no package yet, and an empty `npm_url` used to render a dead npm link, so the key is now omitted instead.

**`update` grew a web rig on a docs-only tree.** `sync` skips every `web/*` target when `docsOnly` is true; `update` did not, so adopting a docs-only site and updating it materialized a landing rig, and `update --check` listed those files as `added` on a tree with no `web/` at all. `update` now filters the same way, in the adopt baseline and the diff alike.

`tests/docs-assets.test.cjs`, `tests/adopter-edges.test.cjs`, and `tests/update-docs-only.test.cjs` hold the three shapes: an inline shell, a CommonJS identity, and a docs-only update.

### Added: `theme.overrides`, the seam a re-stamp leaves alone

A pack is shared across the family, so a site that wants its own palette had no move but to fork the layout - and a fork is exactly what a re-stamp has to clobber or keep forever. `site.config.js` now takes `theme.overrides`, a map of CSS custom properties that `sync` appends after the pack in **both** generated surfaces (`web/src/themes/active.css` and `docs/assets/docs-theme.css`), so the web and the docs agree and the site's tokens win by source order.

The map is a render contract and is validated as one: keys must be `--name`, values may not carry `;`, `{` or `}`. A site that needs more than tokens owns a stylesheet; an override is a declaration, never a rule.

`tests/theme-overrides.test.cjs` holds both halves: the override lands after the pack in both files, and a malformed map is refused by name.

## [1.4.1] - 2026-12-13

The install lane. Every test in this repo runs against the checkout, and the checkout has two things a published package does not: a `web/` directory, and a `node_modules` that carries the devDependencies. Five defects lived in exactly that difference, and four of them sat between `npm install` and a green build - `create` refused its own default theme, `build` could not find its own gates, `check-shipped` looked for poststruct where npm never installs it, and a fresh site failed its first build on a package it never declared. The fifth was on a phone: every form control was 26px wider than its parent. The fixes are small and the receipts are the point - each one carries a fixture that reproduces the consumer's shape, packing the tarball and stamping from the extracted tree, and the release itself was proved by installing into an empty directory and running `create`, `build`, and `doctor` to 0 fails.

### Fixed: defects that only a consumer install could see

Every test in this repo runs against the checkout, and the checkout has two things a published package does not: a `web/` directory, and a `node_modules` that carries the devDependencies. Both defects below live exactly in that difference, which is why 332 green tests and a green `doctor` shipped them.

**`create` refused its own default theme from npm.** The theme was validated against `PKG_ROOT/web/src/themes/`, but `npm run check:pack` deliberately keeps `web/` out of the tarball, so from an installed package the resolver found nothing and `create` stopped before writing a file. It now resolves against the package root first (a checkout) and the template second (the tarball), and the refusal lists the candidates from both roots. `tests/create-from-tarball.test.cjs` packs the package, extracts it, and stamps a site from the extracted tree - the shape that would have caught this.

**`check-shipped` could not find the poststruct a site installed.** The gate resolved poststruct from `TOOL_ROOT/node_modules`, a dependency of a dependency that npm never installs, while its own refusal message told the adopter to `npm install`. The audited tree's own install is now tried first, with the tool's as the fallback. `tests/shipped-root.test.cjs` proves the site-local binary is the one that runs.

**`build` could not find its own gates from an installed site.** `lib/build.mjs` ran `node lib/gates/check-head.cjs` with the site as the working directory. In this checkout that path exists because the shell IS the site; from npm it does not, so `coreforge build` died with `MODULE_NOT_FOUND` immediately after a clean web build - the first verb an adopter runs, failing for every consumer. The gates are now located from the shell's own file and told which tree to audit (`--root`).

**A fresh site failed its first build on a package it never asked for.** `check-shipped` read the poststruct pin from the shell's `package.json`, and npm publishes `devDependencies`, so every stamped site was told "poststruct 1.5.0 is declared but not installed" and refused - while `npm install` could not fix it, because the site never declared it. The declaration that counts is now the site's: a site that declares the audit and has not installed it still fails, and a site that never asked for it skips the audit with the opt-in command.

**Form controls overflowed their container.** `.control` set `width: 100%` with 24px of padding and a 2px border under the default `content-box`, so every field was 26px wider than its parent - invisible on a desktop, a clipped field on a phone. The control now declares `box-sizing: border-box`, and `check-forms` refuses a control rule that sets `width: 100%` without it.

## [1.4.0] - 2026-12-12

The content layer. Until this release the shell styled what it rendered and left an adopter's own markup alone: a `pre`, a `table`, or a `code` span brought from an older site kept the browser's defaults, so a page could be correct and unreadable. `web/src/content.css` is a base layer for that markup, every selector inside `:where()` so a site's own rules win with no `!important` and no reset, and the docs lane reads a generated copy so one source paints both surfaces. Around it, `coreforge check` stopped running a third of its gates: it now runs the floor every site answers, the tier that wakes when the surface it reads exists, and an opt-in tier behind `--all`, printing what ran and what slept so green is legible instead of assumed. `create` gained a static profile that ships the prerendered HTML with no client runtime, and stopped writing relative hrefs from a slug repo. Two gaps the tiered check exposed are gated now - `docs.url` must agree with `docs.host + docs.baseurl`, and the MANIFEST pin table is read rather than trusted - and the launcher's stylesheet falls back to the shell's own copy, so the nine trees that carry the include without the source stop rendering a bare list. Every entry below is battery-pinned.

### Changed: the prestruct pin moves to 1.7.0, so the static profile builds

`web/package.json` pinned prestruct 1.6.0, which predates the static build mode: a `--profile static` site built against it shipped the full client bundle, and only the new `static-profile` gate said so. prestruct 1.7.0 carries the mode, plus two fixes found while testing it - `prestruct init` had been shipping a scaffold with no client entry at all, and the head injectors anchored at the first `</head>` in the document, which took a `head.html` that spelled the tag out in a comment and rendered the comment's tail as body text on every page. The pin is exact, `templates/site/web/package.json` is regenerated with it, and the MANIFEST pin table still agrees with both lanes.

Measured against the published tarball rather than a local pack: a fresh static stamp renders 4/4 routes, logs `static: no client runtime; removed 3 orphaned asset(s)`, leaves only the stylesheet in `dist/assets`, and passes `coreforge check` with `STATIC-PROFILE: PASS (static profile: 5 page(s) with no client entry, no island placeholder, no bundle)`; the same tree stamped with the default profile still emits `assets/index-*.js` and one module script, and neither build warns on an unknown config key. Adopters on the static profile need this pin; every other profile's build is unchanged.

### Added: the static profile (#151)

A content site paid for a client bundle it never used: a prerendered page shipped 466 KB of JavaScript whose only job was to hydrate React and drive client-side routing. `coreforge create --profile static` now stamps the same shell with that runtime removed. The decision lives once, in the identity file (`profile: 'static'`); the `web/ssr.config.js` adapter derives prestruct's `hydrate: false` from it, so `npm run build` is the same command for every site and a stamped site cannot forget which profile it is. The key is emitted only for the static profile - every other profile's engine config is byte-identical to before, which matters because an engine that predates the mode warns on an unknown key.

The new `static-profile` gate reads what shipped rather than what was configured: a static site that loads a client entry, ships an `index-*`/`vendor-*` bundle, or carries a `<pre-island>` placeholder nothing can mount fails `coreforge check`. That is the half the flag cannot prove by itself - the build can be run with the wrong config, and the page still looks right.

`tests/static-profile.test.cjs` pins both directions: a static stamp carries `hydrate: false` and passes the gate with a stripped build, a landing stamp carries no key at all, and the gate fails each of the three broken outputs. Verified end to end on a fresh stamp: `create --profile static` -> `npm install` -> `npm run build` rendered 4/4 routes with no client entry, no `modulepreload`, and no bundle in `dist/assets`, while the same tree stamped with the default profile still emits `assets/index-*.js` and its module script.

**Action item for adopters:** nothing changes unless you ask for the profile. A static site needs prestruct 1.7.0 or later, which is the pin this release carries; on an older engine the build ships the bundle and `static-profile` fails the check, which is the signal to bump the pin rather than ship the payload. DEPLOY.md carries the trade-off (full page loads, no SPA transitions, no islands).
### Fixed: the launcher's stylesheet falls back to the shell's own copy (#166)

The launcher's CSS is one source (`web/src/apps-menu.css`) rendered into `docs/assets/apps-menu.css`, and nine family trees carry the include that links it but adopted the docs shell before the source existed. Their menu rendered as a bare list, and #164 only stopped the crash. `sync` now emits the shell's own copy when the tree has the include and no source, with a header that says which one it is, so those trees get a styled launcher from `coreforge update` + `npm run sync` without hand-copying a stylesheet. A tree with neither the include nor the source still gets nothing: the include is the thing that asks for the asset.

`tests/apps-menu.test.cjs` proves both shapes against the real sync: no include and no source writes nothing and passes `--check`; the include without the source writes the default verbatim and is current on the next check.

### Fixed: `sync` no longer dies on a tree that has no launcher stylesheet

`docs/assets/apps-menu.css` is generated from `web/src/apps-menu.css`, and the render read that source unconditionally. Nine family trees carry the launcher's include but never got the source - they adopted the docs shell before the launcher shipped - so their next coreforge bump killed `coreforge sync --check` with `ENOENT` and took the whole battery job with it. That is crashtest #164: a dependabot bump that was fine, failing on a file the tree was never given. The surface now returns nothing when the source is absent, the same guard `content.css` already used, so a tree without the launcher skips the asset instead of crashing. `tests/apps-menu.test.cjs` copies the tree to a temp dir, removes both files, and runs the real sync; it fails with the ENOENT above without the guard.

Adopting the launcher itself - the source plus the include's `assets/apps-menu.css` link - is still per-tree work, and nine trees carry the old hand-written include with neither.

### Fixed: `create` normalizes the repo and slugifies the derived docs path

The tiered gate surfaced two create-time bugs on a real fresh stamp. `--repo owner/name` was accepted as a slug and written through untouched, so the header, JSON-LD and docs edit link all rendered a relative href (`dhaupin/x`) - poststruct reported it as a broken internal link on every page. The slug is now completed to `https://github.com/owner/name` once, at create. And a display name with a space ("Fresh Forge") leaked into the derived docs path as `/Fresh Forge`, which the identity validator refused, so the stamp died before writing anything; the path and the org fallback now derive from a slug. A fresh stamp with a realistic name and a slug repo stamps, builds, and passes `coreforge check` end to end.

### Added: the docs footer (edit link, last updated) and heading permalinks

The docs layout now renders "Edit this page" from an `edit_url` that `sync` derives from `site.repo` (`<repo>/edit/main/docs` - the docs prefix matters, because `page.path` is relative to the docs source) - guarded, so a docs-only tree with no repo shows nothing instead of a dead link. "Last updated" reads an optional `docs/_data/updated.yml` and prints nothing without it, which keeps the date the author's rather than the build's. Headings get a copyable `#` anchor on hover, and the script only touches `h2[id]`/`h3[id]` so a heading without an id is left alone.

`tests/docs-rig.test.cjs` proves each guard, including that removing the edit-link guard makes the check fail.

### Added: `check-docs-url`, and the three docs shapes in DEPLOY

`docs.url` is what the footer renders, and it was the one config field with no gate: a stamp created without docs flags assumed `docs.<domain>` while the site's docs answered on a Pages org domain, and the link shipped dead. `check-docs-url` is a tier-1 gate now - `docs.url` must equal `docs.host + docs.baseurl` (trailing slashes ignored), an empty url with docs enabled fails, and a host that is neither the site nor a `docs.` subdomain is reported as a note because the Pages shape is legitimate. DEPLOY gains a table of the three shapes with the exact flags. `tests/docs-url.test.cjs` proves a mismatch fails, a repair passes, and docs disabled stays clean.

### Changed: `coreforge check` runs the shipped gates in tiers

`checkTree()` ran 11 of the 34 gates in `lib/gates/`, and `doctor` delegates to the same function - so routes, head, shipped, tokens, theme-pack, a11y, contrast, icons, forms, media, overlays, tooltip, feedback, apps, performance, theme-boot, mount, ownership, pack, profile, layout, birth-gate and the release lane had no adopter entry point. They now run in three tiers: the floor every stamped site answers, the tier that wakes when the surface it reads exists, and an opt-in tier behind `coreforge check --all`. Every run prints how many gates ran and how many were skipped, so "green" is legible instead of assumed.

Two gates are scoped to where they mean something. The release lane compares the shell's workflow with the stamped copy, so it runs only where `templates/adopter/` exists (the coreforge repo). A docs-only stamp has no web surface, so the web gates stay asleep there rather than failing on files it never had. `tests/check-tier.test.cjs` proves both halves: a fresh stamp passes the gate, and a planted route drift - invisible to the old 11 - now fails the run.

### Added: a base content layer, so plain semantic HTML reads correctly

`web/src/content.css` styles the HTML an adopter brings - `pre`, `code`, `table`, `ul`, `p`, `a`, `blockquote`, `hr` - with no classes required, imported once after the layout. Every selector sits in `:where()`, so its specificity is 0,0,0: a site that already styles an element wins by default, with no `!important` and no reset, and a site that wants none of it deletes the import. `DEPLOY` gains "Styling your content: two layers, and a container", which also states the `.wrap` contract - a page that does not open with it runs edge to edge.

The layer carries the Rouge/Pygments token palette scoped to any `<pre>` (the shell's own rules only reach `.code` and `.highlight`, so highlighted code an adopter brings used to stay plain ink), `overflow-x` on `<pre>` plus `overflow-wrap` on prose and inline code so a long command cannot push the page wider than the viewport, and `.table-scroll`, which restores table columns while keeping the mobile scroll guard.

The docs lane reads a generated copy (`docs/assets/content.css`, projected by `sync` like `apps-menu.css`), so one source paints both surfaces. `check-tokens` scans the layer, and `tests/content-layer.test.cjs` fails if a selector escapes `:where()`, if a colour or `!important` appears, or if the docs copy drifts from the source.

### Fixed: a same-origin worker was blocked by the shipped CSP

`_headers` shipped `default-src 'none'` with no `worker-src`, so a page that started a `Worker` or `SharedWorker` from its own origin was blocked - and the failure surfaced as a JavaScript error, not a policy one. Both the dogfood and the template now declare `worker-src 'self'`, the comment block names the directive and why it is needed, and DEPLOY says which two cases still need an adopter edit (a worker served from a CDN, or a blob URL). `tests/headers-csp.test.cjs` reads both policies and fails if the directive disappears; it also proves a policy without it reads as missing, so the guard can actually bite.

### Added: the audits read any output dir

`check-head` and `check-shipped` take `--dist` (relative to `--root`, absolute paths work, default `web/dist`), so a tree whose output an external generator owns can be audited where it actually ships. The skip message now names the dir it looked for instead of assuming `web/dist`. Nothing changes for the shell's own build unless the flag is passed, and `create` still stamps the shell - no profile was added, because a profile that stamps no shell is a doc, not a stamp.

DEPLOY gains "When your output is generated elsewhere" (the Pages settings, the generator + `git diff --exit-code` drift gate, the two invocations, and an explicit list of what the mode does not give you) and "Edge functions: documented, not shipped" (the `_routes.json` rule that keeps static pages off Functions, why `_redirects` has no catch-all, and the CSP line that already permits a same-origin call).

### Changed: the prose stops overclaiming

Seven surfaces described a coreforge that had moved on. `docs/cli.md` counted five site verbs and listed six, and both it and `--help` said `build` repairs the 404 (retired 2026-11-04; it now runs the web build plus the head and shipped-tree audits). The CLI's own header omitted `update`. `docs/theme.md` undercounted radius (1..8) and type (1..20), and now leaves the declaration count to the gate that reads it. `AGENTS.md` was three releases late on its version heading, naming nine of the 34 gates, and still calling `styles.css` "the entire design system" (the tokens moved into the pack at 1.3.0). `README.md` called `js-yaml` a devDep (it is the one runtime dep; `poststruct` is the devDep), and the discussions index still said 1.3.2 was "staged for npm". The two shipped PRDs no longer call themselves drafts, and `Kit.jsx` no longer promises a primitive it does not render.

Adopters inherit three of these at the next cut (`cli.md`, `theme.md`, `Kit.jsx` are template files); the rest are this tree's own. The cut sequence now lives in DEPLOY.md, in the order that keeps the stamp receipt true.

### Fixed: the dogfood's own receipt was four releases stale

`.coreforge/stamp.json` said `1.1.8` while the tree was at 1.3.2, so `coreforge doctor` on the shell's own tree advised an update on every run - and that update reported 24 "conflicts" (the shell's own evolution, indistinguishable from a site's edits) and wrote nothing. A receipt that lies is worse than none: it teaches the reader to skip the line.

The receipt is refreshed at 1.3.2, and refreshing it is now part of the cut: `npm run template`, then `coreforge update --adopt`, in the version-bump commit. `lib/gates/check-stamp-receipt.cjs` is the memory - it fails the battery when the receipt names another version than `package.json`, and names the remedy. Measured, not assumed: on a copy of the tree, `--adopt` followed by `--check` reports "up to date" with zero conflicts, because `--adopt` hashes the template bytes filled with this site's identity and the dogfood is the tree the template is generated from.

### Added: a gate that keeps MANIFEST.md's pin table honest

House rule 4 says a pin bump moves the MANIFEST row in the same commit, and nothing enforced it. The table had drifted from every engine it named: `packstruct` said 1.1.0 while the lane installed 1.1.4, `eyestruct` said 1.4.0 against 1.5.0, `freestruct` said 1.3.0 against the 1.5.0 the lane passes, and `crashtest` said 1.3.0 while the adopter template - the lane every stamped site gets - installed 1.4.0. `poststruct` had no row at all.

`lib/gates/check-manifest-pins.cjs` derives both sides from source and names file:line on each: the lanes are parsed for `npm install <engine>@<version>` and the docs lane's `freestruct-version`, the table is parsed for its rows, and a disagreement fails. It also fails when two lanes install the same engine at different versions, which is the shape that lets the dogfood pass while adopters get another tool. Wired into `npm run check` and `coreforge doctor`; `tests/manifest-pins.test.cjs` proves all four failure shapes.

The pins themselves move to family head in the same commit: `crashtest` 1.3.0 -> 1.4.0 and `packstruct` 1.1.4 -> 1.1.5 in the shell's lane and the adopter template.

### Changed: the battery lanes stop stacking runs

`test.yml` cancels a superseded run on the same ref, so a fast sequence of pushes no longer queues batteries that can only report on a commit nobody is looking at. `publish.yml` serializes per ref and never cancels: a release run killed halfway leaves a tag with no release object, and the verify leg would judge a half-finished cut.

### Changed: one pinned bump for the toolchain Actions

`actions/upload-artifact` v4 -> v7.0.2, `actions/download-artifact` v4 -> v8.0.2, `actions/setup-node` v7.1.0 -> v7.2.0, `ruby/setup-ruby` v1.345.0 -> v1.348.0, across the shell's lanes and both template copies. The artifact majors are runtime (Node 24) and packaging changes, not input changes: this tree passes `name`, `path`, `if-no-files-found`, and `retention-days`, and reads the artifact back by name. v8 also makes a digest mismatch an error, which is the posture the release lane already wants.

`@vitejs/plugin-react` 6.3.0 -> 6.3.1 in `web/`, with `templates/site/` regenerated in the same commit: the site template carries a copy of `web/package.json`, so a dependency bump that skips the template reds `template:check`.

The docs-lane ref's comment said `# main` while the pin was the freestruct v1.5.0 tag; it says so now, which is what `check-action-pins.cjs --verify-tags` reads.

## [1.3.2] - 2026-12-08

The voice half gates. 1.3.1 armed the prose pack, and every rule in it reported at `warn`: a tree could clean its filler words once and never notice the next seven. poststruct 1.5.0 adds `--max-warnings`, and this release spends it.

### Changed: the shipped-tree gate holds the rendered text at zero

`lib/gates/check-shipped.cjs` passes `--max-warnings 0` and prints the budget it spent, so a filler word, a filename left in prose, or an AI cliche fails the gate the same way a missing canonical does. The flag rides only when the installed poststruct has it (`>= 1.5.0`): an older CLI would read the budget as the audit directory, so the gate checks the version rather than trusting the pin to be fresh.

A repo-level `poststruct.config.json` is merged rather than replaced: its `checks` map, `language` profile, and `scope` survive, and the family voice pack is appended to whatever packs it already declares. A tree that disagrees with one rule demotes that rule by id instead of raising the budget, which would hide every other regression with it.

### Changed: the adopter template spends the same budget

`templates/adopter/.github/workflows/test.yml` installs `poststruct@1.5.0`, writes the pack arm into a config in the run (never a committed file that can dangle before an install), and audits with `--max-warnings 0`. The comment above the step said "PINNED to npm 1.3.2" for two releases after the pin moved; it names the version and the budget now.

### Action for adopters

Bump your workflow's poststruct install to `poststruct@1.5.0`. If you want the voice rules to gate, add `--max-warnings 0` and arm `node_modules/poststruct/packs/public/prose`; if you want them to keep reporting only, change nothing - the default is still unlimited. Nothing in the shell's behavior changes, and no stamped site gains a new required field.

## [1.3.1] - 2026-12-06

The audit reads the body. 1.3.0 gave the theme a language; this patch points the shipped-tree gate at the text a reader sees, and the dogfood found the gate's own defects first.

An adopter moving to 1.3.1 gets a stricter audit and a cleaner page. Move your own poststruct pin to `poststruct@1.4.1` and run `coreforge check`: the prose pack and the six body-text rules arm from the pin, so a filename left in prose, a template tail in a sentence, or a stutter now reports. Nothing in the shell's behavior changes.

### Fixed: the og card's companions and two short descriptions

Building the dogfood with prestruct 1.6.0 reported six warnings and no failures: every baked page was missing `og:image:width/height/alt`, and the terms and privacy descriptions sat below the 70-character floor. `web/ssr.config.js` now passes the object form (`url`, `type`, `width`, `height`, `alt`) so prestruct emits the companions, and the two descriptions say what the pages actually do. The audit is at zero warnings, and the baked HTML carries all five og tags.

### Fixed: the shipped gate now finds the pack it arms

`toolPackageDir()` treated `node_modules/.bin/poststruct` as a directory and walked up to `node_modules`, where no pack has ever lived. The gate therefore reported core rules only while poststruct 1.4.x was arming the prose pack itself, and its note told a reader the pack was missing. It resolves the bin symlink now, so the note names the pack it armed. Found by the dogfood, not by a fixture: the gate's own report was the only thing wrong with it.

### Changed: the dogfood's copy names its files in `code`

`language/code-residue` reads a filename in prose as a renderer that forgot its `code`. The home page named `site.config.js`, `site.json`, `MANIFEST.md`, `npm run check`, `web/`, and `docs/` as plain text, and the apps menu named `index.html`; both now use `code`, or a phrase that does not need one. The audit is at zero fails and zero warns.

### Changed: poststruct 1.4.1 is the pinned audit

The pin moves 1.3.2 to 1.4.1 in `package.json` and in the CI install step. 1.4.0 armed the prose pack and the six body-text rules; 1.4.1 stopped the extractor inventing the defects it looks for, which the dogfood found within minutes of 1.4.0 (six spaces before punctuation, all of them markup).

## [1.3.0] - 2026-12-06

The theme layer. 1.2.0 made the shell a host - a site type is a profile plus a theme - and this release gives the theme something to be: a pack that carries the whole design language, a set of primitives that read it, and a gate for each contract so a surface cannot drift back to a literal. The registry resolves packs by name, `create` stamps a site that owns its layer, the docs lane and the browser's first paint both derive from the same pack, and the ownership lists name only files the shell actually ships.

An adopter upgrading from 1.2.x should run `coreforge update`, then `coreforge sync`: the generated surfaces now include `web/src/theme-paper.js` and `web/public/theme-boot.js`, and `web/index.html` loads the boot instead of carrying a paper map and a static `theme-color`. Pack directories are flat (`packs/public/<name>/`); a site stamped with the nested `packs/public/themes/<name>/` shape still resolves.

### Added: the theme layer's scale (R1)

A theme is a design language, not a palette. The pack now carries the non-color scale the layout reads, so a swap changes rhythm as well as color.

- The pack declares `--space-1..27`, `--radius-1..8`, `--text-1..20`, `--leading-{tight,snug,normal,relaxed,loose}`, `--z-{sticky,overlay,modal}`, `--dur-{fast,base}`, `--ease-out`, and `--measure`. The steps are census-derived from the layout's own values, so tokenizing changed nothing on screen (570 declarations verified value for value); a pack that retunes them changes spacing, radius, type, and motion in one edit.
- `theme:check` now requires every scale token the layout reads: `var(--space-7)` with no pack step fails by name. The gate runs in `npm run check` and `prepublishOnly`.
- `check-tokens` refuses a hardcoded px/rem/em, a bare z-index, a unitless line-height, or a duration/easing keyword in the declarations a theme owns. Component dimensions (widths, heights, icon sizes, breakpoints) stay literal by design.
- `check-contrast` asserts WCAG AA (4.5:1) for `ink/paper`, `ink-soft/paper`, `accent/paper`, and `accent-contrast/accent` across the base dark and light plus every scheme's two halves. It caught two real violations on its first run: golden hour's light accent was 4.09:1 on its paper and its button text 3.91:1 on the accent. The accent is now `#96620a` with white button text (5.19:1).

### Added: the field system (R2)

- One control shape for every form the shell ships or an adopter writes: `.field` (label/help/error/check), `.field__control`/`.control`, `input`/`select`/`textarea` base styles, `:focus-visible`, `:user-invalid`, `:disabled`, `fieldset`/`legend`, and `.form-grid`/`.form-grid--two`. Every value reads the pack's scale, so a theme retunes the form with everything else.
- `check-forms` refuses a control in a site surface that opts into neither the field system nor a class `styles.css` declares - the naked-chrome failure no theme can reach. Fixtures in `tests/forms.test.cjs` prove both directions.

### Added: loading, progress, and empty (R3)

- `web/src/components/Feedback.jsx` ships `Spinner`, `Skeleton`, `Progress`, and `Empty`. Each announces itself (`role="status"`/`role="progressbar"` + a label), so a wait is never silent; they are plain and server-renderable, so prerender and hydration stay identical.
- The shapes read the pack's scale and respect `prefers-reduced-motion`.
- `check-feedback` refuses a primitive that renders silently and a page that hand-rolls a feedback class instead of importing the primitive. Fixtures in `tests/feedback.test.cjs`.

### Added: overlays (R4)

- `web/src/components/Overlay.jsx` ships `Dialog`, `Toast`, and `Popover`. The dialog is labelled and modal, traps Tab, closes on Escape, locks the scroll, and returns focus to whatever opened it; the toast is announced; the popover is a disclosure (not a modal) with Escape, outside-press close, and focus back to its toggle.
- The pack gains `--shadow-1` and `--scrim` (dark and light halves), so elevation is themeable rather than a literal.
- The apps menu migrated onto `Popover`, and its inline `<style>` block moved into `styles.css` - its radius, padding, stacking, and shadow were literals no theme could retune.
- `check-overlays` reads those contracts from the source and refuses a component that ships a `<style>` block. Fixtures in `tests/overlays.test.cjs`.

### Added: a11y and utilities (R7)

- A skip link is the first Tab stop on every page and targets `<main id="main">`; `.sr-only` is the one way to speak without drawing; `::selection` and the scrollbar ride the pack's colors.
- One `prefers-reduced-motion` guard resets every animation and transition (it replaces the per-primitive guard R3 shipped), plus `forced-colors` and print blocks - so a surface cannot forget the environments a design usually breaks in.
- `check-a11y` holds all of it. Fixtures in `tests/a11y.test.cjs`.

### Added: eyes on the shell (eyestruct)

`labs/.eyes/` now holds a canon: five routes (home, the style guide, terms, privacy, the 404) at desktop-1280, captured and then re-captured byte-identical, so the gate is proving something rather than remembering a hope. `eyestruct gate` runs in CI (pinned 1.5.0, browserless and read-only) and refuses any artifact that no ledger row explains, which is the net under the class of bug that shipped the leaked head comment: a gate reading source cannot see a page that renders wrong.

The theme dimension is parked, with a receipt: `light` and `dark` captures were byte-identical (same md5), because the shell's schemes are class-driven and nothing reads `prefers-color-scheme` yet. One row per route until that changes.

### Added: the docs lane reads the pack (theme layer R8)

The docs lane carried its own hand-copied palette: a `:root`, a light block, and three paint schemes in both halves, duplicating `web/src/themes/default.css`. A scheme change meant three edits, and nothing compared the copies. `coreforge sync` now projects the pack into `docs/assets/docs-theme.css` (`lib/docs-theme.mjs`): every token rule copied verbatim, component rules dropped, so the two surfaces cannot disagree and `sync --check` refuses a hand edit. The layout keeps only layout values and one alias (`--ink-light: var(--ink-soft)`), and `check-theme-parity` reads the generated file rather than the layout.

### Added: the shipped tree is audited (poststruct)

`lib/gates/check-shipped.cjs` runs poststruct over `web/dist` after every build, so the bytes that ship are judged, not just the source that produced them: head tags, canonical, sitemap, JSON-LD, the one-h1 rule, and the skip link. It found two real defects on the new style guide within a minute of being wired (a second `<h1>` and an anchor with no target), both fixed. poststruct is pinned at 1.3.2 in `devDependencies` and installed pinned in CI; a stamped site that installs it wakes the same gate through `coreforge build`.

It does not see stray text in the body - it audits metadata and structure. The leaked-comment class stays with `check-head` (source) and eyestruct (pixels).

### Added: a style guide, live and in the docs

`/kit` renders every primitive the shell ships - the token scales as swatches, the type ramp, buttons and chips, the field system, feedback, the three overlays, media frames, tooltips, and all seven icons. It is in the nav and in the sitemap, and every stamped site gets it (the template inherited the route, the page, and the nav row). A class that is not good enough to put there is not good enough to ship.

`docs/theme.md` is the prose half: the scales as a table, the primitives as a contract table with the gate that reads each one, and the reason those gates read source rather than screenshots. Both are brand-neutral, so an adopter inherits a working guide rather than coreforge's copy.

### Added: media, tooltip, and the icon registry (R5 + R6)

- `Media.jsx` - `AspectBox`, `Figure`, `Video`, `Audio`, `Embed`. Every embed rides an aspect box so a late video cannot shove the page, and every iframe carries a title. `check-media` refuses a bare tag on a surface.
- `Tooltip.jsx` - opens on hover and on keyboard focus, described (not labelled) so the trigger keeps its own name, and Escape dismisses it. The bubble stays in the DOM and is hidden by CSS, so `aria-describedby` always resolves.
- `Icon.jsx` - one registry owns the path data and the a11y shape; `aria-hidden` unless the caller passes a `label`. `check-icons` refuses an unknown name and a raw `<svg>` with no a11y attribute.
- The pack gained `--z-tooltip`, `--measure-tight`, and `--icon-sm|md|lg`; `check-theme-pack` caught the missing one on the first run, which is the gate doing its job.

### Added: `check-tooltip`, and R6 is complete (theme layer R6)

The tooltip primitive shipped with R6 but had no gate, so nothing stopped a later edit from turning it into a `title=` attribute. `check-tooltip` now holds the WCAG 1.4.13 contract: the trigger is described (never labelled), Escape dismisses, hover and focus both open it, the bubble stays in the DOM so `aria-describedby` resolves, the hidden state is CSS `visibility`/`opacity` rather than `display: none`, and no interactive element carries a native `title=`. The gate strips comments before reading the source, because its first version passed on the docblock sentence "Escape dismisses it" while the code no longer did.

### Added: create selects the pack, the kit, and the profile (theme layer R9, slice 3)

`coreforge create` now takes `--theme <pack>`, `--layout <kit>`, and `--profile <name>`. A pack the tree carries under `packs/public/themes/` is vendored into the new site's own slot, so the site owns its visual layer: a retune is a local edit, a rollback is a name change, and `update` never touches it. The run refuses before writing anything when a name does not resolve, and the refusal names every path it tried. `--profile` is checked against the route set the template actually ships, so `landing` and `content` stamp today and `docs`/`app` refuse with the gate's own reasons until the routes work lands. `tests/create-theme.test.cjs` proves it end to end: the vendored pack, the config, the generated `active.css` and `docs-theme.css`, `check-pack` passing on the newborn site, and all three refusals.

### Added: a second pack, and the swap law (theme layer R9, slice 2)

`packs/public/themes/ledger/` ships as the registry's first real pack: warm paper and graphite, a rust accent, and a compact rhythm (a tighter space ladder, smaller type steps, squarer radii, a 600px measure). It is the same token names as `default`, a different design language, which is what makes the scale worth carrying in the pack. `tests/theme-swap.test.cjs` pins the law: both packs declare the same token names, at least fifteen of the thirty-plus rhythm steps differ, the paper differs too, and a copy that drops `--space-7` (a token the layout reads) is refused. `check-pack` now validates every pack under `packs/public/themes/`, not only the one the site picked, so a broken shipped pack reds the battery even when nobody selected it.

### Added: a pack name must resolve (theme layer R9, slice 1)

`site.config.theme.pack` was a name nobody validated. A typo, a renamed pack, or a pack that was never shipped made `sync` skip its generated surfaces silently, so the site shipped with no `active.css` and every gate stayed green. `lib/theme-pack.mjs` now resolves a pack through three layers in order: the site's own `web/src/themes/<name>.css`, then `packs/public/themes/<name>/`, then an installed `node_modules/<name>/`. A pack directory may carry a `pack.json`, and the manifest is validated (schemaVersion 1, kebab name matching its directory, dotted semver, an entry inside the pack that exists). The new `check-pack` gate runs first in `theme:check` and refuses a name that resolves to nothing, naming every path it tried. `layout.kit` resolves against `packs/public/layouts/<name>/`, with `default` read as the shell's own layout the way petrol is the base scheme. `sync` still skips a missing pack, but it says so loudly now, and the gate is the refusal.

### Changed: the paper is derived from the pack, and the boot with it (theme layer R10)

The theme-color paper was spelled three times: `theme.js`'s `PAPER` map, the inline pre-paint in `web/index.html`, and a static `<meta name="theme-color">`. A pack swap moved the CSS and left the boot on the old paper, and the hand-written map had a real error (`jade` carried golden's paper, though the pack gives it the base one). `lib/theme-paper.mjs` now resolves the effective `--paper` per scheme and theme from the pack's cascade, and `sync` generates `web/src/theme-paper.js` (imported by the switches) and `web/public/theme-boot.js` (the synchronous pre-paint that owns the meta). `web/index.html` loads the boot and carries neither a map nor a static meta; `check-theme-boot` refuses both if they return, and refuses a drifted generated file.

### Changed: the suite launcher's CSS lives once (theme layer R10)

The apps menu was styled twice: tokenized in `web/src/styles.css` for the React Popover, and hand-copied into `docs/_includes/apps-menu.html`'s `<style>` block with hardcoded 10px, 14px, and 12.5px values that never followed a pack swap. The rules now live in `web/src/apps-menu.css`, imported by the web entry and projected by `sync` into `docs/assets/apps-menu.css`, which the include links. The docs shell (toggle, grid, pane) is scoped to `details.apps-menu`, so the web build ignores it, and every shared value is a token, so one pack swap retunes both surfaces.

- **The eyestruct arm is wired into the stamped lanes (issue #35).** Eyestruct 1.0.0 froze the contract and ships `eyestruct gate` (browserless, read-only over `labs/.eyes/`, exit 1 on unexplained drift), so the one family arm the rig did not compose is no longer theater to wire. The dogfood battery (`test.yml`) and the stamped adopter battery (`templates/adopter/.github/workflows/test.yml`) now carry an ARM-GATED row (pinned `eyestruct@1.1.0`, gated on `labs/.eyes/manifest.yml` existing) that runs the gate - an unseeded site stays parked instead of fake-red. Canon stays CI-cut (eyestruct's own ratify lane); the push battery only refuses drift. `MANIFEST.md` gains the engine-pin row. Fixture: `tests/template.test.cjs`.
- **The docs-deploy caller triggers on `site.config.js` (issue #49).** The docs identity (`docs/_config.yml`, `docs/freestruct.config.yml`) is DERIVED from `site.config.js`, so an identity-only edit is a real docs change - but the path filter named only `docs/**`, so a name/description/url edit never fired a rebuild unless the author also committed the regenerated files. The caller's `paths` now names `site.config.js` (and, in the dogfood, the sync entrypoint `lib/sync.mjs`). The stamped caller names ONLY `site.config.js` - an adopter syncs with the `coreforge sync` CLI, not a repo file - so `lib/template.mjs` gained a token that strips the dogfood sync path from the copy. Fixture: `tests/template.test.cjs`.
- **The rename's in-repo half: living surfaces drop `flowforge` (issue #36).** The package/workflow/brand surfaces were already `coreforge`; what remained was prose and citation drift. `MANIFEST.md`'s title (`# flowforge MANIFEST` -> `# coreforge MANIFEST`) and its living-surface rows (`flowforge create` -> `coreforge create`; `flowforge-theme` -> `site-theme`; `flowforge-paint-scheme` -> `site-paint-scheme`) are corrected, and the `flowforge#NN` issue citations in `test.yml` / `check-birth-gate.cjs` / `lint-packs.cjs` / `adopt-icons.mjs` / `census.test.cjs` become `coreforge#NN`. Dated era rows (`labs/prd-flowforge.md`, the `2026-10-25 flowforge round` history) keep the old name by design - lawful era wording, never rewritten. The YARD half (railyard's `mounts/state.json` + the `railyard_ferry`) and the govstruct roster flip are cross-repo and tracked on railyard.

### Fixed: the page head was half-commented

- `web/head.html`'s own comment spelled the closing head tag out. prestruct anchors its injected tags at the **first** `</head>` in the document, so the injection landed inside that comment; the injected block's own `<!-- Open Graph -->` then closed the outer comment early, the head closed at the literal tag inside it, and the comment's tail (`by vite.config.js. Site-owned: ... -->`) rendered as text at the top of every page. The `deploy-id` meta was swallowed, and the Open Graph block only survived because of that accidental closer - luck, not design. The comment now says "the closing head tag"; the baked pages carry real OG/JSON-LD again.
- `check-head` holds it: comments must balance before `</head>`, no comment tail may sit between `</head>` and `<body>`, and a tag that only exists inside a comment fails. It runs in the build, in CI's web build, and in `check`. Fixtures in `tests/head.test.cjs` use the exact broken shape the live page had.
- Filed for the engine: `prestruct/engine/scripts/inject-brand.js` anchors at the first `</head>` (lines 316 and 445); the class fix is to anchor at the one that closes the real head (skip matches inside comments).

### Fixed: the release lane stops burning minutes on registry lag

- The `release` job no longer polls the registry for the tarball: the `publish` job packs the bytes it just published, uploads them as an artifact, and the release attaches them directly. The verify leg still proves the asset's sha512 against the registry's own integrity metadata, so a drifted pack reds instead of shipping.
- `lib/verify-release.cjs` polls the tarball download through the CDN's own lag window (bounded separately from the packument poll, `VERIFY_RELEASE_TARBALL_ATTEMPTS`, default 20) and, if it never arrives, fails by name with the remedy (re-run the verify job) instead of reporting an unreachable registry. The v1.2.0 cut hit exactly this: metadata served, tarball 404 for about seven minutes.
- `check-release-lane` holds the shell's publish workflow and the stamped-site template's copy to one shape: publish packs the bytes it published and uploads them, release attaches that artifact with no registry poll, verify runs both ladders. It is the drift the v1.2.0 cut found, made mechanical.
- `check-action-pins` now scans `templates/*/.github/workflows` as well as the shell's own (24 refs across 8 workflows).

### Fixed: the pack root is flat, so `lint:packs` reads it (theme layer R10)

`packs/public/themes/<name>/` broke `npm run lint:packs`: packstruct reads every child of `packs/public` as a pack, so the `themes/` wrapper failed as "pack.json missing" and CI went red on a gate the local battery does not run. The registry is now the family's flat shape, `packs/public/<name>/`, which is what poststruct, prestruct, and the rest ship; the nested path stays in the resolver as a fallback so a site stamped before the change still resolves. The resolver also stopped keeping a second copy of the search list: `resolveThemePack` now walks `packSearchPaths`, which is why the flat pack resolved in the gate but not in the refusal message.

### Fixed: the ownership list named files the shell had stopped shipping (theme layer R10, T12)

`lib/ownership.mjs` listed `web/src/fonts.css`, `web/src/consent.js`, `web/src/lexicon.js`, and four components (`ConsentBanner`, `Email`, `Inline`, `ShareButton`) that the tree does not contain, so `update` carried rules for files nobody had and `web/head.html` promised hooks with no file behind them. The dead entries are gone, `head.html` now says to add those extras yourself, and `check-ownership` refuses any explicit site-owned or shell-owned path that does not exist (prefixes and docs-only trees excepted). `check-docs-theme` also landed: it re-derives `docs/assets/docs-theme.css` from the pack and refuses a hand-copied palette in the docs layout.

- **The template `.gitignore` missed the in-tree Jekyll + pagefind products (issue #48).** `npm run docs` builds IN-TREE (unlike the issue #22 scratch-copy recipe), so Jekyll drops `docs/.jekyll-cache/` and `docs/.jekyll-metadata` beside the source and pagefind drops `docs/pagefind/`. The belt-and-suspenders block ignored only `docs/_site/`, so a local build showed up as untracked noise (gamestruct had to add all four lines by hand). The root `.gitignore` and the generated `templates/site/.gitignore` now carry them. Fixture: `tests/template.test.cjs`.
- **The docs-preview recipe never named the `PermissionError` trap (issue #47).** A no-sudo sandbox with a ruby already on the box dies at `bundle install` with `Bundler::PermissionError` (Bundler defaulted its path to the SYSTEM gem dir even though a user gem dir was on `PATH`), and DEPLOY.md §5 walked only the fully-unpacked-ruby path. §5 now leads with the `bundle config set --local path 'vendor/bundle'` one-liner (naming the error it cures), with the full recipe kept for the no-ruby case.

### Fixed: the tooltip ships the four placements its prop accepts (theme layer R6)

`Tooltip` takes `placement` and `T6` names top/bottom/left/right, but `styles.css` only had `--top` and `--bottom`, so `<Tooltip placement="left">` fell back to the base style and rendered above the trigger. The two side placements exist now, and `check-tooltip` refuses a placement the prop accepts but the stylesheet does not ship.

## [1.2.0] - 2026-12-05

The shell becomes a host. A site type is a profile plus a theme, never a shell fork: the theme is a pack the site owns, the pages come from the site's route table, the site's engine runs inside the shell's build lifecycle, and the shell can be served at a subpath. A white-label `create` also stops shipping the family: the launcher list is empty and the docs host follows the site's own domain.

### Added: the theme pack

- The palette leaves the shell. `web/src/styles.css` keeps the layout and reads semantic tokens; `web/src/themes/default.css` carries the tokens, the four schemes, and both halves. `site.config.theme.pack` names the pack, `sync` writes `web/src/themes/active.css` from it, and `main.jsx` imports the generated file.
- `lib/theme-pack.mjs` resolves and validates a pack; `lib/gates/check-theme-pack.cjs` is `theme:check` (token coverage and both halves); the parity gate reads the pack with a `styles.css` fallback for a tree stamped before 1.2.0.
- Ownership: `web/src/themes/` is site-owned and `active.css` is generated, so `update` never overwrites a site's palette.

### Added: pages out and the route table

- `AppLayout` no longer imports `Home`/`Terms`/`Privacy`: it renders the site's `web/src/pages/routes.jsx` plus a default `NotFound`. The three default pages move into the route table, and the template ships them, so a fresh site still renders.
- `lib/gates/check-routes.cjs` proves `site.config.routes` and `routes.jsx` agree, and runs in `npm run check`.

### Added: the build lifecycle

- `site.config.build = { prebuild, check, verify }` and `lib/build.mjs`: the site's engine runs inside the shell, before the web build, with `--check` and `--verify` for its own gates.
- `coreforge build` now runs that lifecycle instead of calling the web build directly. The adopter template's `build` script calls `coreforge build`, with `build:web` and `build:verify` beside it. A site stamped before 1.2.0 has its exact old `build` script migrated on `update`; a site that wrote its own keeps it.

### Added: the docs surface flag

- `site.config.docs.enabled` (default `true`). `sync` skips the docs targets when it is off, and the footer's docs link follows the flag, so the docs lane is a config surface rather than a directory convention.

### Added: the mount contract

- `site.config.mount = { path, mode }`. `vite.config.js` sets `base` from it, the router's basename reads `BASE_URL`, the nav mark rides the base, `ssr.config.js` builds the canonical `siteUrl` as origin + mount path (prestruct's `baseUrlOf` keeps the path), and the webmanifest's `start_url` follows. `lib/gates/check-mount.cjs` reports the mount.
- Multi-mount (one shell at several paths) stays out of scope in this pass.

### Added: layout slots and kits

- `web/src/pages/layout.jsx` may export `{ Nav, Main, Aside, Footer, Layout }`; `AppLayout` renders the shell default and substitutes any slot the site declares. `site.config.layout.kit` names a kit, `lib/layout-kit.mjs` resolves it, and `lib/gates/check-layout.cjs` refuses a custom Nav that drops the theme axis unless it declares `replacesShell`.

### Added: the performance budget

- `site.config.performance = { jsKb, cssKb }` (gzip) and `lib/gates/check-performance.cjs`. `build --verify` measures the built assets and skips without a `dist`.

### Added: profiles

- `lib/profiles.mjs` names the site types (`landing`, `content`, `docs`, `app`), each with the routes it must have and whether the docs lane is on. `site.config.profile` selects one, and `lib/gates/check-profile.cjs` proves the config agrees.

### Changed: a white-label site no longer ships the family

- `create` and the template ship an empty `apps` list; the dogfood's own launcher keeps its suite. The template generator lost its roster exemption, so a family name surviving in a generated file fails the template build.
- `docsHost` derives from the site's own URL (`https://docs.<domain>`, a leading `www.` stripped) when the answers do not name one, so a stamped site never points its docs at the shell author's host. The CLI help and `docs/cli.md` examples use `acme.example.com`.

### Verified

- 189 tests pass; `npm run check`, `doctor`, `build`, and `update --check` are green.
- The packed tarball carries `bin`, `lib`, `packs`, `templates`, and the six documents, and no `site.config.js`, `web/`, `docs/`, `labs/`, `tests/`, or `.github/`. A fresh `create` from it is doctor-clean with an empty launcher and a derived docs host.

## [1.1.8] - 2026-12-05

### Fixed: update creates a missing docs tree

- `coreforge update` creates the parent directory for every shell file it writes. A site adopting the docs surface for the first time no longer crashes on a missing `docs/` directory; the docs shell lands and `sync` fills the generated config.

### Fixed: a site's full route list is honored

- `web/ssr.config.js` uses the site's `seo.js` route list when it provides one, instead of appending it to the base list. A content site that authors the whole prerender list (base routes with JSON-LD plus the content routes) gets exactly that list, with no duplicates.

## [1.1.7] - 2026-12-05

### Added: the content-site extension points

- The shell ships six site-owned hooks so a content site extends it without forking: `web/src/pages/routes.jsx` (extra client routes), `web/src/pages/nav.js` (extra nav + drawer sections), `web/src/pages/shell.jsx` (layout before/after), `web/src/pages/seo.js` (prestruct overrides), `web/src/pages.css` (page styles), and `web/head.html` (head extras).
- `AppLayout` renders the route registry and the shell extras and keys the router on the pathname; `Nav` renders the drawer sections and traps focus; `Footer` reads `footerNote`, `footerExtras`, `copyright`/`maker`, and the docs URL; `main.jsx` imports `pages.css`; `vite.config.js` injects `head.html`; `ssr.config.js` merges `seo.js`.
- The ownership contract marks the extension points site-owned, so `coreforge update` never overwrites them.

### Changed: the drawer and the footer

- The drawer's Legal section reads `site.footerExtras` (internal links), and the header links can be overridden from `pages/nav.js`. The footer renders the site's note and extras.

## [1.1.6] - 2026-12-05

### Fixed: the configured theme defaults are honored

- The shell reads `theme.defaultMode` and `theme.defaultScheme` from `site.config.js` on both surfaces. The web pre-paint bootstrap, `web/src/theme.js`, `SchemeSwitch`, and the docs `_config.yml`/layout apply them; petrol/light stay the fallbacks. `coreforge update` fills the web keys/defaults, and `coreforge sync` writes `default_mode`/`default_scheme` into `docs/_config.yml`.

### Fixed: the docs title and launcher

- The docs layout falls back to the site title when a page has no title, instead of rendering an empty pipe. The "eyestruct" transcription literal is gone from the template.

### Fixed: the web styles comment

- The launcher comment now says LEFT; the CSS order was already launcher-left. No behavior change.

## [1.1.5] - 2026-12-05

### Added: the bestiary paint scheme

- The `bestiary` preset carries the warm parchment + ember palette from civic-bestiary into the shell's paint-scheme axis, on both the landing and docs surfaces (`web/src/theme.js`, `web/src/styles.css`, `web/index.html`, `docs/_layouts/default.html`). The default stays petrol.

### Fixed: the update conflict report names the new site.config.js keys

- `coreforge update` now reports `site.config.js (new keys: ...)` when a site-owned config differs, so a modified config is no longer mistaken for a template wipe. The update flow keeps the site's nav/theme/routes and only surfaces the keys the shell actually adds.

## [1.1.4] - 2026-12-04

### Fixed: the residue gate scans the shell, not the adopter's prose

- `coreforge doctor` now checks placeholder residue only on the shell's structural surfaces (`lib/surfaces.mjs`). Page body copy (`web/src/pages/*`), docs prose, README, CHANGELOG, and `factory.json` may name `FORGE-TODO` or template tokens without failing the doctor. This unblocks adopters whose subject is the template vocabulary and keeps the law aimed at generated green.

## [1.1.3] - 2026-12-04

### Fixed: the placeholder gate ignores PHP magic constants

- `coreforge doctor` no longer flags `__FUNCTION__`, `__FILE__`, `__LINE__`, `__DIR__`, `__CLASS__`, `__METHOD__`, `__NAMESPACE__`, `__TRAIT__`, or `__COMPILER_HALT_OFFSET__` as placeholder residue. A PHP stub that uses the real magic constants is not a generated shell leak.

## [1.1.2] - 2026-12-04

### Fixed: the app launcher sits left of the burger

- The header order in the template and the dogfood now puts the suite launcher (the app icons) immediately left of the burger, as the shell comment always described. The CSS order values were inverted.
- Sites pick the fix up through `coreforge update`; no site-local edit needed.

## [1.1.1] - 2026-12-03

### Fixed: the npm tarball is whitebox

- The package `files` field drops the dogfood `site.config.js`, `web/`, `docs/`, `labs/`, `tests/`, and the root `.github/`; the whitebox `templates/` ship instead. The 1.1.0 tarball carried the coreforge dogfood identity.
- `check:pack` refuses a tarball that carries those dogfood paths; `prepublishOnly` runs it.
- The 1.1.0 family-prep cut rides unchanged.

## [1.1.0] - 2026-12-03

### Added: the family-prep cut

- The template and the dogfood ship the 20-app family suite; the out-of-scope pack members are not in the suite. The template token pass protects the suite from identity tokenization.
- The web and docs footers carry the copyright + Creadev.org, Terms, Privacy, npm, and the docs/web crosslink; no agent names or shell-site talk.
- `coreforge create --docs-only` stamps a web-less shell; `sync`, `build`, `check`, and `doctor` understand the mode.
- The coreforge dogfood carries a `.coreforge/stamp.json` receipt; `update --check` is clean.

### Tests

- 156 pass, including the docs-only and footer parity tests.

## [1.0.2] - 2026-12-03

### Added: the suite launcher

- `site.config.js` gains an `apps` list (`name`, `url`, `blurb`). One list feeds both surfaces: the landing header's nine-dot menu and the docs header's launcher. The launcher sits immediately LEFT of the burger on both, and an empty list renders nothing.
- The web `AppsMenu` reads `site.apps` (self-contained, token-colored, Escape closes); the docs `_includes/apps-menu.html` loops the same list from the synced `docs/_config.yml`; `sync` fans the list into the docs config.
- `create` starts the list empty, so a stamped site carries no suite until its owner adds one; the template carries the component and include with an empty list.
- The 1.0.1 cut (white-label template, `coreforge update` receipt, docs deploy sync gate, census comments) is unchanged.

### Tests

- 155 pass; `tests/apps-menu.test.cjs` proves the one-list contract, the left placement on both surfaces, the empty template, and the stamped empty config.

## [1.0.1] - 2026-12-03

### Added: the shell is white-label and updateable

- The template copy is neutral. The tagline, description, keywords, badge, home meta, and site version are tokens; the docs home, the discussions index, the docs nav, the landing, and the docs caller are hand-kept placeholders. The fake v1.0.0 announcement is gone. The npm nav and the docs npm footer hide when `site.config.js` has no `npm`.
- A fresh stamp carries README, CHANGELOG, DEPLOY, LICENSE, AGENTS, and labs/TASKS. The package ships `npm test`, `engines`, an exact `coreforge` pin, and the web package pins prestruct exactly. The adopter battery moves to crashtest 1.4.0 and the current ruby action; the publish ladder is `workflow_dispatch` by default, so a private site cannot tag-trigger an npm cut.
- `coreforge update [dir]` moves the shell without clobbering the site. `lib/ownership.mjs` is the shell/site/generated contract; `create` writes `.coreforge/stamp.json`; unmodified shell files move, modified ones land in `.coreforge/updates/`, site-owned files are never overwritten, and the package manifests get a managed-key merge. `--check` is the fleet probe (exit 1 when behind), `--dry-run` prints, `--adopt` baselines a pre-receipt site. The doctor prints the version and conflict notices. `tests/update.test.cjs` proves the contract.
- The docs deploy runs a `sync-check` before the shared lane, so a stale derived surface cannot publish; the brand census ignores Liquid comment blocks.

### Fixed (the 1.0.0 shell polish batch, recorded for the next cut)

- The wordmark is one flex item, the robots meta carries `max-image-preview:large`, and the Cloudflare Pages settings are in `DEPLOY.md`.
- The config parsers move to js-yaml 5.5.0 with the ESM namespace import.
- `verify-release --allow <prefix>` exempts only the prefix hit; the suffix and dotfile rules still apply.
- `adopt-icons` matches the accent mask to `--accent` (with `--accent-tolerance`), refuses an empty or oversize mask, and honours `--mark-out`; the og-image step reads the same mark.
- prestruct owns `robots.txt`; the AEO policy comes from `site.config.js` and the build writes `dist/robots.txt`.

### Changed: the paint-scheme chooser moves into the menu drawer

The scheme chooser leaves the header on both the site and the template, and rides the burger menu on web and the sidebar on docs under an "Appearance" heading. The launcher slot is explicitly ordered to the right of the menu trigger, so a markup shuffle cannot flip the pair. `tests/shell-layout.test.cjs` pins the arrangement for the site and the template.

### Changed (2026-12-02)

- **The eyestruct pin moves to 1.4.0.** The arm-gated visual-memory row in `test.yml` and the stamped adopter battery install `eyestruct@1.4.0` (was `1.1.0`), and `MANIFEST.md` names the same pin. 1.4.0 is additive, so the browserless `eyestruct gate` reads the committed ledger unchanged; `tests/template.test.cjs` holds both workflows to the exact pin.

- **Agent time is a house rule.** `AGENTS.md` carries the maintainer policy near the top: stop when done, stop when stuck, spend budget on understanding, leave the trail. It is prose policy, not a battery check (railyard#125).

### 2026-11-14 - the landing page becomes a real pitch (and the npm token stops borrowing the baseurl)

The landing was a hero-only placeholder - "replace the copy" was literal, and nothing on the site said who the shell is for or why a family would adopt it. It is now a full marketing lander: hero, thesis band, four audience cards, a why-it-is-needed table, the five CLI verbs, a four-step on-ramp, six adoption reasons, and an ecosystem band - the same shape the family's richer landers carry (gamestruct's, transcribed). The dogfood keeps this copy; the template keeps its NEUTRAL placeholder, exactly as the brand art does.

- **The lander.** `web/src/pages/Home.jsx` sells one repo / every site / one brand file / zero drift to four readers (a first-site team, a many-repo maintainer, a solo dev, an agent). Every claim points at a receipt: the CLI page, the docs rig, MANIFEST. Identity rides `site.*`, so the copy carries no literal the census or the token pass would choke on.
- **The design system grew the lander's classes.** `web/src/styles.css` gains `.section-title`, `.chips`/`.chip`, `.band`/`.band-thesis`/`.band-cta`, and the inline-code chip - the same additions gamestruct already carried (a clean additive delta, transcribed, not invented).
- **The landing is now a hand-kept template placeholder.** `lib/template.mjs` adds `web/src/pages/Home.jsx` to `HANDKEPT`: the dogfood's landing is coreforge's own marketing, which the token pass cannot strip, so shipping it would hand every adopter a site that sells coreforge. The template keeps the neutral placeholder landing (the adopter replaces it, as the shell's docs say). The separation guard is generalized from art-only to any hand-kept placeholder, and the biting fixture now covers the landing too.
- **The npm URL no longer borrows the docs baseurl.** The parity pass tokenized `site.npm` through the name/baseurl tokens, so the template carried `https://www.npmjs.com/package__DOCS_BASEURL__` - coupling the published package name to the docs baseurl (it only worked for the dogfood because both are `/coreforge`). A dedicated `__NPM_URL__` token (emitted first) and an `npm` answer (flags + `site.json`, defaulting to the package name) decouple them. `tests/cli.test.cjs` proves an adopter whose baseurl differs from the package name stamps the right URL, and the fixture bites when the token is removed.
- **Receipts.** `npm test` 137/137, `npm run check` green (brand census, sync:check, template:check, action pins, prestruct pins, language), `npm run lint:docs` green, web build 3/3 prerender with a clean SEO audit.

### 2026-11-14 - the npm package link joins every surface (parity pass)

The package was on npm but the shell's own docs never said so. The npm URL is now authored ONCE in `site.config.js` (`npm`), fanned into the generated docs config (`docs/_config.yml` `npm_url`) by `npm run sync`, and rendered by the docs footer; the landing nav carries the entry from the same identity file. A new `tests/npm-parity.test.cjs` proves the chain end to end against `package.json`, so a rename or a dropped surface reds instead of shipping a package nobody can find. No version bump.

### 2026-11-13 - the release post was invisible to the SEO pipeline (permalink shape)

`docs/discussions/announcing-v1.0.0.md` carried a dotted, slashless permalink (`permalink: discussions/announcing-v1.0.0`). Jekyll reads the `.0` as a file extension and emits the page EXTENSIONLESS on disk; freestruct's page scanner matches only `.html`/`.htm`, so the post was invisible to the post-build layer - no sitemap `<loc>`, no og/canonical - though it served 200. The post was not in the live sitemap. The trailing-slash form (`permalink: discussions/announcing-v1.0.0/`) emits `<slug>/index.html` and is seen. The index's "staged for the v1.0.0 tag" marker is corrected (1.0.0 is on npm, 2026-11-13). Two biting tests in `tests/docs-post-permalinks.test.cjs`. Ported from eyestruct (the same bug, fixed there first).

### 2026-11-13 - the /web family matrix (React 19 + Vite 8, prestruct ^1.5.0)

The landing site moves onto the matrix prestruct 1.5.0 published: `react`/`react-dom` `^18.3.1 -> ^19.3.1`, `vite` `^5.4.0 -> ^8.3.7`, `@vitejs/plugin-react` `^4.3.1 -> ^6.3.0`, `prestruct` `^1.3.0 -> ^1.5.0`. The site bakes 3/3 pages with a clean audit on the new matrix.

- **vite 8 is rolldown-based.** `web/vite.config.js` carries `manualChunks` as a FUNCTION (the object form vite <=7 accepted is rejected) and drops `minify: 'esbuild'` (esbuild is unbundled; oxc is the default).
- **The web lane declares a Node floor** (`web/package.json` `engines.node >=20.19`, vite 8's floor). The repo's own battery still runs on Node 18/20; only the site build needs the newer floor.

No version bump; the repo's own landing site, not the shipped surface.

## [1.0.0] - 2026-11-12

### 2026-11-12 - the Dependabot flow lands (railyard#31)

`.github/dependabot.yml` now carries the family flow: a weekly (Monday) pass, grouped minor/patch updates in one pull request, majors alone, and the `github-actions` ecosystem so the SHA-pinned refs move without a hand-edit. npm directories `/`, `/web`. The config header names the family caveat - a tool whose output is committed as canon can have a "minor" release that changes the canon (the eyestruct 1.1.0 overlay case), so a bump arrives as a pull request that runs CI. The shape is proved and guarded on the parent (`dhaupin/creadev` PR #38; `dhaupin/railyard#31`). No version bump.

### 2026-11-12 - the package metadata the release forgot (repository/homepage/bugs)

The family release-readiness pass checked every package's publish metadata against the family shape. coreforge was the one package published without `repository`, `homepage`, and `bugs` in `package.json` - the three fields every sibling (prestruct, memstruct, monoforge, ...) carries, and the ones npm surfaces on the package page (repo link, homepage link, issue tracker link). Added, matching the sibling shape: `repository` = `git+https://github.com/dhaupin/coreforge.git` (+ `directory` is unset - the package IS the repo root), `homepage` = `https://github.com/dhaupin/coreforge#readme`, `bugs` = `https://github.com/dhaupin/coreforge/issues` - byte-for-byte the sibling shape (verified against monoforge/prestruct). JSON valid; `npm run check` green. No version bump (0.9.0). The same pass fixed two railyard ledger drifts (coreforge's own row read `held` though it is live, and `gamestruct` was absent); the full receipt is in the parent (`dhaupin/railyard`, `CHANGELOG.md` + `labs/TASKS.md`).

### 2026-11-11 - the mobile nav fits the viewport

Owner report (mobile-first): the header overflowed the phone screen and the burger - the only menu control below 640px - sat off-screen. Measured at 390px (headless probe): `document.scrollWidth` 431 vs `clientWidth` 375, the burger at x=397..431. The right cluster (GitHub icon + paint-scheme select + theme switch + burger) needs ~200px against ~144px free after the wordmark, so the row could not shrink.

- `web/src/styles.css` (the 640px block) - the badge (decorative) hides first, the gaps tighten (`.nav-inner` 22->8px, `.nav-right` 8->4px), and the wordmark may shrink (`.brand { min-width: 0; overflow: hidden; white-space: nowrap }`) so the row always fits; the burger can never land off-screen. Every control is kept.
- Receipts: rebuilt web dist probed at 320/360/375/390/414px - no horizontal overflow at any width, burger on-screen, all controls present; `npm run check` green.

### 2026-11-10 - light mode by default (web + docs)

Owner directive: the family defaults to light. The product sites and docs sites shipped dark-first (a persisted `light` was the opt-in); now light is the first paint and a persisted `dark` theme is the opt-in. Shape: `<html>` pins `data-theme="light"`, the pre-paint bootstrap applies only a persisted `dark`, and the `theme-color` meta flips to the light paper. The CSS token blocks are untouched (the light block is already the second half of one set), so no palette, toggle handler, or gate changed.

- `web/index.html` - `<html data-theme="light">`; two-axis bootstrap applies a persisted `dark`; `theme-color` light (`#edf3f2`); `site.config.js` `defaultMode` dark -> light.
- `docs/_layouts/default.html` - `<html data-theme="light">`; bootstrap inverted; `color-scheme` `light dark`.
- `lib/sync.mjs` - the PWA manifest `background_color`/`theme_color` go light; regenerated (`sync:check` PASS).
- `templates/site/` - regenerated (`npm run template`), so a stamped site is light-first (`web/index.html`, `docs/_layouts/default.html`, `site.config.js`).
- Receipts: `npm test` 129/129; `npm run check` green (theme-parity, template:check, brand census, docs-lint).

### 2026-11-03 - breadcrumbs on (engine + this site)

Google Search Console showed the family's properties under a breadcrumbs enhancement with 0 results. Recon split the fleet: the docs sites run freestruct (auto BreadcrumbList since 1.1.0); the product sites run prestruct, whose `buildJsonLd()` is site-wide by contract and could never emit a per-route trail. prestruct gained engine-level `breadcrumb: true` (injectMeta owns the route path), and this repo turned the discovery surface on in its configs.

- `lib/sync.mjs` renders `breadcrumb: true` into every adopter's `docs/freestruct.config.yml`; regenerated here, sync:check PASS.
- `web/ssr.config.js` + `templates/site/web/ssr.config.js` - `breadcrumb: true`, so every stamped site inherits it.
- Receipts: docs config validates against the pinned engine; docs sync:check PASS where generated.
- No version bump; a discovery-surface opt-in.

### Changed

### Fixed

### Changed

- **The shell talks about sites, plural.** The landing hero, the `site.config.js` tagline/description, the README, DEPLOY, and AGENTS said "one repo, two sites" - a count that reads as a limit, not a promise, and undersells the rig. The wording is now "one repo, every site: one brand file, zero drift" (the hero H1, the tagline, the route meta), so the shell advertises the derivation model - one authored brand file fanning out to the landing, the docs, and whatever else ships - instead of a fixed pair. Copy only; the shape is unchanged.
- **`docs/cli.md` showed a `docsHost` without a scheme.** The quick-start `site.json` example carried `"docsHost": "docs.creadev.org"`, the exact value the `create` identity check now refuses (`lib/identity.mjs`: `docs.host` must be an absolute http(s) origin, or the docs lane reads every internal link as a relative path at deploy). The example now carries `https://docs.creadev.org`, so a copy-paste of the docs no longer walks an adopter into the failure the check was added to catch. The docs head page was refreshed to match the plural-site wording and to link the CLI page.
- **Family engine pins advance to the current cuts.** `test.yml` installs `packstruct@1.0.0 -> 1.1.0` and `crashtest@1.1.0 -> 1.3.0`; the docs lane's caller SHA moves to freestruct v1.3.0 (`7dfb172`) with `freestruct-version` `1.2.0 -> 1.3.0`; and the shell's `web/` + the `templates/site` web app move `prestruct ^1.2.0 -> ^1.3.0`. The `MANIFEST.md` engine-pin rows move in the same commit.
- **The family prestruct floor moves to `^1.3.0`.** `lib/check-prestruct-pins.cjs` refuses any declaration below 1.3.0 (the SSRF-guard security round), and the guard's own battery gains the inverse case - the old `^1.2.0` floor now fails.

### Fixed

- **`coreforge create` leaked the shell's own brand art into every stamped site.** Binary art cannot be tokenized, so the copy pass carried coreforge's traced `icon.svg`, the PNG ladder, the OG card, `brand/logo.jpg`, and `web/scripts/brand-mark.json` verbatim into the template (a real adopter had to replace all of it by hand). The template now ships a NEUTRAL placeholder mark, and `lib/template.mjs` excludes the shell's art from the copy and refuses a rebuild that made any placeholder byte-identical to the dogfood's (the separation guard). Fixtures in `tests/template.test.cjs`.
- **`coreforge create` left a stale tree.** It stamped the site but never ran `sync`, so a fresh stamp failed its own `doctor` on "derived surfaces are stale" - the adopter's first commit was red until they ran `sync`. `create` now derives the surfaces itself, so create -> doctor is clean with no manual step.
- **The scheme-less docs host baked a docs failure into every adopter.** `create` defaulted `docsHost` to `docs.creadev.org` (no scheme), so the generated `docs/_config.yml` `url` and `freestruct.config.yml` `site.url` were scheme-less; the docs lane's strict link check reads a scheme-less `host/path` href as a relative path, so every internal doc link broke at deploy (the exact failure a real adopter's staging push hit). The default now carries `https://`, and a new `lib/identity.mjs` validates `url`/`docs.host`/`docs.url`/`docs.baseurl` at both `create` (before writing) and `sync` (on the committed config), failing at cause with the field named.
- **The fiction-signature gate tripped on its own file when vendored.** The self-allow-list was path-keyed (`lib/gates/...`), but adopters vendor the gates under `scripts/`, so the gate read its own `check-docs-style.cjs` signature line as a fiction hit - a false red in every vendored tree. The allow-list now matches by basename; `tests/fiction-allow.test.cjs` proves the vendored copy passes and a planted fiction line still fails.
- **The phone publish lane sat at `lib/`, out of step with the family.** `ship-from-download.cjs` is the one family tool that travels by COPY, not `npm install`: every one of the twelve siblings vendors it at `scripts/ship-from-download.cjs`, and the file's own header names that path - but Phase 1's `scripts/` -> `lib/` move had carried it along, so the tool's own header and its location disagreed (and, being under `lib/`, it rode the npm tarball, which the family's own `verify-release.cjs` forbids: `scripts/` is a repo-local tool dir and never ships). It moves back to `scripts/` (the family convention), `MANIFEST.md` / `AGENTS.md` / `README.md` / `DEPLOY.md` (which never documented the lane) follow, and `package.json`'s `check` + `tests/ship-from-download.test.cjs`'s require path follow the move.

- **The release ladder's `verify` job no longer races `release`.** `verify` now declares `needs: [publish, release]`, so it waits for the GH release object and its attached tarball before judging them. A bare `needs: publish` ran `verify` CONCURRENTLY with `release`: on a fresh cut the registry read replicas had not settled and the asset was not yet attached, so a publish that in fact succeeded failed red and needed a manual re-run (the packstruct 1.1.0 first cut). `verify` still stands alone in verify-only mode (`publish` and `release` both skipped). The propagation poll budgets also widened: the release-attach poll 120s -> 300s, and the registry poll in `lib/verify-release.cjs` 120s -> 360s. `tests/release-verify.test.cjs` pins the dependency so a regression fails by name.

### The Jekyll filter gate refuses unknown Liquid tags (2026-11-04)

The docs gate refused the two-argument single-arg filter trap but not the other build-time construct class: an UNKNOWN tag. `{% seo %}` written in prose kills the Jekyll build ("Unknown tag 'seo' in packs.md") because this repo's docs ship no theme gem and no jekyll-seo-tag plugin - backticks are markdown, not Liquid escaping, so the tag still parses. This is the one rule eyestruct's and govstruct's vendored copies already carried; the rig's copy lacked it.

- `lib/gates/check-jekyll-filters.cjs` - a second rule: any tag outside the Jekyll 4.x set refuses with a file:line, and `{% raw %}` regions are blanked (line count preserved, so `file:line` stays honest) so a literal example survives. The tool half carries the rule to every adopter by `npm update`; no vendored copy ships in the template.
- `tests/jekyll-filters.test.cjs` (new) - five legs: the repo's own docs pass, an unknown tag refuses by name, a `{% raw %}`-wrapped literal is exempt, the two-arg filter rule still refuses, and a known tag passes (the set is not over-refused).

### The link gate refuses page-relative links; the Ruby leg is one version (2026-11-04)

A family-wide sweep of the docs link gates found one shared blind spot and one stale drift.

- **`lib/gates/check-docs-links.cjs`** - a page-relative link (`./x`, `../x`) was resolved against the SOURCE tree, which always holds the file, so a served-broken link never bit. On a no-trailing-slash permalink page the browser reads `<baseurl>/foo` as a FILE and resolves the relative target one level off - a real 404 (the gistory + poststruct `discussions` break, found in the family-wide crawl). Internal links are root-absolute; the gate now refuses the relative shape by name. This gate ships to every adopter via `coreforge check`, so the fix reaches them by `npm update`.
- **`tests/docs-links.test.cjs`** (new) - proves the leg bites: a root-absolute link to a real page passes, `./x` and `../x` are refused by name, and an external link is the author's business.
- **`.github/workflows/test.yml` + `templates/adopter/.github/workflows/test.yml`** - the docs Jekyll build ran on Ruby **3.2** while the docs lane (`docs-deploy.yml`) and the Gemfile note run **3.4** (bigdecimal is a 3.4 bundled gem). That is the exact drift the docs-lane consolidation removed, left stale in the battery; both legs now build on 3.4.
- **`tests/workflow-ruby-parity.test.cjs`** (new) - holds every Ruby leg in the tree (dogfood + adopter template, test + docs lanes) to ONE version, so the drift cannot come back silently.
- **Receipts:** `npm test` 111 pass / 0 fail; `npm run check` green (sync:check, template:check, brand-census, pins, language all PASS); `npm run lint:docs` 6/6 PASS.
- **No version bump** (0.9.0 = 0.9.0); v1.0.0 is still held.

### The docs-lane canon: origin-only site.url + basePath (2026-11-04)

The consolidation put the whole family on one reusable docs lane, and the lane runs the strict link check by default. That turned two latent config bugs into a red `main`: **coreforge and govstruct were the only two repos whose `docs/freestruct.config.yml` baked the deploy path into `site.url` and omitted `basePath`** - the non-canon shape every other family repo (eyestruct, monoforge, gistory, crashtest, packstruct, poststruct, prestruct) had already moved off. freestruct joins `site.url + basePath + slug`, so with no `basePath` to strip, the link checker resolved every root-absolute `/coreforge/...` href against the output tree and reported it missing: 12 false-positive broken links, build failed.

- **`lib/sync.mjs`** - the `docs/freestruct.config.yml` generator now emits the canon: `site.url` is the ORIGIN (`docs.host`), a new `basePath` key carries the deploy path (`docs.baseurl`), and `linkCheck: true` is explicit. This is the one-source fix - the generated file follows, and a hand edit stays drift.
- **`docs/freestruct.config.yml`** - regenerated from `site.config.js` (the derived surface, not hand-kept).
- **`tests/brand-contract.test.cjs`** - a new law with a fixture that breaks it: the generated config must be canon-shaped, and the guard is proven to refuse the pre-fix shape (path baked into `site.url`; missing `basePath`) - a check that never fails proves nothing.
- **`docs/cli.md` + its `templates/site/docs/cli.md` copy** - the second, deeper bug the strict gate then surfaced: the nav links `/cli/` (a DIRECTORY route), but `cli.md` declared `permalink: cli`, which Jekyll resolves to `cli.html` (a flat file). freestruct's checker reads a trailing-slash href as a directory route (index first, then the `.html` sibling), so `/coreforge/cli/` was a genuine 404 - it had simply never been checked while `linkCheck` was off. `permalink: cli/` builds `cli/index.html`, matching the nav (and the sibling `discussions/`, which was already correct). Verified against a real Jekyll build: the mismatch produced `cli.html` and the checker reported the nav link broken; the fix builds `cli/index.html` and `checkLinks` returns 0 broken. A third law in `tests/docs-frontmatter.test.cjs` holds every nav url to its page's route shape, with a planted mismatch proving it bites.
- **Receipts:** `npm test` 107 pass / 0 fail; `npm run check` green (sync:check, template:check, brand-census, pins all PASS); a local Jekyll build + the real `checkLinks` engine confirm 0 broken links.
- **No version bump** (0.9.0 = 0.9.0); v1.0.0 is still held.

### The adopter template: family tool slots and an honest release gate (2026-11-04)

A parity audit of `templates/` against the nine live family sites. The site half (`templates/site/`) was already a clean tokenized copy; the gaps were in the two tool-coupled adopter files, and in the shell's own receipts.

- **`templates/adopter/.github/workflows/test.yml`** - the stamped battery gains the family tool slots coreforge's own battery already carries: **packstruct** (wired, through the `coreforge lint-packs` wrapper verb, so an empty `packs/` is a clean "0 packs checked" and the first `pack.json` is gated from its first commit) and **crashtest** (arm-gated on `crashtest.config.js` - an unconfigured `crashtest run` is a hard exit 2, never a pass). poststruct/eyestruct/govstruct are named TBA in the header (no meaningful role for a fresh static site yet - wiring them would be theater).
- **`templates/adopter/package.json`** - gains `prepublishOnly` (`npm run check && npm run sync:check`) and `lint:packs` (`coreforge lint-packs`). The stamped `publish.yml` documents that the battery rides `prepublishOnly`, but the stamped `package.json` shipped no such script - so the release gate it advertised did not exist.
- **`templates/adopter/.github/workflows/publish.yml`** - two real release-path bugs fixed: the publish job's install block was a NO-OP for a lockless adopter (`create` stamps no root lockfile), so the `coreforge` CLI that `prepublishOnly` calls would be missing; and the `release` job called `npx --no-install coreforge release-notes` with NO install step at all. Both jobs now install the tool (`npm ci` when a lockfile ships, else `npm install`). The header also states the activation contract plainly: a stamped site is `"private": true`, so the registry cut is off until the adopter removes it.
- **`tests/cli.test.cjs` + `tests/template.test.cjs`** - fixtures for the new laws: the stamped `package.json` must carry the `prepublishOnly` gate and the `lint:packs` verb, and the adopter lanes must carry the packstruct slot, the arm-gated crashtest, and an install step in every publish job that calls `coreforge`.
- **Stale receipts cleaned** (the prestruct 1.2.0 bump retired `repair-404.cjs`, but three receipts still described it as present): `.github/workflows/test.yml`'s build comment, the `MANIFEST.md` row (now `DELETED`, mirroring the `docs-build.yml` precedent), and the `CHANGELOG.md` "Blocked" bullet (now `Resolved`). The prestruct floor/guard/engine-refresh work also gets its own changelog section (it was committed without one).
- **Receipts:** `npm test` 103 pass / 0 fail; `npm run check` green; `create` -> `sync` -> `doctor` round trip PASS (53 files, stamped `prepublishOnly` present); both adopter workflows YAML-parse.
- **No version bump** (0.9.0 = 0.9.0); v1.0.0 is still held.

### The prestruct floor, the pin guard, and the engine refresh (2026-11-04)

The family's second drift class, closed: the **prestruct version floor** and the **vendored engine copies** that rode it. The shell had declared `prestruct: ^1.0.0` (lockfile frozen at 1.1.0, missing the 404-head fix), while the rest of the fleet had forked across `^1.0.0`, a bare github commit, and `^1.2.0`. Nothing held the line.

- **`web/package.json` + `templates/site/web/package.json`** - `prestruct` moved `^1.0.0` -> `^1.2.0`; the lockfile resolves 1.2.0. This is the pin bump the `repair-404` retirement was pinned to (see "Blocked", resolved).
- **`web/scripts/repair-404.cjs`** - deleted (with its template copy). The 1.2.0 engine emits the 404 head correctly, so the workaround is dead weight; `web/package.json`'s `build` is now plain `prestruct build`.
- **`lib/check-prestruct-pins.cjs`** (new) + `tests/check-prestruct-pins.test.cjs` - the family floor guard, zero-dependency: every `prestruct` declaration must be a semver spec at or above `^1.2.0` (never a bare `github:`/`file:` float), and a committed lockfile must resolve at or above it too. Wired as `npm run lint:prestruct-pins`, into `npm run check`, and it rides the release gate. The 10-case battery proves it bites both ways.
- **Vendored engine files refreshed** to the prestruct 1.2.0 engine, byte-identical: `web/src/islands.js` (the island observer-lifecycle dedup) and `web/src/hooks/usePageMeta.js` (the react-router 6/7 interop and the trailing-slash canonical fix), in both `web/` and `templates/site/web/`.
- **`web/index.html`** - the favicon/identity comment no longer writes the literal `<title>` markup: prestruct's duplicate-title audit is comment-blind (a raw tag-name count), so the prose read as a second title element and failed the build. Reworded to "the title tag".
- **`templates/site/`** - regenerated (50 files, `template:check` PASS).
- **Receipts:** `npm test` 102 pass / 0 fail; `npm run check` green (template:check, brand census, birth-gate, both pin guards); `npm run lint:docs` PASS; `npm run build --prefix web` ends `audit: 0 failures`, 404 head clean (no `$1`/`$2`).
- **No version bump** (0.9.0 = 0.9.0); v1.0.0 is still held.

### The docs-lane consolidation: one lane, no fork (2026-11-04)

The shell shipped its own reusable docs lane (`docs-build.yml`). That fork was the same runbook as `dhaupin/freestruct`'s `docs-lane.yml`, and the two had already drifted - ruby 3.2 vs 3.4, a pagefind `latest` scrape vs an npm pin, no `strict`, no crashtest gate. The exact disease the lanes were built to cure, recreated one level up. The fork is gone: the family builds docs from ONE lane, and the shell is a caller like every sibling.

- **`.github/workflows/docs-build.yml`** - deleted. Its receipts (the hardened pagefind scrape, the pinned freestruct install) now live in the one lane.
- **`.github/workflows/docs-deploy.yml`** - now a thin caller: `uses: dhaupin/freestruct/.github/workflows/docs-lane.yml@<sha>`, with `ruby-version: '3.4'` (the Gemfile's `bigdecimal` note is a Ruby 3.4 fact) and `freestruct-version: '1.2.0'` (exact, never a range). The caller owns the trigger, permissions, concurrency, and its input pins; the lane owns the runbook, the pinned tool installs, and the main-gated deploy job.
- **`templates/site/`** - stops shipping a forked lane (51 files, was 52). A stamped site gets the thin caller, not a copy; `tests/template.test.cjs` asserts `docs-build.yml` is ABSENT, so the drift cannot return through the template.
- **`lib/check-action-pins.cjs`** - the opt-in `--verify-tags` slug now takes the first two path segments, so a cross-repo reusable ref (`owner/repo/.github/workflows/x.yml@sha`) resolves to the right repo.
- **README / DEPLOY.md / AGENTS.md** - the docs-lane story now names the one lane and the caller shape.
- **Receipts:** `npm test` 91 pass / 0 fail; `npm run check` green (birth-gate 4 workflows, 9 pins, reusable call verified); `npm run lint:docs` 6/6 PASS; `template:check` PASS (51 files).
- **No version bump** (0.9.0 = 0.9.0); a workflow consolidation, not a released surface.

### The `create` CLI and the template's tool-coupling (2026-11-04)

Phase 2 of the shell: the `coreforge` command exists. `bin/coreforge.mjs` ships the five site verbs (PRD §6 - `create` / `sync` / `build` / `check` / `doctor`) plus three release verbs (`verify-release` / `release-notes` / `lint-packs`) that forward to the `lib/` scripts the family's `publish.yml` already calls. The load-bearing law is monoforge's: generated green is never shipped - `doctor` refuses placeholder residue, a stale derived surface, and a failing gate, and an unfilled slot is a failure, not a warning.

- **`bin/coreforge.mjs`** (new) - the CLI. `create` fills every site-template token from a `site.json` answer file (or `--name`/`--url`/`--repo` flags), writes the site half plus the two adopter CI lanes, refuses a surviving `__TOKEN__` by name, and never clobbers an existing file. `sync`/`sync --check` drive `lib/sync.mjs`. `check` runs the gate set over the tree. `doctor` runs config + residue + derived-freshness + `check`. The release verbs are passthroughs to the `lib/` scripts, run from the adopter's root.
- **`package.json`** - `bin.coreforge` added; `files` now ships `bin/`; `js-yaml` moved from `devDependencies` to `dependencies` (the birth-gate and `sync` parse YAML at runtime, so an adopter's install must carry it); `bin/coreforge.mjs` added to the `check` script.
- **`templates/adopter/`** (new) - the two tool-coupled CI lanes `create` stamps into an adopter: `test.yml` (the gates over the adopter's tree, via `npx coreforge check` + `sync --check`) and `publish.yml` (the release ladder, via `npx coreforge release-notes` / `verify-release`). The site template excludes these two on purpose (they call the `coreforge` package, not the dogfood's `lib/`).
- **`lib/release-notes.cjs`** - resolves the repo root from `process.cwd()` (was `__dirname/..`), so an adopter running the installed copy reads THEIR `package.json` + `CHANGELOG.md`. The dogfood is unchanged (its cwd is the repo root).
- **`lib/verify-release.cjs`** - the consumer load probe no longer treats `bin` as a loadable root (a bin-only CLI has no require-able main); a `bin` is proven by the separate `bin --version` leg. Fixes the pack-ladder regression the new `bin` entry introduced.
- **`lib/check-action-pins.cjs`** - an opt-in `--verify-tags` leg resolves each pinned `owner/repo@sha` against the GitHub API and refuses a `# vN` comment whose tag does not point at that SHA (the class this repo already paid for: `setup-node` labeled `# v5` while pinned to v7). Offline or unauthenticated it degrades to a named SKIP, so the default gate stays hermetic.
- **`docs/cli.md`** (new) - the CLI reference (the five site verbs, the create flow, what the tool owns vs what the adopter owns), added to `docs/_data/nav.yml`. Copied VERBATIM into the template: it is prose about the `coreforge` command, whose name is also the dogfood brand, so tokenizing it would rename the command in every stamped site.
- **`lib/template.mjs`** - a `VERBATIM` set copies a file untokenized; the identity-residue guard and the template test both allow it by name.
- **`site.config.js`** - the comment that cited `labs/prd-flowforge.md` (a stale filename an adopter would not have) now states the derivation model inline.
- **`tests/cli.test.cjs`** (new) - 7 cases: the round trip (create -> sync -> doctor PASS), the missing-answer refusal, never-clobber, the stale-surface refusal, the residue refusal, the unknown verb (exit 2), and `--version`. `tests/check-action-pins.test.cjs` +2 (the default run makes no network call; `--verify-tags` skips honestly offline).
- **Receipts:** `npm test` 91 pass / 0 fail; `npm run check` green; `npm run lint:docs` 6/6 PASS; a real `create` -> `sync` -> `doctor` round trip in a temp dir is PASS.
- **No version bump** (0.9.0 = 0.9.0); v1.0.0 is held until the CLI is proven in the family, not cut here.

### Family parity: CI truth, the language gate, and a fuller template (2026-11-04)

The shell's CI and gates were audited against the nine struct-family repos and brought into line: the release ladder, the docs lane, the gate set, and the generated template.

- **Action-pin comments corrected.** `actions/setup-node@949feb24...` was labeled `# v5` in `release.yml` (twice) and `docs-build.yml` but is v7 (verified against the upstream tag); `test.yml` already said v7. The three comments now read `# v7`, so the human tag matches the SHA everywhere.
- **Publish step aligned to the family canon.** Dropped `--access public` (`npm publish --provenance` is the family shape; the flag is a no-op for an unscoped name) and dropped the `registry-url` from the publish job's `setup-node` - a registry-url writes an `.npmrc` expecting `NODE_AUTH_TOKEN`, which the tokenless OIDC flow does not have.
- **`lib/gates/check-language.cjs`** (new) - the family language gate: committed prose (docs/, labs/, `.github/**.md`, the root meta set) is English-only, detected by Unicode script-block longest run. Adapted to the shell's `lib/root.cjs` resolver; wired as `npm run lint:language` and into `npm run check`. Ships with `tests/language-gate.test.cjs` (7 behavior cases: the live tree, English pass, a flagged run, the 2-vs-3 char threshold, fenced + inline-code exemptions, the env escape hatch).
- **`.github/workflows/staging-ff-sync.yml`** (new) - the family automation that fast-forwards the permanent `staging` branch to `main` after a promotion (a fast-forward-only refspec; a divergence fails loudly). The shell previously left this as a manual step.
- **`templates/site/`** - the generated copy source now carries the per-repo CI plumbing (the docs lane + its thin caller + the staging fast-forward), the `.gitignore`, and the `packs/` slot, alongside the site half. The two tool-coupled workflows (`release.yml`, which publishes the `coreforge` package and calls the dogfood's `lib/`; and `test.yml`, the shell's own battery) are excluded until the `create` CLI stamps an adopter's own. 43 -> 51 files.
- **`tests/template.test.cjs`** - new assertions for the CI plumbing, the `packs/` slot, the `.gitignore`, and the two exclusions.
- **`release.yml` -> `publish.yml`** (file + `name:`) - the family canon names the tag-driven ladder `publish.yml` (all nine siblings); the shell's own PRD §10 names it `publish.yml` too. The rename was a holdover from the pre-parity convention (recorded as such in an earlier TASKS entry). Nothing cross-references the file, and no branch protection pinned the check name, so the rename is safe; the ladder's shape is unchanged.
- **Receipts:** `npm test` 82 pass / 0 fail; `npm run check` green (5 workflows parsed, 14 pins SHA-pinned, brand census, sync, template, theme parity, language gate); `npm run lint:docs` 6/6 PASS.
- **No version bump** (0.9.0 = 0.9.0); a parity pass, not a released surface.

### The rename: flowforge -> coreforge (2026-11-03)

The shell is renamed **coreforge** (govstruct PRD §16.5). It is also a collision fix: `flowforge` on npm is owned by an unrelated party, so the package could never publish under that name; `coreforge` is free on npm and GitHub. The repo is `dhaupin/coreforge`, the site `coreforge.creadev.org`, the docs `docs.creadev.org/coreforge`.

- `site.config.js` - the one identity source, swapped: name, wordmark (`core`/`forge`), url, repo, docs block, nav, route meta. `npm run sync` then regenerated the derived surfaces (`docs/_config.yml`, `docs/freestruct.config.yml`, `web/public/robots.txt`, `web/public/site.webmanifest`), and `npm run template` re-tokenized `templates/site/`.
- Living references updated across `.github/workflows/*`, `lib/*`, `tests/*`, `web/scripts/*`, `web/src/*`, `AGENTS.md`, `README.md`, `DEPLOY.md`, `docs/`; lockfiles regenerated.
- Frozen receipts kept as written: this changelog's earlier sections, `MANIFEST.md`, `labs/TASKS.md`, `labs/prd-flowforge.md`, and code comments citing `flowforge#N` - the rename changes what is live, never what happened.
- No version bump (0.9.0 = 0.9.0); a rename pass, not a released surface.

### Canon parity: the release ladder, the phone lane, and prose flow (2026-11-04)

The shell carried its own cut of the family release tooling, and the copies had drifted from the canon the nine struct-family repos now share. This brings the shell into line: the same ladder, the same phone lane, the same prose convention.

- `lib/verify-release.cjs` - refreshed to the family canon. The expected-set authority is now a REAL `npm pack` of this tree (never a `--dry-run --json` parse, which some npm builds answer with empty stdout and which read as a capability failure on a clean tree); the two 1.2.0-cut regressions are fixed (`releaseTargetMatches` accepts a branch-name `target_commitish`, `registryHasVersion` waits out read-replica lag); the ladder is dry-run safe (strips `npm_config_dry_run`); and `--asset` asserts an attached release asset's sha512 equals the registry's own integrity.
- `lib/release-notes.cjs` - the changelog-section extractor the release job feeds to the GH release body, landed for parity (refuses an absent/empty section by name).
- `scripts/ship-from-download.cjs` - the phone publish lane, refreshed: the staged `.npmrc` now carries the `_authToken` line ONLY. The deprecated `always-auth` line is dropped because npm >=9 warns "Unknown project config", and that warning reaches the child npm processes and can corrupt `npm pack --dry-run --json` on some builds.
- `lib/check-action-pins.cjs` - the family "pins, never floats" guard, wired as `npm run lint:pins` and inside `npm run check`: every `uses:` must name a 40-hex commit SHA (a local `./path` action is exempt; a `docker://` image is refused).
- `.github/workflows/release.yml` - the publish step is idempotent (skips when the registry already serves this version), the release job attaches the EXACT served tarball (polled, since the read replica lags), and the verify job runs the full `--npm` + `--gh --asset` trust ladder.
- `tests/release-verify.test.cjs` + `tests/check-action-pins.test.cjs` - the canon test legs, run offline on every push.
- `lib/unwrap-prose.cjs` + the AGENTS.md prose-flow law - the shell adopts the family flowing-prose convention: paragraphs never hard-wrap at commit time, and the tool joins them without touching frontmatter, fences, indented code, tables, headings, thematic breaks, or HTML blocks. Living prose across README/AGENTS/DEPLOY/MANIFEST/packs/labs is flowed.

### The family roster names all five arms (2026-10-29)

`packs/README.md` "Who owns what" named three of the five arms (packstruct, crashtest, poststruct). It now names the full set: eyestruct (the `check`-profile capture lane, conformance-checked through the same pinned SPEC) and govstruct (the govern arm - `registry.v1.json` + `members/<id>.json`, the roster this rig's site half is a member of), plus a line making explicit that coreforge and monoforge are the two forges that compose a member, not arms themselves.

### Petrol is the shell default; iris retires (2026-10-29)

The shell shipped four paint schemes with iris (a flat indigo) as the default. Iris and petrol are near-identical in practice - both carry an indigo accent and the only real difference is petrol's deep-sea cast - so the default that "reads as a template" was doing no work. The family identity is petrol night / pale sea (#18), so petrol becomes the base and iris is gone: three presets remain (petrol, golden, jade), and a dau that wants the old neutral indigo can still ship it as a free-text scheme with its own block.

- `web/src/styles.css` - `:root` and its light half now carry the petrol values (#18); the `[data-scheme="petrol"]` blocks are gone (petrol IS the base). Golden hour and jade-on-graphite stay as opt-in presets.
- `docs/_layouts/default.html` - the same: base tokens become petrol, the petrol blocks are dropped, the picker loses its `iris` option.
- `web/src/theme.js` - `SCHEMES = ['petrol', 'golden', 'jade']`; the paper map drops iris and `paperFor` falls back to petrol.
- `web/src/components/SchemeSwitch.jsx`, `ThemeSwitch.jsx`, `web/index.html` bootstrap, `site.config.js` - every `iris` default becomes `petrol` (no attribute = the base = petrol).
- `lib/gates/check-theme-parity.cjs` + `tests/theme-parity.test.cjs` - the gate's default scheme is now `schemes[0]` (petrol), and the fixtures follow.

### The brand census scans filenames too (2026-10-29)

The promotion merge resurrected a stray `web/public/flowforge-logo.jpg` - main's direct `Logo` commit had dropped the art at the public root, and Phase 1 had already renamed the real master to `web/public/brand/logo.jpg` (a brand name in a filename is invisible to a content scan). The merge brought the old path back, the template builder copied it, and `template:check` failed on CI. This class has now bitten twice, so it becomes a gate.

- `lib/gates/check-brand-census.mjs` - the census now walks the shipped surfaces (`web/` + `docs/`) and refuses any PATH carrying an identity literal, not just file CONTENTS. Build products (`dist/`, `node_modules/`, ...) are skipped: they are regenerated, not source. This is the literal a rebrand would miss - a filename cannot be tokenized, so it must be renamed by hand, and only a path scan can catch the one a hand-rename missed.
- `tests/brand-contract.test.cjs` - the census's filename leg: a planted `flowforge-logo.jpg` is refused by name.
- `web/public/flowforge-logo.jpg` - removed (the stray duplicate; the real master stays at `web/public/brand/logo.jpg`, byte-identical).

### The frontmatter gate validates YAML scalars (2026-10-29)

Rule #3 in action: monoforge's `docs/index.md` shipped with `description: slots: generated by the factory`, an unquoted scalar carrying a colon-space. YAML reads that as a nested mapping, the frontmatter block fails to parse, and Jekyll then drops the WHOLE block - no layout, no head injection, a page that renders without its own chrome. Every `check-docs-frontmatter` gate in the family regex-scanned for `key: value` and never noticed, because a regex scan says nothing about whether YAML parses. Caught in monoforge, so it becomes a gate here (the same gate ships in `lib/gates/` and reaches every adopter through `npm update`).

- `lib/gates/check-docs-frontmatter.cjs` - every frontmatter field value is now checked as a valid plain YAML scalar: an unquoted colon-space, an unquoted ` #` comment start, a leading YAML indicator, or an unterminated quote is refused by name. Dependency-free on purpose (the gate rides a zero-dep tool tree and a stamped repo with no install step), and it scans EVERY top-level field, not only the required ones - the monoforge bug landed in `description`, which a variant gate that did not require that field would have scanned past.
- `tests/docs-frontmatter.test.cjs` - the gate's scalar leg: a clean page passes, an unquoted colon-space in a required field is refused by name, the same in a non-required field is refused too (the monoforge shape), and a quoted colon-space stays lawful.

### The release ladder: adopt eyestruct's 3-job shape (2026-10-29)

Scope: eyestruct's workflows are the fleet template (its CI was updated most recently and its 1.0.0 cut exercised the whole ladder end to end). Adopt its proven release shape here, receipt `dhaupin/eyestruct@4e2b552`.

- `.github/workflows/release.yml` - now the 3-job ladder (publish / release / verify) with a `verify-only` dispatch mode, transcribed from `dhaupin/eyestruct@4e2b552 .github/workflows/publish.yml`. The publish job keeps the OIDC trusted-publishing publish and the 0.x + tag==version gate; the release job cuts the GH release from the tag with notes EXTRACTED from the changelog; the verify job re-proves the cut against npm and the GH release.
- `lib/release-notes.cjs` - the release-body extractor (identical across the family). Reads the `## [<version>]` section from `CHANGELOG.md` and refuses an absent or empty section, so a release body cannot disagree with the changelog. Fixed over the upstream copy: the newest section is also the last heading on the first cut, so an absent following heading now slices to EOF instead of erroring.
- `lib/verify-release.cjs` - the post-publish trust ladder (identical across the family): `--npm` asserts registry latest == this tree's version, the served tarball's sha512 == the registry integrity metadata, provenance present, then the full pack ladder on the served tarball; `--gh` asserts the release object exists, targets the tag's commit, and its source tarball diffs clean against `git archive` of that commit. Two local additions over the upstream copy: a named `--allow` prefix list (this shell ships the whole rig on purpose) and a named SKIP when a package declares no `main`/`exports`/`bin` (nothing to load).
- `tests/release-verify.test.cjs` - the pack ladder run OFFLINE every push (the standing receipt eyestruct carries), so the contents assertions do not live only on release days: a positive case over real `npm pack` output and a negative case refusing a doctored tarball by name.
- `CHANGELOG.md` - headings normalized to the family's keep-a-changelog shape (`## [Unreleased]`, `## [0.9.0]`) so `lib/release-notes.cjs` can slice the release body.
- `lib/gates/check-birth-gate.cjs` - the serde check narrowed to git verbs that WRITE a git dir (`init`/`add`/`commit`/`-C`); read-only verbs (`git archive`, `git rev-parse`) never mutate the tree being packed, so the verify-release ladder is not this class.

### Phase 1 - split tool from site (2026-10-29)

The tool and the site become separate halves (PRD 7/9). The copyable shell and the reusable gates move to their own homes; the dogfood stays put.

- `lib/` - the TOOL, versioned once and imported by adopters (not copied per site). The `check-*.cjs` family moved from `scripts/` to `lib/gates/`, and `flowforge-sync.mjs` -> `lib/sync.mjs`, `lint-packs.cjs`/`ship-from-download.cjs`/`unwrap-prose.cjs` -> `lib/`. The gates now reach an adopter through `npm update`, so a gate bug fixed once reaches every site (the reason for `lib/` rather than a fresh copy).
- `lib/root.cjs` / `lib/root.mjs` - the shared SITE-root resolver. Every gate used `path.resolve(__dirname, '..')`, which assumed the gate sat beside the site it checks - false once the tool is imported. The resolver walks up to the nearest `site.config.js` (skipping any candidate under `node_modules`, so the tool's own copy never wins), with a `--root <dir>` override for tests. One rule, both the dogfood and an installed adopter.
- `lib/template.mjs` + `npm run template` / `npm run template:check` - builds `templates/site/` from the dogfood tree, tokenized the monoforge way (`__NAME__`, `__SITE_URL__`, `__DOCS_URL__`, ...). Generated, not hand-kept, so the copy source cannot drift from the live shell (a hand-maintained duplicate would reintroduce exactly the churn the dogfood-in-place call avoids). `--check` refuses a drifted or stale template and is wired into `npm run check`; a self-guard refuses to emit if any dogfood identity literal survives tokenization.
- `templates/site/` - the copy source `flowforge create` will stamp: the shell (`web/` + `docs/` + `site.config.js`) with identity tokens. Sync-owned outputs (`docs/_config.yml`, `docs/freestruct.config.yml`, `web/public/robots.txt`, `web/public/site.webmanifest`) are excluded - the adopter regenerates them.
- `tests/template.test.cjs` - behavior tests for the template builder: `template:check` green on the live tree, the shell ships, no dogfood identity literal survives, the token vocabulary is present, and a rebuild is byte-identical.

### Changed (Phase 1)

- `package.json` - `files` now ships `lib/` + `templates/` (the tool), not `scripts/`; the `check`/`lint:docs`/`lint:packs`/`sync` scripts repointed to `lib/`; added `template`/`template:check`; `check` now also runs `template:check`.
- `tests/*.test.cjs` - repointed to the `lib/` layout, and the fixtures now mirror the shipped shape (config at the root, tool under `lib/`, the shared `root.cjs` copied beside the gate) - the same shape an adopter's repo has once flowforge is installed.
- `web/public/brand/flowforge-logo.jpg` -> `web/public/brand/logo.jpg` - a brand name in a filename is invisible to the census gate, so it was the one identity literal a rebrand would miss.
- `.github/workflows/test.yml` - the gate comments repointed to `lib/` (the steps already run through npm scripts, so no behavior change).
- README / AGENTS / DEPLOY / MANIFEST / `labs/prd-flowforge.md` - the tool/site split recorded: the new layout, the `lib/` + `templates/` homes, the resolver rule, and the generated-template decision (PRD 9).

### Added

- **A real release lane is declared, not hand-edited.** `release.tagTrigger` arms
  the adopter lane on `v*` tags and serializes cuts per ref; `release.environments`
  binds every publisher job to a GitHub environment named for its registry (the
  dry-run leg rides the unprotected `dry-run` environment). Both are off by
  default - a stamped site is private and should stay light - and both are
  opt-in through `publish declare --tag-trigger --environments`. mycelium's lane
  was the receipt: it carried a tag trigger, a concurrency group, and per-job
  environments the renderer could not produce, so every `declare` threw them
  away. The fragments now take a `{{mode_name}}` token the renderer fills either
  way, and a render that leaves any token behind is refused instead of shipped.
  Defaults render byte for byte as before (npm-only shell and adopter lanes both).
- **A dry run builds the Python artifacts even when the version is already
  served, and `twine check` guards the metadata.** The build step skipped on a
  probe hit, so a dry run against a published version proved nothing about the
  build; it now always builds in a dry run, installs `twine`, and refuses a
  distribution whose metadata is broken before anything is uploaded. Both are
  receipts from mycelium's lane (the multi-registry prototype).

### Fixed: a declared key lands in the config, whatever the line already ends with

`publish declare --tag-trigger` on a tree whose `release:` line ended `, }` wrote `, , tagTrigger: true }` and the tree stopped parsing - the one failure a config editor cannot make. `release.cratesPackage` had carried the same flaw since it landed.

The append is one helper now, and it replaces the line's closing `}` instead of inserting before it, so a trailing comma, no space before the brace, or no trailing comma all land the key exactly once. Three shapes are pinned by a test that parses the result, because the file it writes is JavaScript.

### Added: the shipped audit arms the prose pack

`check-shipped` now arms poststruct's `prose` pack (no emoji, AI cliches, caps shout, straight double quotes, filler words) whenever the resolved poststruct ships it, so the pin bump to 1.4.0 is the only switch left. The pack is armed from a throwaway config directory with an absolute audit target, because poststruct reads its config from the cwd and a gate must not write the repo root. The tree audits clean today: five baked pages, zero FAILs, with the core rules (dashes, lorem, whitespace, leaked markup) as before.

- `site.config.js` (root) - THE site identity, authored once, read everywhere (Phase 0 of `labs/prd-flowforge.md`). Holds name, wordmark, tagline, description, url, repo, author, maker, org, docs block, theme block (the two axes as protocol constants), nav vocabulary, footer extras, routes, and the 404 copy. Named for the CONCERN, not the tool (PRD 5.1): a product-named config would force prestruct and freestruct to depend on flowforge, inverting the engine-to-shell dependency. Added to `package.json` `files` so adopters get it.
- `web/src/site.js` - the web bundle's single accessor for the identity (re-exports the root config + a `routeMeta(path)` helper), so the deep relative path appears exactly once and every surface imports one module.
- `scripts/flowforge-sync.mjs` + `npm run sync` / `npm run sync:check` - fan the identity out to the surfaces that cannot import it: `docs/_config.yml`, `docs/freestruct.config.yml`, `web/public/robots.txt`, `web/public/site.webmanifest`. Deterministic (same config -> same bytes, no wall clock); `--check` refuses a drifted file; YAML scalars are quoted when unsafe (a colon+space in a value made `docs/_config.yml` unparseable and Jekyll refused the whole config - caught by CI on the first Phase 0 push, fixed same-session) and every YAML target is parsed before it is written, so the generator fails at cause. Wired into `npm run check`.
- `scripts/check-brand-census.mjs` - the brand census gate (PRD 8): refuses an identity literal (the site name + the domain fragments derived from the config) in any structural surface outside `site.config.js`. Names file:line, strips comments so prose about the brand is not read as a hardcode, and skips the sync-owned outputs (proven current by `sync:check`). This is the missing teeth that turns "replace every YOUR... value" from a manual hunt into a mechanical guarantee.
- `tests/brand-contract.test.cjs` - 10 behavior tests: live-tree sync:check + census pass, sync determinism, a hand-edited generated file failing sync:check, a planted literal failing the census, comments being ignored, `ssr.config.js` proven to carry no literal of its own, `flowforge.config.js` proven absent, both generated YAML surfaces proven parseable, and a colon+space value proven to round-trip through the generated YAML.

### Changed

- `web/ssr.config.js` - now an ADAPTER, not a second source: it imports `site.config.js` and reshapes it for prestruct (`siteUrl`, `siteName`, `routes`, `notFound`). prestruct reads exactly what it always read, so the engine needs no change.
- `web/src/components/navItems.js` - `NAV_ITEMS`/`FOOTER_EXTRAS` now source from `site.config.js` (the nav vocabulary is one list, from one place).
- `web/src/components/Nav.jsx`, `Footer.jsx`, `web/src/pages/Home.jsx`|`Terms.jsx`|`Privacy.jsx` - brand mark, repo link, maker line, docs URL, page titles/descriptions, and the eyebrow all derive from the config (page titles/descriptions via `routeMeta(path)`).
- `web/src/theme.js` - `THEME_KEY`/`SCHEME_KEY` now come from the config's theme block, and the values are renamed to the neutral `site-theme`/`site-paint-scheme` (protocol constants, not brand; `web/index.html`'s pre-paint bootstrap and the docs layout mirror the rename).
- `docs/_layouts/default.html` - identity is now Liquid (`{{ site.repo }}`, `{{ site.title }}`, `{{ site.site_url }}`, the wordmark split, the theme/scheme keys) instead of hardcoded literals, and the nav URLs are baseurl-relative (the layout prefixes `site.baseurl`).
- `docs/_data/nav.yml` - URLs are baseurl-relative, so the same nav works on any deploy path and carries no brand/baseurl literal.
- `package.json` - added `sync`/`sync:check`; `check` now includes the sync:check lane and the brand census; `site.config.js` added to `files`.

A two-bucket round: adopt the fixes the family's newest repos already paid for (Bucket A) and bring the shell's process surfaces up to the family standard (Bucket B). No version bump - the release stays 0.9.0 until the first tag; the census leg keeps every surface honest meanwhile.

### Added

- `scripts/check-birth-gate.cjs` - the birth-gate lane (issue #5), six checks: YAML-parse every workflow (duplicate-key refusal kills the unquoted-step-name class that dies at GitHub's parser with zero check runs), assert staging-mount independence when a `mounts/` dir appears, gc-safe serde on any pack script, a determinism note, the pins-never-float rule (every `uses:` must be a 40-hex commit SHA, the human tag in a comment - a moving `@v4` is a supply-chain hole), and the reusable-workflow contract (issue #9). Wired into `npm run check`.
- `scripts/lint-packs.cjs` + `npm run lint:packs` - the packstruct passthrough wrapper verb (issue #12): runs the repo's own install (node_modules/.bin, then PATH), default dir = the packs ROOT, exit 2 names the exact-devDep fix when absent. `test.yml` now routes through it.
- `scripts/ship-from-download.cjs` + `tests/ship-from-download.test.cjs` - the generic phone publish lane (issue #24): stages a zip-extracted npm tree into `$HOME`, refuses shared-storage/`$HOME`/non-empty roots by name, token from ENV only (never a file, argv, or log). 21 behavior tests, temp dirs + fake runner, no network.
- `scripts/unwrap-prose.cjs` - the flowing-prose tool (issue #25).
- `tests/census.test.cjs` - the version-truth census leg (issue #28): root `package.json` is THE version source; `web/package.json` and the README Status line cannot drift.
- `web/scripts/adopt-icons.mjs` + `web/scripts/og-image.mjs` - the icon/OG pipeline (issue #17): raster brand art -> traced vector -> full icon set + an authored `brand-mark.json` the OG card redraws. Helpers ride `npm i --no-save`; no rasterizer dep committed.
- `web/public/brand/flowforge-logo.jpg` - the brand master, and the real icon set it produces (`icon.svg` into BOTH faces byte-equal, `icon-192/512`, `favicon-32`, `apple-touch-icon`, `og-image.png`): the shell's placeholder art is replaced. The pipeline traces the mark correctly (adoption fix below), so the icons now read as the art, not its negative.
- `.gitignore` (root) - the docs-preview belt-and-suspenders block (issue #22).
- `docs/freestruct.config.yml` author + `jsonLd` identity blocks (issue #11).
- `DEPLOY.md` local docs-preview recipe (issue #22) - the out-of-tree Ruby/bundler shape an unprivileged sandbox needs.
- `web/src/theme.js` - the two theme axes as data (issue #20): the light/dark key, the paint-scheme key + preset list (`SCHEMES`), and the per-scheme paper map the theme-color meta reads. Shared by the two switches and mirrored by the pre-paint bootstrap and the docs layout.
- `web/src/components/SchemeSwitch.jsx` - the paint-scheme picker (issue #20): a native `<select>` beside the light/dark switch that writes `<html data-scheme>`, persists `flowforge-paint-scheme`, and re-sets theme-color. Hydration-safe (first render is the deterministic default; an effect adopts the persisted scheme after mount).
- Paint-scheme presets (issues #18/#19/#20/#21): `web/src/styles.css` and `docs/_layouts/default.html` gain `[data-scheme="petrol|golden|jade"]` token blocks beside light/dark, values transcribed from the family round. Iris stays the DEFAULT (the base tokens, per #20's ruling) and each preset is a full palette with a `[data-scheme][data-theme="light"]` half, so light always wins in every scheme. The docs rig mirrors the whole axis (blocks + picker + bootstrap + handler).
- `scripts/check-theme-parity.cjs` + `tests/theme-parity.test.cjs` - the paint-scheme parity gate (issue #20): reads `SCHEMES` from `web/src/theme.js` and refuses a scheme missing from either surface, a scheme without its light half or `--accent`/`--accent-deep`, or an orphan `[data-scheme]` block. Names file:line; wired into `npm run check` + `npm run lint:docs`, with behavior tests for each failure class.
- `.github/workflows/docs-build.yml` - the docs build lane promoted to a REUSABLE workflow (issue #9): `on: workflow_call` with inputs (`docs-path`, `ruby-version`, `node-version`, `pagefind-version`, `freestruct-version`) and a `pagefind-version` output. Carries the whole runbook once - Jekyll, the token-auth pagefind scrape (now `latest`-or-pinned), the pinned freestruct post-build layer, the Pages artifact upload - so the three hand-copied runbooks (flowforge/gistory/eyestruct) that had drifted (Ruby 3.2 vs 3.4, upload-pages-artifact v3 vs v5, pagefind scrape vs npm pin) become one versioned call plus a thin caller per repo.
- `tests/birth-gate.test.cjs` - behavior tests for the birth-gate (issue #9): the reusable-workflow contract in both directions (caller -> non-`workflow_call` file, caller -> missing file, a `workflow_call` file nobody calls), a floating action pin, and the duplicate-YAML-key class.

### Changed

- `package.json` - added `test`, `prepublishOnly`, and `lint:packs`; `check` now includes the birth-gate lane; one root devDependency (`js-yaml`) + a committed lockfile for the hermetic install.
- `.github/workflows/release.yml` - the publish ladder (issues #23/#29): a gate refusing 0.x and a tag that disagrees with the packaged version, `prepublishOnly` riding every publish, and SHA-pinned actions.
- `.github/workflows/test.yml` + `docs-deploy.yml` - actions SHA-pinned (issue #6); test.yml adds the hermetic `npm ci` + `npm test` spine.
- `.github/workflows/docs-deploy.yml` - refactored to a THIN CALLER (issue #9): it now keeps only the trigger, permissions, concurrency group, and the `deploy` job, with `build:` as `uses: ./.github/workflows/docs-build.yml`; the runbook lives once in the reusable lane. The birth-gate's new check 6 keeps the contract honest (a local caller must point at a `workflow_call` file, and a reusable file must be called).
- `.github/workflows/test.yml` + `docs-deploy.yml` - the permanent `staging` branch (issue #30): test.yml's push trigger now runs the full battery on `main` AND `staging` (the integration branch is verified, not just the trunk), and docs-deploy.yml watches `staging` for docs-build validation while its `deploy` job is gated to `main` (`if: github.ref == 'refs/heads/main'`) - the trigger no longer keeps staging's docs out of production, the job guard does. `DEPLOY.md` gained the staging-branch section.
- `docs/_freestruct/inject-brand.html` - upgraded to the engine-edition JSON-LD (issue #11): Organization + WebSite pair, `{{authorJson}}` founder seam, `{{searchActionJson}}` seam.
- `docs/_layouts/default.html` + `web/src/styles.css` - Rouge/code token parity (issue #7), mobile table guard + `.main { min-width: 0 }` (issue #13), header brand link through `{{ site.baseurl }}/` (issue #15).
- `web/src/islands.js` - the observer guard (issue #6/#13 class): `mounted`/`observers`/`observing` WeakSets, `mount()` disconnects its observer.
- `docs/_data/nav.yml` + `docs/discussions/index.md` - Reference group + the flowing-prose note (issue #15/#25).
- `web/public/robots.txt` - flowforge crawler policy + sitemap pointer (issue #16).
- README / AGENTS / DEPLOY / MANIFEST / CHANGELOG - unwrapped to flowing prose (issue #25) and updated for the new gates, pins, and ladder.

### Fixed

- `web/scripts/adopt-icons.mjs` polarity (issue #17 adoption): the upstream eyestruct `make-icons.mjs` @ e4a73ac traces with `blackOnWhite: true` while its mask sets ink to 255 (white), so potrace traced the BACKGROUND frame and every icon shipped as a photographic negative of the art (correlation of traced fill vs. the ink mask: -0.999; +0.999 with `blackOnWhite: false`). Fixed on adoption, plus an in-script polarity guard that refuses the inverted bbox so the class cannot return.

- The version surfaces can no longer drift silently (the census leg fails the build), and a publish can no longer cut a 0.x tarball or a tag that lies about its version.

### Blocked

- **Resolved 2026-11-04.** Retiring `web/scripts/repair-404.cjs` (issue #42 / #33, the prestruct literal-`$1`/`$2` 404 leak): the root fix - generate the 404 through the injection pipeline, function replacers expanded - shipped on npm as prestruct 1.2.0. The pin bump that carried it is the session below; the script is deleted, and `web/package.json` now pins `prestruct: ^1.2.0`. (Original receipt: the fix was on prestruct `main` as 1.2.0 but NOT yet on npm - latest was 1.1.0, which ships the leak; verified: the raw 1.1.0 `404.html` carried four literal `$1`/`$2` bytes, `repair-404` cleaned them to zero.)

## [0.9.0] - 2026-10-24

The first scaffold: the rig extracted from **dhaupin/crashtest @ 905aa91**, generic-branded, with a receipt table per file ([MANIFEST.md](./MANIFEST.md)). Ready for the first manual npm push + GitHub release (`v0.9.0` tag; the OIDC workflow ships it).

### Added

- `web/` - the prestruct landing shell: light/dark theme switch (no-flash bootstrap, icon-is-the-action), tokens-only palette (dark + light, neutral graphite), nav/sidebar/footer from one vocabulary file, the island engine, placeholder pages, and a highlighted terminal block.
- `docs/` - the Jekyll rig: search > GitHub icon > theme switch > menu header, pagefind modal search, Rouge token colors shared with the landing, freestruct SEO layer, sample page proving frontmatter + highlighting.
- `scripts/` - the docs gates: frontmatter, links (doubled-baseurl trap), style/voice, fiction signatures (generic seeds), and the single-argument Liquid filter trap.
- `.github/workflows/docs-deploy.yml` - token-authenticated pagefind scrape + PINNED freestruct layer + GitHub Pages.
- `.github/workflows/release.yml` - npm Trusted Publishing (OIDC) template.
- `AGENTS.md` - the agent-facing map + house rules + version protocol.
- `DEPLOY.md` - the deploy runbook, crosslinked.
- `labs/TASKS.md` - the rolling work log (seeded with the extraction entry).
- `packs/README.md` - the `/packs` contract + the struct-family links.

### Notes

- The rig's version surfaces: `package.json` and `web/package.json` (both 0.9.0). PNG icon slots (`icon-192/512`, `favicon-32`, `apple-touch-icon`, `og-image.png`) are referenced but not shipped - drop yours into `web/public/`.
