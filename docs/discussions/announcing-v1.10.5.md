---
permalink: discussions/announcing-v1.10.5/
layout: default
title: "Announcing coreforge v1.10.5"
description: "The family pins move together - prestruct, poststruct, packstruct and freestruct each gained a rule the shell was running an older copy of."
version: 1.10.5
---

# Announcing coreforge v1.10.5

This cut is a pin pass, not a feature. Four of the engines the battery runs were a minor behind their published releases, and one of the four had a rule the shell already relied on but could not enforce through it.

## What moved

prestruct `1.7.0` -> `1.8.0`, poststruct `1.6.1` -> `1.7.0`, packstruct `1.1.5` -> `1.2.0`, and the docs lane's freestruct `1.6.0` -> `1.7.0` (its reusable workflow rides the `v1.7.0` commit, `55c6f39`, with the version input moving beside it). The adopter manifest takes the poststruct and packstruct pins, and `MANIFEST.md` carries the rows.

## What it means for a site

One change is adopter-visible, and it is a refusal rather than a new surface: freestruct 1.7.0 validates the identity through `site-identity` when it loads the config. A `url` or `docs.host` carrying credentials, a query, a fragment or a path was previously joined into every canonical, `og:url` and sitemap entry the docs lane wrote; it is now a fatal config error, in the same words the shell's own `identity.mjs` uses. An identity that declares `description` or `author` as an empty string is refused too, where it used to be tolerated. A tree that wrote real values sees nothing.

The other two are capabilities the shell does not spend yet: poststruct 1.7.0's `audit` and packstruct 1.2.0's `lint` take every root a tree has instead of reading the first one and reporting it as the whole. coreforge calls both single-root - one built tree, one packs root - so its output is unchanged, but a monorepo that drives those tools directly no longer gets a clean verdict over roots that were never read.

## The receipt

`coreforge check --all` runs 44 gates with no failure, `doctor` reports 51 gates, one skipped, none failed, and `npm test` is green over the node spine. The `MANIFEST.md` prestruct row also stops claiming `^1.3.0`: it had said "family floor" since the round that introduced it, while the tree resolved `1.7.0`, and this pass moved it to the pin the tree actually installs.
