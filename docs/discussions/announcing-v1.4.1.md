---
permalink: discussions/announcing-v1.4.1/
layout: default
title: Announcing coreforge v1.4.1
description: coreforge v1.4.1 fixes the five defects that only an installed consumer could see - create's theme, build's gates, the poststruct lookup, a fresh site's first build, and the form controls on a phone.
version: 1.4.1
nav_order: 3
---

# Announcing coreforge v1.4.1

v1.4.1 is a patch release with no new surface. It exists because five things were broken for anyone who installed the shell instead of checking it out, and this repo's own 335 tests could not see any of them: the tests run here, and here there is a `web/` directory and a `node_modules` that carries the devDependencies. An installed package has neither.

The receipt is the sequence an adopter actually runs. Pack the tarball, install it into an empty directory, `create` a site, `npm install`, `npm run build`, `coreforge doctor`. Before this release that sequence stopped twice, and one of the stops was a `MODULE_NOT_FOUND` thrown by the shell's own build verb after the site had built perfectly.

## What was broken

**`create` refused its own default theme.** The theme was validated against `web/src/themes/`, and `npm run check:pack` deliberately keeps `web/` out of the tarball, so from npm the resolver found nothing and `create` stopped before writing a file. It now resolves against the package root first (a checkout) and the template second (the tarball), and the refusal names the candidates from both roots.

**`build` could not find its own gates.** `lib/build.mjs` ran `node lib/gates/check-head.cjs` with the site as the working directory - a path that exists here only because the shell is the site. The gates are now located from the shell's own module URL and told which tree to audit.

**`check-shipped` looked for poststruct where npm never installs it.** It resolved from the shell's `node_modules`, a dependency of a dependency, while its own refusal told the adopter to `npm install`. The audited tree's install is tried first now, the tool's second.

**A fresh site failed its first build on a package it never declared.** The gate read the poststruct pin from the shell's `package.json`, and npm publishes `devDependencies`, so every stamp was told "poststruct 1.5.0 is declared but not installed" - and no `npm install` could clear it. The site's own declaration is what counts: declared and missing fails, never declared skips with the opt-in command.

**Every form control was 26px wider than its parent.** `.control` set `width: 100%` with 24px of padding and a 2px border under the default `content-box`. On a desktop the overflow hides; on a 393px viewport the right border of every text field is cut off. The control declares `box-sizing: border-box`, and `check-forms` now refuses a control rule that sets `width: 100%` without it.

## What it costs an adopter

Nothing. `coreforge update` moves a stamped site to 1.4.1, and the box-model fix rides the template, so a site that has not edited `.control` gets it with the update. A site that did edit it gets the conflict report it always gets, and the one line to add is `box-sizing: border-box`.

## The fixtures are the change worth keeping

Two new tests stamp from the **packed tarball** rather than the checkout: one asserts the tarball ships no `web/` and that `create` still finds its theme from the extracted tree, the other asserts `build` invokes the shell's own gates by absolute path with `--root`. A third runs a copy of `check-shipped` from a shell directory with no `node_modules` - the installed shape - so the not-installed branch is reachable at all. Each was checked to fail on its parent commit, because a fixture that never fails is a comment.

## What an adopter does

```sh
npm i -D coreforge@1.4.1
coreforge update
npm run build
coreforge doctor
```
