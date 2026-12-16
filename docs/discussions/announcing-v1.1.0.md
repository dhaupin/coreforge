---
nav_order: 9
permalink: discussions/announcing-v1.1.0/
layout: default
title: Announcing coreforge v1.1.0
description: coreforge v1.1.0 - the family-prep cut. The shell ships the 20-app family suite, the consistent footer, a docs-only mode, and the update receipt.
version: 1.1.0
---
nav_order: 9

# Announcing coreforge v1.1.0

coreforge is the site shell: one `site.config.js`, one landing, one docs rig, and the release plumbing. v1.1.0 is the family-prep cut, the shell the fleet re-stamps onto.

```bash
npx coreforge@1.1.0 create ./my-site
```

## What landed

**The family suite is the default.** The template and the dogfood carry the 20-app family suite: Vant through Railyard, including Synmergia. The out-of-scope pack members are not in the suite. The template token pass protects the suite from identity tokenization, so every stamped site gets the same launcher.

**One footer, both surfaces.** The web and docs footers carry the copyright + Creadev.org, Terms, Privacy, npm, and the docs/web crosslink. No agent names, no shell-site talk.

**A docs-only shell.** `coreforge create --docs-only` stamps a web-less site; `sync`, `build`, `check`, and `doctor` understand the mode. The docs-only family sites can run the shell without a landing.

**The stamp receipt.** The coreforge dogfood carries `.coreforge/stamp.json`; `coreforge update --check` is clean. A stamped site can adopt the receipt and move the shell without clobbering its own files.

## Verification

- `npm test` 156 pass, including the docs-only and footer parity tests.
- `npm run check` and `npm run lint:docs` are green.
- The template and the dogfood are byte-identical on the footer and the suite.
