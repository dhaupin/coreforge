---
permalink: discussions/announcing-v1.8.1/
layout: default
title: Announcing coreforge v1.8.1
description: coreforge v1.8.1 is what the first real cut of the release lane taught - a draft is not a shipped release, and a lane that reports one is a lane you cannot trust.
version: 1.8.1
nav_order: 1
---

# Announcing coreforge v1.8.1

v1.8.0 was the first version cut by the generated lane rather than by a hand-kept workflow. It published to npm correctly and then failed its own release three times, each failure real, each one something no dry run had reached.

The first was a guess. The release job collected its assets with a `ship/*/*` glob, assuming a layout that `actions/download-artifact` does not promise. `find` does not guess, and the emptiness check now counts instead of testing a string a failed glob leaves behind.

The second was mine, and worth writing down because it is the kind of mistake that looks like a tooling bug. I moved the tag after the lane had run, to carry the asset fix. Deleting a tag orphans the release that points at it, and re-pushing re-attaches that release as a draft. The lane's idempotent branch then said "already exists" and did nothing, while the API hid the draft from the read-only token the verify job holds - so every later run reported the release missing. A draft is not a shipped release, and the lane now says so: it publishes an existing draft, asserts a new one is published, and names a draft instead of reporting a 404 that sends the next reader hunting in the wrong place.

The third was the asset's bytes. A release asset rebuilt from a moved tag is not the tarball the registry serves, and the verify leg refused the difference by name and by sha512. That refusal is the reason to trust the leg: the release carries the served artifact, not a second build of the same version.

Two declaration edges came with it. `pypi:` with nothing after the colon was accepted as a second distribution and would have rendered a job reading a distribution named `''`; it normalizes to `pypi`. And a qualified entry is validated by its connector, so `pypi:native` is a distribution of pypi rather than an unknown registry.

The lesson worth carrying: do not move a tag after the lane has run. If it is ever unavoidable, publish the release and re-upload the served tarball as the asset, then prove it with `mode=verify-only` - which now derives its version from the tree, so proving a lane no longer requires cutting a new tag.
