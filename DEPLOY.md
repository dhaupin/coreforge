# DEPLOY.md - the deploy + release runbook

The setup: **static sites** (a landing shell, a docs rig, and room for more) plus an optional npm package, all deployable with the workflows this rig ships. The box contents live in [README.md](./README.md); agent conventions live in [AGENTS.md](./AGENTS.md); version bumps are logged in [CHANGELOG.md](./CHANGELOG.md). Nothing here needs a database, a key, or a server - the rig's shell is static all the way out.

Links: [site](https://coreforge.creadev.org) · [docs](https://docs.creadev.org/coreforge) · [npm](https://www.npmjs.com/package/coreforge) · [Creadev.org](https://creadev.org).

## 1. The landing (`web/`, prestruct)

The build command is `prestruct build` (via `npm run build --prefix web`); it compiles/URLs the app graph, prerenders **every route** into `web/dist/<route>/index.html`, and injects the brand meta from `web/ssr.config.js`. Whatever static host serves `dist/` per-path with 404 -> the prerendered `404.html` will run it as-is (Cloudflare Pages is the family default - `web/public/_headers` and `_redirects` ship the CSP and the do-NOT-SPA-fallback wisdom).

The settings below are the shell's landing. An app that brings its own web half sets `web.mode: 'external'` and names its own root and output - see [An app whose web half is the product](#an-app-whose-web-half-is-the-product-webmode-external).

### Cloudflare Pages project settings

Set these exactly; Cloudflare is case-sensitive and `Web` is not `web`:

| Setting | Value |
| --- | --- |
| Root directory | `web` |
| Build command | `npm run build` |
| Build output directory | `dist` |

A capital `W` fails before the build starts (`Cannot find cwd: /opt/buildhome/repo/Web`). If you prefer a repo-root build, leave the root empty and use `npm run build --prefix web` with `web/dist` as the output; the two configurations are not interchangeable.

Healthy = the build's last line reads `N/N pages rendered` with N equal to your routes, and no `screen/style` bloat errors. That is the same gate the family's CI runs.

### The static profile (no client bundle)

`coreforge create --preset coreforge-preset-static` stamps the same shell with one difference: the build ships the prerendered HTML and no client runtime. The identity file carries `profile: 'static'`, the `web/ssr.config.js` adapter turns that into prestruct's `hydrate: false`, and the emitted pages carry no `<script type="module">` and no `modulepreload` - the bundle those tags named is deleted from `dist/assets`, while the stylesheet and the site's own `theme-boot.js` stay. `coreforge check` proves it after the fact: the `static-profile` gate reads the built output and refuses a client entry, a bundle, or a `<pre-island>` placeholder nothing can mount.

The trade-off, stated rather than hidden: every navigation is a full page load, there are no SPA transitions, and islands do not run. Choose it for content that is read rather than operated on - marketing pages, docs, a generated viewer - where the 466 KB a content page used to carry bought nothing. The other profiles are unchanged: they still hydrate, and their `ssr.config.js` does not carry the key at all.

The mode belongs to the engine (`prestruct build --static`, or `hydrate: false`). A site whose pinned prestruct predates it builds the bundle and the `static-profile` gate fails the check - that is the signal to move the pin, not to ship the payload.

### Typography (the face ships; the pack names it)

The shell ships one typeface so the display type is the same on every machine: `web/public/fonts/inter-var-latin.woff2` (Inter Variable, latin subset, ~48 KB, SIL OFL - the licence is `OFL.txt` beside it), declared with `@font-face` in `web/src/styles.css` and preloaded in `web/index.html`. The docs lane carries its own copy under `docs/assets/fonts/` and declares it in the layout with `relative_url`, because the docs deploy on their own host and a root-absolute `/fonts/` path would 404 on a project-pages mount; a test keeps the two copies byte-identical.

The pack owns the *names*: `--font-sans`, `--font-display` (defaults to `--font-sans`) and `--font-mono`, plus `--leading-display` for headline leading. The layout writes no stack of its own, and `theme:check` now refuses a pack that drops a face token the layout reads. To rebrand the type, swap the pack's `--font-display` and ship your own file beside the shell's - do not edit the layout. Display weights sit at 620-640 with `-0.02em` to `-0.03em` tracking and `text-wrap: balance`; 800 was the old lander weight and reads as a slab at hero size.

### An app whose web half is the product (`web.mode: 'external'`)

Some adopters are not landing pages. An app ships `src/App.tsx` and a layout, hash routes beside prerendered public routes, its own `ssr.config.js` (an `appLayoutPath`, a JSON-LD builder), a service worker bundled after the build, and edge functions. Replacing that shell with the landing rig is not a migration, it is a rewrite.

`web: { mode: 'external' }` in `site.config.js` is the switch (issue #464):

```js
web: {
  mode: 'external',   // default 'shell'
},
```

An app that is not under `web/` names its own root (issue #477):

```js
web: {
  mode: 'external',
  root: '.',                              // default 'web'
  dist: 'dist',                           // default '<root>/dist'
  build: 'build',                         // npm script; default 'build:web' at the repo root
  identityView: 'src/lib/site.config.ts', // default '<root>/src/site.config.js'; false skips it
  tokens: 'src/themes/active.css',        // default '<root>/src/themes/active.css'; false skips it
},
```

With no `root` and no `build`, the shell runs `npm run build:web` at the repo root exactly as every pre-477 stamp did, and `dist` stays `web/dist`. Naming a `root` (including `.`) runs `build` in that directory unless `build` names another script, and the output audits read its `dist`. Explicit `dist`, `identityView` and `tokens` are relative to that `root`, the same frame as their defaults: a nested app at `app/` with `dist: 'out'` writes `app/out`.

In the Pages project, set **Root directory** to `web.root` (leave it empty for `.`), **Build output directory** to `web.dist` relative to that root (`dist`, or `web/dist` when no root is named), and **Build command** to `npm run <web.build>` when `web.build` is set, `npm run build` when only `root` is set, or `npm run build:web` with an empty root when neither is named.

Every path must stay inside the tree: an absolute path or a `..` segment is refused by name, `root: '.'` is the one root spelling allowed, and `dist`, `identityView` and `tokens` must name something below it. `web.root` must already exist as a directory - `sync` refuses before creating it - `identityView` must name a JS/TS module and `tokens` a `.css` file. `build` is a plain npm script name (letters, digits, `: . _ -`), so nothing in the identity can smuggle shell syntax into the build command. `sync` also refuses to overwrite a file at a configured `identityView`/`tokens` path unless the file carries its generated banner - pointing either at an app's own config is a refusal, not a silent replacement. Changing a view path leaves the old generated file in place; delete it when you move the path.

| the shell keeps | the app owns |
| --- | --- |
| the identity (`site.config.js`, `sync`, the gates that read it) | `<root>/src` - the entry, the layout, the routes (`web/src` by default, `src` for a root app) |
| the docs lane (`docs/`, the Jekyll rig, the shared pages) | `<root>/index.html` |
| the publish and release lanes | `<root>/vite.config.*` |
| `coreforge build`'s lifecycle and the output audits | `<root>/ssr.config.js` - the app's adapter |
| `<root>/src/site.config.js` and `<root>/src/themes/active.css` (generated; the app imports both, and `identityView`/`tokens` move them) | the paper token, the no-flash boot, the webmanifest |
| | `functions/`, `migrations/`, the service worker |

What changes, all of it covered by `tests/web-external.test.cjs`, `tests/web-root.test.cjs` and `tests/web-apps.test.cjs`:

- **`coreforge update` never reports a conflict for the app's web files.** The template walk skips every `<root>` path the shell did not generate, and the receipt drops the rows it used to claim. A root-level app's `index.html`, `src/`, `vite.config.*`, `ssr.config.js`, `functions/` and `migrations/` classify as the site's. `needs:` is silent too - the seam list is derived from the shell's import graph, which cannot describe an entry it has never seen.
- **`sync` stops writing the shell's web projections** (`<root>/src/theme-paper.js`, `<root>/public/theme-boot.js`, `<root>/public/site.webmanifest`) and keeps writing the identity view and the token projection the app imports, at `identityView` and `tokens` or their defaults. `sync --check` agrees, so an app's own paper file is not called drift.
- **`coreforge check` skips the web-source gates** and says so on its own line: `web.mode is external - the web-source gates are skipped (the site owns its entry, layout and routes; web root <root>, dist <dist>); the identity, docs and output gates run against <dist>`. The token, contrast, theme-parity, theme-boot, a11y, forms, media, overlays, feedback, tooltip, icons, layout, mount and brand-census gates grade a layout the shell cannot see; the identity, docs, nav, meta, lock and output gates still apply, with `--dist` set from the identity, and the route-registry gate runs only when the shell's own `web/src/pages/routes.jsx` is there. The profile gate still rejects an unknown profile, but it does not require the external app to duplicate the shell's `/`, `/terms` and `/privacy` routes in `site.config.js` - those routes live in the app's own `ssr.config.js`. A tree that sets `docs.enabled: false` keeps its own docs rig (or none): `check-nav` does not grade its `docs/_data/nav.yml` against coreforge's permalinks, and `update` does not add the coreforge docs workflow back. The shipped leg reads the app's `poststruct.config.js` or `.mjs` as well as `.json` and preserves its `checks`, `packs`, `language.textDirs`, `scope.is404` and `maxWarnings`; a JS config (Gistory and Vant both ship one) is the tree's authoritative audit contract, not a reason to fall back to the shell defaults.
- **`coreforge build` runs each app's own script in its own root**, then `build.postbuild` once (where a service worker is bundled over the `public/` copy), then the head and shipped-tree audits per declared `dist`, so every surface is held to the family's page contract.

The two single-root shapes that convert cleanly today are the root app and the nested app:

```js
// Gistory-style: the app is the repo root.
web: { mode: 'external', root: '.', dist: 'dist', build: 'build', identityView: false, tokens: false }
```

```js
// Dashboard-style: one app inside the shell's web/ tree.
web: { mode: 'external', root: 'web/dashboard', dist: 'dist', build: 'build', identityView: false, tokens: false }
```

Use `false` for a view the app does not import. Leaving `identityView` or `tokens` unset makes `sync` write the default projection under the app root; that is right only for an app that imports it, and `sync` refuses to overwrite an existing file it did not generate.

An app that ships more than one built surface under one identity (Vant has a dashboard, a home page and a relay) names the fleet instead of one root (Vant #816):

```js
web: {
  mode: 'external',
  apps: [
    { name: 'dashboard', root: 'web/dashboard', build: 'build', identityView: false, tokens: false },
    { name: 'home', root: 'web/home', build: 'build', identityView: false, tokens: false },
    { name: 'relay', root: 'web/relay', build: 'build', identityView: false, tokens: false },
  ],
},
```

Each entry takes the same `root`, `dist`, `build`, `identityView` and `tokens` as the single-app form; `root` is required, `dist` defaults to `<root>/dist`, `build` to `build` in that root, and the view paths follow `identityView`/`tokens` with their usual defaults. `web.apps` cannot be combined with a top-level `web.root`, `web.dist`, `web.build`, `web.identityView` or `web.tokens` - put every field in the entry it belongs to. Duplicate roots, overlapping roots and duplicate dists are refused by name, and every root must already exist.

A fleet is one identity and one docs/release lane with several outputs: `sync` writes the identity and token views for every app that asks (shared paths are deduped), `build` runs each app's script in its own root and audits every declared `dist`, and `check` runs the head, shipped, performance and static-profile gates once per dist and the lock gate over every app's manifest/lock pair. The skip line names the whole fleet (`web apps web/dashboard -> web/dashboard/dist, web/home -> ...`) instead of one root. `update` leaves every app root alone, including the root app's `index.html` and `src/` and every nested `web/<name>/` tree. A Pages project still serves one output: point each surface's project at its own root and build, while coreforge holds them to the same identity and audits all of them.

`create` always stamps `mode: 'shell'`: the switch exists for an app that **already** has a web half. Flip it, set the root fields, run `coreforge sync`, and let `update --adopt` take the baseline receipt.

### When your output is generated elsewhere

The rig assumes the shell builds `web/` into `web/dist`. If a generator outside the shell owns the output (a Python script, a Rust or Go binary, an SSG the family does not ship), two things change and nothing else does.

Cloudflare Pages: leave the build command empty, set the build output directory to the committed output dir (usually `web`), and leave the root empty so Pages serves the repo as-is. Pages does not run your generator - the output is committed, so the deploy is a push, and the build minutes go to your CI instead.

The drift gate is what replaces "the build is the build": run the generator and refuse a tree that disagrees with its source.

```bash
python -m <your.generator>
git diff --exit-code -- web
```

If that diff is noisy, the generator is nondeterministic (timestamps, absolute paths, hash-ordered JSON) - fix the generator rather than skipping the gate, because the committed bytes are the deploy.

The audits need no shell, so they read your output directly. Both take `--root` and `--dist`; `--dist` is relative to `--root`, absolute paths work, and it defaults to the tree's configured `web.dist` (`web/dist` for a shell tree).

```bash
node node_modules/coreforge/lib/gates/check-head.cjs --root . --dist web
node node_modules/coreforge/lib/gates/check-shipped.cjs --root . --dist web
```

`check-head` proves the baked head is still a head (no comment swallowed the `</head>` prestruct anchors at). `check-shipped` hands the tree to poststruct, which grades the bytes that shipped: the skip link, one h1, the canonical, the JSON-LD, the og tags, and the prose voice pack. A finding is a refusal, so run both on the same commit that commits the output.

Two checks no gate can make for you, because only you know what your generator is supposed to emit - the host's two special files, and a path leak from a build that ran on someone else's machine:

```bash
test -f web/index.html && test -f web/404.html
! grep -rInE 'file://|/Users/|/home/[a-z]' web
```

What this mode deliberately does not give you: `create` and `update` (there is no stamp, so there is nothing to stamp or update), the shell gates (`check-theme-parity`, `check-brand-census`, the docs gates - they read `site.config.js`, the theme pack, or a Jekyll tree), and `coreforge build` as a generator driver (it runs the shell's `npm run build:web`; call your generator and then the two audits above). Two files worth copying by hand if you want them: `web/public/_headers` (CSP, HSTS, nosniff, frame denial) and `web/public/_redirects` (the no-SPA-fallback rule, with the loop it prevents written beside it).

**Brand art ships as a neutral placeholder.** The icon (`web/public/icon.svg` + the PNG ladder), the OG card (`web/public/og-image.png`), the docs icon (`docs/icon.svg`), and `web/scripts/brand-mark.json` are placeholders - the shell's own mark is never stamped. Replace them with your own art:

```bash
cd web && npm install --no-save sharp potrace @resvg/resvg-js
node scripts/adopt-icons.mjs --art public/brand/logo.png   # trace your art -> icon ladder
node scripts/og-image.mjs                                  # redraw the OG card from brand-mark.json
```

The old card and icons are only placeholder bytes; `template:check` guarantees they are never the shell's own.

### Styling your content: two layers, and a container

`web/src/content.css` is the **base content layer**: element defaults for `pre`, `code`, `table`, `ul`, `p`, `a`, `blockquote`, and `hr`, so semantic HTML an adopter brings reads correctly with no classes. It is imported once, after the layout, and every selector sits in `:where()` - specificity 0,0,0. A site that already styles an element wins by default, with no `!important` and no reset; a site that wants none of it deletes the import. The docs lane reads a generated copy (`docs/assets/content.css`), so one source paints both surfaces, and `check-tokens` holds the layer to the same token-only standard as the layout.

`styles.css` and `pages.css` carry the **primitives**: `.wrap`, `.hero`, `.section`, `.grid`, `.card`, `.btn`, `.code`, `.highlight`. Use them when you want the shell's look; the content layer is what you get when you don't ask.

The container is not optional. `AppLayout` renders page children as-is, so a page that does not open with `<div className="wrap">` runs edge to edge - a 960px column of text at 0px inset. The shell's own pages each open with `.wrap`; do the same, or the padding you expect will not be there.

## 2. The docs (`docs/`, Jekyll + pagefind)

### The docs footer and heading anchors

The footer's "Edit this page" link is derived, not written: `sync` puts `edit_url` in `docs/_config.yml` from `site.repo` plus `/edit/main/docs` (Jekyll's `page.path` is relative to the docs source, so the prefix is what keeps GitHub from opening a 404), and the layout renders the link only when that value exists - a docs-only tree with no repo shows nothing rather than a dead link.

"Last updated" is optional by design. Drop a `docs/_data/updated.yml` mapping page paths to dates (`index.md: 2026-12-05`) and the layout prints it beside the edit link; with no data file it prints nothing. That keeps the date the author's, not the build's - `site.time` would say every page changed on every deploy.

Headings get a copyable `#` anchor on hover. The layout's script only touches `h2[id]` and `h3[id]`, so a heading without an id is left alone instead of getting a dead link.

### Where the docs live: three shapes, one rule

`docs.host`, `docs.baseurl` and `docs.url` are three fields because the docs lane has three legitimate homes, and `docs.url` is what the footer and the nav link render:

| shape | host | baseurl | url |
| --- | --- | --- | --- |
| subdomain | `https://docs.acme.dev` | `/` | `https://docs.acme.dev` |
| same origin | `https://acme.dev` | `/docs` | `https://acme.dev/docs` |
| separate host + path | `https://docs.example.org` | `/acme` | `https://docs.example.org/acme` |

The rule is `url === host + baseurl` (trailing slashes ignored), and `check-docs-url` enforces it - a footer link to a host nobody checked is exactly the bug the gate exists for. `create` takes `--docsHost`, `--docsBaseurl` and `--docsUrl`; without them it assumes `docs.<domain>`, which is only the first shape. A Pages org domain (`https://docs.example.org/<repo>`) is the third, and the gate reports the unfamiliar host as a note rather than a failure.

GitHub Pages territory: `.github/workflows/docs-deploy.yml` is a thin caller of THE one docs lane (`dhaupin/freestruct`'s `.github/workflows/docs-lane.yml`), which runs gates -> Jekyll -> freestruct (pinned) -> pagefind -> Pages artifact upload. Set `site.config.js`'s `docs.host`, `docs.baseurl` and `docs.url` to YOUR deploy location FIRST, then run `coreforge sync`: `docs/_config.yml` is generated from them, and the layout composes canonical/OG/pagefind/logo paths from it. Without the pagefind index the search modal reports that honestly (it never pretends to search). The `paths:` filter fires on `docs/**`, `site.config.js`, `lib/sync.mjs` and the workflow itself; a landing-only edit still costs no docs deploy.

The docs lane is **one canonical reusable workflow**, owned by `dhaupin/freestruct` (`.github/workflows/docs-lane.yml`). It carries the runbook once - Jekyll, the hardened pagefind scrape, the pinned freestruct post-build layer, the optional crashtest dogfood campaign, the Pages artifact upload - with inputs (`docs-path` / `ruby-version` / `node-version` / `pagefind-version` / `freestruct-version` / `freestruct-cmd` / `strict` / `crashtest-ref`) and a `pagefind-version` output. Each repo keeps only a thin caller that sets its own inputs, permissions, concurrency group, and deploy job. A caller pins the lane by SHA: `uses: dhaupin/freestruct/.github/workflows/docs-lane.yml@<sha>`; the caller must grant `pages: write` + `id-token: write` for the deploy half.

This is the consolidation: `coreforge` used to ship its own fork (`docs-build.yml`), and the fork had already drifted from the lane (Ruby 3.2 vs 3.4, a pagefind `latest` scrape vs an npm pin). The fork is gone - the shell stamps a thin caller like every sibling. The lane absorbed the fork's receipts: `pagefind-version: latest` resolves through the hardened token-auth scrape, and the crashtest dogfood leg is now opt-in (empty `crashtest-ref` skips it), so a site without a `crashtest.config.js` can use the lane. The birth-gate checks the contract both ways (a local caller must point at a `workflow_call` file, and a reusable file must be called).

## 3. The staging branch (issue #30)

`staging` is a **permanent integration branch**: work branches off it, PRs target it, and promotion to `main` is the only path out. The full pattern (with the proof behind each rule) is dhaupin/poststruct#32; the short version:

1. **CI covers staging as well as main** - `test.yml` pushes on both `main` and `staging`, so a red battery red-lights the integration branch before a promotion, not after.
2. **Any deploy job is gated to `main`.** `docs-deploy.yml` now builds on `staging` too (a docs change that breaks the build should fail there), but its `deploy` job carries `if: github.ref == 'refs/heads/main'`. This is the trap point: once `staging` is in a trigger list, the trigger no longer keeps its content out of production - the job guard does.
3. **After every promotion, fast-forward staging to main.** The `staging-ff-sync` workflow does this on a push to `main`; the manual equivalent is:
   ```bash
   git push origin origin/main:staging     # ff, non-destructive
   ```
   A merge-commit promotion puts a commit on `main` that `staging` lacks, so the two drift by one on **every** promotion even when the flow is followed exactly. The sync is a required step, not a repair. (Promoting by fast-forward instead removes the drift entirely - only viable if nothing ever lands on `main` directly.)

## 4. Release (npm + GitHub release)

The Version protocol (also in [AGENTS.md](./AGENTS.md)): bump `package.json` + `web/package.json` in the SAME commit as `coreforge release cut X.Y.Z` (which folds the `changelog.d/` fragments into the dated section of [CHANGELOG.md](./CHANGELOG.md)) -> commit -> tag `vX.Y.Z` -> push the tag. `.github/workflows/publish.yml` publishes to npm via Trusted Publishing (OIDC): no `NPM_TOKEN` secret involved, provenance signed.

- One-time setup per account: link your npm package to the repo under npmjs.com -> package Settings -> Publishing access (or npm trusted publishing config) - the OIDC flow needs that mapping to mint credentials.
- **Allow direct publishing, not just staging.** The lane runs `npm publish`, and a trusted publisher created after 2026-09-03 permits only `npm stage publish` unless you say otherwise: tick `npm publish` under **Allowed actions** in the web form, or pass `--allow-publish` on the CLI. A registration without it refuses the lane at the first cut.
  ```bash
  npm trust github <pkg> --file publish.yml --repo <owner>/<repo> --allow-publish --yes
  ```
  Three things that bite in this order: the package must already exist on the registry (`npm trust` refuses otherwise, so the first publish is manual), the CLI needs npm >= 11.15.0 and 2FA on the account (the web form allows up to 10 packages, the CLI one per call), and npm does **not** verify the configuration when it saves - a typo in the workflow filename fails at publish time, not at registration. A monorepo is a loop with `--yes` and about two seconds between calls.
- **Rehearse before the tag, and know what the rehearsal proves.** `gh workflow run publish.yml -f mode=dry-run` builds, packs, and runs the gates, then stops before any registry call. It is a manual pre-cut step, not a PR trigger: the lane's resolve leg needs a tag (or a declared package on a manual run), and on `pull_request` `github.ref_name` is `123/merge`, so the resolve refuses before the dry-run branch is reached. The PR-time rehearsal is the stamped battery's `build:lib` + `release:check` arms, which cover the typecheck, the receipts, the dist, and the tarball. Neither proves what a dry-run cannot: auth (it skips the publish, so it says nothing about OIDC, the trusted publisher's allowed actions, or a token that should not exist), a version that is already taken (that check is `npm view` at cut time, which is the right place), or that the tarball installs (pack proves contents, not that `exports` resolve under `node_modules`). The first manual publish is still the only proof of the last one.
- If a run fails, re-run the failed jobs: `gh run rerun <run-id> --failed`. The publish job is idempotent (it skips a version the registry already has), and the release job re-attaches the same artifact. To re-judge a cut that already landed, dispatch the verify-only ladder: `gh workflow run publish.yml -f mode=verify-only`.

### One tag, several registries

`site.config.js` declares where the tree publishes (`release.publishers`), and `coreforge publish declare` writes the lane that matches: the declaration and the workflow move together or neither does. Four rules hold the ladder, and each one is a cut that used to die on the tag:

- **npm is declared first, in every lane.** The tag == version gate lives in the npm job and every other publisher waits for it. A set that omits npm gets it added, and `create` prints that line rather than widening the request in silence.
- **No publisher, no lane.** A stamp with no `--publishes` declares `release.publishers: []` and ships **no** `publish.yml`; the other lanes (test, docs-deploy, staging fast-forward) still land. `coreforge publish declare --publishes npm` renders the lane when the tree decides to cut - remove `"private": true` from `package.json` in the same step, then the declaration and the workflow still move together. This is what the CLI's own refusal always said ("drop `--publishes` to stamp without a lane") and what the template did not do: it shipped an npm lane to every three-page site, and the lane could only fail at the cut (a website is `"private": true`, and npm refuses a private package).
- **Declaring npm asks to publish, so the manifest follows.** A tree that does declare npm gets `"private": true` removed at stamp time (DEPLOY's release runbook is where a hand-edit used to be required); a tree that declares nothing stays private, with no lane to trip over.
- **The two halves are switches, not site types.** `--docs-only` (profile `docs`) turns the web half off; `docs.enabled: false` turns the docs half off, and any profile may set it - a landing tree with no docs lane is `profile: 'landing'` + `docs: { enabled: false }` + `docs/` removed + `coreforge sync`. `create` stamps both halves, so that shape arrives by editing the config and deleting `docs/` (the `update` lane will not write it back). The retired `app` profile was this switch spelled as a type.
- **The package name is the slug, not the display name.** npm validates it at publish time, after the tag exists: `--name "Vant OS"` used to stamp `"name": "Vant OS"` and the cut died with `Invalid name`. `package.json` carries `vant-os` now, or the package name from a bare `--npm` answer (`--npm @vant/os`); a name that slugs to nothing (no latin characters) is refused before a file is written.
- **A qualified publisher ships its own job.** `pypi:native` (maturin wheels) needs `lib/publish/lane/jobs/pypi.native.adopter.yml` in the tree, and that job uploads its artifact under its own name: one workflow run cannot hold two artifacts under one name, and the second upload is a 409.
- **Docker Hub is the one registry that needs a stored credential.** It has no OIDC trusted publishing, so declaring `docker` means setting `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` (an access token with read/write on the repository) as repository secrets, plus a `Dockerfile` at the root - the gate refuses the declaration without it, and the lane fails closed by name when a secret is missing. The image is `<namespace>/<package name>`, where the namespace is `DOCKERHUB_USERNAME` unless the `DOCKERHUB_ORG` repository variable names an organization (an org owns the repository while a user authenticates to it, so `docker login -u dhaupin` pushes `creadev/<repo>`), pushed as `<version>` and `latest`, and the job's proof compares the manifest digest the registry serves against the digest the push minted: a repointed tag fails the cut, not a user's `docker pull`. The digest rides `image-digest.txt` onto the release.
### Channels: what a version means

There is no channel knob. A version's own shape decides, in all four places at once, and every one of them derives it the same way:

| version | npm dist-tag | docker tag | GH release | `npm i` / `docker pull` |
|---|---|---|---|---|
| `1.2.0` | `latest` | `1.2.0` + `latest` | normal | serves 1.2.0 |
| `1.2.0-alpha.1` | `next` | `1.2.0-alpha.1` only | `--prerelease` | still serves the last release |

A prerelease that landed on `latest` would be served to every plain install, and a prerelease that moved the image's `latest` would do the same to every `docker pull`; a prerelease published as a normal GH release becomes the repository's "Latest". `verify-release` checks the npm side (it reads the dist-tag it wrote) and the GH side (the release's `prerelease` flag must match the version), so a cut that lands in the wrong channel reds the ladder instead of drifting.

To ship a prerelease to users: `npm i <pkg>@next`, or `docker pull <account>/<pkg>:<version>`. To promote it, cut the release version - that is the whole promotion step, and it needs no retagging.

### One tree, more than one package

A tree that ships a server plus a dashboard has two packages and two versions, so a single tag cannot name both. `release.packages` declares them and the lane resolves the tag at run time:

```js
release: {
  publishers: ['npm', 'docker'],
  packages: [{ dir: '.' }, { dir: 'web/dashboard', docker: false }],
}
```

- **One tag names one package.** `v0.8.6` is the root package; `vant-dashboard@0.1.0-alpha.1` is a nested one. The resolve step reads each declared `package.json`, matches the pushed tag, and refuses a tag that names none or two - by name, before anything builds. Nothing is copied into the lane, so the resolution cannot drift from the packages it reads.
- **`docker: false` is how a package ships no image.** Declared otherwise, a package needs a `Dockerfile` in its own dir and the gate refuses the declaration without it. The image job runs only for the package the tag named, so a dashboard cut never touches Docker Hub.
- **A prerelease publishes under `next`.** `0.1.0-alpha.1` sent to `latest` would serve an alpha to every plain `npm install`; the lane derives the dist-tag from the version and `verify-release` reads the same tag back.
- **Every run step carries the resolved package dir**, so `npm ci`, `npm pack`, the proof, and the release notes all judge the package the tag named. The directory rides the steps, not the job's `defaults.run`: a job default may not read a step's output, and GitHub refuses the whole file when it tries. `publish declare --check` still compares the lane byte for byte, so a hand edit is still refused.
- **npm and docker read `packages`; pypi and crates do not yet.** Declaring both is refused by name rather than half-honoured - a tree with a wheel and a second package owns its own lane.

### Running just the lane (a la carte)

A tree that wants the release lane and nothing else - a product repo with its own web and docs, or a server that will never be a site - declares the same object in `release.config.json` and skips `site.config.js` entirely:

```json
{ "publishers": ["npm", "docker"], "packages": [{ "dir": "." }] }
```

`coreforge publish declare --publishes npm,docker .` creates that file and the lane in a repo that has a `package.json`; a freshly created declaration starts with `tagTrigger` armed, because a product repo's release is a tag. A tree with a `site.config.js` keeps its `release:` block authoritative and the JSON file is ignored - one tree, one declaration. The gates that need an identity (`nav`, `routes`, `brand-census`, ...) still need the site; the lane, `check-release-lane`, and `publish declare --check` do not - and `coreforge check` in a tree with no `site.config.js` now runs those and says it skipped the rest, instead of failing four gates about a file a product repo is not supposed to have. A tree that WAS stamped keeps the question: its `.coreforge/stamp.json` is the evidence it should have an identity, so a vanished `site.config.js` still reds.

A declaration is a promise the job keeps at cut time, so `publish declare` (and `create --publishes`) refuses a publisher whose manifest the tree does not carry - `docker` needs a `Dockerfile`, `pypi` a `pyproject.toml`, `crates` a `Cargo.toml`, `npm` a `package.json` - rather than rendering a lane that reds after another registry has already shipped. `check-release-lane` reads the same rule from whichever surface the tree declares in, so a hand-edited `release.config.json` is judged as strictly as a hand-edited `release:` block.

- **Every publisher proves its own bytes in its own job, and the release attaches what the jobs left behind** - the npm tarball, the sdist + wheel, the crate, the native wheels. A publisher that finds its version already served skips its publish (and its own proof, which would assert a publish that did not happen); the release still attaches the bytes this build made, and `verify` judges the registry and the release object.
### The cut, in order (the exact sequence)

Written down because the order is load-bearing: the receipt records the version it reads from `package.json`, and it hashes the template's bytes (a generated surface - `docs/why.md`, `docs/assets/*.css`, the rendered lane - hashes what `sync`/`declare` wrote instead, since the render is only one valid content), so a bump after the adopt or a template regeneration after the adopt leaves a receipt that lies and `check-stamp-receipt` reds the battery.

```bash
# 0. main == staging, battery green, the release's reason written under [Unreleased]
git checkout main && git pull --ff-only && npm test && npm run check

# 1. bump BOTH version surfaces (same commit)
#    package.json + web/package.json -> X.Y.Z

# 2. regenerate the template if any shell file changed since the last cut
npm run template

# 3. refresh the dogfood's own receipt - AFTER the bump and AFTER the template
node bin/coreforge.mjs update . --adopt
node bin/coreforge.mjs update . --check        # must print "up to date"

# 4. the prose the version owns
#    README Status line -> X.Y.Z
#    CHANGELOG: coreforge release cut X.Y.Z  (folds changelog.d/, dates the section,
#    leaves an empty [Unreleased] on top, consumes the fragments)
#    docs/discussions/announcing-vX.Y.Z.md + its row in docs/discussions/index.md

# 5. the gates, once more (prepublishOnly runs this set anyway)
npm test && npm run check && npm run lint:docs && npm run lint:pins && npm run check:pack
#    and the release body itself, which the release job is the first to read:
node lib/release-notes.cjs X.Y.Z > /tmp/notes.md   # refuses a fragment the section does not carry
#    That refusal is the one that arrives after the mint: 1.11.4 published, then the release job
#    stopped on a changelog.d/ fragment that had landed on staging while the release branch was cut
#    from main. Cutting the branch from staging and running this line keeps it before the tag.

# 6. ship the branch: PR -> staging -> merge -> PR -> main -> merge
#    (staging is a fast-forward mirror; never tag on a branch)

# 7. the owner gate
git tag vX.Y.Z && git push origin vX.Y.Z

# 8. the receipt, from the registry rather than the ledger row
npm view coreforge version && npm view coreforge time
#    the same trust ladder CI runs, by hand - the served tarball, then the release:
node lib/verify-release.cjs --npm --allow auto
node lib/verify-release.cjs --gh --tag vX.Y.Z --asset coreforge-X.Y.Z.tgz
#    then, in railyard: node scripts/check-npm-tracking.cjs --live
```

`--allow auto` derives the prefix exemptions from `package.json`'s `files`, which is what makes a hand-run agree with the lane (the lane passes the same flag). Before that, the list lived only inside the workflow's `run:` block: a hand-run without it reported this shell's own `packs/` as forbidden, and the copy in the lane had drifted to name five directories the tarball has never carried.

Two traps this sequence exists to close. **The announcement row's "live" column** is a claim about npm, so it reads `staged - not on npm yet` until step 8 confirms the version and `<date> on npm` after - the flip belongs in the same commit that first serves the version, because a marker left behind outlives the staging and then lies (the 1.10.0 row said `2026-12-19, this cut` while npm still served 1.9.0). **The sign-off after a cut** is the byte-identical comparison `verify-release` does (`--npm` against `--gh --tag`), because two tarballs that merely both install are not the same tarball.

- The workflow cuts the GitHub release from the tag itself: the body is extracted from the changelog's `[version]` section (an empty extraction refuses), and the asset is the tarball the publish job packed.

## 5. Local checks before any push

```bash
# the docs gates + liquid trap + theme parity (fast, pure node)
node --check lib/gates/*.cjs && node lib/gates/check-docs-frontmatter.cjs \
  && node lib/gates/check-docs-links.cjs && node lib/gates/check-docs-style.cjs \
  && node lib/gates/check-fiction-signatures.cjs && node lib/gates/check-jekyll-filters.cjs

# or just the full battery (what CI runs): npm test && npm run check && npm run lint:docs

# the shell, for real
npm install --prefix web && npm run build --prefix web
```

Docs builds are CI's job locally-optional (Jekyll is too much runtime to demand); the deploy workflow is the truth.

### Local docs preview without tainting the tree (issue #22)

**First, try the one-liner (issue #47).** The common case is a ruby that already exists (system or user) in a no-sudo sandbox, where `bundle install` dies:

```
Bundler::PermissionError: There was an error while trying to write to
`/var/lib/gems/<ver>/cache`.
```

Bundler defaulted its path to the SYSTEM gem dir even though a user gem dir is what is on `PATH`. No root needed - pin Bundler local to the repo:

```bash
cd docs
bundle config set --local path 'vendor/bundle'   # writes docs/.bundle/config
bundle install                                    # resolves into ./vendor/bundle, never the system dir
bundle exec jekyll build
```

`docs/vendor/` and `docs/.bundle/` are already gitignored, so this taints nothing. Reach for the full unpacked-ruby recipe below only when there is NO ruby on the box at all.

When you do want the Jekyll stack locally - and an agent sandbox with no sudo and no system Ruby will - run it out-of-tree so nothing lands in the repo (worked example: dhaupin/eyestruct@8a194ad, gitignore block ca2f62a). The shape, no root anywhere:

1. Unpack a prebuilt, platform-matched Ruby from the official ruby/ruby-builder releases into `$HOME` (e.g. `~/rubies`), never the repo. The release tag is the VERSION (`ruby-<ver>`, asset `ruby-<ver>-<os>-x64.tar.gz`); a `toolcache` tag 404s.
2. `libruby.so` lives in the unpacked lib tree: `LD_LIBRARY_PATH=~/rubies/x64/lib`.
3. The shipped gem/bundle/jekyll binstubs bake hostedtoolcache shebangs - shim each through the interpreter: `#!/bin/sh` + `exec ~/rubies/x64/bin/ruby ~/rubies/x64/bin/<tool> "$@"`.
4. `GEM_HOME`/`GEM_PATH` point at the unpacked gem dir (`lib/ruby/gems/<ver>.0`); RubyGems needs `RUBYLIB` to the stdlib + arch dirs when the prefix moves.
5. Bundler never writes into the repo: set `BUNDLE_PATH` outside it. This rig commits no `docs/Gemfile.lock` (CI resolves fresh).
6. Build from a scratch COPY of `docs/` (e.g. `/tmp/docs-preview`) - jekyll writes `_site` beside the source, so the copy carries every build product away from the tree.
7. Serve `_site` under the real baseurl (symlink `<webroot>/<baseurl>` to `_site`, then `python3 -m http.server`) so baseurl'd links resolve.

The root `.gitignore` already carries the belt-and-suspenders block (`docs/.bundle/`, `docs/vendor/`, `docs/_site/`, `docs/.jekyll-cache/`, `docs/.jekyll-metadata`, `docs/pagefind*`, `docs/Gemfile.lock`) so an accidental in-tree build taints nothing - including the products `npm run docs` drops beside the source.

## 6. The phone ship lane

`scripts/ship-from-download.cjs` stages a GitHub zip-extracted tree inside the Termux home and publishes it (the Termux recipe, scripted). It is family-reusable and product-agnostic - every sibling vendors the same bytes under its own `scripts/`:

```bash
NPM_TOKEN=<token> node scripts/ship-from-download.cjs \
  --target /storage/emulated/0/Download/coreforge-main/coreforge-main \
  --root ~/web/coreforge-main               [--dry-run] [--clean]
```

The repo's own `prepublishOnly` gate still rules; the ship script only gets the tree to the launchpad. Tested by `tests/ship-from-download.test.cjs`.

## 7. What is deliberately NOT in this runbook

- Pack publication, the pack lint lane, and SPEC receipts: packs are a family contract explained in [packs/README.md](./packs/README.md), not part of the shell's own deploy story.
- Server work: the rig has none. If your project needs a backend, that is a feature of YOUR project - the one edge case worth writing down (a bounded Pages Function) is documented below so you do not have to rediscover the routing rules.

### Edge functions: if your project needs one

The rig stamps a static site and no `functions/` directory, and it will not: a stamped function is shell-owned code that `update` would have to maintain forever, for a feature this rig says it does not have. If your project needs a tiny API at the edge, it is your project's code sitting beside the output, and these are the facts that bite:

- `functions/api/<name>.js` answers `/api/<name>`. Pages runs Functions ahead of static assets, so a function route shadows a file of the same path - name it under `/api/` and leave the pages alone.
- Write `_routes.json` into the output dir with `{ "version": 1, "include": ["/api/*"] }`. Once a project has Functions, every request invokes one by default (static requests stop being free), and `include` is what keeps your pages on the static path. Pages auto-generates the file when it detects `functions/`; authoring it explicitly is how you control the split.
- `/api/*` is not swallowed by `_redirects`, because the shell deliberately omits the SPA fallback (`/* /index.html 200`) - with prerendered routes it causes an infinite redirect loop. Do not add it back to "fix" a 404.
- The shipped `_headers` CSP already allows a same-origin call (`connect-src 'self'`), so a function on your own origin needs no CSP change. A function that fetches a third party does.
- The CSP also carries `worker-src 'self'`, so a page may start a `Worker` or `SharedWorker` from your own origin. Without that directive `default-src 'none'` blocks the worker, and the failure looks like a JS bug rather than a policy. A worker served from a CDN or a blob URL needs the directive widened.
- Local preview: `npx wrangler pages dev <output-dir>`.

The boundary the family keeps: edge validation only - bounded input, data-only, no secrets, no persistence, no command execution, and no Python or numpy, because Workers is JS/TS with tight CPU and size limits. Heavy work belongs in a batch worker; the edge returns a receipt, the batch job does the reproduction. See the Cloudflare routing page for the `_routes.json` grammar (`include`/`exclude`, wildcards, and the 100-rule limit).

### The schema half: `migrations/`

A schema is a product decision, so the shell owns none of it and ships no migration engine. `migrations/` is site-owned product code, beside `functions/`, and it runs in **your** lane - a `migrate.yml` you own, `wrangler d1 migrations apply`, whatever your host offers - never inside `coreforge build` and never on a page request. If a deploy needs a schema step, put it in that lane and let `build.postbuild` handle only what the build itself produces.

### What the shell does with `functions/` and `migrations/`

Nothing, and that is a contract rather than an omission:

- Neither directory is stamped by `create`; both are **site-owned**, so `coreforge update` reports no conflict for them and never writes into them.
- `coreforge check` grades the identity, the docs half, and the shell's own source. It does not read the functions tree or the schema, and no gate names a file in them.
- `coreforge build` runs the web build, the postbuild hooks, and the two output audits - all of which read the configured `dist` (`web/dist` by default, `web.dist` for an external app). `/api/*` is not prerendered because it is not a route in `site.config.js`; a route list is what prestruct renders, and a function path belongs to Pages, not to the prerender.
- `tests/app-boundary.test.cjs` holds all of the above: a stamped tree with `functions/api/health.ts` and `migrations/0001_init.sql` passes `check --all`, and the build audits pass without reading either file.

## Rendering the shell from a factory
A factory that stamps its own repo shape can render the shell's named blocks from the installed package instead of copying them:
```bash
npx coreforge blocks --profile docs-shell --out ./shell-blocks/docs
npx coreforge blocks --profile ci --out ./shell-blocks
npx coreforge blocks --profile publish --root . --out ./shell-blocks
```
The profiles are `site`, `docs`, `docs-shell`, `web`, `ci`, `adopter`, `publish` and `all`. `--out` is the root of the rendered tree; the profile's paths keep their repo-relative prefix (`docs/...`, `.github/workflows/...`). Without `--root` or `--answers` the output stays tokenized for the factory's own fill; either source fills the identity, and `publish` comes from the tree's `release:` declaration. `--check` compares a directory that holds only that block with the render and names every file that has drifted or gone stale, which is the drift gate a factory wants in its own battery.
## The two lanes

`publish.yml` publishes to the registries and, in the same file, mirrors what it shipped: the jobs are `publish` -> `release` -> `verify`, chained with `needs:`, and a dispatched re-run re-attaches assets and rewrites the notes without minting a version. The split, the gates, and what each half verifies are in [docs/release-lanes.md](./docs/release-lanes.md); the connector contract that composes the publish lane is [docs/connectors.md](./docs/connectors.md).

## The stamp receipt is a version surface

`.coreforge/stamp.json` records the version this tree last adopted, and the prepublish gate refuses a cut where it disagrees with `package.json`. A version bump therefore moves it too:

```
npm version <x.y.z> --no-git-tag-version   # package.json + lock
# then web/package.json and its lock, the README status line, the CHANGELOG heading
coreforge update --adopt                   # .coreforge/stamp.json
npm run template                           # the stamped template copies the surfaces
npm run check                              # STAMP RECEIPT must pass before you tag
```

The 1.8.1 cut was refused here after the tag was pushed, which cost a tag move. A tag that never published is not a moved release, but the gate was right: a tree whose own record disagrees with its package.json is not ready to ship.

`--adopt` records the shell's **render** for every shell file, which is the only reading that is safe for a tree that predates the receipt: it cannot tell an old shell's copy from a hand edit, so anything that differs is recorded as the site's. That is a decision about those files - they are frozen, and the next shell change to one arrives as a staged conflict rather than an update - so `--adopt` names them (`drifted: ...`) with the remedy: restore the file from the shell if the difference is not your work. A content site should not be forking shell files at all (AGENTS.md #5 lists the site-owned hooks), so a `drifted:` line on a first adopt usually means the tree is older than the shell it just adopted.
