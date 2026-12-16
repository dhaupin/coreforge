---
permalink: discussions/announcing-v1.8.0/
layout: default
title: Announcing coreforge v1.8.0
description: coreforge v1.8.0 makes the release lane a declaration - a tree states the registries it publishes to, and the shell renders the workflow from that statement instead of trusting a hand-kept file.
version: 1.8.0
nav_order: 2
---

# Announcing coreforge v1.8.0

A release lane used to be a file someone kept in step with reality by hand. This version makes it a statement: a tree says which registries it publishes to, and the shell renders the workflow from that statement.

The reason is not tidiness. A lane that drifts from what a tree actually ships fails at the worst moment - on a tag, when the release is half out. A generated lane cannot disagree with its own declaration, and a lane that cannot disagree is a lane you can read instead of audit.

## What a declaration looks like

```js
release: { publishers: ['npm', 'pypi', 'pypi:native', 'crates'], refuseZero: false, cratesPackage: 'mycelium-db' },
```

`npm` is always first, because the tag-equals-version gate lives in its job; a caller who lists it later gets it moved rather than an error. Each entry renders one publish job, and each job proves its own bytes in the job that pushed - a separate verify step can be skipped or raced, and a step in the job that published cannot.

Three registries ship today: npm over OIDC, PyPI through `python -m build`, and crates.io through `cargo package`. Each is a descriptor in `lib/publish/` with a `publish` and a `verify`, and the registry refuses a descriptor that has no proof or no workflow file behind it.

## Distributions are not registries

The first consumer with all three taught this one. A tree can publish two PyPI projects, and one of them can be built by maturin rather than by `python -m build`. So an entry may name its distribution - `pypi:native` - and the tree may own that distribution's step at `lib/publish/lane/jobs/pypi.native.adopter.yml`. The tree that owns the build owns the step; the shell cannot know every build system.

The same lesson in Rust: a crate is selected by package (`cratesPackage`) and its name and version come from `cargo metadata`, not from a TOML read of the root. A workspace member that inherits `[workspace.package]` resolves, and a tree with several members and no selector is refused by name with the candidates listed.

## 0.x is a declaration now

The old lane refused every `0.x` version. That was a family policy for one lane, not a safety property, and most projects start at `0.x`. A tree that ships `1.0.0` and up only says so with `refuseZero: true`; the default allows `0.x`. The gate that remains in every lane is the one that matters: on a tag push, the tag must equal the packaged version.

## For adopters

`coreforge publish declare --publishes npm,pypi,crates [dir]` is the door for a tree already on the shell: it writes the declaration and renders the lane, with no `create`. New trees get the same in one step with `create --publishes pypi,crates`.

Two things to know before a tag. The lane is the publisher now, so any trusted-publisher registration (npm, PyPI, crates.io) must point at `publish.yml` rather than an older workflow. And `coreforge sync` writes the derived surfaces from the root config - run it after the declaration lands, or the sync check will catch the drift for you.

A tree can only have one release lane. `check-release-lane` refuses a tree where two workflows publish, or where `release.yml` mints a release object the lane already mints. That refusal is the reason the model works: the lane is the single statement of what ships, and everything else mirrors it.
