---
nav_order: 9
permalink: discussions/announcing-v1.2.0/
layout: default
title: Announcing coreforge v1.2.0
description: coreforge v1.2.0 - the shell-contracts release. The theme is a pack, the pages are a route table, the engine runs in the build lifecycle, and a stamped site no longer ships the family.
version: 1.2.0
---
nav_order: 9

# Announcing coreforge v1.2.0

coreforge is the site shell. v1.2.0 turns it from a site you edit into a host you configure: a site type is a profile plus a theme, and the shell carries the wiring between them.

```bash
npx coreforge@1.2.0 update
```

## What landed

**The theme is a pack.** The palette left `web/src/styles.css`, which now keeps the layout and reads semantic tokens. `web/src/themes/default.css` carries the tokens, the four schemes, and both halves. `site.config.theme.pack` names the pack, `sync` writes `web/src/themes/active.css` from it, and `main.jsx` imports the generated file. `theme:check` proves token coverage and both halves; the parity gate reads the pack, with a `styles.css` fallback for a tree stamped before 1.2.0.

**The pages are a route table.** `AppLayout` no longer imports `Home`, `Terms`, or `Privacy`. It renders the site's `web/src/pages/routes.jsx` plus a default `NotFound`, and the three default pages live in that table, so a fresh site still renders. `check-routes` proves `site.config.routes` and the table agree.

**The engine runs in the build lifecycle.** `site.config.build` lists the site's `prebuild`, `check`, and `verify` commands, and `lib/build.mjs` runs them around the web build. `coreforge build` now runs that lifecycle instead of calling the web build directly, and the adopter template's `build` script calls `coreforge build`. A site stamped before 1.2.0 has its exact old `build` script migrated on `update`; a site that wrote its own keeps it.

**The docs lane is a config flag.** `site.config.docs.enabled` (default `true`) decides whether `sync` writes the docs targets and whether the footer links the docs. A site that wants no docs rig turns it off instead of deleting a directory.

**The shell can be served at a subpath.** `site.config.mount` sets the Vite base, the router basename, the nav mark's base, the canonical `siteUrl` that `ssr.config.js` hands prestruct, and the webmanifest's `start_url`. `check-mount` reports the mount. One shell at several paths is not in this pass.

**The layout has slots and kits.** `web/src/pages/layout.jsx` may export `{ Nav, Main, Aside, Footer, Layout }`, and `AppLayout` substitutes any slot the site declares. `site.config.layout.kit` names a kit, and `check-layout` refuses a custom Nav that drops the theme axis unless it declares `replacesShell`.

**The performance budget is checked.** `site.config.performance` carries a gzip JS and CSS budget, and `build --verify` measures the built assets against it. Without a `dist`, the check skips.

**A site type is a profile.** `landing`, `content`, `docs`, and `app` each declare the routes they must have and whether the docs lane is on. `site.config.profile` selects one and `check-profile` proves the config agrees.

## What a white-label create no longer does

- It ships an empty launcher. The template's `apps` list is `[]`, and the dogfood's own launcher keeps its suite. The template generator lost its roster exemption, so a family name surviving in a generated file fails the template build.
- It points the docs at the site's own domain. When the answers do not name a `docsHost`, `create` derives `https://docs.<domain>` from the site URL, with a leading `www.` stripped. The CLI help and `docs/cli.md` examples use `acme.example.com`.

## Verification

- 189 tests pass; `npm run check`, `doctor`, `build`, and `update --check` are green.
- The packed tarball carries `bin`, `lib`, `packs`, `templates`, and the six documents, and no `site.config.js`, `web/`, `docs/`, `labs/`, `tests/`, or `.github/`. A fresh `create` from it is doctor-clean with an empty launcher and a derived docs host.
