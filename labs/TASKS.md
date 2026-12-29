## 2026-12-24 - the 1.10.5 family pin pass (T365-CORE-RC69F)

Four engines were a minor behind their published releases; the cut moves them and records what each one changes for a site:

- **The pins**: prestruct `1.7.0` -> `1.8.0` (`web/package.json`), poststruct `1.6.1` -> `1.7.0` and packstruct `1.1.5` -> `1.2.0` (root devDependencies and the stamped adopter manifest), freestruct `1.6.0` -> `1.7.0` in `docs-deploy.yml` with the reusable workflow riding `55c6f39` (the `v1.7.0` commit) and the version input beside it.
- **The `MANIFEST.md` prestruct row was wrong**, not just stale: it claimed `^1.3.0`, a family floor from the round that introduced the row, while the tree had been resolving `1.7.0` since that bump. It names the pin the tree installs now. That is the one row in the table that had drifted from the tree without a gate noticing, because a range reads as "a floor, not a pin" to `check-manifest-pins`.
- **The one adopter-visible change**: freestruct 1.7.0 validates the identity through `site-identity` at load. A `url`/`docs.host` carrying credentials, a query, a fragment or a path - and an optional field declared as an empty string - is a fatal docs-lane error instead of a silent join into every canonical. The shell's `identity.mjs` already refused those shapes, so the two halves now say it in the same words.
- **The two that change nothing here**: poststruct 1.7.0's `audit` and packstruct 1.2.0's `lint` take every root a tree has rather than the first. coreforge calls both single-root (one built tree, one packs root), so the shell's output is unchanged; `lint:packs`' JSON now carries `roots: [...]` with the aggregate fields keeping their 1.1 meaning.
- **Three literals moved with the pins**: `tests/template.test.cjs` (adopter + dogfood poststruct, adopter packstruct) and `tests/lock-sync.test.cjs` (its fixture moves a stale prestruct pin to the shell's `1.8.0`).
- **The cut needed more than a version bump**: the discussion gate refuses a release with no post (`docs/discussions/announcing-v1.10.5.md` + its index row, where 1.10.4's row also stopped saying "staged"), and the frontmatter gate refuses a `version:` that names the previous release on `connectors.md`, `release-lanes.md`, `theme.md`.
- **Receipts**: `npm test` 935 pass / 0 fail (version-truth census included), `coreforge check` 40 gates 0 fail, `coreforge check --all` 44 PASS / 0 FAIL (the tier-3 battery's first whole run since 1.10.4), `doctor` 51 gates 1 skipped 0 fail, `template:check` PASS, `lint:packs` PASS, `lint:pins` PASS, web build 7/7 `BUILD=0`, stamp receipt adopted at 1.10.5.

## 2026-12-06 - the 1.3.0 cut prep (theme layer)

The theme lane closed R1-R10 and the cut is packed to ship once:

- **R6 closed**: `check-tooltip` holds the WCAG 1.4.13 contract (described, dismissible, persistent, CSS-hidden) and refuses a native `title=` on a control. Its first version passed a fixture with no Escape handler because the docblock still said the word; the gate strips comments now.
- **The tooltip ships four placements.** `placement="left"` silently rendered above the trigger because only top/bottom existed in CSS. `check-tooltip` now refuses a placement the prop accepts but the stylesheet does not ship.
- **R5's park retired**: the Kit page is the surface the park was waiting for, so `Media.jsx`, the `.media`/`.fig` CSS, and `check-media` count as landed.
- **The ownership list named seven files the shell had stopped shipping** (fonts.css, consent.js, lexicon.js, and four components). Dropped, not stubbed; `head.html` says to add those extras yourself; `check-ownership` refuses a dead entry.
- **The pack root went flat** (`packs/public/<name>/`) because packstruct reads every child of `packs/public` as a pack and CI runs `lint:packs`. The move exposed a second copy of the search list in `resolveThemePack`; the resolver walks `packSearchPaths` now.
- **The paper is derived** (`lib/theme-paper.mjs`): `sync` generates `web/src/theme-paper.js` and `web/public/theme-boot.js`, `index.html` carries neither a map nor a static meta, and `check-theme-boot` refuses both if they return. The hand-written map had shipped a real error (jade carried golden's paper).
- **`npm run verify`** is the CI list in one command (test, check, docs, packs), because CI caught a gate the local battery never ran.

Cut prep: 1.3.0 across `package.json`, `web/package.json`, `package-lock.json`, the README status line, the CHANGELOG fold, and `announcing-v1.3.0` with its index row staged. 283 tests.

# labs/TASKS.md - the rolling work log

One file, appended per landing/session, newest last, with receipts (files, gates, SHAs). The house law this file serves: **the log is the memory** - the next agent should never guess what happened. Conventions live in [../AGENTS.md](../AGENTS.md); versioned product changes also get a [CHANGELOG.md](../CHANGELOG.md) entry in the same commit.

## Open asks (carry forward until landed)

- **1.11 app providers** - the contract is captured in `labs/prd-app-providers.md` (T383-CORE-8T043); slice 1 is the read-only descriptor/resolver/plan CLI.

---

### 2026-10-25 - family reqs round: filed upstream, two blocked on repo access

- User asked for any issues/reqs we hold to go upstream. Duplicate-checked all five trackers first, hard-verified the two candidate bugs before filing (one candidate DIED on verification: freestruct's audit exit code is CORRECT - exit 1 on ok:false, my earlier misread was pipe contamination through `head`; and /terms is fully prerendered with proper head tags, so no prestruct ask either). Filed:

- **freestruct#28** (new): audit per-page config-gated warns collapse - og:image/twitter:image-absent lines are identical on every page (verified: 2 pages = 2x2 lines, 4 pages = 4x2), config-shaped not page-shaped; ask = one `(config): ... - N page(s) affected` line, keep per-page for genuinely page-shaped classes (title/description length). Precedent cited: prestruct's validateConfig/formatDiagnostics collapse. Filed with the full terminal receipts.

- **crashtest#37** (new): proposal for an opt-in vacuous-green (`--allow-vacuous`) so shells in the pre-handler lifecycle state can keep the pinned install + CI row LIVE instead of hashFiles-parked (exit 2 stays the default; flag prints one honest "0 handlers, 0 attacks" line). flowforge is first adopter on ship - deletes our two `if:` lines + the workflow comment.

- **packstruct#13 comment: BLOCKED** - the Freebuff GitHub App gets `Resource not accessible by integration (addComment)` on dhaupin/ packstruct; this is the known access gap, documented as crashtest#18 ("reconnect poststruct + packstruct to the Freebuff GitHub App (both 403; blocker is repo access only)"). Content banked below until access lands: our CI run 40236634491 is the second live instance of the confusing-root-message class (packs//public/ double slash + the real fix being a packs/public/.gitkeep commit since git does not track empty dirs) - add as a #13 comment + message-improvement note.

- **poststruct / eyestruct: filed NOTHING, honestly** - poststruct has a live queue but nothing flowforge-shaped to add (its check-profile CLI doesn't exist; our TBA wake-conditions already cite it); eyestruct is an empty README stub. eyestruct also blocked by the same App access gap, so even convention pulls would 403. Revisit both when they ship a surface.

- Housekeeping for whoever next holds the keys: when packstruct/ poststruct/eyestruct are granted to the App, this entry's banked packstruct#13 comment is the only outstanding delivery.

---

### 2026-10-25 - docs branding + token reconciliation round (parity with web)

- The user spotted the asymmetric branding: web got the flowforge identity in its first rounds while docs still carried placeholder everywhere. Parity audit found and closed, in docs/_layouts/default.html + docs/index.md:

- Identity (5): header brand text `your`site -> `flow`forge; header + footer GitHub hrefs your-org/your-project -> dhaupin/flowforge; the doc-footer four-link placeholder row -> "flowforge is open source
  - site flowforge.creadev.org - terms - privacy - part of the Creadev family" (family-shape, credit to freestruct's footer for the conventions-index wording); layout title line "Your Site Docs" / "Your Site" -> `{{ page.title | default: "flowforge docs" }} | flowforge` (the `Your Site / Your Site | flowforge` og:title that the head trim started exposing into search results dies here - the open ask logged in the issue #3 precursor entry CLOSES); index.md identity -> title `flowforge docs` + real description while KEEPING all three instructional body sections (highlight sample, build commands, sidebar-nav doc) intact - a first overwrite dropped them, caught in the diff before commit and restored.

- Token reconciliation (the drift the audit found beyond identity): docs-layout `--surface` dark #0d1017 -> #161b24 and `--accent-deep` -> dark #5166c7 / light #33449e, both aligned to the WEB styles.css sheet as the one brand truth. Family receipt first (adopt honestly, not from vibes): freestruct's adapted default.html carries ITS palette's values (#4055c5/#2f44b8, what our last round transcribed) and crashtest's own docs layout has the same UNDECLARED accent-deep its web half declares - so the value is adopter brand data, not engine data, and flowforge's web sheet is the adopter truth here. Docs keeps its --ink-light alias + layout dims (header-height/ sidebar-width) and web keeps --nav-bg/--accent-contrast - surface roles differ, values now don't.

- Verified: lint:docs PASS (frontmatter 2 pages, links, style, fiction now scanning 29 files, filters). The Jekyll + engine build is proven by the CI docs-deploy + test battery on this push (no local Ruby); live-check after deploy: header brand, footer links, layout title, and og:title = "flowforge docs | flowforge".

- Note (unchanged, documented homework): docs og.image still deliberately absent (the PNG set is web-side truth; an og:image pointing at a 404 is worse than none until the docs PNG set lands).

---

### 2026-10-25 - test.yml: packstruct + crashtest wired from start (poststruct/eyestruct TBA slots documented)

- Lead-in receipts, from answering the user's "did we hook packstruct + crashtest into CI?" question: the shell shipped NO family CI (docs-deploy
  + release only), /packs was the README-contract-only empty state by design, and the packstruct-in-CI + crashtest-dogfood hookups live in the freestruct repo. User asked to wire packstruct + crashtest NOW and carry poststruct + eyestruct ("TBA") from the start too.

- Fact-check before wiring (truth over vibes): poststruct = README + horcrux parked archive + labs stubs (NO product), eyestruct = README only. Both on npm-ready: packstruct@1.0.0, crashtest@1.1.0.

- `test.yml` (new, the shell's push/PR battery):
  1. the five scripts/ gates (npm run check + lint:docs),
  2. web build through the ENGINE's own gates (prestruct build + the repair-404 assert-clean step - so a prestruct#33-class leak also red-lights CI, not just deploys),
  3. docs Jekyll build (PR coverage docs-deploy's main-push-only lane doesn't give),
  4. packstruct lint over packs/ - PINNED npm 1.0.0, vacuous green proven locally ("0 pack(s) checked", exit 0) on the empty-shells state; the first pack.json is gated from its FIRST commit,
  5. crashtest row ARM-GATED on crashtest.config.js existing (checked upstream first: `crashtest run` with no config is a hard EXIT 2, never a pass - the shell has no handlers/scripts to attack yet, so the step parks with pinned crashtest@1.1.0 instead of fake-red; remove the `if:` lines the day a config lands).

- poststruct + eyestruct: explicitly NOT wired, wired = theater with no CLI to pin. Both live as documented TBA slots in the workflow header with individual wake conditions (poststruct: published check-profile CLI or first check-profile pack in packs/public/; eyestruct: same rule once it exits README-only). Pins never float: any future bump moves the MANIFEST row in the same commit (workflow header says so too).

- CI CAUGHT the first mark, same commit (the battery earning its keep one run in): the first CI run red-lit packstruct lint with "missing packs//public/ - packs live at <packs-root>/public/<name>/""
  - the shell NEVER committed packs/public/ (empty dirs don't track, and the cut only shipped packs/README.md + packs/.gitignore) while my local pre-push probe ran in a scratch tree that HAD created packs/public manually - masking the defect. Fix: packs/public/.gitkeep committed so the tracked tree carries the contract shape; packstruct re-run locally against the REAL repo tree: 0 packs / exit 0. FICTION CLASS (first catch, so no new gate per house law - second catch mints one): "a verification run in a constructed fixture can pass for the repo; run the pre-push probe against the REAL tree".

- Local verify before push: js-yaml parse of test.yml OK, npm run lint:docs PASS, npm install+build --prefix web = 3/3 pages + REPAIR-404 PASS. CI run (40236634491) proved the other legs: all gates, web build, Ruby/Jekyll docs build green first try; after the .gitkeep fix, packstruct also joins. crashtest rows skipped as designed (no crashtest.config.js yet).

- Receipts: MANIFEST.md (test.yml row + packstruct/crashtest pin rows, crashtest marked arm-gated). Open asks: none new.

---

### 2026-10-25 - freestruct 1.1.0 precursor close-out (issue #3: trim + pin bump, landed the same day the tag shipped)

- New tracker item flowforge#3 (filed by the freebuff-web bot) turned out to be a DO-IT-TODAY, not a queue item: freestruct's 1.1.0 tag was already on the repo + npm by the time we looked (dhaupin/freestruct tags: v1.0.0 @ 1e71a66, v1.1.0 @ 473318e00; npm serves 1.1.0). Two asks, both landed now, plus two ride-alongs.

- **Layout head trim** (docs/_layouts/default.html, transcribed from freestruct's own adapted copy @ 4e1facc): the baked canonical/og:title/og:description/og:url/og:type/og:site_name block is gone; the layout keeps title + description (SSG-owned frontmatter facts) + favicon/color-scheme and the per-page `{% if page.noindex %}` robots line (missing-only engine respects an existing robots meta, so noindex pages keep their gate). freestruct's audit grades zero consumer rows now.

- **Template retro-fit** (docs/_freestruct/inject-brand.html): with the layout trimmed, our dupe-free-from-crashtest-cut template no longer matches reality (it carried ONLY twitter/og:image/JSON-LD against the old baked head - those tags would've been owned by nobody). Now carries the full per-page engine set (canonical + og:title/ description/url/type/site_name/locale via the engine's {{pageTitle}}/ {{pageUrl}}/{{canonicalUrl}} placeholders - the same shape freestruct's own docs template carries), with our extras kept (SoftwareApplication JSON-LD + Organization author from the {{siteAuthor}}-fix receipt, twitter set unchanged). og:image still intentionally absent until the PNG set lands - the engine strips the line when no image is configured (verified live, the line vanishes), so no 404 bait.

- **Pin bump** (docs-deploy.yml): `github:dhaupin/freestruct#dfb30aa498` -> `freestruct@^1.1.0` npm, and the invocation `node node_modules/freestruct/docs/lib/inject.js` -> `node node_modules/freestruct/engine/inject.js` (1.1.0 reorganized docs/lib -> engine/, added a bin/freestruct.mjs shim; the old docs/lib path is GONE in the npm package - contents API 404s at the tag). Contract verified engine-side @ v1.1.0: config still discovered walking up from cwd, output defaults to docs/_site next to the config, positional override + --strict unchanged. Local smoke run (npm 1.1.0 engine, scratch tree with our config + template + a trimmed-head shape page): exit 0, og/canonical fills are per-page, twitter + JSON-LD present, no og:image (stripped), missing-only left the pre-existing description alone, rerun dedupes the injected region.

- Ride-alongs from the same walk, landed with it: `bigdecimal ~> 3.1` into docs/Gemfile (a BUNDLED gem on Ruby 3.4 that liquid 4.0.4 needs; the day a Gemfile.lock gets committed, CI goes dark without it), and `--accent-deep` declared in docs/_layouts/default.html BOTH themes (the Rouge .no/.mi/.mf/.mh rules referenced it while :root never declared it - two raw-highlight classes rendered colorless since the extraction; freestruct's adapted copy fixes it upstream, so we took it with receipts).

- Known-not-run locally: `bundle exec jekyll build` (no Ruby on this host) - the Jekyll build of the trimmed layout is proven by the CI docs-deploy run on this push instead; everything engine-side and everything against the assembled head shape ran locally against npm 1.1.0. Receipts: MANIFEST.md (Gemfile, layout-trim, template-trim rows; freestruct pin row moved to npm semver).

- Open asks (carry forward): the docs BRANDING homework is still open and now twice-visible in the head - layout title suffix ("Your Site / Your Site" renders as the h1-title while og:title carries it into search results too) + page frontmatter titles on the sample pages. The engine surface itself is correctly flowforge-branded (og:site_name = flowforge, canonical/og:url = docs.creadev.org/flowforge, SoftwareApplication name = flowforge). One round: swap the layout title line + index.md frontmatter to flowforge truth.

---

- The archived rig extraction landed: verified the parked seed archive byte-for-byte first (`sha256 horcrux/flowforge.tar.gz` = `51577a971225419c277051a3570763e2bc6b0bea2c6ad02b3839293b916e093a`, matching the receipt in the onboarding issue), then unpacked it and moved `flowforge/*` to the repo root (the rig is written as a root tree: MANIFEST paths are root-relative, `web/` + `docs/` + `scripts/` sit at top). `horcrux/` stays as the parked archive; `LICENSE` kept. The rig's own README replaced the 11-byte stub.
- Issue #1 convention pulls folded in: direct Creadev.org backlink bullet added to the root README's map section (the workshop -> creadev.org); second ask already satisfied by the rig - `docs/discussions/index.md` ships the file-IS-the-post release-post boilerplate. Edited that index to point the exemplar link at crashtest's conventions index + announcing-v1.0.0 per the amended convention (the prestruct link was the older shape issue #1 says to skip). File-body edits only; receipt discipline: no MANIFEST rows rewired, changes logged here.
- Gates run on the unpacked rig: `npm run check` PASS (all five gate scripts compile), `npm run lint:docs` PASS (frontmatter 2 pages, links 2 files, style 2 files, fiction 26 files/4 signatures, Jekyll filters). `npm install --prefix web && prestruct build`: **1/1 pages rendered, exit 0** (this genericized cut ships one route - N/N is the healthy signal; the source repo's 6/6 bullet is crashtest-specific).
- Observed, not bent: one dev-mode JSX warning from the extracted react-router UMD build ("Invalid value for prop `className` on <a>") during prerender. Engine files are byte-exact copies (MANIFEST web/; copy once, never edit), so nothing was touched for it - logged for the next bump review instead.- Unpack audit dot (same session, still 2026-10-25): the docs-deploy freestruct step discovers its config from repo root (`docs/freestruct.config.yml`, legacy `ssr-config.yml`) and the crashtest cut shipped NEITHER - the layer would have been dropped - so added `docs/freestruct.config.yml` (placeholder identity mirroring `docs/_config.yml`). While wiring it, checked the pinned freestruct substitution table (seo.js @ dfb30aa498): `{{siteAuthor}}` in `_freestruct/inject-brand.html` was never a supported placeholder and would have shipped literally into the JSON-LD; the author block now rides the supported `{{siteName}}`/`{{siteUrl}}` (Organization). Both receipts landed as new rows in [../MANIFEST.md](../MANIFEST.md).
- First docs-deploy run on main red-lit at pagefind: `_site` had ZERO .html files. Root cause: both sample pages carried `.md`-suffixed permalinks (`permalink: index.md` / `discussions/index.md`) - Jekyll preserves the permalink extension verbatim in output, so the site emitted `_site/index.md` / `_site/discussions/index.md` (HTML inside .md filenames). It exited 0 and looked healthy locally; only the hard-failing pagefind caught it. Fixed to the gate-shaped permalinks (`/` for the docs home, `discussions/` for the release-posts index). FICTION CLASS logged (first catch, so no new gate per house law - second catch mints one): "a permalink that exits every gate but ends in .md renders zero html; only the search-index step refuses".
- Second docs-deploy run: GREEN (build + deploy, run 40161588398). Site live at https://docs.creadev.org/flowforge/ (HTTP 200 + HTTPS 200; Pages API reports no repo-level CNAME, the docs.* domain resolves family-side). With the real deploy home now observable from the deployment URL, swapped the `/project` + `your-site.example.com` placeholders for the computed truth: `docs/_config.yml` (url `https://docs.creadev.org`, baseurl `/flowforge`), `scripts/check-docs-links.cjs` `SITE_PREFIX` = `/flowforge` (the mirror DEPLOY.md asks for), and `docs/freestruct.config.yml` `site.url` (freestruct canonical/OG truth). `web/ssr.config.js` stays placeholder - that surface belongs to the web host, whose URL lands when the CF-Pages deploy names it.
- Same-session placeholder round (also 2026-10-25): the live docs head still carried placeholder identity and the sidebar nav was still pasted from the `/project` era, so: `_data/nav.yml` URLs moved onto the deployed baseurl (`/flowforge/`, `/flowforge/discussions/` - the layout emits `item.url` verbatim, active-state strip only), `freestruct.config.yml` identity set to flowforge truth, `og.image` REMOVED until the PNG set lands (og-image.png stays documented adopter homework; an og:image pointing at a 404 is worse than none, and the pinned freestruct dropped the tag accordingly).
- Open asks (carry forward until landed): wire the estate per issue #2 step 3 - docs-deploy.yml the real Pages lane, the web host per DEPLOY.md (CF-Pages shape), and the OIDC release template when there is an artifact to release.

### 2026-10-25 - web surface round (CF Pages live at flowforge.creadev.org)

- CF Pages first build: green (9 assets uploaded, 5 header rules parsed, 0 redirect rules). From the deploy log + the user's screenshots, six unpack -audit items: leaked raw text on the 404, missing favicon/PNG wiring, TWO different 404 experiences, a doubled brand logo, missing syntax-tint class usage, unstyled CTAs, and a dead About nav route.

- 404 root cause (items 1/2/4 of the audit in one): prestruct's engine `generate404()` uses FUNCTION replacers whose return strings still carry literal `$1/$2`. A string replacer expands those group references; a function replacer inserts them LITERALLY - so the description/og:title/ twitter:title/canonical tags get consumed and ship as leaked text that the browser hoists into the body (visibly, above the styled page). Verified live on crashtest.creadev.org's 404 and reproduced from the npm 1.1.0 source - still unfixed upstream at crashtest main. Flowforge-side fix: `web/scripts/repair-404.cjs` rebuilds the four tags from ssr.config truth, then ASSERTS the repair (any leftover `$1`/`$2`, a missing description, or a canonical not on the configured origin exits 1). Wired after `prestruct build` in web package.json so CF runs it too (CF's command is `npm run build` in web/). Also added the `notFound` block to ssr.config (heading/body/CTA = the SPA NotFound copy) and rebuilt pages/NotFound with the matching `.nf` + `.btn` shape, so the host-served 404 and the hydrate-rendered 404 read as ONE page, not two "types".
- favicon/PNG set: the 404 render keeps the build-time-injected shell head, so the favicon links were already there - the missing piece was the PNG files themselves (icon-192/512, favicon-32, apple-touch-icon, og-image were all 404ing). Generated from our own placeholder `icon.svg`, deterministically, out-of-tree (no rasterizer dep committed). NOTHING copied from crashtest's PNGs - their mark is brand data and stays per-repo. Receipts in [../MANIFEST.md](../MANIFEST.md).
- doubled logo (item 2): the genericizing cut pasted TWO `<img className="brand-logo">` rows into Nav.jsx; back to one. Brand text to `<accent>flow</accent>forge`, GitHub href to `dhaupin/flowforge`.
- CTA + syntax classes (items 3+4): styles.css never lacked `.btn`/`.code` rules - the cut pages had the WRONG class names (`.hero-actions` div + bare `.btn-primary` modifiers). Home went to crashtest's fixed shape: `.hero`/`.cta-row` and COMPOSED classes (`.btn` + `.btn-primary/-ghost`; the base class carries the geometry, ours rendered as default links), and the `.code` pre uses `.k` spans on commands like the docs Rouge output. Repo/docs CTAs point at the real dhaupin/flowforge + docs.creadev.org/flowforge/ surfaces (the old /docs/ href 404ed).
- terms/privacy pages (item 5): blank h1 placeholders at /terms + /privacy (filled-in family examples live in crashtest web/pages), routes in AppLayout + ssr.config entries (0.3 priority, yearly changefreq), head metas via usePageMeta.
- About removed from navItems (item 6) - the route led nowhere.
- React #321 receipt from crashtest, transcribed: the head-tag hook must live in the component BODY (hook-in-effect was an invalid hook call and tore the tree down on their live site); Terms/Privacy/Home call usePageMeta in-body now.
- CF-log warnings fixed: the `Invalid value for prop className on <a>` prerender warning came from the sidebar LEGAL links - plain `<Link>` spreads className straight onto the `<a>` and a function className there warns (NavLink handles function classNames, Link does not, react-router -dom v6.23) - those links carry no className now; plus the canonical placeholder (`your-site.example.com`) died with the ssr.config identity swap (siteUrl https://flowforge.creadev.org), and web/package.json got its real name (flowforge-site, version 0.9.0 = the version protocol).
- Open asks (carry forward): upstream prestruct#33 (generate404 function replacers emit literal $1/$2, opened 2026-10-23, root-fix proposal in prestruct#42) - RETIRE the repair script at the pin bump that carries that fix, per MANIFEST. Filed the adjacent freestruct latent as freestruct#24 (config-carried values riding string-form replace() in purge commands + head/body insertions; template core itself is split/join safe) - tag along a retire-note there too when both upstream fixes land.

---

### 2026-10-24 - 0.9.0 scaffold cut (the shell extracted from crashtest @ 905aa91)

- The rig was extracted, not written from memory: every file is either a byte-exact copy or a small genericization of a deployed, verified surface
  - the per-file receipts live in [../MANIFEST.md](../MANIFEST.md) (extraction SHA: dhaupin/crashtest@905aa91, which itself carried the theme-port + highlight work verified same-day: suite green, web prerender 6/6 pages, docs deploy live).
- What landed: `web/` landing shell (light/dark switch, tokens-only palette, one nav vocabulary, islands engine), `docs/` Jekyll rig (pagefind search, shared Rouge token colors, freestruct SEO layer), five `scripts/` gates, two workflows (docs deploy with the hardened pagefind scrape + PINNED freestruct; npm OIDC release template), plus this log, [../CHANGELOG.md](../CHANGELOG.md) 0.9.0, the [../packs/README.md](../packs/README.md) contract, and the three crosslinked core docs ([../README.md](../README.md) / [../AGENTS.md](../AGENTS.md) / [../DEPLOY.md](../DEPLOY.md)).
- Verification receipts (run on the extracted rig, not the source): all five docs gates PASS against the generic `docs/` (1 sample page), fresh `npm install` + `prestruct build` prerendered the shell clean (1/1 pages, zero JSX warnings), `web/public/icon.svg` and `docs/icon.svg` verified byte-equal (the two-surface brand contract).
- Deliberately left for adopters (documented, not shipped): PNG icon slots + `og-image.png` (referenced in `site.webmanifest`), the docs sidebar data (`docs/_data/nav.yml` - one group/`items` shape, see the sample page), and any pack content (`packs/public/` stays empty in the shell).
- First release path (manual, per [../DEPLOY.md](../DEPLOY.md)): bump check -> `v0.9.0` tag -> OIDC publish -> GitHub release from the tag with the changelog entry as its body.

---

### 2026-10-29 - two-bucket round on `staging` (Buckets A + B)

Branch `staging` off `main` @ df86464 (2026-10-25 "Family reqs round"), clean tree, shallow clone. Version stays 0.9.0 (no tag yet - the census leg holds every surface honest meanwhile). All 29 open issues read via the GitHub REST API (gh CLI unauthenticated -> GITHUB_TOKEN + REST). Receipts gathered from dhaupin/{eyestruct,prestruct,crashtest,freestruct}.

**Bucket A - adopt the fixes the newest family repos already paid for**

- A1 (#16): `web/public/robots.txt` - flowforge crawler policy + sitemap pointer (`https://flowforge.creadev.org/sitemap.xml`).
- A2 (#7): Rouge/code token parity - `docs/_layouts/default.html` Rouge block expanded (`.cs/.ch` comment rules, `--err` token) and a matching `.code` syntax-token block added to `web/src/styles.css` (same class vocabulary + palette).
- A3 (#13): mobile table guard - `docs/_layouts/default.html` `.main { min-width: 0 }`; `web/src/styles.css` `table:not(.attacks)` display/overflow guard + `.table-wrap` (transcribed from eyestruct).
- A4 (#15): `docs/_layouts/default.html` header brand link now `{{ site.baseurl }}/`; `docs/_data/nav.yml` gained a Reference group ("Release posts"); `docs/discussions/index.md` leaned + a flowing-prose note.
- A5 (#6): `web/src/islands.js` observer guard (`mounted`/`observers`/`observing` WeakSets; `mount()` disconnects its observer) - transcribed from prestruct `engine/src/islands.js`.

**Bucket B - bring the process surfaces up to the family standard**

- B1 (#25): flowing prose. `scripts/unwrap-prose.cjs` transcribed from eyestruct; ran it over README/AGENTS/CHANGELOG/DEPLOY/MANIFEST/labs/docs (no re-wrap); gates green after.
- B2/B7 (#23/#29): the publish ladder. `package.json` gained `test` + `prepublishOnly` (`npm test && npm run check && npm run lint:docs`); `release.yml` gained a gate refusing 0.x and a tag that disagrees with the packaged version (every github context value reaches the script through env, never inline interpolation).
- B3 (#22): root `.gitignore` (docs-preview block) + a `DEPLOY.md` out-of-tree local-preview recipe (unpacked Ruby in `$HOME`, shimmed binstubs, `BUNDLE_PATH` outside the repo, build from a scratch copy of `docs/`).
- B4 (#24): `scripts/ship-from-download.cjs` + `tests/ship-from-download.test.cjs` (21 pass; renamed `.cjs` - the root package is ESM).
- B5 (#17): `web/scripts/adopt-icons.mjs` (sharp + potrace + resvg -> traced SVG + icon set + authored `brand-mark.json`) and `web/scripts/og-image.mjs` (1200x630 card consuming the mark + `ssr.config.js` identity). Both smoke-tested on synthetic art; generated output reverted (the pipeline is the deliverable, not new icons for the shell).
- B6 (#10/#11): `docs/_freestruct/inject-brand.html` upgraded to the engine-edition JSON-LD (Organization + WebSite pair, `{{authorJson}}` founder seam, `{{searchActionJson}}` seam); `docs/freestruct.config.yml` gained `author` + `jsonLd` identity. Verified LIVE against the pinned freestruct 1.1.0 engine on a scratch build - the injected head carries the founder Person, the maintainer Person, and the WebSite block.
- B8 (#12): `scripts/lint-packs.cjs` + `npm run lint:packs` (wrapper verb); `test.yml` routed through it. Verified both paths: exit 2 naming the exact-devDep fix with no install, exit 0 with packstruct 1.0.0 installed.
- B9 (#5): `scripts/check-birth-gate.cjs` (five checks: workflow YAML parse + duplicate-key refusal, mount independence, gc-safe serde, determinism note, and the pins-never-float rule - every `uses:` must be a 40-hex SHA), wired into `npm run check`; consumes the root `js-yaml` devDep + a committed lockfile.
- B10 (#6): every action SHA-pinned across `test.yml`, `docs-deploy.yml`, `release.yml` (checkout v7, setup-node v7, ruby/setup-ruby v1.335.0, upload-pages-artifact v5, deploy-pages v5) - the comment names the human tag, the birth-gate's fifth check enforces the 40-hex form, and each SHA was verified to map to its claimed tag via the API.
- B11 (#28): `tests/census.test.cjs` - the version-truth census leg (root `package.json` is THE version source; `web/package.json` + the README Status line cannot drift). README gained the Status line the leg pins.

**Gates (all run on the branch)**

- `npm ci` -> clean (one root devDep: js-yaml).
- `npm test` -> 22 pass / 0 fail (census + 21 ship-lane behavior tests).
- `npm run check` -> PASS (five gate compile checks + birth-gate lane: 3 workflows parsed, 4 checks incl. 9 action refs all SHA-pinned).
- `npm run lint:docs` -> PASS (frontmatter, links, style, fiction signatures, jekyll filters).
- `npm run lint:packs` -> PASS (packstruct 1.0.0 over packs/, 0 packs checked).
- `npm install --prefix web && npm run build --prefix web` -> 3/3 pages rendered, REPAIR-404 PASS.
- freestruct engine smoke test (pinned 1.1.0) -> injected head carries founder + maintainer + WebSite JSON-LD.

**Receipts / SHAs**

- Extraction source receipts (real SHAs, verified via the API at extraction time): dhaupin/eyestruct `scripts/unwrap-prose.cjs` @ 3adda1dc, `scripts/ship-from-download.cjs` @ 9744c768 (+ `tests/ship-from-download.test.js`), `lib/lint-packs.js` @ cd135a91, `web/scripts/make-icons.mjs` @ e4a73ac (introduced 6556225) + `web/scripts/og-image.mjs` @ 33a7c19, `tests/census.test.js` @ 3d8a822 (introduced); the local docs-preview recipe @ 8a194ad + its gitignore block @ ca2f62a; prestruct `engine/src/islands.js` @ 59cb0469; the Rouge full-vocabulary block @ prestruct c915760 and the mobile table guard @ eyestruct 138fda9.
- Action pins: checkout `3d3c42e5aac5ba805825da76410c181273ba90b1` (v7), setup-node `949feb2413d6458794dcd2491c4babbbce0c15c1` (v7), ruby/setup-ruby `7f797815d8adceb1c412e7abefdd1ab4abc47a5f` (v1.335.0), upload-pages-artifact `fc324d3547104276b827a68afc52ff2a11cc49c9` (v5), deploy-pages `368f82528645a54fb793d4d04e342629a3f51346` (v5).

**Left open (next round candidates)**

- #27 / #29 remainder: poststruct + eyestruct CI slots stay TBA (both are README/horcrux stubs - no CLI to pin yet).
- #4: the deterministic-pack / pack-twice byte-compare step is noted by the birth-gate but not exercised (the shell ships no packer).

## 2026-10-29 (later) - logo round: the icon pipeline runs on real art (issue #17)

The user supplied brand art at `web/public/brand/flowforge-logo.jpg` (203301 bytes, 2048x2048, moved off the `public/` root into `public/brand/` to match the family convention - eyestruct ships `web/public/brand/`, and the script's own example is `--art public/brand/logo.png`). Ran the pipeline on it and found a real bug inherited from the extraction source.

**The bug: the icon shipped as a photographic negative.**

- `web/scripts/adopt-icons.mjs` builds `inkMask` by setting ink pixels to **255 (white)** on a 0 (black) field, then calls potrace with `blackOnWhite: true`. potrace's `blackOnWhite` means "the input is dark-on-light, trace the DARK pixels" - so it traced the **background frame**, not the mark. The script then fills that frame with the light ink color, and the icon renders as a light tile with a dark mark: the negative of the art.
- Receipt: upstream `dhaupin/eyestruct` `web/scripts/make-icons.mjs` @ e4a73ac carries the exact same line (`potrace.trace(inkPng, { ..., blackOnWhite: true }, ...)` over the same ink=255 mask), so the class is inherited, not introduced.
- Proof, not a guess: correlate the traced fill against the ground-truth ink mask. `blackOnWhite: true` -> **-0.999** (perfectly inverted); `blackOnWhite: false` -> **+0.999**. End-to-end, the rendered `icon.svg` correlates with the source art at **-0.648** before and **+0.658** after the fix.
- Fix: `blackOnWhite: false` (trace the white pixels the mask actually wrote), plus an in-script **polarity guard** - it compares the traced-path bbox to the ink-mask bbox and throws if the paths span the full frame while the mask is inset (exactly the inverted case), so the class cannot return silently. Negative-tested: forcing `true` makes the script exit 1 with the named error.
- Regenerated the whole set from the real art: `icon.svg` (both faces, byte-equal), `icon-192/512.png`, `favicon-32.png`, `apple-touch-icon.png`, `og-image.png`. Verified orientation (dark tile, transparent rounded corners, light mark, accent ring + horizontal strike) and byte-parity `web/public/icon.svg` == `docs/icon.svg`.

**Also fixed**

- `MANIFEST.md` - the `icon.svg` row had merged with the `index.md` row (a stray `||`); split, and the icon rows now say REAL BRAND ART instead of "placeholder", with the brand-master row and the adoption-fix note on the `adopt-icons.mjs` row.
- `CHANGELOG.md` - Added entry for the brand master + regenerated set; Fixed entry for the polarity adoption fix.

**Gates (all green on the branch)**

- `npm test` -> 22 pass / 0 fail.
- `npm run check` -> PASS (five compile checks + birth-gate: 3 workflows, 4 checks incl. 9 SHA-pinned action refs).
- `npm run lint:docs` -> PASS (frontmatter, links, style, fiction signatures, jekyll filters).
- `npm run build --prefix web` -> 3/3 pages rendered, REPAIR-404 PASS; `dist/brand/flowforge-logo.jpg` ships (adopter brand data, the eyestruct convention).

Version stays 0.9.0 (no bump, no OIDC - the user's manual push comes first).

---

### 2026-10-29 - session: staging branch in CI (c), paint-scheme axis + picker (e), repair-404 blocked (d)

The user asked for all three carry-forward options this session. Two landed; one is honestly blocked on an unpublished upstream fix.

**c - the permanent `staging` branch (issue #30)**

- `.github/workflows/test.yml` - the push trigger is now `branches: [main, staging]`, so the integration branch runs the whole battery (gates, web build, docs build, packstruct, crashtest row), not just `main`. Before this, work could pile up on `staging` with zero CI signal.
- `.github/workflows/docs-deploy.yml` - push now also fires on `staging` (docs-build validation on the integration branch), and the `deploy` job carries `if: github.ref == 'refs/heads/main'`. This is the #30 point-3 trap: once `staging` is a trigger, the trigger itself no longer keeps staging's content out of production - the job guard does. Without the guard, a push to `staging` would publish.
- `DEPLOY.md` - new "## 3. The staging branch (issue #30)" section; the following sections renumbered to 4/5/6 (a duplicate `## 4` died in the process).
- Receipt: the birth-gate re-ran clean after the edits - "BIRTH-GATE: PASS (3 workflow(s) parsed, 4 checks clean)" - so the new trigger/gate survive the YAML-parse + SHA-pin checks.

**e - the paint-scheme axis + palette picker (issues #18 petrol, #19 jade, #20 picker, #21 golden hour)**

- `web/src/styles.css` - a second, orthogonal axis beside light/dark: `html[data-scheme="petrol|golden|jade"]` token blocks that override only the identity tokens (iris stays the default - it IS the base `:root`). Each preset is a FULL palette with a `html[data-scheme=...][data-theme="light"]` half, so light mode always wins inside every scheme. golden/jade share one warm-graphite cast and differ only in the accent trio. No layout class branches - house rule 1 holds.
- `web/src/theme.js` (new) - the two axes as data: `THEME_KEY`, `SCHEME_KEY`, `SCHEMES`, and `paperFor(scheme, theme)` (the per-scheme paper map the theme-color meta reads). One source for the switch, the picker, the bootstrap, and the gate.
- `web/src/components/SchemeSwitch.jsx` (new) - a native `<select class="scheme-switch">` beside the light/dark switch; writes `<html data-scheme>`, persists `flowforge-paint-scheme`, re-sets theme-color via `paperFor`. Hydration-safe: the first client render is the deterministic default (matching prerender), and an effect adopts the persisted scheme after mount.
- `web/src/components/ThemeSwitch.jsx` - now scheme-aware (reads `THEME_KEY`/`paperFor` from `theme.js`).
- `web/src/components/Nav.jsx` - renders `<SchemeSwitch />` before `<ThemeSwitch />`.
- `web/index.html` - the no-flash bootstrap applies BOTH axes pre-paint (theme + scheme), so a persisted scheme never flashes the wrong palette.
- `docs/_layouts/default.html` - the docs rig mirrors the whole axis: the same three `[data-scheme]` token blocks (both halves, `--accent-deep` set in each), the `.scheme-switch` picker + CSS, the two-axis bootstrap, and the change handler persisting the same key. The landing shell and the docs now agree on the palette in every scheme.
- `scripts/check-theme-parity.cjs` (new) + `tests/theme-parity.test.cjs` (new) - the parity gate (house rule 3: a bug caught twice becomes a gate). It reads `SCHEMES` from `web/src/theme.js` and refuses: a scheme present in only one surface (web styles.css vs docs layout), a scheme missing its light half or `--accent`/`--accent-deep` (the missing-accent-deep bug from #18/#19/#21), or an orphan `[data-scheme]` block the picker does not offer. Names file:line. Wired into `npm run check` and `npm run lint:docs`.
- Negative-tested, not assumed: deleting jade's light half makes the gate exit 1 naming the file; adding a `bogus` scheme block trips the orphan check; a scheme name inside a CSS comment does NOT (comments are stripped first). The seven behavior tests cover each class, green on the live tree.
- Browser-verified end to end: served `web/dist`, switched the picker to petrol, confirmed `localStorage["flowforge-paint-scheme"]="petrol"`, reloaded, and sampled the rendered page background - iris dark paper `#10131a` -> petrol dark paper `#0a1113`. The no-flash bootstrap was also unit-simulated: with `{scheme: petrol, theme: light}` it sets `data-scheme=petrol`, `data-theme=light`, and `theme-color=#edf3f2` (petrol's light paper).
- `web/scripts/adopt-icons.mjs` - documented the #20 art ruling at the source: the mark's accent is baked at generation time and stays the STATIONARY iris default (option a), so dau art never mismatches a runtime scheme switch.

**d - retire `repair-404` (BLOCKED, honestly)**

- The root fix for the literal-`$1`/`$2` 404 leak (prestruct#33, root-fix proposal prestruct#42 - generate the 404 through the injection pipeline so function replacers expand) is on prestruct `main` as **1.2.0** but is **NOT on npm**: `npm view prestruct version` = **1.1.0**, and the 1.1.0 tarball still ships the bug (`init/scripts/prerender.js` lines 426-438: `() => `$1...$2`` function replacers whose returns carry literal `$1`/`$2`). Confirmed on `main` (raw `engine/scripts/prerender.js`): the four 404 text tags now go through the injection pipeline, and the canonical uses a function replacer with a literal-result guarantee.
- Decision: `repair-404.cjs` STAYS until the pin bump that carries 1.2.0. Retiring it now would ship the leak. No code change; the blocker is recorded in `CHANGELOG.md` under "### Blocked".

**Gates (all green on the branch)**

- `npm test` -> **29 pass / 0 fail** (was 22; +7 parity tests).
- `npm run check` -> PASS (six compile checks + birth-gate 3 workflows/4 checks + theme-parity PASS).
- `npm run lint:docs` -> PASS (frontmatter, links, style, fiction signatures, jekyll filters, theme-parity).
- `npm run build --prefix web` -> "[prerender] Done. 3/3 pages rendered."; built CSS carries `[data-scheme=petrol|golden|jade]` plus their `[data-theme=light]` halves.

**House rules**

- No version bump (per the user): `package.json` = `web/package.json` = 0.9.0, still equal.
- `MANIFEST.md` - rows updated/added for `theme.js`, `SchemeSwitch.jsx`, the styles.css scheme axis, the two-axis `index.html` bootstrap, the docs-layout scheme row, `check-theme-parity.cjs`, `tests/theme-parity.test.cjs`, and the two workflow rows (also fixed a pre-existing merged `docs-deploy.yml`/`release.yml` row).
- `CHANGELOG.md` - Added entries for the theme files + presets + gate; a Changed entry for the `staging` branch; a Blocked entry for `repair-404`.

---

### 2026-10-29 - session: issue #9, the docs lane promoted to a reusable workflow

`docs-deploy.yml` was a per-repo one-off and the runbook it encoded had been hand-copied three times (flowforge / gistory / eyestruct) - and the copies had already drifted (Ruby 3.2 vs 3.4, upload-pages-artifact v3 vs v5, a pagefind scrape vs an npm pin). The issue asked to promote the lane to `on: workflow_call`.

- `.github/workflows/docs-build.yml` (new) - the reusable lane. `on: workflow_call` with inputs `docs-path` (default `docs`), `ruby-version` (3.2), `node-version` (22), `pagefind-version` (`latest` scrapes the newest release; any other value installs verbatim - the npm-pin shape the drifted copies wanted), `freestruct-version` (`^1.1.0`); output `pagefind-version`. Carries the whole runbook once: checkout, Setup Ruby, Jekyll build, the token-auth pagefind scrape (the rate-limit receipt), the search index, Setup Node, the PINNED freestruct install + post-build SEO layer, and the Pages artifact upload. Actions stay SHA-pinned; a fresh `setup-node` pin joins the set.
- `.github/workflows/docs-deploy.yml` - now a THIN CALLER (197 -> 55 lines): trigger, permissions (`contents: read` + `pages: write` + `id-token: write` - the caller grants the ceiling; the reusable half declares `contents: read` for itself), concurrency group, `build: uses: ./.github/workflows/docs-build.yml`, and the `deploy` job still gated to `main` (issue #30). The `paths:` filter gains `docs-build.yml` so a lane edit re-validates.
- `scripts/check-birth-gate.cjs` - new **check 6**, the reusable-workflow contract (house rule 3): a local `uses: ./...` must point at a file that exists AND declares `on: workflow_call`, and a `workflow_call` file must be called by someone. Both directions, so a thin-caller refactor cannot half-land. The re-parse is guarded - an unparseable file is named by check 1 and skipped here (found by the new test, not by inspection).
- `tests/birth-gate.test.cjs` (new) - 7 behavior tests: green on the live tree; caller -> `workflow_call` file (pass); caller -> non-`workflow_call` file (fail); caller -> missing file (fail); a `workflow_call` file nobody calls (fail, dead lane); a floating action pin (fail); the duplicate-YAML-key class (fail). Fixtures copy the gate into a temp tree and point `NODE_PATH` at the real `node_modules` so `js-yaml` resolves.
- Negative-tested by hand too: each of the four contract failures exits 1 naming the file, and the restored tree exits 0.

**Docs / receipts**

- `DEPLOY.md` - section 2 now describes the thin-caller + reusable-lane split and the sibling call shape (`uses: dhaupin/flowforge/.github/workflows/docs-build.yml@<ref>`).
- `MANIFEST.md` - new `docs-build.yml` row; `docs-deploy.yml` row rewritten as the thin caller; `check-birth-gate.cjs` row gains check 6; new `tests/birth-gate.test.cjs` row.
- `README.md` + `AGENTS.md` - workflow lines updated.
- `CHANGELOG.md` - Added entries (the reusable lane, the birth-gate test) + a Changed entry (the thin-caller refactor).

**Gates (all green on the branch)**

- `npm test` -> **36 pass / 0 fail** (was 29; +7 birth-gate tests).
- `npm run check` -> PASS (six compile checks + birth-gate 4 workflows/5 checks incl. the new reusable contract + theme-parity PASS).
- `npm run lint:docs` -> PASS.

**House rules**

- No version bump (per the user): `package.json` = `web/package.json` = 0.9.0, still equal.
- This closes issue #9 - the rig's docs lane is a versioned call, not a fourth drifted copy.

---

### 2026-10-29 - session: productization PRD (flowforge as a real tool)

Owner asked what actually ships in the npm package and how to make it a system users pull in and run, not a copy-and-hand-edit template. Answered by inspection: `package.json` has no `bin`/`main`/`exports` (nothing runs on install), brand literals are hardcoded across ~18 shipped files in three languages, and the tool shares a tree with its own dogfood deployment. Owner confirmed the direction (full CLI, `example/` folder like prestruct, GH "use this template", npm + GH release on tag like eyestruct) and asked to write it up.

- **`labs/prd-flowforge.md`** (new) - the productization PRD: two-identity model (rig vs site), the `site.config.js` contract, the five verbs (`create`/`sync`/`build`/`check`/`doctor`), the package layout (`bin/` + `lib/` + `templates/site/` + `example/`), the derivation model + brand census gate, the three distribution channels, and four migration phases (Phase 0 brand contract first).
- **Config name resolved to `site.config.js`** (owner call, same session): the first draft said `flowforge.config.js`, but a product-named config would force prestruct and freestruct to depend on flowforge - inverting the engine-to-shell dependency (this repo already carries two engine-owned identity files: `web/ssr.config.js` for prestruct, `docs/freestruct.config.yml` for freestruct). The family convention is concern-named configs (`crashtest.config.js` lives in five repos), so the neutral `site.config.js` wins: one authored file, three readers, engines stay product-agnostic (flowforge derives the two engine files in `sync`). PRD section 5.1.
- **Surveyed monoforge** (`dhaupin/gistory@main:monoforge-staging`) as the sibling precedent: it already ships `bin/forge.mjs`, `src/` verbs (stamp/doctor/lock/cut), `templates/` with `__TOKEN__` substitution, `factory.json`, and a `.monoforge-stamp.json` manifest that scopes the doctor's truth-slot scan. The PRD aligns flowforge's config vocabulary with `factory.json` and records the two ways the tools relate (flowforge as a monoforge provider, or standalone config-compatible - lean: standalone first, provider once the profile is proven).
- **Receipts read**: eyestruct `publish.yml` (the npm OIDC + GH release + verify ladder the owner asked to mirror) + `scripts/release-notes.cjs` (release notes extracted from the CHANGELOG, refuses empty); prestruct `package.json` + `bin/cli.mjs` + `init/` + `example/` (the layout precedent, and the "we can do it better" note: our example is tool-generated in CI so it cannot drift).
- Gates green after the add: `npm run lint:docs` PASS (fiction gate now 43 files), `npm run check` PASS. No version bump (0.9.0 = 0.9.0); no code change yet - PRD only, awaiting owner review on the open questions (section 13) before Phase 0.

---

### 2026-10-29 - session: Phase 0 - the brand contract (site.config.js)

Owner approved the PRD path and asked to push + start Phase 0. Also asked whether `site.config.js` collides outside the ecosystem, and asked for an issue so the "shared schema package" idea is not forgotten.

- **Naming research (answer: it helps, cannot hurt).** npm `site.config` + `site-config` both FREE (404). GitHub has ~77 repos with a root `site.config.js` (small portfolio/blog sites; no dominant tool). Major SSGs all use their own: `astro.config.mjs`, `docusaurus.config.js`, `eleventy.config.js`, `.vitepress/config.js`, `next.config.js` - none claims `site.config.js`. Config filenames are repo-local (not a global namespace), so a collision is a non-event; a bespoke name would be more distinctive but less self-explanatory. Keep `site.config.js`.
- **Issue #32 created** - "Graduate site.config.js to a shared schema package (prestruct + freestruct read it directly)". Records the next step (one source, three readers, no derivation) with the trigger (a second consumer, or friction) per the family rule of three. https://github.com/dhaupin/flowforge/issues/32
- **Pushed staging** (`819b5f2`) - PRD + the config rename. (First push reported OK but the local tracking ref was stale; re-fetched, remote confirmed at `819b5f2` via the API.)
- **Phase 0 shipped:**
  - `site.config.js` (root) - THE identity source (name, wordmark, tagline, description, url, repo, author, maker, org, docs block, theme keys, nav, footer extras, routes, 404). Added to `package.json` `files`.
  - `web/src/site.js` - the web bundle's one accessor (+ `routeMeta(path)`).
  - `web/ssr.config.js` - now an ADAPTER over site.config.js (prestruct reads what it always read; no engine change, no engine depends on flowforge).
  - `web/src/components/navItems.js`, `Nav.jsx`, `Footer.jsx`, `pages/Home|Terms|Privacy.jsx` - identity from the config.
  - `web/src/theme.js` - keys sourced from config, renamed to the neutral `site-theme`/`site-paint-scheme` (protocol, not brand); `web/index.html` + docs layout mirror the rename.
  - `docs/_layouts/default.html` - identity now Liquid (`{{ site.* }}`); nav URLs baseurl-relative (layout prefixes `site.baseurl`).
  - `docs/_data/nav.yml` - baseurl-relative, brand-free.
  - `scripts/flowforge-sync.mjs` + `npm run sync`/`sync:check` - generates `docs/_config.yml`, `docs/freestruct.config.yml`, `web/public/robots.txt`, `web/public/site.webmanifest`; deterministic; `--check` refuses drift. Wired into `npm run check`.
  - `scripts/check-brand-census.mjs` - the teeth: refuses an identity literal in any structural surface outside `site.config.js`, names file:line, strips comments, skips the sync-owned outputs.
  - `tests/brand-contract.test.cjs` - 8 behavior tests (live pass, determinism, drift fails, planted literal fails, comments ignored, ssr adapter literal-free, no product-named config).
- **Verification:** `npm test` 44 pass / 0 fail (was 36; +8). `npm run check` green (sync:check PASS, BRAND-CENSUS PASS). `npm run lint:docs` green (fiction gate now 48 files). **`npm run build --prefix web` -> 3/3 pages rendered**, inject-brand + repair-404 PASS; dist carries the config-derived wordmark/title/canonical and the neutral keys.
- **Receipts:** CHANGELOG.md (Added/Changed block), MANIFEST.md (new "root (the identity contract)" table), AGENTS.md (layout tree + house rule 1 rewritten for the one-file rebrand). No version bump (0.9.0 = 0.9.0).
- **CI catch (same session).** The first Phase 0 push went red on `Deploy Docs` -> `Build Jekyll`. Cause: `site.config.js`'s description contains `from: landing`; emitted unquoted into `docs/_config.yml`, the `: ` read as a nested mapping and Jekyll refused the whole config. Fixed in `flowforge-sync.mjs`: a `yamlStr()` helper quotes any unsafe scalar (colon+space, leading indicator, trailing space, control chars), and every YAML target is `yaml.load()`-ed before it is written (fail at cause, file named). Added two tests (both generated YAML files parse; a colon+space value round-trips). `npm test` 46/46.
- **Next (Phase 1, not started):** split tool from site - `templates/site/`, `lib/`, `example/`. Awaiting owner review.

---

### 2026-10-29 - session: the parent product is railyard (mounts proto-spec)

Owner asked to (a) settle the dogfood folder, (b) adopt the `mounts/[public,private,local]` system, and (c) name the factory product that drives flowforge + monoforge together.

- **Correction accepted: `/mounts` is not law.** I first read gistory's `mounts/README.md` as a frozen family spec and argued it could not apply to flowforge. Owner corrected: it is a proto-spec the family is building *alongside* monoforge + flowforge, and gistory is only the first testbed (it grew monoforge from a PRD inside itself). So flowforge and monoforge can share a `mounts/` structure - nothing forbids it.
- **Receipts read** (`dhaupin/gistory@main`): `mounts/README.md` (the three tiers + `boot/` carry folders + the "staging trees stay where they are, `mounts/` holds PAYLOADS only" contract), `mounts/state.json` (`"tiers": ["public","private","local"]`; `monoforge` + `poststruct` both `tier: public`), `mounts/public/monoforge/boot/README.md` (tarball-first landing, sha-gated), and `monoforge-staging/AGENTS.md` + `package.json` + tree. The parity ask ("models/mounts/packs rigs all speak public/private/local the same way") is filed to vant + packstruct.
- **Option 1 confirmed: the dogfood stays at `web/` + `docs/`** - no `example/` folder. Receipt: `monoforge-staging/web` is the same shape (prestruct landing at `web/`, docs engine beside it). PRD sections 7 + 9 rewritten; section 13 Q1 resolved.
- **Product named: `railyard`** (owner call). Verified free: `dhaupin/railyard` (404), npm `railyard` is TAKEN but irrelevant - railyard is a **service, not an npm package** (the components are the packages; npm `railyard` is a dead "generic railyard parser", 23 dl/mo, last publish 2022). Collision scan via DuckDuckGo: existing "railyard" hits are all real railroad yard-management software (a different domain) plus a data-centre rack planner; nothing in the dev-tooling space. The name fits the container role - a yard is where forges sit and staged work is switched/dispatched - where a `-forge` name would read as a third sibling. PRD section 11.1 added; section 13 Q7 resolved.
- **mounts/ recorded as the shared proto-spec** (PRD section 11.2): three tiers, one `state.json`; railyard is the first real home, with all three tiers **visible at first** (the `private/` + `local/` gitignore lines written but commented out, flipped private later without a migration).
- **No version bump** (0.9.0 = 0.9.0); labs/PRD only, no code change. PRD-only edits do not touch CHANGELOG (not a versioned surface).
- **Next:** owner to create `dhaupin/railyard`; then scaffold its skeleton (`mounts/{public,private,local}` + commented gitignore + `factory.json` + PRD stub), and either start flowforge Phase 1 or hold until railyard's shape is set.

### 2026-10-29 - session: railyard skeleton landed

Owner created `dhaupin/railyard` (private, access confirmed: push permission, default branch `main`, empty). Scaffolded and pushed the skeleton as `c8d10e3`.

- **railyard skeleton** (`dhaupin/railyard@c8d10e3`): `factory.json` (name, species "the forge yard", pitch, `siteDomain` railyard.creadev.org, version 0.9.0), `mounts/README.md`, `mounts/state.json` (`"tiers": ["public","private","local"]`; `flowforge` + `monoforge` registered as the first two public mounts, `tree` + `repo` per mount), `mounts/public/<mount>/boot/README.md`, `mounts/{private,local}/.gitkeep`, `.gitignore` (the `private/` + `local/` lines written but COMMENTED - all three tiers visible while the spec is young), plus README, AGENTS, CHANGELOG, LICENSE, and a PRD stub.
- **Receipts** (dhaupin/gistory@main): `mounts/README.md` + `mounts/state.json` (the proto-spec, 2026-10-28), `mounts/public/monoforge/boot/README.md` (tarball-first landing). railyard's `mounts/README.md` records the proto-spec provenance and the parity ask to vant + packstruct.
- **No payloads yet** - the mounts are registered, not landed. monoforge's move out of gistory (owner-driven: an agent cuts the staging tar) is what lands the first boot bytes.
- **Next:** (3) monoforge staging tar out of gistory onto `dhaupin/monoforge` staging (owner will signal when the tar is ready); (2) flowforge Phase 1 (split tool from site).

---

### 2026-10-29 - session: flowforge Phase 1 - split tool from site

Phase 1 of the PRD: separate the tool (versioned once, imported by adopters) from the site (the dogfood, left in place). Landed on `staging`; no version bump.

- **`lib/` - the tool half.** `git mv` moved the whole `check-*.cjs` family to `lib/gates/`, `scripts/flowforge-sync.mjs` -> `lib/sync.mjs`, and `lint-packs.cjs`/`ship-from-download.cjs`/`unwrap-prose.cjs` -> `lib/`. The gates reach an adopter by `npm update` (the PRD 7 reason for `lib/` over a per-site copy).
- **`lib/root.cjs` + `lib/root.mjs` - the root resolver.** Every gate resolved `path.resolve(__dirname, '..')`, true only while the gate sat beside the site it checks. The resolver walks up to the nearest `site.config.js` (skipping candidates under `node_modules`, so the tool's own copy never wins) with a `--root <dir>` override for tests; the CJS + ESM twins let both gate families share one rule. `check-docs-links.cjs` also stopped hardcoding `SITE_PREFIX = '/flowforge'` - it now reads `baseurl` from the generated `docs/_config.yml`, so the gate carries no adopter brand.
- **`lib/template.mjs` + `templates/site/` - the copy source, GENERATED.** `npm run template` builds `templates/site/` from the dogfood tree with the identity swapped for monoforge-convention tokens (`__NAME__`, `__SITE_URL__`, `__DOCS_URL__`, `__REPO_URL__`, `__AUTHOR__`, `__ORG_NAME__`, `__ORG_URL__`, `__MAKER_LABEL__`, `__DOCS_HOST__`, `__DOCS_BASEURL__`). Generated, not hand-kept: a hand-maintained duplicate would reintroduce exactly the churn the dogfood-in-place call avoids. `npm run template:check` (in `npm run check` + CI) refuses a drifted or stale template; the generator refuses to emit if any dogfood identity literal survives tokenization. Sync-owned outputs are excluded (the adopter regenerates them). Token convention transcribed from monoforge's `src/stamp.mjs`.
- **Dogfood unchanged in place** (`web/` + `docs/` + `site.config.js`), per the owner call; receipt: `dhaupin/gistory@main:monoforge-staging/` keeps its dogfood at `web/` + `docs/`.
- **One brand literal a rebrand would have missed:** `web/public/brand/flowforge-logo.jpg` -> `logo.jpg`. A brand name in a filename is invisible to the census gate, so it was the one identity string the gate could not catch.
- **Verification:** `npm test` 51 pass / 0 fail (was 46; +5 template tests). `npm run check` green (birth-gate, sync:check, **template:check**, BRAND-CENSUS). `npm run lint:docs` green. `npm run build --prefix web` -> **3/3 pages rendered**, inject-brand + repair-404 PASS. Jekyll is CI's job (no local bundler in the sandbox).
- **Receipts:** CHANGELOG.md ("Phase 1 - split tool from site"), MANIFEST.md (new "lib/ (the tool)" table + moved rows + the logo rename), AGENTS.md (layout tree + rule 3), README.md (box table + commands), DEPLOY.md (local-check paths), labs/prd-flowforge.md (sections 7 + 9 rewritten for the landed shape and the generated-template decision). No version bump (0.9.0 = 0.9.0).
- **Still open:** file the "site.config.js as a family-shared schema package" issue (owner asked explicitly); Phase 2 (the `bin/flowforge.mjs` CLI + the five verbs).

---

### 2026-10-29 - session: the release ladder adopted from eyestruct

Scope, per the owner: "we can apply anything you find to monoforge + railyard + flowforge. Use eyestruct as a template (its workflows/ci works, it's been updated recently)." So eyestruct's `.github/workflows/` and its two generic scripts are the template; adopt the applicable parts here. Receipts: `dhaupin/eyestruct@4e2b552` (`.github/workflows/publish.yml`, `scripts/release-notes.cjs`, `scripts/verify-release.cjs`, `tests/release-verify.test.js`).

- **`release.yml` is now the 3-job ladder** (publish / release / verify) plus a `verify-only` dispatch mode, transcribed from `dhaupin/eyestruct@4e2b552`. The gap the shape closes (eyestruct's 1.0.0 cut proved it): a publish step can go green while the registry result is wrong, because nothing asserted the tarball between proof-of-publish and proof-of-work. The publish job keeps the OIDC trusted-publishing publish and the 0.x + tag==version gate; the release job cuts the GH release from the tag with notes extracted from the changelog; the verify job re-proves the cut against npm and the GH release.
- **`lib/release-notes.cjs`** (the release-body extractor) and **`lib/verify-release.cjs`** (the pack/npm/gh trust ladder) are the two generic scripts, identical across the family. Two local additions to the ladder over the upstream copy: a named `--allow` prefix list (this shell ships the whole rig on purpose: `web/`, `docs/`, `tests/`, `labs/`, `packs/`, `templates/`, `.github/`) and a named SKIP when a package declares no `main`/`exports`/`bin` (nothing to load; this shell is that shape). Fixed over the upstream `release-notes.cjs`: the newest section is also the last heading on the first cut, so an absent following heading now slices to EOF instead of erroring.
- **`tests/release-verify.test.cjs`** runs the pack ladder OFFLINE every push (the standing receipt eyestruct carries): a positive case over real `npm pack` output and a negative case refusing a doctored tarball by name, so the contents assertions do not live only on release days.
- **`CHANGELOG.md` headings normalized** to the family keep-a-changelog shape (`## [Unreleased]`, `## [0.9.0]`) so `lib/release-notes.cjs` can slice the release body. (Upstream eyestruct/poststruct/gistory already use the bracketed form; flowforge was the odd one.)
- **`lib/gates/check-birth-gate.cjs` serde check narrowed** to git verbs that WRITE a git dir (`init`/`add`/`commit`/`-C`). The old heuristic matched any script that mentioned `git` + `tar`, which flagged the new `lib/verify-release.cjs` (it only READS history: `git archive`, `git rev-parse`). Read-only verbs never mutate the tree being packed, so the ladder is not that class.
- **Verification:** `npm test` 53 pass / 0 fail (was 51; +2 release-verify). `npm run check` green (birth-gate, sync:check, template:check, BRAND-CENSUS). `lib/verify-release.cjs --pack` on a real `npm pack` of this tree PASSes the whole ladder.
- **Not adopted here, on purpose:** the docs lane. flowforge already carries the reusable `docs-build.yml` + thin-caller `docs-deploy.yml` (issue #9), which is a stronger shape than eyestruct's inline `docs.yml`; there is nothing to pull in that direction. The `publish.yml` name is `release.yml` here (the existing flowforge convention) - the shape is eyestruct's, the filename stays.
- **No version bump** (0.9.0 = 0.9.0); this is CI/plumbing, not a released surface.

---

### 2026-10-29 - session: the frontmatter gate gets YAML teeth (rule #3)

monoforge's `docs/index.md` shipped with `description: slots: generated by the factory` - an unquoted scalar carrying a colon-space. YAML reads that as a nested mapping, the frontmatter block fails to parse, and Jekyll drops the WHOLE block: no layout, no head injection, a page rendered without its own chrome. Every `check-docs-frontmatter` gate in the family (vant -> crashtest -> eyestruct -> monoforge -> flowforge) regex-scanned for `key: value` and never noticed, because a regex scan says nothing about whether YAML parses. Caught in monoforge, so it becomes a gate (house rule #3).

- **`lib/gates/check-docs-frontmatter.cjs`** - added a dependency-free scalar check. Every frontmatter field value must be a valid plain YAML scalar: an unquoted colon-space (`: `), an unquoted ` #` comment start, a leading YAML indicator, or an unterminated quote is refused by name (file:line). The check scans EVERY top-level field, not only the REQUIRED four - the monoforge bug landed in `description`, which a variant gate that did not require that field would have scanned past. Dependency-free on purpose: the gate rides a zero-dep tool tree and a stamped repo with no install step, so it cannot lean on `js-yaml`.
- **`tests/docs-frontmatter.test.cjs`** - the gate's scalar leg, four behavior tests: a clean page passes, an unquoted colon-space in a required field is refused by name, the same in a NON-required field is refused too (the monoforge shape), and a quoted colon-space stays lawful.
- **Propagation:** the gate lives in `lib/gates/` and reaches every adopter through `npm update`, so this fix is not a per-site copy. The same fix landed in monoforge's `scripts/` + `templates/scripts/` copies (that repo's `templates/` is the stamp source, so a stamped repo inherits it from birth).
- **Verification:** `npm test` 53 -> 57 pass / 0 fail. `npm run lint:docs` green. The gate bites on a planted colon-space in both the dogfood tree and a fixture.
- **No version bump** (0.9.0 = 0.9.0); a gate fix, not a released surface.

---

### 2026-10-29 - promotion: staging -> main

Promoted `staging` to `main`: the release ladder (3-job OIDC publish / release / verify), the frontmatter gate's YAML-scalar teeth, and the Phase 1 tool/site split (`lib/` + `templates/site/`) all reach main. `main` carried two commits `staging` lacked (a direct `Logo` drop); they stay as merge parents, and the logo blob is preserved at its Phase 1 home `web/public/brand/logo.jpg`. Per DEPLOY.md section 3, `staging` fast-forwards back to `main` after the merge so the two do not drift.

---

### 2026-10-29 - session: the brand census scans filenames (rule #3)

The promotion merge resurrected a stray `web/public/flowforge-logo.jpg`: main's direct `Logo` commit (aa5c350) had dropped the art at the public root, and Phase 1 had already renamed the real master to `web/public/brand/logo.jpg` (a brand name in a filename is invisible to a content scan - CHANGELOG Phase 1 called exactly this out). The merge brought the old path back, the template builder copied it, and `template:check` failed on the main CI run (`fc83be7`). Caught twice now, so it becomes a gate.

- **`lib/gates/check-brand-census.mjs`** - the census now walks the shipped surfaces (`web/` + `docs/`) and refuses any PATH carrying an identity literal, not just file CONTENTS. Build products (`dist/`, `node_modules/`, `.prestruct`, `_site`, ...) are skipped: they are regenerated, not source, and a stale local `dist/` must not fail the gate. A filename cannot be tokenized, so a rebrand renames it by hand - only a path scan catches the one a hand-rename missed.
- **`tests/brand-contract.test.cjs`** - the filename leg: a planted `flowforge-logo.jpg` is refused by name.
- **`web/public/flowforge-logo.jpg`** - removed (the stray duplicate; the real master stays at `web/public/brand/logo.jpg`, byte-identical blob `77838b7`).
- **Verification:** `npm test` 57 -> 58 pass / 0 fail. `npm run check` green (BRAND-CENSUS PASS, template:check PASS, sync:check PASS, birth-gate PASS, theme-parity PASS). `npm run lint:docs` 6/6 PASS.
- **No version bump** (0.9.0 = 0.9.0); a gate fix, not a released surface.

---

### 2026-11-04 - session: family parity (CI truth, language gate, fuller template)

The shell's CI, gates, and generated template were audited against the nine struct-family repos and brought into line. The rename was already done; this is the "get coreforge up to snuff" pass the owner asked for.

- **Action pins, truth in the comments.** `actions/setup-node@949feb24...` is v7 (resolved against the upstream tag), but `release.yml` (twice) and `docs-build.yml` labeled it `# v5`; `test.yml` already said `# v7`. All three now read `# v7`. The pin gate only checks the SHA, so a lying tag comment was invisible to it - worth a future soft check.
- **Publish step -> family canon.** Dropped `--access public` (the family shape is `npm publish --provenance`; the flag is a no-op for an unscoped name) and dropped `registry-url` from the publish job's `setup-node` (it writes an `.npmrc` expecting `NODE_AUTH_TOKEN`, which OIDC does not have).
- **`lib/gates/check-language.cjs` (new).** The family language gate (canon: monoforge/poststruct/prestruct/packstruct/freestruct) - committed prose is English-only, detected by Unicode script-block longest run. Adapted to the shell's `lib/root.cjs`; wired as `lint:language` and into `check`. `tests/language-gate.test.cjs` ships the 7 behavior cases (live tree, English pass, flagged run, 2-vs-3 threshold, fenced + inline-code exemption, env escape hatch) - a new law with a fixture that breaks it.
- **`.github/workflows/staging-ff-sync.yml` (new).** The family automation that fast-forwards `staging` to `main` after a promotion (fast-forward-only refspec; a divergence fails loudly). The shell previously documented this as a manual step.
- **`templates/site/` -> 51 files.** The generated copy source now carries the standalone CI (docs lane + thin caller + staging fast-forward), the `.gitignore`, and the `packs/` slot, alongside the site half. `release.yml` and `test.yml` are EXCLUDED: both are coupled to the `coreforge` package (release publishes it; test runs the dogfood battery with its pins + `flowforge#N` citations) and to the dogfood's `lib/` path - they belong to the `create` CLI (Phase 2), which stamps an adopter's own.
- **Docs:** README box table + AGENTS layout updated for the new template scope and the 5-workflow set.
- **`release.yml` -> `publish.yml`** (file + `name:`). The family canon names the tag-driven ladder `publish.yml` (all nine siblings), and the shell's own PRD §10 names it `publish.yml` - the `release.yml` filename was a holdover from the pre-parity convention (an earlier TASKS entry records that choice). Nothing cross-references the file, no ruleset pins the check name, so the rename is safe; the ladder's shape is unchanged. (Frozen receipts - this log, CHANGELOG, MANIFEST - keep their historical `release.yml` mentions; only the rename note above is new.)
- **Receipts:** `npm test` 82 pass / 0 fail; `npm run check` green (birth-gate 5 workflows, theme-parity, sync:check, template:check 51 files, brand census, action pins 14 refs); `npm run lint:docs` 6/6 PASS; `npm run lint:language` PASS (8 prose files).
- **No version bump** (0.9.0 = 0.9.0); a parity pass, not a released surface.

---

### 2026-11-04 - session: canon parity (release ladder, phone lane, prose flow)

The shell carried its own cut of the family release tooling and it had drifted from the canon the nine struct-family repos now share. Brought it into line so every suite in the family publishes, releases, ships from the phone, and writes prose the same way.

- **`lib/verify-release.cjs`** - replaced with the family canon (byte-identical across the nine). The expected-set authority is a REAL `npm pack` of this tree, never a `--dry-run --json` parse (some npm builds answer that with empty stdout, which read as a capability failure on a clean tree). Carries the two 1.2.0-cut fixes (`releaseTargetMatches` accepts a branch-name `target_commitish`; `registryHasVersion` waits out read-replica lag), the dry-run strip, and `--asset`.
- **`lib/release-notes.cjs`**, **`lib/check-action-pins.cjs`** - landed for parity (the extractor the release body uses; the pins-never-float guard). Pin guard wired as `npm run lint:pins` and inside `npm run check`; it passes on the live tree (14 refs, 4 workflows, all SHA-pinned).
- **`scripts/ship-from-download.cjs`** - the phone lane refreshed: the staged `.npmrc` carries the `_authToken` line ONLY (the deprecated `always-auth` line is gone - npm >=9 warns "Unknown project config" and that warning can corrupt the child `npm pack --dry-run --json`).
- **`.github/workflows/release.yml`** - the publish step is idempotent; the release job attaches the EXACT served tarball (polled, read-replica lag); the verify job runs `--npm` + `--gh --asset`.
- **Prose flow** - `lib/unwrap-prose.cjs` refreshed to the hardened canon and the AGENTS.md prose-flow law added. Living prose flowed across README/AGENTS/DEPLOY/MANIFEST/CHANGELOG/packs/README/labs (packs README 50 -> 22 non-blank lines, TASKS 514 -> 262, prd 266 -> 140).
- **Receipts:** `npm test` 71 pass / 0 fail (7 release-verify + 8 pin cases new); `npm run check` green (birth-gate, theme-parity, sync, template, brand-census, action-pins); `npm run lint:docs` 6/6 PASS.
- **No version bump** (0.9.0 = 0.9.0); a tooling-parity pass, not a released surface.

---

### 2026-11-03 - session: the rename lands (flowforge -> coreforge)

The member formerly called `flowforge` is now **coreforge** (govstruct PRD §16.5, the first proving case). The repo is `dhaupin/coreforge`, the site `coreforge.creadev.org`, the docs `docs.creadev.org/coreforge`. It is also a collision fix: npm `flowforge` is owned by an unrelated party, so the package could never publish under that name; `coreforge` is free on npm (404) and GitHub (404).

- **`site.config.js`** - the one identity source, swapped first: name, wordmark (`core`/`forge`), url, repo, docs block (host + baseurl `/coreforge`), nav, route meta. `npm run sync` then regenerated the derived surfaces (`docs/_config.yml`, `docs/freestruct.config.yml`, `web/public/robots.txt`, `web/public/site.webmanifest`), and `npm run template` re-tokenized `templates/site/` (43 files).
- **Living references** updated across `.github/workflows/*`, `lib/*`, `tests/*`, `web/scripts/*`, `web/src/*`, `docs/`, `AGENTS.md`, `README.md`, `DEPLOY.md`; `package.json` + `web/package.json` names (`coreforge`, `coreforge-site`) and both lockfiles regenerated.
- **Frozen receipts kept as written** - the earlier CHANGELOG sections, `MANIFEST.md`, this log's prior entries, `labs/prd-flowforge.md`, and code comments citing `flowforge#N` (issue citations are history). A comment describing the old `flowforge-logo.jpg` incident also stays - the census gate strips comments precisely because prose about the brand is not a hardcode.
- **Theme/scheme keys are protocol constants, not brand** (`site-theme`, `site-paint-scheme`), so they were left stable across the rebrand - the same rule site.config.js documents.
- **Verification:** `npm test` 71 pass / 0 fail; `npm run check` green (birth-gate, theme-parity, sync:check, template:check, BRAND-CENSUS PASS - 5 literals confined to site.config.js across 22 surfaces, action-pins PASS 14 refs); `npm run lint:docs` 6/6 PASS.
- **No version bump** (0.9.0 = 0.9.0); a rename pass, not a released surface.

---

### 2026-11-04 - session: the `create` CLI (Phase 2) + the docs-lane call

The shell's Phase 2 landed: the `coreforge` command exists, and the two tool-coupled CI lanes now have an adopter-safe stamp. Scope this session: the CLI (PRD 6), the template token gaps, the soft action-pin check, and the docs-lane topology call.

- **`bin/coreforge.mjs`** (new) - the five site verbs (`create` / `sync` / `build` / `check` / `doctor`) plus three release verbs (`verify-release` / `release-notes` / `lint-packs`) that forward to the `lib/` scripts the family's `publish.yml` calls. `create` fills every site-template token from a `site.json` (or flags), refuses a surviving `__TOKEN__` by name, and never clobbers. `doctor` is the load-bearing half: config + placeholder residue + derived-freshness + `check`, and generated green is never shipped.
- **`templates/adopter/`** (new) - the two CI lanes `create` stamps into an adopter (`test.yml`, `publish.yml`), wired to the installed tool. The site template excludes them because they call the `coreforge` package, not the dogfood's `lib/`.
- **`package.json`** - `bin.coreforge` added; `files` ships `bin/`; `js-yaml` moved devDeps -> deps (the birth-gate and `sync` parse YAML at runtime, so an adopter's install needs it). PRD 7 said "files tightens to bin/, lib/, templates/" - landed.
- **`lib/release-notes.cjs`** - root now `process.cwd()` (was `__dirname/..`), so an adopter's installed copy reads THEIR changelog. **`lib/verify-release.cjs`** - a `bin` is no longer treated as a loadable root (the new `bin` entry tripped the consumer load probe; a bin is proven by the `bin --version` leg).
- **`lib/check-action-pins.cjs`** - opt-in `--verify-tags`: resolve each `owner/repo@sha` and refuse a `# vN` comment whose tag does not point at that SHA (the setup-node `# v5`-vs-v7 class). Offline/unauthenticated it SKIPs by name. Live: 13/13 verified.
- **`docs/cli.md`** (new) + a nav row - the CLI reference. Copied VERBATIM (`lib/template.mjs` `VERBATIM` set): it is prose about the `coreforge` command, whose name is also the dogfood brand, so tokenizing it would rename the command in every stamped site. The brand census does not scan `.md` content, so the doc may name the tool freely.
- **`site.config.js`** - the comment citing `labs/prd-flowforge.md` (a stale filename an adopter would not have) now states the derivation model inline. This closes the last known template-leak residual.
- **Docs-lane topology - DECIDED (the user's call): leave it alone.** freestruct is the source of truth for the docs CONTENT; coreforge is the provider of a reusable docs LANE (`docs-build.yml` + `docs-deploy.yml`), consumed cross-repo by crashtest. The family runs two topologies on purpose: freestruct's `docs-lane.yml` (which others call) and coreforge's local reusable that calls itself. coreforge is not a docs-site consumer of freestruct's lane, so the crashtest-dogfood-leg blocker (freestruct's lane runs `crashtest run` unconditionally; coreforge ships no `crashtest.config.js`) never arises. No change; recorded so the next agent does not "fix" it.
- **Template token gaps - CLOSED.** The wordmark composite `__WORDMARK__` token (from the prior session) plus the `site.config.js` comment fix; `create`'s residue guard and the `VERBATIM` set leave no residual leak. `npm run template` green (52 files).
- **Receipts:** `npm test` 91 pass / 0 fail (7 CLI + 2 pin cases new); `npm run check` green (birth-gate 5 workflows / 14 pins, brand census, sync:check, template:check, theme parity, language); `npm run lint:docs` 6/6 PASS; a temp-dir `create` -> `sync` -> `doctor` round trip is PASS.
- **No version bump** (0.9.0 = 0.9.0). v1.0.0 is NOT cut - functional first, per the session constraint.

---

### 2026-11-04 - session: the docs-lane consolidation (coreforge delegates)

SUPERSEDES the "Docs-lane topology - DECIDED: leave it alone" note above. That note recorded the pre-consolidation call. Owner then chose the full consolidation: one docs lane, no drift. coreforge no longer ships a fork.

- **`.github/workflows/docs-build.yml` DELETED.** It was a fork of `dhaupin/freestruct`'s `docs-lane.yml` under a second name, and the two had drifted (ruby 3.2 vs 3.4, pagefind `latest` scrape vs npm pin, no `strict`, no crashtest gate). One lane now.
- **`.github/workflows/docs-deploy.yml`** - now a thin caller: `uses: dhaupin/freestruct/.github/workflows/docs-lane.yml@<sha>` with `ruby-version: '3.4'` (the Gemfile's bigdecimal note is a 3.4 fact) and `freestruct-version: '1.2.0'` (exact, never a range). The lane owns the runbook, the pinned tool installs, and the main-gated deploy job.
- **`templates/site/`** - no longer ships a forked lane (51 files, was 52). The stamped `docs-deploy.yml` is the same thin caller; an adopter gets one lane, not a copy. `tests/template.test.cjs` now ASSERTS the absence of `docs-build.yml` (the drift cannot come back through the template).
- **`lib/check-action-pins.cjs`** - the opt-in `--verify-tags` slug derivation now takes the first two path segments, so a cross-repo reusable ref (`owner/repo/.github/workflows/x.yml@sha`) resolves to the right repo (was `owner/repo/.github`, which would never resolve).
- **`lib/template.mjs` + `bin/coreforge.mjs`** - a `__LANE_REPO__` token (filled to `dhaupin/freestruct`) protects the fixed engine repo: without it the `__AUTHOR__` token rewrote `dhaupin` in the stamped caller and broke the ref for every adopter. `tests/cli.test.cjs` asserts the stamped caller names `dhaupin/freestruct` at a 40-hex SHA and carries no token.
- **Docs updated:** README (workflows + templates/site rows), DEPLOY.md section 2, AGENTS.md layout.
- **Receipts:** `npm test` 91 pass / 0 fail; `npm run check` green (birth-gate 4 workflows, 9 pins, reusable call verified); `npm run lint:docs` 6/6 PASS; `template:check` PASS (51 files); a `create` smoke test stamps the caller at `dhaupin/freestruct@<sha>` with no residue.
- **No version bump** (0.9.0 = 0.9.0); a workflow consolidation, not a released surface.


- **The pin guard now scans `action.yml` (2026-11-04 sweep).** The family pin guard (`scripts/check-action-pins.cjs`) scanned only `.github/workflows/`, so a floating `uses:` in a repo-root composite Action manifest went unseen. crashtest's `action.yml` (the gate other repos add) carried `actions/setup-node@v6` and `actions/upload-artifact@v6` plus a duplicated `default:` key; both are now pinned and the key is gone. The guard scans the manifest alongside the workflows, and its battery proves the new leg bites. Sweep finding; no version bump.


- **The docs lane went red on `main` - the config shape, not the links (2026-11-04 sweep).** The consolidation moved the family onto one reusable docs lane whose strict link check is on by default. coreforge and govstruct were the ONLY two repos whose generated `docs/freestruct.config.yml` baked the deploy path into `site.url` and omitted `basePath`; every other repo (eyestruct, monoforge, gistory, crashtest, packstruct, poststruct, prestruct) is origin-only + `basePath`. freestruct joins `site.url + basePath + slug` (engine/urls.js), so with no `basePath` the link checker resolved root-absolute `/coreforge/...` hrefs against the tree root and reported them missing: 12 false-positive broken links, build failed. Fix is one-source: `lib/sync.mjs` emits `site.url = docs.host`, `basePath = docs.baseurl`, `linkCheck: true`; the generated file follows; a new `tests/brand-contract.test.cjs` law (with a planted pre-fix fixture) proves the guard bites. Receipts: `npm test` 105/105, `npm run check` green. No version bump; v1.0.0 still held.


- **The second coreforge docs bug: nav `/cli/` vs `permalink: cli` (2026-11-04 sweep).** Once the basePath fix cut the false positives (12 -> 3), the strict gate surfaced a REAL broken link that the old `linkCheck: false` had hidden: `docs/_data/nav.yml` links `/cli/` (directory route) but `docs/cli.md` declared `permalink: cli`, which Jekyll resolves to `cli.html` (flat). freestruct's checker reads a trailing-slash href as a directory route (index first, then the .html sibling), so `/coreforge/cli/` was a true 404. Fix: `permalink: cli/` builds `cli/index.html`, matching the nav (the sibling `discussions/` was already correct). PROVEN against a real Jekyll build in docker: `permalink: cli` -> `_site/cli.html` (nav broken), `permalink: cli/` -> `_site/cli/index.html` (checkLinks 0 broken). Propagated to the VERBATIM template copy `templates/site/docs/cli.md`. New law in `tests/docs-frontmatter.test.cjs` holds every nav url to its page's route shape, with a planted mismatch fixture. Receipts: `npm test` 107/107, `npm run check` green.


- **The link gate's blind spot, family-wide: page-relative links (2026-11-04 sweep).** A crawl of every family docs site found 5 real broken links (freestruct's hits were code-sample false positives). Root cause, one shared blind spot across the link gates: a page-relative link (`./x`, `../x`) was resolved against the SOURCE tree, which always holds the file, so a served-broken link never bit. On a no-trailing-slash permalink page the browser reads `<baseurl>/foo` as a FILE and resolves the relative target one level off - a real 404 (gistory + poststruct `discussions` were the live cases; govstruct/monoforge had `permalink: discussions/`, so their relative links happened to resolve). The gates now refuse the relative shape by name (internal links are root-absolute). Hardened in `lib/gates/check-docs-links.cjs` (this repo - the gate ships to every adopter via `coreforge check`), plus the sibling copies in crashtest, poststruct, govstruct, monoforge, eyestruct, and packstruct, and gistory's `scripts/check-docs.mjs`. `tests/docs-links.test.cjs` (new) proves the leg bites (root-absolute passes, `./x` and `../x` refused, external untouched). Receipts: `npm test` 111/111, `npm run check` green, `npm run lint:docs` 6/6 PASS; the post-fix crawl is 237 pages / 0 broken.
- **packstruct's link gate had a copy-paste baseurl bug (2026-11-04 sweep).** `scripts/check-docs-links.cjs` was still checking `/prestruct/` permalinks and naming `/prestruct` in the failure message - a leftover from the prestruct port. Corrected to `/packstruct` (the real baseurl) as a named `SITE_PREFIX` constant, alongside the page-relative refusal above. Receipt: `npm run lint:docs` PASS (14 files).
- **The Ruby leg was two versions in one tree (2026-11-04 sweep).** `.github/workflows/test.yml` (and its `templates/adopter/` mirror) built docs on Ruby **3.2** while `docs-deploy.yml` and the Gemfile note run **3.4** (bigdecimal is a 3.4 bundled gem) - the exact drift the docs-lane consolidation removed, left stale in the battery. Both legs now build on 3.4, held by a new `tests/workflow-ruby-parity.test.cjs` law (every Ruby leg in the tree, dogfood + template, must declare ONE version). Receipts: `npm test` 111/111, `npm run check` green. No version bump; v1.0.0 still held.

- **Adopter hardening: the stamp leaked the shell's brand, shipped a stale tree, and baked the scheme-less docs host (2026-11-08).** Grafting the shell onto memstruct (a real adopter) surfaced four defects in `coreforge create` + the template - each one a thing a human had to fix by hand. Fixed at cause, each with a fixture that breaks it.

  1. **The stamp leaked coreforge's own brand art.** `templates/site/web/public/` shipped the dogfood's traced `icon.svg`, the PNG ladder, the OG card, and `brand/logo.jpg`; `web/scripts/brand-mark.json` shipped the dogfood's mark data. Binary art cannot be tokenized, so the copy pass carried it verbatim into every stamped site. Fix: `lib/template.mjs` now excludes the shell's art (`EXCLUDE_ART`) and treats a hand-kept NEUTRAL placeholder set (`HANDKEPT`: the placeholder `icon.svg`/PNGs/OG card/`brand-mark.json` committed in `templates/site/`) as its own class - never written, never pruned. A separation guard refuses a rebuild that made any placeholder byte-identical to the dogfood's. Fixtures: `tests/template.test.cjs` (the placeholder differs; a clobbered placeholder fails `template:check`).
  2. **`create` left a stale tree.** It stamped the surfaces but never ran `sync`, so a fresh stamp failed its own `doctor` on "derived surfaces are stale" - the adopter's first commit was red. Fix: `create` derives the surfaces itself (calls the same `sync` path), so create -> doctor is clean with no manual step. Fixture: `tests/cli.test.cjs` (create leaves a doctor-clean tree; the stale-derived law still bites via a hand-deleted generated file).
  3. **The scheme-less docs host baked the memstruct docs failure into every adopter.** `create` defaulted `docsHost` to `docs.creadev.org` (no scheme), so the generated `docs/_config.yml` `url` and `freestruct.config.yml` `site.url` were scheme-less - and the docs lane's strict link check reads a scheme-less `host/path` href as a RELATIVE path (the exact 3-link failure memstruct's staging push hit). Fix: the default now carries `https://`, and a new `lib/identity.mjs` validates `url`/`docs.host`/`docs.url`/`docs.baseurl`; both `create` (before it writes anything) and `sync` (on the committed config) refuse a malformed identity at cause. Fixtures: `tests/cli.test.cjs` (a scheme-less `docsHost` refuses before the stamp; `sync` refuses a scheme-less `docs.host`).
  4. **The fiction gate tripped on its own signature file when vendored.** The self-allow-list was path-keyed (`lib/gates/...`), but an adopter vendors the gates under `scripts/` - so the gate read its own `check-docs-style.cjs` signature line as a fiction hit (the false positive memstruct and crashtest both reported). Fix: the allow-list matches by BASENAME. Fixture: `tests/fiction-allow.test.cjs` (vendored under `scripts/` passes; a planted fiction line still bites).

  Receipts: `npm test` 126/126 (was 119; +7 new laws), `npm run check` green (sync:check, template:check, brand-census, pins, language all PASS). No version bump; v1.0.0 still held. Re-stamped a scratch adopter end-to-end: create (no manual sync) -> `doctor: 0 fail(s) - PASS`, docs `url` carries `https://`, art is the neutral placeholder, `brand/` absent.

- **The lander copy: "two sites" -> "every site" (2026-11-03 session).** The shell's hero, `site.config.js` tagline/description, and the README/DEPLOY/AGENTS headers all said "one repo, two sites" - a count that reads as a ceiling, not the derivation model the rig actually ships (one authored brand file fanning out to the landing, the docs, and whatever else an adopter adds). Copy pass only, no shape change: the H1 and tagline are now "one repo, every site: one brand file, zero drift" (keeping the old "zero drift" value prop), the lede spells out the one-file-to-every-surface flow, and the route meta description follows. `lib/template.mjs` regenerated `templates/site/` (41 files, `template:check` PASS), so a stamped site inherits the same wording.
- **`docs/cli.md` walked an adopter into the scheme-less docsHost trap (2026-11-03 session).** The quick-start `site.json` example carried `"docsHost": "docs.creadev.org"` - the exact value `lib/identity.mjs` now refuses, and the failure the 2026-11-08 adopter-hardening round was written to catch (a scheme-less host makes the docs lane read every internal link as relative). The example now carries `https://docs.creadev.org`; the docs head page was refreshed to the plural-site wording and now links the CLI page (root-absolute `/coreforge/cli/`, matching the link gate's rule). Propagated to the VERBATIM template copy. Receipts: `npm test` 126/126, `npm run check` green, `npm run lint:docs` 6/6 PASS, `web` build 3/3 prerender clean. No version bump; v1.0.0 still held.

- **The adopter hardening sweep: #48 / #49 / #47 / #35 / #36 (2026-11-10 session).** Five of the six open coreforge issues land together - three adopter-facing bugs the stamped tree rediscovered, the missing family arm, and the in-repo half of the rename.

  1. **#48 - the template `.gitignore` missed the in-tree Jekyll + pagefind products.** `npm run docs` builds IN-TREE (unlike the issue #22 scratch-copy recipe), so Jekyll drops `docs/.jekyll-cache/` + `docs/.jekyll-metadata` beside the source and pagefind drops `docs/pagefind/` - gamestruct had to add all four by hand to keep a local build from showing up as untracked noise. Fix: the root `.gitignore` and the generated `templates/site/.gitignore` carry the four lines. Fixture: `tests/template.test.cjs` (both trees must ignore them).
  2. **#49 - the docs-deploy caller missed `site.config.js`.** The docs identity (`docs/_config.yml`, `docs/freestruct.config.yml`) is DERIVED from `site.config.js`, so an identity-only edit is a real docs change - but the path filter named only `docs/**`, so it never fired unless the author also committed the regenerated files. Fix: the caller's `paths` now names `site.config.js` (and, in the dogfood, the sync entrypoint `lib/sync.mjs`). The stamped caller names ONLY `site.config.js` - an adopter syncs with the `coreforge sync` CLI, not a repo file, so `lib/template.mjs` gained a token that strips `'lib/sync.mjs', ` from the copy. Fixture: `tests/template.test.cjs` (the stamped caller triggers on `site.config.js` and never carries the dogfood sync path).
  3. **#47 - the docs-preview `PermissionError` trap.** A no-sudo sandbox with a ruby already on the box hits `Bundler::PermissionError` (Bundler defaulted to the SYSTEM gem dir) - DEPLOY.md §5 walked only the fully-unpacked-ruby path and never named the failure. Fix: §5 now leads with the `bundle config set --local path 'vendor/bundle'` one-liner (and the error text it cures), with the full recipe kept for the no-ruby case; the belt-and-suspenders list is updated to the new ignore block.
  4. **#35 - the eyestruct snapshot leg.** eyestruct 1.0.0 froze the contract and ships `eyestruct gate` (browserless, read-only over `labs/.eyes/`, exit 1 on unexplained drift), so the slot is no longer theater to wire. Fix: the dogfood battery (`test.yml`) and the stamped adopter battery carry an ARM-GATED eyestruct row (pinned `eyestruct@1.1.0`, gated on `labs/.eyes/manifest.yml` existing), so an unseeded site stays parked instead of fake-red. Canon is CI-cut (eyestruct's own ratify lane) - the push battery only refuses drift. `MANIFEST.md` gains the engine-pin row. Fixture: `tests/template.test.cjs` (both batteries carry the arm-gated leg).
  5. **#36 - the in-repo rename half.** The living surfaces were already `coreforge`; what remained was prose + citation drift: `MANIFEST.md`'s title (`# flowforge MANIFEST`) and its living-surface rows (`flowforge create`, `flowforge-theme` -> `site-theme`, `flowforge-paint-scheme` -> `site-paint-scheme`), the `flowforge#NN` issue citations in `test.yml` / `check-birth-gate.cjs` / `lint-packs.cjs` / `adopt-icons.mjs` / `census.test.cjs` -> `coreforge#NN`, and `check-birth-gate.cjs`'s stale `scripts/` path comment. Era rows (`labs/prd-flowforge.md`, the dated `2026-10-25 flowforge round` history) keep `flowforge` by design - lawful era wording, never rewritten. The YARD half (railyard `mounts/state.json` + the `railyard_ferry`) and the govstruct roster flip are cross-repo and tracked on railyard (see the sibling-issue note below).

  Receipts: `npm test` 129/129 (was 126; +3 new laws), `npm run check` green (birth-gate, theme-parity, sync:check, template:check 41 files, brand-census, action pins, prestruct pins, language), `npm run lint:docs` 6/6 PASS. No version bump; v1.0.0 still held.

---

### 2026-11-03 - session: breadcrumbs on (engine + this site)

Google Search Console showed the family's properties under a breadcrumbs enhancement with 0 results. Recon split the fleet: the docs sites run freestruct (auto BreadcrumbList since 1.1.0); the product sites run prestruct, whose `buildJsonLd()` is site-wide by contract and could never emit a per-route trail. prestruct gained engine-level `breadcrumb: true` (injectMeta already owns the route path); this repo turned the discovery surface on.

- `lib/sync.mjs` renders `breadcrumb: true` into every adopter's docs config (regenerated here, sync:check PASS); `web/ssr.config.js` + `templates/site/web/ssr.config.js` - `breadcrumb: true`.
- Receipts: docs config validates against the pinned engine; docs sync:check PASS where generated; prestruct's own `example/` build proves emission (BreadcrumbList on a sub-route, none on `/`).
- No version bump; a discovery-surface opt-in.

---

### 2026-11-10 - light mode by default (web + docs)

Owner directive: the family defaults to light. The product sites and docs sites shipped dark-first (a persisted `light` was the opt-in); now light is the first paint and a persisted `dark` theme is the opt-in. Shape: `<html>` pins `data-theme="light"`, the pre-paint bootstrap applies only a persisted `dark`, and the `theme-color` meta flips to the light paper. The CSS token blocks are untouched (the light block is already the second half of one set), so no palette, toggle handler, or gate changed.

- `web/index.html` - `<html data-theme="light">`; two-axis bootstrap applies a persisted `dark`; `theme-color` light (`#edf3f2`); `site.config.js` `defaultMode` dark -> light.
- `docs/_layouts/default.html` - `<html data-theme="light">`; bootstrap inverted; `color-scheme` `light dark`.
- `lib/sync.mjs` - the PWA manifest `background_color`/`theme_color` go light; regenerated (`sync:check` PASS).
- `templates/site/` - regenerated (`npm run template`), so a stamped site is light-first (`web/index.html`, `docs/_layouts/default.html`, `site.config.js`).
- Receipts: `npm test` 129/129; `npm run check` green (theme-parity, template:check, brand census, docs-lint).

---

### 2026-11-11 - the mobile nav fits the viewport

Owner report (mobile-first): the header overflowed the phone screen and the burger - the only menu control below 640px - sat off-screen. Measured at 390px (headless probe): `document.scrollWidth` 431 vs `clientWidth` 375; the burger at x=397..431. The right cluster (GitHub icon + paint-scheme select + theme switch + burger) needs ~200px against ~144px free after the wordmark.

- **Fix (`web/src/styles.css`, the 640px block).** The decorative badge hides, the gaps tighten (`.nav-inner` 22->8px, `.nav-right` 8->4px), and the wordmark may shrink (`.brand { min-width: 0; overflow: hidden; white-space: nowrap }`). Every control is kept; the row can always fit, so the burger is always reachable.
- **Receipts.** Rebuilt dist probed at 320/360/375/390/414px - no overflow at any width, burger on-screen, all controls present. `npm run check` green.
- **Fleet.** The same defect + fix landed in all 9 sites carrying the family shell (coreforge, crashtest, govstruct, monoforge, poststruct, eyestruct, packstruct, memstruct, gamestruct); coreforge's `templates/site/` carries the same block, so a stamped repo inherits it.

### 2026-11-12 - session: the release-readiness pass reaches the forge (publish metadata + stale bugs)

Owner-driven family release-readiness pass (bug/gap/edge/vuln). coreforge was swept alongside the ten siblings; the parent receipt lives in `dhaupin/railyard` (`CHANGELOG.md` + `labs/TASKS.md`).

- **Publish metadata gap (fixed).** `package.json` was published without `repository`, `homepage`, and `bugs` - the three fields every sibling carries. Added byte-for-byte the sibling shape (`repository` = `git+https://github.com/dhaupin/coreforge.git`; `homepage` = `https://github.com/dhaupin/coreforge#readme`; `bugs` = `https://github.com/dhaupin/coreforge/issues`, verified against monoforge/prestruct). JSON valid; `npm run check` green.
- **Issues #47/#48/#49 are already fixed in-tree (stale, not closed).** The three open `[bug]` issues were resolved by PR #54 (the adopter sweep, `fix: the adopter sweep - #47/#48/#49/#35/#36`) and recorded in `CHANGELOG.md`: #49 (docs-deploy `paths` names `site.config.js`; verified `templates/site/.github/workflows/docs-deploy.yml` line 34 + the dogfood caller), #48 (the template + root `.gitignore` carry `docs/.jekyll-cache/`, `docs/.jekyll-metadata`, `docs/pagefind/`, `docs/pagefind*`; verified both), #47 (DEPLOY.md §5 leads with `bundle config set --local path 'vendor/bundle'`; verified lines 78-79). Verified against the current tree - the issues should be closed with the PR #54 receipts.
- **Vuln/edge (clean).** `npm audit --omit=dev` = 0 vulnerabilities; `npm pack --dry-run` builds (150 files); actions 40-hex pinned (`lib/check-action-pins.cjs`); `npm test` exit=0.
- **No version bump** (0.9.0). **Hard constraint held.**

### 2026-11-12 - session: the Dependabot flow lands (railyard#31)

- **Change.** Added `.github/dependabot.yml` (weekly Monday, grouped minor/patch, majors alone, plus the `github-actions` ecosystem). npm directories `/`, `/web`.
- **Shape (receipt).** `dhaupin/creadev` PR #38 (`fca49c6`); the family-wide rollout is tracked on `dhaupin/railyard#31`.
- **Guard.** railyard's `scripts/check-dependabot.cjs` (the shape) + `scripts/check-dependabot.test.cjs` (it bites), wired into railyard CI.
- **No version bump.**

### 2026-11-12 - session: the v1.0.0 cut

The family release-readiness pass (owner-driven). This repo's first stable cut:

- **Version.** `0.9.0 -> 1.0.0` (package.json + web/package.json + the README Status line - all held by the version-truth census leg). The shell's identity phase is the story: one `site.config.js`, the `sync` verb that fans it out, and the brand census that proves no literal hid.
- **Changelog.** `## [Unreleased] - staging (2026-10-29)` cut to `## [1.0.0] - 2026-11-12`; entries stay verbatim.
- **Announcement.** `docs/discussions/announcing-v1.0.0.md` + the first index row.
- **Release.** Branch -> PR -> `staging` -> PR -> `main`, then the `v1.0.0` tag drives the OIDC ladder.

---

### 2026-11-13 - session: the /web family matrix (React 19 + Vite 8, prestruct ^1.5.0)

Unblocked by prestruct 1.5.0 (it widened its peer ceilings `react`/`react-dom` `>=18 <20`, `vite` `>=5 <9` after the example-lane bake proved React 19 + vite 8). This repo's own landing site moves onto the matrix.

- **web/package.json.** `react`/`react-dom` `-> ^19.3.1`, `vite` `-> ^8.3.7`, `@vitejs/plugin-react` `-> ^6.3.0`, `prestruct` `-> ^1.5.0`; `engines.node >=20.19` (vite 8's floor).
- **web/vite.config.js.** `manualChunks` is a FUNCTION (the object form vite <=7 accepted is rejected by rolldown); `minify: 'esbuild'` dropped (esbuild unbundled, oxc default).
- **Proof.** The site bakes 3/3 pages, audit 0 failures, on the new matrix; the repo's own battery + `check` stay green.
- **No version bump** (the repo's own landing site, not the shipped surface; the crashtest `deps: web toolchain` precedent).


---

### 2026-11-13 (cont.) - the release post was invisible to the sitemap (permalink shape)

`docs/discussions/announcing-v1.0.0.md` carried a dotted, slashless permalink; Jekyll emits the page extensionless (Ruby reads the `.0` as a file extension) and freestruct's `.html`/`.htm` scanner never sees it - no sitemap `<loc>`, no og/canonical, though the page serves 200. The post was absent from the live sitemap. Fix: trailing-slash the permalink; correct the index's "staged for the v1.0.0 tag" marker (1.0.0 is on npm, 2026-11-13). Two biting tests in `tests/docs-post-permalinks.test.cjs`. Ported from eyestruct.

---

### 2026-11-14 - session: the npm link parity pass

Every family project publishes to npm; the project's own surfaces did not always say so. This session closes that gap and holds it with a test.

- **Identity.** `site.config.js` gains `npm` (the published URL), and the landing nav gains an `npm` entry beside GitHub.
- **Derivation.** `lib/sync.mjs` emits `npm_url` into the generated `docs/_config.yml`; the docs footer renders `{{ site.npm_url }}`. The brand census gate stays happy - the URL is authored once, not hardcoded in the layout.
- **Proof.** `tests/npm-parity.test.cjs` proves the url matches `package.json`, that sync fans it into the docs config, that the footer renders it, and that the landing nav carries it. Proven to bite (removing the footer line reds the test).
- **Template.** `npm run sync` + `npm run template` regenerated; `check` green, battery 135/135.
- **No version bump** (the repo's own surfaces, not the shipped package's behavior).

---

### 2026-11-14 (cont.) - session: the coreforge real lander (+ the npm token fix)

Owner directive: coreforge's landing was a placeholder; build the real lander (what it does, why it is useful, who needs it, what it works with). Done, plus a latent bug the work surfaced.

- **The lander.** `web/src/pages/Home.jsx` is now a full pitch (hero + thesis band + four audience cards + a why-it-is-needed table + the five CLI verbs + a four-step on-ramp + six adoption reasons + an ecosystem band). Shape transcribed from gamestruct's lander; copy is coreforge's own, every claim pointing at a receipt. `web/src/styles.css` gained the lander classes (`.section-title`, `.chips`, `.band*`, the inline-code chip) - the same additive delta gamestruct carries.
- **The landing is a hand-kept template placeholder now.** `lib/template.mjs` adds `web/src/pages/Home.jsx` to `HANDKEPT` (the brand-art pattern): the dogfood's landing is coreforge's marketing, which the token pass cannot strip, so the template keeps the NEUTRAL placeholder instead. The separation guard is generalized; the biting fixture covers the landing.
- **Latent bug found + fixed.** The parity pass tokenized `site.npm` into `package__DOCS_BASEURL__`, coupling the published package name to the docs baseurl (invisible because both are `/coreforge` in the dogfood). A `__NPM_URL__` token + an `npm` answer decouple them; `tests/cli.test.cjs` proves it and bites when reverted.
- **Receipts.** 137/137 tests, `check` green (census, sync, template, pins, language), `lint:docs` green, web build 3/3 prerender, audit clean. The lander was rendered and read back in a browser to confirm every section.
- **Still owed.** Push the branch + open the PR (holding for the owner's go-ahead).

### 2026-12-02 - session: the eyestruct pin moves to 1.4.0

- **What moved.** The arm-gated `eyestruct gate` row in `.github/workflows/test.yml` and `templates/adopter/.github/workflows/test.yml` installs `eyestruct@1.4.0` (was `1.1.0`); `MANIFEST.md` names the same pin, and `tests/template.test.cjs` asserts both workflows.
- **Why it is safe.** 1.4.0 is additive; the gate stays browserless and read-only, and the row is still arm-gated on `labs/.eyes/manifest.yml`.
- **Gates.** `npm test` and `npm run check` green.

### 2026-12-02 - session: Agent time adopted

- `AGENTS.md` carries the Agent time policy (railyard#125) near the top, before Layout. Prose policy, not a battery check.
- Gates: `npm run check` green.

---

### 2026-12-05 - coreforge 1.1.7/1.1.8, the civic-bestiary adoption, and the shell-contracts PRD

- **1.1.7 (content-site extension)** - six site-owned hooks (`web/src/pages/routes.jsx`, `nav.js`, `shell.jsx`, `seo.js`, `web/src/pages.css`, `web/head.html`) wired through AppLayout/Nav/Footer/main/vite/ssr; the ownership contract keeps `update` off them. Tagged `v1.1.7`, npm 1.1.7, release published, publish/release/verify green. 169 tests.
- **1.1.8 (content-site patch)** - `update` creates a missing docs tree; `web/ssr.config.js` honors a site's full `seo.js` route list. Tagged `v1.1.8`, npm 1.1.8, release published. 170 tests.
- **civic-bestiary** - adopted onto 1.1.8: shell swapped, the custom surface moved to the six hooks, four schemes with `bestiary` default, the family suite launcher, the docs site written (how to use / how it works / taxonomy / contributing), the Action refs pinned, `.coreforge/updates` cleared. `build`/`check`/`verify` exit 0; the fiction-signature gate is the one open doctor failure (the site's satirical LEXICON/data).
- **railyard** - family pack gains civic-bestiary (product, proprietary, order 28) + compliance; pack 1.0.4 (29 members); coreforge ledger 1.1.8 / 14 versions; `check-railyard`/`check-npm-tracking`/`check-action-pins` PASS.
- **New PRD** - [prd-shell-contracts.md](./prd-shell-contracts.md): the content-agnostic pass. The model is a host with four contracts (identity/theme/layout/content) plus mount and build; the tiers are T0 config, T1 theme pack (visual-only), T2 hooks, T3 layout kit (frame), T4 profile, plus docs-only/headless for outside users. Alt install paths = `site.config.mount` (root/subpath/embed); multi-mount (monoforge/railyard) is deferred. The open decisions are in section 20; no new coreforge version is cut until the rounds land.

### 2026-12-05 - sibling parity + cut readiness (before R0)

- Added `prd-shell-contracts.md` sections 12a (sibling parity) and 19a (cut readiness + the 10-minute red flags).
- Receipts: prestruct 1.6.0 has no `basePath` (the web lane); freestruct 1.5.0 has it (the docs lane). monoforge already has a profile model (`monoforge` + `monoforge-headless`, chained, `templates.mjs --list/--resolve`). railyard's `family.json` declares the `apps.json`/`AppsMenu`/docs surfaces, and the coreforge `site.config.apps` is a hand-copy (20) of a 29-member roster.
- Decision: parity before R0 - prestruct basePath, one `apps` source, the monoforge profile reuse, the railyard family/profile consumption, the freestruct/poststruct/eyestruct parity, then the contract tests.

### 2026-12-05 - the forgotten pass + reusable agents

- Added `prd-shell-contracts.md` section 23 (the operational gaps: config schema/migration, pack/profile resolution, the create/update/sync/doctor keys, docs off/headless, apps generation, existing-site migration, tests/fixtures, docs, outside users, gates, rollback, the red flags).
- Added three reusable project agents under `.agents/agents/`: `agent-alpha` (coreforge shell contracts), `agent-beta` (family parity/adoption), `agent-gamma` (cut readiness/release). They are file-based, so they are scanned at the next conversation start; the orchestrator can delegate by name.

### 2026-12-05 - 1.2.0 release plan + R0 contract tests (agent-alpha)

- The content-agnostic pass is a **1.2.0** (minor: new contracts), not a 1.1.9 patch. PRD, TASKS, and the agents updated.
- R0 (agent-alpha): `tests/contracts.test.cjs` pins the six 1.2.0 shapes - pages-out, theme pack, mount, build lifecycle, route table, docs surface. They fail on 1.1.8 by design (6/6 red); R1-R7 make them green. The test is the design.
- Agents are in `.agents/agents/` (`agent-alpha`, `agent-beta`, `agent-gamma`); used manually this session (alpha for R0). Next: beta P1 (prestruct `basePath`) + P2 (the one `apps` source); alpha R1 (theme pack); gamma the cut-readiness harness.

### 2026-12-05 - P1 finding (agent-beta): prestruct already does alt paths

- prestruct 1.6.0 needs **no `basePath` code change**: `baseUrlOf(siteUrl)` keeps the path and feeds the canonical, sitemap, 404, and llms. The coreforge `mount` maps to `siteUrl = site.url + mount.path` plus the `vite base`; the docs lane keeps freestruct's `basePath`. The 1.2.0 mount fixture proves the mapping. This removes the prestruct re-cut risk.

### 2026-12-05 - the 1.2.0 dry run: three white-label defects, cut prep (agent-alpha, continued)

- Rescued the uncommitted R0-R7 work from the previous sandbox as `wip/coreforge-1.2.0` (it had never been committed there); 189 tests and every gate green on arrival.
- Dry ran the package: 112 files, top level `bin lib packs templates` + the six documents, and no `site.config.js`, `web/`, `docs/`, `labs/`, `tests/`, or `.github/`. A `create` from the packed tarball is doctor-clean, and `coreforge build` now runs the lifecycle end to end (prerender 3/3, prestruct audit clean, PERF 133KB/200KB JS).
- Three defects the dry run caught, all fixed:
  1. **The template shipped the 20-app family roster.** The 1.0.2 contract was the empty template; the behavior had flipped and `apps-menu.test.cjs` was retitled around it. The template now ships `apps: []`, `sync` writes `apps: []`, and the generator lost its roster exemption so a family name in a generated file fails the template build.
  2. **The adopter build never ran the lifecycle.** `templates/adopter/package.json` had `build: npm run build --prefix web` and no `build:web`. Now `build: coreforge build` plus `build:web`/`build:verify`; `coreforge build` delegates to `lib/build.mjs`; `update` migrates the exact old script and keeps a site-owned one.
  3. **`docsHost` hardcoded the family host.** It now derives `https://docs.<domain>` from the site URL (a leading `www.` stripped) unless the answers name one. CLI help and `docs/cli.md` use `acme.example.com`; the `web/index.html` comment lost the family host.
- Cut prep: 1.2.0 across `package.json`, `web/package.json`, and the lock; the `[1.2.0]` changelog section (the `[Unreleased]` arc was empty, so it is authored from the rounds); the README status line; `announcing-v1.2.0.md` with its index row marked "staged pending npm".
- Open: the tag (owner gate); the railyard ledger bump (1.1.8/14 now, 1.2.0 after publish); the dogfood's `.coreforge/stamp.json` still reads 1.1.8 (doctor notices, does not fail); the provenance comments in the shipped templates (`dependabot.yml`, `publish.yml`, the bestiary CSS note) still name the family - receipts, not identity leaks.

### 2026-12-05 - the v1.2.0 cut, then the lane fix (the poll, in minutes)

- Cut v1.2.0: tag on `0916e82`, npm 1.2.0 with provenance, GH release marked Latest. The first run red-flagged the release job: the registry served the packument while the tarball CDN 404'd for about seven minutes, so the 60x5s poll expired and the verify leg refused ("nothing verified"). The served tarball was attached and the two failed jobs re-ran green; both ladders VERIFIED (npm sha512 == integrity, GH asset byte-identical, source tarball zero-drift).
- The lane fix, chosen for runner minutes rather than patience: the publish job packs the bytes it just published (`npm pack` is byte-deterministic - proven twice here) and uploads them as an artifact; the release job attaches them with no registry read at all. The verify leg keeps the receipt (asset sha512 == registry integrity) and polls the tarball download in its own shorter window (20x6s, `VERIFY_RELEASE_TARBALL_ATTEMPTS`) before failing with the remedy named. Happy path costs about eight seconds of artifact I/O; a lag day costs at most two minutes instead of six, and a re-run is nine seconds.
- The same repair landed in `templates/adopter/.github/workflows/publish.yml` - the lane is hand-copied, not generated, so the shell fix alone would have left every stamped site polling. `tests/release-verify.test.cjs` now pins both copies: artifact attach present, registry poll absent. `.github/workflows/publish.yml` is shell-owned, so `coreforge update` hands the fix to existing sites (confirmed against a stamped tree: `updated: .github/workflows/publish.yml`).
- `DEPLOY.md`'s retry ritual was wrong (it claimed the workflow cannot re-run a failed run); it now names `gh run rerun <id> --failed` and the verify-only dispatch.
- Open: railyard's ledger (coreforge 1.1.8/14) moves to 1.2.0/15 with the 1.3.0 bump.

### 2026-12-05 - R1: the scale (a theme is a design language, not a palette)

- The pack carries the non-color scale now: `--space-1..27`, `--radius-1..8`, `--text-1..20`, five leadings, three z levels, two durations, `--ease-out`, `--measure`. The steps are census-derived from the layout's own values, so the tokenization is lossless by construction - verified declaration by declaration (570 of 570 resolve to the old value; the only textual delta is `.25s` vs `0.25s`).
- Three gates, each with a fixture that breaks it (`tests/theme-scale.test.cjs`): `theme:check` now requires every scale token the layout reads; `check-tokens` refuses a literal in a declaration a theme owns; `check-contrast` asserts AA in all 8 surfaces. The contrast gate paid for itself on the first run - golden hour's light accent was 4.09:1 and its button text 3.91:1; the accent is now `#96620a` with white button text (5.19:1).
- Deliberate scope calls: the scale is census-derived rather than normalized to a 4px grid, so the dogfood is pixel-identical (a normalization is a design decision for the owner, not a side effect of tokenizing). Widths, heights, icon sizes, and breakpoints stay literal - they are not rhythm, and a custom property cannot cross into a media query. Shadows are not declared because nothing casts one yet; the coverage law is "the pack declares what the layout reads", not a fixed list.
- The lane gate landed alongside: `check-release-lane` holds the shell workflow and the stamped template to one shape, and `check-action-pins` now scans `templates/*/.github/workflows` (24 refs, 8 workflows). That is the durable half of the v1.2.0 poll fix.
- Next: R2 (the field system + `check-forms`), then R3-R10 per `labs/prd-theme-layer.md`.

### 2026-12-05 - R2: the field system

- `.field`/`.field__control`/`.control` + base `input`/`select`/`textarea`, `:focus-visible`, `:user-invalid`, `:disabled`, `fieldset`/`legend`, `.form-grid`. All scale-tokenized (`check-tokens` covers 206 declarations now).
- `check-forms` + `tests/forms.test.cjs`: a control must carry a class `styles.css` declares (the field system, or the paint-scheme select's own class). Hidden inputs exempt. The live tree passes on the scheme switch alone.
- Next: R3 (loading/empty + `check-feedback`), R4 (overlays), R5 (media), R7 (a11y), R8 (docs parity), R9 (registry), R10 (docs generation). R6 (tooltip/icons) is out of scope this pass by owner call.

### 2026-12-05 - R3: loading, progress, and empty

- `Feedback.jsx`: Spinner/Skeleton/Progress/Empty, each self-announcing (`role="status"`/`progressbar` + label), stateless and SSR-safe; CSS reads the scale and carries a reduced-motion guard.
- `check-feedback` + `tests/feedback.test.cjs` (silent primitive, hand-rolled class, registry import).
- Next: R4 (overlays + focus trap), R5 (media), R7 (a11y), R8 (docs parity), R9 (registry), R10 (docs generation).

### 2026-12-05 - R4: overlays

- `Overlay.jsx`: Dialog (modal, labelled, Tab trap, Escape, scroll lock, focus return), Toast (announced), Popover (disclosure + Escape + outside press + focus return). Pack gains `--shadow-1` and `--scrim` in both halves.
- The apps menu is now a Popover; its inline `<style>` (radius/padding/z/shadow literals) moved into `styles.css` and is tokenized. Prerender verified: `web/dist/index.html` carries the popover markup and the apps links.
- `check-overlays` + `tests/overlays.test.cjs` (five contract removals + the inline-style leg).
- Next: R5 (media), R7 (a11y/utility), R8 (docs parity), R9 (registry), R10 (docs generation).

### 2026-12-05 - R7: a11y and utilities

- `AppLayout.jsx`: `<a class="skip-link" href="#main">` is the first stop; `<main id="main">`. Verified in `web/dist/index.html`.
- `styles.css`: `.skip-link`, `.sr-only`, `::selection`, scrollbar tokens, one global `prefers-reduced-motion` guard (the per-primitive R3 guard folded into it), `forced-colors`, `print`.
- `check-a11y` + `tests/a11y.test.cjs` (6 fixtures: skip link, target, sr-only, guard present, guard resets both, and the live tree).
- R5 (media) deliberately not done in this pass: the dogfood ships no video/audio/iframe, so a media contract would be dead CSS until a site needs it; it is independent of the rest and can land any time. R8/R9/R10 remain (docs-lane parity, the pack/kit registry, docs generation) - the three are the coupled ones and want their own session.

### 2026-12-05 - the half-commented head (found by the owner)

- Symptom: every baked page showed `by vite.config.js. Site-owned: ... -->` as text right after `</head>`.
- Cause: `web/head.html`'s comment contained the literal `</head>`. `web/vite.config.js` injects head.html before `</head>` (fine), then prestruct's `inject-brand.js` does `html.replace('</head>', ...)` (lines 316 and 445) - the FIRST occurrence, which was now inside that comment. The injected block landed inside the comment; its own `<!-- Open Graph -->` closer then ended the outer comment early, so the head closed at the literal `</head>` inside the comment and the rest (`by vite.config.js.`, `Site-owned: ...`, `-->`) became body text - the visible garbage. `deploy-id` was swallowed; the OG block survived only because of that accidental closer. The SEO audit passed throughout: every tag was still there as bytes. Every coreforge-stamped site whose head.html carried the same shipped comment had the same bug.
- Fix here: reword the comment (dogfood + template), rebuild, verified all 4 pages: comments balanced, no leak, `og:title`/`ld+json` outside comments. `lib/gates/check-head.cjs` + `tests/head.test.cjs` (the broken shape is the fixture), wired into `lib/build.mjs`, CI's web build, and `check`.
- For the engine (not forked here, house rule 1): `prestruct/engine/scripts/inject-brand.js` should anchor at the `</head>` that closes the real head - skip occurrences inside comments - instead of the first byte match. Two call sites.

### 2026-12-05 - R5 media, R6 tooltip + icons

- `web/src/components/Media.jsx` (AspectBox/Figure/Video/Audio/Embed), `Tooltip.jsx` (hover + focus + Escape, described not labelled), `Icon.jsx` (7 names, sizes off `--icon-*`).
- CSS: `.media*`, `.fig*`, `.tooltip*`, `.icon*`; the pack gained `--z-tooltip`, `--measure-tight`, `--icon-sm|md|lg`.
- Gates: `check-media` (frame classes + no bare embed on a surface), `check-icons` (name resolves, raw svg is hidden or named). `tests/media-icons.test.cjs` 7/7.
- Note: `check-theme-pack` failed on the first run for the missing `--z-tooltip` - the pack gate earning its keep.

### 2026-12-05 - the style guide (web + docs)

- `web/src/pages/Kit.jsx` at `/kit`: swatches, type ramp, buttons/chips, the field system, feedback, dialog/toast/popover, media frames, tooltips, the icon row. Registered in `routes.jsx`, `site.config.js` (route + nav), so the sitemap and prerender pick it up.
- `docs/theme.md` at `/theme/`: the scales table, the primitives-with-gates table, and why the gates read source. Linked from `docs/_data/nav.yml` under Reference.
- Both brand-neutral on purpose: the template inherits the page, the route, the nav row, and the docs page (55 template files).
- Two gates caught real gaps while writing it: `check-theme-pack` (`--space-40` does not exist; used `--space-22`) and `check-forms` (bare checkboxes -> `field__check-input`, and the 16px literal became `--space-12`).
- `docs-links` refuses a `/kit/` link in a stamped tree (no built web target there), so the docs page names the route in prose instead. If a future gate teaches docs-links the web routes, the link can come back.

### 2026-12-05 - poststruct wired; what it does and does not catch

- `lib/gates/check-shipped.cjs` + `tests/shipped.test.cjs` (3/3). Wired into `lib/build.mjs`, the `check` chain, and `.github/workflows/test.yml` (install pinned `poststruct@1.3.2` after the web build).
- **It found two real defects in the new `/kit` page immediately**: a second `<h1>` (the type ramp) and an `<a href="#type">` with no target. Both fixed.
- **It does NOT catch the head-comment leak.** Verified by re-introducing the exact leaked text after `</head>` in a copy of `web/dist`: the audit still passed. poststruct audits metadata and structure; stray body text is invisible to it. The class is held by `check-head.cjs` (source, already wired) and would be caught by eyestruct (pixels).
- Found, not taken: `og:image:width/height/alt` are absent on every page (prestruct and poststruct both warn). The fix is the `ogImage` object form in the `web/ssr.config.js` generator, plus real dims from `web/public/og-image.png`. Left for a deliberate pass because it touches the identity surface and the template.

### 2026-12-05 - eyestruct canon cut (the visual net)

- `labs/.eyes/`: manifest (5 routes, desktop-1280, pin `system-chromium-156.0.8078.108`), ledger (1 adopt wave + 5 ratify rows), 5 baselines (272K).
- The flow that actually works, in order: `walk --serve web/dist` -> move each candidate to `<route>/<view>/current.png` -> `adopt <route>/<view>/current.png ... --wave --note "..."` -> `ratify --serve web/dist`. `adopt` takes EYES-RELATIVE artifact paths (`home/desktop-1280/current.png`), never slot names and never `labs/.eyes/...` - both mistakes produce a dangling row the gate then refuses.
- `ratify` reproduced all 5 slots byte-identical. `gate`: 5 artifacts, 6 rows, clean.
- Captures need a browser: `EYESTRUCT_BROWSER=/usr/bin/chromium` (chromium 156 is in the container; eyestruct's own clone needed `npm install` for puppeteer-core). The gate does not.
- **Finding: `prefers-color-scheme` does nothing.** light and dark captures are byte-identical (md5 `4712952b...` on home). The four schemes are class-driven off the ThemeSwitch, and no CSS reads the OS preference. So the manifest carries one theme row per route; when the shell honors the preference, add the dark rows and cut again.
- CI: the eyestruct slot is armed (pin 1.4.0 -> 1.5.0, the version that cut the canon; `if:` guards removed).

### 2026-12-08 - v1.3.2: the voice gate

- **`--max-warnings 0` in the shipped-tree gate.** 1.3.1 armed the prose pack, whose rules report at `warn`; nothing held the backlog at zero. poststruct 1.5.0 added the budget, and the gate spends it and prints it: `SHIPPED: prose pack armed from ... (max-warnings 0)`.
- **The flag rides on a version check, not on the pin.** An older poststruct reads `--max-warnings 0` as `audit <dir> --max-warnings` with `0` as the directory, so the gate parses the resolved tool's `package.json` and passes the flag only at `>= 1.5.0`. Verified both paths: 1.4.1 installed (flag omitted, PASS), 1.5.0 installed (flag passed, PASS).
- **A repo config merges instead of being replaced.** `poststruct.config.json` at the repo root keeps its `checks`, `language`, and `scope`; the family pack is appended to its `packs`. Demote by id, not by budget - a raised budget hides every other regression with it.
- **The fixture proves the budget both ways.** `tests/shipped.test.cjs` copies the live `web/dist`, injects `We actually shipped it.`, and asserts rc 1 with `1 warning(s) over the --max-warnings budget of 0`; the same tree at `--max-warnings 1` passes. A lone-page fixture was tried first and failed for missing sitemap/404 - the copy is what makes the assertion about the budget and nothing else.
- **The adopter template arms the pack.** The step writes `poststruct.config.json` inside the run (never a committed path that dangles before `npm install`), installs `poststruct@1.5.0`, and audits at zero. Its comment had said "PINNED to npm 1.3.2" for two releases after the pin moved.
- **Stale pin in prose, fixed:** the gate's SKIP message hardcoded `poststruct@1.3.2`; it reads the pin from `package.json` now.
- Gates: `npm test` green, `npm run check` green (census, sync:check, template:check, shipped with the budget), `npm run lint:docs` green.

### 2026-12-08 - the toolchain bump (four dependabot PRs, one pinned commit)

- **Four PRs, one commit.** #130 (github-actions group), #131 (upload-artifact), #133 (download-artifact) all edit `publish.yml`, and #132 (plugin-react) cannot pass alone. Landed as #134 -> staging, #135 -> main (`b1d7342`); the four are closed pointing at #134.
- **The majors are runtime, not input.** upload-artifact v7 = Node 24 + opt-in direct uploads; download-artifact v8 = Node 24, ESM, and a digest mismatch now *errors*. This tree passes `name`/`path`/`if-no-files-found`/`retention-days` and reads the artifact back by name, so no surface moved. v8's digest default is the posture the release lane already wants.
- **#132 was red for a reason worth keeping.** `templates/site/` carries a copy of `web/package.json`, so a dependency bump that skips `npm run template` reds `template:check`. That is the gate working: a stamped site must not ship a different dep set than the shell.
- **The docs-lane comment was a lie that could never age true.** The ref was pinned at `733c0fe` - the freestruct **v1.5.0** tag - but commented `# main`. `check-action-pins --verify-tags` resolves a comment as a ref, so `# main` fails the moment main moves (it had, to `c87c144`). The comment names the tag now.
- **MANIFEST.md's action row was stale before this PR**: it named `upload-pages-artifact` and `deploy-pages`, which left the tree when docs-deploy became a thin caller of the one freestruct lane, and `ruby/setup-ruby` v1.335.0 while the workflow carried v1.345.0. Derived from the tree now, in the same commit as the bump (house rule 4).
- Gates: `npm test`, `npm run check`, `npm run lint:docs`, `npm run template:check`, `check-action-pins --verify-tags` (22 tags verified against upstream), and a full `web` build.

### 2026-12-08 - the audit pass (five dimensions, one gate)

Asked for a sweep before the next tag. Ran it as five lenses; the findings that mattered were all in one place - the receipts that are hand-kept.

- **Gap: the pin table had drifted from every engine it named.** `packstruct` said 1.1.0 (lane: 1.1.4), `eyestruct` 1.4.0 (lane: 1.5.0), `freestruct` 1.3.0 (lane: 1.5.0), `crashtest` 1.3.0 while the **adopter template** installed 1.4.0, and `poststruct` had no row at all. House rule 4 has said "bumps move this row in the same commit" since the table existed; nothing read the table, so it rotted through four releases. That is the second time this class was caught by hand (the setup-ruby row was stale at the v1.3.2 cut), so per rule 3 it becomes a gate: `lib/gates/check-manifest-pins.cjs`.
- **The gate checks both failure shapes, because they fail differently.** Table-vs-lane means the receipt lies about what CI runs. Lane-vs-lane means the dogfood passes while every stamped site gets a different engine - the exact shape `crashtest 1.3.0 / 1.4.0` had. Six fixtures in `tests/manifest-pins.test.cjs`: agreeing passes, stale row names `MANIFEST.md:3 ... test.yml:5`, split lanes name both files, orphan install, orphan row, and a stamped site with no MANIFEST.md **skips** (empty = vacuous green, the battery's own posture - `create` writes no pin table, and the first run of the gate proved that by failing three `create` round-trip tests).
- **Stability: two lanes stacked runs.** `test.yml` and `publish.yml` had no `concurrency:`. test now cancels a superseded run on the same ref; publish serializes per ref and **never cancels** - a release killed halfway leaves a tag with no release object, and the verify leg would then judge a half-finished cut.
- **Clean, with receipts:** `npm audit` 0/0 in both halves; every Action SHA-pinned, 22 tags verified against upstream; `permissions:` declared on all four lanes; zero `${{ }}` inside any `run:` block; zero network, wall-clock, or randomness in the test suite; all 32 gates carry a test reference; `npm pack` carries no `dist/`, `_site/`, `.map`, or `.env`; no stale `1.x.y` literal in `lib/` or `templates/`.
- **The dogfood's stamp is four releases stale, and the fix is one command.** `.coreforge/stamp.json` says `1.1.8`, so `coreforge doctor` on its own tree advises `coreforge update` every run, and that update reports 24 "conflicts" - the shell's own evolution, indistinguishable from site edits - then writes nothing. Measured, not guessed: `update --adopt` on a copy of the tree writes a baseline at 1.3.2 and the next `--check` says **"up to date"**, zero conflicts. That works because `--adopt` hashes the template files filled with this site's identity, and the dogfood IS the tree the template is generated from, so the filled bytes equal the tree's bytes; files outside the template set are not in the stamp and never compared. So the honest fix is to refresh the receipt in the version-bump commit of each cut (after `npm run template`), which is also the verb doctor itself recommends when a stamp is missing. Not applied here: it belongs with the bump, not with a gate PR.
- **Correction to the 2026-12-05 entry above:** `og:image:width/height/alt` are NOT absent. `web/ssr.config.js` carries the `ogImage` object form (1200x630, alt from name + tagline) and the current `web/dist/index.html` emits all five tags. That entry said "found, not taken" and the fix landed the next day; this log line was read as still-open during the audit and was wrong. The tree wins, the doc moves.
- Gates after the pass: `npm test` 290/290, `npm run check`, `template:check` (58 files), `lint:docs`, `check-action-pins --verify-tags`.

### 2026-12-08 - the dogfood receipt (fix A, and the gate that keeps it)

- **Took fix A, not B.** Refresh the dogfood's own stamp at each cut instead of teaching `doctor` to ignore a stale one. Measured first, on a copy of the tree: `update --adopt` writes a baseline at 1.3.2, the next `--check` says **"up to date"**, zero conflicts. `--adopt` hashes the template bytes filled with this site's identity, and the dogfood is the tree `templates/site/` is generated from, so the filled bytes ARE the tree's bytes; files outside the template set (brand art, labs, tests) are not in the stamp and are never compared. The earlier guess that hand-kept files would still read as conflicts was wrong.
- **Refreshed now at 1.3.2** (80 files, was 30 at 1.1.8). `doctor` no longer prints the UPDATE line, and `update --check` reports "up to date".
- **Order matters:** `npm run template` first, then `update --adopt` - adopt reads the template dir, so a stale template writes stale hashes.
- **`lib/gates/check-stamp-receipt.cjs` is the memory.** Fails when `stamp.coreforge` != `package.json` version (naming both and the remedy), fails when the shell carries no receipt at all, and skips a tree with no `MANIFEST.md` (a stamped site's receipt is between it and its own update). Four fixtures. Wired into `npm run check` and `doctor`.
- **Protocol line added** to AGENTS.md: a release now = bump both + README Status + CHANGELOG + refresh the receipt + tag.
- No cut: the owner is holding for another coreforge version. `[Unreleased]` carries the toolchain bump, the manifest-pin gate, the concurrency change, and this.

### 2026-12-08 - the prose cruise (docs, web, root, labs)

Asked to sweep the prose surfaces for fiction, gaps, and drift, so the tree reads as 1.3.2 everywhere rather than as whatever release each page was written in. Seven claims did not survive contact with the code. Each fix names the source that wins.

- **`docs/cli.md` said the CLI has "five site verbs"** and then listed six in its own table (`create`, `sync`, `build`, `update`, `check`, `doctor`). Six now.
- **`docs/cli.md` and the CLI's own help text both said `build` does "prestruct prerender plus the 404 repair".** `lib/build.mjs` has no repair step - it runs the prebuild hooks, `npm run build:web`, then `check-head` and `check-shipped`, with `--check`/`--verify` adding the site's hooks. `test.yml` has said "the repair-404.cjs workaround is retired and no repair step runs here" since 2026-11-04. Both surfaces now describe what runs.
- **`bin/coreforge.mjs`'s header** listed `create / sync / build / check / doctor` - `update` was missing from the file that implements it. The header now carries it and names the release verbs.
- **`docs/discussions/index.md` still said "staged for npm" beside 1.3.2.** It shipped the same day. The cell reads `2026-12-08 on npm` - the class the family law warns about, because nothing in CI can see that a staging note went stale.
- **`docs/theme.md` undercounted two scales**: radius "1..5" where the pack declares 1..8, type "1..12" where it declares 1..20. Space (1..27), the nine color names, four schemes, two halves, three icon sizes, and the pack search order all checked out. The declaration count ("293, the last time it ran") is now numberless on purpose - the gate prints it (290 today) and the page no longer keeps a number that moves whenever the layout does.
- **`AGENTS.md` carried three stale things**: "Version protocol (1.1.8 today)" three releases late; a gate list naming nine of the 34; and "`src/styles.css` - the ENTIRE design system - semantic tokens only", which stopped being true at 1.3.0, when the tokens moved into the pack and `styles.css` became the layout that consumes them (it declares no token at all).
- **`README.md`'s `npm ci` line called js-yaml a devDep.** It is the one *runtime* dep (the birth-gate parser travels to adopters); `poststruct` is the one devDep. The `lib/` row's gate list also stopped at the 2026-11 set and now points at MANIFEST.md for the table.

Two gaps rather than fictions:

- **Both labs PRDs said "draft".** `prd-shell-contracts.md` shipped as 1.2.0 ("the shell becomes a host"), `prd-theme-layer.md` as 1.3.0 ("the theme layer"). They now say so and stay as the design record. `prd-flowforge.md` keeps its filename - eight references and the log's frozen receipts point at it, and its title already says "formerly flowforge".
- **`Kit.jsx` promised "Every primitive, on one page"** while importing only `AspectBox` and `Figure`; `Video`, `Audio` and `Embed` ship and were absent. Rather than fake a media file on a page adopters inherit, the claim narrowed: "The primitives, on one page", with the header stating that the three need a real source and the frames are the substrate they ride.

Clean, with receipts: `docs/index.md`'s six site-owned hooks all exist and are wired (`routes`/`nav`/`shell`/`seo`/`pages.css`/`head.html`); `docs/theme.md`'s a11y claim matches `check-a11y` line for line; the manager's two-packs claim matches `packs/public/` + `web/src/themes/`; MANIFEST's head and the docs nav are current.

The cut sequence is now written down in DEPLOY.md ("The cut, in order"), because its ordering is load-bearing: the receipt records the version it reads from `package.json` and hashes the template's bytes, so a bump after the adopt, or a template regeneration after it, leaves a receipt that lies. `template:check` proved the point during this pass by naming exactly the three files edited here - `docs/cli.md`, `docs/theme.md`, `Kit.jsx` travel to adopters, so the fixes reach them at the next cut rather than never.

No cut: the owner is holding for another coreforge version. Gates after the pass: `npm test` 294/294, `npm run check`, `npm run lint:docs` (20 files), `npm run build` (5 baked pages, poststruct at zero warnings), receipt "up to date".

### 2026-12-08 - the foreign-output seam (issues #146, #147, #148)

`dhaupin/mycelium` filed three issues from a Python-first project: a static-output profile (#146), a Pages Functions scaffold (#147), and a language-agnostic bridge (#148). Read all three, then cloned the adopter to check the premises against the tree rather than the prose.

What the adopter actually is: 13 committed HTML files with inline CSS from `python -m experiments.build_web`, a 257-line Pages Function with 6 tests, no `site.config.js`, no `_headers`, no 404, no sitemap, no robots. Its own `labs/DECISIONS.md` ADR-36 already decided to use coreforge as a reference and not vendor the shell. So the issues were mostly "the docs do not describe the seam that exists", plus one that asked for a different product.

**What shipped (#146, the part that is real).** `check-head` and `check-shipped` take `--dist` (relative to `--root`, absolute works, default `web/dist`), and the skip message names the dir it looked for. `tests/static-output.test.cjs` proves the flag, the default, the absolute form, and that the shipped gate reaches poststruct on a foreign dir instead of skipping. DEPLOY gains "When your output is generated elsewhere": Pages settings (empty build command, output `web`), the drift gate (`<generator> && git diff --exit-code -- web`), the two invocations, and an explicit list of what the mode does not give you (`create`/`update`, the shell gates, `coreforge build`).

The seam was already load-bearing - I ran the two gates over mycelium's `web/` before writing a line: HEAD PASS on 13 pages, and poststruct returned 28 real findings (13 missing skip links, 13 missing JSON-LD, 4 source filenames in prose, one filler word). No code change was needed to get that, only the path.

**#147: documented, not stamped.** DEPLOY's §7 now says what the rig refuses and then documents the shape: `functions/api/<name>.js`, `_routes.json` with `include: ["/api/*"]` (once Functions exist, every request invokes one by default - Cloudflare's routing page says so, and `exclude`/`include` are the only control), why `/api/*` is not swallowed (`_redirects` deliberately has no SPA fallback, with the loop receipt in the file), the CSP's `connect-src 'self'`, and `wrangler pages dev`. A stamped `functions/` would be shell-owned code `update` must maintain forever for a feature the rig says it does not have; mycelium's tested 257-line function is a better reference than any generic scaffold.

**#148: declined as filed.** `create --bridge python` stamps a site with no shell - a second product wearing this one's name, inheriting a gate chain it cannot pass. The receipts: of 34 gates, 13 read `site.config.js`, 2 read only the baked tree, 1 reads the tree plus the config budget, 2 read only the workflows, and the rest read the shell's docs/theme/packs; `coreforge check` runs 11, all shell-coupled. The PRD already met this shape in 1.2.0 (`labs/prd-shell-contracts.md` §1 names a Python `build.py` running outside the lifecycle) and answered it with `site.config.build`, i.e. the engine inside the shell - which is the opposite of a shell-less profile. A flow rig for non-shell sites is a PRD question for govstruct/railyard, not three enhancement issues.

Also worth saying in the issue threads: the cheapest win for that repo is not in this rig - its output ships no `_headers` (no CSP, no HSTS, no nosniff), no 404, no sitemap, no robots. The shell stamps all four; the audits now find the rest.

Gates: `npm test` 298/298 (4 new), `npm run check`, `npm run lint:docs`, receipt "up to date", `template:check` 58 files current (no template file changed - `--dist` is a tool-half flag, so adopters get it through `npm update coreforge`).

### 2026-12-14 - a shipped check pack is not a theme pack (#201)

`dhaupin/mycelium` added a poststruct content pack under `packs/public/mycelium-content/` and `coreforge check --all` failed at the shipped-pack leg. `lib/gates/check-pack.mjs` validated every manifest, then ran `check-theme-pack.cjs --pack <name>` against every pack. A JS entry has no `--paper`, so the theme gate refused a pack packstruct had accepted; normal `check`, `doctor`, and CI stayed green because the pack gate is tier 3.

Fixed by classifying the pack before the theme law: manifest validation stays for all packs, and `check-theme-pack` runs only when the pack has a CSS `entry` or a bare `theme.css`. `tests/pack-resolve.test.cjs` pins both halves: a JS-entry pack passes, and a JS-entry manifest with a missing file still refuses.

Receipts: issue #201; `node --test tests/pack-resolve.test.cjs` 9/9; `node lib/gates/check-pack.mjs --root /workspace/project/mycelium` prints `PACK: PASS (... 1 shipped pack(s) valid)`.

### 2026-12-14 - coreforge 1.7.0 cut, and the two defects the bump found

1.7.0 is the shape that follows the tree: the shell's CLI page ships at `shell-cli/`, a `.gitignore` is the site's, the identity file's module shape follows the tree, `--root` reaches the tree it names, a staged conflict copy cannot be committed, and the battery no longer heals its own subject. The cut itself ran the checklist in DEPLOY.md and found two defects that only appear when the version moves:

- **A dependency pin is not the site's version.** The template tokenizes the shell's version so a stamped site carries its own, and the pass was blind: `"prestruct": "1.7.0"` became `__SITE_VERSION__` the day the shell reached 1.7.0 - the first release where the shell and its engine pin are the same number - so every stamp cut from 1.7.0 would have pinned prestruct to the site's own version and failed its first `npm ci`. The pass now tokenizes the `version` field of a manifest only, and the survivor scan exempts a pin line for the same reason (`tests/template.test.cjs` pins both).
- **A test's temp file can no longer become a template file.** The placeholder-leak fixture planted into `templates/site/` with an atomic write, and a concurrent `create` enumerated `.plant-<pid>` as a page and died on `ENOENT` once the rename landed. `walkTemplate` skips the artifact and the fixture plants into a generated copy.

The dogfood's own CLI page moved too (`docs/shell-cli.md`, `shell-cli/`, `redirect_from: cli/`), because the shell asked every adopter to serve `shell-cli/` while serving its own at `cli/`, and its own tree named the file `docs/cli.md` - so `update --check` on the dogfood reported `added: docs/shell-cli.md` forever, which is the lying-receipt failure `check-stamp-receipt.cjs` exists to prevent. The template copy drops `redirect_from` (a redirect is the dogfood's history; shipped, it plants a stub at the site's own `cli/`).

Cut: PR #223 (release) -> staging, PR #224 (promote) -> main, tag `v1.7.0`, npm 1.7.0 at 2026-12-14T11:41Z with provenance, GH release `v1.7.0` with `coreforge-1.7.0.tgz`. Receipts: battery 395/395, `npm run check` exit 0, `template:check` 61 files current, `update . --check` "up to date".

Two things to be honest about. The CLI-page rename landed as a direct commit on `main` (`61724e0`) instead of through a PR - a branch mix-up in the session, not a policy decision; the content is the rename described above, the battery and docs build on `main` are green, and the ff-sync brought staging to it. And `verify-release --npm --gh --tag v1.7.0` FAILS on `packs/` riding the runtime tarball (`packs/README.md`, `packs/public/.gitkeep`, `packs/public/ledger/theme.css`, `packs/public/ledger/pack.json`): `package.json` lists `packs` in `files` while the family-default forbidden list excludes it. That is pre-existing, not new - `coreforge@1.6.0`'s tarball carries the same four - so it is a fix for the next patch (drop `packs` from `files`; the packs slot `create` stamps comes from `templates/`, which ships), not a reason to hold the tag.

### 2026-12-15 - the 1.8.0 audit: the shell run over every adopter

Ran the shell's own `coreforge check` against all 12 adopters (the dogfood plus the eleven family trees that carry a `site.config.js`) to answer "can coreforge support every site it claims". Nine were red. Triaged into shell gaps and adopter content; the shell gaps are in this cut.

- **Two gate registries, and neither was complete.** `bin/coreforge.mjs` holds the tiered list an adopter runs; `package.json`'s `check` script holds the hand-written chain CI runs. `check-nav`, `check-meta`, and `check-static-profile` were reachable from one and not the other. `tests/gate-registry.test.cjs` now refuses a gate file no tier can run and a tier-1/2 gate CI never runs (proved by deleting a leg from the script: it fails naming `check-nav.cjs`).
- **`profile:check` was tier 3, so nothing ran it.** tresridge has shipped `profile: 'site'` - not in the registry - for three releases, a value `create` refuses. Promoted to tier 2; tresridge corrected in its own tree.
- **A nav link with no route was invisible.** monoforge and packstruct both kept `{ label: 'Kit', to: '/kit' }` after the Kit page went away; poststruct counted the 404 twice on every baked page, and `route:check` only compared the route table with the client. New `check-nav` (tier 2) grades `nav`, `footerExtras`, and `apps`.
- **The description window was enforced after the build, not before it.** govstruct's `/terms` description is 50 chars and its landing 176; the shell arms poststruct at `max-warnings 0`, so the build failed with a message about HTML. New `check-meta` (tier 2) reads 70-165 from `site.config.js` and names the route.
- **`check-ownership` failed all eight web adopters** on `web/head.html` and `packs/.gitignore` under `check --all`. The lists describe what `update` may overwrite, not files an adopter promised; the existence rule is the dogfood's and the gate now says so.
- **`create`'s profile refusal printed the known list twice** (`(known: ...) (known: ...)`), and `tests/create-theme.test.cjs` pinned the duplication. One list now, and the test pins the single-list shape.
- **AGENTS.md opened the version protocol with "1.4.0 today"** while `package.json` read 1.8.0. Numberless heading; the census holds the number.
- **Carried forward (adopter content, not the shell):** the default pack's `citron` scheme makes every default-pack adopter's three generated surfaces drift until it runs `coreforge sync` (1.8.0 consumer action); the prose pack's WARN classes (`source filename in prose`, `AI-cliche "harness"`, filler `actually`) fail `SHIPPED` at `max-warnings 0` on trees that document code - that is content to fix per tree, not a gate to loosen.

Battery: 411 tests, `npm run verify` green. Gates now 39 in the tiered registry, 2 new.

### 2026-12-16 - the ladder's allow list stops being a remembered literal

The 1.7.0 cut closed with a note that `verify-release --npm --gh --tag v1.7.0` failed on `packs/` riding the tarball, and a decided remedy: drop `packs` from `files`. Reproduced it first instead of applying it, and the note was half right.

- **What was true:** `node lib/verify-release.cjs --npm --version 1.8.3` on the served tarball fails with four named hits, `packs/public/.gitkeep`, `packs/public/ledger/theme.css`, `packs/public/ledger/pack.json`, `packs/README.md`, all `forbidden path prefix packs/`. CI was green on the same commit because the lane's `run:` block passed `--allow "web/,docs/,tests/,labs/,packs/,templates/,.github/"`.
- **What the remedy would have cost:** `packs/` rides the tarball so `create --theme ledger` has a pack to vendor (`resolveThemePack(PKG_ROOT, name)`, and `templates/site/packs/` carries only the empty slot). Dropping it takes a documented feature - `docs/theme.md` says two packs ship and names the flag - away from every npm consumer, silently, because `tests/create-theme.test.cjs` runs from a checkout and cannot see the tarball.
- **What the literal was:** mostly fiction. Of its seven names, five (`web/`, `docs/`, `tests/`, `labs/`, `.github/`) are not in `files` and have never been in a published tarball. `packs/` was the only live one, and it lived in a workflow rather than in the tree.
- **The fix:** `--allow auto` derives the prefixes from `package.json`'s `files`, classifying each entry against the tree on disk (a trailing slash for a fixture with no tree). A wildcard, negation, or whole-tree entry is refused by name, as is a tree with no `files` - never an empty allow list passing quietly. The suffix and dotfile rules still fire inside an exempted prefix, so the exemption did not widen.
- **One verdict, two callers:** the shell lane passes `--allow auto` (rendered through `sync`, which owns the shell lane; `render.cjs` owns the adopter copy) and DEPLOY's step 8 now names the same command, so the sign-off a human types and the one CI runs agree. The adopter lane keeps its explicit list on purpose: a stamped site's shape is its own, and `auto` needs a `files` field it may not have.
- Receipts: `node --test tests/release-verify.test.cjs` 13/13 (three new: the live tree's tarball passes with the derived list, the derivation plus its two refusals, and a doctored tarball carrying a `models/` dir `files` never declared, still refused by name); `npm run check` exit 0 (sync:check, template:check, release-lane); `npm test` 460/458.

- Found while running the battery, not taken: `npm run verify` cannot pass on a fresh `npm ci` - its `lint:packs` leg needs `packstruct`, which is not a declared devDependency. CI installs it `--no-save` at 1.1.5 first (`.github/workflows/test.yml:124`), so the hand-run reads the wrapper's `PACKSTRUCT_MISSING` refusal as a red tree. Either the pin belongs in `devDependencies` or `verify` should not claim that leg.

Not done, on purpose: no version bump and no cut - `[Unreleased]` carries it, and the release ritual (template, adopt, receipt) belongs to the cut. The adopter template's literal is untouched; if a future tree wants `auto` there, that is a per-tree decision, not a default.

### 2026-12-16 - the battery's tools are declared, so a clean install can verify

Follow-on from the entry above: `npm run verify` could not pass on a fresh `npm ci`, because `lint:packs` needs packstruct and packstruct was not a devDependency - the lane installed it `--no-save` inside the step. Owner call: hook it up as a devDependency, in CI by default, and the same for the stamped site (poststruct is used there).

- **The shape was wrong twice.** packstruct was never declared, so the only tree that could run the full ladder was one where someone had already installed it by hand. poststruct WAS declared and also installed `--no-save` in the step, so the declaration and the install were two facts that happened to agree - nothing held them together. A stamped site declared neither: its package.json carried `coreforge` alone, so its battery could not be reproduced locally at all.
- **Both are exact devDependencies now** - root `package.json` and `templates/adopter/package.json` - so `npm ci` is the install in both trees and a hand-run gets the version CI runs. The lanes keep the verb and lose the install step, which is what proves the declared version is the one that ran.
- **crashtest and eyestruct deliberately stay `--no-save`**: they are arm-gated slots, and installing a browser harness on every push to run nothing is the worse trade. The lane headers say so now.
- **`check-manifest-pins` had to learn the second source.** It derived pins from `npm install <engine>@<version>` lines only, so removing the steps would have reported the table's own rows as orphans. A manifest declaration counts as a pin, exact only - a range is a floor, and prestruct's floor is `check-prestruct-pins`' business, so `^1.3.0` never becomes a pin claim. A shell-vs-stamped-manifest disagreement fails naming both sides. Messages now say "pinned"/"declares"/"installs" rather than assuming a lane.
- **Existing adopters are not stranded:** `update`'s `mergePackage` already adds missing template keys to a site's `package.json`, so the two declarations arrive on the next `coreforge update` with no hand edit. A tree where `create` skipped an existing `package.json` gets a named failure (`PACKSTRUCT_MISSING`, exit 2, with the exact install) until that update runs - named, not silent.
- Receipts: `rm -rf node_modules && npm ci` then `npm run verify` -> **exit 0** (previously exit 2 at `lint:packs`); `npm test` 465 tests / 463 pass / 0 fail; MANIFEST PINS PASS (5 engines, 8 workflows, 2 manifests); LANGUAGE PASS (44 files); packstruct 1.1.5 present from the lock.
- Tests: `tests/manifest-pins.test.cjs` 10 (four new - a declared pin with no lane install at all, a declared pin that disagrees with the table naming both sides, shell-vs-stamped disagreement, and a range never becoming a pin claim); `tests/template.test.cjs` 24 (the poststruct leg now asserts the declaration and refuses a returning ad-hoc install, plus a new shell-side test that the two tools are exact devDependencies).

Owner call extended it to the local chain: `npm run check` now ends with `lint:packs` (and `verify` stopped naming the leg twice), so a pack manifest that would ride the published tarball cannot break while the local battery is green - `prepublishOnly` calls `check`, so it blocks the publish. The lane's own step stays, which is what proves the declared pin is the one CI runs.

Not done, on purpose: no version bump and no cut.

### 2026-12-16 - the dry run completes: a proof step is a class, not a verb

The 1.8.4 renderer guarded publish steps by verb. On mycelium's lane three proof steps still ran against registries that received nothing - the pypi and crates proofs whenever the version was not already served (0.4.0's case) and the native one unconditionally - so `mode: dry-run` got partway and failed.

- **The fragment declares the class.** `x-proof: true` on the step; the renderer composes the same `inputs.mode != 'dry-run'` guard and strips the marker (an unknown step key is a workflow error). A tree-owned distribution marks its own proof, which is the whole point: the command is the tree's, so no verb can find it.
- **Composition moved to the fragment, and that is what fixed the 15 failures.** The four earlier attempts composed on the assembled lane, where `strategy.matrix` and `with:` array items look exactly like steps; a guard spliced into one is a parse error far from its cause. A fragment is one job with one `steps:` list, so its items are unambiguous. Two details that only show up in real YAML: the list may sit at its key's own indent (read the indent from the first item, not from `steps:`), and a comment at the item indent is not structural while a sibling key there ends the list.
- **The parser is in the loop.** `guardFragmentSteps` parses its own output with js-yaml and throws naming the fragment, the line, and - for a flow-style `- { ... }` step - why that shape cannot take a composed guard. It also proves every step it meant to guard carries the guard, and that no marker survived. That net is what the previous attempts lacked: each one found its breakage in an unrelated test.
- **The hand-written guards left the six fragments.** A guard written twice drifts; the composer reproduces the shipped lane byte for byte from fragments that no longer carry it, which is the proof that composition is faithful rather than approximate.
- Receipts: `npm run sync` PASS, `npm run template` PASS, `node lib/publish/render.cjs --check` PASS, `npm test` 469 / 467 pass / 0 fail, `npm run check` PASS (STAMP RECEIPT at 1.8.4). A three-registry render now shows every publish AND proof step guarded in both flavors, with no marker in the lane.
- Tests: `tests/publish-render.test.cjs` 23 (four new - the dry-run test now counts a proof step as an offender and honours the job-level guard, the shipped fragments must declare their proof, a marked step comes out guarded with the marker gone, and the composer's two refusals plus the flat-list shape).

Not done, on purpose: no tag and no cut, and mycelium's own fragment still needs its marker - that is a tree change, not a shell change.

### 2026-12-16 - the dry run, on the real tree: 3 of 4 jobs, then a credential

Dispatched `mode=dry-run` on mycelium `feat/multi-registry-lane` (run 49811004258) after the proof-step fix. Result: npm green, pypi green, pypi-native green on all four OSes, release and verify skipped - and crates red, on a class the proof fix did not cover.

- **The failure:** `Failed to retrieve token from Cargo registry. Status: 400 ... The Trusted Publishing config for repository dhaupin/mycelium requires an environment, but the JWT does not specify one. Expected environments: crates-io`. The crates job fetches a publish token before it publishes, and in a dry run it fetched one for a publish that never happens.
- **The fix:** a publish credential is a publish step. `crates-io-auth-action` joins the verb class, so the renderer guards it wherever it appears; the step's own `if` was `steps.probe.outputs.skip != 'true'`, which is about the version, not the mode.
- **The evidence that the proof fix works:** the native job went green on all four OSes. Its proof step polls pypi for a version nothing published, and before the marker it ran unconditionally - it is the step that made the dry run fail partway with a green publish above it.
- **Still open for a real crates cut (not a dry-run problem):** mycelium's crates.io trusted-publishing config names the environment `crates-io`, and the crates job declares none. The token exchange will fail the same way on a real cut until the job declares `environment: crates-io` or the TP config stops requiring one. Owner decision - the environment name is tree config, not shell config.
- Receipts: publish-render 23/23 with the credential case named explicitly in the dry-run test.

- Release-lane knobs (2026-12-16): mycelium's lane was the receipt for a hole in
  the renderer. It carried a tag trigger, a `concurrency` group, and per-job
  `environment:` gates that a render could not produce, so `publish declare`
  would have deleted all three; the prototype had been hand-edited because the
  shell had no way to say them. `release.tagTrigger` and `release.environments`
  are now declared keys (both off by default - a stamped site is private), the
  fragments take a `{{mode_name}}` token the renderer fills either way, and a
  render that leaves any token behind throws instead of shipping. Defaults are
  byte-identical for both flavors (`tests/publish-render.test.cjs` holds that),
  474 tests pass, 31 gates 0 fails, `template:check` and ACTION PINS PASS.
  Not ported from mycelium's lane, on purpose: its npm manual-publish gate
  (refuses a dispatch from a non-tag ref unless the version is live everywhere),
  its `scripts/verify_release.py` four-registry recheck (each publisher job
  already proves its own registry), and its `environment.url` links (cosmetic;
  the knob emits the environment name, and a url a tree wants is its own edit).
- Two more receipts ported from mycelium's lane (same day): a dry run now always
  builds the Python artifacts (the probe's skip made a dry run against an
  already-served version prove nothing) and `twine check dist/*` runs before the
  upload. Both landed in `pypi.{adopter,shell}.yml`; the dogfood's own lane is
  npm-only, so `sync` reported it unchanged and the byte-for-byte tests still hold.
- `publish declare` could corrupt the config it edits: a `release:` line ending
  `, }` became `, , tagTrigger: true }` and the tree stopped parsing.
  `cratesPackage` had carried the same flaw. Both append through one helper that
  replaces the line's closing brace, so a trailing comma, a tight `}`, or no
  comma all land the key once; three shapes are pinned by a test that parses the
  written file. Found while proving the knobs on a scratch tree, not by a report.
- The consumer proof: mycelium re-rendered its lane with this build
  (`dhaupin/mycelium#122`), `publish declare` reproduces it byte for byte on a
  second run, and its `coreforge check` is green. Its release tests asserted the
  hand-edited gate, so they were rewritten to the rendered contract: the tag must
  equal the packaged version (a branch dispatch passes), each publisher job
  proves its own registry, and the verify leg is the two-step ladder.

## 2026-12-16 - the mycelium cross-repo pass (the lane knobs, second round)

The "will it work" audit over `dhaupin/mycelium#122` - mycelium's rendered four-registry lane - and the three things it could not say for itself:

- **An adopter's proof step had nothing to run.** `npx --no-install coreforge` exits 1 on a clean clone (`npx canceled due to missing packages and no YES option`), and the pypi/crates proofs run *after* their publish, so a cut would ship and then red. The shell is immune: it runs `node lib/`, because the shell IS the tree. Both adopter fragments now install the tool in the job, and `check-release-lane` refuses a job that runs the installed tool without installing it.
- **`release.environments` takes a map.** mycelium's crates.io trusted publisher is registered for `crates-io`; the knob emitted `crates`, which fails the OIDC exchange on the first cut. `{ crates: 'crates-io' }` renders the registered name, the registry id stays the default, and `publish declare` reads and preserves the map (a bare `--environments` leaves it alone; only `--no-environments` replaces it).
- **The adopter release job attached only the npm tarball** while the shell attached every artifact. The adopter carries the shell's `mapfile` block now, so a multi-registry release page carries the wheels, the sdist, and the crate instead of hiding them.
- Receipt: `publish declare` on a pristine clone of `lane/dry-run-proof-fix` produced an **empty diff** before these changes, and reproduces the new lane byte for byte after them. Battery 478 tests / 28 gates, `template:check`, `lint:docs`, `lint:pins`, `check-action-pins` green.
- **Not ours, worth knowing:** the npm verify leg compares the served tarball to `npm pack` of the checkout, and the pack set is npm-version sensitive - npm 10 and 11 include `integrations/vant/README.md`, npm 12 omits it. The lane pins `npm@^11` in the publish job and uses setup-node's bundled npm elsewhere, so the two agree today; a verify-only re-run under npm 12 against a tarball packed by 11 would red on that one file.
- **Still open:** `#240` is NOT merged (state OPEN at `0d106d0a`; neither `main` nor `staging` carries the knobs). mycelium's `coreforge` pin stays at 1.8.1 until the cut.
- **Version receipt, corrected:** npm's `latest` is **1.8.3**, and 1.8.3 does not carry the knobs (checked the published tarball: zero matches for `tagTrigger`/`environments`). `main` and `staging` both declare 1.8.4 with a folded `## [1.8.4] - 2026-12-05` section and an `## [Unreleased]` above it, so **1.8.4 is pending, not shipped** - the earlier note in this file and mycelium's log that called it "cut" and expected 1.8.5 were both reading the bump as a release. The cut after #240 merges is **v1.8.4**: fold `## [Unreleased]` into the 1.8.4 section (retitle it with the real release date, or the release notes would publish a section that omits #237 and this pass), keep the version at 1.8.4 (the dogfood receipt already reads 1.8.4 and no stamped file moved), tag `v1.8.4`. mycelium's pin then goes to 1.8.4.

## 2026-12-16 - the second audit pass (the lane that looked finished was not)

mycelium#123 merged (`a0ae3bf0`), then the merged lane was read job by job against what GitHub actually does. Three findings, all in code this pass had already touched:

- **The release still carried a partial page.** `release` declared `needs: publish`, so it started the moment the npm job finished and attached whatever had been uploaded *by then*: the tarball, sometimes the crate, and - on a four-OS matrix - never the native wheels, which build for minutes after npm is done. The previous pass had made the release attach every artifact; this pass made it wait for every publisher that uploads one. `needs` is rendered from the composed job ids (`{{publisher_needs}}`), both flavors, and `check-release-lane` refuses a lane whose release leaves an uploader out - proved by a fixture that renders the real four-publisher lane and strips one id from `needs` (the gate names all three missing jobs).
- **The verify leg asked for a tarball name npm never produces for a scoped package.** `--asset "$NAME-$V.tgz"` with `@acme/widget` looks for `@acme/widget-1.2.3.tgz`; `npm pack` writes `acme-widget-1.2.3.tgz` (checked on a scratch package), and the release attaches that basename. Every scoped adopter - the name the template itself recommends - would have red on the first cut. The leg flattens the scope now.
- **The adopter lane's header contradicted its own body.** It said the tag trigger was off until you uncomment it (a `release.tagTrigger` render arms it), that the file was yours to edit (a tree that declares publishers re-renders it, so a hand edit is lost), and it named mycelium's `environment: npm` where the `release.environments` knob now lives.

Checked and left alone, with the reason: `release` declaring only `contents: write` is fine (the shell's lane downloads artifacts the same way and its releases have shipped); the native job's 6-space indent is YAML-valid and its own file's shape; `--allow "web/,docs/,.github/"` in the adopter verify leg is rotted but harmless for mycelium (nothing forbidden matched, #237 made the list additive); and a `publish` dispatch from a branch publishes and then reds at `gh release create --verify-tag` - that is the documented non-tag semantics, and the intended first cut is a tag push.

Receipts: 482 tests / 0 fail (was 478; +2 needs, +1 asset, +1 gate negative), `coreforge check` 31 gates 0 fails, `lint:docs` green, `template:check` PASS, the adopter lane re-rendered. mycelium re-render + PR is the next entry.
- **The two legs that must agree packed with different npm.** The publish job installs the trusted-publishing floor (`npm@^11`); the verify job used setup-node's bundled npm 10. `verify-release --npm` compares the served tarball to a fresh `npm pack` of the release commit, and the pack set is npm-version sensitive - re-running it locally (npm 12.2.2) red mycelium 0.3.0 on `integrations/vant/README.md`, a file npm 10/11 include and 12 omits. Both lanes now install the floor in the verify job, so the legs pack with the same major by construction. Receipts after the change: 482 tests, 31 gates, `sync` regenerated both lanes.

## 2026-12-16 - the fourth pass (what the lanes never ran)

mycelium#124 merged (`ca35b809`). Then the parts of the lane that have never executed were read against the registries themselves.

- **crates.io refused every read, and the ladder called it a missing version.** `verify-release --crates` polls the index; the request carried node's default User-Agent, crates.io answered 403 to every attempt (its crawler policy), and after 60 polls the ladder said "the version is not served" - about a version that was served. Every registry read names the client now, and a 401/403 fails immediately with the refusal. Proved live: the ladder now returns the served sha256 for `mycelium-db 0.3.0` and compares it.
- **The crates job's probe had the same hole in the other direction.** `curl -sf` exits non-zero on a 403, which the probe read as "not served", so a re-cut would have tried to publish over a served version. It reads the status code (200 skip, 404 publish, anything else is a refusal and stops the job).
- **The version census read two of mycelium's five version surfaces.** A workspace root keeps its version in `[workspace.package]` (no `[package]` table, so it read as stating nothing), a member can inherit with the dotted `version.workspace = true` (unrecognised), and the native wheel's own `crates/mycelium-core/pyproject.toml` - a separate PyPI project - was never opened. The census walks manifests three levels deep outside sample/fixture/build dirs, resolves an inherited version from the root workspace, and still refuses an inheritance it cannot resolve. mycelium now reports all five at 0.3.0.
- **Found while testing:** `mycelium-db 0.3.0` IS served on crates.io (HTTP 200 with a real UA), so the crate bootstrap that the earlier log called pending has happened.
- **Verified end to end for the first time:** `verify-release --gh --tag v0.3.0 --asset mycelium-db-0.3.0.tgz` passes all three legs (release object targets the tag commit, GH source tarball == `git archive` of it, attached tarball sha512 == registry integrity) - that is the exact command the merged lane's verify job runs.
- Receipts: coreforge 486 tests / 0 fail (was 482; +4 census), 31 gates 0 fails, `lint:docs` green, both lanes re-synced.

### The fourth pass, continued: the gates themselves

Reported by mycelium's lane work, then found one of my own while reproducing it.

- **A gate read the virtualenv.** The fiction walk skipped `node_modules`/`_site`/`.git`/`dist` only, so mycelium's `.venv/.../faiss/README.md` ("blazingly fast") red the battery. One shared `lib/skip-dirs.cjs` (dependencies, caches, build outputs) now feeds the fiction, prestruct-pins and jekyll-filters walks. Two tests: a venv copy is not scanned; the same claim in the site's own docs still refuses.
- **A gate `check` could not run.** `coreforge check` passes `--root <tree>` to every gate; `check-jekyll-filters.cjs` read `argv[2]` only, resolved a directory named `--root`, `existsSync` failed and it exited 0 - so the Liquid leg of the battery was vacuous in every tree, and `lint:docs` was the only thing actually scanning. It takes `--root` now (scanning `<root>/docs`), keeps the positional for its own tests, and prints SKIP when there is no `docs/`.
- Receipts: coreforge 490 tests / 0 fail (+4), `check` 31 gates 0 fails, `lint:docs` 6 PASS / 0 FAIL.

### The fifth pass: the properties, not the bugs

Each earlier finding was found one at a time. This pass states the properties and holds every lane the renderer can produce to them.

- **`tests/publish-lane-invariants.test.cjs`** - 16 lanes (4 publisher sets x tag trigger x environments): every `needs` target exists, `release` waits for every uploader, `verify` waits for `release`, every publisher waits for the gate, every action is SHA-pinned, no template token survives, no step that publishes is reachable without a dry-run guard, the environment gates land on publishers only, and a tag trigger emits `push.tags` + `concurrency`. Two gate legs (a declared registry with no manifest; a verify leg that does not wait for release) are proved by name.
- **The three "deliberately not changed" items, decided:** the pypi probe now reads the status code (a 403/429/5xx read as "not served" publishes over a served version - the same bug as crates, one layer down); a re-run rewrites the notes (`release-notes` refuses an empty section, not a wrong one, so a re-run is the only way to land corrected notes); `release.environments` accepts a full publisher id (`pypi:native`) with the registry as fallback, and the map parser keeps the `:` it used to drop.
- **`publish declare --check`** - the lane on disk must be the lane this renderer produces; names the first differing line. Not wired into `check-release-lane` on purpose: a tree whose pin is older than its lane would red for the right reason but at the wrong time. Adopt it in CI after the pin bump.
- Receipts: coreforge 510 tests / 0 fail (+20), `check` 31 gates 0 fails, `lint:docs` 6 PASS, `template:check` + `sync --check` current, `publish declare --check` PASS on the shell.

### The sixth pass: the seams around the lane

- **`doctor` reports a stale lane.** A pin bump re-renders the lane, and nothing compared the two; `doctor` prints `LANE: ...` when they differ (test in `tests/update.test.cjs`, both directions).
- **`release-notes --root <dir>`** and an unknown-flag refusal (exit 2, usage). `--version 1.2.3` used to be read as a version and produced "no \"## [--version]\" section - the tag and the changelog disagree", blaming the changelog for the caller's mistake.
- **`verify-release` names the tree it packed** on a set mismatch. Found by hand-running the npm ladder against mycelium 0.3.0: `extra: ["integrations/vant/README.md"]` was a packaging-rule difference between the 0.3.0 tree and today's, not a registry problem, and the old message said "of the release commit".
- **`bash -n` over every `run:` block of every lane** (16 lanes, 24 blocks in mycelium's alone) - the fragment layer had no syntax check at all.
- Cross-tree edges proved: `create` stamps a tree that passes 26 gates and whose lane is exactly what the renderer produces; a declared publisher with the lane deleted fails both `publish declare --check` and `check-release-lane` by name; `publish declare` is idempotent on mycelium (no diff); `release-notes` extracts 0.3.0 and refuses 9.9.9.

### The seventh pass: what the probes demand

A heavy pass over mycelium (npm + PyPI + native wheels + crates), run from a branch cut on the staging that carries #240.

- **`check-action-pins --root .` was a vacuous PASS**: the flag was filtered out as a flag, `.` became the workflows dir, and the scan reported `PASS (0 ref(s) across 0 workflow(s))` on mycelium's 67 refs. `--root` is a real flag now and an empty scan is a FAIL.
- **`verify-release --pypi --name x` misparsed** (`--name` as the dist dir). Value flags refuse flag values.
- **The bin `--version` contract** was enforced and undocumented: mycelium's served 0.3.0 answers `unknown option: --version`, so the ladder refused it. `--no-bin-probe` is the named opt-out; docs/release-lanes.md states the contract.
- **A release knob typo was read as its default** (`publishers: 'npm'` -> "no publishers", `tagTrigger: 'yes'` -> false) or threw a stack trace (unknown registry). All refused by name now.
- Proved on the way: `create` stamps a tree passing 36 gates; the npm ladder's set comparison went green once `integrations/vant/README.md` joined `files` (served 0.3.0 had it, the pack did not); version-census catches a one-surface bump by naming all five; `update --check` reports the two lane conflicts and the `devDependencies.coreforge=1.8.4` merge without writing.

### The eighth pass: create and update must agree

Stamped a tree from `create`, installed `web/`, built it (`7/7 pages rendered`), audited the dist (`check-head` PASS 8 pages, `check-shipped` PASS via poststruct), and ran `update --check` on it - which said `updated: site.config.js` on a tree seconds old.

- **`update` blanked three config values `create` had just written**: `profile`, `theme.pack`, `layout.kit` were missing from `siteFromConfig`'s fill map, and `fill` reads a missing key as `''`. The config read `profile: ''`, `kit: ''`, `pack: ''` after one update; nothing failed, because the gates default an empty value. Fixed, with a test that a fresh stamp is already up to date.
- **`--no-bin-probe` was unreachable for adopters**: the lane is generated and `publish declare --check` refuses a hand edit, so the flag needs a knob. `release.binProbe: false` renders it. Adding the knob exposed that `laneFor` and `applyPublishers` are two readers of the same line - the first learned it, the second did not, and `declare` wrote a lane `--check` refused.
- **The crates ladder works live**: `verify-release --crates <file> --name mycelium-db --version 0.3.0` PASSed against the served 0.3.0 `.crate` digest, and one appended byte reddened it with both digests named.
- **The stale PRs are resolved**: #231 and #230 rebased onto staging, gated (521 tests, 31 gates, template 74 files, `lint:docs` 6 PASS), merged as `38a0788e` and `f98362d6`; #232 closed as already landed (`15b301ff` carries the same packstruct devDependency).
- **Two `conflicts:` lines were the tool's fault** (mycelium reported `publish.yml`, `test.yml`, `styles.css` on every update): the publish lane is rendered from the tree's release line and can never equal the npm-only template render, so it is `generated` now; the stamped battery lane says it is "yours to edit" and is site-owned now. mycelium's remaining conflict was real - its own CSS lived inside the shell's `styles.css` - and moved to `pages.css` (mycelium #134).
- **The prose-flow law had no gate** (found by running `lib/unwrap-prose.cjs --check .`, which crashed: the tool had no `--check` and read the flag as a path). 12 of 65 living files were hard-wrapped, the shell's own README and docs among them. The tool now has `--check` + named refusals, `lib/gates/check-prose.cjs` enforces it in `npm run check` (dogfood-only: an adopter's 241 markdown files are theirs), and `coreforge prose` is the adopter verb. Flowed 8 files, regenerated the template, gate PASS.
- **A docs-only tree lost a stylesheet on its first update**: `create` keeps exactly one file from `web/` (the apps-menu sheet the docs layout links), `update`'s filter kept only `web/src/shared/`, so `update --check` on a fresh docs-only stamp reported `removed: web/src/apps-menu.css`. One `shipsWeb(rel, docsOnly)` predicate now serves both, with a test that the sheet survives a real update.
- **Heavy pass receipts (round 9)**: `coreforge check --all` on mycelium = 36 gates, 0 fails; the full npm trust ladder PASSes on the served `mycelium-db@0.3.0` (16 files, 0 forbidden, bin probe named SKIP); a real `update` on a copy of mycelium then `npm run build --prefix web` = 27/27 pages, HEAD/SHIPPED/PERF all PASS; a docs-only stamp gates 17/0. The one red after the update was `LOCK` - the dev tree pinned 1.8.4, which is not on npm yet, so the lock refresh reported `lockStale` and said so.

### The ninth pass: a stamped site was told to run its own name

Stamped trees under names that are not the tool's (`--name "Acme Tools"`, a path with a space, a second `create` over a live tree) and read what they shipped. The dogfood's site name IS the tool's name, so the one blind token pass rewrote the commands the shell's own pages teach.

- **`npx Acme Tools create ./my-site`**: the token pass turned every `coreforge <verb>` into `__NAME__ <verb>`, so a stamped `docs/how.md` - the page that tells a new site how to run it - shipped four commands that do not exist (`create`, `sync`, `check`/`doctor`, `update`). The same pass hit the generated headers (`/* Acme Tools shell theme`, `GENERATED by Acme Tools sync`), `docs/release-lanes.md` (`Acme Tools publish declare --check`), `docs/theme.md`, `docs/connectors.md`, the JSX comments on the shared pages, and the /packs rig name. `lib/template.mjs` now protects `coreforge <verb>`, `coreforge#`, `coreforge ENGINE`, and `**coreforge**` as `__COREFORGE_CLI__` - a token `fill` already knew and nothing emitted - before the name pass. Prose that described the shell as the site went neutral at the source ("the shell exists to make...", "the shell's default theme", the theme owner table). The theme header carries no token at all now, which is why `tests/theme-token.test.cjs` asserts the neutral header rather than the site name: #204's requirement (no raw scaffold token in a stamped tree) holds with nothing left to fill.
- **What the probes found clean** (worth writing down so the next pass does not re-run it): `create --profile app` is refused by name ("the stamped template ships the docs half"); a second `create` over a live tree skips 96 existing files, leaves a site edit intact, and says so; a fresh landing stamp passes `doctor` with 0 fails before `npm install`; a path with a space stamps and gates (26 gates, 0 fails); a deleted shell file is re-added by `update`; a site edit to an unchanged shell file is kept without a conflict (the baseline re-points, so the next real shell change reports it); `docs/shell-cli.md` on mycelium is a genuine conflict - the site edited that page, so the staged copy in `.coreforge/updates/` is the right answer.
- **Receipts**: 536 tests / 0 fail, `check` 32 gates / 0 fails, `check --all` 39 gates / 2 skipped, `lint:docs` PASS, `template:check` 74 files, `sync:check` current, BRAND-CENSUS 5 literals confined to `site.config.js`. A fresh `--name "Acme Tools"` stamp reads `npx coreforge create ./my-site`, `The docs for Acme Tools docs`, `GENERATED by coreforge sync`, and `coreforge#17` in the icon pipeline's header.

### The ninth pass, continued: sync is the writer

- **Four sync surfaces were shell-owned**: `web/src/theme-paper.js`, `docs/assets/apps-menu.css`, `docs/assets/content.css`, `docs/assets/docs-theme.css`. A vendored pack (`--theme ledger`) or a site-edited `apps-menu.css` made each one differ from the template render, so a pack change staged them as conflicts - the same class as the `publish.yml` and `.gitignore` fixes, and the last four of the twelve sync targets that were still misclassified. `tests/ownership.test.cjs` now reads sync's target list and refuses a shell-owned one.
- **Probes clean on mycelium** (`/tmp/my13`, real copy): `update --check` reports only the four genuine conflicts (its own `docs/shell-cli.md`, `docs/theme.md`, `packs/README.md`, `web/index.html` - all edited by the site), `doctor` 0 fails with the honest `UPDATE: 1.8.4 installed, stamped with 1.8.1` line, `check --all` 36 gates / 5 skipped, `prose --check README.md` refuses a hard-wrapped README read-only (291 -> 172) instead of rewriting it.
### The ninth pass, continued: the build verb names its failure

- **`coreforge build` failed with a raw stack trace**: the audits print their own cause and then `execSync` threw, so a reader's last fifteen lines were `at checkExecSyncError`. Now `build: FAIL (<leg>)` + the leg's exit status, with a test that a failing fixture ends in the named FAIL and no frames.
- **A landing-only tree (`docs.enabled: false`, no `docs/`) is a supported shape**: `check` 21 gates / 0 fails (PROFILE: app), `sync` PASS without re-creating `docs/`, `build` bakes the landing. `create` still refuses `--profile app` by name (the template ships docs), and `update` no longer re-adds the docs lane.

### The tenth pass: the identity value that breaks its own surface

- **`--name "Bob's Tools"` wrote an unparseable config**: `name: 'Bob's Tools'` - and `create` had already written 96 files, so the failure was a raw loader stack trace (`at ModuleLoader.getOrCreateModuleJob`) over a half-stamped tree. `lib/scaffold.mjs fill` now takes the rel and escapes a value only where it sits inside a literal (odd quote count before the token) for JS/JSON surfaces; `__WORDMARK__` is marked raw because it is a snippet that escapes its own strings. `update` passes rel too, so create and update still agree byte-for-byte (`update --check` = up to date on all seven tricky names).
- **`--name "Acme: Tools"` broke the docs YAML**: `title: Acme: Tools docs` is a mapping. `fill` now re-renders an unsafe frontmatter value as a quoted scalar, frontmatter block only (prose "Note: ..." lines are not YAML). Verified with js-yaml across `Plain Name`, `Bob's Tools`, `#hash`, `-dash`, `true`, `Acme: Tools`, `A & B`.
- **A line break in an answer stamped a tree its own doctor refuses**: `create` now calls `validateAnswers` (the flat answers shape) before writing - `name must be a single line`, nothing stamped.
- **Receipts**: 544 tests / 0 fail (5 new in `tests/template.test.cjs`), `check --all` 39 gates / 2 skipped.
### The eleventh pass: bytes a real checkout does not have

- **A CRLF tree was a red battery.** `core.autocrlf=true` (Git for Windows' default) or Notepad: `check-docs-frontmatter` read `---\r` as "no frontmatter block", `check-docs-theme` / `check-theme-boot` compared bytes to a LF render, `sync --check` reported 6 drifted surfaces, doctor's LANE gate failed, and `update` - a byte-hash stamp - saw every file as a site edit, so a shell fix arrived as a conflict. Normalized at every comparison (`sync.mjs` both sides, `shared-pages.mjs` read, the three docs gates, `publish declare --check`, LANE, `update`'s `hashFor`), and shipped a `.gitattributes`. A CRLF-converted stamp now: `check --all` 33 gates / 0 FAIL, `sync:check` PASS, `doctor` 0 fails, `update --check` no conflicts.
- **A stamp from npm had no `.gitignore`** (npm strips it from every tarball; the release scan refuses a dotfile). The template carries `gitignore.txt` + `gitattributes.txt` and `walkTemplate` maps them back to dotted names, so `create` writes both; proven by extracting the real `npm pack` output, `npm install`, and stamping.
- **Receipts**: 546 tests / 0 fail, `check --all` 39 gates / 2 skipped, `template:check` current, `sync:check` current, `doctor` 0 fails. Two new tests in `tests/crlf.test.cjs`, one in `tests/template.test.cjs`.

### The twelfth pass: the destination and the flag table

- **`--docs-baseurl` was silently dropped**: the documented spelling is `--docsBaseurl`, and an unknown flag just vanished - the site stamped `baseurl: '/b'` (the name fallback) and reported success. The parser and the positional scan kept two separate flag lists; they are one table now, and an unknown flag refuses with a near miss and the valid set. `--dir` (which the test helpers already passed, working only by accident) is a real alias.
- **`create <file>`** was a raw `EEXIST` stack trace; **`create <existing-site>`** kept the foreign config and died inside `sync` naming a field the caller never wrote. Both refuse by name now; a stamped tree stays re-creatable.
- **Receipts**: 548 tests / 0 fail, `check --all` 39 gates / 2 skipped, `doctor` 0 fails.
### The thirteenth pass: a real update on a copy of mycelium

- Ran `update` (1.8.1 -> 1.8.4) on a copy of `/workspace/family/mycelium`: 2 updated, 4 added, 5 conflicts, 5 siteChanged, 6 shared pages seeded by `--write-needs`, then `sync` PASS and 29 gates. Two defects surfaced that no unit test had:
- **`doctor` counted the updates-dir marker** (`.coreforge/updates/.gitignore`) as a conflict and told the reader to merge or delete it - and its count disagreed with `update`'s own report. Fixed, with a test in `tests/update.test.cjs`.
- **A failed lock refresh reported npm's log-path line** as the cause. It names the first real `npm error` line now.
- **Family note**: `npm view coreforge version` is 1.8.3 while the repo (and the stamp the probe wrote) says 1.8.4, so the probe's LOCK gate failed on an unpublished version - the 1.8.4 release is still pending, and mycelium must not update until it is published.

### The fourteenth pass: the edge sweep

- Swept `create` over 20 names, 12 urls, 8 repo forms and 9 docs-flag combinations, then every stamped tree through `doctor`. Five defects, all of the same class (an accepted answer set stamps a tree its own check refuses, or a surface links somewhere that does not exist):
- pipe in a name -> heading -> docs style FAIL (escape the heading, teach the gate the escape);
- `--docsUrl` alone -> a docs trio that disagrees with itself (derive host+baseurl from it, validate the trio);
- a one-letter baseurl read as a string prefix of an unrelated path (path boundary);
- two dogfood docs links missing the baseurl, hidden by the same prefix blind spot (fixed the links, and the gate now names the missing prefix);
- `.gitattributes` treated as shell-owned, so an adopter's own copy became a staged conflict (site-owned now, like `.gitignore`).
- Receipts: 555 tests / 0 fail (6 new), 39 gates, template + sync current.

### The fourteenth pass, second half: the update lane

- `site.json` (bad JSON, an array, a non-string `name`) threw stacks -> named refusals, nothing stamped.
- `--publishes npm,rubygems` printed a correct refusal and left a half-stamped tree -> validated with the theme/layout/profile choices, before the first write.
- `--version 2.1` stamped a package npm cannot pack -> semver is required, a leading `v` is stripped.
- a 200-char name derived a 282-char description the meta gate refuses -> the derived sentence is built to fit 70-165.
- a corrupt `.coreforge/stamp.json` threw a stack out of `update` and `doctor` -> named, with the `--adopt` fix.
- `update` ran an older shell over a tree stamped by a newer one -> refused by name.
- Re-checked mycelium's update set against the new code: `.gitattributes` is gone from `conflicts:` (site-owned now), `added` is the two docs pages + the shared renderer, and `siteChanged` is the same five files as before.
- Checked for case-colliding paths across the tree (a macOS/Windows checkout hazard): none - `Markdown.jsx` and `markdown.js` differ by extension, not case.
- Receipts: 562 tests / 0 fail (7 new), 39 gates, template + sync current, dogfood doctor PASS.

### The fourteenth pass, third corner: destinations and roots

- `create <dir> --root <other>` silently wrote only `--root` -> refused by name, nothing written.
- a root that is not a site reported `Cannot find module ... imported from lib/root.cjs` from `check` and an ESM loader stack from `sync` -> one named line from both, via a `coreforge_*` refusal code.
- Swept destination shapes (spaces, unicode, deep parents, trailing slash, relative cwd), `create` twice, and the update flag combinations: all behaved; `--adopt --check` and `--write-needs --check` refuse by name.
- Receipts: 564 tests / 0 fail (2 new).

### The fourteenth pass, fourth corner: doctor was not the truth

- Swept every profile (`landing`, `content`, `docs`, `app`, `static`), the `ledger` theme, `--docs-only`, and every publisher set through `create` -> `doctor` -> `check --all` -> `update --check`. `app` is refused by name (the stamped template ships the docs half) as designed; everything else was green except the two docs shapes.
- `--docs-only` and `--profile docs` passed `doctor` and failed `check --all` on the layout gate: a docs-only tree ships no `web/src/pages/layout.jsx`, and the gate threw instead of reading `docsOnly`. Fixed; the gate skips like `check-ownership`.
- The hiding place was doctor itself: it ran the tier-1/2 slice. It runs the full battery now.
- mycelium: `check --all` = 36 gates, only `lock` fails (coreforge 1.8.4 is unpublished in this sandbox, so the lock cannot resolve it) - everything else green, including the docs-link and theme legs against baseurl `/mycelium`.
- Receipts: 565 tests / 0 fail (1 new), 39 gates, dogfood doctor PASS.

### The fourteenth pass, fifth corner: the name, the flag, the release verbs

- `create --name Xy` then `npm run build` failed `SHIPPED: poststruct refused the baked tree` (`title 2 chars`) - the home title carries the tagline now; a one-character name (every page title under the floor) is refused.
- `create --template <dir>` accepted the flag and stamped the shell's own tree - refused, `--template` is `update`'s.
- `release-notes` / `verify-release` in the wrong directory: bare `node:fs` ENOENT stack -> named.
- `publish declare` on a non-site: `ENOENT` -> named.
- Verified end to end: `create --name Xy` -> `npm install --prefix web` -> `coreforge build` = 7/7 pages, `HEAD: PASS`, `SHIPPED: PASS`.
- mycelium end to end with the merged shell: `update` (no `.gitattributes` conflict), `--write-needs` seeded the three shared pages + their routes, `sync:check` PASS, `update --check` "up to date", web build 27/27 pages with `HEAD: PASS` + `SHIPPED: PASS`, `check --all` 36 gates with only `lock` failing (1.8.4 unpublished here).
- Receipts: 570 tests / 0 fail (5 new), 39 gates, template + sync current, dogfood doctor PASS.

### The fourteenth pass, sixth corner: the release body

- `node lib/release-notes.cjs 1.8.4` on the staged cut: the `[1.8.4]` section was dated 2026-12-05 and held one older section, while `## [Unreleased]` held **22** sections (everything since). The publish lane pipes that output into `gh release create --notes-file`, so tagging as staged would have shipped a body that omitted every fix in this release.
- Guard: `release-notes` refuses while Unreleased is non-empty, naming the count and both fixes. The existing test now asserts the guard in the pre-release state and the body in the post-release state.
- Folded all 22 sections under `## [1.8.4] - 2026-12-16` (never tagged, never published: npm stops at 1.8.3, no `v1.8.4` ref). `release-notes 1.8.4` now emits 24 sections.
- Release preflight receipts: 570 tests / 0 fail, 39 gates, `lint:docs` PASS, `ACTION PINS: PASS (26 refs / 8 workflows)`, `check:pack` clean, `doctor: 0 fail(s) - PASS`.
- Adopter path proven from the **packed tarball**: `npm i -D coreforge@file:coreforge-1.8.4.tgz` -> `npx coreforge create` -> `npm ci` -> `doctor` PASS (34 gates) -> `npm i --prefix web` -> `build` = 7/7 pages, HEAD PASS, SHIPPED PASS (armed from the site's own poststruct), `build --verify` PASS (PERF included), `check --all` 37 gates, `publish declare --check` PASS.
- `bundler-cache: true` with no committed `docs/Gemfile.lock` is not a bug: setup-ruby's own README says "when there is no lockfile, one is generated with `bundle lock`... it works exactly like `bundle install`".

### The fourteenth pass, seventh corner: answers and pins

- Fuzzed `create` with hostile answers: apostrophes, double quotes, `</script>`, `$HOME`, backticks, emoji, a newline. All escaped or refused by name; only padding leaked through -> every string answer is trimmed on both the flag and `site.json` paths now, and a whitespace-only name is "missing name".
- `update` on a tree pinning `coreforge: file:...` rewrote the pin to `1.8.4` (unresolvable) -> non-registry specs are ignored with a named line; registry specs still move.
- `release-notes` guard merged (#253) with all 22 Unreleased sections folded under `[1.8.4] - 2026-12-16`.

### The fourteenth pass, eighth corner: the identity, when it is broken or stale

- Broke `site.config.js` and ran every verb: `sync`/`update`/`build` printed `node:internal/modules/run_main` stacks; `check`/`doctor` failed with a bare `Unexpected token '}'` and no path. `loadSiteConfig` refuses by name now, both script tops catch it, and eight gates print `GATE: FAIL (coreforge_bad_site_config: ...)`. `check --all` on a broken config: 0 internals stacks, 8 named refusals.
- Removed a route from `site.config.js` and rebuilt: `7/7 pages` still, `/privacy` still in dist. Cause: the web bundle renders `web/src/site.config.js` (the synced view), and `build` said nothing. `build` now warns `the synced identity is stale` before rendering; after `sync` the same tree renders `6/6` and dist is clean. `sync --check` (and doctor) already failed on the drift - the build was the one surface that stayed quiet.
- Checked, not assumed: `dist/` IS cleaned by the prerender (deleting a page dir and rebuilding did not resurrect it once the route was gone from the synced view).
- `node lib/sync.mjs --check` without `--root` resolves the SHELL's own tree (root comes from the file's location, not cwd) - the first version of the build probe checked coreforge instead of the adopter and stayed silent. The probe passes `--root` explicitly now.

### The fifteenth pass: one tag, three registries - what the lanes would have done on the tag

Probed the publish lane against mycelium's real shape (`npm,pypi,pypi:native,crates`, tag trigger, `crates-io` environment) by simulating the lane's own bash with stubs rather than trusting the YAML.

- **The gate that judges the lane never ran where the lanes are.** `check-release-lane` was registered behind `has('templates/adopter')`, so it ran in the shell and was skipped in every adopter - including the tree that carried two lanes. It now runs in any tree with `.github/workflows/publish.yml`, resolves the connector registry from `node_modules/coreforge/lib/publish`, and refuses an unparseable workflow instead of `catch { continue }`-ing it.
- **A duplicate artifact name is a 409 on the tag.** Two jobs uploading `dist` (a tree-owned `pypi:native` fragment copied from the shell's `pypi`) composed cleanly and would have died after npm published. Refused in the composition, reported by the gate, and a qualified publisher with no fragment of its own is refused instead of silently rendering the shell's job twice.
- **The npm skip check could not tell "new version" from "registry did not answer".** `npm view ... || true` meant an auth/network/5xx failure published blind and surfaced as npm's E403. Simulated with a stub npm: served -> skip, E404 -> publish, E500 -> named refusal (before: E500 -> publish). The pypi/crates probes already read the code rather than the status; their curls carry `--max-time 30` now.
- **A wrapped `release: { ... }` was invisible to three readers** (`check-release-lane`, `declare`, `--check`) - "no publishers" about a tree that declares three. Read by braces now, written back in place (the key, the indent and the trailing comma stay).
- **`publish declare` in the coreforge repo wrote the adopter flavor** while `--check` auto-detected the shell: the curated lane was replaced and every later `--check` failed. One `flavorFor`, both callers; `publish declare --check .` on this repo PASSes and the lane is byte-identical to its render.
- **`create --publishes pypi` widened the set to npm in silence**, and a stamped package is `private: true`, so the lane it wrote could not cut at all. The widening is printed; the npm gate refuses a private package by name (dry-run still passes).
- Simulated receipts: npm gate 5/5 cases (tag match, mismatch, private push, private dry-run, dispatch); release job first cut -> `gh release create --verify-tag`, retry -> `gh release edit`, attach -> all 5 artifact files with `--clobber`, empty -> named refusal; `release-notes 1.8.4` -> exit 0, mycelium's `0.3.0` -> exit 1 (its `[Unreleased]` carries 5 sections - a mycelium hygiene item, not a shell bug).
- Battery: 583 tests / 0 fail, 39 gates, `doctor: 0 fail(s) - PASS`, actionlint clean on the shell lane, the stamped lane, and mycelium's re-rendered lane.

### The fifteenth pass, the second corner: an update that forgot what it staged

- mycelium carried 4 staged conflicts (`.coreforge/updates/{docs/shell-cli.md,docs/theme.md,packs/README.md,web/index.html}`) from an earlier shell, and `update --check` answered **exit 0 / up to date** over them while `doctor` counted them. Reproduced on a copy of the tree: the first run stages and advances the receipt to the incoming hash; the second run finds `nh === old`, stages nothing, and says `up to date` - so the shell's copy is silently lost the moment a human takes doctor's "merge or delete them" advice.
- Not a spurious conflict: each of the four differs from both the receipt and the incoming, and two sibling docs (`why.md`, `how.md`) that a human had hand-applied converge instead - the ownership contract is working. The record was the part that lied.
- Fix: `update` reads the staging dir (`staged:` in the report, counted in `changed`), `--check` exits 1 while anything is staged, and the `next:` line says the shell copy is not in the tree until it is merged and deleted. `tests/update.test.cjs` now asserts the honest second run and that deleting the copy is what clears it.
- Battery after: 583 tests / 0 fail, 39 gates, doctor PASS.

### The fifteenth pass, the third corner: what a stamped tree links to

- Stamped a throwaway tree with mycelium's identity and walked every shipped `.md`: `packs/README.md` linked `../MANIFEST.md`, which is the SHELL's per-file receipt and does not exist in an adopter - one dead relative link in every stamped tree, in the page that documents the packs contract.
- Same file: `[__AUTHOR__/packstruct](https://github.com/__AUTHOR__/packstruct)` filled with the site's DISPLAY author, so mycelium's tree read `[Mycelium contributors/packstruct](https://github.com/Mycelium contributors/packstruct)` - a URL with a space in it, dead. `dhaupin/freestruct` already had `__LANE_REPO__` for exactly this reason; the other five family rigs had nothing.
- Fix: `__FAMILY_OWNER__` (filled `dhaupin`) for the family repo paths in `packs/README.md` and the two `web/scripts/*.mjs` provenance comments; the dead MANIFEST link is dropped from the template's related-docs line. Both are tokenizer transforms in `lib/template.mjs`, so the dogfood's prose stays natural.
- Test: `tests/template.test.cjs` stamps a tree and refuses (a) a relative markdown link that does not resolve, (b) a link destination containing whitespace, (c) an unfilled token. The pre-fix tree failed (a) and (b) - verified against `/tmp/stamp-probe`.
- Battery: 584 tests / 0 fail, 39 gates, doctor PASS.

### The sixteenth pass: the create matrix

- Stamped nine `create` configurations and graded each with `doctor`, `check --all`, and `publish declare --check`. Two classes of failure, both in the stamp itself:
  - `--publishes npm,pypi` and `--publishes crates` produced a tree whose own `release-lane` gate refuses on the first check (declared publisher, no `pyproject.toml` / `Cargo.toml`), while `create` had already printed PASS. The gate's message is right; the stamp should never get there.
  - `--publishes npm,pypi,pypi:native,crates` threw a raw Node stack from `render.cjs` after writing 97 files, because a qualified publisher must ship its own job fragment and a fresh tree has none.
- Fix: `create` validates the publisher set before a file is written (the same phase that refuses an unresolvable theme/layout/profile), naming the file to create first; the `applyPublishers` call site is wrapped so a renderer error is a named FAIL, not a stack. `tests/create-publishers.test.cjs` now asserts the refusal leaves nothing behind and that the documented path (manifest present) stamps and renders.
- Clean in the matrix: default, `npm`, `--theme ledger`, `--docs-only`, an apostrophe name, and `crates` with a `Cargo.toml` present. `--layout kit` still refuses by name (no kit layout ships), which is correct.
- Battery: 585 tests / 0 fail, 39 gates, doctor PASS.
- Closed the loop on the mycelium lane against the merged fix: copied mycelium's tree, ran the merged `main` renderer over its declaration (`publishes to npm, pypi, pypi:native, crates`), and the output is clean - `grep -c '{{mode_name}}'` is 0, no unrendered `{{token}}` survives, the YAML parses to six jobs (`publish`, `publish-pypi`, `publish-pypi-native`, `publish-crates`, `release`, `verify`), and every publish step carries `if: inputs.mode != 'dry-run'` (the mode gate renders as a condition, not a step name, which is why a step-name search for it finds nothing). Under 1.8.3 the same call emitted the literal token into mycelium's tree-owned `pypi.native.adopter.yml` and the lane did not parse, so the fix is proven where it was found.
- Vant lane pass, and the one class the battery could not see. mycelium's `integrations/vant/srv/mycelium-sidecar/` carried a 1,271-line suite that no CI job ran: `testpaths = ["tests"]` is what `python -m pytest -q` obeys, and every python job runs exactly that. 29 tests over a live HTTP server - wire contract, token roles, WAL replay, lock loss, backup - collected zero. All 29 pass; they were never asked. Fixed in the adopter (`testpaths` gains the sidecar dir), the wire contract is now pinned by four tests (declared routes vs dispatch branches, role sets, both README tables) plus a per-route role matrix, and the shipped README's table gained the four routes it was missing. Filed as coreforge issue #261: a test file that no runner reaches is a gate we do not have, and `check-release-lane` already proves the shell can read workflow YAML to answer "does this job run what it installs" - the same read answers "does anything run this test".
- The manifest painted the wrong half of the pack, on every light-default site. Bumping railyard (the second adopter, pinned at coreforge 1.5.0) to 1.8.3 and running its battery surfaced it: 27 gates pass, the tree is sound, but `sync` wanted to repaint `web/public/site.webmanifest` from `#edf3f2` to `#0a1113`. That is not a stale surface, it is `manifestPaper` hardcoding `paperMap(...)[first].dark` whatever `theme.defaultMode` says - so the 1.7.1 fix (a pale status bar on every dark site) overshot into a near-black splash on every light one, the dogfood included, because the shell is `defaultMode: 'light'` and the gate only compared generated-to-generated. `prePaintPaper(site, css)` is the one derivation now (default scheme AND mode), `sync` delegates to it, and `check-theme-boot` reads the manifest and refuses a colour that is not the first-paint paper, at `file:line`. Family census at the same time: railyard 1.5.0, monoforge/govstruct/tresridge/memstruct/gamestruct 1.7.0, mycelium 1.8.3 - the laggards get their bump after this cut, not before it.
- A hand-written lane was judged as a rendered one. Running the local shell against the family found railyard (stamped at 1.5.0) red on RELEASE LANE, which 1.8.4 newly runs in adopter trees: its `publish.yml` verifies the registry, integrity, provenance, the release and the tarball by hand, so it has no `--npm`/`--gh` ladder and never will - it has no `publish:` block to render from. The gate was right to refuse a hand-rolled copy of the ladder and wrong to name two missing steps instead of the one missing declaration. Both ladder messages now end with the cause. The census that came out of the same pass: railyard 1.5.0 (no declaration, light-default), monoforge/govstruct/tresridge/memstruct/gamestruct 1.7.0, mycelium 1.8.3 - and the 1.7.0 trees will go red on META (govstruct: three descriptions outside 70-165) and NAV (monoforge: a `Kit` link with no route) the moment they bump, which is content work, not shell work.

### The seventeenth pass: the Docker Hub connector (Vant + mycelium ship images)

- Vant will publish `vant-os` / `vant-dashboard` to Docker Hub, and mycelium is adding an image, so the publish lane needed a registry the family did not have. `lib/publish/docker.cjs` is the fourth connector: `docker build` + `docker push`, version from `package.json`, manifest `Dockerfile`, and the proof is the **digest**, not the tag.
- **The OIDC law gained its one declared exception, and kept its teeth.** Docker Hub has no trusted publishing, so the connector declares `credentials: { kind: 'stored', names: ['DOCKERHUB_USERNAME','DOCKERHUB_TOKEN'], why }`. `registry.validate` refuses a stored credential with no names or no reason; `check-release-lane` refuses a lane that reads *any* `secrets.X` no connector declares, so the exception cannot be used as a door for a hand-rolled token. `docs/connectors.md` says it out loud where the old text said "a connector that needs a stored token is not a connector".
- **The image name is derived, not copied.** `<DOCKERHUB_USERNAME>/<package.json name, scope stripped>` - the repository name from the tree, the namespace from the account that owns the token. No image coordinate in a config to drift.
- **The digest is the identity.** The push records the manifest digest the registry minted, uploads `image-digest.txt` (the release attaches it), and the in-job proof runs `verify-release --docker <image> --version <tag> --digest <sha256:...>`, which mints a pull token, reads `Docker-Content-Digest` from the served manifest, and refuses a value the cut did not push. A repointed tag fails the cut instead of a user's `docker pull`.
- Dry-run shape: the build runs (under a local `dry-run/` name), the login/push/proof/upload do not - the digest file does not exist in a dry-run, and `if-no-files-found: error` would have red the run that publishes nothing. `docker push` joined `PUBLISH_VERB`, so the renderer's guard composition covers the push step too.
- Gate: `NEEDS_MANIFEST` gains `docker: 'Dockerfile'`, and `REGISTRIES` gains `['docker.io', /docker push/]` so a second lane pushing images is refused like any other duplicate mirror.
- Receipts: live against Docker Hub - `library/hello-world` served `sha256:8c1bdb...abdd1` and PASSed; a wrong `--digest` FAILed "the tag was repointed, or the push did not land"; an unknown repository FAILed "does not exist, is private, or the name is wrong (Docker Hub answers 401 for all three)". End-to-end adopter door: a scratch tree with `release: { publishers: ['npm','docker'] }` + `Dockerfile` rendered a four-job lane (`publish`, `publish-docker`, `release`, `verify`) via `publish declare`, `--check` PASSed, `check-release-lane` PASSed with the file and FAILed by name without it.
- Tests: +6 (connector law x2, render guards per flavor, undeclared-secret refusal, declared-secret pass, the docker ladder's three shapes over a local server). Two existing pins were made drift-proof instead of bumped: the "known connectors" list is read from the registry, and the missing-workflow refusal counts `registry.all().length`.
- Battery: 594 tests / 0 fail, `npm run check` clean, PROSE + pins PASS, template regenerated (75 files).
- Version note: the entry sits under `[Unreleased]`, not in the staged `[1.8.4]` section - a new connector is a feature, and `release-notes` refuses a cut whose body would omit merged work. So 1.8.4 (staged, untagged) cannot be tagged as-is: the maintainer folds this into it or cuts 1.9.0. Nothing was tagged here.

### The eighteenth pass: 1.9.0 staged (the fold, and the token that froze)

- **1.9.0 is the staged version now, not 1.8.4.** 1.8.4 was never published (npm latest is 1.8.3), so its staged section is folded into `## [1.9.0] - 2026-12-16` with the Docker Hub connector - a heading for a version that never shipped is a lie the changelog would carry forever. Bumped: `package.json`, `web/package.json`, both lockfiles (2 spots each), the README status line, the fold note, and the dogfood receipt (`npm run template` then `coreforge update --adopt` -> `STAMP RECEIPT: PASS (at 1.9.0, 97 files)`). No tag.
- **The bump found a token that had been frozen since 1.8.1.** `npm run template` at 1.9.0 wrote `version: 1.8.4` into `templates/site/docs/connectors.md` where `__SITE_VERSION__` had been: the version pass matches the shell's CURRENT version, so every docs page whose frontmatter was written at an older release leaked that number into the template. `theme.md` and `release-lanes.md` have shipped `version: 1.8.0` in every stamp since 1.8.1, and nobody could see it - the dogfood's own tree is correct, only the stamped copy was wrong. Fix: the docs frontmatter `version:` field is tokenized structurally (any number, not the current one), plus a template leg that refuses a literal there. Same class as 1.6.0's prose and 1.7.0's dependency pin: a value match holds only until the value changes.
- Receipts: 595 tests / 0 fail (the new leg included), `npm run check`, `lint:docs`, `ACTION PINS` PASS, template 75 files, receipt at 1.9.0.
- **The railyard pass found a gate that refused a legitimate adopter file.** `BRAND-CENSUS` walked `web/` + `docs/` in every tree and refused any path carrying the site's own name, so railyard's `web/public/railyard-logo.jpg` - the site's own art, named the obvious way - failed its own census. The leg earns its keep in the shell (the art master shipped as `flowforge-logo.jpg`; `create` must never stamp shell art), but in an adopter tree the literal list comes from the CURRENT config, so it could never catch a previous brand there: it only ever refused a legitimate file. Scoped to the shell (MANIFEST.md), PASS line says which half ran, two legs cover both halves.
- railyard's other two update blockers are its own: `.prettierignore` declares none of the three staging mounts (`mounts/{local,private,public}`), and its `publish.yml` is hand-written with no `publish:` declaration (npm only, `railyard-core`). Both are adopter work; the mounts one is PR-able today, the lane one waits for 1.9.0 on npm.
- **The vant probe: every coreforge verb refuses a product repo.** `dhaupin/vant` is `vant-os` 0.8.6 - a Node package with a `Dockerfile`, its own `docker.yml` (single-platform `docker build`, Docker Hub push, registry-digest read + signing) and a hand-written `release.yml` (npm OIDC, manual-first cut per vant#275) - and no `site.config.js`. So `publish declare --publishes npm,docker` answers `FAIL (no site.config.js at /tmp/vant/site.config.js - not a stamped site)`, and `doctor` answers the same: the publish lane (the 1.9.0 Docker connector included) is reachable only from a stamped site. Two ways out, and it is an owner call: (a) vant becomes a stamped site (it gets site.config.js + the shell's web/), or (b) the lane reads its `release:` block from `package.json` when the tree has no site.config.js - a product repo is not a site, and vant is a product. Not built on spec.
- vant's lane is richer than the connector in two places worth remembering before anyone "simplifies" it: tags come from `docker/metadata-action` (branch, semver, checkpoint-*), and the pushed digest is read back from the registry and signed. A `publish declare` cut pushes `<version>` + `latest` and records the digest, so adopting the lane wholesale would drop both.
- **A la carte + multi-package, built (1.9.0, staged).** The lane needed exactly one thing from a tree - a `release: { ... }` object - so a product repo now declares it in `release.config.json` and gets the lane with no site (`publish declare --publishes npm,docker .` creates both, tag trigger armed). And a tree with two packages declares `release.packages: [{ dir, docker }]`: the tag names the package (`vX.Y.Z` root, `<name>@<version>` nested), a resolve step matches it at run time (nothing copied into the lane), the image job is guarded on the resolved package, every run step defaults to its dir, and the release job is `!cancelled() && !failure()` so a skipped image job does not skip the release. Prereleases now publish under `next` and `verify-release` reads the tag it wrote (vant-dashboard is `0.1.0-alpha.1`; without this, `npm i vant-dashboard` would serve an alpha). Four bugs the render caught and fixed: `a || b && c` precedence in the docker guard, `on.push.tags` firing only on `v*` (a nested tag never started the lane), `!cancelled()` parsing as a YAML tag, and the resolve step running before the npm floor (job defaults would have pointed at an unresolved dir).
- **The vant pass, with the lane built.** A la carte works on the real tree: `publish declare --publishes npm,docker .` created `release.config.json` + the lane in `dhaupin/vant` (no site config), and with `packages: [{dir:'.'},{dir:'web/dashboard',docker:false}]` both resolve against vant's real versions - `v0.8.6` -> `vant-os` from `.` (docker true), `vant-dashboard@0.1.0-alpha.1` -> `web/dashboard` (docker false) - and both pass the gate. The dashboard does NOT pass in the real tree: it is `"private": true`, so the gate refuses by name ("a private package cannot cut - remove private"), which is the first thing vant must do to ship it. Vant's cutover checklist, from the gates: delete `docker.yml` and `release.yml` (three lanes fire on a version tag, two mint the release, two publish npm, two publish docker.io - `check-release-lane` refuses all five, correctly), drop `private` on the dashboard, and decide whether `vant-os`'s `files: ["...","web/"]` should keep shipping the dashboard's source once the dashboard is its own package (it ships twice today).
- **Family state after 1.9.0 (all measured, none guessed):** coreforge `publish declare --check` PASS; railyard and monoforge declare no publishers (their hand-written lanes pass the lane gate, but the lane is not declared - blocked until 1.9.0 is on npm, since their CI installs their own pin); mycelium HAS a `release:` block but its lane on disk is stale against 1.9.0 - the diff is the private-package refusal block, which the pre-change HEAD renderer also produces, so that predates this work and clears on `coreforge update` + `publish declare` after the release.
- **A la carte is measurable now:** on a product repo `coreforge check` runs 12 gates and skips 29, and the four identity gates fail with `coreforge_no_site_config` naming the fix. The lane, the lock, the language gate, and the docs-format gates all run without a site.
- **vant's shipping shape, confirmed by the owner: `vant-os` + `vant-dashboard` + `vant-relay` ship, `vant-home` stays private.** Declaring it (`packages: [{dir:'.'}, {dir:'web/dashboard', docker:false}, {dir:'web/relay'}]`) resolves all three tags and refuses exactly the two things vant still has to fix: dashboard and relay are both `"private": true` (the gate refuses each by name), and relay would build an image but the tree carries only `./Dockerfile` - no `web/relay/Dockerfile` - so `publish declare` refuses the declaration by name until that file exists. `vant-home` needs no flag at all: not declaring a dir is how "stays private" is expressed. Two notes for the cutover: both web packages are `0.1.0-alpha.1`, so they publish under `next` (a plain `npm i vant-dashboard` keeps resolving `latest` until they promote), and `vant-os`'s `files` still includes `web/`, so the dashboard and relay sources ship inside the server tarball as well as in their own - `!web/dashboard`, `!web/relay` (and `!web/home`) belong in the root `files` unless the server serves them at runtime.
- **Channels, audited rather than assumed.** The user asked what coreforge does about `latest`/alpha/dev. npm was already derived (prerelease -> `next`, ladder reads it back); two other channels were not. Docker built and pushed `:latest` unconditionally - an alpha would have repointed the tag every `docker pull` resolves - and `gh release create` marked an alpha as a normal release, which GitHub then serves as the repository's Latest. Both now derive from the version like npm does, and `verify-release` asserts the release flag, so a cut in the wrong channel reds the ladder. `dev`/`canary` remain unmapped on purpose: every prerelease shares `next`, and a second prerelease channel is a knob nobody has needed yet. Docs: DEPLOY.md "Channels: what a version means"; tests: `tests/publish-channels.test.cjs` (5 legs, executing the derivations against a docker stub).
- **Two vant issues filed** (owner's call, not coreforge's): #782 the `vant-os` tarball ships all three frontends (717 entries, 279 web files, ~3.3 MB of 11 MB unpacked; their own `PACK_POSTURE` already warns `PACK_SHIP_WEB`), #783 `web/relay` has no Dockerfile so the second image lane cannot be declared.
- **QA pass: stamped real sites, installed the packed tarball into them, ran the ladder.** Four bugs, all of them invisible to the dogfood because it is the one tree whose values match the template defaults. (1) `update` rewrote a root-mounted identity: `siteFromConfig` used `||` for `docs.baseurl`, so `''` fell back to `/<name>`, and a fresh site's first `update` rewrote `site.config.js`, every docs link, and left `docs.url` stale - now `??`. (2) The docs-links gate read the baseurl token instead of its value, so `baseurl: ""` became the prefix `""` and a fresh stamp refused all eight of its own links (`use ""/why/`); a quoted `/sub` silently disabled the prefix check - now parsed like `check-docs-frontmatter`. (3) `verify-release` with no flags printed a Node stack trace outside a checkout - usage now answers first. (4) `publish declare` accepted `{ "dir": "../outside" }` and rendered it as the job's `working-directory` - absolute and escaping dirs are refused, the rest normalized. Verified after: a root-mount stamp and a `/qasub` sub-path stamp both `doctor` PASS and `update --check` "up to date"; `tests/update-roundtrip.test.cjs` is the regression, and it fails when the `??` is reverted.
- **Probed the CLI's failure modes on an empty tree** (all sixteen verbs/args): every one fails by name except the `verify-release` stack trace above. `create` refuses an invalid identity with each error named (`docs.baseurl must be "" for a root mount...`), `publish declare` refuses non-array packages, unknown package keys, a non-boolean `docker`, a duplicate dir, and a dir with no `package.json`.
- **Ran the adopter's first-hour path end to end** (create -> install the packed tarball -> `npm run build --prefix web` -> `coreforge build`). The web build is healthy (7/7 pages, SEO audit clean) but `coreforge build` refused the fresh stamp: `FAIL why/index.html: internal link to missing target: qasub`, because `--npm qasub` wrote the package *name* into a field the footer renders as `href={site.npm}`. Fixed: a bare `--npm` name expands to the npmjs URL (the `--repo owner/name` shorthand rule), and a bare `org`, `org.url`, `maker.url`, or `npm` is now refused by name in `create` and in the identity validator - the `docs.host` rule applied to the three link fields that had escaped it. After: the same stamp passes `coreforge build` (`SHIPPED: PASS`, 8 baked pages, 0 warnings). Verified the family configs still validate: mycelium, monoforge, railyard all `valid`.
- **Probed the one shape nothing had exercised: a docs-only stamp with a publish lane.** `create --docs-only --publishes npm` -> install the packed tarball -> `doctor`/`sync --check`/`publish declare --check`/`update --check`/`build`, then the lane's own steps by hand. Three findings, all fixed. (1) The stamped `test.yml` ran the three app-surface steps unguarded, and a docs-only tree has no `web/package.json`, so every one of them died with npm ENOENT - the adopter's first push was red with no lane at all; they now carry the `hashFiles('web/package.json')` guard the optional tools already used. (2) `--publishes` left `"private": true`, and the lane refuses a private package at the cut (EPRIVATE, confirmed: `npm error code EPRIVATE / This package has been marked as private`) after the tag exists; a stamp that declared publishers now gets `"private": false`, and the default stamp prints the DEPLOY.md reminder. (3) `update` printed "up to date" and then rewrote the receipt: generated surfaces are written by sync/declare after the template walk, so `create` recorded pre-sync hashes and `update` dropped the rows - `create` now syncs before writing the receipt, `update` records a generated row from disk instead of dropping it, and both hash text through one `hashFor`. A root-mount docs-only stamp is now a byte-for-byte fixed point of `update`, receipt included; the web shape is too. Rejected a `check-release-lane` leg for (2): every default stamp declares npm by design, so the leg would fail every fresh tree - the lane's cut-time gate and the printed reminder are the honest place.
- **Chased the receipt's package.json row into the adopt path, as the previous entry promised.** The row itself is inert by design (a merged manifest always records the template render, and nothing reads it back), so the lie costs nothing - but the same `nh`-for-every-row rule ran through `--adopt`, where it does bite: adopt recorded the template render for the generated surfaces, whose content on a docs-only tree is the site's own projection, so `update --adopt` then `update` rewrote `docs/assets/content.css` while reporting "up to date". Both paths now share one `receiptHash` (render for a walked file, disk for a generated surface, render again for a merged manifest), and the new test fails without it ("adopt recorded a render that is not in the tree"). Also refreshed the dogfood's own receipt: PR #276 edited `templates/adopter/.github/workflows/test.yml` and left the row pointing at the old render, so `update --check` on main printed `siteChanged` and exited 1 - the ritual's step 3 covers it, but a clean main is cheaper than a footnote. Probed the documented release ritual end to end in a copy (bump both manifests + README + `npm run template` + `update --adopt` + `update --check` + `npm test`): clean, `templates/site` byte-identical on a second run, and the census leg names the README with both versions when only the manifests move. No tag.
- **Closed the drift silence flagged at the end of the adopt round.** `--adopt` records the shell's render, so a shell file whose bytes differ is recorded as the site's; the file is then frozen (the next shell change to it arrives as a staged conflict, never an update) and nothing said so. Probed the whole consequence end to end in a copy: adopt a tree with an edited `web/src/components/Footer.jsx`, then move that component in a second shell - `conflicts: web/src/components/Footer.jsx`, a staged copy under `.coreforge/updates/`, and the site's edit still in the tree. So the outcome was already safe; only the notice was missing. `--adopt` now prints `drifted: ...` plus the remedy at the moment of the decision. Built a standing `drifted:` report on every update first and **threw it away**: the dogfood lists six files it legitimately owns (the docs pages and lanes it is the source of), so the line would print on every clean run and teach people to skip reports - the exact failure mode the ownership comments warn about. Adopt-time only, documented in DEPLOY.md. Two tests, one of which fails without the fix.
- **Swept the a la carte lane (`release.config.json`, no site) and the create matrix.** Twelve declarations (singles and pairs), five profiles × two publisher sets, determinism, name/answer edges, and the CLI's refusal paths. Four bugs, all fixed in one round: (1) `check-release-lane` read only `site.config.js`, so a product repo's docker/pypi/crates declaration was never checked against its manifests - the gate passed a lane with no Dockerfile that would die mid-cut; it reads both surfaces now through `declaredRelease`. (2) `create --publishes docker` stamped 97 files and then failed its own `doctor`: the pre-write manifest list was hand-kept and had gone stale when docker landed - it lives in `missingManifests` now, and create refuses before writing (a Dockerfile already in the target dir is honoured). (3) `--publishes ''` widened to npm silently; refused by name in both verbs. (4) `coreforge check` in a product repo failed four site gates about a missing `site.config.js`, so the a la carte tree could not run the lane gate in CI; those gates skip when there is no site AND no stamp receipt, and a stamped tree that lost its config still reds. Clean: determinism (two stamps, zero diffs), `--profile` × publishers × docsOnly, unknown-flag refusal, file-as-dir, missing answers, `pypi:native` fragment refusal, duplicates deduped, whitespace trimmed. Left for a later round: `--profile app` is unreachable from `create` (the template ships the docs half; the refusal says so), and the site name is written into `package.json` verbatim, so `--name "My Site"` + `--publishes npm` stamps a manifest `npm publish` refuses with `Invalid name`.
- **Closed the second finding from the sweep: the display name was the npm package name.** `--name "Vant OS"` stamped `"name": "Vant OS"`, and `npm publish` refuses that at the cut with `Invalid name` (verified with `npm publish --dry-run`, and with a legal control that publishes clean). `package.json` carries `packageName` now - the slug of the display name, or a bare `--npm` answer (`@vant/os`) when the caller names the package they already have - so `create --publishes npm --name "Vant OS"` yields a manifest npm accepts. A name that slugs to nothing is refused before a file is written. Token `__PACKAGE_NAME__` added to both site mappers (the same place the "three brand choices" bug came from: a key missing from one mapper fills empty). Suite 650. Still open: `--profile app` is listed but unreachable from `create`.
- **Retired the `app` profile, after scanning the family.** The scan is the receipt: every dhaupin repo (100) was asked for `site.config.js`/`.mjs`/`.cjs` and the profile line read from each - 15 trees carry a site config (coreforge, mycelium, packstruct, railyard, monoforge, govstruct, tresridge, poststruct, eyestruct, gamestruct, crashtest, memstruct, dhaupin.github.io, civic-bestiary) and **none declares `app`**: two say `landing`, the rest take the default, one says `site` (see below). vant and synmergia have no site config yet; both will carry a web *and* a docs site when they move, so neither needs a docs-less type. Retiring it alone would have been a regression - `check-profile` refused `docs.enabled: false` under every other profile, and the docs-less landing tree is a shape this repo already tests (`tests/docs-only.test.cjs`, TASKS 1048) - so the switch moved to where it belongs: `docs.enabled` is unconstrained for any profile, `docsOnly` stays the `docs` type's own. `--profile app` now refuses as unknown and names the registry. Fixed the gate that shape needed on the way: `check-theme-parity` read `docs/_layouts/default.html` unconditionally and died with an ENOENT stack on a docs-less tree; it compares the web surface alone now (and still fails by name when a docs half has no theme surface). Verified: docs-less tree `doctor` 0 fails / 29 gates (was 1 fail), suite 653.
- **Found for tresridge (not coreforge's): `profile: 'site'` is not a profile.** Its `site.config.js:52` declares `profile: 'site'`, which is in no version's registry - the owner's commit titles ("config: profile 'site' is not a profile") show it was hit and papered over. It is green today only because `check-profile` was tier 3 (behind `--all`) in 1.7.0, the version tresridge pins; 1.9.0 promoted it to tier 2, so the upgrade turns that tree red on its first `coreforge check`. Filed on the repo.

## 2026-12-19 - the release lane becomes a switch (and the tresridge fix lands)

The user's direction after the `app` retirement: profiles are seeds, not types, and the switches (web / docs / release / packs) are what a tree actually owns. First switch landed - the release lane.

- **Found**: `create` without `--publishes` refused the *empty flag* with "drop `--publishes` to stamp without a lane", then stamped a 290-line npm lane anyway, into a `"private": true` package the lane refuses at the cut. Every three-page site carried a workflow that could only fail.
- **Fixed**: no publishers -> `release: { publishers: [] }` + no `publish.yml` + a named stdout line; `publish declare npm` renders the lane later (tested: lane appears, `--check` PASS, doctor PASS after `sync`).
- **Found on the way**: `templates/site/` is generated, so the release line had to become a token (`__PUBLISHERS__`) in `lib/template.mjs`; a hand-edit to the generated file is silently reverted by the next `npm run template`.
- **Found on the way**: `doctor`'s LANE receipt threw "could not render" on a deliberate no-publisher tree; new `declaresPublishers()` reads the raw declaration (an empty set is refused by `declaredRelease` on purpose).
- Tests: 655/655 (`npm test`), battery + doctor green. Three tests that assumed every stamp carries a lane were updated to declare one (the round-trip test now asserts the absence).
- Also landed: **tresridge** `profile: 'site'` -> `'landing'` (dhaupin/tresridge#86, merged to `staging`; the gate failed on their pinned 1.7.0 too - it just never ran, tier 3 there). And **packstruct**: issue dhaupin/packstruct#148 (a registry page for adopting projects) + PR dhaupin/packstruct#149 (a "Projects using packstruct" section - 16 repos verified by walking `packs/`).

## 2026-12-19 - packs get a namespace (and the family gets a spec ask)

The user's call: `packs/public/presets` is too generic, so a pack name carries its project (`coreforge-presets`, `crashtest-<pack>`), flat, enforced by the linter.

- **Filed packstruct#150** (feature): require a dash in every pack name (flat over subdirs - one regex, no nested walk, cannot be half-namespaced), plus a rename/alias contract (`renamedFrom` in the manifest, a lint that fails an old name still in the tree, a host resolution order, optional `deprecatedSince`). Explicitly recommended AGAINST a central alias registry and prefix/wildcard aliasing - the squatting surface.
- **Renamed coreforge's own pack**: `packs/public/ledger` -> `packs/public/coreforge-ledger`, manifest name updated, `renamedFrom: ["ledger"]` recorded. First cut had a `PACK_ALIASES` map; the maintainer's call killed it - **no aliases anywhere, break and alert instead** - so `renamedTo()` only feeds the refusal message (`it was renamed "coreforge-ledger" - pass --theme coreforge-ledger`), in both `create` and `check-pack`. Nothing resolves an old name.
- Tests: 656/656 (new: the alias stamps the new name and writes no old directory), battery + doctor green.
- Still open in the family: every other repo's packs are unprefixed (crashtest 9, poststruct 12, govstruct 14, vant 24, eyestruct 6) - blocked on packstruct#150's alias contract, since a mass rename without one strands whoever vendors those packs.

## 2026-12-19 - the pack namespace survives the token pass; the layout slot goes flat

Two bugs the rename exposed, both caught by looking at what the template actually shipped.

- **The token pass split the pack name.** `docs/theme.md` was regenerated with `packs/public__DOCS_BASEURL__-ledger` and `--theme __NAME__-ledger`, because `/coreforge` (the docs baseurl) and `coreforge` (the brand) are blind `split/join` replacements. `applyToken` now requires a whole identifier on both sides, the residue scan uses the same rule, and a regression test pins the pack name. This is the general fix - any future kebab-named family asset containing the brand was going to hit it.
- **The layout-kit slot could not pass the pack lint.** `packs/public/layouts/<kit>/` is a nested directory under the pack root: `packstruct lint` refuses it with `VIOLATION layouts [manifest-missing]`, verified. Kits now resolve at `packs/public/<name>/layout.jsx` (flat, no fallback - no kit ever shipped nested), and `create --layout` names the exact path it looked at when it refuses.
- 657/657 tests, battery + doctor green.

## 2026-12-19 - QA matrix: every profile x publisher x theme, plus the à-la-carte cells

`labs/qa-matrix.sh` stamps a throwaway tree per cell and runs `doctor` on it. Sixteen cells plus the off-by-config shapes:

- `landing`, `content`, `static` x `{no publisher, npm}` x `{default, coreforge-ledger}` -> **all PASS**.
- `docs --profile docs` and `docs + npm` -> PASS. `docs + coreforge-ledger` -> PASS.
- `docs.enabled: false` with the `docs/` half removed -> sync PASS, doctor PASS (the docs-off switch is a real switch, not a type).
- `--publishes docker` with no Dockerfile -> refuses, and the message names the fix ("Write the Dockerfile first, then run `coreforge publish declare`").
- `update` on a stamped tree -> `1.9.0 -> 1.9.0`, up to date.
- Two "failures" in the first run were the matrix's own fault, and both are the gate working: a short `--description` (54 chars, the meta gate wants 70-165) and a `docsUrl` that was not `docsHost + docsBaseurl`.

One real bug found: `coreforge create --help` still advertised `app` as a profile ("app has no stamp yet") after #281 retired it. Fixed.

Still unproven: the `web` build of a stamped tree (needs `npm install --prefix web`, out of scope for a matrix cell), and the mycelium/railyard probes.

## 2026-12-19 - 1.9.0 is cut: v1.9.0 on npm, the release object, and the ladder green

Shipped: `release/1.9.0` -> staging (#290) -> main (#291) -> tag `v1.9.0` on `5a19362e`. The publish lane ran green end to end (npm, release, verify) and the hand-run ladder agrees with it:

- `verify-release --npm --allow auto`: served set == this tree's `npm pack` (193 files), identity `coreforge@1.9.0`, installed bin `--version` -> 1.9.0.
- `verify-release --gh --tag v1.9.0 --asset coreforge-1.9.0.tgz`: release exists and is not a prerelease, GH source tarball == `git archive 5a19362e` (498 files, zero drift), asset sha512 == registry integrity.

The final pass before the tag found one thing worth naming: **the release post's index row is the last claim, not the first** - it read "staged, this cut" until `npm view coreforge version` answered 1.9.0, then flipped to the date in a docs-only commit.

The QA evidence for this cut lives in `labs/qa-matrix.sh`: 16 cells (landing/content/static x no publisher/npm x default/coreforge-ledger) plus docs-only, docs-off-in-config, the four-registry lane, and the docker refusal. Beyond the matrix, three trees were installed and built rather than only doctored: a local-linked stamp (7/7 pages prerendered, `coreforge build` audited by poststruct), and a tree stamped by the *published* tarball (install -> create -> tree `npm install` -> doctor PASS -> build 7/7).

Family probes, for the record: **mycelium** pins `coreforge@1.8.3` and its shapes survive 1.9.0 (`profile: landing`, `kit`/`pack` default, `packs/public/mycelium-content` already namespaced); its four-publisher lane (`npm, pypi, pypi:native, crates`) renders the identical job set, checked by feeding its own `pypi.native.adopter.yml` through `publish declare` in a fresh stamp. **vant** and **pipestruct** carry no coreforge dependency (vant's mentions are docs links and a copied staging lane; pipestruct is on packstruct, and the namespace asks are packstruct#150-#152).

Known, deliberate, left alone: the dogfood's own `docs-deploy.yml` (`lib/sync.mjs` in `paths:`), `docs/shell-cli.md` (`redirect_from: cli/`), and `packs/README.md` (the MANIFEST link) differ from the template render by design, so `update --adopt` records them as the site's and says so. Next after this: the preset frame (one pack per preset, the carrier layer) - coreforge#287.

## 2026-12-19 (night) - PM round 1: #236, the gate nobody could reach

`check-fiction-signatures` sat behind `has('docs/fiction')` - a marker no shell surface creates. `check --all` therefore skipped it everywhere (mycelium reported `38 gate(s) ran, 2 skipped` while the direct call failed with six hits). The condition is the docs half now, and the test proves reach through `check --all` on a stamped tree rather than through the gate file. `check` on the dogfood went 32 -> 33 gates ran; `--all` 40 ran, 1 skipped.

## 2026-12-19 (night) - PM round 2: #287 slice 1, the preset frame

Three layers, one validator: `lib/presets.mjs` holds the frame (`routes`, `docsOnly`, `hydrate`, `theme`, `layout`), a pack names a recipe over it (`packs/public/<ns>-preset-<name>/preset.mjs`, calling `preset()` from the new `coreforge/presets` subpath), and `site.config.js` is where the recipe lands. Shipped: `coreforge-preset-landing`, `coreforge-preset-docs`, `coreforge-preset-static`. Explicit flags win over a recipe; an invented switch refuses by name.

Two things fell out of the build. A pack's entry imports the tool by package name, and the template's token pass would have rewritten `coreforge/presets` to `<site>/presets` - an import that resolves to nothing - so `lib/template.mjs` now maps that subpath to `__COREFORGE_CLI__` like the CLI's other spellings. And the new `exports` map made `verify-release`'s consumer probe try `require('coreforge')`: a subpath-only map is not a loadable root, so the probe now checks for a `"."` entry and skips by name, which is what it was already doing before the map existed.

New gate: `presets` (tier 2, `packs/` present) - every preset pack in a tree loads, normalizes, and matches its manifest's `entry`. Slice 2 (the carrier: custom fields and tree-relative hooks) is still open on #287.

## 2026-12-19 (night) - PM round 3: #261, a test file no runner reaches

`lib/gates/check-test-reach.cjs`: workflows + `package.json` scripts in, reach out. `pytest` resolves through `testpaths` (pyproject/pytest.ini/setup.cfg), `unittest discover -s`, `node --test <targets|globs>`, and `npm test`/`npm run x` expand transitively to depth 4. A target it cannot parse adds nothing - the gate may miss, never invent - and a deliberate exception is a `test-reach: allow` line in the file's header.

Proven against the real shape: a fixture with `testpaths = ["tests"]`, a sidecar suite under `integrations/sidecar/`, and a bare `pytest` in CI reds by name, exactly as mycelium's did; an orphan `*.test.mjs` outside the glob reds too; both clear with the header. The dogfood passes (90 test files, 2 runner targets). Tier 3, plus the CI `check` chain.

One bug in the gate's own first draft is worth the receipt: `expandScript` wraps a nested npm script in parens for grouping, so the parsed target carried a trailing `)` and matched nothing - all 89 dogfood tests looked unreachable. The gate cried wolf on its first run, which is the only reason the paren strip exists.

## T001-CORE-Y5PQC 2026-12-19 (night) - PM round 4: #284, the family task-key protocol

`scripts/task_ids.py` + `tests/test_task_ids.py` transcribed from dhaupin/mycelium (grammar, nonce alphabet, refusal set unchanged; lanes and artifact dirs are ours). `npm run task:id` allocates, `npm run lint:tasks` checks, and `test.yml` runs the tests plus the check on every push - offline, because `--github` is the maintainer's release-time scan and not a push-time gate.

Two things worth the receipt. The port crashed on its first `check`: a tree that has not logged a key yet has no ids, and the summary printed `max()` of an empty set - mycelium always had keys, so its copy never saw it. The fix matches the file's own idiom (`next` and `used` already pass `default=0`), and the regression test runs `main()` against an empty root. Second, the ported test file is the first `.py` test in this tree, so it is also the first real exercise of the `test-reach` gate added in the previous round: the CI step names it, so the gate counts it reached (92 test files, 4 runner targets).

Third finding, and the one that will bite the next agent: the first local `pytest` run left `.pytest_cache/README.md` in the tree, and `check-prose` graded it - the gate had its own private skip list, missing every cache and virtualenv entry in `lib/skip-dirs.cjs`. It now reads the shared list (plus its own `.eyes`/`.coreforge`/`_site`), and `tests/check-prose.test.cjs` proves a `.pytest_cache`, a `.venv` and a `node_modules` README are not this tree's prose. `.pytest_cache/` is gitignored.

This work's own key is `T001-CORE-Y5PQC`, allocated by `next --lane CORE --offline` before the branch.

## T002-CORE-NBYJ5 2026-12-19 (night) - release prep: 1.10.0

Cut on paper, not tagged. `CHANGELOG.md` folds the night's five entries under `[1.10.0] - 2026-12-19` (an empty `[Unreleased]` stays on top - `tests/release-verify.test.cjs` asserts the working file carries one, and the first cut attempt broke exactly that), both `package.json` and `web/package.json` are 1.10.0, the README Status line moved with them, the dogfood's receipt was refreshed (`npm run template`, then `update --adopt`), and `docs/discussions/announcing-v1.10.0.md` is written with its index row.

Two gates caught the cut in the act, which is the point of having them: `docs-post-permalinks` refused a slashless dotted permalink (`discussions/announcing-v1.10.0` - extensionless on disk, invisible to the sitemap), and the release-notes test refused a CHANGELOG with no `[Unreleased]` heading. Both were one-line fixes, both would have shipped silently otherwise.

Battery on the branch: 670 tests / 0 fail, `check` 34 gates, `check --all` 42 ran / 1 skipped, `lint:docs`, `doctor` 0 fails. The tag (`v1.10.0`) and the publish are the maintainer's call - the release lane publishes on tag push via OIDC, and this receipt is the state it starts from.

## T003-CORE-7XX9S 2026-12-19 (night) - hardening round 5: the upgrade matrix finds the real bug

npm says 3,895 downloads a week spread across 1.4-1.9 (1.7.0 645, 1.5.1 526, 1.8.1 387, 1.5.0 370, 1.6.0 339). That spread is the finding: the plurality use case is not `create`, it is `update` from an old stamp. So the matrix stamps a site with each published version (global install of that version, `create` into an empty dir) and upgrades it with the current tarball.

Result: 1.8.1/1.8.3/1.9.0 upgrade clean; 1.5.1/1.6.0/1.7.0 land red on three gates, none of which they failed before the update. Filed as #298 with reproductions and three legs. Leg 3 fixed here (a generated `publish.yml` outliving `release: { publishers: [] }` - the update walk skips generated surfaces, so nothing reconciled it); legs 1 and 2 stay open, and leg 2 wants the render to stop re-deriving site data, which is a decision, not a patch.

Two methodology notes for whoever repeats this. `npm init -y` before `create` is NOT the same tree: create skips the existing package.json and writes no receipt, so every later `update` says "predates the update model" - the first run of this matrix measured that instead of the upgrade. Install the old CLI globally into a prefix and `create` into an empty dir. And check the tree with the OLD version's own gates before upgrading: the pre-upgrade 1.6/1.7 trees fail only OWNERSHIP, which is how we know the other three failures are the upgrade's doing and not the stamp's.

## note 2026-12-19 (night) - backstruct, and why coreforge is its first user

Wrote the PRD for **backstruct** (the rewind schema) into dhaupin/backstruct: `labs/prd-backstruct.md`, commit 783dd72, on `main` and `staging`. It is a registry (`back.json`), a gate and five verbs (`check`/`plan`/`trace`/`fixtures`/`retire`) for everything a project carries for compatibility's sake - aliases, renames, moved config keys, shims, data migrations, and the frozen fixtures that keep old shapes runnable. Every entry has a replacement, a proof that still runs, and an `until`; a passed date fails the build. Three properties make it more than a DEPRECATED.md: the registry is **pulled from code** in both directions (stale entries and undeclared `BACKSTRUCT:` annotations both fail), every entry is **runnable** (old versions materialize from npm and the proof is a stamped tree), and it is **finite** (the date is the product).

Not our build tonight - it is audited days from now. But the reason it exists is this repo: coreforge already carries at least eight entries that live only in prose (`--profile` -> `--preset` until 2.0, `ledger` -> `coreforge-ledger`, `cli.md` -> `shell-cli.md`, the unconditional `publish.yml`, the `routes` re-derivation, the 1.5-1.7 trees, `content` as data, and the upgrade matrix itself as the proof set), and #298 is what happens when that inventory is not written down: a 1,510-downloads-a-week upgrade path was broken and nothing in the tree said which pasts still had to work. Filed coreforge#300 to adopt the format when backstruct has a gate.

## note 2026-12-19 (late) - #298 leg 1 lands in code, and the test fixture that is still owed

`lib/update.mjs` now rewrites inbound links when it moves a page: only the exact old permalink of a page this run actually moved, only in site-owned docs prose, every rewrite named in the `moved:` report. Verified end-to-end on a fresh 1.6.0 stamp - `docs links` goes from `FAIL (1 broken)` to `PASS (6 files)` and the log line reads `docs/index.md: links rewritten /cli/ -> /shell-cli/ (the page moved)`. Leg 2 (`routes` re-derivation) is the only leg left, and it is a decision, not a patch.

The unit test cost two attempts, and the reason is worth keeping: an unknown path under `docs/` is **shell**-owned by default (`ownership('docs/about.md') === 'shell'`), because the contract gives the shell the docs tree except the pages it names as the site's (`docs/index.md`, `docs/discussions/index.md`, `docs/why.md` is `generated`). My first fixture wrote `docs/about.md`, so the rewrite guard (`ownership === 'site'`) skipped it and the test failed for the right reason. The test now appends the link to `docs/discussions/index.md`, and the fixture's other half is the receipt surgery: copy `docs/shell-cli.md` to `docs/cli.md`, delete the new one, and move the receipt row, because the move only fires for a page whose bytes still match what the shell wrote.

## finding 2026-12-19 (late) - #298 leg 2 is bigger than `routes`: it resets the site's nav

Reading the render for leg 2: `templates/site/site.config.js` carries **literal** `nav:` and `routes:` arrays (line ~116 and ~141), and `update` replaces a byte-untouched `site.config.js` wholesale with that render (`if (sh === old) write(nextBuf)`). So the shell's default vocabulary is re-injected into every tree that never hand-edited the file - which is most of them. The 1.6 tree's `routes` growing `/why /what /how` is the symptom; the same mechanism rewrites its `nav`, and `route table` then fails because `routes.jsx` is site-owned and still lists the tree's real paths.

So leg 2 is not "stop deriving routes from nav". It is: **`nav` and `routes` are site data, and a render must not overwrite them** - the shell may add *new keys* (the `addedKeys` conflict path already does that for edited files) but it may not reset the site's vocabulary. The fix belongs in the untouched branch of the `site.config.js` case: compare the tree's parsed `nav`/`routes` against the render's, and keep the tree's (reporting it) when they differ. That is a decision, not a patch, which is why it is written down instead of rushed - and it is the first real `key` entry backstruct would hold for this repo.

## finding 2026-12-20 - the create tests fail when run as a pair, pass alone

Running `node --test tests/create-from-tarball.test.cjs tests/create-publishers.test.cjs` together reds four tests (`create stamps from the packed tarball with its default theme`, `a theme that resolves nowhere still refuses`, `create --publishes npm stamps a package that can publish`, `create with no lane keeps the template private flag`). Each file alone is green (`create-publishers` alone: 0 failures). That is the shape of house rule 10 - two files sharing one packed tarball or one temp root - and it means the finding is about the test harness, not about create.

Why it matters beyond hygiene: it is the same trap that made me revert a one-line message fix (#302 item 1) because I could not tell a real regression from a race in the time available. The next pass should either give the create tests one shared fixture with a lock, or mark the tarball test serial, so a red run means a red run.

## T006-CORE-KEW20 2026-12-19 - #302 items 1 and 3: the two message frictions

Worked on `staging` (the integration branch), branch `core/t006-kew20-create-frictions`. Two message fixes, no behaviour change - the 1.9.1 shape the issue asks for.

- **Item 1: the receipt a partial stamp cannot write.** `create` into a repo that already has files skips them (never clobbers) and therefore writes no `.coreforge/stamp.json`; the next `update` then refused a tree stamped minutes ago with "this site predates the update model", and the skip that caused it was one line mid-log. It is a named block at the end now - the skipped files (8 named, the rest counted), why a partial stamp has no single base, and the one command that baselines (`coreforge update --adopt`). No partial receipt was written: the issue calls that optional and it would change behaviour. A re-create over an already-stamped tree gets a different line ("the receipt is already in place"), because `--adopt` there would re-record a receipt that is correct.
- **The test walks the recovery, not the wording.** Create over an existing `package.json` + `README.md` -> the block names both and the command -> no receipt on disk -> `update --adopt` writes one -> `update` merges the shell keys the skipped manifest never got -> `update --check` says up to date. The merge step is a finding in itself: with an existing `package.json`, the stamped tree has none of the template's scripts or the `coreforge` devDependency until that first update, so `--check` is legitimately red until it runs. The block does not claim otherwise.
- **Item 3: the frontmatter refusal states its contract.** The gate already knew the four fields and the permalink rule; a failure only counted them, so the contract had to be learned by imitating a page that passes. It now prints `permalink`/`layout`/`title`/`description` with a one-line rule each plus a correct example.
- **Proof:** both new tests were run against the reverted sources and both failed (`git stash` on the two source files, 2 fail / 18 pass), then passed with them. Battery: 674 tests / 0 fail, `check` 39 gates, `lint:docs`, `doctor` 0 fails.

**Log gap worth naming:** T004 (#298 leg 1, merged as #301 with its test owed) and T005 (the create-test race, merged as #303) never got a TASKS row - their receipts live only in `tests/update.test.cjs:467` and `tests/create-from-tarball.test.cjs`. `task_ids.py next` proposed `T004` again for this session because it scans OPEN PRs only; a merged key is invisible to it, so the human rule ("merged keys are frozen") is what keeps the allocator honest. Their nonces were never written down, so they cannot be backfilled - the next session that merges without a row inherits the same hole.

## T007-CORE-ARENY 2026-12-19 - #298 leg 2: a render never resets the site's vocabulary

The last red leg of the upgrade matrix. Reproduced on a real 1.6.0 stamp (installed from npm, `create`, then this tree's tarball): `update` replaced the byte-untouched `site.config.js` with the current render, whose `nav` and `routes` are **literals**, so the tree gained `/why /what /how` in the config while `web/src/pages/routes.jsx` (site-owned, never re-rendered) had no such routes - `ROUTE TABLE: FAIL (missing from routes.jsx: /why /what /how)`.

**The decision:** `nav` and `routes` are site data. The shell may change every other part of the config (new keys, comments, the `release` declaration) but it may not reset the vocabulary the site's own router implements. `footerExtras` and `apps` are the same class; they were not in the failure, so they are not in the fix - named here for the next session.

**The shape:** `lib/config-span.mjs` finds a top-level key's value span in the JS source - a small lexer for comments, quoted/template strings, and bracket depth, because a regex cannot say where `nav: [` ends (the template's nav carries `...(npmUrl ? [...] : [])`). `update`'s untouched branch splices the tree's two blocks into the render, writes that, and records **the hash of the bytes it wrote** - recording the unspliced render would make the next update re-splice, and the run after that flip the vocabulary back. A key absent on either side is left as the render has it: preserve, never invent.

**Proof:**
- Unit: `tests/update-config-vocabulary.test.cjs` - a current stamp with the older vocabulary planted in the config *and* routes.jsx, receipt rewritten to those bytes. `--check` names the keep, `update` lands the `release` key without `/why`, `check-routes` passes, a second `update` reports no config change and the bytes are identical. Fails with `lib/update.mjs` reverted.
- Real: the upgrade matrix (`labs/fixtures/upgrade-matrix.sh`) now green on every published past - 1.5.1, 1.6.0, 1.7.0, 1.8.1, 1.8.3, 1.9.0 all `update=0 / doctor=0 / check --all=0`. The 1.6.0 tree shows `ROUTE TABLE: PASS (4 route(s))` and `NAV: PASS (4 internal link(s))`, and its config keeps the four routes while gaining `release`.
- Battery: 676 tests / 0 fail, `check` 39 gates, `lint:docs`, `doctor` 0 fails.

**One thing the matrix still prints, and should:** `update --check` exits 1 on every upgrade - there IS pending work. It is not a failure signal.

## T008-CORE-EVEQA 2026-12-19 - #302 items 2/4/5: the create map

The three documentation frictions from the backstruct dogfood. All message, no behaviour.

- **Item 2 - two lanes, two deploy targets.** `create` now prints `where a page goes`: the landing (`web/src/pages/<Name>.jsx` + a route in `routes.jsx` -> `web/`, prestruct, any static host), the docs (`docs/<name>.md` -> `docs/`, Jekyll via `docs-deploy.yml`), and the shared body (`web/src/shared/<name>.md`, rendered by both, `sync` writes `docs/<name>.md`). A `--docs-only` stamp names the one lane it has instead of claiming a landing it does not ship.
- **Item 5 - the seams, one line each.** Same block: `nav.js` (the landing's own nav extras + drawer sections), `routes.jsx` (one `{ path, element }` per page), `pages.css` (site CSS after the shell's). The list existed in AGENTS.md for the shell; an adopter had no version of it.
- **Item 4 - `nav.yml` teaches its shape in place.** `templates/site/docs/_data/nav.yml` (HANDKEPT - the generator never writes or prunes it) keeps the starter groups and adds a commented `Guides` group showing `{ title, items }` -> `{ title, url }`, the baseurl-relative rule, and the docs-links consequence.

Proof: `tests/cli.test.cjs` asserts the default block, every seam line, the `nav.yml` exemplar, and the docs-only variant (no landing line, no seams). `template:check` PASS (75 files), `check` 39 gates, `doctor` 0 fails.

The dogfood is a two-half tree, so it never hit item 2; backstruct (docs + landing, first deploy) did. That is the value of a real project in the loop.

## T009-CORE-XBV7G 2026-12-19 - the shipped gate and the pack a site already declares

Found while stamping a virgin project (dhaupin/site.config) with the 1.10.0 tree; its first CI run went red on `SHIPPED`.

- **The cause was the lane, not the site.** The stamped `test.yml` wrote `poststruct.config.json` (listing the prose pack) into the repo before `coreforge check` ran; the SHIPPED gate then prepended the same installed pack and poststruct refused the duplicate (`pack name "prose" collides`, the same path twice).
- **Both halves fixed.** `lib/gates/check-shipped.cjs` composes `packs` as a set (the gate's default first, the site's extras after, one entry per resolved path), so a tree that declares the pack itself is legal. The stamped lane drops the duplicate `poststruct audit web/dist` step - the SHIPPED gate audits `web/dist` already - and the replacement comment names the trap.
- Regression: `tests/shipped.test.cjs` asserts poststruct never reports the collision on a fixture whose config lists the pack. Verified both ways (fails on the old composition, passes on the set). Suite: 680 tests, 677 pass, 0 fail, 3 skipped (the `web/dist`-dependent ones).

The dogfood is what found it: a new tree's first push runs the stamped lane end to end, which the shell's own tree never does.

## T010-CORE-W9JHP 2026-12-20 - the contract becomes a dependency, and it caught a bug on the way in

- **`site-identity` 1.0.0 is an exact devDependency, and `tests/identity-contract.test.cjs` is the leg.** Three assertions: the shipped `site.config.js` satisfies the published contract; `web/ssr.config.js` still derives `siteName`/`siteUrl`/`author`/`tagline`/`og:image.alt` from the identity; and a shape the contract refuses is a shape the shell refuses. The second one earns its place because the adapter is generated - a hand edit is drift that `sync --check` silently repairs, so a tree that only runs `build` never sees it.
- **The leg found a real hole in the shell on its first run.** `validateIdentity` accepted `url: 'https://x.example/'`; the package refuses it, because every surface joins the value as `${site.url}/x` and a trailing slash renders `//x` - protocol-relative, so a browser resolves it by replacing the host with `x`. `url` is now an origin check (`isOrigin`, no path, no trailing slash) with the same reasoning `docs.baseurl` already carried. That is the funnel doing what it was built for: two implementations of one contract disagree, and the disagreement is a bug in the older one.
- **The shell's two validators are named in the leg, deliberately.** `validateIdentity` owns the url arithmetic, `validateRenderable` owns the composed shape (`name`, `wordmark`, `theme`), and a field the package requires can land in either - so the assertion is over the union, which is what `sync` and `build` actually refuse. Asserting only on `validateIdentity` failed for `name`, and that was the test being wrong, not the shell.
- Receipts: `npm test` 680 pass / 0 fail; `npm run check` all gates PASS (prose 65 files, presets 3, test reach 94 files); `npm run lint:pins` PASS (26 refs, 8 workflows); MANIFEST pin row added in the same commit.

### T010-CORE-W9JHP (cont.) - the collapse: one implementation, and the ladder said "not a devDependency"

- **`validateIdentity` delegates.** The base contract (`name`, `url`, `description`, `author`, `repo`, the docs trio) is `validateSite`'s now; this tree keeps only what a composed identity adds - the docs mount the package treats as optional, `org.url`/`maker.url`/`npm`, and the `docs.url === host + baseurl` arithmetic. A new case asserts the shell's first complaint for a broken shared field is the package's sentence *verbatim*, so a hand-rolled check coming back fails a test instead of quietly forking the contract.
- **`create` could not take the whole contract, and that is not a defect in the contract.** Answers have no `name` yet and carry rules the contract does not (the meta window, the npm name). The mount checks moved into an exported `validateMount` (the package's `url`/`docs` findings + the arithmetic), and `create` calls that. `sync` still calls `validateIdentity`. One implementation of the mount, two entry points.
- **`site-identity` moved from devDependencies to dependencies, and the release ladder is why.** `lib/identity.mjs` ships in the tarball and imports the contract at load; a consumer install of the pack has no devDependencies, so the installed bin answered `--version` with an empty string. `tests/release-verify.test.cjs` caught it on the first run after the collapse - the probe that exists to catch exactly this. The dep is zero-dependency and exact-pinned; the MANIFEST row and the AGENTS sentence now say runtime.
- **Wording change is deliberate and narrow.** Two `create`/`sync` assertions moved from `docs.host must be an absolute http(s) origin` to the package's `docs.host: must carry a scheme`. Adopters see better sentences (the package's name the fix, e.g. "drop the trailing slash"); nothing about what is refused changed.
- Receipts: `npm test` 681 pass / 0 fail; `npm run check` PASS including `MANIFEST PINS: PASS (5 engine(s))`.

## T262-CORE-Q4MZR 2026-12-20 - the legacy inventory is a gate (#310, closes #300)

- **`back.json` is the registry, `bin/backstruct.mjs` is the tool, `tests/backstruct.test.cjs` is the gate.** Vendored verbatim from `dhaupin/backstruct @ 1c1c39c` (SPEC 1, one file, `node:fs` only) rather than `npm i -D github:...`: a `github:` spec puts a network fetch inside `npm ci` and a floating ref inside the battery, and this repo's rule is that pins never float. `npm run back` for a hand run; the test runs it on every `npm test`, and a second case proves the gate can fail (an entry-free registry plus one annotated file -> `a.mjs:1: BACKSTRUCT: ghost has no entry`).
- **Seven annotations, one per surviving entry**, each at the code that keeps the claim true: `renamedTo` (theme-pack), `MOVED_PAGES` (scaffold), `LANE_REL` (update), the `keepSpans` splice (update, `routes-derive`), the ownership contract at the top of update (`tree-1-5-1-7`), the preset refusal (bin), and the matrix script itself.
- **Four of the eight entries did not survive being checked against the tree.** That is the point of the exercise, and it is worth naming precisely:
  - `profile-flag` claimed `--profile` was a deprecated alias for `--preset`. The help text documents it as first-class, nothing warns, and `tests/presets.test.cjs#profile is a deprecated alias` does not exist. **Dropped** - an intention is not a legacy record, and the spec's own line is "an entry without a death date is not legacy, it is the product".
  - `tree-1.5-1.7` **could not be annotated**: the id grammar is `^[a-z][a-z0-9-]{2,40}$` and a dot is outside it, so the scanner can never match it. Renamed `tree-1-5-1-7`.
  - `content-alias` claimed `resolves: true` on an owned name (which `back-silent-alias` refuses by design). `--preset content` really does fail, so the truth is `resolves: false`.
  - Three `proof`/`code` claims pointed at things that are not there: `tests/theme-pack.test.cjs` (the rename test lives in `tests/pack-resolve.test.cjs`), `labs/fixtures/trees/1.6.0` (a transient tree under `/tmp` that `upgrade-matrix.sh` builds and deletes - the runnable artifact is the script), and `lib/scaffold.mjs` for the route splice (it is `lib/update.mjs`).
- **`labs/horcrux-2026-12-20.md` now names its stone**: a fenced `commit:`/`version:` block, which is what `backstruct drift` reads. Fenced because the prose gate read two bare lines as a hard-wrapped paragraph - a nice collision between two gates, caught locally. **Drift is not in the battery on purpose**: CI checks out one commit deep, so `rev-list --count <stone>..HEAD` fails on an unknown revision and would report drift for the wrong reason.
- Receipts: `node bin/backstruct.mjs check` PASS (7 carried); `node bin/backstruct.mjs drift --state labs/horcrux-2026-12-20.md --max-behind 5` PASS; `npm test` 683 pass / 0 fail; `npm run check` all gates PASS; `npm run back` PASS.

## T263-CORE-H7WBN 2026-12-20 - two adopter-facing bugs, both found by a stamp (#316, #308)

- **#316 `check --help` ran the battery.** The help block keyed on `argv[0]`, so `cmd = 'check'` fell through to `checkTree` and the flag was ignored - then exit 0 read as "the flag was understood". The guard now sits immediately after `process.argv.slice(2)` and before the `publish` dispatch (which is handled above the help block, so a fix at the old site would have missed it). Six verb/flag pairs in `tests/cli.test.cjs`, including `-h`.
- **#308 the brand census refused a required import.** A site named `site.config` - the identity filename the shell picked - hit the gate on `import site from './site.config.js'` in `web/vite.config.js`, `web/ssr.config.js` and `web/src/site.js`. `maskIdentitySpecifier` blanks string literals that are exactly that module path before the scan; prose is untouched, which a second test pins by planting `<title>site.config</title>` and expecting the finding.
- Receipts: `npm test` 686 pass / 0 fail; `npm run check` all gates PASS (BRAND-CENSUS still 5 literals over 21 surfaces on the dogfood).

## T264-CORE-J4N9R 2026-12-20 - docs links resolve at any mount, and the release receipts are gates (#309, #311)

- **#309 the shell's docs pages link through Jekyll's resolver.** `docs/connectors.md`, `docs/index.md` and `docs/release-lanes.md` write `{{ '/x/' | relative_url }}` now, so the same bytes render `/x/` at the dogfood's root mount and `<baseurl>/x/` on a path-mounted site. `lib/gates/check-docs-links.cjs` reads that form (it used to fall through the URL regex, so a correctly-written link was never checked at all) and still refuses a bare root-absolute link at a path mount by naming the prefix. Proof: a `create` stamp with `docsBaseurl: /acme` passes its own `docs links` (5 new tests in `tests/docs-links.test.cjs`).
- **#311 two release-receipt gates.** `check-changelog` (top dated heading == `package.json`, `Unreleased` empty once it is, every `### Fixed` section names its issue or task key, `files` carries the changelog) and `check-discussion` (`docs/discussions/announcing-vX.Y.Z.md` exists and its `version:` agrees). Both tier 3, both in the CI `check` chain, both in the tiered registry - `gate-registry.test.cjs` would have failed otherwise.
- **The gates draw the line at the first release.** A stamp ships a starter changelog (`## [Unreleased]` only) and an empty discussions lane; demanding a receipt from a version nobody cut turned six `create` tests red, which is the gate being wrong rather than the tree. No dated heading means no claim to match, so both gates pass/skip by name until the first release.
- **1.10.0 documents.** `CHANGELOG.md` folded `Unreleased` into `## [1.10.0] - 2026-12-19` (8 Fixed sections, all receipted) and `docs/discussions/announcing-v1.10.0.md` gained the two fields the shipped posts carry (`version`, `nav_order`) plus the four adopter-facing fixes.
- **`tests/template.test.cjs` space check masks Liquid.** A `relative_url` destination has spaces by design; the display-author check now masks the filter before asking.
- Receipts: `npm test` 705 pass / 0 fail; `npm run check` and `coreforge check --all` green (41 gates ran, 4 skipped).

## T266-CORE-FV3ZD 2026-12-20 - an adversarial pass over the CLI surface (three refusals)

Probed every verb against a tree that cannot answer, then the answer space `create` accepts. What held, and what did not:

- **Held: `create` never stamps a tree that fails its own battery.** Sixteen answer sets through the matrix - names with a space/uppercase/dot (all normalized to a valid npm slug), `docsBaseurl` with no slash / a trailing slash / empty, `url` with a trailing slash or a path, a 17-char and a 200-char description, an empty and a spaced author, a scheme-less `docsHost`, a prerelease version. Every invalid set refused before writing; every accepted set ran `check --all` green (38 gates), including `--docs-only` and `--profile static`.
- **Held: sync is idempotent** (two runs, byte-identical), `release-notes` refuses a version with no section and defaults to the packaged one, corrupt `site.json` refuses with the parse position and an array refuses by shape, `lint-packs` names a missing packstruct with the exact install.
- **Fixed: `check`/`doctor` reported a symptom of an invalid identity, not the cause.** `site.config.js = { name: 'x' }` printed `DOCS URL: FAIL (docs.enabled is not false, but docs.url is empty)`; the 13 errors `sync` prints never appeared, so the reader would fix them one run at a time. `checkTree` is async now: load the identity, run `validateIdentity` + `validateRenderable`, print the list, stop.
- **Fixed: a config that throws while loading dumped a Node stack.** Same class as the syntax-error leg `root.cjs` already wrapped - it re-threw everything else. `coreforge_site_config_threw` names the site's own `file:line` and drops the loader internals. Found with a corrupt `package.json`, which makes the identity throw on import: all four verbs now print one line.
- **Fixed: `coreforge prose <dir>`** was an `EISDIR` stack from `node:fs`. Exit 2, names the glob to use.
- **Fixed: `lint:tasks` read zero rows and passed.** `scripts/task_ids.py` carried mycelium's table-row grammar; this log writes headings, so `check` printed `0 rows` and every row-level rule was inert. It reads both shapes now, and a `(cont.)` heading is the same task resumed - which woke the gate on `T010-CORE-W9JHP`, logged twice. `tests/test_task_ids.py` +4, `18 passed`; the log parses 12 rows.
- Renumbered this pass to `T266-CORE-FV3ZD`: `T265-CORE-FBJ7A` is the backstruct dependency PR (dhaupin/backstruct#7), and one base belongs to one task.
- **Fixed: `check-head` passed on an empty dist** (`HEAD: PASS (0 baked page(s))`). A prerender that emitted only assets, or `--dist` naming the wrong dir, was a false green on the audit that grades shipped bytes. `check-shipped` already refused it through poststruct; the head gate names the dir and exits 1.
- Receipts: `tests/cli.test.cjs` +3, `tests/test_task_ids.py` +4, `tests/head.test.cjs` +1, `npm test` 709 pass / 0 fail, `npm run check` and `npm run lint:docs` green, `lint:tasks` 12 rows.

## T267-CORE-X1KC3 2026-12-20 - poststruct refused a pack that collided with itself

Chased from backstruct's lane (dhaupin/backstruct#7): after the missing `poststruct` devDependency was declared, the lane's own audit step passed and `coreforge check` → `check-shipped` failed with

```
poststruct: pack name "prose" collides: path:.../packs/public/prose and path:.../packs/public/prose
```

- **The cause is a double arm, not a duplicate pack.** `check-shipped` arms the prose pack when the tree carries it; the tree's inline `poststruct.config.json` names it too. poststruct's SPEC-4 name-collision check compared that path to itself and refused - a tree defect that was not there.
- **Fixed in poststruct, not in the shell** (dhaupin/poststruct#169, 1.6.1): `collectPacks` and the campaign runner's `discoverPacks` dedupe by resolved path before the name check (one shared `realDir` helper, symlinks resolved). A shared name at different dirs still refuses.
- **Verified against the tree that found it:** with the patched build, backstruct's `coreforge check` reports `SHIPPED: PASS (poststruct audited the baked tree)` where CI reported FAIL.
- **Sequencing:** backstruct pins `poststruct 1.6.0`, so its PR goes green when 1.6.1 publishes and the pin moves; the PR carries a comment saying so.

## T268-CORE-GR5FE 2026-12-19 - the bite audit: nineteen planted defects, seventeen bit, two findings

The question was not "does `coreforge check` pass" (it does) but "does each gate FAIL when the defect it exists for is really there". A disposable copy of the tree (`tar` minus `node_modules`/`.git`/`dist`, `node_modules` symlinked, git-initialised so each probe reverts) took one planted defect at a time and ran `check --all` (1.7s, so the loop is cheap). Probes and verdicts:

| planted defect | gate that caught it |
| --- | --- |
| `.probe { padding: 13px; color: #ff0000 }` in `web/src/styles.css` | TOKENS |
| `--ink-soft` set to the paper colour in `web/src/themes/default.css` | CONTRAST (+ DOCS THEME) |
| the site name as a string literal in `Nav.jsx` | BRAND-CENSUS |
| `[probe](/this-page-does-not-exist/)` in a docs page | DOCS LINKS |
| `description:` deleted from a docs frontmatter | FRONTMATTER |
| a scheme block truncated out of the pack | THEME-PARITY |
| a hard-wrapped paragraph in `web/src/shared/why.md` | PROSE |
| a nav entry pointing at `/ghost-route` | NAV |
| `site-identity` pin moved without the lock | LOCK |
| a tracked engine's MANIFEST row given a new version | MANIFEST PINS |
| a tracked engine's MANIFEST row deleted | MANIFEST PINS (the "no row" arm) |
| the receipt's version behind `package.json` | STAMP RECEIPT |
| `<input type="text" />` with no control class | FORMS |
| `title=` on a control | TOOLTIP |
| Cyrillic prose in `docs/why.md` | LANGUAGE |
| `{{ '/x' \| remove: '/x', '' }}` (two-arg filter) and `{% seo %}` | JEKYLL FILTERS |
| a preset naming a key the frame does not carry, and one with the wrong type | PRESETS |
| `web/package.json` version drift | not a gate - `npm test`'s census leg (`tests/census.test.cjs`), by design |

Three probes MISSED and were the probe's fault, not the gate's: Spanish prose (the gate reads Unicode script blocks, not a word list - Latin text is explicitly out of scope), `| replace: 'a', 'b'` (a two-arg filter that is LEGAL in Liquid, so it is deliberately not in the refuse list), and `theme: 'anything'` (a real frame key). Re-probed with Cyrillic, `remove` with two args, and a genuinely unknown key - all three bit.

**Finding 1 (T266, shipped):** an existing `DIST` with no `.html` reported `PASS (0 baked page(s))`. A missing dist is still a SKIP; an empty one now FAILs.

**Finding 2 (T268, this entry):** the stamp receipt. Two defects in one reader:

- **The named remedy was unreachable.** `readStamp` ran before the `--adopt` branch, so a corrupt `.coreforge/stamp.json` printed "run `coreforge update --adopt`" and `--adopt` printed the same sentence back. The only exit was deleting the file by hand, which nothing told the reader. `--adopt` rewrites the receipt from scratch and never consults the old one, so it now runs over one it cannot read and names what it replaced; every other verb still refuses.
- **A receipt that parses but lies was accepted.** `"files": []` (or a `files` with no entries) made `files[rel] === hash` false for every file, so the update read the whole tree as site-edited and printed a wall of phantom conflicts - the failure `check-stamp-receipt`'s own docstring says the receipt exists to prevent - with no line naming the receipt. `assertStampShape` now refuses a non-object receipt, a missing `coreforge` string, a `files` that is not an object, an empty `files`, and a non-string hash value.

Deliberately NOT held: the hash's 64-hex shape. `tests/update-moves.test.cjs` plants `'deadbeef'` as "the site changed this file", which is the safe direction (a hash that is not this file's hash already reads as an edit), and holding values to sha256 broke that idiom - caught by the battery, and the law was narrowed to match what the update actually needs.

Tests: `tests/update.test.cjs` +2 - `--adopt` over three unreadable receipts, and four shape refusals that must name the receipt, name `--adopt`, and print no phantom conflict report. `npm test`: 711 pass / 0 fail (was 709).

**What the audit says about the family:** the gates bite. The two false greens found in two sessions were both "zero input" shapes - a gate that reports PASS on nothing to grade (empty dist, empty `files`) rather than a gate that mis-grades something. That is the shape to look for next: any gate whose PASS count can be zero without a SKIP line.

## T270-CORE-8SCBM 2026-12-19 - coreforge moves to poststruct 1.6.1

The pin bump the T267 fix earns: `package.json` and `templates/adopter/package.json` both declared `poststruct 1.6.0`, the release that refuses a pack colliding with itself. Coreforge's own tree never hit it (its `poststruct.config.json` does not name the prose pack), so the red was only visible from backstruct - but a stamped site inherits the adopter manifest, so leaving 1.6.0 there ships the bug to every new site. Both manifests, the MANIFEST.md row, and the two exact-version assertions in `tests/template.test.cjs` moved in one commit; `MANIFEST PINS: PASS (5 engine(s))`, `npm test` 717 pass.

## T271-CORE-7WW10 2026-12-17 - the release-lane gate grades the adopter's tree, not the package it was installed into

- **The defect:** `const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))`. In a checkout that is the site root; installed it is `node_modules/coreforge`, so the gate looked for `.github/workflows/publish.yml` inside the package, did not find it, and reported `publish.yml: missing` about a file sitting in the adopter's own root. Reproduced from `dhaupin/pipestruct` against the packed tarball: a stamped site with a real lane in `.github/workflows/` was told it had none.
- **Why nothing caught it:** `coreforge check` and `doctor` pass `--root`, so the wrong default was never exercised by the battery. The bug only bites a direct invocation - an npm script, a hand run, a future caller - which is exactly how the adopter hit it.
- **The fix is the sibling rule:** `resolveRoot()` from `lib/root.cjs`, which walks up to the nearest `site.config.js` outside `node_modules`. Every other gate in `lib/gates/` already used it; this one was the last to hand-roll the path, and `flag()` went with it.
- **`tests/release-lane-root.test.cjs`, two cases, the shape that broke:** the packed tarball unpacked into `<site>/node_modules/coreforge` with the gate run from the site's cwd must FIND the lane and judge it (an empty lane is still ten findings - the point is the file is seen), and the shell must still grade its own lane. Verified the first case fails on the old line and passes on the new one.
- **Renumbered to `T271-CORE-7WW10`** when it merged: `T264-CORE-DQ42C` duplicated the base of `T264-CORE-J4N9R`, which had landed on staging first - a base names one task, and the gate refuses two.
- Receipts: `npm test` 685 pass / 0 fail on the branch; re-verified on the merge commit.

## T272-CORE-PQZNH 2026-12-17 - `docs.enabled: false` is a configuration, not a missing directory

- **The defect:** every docs leg woke on `docs/` existing (`const docs = has('docs/_config.yml') || has('docs/index.md')`). `check-docs-url.cjs` and `check-docs-theme.mjs` already read `docs.enabled` and skip themselves, so a tree that said "not your docs half" got two gates that believed it and four that did not - `docs frontmatter`, `docs links`, `docs style`, `jekyll filters`, plus `theme parity`. The two rules for a permalink are exact opposites (the shell wants `guides/x`, a rig that links by permalink wants `/guides/x`), so no tree satisfied both and the only way to say "not yours" was to move the directory out of the way before the gate run and back afterwards. Found in `dhaupin/pipestruct`, which ships its own Jekyll rig in `docs/` and had to hide it from its own CI lane.
- **The fix, in one place:** `docsDisabled(root)` in `lib/root.cjs` reads the flag through the same `loadSiteConfig` the self-guarding gates use, and `checkTree` folds it into the one decision that already owns "which legs apply to this tree" - `docs` and the `theme parity` condition. Teaching each gate to ask again would have been five async rewrites of ~120-line scripts and five places for the answer to drift.
- **A config read is a config read:** the first cut let an unparseable `site.config.js` reach the gate runner as `node:internal/modules/run_main`, which is exactly what `tests/adopter-edges.test.cjs` exists to refuse. `checkTree` now names the refusal (`coreforge_bad_site_config: <path> does not parse`) and counts it as the failure, so `check` and `doctor` both say it by name.
- **`tests/docs-own-rig.test.cjs`, three cases, real stamps:** a leading-slash permalink still fails while the docs half is the shell's; the same page passes once the tree says `enabled: false` (and no docs leg prints at all); and a directory alone never silences a gate - the flag is what the table reads. The third case is the one that would have let a "just skip if docs/ looks unfamiliar" fix through.
- **Renumbered to `T272-CORE-PQZNH`** when it merged: `T263-CORE-FB8FM` duplicated the base of `T263-CORE-H7WBN`, which had landed on staging first - a base names one task.
- Receipts: `npm test` 686 pass / 0 fail on the branch; re-verified on the merge commit.

## T274-CORE-NMWTK 2026-12-19 - the queue empties: two adopter gates merge, and the branches catch up

The PR sweep the standing directive asks for, plus the two gates that had been sitting red on `staging` since they were opened.

- **#315 -> `T271-CORE-7WW10`.** `check-release-lane` resolved its root from `__dirname/../..`, which is `node_modules/coreforge` once the package is installed - so an adopter with a working lane was told the lane was missing. It reads `resolveRoot()` now, like its siblings. Renumbered from `T264-CORE-DQ42C`: `T264-CORE-J4N9R` had landed on staging first, and a base names one task.
- **#314 -> `T272-CORE-PQZNH`.** `docs.enabled: false` is the tree saying it ships its own docs rig, and two gates believed it while five woke on the directory. `docsDisabled()` in `lib/root.cjs` decides once, and a config that will not parse is named at the decision instead of surfacing as a gate-runner stack. Renumbered from `T263-CORE-FB8FM` for the same reason.
- **Both were merged as merge commits of current staging into the branch**, not rebases: the branches carried green batteries and their own history, and the only conflicts were `labs/TASKS.md` (union, newest entries first) plus one import line in `bin/coreforge.mjs` where each side had added a name.
- **`T270-CORE-8SCBM` shipped first** (poststruct 1.6.1 in both manifests), so the trees the sweep touched all agree on the pin.
- **backstruct #7 merged** into its staging: the poststruct 1.6.1 pin, resolved the same way (staging had already moved to 1.6.1, so the conflict was a no-op and the lock was regenerated from the resolved manifest).
- **#320 promoted staging to main**, and `Sync staging to main` fast-forwarded staging back - the two are the same commit again.

Receipts: `npm test` 722 pass / 0 fail on the staging tip; `npm run check` no FAIL lines; `lint:tasks` 17 rows; backstruct `npx coreforge check --all` 30 gates and `npm test` 50 pass.

## T275-CORE-29RWQ 2026-12-19 - a stamp never bakes the mount it was cut at (#317)

Backstruct stamped on 1.9.0, moved its docs to the root of its own host, and went red on five links in prose it never wrote. Two surfaces were baking the stamp-time baseurl, and only one of them was the one the issue named.

- **The hand-kept starter was the real offender.** `templates/site/docs/index.md` ships `[CLI](__DOCS_BASEURL__/shell-cli/)`, filled once by `create` and never rewritten, because that page is HANDKEPT (the generator must not ship the dogfood's copy). It links through Jekyll's resolver now, so the mount is the config's to carry at build time.
- **The projection of a shared page had the same shape.** `docsProjection` prefixed `site.docs.baseurl` into every root-relative link, so `docs/what.md` carried `/demo/how/` until the next `sync`. A docs page is Jekyll-only, so it writes `{{ '/how/' | relative_url }}` now: a mount move is a config edit, not a re-sync. This is #309's rule applied one layer down - the docs lane resolves its own links.
- **The dogfood's own docs pages moved with it** (`docs/what.md`, `docs/how.md`, `docs/why.md` regenerated by `sync`; `templates/site/` by `npm run template`), so the template carries no `__DOCS_BASEURL__` inside a link at all - the residue is gone, not just relocated.
- **Tests.** `tests/template.test.cjs` stamps a site at `/moveforge`, rewrites the identity to a root mount, runs `sync`, and requires `DOCS LINKS: PASS`; a second case walks `templates/site/docs/` and refuses any link that starts with the baseurl token. `tests/shared-content.test.cjs` and `tests/update-roundtrip.test.cjs` were asserting the old prefix and now assert the resolver form (the deploy-path leg additionally checks the mount survived in `site.config.js`, which is the property it was really guarding).

Receipts: `npm test` 724 pass / 0 fail (727 run, 3 skipped); `npm run check` all gates PASS including `DOCS LINKS` (36 files) and `PROSE` (65 files); `node lib/template.mjs --check` 75 files current.

## T276-CORE-EK925 2026-12-19 - a rehearsal that could never pass (#313)

The #313 receipt asked for `scripts/ship-from-download.cjs` to be run once against a real release tree, not a fixture. It was - and the run found a defect the fixtures could not.

- **The run.** `curl` the `v1.9.0` tag tarball from GitHub, `ship-from-download.cjs --target <tree> --root <staged> --dry-run`: steps 1-5 clean (package tree accepted, root staged, `npm ci` green), step 6 `npm publish --dry-run` ran the tree's own `prepublishOnly` and died at `tests/release-verify.test.cjs:443`.
- **The cause.** `npm publish --dry-run` exports `npm_config_dry_run=true` into every lifecycle child. The nested `npm pack` inside the test was therefore a rehearsal: exit 0, the tarball name on stdout, **no file written**, and the `existsSync` assertion failed. The real publish would have passed - the rehearsal is what broke, which is exactly backwards for the run the release lane uses to rehearse. `tests/release-verify.test.cjs` already carried a `packEnv()` helper and the comment explaining this, applied at three of its four pack sites; three other test files packed with the raw env and would fail the same way.
- **The fix, widened by the next run.** The first cut stripped the variable at the `npm pack` sites. Re-running the lane against the CURRENT tree failed differently - `tests/lock-sync.test.cjs` twice and `release-verify` once - because `npm install --package-lock-only` under the same flag exits 0 and writes no lock. The guard is process-wide now: `tests/npm-env.cjs` deletes `npm_config_dry_run` from any test process that requires it (six files spawn npm; all six require it), and `npmChildEnv()` builds the env explicitly for a test that needs the raw flag. `npm_config_dry_run=true npm test` is 725 pass / 0 fail, the same as a normal run.
- **Why this was invisible.** CI never runs `npm publish --dry-run` on a push - `prepublishOnly` runs on a real publish, where the variable is absent. So the one path that rehearses the release was the one path nobody had executed.

- **The third finding: the lane's own input is not a git tree.** `a served set that drifts from the tree names the tree it packed` asserted a `packed HEAD <sha>` parenthetical unconditionally. `verify-release` already omits the label when `git rev-parse` cannot answer - correct, since a GitHub zip carries no `.git` - but the test demanded it, so the phone lane's real input could never pass its own gate. The assertion is git-aware now and a second test packs a `git archive` copy (no `.git`) and requires the refusal to name the drift **without** claiming a HEAD.

Receipts: `npm_config_dry_run=true npm test` 725 pass / 0 fail (was 721/4); `node --test tests/release-verify.test.cjs` 19 pass / 0 fail; `npm test` and `npm run check` green as usual.

## T277-CORE-4QH8N 2026-12-19 - #312: three family lanes are one battery, and `.this` is refused (#312)

The issue asked for three thin caller workflows (eyestruct, packstruct, poststruct) and a decision on a `.this` manifest. Both halves were already answered; this entry is the receipt and the ruling.

- **The lanes are steps, not workflows.** All three ride `test.yml`, and all three were green on the last `test` run of staging (`d94612a`, run 50669918580): `packstruct lint packs/ (wrapper verb)`, `poststruct audit web/dist (the shipped tree)`, `Install eyestruct (pinned)` + `Eyestruct gate (visual memory)`. packstruct and poststruct are exact devDependencies (`npm ci` is their install, and `check-manifest-pins` reads the pin); eyestruct is a pinned `--no-save` install because the slot is arm-gated and the gate verb is browserless (the canon - five routes, desktop-1280 - is committed at `labs/.eyes/`). A workflow per tool would start three runners to re-prove one battery, so the acceptance ("three lanes green on a PR") is met by the battery, not by three files.
- **`.this` is refused, in writing.** The issue's own test was "does a wrong `.this` fail the battery with file:line? If yes add it; if no, it is one more file that drifts." A code search over `dhaupin` for `filename:.this` returns 0, and no gate in any tree reads one - so a repo-name file would be a surface with no failure mode. The decision is recorded in `AGENTS.md` ("What the rig does not do"), next to the audits seam, so the next agent does not re-litigate it.

Receipts: `gh run view 50669918580` step conclusions above; `npm run check` green (packstruct via `lint:packs`, poststruct via `check-shipped`); `check-prose` and `check-brand-census` green after the AGENTS.md line.

## T278-CORE-7XM4P 2026-12-19 - #323: the prose pack is armed once, and a test says so (#323)

Backstruct was green locally and red on every push: its own `poststruct.config.json` names `node_modules/poststruct/packs/public/prose` (the documented way to demote a rule), and `check-shipped` prepended the same directory, so poststruct <= 1.6.0 refused the pair as `pack name "prose" collides: path:X and path:X`. Both halves were already fixed on `staging` - the composition is `new Set([packDir, ...site.packs])` and the pin is 1.6.1 - but nothing pinned the composition, so a future edit could restore the duplicate and only an adopter would notice.

- **Proof the composition collapses.** `require.resolve('poststruct/package.json')` and `path.resolve(ROOT, 'node_modules/poststruct/packs/public/prose')` are the same string, so the Set hands poststruct one entry.
- **A test now holds it.** `tests/shipped.test.cjs` builds a fixture whose own config names the pack the gate arms and asserts the arming line is printed and the collision is not - a content-trip in the fixture is fine, the absence of the refusal is the claim.

Receipts: `node --test tests/shipped.test.cjs` 5 pass / 0 fail.

## T279-CORE-B6NTW 2026-12-19 - #322: `doctor --resolve` asks whether `docs.url` serves anything (#322)

Backstruct declared a docs host that answers 404 on every path and shipped it in the footer, the CTAs and the README, with `DOCS URL`, `DOCS LINKS`, `SHIPPED` and the docs build all green. `check-docs-url` is deliberately a consistency check ("just make sure it resolves" is a note, not a gate), so the fix the issue asks for is a probe, and the issue names `doctor` as its home.

- **Opt-in, and named when off.** `coreforge doctor --resolve` sends a `HEAD` (15s timeout, redirects followed) and prints `DOCS RESOLVE: PASS (200 <url>)`; a 4xx/5xx is a `FAIL` finding naming the URL and the status, an unresolvable host names the cause code, and a tree with no `docs.url` prints a named skip. Without the flag the line does not appear at all - no silent pass, no network in a battery by default.
- **The test serves its own host.** `tests/doctor-resolve.test.cjs` stamps a docs-only site against a local `node:http` server (200 and 404 cases) and spawns the CLI asynchronously - `spawnSync` would block the event loop that accepts the connection and the probe would time out against its own test.

Receipts: `node --test tests/doctor-resolve.test.cjs` 3 pass / 0 fail.

## T280-CORE-9PW3D 2026-12-19 - #326: a nested release carries its own notes (#326)

`check-changelog` graded the root package only, so on a tree with `release.packages` a nested cut shipped with no notes and the gate stayed green - and the workaround, bumping the root version, reddened a tree whose root had not changed.

- **The receipt is the file the lane already reads.** The rendered notes job runs `release-notes --root <pkg dir>`, so a nested package's receipt is `<dir>/CHANGELOG.md` with a top dated heading naming `<dir>/package.json`'s version. The gate reads exactly that; a missing file fails by path (`packages/dashboard/CHANGELOG.md: no changelog for @acme/dashboard@1.4.0 - the notes job reads this file`), a heading that disagrees names both sides.
- **One form, refused by name.** A `## [<name>@<version>]` heading in the root changelog is a FAIL, because nothing would read it - the same "one receipt, one reader" rule as the stamp receipt.
- **The root rule is untouched.** `top` is the first dated heading with no `@` in it, so a tree with no `release.packages` keeps its verdict byte for byte, and a nested heading can never be mistaken for the root's release.

Receipts: `node --test tests/changelog-packages.test.cjs` 4 pass / 0 fail (missing nested log fails by path, a matching log passes, a root `name@version` heading is refused, a no-packages tree keeps today's verdict); `node lib/gates/check-changelog.cjs` PASS on the dogfood.

### T282-CORE-K7QW2 2026-12-20 - the runner the gate could not parse

Found on `appstruct` (the monorepo cut): fourteen vitest suites behind one root `npm test`, and `check-test-reach` named every one of them unreachable, because it knows pytest, `unittest discover`, and `node --test` and nothing else. The escape hatch (`test-reach: allow` per file) would have been fourteen lies.

- **vitest / jest.** A bare run contributes the tool's own default include (`**/*.test.*`, `**/*.spec.*`, `**/__tests__/**`); a positional path narrows the reach to that path. The gate stays conservative in the same direction: an unparseable runner contributes no reach.
- **`globToRe` was broken for `**/`.** Chained replaces rewrote the replacement: `**/` -> `(?:.*/)?`, then `.*` -> `[^/]*` and `?` -> `[^/]`. `**/*.test.*` compiled to `/^([^/]:.[^/]*\/)[^/][^/]*\.test\.[^/]*$/`, which matches nothing. Latent until now because `node --test` targets are paths; reachable the moment a tool's default include is a glob. One pass now.

Receipts: `tests/test-reach.test.cjs` 3 -> 5 - the bare-run default include and the positional narrowing, both through `npm test` in a workflow (scripts only expand an invocation a workflow already runs). Issue #332. Branch `core/t282-test-reach-vitest`.

### T281-CORE-9PJWT 2026-12-20 - a nested changelog is held to the root's rules

Follow-up to #326 (T280-CORE-9PW3D, dbe03e7). That cut established the right receipt - `<dir>/CHANGELOG.md`, because `release-notes --root <pkg dir>` is what the lane reads - and refused a root `name@version` heading as a receipt nothing reads. Three gaps stayed open, all of the same shape: the nested file was graded by a subset of the rules, and one declaration shape was not read at all.

- **One implementation.** The rules moved into `grade(text, { version, files, at, manifest })`; the root file and every package file are graded by it. The root verdict and the `name@version` refusal are unchanged.
- **The nested file gets the same law**: a dated heading naming that package's version, and `CHANGELOG.md` in its `files` **when the manifest declares a `files` list** (`files: null` means npm ships the whole tree, so there is nothing to omit). Findings name the nested path: `packages/dashboard/package.json`, `packages/dashboard/CHANGELOG.md:LINE`.
- **Both declaration shapes.** The pass reads `declaredRelease` (the renderer's reader, the same one the lane uses), so a product repo's `release.config.json` is graded too. A declaration that will not parse SKIPs with the reason (check-release-lane owns that verdict); `MODULE_NOT_FOUND` re-throws, because a broken install is not a verdict on the tree.
- **Two rules did not survive contact with the family's own notes.** "Unreleased must be empty once the version is dated" reddened `creadev-security` (14 findings) and `creadev-qos` (15) - both textbook Keep a Changelog, and the harm it aimed at is already caught by the top-heading finding. "Every Fixed section names its issue" reddened them again, and qos's **shipped** 0.3.4 section has a bare `### Fixed`, so satisfying it meant rewriting released notes. Both are gone; naming the issue belongs in review.

Receipts: `tests/changelog-packages.test.cjs` 4 -> 7 and `tests/release-docs.test.cjs` re-cut where the removed rules had tests. The fixture writes a real identity (`  release: { ... }` in the source text, which is what `releaseObject` parses) instead of a JSON dump. Branch `core/t281-nested-receipts-rules`.

### Correction (T280-CORE-9PW3D): the stale ref was local, not remote

The first push of this session's `T280` commit was rejected with "remote contains work you do not have", and the local `origin/staging` then read as an older ancestor of `main` - which looked like a concurrent force-push. It was not: this clone's fetch refspec is `+refs/heads/main:refs/remotes/origin/main` only, so `origin/staging` never moves on `git fetch` and `git log origin/staging` reads a snapshot from clone time. `git ls-remote origin refs/heads/staging` is the only honest read here. (The rebase that followed replayed a dozen unrelated commits for the same reason - a stale base - and was aborted; the commit was cherry-picked onto `origin/main` instead.) Worth remembering: in a shallow clone, distrust every local `origin/*` ref except `main`. The root cause, found while merging #331: this clone's refspec listed only `main`, and `staging`'s upstream was set to `origin/main`, so `git pull` on `staging` silently pulled `main` and left the branch an hour behind. Both are fixed in the working clone (`git config --add remote.origin.fetch +refs/heads/staging:refs/remotes/origin/staging`, `git branch --set-upstream-to=origin/staging staging`), and the cost of not fixing it was two merge commits built against a stale base that GitHub refused to merge - each looking exactly like a real conflict.

### T283-CORE-5HY2K 2026-12-20 - adding a doc is not always additive

Issue #335, filed from backstruct: `update --check` on a 1.9.0 tree listed `docs/shell-cli.md` under `added:`, which reads as safe. It is not - the shell's page declares `permalink: shell-cli/`, and backstruct's `docs/cli.md` claims that destination as a `redirect_from:` because the site renamed the page (`cli-page-rename` in its registry). Two Jekyll pages, one URL, read order decides.

- **The lane reads both sides.** Before writing an added `docs/**` file, `frontmatterClaims` parses its `permalink:` and `redirect_from:` (inline list, comma list, or block list) and `docsClaims` maps every destination the site's pages already serve. A hit stages the file in `.coreforge/updates/` and names the owner: `conflicts: docs/shell-cli.md (claims shell-cli/, already served by docs/cli.md)`.
- **Nothing else changes.** A doc nothing claims is still `added:`, `--check` still writes nothing, and the staged copy keeps the receipt moving, exactly as every other conflict does.

Receipts: `tests/update.test.cjs` 26 -> 27 (the collision is staged and the site's page is untouched; an unclaimed doc in the same run is still added). Branch `core/t283-update-permalink`.

### T284-CORE-MSGS2 2026-12-20 - the site half of a monorepo, first slice

Issue #325: the release half has said "one tag, one package" since 1.10.0, and the site half said "one tree, one site" - nothing read `release.packages`, so a fifteen-package tree published fifteen npm packages into one undifferentiated docs site, and no gate knew a package's docs existed. This is the slice the issue asked for: `docs.packages` parsed, one section projected per package, one nav section derived, the docs gates covering it, on a two-package fixture.

- **The declaration is shared, not repeated.** `docPackages` (`lib/identity.mjs`) defaults the list to `release.packages` and `mount` to the package directory's basename; a duplicate mount, a multi-segment mount, a reserved mount (`assets`, `_data`, ...) and a `..` in the dir are refused with the entry named. `docs.packages` is validated by `validateIdentity`, so `create`, `sync` and `coreforge check` all refuse a bad one before it fans out.
- **A projection, not a copy.** `lib/docs-packages.mjs` walks `<dir>/docs/*.md`, projects each to `docs/<mount>/<rel>` with `permalink`, `layout`, `title`, `description`, and rewrites root-relative links through the `relative_url` resolver (the same helper `docsProjection` now uses - one rule, two callers). `index.md` is the section root. `navPackages` derives one nav group per package, index first, then `nav_order`, then path; the layout concats `site.data.nav_packages` after `site.data.nav`, so a single-package tree has no such file and no behaviour change.
- **The gate fails at cause.** `check-docs-packages` FAILs on a declared-but-empty package (`packages/gamma: declared in docs.packages but ships no docs/*.md`), on a missing projection (naming `npm run sync`), on a hand-edited permalink, on a site page that already owns the mount, and on a package page with no `description` - at the SOURCE file, because the projection carries a machine default and one cause must not light the frontmatter gate too.

Receipts: `tests/docs-packages.test.cjs` (4 cases: the identity rules, the two-package projection + nav + drift + gate, declared-empty vs inherited-empty, and the description rule); `npm test` 742 -> 746, 743 pass, 0 fail; `npm run check` and `npm run lint:docs` clean; `npm run template` regenerated the shell's layout into `templates/site/`.

Two traps paid for on the way: the docs-theme palette scan reads `#325` in a Liquid comment as a hex colour (the comment says "the docs-packages slice" now), and `tests/brand-contract.test.cjs` mirrors `lib/` file-by-file, so a new module sync imports has to travel with it or sync dies on the import and writes nothing - the fixture now copies `docs-packages.mjs`, and a fixture that mirrors the tool should mirror the whole dir. Branch `core/t284-docs-packages`.

### T285-CORE-FW4XB 2026-12-20 - hardening pass before the 1.10.0 cut

A read-and-probe sweep of what 1.10.0 ships: process execution, path handling, config-to-generated-file interpolation, gate root resolution, and the gates' false-green surface. Five defects, four of them silent.

- **`release.packages[].dir` grammar.** `a b` rendered `PACKAGES: 'a b'` and the resolve step's `case " $PACKAGES "` can never match it (one package looks like two); `it's` broke the YAML scalar. Both were accepted configs. `normalizePackages` now refuses a dir outside `[A-Za-z0-9._@+-]` segments, naming the entry; `.` and `packages/@scope/x` still render.
- **The root package bricked the tree.** `docs.packages` defaults to `release.packages`; `{ dir: '.' }` derived `mount: '.'`, which the mount rule refused, so `validateIdentity` failed for any tree declaring its root package - `sync`, `create` and `check` all refused. The root package contributes no docs section (its docs are `docs/`).
- **Orphaned projections.** `sync` wrote but never deleted, so a deleted package page, a renamed mount or a dropped shared page left a page the site served forever. `pruneOrphans` removes a docs page carrying sync's banner that `TARGETS` no longer contains (and the empty dir); `--check` prints ORPHANED and counts it as drift.
- **`check-prose` graded the package.** `ROOT` was `COREFORGE_ROOT || __dirname/../..` and ignored `--root`, so `coreforge check <site>` graded the installed package's own 65 files and never read the site. `--root` first; a non-shell tree is the SKIP the gate already had a branch for.
- **`build` ran the root through a shell.** `node "<gate>" --root "<ROOT>"` in `execSync`: a path with `"`, `$` or a backtick broke or expanded. The shell's legs now run as an argv from `process.execPath` (PATH-shadowed `node` also no longer decides the gate). The log label keeps the quoted shape so a CI reader still sees the tree.
- **`check-action-pins` had no fetch deadline** - a hung GitHub connection stalled `npm run check` and the release ladder. 15s, same `skipped` bucket as a missing network.
- **Duplicate permalinks were invisible.** `check-docs-links` keeps a `Set`, which hides the collision; Jekyll builds both and serves whichever it read last. `check-docs-frontmatter` now tracks `permalink -> file` and names both.

Receipts: `tests/publish-packages.test.cjs` (dir grammar), `tests/docs-packages.test.cjs` (root package; orphan pruning + mount rename), `tests/check-prose.test.cjs` (`--root`), `tests/build.test.cjs` (a root holding `'`, space and `$`), `tests/docs-frontmatter.test.cjs` (duplicate permalink). `npm test` 746 -> 752, 748 pass, 0 fail; `npm run check` and `npm run lint:docs` clean. Not fixed, recorded: `verify-release` extracts its own tarball with `tar -xzf` (GNU/bsdtar both refuse `..` and absolute members, so the exposure is the artifact, not the extractor), and `update` writes files in place (a concurrent reader could see a torn file - rule 10 covers tests, not the tool). Branch `core/t285-hardening`.

### T286-CORE-8Y711 2026-12-20 - docs.host is an origin, not a URL

A follow-up probe on the identity: `create` refuses a trailing slash, a scheme-less host and a query with a named message, but three shapes walked through every check - `https://u:p@docs.example`, `https://docs.example#top`, `https://docs.example?a=1`. `docs.host` is written verbatim into `docs/_config.yml`'s `url:`, so the first publishes credentials into every canonical link and sitemap entry, and the other two compose links that cannot resolve. `isOrigin` now requires a scheme, a host and an optional port (no path, credentials, query or fragment), and `validateIdentity` reports the origin rule for `docs.host` only when nothing else already named that field - one cause, one message. A port stays legal (`http://localhost:4000` is a preview), and the path case keeps the package's message.

The site `url` is the same shape and is `site-identity`'s to refuse: opened dhaupin/site-identity#2 with the rule and the two traps (the "must carry a scheme" message is the wrong diagnosis for a host with a path, and the rule belongs on the host, not on `docs.host + docs.baseurl`).

Receipt: `tests/identity-contract.test.cjs` (three shapes refused, a port accepted). Branch `core/t286-docs-host-origin`.

### T287-CORE-ZPF48 2026-12-20 - the publish lane's issue queue (#346, #347, #348)

Three issues from the lane's own queue, all found by trees trying to publish for real.

- **#346, a scoped name publishes restricted.** `npm publish --provenance --tag` with no `--access`: a free plan refuses outright, a paid one ships a package nobody can install. The adopter fragment derives `ACCESS='--access public'` from `$NAME` (already resolved above), so `publishConfig` is not a gate. The shell fragment is untouched: the dogfood publishes the unscoped `coreforge`. The issue also listed both `publish*.yml.tmpl` files - they carry no publish step (the job comes from the fragment), so the fix is one file plus the regenerated adopter template.
- **#347, the namespace is not the account.** `DOCKERHUB_USERNAME` was both the login and the image namespace, so an org repository was unreachable. `DOCKERHUB_ORG` (a repository *variable*, not a secret) is the namespace when set; unset, the account is. The lane gate now scans `vars.` against `credentials.vars` the way it scanned `secrets.`, so an undeclared variable is refused by name.
- **#348, the declared environment never rendered.** `pypi`/`crates` declare `trustedPublisher.environment`, but the `environment:` block only appeared when `release.environments` was on - and the OIDC exchange sends the job's environment, so a registration naming one (`crates-io`) refused a job with none. `modeGate` now renders on the declaration as well as the knob, `environmentName` falls back to the declared name (map still overrides), and the dry-run leg still rides `dry-run`. The invariant test learned the distinction: with the knob off, a gate is legal only for a connector that declares one.
- **#348, the hint.** `trustedPublisher.human` said "register the package as a trusted publisher" - not the part that fails: `--allow-publish`, the package-must-exist and npm/2FA floors, and that npm does not verify the config on save. The same words are in DEPLOY.md §4, which is the surface a human reads (nothing prints `.human`).

Behaviour change to name in a release note: a tree with `environments: true` and `crates` now renders `crates-io` (the registration's name, per the connector). A tree that registered under the old `crates` default sets `release.environments: { crates: 'crates' }`.

Receipts: `tests/publish-channels.test.cjs` (scoped/unscoped access executed, namespace precedence executed), `tests/publish-render.test.cjs` (declared gate with the knob off, `crates-io`), `tests/publish-lane-invariants.test.cjs` (the gate invariant, matrix-wide). `templates/adopter/.github/workflows/publish.yml` regenerated from the renderer. Branch `core/t287-publish-lane`.

### T288-CORE-Y6XBY 2026-12-20 - the PR-time rehearsal and the missing receipt (#349, #339)

- **#349, the battery never compiled the packages.** vitest strips types without checking them, so a tree with `lib/*` packages got green tests over code that does not typecheck, and the only `tsc` was `prepublishOnly` - the cut itself. `templates/adopter/.github/workflows/test.yml` gains `npm run build:lib` and `npm run release:check`, both arm-gated on `hashFiles('lib/*/package.json')` so a tree without packages stays green (the house posture: empty = vacuous green, never false-red). A tree that names its scripts differently renames them in its own lane, which is stamped "yours to edit". The dogfood needs neither: it has no `lib/*` packages, and the gate would keep both arms parked.
- **#349, `mode: dry-run` is not a PR trigger, and that is now stated.** The resolve leg needs a tag or a declared package; on `pull_request` `github.ref_name` is `123/merge`, so the resolve refuses before the dry-run branch. DEPLOY.md §4 records that, what the PR arms do cover (typecheck, receipts, dist, tarball), and what no dry-run can (auth, a taken version, whether the tarball installs). The issue's own conclusion - the cheap rehearsal on every PR, the full dry-run as the manual pre-cut step - is the shape shipped.
- **#339, the receipt that was not there.** The trigger was never the problem: `on: pull_request:` has no branch filter and `gh run list --event pull_request` shows a run per branch, including `staging`. The three PRs that missed one were merged before their run appeared. Resolved as a rule rather than a code change: AGENTS.md house rule 12 - `gh pr checks <n>` must show `battery` before a merge, and a missing run is a missing receipt, not a pass.

Receipt: `tests/adopter-ci.test.cjs` asserts both arms exist, run the right script, and arm-gate on the packages. Branch `core/t288-pr-receipt`.

### T289-CORE-E7TCF 2026-12-20 - the CLI says the right thing (#350, #352, #353, #354)

Four from the same class: the tool is asked something it cannot answer, and the answer is a stack trace or a wrong command.

- **#350, two paths to a raw stack.** `check`/`sync`/`build`/`doctor` now resolve the target once, up front: not a directory (or absent) is `FAIL (no such directory: <path>)`, exit 2, before any gate runs. `create` is exempt by design. `sync` gained a pre-pass for the other shape: a *directory* where a derived surface belongs (`mkdir docs/what.md`) is refused before anything is written, naming every offending path - the writer used to read it to compare and throw EISDIR. Refusing before the write matters: a half-written tree is worse than a refused run.
- **#354, `-h` in the verb position.** The `--help` guard from #316 read `rest`, so `coreforge -h` fell through to the unknown-verb branch. Both positions now answer with the table. The rest of #354 (a verb *running* on `--help`) was already fixed by #316; the receipt now covers `-h` and `--help` in both positions.
- **#352, the printed fix command.** `create` and DEPLOY.md told a tree with no lane to run `coreforge publish declare npm`, which is not the syntax (`publish declare --publishes <list> [dir]`) - following it failed with a message about a directory. The real form is printed everywhere now, including the CHANGELOG entry that carried the old one.
- **#353, the doctor's residue leg: already there.** The leg exists (`bin/coreforge.mjs`, over `SURFACES`) with a regex that also catches FORGE-TODO / YOUR-NAME and skips the PHP magic constants; verified by planting `__NAME__` in a surface and reading the finding back. So the help text was telling the truth. Scope to state in the issue: it scans the 21 shipped surfaces, not every tracked file - a stray `notes.txt` is not a shipped surface, and `templates/site/` carries the tokens by design (it is the stamp source), which is why a tree-wide scan is not the shape.

Receipts: `tests/cli.test.cjs` (four verbs refuse `/nope` with exit 2 and no stack; `create` still scaffolds; a directory surface refuses `sync`; `-h`/`--help` in both positions). Branch `core/t289-cli-refusals`.

### T290-CORE-FT3VG 2026-12-20 - verify-release names the right cause (#356)

- **Part 1, the relative `--pack` path.** Handed to a consumer install that runs in a temp dir, so `--pack out.tgz` failed with npm's own ENOENT for a file the tool had just staged. Resolved once, where the flag is read. The receipt packs a package-shaped fixture (a `main`), which is why the shell's own tarball could never have caught it - it declares no entry point and takes the named skip.
- **Part 2, the 404.** `npmLadder` caught every read error as "registry unreachable". A 404 is an answer: the registry served a response and said the name does not exist. The skip reason is now built once (`npmSkipReason`) and the verdict repeats it, so a person reads "does not serve <name> at all (HTTP 404) - nothing was published under this name" instead of being pointed at the network.
- **The six-minute wait names its knob.** The propagation retry line ends with `VERIFY_RELEASE_ATTEMPTS / VERIFY_RELEASE_DELAY_MS shorten this wait` - the override existed in the source and was documented nowhere.
- **Receipt:** `tests/release-verify.test.cjs` runs the CLI against a local HTTP server that answers 404 (real HTTP, no mocks), asserts exit 1, the package named, and the word "unreachable" absent.
### T291-CORE-CTFTC 2026-12-20 - the adopter lane derives --allow (#355)

- **The bug is a shape mismatch, not a typo.** The shell ships a site-shaped tarball (`web/`, `docs/`, `packs/`), so the shell's lane uses `--allow auto` and reads `files`. The adopter lane carried the shell's site list by hand, which is wrong for the half of the family that is a *package* (backstruct: `files: ["bin","SPEC.md","README.md","CHANGELOG.md","examples"]`). `examples/` is in `FORBIDDEN_PREFIXES`, so the adopter's own verify leg refused a tarball npm had just published - after the cut landed.
- **Why "narrow the list" was not a fix.** The lane's header says `publish declare` owns the file and re-renders it, so a hand edit is lost on the next declare (or on the next `site.config.js` edit that re-renders). The fix has to be in the fragment.
- **The shape:** `--allow auto` in `publish.adopter.yml.tmpl`, matching the shell. A tree without `files` gets the ladder's named refusal ("declare what ships, or pass --allow p1/,p2/"), which is the right red - npm publishes from `files`, so a tree that has not declared it has not decided what ships.
- **Regenerated, not hand-edited:** `node lib/publish/render.cjs` rewrote `templates/adopter/.github/workflows/publish.yml`; the byte-for-byte test in `tests/publish-render.test.cjs` proves the stamp and the renderer agree.

### T292-CORE-70F7Y 2026-12-20 - a table with no header row is refused (#363)

- **The hole was structural, not cosmetic.** `check-docs-style` validated each `|` line in isolation, so it could prove every row ended with `|` while the block they formed was two tables. kramdown ends a table at a paragraph; the next `|` line starts a new table and its first row becomes the header, so a reader sees the flags table headed `--state`.
- **The rule:** collect contiguous `|` runs, and a run of two or more must match `/^\|[\s:|-]+\|$/` at index 1. Refusal names `file:line` of the row that became a header, so the fix is obvious.
- **Not a false-positive machine:** a fenced block is flushed and skipped (literal data), and a lone `|` line is not a run. Ran over the shell's own 36 docs pages - PASS, no new findings.
- **Receipt:** `tests/docs-style-table.test.cjs` - the split table (the backstruct shape), the healthy table plus a fenced table plus a lone `|` line, and a two-row block with no separator.

### T293-CORE-GB636 2026-12-20 - the NAV gate reads the docs menu (#351)

- **One menu was gated, the other was not.** `check-nav` proves `site.config.nav`/`footerExtras`/`apps` resolve to declared routes, and its own header says why ("a nav entry with no route is a 404 repeated site-wide"). `docs/_layouts/default.html` renders a second menu from `site.data.nav` - a hand-maintained `docs/_data/nav.yml` - and no gate read it, so a dropped page left a site-wide 404 and an unparseable file left the battery green while Jekyll refused the build.
- **The two vocabularies differ:** a permalink is baseurl-relative without a leading slash (`why/`), a nav url is baseurl-relative with one (`/why/`). Both normalize to a bare path, so the comparison is one set lookup.
- **Recursive by construction:** `docsNavItems` walks whatever shape the menu takes (groups, items, nested children), so a deeper menu does not silently escape the gate.
- **Receipt:** `tests/check-nav.test.cjs` plants a dead entry (names label and target) and a `items: [` file (names the parse failure) on a real stamp; the fresh stamp still passes, now counting 14 links instead of 7.

### T294-CORE-CH1TC 2026-12-20 - the changelog gate's contract is written down (#334)

- **The docblock was the bug.** `check-changelog.cjs` still listed "`Unreleased` is EMPTY when the packaged version is dated" and "every entry under a `### Fixed` heading links an issue" as its rules; #331 had removed both and left in-code comments where each used to be. A comment at the top of a gate is the law for whoever reads it next, so the file was claiming two refusals it no longer made.
- **Decision: they stay retired, not scoped.** Unreleased-empty is redundant with the top-release finding (a version whose notes sit in Unreleased has no dated heading). Fixed-names-issue would have to red *shipped* notes to be satisfiable (creadev-security, creadev-qos), and a gate may not ask a tree to rewrite what it already shipped. The issue offered "scope them or say so in a Changed entry"; this is the second, with the reasoning in both places a reader looks.
- **Both behaviours are already pinned** by `tests/release-docs.test.cjs` ("an Unreleased block with entries passes...", "a bare Fixed section is accepted"), so the retired rules cannot return by editing the gate alone - the docblock now points there.

### T295-CORE-8J1SW 2026-12-20 - `Closes` never fires here, so the queue lies

- **What happened.** Five issues (#356, #355, #363, #351, #334) were fixed, merged to `staging`, and still reported OPEN - and #325 had been open for days after #340 shipped its first slice. Every PR in this rig targets `staging`; GitHub honours a closing keyword only when the PR targets the repository's default branch (`main`).
- **The cost is a lying queue.** The next session reads the issue list as the work list, so done work reads as pending and gets re-implemented or re-investigated. That is exactly the "the log is the memory" failure house rule 8 names.
- **Fix:** AGENTS.md house rule 12 now says the keyword is inert here and the issue is closed by hand on merge, naming the PR and the task key. Done for all five above (with an AI-disclosure line and the reason), and for #325 against #340.

### T296-CORE-Q0XYM 2026-12-21 - the identity contract reaches its consumers, and two gates learn to fire

- **The adoption is in 1.10.0 and it holds.** `site-identity` is the exact devDependency, `tests/identity-contract.test.cjs` holds the shipped `site.config.js` to it and reads `web/ssr.config.js` the way prestruct does, and `lib/identity.mjs` composes the shell's stricter config on top of the package's base contract. The package's own hole (a `url` with credentials, a query or a fragment) is fixed at the source in `dhaupin/site-identity#3` rather than papered over here - #376 tracks dropping the duplicate origin regex once a release carries it.
- **The family picked it up.** prestruct 1.8.0 and freestruct 1.7.0 (both cut, untagged) now hold their identity, engine config and docs-lane `_config.yml` to the one contract, and both docs headers gained the suite launcher (#182 / #102).
- **`check-docs-style` had a rule that could never fire.** The separator guard read `/^|[\s|:-]*$/` - an empty first alternative, so `!test(line)` was always false - and the row rule reported nothing since it was written (#364). Escaped, it fires, and its first catch was the fixture that had been asserting its silence (#375).
- **The block rule that was missing** landed in #366 for #363: a contiguous run of `|` rows is one table and needs its separator at index 1, so a paragraph dropped into a table is refused at the row that became a header.
- Receipts: `npm test` 768 tests / 765 pass / 0 fail; `npm run check` 0; `DOCS STYLE` PASS over `docs/` (36 files) and `templates/site` (9 files).
- **No tags.** coreforge 1.10.0, prestruct 1.8.0, freestruct 1.7.0 and site-identity 1.0.1 are prepared on `staging`; the tags and the publishes are the maintainer's gate.

### T297-CORE-9KX9D 2026-12-21 - the origin grammar goes back where it belongs (#376)

- **`site-identity` 1.0.1 is published** (tag `v1.0.1`, OIDC ladder green, `npm view` agrees), so the shell no longer needs its own origin regex. `lib/identity.mjs` loses `isOrigin` and the "a fat host slipped through" branch; `validateSite` names credentials, a query, a fragment and a path itself, one sentence per shape.
- **What stays local is a guard, not a rule.** `mountArithmetic` asks `looksHttp` - "did this look like a URL at all" - so a malformed value is not re-reported by a rule about arithmetic (one cause, one message).
- **The test now pins the delegation**: for all four fat shapes, `validateIdentity(broken)[0]` must equal `contract.validateSite(broken)[0]`, byte for byte. A second implementation cannot grow back silently.
- **The family adopted at load time too.** freestruct's `loadConfigAsync` runs `validateSite` instead of its hand-written `if (!config.site.url || !config.site.name)`, and `site-identity` moved from devDependencies to dependencies there - a `url` of `https://u:p@e.test` used to load cleanly and was then joined into every canonical, og:url and sitemap entry. prestruct takes the pin; it reads the identity through the derived `ssr.config.js`, so it has nothing to validate at runtime.
- **Fixture fiction found**: freestruct's identity fixture asserted `author: { name, url }`, a shape no tree in the family has (every real `site.config.js` writes a string). Corrected, and the battery grew a leg (204 -> 205) that proves the credential refusal happens at load.
- Receipts: coreforge 768 tests / 765 pass / 0 fail, `npm run check` 0; freestruct 205/205 + its five sub-suites, `lint:docs` clean; prestruct 485/485, `lint:docs` clean.

### T298-CORE-ZQ4RM 2026-12-21 - the launcher closes the way the Popover does (#374)

- **The two affordances the disclosure does not give away.** `docs/_layouts/default.html` gains an Escape branch beside the search-modal handler and a `click` listener on `document`, both transcribed from the adopter trees where the port to prestruct (#182) and freestruct (#102) already carried them - the include itself is untouched, because a `<details>` needs no script to open and no script belongs in it.
- **The CSS question in the issue is a decision, not a repair.** The shell's `apps-menu.css` is generated from `web/src/apps-menu.css` and is token-only on purpose ("every value is a token, so a pack swap retunes both surfaces"). The adopters' copies carry literal rhythm values because their docs themes carry colour tokens only. That copy is site-owned (`update` never rewrites it), so the divergence is the adopter's choice; the include's comment now says so instead of leaving the next reader to re-derive it.
- `npm run template` moved the two shell files into `templates/site/`, which is what `template:check` wanted.
- Receipts: `npm run check` 0 (31 gates), `npm run lint:docs` clean, 768 tests / 765 pass / 0 fail.

### T299-CORE-M8X2F 2026-12-21 - a section hook, and the launcher's other half (#371, #370)

- **#371 shipped as a derived attribute.** `packageProjection` writes `section: <mount>` (the declared `mount`, else the dir name) and the layout renders `data-section` on `<html>`. Nothing is authored: a package declares `dir` and `mount` in `site.config.js`, and the section follows. `docs/theme.md` gains the section that tells a site how to use it, with a token-only example - the hook is only worth having if the next reader can find it.
- **The test pins the pair**, because a frontmatter key nothing reads is drift waiting to happen: the projection carries `section: alpha` (and `beta-docs` for the declared mount), and the stamped layout carries `data-section="{{ page.section }}"`. The existing exact-frontmatter assertion moved with the new line.
- **#370 was already fixed** in `c9450c2` (T285): `pruneOrphans` deletes a banner-marked page sync would not write today, `--check` reports it, and `tests/docs-packages.test.cjs` covers a deleted page, a renamed mount and the live projection surviving both. Closed as stale, with the receipt.
- **#32 closed**: the graduation premise landed. `site-identity` 1.0.1 is published and consumed by coreforge, prestruct and freestruct.
- Receipts: 769 tests, `npm run check` 0, `npm run lint:docs` clean, `npm run template` re-stamped 75 files.


### T300-CORE-N7Q2V 2026-12-21 - post GitHub bodies from a file, never an inline string

- **Backfilled receipt**: the commit (`1ff8b2f`) shipped in #380 and never got a row here. That is how `next` came to offer T300 a second time - a receipt that does not land is a base the allocator cannot see (fixed under T301).
- **The bug**: a backtick inside an inline `gh ... --comment "..."` body is command substitution, so the posted comment arrived with holes where the identifiers were; a second substitution-shaped fragment dropped the body entirely. Both happened in one session, which is the bar for writing it down.
- **The rule**: `AGENTS.md` now says to post a body from a file (`--body-file`), with the failure it prevents.

### T301-CORE-AQVB1 2026-12-21 - a projection serves its author's links; the allocator reads history

Found by exercising `docs.packages` end-to-end on a stamped adopter tree instead of trusting the 1.10.0 battery: the feature worked, and three seams around it did not.

- **A sibling link was never rewritten.** `packageProjection` only resolved links that were already root-absolute, so `[the guide](guide.md)` - the natural way to link inside a package's own `docs/` - resolved against the SERVED url and 404'd. `siblingLinks` (`lib/docs-packages.mjs`) resolves a filename against the page's directory and rewrites it to the target page's permalink when it names a page of the same package; `guide.md`, `./deep/page.md#top` and `../guide.md` all serve. Not-a-page, external, and root-absolute links are left to the author.
- **The writers rewrote fenced examples.** `relativeLinks` ran over the whole body, so a fence showing `[a](/what/)` became a Liquid expression - and Jekyll resolves Liquid before markdown, so the sample rendered a URL where the source wrote a path. `mapProseLinks` (`lib/shared-pages.mjs`) skips fences and inline code spans, agreeing with the link gate, and `relativeLinks` is now built on it.
- **A fragment rode inside the resolver.** `{{ '/x/#y' | relative_url }}` maps a path that includes a fragment; the link gate read the same href as a permalink that does not exist, so the writer produced links its own gate refused. The fragment now follows the expression (`{{ '/x/' | relative_url }}#y`) and the gate accepts that form.
- **A finding named the wrong file.** `check-docs-links` printed the generated copy's path, which the page's own banner forbids editing; a projection finding now reads `alpha/index.md (generated from packages/alpha/docs/index.md - edit that file)` on all six legs.
- **The allocator handed out a used base.** `next` scanned `labs/TASKS.md`, `labs/reports/`, `labs/data/` and open PRs, so T300-CORE-N7Q2V (merged, never logged) was invisible and T300 came back. `collect_git` (`scripts/task_ids.py`) reads the key grammar out of `git log --all` and merges those ids and keys before allocating; `check` stays off that ledger because CI checks out shallow. This row's key is the first one it allocated.
- Receipts: `npm test` 773 tests / 0 fail; `npm run check` 0 (31 gates, 17 tier-3 skipped); `npm run lint:docs` clean; `python3 -m pytest tests/test_task_ids.py` 21 pass; `sync --check` PASS (no dogfood drift - the projection change is output-identical for pages without fenced or sibling links).
- New legs: `tests/docs-packages.test.cjs` (sibling rewrite, nested and anchored, fence preserved, link gate green), `tests/shared-content.test.cjs` (fence + code span + fragment outside the resolver, plus every fenced page in the tree), `tests/docs-links.test.cjs` (generated-file attribution, fragment outside the resolver), `tests/test_task_ids.py` (git ledger read, silent without a repo, allocator skips a history-only base).

### T302-CORE-C3Z9P 2026-12-21 - the lockfile joins the version census

- **Found while writing the 1.10.0 release report (#382)**: `web/package-lock.json` still said `1.9.0` while `web/package.json` said `1.10.0`, in both `version` and `packages[""].version`. The census leg (#28) holds the two manifests equal; the lock is outside npm's install graph, so nothing rewrote it at the bump and no gate read it.
- **The leg**: `tests/census.test.cjs` now asserts both lock fields equal the root version, with the message naming the command that moves them (`npm install --prefix web`). Proved by hand: stale lock -> the leg fails with that message; corrected lock -> passes.
- **Receipts**: `npm test` 773 / 0 fail (legs added to an existing test, so the count is unchanged); `npm run check` 0; `sync --check` PASS.

### T303-CORE-0H96K 2026-12-21 - one refusal shape in every verb; the writer is tested against its gate

- **Started from a stamped tree, not from the battery.** A fresh adopter (create -> npm install -> build -> doctor -> publish declare -> check --all, 45 gates, 2 skipped) was green, so the probing moved to the failure paths. A syntactically broken `site.config.js` - the first typo an adopter makes - answered two ways: `sync`/`update` printed `verb: FAIL (coreforge_bad_site_config: ...)` and `check`/`doctor` printed the bare message, `doctor` then continuing into `FAIL derived surfaces are stale - run coreforge sync`, advice the broken config makes impossible.
- **The cause was order, not formatting**: `check` read the config for the docs switch (`docsDisabled`) before the refusal ran, and printed that throw raw with a stack. `siteRefusal(root, { validate })` + `printRefusal(verb, msg)` now sit above every config read; `check`/`doctor` also grade completeness, `build` refuses only a config that does not parse (a three-field hand-written identity still builds - `tests/build-from-tarball` pins it, and the first cut of this fix broke that test). `build` is async and its missing-`web/` line uses the same shape.
- **Pinned where it slipped**: `tests/adopter-edges.test.cjs` already asserted the message and the absence of an internals stack, and still passed while `check` printed the bare line - it now asserts the FIRST LINE matches `^<verb>: FAIL \(coreforge_bad_site_config: ` for all five verbs. Proved by stashing `bin/coreforge.mjs`: without the fix, 1 fail, with it, 5 pass.
- **The invariant behind T301**: the projection writer and the link gate are one rule in two files, and they drifted (the fragment bug). `tests/docs-packages.test.cjs` now round-trips a page carrying every author shape - sibling, `./deep/page.md#top`, `../index.md` from a nested page, pure anchor, root-absolute, external, `mailto:`, an image (with the file beside the pages), and a fence plus an inline span that only look like links - then runs `check-docs-links` on the output. A sibling naming no page is still refused, attributing the source file.
- Noted, not done (deliberate): a shared page (`web/src/shared/*.md`) does not get the same sibling rewrite, because AGENTS rule 11 documents its link contract as root-relative-only; the two writers differ there on purpose until that rule moves.
- Receipts: `npm test` 775 / 0 fail (2 new legs); `npm run check` 0 (prose 65, 31 gates, 17 tier-3 skipped); `npm run lint:docs` clean (36 docs files, theme parity 5 schemes); `sync --check` PASS; `template:check` PASS.

### T304-CORE-7QK2M 2026-12-21 - a gate file is not a rule: every gate is run by a test

- **The hole**: `check-test-reach` answers "is every test file reached by a runner", not "is every gate exercised". A sweep of all 47 gate wrappers against every `tests/*.test.cjs` found two with no test that spawns them: `check-version-census.cjs` (no test at all - `tests/version-census.test.cjs` proves `lib/version-census.cjs`, never the wrapper's exit codes) and `check-mount.cjs` (mentioned in `contracts.test.cjs` only as "the file exists").
- **The two gates now have behavioural tests**, both through `--root` fixtures: `tests/version-census-gate.test.cjs` (SKIP on one ecosystem, PASS naming both manifests, FAIL on disagreement naming both numbers, `--expect` refusal, a workspace-inherited member refused rather than guessed) and `tests/mount-gate.test.cjs` (`%BASE_URL%` passes, a root-absolute `href` is refused by file and url, a protocol-relative CDN asset is not the mount, a missing `mount.path` and a vite config with no `base` are both named).
- **Two trap notes from writing them**: `resolveRoot()` falls back to the gate's OWN tree when `--root` is absent (so a fixture must pass it, or the gate audits the shell and passes trivially), and `mount: { path: '/acme/' }` alone is normalized to root - the subpath shape is `mount: { path, mode: 'path' }`.
- **The census**: `tests/gate-reach.test.cjs` refuses a gate whose name appears in no test file that spawns a process, with an ALLOW map that fails when an allowed gate later grows a test. Proved by moving `tests/mount-gate.test.cjs` aside: 1 fail naming `check-mount.cjs`; restored, 2 pass.
- Receipts: `npm test` 786 / 0 fail (11 new legs); `npm run check` 0; `npm run lint:docs` clean; `sync --check` PASS.

### T305-CORE-4NZ8R 2026-12-21 - the 1.10.0 notes fold (there is no 1.11.0)

- **Maintainer decision, 2026-12-21**: everything lands in 1.10.0; there is no 1.11.0 to fold a later date into. `[Unreleased]` held T301-T304 plus the notes the earlier 1.10.0 cut never claimed, so the tagged release had no dated notes for them and `release-notes` (#382) had nothing to hand the GH release body.
- **The fold**: every `[Unreleased]` section moved under `## [1.10.0] - 2026-12-21` (newest first), `[Unreleased]` left empty for the next cut. `check-changelog` PASS - `[1.10.0] - 2026-12-21 is the top release`; `node lib/release-notes.cjs 1.10.0` now emits 269 lines where the body was empty.
- **Receipts**: `npm test` 786 / 0 fail; `npm run lint:docs` clean; `npm run check` 0.

### T306-CORE-2WQ4V 2026-12-21 - a docs page cannot claim a release the tree does not ship

- **Found by the residue, not by a gate**: `doctor` printed `UPDATE: 2 conflict file(s) in .coreforge/updates`, left by an earlier `update --adopt`. Diffing the proposals showed the whole change was `version: 1.9.0` -> `1.10.0` in `docs/connectors.md` and `docs/release-lanes.md` - and `docs/theme.md` was stale too (no proposal, because `update` had already staged the other two). The templates carry `version: __SITE_VERSION__`, so the field is stamped at `create` and is meant to follow the release; nothing in the battery read it.
- **The leg**: `check-docs-frontmatter` now refuses a `version:` that disagrees with `package.json`, at the page's path, naming both numbers. `docs/discussions/**` is exempt - an announcement states the release it ANNOUNCES (26 such pages, all correct as written), and dated history keeps its era wording. The first cut of the rule fired on all 29 pages and was narrowed to the three that make a living claim.
- **Data fixed too**: the three pages now say 1.10.0, the stale `.coreforge/updates/docs/` proposals are gone (they were byte-identical to the tree once fixed), and `doctor` prints no UPDATE line.
- New legs: `tests/docs-frontmatter.test.cjs` (stale version refused with both numbers; matching version passes; an announcement under `docs/discussions/` passes).
- Receipts: `npm test` 789 / 0 fail; `npm run check` 0 (46 gates, 1 skipped); `npm run lint:docs` clean; `doctor` 0 fail(s).

### T307-CORE-AZ1J0 2026-12-21 - AGENTS.md house rules renumbered, three stale claims corrected

- **The numbering was broken.** The list read 1..8, 10, 9, 11, 12, 12: two rules claimed `12`, and `9` came after `10`. That matters because the numbers are a citation contract - `lib/gates/check-prose.cjs:4` says "AGENTS.md house rule 9", `labs/TASKS.md` cites rule 10 (atomic plant) and rule 12 (the battery/PR receipt) twice each.
- **Renumbered 1..13 with every citation preserved**: prose flow stays 9, atomic plant stays 10, the battery stays 12 (the monorepo projection moves 12 -> 13, the only rule no file cites by number).
- **Three stale claims in the same file**: the `docs/` layout line listed six pages (the rig serves nine - connectors, release-lanes and discussions/ were missing); the `_data/nav.yml` line did not say every page needs an entry, which `check-docs-links` now refuses (T306); and the command block called `npm run check` "the five gates" when it runs the full battery (39 PASS lines, 4 SKIP).
- **Receipts:** `npm run check` 0 (`PROSE`, `LANGUAGE`, `CHANGELOG` all PASS); `npm run lint:docs` 0. No code changed.

### T308-CORE-F0MYZ 2026-12-21 - `nav_order:` was required by a gate and read by nothing

- **The field**: `check-discussion` demanded `nav_order:` from every release post, and the eight docs pages carried it. Nothing in the docs lane reads it - the sidebar is `docs/_data/nav.yml`-driven, and the layout sorts by nothing. Its one reader in the tree is `lib/docs-packages.mjs`, which sorts a package's projected pages and never sees a hand-written page.
- **Why it mattered**: it was a second ordering claim beside the nav that actually decides the sidebar, so the two could disagree with nothing to fail; and an adopter following the template's instructions (which never mention the field) got a red gate on its first cut.
- **The change**: removed from the 8 dogfood pages (3 of them generated from `web/src/shared/` by `sync`, so the source moved first) + 8 template copies (`npm run template` re-cut them), dropped from the gate's required list; the gate accepts a post with or without it (inert, not refused) - two new legs in `tests/release-docs.test.cjs` prove both directions.
- **Scope note**: `version:` in the same frontmatter is a separate question and is NOT touched here.
- **Receipts**: `npm test` / `npm run check` / `npm run lint:docs` green; `template:check` PASS (both sides edited in step).

### T310-CORE-BM7FS 2026-12-21 - the docs menu had to list every page, and nothing said so

- **Found while reading the nav for #384.** The dogfood's `docs/_data/nav.yml` comment claimed it "links ONLY pages the shell actually ships", and it did not: `/connectors/` and `/release-lanes/` were missing, so two shipped reference pages were in the sitemap and reachable only by typing the URL. The template's nav was worse - 3 of the 8 pages it ships (Overview, CLI, Release Posts), leaving six unlisted in every stamp.
- **Why no gate caught it.** The NAV gate (#351) proves nav -> page. Nothing proved page -> nav, and the two forgotten pages cross-linked each other (`connectors.md` -> `/release-lanes/`, and back), so an inbound-link rule would have called both found. The rule is menu membership.
- **The gate.** `check-docs-links` builds its seed set from `docs/_data/nav.yml` plus `docs/_data/nav_packages.yml`, and refuses a permalink that is neither a seed nor under one - a section index covers its own pages, which is how the 27 release posts (under `/discussions/`) and a package's projected pages pass without an exemption list. `noindex: true` is the escape, and it is a field the layout already reads (it renders `<meta name="robots">`).
- **Both menus fixed** (`docs/_data/nav.yml`, `templates/site/docs/_data/nav.yml` - the latter is HANDKEPT in `lib/template.mjs`, so it is edited, not generated). Verified on a copy of `templates/site`: the old nav fails with six `UNLISTED` findings, the new nav passes.
- **Receipts:** `npm test` 777 / 0 fail (4 new legs: unlisted page refused, a section covers its children, `noindex` escape, and the template tree passing its own gate); `npm run check` 0; `npm run lint:docs` clean; `sync --check` and `template:check` PASS (nav.yml is not a generated surface).

### T309-CORE-VJJYP 2026-12-21 - the release index told the truth about 1.10.0, and the post caught up

- **The live claim.** `docs/discussions/index.md` listed `1.10.0 | 2026-12-19, this cut` on the deployed docs while `npm view coreforge version` said 1.9.0 and `git ls-remote --tags` stopped at v1.9.0 - verified live at `docs.creadev.org/coreforge/discussions/`. The page's own Timing rule forbids exactly this ("fiction by promotion"), and DEPLOY.md's trap paragraph already said to write the date only after the verify step. The row now reads `staged - not on npm yet`.
- **The rule is now a string, not a sentiment.** The Timing bullet names the two allowed cell values (`staged - not on npm yet`, `<date> on npm`) and the commit that flips them; DEPLOY.md's trap names the same marker, so the ritual and the convention cannot drift apart.
- **The post covered a smaller cut than the tarball.** 1.10.0's post was drafted 2026-12-19; `[Unreleased]` has since accrued 22 sections, including `docs.packages` (#325) - a headline feature the post never mentioned. The post gained three sections (the package projection, the docs-lane fields/gates nobody was reading, the ladder's own refusals) and its Upgrading section now names the `version:` hand edit the frontmatter change asks for. Every claim was checked against the tree before it was written: `--allow auto` in both lanes, `--access public` in the scoped-package case, the two battery arms in `templates/adopter/.github/workflows/test.yml`, `environmentName` in `lib/publish/render.cjs`.
- **Receipts:** `npm run lint:docs` clean (36 pages, 351 files scanned); `DOCS STYLE`, `DOCS LINKS`, `FICTION SIGNATURES`, `LANGUAGE` all PASS.

### T311-CORE-TWA73 2026-12-21 - the release trail matches the registry, and a gate reads the index

- **Three gaps, one audit.** Found by reading the trail against the registry instead of against itself: `npm view coreforge versions` has no 1.7.1, `npm view coreforge time` dates every 1.8.x at 2026-12-16 (the changelog said 12-05), and the 1.8.0 tarball's own `CHANGELOG.md` carries the five `[1.7.1]` entries under `[1.8.0]`. So the phantom section was a later edit, not a missing release: the entries moved back and the heading is gone.
- **v1.8.3 had no post.** Written from the tarball (`templates/adopter/.github/workflows/publish.yml` offers `['publish', 'dry-run', 'verify-only']`), and it says so - the post states it was written after the cut. Its row is in the index.
- **The index was hand-kept and unchecked.** Four rows still read `this cut`/a bare date after #390's two-form rule, the tail ran `1.0.0, 1.0.2, 1.0.1`, and 1.8.3 had no row. All three are now gate legs in `check-discussion`: post -> row, row -> post, version column vs the linked file, the two live forms, and newest-first order. The row legs run whenever posts exist, so a tree between releases is still graded.
- **`nav_order:` left the 27 posts** - #396 took it off the pages and left it where the gate used to require it.
- **Receipts:** `node --test tests/release-docs.test.cjs` 21/21 (6 new refusal legs); `npm run lint:docs` clean; `check-discussion` PASS with 28 posts listed; `check-changelog` PASS.

### T312-CORE-MTZFF 2026-12-21 - the reference pages name the verbs the tool ships

- **`--help` never listed `publish declare`** - reachable since 1.0.0, documented in DEPLOY.md, absent from the table that jumps `doctor` -> `verify-release`. Found by reading the dispatch (line 1127-1136) against the Help string.
- **`docs/shell-cli.md` had no `publish` row** and claimed "six site verbs" for seven. The page's `description:` also named five of its seven verbs.
- **`--help`'s doctor entry was two sentences spliced** ("probes docs.url over the network" + "derived freshness, then check").
- **`MANIFEST.md` counted `bin/backstruct.mjs` as "six gates, six verbs"**; the vendored header says seven gates and the dispatch handles eight verbs (`check plan trace retire page drift fixtures release`), with 15 `add()` gate ids across `back-*`, `drift-*`, `release-*`. The row names the verbs and families instead of a count.
- **The 1.10.0 post overstated `update`'s reach over `version:`.** `update` replaces a shell page the site never edited (which is where the field comes from) and leaves a site-written page alone; the post and the gate's finding say so now.
- **Receipts:** two new tests in `tests/cli.test.cjs` read the dispatcher and refuse help/`docs/shell-cli.md` that omit a verb (23/23 in that file); `npm test` 803 / 0 fail; `npm run check` 0; `npm run lint:docs` clean; `npm run template` rewrote the template's `shell-cli.md`.
- **Not gated, on purpose:** the CLI page's parity is a test (the shell's own file), not a `check-*` gate - an adopter may rewrite that page, and a gate would red them for their own edit.

### T313-CORE-237ZK 2026-12-21 - the monorepo axis gets a reference page; the map gets current

- **`docs.packages` had no reference page.** The 1.10.0 headline site feature was documented only in the release post and in `lib/identity.mjs`. `docs/packages.md` (served at `/packages/`) now carries the config shape, the defaults, declared-vs-inherited, the mount rules (`MOUNT_SEGMENT`, the reserved four, the duplicate refusal, `{ dir: '.' }` skipped), the projection + sibling-link rewriting (`siblingLinks`), the derived `nav_packages.yml`, `section:` -> `data-section`, and the gate's refusals - all read from the source, not from the post.
- Wired: `docs/_data/nav.yml` + `templates/site/docs/_data/nav.yml` (hand-kept, so the template needed the row by hand), the docs index, and a link from the 1.10.0 post. `npm run template` copies the page; the template menu-reach test (T309) proves the template's nav reaches it.
- **`AGENTS.md` layout** gained the entries an agent actually looks for: `bin/backstruct.mjs`/`back.json`, `ownership.mjs`, `shared-pages.mjs`, `presets.mjs`, `config-span.mjs`, `skip-dirs.cjs`, `version-census.cjs` (and a correction: it grades manifests, the README Status line is `tests/census.test.cjs`), the `stamp`/`needs`/`scaffold` spine, `publish/`, and `scripts/task_ids.py`.
- **`README.md` verify block** was three releases stale: "the one runtime dep" (two - `site-identity` is exact), `check` described as five named steps (it is the whole gate battery), "3/3 prerender" (7/7 today, so the line no longer carries a count), and `test` described as two suites.
- **`docs/index.md`** still said "one sample page" and "the starter nav links only pages the shell actually carries (this page and the release-posts index)" - #392 fixed the nav and left the sentence that describes it. Both corrected; the nav paragraph now names the rule (a page the menu does not reach is a FAIL) and the `nav_packages.yml` path.
- **Receipts:** `npm test` 803 / 803 pass / 0 fail; `npm run check` 0 (43 gates); `npm run lint:docs` 8/8 PASS at 38 pages; `npm run template` 76 files, adopter lane up to date; `task keys ok (57 rows, max T313)`.

### T314-CORE-Q77QS 2026-12-21 - the argument pages stop claiming JSON

- **False claim, twice:** `web/src/shared/why.md` ("Each verb answers in JSON, so a CI job ... reads the result without parsing prose") and `how.md` ("Both answer in JSON"). Verified by running `doctor . --json`, `sync --json`, `update --check --json`: the flag is ignored, the output is prose. The only JSON emitters are `packstruct` (via `lint-packs --json`) and `verify-release`'s registry reads. Both pages now describe the exit code + per-file/per-gate lines.
- **`what.md` generated-set table** listed 9 of sync's 12 targets: added `docs/assets/site.css`, `docs/assets/apps-menu.css`, `docs/_data/nav_packages.yml` (conditional, links to /packages/), and named the publish lane as `declare`-owned rather than sync-owned (`sync` renders it only for the shell dogfood - `pkgName() === 'coreforge'`).
- **`what.md` gate table** implied completeness; now says it is the first-contact set, and points at `coreforge check` + `MANIFEST.md`. The MANIFEST reference is prose, not a URL: a hardcoded `github.com/<owner>` link in a shared page would be a brand literal in a shipped surface.
- **Method note for the next agent:** the cheap audit that found this is a cross-check of every backticked flag/path/verb in the living pages against the source (`grep -o '--[a-z-]*'` vs the CLI, file paths vs the tree). Path and flag references all resolved; the *prose* claims about behavior are where the drift was.
- The first draft linked `/packages/` from `what.md` with a `relative_url` filter. The landing renders shared pages through `Markdown.jsx`, which runs no Jekyll filters: CI's `SHIPPED` leg refused "2 leaked a mustache placeholders" in `what/index.html`. Switching to a root-relative link moved the failure to poststruct's internal-link check (`/packages/` has no landing route), which is the real constraint: a shared page's links must resolve on BOTH halves.
- Local repro is three commands: `npm run sync && npm run build --prefix web && node lib/gates/check-shipped.cjs`. `npm run check` does NOT build the web half, so this class of failure is only visible in CI or after a build - worth knowing before the next shared-page edit.
- Written into AGENTS.md rule 11.
- **Receipts:** `npm test` 803 / 803 / 0 fail; `npm run check` 0; `npm run lint:docs` 8/8; `npm run template` PASS; `npm run build --prefix web` 7/7 + `check-shipped` PASS; `task keys ok (58 rows, max T314)`.

### T315-CORE-4EN93 2026-12-21 - the two MANIFEST receipts the docs pass invalidated

- `MANIFEST.md`'s `docs/index.md` row still promised "body's three instructional sections kept character-for-character"; T313 replaced that body. The row now keeps the 2026-10-25 history and records the replacement.
- `docs/_data/nav.yml`'s row records the `/packages/` sidebar entry (#325) and the template menu-reach check.
- Note for the next agent: MANIFEST.md is hand-kept per section, and `check-manifest-pins` only grades the *engine pins* - a stale receipt sentence is invisible to every gate. When a docs page changes, its MANIFEST row is a second surface to update, and nothing will remind you.
- **Receipts:** `check-manifest-pins` PASS (5 engines / 8 workflows / 2 manifests); `npm test` 803 / 803; `npm run check` 0; `npm run lint:docs` 8/8.

### T316-CORE-V7FBT 2026-12-21 - the landing's verb table gains `update`

- `web/src/pages/Home.jsx`: the reader card said "Four verbs", the table rendered five rows, and `update` was missing from both - the one verb a returning adopter needs. Now six rows (create, sync, build, update, check, doctor) and prose that says "a verb set".
- `site.config.js` app-roster blurb: "four verbs" -> "six verbs" (synced into `web/src/site.config.js` and `docs/_config.yml`).
- The template's `Home.jsx` is in `lib/template.mjs`'s `HANDKEPT` set and is a neutral placeholder with no verb table, so no template change: verified by `grep "update \[dir\]" templates/site/web/src/pages/Home.jsx` returning nothing both before and after.
- **Receipts:** build 7/7 + `check-shipped` PASS; `npm test` 803 / 803; `npm run check` 0; `npm run lint:docs` 8/8; `npm run template` PASS (adopter lane up to date); `task keys ok (60 rows, max T316)`.

### T317-CORE-8659V 2026-12-21 - connectors.md promised a tree-local connector that is not loaded

- `docs/connectors.md`'s "Local connectors" section said "a tree can ship `publish/<id>.cjs` ... `sync` renders it like a built-in". Verified false by running the renderer: `declaredRelease` on a tree with `release.config.json` `{publishers:["npm","maven"]}` and `publish/maven.cjs` present answers `REFUSED: maven: no connector in lib/publish (known: npm, pypi, crates, docker)`. `index.cjs` exports the four built-ins and `render.cjs` reads that list only; no code anywhere reads `<root>/publish/*.cjs`.
- Section rewritten as "A connector the shell does not ship" - the four curated ids, the refusal verbatim, and the tree-local shape attributed to the PRD instead of described as behavior.
- Two smaller corrections on the same page: the contract bullet named three ids (`npm`, `pypi`, `crates`) while the page documents four (docker is the fourth, and `registry` is `crates.io`/`docker.io`); and the lane's jobs are `publish` + `publish-<id>` for the rest, verified by rendering a three-publisher lane (`publish | publish-pypi | publish-crates | release | verify`).
- Follow-up filed for the code side: #405.
- **Receipts:** `npm run template` PASS (adopter copy regenerated); `npm run check` 0 (43 gates); `npm run lint:docs` 8/8; `npm test` 803 / 803; `task keys ok (61 rows, max T317)`.

### T318-CORE-6THSC 2026-12-21 - release-lanes described the two-file split as the shipped shape

- `docs/release-lanes.md` opened with "Two workflow names ... `release.yml` runs after it" while a stamped tree has ONE `publish.yml` with jobs `publish`, `release`, `verify` (`needs:` chained) - verified in `.github/workflows/publish.yml` (jobs at lines 89/205/272) and in `check-release-lane.cjs`'s own comment ("the shape check still assumes the combined lane ... which is what the shell ships today"). `ls .github/workflows` has no `release.yml`.
- Added a one-line "One file, three jobs, today" note above the split argument, so the reader meets the fact before the model.
- The gate's registry list is `npm`, `pypi`, `crates.io`, `docker.io` (`REGISTRIES` in the gate); the page named three. Fixed.
- Closing paragraph: "The connector work splits it in two; when that lands..." conflated the connector work (landed: `lib/publish/`, `render.cjs`, `publish declare`) with the file split (not landed). Reworded.
- Verified and left alone: `--pypi --name x` prints `--pypi expects a value, got --name` (ran it), and `release.binProbe: false` renders `--no-bin-probe` (`lib/verify-release.cjs:378`).
- **Receipts:** `npm run template` PASS; `npm run check` 0 (43 gates); `npm run lint:docs` 8/8; `task keys ok (62 rows, max T318)`.

### T319-CORE-KW4AP 2026-12-21 - shell-cli's exit code and doctor's failure list

- `publish declare --check` exits **1** on a differing lane (`bin/coreforge.mjs:175`, `process.exit(1)`), not 2 - 2 is `laneFor` throwing (unknown registry) or "declares no publishers" (`:157`, `:161`). The page said "exits 2 when they differ"; fixed with both codes named.
- `doctor`'s failure list on the page had four entries; the help text (`bin/coreforge.mjs:64-65`) and the code carry six - the publish lane (`LANE:` at `:1090`) and the stamp receipt (`check-stamp-receipt`, registered at `:457`) were missing. Added, with the receipt's nuance (absence is a notice, a wrong version is a failure).
- Table heading: "The release verbs (called by the stamped `publish.yml`)" carried `prose`, whose row says "Not called by a lane". Retitled.
- Left alone on purpose: "`check` ... is the same gate set coreforge runs on itself" - that is #403's subject, and #403 says the sentence should be re-read once the verb and the battery cover the same set.
- Verified and left alone: `create --docs-baseurl` really refuses with the near-miss hint the page shows (`--docs-baseurl -> did you mean --docsBaseurl?`), `--max-warnings` is real (`lib/gates/check-shipped.cjs:115`), and `update --check` exits 1 on drift.
- **Receipts:** `npm run template` PASS; `npm run check` 0 (43 gates); `npm run lint:docs` 8/8; `npm test` 803 / 803; `task keys ok (63 rows, max T319)`.

### T320-CORE-8WQ2N 2026-12-21 - the 1.10.0 announcement, audited claim by claim (no change)

Read `docs/discussions/announcing-v1.10.0.md` against the code before the cut, since an announcement states the release. Every checkable claim held; nothing edited. The receipts, so the next agent does not re-run them:

- `coreforge check /nope` -> `coreforge check: FAIL (no such directory: /nope)`, exit 2 (the announcement's "name a directory they cannot read and exit 2 before any gate runs").
- `coreforge check --help`, `coreforge publish --help`, `coreforge -h` -> the help table, no battery (the `--help` guard, `publish` included).
- `check-docs-style.cjs:106` carries the escaped separator guard `^\|[\s|:-]*$` the post describes (the old `^|[\s|:-]*$` matched everything at position 0).
- `check-discussion.cjs:27` says `nav_order:` is NOT required, with the reason.
- `check-docs-frontmatter.cjs:110` compares a stated `version:` to the packaged version, and exempts `docs/discussions/`.
- `check-shipped.cjs:115` reads `--max-warnings`; `lib/verify-release.cjs:378` skips the bin probe by name.
- Not re-verified (code-level, the other lane): the `exports` map's `"."` probe, `--pack` path resolution, `--allow auto`, `--access public`, the environment rendering, the identity-origin grammar in `site-identity@1.0.1`.

This is an audit note, not a release entry: no versioned surface moved.

### T321-CORE-0Z1S9 2026-12-21 - the release pages stop describing what is missing

- Maintainer direction before the 1.10.0 cut: no shipped doc says "not shipped yet" / "when it lands" / "the PRD's target". A doc that hedges has to be edited on release day and reads as an apology until then.
- `docs/connectors.md`: removed "A connector the shell does not ship" (T317's replacement section). The four curated connectors and the add-a-connector flow carry the page; the render-time refusal moved into the Maven section as behavior ("an id the registry does not carry is refused with the list it knows"), which is the useful half. "**Status.** Shipped today:" -> "**What this page describes.**"; "the render is shell-only for now" -> the shipped truth (`sync` renders the shell's own lane; a stamped site's comes from `create`/`stamp`, and `publish declare` re-renders it).
- `docs/release-lanes.md`: opening now states the stamped layout (`publish` -> `release` -> `verify` in one `publish.yml`, `needs:`-chained); sections renamed `## publish: the cut` / `## release: the mirror`; the trigger bullet says `needs: [publish]`; the re-run paragraph describes a dispatched re-run of the lane; the closing paragraph states the shape the gate reads; the frontmatter description drops the `release.yml` name.
- Verified after: `npm run template` PASS, `npm run check` 0 (43 gates), `npm run lint:docs` 8/8, `npm test` 803 / 803, `task keys ok (65 rows, max T321)`.

### T322-CORE-VT5VK 2026-12-21 - DEPLOY.md's two-lane paragraph

- `DEPLOY.md:315` still said "`release.yml` mirrors what it shipped and can be re-run on its own" - the same file claim T318 fixed in `docs/release-lanes.md`. Now: one `publish.yml`, `publish` -> `release` -> `verify` with `needs:`, and a dispatched re-run re-attaches assets and rewrites notes without minting a version.
- `### Edge functions: documented, not shipped` -> `### Edge functions: if your project needs one` (same maintainer direction as T321: a heading that announces a gap reads as an apology; the routing facts under it are unchanged).
- **Receipts:** `npm run check` 0 (43 gates), `npm run lint:docs` 8/8, `task keys ok (66 rows, max T322)`.

### T323-CORE-YX5H4 2026-12-21 - a flag a verb does not take is refused, not ignored

- **The bug (#404)**: `create` refused an unknown flag; `check`, `doctor`, `sync`, `update`, `build` and `publish declare` swallowed it and exited 0. `check --strict` ran 36 gates, `sync --dry-run` rewrote the surfaces, `update --write` drifted the tree - and each said success. For an agent driving the tool, exit 0 is the signal to move on.
- **The shape**: one guard before the dispatch, one `VERB_FLAGS` table (what each verb parses, forwards, or hands a gate), `coreforge <verb>: FAIL (unknown flag: --strict)`, a near-miss line (`flatFlag`), the flags the verb does take, exit 2 - the code an unknown verb and a path that is not a tree already use. `create`'s block is gone: its `CREATE_FLAGS` table is now the guard's own entry, so the refusal and the parser cannot disagree. `--root`/`--dir` are shared; `--` ends the flags.
- **Found while proving it**: `unwrap-prose` read a forwarded `--` as an unknown flag (`unwrap-prose: unknown flag --, --nope`), so `coreforge prose -- --check` was refused. It now treats everything after `--` as a path.
- **Legs**: `tests/cli.test.cjs` - every dispatched verb refuses `--nope` with exit 2, the flag named, the flag list printed, no stack; every dispatched verb must also have a known-flag leg (a new verb cannot skip the test); `--` passes through. Proved by removing the guard: the test fails on `check`.
- **Docs**: `docs/shell-cli.md` states the law beside the `--root` paragraph. Editing a dogfood page makes `templates/site/` stale in the same commit - CI's `template:check` caught it (the local run had happened before the edit), so `npm run template` is part of this change.
- **Receipts**: `npm test` 807 / 0 fail; `npm run check` 0 (46 gates, 1 skipped); `npm run lint:docs` 8/8; `npm run lint:pins` PASS.

### T324-CORE-HK67J 2026-12-21 - `check` runs the two gates that lived beside the table

- **The bug (#403)**: the CLI's gate table globbed `lib/gates/` only, so `lib/check-action-pins.cjs` and `lib/check-prestruct-pins.cjs` never ran through `coreforge check`. A tree with a floating `uses:` ref, or a prestruct pin below the floor, passed the verb and failed the battery - and the docs say the verb is the one CI calls.
- **The shape**: both are tier-3 rows (the receipts' tier), `check --all` runs 48 gates, 1 skipped. No derived table: tiers and `when` are real decisions a directory walk cannot infer, so the rot guard is a test instead.
- **Found while wiring it**: `check-prestruct-pins.cjs` read `argv[2]` as a path, so the `--root <tree>` that `check` passes became a directory named `--root` - the walk found nothing and the gate passed with `0 declaration(s)` on a tree it never opened. It now takes `--root <dir>` (refusing a missing value and a path that is not there) and keeps the positional its own battery uses. `npm run lint:prestruct-pins` still reports the dogfood's 2 declarations; the verb now agrees.
- **Legs**: `tests/cli.test.cjs` - every `check-*.cjs`/`.mjs` on disk must be named in the table (proved by deleting the two rows: the leg names both); `tests/check-prestruct-pins.test.cjs` - `--root <fixture>` still fails a below-floor declaration, `--root` bare and `--root /nope` are refusals.
- **Docs**: `web/src/shared/how.md` (and its generated `docs/how.md`) and `docs/shell-cli.md` now say the tier-3 receipts wait behind `--all`, which is the set the battery runs. `npm run sync` + `npm run template` in this commit.
- **Receipts**: `npm test` 810 / 0 fail; `npm run check` exit 0 (44 PASS lines, 1 SKIP); `npm run lint:docs` 8/8.

### T325-CORE-WZYCZ 2026-12-21 - a tree-local publish connector is refused by name

- **The bug (#405)**: the PRD and `lib/publish/index.cjs` promised `publish/<id>.cjs` in the tree as a connector seam; nothing loaded one (`grep -rn "'publish/" lib bin` found no reader), and `docs/connectors.md` had already stopped mentioning it. A promise nothing implements is the same class as a gate that grades the wrong tree.
- **The decision**: retire the seam rather than land it. `check-release-lane` runs in every adopter's checkout, so a gate that `require`s adopter code crosses a trust boundary a file read does not - the issue's own option 3 says this. Landed as a refusal that names the file, not as a feature.
- **The shape**: `coverage(registries, root)` - with a tree-local `<root>/publish/<id>.cjs` present the refusal says `publish/<id>.cjs is not loaded - a tree-local connector is not a seam; add one to the shell (lib/publish/<id>.cjs), or move the publish job out of this tree`; without one it names `lib/publish/<id>.cjs`. `check-release-lane.cjs:309` passes `ROOT`. `render.cjs`'s render-time refusal gained the same "add one to the shell ... or move the publish job out of this tree" clause (the `publish-lane-invariants` regex is unanchored, so it still pins the old prefix).
- **Docs**: PRD line 39 rewritten (a shell change, and why); `docs/connectors.md` gained one sentence at the render-refusal paragraph. `npm run sync` + `npm run template` in this commit.
- **Legs**: `tests/publish-registry.test.cjs` - a fixture tree with `publish/maven.cjs` gets the named refusal, a path with no such tree gets the shell-path refusal (proved by disabling the branch).
- **Receipts**: `npm test` 811 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T326-CORE-SJG5P 2026-12-21 - a staging promotion PR no longer runs the battery twice

- **The bug (#383)**: #339 added `pull_request:` so PRs got a battery receipt, but the family flow is staging -> main, so the PR head IS staging - already covered by `push.branches: [main, staging]`. One commit produced four runs (two events x battery + docs), and the check list showed every job twice. `concurrency` cannot help: different events, not a retry.
- **The shape**: the job-level guard from the issue, on every job that runs on a pull request - `github.event_name == 'push' || !(head.repo.full_name == github.repository && head.ref == 'staging')`. The repo half keeps a fork's `staging` branch running. The push run for the same SHA is the receipt branch protection sees.
- **Files**: `.github/workflows/test.yml` (battery), `.github/workflows/docs-deploy.yml` (sync-check + docs), `templates/adopter/.github/workflows/test.yml` (stamped battery), `templates/site/.github/workflows/docs-deploy.yml` (HANDKEPT - `lib/template.mjs` does not copy it, so it needed the same edit by hand and `npm run template` will not carry a dogfood edit into it).
- **Leg**: `tests/adopter-ci.test.cjs` - every job in the four lanes must carry the guard, must keep `pull_request:` (#339), and must keep the repo half. Proved by deleting the guard from the adopter lane: the leg names it.
- **Receipts**: `npm test` 812 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0; `npm run lint:pins` PASS (26 refs, 8 workflows).

### T328-CORE-F9Y3Y 2026-12-19 - an entry is a file, so two PRs stop fighting over CHANGELOG.md

- **The bug (#373)**: `[Unreleased]` is one append point. Two branches that both add an entry edit the same lines, and the second PR comes back `CONFLICTING` the moment the first merges. The previous session hit it three times in four PRs. `.gitattributes merge=union` does not fix it - the merge a PR runs happens server-side and ignores merge drivers (pipestruct probed it: two branches, one line each, still CONFLICTING).
- **The shape**: transcribed from pipestruct #60 rather than invented. `changelog.d/<name>.md` is one entry - a `### <type>` heading and at least one bullet - and `coreforge release cut <version>` renders the open fragments into the section it dates, in canonical type order, then consumes them so a cut cannot fold one entry twice. The cut is idempotent, carries prose already sitting in `[Unreleased]` (so a tree that predates the fragments cuts cleanly), and never touches the version surfaces - the protocol keeps those in one commit by hand.
- **The opt-in**: the law wakes on the `changelog.d/` directory, not on the tree's age. A stamped site ships it (`.gitkeep`, which is not a `.md`, so a cut cannot disarm the law by emptying the directory); an adopter that has not opted in keeps exactly the rule it had, PASS line included, so nobody is red on upgrade. `check-changelog` refuses a `###` written into `[Unreleased]` and every malformed fragment, naming the file.
- **Files**: `lib/changelog-fragments.cjs` (the single reader of the format, for the gate and the cut), `lib/gates/check-changelog.cjs`, `bin/coreforge.mjs` (`release cut`, `--date` in `VERB_FLAGS`), `lib/ownership.mjs` (`changelog.d/` is the site's words), `templates/adopter/CHANGELOG.md` + `templates/adopter/changelog.d/.gitkeep`, `changelog.d/.gitkeep` + this entry, `AGENTS.md`, `DEPLOY.md`, `docs/shell-cli.md`.
- **Legs**: `tests/changelog-fragments.test.cjs` - 13 legs: the gate reads fragments and counts them; six malformed fragments each refused with the file named; a `###` in `[Unreleased]` refused only when the directory exists; `.gitkeep` is not a fragment; render order; a fold consumes; a refused fold keeps its evidence; a cut dates + folds + consumes + is green after the bump; a second cut writes nothing; a cut carries legacy prose; three refusals (version, date, nothing to release); the verb's own output and exit codes. `tests/cli.test.cjs` gained the `release` known-flag leg the guard test demands.
- **Receipts**: `npm test` 834 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0; `npm run template` in this commit (`templates/site/docs/shell-cli.md`).

### T329-CORE-QM4RA 2026-12-19 - a web dependency bump owes the template refresh

- **The bug (#385)**: the dependabot `npm-minor-patch` PR bumped `react-router-dom` + `vite` in `web/package.json`, which `lib/template.mjs` copies verbatim into `templates/site/`, so the battery failed on `template:check` and on the determinism leg - two red tests about a diff the bump did not touch.
- **The fix**: rebased the branch, ran `npm run template` (one file, `templates/site/web/package.json`), committed it on the dependabot branch, and merged once green. The line above is in `AGENTS.md` now so the next agent does it without re-deriving why.
- **The open question**: automation. A workflow that fixes this itself needs a write token, and a dependabot-triggered run gets a read-only `GITHUB_TOKEN` - so the only in-repo shapes are `pull_request_target` (runs PR head code with a write token) or `workflow_run` after the battery. Both are a trust decision, so they are written up in #428 rather than added here.
- **Receipts**: #385 `battery` pass (1m44s) after the refresh; promoted in #426.

### T330-CORE-8ACEK 2026-12-19 - a malformed package.json is a refusal, not a Node stack

- **The bug**: a merge conflict left in `package.json` (what a conflicted rebase looks like when the markers get committed) made four readers die with `SyntaxError: Expected double-quoted property name in JSON at position 37` and a `node:internal/modules/cjs/loader` frame. Probed on a fixture with conflict markers: `check-changelog`, `check-discussion`, `check-stamp-receipt` (with a `MANIFEST.md` present) and `release-notes` all printed a stack; `release cut` printed the raw `SyntaxError` message. House rule 3 says a refusal names the cause, and the position `JSON.parse` reports is a byte offset nothing converts to a line.
- **The shape**: `lib/read-json.cjs` - one reader, `parseJson`/`readJson`/`readJsonOrExit`. It converts the position to a line and throws a `coreforge_json` refusal (`<file>:<line>: not valid JSON - <reason>`); the gate variant prints it in the gate's voice on stderr and exits 1, and rethrows anything that is not this refusal so a broken install is not a verdict on the tree.
- **Wired**: `check-changelog` (root + nested package.json), `check-discussion`, `check-stamp-receipt` (package.json + `.coreforge/stamp.json`), `lib/release-notes.cjs`, `lib/changelog-fragments.cjs`'s cut. The gates that already guarded (`check-lock`, `check-release-lane`, `check-shipped`, `check-presets`, `check-prestruct-pins`, `version-census`, `check-test-reach`) were left alone - they report the unreadable file already.
- **Measured, not changed**: `coreforge check . --all` runs 48 gates in 2.07s and `npm run check` in 3.5s on this tree, so there is no performance leg to fix here.
- **Legs**: `tests/read-json.test.cjs` - the position-to-line conversion, a no-position refusal, a missing file, a good file, three gates refusing by name with no `node:internal` in the output, the stamp file, and `release-notes` + `release cut`.
- **Receipts**: `npm test` 840 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T331-CORE-6Y06W 2026-12-19 - `release cut` keeps what it was given

- **The bugs**, all found by probing the verb against shapes a real tree has rather than the one fixture it was written against:
  1. **CRLF** - a `\r\n` changelog was refused with `no "## [Unreleased]" section`, because `split('\n')` left a `\r` on every line and the heading regex is end-anchored. A Windows-authored file could not be cut at all.
  2. **The footer was folded into the release** - `[Unreleased]` was bounded by the next `## [` heading or EOF, so on a first cut (where `[Unreleased]` is the last section) the compare-link block was carried into the notes as "legacy prose" and `release-notes` would have shipped it in the GH release body.
  3. **`vnull`** - with no previous release, the new section's link read `.../compare/vnull...v1.1.0`, a 404. A first cut now points at `/releases/tag/vX.Y.Z`. (pipestruct #60 has the same latent bug; this transcription does not carry it.)
  4. **Silent loss** - `names()` filtered `endsWith('.md')`, so an entry written as `Fix.MD` or `fix.markdown` was invisible to the gate and the cut: the note never shipped and nothing said so. Now any non-dotfile entry that is not `<name>.md` is refused by name; dotfiles (`.gitkeep`, `.DS_Store`) stay quiet, and a directory named `sub.md` is named instead of reaching `readFileSync` as `EISDIR`.
  5. **`--root` was accepted and ignored** - the flag guard allows `--root`/`--dir` on every verb, and `release cut` read the value as a positional, so it worked only when a version came first and a bare `--root` silently ate the next token as the tree. Both flags now select the tree, and a bare one is refused.
- **Legs**: `tests/changelog-fragments.test.cjs` grew from 13 to 21 - CRLF preserved (and no stray LF left behind), the footer outside the section, tag link on a first cut, compare link when a release is behind it, wrong extension refused with its evidence kept, a directory named like a fragment, dotfiles ignored, `--root` selecting the tree, and a bare `--root` refused.
- **A sixth, found while writing the fifth's test**: a tree with `changelog.d/` and no `CHANGELOG.md` was a SKIP, so an entry could sit there shipping never with the battery green. It is now `CHANGELOG: FAIL (changelog.d/ has N fragment(s) but there is no CHANGELOG.md to fold them into)`; a tree with neither still skips.
- **Receipts**: `npm test` 848 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T332-CORE-R0QD8 2026-12-19 - a fresh stamp's changelog is graded, not skipped

- **The gap**, found by stamping a site and running its own battery: `create` writes `release: { publishers: [] }` (a publisher is chosen later), and `check-changelog` caught `declaredRelease`'s "no publishers" refusal and exited SKIP. Every new site therefore shipped a `CHANGELOG.md` that nothing graded, and the SKIP message pointed at `check-release-lane` - a gate `check` only runs when `publish.yml` exists, which a publisher-less tree never has.
- **The shape**: the empty-set refusal in `lib/publish/render.cjs` now carries `code: 'coreforge_release_empty'`, so the two readers can differ: the lane renderer still refuses (a lane needs a registry), and the changelog gate grades the root package with `declared = null`. Every other unreadable declaration still skips in the gate's voice, because that is the lane gate's verdict to name.
- **Measured**: `create` + `check . --all` on a fresh site was 42 gates / 7 skipped and exit 0 both before and after; what changed is that `CHANGELOG` moved from SKIP to PASS and can now FAIL on a broken starter file.
- **Legs**: two in `tests/changelog-fragments.test.cjs` - a `publishers: []` tree PASSes, a `publishers: ['nope']` tree still SKIPs with the lane gate named.
- **Receipts**: `npm test` 850 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T333-CORE-RR3S7 2026-12-19 - three writers that changed what they were given

- **`unwrap-prose` on a CRLF file** returned mixed line endings: it split on `'\n'`, so joined paragraphs lost their `\r` while blank lines kept theirs, and `--check` failed forever because the rewrite never produced the file it had just written. It now detects the EOL, splits on `/\r?\n/` and rejoins with what it found; an array input keeps `'\n'` (the documented caller contract).
- **`yamlStr` and `#`**: YAML starts a comment wherever whitespace precedes a hash, so a page description `Ship #1 faster` projected as `description: Ship #1 faster` and read back as `Ship`. Measured with js-yaml before the fix: `Ship`, `Issue`, `The` (all truncated), while `hash#tight` survived. The writer now quotes any value containing `#`, and also quotes the YAML 1.1 scalars (`No`, `off`, `null` ...) that Jekyll's Psych retypes - a page titled `No` rendered `false`.
- **Titled prose links were never rewritten**: `mapProseLinks`'s pattern was `\]\(([^)\s]*)\)`, which stops at the space before a title, so `[Why](/why/ "The why")` was left alone. On a project-path site that renders a dead link, and the strict check passes it because freestruct strips the basePath from hrefs before resolving them. The pattern now captures the optional title and hands it to the rewrite, so `relativeLinks` and `siblingLinks` rebuild the link with the author's title intact.
- **Legs**: one in `tests/check-prose.test.cjs` (CRLF in, CRLF out, `--check` converges), two in `tests/shared-content.test.cjs` (the YAML writer round-trips eight hostile scalars; titled links rewrite with the title kept), one in `tests/docs-packages.test.cjs` (`Ship #1 faster` survives `sync` and the frontmatter gate).
- **Receipts**: `npm test` 855 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T334-CORE-XT2GH 2026-12-19 - the resolver link the gate would not read

- **The regression was mine, one commit old**: #435 taught `relativeLinks` to rewrite a titled link, which writes `]({{ '/x/' | relative_url }} "Title")`. `check-docs-links` matched `/^\{\{...\}\}(#frag)?$/`, so the title failed the anchor, the destination fell to the plain-URL branch, and the gate reported `BROKEN (relative ...) -> {{ '/what/' | relative_url }} "What it is"` on a page the writer had just corrected. Reproduced on a fresh stamp with a titled shared page, then again after the fix.
- **The same pattern refused a query**: `[q](/what/?a=1)` projects to `{{ '/what/' | relative_url }}?a=1`, and only a `#` was allowed after the `}}`. That gap predates #435 - the writer has always put the query outside the resolver.
- **The shape**: the pattern now reads `([?#][^\s)]*)?(\s+(?:"[^"]*"|'[^']*'))?` - the path is what gets mapped, the fragment/query and the title ride along. A bad permalink behind a title or a query still fails, which the new leg proves in both directions.
- **Measured end to end**: a fresh stamp with `[the what](/what/ "What it is")`, `[the how](/how/#part "How")` and `[q](/what/?a=1 "Q")` in `web/src/shared/why.md` now projects and passes `DOCS LINKS: PASS (10 files)`.
- **Leg**: `tests/docs-links.test.cjs` - titled, fragment and query links through the resolver pass, and a titled link to a missing permalink still fails by name.
- **Receipts**: `npm test` 857 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T335-CORE-7XERR 2026-12-19 - a route path no request reaches

- **The report was at the wrong end**: with `{ path: 'kit' }` in `site.config.js`, `ROUTE TABLE` said `missing from routes.jsx: kit` - accurate about the comparison and wrong about the fix, since the router only ever serves `/kit` and adding `kit` to `routes.jsx` changes nothing. Same for `/kit/`. The gate validates the shape of both tables first (root-absolute, no `//`) and names the file to edit.
- **A duplicate was invisible**: two routes with the same path are one page and two sitemap entries, and the set comparison saw nothing wrong. It is refused by name now.
- **Measured**: `{ path: 'kit' }` -> `site.config.js: route path "kit" must be root-absolute (a page lives at /kit, so "kit" is a path no request reaches)`; `/kit` twice -> `site.config.js: /kit is listed twice (one page, two sitemap entries)`; a stamped tree still `ROUTE TABLE: PASS (7 route(s) agree)`.
- **Legs**: `tests/check-routes.test.cjs` (new file) - a stamp agrees with itself, a non-absolute path fails at cause and does not mention the registry, a duplicate is named.
- **Receipts**: `npm test` 860 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T336-CORE-5770B 2026-12-19 - the web manifest name npm refuses

- **Found by stamping a display name with an apostrophe**: `coreforge create --name "Bob's Site"` wrote `web/package.json` as `"name": "Bob's Site-site"` while the root manifest was `bob-s-site`. npm forbids capitals and spaces in a package name (and `npm pack` in `web/` produced a tarball name with a space in it), so two shipped manifests disagreed about the site's package identity.
- **The cause was the blind name pass**: `lib/template.mjs` tokenizes the dogfood's own strings, and the dogfood's web manifest is literally `coreforge-site`, so it shipped as `__NAME__-site`. The root manifest already rode `__PACKAGE_NAME__` (the slug); the web one did not.
- **The fix**: a per-file rule in `lib/template.mjs` rewrites the web manifest's name to `__PACKAGE_NAME__-site` after the token pass, and `npm run template` regenerated `templates/site/web/package.json`. A one-word name keeps the convention (`acme` / `acme-site`); the display name in `site.config.js` is untouched.
- **Not retroactive**: `web/package.json` is site-owned, so `update` never rewrites it - a tree stamped before this fix keeps the old name until the site edits it. Said so in the fragment rather than pretending otherwise.
- **Measured**: `--name "Bob's Site"` now stamps `bob-s-site` + `bob-s-site-site`, both matching npm's name rule; `--name acme` stamps `acme` + `acme-site`.
- **Leg**: `tests/create-package-name.test.cjs` (new file) - the hostile name, the one-word name, and the identity assertion. Proved red without the template rule (it read `Bob's Site-site`).
- **Receipts**: `npm test` 862 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T337-CORE-B8Q05 2026-12-19 - the gate that counts the docs half's H1

- **Picked up coreforge#437** (filed by an earlier session, unclaimed): a docs page can ship zero or two H1s because nothing counts headings on the docs half. poststruct grades "one h1" on the WEB half's `dist/`; the docs half had no equivalent, which is how appstruct's eighteen packages served two H1s apiece through twelve passing `docs-packages` tests and a release.
- **The gate reads the PROJECTED page, not the source.** A package page with no H1 is a fragment the projection completes from `title:` - legitimate - so grading `docs/` (where projections land) is the only shape that is honest both ways. Zero and two both fail by `file:line`.
- **Three counting traps, all real in this tree**: the shell's own pages carry `# comment` lines inside bash fences (fence tracking, opening char + length, so ```` ``` ```` inside ` ``` ` does not close it); a setext underline is an H1 too; and frontmatter's `#` is a YAML comment, not a heading. Raw `<h1>` counts as well - a page that hand-writes one and also opens with `#` ships two.
- **Jekyll's `_`-prefixed directories are not pages** (`_includes` fragments have no H1 by design), on top of the shared `SKIP_DIRS`.
- **Registered**: tier 2 in `coreforge check` (`docs` predicate, so a tree with `docs.enabled: false` is not asked), in `lint:docs`, and `node --check` in the shell's own `check` chain. MANIFEST row added.
- **Measured**: dogfood `HEADINGS: PASS (42 page(s), one H1 each)`; a fresh stamp PASSes 10 pages; an injected second H1 fails `docs/how.md:8: 2 H1s (line 8, 12) - one H1 per page` inside `coreforge check`.
- **Leg**: `tests/check-docs-headings.test.cjs` (new, 11 legs) - pass, zero, two, hash-in-fence, fenced page with a real H1, setext+ATX, frontmatter hash, CRLF, `_includes`, no-docs SKIP, and the dogfood.
- **Receipts**: `npm test` 873 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T338-CORE-0EBZ7 2026-12-19 - the asset a browser refuses to load

- **Implemented coreforge#444** (filed this session after probing the output-only audits): `check-head` now refuses a baked page that fetches an asset over `http://`. A browser blocks active mixed content and upgrades/blocks passive content, so the build is green and the feature is dead in production - the one failure mode an output audit exists to catch.
- **Scope is fetching attributes, not "any http"**: `src`, `srcset`, `poster`, `data`, plus `href` only on a `<link>` whose `rel` fetches (`stylesheet`, `icon`, `preload`, `prefetch`, `modulepreload`, `manifest`, the apple-touch set, `mask-icon`, `prerender`, `preconnect`, `dns-prefetch`), on `<image>` and on `<use>`. Outbound `<a href="http://...">`, `<link rel=canonical>`, XML namespace URIs, `data:` URIs and tags inside a comment are not fetches and stay clean - all four proven in the legs.
- **Comment ranges are computed once per page** and a tag inside one is skipped, so a commented-out analytics tag (the shape the head gate already exists for) does not red the tree.
- **Measured**: a fixture with an http script, stylesheet, srcset candidate and iframe fails four times by `file:line`; the same fixture with an https script, relative stylesheet, canonical http, `<a>` http, `data:` image and a commented http script PASSes. The dogfood's real build still passes ("the live build passes when one is present").
- **Compatibility**: this is a new failure on an existing tier-1 gate. The dogfood is clean, and an adopter whose page fetches over http is shipping a broken page, so the red is the point - said so in the fragment.
- **Legs**: three new in `tests/head.test.cjs` (fetch attribute, stylesheet + srcset, and the not-a-fetch set).
- **Receipts**: `npm test` 876 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T339-CORE-W7CK5 2026-12-19 - the half that has no template engine

- **coreforge#445, option A** (maintainer's call this session: refuse now, extend later). `check-shared-pages` refuses a Liquid token in `web/src/shared/*.md`, because one body is projected into two renderers and only one of them evaluates it: the landing prints `{{ site.title }}` and Jekyll evaluates it, so the halves disagree silently in both directions.
- **Fences are refused too, and that is the point.** Jekyll runs Liquid on the raw file before markdown, so a token inside a ````fence```` is evaluated - the obvious fix is the one that does not work. The message names the two real ways out: move the page to `docs/` (one home, one renderer), or write the braces as `&#123;&#123;`.
- **Predicate**: `has('web/src/shared') && docs` - a tree with docs disabled has one renderer, so nothing can drift there. Tier 2, and 32 gates now run on a fresh stamp (was 31).
- **Not gated**: package docs (`pkgs/*/docs/*.md`). That source belongs to the package and may legitimately use Liquid on its own site, and `{% raw %}` there works in both places, so the author has the escape and the shell does not own the decision.
- **Recorded for later**: `render_with_liquid: false` on projected pages plus baking final hrefs in `sync` would make both halves literal with no restriction, but it retires the `relative_url` idiom for projected pages while hand-written docs keep it - a PRD, not a drive-by (noted on #445).
- **Legs**: `tests/shared-pages.test.cjs` (new, 8) - clean, prose token, tag token, fence token, the message's two exits, no shared dir, empty dir, the dogfood. `AGENTS.md` rule 11 now names the gate.
- **Receipts**: `npm test` 884 / 0 fail; `npm run check` exit 0; `npm run lint:docs` exit 0.

### T340-CORE-4H9RM 2026-12-19 - the identity the URLs are built from

- **Found by fuzzing `create`'s answers**, not by reading the code: `--url http://a.test` stamped a 16-file tree with `url: 'http://a.test'`, and `coreforge check` on it ran 32 gates and passed. Every absolute URL (canonical, `og:url`, the sitemap, the docs lane's `site.url`) is baked from `url`, so the site advertises http from an https origin. coreforge#444's sibling: that leg grades FETCHED assets, this one grades the identity those URLs are built from.
- **Rule**: `url`, `docs.host` and `docs.url` must be https unless loopback - `localhost`, `127.0.0.1`, `[::1]`, `*.local`, `*.localhost` (a docs dev server is `docs.localhost`, RFC 6761) - because a local Jekyll run is http. Reported **once per cause**: the docs trio is derived from `url`, so a single http answer is one error, not three.
- **Where**: `lib/identity.mjs` (`secure`/`httpsErrors`), called by both `validateMount` (the `create` path, which validates before writing - `create --url http://...` now stamps 0 files) and `validateIdentity` (the `sync`/`build` path, so a hand-edited config is refused too). The base contract stays the site-identity package's; this is the shell's addition.
- **Verified**: `create` http -> refused, 0 files; `create` `http://localhost:4000` -> stamps (16 files); `create` https -> stamps. Test leg in `tests/identity-contract.test.cjs` (1 new, 6 in the file).
- **Also this round**: `check-shared-pages` on a fresh stamp runs (32 gates, was 31), and a full stamp build (`npm install --prefix web`, `npm run build --prefix web`) renders 7/7 pages, then `check` (36 gates) and `doctor` both pass with 3 legitimate SKIPs (shell-only gates, unreleased version). No dead gates on the adopter path.
- **Process lesson (paid for)**: I squash-merged promote PR #452, which left main and staging with identical trees and no ancestry, so `staging-ff-sync` failed loudly on main. A promote PR merges with `--merge`. Written into AGENTS.md's version protocol; #453 promotes with `--merge` and heals the ancestry.
- **Receipts**: `npm test` 885 / 0 fail; `npm run check` exit 0.
### T341-CORE-8D7G1 2026-12-19 - the release notes were going to ship without the work

- **Found while auditing the pre-tag ritual**, not by reading a gate: `CHANGELOG.md` already carried `## [1.10.4] - 2026-12-22` while 12 `changelog.d/` fragments were open. `coreforge release cut 1.10.4` answered *"already has a section - nothing written"* and folded nothing, so the release body - built by `lib/release-notes.cjs` from that section - would have omitted every entry this release exists to carry. The battery stayed green throughout.
- **Fix 1, `lib/changelog-fragments.cjs`**: an existing section is re-dated to the cut and the open fragments are folded into it (fragments first, then the prose already there, canonical type order). With nothing open the run stays the no-op idempotence requires, so a second `cut` at the same version still writes nothing. Status `folded` is new; the CLI already prints it.
- **Fix 2, `lib/release-notes.cjs`**: refuses while `changelog.d/` holds a fragment (empty stdout + exit 1, the same contract as its other refusals) and names `coreforge release cut <version>` as the fix. It already refused prose left under `[Unreleased]` (the v1.8.4 incident); the fragment mode moved the same trap one directory over and nothing followed it there.
- **Test that had to learn the rule**: `tests/release-verify.test.cjs` ran `release-notes` against the dogfood and asserted success - true only while the dogfood has nothing open. It now asserts the refusal (and no partial body) when fragments are open, and the `--root` leg follows the same predicate.
- **Verified on a copy of the tree**: `release cut 1.10.4` -> "dated 2026-12-22, folded 12 fragments", `changelog.d/` empty, `CHANGELOG: PASS ... 0 fragments open`, the hand-written prose kept.
- **Clock note**: the container clock reads 2026-12-22 (the session metadata said 12-19), which is where the section's date came from; `release cut` takes `--date YYYY-MM-DD` when the tag day and the clock disagree.
- **Receipts**: `npm test` 887 / 0 fail; `npm run check` exit 0; `tests/changelog-fragments.test.cjs` 25 legs (2 new).

### T342-CORE-QFX7F 2026-12-19 - the re-stamp contradicted the tree it was stamping

- **Found by running `create` twice**, once per profile: a docs-only stamp re-run with no flags (the documented idempotent path) added `web/src/pages/*.jsx` and `routes.jsx` while `site.config.js` still said `docsOnly: true`. `create` never clobbers the config, so the identity stayed docs-only while the tree grew the half that config says it does not have - and `check` skips every web gate on `docsOnly`, so the stray landing half was ungraded.
- **Fix** (`bin/coreforge.mjs`): `stampedSite(root)` reads the existing config's `profile` (falling back to `docsOnly`), the answers adopt it before `siteFromAnswers`, and a caller who passes a different `--profile` is refused by name before a file is written. A landing re-stamp (the existing test) behaves exactly as before.
- **Probe matrix this round** (all green, no fix owed): docs-only profile end-to-end (`create` -> 17 gates -> `build` "docs-only shell - no web build" -> `sync --check` -> `update --check` -> `doctor` 0); content profile; static profile (`create` -> `npm install --prefix web` -> `build` -> 36 gates incl. `STATIC-PROFILE: PASS (8 page(s) with no client entry, no bundle)` -> `doctor` 0); `docs.enabled: false` (21 gates, docs legs retired by one flag, `DOCS URL: PASS (docs disabled)`); identity drift (`sync --check` 4 drifted, `doctor` FAIL naming the fix - `check` alone does not probe it, and the stamped lane runs `sync --check` before `check`, so CI still catches it); `update` 1.10.3 -> 1.10.4 with a local edit to an upstream-changed file (conflict named, local file kept, upstream copy staged in `.coreforge/updates/` with a `.gitignore`); `check --all` on the dogfood (50 gates, 1 inactive: the version census, which needs `pyproject.toml`/`Cargo.toml`).
- **Escaping probes** (no bug): `O'Brien & Sons`, `A${process.exit(9)}B`, `Back\slash`, and `a\'b` all round-trip through `site.config.js` as literals - the value lands inside a single-quoted JS string and the quote/backslash pair is escaped correctly.
- **Receipts**: `npm test` 888 / 0 fail (1 new leg); `npm run check` exit 0.
### T343-CORE-9R5H2 2026-12-19 - docs at a subdomain root could not be stamped

- **Found probing `--docsUrl` shapes**: `create --docsUrl https://docs.b.test` (no path) refused with `docs.url must be docs.host + docs.baseurl ("https://docs.b.test/base-two"), got "https://docs.b.test"`. The comment on the derivation says a docsUrl names the whole mount, but an empty path fell back to `/{slug}` while `docs.url` kept the answer as written - the identity refused the pair it had just built, and the refusal told the caller to invent a path.
- **Fix** (`lib/scaffold.mjs`): `docsUrlAnswer ? urlPath : '/{slug}'` - an explicit docsUrl owns the baseurl, empty included. `--docsUrl https://docs.b.test/guide` still yields `baseurl: /guide`; the stamp with an empty baseurl passes `check` (32 gates) and writes `baseurl: ""` into the Jekyll config.
- **Corroboration**: `tests/identity-links.test.cjs` already had to pass `--docsBaseurl ''` beside a path-less `--docsUrl` - the workaround this fix retires.
- **Receipts**: `node --test tests/cli.test.cjs` 28 / 0 fail (1 new leg).

### T344-CORE-592V0 2026-12-19 - `check` alone could be green on a stale tree

- **Found reading the verb list, not a red run**: `doctor` probes derived freshness, `build` probes it before rendering, and the stamped lane runs `coreforge sync --check` beside `coreforge check` - but `check` itself, the verb the help calls "the verb CI calls", read `site.config.js` for its identity and never compared the surfaces `sync` renders from it. A hand-rolled lane that copied only that verb (the common case for a tree with its own CI) would grade a config edited without a `sync` against the OLD identity and pass: the web bundle imports `web/src/site.config.js`, so the baked site would carry the previous name/nav/URL.
- **Fix** (`lib/gates/check-sync.mjs`, tier 1, first leg): spawns `sync --check` and prints `SYNC: PASS (the derived surfaces match site.config.js)` or `SYNC: FAIL (N drifted file(s) - run `coreforge sync`)` with each drifted file named. The probe is the writer's own comparison, not a restatement, so the two cannot drift apart. The shell's `check` chain runs the gate where it ran `node lib/sync.mjs --check`; `docs/shell-cli.md`, `AGENTS.md` rule 3, and `MANIFEST.md` carry the receipt.
- **Collateral, both expected**: `tests/docs-own-rig.test.cjs`'s `docsOff` helper flipped `docs.enabled` without a sync - it now syncs, which is the documented flow ("edit the config, run sync, commit both"); `templates/site/` was rebuilt for the docs page.
- **Receipts**: `npm test` 893 / 0 fail (3 new legs in `tests/check-sync.test.cjs`, 1 in `tests/cli.test.cjs`); `npm run check` exit 0 with `SYNC: PASS` as its first line; `node lib/gates/check-sync.mjs` on a drifted stamp names 4 files and exits 1.

### T345-CORE-MNYKF 2026-12-19 - `--repo dhaupin` stamped 98 files, then died in sync

- **Found probing answer edges**: `create --repo dhaupin` (no `/name`) printed `create: wrote 98 file(s)` and then `sync: site.config.js is invalid (1 error(s)): repo: must be an http(s) URL` - exit 1, tree left behind, its own `doctor` red. `create` validates `validateMount` (url/docs) plus `validateAnswers` before writing; the `repo` link rule lives in `validateSite` (the whole-identity contract), which create deliberately does not run on answers, so the one field with a shorthand (`owner/name`) was the one field nothing checked.
- **Fix** (`lib/identity.mjs` `validateAnswers`): a `repo` that is not an absolute http(s) URL is refused in the pre-write pass - `repo must be owner/name or an absolute http(s) URL, got "dhaupin"` - which is the promise the caller's own comment already made ("it holds the rule sync refuses a config for"). The CLI expands `owner/name` before validation, so a legal shorthand still lands as `https://github.com/owner/name`.
- **Probed alongside, all refused correctly before writing**: `--url https://x.test/` (trailing slash, "drop the trailing slash"), `--docsBaseurl guide` (no leading slash), `--docsHost https://docs.x.test/` (a path on an origin), `--docsUrl http://docs.x.test` (the https rule), `--docsUrl https://docs.x.test/guide/` (trailing slash normalized to `/guide`).
- **Receipts**: `node --test tests/cli.test.cjs tests/identity-links.test.cjs` 38 / 0 fail (1 new leg); the refusal leaves the target directory absent.

### T346-CORE-NPVVN 2026-12-19 - `release cut` wrote history out of order and ate the fragment

- **Found probing the release verbs on a fresh stamp**: `release cut 0.0.1` on a 0.1.0 tree printed `[0.0.1] dated 2026-12-19, folded 1 fragment` and exited 0. The result was a `## [0.0.1]` section above `## [0.1.0]`, an empty `changelog.d/`, and `check-changelog` red: `CHANGELOG.md:11: top release heading is [0.0.1], but package.json says 0.1.0`. A typo in one argument both wrote a changelog the tree refuses and destroyed the notes for the release that can ship.
- **Fix** (`lib/changelog-fragments.cjs` `cut`): when the requested version has no section yet, it is compared (semver, prerelease-aware) against the newest `## [x.y.z]` in the file; at or below it, the cut refuses by name - `0.0.2 is not newer than [0.1.0], the newest section - a cut dates the section for the tag you are about to push` - and folds nothing, so the fragments survive. Same-version cuts keep their idempotent fold.
- **Probed alongside, already correct**: `publish declare --publishes npm,bogus` names the known connectors and where to add one; `release-notes 9.9.9` names the missing `## [9.9.9]` section; `create` onto a file path refuses by name; `release cut` with no fragments refuses "nothing to release".
- **Receipts**: `node --test tests/changelog-fragments.test.cjs` 26 / 0 fail (1 new leg); the refusal on a real stamp leaves `changelog.d/` intact.

### T347-CORE-2T6PA 2026-12-19 - `build.postbuild`: an asset generated from the built tree

- **Issue #465**, filed from the Gistory adoption: `lib/build.mjs` ran `prebuild -> build:web -> check-head/check-shipped`, and a service worker has to be bundled **after** Vite (a `prebuild` write into `dist/` is overwritten by the `public/` copy that follows it). The only workaround was patching the adopter's `build` script around the orchestrator.
- **Fix**: `build.postbuild` runs after `npm run build:web` and before the audits, with the same named-FAIL contract as `prebuild` (`build: FAIL (<cmd>)`, the command's own status). The dogfood and the template declare `postbuild: []`, so nothing changes for a tree that does not use it.
- **Alongside**: the four hook keys are shape-checked before any leg runs - a string hook used to iterate its own characters (`n`, `o`, `d`…). The refusal names the key: `site.config.js build.postbuild must be an array of command strings`.
- **Receipts**: `node --test tests/build.test.cjs` 6 / 0 fail (3 new legs: order, failing status, shape refusal); `docs/shell-cli.md` build row names the hook.

### T348-CORE-R2Q6J 2026-12-19 - the edge half: `functions/` and `migrations/` as a boundary

- **Issue #466**, filed from the Gistory adoption, asks whether the shell should scaffold functions and migrations. The issue's own recommendation is no, and the rig agrees - so the work was to prove and document the boundary rather than build on it.
- **Measured first**: a fresh stamp with `functions/api/health.ts` and `migrations/0001_init.sql` already passed `check --all` (45 gates) and a real `build` (8 pages prerendered), because every gate and audit reads the identity, the docs half, or `web/dist` - never the repo root. The gap was that nothing said so and nothing would notice if a future gate started walking up.
- **Fix**: `functions/` and `migrations/` join `SITE_OWNED_PREFIXES` (product code the update must not claim), and `tests/app-boundary.test.cjs` locks both halves: the classifier, the gate battery on a stamped tree (`check --all`, no gate naming either file, both files byte-identical after), and the build audits on a light fixture (`HEAD`/`SHIPPED` pass, neither file read). DEPLOY.md gains "The schema half" and "What the shell does with `functions/` and `migrations/`"; AGENTS.md's "What the rig does not do" names them.
- **No scaffold change**: `create` stamps exactly what it stamped before, and no profile was added.
- **Receipts**: `node --test tests/app-boundary.test.cjs` 3 / 0 fail; `node --test tests/ownership.test.cjs` 5 / 0 fail.

### T349-CORE-NTA14 2026-12-19 - `web.mode: 'external'`: an app adopts coreforge without losing its shell

- **Issue #464**, filed from the Gistory adoption. The issue offered "an `app` profile or a `web.mode: 'external'` switch"; `lib/profiles.mjs` had already retired an `app` profile (a profile declares routes/types, and the halves are switches - it had no consumer and could not be stamped), so the switch is the shape that matches the doctrine. Nothing in the profile registry moved.
- **What the shell keeps**: the identity, `sync`, the docs lane, the publish/release lanes, the build lifecycle and the output audits. **What the app keeps**: `web/src`, `index.html`, `vite.config.*`, `ssr.config.js`, the paper token, the boot script, the manifest, `functions/`, `migrations/`, the service worker.
- **Fix, four seams**: `lib/ownership.mjs` gains `isExternalWeb` + `classify(rel, site)` (every `web/` path is the site's except the two generated views it imports) and `WEB_PROJECTIONS`; `lib/update.mjs` skips the app's `web/` files in the template walk, drops their receipt rows, and silences `needs:`; `lib/sync.mjs` skips the three web projections on both the write and `--check` paths; `bin/coreforge.mjs` folds `externalWeb` into the `web` predicate (tokens, a11y, icons, forms, media, overlays, feedback, tooltip, mount, theme parity) plus the theme-pack/contrast/theme-boot legs, and prints a named skip line. `lib/identity.mjs` refuses any `web.mode` outside `'shell' | 'external'` by name.
- **Not done, deliberately**: `create` still stamps the shell's web (`mode: 'shell'`); an external web is an adoption (`update --adopt`), and the fixture proves the switch on a stamped tree rather than a second scaffolder. The issue's "builds and prerenders" leg is the app's own `build:web` - `coreforge build` already runs it, now with `build.postbuild` after it (#465).
- **Receipts**: `node --test tests/web-external.test.cjs` 5 / 0 fail (classifier, update conflicts, sync projections + identity view, named skip and green check, refused `web.mode`); DEPLOY.md "An app whose web half is the product"; docs/shell-cli.md ownership paragraph; AGENTS.md "What the rig does not do".

### T350-CORE-4Y1G4 2026-12-19 - #428 decided: the dependabot template refresh stays manual

- **The question** was a trust boundary, not a code change: dependabot-triggered runs get a read-only `GITHUB_TOKEN` by design, so the refresh can only be automated by a job that executes branch code (or installs a branch lockfile) under a declared write token.
- **Decision: manual.** This rig publishes with OIDC and SHA-pins every action precisely so it holds no standing write credential; a `pull_request_target` job on branch code is the one shape it refuses. Verified before deciding: the drift is exactly one file (`templates/site/web/package.json` - the template ships no lockfile), the gate names `npm run template` per drifted file, and `.github/dependabot.yml` already groups minor+patch per directory with majors alone, so the cost is one command per cycle rather than one per package. The narrower "render `web/package.json` from `site.config.js`" option was rejected because the dependency set must live somewhere - the twin moves, it does not disappear.
- **Recorded** as a house rule in AGENTS.md ("A dependabot bump owes one command, and no workflow may run it for you") so the next agent does not re-open it, plus a `changelog.d/` fragment. No code changed: `template:check`, the determinism test and the per-file message were already the right shape.
- **Receipts**: AGENTS.md house rule; `changelog.d/dependabot-template-refresh.md`; `npm run lint:tasks`; issue #428 closed with this reasoning.

### T351-CORE-F5SSC 2026-12-19 - typography: ship the face, token the families, retune the display scale

- **Reported**: the homepage hero is a "chunky bold lander font" that "looks messy and primitive", and every family site has it. Screenshotting the built site on Linux showed why: `font-family: Inter, "SF Pro Text", system-ui, ...` named Inter first and **nothing ever loaded it**, so the hero at `font-weight: 800` rendered in DejaVu Sans - wide, blobby, and different on every OS. The design was a machine lottery, and the family shared it through the shell.
- **Fix, three parts**: (1) the face ships - `web/public/fonts/inter-var-latin.woff2` (Inter Variable latin subset, 48 KB, SIL OFL + `OFL.txt`) vendored from the official `@fontsource-variable/inter` package, declared once per lane (`@font-face` in `web/src/styles.css`, and in `docs/_layouts/default.html` through `relative_url` because the docs deploy on their own host), preloaded in both heads, and copied byte-identically into `docs/assets/fonts/`; (2) the names are tokens - `--font-sans`, `--font-display`, `--font-mono`, `--leading-display` declared in both shipped packs, every hardcoded stack in the layout, content.css and the docs layout replaced with `var(--font-*)`; (3) the display scale is retuned - hero 620 / `-0.03em` / `1.06` / `text-wrap: balance`, section + CTA 640 / `-0.02em`, thesis band 560 / `1.2` / balanced, docs `h1`/`h2` 640, brand wordmark 800 -> 700.
- **Gate**: `lib/theme-pack.mjs` `SCALE_REF` now matches `--font-*`, so `theme:check` refuses a pack that drops a face token the layout reads - the same mechanism that keeps the palette honest, applied to typography.
- **Verified visually**: rebuilt the landing and screenshotted before/after (hero now one line, Inter's real shapes, no slab weight); the thesis band reads as a pull-quote instead of a wall of bold.
- **Receipts**: `node --test tests/typography.test.cjs` 6 / 0 (pack tokens, gate refusal, no raw stacks, byte-identical lane copies + licence, both lanes declare + preload, display weights); `npm test` 912 / 0; `npm run check` exit 0; `theme:check` + `lint:docs` PASS; docs/theme.md token table, DEPLOY.md "Typography", AGENTS.md rule 1 now names `--font-*`.

### T352-CORE-Z57CJ 2026-12-19 - hardening round 1: two false greens and the docs type scale

- **Probed, not guessed**: ran the two output-only audits with a `--dist` that does not exist, ran `check --all` in an empty tree, and grepped the summary for gates that PASS with zero input.
- **False green 1** - `check-head`/`check-shipped` printed `SKIP` + exit 0 for a missing explicit `--dist`. That is the documented a-la-carte call for a tree whose generator is external, so a typo'd path audited nothing and CI stayed green. Now: an explicit `--dist` FAILs and names the absolute path; only the derived `web/dist` may skip (no build yet is normal). Both messages print the absolute path when the directory escapes the audited tree (`../../../tmp/x` named nothing).
- **False green 2** - `check-language`, `check-test-reach` and `check-prestruct-pins` printed `PASS (0 ...)` on zero input, which is exactly what a moved path produces. All three now `SKIP` with the reason (the a-la-carte story keeps its exit 0).
- **Docs type scale** - the docs layout's `h1`/`h2`/`h3`/`body`/`code`/`pre`/`table` and header chrome were literal px, so a pack retune moved the landing and left the docs behind. Tokenised to `--text-*`/`--leading-*`/`--space-*` (one deliberate step: `h2` 20px -> `--text-15` 22px, a real h1/h2/h3 ladder). Pagefind widget keeps rem sizes.
- **Receipts**: `tests/gate-dist.test.cjs` (6: explicit missing dist fails both gates, derived default skips without a `../` escape, empty dist fails), `tests/gate-vacuous.test.cjs` (2: SKIP on an empty tree, PASS on the dogfood), `tests/typography.test.cjs` +1 (no bare px font-size in the docs layout); `npm test` 921 / 0; `npm run check` exit 0; `npm run template` regenerated (80 files).

### T353-CORE-WV64N 2026-12-19 - hardening round 2: one flag reader, and it refuses

- Same session, same theme: the invocation makes a claim, so honor it or refuse.
- **Probed** `check-head --root` (no value), `check-head --root --dist`, and `check-head --root . --distt x`: all three exited 0 and audited the default tree - the first two because `argv[i + 1]` read `undefined`/`--dist` and `path.resolve` swallowed it, the third because nothing looked at unknown flags.
- **Fix**: `lib/gate-flags.cjs` (one shared `flag`/`rejectUnknown`, CJS + an `.mjs` re-export) replaces the 4-line helper duplicated in 16 gates and `lib/update.mjs`; a missing value or a value that is the next flag exits 2 naming the flag, and the four documented direct-invocation gates refuse an unknown flag by name. Kept out of `lib/gates/` on purpose: the registry rule ("every file in lib/gates/ is a gate reachable from the tiered check") stays true.
- **Fixture**: `tests/shipped-root.test.cjs`'s `gateCopy()` copies the tool's layout, so it copies the shared reader too.
- **Receipts**: `tests/gate-dist.test.cjs` +1 (7 total), `npm test` 922 / 0, `npm run check` 0, `npm run lint:docs` 0.

### T354-CORE-VM4WX 2026-12-19 - hardening round 3: a YAML scalar is a string, and the docs tokens resolve

- **A** - fuzzed `yamlStr` against js-yaml: `1.10` -> 1.1, `0123` -> 123, `1e3` -> 1000, `0x1f` -> 31, `.inf` -> Infinity, `+5` -> 5; Psych (Jekyll) also reads `2024-01-01` as a Date. The function already special-cased YAML 1.1 booleans for exactly this reason, so the numeric/date shapes were a hole in the same rule. Now quoted; `tests/shared-content.test.cjs` asserts `typeof back === 'string'` for nine shapes and that `1.10.0`/`v1.10`/`12:30` stay plain.
- **B** - the docs layout reads ~40 pack tokens (`--text-15`, `--space-17`, `--leading-tight`, `--radius-6`, ...) after the typography work, and neither `check-tokens` nor `check-theme-pack` looks at it. `tests/docs-tokens.test.cjs` holds every `var(--x)` against every pack (layout aliases `--header-height`/`--sidebar-width`/`--ink-light` count as declared) and refuses a hex in the layout. Proved it fails for the right reason by deleting `--space-17` from the ledger pack: "does not declare: --space-17".
- **Receipts**: `npm test` 924 / 0, `npm run check` 0, `template:check` clean.

### T355-CORE-J5VBK 2026-12-19 - hardening round 4: build refuses a stale identity, and --check stops claiming writes

- **A** - `coreforge build` in a tree whose `site.config.js` was edited without `sync`: the WARN printed first, then ~60 lines of vite and gates, then `SHIPPED: PASS`, exit 0 - the old name shipped with a green tail. `lib/build.mjs` now refuses before any work, naming the fix and `--allow-stale`; the forced path repeats the warning after the gates. Scoped by the drift line (`web/src/site.config.js has DRIFTED`), so app adopters, fixtures and docs-only halves are unaffected - the first cut refused every tree whose `sync --check` failed, which broke six build tests on trees with no synced surface.
- **B** - `update --check` printed `updated: web/src/components/Nav.jsx` and wrote nothing. Mode is in the header now, mutation keys read `would ...`, and the tail names the writing command. Two existing `--check` assertions moved to the honest labels (`would merge`, `would add`).
- **Found while fixing A**: the old test for the warning asserted no exit status at all, so it passed while the fixture's web build was failing outright (duplicate React in the copied `web/node_modules`). The new test stops every leg at a failing prebuild and asserts the probe, not the engine.
- **Receipts**: `npm test` 925 / 0, `npm run check` 0.

### T356-CORE-QM2H7 2026-12-19 - hardening round 5: a publisher-less tree is a verdict, not a declare typo

- **Probe** - `coreforge publish declare --check` on a tree `create` had just stamped without `--publishes`:
  `FAIL (no publishers - pass at least one (npm, pypi, crates, docker))`. The tree is a documented shape
  (`create: no release lane (no publishers declared)`), the advice belongs to the *declare* verb, and the gate
  never reached its own hand-written-lane sentence because `declaredRelease` threw first. `laneFor`'s
  `if (!values.publishers.length) return null` was unreachable for the same reason.
- **Cause** - `configValues` routed a DECLARED empty list through `normalizePublishers`, whose empty-set refusal
  exists for a caller that asks for a lane and hands it nothing (`--publishes ''`). Two questions, one guard.
- **Fix** - a declared empty list reads as `[]` (both the site `release:` block and `release.config.json`);
  `--check` gives the pair verdict: PASS naming both halves when no lane is on disk, FAIL naming the lane when
  one is there. The `--publishes ''` guard is unchanged.
- **Receipts** - `npm test` 927 / 0 (two new tests in `tests/publish-lane-invariants.test.cjs`), `npm run check` 0.

### T357-CORE-GHRKM 2026-12-21 - the release-verb count after `release cut` landed

- Pulled `main` and `staging` after the 1.10.4 promotion (both at `2f90f66`), re-read my pages against what landed, and found the count stale: `release cut` (T328/T331) is a fourth release verb, but `docs/shell-cli.md:11` still said "three release verbs" and `AGENTS.md:27` listed the ladder without it.
- Fixed both; the help table already carries `coreforge release cut` (line 26 of `--help`), so the code was right and the prose was behind it.
- First entry written as a `changelog.d/` fragment rather than into `[Unreleased]`, per the convention that landed in T328 (`check-changelog` refuses a `###` in `[Unreleased]` when a tree keeps fragments).
- **Receipts:** `npm run template` PASS; `npm run check` 0; `npm run lint:docs` 9/9; `npm test` 927 / 927; key `T357-CORE-GHRKM` from `npm run task:id`.

## T358-CORE-9BZ28 - the CLI page's check and doctor sections

Read `bin/coreforge.mjs`'s tiered gate table (522-620) and the doctor branches (1197-1306) against `docs/shell-cli.md`, then tested both identity paths on a throwaway tree:

- `doctor` on a `site.config.js` that does not parse -> `doctor: FAIL (coreforge_bad_site_config: ... does not parse ...)`, exit 1, before any gate.
- `doctor` on one that loads but fails validation -> the gate runner refuses with `check: FAIL (site.config.js is invalid (9 error(s)) - the site gates cannot run)`, then `doctor: 2 fail(s) - FAIL`, exit 1.

Both contradict the page: it listed the version-mismatch receipt as a failure (it is an `UPDATE:` notice; the failure is an unreadable receipt), never mentioned either identity path, and enumerated nine gates as if that were the set - the birth-gate and the brand census among them, both tier 3, so a plain `check` (the verb the stamped lane runs) does not run either. Rewrote the paragraph as the three tiers with the eight `--all` gates named. Added the `changelog.d/` row the README's box contents was missing.

Verified: `npm run check` 0, `npm run lint:docs` 9/9, `npm test` 927/927, `npm run template` no diff, local `bundle exec jekyll build` clean with 0 Liquid warnings and the new text rendered.

### Local docs build, without root (2026-12-21)

The container has no apt/sudo, no `-dev` headers and no docker daemon, so Ruby cannot be compiled. The prebuilt tarball works with four fixes:

1. `ruby-3.4.5-ubuntu-22.04.tar.gz` from `github.com/ruby/ruby-builder/releases/download/toolcache/` -> `~/.rubies/` (the tree unpacks to `x64/`, not `3.4.5/`).
2. `LD_LIBRARY_PATH=~/.rubies/x64/lib` - `libruby.so.3.4` sits beside the binary.
3. `RUBYLIB=~/.rubies/x64/lib/ruby/3.4.0:~/.rubies/x64/lib/ruby/3.4.0/x86_64-linux` - the binary's compiled prefix is GitHub's toolcache path, so RubyGems and the stdlib cannot be found without it; rewrite the `#!` line of `gem`, `bundle`, `rake`, ... (they also point at the toolcache).
4. `libyaml-0.so.2` from `deb.debian.org/debian/pool/main/liby/libyaml/libyaml-0-2_0.2.5-2_amd64.deb`, extracted with `dpkg-deb -x` (no root) and added to `LD_LIBRARY_PATH`.

Then `gem install bundler`, `cd docs && bundle install`, `bundle exec jekyll build` (Jekyll 4.4.1, ~0.4s). `docs/Gemfile.lock` and `docs/_site/` are gitignored. What this does NOT reproduce: the lane's pagefind/sitemap leg (the Gemfile carries `jekyll`, `jekyll-redirect-from`, `bigdecimal` only), so deploy parity stays CI's.

### T361-CORE-E1P1F 2026-12-19 - MANIFEST.md stops claiming to be a complete index (coreforge#483)

- **The gap** - MANIFEST.md's header promised that every file in the rig was either an extraction or a glue file and that the table named which at which SHA; the table is a sample. 13 of the 42 `lib/gates/check-*.cjs` gates are named nowhere (`check-docs-gems`, `check-lock`, `check-mount`, `check-performance`, `check-profile`, `check-routes`, `check-static-profile`, `check-theme-pack`, `check-version-census`, `check-docs-packages`, `check-docs-url`, `check-language`, `check-layout`), and 18 `lib/*.cjs|mjs` modules with them. The rows that exist are good (the `bigdecimal` note, the token reconciliation, the `icon.svg` receipt) which is what made the silence misleading: a reader cannot tell an unlisted module from an unaudited one.
- **The call** - of the two honest resolutions the issue names, this takes the second: narrow the claim rather than invent 31 provenance receipts. The header now says what the table is (the ledger for what an adopter diffs against, and a promise per row), points the gate inventory at `checkTree`'s `legs` table and AGENTS.md's layout block, and says plainly that a module with no row is unremarkable, not unaudited. The generated-inventory option (a `check-manifest` leg that renders a row per gate from its own header) stays open on the issue; it is a new gate plus a generated block, not a docs edit, and it should be its own change.
- **Receipts** - `npm run check` 0 (CHANGELOG, PROSE and MANIFEST PINS all green on the new header); `npm run lint:docs` 0; `npm test` 930/930.
### T364-CORE-BR4RV 2026-12-22 - 1.10.4 release readiness: battery, artifact, and all 31 published releases

- **Why the cut needed re-cutting** - the tree claimed 1.10.4 (both `package.json`s, the README status line, a dated `[1.10.4]` section) but no `v1.10.4` tag existed, and 31 fragments had accumulated since the cut commit (`2f90f66`). Tagging as-is would have published eleven commits of work under notes that named two fixes. `coreforge release cut 1.10.4 --date 2026-12-22` folded all 31 into the section (the "section exists, fragments open" path in `lib/changelog-fragments.cjs`, which renders them above the kept prose and re-dates) and consumed the directory; `check-changelog` now reads `0 fragments open`. The 1.10.4 announcement post was written for the two-fix story, so it gained a "The rest of the cycle" section naming the cycle's headline changes.
- **Battery, hermetic** - `npm ci` 0; `npm test` 935/935; `npm run check` 0 (51 gates, 1 skip); `npm run lint:docs` 0; `npm run lint:pins` 0; `npm run lint:packs` 0; `template:check` PASS (81 files); `sync --check` PASS; `doctor .` 0 fail(s); `npm install --prefix web && npm run build --prefix web` -> 7/7 pages rendered, SEO audit clean; `cd docs && bundle exec jekyll build` 0.
- **The artifact, opened** - `npm pack` -> 223 files / 632K; no `site.config.js`, `web/`, `docs/`, `labs/`, `tests/`, `.github/` in it; `templates/site` byte-identical to the repo's; `verify-release --pack --allow auto` VERIFIED (forbidden scan, served set == pack set, identity 1.10.4, installed bin reports 1.10.4). Installed the tgz into a scratch consumer and ran the whole consumer path: `create` refused a 52-char description (the meta window) before writing anything, then stamped a valid one; `doctor` 0 fail(s); `check` 34 gates; `check --all` 49 gates, 3 skips; `update --check` up to date; `build` -> 8 baked pages, HEAD PASS, SHIPPED PASS (poststruct audited the tree). One sequencing fact worth knowing: a site stamped from an unpublished build pins `coreforge: <that version>`, so its root `npm install` fails `notarget` until the tag is on npm - expected, and it is why the fixture installed the tgz by path.
- **All 31 published releases audited** - every tarball on npm: sha512 == registry integrity, packaged version == tag, `bin/coreforge.mjs --version` reports its own version (31/31). Every GH release: one `.tgz` asset, byte-identical (sha512) to the npm tarball, none draft, none prerelease (31/31). Deep ladder at the tags: `--npm` + `--gh --asset` VERIFIED for v1.10.3 (registry latest, provenance, served sha512, source tarball zero drift vs `git archive`, asset == registry bytes). Historical receipt: 1.0.0-1.1.0 shipped site dirs in the tarball (`web/`, `docs/`, `site.config.js`, 71-84 entries); 1.1.1 onward is clean, which is what `check:pack` and the ladder exist for.
- **Found while auditing, filed not fixed** - coreforge#491: `update --check`/`--dry-run` labels `siteChanged` as `would change` and says `next: run coreforge update to write those`, while the write run never touches those files (it re-baselines the receipt). Not folded into this cut: it changes a verb's vocabulary and wants its own tests.
- **Receipts** - `npm run template` wrote nothing new; `update --adopt` was reverted (it re-baselined `.coreforge/stamp.json` and recorded three shell files as the site's own - the receipt was already current and `check-stamp-receipt` PASSes at 99 files); tag `v1.10.4` pushed on `main` after the promotion, publish lane and both trust ladders verified.
- **Published, and what the tag proved** - PRs #492 (cut) and #493 (promotion, merge commit) landed; `main` == `staging` == `9c9877a`; tag `v1.10.4` (annotated, `1991ebc`) pushed. Publish run [51022976847](https://github.com/dhaupin/coreforge/actions/runs/51022976847): `npm`, `release`, `verify` all success, plus `Sync staging to main`, `test` and `Deploy Docs` green on the same head. Independent re-run of both ladders at the tag: `--npm` VERIFIED (registry latest == 1.10.4, provenance present, served sha512 == integrity, 223-file pack set == the tree's) and `--gh --asset` VERIFIED (release targets `9c9877a`, source tarball zero drift over 591 files, asset bytes == registry bytes). The served tarball opened: 223 entries / 644K, top level `templates/ lib/ packs/ bin/` + the five docs, `package.json` names `coreforge@1.10.4` with the two runtime deps. Consumer proof from the registry, not the local pack: `npm install -D coreforge@1.10.4` -> `create` -> `doctor` 0 fail(s) -> root `npm install` (which now resolves, unlike the pre-publish tarball fixture) -> `build` 8 pages, `HEAD: PASS`, `SHIPPED: PASS`.
- **Next** - 1.11.0 opens with #477 (`web: { mode: 'external' }` at a root-level app: `web.root`/`web.dist`/`web.build`), then #491 (`update --check` vocabulary). 1.10.4 is the last 1.10.x.

### T362-CORE-CQCH5 2026-12-19 - check-lock names what it graded and what it skipped (coreforge#480)

- **What the issue asked, and what was already true** - #480 proposed deriving manifest/lock pairs from a `web.root` setting and grading `<root>/package.json` against `<root>/package-lock.json`. Half of it had already landed: `PAIRS` in `lib/gates/check-lock.cjs` carries `['package.json', 'package-lock.json']` beside the shell's pair (it arrived with #478), so a root app's pair is graded today - `coreforge check` on a root fixture with a stale lock fails with both sides named. The part that was still missing is the silence: `if (!manifest || !lock) continue` meant a root `package.json` with no lock printed `LOCK: PASS (0 pin(s) agree with their lock)`, a green over nothing.
- **The fix** - the gate now prints a receipt: `graded: <manifest> + <lock>` for each pair it opened, `skipped: <manifest> has no <lock> - not graded (a package that installs another way is not this gate's claim)` for each pair it did not, and `LOCK: PASS (nothing to grade - no manifest here has a lock beside it)` when neither exists. Verdicts are unchanged: drift still fails, and a manifest with no lock is still not a failure (the issue's call - a root app may use another manager).
- **Not done, on purpose** - the `web.root` / `web.dist` generalization is #477's, and grading a pair the tree does not have is not this gate's claim; `checkTree` still wakes the gate only when some lock exists (`has('web/package-lock.json') || has('package-lock.json')`), so a tree that makes no lock claim hears nothing.
- **Receipts** - `tests/lock-sync.test.cjs` gains four tests (graded pair named; root manifest with no lock named and no `0 pin(s)` green; a root pair graded and refusing drift; a lock with no manifest named) - 10/10 in the file; `npm test` 934/934; `npm run check` 0; `npm run lint:docs` 0.

### T360-CORE-6P37Y 2026-12-19 - doctor refuses in its own name (coreforge#482)

- **The bug** - a `site.config.js` that loads but fails validation made `doctor` print `check: FAIL (site.config.js is invalid (1 error(s)) - the site gates cannot run)`, then `derived surfaces are stale - run \`coreforge sync\`` (advice the broken identity makes impossible), then `doctor: 2 fail(s)` counting a gate that never ran. Reproduced on a stamped fixture with `wordmark: {}`.
- **The cause** - `doctor` called `siteRefusal(root)` without `{ validate: true }` (the flag's comment explains `build` reads one field, so it must not be refused for the others; `doctor` reads everything), and the gate runner printed a literal `'check'`.
- **The fix** - `doctor` validates first and prints `doctor: FAIL (...)`, one refusal and no advice; `checkTree(root, { all, verb = 'check' })` threads the caller's verb into the refusal and into its progress lines (`coreforge doctor: 51 gate(s) ran, 1 skipped`), so no line names a verb the reader did not type.
- **Receipts** - `tests/cli.test.cjs` gains "doctor names itself when it refuses an identity" (red without the fix: 1 fail / 31 pass, green with it 32/32); `doctor .` still PASS; `check` on the same bad tree still says `check: FAIL (...)`; `npm test` 930/930; `npm run check` 0; `npm run lint:docs` 0.
- **Fallout, and why it is the right shape** - the strict validation turned `tests/update.test.cjs`'s LANE fixture red: it built a `site.config.js` carrying only `release:` and expected doctor to report the lane. That tree is a half-identity `check` already refuses (15 errors), so doctor was the only verb that still said anything useful about it; the fixture now stamps a real tree (`stamp(dir, 'demo')`, which declares the npm lane) and asserts the same two things on a tree the battery accepts. A tree that wants a lane and no site keeps `release.config.json`, which `publish declare` writes for it.

### T359-CORE-1DY4H 2026-12-19 - the docs footer, the docs measure, and three counts that drifted

- **Footer** - `docs/_layouts/default.html` had `.doc-footer` as a plain block of inline anchors; their only separation was source whitespace, so the rendered footer read `© 2026 Creadev.org Terms Privacy npm Web Edit this page` as one run. Now a wrapping flex row: `.doc-footer-links` (©, Terms, Privacy, npm, Web) and `.doc-footer-meta` (Edit this page, Last updated) with `margin-left: auto`, `gap: var(--space-5) var(--space-14)`, and `margin-top: var(--space-23)` / `padding-top: var(--space-14)` in place of the hand-written `48px`/`18px`/`12px`. Under 900px the meta group drops the auto margin so it rejoins the flow.
- **Measure** - the docs column ran 860px of `--text-11` (~95 characters a line) and never used `--measure`, the token `docs/theme.md` defines as "the line length a paragraph is allowed" and the landing applies. `p, ul, ol` and `blockquote` take it now; tables and code keep the wider column.
- **Counts** - `coreforge --help` lists seven site verbs; the landing said five, `site.config.js` said six, `docs/shell-cli.md` said seven. The style guide said four schemes; the pack ships five. `web/src/words.js` spells a count from the live list (`VERBS.length`, `SCHEMES.length`), the landing gains the `publish declare` card, the app-roster blurb says seven, and `docs/theme.md` stops counting the pack's schemes in the one place it still did. The CLI page's own count was fixed by T357-CORE-GHRKM on staging before this branch existed, so this rebase drops that hunk.
- **Verified** - installed Ruby 3.3 + `bundle install` into the gitignored `docs/vendor/bundle` (the tree had no Ruby before, so the docs lane had never been built locally): `bundle exec jekyll build` clean, real footer/measure checked in the built output at 1280 and in the 390/768 overflow probes (0 overflow on every landing route). `npm test` 927 / 0, `npm run check` 0, `npm run template` regenerated (the new `web/src/words.js` travels; `Home.jsx` stays HANDKEPT).
- **Probe discipline** - the harness pages first landed in `web/dist`, where `check-head` and poststruct audit them as shipped pages (a `go.html` with no `<head>` failed two tests). They live in `/workspace/project/.preview/` now, outside every baked tree.
- **Walkers** - `check-docs-frontmatter`, `check-docs-links` and `check-docs-style` each carried `f.name !== '_data' && f.name !== '_layouts' && f.name !== '_freestruct'` instead of `lib/skip-dirs.cjs`. Once `docs/vendor/bundle` existed, `npm run lint:docs` reported 49 gem READMEs as pages (and `prepublishOnly` runs it). All three read the shared list plus the `_`-prefix rule the heading walk already had: 88 "pages" -> 42, `tests/docs-walk.test.cjs` proves a vendor/`_site`/`node_modules` tree is invisible and a bare `docs/bare.md` still fails.
### T363-CORE-TP3AV 2026-12-21 - the brand census moves into the plain gate

The census was tier 3, so an adopter's stamped lane (`npx --no-install coreforge check`, no `--all`) never ran it, while this repo's `package.json` check script did - the dogfood held to the rebrand law and every tree that can rebrand exempt from it. `tests/gate-registry.test.cjs` names that shape as the bug it was written for ("`check-profile` sat in tier 3 so no adopter ran it at all", rule 2: every tier-1/2 gate runs in CI).

Measured before the move, on a scratch stamp and this tree:

- 38ms on the dogfood - not a cost call.
- a fresh stamp passes it cold: `BRAND-CENSUS: PASS (4 literal(s) ... confined to site.config.js across 21 structural surface(s))`, no setup, so tier 2 does not break the floor.
- planting the stamp's own name in `web/src/components/Nav.jsx` fails it (`Nav.jsx:120: identity literal "acme shell"`), which is the receipt the new test uses.

The bug under the question: the `when` was `needsSite && !docsOnly` with no `!externalWeb`, unlike every other gate that reads `web/src` (tokens, theme pack, contrast). In `web.mode: external` that tree is the site's own app, so the census would have refused its legitimate brand the moment it ran - tier 3 is why nobody found out. Both fixed in one commit; `docs/shell-cli.md` moves the census from the `--all` list into the floor sentence (and the template copy follows `npm run template`).

A base collision, caught by CI: this entry was allocated as T359 and the docs-footer entry above claimed the same base minutes earlier, so `task:id` in two parallel agents handed out one number twice and `scripts/task_ids.py check` failed the battery (`duplicate task base T359-CORE at lines 2291, 2299`). Renumbered to T363; the check is the guard that makes a collision a red build rather than two merged rows.

Verified: the new test fails at tier 3 and passes at tier 2; `npm test` 927 + 1 = 928; `npm run check` 0; `npm run lint:docs` 9/9; `npm run template` no diff; local Jekyll build clean.


### T366-CORE-ZXMVV 2026-12-26 - an external app names its own web root (coreforge#477)

- **What the issue asked** - `web.mode: 'external'` (#464) still assumed `web/`: the build ran `build:web`, `sync` wrote `web/src/site.config.js` and `web/src/themes/active.css`, the output gates read `web/dist`, and ownership only knew the `web/` prefix. A root-level app (`src/App.tsx`, `index.html`, `vite.config.ts`, `ssr.config.js`, `dist/`) would have to be moved into `web/`, rewriting every import and the Pages root.
- **The fields** - `web.root` (default `web`), `web.dist` (default `<root>/dist`), `web.build` (npm script), `web.identityView` and `web.tokens` (default `<root>/src/site.config.js` and `<root>/src/themes/active.css`; `false` skips a view the app does not import). Explicit `dist`/`identityView`/`tokens` are relative to `root`, the same frame as their defaults. `identity.mjs` refuses an absolute path, a `..` segment or a non-root `.`, normalizes `./`/trailing slashes before comparing, requires `build` to be a plain npm script name, requires `identityView` to be a JS/TS module and `tokens` a `.css` file, refuses two views at one path, and accepts the fields only with `mode: 'external'`; the base contract is unchanged.
- **The wiring** - `ownership.mjs` owns the resolvers (`webRoot`, `webDist`, `identityView`, `themeView`, `webProjections`) and `classify` now treats a root app's `index.html`, `src/`, `public/`, `vite.config.*`, `ssr.config.js`, `functions/` and `migrations/` as the site's while the identity/token views stay generated. `sync` writes those views at their paths and skips the three web projections under the configured root. `build.mjs` runs the named script in the named root (`npm run build:web` at the repo root when neither is set), validates the web slice through `validateWeb` before npm runs, skips the stale identity probe when the view is off, and passes `--dist` to `check-head`/`check-shipped`/`check-performance`. `bin/coreforge.mjs` does the same `validateWeb` before `webRoot`, computes `distRel` from the config, passes it to the four output gates, prints the root and dist on the external skip line, and installs/builds in `webRoot`. `update.mjs` classifies through `classify` for the receipt and skips app-owned root files. `check-layout` is skipped for external web itself and in the tier-3 runner. `check-lock` resolves its second pair from `web.root`, so a nested app's manifest + lock is graded instead of the hardcoded `web/` pair; the runner wakes it on `<root>/package-lock.json` too.
- **Defaults are byte-identical** - a tree with no `web.root`/`web.build` runs the same `build:web` at the root and reads `web/dist`; `templates/site/` was regenerated for the docs/config surfaces that travel (`docs/shell-cli.md`, the shared `what`/`how` pages, `docs/theme.md`, `site.config.js`).
- **QA found four holes, all fixed** - `check --all` and `doctor` failed on a root app because tier-3 `check-layout` still read `web/src/pages/layout.jsx` (now skipped in both the runner and the gate). A `dist: '.'` typo reached `webDist` as an empty path because `normalizePath` did not map `.` to the root; the validator now refuses it. `check-lock` skipped a nested app's pair because it hardcoded `web/` (now derived from `web.root`). A missing `web.root` let `sync` invent an app tree at the configured path; it now refuses first.
- **Hardening** - `sync` refuses to write a configured identity/token path unless the file carries its generated banner (pointing `identityView` at the app's own config is a refusal, not a silent replacement); `build` refuses a malformed `web` slice by name so a `..` root never reaches npm; `check-static-profile` fails an explicit `--dist` that does not exist; performance resolves `--dist` instead of joining it; `site.config.js` and `DEPLOY.md` carry the contract.
- **Docs** - the contract is now on every surface an adopter meets: `DEPLOY.md` (root shape, relative paths, Pages settings, path safety, missing root, extensions, own-file refusal, the corrected external skip list), `docs/shell-cli.md` (the CLI reference), the root `README.md` (one paragraph before the map, the site/docs/npm/Creadev links, the 1.11.0 note), `AGENTS.md` ("What the rig does not do" plus the npm/docs/Creadev links), `site.config.js`, the shared `what` page (the generated set and the `web` switch), the shared `how` page ("Already have an app?"), `docs/theme.md` (`web.tokens` moves the web sheet), and the adopter `README.md`/`DEPLOY.md`/`AGENTS.md` templates. The root docs also had their prepublish command, gate-count claim, adoption rule and gate-table pointer corrected against the tree.
- **Receipts** - `tests/web-root.test.cjs` (20 tests: defaults and nested/custom resolvers, classifier, path/`dist: '.'`/build-injection/duplicate-view/extension refusals, shell-mode refusal, view-off, own-file-overwrite refusal, missing-root refusal, a nested root end to end, custom dist + `build --verify` + performance, custom tokens, sync/build/check/update, `check --all` + `doctor`) and `tests/lock-sync.test.cjs` (+1 for a nested `web.root`) pass; the three tests that read the contract were updated for dynamic sync targets (`tests/contracts.test.cjs`, `tests/ownership.test.cjs`) and the gate fixture now copies `lib/ownership.mjs` (`tests/performance.test.cjs`). `npm test` 953 pass / 0 fail (3 skipped), `npm run check` 0, `npm run lint:docs` 0, `npm run sync:check` PASS, `npm run template:check` PASS.
- **Second docs pass (2026-12-26)** - read every living surface again (root README/AGENTS/DEPLOY/MANIFEST, `docs/` pages, shared pages, landing pages, adopter templates, design notes) and fixed what no longer matched the tree: the shared `what` page no longer claims `docs/assets/site.css` is generated (it is the site's override file; the generated pair is `docs-theme.css` + `apps-menu.css`) and lists the whole static set; `docs/index.md` and the shared `what` page call `routes.jsx` the route registry, not "extra routes"; the landing links point at `/shell-cli/` instead of the retired `/cli/`; `docs/how.md` and `docs/shell-cli.md` describe the conditional CI lanes and the full tier-3 receipt set; `README.md` names `publish declare`, the preset stamp, and the real docs pages; `DEPLOY.md` sends identity edits through `site.config.js` + `coreforge sync`; `docs/release-lanes.md` and the adopter `DEPLOY.md` say a no-publisher stamp is private and that declaring later means removing `"private": true`; `docs/theme.md` names `--preset` beside `--profile`; `MANIFEST.md` points at `bin/coreforge.mjs` for the gate table; `labs/UPDATE-MODEL.md` is marked as the 1.0.1 design note with `lib/ownership.mjs` as the current contract. The pass also exposed a gate gap: `check-manifest-pins` only read the root and adopter manifests, so the now-correct prestruct row read as an orphan - it now reads `web/package.json` and `templates/site/web/package.json` too, with a test. Verified: `npm test` 957 tests (954 pass, 3 skipped), `npm run check` 48 gates / 4 skipped / 0 fail, `doctor: 0 fail(s) - PASS`, `npm run lint:docs` 9/9, `sync:check` and `template:check` PASS.

### T367-CORE-MANR6 2026-12-26 - update --check stops claiming a write it never makes (coreforge#491)

- **What the issue asked** - `update --check` and `--dry-run` printed `would change: site.config.js, web/src/pages/Kit.jsx, web/src/themes/default.css`, but the write run changed none of them: `report.siteChanged` is a site-owned notice, not a mutation. The label and the `next: run coreforge update to write those` line sent an adopter to a write that only re-baselines the receipt.
- **The fix** - `siteChanged` leaves the `WOULD` mutation vocabulary and gets one label in both modes, `site-owned drift (kept): <files>`. A new `mutations` count separates actual writes from notices: `changed` still includes the drift (so `--check` exits 1), but the generic `next: run coreforge update to write those` only appears when there is a real write. Read-only mode adds `next: run coreforge update to re-baseline the receipt for those site-owned files - their bytes are left alone`.
- **Receipt** - `tests/update.test.cjs` adds the same-fixture check/dry-run/write test: the `site-owned drift (kept):` line is byte-identical in all three runs, `README.md` keeps the site's bytes, and the next `--check` is `up to date`. The existing `siteChanged: README.md` assertion moves to the new label, and `docs/shell-cli.md` documents the label.
- **Verified** - `node --test tests/update.test.cjs` 29/29; `npm test` 936 tests (933 pass, 3 skipped), `npm run check` 48 gates / 4 skipped / 0 fail, `doctor: 0 fail(s) - PASS`, `npm run lint:docs` 0, `sync:check` and `template:check` PASS.

### T368-CORE-657ZY 2026-12-26 - shared page tables render on the landing

- **Found** - while screenshotting the dogfood for the #153 CSS inventory, `/what` showed a literal `| File | What it carries |` paragraph. `web/src/shared/what.md` carries two pipe tables, and `sync` projects them into the docs lane where Jekyll renders them; `web/src/components/markdown.js` had no table branch, so the landing rendered the raw rows.
- **Fix** - added a dependency-free GFM pipe-table branch (header, separator, body, bare or leading-pipe form), escaped and inline-formatted cells, and the `.table-scroll` wrapper the content layer already styles. The renderer comment and `AGENTS.md` house rule now name pipe tables in the shared subset.
- **Receipt** - `tests/shared-content.test.cjs` renders a table with escaped HTML and a bare GFM table, and walks every shared page that carries a table so a future page cannot regress to raw rows. `templates/site/` regenerated; the landing build rendered `/what` as a real table.
- **Verified** - `node --test tests/shared-content.test.cjs` 12/12, `npm test` 937 tests (937 pass, 0 skipped), `npm run check` 51 gates / 1 skipped / 0 fail, `doctor: 0 fail(s) - PASS`, `lint:docs` 0, `npm run build --prefix web` 7/7 pages, `sync:check` and `template:check` PASS.

### T369-CORE-EW708 2026-12-26 - security pass: docs search and Markdown links

- **Found** - the docs search modal built `Searching for "..."` and `No results for "..."` by concatenating the user's query into `innerHTML`, and it built each result's `href` and title the same way. A query containing HTML executed in the docs origin. The shared Markdown renderer also accepted any link scheme, so `[x](javascript:...)` produced a navigable `javascript:` anchor.
- **Fix** - search status and titles now use `textContent`; result URLs are parsed with `new URL`, required to be same-origin http(s), and set as an `href` property; pagefind's excerpt is sanitized down to its `<mark>` highlight before insertion. The Markdown renderer now routes links through `safeHref`, allowing only http(s), mailto, tel, root-relative (not `//host`), fragment, and relative links. Everything else becomes `#`.
- **Receipt** - `tests/docs-rig.test.cjs` pins the search sink changes; `tests/shared-content.test.cjs` asserts `javascript:`, `data:`, and `//evil.example` links collapse to `#` while https, mailto, root-relative, and bare relative links survive. Both docs layout and renderer are regenerated into `templates/site/`.
- **Security scan** - `npm audit --omit=dev` (root and `web/`) found 0 vulnerabilities. No tokens or secrets are introduced; the docs search remains a static same-origin call.
- **Verified** - `node --test tests/docs-rig.test.cjs` 6/6, `node --test tests/shared-content.test.cjs` 11/11, `npm test` 937 tests (937 pass), `npm run check` 51 gates / 1 skipped / 0 fail, `doctor: 0 fail(s) - PASS`, `lint:docs` 0, `lint:pins` 26 refs all SHA-pinned, `sync:check` and `template:check` PASS, `npm run build --prefix web` 7/7 pages, `npm audit --omit=dev` 0 vulnerabilities (root and `web/`).

### T370-CORE-8XAX6 2026-12-26 - QA matrix repairs

- **Found** - `labs/qa-matrix.sh` printed `CREATE-FAIL docs-only` and a failing `landing-nodocs` doctor but exited 0, so a green shell hid two stale fixtures. The docs-only fixture's description was 63 chars (the identity window is 70-165), and the docs-off edit looked for `docs: { host:` while the generated config now puts `enabled: true` first, so the "no docs" tree still had docs and failed `DOCS LINKS` / `THEME-PARITY`.
- **Fix** - lengthened the fixture description, rewrote the docs-off edit to flip `enabled: true` with an assert that the shape was found, made the CLI path repo-relative, and made the matrix exit 1 on any `CREATE-FAIL` / `DOCTOR-FAIL`. Suppressed the initial `landing-nodocs` line so the cell reports once.
- **Receipt** - `bash labs/qa-matrix.sh` now prints 15 `OK` cells (12 profile x publisher x theme, 2 docs-only, 1 landing with docs disabled) and `QA MATRIX: PASS`; `bash -n` clean.

### T371-CORE-T4X8D 2026-12-26 - combined 1.11.0 QA, edge, and security pass

- **Scope** - merged T366/T367/T368/T369/T370 into one integration branch and re-graded the whole tree, not the five branches separately.
- **QA** - `bash labs/qa-matrix.sh` passes all 15 cells (12 profile x publisher x theme, 2 docs-only, 1 landing with docs disabled) and exits non-zero on a failing cell.
- **Edge** - rechecked the web-root contract on the combined tree: default `web` / `web/dist` stays byte-identical, root and nested app roots keep `dist`, views and build records relative to the app, `dist: '.'`, absolute paths and `..` escapes are refused, and a disabled identity view skips the stale probe.
- **Bug** - integration exposed no new runtime bug; the only defects found in this pass were already fixed on their own branches (docs search innerHTML sink, unsafe Markdown schemes, pipe tables leaking as raw rows, QA fixtures that could not fail the matrix).
- **Security** - `npm audit` (including dev dependencies) is 0 vulnerabilities at the root and in `web/`; the diff contains no credential-shaped strings; docs search still rejects cross-origin/protocol-relative result URLs; Markdown links still route through the scheme allowlist; `web.build` remains a plain npm script name, so no shell operator reaches `execSync`; all 26 Action refs remain SHA-pinned.
- **Receipts** - `npm test` 962 pass / 0 fail, `npm run check` 51 gates / 1 skipped / 0 fail, `doctor: 0 fail(s) - PASS`, `npm run build --prefix web` 7/7 pages, `lint:docs`, `lint:pins`, `lint:packs`, `lint:tasks`, `sync:check`, `template:check` PASS, `bash -n labs/qa-matrix.sh` clean.

### T372-CORE-13G8Z 2026-12-26 - app-profile baseline for the converting family repos

- **Evidence** - checked `dhaupin/gistory` (root app), `dhaupin/mycelium` and `dhaupin/mycelium-sync` (shell apps), and `dhaupin/vant` (dashboard under `web/dashboard`). Mycelium and mycelium-sync pass the 1.11 `check` unchanged (37 and 34 gates). A Gistory-shaped root app (`web.root: '.'`, `dist`, `build`, both generated views off) built through `coreforge build` to 8/8 prerendered pages; `HEAD` and `PERF` passed against the real `dist`. The dashboard shape is a nested app under `web/dashboard` with its own manifest, lock, functions and public tree.
- **Found** - two shell assumptions still leaked into an external app: `check-nav` graded an app-owned `docs/_data/nav.yml` even when `docs.enabled: false`, and `check-profile` demanded the shell's `/`, `/terms` and `/privacy` routes even though an external app keeps its route table in its own `ssr.config.js`. `update` also added `.github/workflows/docs-deploy.yml` back to a docs-disabled tree.
- **Found again** - `check-shipped` read only `poststruct.config.json`, while Gistory and Vant both ship `poststruct.config.js`; the gate silently substituted the shell's zero budget and default rules, so Gistory's real baked tree failed on its own disabled anchor rule and language exceptions. It now follows poststruct's `.js`/`.mjs`/`.json` precedence, imports a JS config through a temp wrapper that preserves functions and packs, links the tree into the temp cwd so `language.textDirs` and frontmatter globs still resolve, and adds the family prose pack only when the tree did not already name one. Gistory's real `dist` now passes the shipped leg with its own config.
- **Fix** - `check-nav` skips the docs menu when the tree switched docs off; `checkProfile` takes `skipRoutes` for `web.mode: 'external'` (the profile name is still checked); `update` treats the docs deploy workflow as part of the docs lane it must not restore when docs are off. `DEPLOY.md` and `docs/shell-cli.md` now name the Gistory root shape and the Vant dashboard nested shape, with `identityView: false` / `tokens: false` for apps that import no shell view.
- **Receipt** - `tests/check-nav.test.cjs` covers the docs-off menu; `tests/profile.test.cjs` covers the external profile; `tests/docs-only.test.cjs` covers the workflow; `tests/shipped.test.cjs` covers a JS poststruct config owning its budget and a JS config that already names the prose pack; `tests/web-root.test.cjs` adds the dashboard nested fixture alongside the root fixture. The dashboard fixture builds, checks, grades its own lock, and `update --check` reports no conflict for `web/dashboard/*`.
- **Verify** - `npm test` 967 pass/0 fail; `npm run check` 51 gates/0 fail; `doctor` 0 failures; web build 7/7 pages; `bash labs/qa-matrix.sh` 15/15; `lint:docs`, `lint:pins`, `lint:packs`, `lint:tasks`, `sync:check` and `template:check` PASS; root + web `npm audit` 0 vulnerabilities. Real Gistory evidence: `check-shipped` now PASS with its own `poststruct.config.js`; the only remaining red on the scratch copy is Gistory's pre-coreforge `publish.yml`, which its conversion replaces.

### T373-CORE-ZR4MH 2026-12-26 - several built web surfaces under one external app

- **Evidence** - Vant #816: three built surfaces (`web/dashboard`, `web/home`, `web/relay`) under one `vant-os` identity; one `web.root` left two outside every output audit.
- **Contract** - `web.apps: [{ root, dist?, build?, identityView?, tokens? }]` is the fleet form. `root` is required; `dist`/`build`/views follow the single-root defaults and are relative to each app root. It cannot be mixed with top-level `web.root`/`dist`/`build`/`identityView`/`tokens`; duplicate roots/dists, a missing root and bad view/build shapes are refused by name.
- **Implementation** - `lib/ownership.mjs` normalizes every app and owns `webApps`; `sync` writes each configured identity/token projection (deduped when apps share a path); `build` runs each app script in its root, prechecks/installs each package and audits every dist; `check` iterates head/shipped/performance/static-profile per dist, names the fleet, and the lock gate grades every app pair; `update` classifies every app root as site-owned. `check-nav` also skips an external app's nav vocabulary because its route table lives in the app's own `ssr.config.js`.
- **Receipt** - `tests/web-apps.test.cjs` covers the Vant-shaped fleet (build, check, doctor, update, per-app views, missing/duplicate/mixed config refusals); `tests/web-root.test.cjs` pins the normalized defaults; `tests/check-nav.test.cjs` covers app-owned routes. Docs: `DEPLOY.md`, `docs/shell-cli.md`, `AGENTS.md`, `README.md`, `changelog.d/t373-core-zr4mh.md`.

### T374-CORE-CZRNT 2026-12-26 - living-docs, /docs, web, template and labs audit

- **Scope** - read the root docs (README, AGENTS, DEPLOY, CHANGELOG, MANIFEST), every living `docs/` page, the three shared pages, the landing pages, both adopter templates, and the current labs notes, then checked each claim against the code, generated files and workflows.
- **Fixed** - the identity path now says the bundle imports the generated ESM view (`web/src/site.config.js`, or an external app's `identityView`), not the root config directly; `web.apps` appears in the adoption paths and template guidance; `check --all` is 51 gates with 1 skip; contrast reads every pack surface; `docs/what` says `check` reports every failed gate instead of stopping at the first; `MANIFEST.md` removes the retired robots output and corrects the freestruct pin; DEPLOY names the real docs-deploy path filter and includes `lint:pins` in the release-step command; the release-lanes page says two roles plus a verify job; adopter DEPLOY says prestruct bakes the 404 rather than repairing it; the landing's "five steps" matches the How page; root CHANGELOG says coreforge; and `package-lock.json` follows the 1.10.5 package version.
- **Receipt** - `changelog.d/t374-core-czrnt.md`; `docs/how.md`, `docs/what.md` and `docs/why.md` regenerated by `npm run sync`; `templates/site/` and the adopter templates checked after `npm run template`.
- **Verify** - `npm test` 975 pass / 0 fail; `npm run check` 51 gates / 1 skipped / 0 fail; `coreforge check --all` 51 gates / 1 skipped / 0 fail; `doctor: 0 fail(s) - PASS`; `npm run build` 7/7 pages with HEAD and SHIPPED PASS; `lint:docs`, `lint:pins`, `lint:packs`, `lint:tasks`, `sync:check`, `template:check` and `check:pack` PASS.
### T375-CORE-KSJ4A 2026-12-27 - #477 QA: prose-safe generated JSON-LD and a named missing root

- **Found** - a Gistory-shaped root app that runs `coreforge sync` with docs enabled generated `docs/freestruct.config.yml` with `- "@type": Person`; Gistory's `poststruct.config.js` audits `language.textDirs: ['docs']`, so the two straight quotes read as prose and failed `check-shipped` after a clean build. `coreforge build` also accepted a missing `web.root` until npm reported the app directory as having no `package.json`.
- **Fix** - the freestruct renderer uses the YAML single-quoted key `'@type'` (same parsed field, no prose quote). `bin/coreforge.mjs` and `lib/build.mjs` now check every configured app root exists before prebuild hooks or npm, and name the root.
- **Receipt** - `tests/brand-contract.test.cjs` pins the generated JSON-LD key shape and parses it; `tests/web-root.test.cjs` pins the named `build` refusal. Real Gistory scratch tree: after the generated config change, its own `poststruct.config.js` passes `check-shipped` against the baked `dist`.

## 2026-12-26 - the blocks seam for the factory (T376-CORE-W1VTN)

- **The ask** - coreforge#477's comment and dhaupin/monoforge#123: a factory that vendors the shell's docs/CI bytes has no supported way to render them from the installed package, so its copies drift. The fix is a public block renderer, not a second template tree.
- **`coreforge blocks`** - renders one named profile (`site`, `docs`, `docs-shell`, `web`, `ci`, `adopter`, `publish`, `all`) from the same `templates/` bytes `create` uses. Raw output stays tokenized for a factory's own fill; `--root <site>` or `--answers <site.json>` fills the identity and refuses a surviving token; `publish` comes from the tree's own `release:` declaration through `laneFor`, never from the static template. `--out` writes, `--check` names missing/drifted/stale files, `--json` prints a path+sha manifest.
- **The module** - `lib/blocks.mjs` is exported as `coreforge/blocks` (`resolveBlock`, `BLOCKS`) so a Node factory can render in process. The CLI verb is a thin passthrough, so the parser and the library share one table.
- **Receipts** - `tests/blocks.test.cjs` covers the profiles, tokenized vs filled output, answers without a `site.config.js`, the generated publish lane, the no-publisher refusal, `--check` drift, unknown profile/flag, and determinism. `npm test` 989 pass / 0 fail; `npm run check` 51 gates 1 skipped 0 fail; docs/pins/packs/tasks/check-pack all pass.

## 2026-12-26 - monoforge adopts the shell it stamps (T377-CORE-PXPPZ)

- **The ask** - dhaupin/monoforge#123: the factory vendors the shell's docs rig and CI lanes, so its copies drift from the coreforge the factory installs. Coreforge already has the block seam (T376); this pass makes the adopter's own battery truthful once it uses that seam.
- **`publish declare`** - passing a hardcoded `false` into `applyPublishers` erased a tree's `release.refuseZero` on every re-render, and the lane then shipped without the 0.x gate. Declare now preserves the value when the caller does not ask to change it, and renders from the value it wrote.
- **`check-stamp-receipt`** - a non-`coreforge` package with a `MANIFEST.md` is an adopter, not the shell; its receipt names the installed coreforge version. The gate now skips it by package name instead of comparing the receipt to the adopter's own version.
- **Receipts** - `tests/publish-render.test.cjs` pins the preserved `refuseZero` and the rendered `0.*` gate; `tests/stamp-receipt.test.cjs` pins the non-coreforge skip. Monoforge then runs `coreforge doctor` with 0 fails, `npm run check` green, and stamps a repo whose docs layout and CI lanes come from a fresh coreforge render.

## 2026-12-20 - the vendored grammar that kept saying PASS

`npm run back` is coreforge's own legacy ledger gate: `node bin/backstruct.mjs check` over this tree's `back.json`. The bin is a copy, deliberately ("verbatim from dhaupin/backstruct", so the battery needs no network), and it was taken at 1.0.0 - seven gates.

Run it: PASS. Run the current tool over the same registry: **two findings**. `lane-default` and `routes-derive` are `kind: "key"` moves with no `migration`, and 1.1.0's `back-proof` refuses exactly that ("nothing reads the old shape, so nothing proves the move"). The copy could not see it: the fossil has no `rename` field rule either, so it is older than the `key` rule, not merely a version behind.

That is the silent-pass shape this audit keeps finding - a gate that is green because it stopped learning. Fixed three ways: re-vendored `bin/backstruct.mjs` from backstruct 1.1.0, gave both entries the `migration` they needed (`lib/update.mjs` is the code that reads the old workflow lane and the old routes block), and added a test that reads this repo's own `back.json`, takes the set of `kind`s it declares, and requires the vendored source to carry a rule for each. Restoring the fossil reds it at `rename`.

Note for the adopter side: backstruct 1.0.0 is what npm has; 1.1.0 is on staging in that repo and not yet tagged, so the vendored copy leads the registry deliberately.
## 2026-12-26 - 1.11.0 corpus promoted to main (release held)

- **Merged** - #507 (T376 blocks + T377 adopter receipt/`refuseZero`) into `staging` as `b449fa2`, then promoted `staging` -> `main` as `3cd5e33` (PR #509, `--merge` so staging stays an ancestor).
- **Why** - coreforge#508 (filed from Gistory) asked for a 1.11.0 corpus that includes T372/T373/T375; the old `core/1.11.0-integration` at `2fcb339` predates them. Main at `3cd5e33` is now the release corpus; the integration branch is superseded.
- **Not done** - no tag and no npm publish: the maintainer held the cut for this session. Gistory can pin `archive/3cd5e33.tar.gz` until the release; appstruct's scratch update to 1.11.0 passes doctor 47/0, check 36/0, build 7/7.
- **Next** - `coreforge release cut 1.11.0` from `main` when the hold lifts, then appstruct -> 1.11.0, gistory -> `^1.11.0`, monoforge -> 1.11.0 + `sync:blocks`.

## 2026-12-26 - 1.11.0 hardening pass (T379-CORE-KP9XP)

- **Baseline** - `npm test` 992 pass, `npm run check`, `doctor` 51 gates / 0 fail, `lint:docs`, `lint:pins`, `lint:packs`, `sync:check`, `template:check`, `qa-matrix.sh` all PASS.
- **Hardening** - `blocks --root` now validates the tree identity with `validateIdentity` + `validateRenderable` before rendering, and reads `package.json` through the named JSON helper. Tests cover an invalid root identity, a stale extra file, and a missing file in `--check`.
- **Gap** - the `blocks` examples were wrong about `--out`: `docs-shell` writes `docs/...` and `ci` writes `.github/workflows/...` below the root, so the published `.../docs` and `.../.github` examples produced doubled prefixes and could never pass `--check`. Docs and template now use block-only roots.
- **QA** - installed-tarball probe: `coreforge blocks` exports `site,docs,docs-shell,web,ci,adopter,publish,all`; tokenized and identity-filled renders both work from `node_modules`; `npm audit --omit=dev` found 0 vulnerabilities.

## 2026-12-26 - 1.11.0 hardening: malformed shapes fail by name, sync writes atomically (T380-CORE-YC4VP)

- **Found** - the 1.11.0 corpus still had a class of failures that arrived as Node stacks or as a half-written tree: a `site.config.js` whose ESM default was `null`/an array/a scalar was masked by the module namespace in one verb, `build` only checked the identity projection (a stale generated theme could ship), `sync` wrote targets in order and exited at the first app-owned view collision (leaving earlier targets rewritten), and `--root`/`--dist`/`--max-warnings` values were not validated at the gate boundary. `sync --check` also stopped grading at the first custom-view collision, so an app-owned identity view could hide a stale theme from `build`.
- **Fix** - `loadSiteConfig` now resolves `default` by key presence; `update` refuses a non-object identity and a malformed `web` block before writing; `build` refuses a stamped tree whose `site.config.js` vanished and refuses both stale identity **and** stale theme views, including a sync surface-shape failure. `sync` plans every target, refuses a target or parent that is a file, preflights every custom-view collision before writing, and keeps grading other targets in `--check` so build sees a stale theme behind an app-owned identity. The app-owned banner guard covers an external app's default view path. `--root`/`--dir` without a value exit 2 in the CLI and in `resolveRoot`; the remaining gate CLIs share `gate-flags`; the four dist gates name a `--dist` file and `check-shipped` names malformed `maxWarnings`/`packs`/JS config shapes. `check` uses the normalized loader and skips shell-only route/shared/apps/theme-boot gates for docs-only and external web trees.
- **Receipt** - `changelog.d/t380-core-yc4vp.md`; `tests/gate-dist.test.cjs`, `tests/shipped.test.cjs`, `tests/web-root.test.cjs`, `tests/cli.test.cjs`, `tests/adopter-edges.test.cjs`, `tests/changelog-fragments.test.cjs`, `tests/lock-sync.test.cjs`, `tests/manifest-pins.test.cjs`, `tests/stamp-receipt.test.cjs`.
- **Verify** - `npm test` 1001 pass / 0 fail; `npm run check`, `lint:docs`, `lint:pins`, `template:check`, `lint:tasks` PASS; `sync:check` and `template:check` PASS.

## 2026-12-26 - external apps still grade their shared pages and app roster (T381-CORE-GYCPM)

- **Found** - T380 added `!externalWeb` to the `check-shared-pages` wake condition with the other web-source gates. That is one gate too many: an external app can keep `web/src/shared/`, and `sync` still projects those pages into `docs/`. Skipping the gate let a Liquid token reach a page both halves render - the exact dual-half failure the gate exists for. The same pass had grouped `check-apps` with the web-source gates, but that gate reads `site.config.apps` (the roster order), not the app's menu file.
- **Fix** - `check-shared-pages` wakes for an external app again when the shared source and docs are present (`!docsOnly` still skips a docs-only tree, which has no landing half). `check-apps` returns to a config-only wake, and now also wakes when `site.config.apps` is non-empty even if the app owns its menu somewhere other than `web/src/apps-menu.css`. `tests/web-root.test.cjs` plants a Liquid token in an external root-app's shared page, and an unordered roster with the shell menu file removed, proving `check` reaches `SHARED: FAIL` and `APPS: FAIL` instead of skipping them.
- **Receipt** - `node --test tests/web-root.test.cjs` 27/27; `npm test` and the gate battery rerun after the fix.

## 2026-12-26 - CLI value flags and release-lane injection surfaces (T382-CORE-V8PBD)

- **Found** - the audit's remaining input-boundary gaps: `create`/`publish` treated a following flag as a value, `publish declare`'s write path printed a bare JSON message while `--check` named the file, a failed declare could rewrite the config before its render refused, and `update` still parsed a site manifest with a raw `JSON.parse`. The serious one was the release lane: `cratesPackage` reaches a generated shell line and an unquoted `cargo -p`, so a `release.config.json` value with `'; echo ...` rendered executable syntax; environment names had the same quote-boundary problem inside a `${{ ... }}` expression.
- **Fix** - value flags are checked before dispatch (`--flag needs a value`, exit 2); the bundle write path and `applyPublishers` name malformed release JSON; both declaration branches render before writing; `update` names malformed package JSON through `parseJson`; `cratesPackage` is held to Cargo's package-name grammar and environment names to a safe character set, in both config readers and directly in the renderer.
- **Islands** - `web/src/AppIslands.jsx` is now site-owned: its own comment invites a site to register components, but the classifier read it as shell code, so an island table was an update conflict/overwrite. The engine (`web/src/islands.js`) stays shell-owned.
- **Receipt** - `changelog.d/t382-core-v8pbd.md`; `tests/cli.test.cjs`, `tests/publish-lane-invariants.test.cjs`, `tests/release-verbs-named.test.cjs`, `tests/update.test.cjs`, `tests/content-shell.test.cjs`.
- **Verify** - `npm test` 1009 pass / 0 fail (twice); `publish-render`, `publish-lane-invariants`, `release-verbs-named`, `update`, and `cli` pass.

## 2026-12-26 - app providers: the 1.11 attachment contract (T383-CORE-8T043)

- **The ask** - make appstruct easy to adopt without the "agency injected its stack" shape: one coreforge site must accept a full app platform, one a la carte capability, or an independently built package, then grow from static to islands to a full external app without rewriting the site. Railyard stays the orchestrator; coreforge owns build and the contract.
- **The shape** - `labs/prd-app-providers.md` captures the full design: a data-only `coreforge.provider@1` descriptor (roles, capabilities, client islands, server, build, env, required hooks), `site.config.js` `integrations[]` plus a committed provider lock, one resolver for platform/a-la-carte/independent/builder paths, the static -> islands -> external ladder, named hooks, the prestruct-like island contract, `coreforge app plan/add/remove/list/validate/doctor` and `--json` for railyard.
- **The boundary** - coreforge is the host, not the platform. Appstruct keeps its own runtime/project and ships a descriptor; coreforge never imports appstruct or gives it a special config branch. Providers cannot rewrite identity, theme, nav, or pages. Every add is planned, quoted, and reversible.
- **Context** - #477 shipped the external root/nested app shape; T382-CORE-V8PBD made `web/src/AppIslands.jsx` site-owned and hardened release/CLI inputs. This document is the next slice's contract, not an implementation.
- **Next** - slice 1: descriptor schema, resolver, and read-only `coreforge app list/plan/validate --json` with fixture providers, appstruct as the first descriptor fixture.

## 2026-12-26 - app providers slice 1: resolve, list, plan, validate (T384-CORE-VZRWR)

- **Landed** - `lib/providers/contract.mjs`, `resolve.mjs`, and `plan.mjs`, plus the built-in `appstruct` descriptor and the `coreforge app list/plan/validate` verbs. The contract validates roles, capabilities, island entries/loads, server mounts, build scripts, env names, required hooks, path confinement, and local file existence; resolution supports local dirs/files, installed packages via `coreforge.provider.json` or `package.json` `coreforge.provider`, and built-in ids.
- **Read-only** - `app plan` emits the planned `site.config.js` and `coreforge.providers.lock.json` actions, required-hook needs, island/mount collisions, and descriptor hash. It writes nothing; the materializer is the next slice.
- **Fixture appstruct** - `lib/providers/descriptors/appstruct.json` is a data-only reference, not a runtime dependency. `app plan appstruct` on the dogfood passes against its site-owned island registry and warns that the runtime package is not installed.
- **Receipt** - `tests/providers.test.cjs` (7 tests), `docs/shell-cli.md` row, `tests/cli.test.cjs` known-flag/doc coverage, `changelog.d/t384-core-vzrwr.md`.
- **Next** - materializer (`app add/remove` + committed provider lock), then `check-integrations`/doctor and the island contract (`data-pre-props`, lazy registry, `check-islands`).

## 2026-12-26 - app providers slice 2: add/remove + provider lock (T385-CORE-6YSVT)

- **Landed** - `coreforge app add <id|path>` and `app remove <id>`. Add consumes the T384 plan, refuses before writing on any descriptor/hook/capability/island/mount error, appends or replaces the `site.config.js` `integrations[]` entry, and writes `coreforge.providers.lock.json` with the descriptor path/hash, roles, capabilities, files, hooks, and env names. Remove reverses the config and lock entries and leaves provider files untouched.
- **Config ownership** - `lib/providers/config.mjs` is a narrow lexer edit over `site.config.js`: comments, spreads, nav, routes, and formatting stay put; a shape it cannot edit refuses by name. Both config and lock writes use sibling temp + rename.
- **Receipt** - `tests/providers.test.cjs` now covers add/remove, refusal with unchanged bytes, and CLI add/remove; `docs/shell-cli.md` row, `changelog.d/t385-core-6ysvt.md`.
- **Next** - `check-integrations`/doctor lock drift, then the island contract (`data-pre-props`, lazy registry, `check-islands`) and site-owned starter registration.

## 2026-12-26 - app providers slice 3: lock gate + islands contract (T386-CORE-066DH)

- **Lock gate** - `lib/gates/check-integrations.mjs` is tier 2 and wakes with `site.config.js`: it resolves every declared provider, compares the committed `coreforge.providers.lock.json` (source, version, roles, capabilities, files, hooks, env names, descriptor path/hash), and refuses a missing lock, a stale/extra entry, descriptor drift, or a missing provider by name. A built-in seed is allowed with a warning; a malformed lock is named through the JSON reader.
- **Islands** - `web/src/islands.js` now accepts component or `{ load }` lazy registry entries, passes the JSON object from `data-pre-props`, keeps the fallback visible until a component resolves, and retries after a load failure. `web/src/AppIslands.jsx` documents both shapes; it stays site-owned.
- **Island gate** - `lib/gates/check-islands.mjs` is tier 2: every literal placeholder has a registry entry, registry names are unique, and `data-pre-load` is `eager`, `visible`, or `idle`. The browser engine fails soft; this makes the source failure CI-visible.
- **Receipt** - `tests/check-integrations.test.cjs` (7), `tests/check-islands.test.cjs` (6), `MANIFEST.md` rows, `changelog.d/t386-core-066dh.md`; `npm run check` runs both gates and the full suite covers the new tests.
- **Next** - site-owned starter registration for an added provider (`app add` writing the registry/island scaffold), then the external/root app examples and railyard recipe JSON.

## 2026-12-26 - app providers slice 4: starter island registration (T387-CORE-24644)

- **Landed** - `coreforge app add` now registers each local/package provider's `client.islands` in the site-owned `web/src/AppIslands.jsx` as a lazy loader (`{ load: () => import(...) }`). The plan names the registry write, refuses a name the site already owns before writing anything, and skips built-in descriptors (no local source) with the existing warning. `app remove` removes the registry entries recorded in the lock.
- **One parser** - `lib/islands.mjs` reads/appends/removes registry entries without reformatting the site file; `check-islands` uses it too.
- **Receipt** - `tests/providers.test.cjs` now covers generated registration, removal, and collision refusal; `MANIFEST.md`, `docs/shell-cli.md`, `changelog.d/t387-core-24644.md`.
- **Next** - `appstruct` provider package/descriptor handoff and a root-app/gistory example, then the railyard `doctor` recipe JSON.

## 2026-12-26 - app providers slice 5: adopter docs + PRD status (T388-CORE-DAD4Z)

- **Docs** - `docs/apps.md` is the public seam: config entry, descriptor example, `app list/plan/add/remove/validate`, lazy island registration and `data-pre-props`, shell/external/nested shapes, lock, and `check-integrations`/`check-islands`. Added to `docs/_data/nav.yml` and regenerated into `templates/site/`.
- **Status** - `labs/prd-app-providers.md` records the landed file layout, phase status (1-3 done, 4-5 partial), and the decisions the first slices took (name, descriptor sources, built-in data, committed lock, islands as the external composition default, template seam, island rules).
- **Receipt** - `changelog.d/t388-core-dad4z.md`; `npm run check` and `npm run lint:docs` cover the new page.

## 2026-12-26 - external apps own their islands on app add (T389-CORE-3HHP9)

- **Fixed** - `app plan`/`app add` treated every new provider's `client.islands` as a shell-registry write, so a root/external app with no `web/src/AppIslands.jsx` could not add a provider. External mode now skips the shell registry, warns that the app owns it, and writes only the config and lock; shell sites keep the T387 lazy registration and collision refusal.
- **Receipt** - `tests/providers.test.cjs` covers an external root app with no `web/`; `docs/apps.md` states the ownership; `changelog.d/t389-core-3hhp9.md`.

## 2026-12-26 - island registry names use the property parser (T390-CORE-5WG2B)

- **Fixed** - `islandNames` was a line regex, so a commented-out key could count as registered or duplicate. It now reads top-level properties with the same lexer that adds/removes entries; a regression test covers a `//` comment, a block comment, and a nested loader with a key-shaped string.
- **Receipt** - `tests/check-islands.test.cjs` (7/7); `changelog.d/t390-core-5wg2b.md`.

## 2026-12-26 - namespaced contributions, app health, and recipes (T391-CORE-8YTY2)

- **Namespaces** - `lib/contributions.mjs` classifies `${namespace}:${name}` across the coreforge shell, the site, the prestruct/freestruct dependencies, and provider ids. The provider contract refuses a bare `requires` hook, a reserved provider id, and a provider hook in a host-hook list; `check-islands` classifies plain site keys as `site:<name>`, provider islands as `<provider>:<name>`, and refuses an undeclared namespace.
- **Health** - `lib/providers/health.mjs` + `coreforge app health` report env presence by name (never values) and declared `server.health` endpoints; `--resolve` probes with a timeout, `--base` sets the origin.
- **Recipes** - `lib/providers/recipe.mjs` validates `coreforge.recipe@1` (answers, web shape, providers) and `coreforge app recipe` resolves it without writing. `examples/app-shapes/gistory-root/` and `examples/app-shapes/vant-nested/` are the root and nested fixtures.
- **Receipts** - `tests/check-islands.test.cjs` (9/9), `tests/providers.test.cjs` (17/17), `tests/check-integrations.test.cjs` (7/7), `tests/app-recipes.test.cjs` (6/6), `tests/template.test.cjs` (47/47); `changelog.d/t391-core-8yty2.md`.

## 2026-12-26 - 1.11 hardening pass: provider ids, islands, health, app roots (T392-CORE-HRD9N)

- **Reserved ids** - `resolveIntegrations` now applies the namespace rule to integration ids, not only descriptor ids: a `coreforge`, `site`, `prestruct`, or `freestruct` integration is refused even when its descriptor names that id. A provider descriptor refuses unknown top-level keys, so a `require` typo cannot be ignored in silence.
- **Islands** - `app plan` no longer rejects two providers that offer the same local island name; the registry key is namespaced (`one:booking`, `two:booking`) and only an already-owned key is refused. `app add` also reconciles a provider somebody declared by hand: it registers the missing island, records every descriptor island in the lock, and removes an island the descriptor dropped. `check-integrations` compares the lock's island receipt to the descriptor and refuses a registry entry the receipt names but the registry lost.
- **Health and recipes** - `app health --base` turns a non-absolute base into a named report error instead of throwing out of `new URL`; an invalid base leaves `health.url` null. A recipe provider plan resolves before its host tree exists, with the hook reported as `missing` rather than faked; recipe errors are deduplicated.
- **App roots** - `web.apps` refuses overlapping roots, including a root app at `.` beside another root, so one app cannot be built and audited twice. The deny is named in DEPLOY, `docs/shell-cli`, and AGENTS.
- **Config edits** - the config-span lexer finds a quoted top-level key, so `app add` edits a JSON-shaped `site.config.js` without reformatting the rest of it. `app add <new path>` can also move an integration to a new source without renaming its id: the config source, lock path, and island imports all follow, and the plan reports the update.
- **Receipts** - `tests/providers.test.cjs` (24/24), `tests/check-integrations.test.cjs` (9/9), `tests/app-recipes.test.cjs` (7/7), `tests/web-apps.test.cjs` (8/8); `npm run check` PASS; `npm run lint:docs` PASS; `npm run template` refreshed. Changelog bullets live in `changelog.d/t391-core-8yty2.md`.

## 2026-12-27 - post-merge pass: hand-declared provider refresh and single-line islands (T393-CORE-F3TVR)

- **Manual provider source change** - `app add <new path>` now refreshes a provider's registry entries when the integration was declared by hand and has no lock receipt. It removes every registry key under the provider namespace and re-adds the descriptor's islands at the new source, so the lock and imports cannot keep pointing at the old package.
- **Manual provider removal** - `app remove` removes every registry entry under the provider namespace even when no lock receipt exists, so a hand-declared provider leaves no stale island behind.
- **Single-line registry** - `propertySpans` stopped the last property's value scan at the object's closing brace, not one byte past it. A one-line `AppIslands.jsx` previously lost its `}` when an island was removed, and the next add refused with "the islands object has no closing brace".
- **Receipts** - `tests/providers.test.cjs` 26/26 (adds hand-declared source refresh and removal cases, both exercising the single-line registry); `changelog.d/t393-core-f3tvr.md`.

## 2026-12-27 - post-merge pass: full island receipts in the provider gate (T394-CORE-BZGRT)

- **Gate receipt** - `check-integrations` no longer compares only island ids. It derives the expected `{ id, name, importFrom }` from the resolved descriptor and compares the lock's full receipt, so a lock that still points at an old provider source fails by name instead of passing on an unchanged id.
- **Receipts** - `tests/check-integrations.test.cjs` 10/10 (adds the wrong-import-path case); `changelog.d/t394-core-bzgrt.md`.

## 2026-12-27 - re-vendor backstruct and keep the copy learning (T395-CORE-VP7VZ)

- **Found** - `bin/backstruct.mjs` was a seven-gate fossil: it had no `rename`/`key`/`alias` field rules, so `npm run back` printed PASS over `lane-default` and `routes-derive`, two `kind: "key"` moves the current grammar refuses for having no `migration`.
- **Fix** - re-vendored from backstruct 1.1.0, gave both entries the migration (`lib/update.mjs`, which reads the old workflow lane and route block), and added a test that requires a vendored field rule for every `kind` this repo's `back.json` declares.
- **Battery receipt** - moved the entry out of `CHANGELOG.md`'s `[Unreleased]` into `changelog.d/t395-core-vp7vz.md` after CI refused a `###` section in `[Unreleased]`; `node bin/backstruct.mjs check` and `node --test tests/backstruct.test.cjs` pass.

## 2026-12-27 - 1.11.0 content refresh, crosslinks, and release cut (T396-CORE-MCX1A)

- **Root README** - the public surfaces are now explicit at the top (website, docs, npm, Creadev.org); the Status line moves to 1.11.0 with the app-shape and hardening summary; the box table names the eight site verbs, the factory seam, the provider gates, and the external-app root/apps shape.
- **Web** - the nav vocabulary adds Docs beside npm, so the header, drawer, and footer all crosslink to the docs; the landing gains the `app` verb and the `blocks` factory seam, and the README/header order follows.
- **Docs** - the index carries a `New in 1.11` section with the app root, `web.apps`, provider, and factory coverage; the docs header links back to the website; theme/connectors/release-lanes frontmatter names 1.11.0; `announcing-v1.11.0.md` and its live index row land with the release.
- **Release** - root and web versions move to 1.11.0; `coreforge release cut 1.11.0 --date 2026-12-27` folded 26 fragments into the dated changelog; template refresh and `update --adopt` record the receipt at 1.11.0.
- **Receipts** - `npm test` 1064 pass / 0 fail; `npm run check` PASS; `npm run lint:docs` 45 pages PASS; doctor 53 gates, 1 skipped, 0 fail; web build 7/7 pages, 8 baked pages with the static 404.

## 2026-12-27 - template path fix and 1.11.1 patch release (T397-CORE-86RK8)

- **Found while auditing the post-1.11.0 template** - a stamped `docs/what.md` said "the tier table lives in `bin/acme.mjs`", a path no stamp writes. The tokenizer protected CLI verbs and dotted provider contracts (the #521 fix) but not the tool's own `coreforge.mjs` binary.
- **Fix** - `lib/template.mjs` protects `coreforge.mjs`; `web/src/shared/what.md` says the tier table lives in the tool's `bin/coreforge.mjs`; the template test stamps a site and refuses an adopter name in that path.
- **Release** - 1.11.1 is the patch for both template-contract fixes: `changelog.d/` held the app namespace fix from #521 plus this one, `release cut 1.11.1 --date 2026-12-27` folded them into `[1.11.1]`, root/web manifests and locks bumped, README Status moved to 1.11.1, docs versions and the v1.11.1 release post/index row landed, template refreshed, and the receipt re-adopted at 1.11.1.
- **Receipts** - `npm test` 1064 pass / 0 fail; `npm run check` PASS; `npm run lint:docs` over 46 pages PASS; web build 7/7 pages and 8 baked pages clean; `coreforge doctor` PASS.

## 2026-12-27 - close the railyard migration guard findings (T398-CORE-P3MHY)

- **Test reach** - `check-test-reach` now reads a bare `node scripts/x.test.cjs` step as a runner when the positional target names a test file or test glob. It ignores flags and `-e`/`-p` code, and a helper script alone still contributes no reach. The fixture proves a bare-node step clears its file while the unrelated Python sidecar stays red.
- **Docs links** - `check-docs-links` accepts `{{ site.baseurl }}/path` (with an optional fragment, query, or title) and validates the path against the permalink table. It no longer sends the author to hardcode a deploy path in prose; a missing target is still `BROKEN (bad permalink)`.
- **Adopter packs doc** - `packs/README.md` scopes the `coreforge-ledger` theme and `coreforge-preset-*` recipes to the shell's own tree, and uses `create --preset <name>` / `--theme <pack>` in the generic example. The template test refuses an adopter copy that claims the shell's pack list.
- **Receipts** - `npm test` 1068 pass / 0 fail; `npm run check` PASS; `npm run lint:docs` over 46 pages PASS; web build 7/7 pages and 8 baked pages clean; `coreforge doctor` PASS. No tag or publish was made for this pass.

## 2026-12-28 - 1.11.2 shipped and its lane died on a stray `fi`; 1.11.3 (T399-CORE-D66QT)

- **What happened** - 1.11.2 landed on npm, then its own publish step hit an orphaned `fi` (left behind when the verdict chain was replaced in the shell fragment only). Bash parses an if-block when it reaches it, so the cut completed first: the job red, release + verify skipped, and a served version with no release object.
- **The recovery** - release notes from `lib/release-notes.cjs`, `gh release create v1.11.2 --verify-tag`, the tarball the registry serves attached as the asset, then both `verify-release` legs: npm PASS, gh PASS (source tarball == git archive of `7cbe1f1`, asset sha512 == registry integrity).
- **The coverage gap** - the state test ran only the adopter flavor, because that is where the dist-tag and access branches live. It now runs `bash -n` over both rendered steps and drives published/tombstoned/free through the shell flavor too.

### 1.11.3 and the family re-render - closed out

- **1.11.3 shipped green end to end**: run `52369405423` - npm (`coreforge@1.11.3 -> dist-tag latest`), release, verify all pass; `verify-release` PASS on identity, asset sha512 == registry integrity, and the GH source tarball == `git archive` of the tag.
- **1.11.2** was backfilled: release object cut from `lib/release-notes.cjs` notes, the registry's own tarball attached, both `verify-release` legs PASS against `7cbe1f1`.
- **Adopters re-rendered** on coreforge 1.11.3: timestruct PR #17 (lane + `packs/README.md`, receipt), appstruct PR #116 (same), both merged with a green battery.
- **Deps**: #530 (js-yaml 5.6.1) merged; #531 closed in favor of #534, which carries the same `/web` bumps plus the `npm run template` re-render `template:check` needs - a template is a render of `web/package.json`, so the bump moves both or the gate reds.
- **Lesson recorded** in AGENTS.md house rule 5: a rendered lane step is code that ships, so the battery parses it in both flavors.

## 2026-12-28 - `release cut` reads the tree (T400-CORE-7FMN6)

Found while cutting `mycelium-db` 0.5.1 with 1.11.3: the fold worked, the advice after it did not, and nothing in the battery noticed that the fold had staled the adopter's own derived data.

- **The advice was the dogfood's list for every tree**: `still to do in one commit: bump package.json + web/package.json and the README status line, refresh the receipt (npm run template && coreforge update --adopt)`. On mycelium three of those four are wrong: `scripts/check_release.py:89` fails a version in `web/package.json` (`web/package.json must not carry a product version`), `check_docs.py` rejects a release-version literal outside `CHANGELOG.md`/`labs/TASKS.md`/`labs/DECISIONS.md`/`labs/reports/`, and there is no `template` script. Following the advice reds the adopter's own gate.
- **It is read from the tree now** (`releaseRemainder`): `web/package.json` is named only when that file carries a `version`, the README status line only when `README.md` has one, the receipt step only when the tree has it (`npm run template` when the script exists, `coreforge update --adopt` when a `MANIFEST.md` does).
- **A fold stales whatever reads CHANGELOG.md, and only the adopter knew**: the 0.5.1 fold staled `web/src/data/releases.json` (its own `releases:check` caught it) and both live-frame copies that carry the ledger sha256. `coreforge check` was green (`HEAD: PASS`, `SHIPPED: PASS`) and `doctor` reported 52 gates, 0 fail, on that tree while `tests/test_live_frame.py` was red across six CI jobs (mycelium run `52408916909`). So the tree declares the steps: `release.afterCut: [...]` in `site.config.js`, the cut names them, `--run-after-cut` runs them, and a failing step exits 1 with the fold already on disk.
- **`--dry-run`**: prints the section it would write and touches nothing, so an eleven-fragment fold can be read before the file changes. `lib/changelog-fragments.cjs` `cut()` takes `dryRun` and returns the rendered text instead of writing and consuming.
- **Tests**: `tests/changelog-fragments.test.cjs` 31 pass, 0 fail. New: the dogfood shape keeps its full advice, the one-version-truth shape drops `web/package.json` and the README phrase, `release.afterCut` is named, `--run-after-cut` runs a step and fails on a non-zero one, `--dry-run` writes nothing and consumes no fragment. The old exact-line assertion was replaced by the fixture's own shape.
- **Docs**: `docs/shell-cli.md` release-verbs row carries the flags and the `afterCut` contract.
