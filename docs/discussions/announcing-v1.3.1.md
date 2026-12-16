---
nav_order: 9
permalink: discussions/announcing-v1.3.1/
layout: default
title: Announcing coreforge v1.3.1
description: coreforge v1.3.1 points the shipped-tree gate at the text a reader sees. The prose pack arms, and the dogfood found the gate's own defect first.
version: 1.3.1
---
nav_order: 9

# Announcing coreforge v1.3.1

The shipped-tree gate reads prose now. 1.3.0 gave the theme a design language; this patch points the audit at the words inside it, and the dogfood that ran the new rules found more wrong with the gate than with the site.

The gate has always read the bytes that shipped: the head tags, the canonical, the sitemap, the JSON-LD, the one-h1 rule, the skip link. It could see a tag that was present but commented out, which is the leak 1.2.0 fixed. It could not see a comment tail sitting in a sentence, a filename left as plain text, or the same word twice in a row, because those are findings about text and the audit read markup.

## The prose pack arms from the pin

`poststruct@1.4.1` ships the prose pack, and the pin is the switch. The gate resolves the pack from the installed tool, arms it in a throwaway directory so the repo is never written, and prints the pack it armed. A site that keeps the old pin keeps the old rules; a site that moves the pin gets the voice checks as well as the physics ones.

The rules that came with it: no emoji, a model-tell lexicon, a caps shout, straight double quotes, a counted filler ledger, a filename or an npm command left in a sentence, a repeated word, a space before punctuation, a script that does not match the page's declared language.

## What the dogfood found

Nine findings on the first run, and three of the four classes were the extractor's fault rather than the page's. Every tag became a space, so a closing `span` before a comma read as a typo, and React's `<!-- -->` text separator read as one too. That is poststruct 1.4.1's fix, and it is why this patch pins 1.4.1 rather than 1.4.0.

The rest were real, and they were ours. The home page named `site.config.js`, `site.json`, `MANIFEST.md`, `web/`, and `docs/` as plain text, and the apps menu named `index.html` in a blurb. Both use `code` now, or a phrase that does not need it. Two blurbs said `actually`, which the filler ledger counts. The audit is at zero fails and zero warns.

## The gate had a defect of its own

`toolPackageDir()` treated `node_modules/.bin/poststruct` as a directory and walked up to `node_modules`, where no pack has ever lived. The gate therefore reported core rules only while the pack was armed by the tool itself, and its note told a reader the pack was missing. It resolves the bin symlink now. A fixture did not catch this; the gate's own report did, which is the argument for reading your own output.

## Upgrading

Nothing is required. `coreforge update` and `coreforge sync` keep a stamped site current, and a site that wants the stricter audit moves its poststruct pin to `1.4.1` and runs `coreforge check`.
