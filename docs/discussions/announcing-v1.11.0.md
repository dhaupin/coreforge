---
permalink: discussions/announcing-v1.11.0/
layout: default
title: "Announcing coreforge v1.11.0"
description: "The app-shape release: an external app keeps its own web root, providers attach as data, and the shell's hardening pass names the failure before it ships."
version: 1.11.0
---

# Announcing coreforge v1.11.0

1.11 is the release that stops assuming every site keeps its web source under `web/`. The shell already owned the identity, the docs lane and the release lane; this cut lets an app own its layout without giving up any of them.

## The app half

An external app can now name its own `web.root`, `dist`, `build`, `identityView` and `tokens`. A root-level app sets `root: '.'` and keeps `src/`, `index.html`, `vite.config.*`, `ssr.config.js` and `dist/` where they already are. A tree with several built surfaces uses `web.apps`, one entry per root, and `sync`, `build` and `check` fan out to each declared surface instead of reading one hard-coded directory.

The path rules are exact: explicit paths stay inside the tree, `root` must exist, `build` is a plain npm script name, and `identityView`/`tokens` carry the extension their consumer imports. `web.apps` cannot be mixed with the single-root fields, and roots may not contain one another. A malformed shape fails in `sync`, `build` and `check` by name, before a build runs.

## Providers are data

The provider seam is a `coreforge.provider@1` descriptor, not a layout import. `coreforge app list | plan | add | remove | validate | health | recipe` resolves the descriptor, writes a narrow config entry and the committed `coreforge.providers.lock.json`, and registers lazy client islands in a shell site's `web/src/AppIslands.jsx`. The provider runtime is never imported by coreforge.

Every hook and island is namespaced. `coreforge:islands` is the shell's slot, `prestruct:islands` belongs to the dependency, and a provider island is `<provider-id>:<name>`. Two providers can both offer a local `booking`; the registry keys do not collide. `check-integrations` compares the whole lock receipt - id, local name and import path - and `check-islands` keeps the registry and the page placeholders together.

External apps own their registry and receive no shell entry. `app health` checks env presence by name and, with `--resolve`, probes declared endpoints; `app recipe` resolves a railyard recipe without writing. The reference shapes live under `examples/app-shapes/`: a Gistory-style repo-root app and a Vant-style nested `web.apps` tree.

## The factory seam

`coreforge blocks --profile <name>` renders one named shell block - `site`, `docs`, `docs-shell`, `web`, `ci`, `adopter`, `publish` or `all` - for a factory such as monoforge or railyard. With `--root` or `--answers` the identity is filled; without either the output stays tokenized. `--out` is the root of the rendered tree, `--check` refuses drift, and the same contract is exported as `coreforge/blocks`.

## The hardening pass

The rest of this release closes the failures that read as passes. `sync` plans every target before writing one, refuses a target or parent that is a file, and preflights a custom-view collision; `build` refuses a stale identity view or theme projection; `site.config.js` resolves an explicit `null`/array/scalar by name instead of hiding it behind the module namespace. The output gates take `--dist` and name a file where they expect a directory. The docs search escapes query text and results, shared Markdown refuses unsafe link schemes, and the generated publish lane refuses release config values that would become shell syntax.

`check-integrations` also compares the full island receipt in the lock, and the vendored backstruct was re-vendored from 1.1.0 with a test that requires a field rule for every `kind` this tree's `back.json` declares. A gate that stops learning is now a red test rather than a PASS nobody re-reads.

## What an existing shell sees

A stamped shell tree that does not set `web.root` or `web.apps` runs the same lifecycle as before: `npm run build:web`, `web/dist`, and the same release lane. The new fields are opt-in, and `update` classifies an external app's source and functions as the site's, never writes them, and drops them from the receipt.

## The receipt

`npm test` is **1064 pass, 0 fail**. `coreforge doctor` runs **53 gates, 1 skipped, 0 failed** on the shell's own tree; the web build renders **7/7 pages** and the shipped audit reads **8 baked pages** including the static 404. The docs lint passes over **45 pages**. The release body is the `[1.11.0]` changelog section, cut from the 26 fragments this release folded.
