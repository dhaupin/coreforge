---
permalink: discussions/announcing-v1.11.2/
layout: default
title: "Announcing coreforge v1.11.2"
description: "The publish-lane truth patch: a version the registry only remembers is a tombstone, and the npm step now says so before the upload instead of reporting green."
version: 1.11.2
---

# Announcing coreforge v1.11.2

1.11.2 is a patch for the release lane, found by cutting `timestruct` 1.0.0 twice into a number that could never be published. The shell, the lifecycle, and the 1.11.0 app shape are unchanged.

## A version number is not always available

The npm publish step asked the registry one question - `npm view <name>@<version> version` - and treated a 404 as "this is a new cut". A registry answers a second question the step never asked: `time` keeps a record of every version that ever existed, including versions that were unpublished and versions that whoever held the name before published and removed. `timestruct` carried six of those from November 2019. They are not in `versions`, they cannot be installed, and npm will refuse them forever.

So the pre-check passed, the upload started, and npm answered with "cannot publish over the previously published version" - the exact sentence a legitimate re-cut produces. The adopter lane matched that sentence and printed "already on the registry -- skipping publish", which is a green run for a cut that never happened. The shell lane failed, but with a message that reads like a race, so the next run tried the next number and hit the next tombstone.

## What the step does now

Both flavors read `versions` **and** `time` and decide from the registry's state rather than its wording:

- `published` - the version is installable. Skip, as a re-cut should.
- `tombstoned` - the version is recorded but not installable. Refuse before the upload and name the band, so the next number is chosen with the whole band in view.
- `free` - publish.

A refusal after the upload is settled the same way, by asking the registry whether the version is installable now: an upload that lost a race is a skip, and anything else is red and says nothing shipped. The step no longer matches on npm's own text, which cannot tell the two cases apart.

## What an existing tree sees

Nothing moves until the tree re-renders its lane. `coreforge publish declare` in an adopting repo rewrites `.github/workflows/publish.yml` from these fragments, and the next tag cut reads the registry the new way.

## The receipt

`npm test` holds 1.11.2 across `package.json`, `web/package.json`, and this Status surface. The new `tests/publish-registry-state.test.cjs` runs the rendered step against a scripted registry and proves all three verdicts, the dist-tag a prerelease earns, the scoped `--access public`, a lost race, a refusal the registry does not back, and a registry that does not answer.
