# coreforge - the shell the struct family ships sites from

One repo, every site: one brand file, zero drift. This is the **rig** half of a site: the landing rig, the docs rig, and the CI/release plumbing that the struct family (dhaupin/crashtest, dhaupin/packstruct, ...) keeps rebuilding and re-porting. Every elapsed bug got paid for once, here; new adopters inherit it.

- **Website:** [coreforge.creadev.org](https://coreforge.creadev.org)
- **Docs:** [docs.creadev.org/coreforge](https://docs.creadev.org/coreforge)
- **npm:** [coreforge](https://www.npmjs.com/package/coreforge)
- **Built by:** [Creadev.org](https://creadev.org)

Status: **1.11.0, the app-shape release.** The shell no longer assumes every site keeps its web source under `web/`. An external app can name its own `web.root`, `dist`, `build`, `identityView` and `tokens`; a tree with several built surfaces uses `web.apps`, and `sync`, `build` and `check` fan out to each declared root and dist. The provider seam is data: `coreforge app list | plan | add | remove | validate | health | recipe` reads a `coreforge.provider@1` descriptor, writes a narrow config entry and the committed `coreforge.providers.lock.json`, registers namespaced lazy islands in a shell site, and never imports the provider runtime. `check-integrations` compares the full lock receipt, including the import path, and `check-islands` keeps the registry and the page placeholders together. `coreforge blocks --profile <name>` renders one named shell block for monoforge and railyard, with the same identity fill and publish renderer `create` uses. The hardening pass made `sync` plan every target before writing, made `build` refuse a stale identity view or theme projection, named malformed config and dist shapes at the gate boundary, escaped docs search and shared Markdown links, refused release-config values that would become shell syntax, and re-vendored the backstruct grammar with a test that requires a field rule for every `kind` the ledger declares. An existing shell tree that sets none of the new fields runs the same lifecycle as before. The version in `package.json` and `web/package.json` is held equal to this Status line by the version-truth census leg (`npm test`), so a release moves all three surfaces together.

## What is in the box

| piece            | what it carries                                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `bin/`           | the CLI: eight site verbs (`create` / `sync` / `build` / `check` / `doctor` / `update` / `publish declare` / `app`), the factory seam (`blocks`), four release verbs (`verify-release`, `release cut`, `release-notes`, `lint-packs`) and the prose tool. `doctor` is the truth battery - generated green is never shipped. |
| `web/`           | the landing shell: prestruct-prerendered React/Vite app, light/dark theme switch (no-flash bootstrap, icon-as-action), tokens-only palette (dark + light), nav/sidebar/footer from one vocabulary file, island engine, placeholder pages + a highlighted terminal block. An external app can keep its own root (or several `web.apps` roots), identity view and token sheet; the shell writes the configured views, not the app's layout. `create --preset coreforge-preset-static` stamps the same shell with no client runtime: prerendered HTML, no bundle, no SPA transitions |
| `docs/`          | the Jekyll rig: fixed header (search > website icon > GitHub icon > theme switch > menu), slide-out sidebar, pagefind modal search (Cmd+K), Rouge token colors shared with the landing, freestruct SEO layer, and the pages that document the shell (why/what/how, CLI, app integrations, theme, connectors, release lanes, packages, release posts) |
| `lib/`           | the TOOL, versioned once and imported by adopters: `gates/` (frontmatter, links (doubled-baseurl trap), style/voice, fiction signatures, the single-arg Liquid filter trap, theme parity, brand census, birth-gate, provider lock/island checks, and the theme/shipped/receipt legs), the `providers/` and `islands.mjs` seam, the `sync` fan-out, the `blocks` renderer, the `template` builder, the packstruct wrapper, and the release ladder (`release-notes`, `verify-release`); the tier table lives in `bin/coreforge.mjs`, and MANIFEST.md carries provenance receipts |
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
