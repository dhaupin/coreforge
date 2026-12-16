---
nav_order: 9
permalink: discussions/announcing-v1.1.1/
layout: default
title: Announcing coreforge v1.1.1
description: coreforge v1.1.1 - the whitebox tarball. The package drops the dogfood site and ships only the shell, the templates, and the tool.
version: 1.1.1
---
nav_order: 9

# Announcing coreforge v1.1.1

coreforge is the site shell. v1.1.1 is a patch on the 1.1.0 family-prep cut: the npm tarball is whitebox.

```bash
npx coreforge@1.1.1 create ./my-site
```

## What landed

**The package is whitebox.** The `files` field drops the dogfood `site.config.js`, `web/`, `docs/`, `labs/`, `tests/`, and the root `.github/`. The package ships the `bin/`, the `lib/`, the `templates/`, the `packs/`, and the tool docs; a stamped site gets its identity from the answers and the template, never from the dogfood.

**The guard.** `check:pack` refuses a tarball that carries those dogfood paths, and `prepublishOnly` runs it.

**The 1.1.0 cut rides.** The 20-app family suite, the consistent footer, the docs-only shell, and the stamp receipt are unchanged.

## Verification

- `npm test` 156 pass.
- `npm pack --dry-run` carries no `site.config.js`, `web/`, `docs/`, `labs/`, `tests/`, or root `.github/`.
- `npm run check` and `npm run lint:docs` are green.
