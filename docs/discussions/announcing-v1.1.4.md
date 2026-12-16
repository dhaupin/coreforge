---
nav_order: 9
permalink: discussions/announcing-v1.1.4/
layout: default
title: Announcing coreforge v1.1.4
description: coreforge v1.1.4 - the residue-scope patch. The placeholder gate scans the shell's structural surfaces, not the adopter's prose.
version: 1.1.4
---
nav_order: 9

# Announcing coreforge v1.1.4

coreforge is the site shell. v1.1.4 narrows one gate.

```bash
npx coreforge@1.1.4 update
```

## What landed

**The residue gate reads the shell, not your writing.** `coreforge doctor` used to scan every file for `FORGE-TODO` and template tokens. An adopter whose subject IS the template vocabulary - monoforge documents the placeholder law - tripped its own gate. The scan now runs only on the shell's structural surfaces (`lib/surfaces.mjs`); page body copy, docs prose, README, CHANGELOG, and `factory.json` are yours to write.

## Verification

- `npm test` 156 pass.
- `coreforge doctor` is clean on a tree whose docs name `FORGE-TODO`.
- `npm run check` and `npm run lint:docs` are green.
