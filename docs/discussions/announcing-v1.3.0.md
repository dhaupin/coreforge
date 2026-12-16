---
nav_order: 9
permalink: discussions/announcing-v1.3.0/
layout: default
title: Announcing coreforge v1.3.0
description: coreforge v1.3.0 - the theme layer. A pack carries the whole design language, the primitives read it, and a gate holds each contract.
version: 1.3.0
---
nav_order: 9

# Announcing coreforge v1.3.0

coreforge is the site shell. v1.3.0 is the theme layer: 1.2.0 made a site type a profile plus a theme, and this release gives the theme something to be.

```bash
npx coreforge@1.3.0 update
npx coreforge@1.3.0 sync
```

## What landed

**A theme is a design language, not a palette.** The pack now carries the scale the layout reads - `--space-1..27`, `--radius-1..8`, `--text-1..20`, the leadings, `--z-*`, the durations, `--ease-out`, `--measure` - so a swap changes rhythm as well as color. The steps are census-derived from the layout's own values, so tokenizing changed nothing on screen; a pack that retunes them changes spacing, radius, type, and motion in one edit. `theme:check` refuses a pack that drops a step the layout reads.

**The primitives read the pack.** The field system (`.field`, controls, `:user-invalid`, `:disabled`, the form grid), `Feedback.jsx` (Spinner, Skeleton, Progress, Empty), `Overlay.jsx` (Dialog with a real Tab trap and focus return, Toast, Popover), `Media.jsx` (AspectBox, Figure), `Tooltip`, and the icon registry all take their values from the pack. The apps menu moved off its inline `<style>` onto `Popover` and the themed stylesheet.

**Every contract has a gate.** `check-tokens` refuses a hardcoded length, z-index, line-height, or duration where the pack owns it. `check-contrast` holds WCAG AA across every scheme's two halves. `check-forms`, `check-feedback`, `check-overlays`, `check-media`, `check-icons`, `check-tooltip`, `check-a11y`, `check-pack`, `check-docs-theme`, `check-theme-boot`, `check-ownership`, and `check-apps` each refuse the specific drift they exist for, and each ships a fixture that breaks it.

**A registry, and a second real pack.** `ledger` is print-derived - warm paper, graphite, a rust accent, a compact rhythm - and it proves the acceptance line: a swap changes rhythm, not only color. `create --theme <pack> --layout <kit> --profile <name>` vendors the pack into the site's own `packs/public/<name>/` and writes `theme.pack`, validating before the first write.

**The docs lane and the first paint derive from the pack.** `sync` generates `docs/assets/docs-theme.css`, the apps-menu stylesheet, `web/src/theme-paper.js`, and `web/public/theme-boot.js`. The docs layout no longer carries a palette, `web/index.html` no longer carries a paper map or a static `theme-color`, and the boot keeps the meta in step with the theme and scheme.

## What changes for a site

- Run `coreforge sync` after `update`: the generated set grew, and `web/index.html` now loads `theme-boot.js`.
- Pack directories are flat (`packs/public/<name>/`). The nested `packs/public/themes/<name>/` path still resolves, so a site stamped under 1.2.x keeps working.
- The ownership lists now name only files the shell ships. `web/src/fonts.css`, `consent.js`, `lexicon.js`, and four components were listed and absent; they are gone, and `web/head.html` says to add those extras yourself.
- An apps roster may declare a sparse `order` (10, 20, 30...). `check-apps` then requires it on every entry, unique and ascending. A list with no declared order passes untouched.

## Upgrading

`coreforge update` keeps the shell and never touches the site-owned layer: the pack you vendored, your pages, your docs, your identity. A shell file you have modified is never replaced - the new version lands in `.coreforge/updates/` with the file named in the report. Run `coreforge sync` when it finishes, then `npm run check`.
