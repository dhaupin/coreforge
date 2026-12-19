---
permalink: discussions/announcing-v1.10.0/
layout: default
title: "Announcing coreforge v1.10.0"
description: "A preset is a pack, a test no runner reaches is a failure, and task keys come home from mycelium."
---

# Announcing coreforge v1.10.0

Three additions this cut, and two bugs that only showed up because we built them.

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

## Upgrading

`npm install -D coreforge@1.10.0`, then `npx coreforge update --check` for a report and `npx coreforge update` to take the shell's changes. The preset frame and the two gates arrive with the shell; nothing in a stamped tree needs to change to keep working.
