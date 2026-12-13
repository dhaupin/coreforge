---
permalink: discussions/announcing-v1.5.0/
layout: default
title: Announcing coreforge v1.5.0
description: coreforge v1.5.0 makes a docs-only tree ship every stylesheet its shell links, gives a site a stylesheet it owns, and reports which trees forked the docs shell.
version: 1.5.0
nav_order: 1
---

# Announcing coreforge v1.5.0

v1.5.0 is the customization contract: the seams that let a site change the shell without forking it, and the receipts that keep each seam honest.

## A docs-only tree ships every stylesheet its layout links

Four trees in the family run the docs lane with no `web/src` at all - freestruct, poststruct, govstruct, packstruct - and the shell's docs layout linked two stylesheets that `sync` could not write for them: `assets/content.css` had no source, and `assets/docs-theme.css` needed `theme.pack "default"`, which resolved only against `web/src/themes/`. The pages shipped unstyled, `sync:check` said PASS, and the two 404s were invisible until a browser asked for them.

`content.css` now falls back to the shell's copy, the way the launcher's stylesheet already did. `theme.pack "default"` resolves to the shell's own palette after the site's file, a pack the tree carries, and an npm package, so a docs-only tree is not asked to ship a pack it never had and a custom pack name still refuses with the full search list. `sync` also holds itself to the consumers it already reads: every `assets/*.css` the layout or the launcher include quotes must exist once the writes finish, or the run fails naming the link.

## A site's own stylesheet

`docs/assets/site.css` loads after the shell's stylesheets and is create-if-absent: `sync` writes a one-line stub the first time and never touches the file again, `sync:check` does not read an edit there as drift, and `coreforge update` treats it as the site's. Tokens cover palette; this covers everything a component needs. The cascade is written down in `docs/theme.md` now - shell, pack, `theme.overrides`, `site.css`, identity - so the order is where a site author looks for it.

## A census, not a gate

    node lib/gates/shell-fork.cjs --root <tree> [--json]

The census fills the shipped layout with the tree's own identity - the same fill `create` writes - and compares it to the file on disk. Every tree reports `template`, `forked` (naming the line delta), or `absent`, derived from source rather than from a hand-kept list. It exits 0 in every state, because a fork is a fact to migrate rather than a failure to fix in place, and `--json` is the shape railyard's `doctor` renders.

## The receipt

`npm test` is 361 pass, 0 fail on the released tree, with `check`, `template:check`, `sync:check`, `lint:docs`, and `theme:check` green. The new fixtures stamp a docs-only tree and assert every linked stylesheet exists, stamp a site and assert its own stylesheet survives a `sync` and a `--check`, and stamp the three census states. `package.json`, `web/package.json`, `web/package-lock.json`, the stamp receipt, and the README status line move together, held by the version-truth census leg of the battery.
