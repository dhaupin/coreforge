# coreforge - the shell the struct family ships sites from

One repo, every site: one brand file, zero drift. This is the **rig** half of a site: the landing rig, the docs rig, and the CI/release plumbing that the struct family (dhaupin/crashtest, dhaupin/packstruct, ...) keeps rebuilding and re-porting. Every elapsed bug got paid for once, here; new adopters inherit it.

Site: [coreforge.creadev.org](https://coreforge.creadev.org) · Docs: [docs.creadev.org/coreforge](https://docs.creadev.org/coreforge) · npm: [coreforge](https://www.npmjs.com/package/coreforge) · Built by [Creadev.org](https://creadev.org).

Status: **1.10.5, the family pins move together.** The four engines the battery runs are one minor ahead: prestruct 1.8.0 holds the identity to `site-identity` 1.0.1, poststruct 1.7.0 and packstruct 1.2.0 take every root a monorepo has instead of reading the first one and reporting it as the whole, and freestruct 1.7.0 validates the identity at load, so the docs lane refuses a credential-bearing `url` or an empty `description`/`author` in the same words the shell does. `coreforge check --all` is green over 51 gates (1 deliberate skip). A package that opens its docs with its own `# heading` - which every package born on a standalone site does, because that site's layout renders no heading of its own - got a second one minted in front of it, so every page under an aggregated docs mount served two H1s. The projection now reads the body's leading H1 as the page heading and supplies `# title` only when the body has none. A packages tree's release job titles its releases now: the `outputs:` block was missing the `name` the resolve step writes, so every release shipped as `" <version>"`. `create --preset <name>` reads a recipe from `packs/public/<name>/preset.mjs` (or a private `packs/local/` one) and applies it over the same switches the flags set - `routes`, `docsOnly`, `hydrate`, `theme`, `layout` - through the frame's own validator, so a pack narrows the frame and can never invent a switch. The shell ships `coreforge-preset-landing`, `-docs`, and `-static`. Two gates landed beside it: `test-reach` names a test file no runner reaches (it was written because a 1,271-line Python suite in the family had been collecting zero tests behind `testpaths = ["tests"]`), and `presets` proves every preset pack in a tree loads and matches its manifest. The family task-key protocol (`T<number>-<LANE>-<nonce>`, lane `CORE`) is transcribed from mycelium's allocator, and the version below is held equal to `package.json` by the version-truth census leg (`npm test`), so a release moves `package.json`, `web/package.json`, and this line together.

Unreleased for **1.11.0**: an external app can name its own web root (`web.root`, `web.dist`, `web.build`, `web.identityView`, `web.tokens`), or several built surfaces with `web.apps` (Vant's dashboard/home/relay); `check` grades each app's lock pair and output dist, and `build` runs each app in its own root. Provider hooks and islands are namespaced by layer (`coreforge:islands`, `prestruct:islands`, `appstruct:booking`), `coreforge app health` reports env presence and probes declared endpoints, and `coreforge app recipe` resolves the railyard recipe without writing; `examples/app-shapes/` carries the Gistory root and Vant nested trees. The fragments are in `changelog.d/`; the contract is [DEPLOY.md's external-app section](./DEPLOY.md#an-app-whose-web-half-is-the-product-webmode-external).

## What is in the box

| piece            | what it carries                                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `bin/`           | the CLI: `coreforge create` / `sync` / `build` / `check` / `doctor` / `update` / `publish declare` (PRD 6) plus the release verbs (`verify-release`, `release cut`, `release-notes`, `lint-packs`) and the prose tool. `doctor` is the truth battery - generated green is never shipped. |
| `web/`           | the landing shell: prestruct-prerendered React/Vite app, light/dark theme switch (no-flash bootstrap, icon-as-action), tokens-only palette (dark + light), nav/sidebar/footer from one vocabulary file, island engine, placeholder pages + a highlighted terminal block. `create --preset coreforge-preset-static` stamps the same shell with no client runtime: prerendered HTML, no bundle, no SPA transitions |
| `docs/`          | the Jekyll rig: fixed header (search > GitHub icon > theme switch > menu), slide-out sidebar, pagefind modal search (Cmd+K), Rouge token colors shared with the landing, freestruct SEO layer, and the pages that document the shell (why/what/how, CLI, theme, connectors, release lanes, packages, release posts) |
| `lib/`           | the TOOL, versioned once and imported by adopters: `gates/` (frontmatter, links (doubled-baseurl trap), style/voice, fiction signatures, the single-arg Liquid filter trap, theme parity, brand census, birth-gate, and the newer theme/shipped/receipt legs), the `sync` fan-out, the `template` builder, the packstruct wrapper, and the release ladder (`release-notes`, `verify-release`); the tier table lives in `bin/coreforge.mjs`, and MANIFEST.md carries provenance receipts |
| `scripts/`       | the family-canon tools that travel by COPY: `ship-from-download.cjs`, the phone publish lane (product-agnostic, so every sibling vendors it verbatim at `scripts/`), and `task_ids.py`, the family task-key allocator/checker |
| `templates/site/` | the copy source `coreforge create` stamps - GENERATED from the dogfood by `lib/template.mjs` (`npm run template`), tokenized (`__NAME__`, `__SITE_URL__`, ...) the way monoforge tokenizes its blocks. Carries the site half (`web/` + `docs/` + `site.config.js`), the `.gitignore`, the `packs/` slot, and the standalone CI plumbing (the thin docs caller + the staging fast-forward); the two tool-coupled workflows (the publish ladder + the dogfood test battery) are excluded until `create` stamps an adopter's own |
| `templates/adopter/` | the `coreforge create` adopter half: the CI lanes (`test.yml`, plus `publish.yml` only for a stamp that declares a publisher), the package manifest, and the repo scaffolding (README, CHANGELOG, DEPLOY, LICENSE, AGENTS, labs), wired to the installed `coreforge` package rather than the dogfood's `lib/` |
| `changelog.d/`   | one file per changelog entry - a `### <type>` heading and a bullet - so two branches never edit the same lines of `CHANGELOG.md`. `coreforge release cut X.Y.Z` dates the section and folds the fragments in, in canonical type order, then consumes them; `check-changelog` refuses a `###` written into `[Unreleased]` and names a fragment that is not a type plus a bullet. A tree without the directory keeps the old append rule |
| `.github/workflows/` | `docs-deploy.yml` (thin caller of THE one docs lane, `dhaupin/freestruct`'s `docs-lane.yml`), `publish.yml` (npm Trusted Publishing OIDC template), `test.yml` (the shell's own battery), `staging-ff-sync.yml` (fast-forward staging to main after a promotion) |
| `MANIFEST.md`    | the receipts: every receipted file -> its source repo+SHA, engine pins, and the one review rule for bumping them. Not a complete index   |

An app that already has a web half does not need the landing rig: `web: { mode: 'external' }` keeps coreforge on the identity, docs and release lanes, names the app's `root`, `dist` and `build` (or several roots in `web.apps`), and leaves its entry, layout and routes to the site. DEPLOY.md carries the full contract, including the root-level shape and the output audits.

## The map (with the sibling docs)

- [AGENTS.md](./AGENTS.md) - agent cheat sheet: layout, house rules, the version protocol, and the commands to run before any push
- [DEPLOY.md](./DEPLOY.md) - deploy/release runbook: landing host, docs Pages + pagefind, the OIDC release ritual, retry rules
- [CHANGELOG.md](./CHANGELOG.md) - npm-format version history; every version bump lands here in the same commit
- [MANIFEST.md](./MANIFEST.md) - the receipt table (which file came from where, which pins guard which engine)
- [labs/TASKS.md](./labs/TASKS.md) - the rolling work log (newest last)
- [packs/README.md](./packs/README.md) - the `/packs` contract + the struct-family links (SPEC v1, the linter, the two profile hosts)
- **The workshop** -> [Creadev.org](https://creadev.org) (coreforge is made by Rook @ Creadev.org - the same workshop as the struct family above)

## The rules the family already runs on

1. **Tokens own the palette and the rhythm.** Every color rides semantic variables (`--paper/--surface/--raised/--ink/--ink-soft/--accent/--moss/--err/...`) and every space, radius, type size, leading, stacking level, and duration rides the pack's scale (`--space-*`, `--radius-*`, `--text-*`, `--leading-*`, `--font-*`, `--z-*`, `--dur-*`); the light theme is a second block of the SAME token set; no layout class ever hardcodes a hex or a rhythm value. `theme:check` proves the pack covers the scale the layout reads, `check-tokens` proves the layout has none of its own, and `check-contrast` proves WCAG AA in every scheme and half. Brand = edit `site.config.js` (identity, nav, routes) + the token block; `web/ssr.config.js` is a generated adapter, never the brand file.
2. **Theme = one `<html data-theme>` attribute.** No-flash bootstrap inline script, both switch icons always render (CSS picks), so the prerendered bytes and the hydrated DOM are identical. Icon is the ACTION (sun shows in dark mode - clicking goes light), the shared family convention.
3. **Gates fail at cause.** The docs lint chain (`check-docs-*` + the Jekyll filter trap) names file:line. A lint pass is added the day a bug is caught twice; it becomes a gate, not a memory.
4. **Pins, never floats.** freestruct, prestruct, the pagefind scrape, poststruct, packstruct and every GitHub Action are pinned - engines and actions in the workflow files, the tools the battery runs as exact devDependencies. Bumping a pin is a deliberate, reviewed step - MANIFEST.md says which receipt to carry.
5. **Adopt explicitly.** Stamp a new site with `coreforge create`, or adopt an existing tree with `coreforge update --adopt`; then diff the shell against your target (intent: a diff that shows ONLY your brand data), replace every YOUR... value, remove sample pages, and wire your content. The tool is installed and versioned once; the site is never a fork of it.

## Verify before shipping (the same gates the family runs)

```bash
npm ci                                   # hermetic - two runtime deps (js-yaml for the birth-gate parser, site-identity for the identity contract); packstruct + poststruct are the devDeps the battery runs
npm test                                 # the node:test spine: the gates' refusals, the create/update/doctor round trip, the release ladder
npm run check                            # every gate check runs - syntax, docs lane, theme, shipped tree, the receipts - plus sync:check, template:check and the pack lint
npm run lint:docs                        # frontmatter, links, style, fiction signatures, liquid trap, theme parity
npm run template                         # rebuild templates/site/ after a shell change (never hand-edit it)
npm run lint:packs                       # packstruct over packs/ on its own (already in `check`; exit 2 names the fix when the devDep is missing)
npm install --prefix web && npm run build --prefix web   # "N/N pages rendered" is healthy - every route prerendered
```

Docs deploy lives in CI (Jekyll is too much runtime to demand locally); the workflow self-verifies: gates -> jekyll -> freestruct --strict -> pagefind -> Pages. The `prepublishOnly` gate runs `npm test && npm run check && npm run lint:docs && npm run lint:pins && npm run check:pack` on every `npm publish`, so a red battery or a tarball carrying site files cannot mint a release on any machine.

## Provenance

Extracted from **dhaupin/crashtest @ 905aa91** (2026-10-24), the deployed state the theme-port round verified: suite green, web prerender 6/6 pages, docs deploy live. See `MANIFEST.md` for the per-file receipt table.
