---
permalink: discussions/announcing-v1.5.1/
layout: default
title: Announcing coreforge v1.5.1
description: coreforge v1.5.1 fixes the paint-scheme parity gate, which read a theme file no adopter has - the false red every 1.5.0 adopter hit on its own doctor.
version: 1.5.1
nav_order: 2
---

# Announcing coreforge v1.5.1

v1.5.1 is a patch release with no new surface. It exists because 1.5.0 shipped a gate that reads a file only this repo has, so every adopter that took 1.5.0 went red on `coreforge doctor` without touching a stylesheet.

The sweep found it. tresridge moved from 1.1.6 to 1.5.0, ran its own doctor, and got:

```text
web/src/styles.css: scheme "bestiary" has no [data-scheme="bestiary"][data-theme="light"] half
```

Three things in that line are wrong, and only the first is obvious: the file named holds no scheme block, the scheme is not the site's, and nothing the site did caused it.

## What was broken

`check-theme-parity.cjs` read `web/src/themes/default.css` and fell back to `web/src/styles.css`. Since 1.5 the scheme blocks live in the theme pack, and an adopter on `theme.pack "default"` receives the resolved pack as `web/src/themes/active.css`. `default.css` is the shell's own pack source - a file no stamped site has - so the gate fell through to `styles.css`, which has carried no scheme block since the blocks moved into the pack. Every scheme was then reported missing, in a file that never had them.

The gate now reads the pack file the tree actually carries: `themes/active.css` first (the sync projection of the resolved pack), then `themes/default.css` (this repo's own pack), then `styles.css` (the pre-R8 fallback).

## What it costs an adopter

Nothing, beyond the update. The fix is in the gate, not in the template, so `npm i -D coreforge@1.5.1` clears the red on every tree that took 1.5.0.

## The fixtures are the change worth keeping

Two legs pin the adopter shape, both run against the real gate in a temp tree. The first builds a site whose schemes are in `themes/active.css` and whose `styles.css` holds none - the exact 1.5.0 shape - and asserts a pass. The second removes a light half from `active.css` while leaving the same scheme in `styles.css`, and asserts the failure names `active.css`: a gate that quietly kept reading `styles.css` would pass that fixture, so it is the one that proves the fix.

## Known, and not fixed here

`docs/cli.md` ships verbatim at `permalink: cli/`, and every adopter in the family already documents its own commands at that path. `coreforge update` reports it as a conflict and keeps the site's page, which is the right outcome - the site's own CLI reference wins - but the conflict returns on every update, because the shell's page and the site's page want the same URL. Namespacing the shipped page is a template-shape change, not a patch, so it waits for a minor. Until then, `conflicts: docs/cli.md` on an adopter update is expected, and taking it would replace the site's own page.

## What an adopter does

```sh
npm i -D coreforge@1.5.1
npm run sync
coreforge doctor
```
