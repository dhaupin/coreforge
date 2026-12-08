# PRD: coreforge shell contracts (the content-agnostic pass)

**Status:** shipped in 1.2.0 (2026-12-05) - kept as the design record · Owner: dhaupin · **Role:** forge - the site rig.
**Depends on:** coreforge 1.1.7 (the six site-owned hooks) and 1.1.8 (the update docs tree + the SEO route list).
**Extends:** [prd-flowforge.md](./prd-flowforge.md) (the rig/site split). This PRD adds the contracts that let any site shape use the shell without a fork.
**Core law:** the shell is a host. A site type is a **profile** plus a **theme**, never a shell fork. A capability that cannot be expressed as config, a slot, a hook file, or a data module is a **contract gap**; fix it in coreforge, never in a per-site copy.

---

## 1. Why now (the evidence)

The civic-bestiary adoption is the first content site on the shell, and it exposed the gaps the marketing sites never hit:

- It had **forked** `Nav`, `Footer`, `theme.js`, `styles.css`, `index.html`, `AppLayout`, and `ssr.config.js`. The 1.1.7 hooks (`routes.jsx`, `nav.js`, `shell.jsx`, `seo.js`, `pages.css`, `head.html`) let us delete the fork and keep the shell.
- `AppLayout` still imports `Home`/`Terms`/`Privacy`/`NotFound` directly: a marketing assumption inside the shell.
- `site.config.routes` (sitemap/SSR) and `routes.jsx` (client) are two lists with no check that they agree.
- The site's engine (Python `build.py`/`build_site.py`) runs outside the coreforge lifecycle; there is no `prebuild`/`check`/`verify` contract.
- The theme is fixed at four schemes; civic-bestiary wanted one palette. The palette lived in the shell's `styles.css`.
- `update` wrote shell files raw (the `__THEME_KEY__`/`__SCHEME_KEY__`/`__NAME__` tokens survived) and crashed on a missing `docs/` tree (fixed in 1.1.8; the token fill is still open).
- The fiction-signature gate scans the adopter's content; a satirical site trips it. The gate belongs on the shell's structural surfaces (the 1.1.4 precedent).
- Every path is root-absolute (`/icon.svg`, `/latest.xml`, `/og/...`); there is no mount/base-path contract.

The three sites that follow make the same point from different angles:

| site | shape | what it needs |
| --- | --- | --- |
| creadev.org | marketing + projects catalog + docs | its theme, a catalog data source, docs optional |
| synmergia.creadev.org | runtime loader / relation browser | its theme, a runtime data adapter, app-like routes, possibly a subpath/embed |
| vant.creadev.org | agent OS / docs + dashboard | its theme, docs-heavy, a runtime brain, alt install path, possibly a layout frame |

## 2. The problem

coreforge currently works well for one shape: a small marketing site with a docs lane. Every other shape either forks the shell or is refused. That does not scale to the family, and it does not scale to outside users.

## 3. Goals / non-goals

**Goals**
- One shell that hosts any site shape through contracts, not branches.
- A theme layer a site can own, swap, and share without touching the shell.
- Alt install paths (a subpath, an embedded mount) and a path-agnostic shell.
- A build lifecycle that runs the site's own engine.
- Performance and stability as gates, not intentions.
- The same `create`/`update`/`doctor` for family and outside users.

**Non-goals**
- A `site.kind` enum or per-type shell branches.
- A separate shell/template tree per site type.
- Replacing the site's engine (Python, a runtime loader, an MCP brain) with a coreforge one.
- A framework rewrite of the React/Vite web shell in this pass.
- Multi-mount (one shell at several paths) in the first cut; see section 12.

## 4. The model: a host with contracts

The shell owns four things; the site owns the rest through a small, stable set of contracts.

| contract | coreforge owns | the site owns |
| --- | --- | --- |
| **Identity** | the `site.config.js` shape, validation, sync | the values |
| **Theme** | the token system, the scheme mechanism, the switches, the no-flash bootstrap | the theme pack: tokens, schemes, fonts, icons, OG, docs palette |
| **Layout** | nav/footer/drawer, theme axis, slots | nav items + drawer sections, the optional layout kit |
| **Content** | the route table contract, the build lifecycle, the docs surface | pages, data, SEO, docs content |

