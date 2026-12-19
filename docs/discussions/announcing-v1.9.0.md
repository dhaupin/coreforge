---
permalink: discussions/announcing-v1.9.0/
layout: default
title: Announcing coreforge v1.9.0
description: coreforge v1.9.0 makes the release lane a declaration, gives every pack a namespaced name, and fixes the token pass that split one in half.
version: 1.9.0
nav_order: 1
---

# Announcing coreforge v1.9.0

Two changes lead this release, and they are the same change twice: the shell was shipping something a tree never asked for, and now it does not.

The first is the release lane. A stamp with no `--publishes` ships no `publish.yml` at all. The CLI had said so for two versions - "drop `--publishes` to stamp without a lane" - while the template shipped an npm lane anyway, pointed at a `"private": true` package, in every three-page site. The declaration and the workflow now agree on none: `release: { publishers: [] }`, no lane, and `coreforge publish declare npm` renders one later, when the tree decides to cut. The release line is a token in the template too, so a stamp carries the set it was made with rather than inheriting the shell's own `['npm']`.

The second is the pack's name. The shell's one pack is `coreforge-ledger`, and the family rule behind it is namespaced, flat pack names - `<project>-<pack>`, one directory per pack under `packs/public/`, no nesting. The rename is recorded as `renamedFrom: ["ledger"]` and the old name does not resolve: `create --theme ledger` and `check-pack` both refuse it and say where it went. That is deliberate. An alias that outlives its rename is a permanent second name for a pack that no longer has that name, so both ends rot - the old name keeps getting written, and the map keeps needing maintenance. The record stays because a rename should be recorded; it is a signpost, not a redirect.

Renaming the pack found two bugs that had nothing to do with the name. The template's token pass replaced the brand and the docs baseurl blindly, so `coreforge-ledger` - a directory whose name contains the shell's own - was cut in half in every stamped docs page, producing `packs/public__DOCS_BASEURL__-ledger`, a path that exists nowhere, described in the page that says where the pack lives. A token now matches only as a whole identifier. And a layout kit resolved from `packs/public/layouts/<kit>/`, a nested directory that `lint:packs` refuses outright - so a kit could never have passed the battery from there. Kits are packs: `layout.kit` and `create --layout` read `packs/public/<name>/layout.jsx`, the way every other pack resolves, and a name with no `layout.jsx` refuses by naming the path it looked at.

The QA for this cut was a matrix rather than a claim. `labs/qa-matrix.sh` stamps one throwaway tree per cell and doctors it: `landing`, `content`, and `static` across no publisher, `npm`, and both themes; the docs-only stamp; a docs half switched off in config with the directory removed; the four-registry lane; and `--publishes docker` with no Dockerfile, which refuses and names the fix. Sixteen cells green, and two of the first-run failures turned out to be gates working - a 54-character description the meta gate refuses, and a `docsUrl` that was not `docsHost` plus `docsBaseurl`. The one real bug the sweep found was the help text: `create --help` still advertised `app` as a profile, a version after that profile was retired.

`coreforge update` stays the upgrade door, and this release needs it: the receipt must name the version the tree is at, so bump the pins, run `coreforge update . --adopt`, and let `update . --check` say up to date before the tag.
