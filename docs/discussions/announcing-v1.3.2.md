---
permalink: discussions/announcing-v1.3.2/
layout: default
title: Announcing coreforge v1.3.2
description: coreforge v1.3.2 spends poststruct's --max-warnings budget, so the shipped-tree gate holds the rendered text at zero warnings instead of reporting them forever.
version: 1.3.2
nav_order: 1
---

# Announcing coreforge v1.3.2

v1.3.1 armed the prose pack, and the pack reported at `warn`. That was deliberate: a rule a site has never seen should produce a backlog, not a red build. It also left the gate half-open. The shell cleaned its own site in that release, and nothing stopped the next filler word from landing, because the exit code only ever answered to FAILs.

poststruct 1.5.0 added the missing flag. v1.3.2 spends it.

## The gate holds the voice at zero

`lib/gates/check-shipped.cjs` now passes `--max-warnings 0`, and prints the budget it spent next to the pack it armed:

```text
SHIPPED: prose pack armed from node_modules/poststruct/packs/public/prose (max-warnings 0)
```

A filler word, a filename left in prose, or an AI cliche fails the gate the same way a missing canonical does. The flag rides only when the installed poststruct has it: an older CLI reads the budget as the audit directory and audits a path named `0`, so the gate reads the tool's version rather than trusting the pin to be fresh.

## A repo can still disagree

The family voice pack is a default, not a law. A repo that wants one rule quiet adds `poststruct.config.json` at its root and the gate merges it: the `checks` map, the `language` profile, and the `scope` survive, and the family pack is appended to whatever packs the tree already declared. Demoting `prose/filler-word` by id is the supported move; raising the budget is not, because it would hide every other regression with the same number.

## The adopter template spends it too

`templates/adopter/.github/workflows/test.yml` installs `poststruct@1.5.0`, writes the pack arm into a config inside the run, and audits with `--max-warnings 0`. The config is written rather than committed so a stamped repo never carries a path that dangles before `npm install` has run. The comment above that step had said "PINNED to npm 1.3.2" for two releases after the pin moved; it names the version and the budget now, and the template test holds both files to the same exact pin.

## What an adopter does

Bump your workflow's install to `poststruct@1.5.0`. To make the voice rules gate, add `--max-warnings 0` and arm `node_modules/poststruct/packs/public/prose`. To keep them reporting only, change nothing: the default is still unlimited. The shell's behavior is unchanged, and no stamped site gains a new required field.
