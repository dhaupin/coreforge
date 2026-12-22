---
permalink: discussions/announcing-v1.10.4/
layout: default
title: "Announcing coreforge v1.10.4"
description: "One heading per page and one name per release - a projected page served its title twice, and a packages tree's releases shipped as \" <version>\"."
version: 1.10.4
---

# Announcing coreforge v1.10.4

Two defects, both of the same shape: a value the lane already read was never passed on, so the surface that needed it rendered a blank.

## One heading per page

Every page under an aggregated docs mount served two H1s with the same text. `/security/` opened with "creadev-security docs" twice, `/qos/` with its own title twice, and the same on all eighteen packages of the first tree that mounted them.

The cause is a collision between two reasonable conventions. A package born on a standalone site writes its heading into the body, because that site's layout renders no heading of its own - the markdown is the only heading the page has. The projection that mounts a package's `docs/*.md` under a section supplies `# title` from the front matter, because a package that ships fragments has no other heading to show. Put the two together and the page carries both.

### The body's heading wins

`packageProjection` now reads the body before it writes anything. A body that opens with an ATX H1 already states the page heading, so the projection leaves it alone; the H1 also supplies the front matter title when the package wrote none, since it is the line a reader actually sees. A body with no heading still gets `# title` from the front matter, which is the shape the shared pages use and the shape the projection was built for.

Both shapes are now counted in `tests/docs-packages.test.cjs`. The suite asserted that links survived the projection and never that a heading did, which is why a doubled H1 shipped through twelve passing tests.

## One name per release

`gh release create` in a packages tree titled each release with `needs.publish.outputs.name`. The resolve step reads that name from the `package.json` the tag named and writes it to `$GITHUB_OUTPUT`, so the value existed at every point except the one that mattered: the job's `outputs:` block listed `dir` and `docker` and not `name`. Every release in appstruct shipped as `" 1.0.0"`, `" 0.3.5"` - a leading space where the package should be, and a release list that could not tell `@creadev.org/api` from `@creadev.org/tasks`.

The block carries `name: ${{ steps.resolve.outputs.name }}` now. `tests/publish-packages.test.cjs` runs the resolve step against a two-package tree, asserts the output the job reads, and asserts the release step spends it - the two ends of the same wire, because either one alone passes while the release is still blank.

## The rest of the cycle

Those two are the release's headline. The tag also carries a cycle's worth of hardening that landed between them; the full list is [the changelog](https://github.com/dhaupin/coreforge/blob/main/CHANGELOG.md), and these are the ones an adopter notices:

- **`coreforge release cut` and `changelog.d/`** - an entry is a file now, so two PRs stop fighting over one append point under `[Unreleased]`, and the cut folds them into the dated section in canonical type order. `check-changelog` refuses a `###` written into `[Unreleased]` and a fragment that is not a type heading plus a bullet.
- **Three gates for three failures that shipped green** - `check-docs-headings` counts one H1 per projected page, `check-shared-pages` refuses Liquid in a body both halves render, and `check-head` refuses an `http://` asset in a page served over https.
- **`build.postbuild`** - a list of commands that runs after the web build and before the head and shipped-tree audits, for the asset that can only be generated from the built tree.
- **`web: { mode: 'external' }`** - an app that brings its own web half adopts the identity, docs and publish lanes plus the output audits, without the shell replacing or judging its shell.
- **The shell ships its face** - Inter Variable rides both lanes and is preloaded, `--font-*` are pack tokens so a pack can swap the display face, and the display scale is retuned from a poster to a headline. The docs column and type ride the same tokens as the landing.
- **Verbs that refused in the wrong name** - `doctor` validates the identity before it reports anything (`doctor: FAIL (...)`, never `check: FAIL`), `check-lock` names the pairs it graded and the pairs it skipped instead of printing `0 pin(s) agree` over nothing, `build` refuses a stale identity rather than shipping the old site under a `SHIPPED: PASS` line, and a read-only `update --check` says `would update` rather than `updated`.
- **The brand census runs in a plain `check`** - an adopter's stamped CI now grades the rebrand law it was previously exempt from, and the census stops reading an external web app, where its brand belongs.

## Taking it

```bash
npm install -D coreforge@1.10.4
npx coreforge sync
```

`sync` rewrites each projected page, so a tree that mounted a package with its own heading loses the duplicate on the next run. A packages tree runs `npx coreforge publish declare` as well, which re-renders the lane with the `name` output the release job reads. Nothing else changes: the permalinks, the nav, the sibling-link rewriting, the front matter, and the tag grammar are what they were.
