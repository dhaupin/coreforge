---
permalink: discussions/announcing-v1.10.4/
layout: default
title: "Announcing coreforge v1.10.4"
description: "One heading per page - a projected package page served its title twice."
version: 1.10.4
---

# Announcing coreforge v1.10.4

Every page under an aggregated docs mount served two H1s with the same text. `/security/` opened with "creadev-security docs" twice, `/qos/` with its own title twice, and the same on all eighteen packages of the first tree that mounted them.

The cause is a collision between two reasonable conventions. A package born on a standalone site writes its heading into the body, because that site's layout renders no heading of its own - the markdown is the only heading the page has. The projection that mounts a package's `docs/*.md` under a section supplies `# title` from the front matter, because a package that ships fragments has no other heading to show. Put the two together and the page carries both.

## The body's heading wins

`packageProjection` now reads the body before it writes anything. A body that opens with an ATX H1 already states the page heading, so the projection leaves it alone; the H1 also supplies the front matter title when the package wrote none, since it is the line a reader actually sees. A body with no heading still gets `# title` from the front matter, which is the shape the shared pages use and the shape the projection was built for.

Both shapes are now counted in `tests/docs-packages.test.cjs`. The suite asserted that links survived the projection and never that a heading did, which is why a doubled H1 shipped through twelve passing tests.

## Taking it

```bash
npm install -D coreforge@1.10.4
npx coreforge sync
```

`sync` rewrites each projected page, so a tree that mounted a package with its own heading loses the duplicate on the next run. Nothing else changes: the permalinks, the nav, the sibling-link rewriting, and the front matter are what they were.
