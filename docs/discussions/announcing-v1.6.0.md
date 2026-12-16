---
permalink: discussions/announcing-v1.6.0/
layout: default
title: Announcing coreforge v1.6.0
description: coreforge v1.6.0 makes a migration finishable - update names and can seed the site-owned seams it cannot write, a moved pin keeps its lock, and the shell and the tree read one warning budget.
version: 1.6.0
nav_order: 3
---

# Announcing coreforge v1.6.0

v1.6.0 is a minor release, and it is the release about finishing. 1.5 shipped the shell and taught `update` to leave site-owned files alone, which was right: those files are the site's. It was also incomplete, because a tree stamped at 1.1.x has none of them, so the update reported success and the build died on a file the shell's own entry points import. 1.6 closes that loop, and closes three more of the same shape - a version that moved without its lock, a token that reached the file adopters are told to read, and a budget two tools read as two numbers.

## What changed

**`update` names the seams it cannot write, and can seed them.** The list is derived from the shell template's own imports rather than a hand-kept constant, so a seam added to the shell is reported the day it lands. The report carries a `needs:` line naming each file and the shell file that imports it, and `--check` exits 1 on it, so a migration starts from a message instead of a vite stack. `--write-needs` seeds the five mechanical seams from the template and drafts `routes.jsx` from `site.config.js` plus the components in `web/src/pages/`. It never seeds an empty registry: since 1.5 `AppLayout` renders exactly what `routes.jsx` exports, so an empty one builds and serves NotFound for `/`. A route with no matching component is named for a human to add rather than dropped.

**A moved pin refreshes its lock, and a gate refuses the pair that drifted.** `update` moved a pin in `web/package.json` and left `web/package-lock.json` behind. Nothing in the local loop reads the lock, so the tree stayed green until a clean `npm ci` refused it - on Cloudflare Pages, whose build runs one. A merge that moved a pin now refreshes that package's lock in the same run, reports `lockRefreshed:`, and says `lockStale:` with the command when npm cannot do it. `check-lock` runs in `coreforge check` and compares every exact and `^`/`~` pin against the lock, naming the manifest, the package, and both sides.

**The theme surfaces name the site.** The shell's built-in pack is a scaffold artifact carrying `__NAME__` where the site's name belongs. A tree that vendors no pack of its own falls back to that copy, and `sync` copied it verbatim - so nine migrated adopters shipped `/* __NAME__ shell theme ... */` as the first line of `active.css`, the one file they are told to read. `sync` fills the token from `site.config.js` for `active.css`, `theme-paper.js`, and `theme-boot.js`.

**One budget, in one place.** `check-shipped` armed the family voice pack at a zero budget and passed no flag, so a tree that installed poststruct had its own `coreforge check` refuse on any warning - while the pack ships its rules at warn so a first run reports a backlog. A tree now declares its ratchet once, `maxWarnings` in `poststruct.config.json`, and both the shell's shipped leg and poststruct's own CLI read it. Demoting a rule stays the answer to a rule a tree disagrees with; it was never the answer to a backlog the tree agrees to burn down.

**`check-pack` reads a pack as what it is.** It validated every shipped manifest, then ran the theme token law against every pack - so a valid `check`-profile pack with a JavaScript entry failed `coreforge check --all` on tokens it never claimed to have. The theme law now runs only on a theme pack: a CSS `entry`, or a bare pack carrying `theme.css`.

The engine pins move with the release: freestruct 1.6.0, which reads `site.config.js` when a tree has no `docs/freestruct.config.yml`, and poststruct 1.6.0.

## What it costs an adopter

One update, and one new command only if the tree predates the seams:

```sh
npm i -D coreforge@1.6.0
coreforge update --check     # names any seam the shell imports and the site lacks
coreforge update --write-needs   # seeds them, and drafts routes.jsx from site.config.js
npm run sync
coreforge doctor
```

A tree already on 1.5 has the seams, so `--check` is quiet and the rest is the update.

## The fixtures are the change worth keeping

`tests/update-needs.test.cjs` runs five legs: the seams derive from the template with their importers, a pre-seam tree reports them and `--check` fails, `--write-needs` seeds all six and drafts the site's own routes, it refuses `--check`, and a site-owned file the site lacks never enters the receipt. `tests/lock-sync.test.cjs` pins both halves of the lock pair, including a leg that runs the update with npm off the PATH and asserts the report names the stale lock and the gate then refuses it.

## Known, and not fixed here

`docs/cli.md` ships at `permalink: cli/`, and every adopter in the family already documents its own commands at that path. `update` reports it as a conflict and keeps the site's page, which is the right outcome - but the conflict returns on every update until the page is namespaced, which is a template-shape change rather than a minor's worth of one. Expect `conflicts: docs/cli.md`; taking it would replace the site's own CLI reference.
