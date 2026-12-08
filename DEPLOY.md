# DEPLOY.md - the deploy + release runbook

The setup: **static sites** (a landing shell, a docs rig, and room for more) plus an optional npm package, all deployable with the workflows this rig ships. The box contents live in [README.md](./README.md); agent conventions live in [AGENTS.md](./AGENTS.md); version bumps are logged in [CHANGELOG.md](./CHANGELOG.md). Nothing here needs a database, a key, or a server - the rig's shell is static all the way out.

## 1. The landing (`web/`, prestruct)

The build command is `prestruct build` (via `npm run build --prefix web`); it compiles/URLs the app graph, prerenders **every route** into `web/dist/<route>/index.html`, and injects the brand meta from `web/ssr.config.js`. Whatever static host serves `dist/` per-path with 404 -> the prerendered `404.html` will run it as-is (Cloudflare Pages is the family default - `web/public/_headers` and `_redirects` ship the CSP and the do-NOT-SPA-fallback wisdom).

### Cloudflare Pages project settings

Set these exactly; Cloudflare is case-sensitive and `Web` is not `web`:

| Setting | Value |
| --- | --- |
| Root directory | `web` |
| Build command | `npm run build` |
| Build output directory | `dist` |

A capital `W` fails before the build starts (`Cannot find cwd: /opt/buildhome/repo/Web`). If you prefer a repo-root build, leave the root empty and use `npm run build --prefix web` with `web/dist` as the output; the two configurations are not interchangeable.

Healthy = the build's last line reads `N/N pages rendered` with N equal to your routes, and no `screen/style` bloat errors. That is the same gate the family's CI runs.

**Brand art ships as a neutral placeholder.** The icon (`web/public/icon.svg` + the PNG ladder), the OG card (`web/public/og-image.png`), the docs icon (`docs/icon.svg`), and `web/scripts/brand-mark.json` are placeholders - the shell's own mark is never stamped. Replace them with your own art:

```bash
cd web && npm install --no-save sharp potrace @resvg/resvg-js
node scripts/adopt-icons.mjs --art public/brand/logo.png   # trace your art -> icon ladder
node scripts/og-image.mjs                                  # redraw the OG card from brand-mark.json
```

The old card and icons are only placeholder bytes; `template:check` guarantees they are never the shell's own.

## 2. The docs (`docs/`, Jekyll + pagefind)

