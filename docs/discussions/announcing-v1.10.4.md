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

## Taking it

```bash
npm install -D coreforge@1.10.4
npx coreforge sync
```

`sync` rewrites each projected page, so a tree that mounted a package with its own heading loses the duplicate on the next run. A packages tree runs `npx coreforge publish declare` as well, which re-renders the lane with the `name` output the release job reads. Nothing else changes: the permalinks, the nav, the sibling-link rewriting, the front matter, and the tag grammar are what they were.
