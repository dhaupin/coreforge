# The coreforge update model

> Status: the design note that shipped the 1.0.1 update model. The classifier has grown since (the site-owned page hooks, the generated views, and the external-app paths from #477 and the fleet form from #816); `lib/ownership.mjs` is the current contract where this note and the code disagree.

This is the design note for making the coreforge template white-label and keeping a stamped site current without ever clobbering the site's own work. It is the "discussion" for the richer add: the shell becomes a release framework a product like railyard can take over, not a one-shot copy.

## The problem

The template is a snapshot. A site stamped today gets the shell as it was at `create` time; a later coreforge fix (the wordmark, the robots ownership, the adopt-icons accent, a new gate) never reaches it. Running `create` again cannot help: it deliberately never clobbers, so it skips everything that already exists. The only path today is a hand port, and hand ports drift.

The update model has to do two things at once: tell a site that the shell moved, and move the shell only where the site has not claimed the file.

## Three ownership classes

Every file in a stamped site is one of three things. The class is a contract, not a convention, and the same classifier is used by `create`, `update`, `template`, and the tests.

- **shell-owned** - the shell's code: `web/src` (except the content pages), `web/scripts` (except the art data), `web/ssr.config.js`, `web/vite.config.js`, `web/index.html`, the `_headers`/`_redirects`, `docs/_layouts`, `docs/_freestruct`, `docs/Gemfile`, `docs/shell-cli.md`, `.github/**`, `.gitignore`, and the packs shell files. A shell-owned file may be replaced when the site has not modified it. If the site has modified it, the update never touches it; it writes the new version beside it and reports the conflict.
- **site-owned** - the site's identity and content: `site.config.js`, the root and web `package.json`, `web/src/pages/Home.jsx`, `Privacy.jsx`, `Terms.jsx`, `docs/index.md`, `docs/discussions/**`, `docs/_data/nav.yml`, the brand art (`web/public/icon*`, `og-image.png`, `brand-mark.json`, `docs/icon.svg`), the site's `packs/public/**`, and the repository docs (`README`, `CHANGELOG`, `DEPLOY`, `LICENSE`, `AGENTS`, `labs/**`). The update never overwrites a site-owned file. It can merge managed keys into the JSON manifests (scripts, engines, devDependencies) and it can propose the new `site.config.js` keys, but the site decides.
- **generated** - `docs/_config.yml`, `docs/freestruct.config.yml`, `web/public/site.webmanifest`, the lockfiles, and the build outputs. These are not updated by hand; `coreforge sync` regenerates them from `site.config.js` after the shell moves.

The classifier lives in `lib/ownership.mjs` and is exported, so a test can prove the contract rather than trusting a comment.

## The stamp receipt

`create` writes `.coreforge/stamp.json` into a fresh stamp. It records the coreforge version and a sha256 of every file the stamp wrote, after the identity fill. The receipt is the base the update compares against. It is committed with the site, because the next update needs to know what the shell looked like when the site took it.

A site stamped before the receipt existed has no base. `coreforge update --adopt` writes a baseline receipt at the installed version without changing a file; the user is asserting the site is at that version. After that, updates work normally. The doctor says so when it finds a stamp without a receipt.

## The update flow

`coreforge update [dir]` (and `--check`, `--dry-run`, `--template <dir>`, `--version <v>`) reads the receipt, fills the installed (or supplied) template with the site's own identity, and walks the shell-owned files:

- site hash == receipt hash and new hash == old hash: nothing to do.
- site hash == receipt hash and new hash != old hash: the site never touched it, so write the new file and report `updated`.
- site hash != receipt hash: the site owns a change. If the new file is unchanged from the receipt, leave it alone. If the new file moved, write the new version to `.coreforge/updates/<rel>` and report `conflict`; the site's file is never touched.
- the file is new in the shell: add it and report `added`.
- the file was removed from the shell: report `removed`; never delete the site's copy.

Site-owned files are skipped; the update reports the ones whose template content changed so the site can review them. `package.json` and `web/package.json` get a managed-key merge: missing scripts, engines, and devDependencies are added; existing values are left alone. `site.config.js` is replaced only when it is untouched; otherwise the new version is written to `.coreforge/updates/site.config.js` and the report names the new keys to merge (for example `robots` and `apps`).

After the file pass, `coreforge sync` regenerates the generated surfaces, and the new receipt is written at the new version with the new base hashes. The report ends with the actions the site owes: review the conflict files, merge the site.config keys, `npm install` for the moved engine pins, `coreforge sync`, `coreforge doctor`.

`--check` does the same walk without writing and exits 1 when an update is available, so railyard can run it across the fleet and open a PR. The doctor prints a one-line notice when the receipt version differs from the installed coreforge; it does not fail, because a shell update is a chore, not a broken site.

## What "the site gets something to do" looks like

The update is deliberately not a silent `git pull`. It produces a report the site can act on:

```
coreforge update: 1.0.1 -> 1.0.2
updated:   3 shell files
conflicts: 1 (see .coreforge/updates/)
added:     1 shell file
site-owned changed: docs/index.md (review)
next: review the conflicts, merge site.config.js keys, npm install, coreforge sync, coreforge doctor
```

The site owns its content and its identity; the shell owns its code. A conflict is a conversation, not a clobber.

## The railyard seam

railyard is the fleet door. Its `create` verb already drives coreforge; it can pass the identity (name, url, repo, docs host, tagline, description) through the answers file. Its fleet check can run `coreforge update --check` in each mount, collect the reports, and open one PR per site with the safe updates. The family data (the roster and the apps menu) is injected, not baked into the template: the template carries an optional `site.apps` array (empty by default), and railyard fills it from the family pack. A plain white-label site is clean; a family site gets the launcher.

The same split is what lets a product take the shell over: the shell is the release framework, the identity and the family data are inputs, and the update is a report plus a safe merge.

## The family apps menu

The govstruct site already carries the suite launcher (`AppsMenu.jsx`, `apps-menu.html`, the docs include, `family.generated.json`). The shell should carry the component, not the roster: `site.apps` is an optional list of `{ label, href, icon? }`; when it is empty the header and docs render nothing extra, when it is populated the launcher appears on both faces. The sync writes the static docs partial from the same array, so web and docs cannot disagree. railyard fills `site.apps` from the family pack; govstruct keeps its richer status/family islands as product, not shell.

This is the next tranche after the update mechanism: first make the shell white-label and updatable, then give it the optional launcher.

## Rollout

1. The white-label pass: neutral copy, repo scaffolding, exact pins, the test entry point, the docs-deploy sync check.
2. The ownership module, the stamp receipt, `create` writing it, `update` and `--check`, the doctor notice, and the tests that prove a modified shell file is never clobbered and a modified site file is never overwritten.
3. The optional apps menu and the railyard injection.
4. Cut coreforge 1.0.1 so the published template carries the fixes; the site that runs `npm update coreforge` then `coreforge update` gets the report.

The update model is the difference between a template and a release framework.
