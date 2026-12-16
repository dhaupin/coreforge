---
nav_order: 9
permalink: discussions/announcing-v1.1.8/
layout: default
title: Announcing coreforge v1.1.8
description: coreforge v1.1.8 - the content-site patch. Update creates a missing docs tree, and a site's full SEO route list is honored.
version: 1.1.8
---
nav_order: 9

# Announcing coreforge v1.1.8

coreforge is the site shell. v1.1.8 fixes the two edges the first content-site adoption exposed.

```bash
npx coreforge@1.1.8 update
```

## What landed

**Update creates a missing docs tree.** `coreforge update` now creates the parent directory for every shell file it writes. A site adopting the docs surface for the first time no longer crashes on a missing `docs/` directory; the docs shell lands and `sync` fills the generated config.

**A site's full route list is honored.** `web/ssr.config.js` uses the site's `seo.js` route list when it provides one, instead of appending it to the base list. A content site that authors the whole prerender list (base routes with JSON-LD plus the content routes) gets exactly that list, with no duplicates.

## Verification

- `npm test` passes.
- `npm run check` and `npm run lint:docs` green.
- `coreforge doctor` clean on the shell's own tree.
- `npm run build:web` clean.
