---
nav_order: 9
permalink: discussions/announcing-v1.1.7/
layout: default
title: Announcing coreforge v1.1.7
description: coreforge v1.1.7 - the content-site extension. Six site-owned hooks let a content site add routes, nav, layout, SEO, page styles, and head markup without forking the shell.
version: 1.1.7
---
nav_order: 9

# Announcing coreforge v1.1.7

coreforge is the site shell. v1.1.7 adds the content-site extension points, so a data-driven site can keep the shell while owning its pages.

```bash
npx coreforge@1.1.7 update
```

## What landed

**Six site-owned hooks.** `web/src/pages/routes.jsx` holds the extra client routes; `nav.js` appends nav items, overrides the header links, and adds drawer sections; `shell.jsx` renders above the nav and below the footer; `seo.js` merges over the prestruct config and extends the prerender routes; `web/src/pages.css` loads after the shell styles; and `web/head.html` injects into `<head>`. The template ships them empty.

**The shell wires them.** `AppLayout` renders the route registry and the shell extras and keys the router on the pathname; `Nav` renders the drawer sections and traps focus; `Footer` reads the site's note, extras, and copyright; `main.jsx` imports the page styles; `vite.config.js` injects the head extras; `ssr.config.js` merges the SEO overrides.

**Adopters keep the shell.** The ownership contract marks the hooks site-owned, so `coreforge update` moves the shell and never touches the site's pages, data, or SEO.

## Verification

- `npm test` passes (169 tests).
- `npm run check` and `npm run lint:docs` green.
- `coreforge doctor` clean on the shell's own tree.
- `npm run build:web` clean.
