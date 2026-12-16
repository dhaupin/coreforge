---
nav_order: 9
permalink: discussions/announcing-v1.1.3/
layout: default
title: Announcing coreforge v1.1.3
description: coreforge v1.1.3 - the PHP-magic-constant patch. The placeholder gate no longer flags real PHP magic constants in adopter fixtures.
version: 1.1.3
---
nav_order: 9

# Announcing coreforge v1.1.3

coreforge is the site shell. v1.1.3 is a one-gate patch.

```bash
npx coreforge@1.1.3 update
```

## What landed

**The placeholder gate knows PHP.** `coreforge doctor` treated `__FUNCTION__` in a WordPress stub as generated placeholder residue. The scanner now excludes the nine PHP magic constants, so a real PHP fixture is not mistaken for a leaked template token.

## Verification

- `npm test` 156 pass.
- `coreforge doctor` is clean on a tree that ships a PHP magic constant.
- `npm run check` and `npm run lint:docs` are green.
