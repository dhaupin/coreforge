---
nav_order: 9
permalink: discussions/announcing-v1.1.2/
layout: default
title: Announcing coreforge v1.1.2
description: coreforge v1.1.2 - the launcher-order patch. The app icons button now sits immediately left of the burger on every shell site.
version: 1.1.2
---
nav_order: 9

# Announcing coreforge v1.1.2

coreforge is the site shell. v1.1.2 is a one-fix patch: the suite launcher sits where the shell always said it did.

```bash
npx coreforge@1.1.2 update
```

## What landed

**The launcher moves left.** The header order had the burger first and the app icons second, so the launcher rendered to the right of the burger. The CSS order values in the template and the dogfood are swapped; the launcher now sits immediately left of the burger.

**Every site inherits it.** The fix lives in the coreforge template, so `coreforge update` carries it into memstruct, tresridge, gamestruct, govstruct, crashtest, and the rest of the shell group. No site-local edit is needed.

## Verification

- `npm test` 156 pass.
- The template and the dogfood carry the same `styles.css`.
- `npm run check` and `npm run lint:docs` are green.