Add two cross-cutting contracts: **mount** (alt install paths) and **build** (the site's engine).

## 5. The tiers (the answer for every site, family or not)

Extension is additive and opt-in. A site uses only the tiers it needs; the shell stays one set.

| tier | what it is | who owns it | example |
| --- | --- | --- | --- |
| **T0 config** | `site.config.js` identity, nav, routes, theme switch, docs, apps | site | every site |
| **T1 theme pack** | tokens, schemes, fonts, icons, OG, docs palette | site (shareable) | civic-bestiary `bestiary` |
| **T2 hooks** | `routes.jsx`, `nav.js`, `shell.jsx`, `seo.js`, `pages.css`, `head.html` | site | civic-bestiary |
| **T3 layout kit** | optional frame: nav/footer/drawer variants, a `layout.jsx` | site (shareable) | vant dashboard |
| **T4 profile** | a bundle of T0-T3 + build lifecycle + docs choices | site (shareable) | `content`, `catalog`, `docs`, `app` |
| **docs-only / headless** | the docs lane alone, or `site.config` + SEO without the React shell | site | non-React users |

The rule: **T1 is visual-only; T3 is the frame.** Coupling them makes a theme swap change the structure, which is the mess. A site that wants both uses a layout kit that references a theme pack; a site that wants only colors uses the pack.

## 6. Contract: theme pack (T1)

- `site.config.theme.pack` names a pack (default: the shell's built-in set).
- A pack is a directory (packstruct pack) with `theme.json` plus CSS:
  - `tokens`: the semantic token values (paper/surface/raised/ink/ink-soft/accent/accent-deep/accent-contrast/moss/err/line/rule/code-bg/nav-bg) for each half.
  - `schemes`: the named presets (one or many) and each scheme's token overrides.
  - `fonts`: the families + the self-hosted files + the preload list.
  - `icons`: the mark set (favicon, apple-touch, 192/512, og).
  - `og`: the default card + the per-kind card rules.
  - `docs`: the docs palette (so landing and docs cannot disagree).
- The shell's `styles.css` becomes the **contract**: semantic tokens only, no palette. The pack fills the tokens and defines the schemes.
- `SchemeSwitch` renders the pack's schemes; `theme.defaultScheme` picks the default; the docs `_config.yml` reads the same pack.
- `pages.css` is the page layer (composition rules), not the palette.
- Ownership: the pack is **site-owned**; `update` never touches it. A theme swap is a config change. A pack is shareable through packstruct.
- Gates: `theme:check` proves token coverage, scheme completeness, and contrast; the theme-parity gate is **per-pack** (the pack's schemes), not the shell's fixed four.
- The civic-bestiary `bestiary` scheme becomes the first pack; creadev/synmergia/vant each get one.

## 7. Contract: layout slots + layout kit (T3)

- The shell's default layout is `Nav` + `main` + `Footer` + the drawer, with `ShellBefore`/`ShellAfter`.
- Add `web/src/pages/layout.jsx` (site-owned) exporting optional slots: `{ Nav, Main, Aside, Footer }`, or a `Layout` component the shell wraps. The default is the shell's.
- A **layout kit** is an optional pack that bundles a slot implementation + its CSS and references a theme pack. It is the frame layer, separate from the theme.
- Covers: a docs sidebar, an app chrome/dashboard, a catalog grid, a marketing centered column. No site forks `AppLayout`.
- Gate: the layout kit must render the shell's nav/theme axis or declare why it replaces them; the doctor checks the slots are valid React components.

## 8. Contract: pages out + one route table

- The shell renders the site's `routes.jsx` + a default `NotFound`. `Home`/`Terms`/`Privacy` become profile pages, not shell imports.
- One routing truth: `site.config.routes` (sitemap/meta/SSR) + `routes.jsx` (client elements). A `route:check` proves every client path has a config entry and every config path has a client entry (the content routes may be generated from data; the check reads the generated list).
- The prestruct `ssr.config.js` reads the same list (the 1.1.8 `seo.routes` override).
- Gate: `route:check` in `doctor`; a mismatch fails.

## 9. Contract: build lifecycle (the data adapter)

- `site.config.build = { prebuild: [...], check: [...], verify: [...] }`.
- `coreforge build` runs `prebuild` (the site's engine) before the web build; `coreforge check` runs the site's `check`; `coreforge doctor`/CI run the site's `verify`.
- This is how Python (civic-bestiary), a runtime loader (synmergia), or an MCP brain (vant) enter without coreforge knowing what they are.
- Gate: the lifecycle commands are declared and run; a missing command fails the doctor; a site without an engine declares none.

## 10. Contract: docs surface

- `site.config.docs` is on/off: `{ title, url, host, baseurl }` plus `docsOnly`.
- The docs theme reads the theme pack; the docs nav reads `docs/_data/nav.yml`; the docs apps reads `site.config.apps`; the docs deploy is the existing lane.
- A site can be web-only, docs-only, or both. The landing/docs crosslink is generated from the same config.
- Gate: `docs:check` (frontmatter, links, baseurl, theme parity per pack).

## 11. Contract: alt install paths (mount)

- `site.config.mount = { path: '/', mode: 'root' | 'subpath' | 'embed' }`.
- `root`: today's behavior.
- `subpath`: the shell is served at `/vant/`; every internal URL, asset, canonical, OG, sitemap, manifest, router basename, and docs baseurl carries the prefix.
- `embed`: the shell is mounted inside a host app; the router takes a basename and the shell exports a mountable entry.
- The shell must be **path-agnostic**: no root-absolute `/icon.svg`, `/latest.xml`, `/og/...`, `/apps-menu`; use `import.meta.env.BASE_URL` or the mount config.
- Surfaces to sweep: `index.html`, `head.html`, the `Nav` mark, the icons/manifest, the prestruct `basePath`, the freestruct `basePath`, the docs `baseurl`, the sitemap/robots/canonical/OG, the `_headers`/`_redirects`, the service worker, the Atom feed, the OG script, the functions/health.
- Gate: `mount:check` greps the source and the built HTML for a root-absolute path that escaped the mount.

## 12. Multi-mount (monoforge / railyard; later)

monoforge and railyard may need the same shell at several paths. That is a **`mounts` array** (`[{ path, mode }]`) and a per-mount build output. It is explicitly **later**: the first cut ships one alt path (`subpath`/`embed`); multi-mount lands after the single-mount contract is proven, so the shell does not grow a premature multi-root complexity.

## 12a. Sibling parity (pre-R0)

The 1.2.0 contracts cross four sibling repos. They are the other half of the contract, and they should land before R0 pins the shapes.

- **prestruct 1.6.0 already supports the alt install path, via a path in `siteUrl`.** `baseUrlOf()` keeps the path (dropping only query/fragment/trailing slash) and feeds `injectMeta` (the canonical), `generateSitemap`, the 404 home link, and `llms`. So no prestruct code change or re-cut is needed: the coreforge `mount` maps to `siteUrl = site.url + mount.path` and the `vite base` = `mount.path`. The docs lane uses freestruct's `basePath`; the web lane uses the `siteUrl` path. Document both in the mount contract and prove the mapping with a fixture.
- **freestruct 1.5.0 is ready** (`basePath` across every generated URL, `--strict` audit). The parity is the coreforge side: `docs.baseurl` -> the `freestruct.config.yml` (the `sync`), the docs theme from the pack, the docs apps from the family pack, and the `poststruct` audit with the same basePath.
- **monoforge already has a profile model.** `monoforge` + `monoforge-headless`, chained; `src/templates.mjs --list/--resolve`; the README says "Profiles CHAIN (the coreforge shape)". The coreforge T4 must reuse it, not invent a second one: `create --profile` reads the same `profile.json`/chain; `monoforge new` stamps a coreforge site with a profile; the `packs` carry the profiles/themes.
- **railyard's family pack is the roster source.** `family.json` already declares the `apps.json` manifest and the `AppsMenu`/docs/registry/readme surfaces. The coreforge `site.config.apps` is a hand-copy (20 entries) of a 29-member roster; civic-bestiary is in the family but not the launcher. Needed: generate the `apps` block from the family pack's `apps.json`; one roster, one launcher. The railyard `stamp`/`create`/`ferry` should take a profile/theme, and the `mounts`/`family` verbs should see the coreforge version.
- **the `apps` roster** (one source): family pack `apps.json` -> coreforge `site.config.apps` -> the `AppsMenu` + the docs apps. The launcher is the suite subset; the roster is the full family. The `check-family` proves the launcher matches the roster.
- **the theme/layout baselines**: `eyestruct` baselines belong to a theme/layout pack, not the shell; a theme swap changes the look, so the baselines move with the pack. The `labs/.eyes` + `eyes.yml` + `eyestruct gate`.
- **the mount/audit**: `poststruct` audits with the same basePath; the `verify` + `crashtest` prove the shell.
- **the pins/MANIFEST**: prestruct, freestruct, poststruct, eyestruct, packstruct, the Actions; a `MANIFEST.md` row per bump.

## 13. Performance (gates)

- Route-level lazy imports in `routes.jsx` (the shell already code-splits the vendor chunk).
- The islands stay the interaction model; no full hydration of a content page.
- Fonts: self-hosted, preloaded, `font-display` policy per pack.
- CSS: the shell base + the pack + the page layer, split so a page ships only what it uses.
- Prerender: the prestruct pass stays the default; the docs freestruct pass stays.
- Budget: a bundle/asset budget the build refuses to exceed; `eyestruct`/Lighthouse in the CI; the docs pagefind budget.
- Gate: `perf:check` (the budget) in `build`/CI.

## 14. Stability (gates)

- Contract tests: theme pack (tokens/schemes/contrast), mount (path-agnostic), route table, slots, build lifecycle, docs.
- `doctor` runs them; `update` keeps the shell and the site-owned tiers separate; the no-fork rule is enforced by the ownership contract.
- The `update` fills the shell tokens (`__THEME_KEY__`, `__SCHEME_KEY__`, `__DEFAULT_MODE__`, `__DEFAULT_SCHEME__`, `__NAME__`, `__SITE_URL__`, the docs `__DOCS_BASEURL__`) from the site's config (the 1.2.0 fix).
- The version protocol stays: the shell version in `package.json` + `web/package.json`; the packs version themselves.

## 15. Profiles (T4)

- `templates/profiles/<name>/` holds a bundle: a `site.config` fragment, the tier files, a `profile.json`, a README.
- Shipped profiles: `marketing`, `content`, `catalog`, `docs`, `app` (the last two are thin; the shell is the same).
- `coreforge create --profile <name>` overlays the profile on the shell.
- `update` never touches the profile files (they are site-owned); a `profile upgrade` is explicit.
- The civic-bestiary becomes the `content` proof; creadev the `catalog`; synmergia the `app`; vant the `docs`/`app`.

## 16. Outside users

The same tiers serve users outside the family:

- **T0/T1** alone: a themed site from config + a pack, no hooks.
- **T2**: a content site with its own pages/data/SEO.
- **T3**: a custom frame.
- **docs-only / headless**: non-React users can use the docs lane alone, or the `site.config` + prestruct/freestruct for SEO without the React shell.
- Packs and profiles are shareable (packstruct), so a community theme/profile is a data artifact, not a shell fork.
- The shell's `create`/`update`/`doctor` are the same; the README/docs explain the tiers.

## 17. Migration / adoption order

1. The shell contracts land (this PRD) and the nine adopters move to the release.
2. civic-bestiary re-adopts (the content profile proof).
3. creadev (catalog), synmergia (app), vant (docs/app) one at a time; each is a profile + a pack; each must not fork the shell.
4. monoforge/railyard multi-mount later.

## 18. Milestones (the rounds)

- **R0** contract doc + failing tests (theme pack, mount, pages-out, build lifecycle, route table, docs).
- **R1** theme pack (base tokens, schemes, fonts, docs theme, gates).
- **R2** pages-out + route table + build lifecycle.
- **R3** docs surface (on/off, pack, baseurl).
- **R4** alt install paths (mount contract, path-agnostic sweep, `mount:check`).
- **R5** layout slots + layout kit.
- **R6** performance budget.
- **R7** profiles + outside-user docs.
- **R8** release 1.2.0 + the nine adopters + civic-bestiary/creadev/synmergia/vant.
- **Later** multi-mount (monoforge/railyard).

## 19. Acceptance criteria

- No shell file branches on site type; the ownership contract proves the shell/site split.
- A site can swap a theme pack without touching a shell file; `theme:check` passes.
- A site served at a subpath has no root-absolute leak; `mount:check` passes.
- The route table agrees with the config; `route:check` passes.
- The site's engine runs in the lifecycle; `build`/`check`/`doctor` call it.
- The docs surface is on/off and themed by the pack.
- The performance budget is enforced.
- The nine adopters and civic-bestiary pass the battery; creadev/synmergia/vant adopt without a fork.

## 19a. Cut readiness (the complete-cut checklist)

A cut is complete when all of these are true, not just the shell files.

- [ ] Version surfaces: `package.json`, `web/package.json`, both locks, the README status, `CHANGELOG`, `.coreforge/stamp.json`, the `MANIFEST.md` row.
- [ ] Template: `npm run template` clean; `templates/site` + `templates/adopter` current; the `template:check`.
- [ ] Ownership: the six hooks, the theme pack, the layout kit, the profile files are site-owned; `update` never touches them; `update --check`/`--dry-run`.
- [ ] `create`/`update`/`sync`/`doctor`: the token fill (`__THEME_KEY__`, `__SCHEME_KEY__`, `__DEFAULT_MODE__`, `__DEFAULT_SCHEME__`, `__NAME__`, `__SITE_URL__`, the docs `__DOCS_BASEURL__`), the missing docs tree, the route table, the mount, the build lifecycle.
- [ ] Battery: the 170+ tests, the new contract tests, the `crashtest`, the `poststruct`, the `eyestruct`.
- [ ] Gates: the brand census, the theme parity per pack, the fiction (scoped), the language, the pins, the birth-gate, `check-npm-tracking`, `check-railyard`.
- [ ] Docs: the coreforge docs, the announcement, the index, `AGENTS.md`, the README, the `CHANGELOG`, the `labs` (this PRD + the TASKS).
- [ ] Sibling parity: prestruct `basePath`, freestruct (the docs), monoforge (the profiles), railyard (the family/apps), the `apps` source, the eyestruct/poststruct.
- [ ] The family: the nine adopters, civic-bestiary, the family pack (member/compliance/pack version), the npm ledger, the `check-family`.
- [ ] The new sites: civic-bestiary, creadev, synmergia, vant (profiles/themes/mounts).
- [ ] Outside users: the docs-only/headless path documented; `create`/`update`; the packs/profiles shareable.
- [ ] Performance: the budget, the lazy routes, the fonts, the docs.
- [ ] Security: the Action pins, the OIDC, `check-action-pins`.
- [ ] Release: the tag, the publish, the GH release, the served tarball, `verify-release`, the docs deploy.
- [ ] Rollback: `update --check`/`--dry-run`, `.coreforge/updates`, the `stamp`, `release-notes`, `DEPLOY`.

### The 10-minutes-after-cut red flags

These are the ones that would force an immediate re-cut if skipped: the prestruct `basePath` (a mount would need a prestruct release), the `apps` hand-copy (a launcher mismatch), the monoforge profile model (a second profile system), the family pack/roster drift, the docs `baseurl`/`poststruct` audit, the `eyestruct` baselines, the civic-bestiary `og-type` 204, the fiction gate, the `update` token fill, and the nine adopters.

## 20. Open questions

- Does a layout kit reference a theme pack, or can it be standalone? (Recommendation: reference, so the look stays one source.)
- Does the mount contract need `embed` in the first cut, or is `subpath` enough for vant/synmergia? (Recommendation: both, because vant may embed.)
- Is the docs-only/headless path a first-class profile or a documented subset? (Recommendation: documented subset in the first cut.)
- The performance budget numbers (the initial caps) need a baseline from civic-bestiary + coreforge's own build.
- Multi-mount shape (the `mounts` array) is deferred; the single mount must not paint us into a corner.

## 21. Receipts

- coreforge 1.1.7 (the six hooks) and 1.1.8 (the update docs tree + the SEO route list), released and verified.
- civic-bestiary: the fork deleted, the hooks in place, the four schemes with `bestiary` default, the family suite launcher, the docs site written, the build/check/verify green (the fiction gate open).
- railyard: civic-bestiary member/compliance (29 members, pack 1.0.4), coreforge 1.1.8 ledger.
- The 1.1.7/1.1.8 tests: 169/170 passing; the content-shell and update tests prove the hooks and the docs tree.

## 22. Risks

- **Over-abstraction**: too many tiers/slots can be as bad as a fork. Mitigation: the tiers are opt-in; the shell default must stay a working site with T0 only.
- **Theme/layout coupling**: a pack that carries the frame becomes a fork. Mitigation: T1 visual-only, T3 separate.
- **Mount complexity**: every surface must be swept or the subpath breaks. Mitigation: `mount:check` + a path-agnostic test fixture.
- **Outside users' frameworks**: the React/Vite web is not universal. Mitigation: docs-only/headless, and the packs are CSS/data.
- **Migration drag**: nine adopters + three new sites. Mitigation: the profile + the update; one site at a time; the no-fork gate.

## 23. The forgotten pass (round 0b)

The contracts above are the concepts. These are the operational gaps a complete cut also needs, found on the last pass:

- **`site.config` schema version + migration.** The config grows (`mount`, `build`, `theme.pack`, `layout`, `docs` on/off, `profile`). Add a `schemaVersion`; `identity.mjs`/`sync`/`doctor` validate it; `update` migrates the keys and reports the new ones.
- **Pack/profile resolution.** `theme.pack`, `layout.kit`, `profile` need a resolution rule (a local path, a `packs/public/*` pack, or an npm package), a version, a pin, and a rollback. `create --theme/--profile/--layout`; `update` keeps the site's choices.
- **`create`/`update`/`sync`/`doctor` new keys.** `--profile`, `--theme`, `--mount`, `--docs`, `--layout`; `siteFromConfig`/`siteFromAnswers`; the identity; the sync; the doctor. The `--check`/`--dry-run`/`--adopt` stay.
- **Docs off / docsOnly / headless.** A site can be web-only, docs-only, or both; the `Nav`/`Footer` docs link, the `create`/`update`, the `sync`, the deploy, and the apps all honor it. The headless path (the `site.config` + prestruct/freestruct, no React shell) is documented for non-React users.
- **The `apps` generation.** The family pack's `apps.json` is the one source; the coreforge `site.config.apps` is generated, not hand-copied; outside users get an empty launcher (the `AppsMenu` hidden).
- **Existing-site migration.** The nine adopters + civic-bestiary need the new keys, the theme pack, the mount, the docs, the build, and the profile; the `update` must not clobber the site's choices.
- **Tests/fixtures.** The contract tests need fixtures for the theme pack, the layout kit, the mount (root/subpath/embed), the profile, the docs on/off, and the headless path; plus the `create`/`update`/`sync`/`doctor` cases and the `crashtest`.
- **The docs.** The 1.2.0 announcement, the index row, the README, `AGENTS.md`, `CHANGELOG.md`, `MANIFEST.md`, the PRD status, the TASKS.
- **The outside users.** The docs-only/headless path, the pack/profile sharing, the `create`/`update`/`doctor`, and the community artifacts.
- **The gates.** `eyestruct` baselines per theme/layout, `poststruct` with the mount, `crashtest` on the shell, the pins, the `check-npm-tracking`, the `check-railyard`.
- **The rollback.** `update --check`/`--dry-run`, `.coreforge/updates`, the `stamp`, `release-notes`, `DEPLOY`, `verify-release`.
- **The open red flags.** prestruct `basePath`, the `apps` hand-copy, the monoforge profile, the family roster, the docs `baseurl`/poststruct, the eyestruct baselines, the civic-bestiary `og-type` 204, the fiction gate, the `update` token fill, the nine adopters.

