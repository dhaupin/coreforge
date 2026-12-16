---
nav_order: 9
permalink: discussions/announcing-v1.0.2/
layout: default
title: Announcing coreforge v1.0.2
description: coreforge v1.0.2 - the suite launcher. One apps list in site.config.js renders immediately left of the burger on both the landing and the docs, and a stamped site starts empty.
version: 1.0.2
---
nav_order: 9

# Announcing coreforge v1.0.2

coreforge is the site shell: one `site.config.js`, one landing, one docs rig, and the release plumbing. v1.0.2 is a patch on the 1.0.1 line - the verbs, the ownership contract, and the emitted shapes are unchanged. This cut adds the suite launcher.

```bash
npx coreforge@1.0.2 create ./my-site
```

## What landed

**One apps list, two surfaces.** `site.config.js` now carries `apps: [{ name, url, blurb }]`. The landing header renders the nine-dot launcher immediately left of the burger; the docs header renders the same launcher immediately left of the sidebar hamburger. The list is authored once: the web reads it through `site.js`, and `sync` fans it into `docs/_config.yml` for the docs include. An empty list renders nothing, so a site without a suite looks exactly as before.

**A stamped site starts empty.** `create` writes `apps: []`, and the shell ships the component and the include. The adopter adds their own suite when they have one; the template carries no dogfood roster.

**The 1.0.1 cut rides.** The white-label template, `coreforge update` with the receipt, the docs deploy sync gate, and the census comments are unchanged.

## Verification

- `npm test` 155 pass, including `tests/apps-menu.test.cjs`.
- `npm run check` and `npm run lint:docs` are green.
- The landing build emits the launcher; the docs build renders it from the synced config.
