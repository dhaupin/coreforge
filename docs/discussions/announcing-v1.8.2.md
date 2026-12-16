---
permalink: discussions/announcing-v1.8.2/
layout: default
title: Announcing coreforge v1.8.2
description: coreforge v1.8.2 adds mode dry-run - every registry builds, nothing publishes - so a lane can be proved before a tag exists.
version: 1.8.2
nav_order: 1
---

# Announcing coreforge v1.8.2

A release lane had two ways to be exercised: cut a tag, or re-check what a tag already published. Neither answers the question you actually have before a cut - does this build, on every registry we declared, without shipping anything?

`mode: dry-run` answers it. Every declared publisher runs its gates, installs, builds, and package checks; every publish step is skipped; `release` and `verify` skip. The npm job ran green on a dispatch, and the two jobs that mint or judge a release stayed out of it.

The detail that matters is the probe. A publisher usually skips its build when the registry already serves the version - correct for a cut, useless for a dry-run, where the version is normally already served. The guard is inverted under the mode, so the build happens anyway. A dry-run that skips the build it exists to check would be worse than no dry-run.

Every publish step's guard is composed into the condition it already carried, never added as a second `if:` key. That is not a style preference: a duplicate key makes the whole lane unparseable, which is how the first attempt at this failed. The battery now renders a lane, evaluates every step condition at `mode=dry-run`, and fails if any step that names a publish verb would run.

Two smaller things came with it. The runbook names `.coreforge/stamp.json` as a version surface, because the 1.8.1 cut was refused there after its tag had already been pushed. And `publish declare` now says out loud that it writes the config and the lane but not the derived surfaces - the drift that a tree's `sync-check` catches a commit later.
