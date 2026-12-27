---
permalink: discussions/announcing-v1.11.1/
layout: default
title: "Announcing coreforge v1.11.1"
description: "The template-contract patch: a stamped site keeps the tool's app verbs and dotted provider contract, and points at the installed tool's binary."
version: 1.11.1
---

# Announcing coreforge v1.11.1

1.11.1 is a patch for what the shell taught a newly stamped site. The 1.11.0 lifecycle is unchanged; the pages that explain the app seam now name the tool and the installed binary instead of the adopter.

## The app page keeps the tool namespace

The template generator tokenized the CLI verbs but omitted `app`, and it protected the `coreforge:` hook namespace but not the dotted contract names. A site stamped from the shell therefore read `acme app add`, `acme.provider@1`, and `acme.providers.lock.json` on the page that teaches providers, while the code reads all three as `coreforge.*`.

The generator now protects `coreforge app`, `coreforge.provider`, `coreforge.providers`, `coreforge.plan`, and `coreforge.recipe`. `coreforge.config` in prose remains the site's counterexample, so the old words that belong to the adopter stay the adopter's. The template test stamps a tree and refuses an adopter name in a command or a contract token.

## The shared page names the installed binary

The shared "what" page told a stamped tree that the tier table lived in `bin/acme.mjs`, a file no stamp writes. It now says the tier table lives in the tool's `bin/coreforge.mjs`, and the template token pass protects that path the same way it protects the CLI verbs. A stamped tree points at the installed tool.

## What an existing tree sees

Nothing moves for a tree that is already stamped. The change is in `templates/site/`, so it reaches a site on its next `coreforge create` or on an `update` that adopts a refreshed shell file. The 1.11.0 app shape, the provider descriptors, and the release lanes are unchanged.

## The receipt

`npm test` holds 1.11.1 across `package.json`, `web/package.json`, and this Status surface; the template test covers both the app page and the shared page. `coreforge doctor`, `npm run check`, `npm run lint:docs`, and the web build are the rest of the release battery.
