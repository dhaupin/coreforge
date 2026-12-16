---
nav_order: 9
permalink: discussions/announcing-v1.1.5/
layout: default
title: Announcing coreforge v1.1.5
description: coreforge v1.1.5 - the bestiary + update-report patch. The shell gains the bestiary paint scheme, and update names the new site.config.js keys instead of a bare conflict.
version: 1.1.5
---
nav_order: 9

# Announcing coreforge v1.1.5

coreforge is the site shell. v1.1.5 is a two-part patch: a new paint preset and an honest update report.

```bash
npx coreforge@1.1.5 update
```

## What landed

**The bestiary paint scheme.** The `bestiary` preset joins `petrol`, `golden`, and `jade` on both the landing and the docs surfaces, with the warm parchment + ember palette from civic-bestiary. The default stays petrol; a site opts in through `site.config.js`.

**The update report tells the truth.** A modified `site.config.js` was reported as a bare conflict, which read like the template would wipe the site's nav/theme/routes. `coreforge update` now computes the site/next key diff and reports `site.config.js (new keys: ...)`, keeping the site file and surfacing only the keys the shell actually adds.

## Verification

- `npm test` 157 pass.
- `npm run check` and `npm run lint:docs` green.
- `coreforge doctor` clean on the shell's own tree.
