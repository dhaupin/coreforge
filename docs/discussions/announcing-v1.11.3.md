---
permalink: discussions/announcing-v1.11.3/
layout: default
title: "Announcing coreforge v1.11.3"
description: "The parse fix: 1.11.2's shell lane published and then died on a stray fi, so the release and verify legs never ran. The step parses now, and the battery says so."
version: 1.11.3
---

# Announcing coreforge v1.11.3

1.11.3 removes one token from the shell's own publish step. It is a patch to a patch, and the story is worth telling because the failure was invisible in the way that matters.

## What 1.11.2 did

1.11.2 moved the npm verdict into a probe that reads the registry's `versions` and its `time` map. That is the right fix: a version the registry only remembers is a tombstone, and no cut can ever fill it. The step now refuses one by name before the upload rather than failing at the PUT with the sentence a re-cut also produces.

The edit replaced the old if-chain in both lane flavors. In the adopter flavor it replaced the whole chain. In the shell flavor it left behind the closing `fi` of the chain it had removed - a token with no opener, six lines past the end of the new block.

## Why it looked green-ish

Bash parses an if-block when it reaches it, not when the file is loaded. The publish step ran the probe, took the `free` verdict, published `1.11.2` to the registry, printed its dist-tag line - and then reached the orphaned `fi` and died. The job went red on a syntax error, and the release and verify jobs, which need it, were skipped. So the registry was serving a version that had no release object, and the run's red mark pointed at a shell bug rather than at what shipped.

The release object was cut by hand from the changelog, the tarball the registry serves was attached, and every leg of `verify-release` passed against the tag's own commit. Nothing about `1.11.2` is wrong on the registry. It simply arrived without its paperwork.

## What the battery does now

`tests/publish-registry-state.test.cjs` already ran the rendered step under bash against a scripted registry - but only the adopter flavor, because only the adopter flavor has the dist-tag and access branches worth asserting. That is exactly where the missing coverage was.

The test now runs `bash -n` over the rendered step in **both** flavors, and drives a verdict through the shell flavor too: skip for a published version, refuse for a tombstone, publish for a free number. A step that cannot parse fails the battery in the shell tree before any tag is cut.

## What an existing tree sees

Nothing. This is the shell's own lane; the adopter fragment was never broken.

## The receipt

`npm test` holds 1.11.3 across `package.json`, `web/package.json`, and this Status surface. The tag cut for this release is the first that runs the fixed step end to end: publish, release, and verify from one tag.