GitHub Pages territory: `.github/workflows/docs-deploy.yml` is a thin caller of THE one docs lane (`dhaupin/freestruct`'s `.github/workflows/docs-lane.yml`), which runs gates -> Jekyll -> freestruct (pinned) -> pagefind -> Pages artifact upload. Set `docs/_config.yml`'s `url` + `baseurl` to YOUR deploy location FIRST - the layout composes canonical/OG/pagefind/logo paths from it. Without the pagefind index the search modal reports that honestly (it never pretends to search). The `paths:` filter means the workflow only fires on `docs/**` changes, so landing edits never cost a docs deploy.

The docs lane is **one canonical reusable workflow**, owned by `dhaupin/freestruct` (`.github/workflows/docs-lane.yml`). It carries the runbook once - Jekyll, the hardened pagefind scrape, the pinned freestruct post-build layer, the optional crashtest dogfood campaign, the Pages artifact upload - with inputs (`docs-path` / `ruby-version` / `node-version` / `pagefind-version` / `freestruct-version` / `freestruct-cmd` / `strict` / `crashtest-ref`) and a `pagefind-version` output. Each repo keeps only a thin caller that sets its own inputs, permissions, concurrency group, and deploy job. A caller pins the lane by SHA: `uses: dhaupin/freestruct/.github/workflows/docs-lane.yml@<sha>`; the caller must grant `pages: write` + `id-token: write` for the deploy half.

This is the consolidation: `coreforge` used to ship its own fork (`docs-build.yml`), and the fork had already drifted from the lane (Ruby 3.2 vs 3.4, a pagefind `latest` scrape vs an npm pin). The fork is gone - the shell stamps a thin caller like every sibling. The lane absorbed the fork's receipts: `pagefind-version: latest` resolves through the hardened token-auth scrape, and the crashtest dogfood leg is now opt-in (empty `crashtest-ref` skips it), so a site without a `crashtest.config.js` can use the lane. The birth-gate checks the contract both ways (a local caller must point at a `workflow_call` file, and a reusable file must be called).

## 3. The staging branch (issue #30)

`staging` is a **permanent integration branch**: work branches off it, PRs target it, and promotion to `main` is the only path out. The full pattern (with the proof behind each rule) is dhaupin/poststruct#32; the short version:

1. **CI covers staging as well as main** - `test.yml` pushes on both `main` and `staging`, so a red battery red-lights the integration branch before a promotion, not after.
2. **Any deploy job is gated to `main`.** `docs-deploy.yml` now builds on `staging` too (a docs change that breaks the build should fail there), but its `deploy` job carries `if: github.ref == 'refs/heads/main'`. This is the trap point: once `staging` is in a trigger list, the trigger no longer keeps its content out of production - the job guard does.
3. **After every promotion, fast-forward staging to main:**
   ```bash
   git push origin origin/main:staging     # ff, non-destructive
   ```
   A merge-commit promotion puts a commit on `main` that `staging` lacks, so the two drift by one on **every** promotion even when the flow is followed exactly. The sync is a required step, not a repair. (Promoting by fast-forward instead removes the drift entirely - only viable if nothing ever lands on `main` directly.)

## 4. Release (npm + GitHub release)

The Version protocol (also in [AGENTS.md](./AGENTS.md)): bump `package.json` + `web/package.json` in the SAME commit as the [CHANGELOG.md](./CHANGELOG.md) entry -> commit -> tag `vX.Y.Z` -> push the tag. `.github/workflows/publish.yml` publishes to npm via Trusted Publishing (OIDC): no `NPM_TOKEN` secret involved, provenance signed.

- One-time setup per account: link your npm package to the repo under npmjs.com -> package Settings -> Publishing access (or npm trusted publishing config) - the OIDC flow needs that mapping to mint credentials.
- If a run fails, re-run the failed jobs: `gh run rerun <run-id> --failed`. The publish job is idempotent (it skips a version the registry already has), and the release job re-attaches the same artifact. To re-judge a cut that already landed, dispatch the verify-only ladder: `gh workflow run publish.yml -f mode=verify-only`.
### The cut, in order (the exact sequence)

Written down because the order is load-bearing: the receipt records the version it reads from `package.json`, and it hashes the template's bytes, so a bump after the adopt or a template regeneration after the adopt leaves a receipt that lies and `check-stamp-receipt` reds the battery.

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
#    CHANGELOG: fold [Unreleased] under ## [X.Y.Z] - <date>, leave an empty [Unreleased] on top
#    docs/discussions/announcing-vX.Y.Z.md + its row in docs/discussions/index.md

# 5. the gates, once more (prepublishOnly runs the first three anyway)
npm test && npm run check && npm run lint:docs && npm run check:pack

# 6. ship the branch: PR -> staging -> merge -> PR -> main -> merge
#    (staging is a fast-forward mirror; never tag on a branch)

# 7. the owner gate
git tag vX.Y.Z && git push origin vX.Y.Z

# 8. the receipt, from the registry rather than the ledger row
npm view coreforge version && npm view coreforge time
#    then, in railyard: node scripts/check-npm-tracking.cjs --live
```

Two traps this sequence exists to close. **The announcement row's "live" column** is a claim about npm, so write the date only after step 8 confirms the version, or leave it numberless - a row saying "staged for npm" outlives the staging and then lies. **The sign-off after a cut** is the byte-identical comparison `verify-release` does (`--npm` against `--gh --tag`), because two tarballs that merely both install are not the same tarball.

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
- Server work: there is none. If your project needs a backend, that is a feature of YOUR project, not of this rig.
