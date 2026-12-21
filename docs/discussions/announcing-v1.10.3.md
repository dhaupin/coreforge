---
permalink: discussions/announcing-v1.10.3/
layout: default
title: "Announcing coreforge v1.10.3"
description: "The lane that cuts a package in a packages tree - six fixes, each of which reddened a tarball that was correct."
version: 1.10.3
---

# Announcing coreforge v1.10.3

A packages tree is a repository that declares `release.packages`: several `package.json` files, one tag per package, one lane that cuts them all. The first real cut of a component in such a tree - `@creadev.org/api@0.3.3` in appstruct - reddened six times, and every one of the six was the lane reading the wrong thing, not the package being wrong.

The tarball that npm served was correct each time. That is the useful part of the list: a red verify job on a green publish sends a reader to the package, and every one of these sent them there for nothing.

## The install that installed one member

A workspace member's `npm install` installs that member and its dependencies, not its siblings. A package that builds against a sibling resolved nothing, so the build failed before a tarball existed. The lane now installs at the tree root, and detects a member tree from `workspaces` rather than from the caller's promise.

## The glob read as a path

`--allow auto` derives the exempt prefixes from `files`, the field npm publishes from. A prefix is a directory, and a glob is not: `docs/**/*.md` matched no path in the tarball, so the docs it was meant to exempt came back as forbidden entries. The derivation reads the glob's static head now - `docs/` - which is what npm's own packing uses.

## The version the registry already had

A re-run of a lane whose publish landed used to fail on `npm publish`, because the version was taken. It was taken by that same commit. An already-published version is an answer now: the job reports it and moves on, which is what makes a re-run of a cut a judgement of the cut rather than a second attempt at it.

## The pack that had nothing built

The verify job packs the release commit and compares it to what npm served. The publish job had run the package's `prepublishOnly`, which built `dist/`; the verify job packed a fresh checkout where nothing had built, so a package whose `dist/` is generated packed an empty one and the served tarball's own `dist/` came back as extra. The leg runs the same hook now, in the package, after the install at the root.

## The tag that never fired

A scoped package is tagged `@scope/name@1.2.3`, and a GitHub `push` filter of `v*` does not match it, because `*` stops at `/`. The lane never started. A packages tree triggers on `**@*` as well as `v*`.

## The two roots

The release leg compares GitHub's source tarball to `git archive` of the release commit. Run from `lib/<name>`, the two listings disagree by their roots: one is package-rooted, the other is repository-rooted, so the comparison reports the package's `src/` missing and the whole repository extra. The leg runs from the repository root, and `verify-release` narrows the tarball to `git rev-parse --show-prefix` for anyone who runs it from a subdirectory.

From the root, the checkout's `package.json` is the monorepo's own, so the asset check asked the registry about `appstruct@1.0.0` while cutting `@creadev.org/api@0.3.4` - a 404 on a correct cut. `--name` states the package and `--version` the version, and the lane passes both, so the leg's identity no longer depends on the directory it stands in.

## Taking it

```bash
npm install -D coreforge@1.10.3
npx coreforge publish declare
npx coreforge publish declare --check
```

A single-package tree renders the lane it always did. A packages tree's lane is re-rendered by `publish declare`, and the six fixes above ride the render.
