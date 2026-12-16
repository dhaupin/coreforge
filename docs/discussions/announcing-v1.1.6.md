---
nav_order: 9
permalink: discussions/announcing-v1.1.6/
layout: default
title: Announcing coreforge v1.1.6
description: coreforge v1.1.6 - the theme-default patch. The shell honors site.config.js's defaultMode and defaultScheme on both surfaces, and the docs title falls back cleanly.
version: 1.1.6
---
nav_order: 9

# Announcing coreforge v1.1.6

coreforge is the site shell. v1.1.6 makes the site's own theme defaults real and fixes the docs title fallback.

```bash
npx coreforge@1.1.6 update
```

## What landed

**The configured theme defaults are honored.** `site.config.js` already carried `theme.defaultMode` and `theme.defaultScheme`, but the shell ignored them and always started petrol/light. The web pre-paint bootstrap, `web/src/theme.js`, `SchemeSwitch`, and the docs `_config.yml`/layout now apply the site's defaults; petrol/light remain the fallbacks. `coreforge update` fills the web's keys and defaults, and `coreforge sync` writes `default_mode`/`default_scheme` into `docs/_config.yml`.

**The docs title falls back cleanly.** A page without its own title now renders the site title instead of an empty pipe, so the docs tab reads "Home | eyestruct" rather than the URL. The "eyestruct" transcription literal is gone from the template.

**The web styles comment says LEFT.** The CSS order was already launcher-left; the comment was stale. No behavior change.

## Verification

- `npm test` passes.
- `npm run check` and `npm run lint:docs` green.
- `coreforge doctor` clean on the shell's own tree.
