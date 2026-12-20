---
permalink: discussions/announcing-v1.10.0/
layout: default
title: "Announcing coreforge v1.10.0"
description: "A preset is a pack, a test no runner reaches is a failure, and the shell stops asking adopters to pay for its own assumptions."
version: 1.10.0
nav_order: 1
---

# Announcing coreforge v1.10.0

This cut is about the shell being held to its own contract. The three additions - a preset that is a pack, a gate for the test file no runner reaches, task keys from mycelium - are the ones it planned. The four fixes are the ones it did not: every one of them was a stamp or a dogfood telling the shell that a rule it wrote could not be followed by the people it wrote it for.

## A preset is a pack

`create --preset <name>` now reads a recipe from a pack - `packs/public/<name>/preset.mjs`, or a private one under `packs/local/` - and applies it over the same switches the flags set: `routes`, `docsOnly`, `hydrate`, `theme`, `layout`.

```bash
npx coreforge create . --preset coreforge-preset-docs
# preset: coreforge-preset-docs - routes: /, docsOnly: true, profile: docs
```

The shell ships three: `coreforge-preset-landing`, `coreforge-preset-docs`, and `coreforge-preset-static`. One pack per preset, so a site carries its own recipe without touching the shell's, and a pack calls the frame's own validator - which means a pack **narrows** the frame and can never invent a switch. An unknown key refuses by name and lists what the frame carries. Explicit flags still win: `--preset coreforge-preset-static --theme coreforge-ledger` is a static site with the ledger palette, not a conflict.

## A test file no runner reaches is now a failure

The `test-reach` gate reads the workflows' `run:` blocks and `package.json` scripts, resolves what `pytest` (with its `testpaths`), `unittest discover` and `node --test` actually reach, and names every test file none of them can reach.

It exists because a family repo carried a 1,271-line sidecar suite behind `testpaths = ["tests"]` and a bare `pytest` in CI. 29 tests, zero collected, for as long as the file existed. `check` grades content and `check-shipped` grades output; neither knows what the workflows execute. The gate is conservative in one direction - a runner it cannot parse contributes no reach - so a deliberately unrun fixture declares itself with a `test-reach: allow` line in its own header.

## Task keys come home

New work carries `T<number>-<LANE>-<nonce>`: three or more digits, an uppercase lane (`CORE` here), five Crockford Base32 characters with `I`, `L`, `O` and `U` excluded. `npm run task:id` allocates, `npm run lint:tasks` checks, and CI runs the check on every push. The allocator is mycelium's reference implementation, transcribed with the grammar unchanged and one fix it never needed - a tree that has not logged a key yet used to crash its own `check`.

## Two bugs the work exposed

The new `exports` map made the release ladder's consumer probe run `require('coreforge')` and fail. A subpath-only map is not a loadable root; the probe checks for a `"."` entry now and skips by name. And `check-prose` kept a private skip list, so the first local `pytest` run left `.pytest_cache/README.md` in the tree and the gate graded a third party's prose - the exact failure the shared skip list exists to prevent.

## The shell stops charging adopters for its own assumptions

Four fixes in this cut share a shape: a rule that was correct for the dogfood and wrong for anyone else.

`BRAND-CENSUS` refused the identity file's own import. A site named `site.config` - the filename the shell chose on purpose - tripped the gate on `import site from './site.config.js'` in all three adapters, and no rewrite of its prose could fix it. The census masks the module specifier now and leaves everything else alone: a title or a heading that says the name is still a hardcode.

The docs links go through Jekyll's resolver. A site that mounts docs at a path (`docs.baseurl: /site-identity`) inherited root-absolute links that only resolved at the dogfood's mount, so a fresh stamp failed `docs links` on day one. The shell's pages write `{{ '/connectors/' | relative_url }}` now, which renders `/connectors/` at a root mount and `/site-identity/connectors/` at a path - and the gate reads that form, which it silently skipped before.

`--help` is a question. `coreforge check --help` ran the whole battery over the tree and exited 0, which reads as "the flag was understood"; every verb swallowed it the same way. The guard sits before the dispatch now, `publish` included.

And the legacy inventory is a gate. `bin/backstruct.mjs` (vendored from `dhaupin/backstruct`) reads `back.json` and refuses a claim that has no annotation. Adopting it for the shell's own eight legacy entries found that four of the claims were wrong - a `--profile` alias that no longer exists, a `cli-page-move` whose page had already moved - which is the point of writing a claim down.

## Upgrading

`npm install -D coreforge@1.10.0`, then `npx coreforge update --check` for a report and `npx coreforge update` to take the shell's changes. The preset frame and the two gates arrive with the shell; nothing in a stamped tree needs to change to keep working.
