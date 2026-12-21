---
permalink: discussions/announcing-v1.10.1/
layout: default
title: "Announcing coreforge v1.10.1"
description: "Two fixes from the field - a verify ladder that outlasts npm's processing, and a YAML scalar that gets quoted."
version: 1.10.1
---

# Announcing coreforge v1.10.1

Both fixes in this cut were found the same way: a downstream tree did the right thing and the shell failed it anyway.

## The verify ladder outlasts npm's processing

`v1.10.0` published, created its GitHub release, and then failed `verify` after 60 polls over 354 seconds. The registry indexed the version about eleven minutes after `npm publish` reported success. Nothing was wrong with the tarball; the ladder simply stopped looking too early.

The packument budget now defaults to 150 polls, fifteen minutes, and the tarball's to 80. Both stay overridable through `VERIFY_RELEASE_ATTEMPTS` and `VERIFY_RELEASE_DELAY_MS`, and the failure message still names them, so a run that does exhaust the ladder says which knob to turn.

A verify failure costs a re-run of the whole lane and, on a bad day, a tag that looks broken to anyone reading the release page. Fifteen minutes of polling is cheaper than either.

## A projected description is quoted now

`docs.packages` projects each package's docs into the site, which means it re-emits their frontmatter. Three writers did that, and two of them carried an older `yamlStr` - the one that only quoted when a value failed a permissive character class. The class included `:`, so this

```text
description: "Paths, URLs, filenames, HTML, headers, and the WAF: what each sanitizer returns."
```

went out unquoted, YAML read the `: ` as a nested mapping, and the frontmatter gate failed on `docs/security/sanitize.md`. That page is generated: its banner says so, and editing it only holds until the next `coreforge sync`.

All three writers share one hardened `yamlStr` now. It quotes a colon-space, a leading indicator character, a trailing space, and control characters, and leaves everything already safe alone. The projection also carries a test that fails against 1.10.0 and passes here.

## Taking it

```bash
npm install -D coreforge@1.10.1
npx coreforge update --check
```

No config change, no new gate. A tree that was already green stays green.
