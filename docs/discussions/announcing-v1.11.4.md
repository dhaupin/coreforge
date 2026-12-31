---
permalink: discussions/announcing-v1.11.4/
layout: default
title: "Announcing coreforge v1.11.4"
description: "The tarball is judged before the registry sees it: the publish lane packs the package and runs the trust ladder on those bytes before npm publish, because a published version cannot be fixed afterwards."
version: 1.11.4
---

# Announcing coreforge v1.11.4

The publish lane used to judge the tarball after it was already on the registry. That is the wrong order, and this patch is the cost of learning it: a published version is immutable, so a tarball found wrong in the verify leg cannot be fixed on the version that shipped. The fix is a new version, a new tag and a new release.

bridgestruct `1.0.0` was that cut. Its publish succeeded - npm `latest`, provenance signed, the release asset byte-identical to the registry - and then the verify leg refused the pack: 38 `dist/**/*.js.map` files, which `.map` makes a forbidden suffix, and a root export with no `require` condition, so the ladder's consumer probe could not load the package. Both were fixable in minutes. Neither was fixable on `1.0.0`.

## What the lane does now

The publish job packs the package and runs the same ladder the verify leg runs, before `npm publish`:

```text
verify-release --pack <tgz> --allow auto
  forbidden scan  ->  files set  ->  identity  ->  consumer probes  ->  bin --version
```

It reads the packed bytes and needs neither the registry nor the tag, so it refuses the run first. The adopter flavor runs the tree's build hook (`prepublishOnly`) before it packs, so the judged pack is the bytes the publish ships rather than a stale `dist`.

The rules are one rendered token, `{{tarball_flags}}`, taken by the gate and by the verify leg. A cut cannot be judged by one set of flags and reported by another, and `release.binProbe: false` reaches both.

The gate is not a proof. A dry-run dispatch still reaches it; only a registry or release leg is skipped there. What it does prove is that nothing reaches the registry that the ladder would refuse - which is the one thing the old order could not say.

## Adopters re-render to get it

The lane is generated from the tree's own `release:` line, so a tree picks the gate up by re-rendering: `coreforge publish declare`, or `update --adopt`, against 1.11.4, then committing the rendered `publish.yml`. A tree that stays on its old render keeps the old lane. The gate is not retroactive, and the version that needed it most cannot be re-cut.

## Receipts

`tests/publish-pack-gate.test.cjs` drives the rendered gate and publish steps against fixture packages: a `.map` in the `files` set and an import-only root export are both refused with no `npm publish` and no registry read; a clean tarball passes and publishes; the build hook runs before the pack; and both stamped lanes on disk carry the gate in front of the upload.
