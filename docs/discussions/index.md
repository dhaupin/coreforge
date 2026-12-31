---
permalink: discussions/
layout: default
title: Release Posts
description: The release-post system - one announcing-vX.Y.Z.md per release, discussions-ready, lint-gated like every other docs surface.
---

# Release posts

One post per release, shaped like the family conventions in crashtest's release-post index ([crashtest's docs/discussions/index.md](https://github.com/dhaupin/crashtest/blob/main/docs/discussions/index.md); first real post: [crashtest's announcing-v1.0.0](https://github.com/dhaupin/crashtest/blob/main/docs/discussions/announcing-v1.0.0.md)). The post lives in `docs/discussions/` as versioned source so the release trail is in the same tree as the changelog it summarizes, and the file's raw markdown IS the announcement - view source, copy, strip the frontmatter, post.

Prose on these pages flows - paragraphs keep their natural length, and nothing in the toolchain re-wraps them at commit time. Hard-wrapped prose is a commit-time artifact, and it dies at every reflow of an upstream forum renderer. Tables and frontmatter keep their own natural line lengths.

## The conventions

- **One file per release, named after it.** `announcing-vX.Y.Z.md`, matching the npm version on the day the post is drafted. Never reuse a filename; if a release gets a retry, fold the delta into the same post instead.
- **Frontmatter contract.** Same four required fields every docs page gates on (`permalink`, `layout`, `title`, `description`) plus `version`. The permalink is `discussions/announcing-vX.Y.Z/` - the trailing slash matters: a dotted, slashless slug makes Jekyll emit an extensionless file that freestruct's scanner never sees, dropping the post from the sitemap.
- **Voice and facts.** The same rules every page here gates on (the style/voice checker plus the fiction-signature scanner): no marketing language, and every number and claim verified against the shipped artifact before it lands. If you cannot run it, do not write it.
- **Timing.** Draft the post against the released version, not the dev tree: cite what shipped in the npm tarball, and keep unreleased changelog rows out of it. A post describing a version that is not on npm yet is fiction by promotion. The index's `live` column is where that claim lives, so it carries one of two forms and nothing else: `staged - not on npm yet` while the version is prepared, then `<date> on npm` in the same commit that first serves it - never earlier. A staged row that keeps a date is a release the registry never made.
- **Gates.** `npm run lint:docs` runs on these files like everything else - frontmatter, heading levels, the dash and cliche scans, fiction signatures, and the Jekyll filter trap.

## The index

One row per post, newest first by version. `check-discussion` reads this table: a post with no row, a row with no post, a row whose version column disagrees with the file it links, and a `live` cell outside the two forms are all refused by line.

| post | version | live |
| --- | --- | --- |
| [Announcing coreforge v1.11.4](/coreforge/discussions/announcing-v1.11.4/) | 1.11.4 | 2026-12-31 on npm |
| [Announcing coreforge v1.11.3](/coreforge/discussions/announcing-v1.11.3/) | 1.11.3 | 2026-12-28 on npm |
| [Announcing coreforge v1.11.2](/coreforge/discussions/announcing-v1.11.2/) | 1.11.2 | 2026-12-28 on npm |
| [Announcing coreforge v1.11.1](/coreforge/discussions/announcing-v1.11.1/) | 1.11.1 | 2026-12-27 on npm |
| [Announcing coreforge v1.11.0](/coreforge/discussions/announcing-v1.11.0/) | 1.11.0 | 2026-12-27 on npm |
| [Announcing coreforge v1.10.5](/coreforge/discussions/announcing-v1.10.5/) | 1.10.5 | 2026-12-24 on npm |
| [Announcing coreforge v1.10.4](/coreforge/discussions/announcing-v1.10.4/) | 1.10.4 | 2026-12-22 on npm |
| [Announcing coreforge v1.10.3](/coreforge/discussions/announcing-v1.10.3/) | 1.10.3 | 2026-12-21 on npm |
| [Announcing coreforge v1.10.2](/coreforge/discussions/announcing-v1.10.2/) | 1.10.2 | 2026-12-21 on npm |
| [Announcing coreforge v1.10.1](/coreforge/discussions/announcing-v1.10.1/) | 1.10.1 | 2026-12-21 on npm |
| [Announcing coreforge v1.10.0](/coreforge/discussions/announcing-v1.10.0/) | 1.10.0 | 2026-12-21 on npm |
| [Announcing coreforge v1.9.0](/coreforge/discussions/announcing-v1.9.0/) | 1.9.0 | 2026-12-19 on npm |
| [Announcing coreforge v1.8.3](/coreforge/discussions/announcing-v1.8.3/) | 1.8.3 | 2026-12-16 on npm |
| [Announcing coreforge v1.8.2](/coreforge/discussions/announcing-v1.8.2/) | 1.8.2 | 2026-12-16 on npm |
| [Announcing coreforge v1.8.1](/coreforge/discussions/announcing-v1.8.1/) | 1.8.1 | 2026-12-16 on npm |
| [Announcing coreforge v1.8.0](/coreforge/discussions/announcing-v1.8.0/) | 1.8.0 | 2026-12-16 on npm |
| [Announcing coreforge v1.7.0](/coreforge/discussions/announcing-v1.7.0/) | 1.7.0 | 2026-12-14 on npm |
| [Announcing coreforge v1.6.0](/coreforge/discussions/announcing-v1.6.0/) | 1.6.0 | 2026-12-14 on npm |
| [Announcing coreforge v1.5.1](/coreforge/discussions/announcing-v1.5.1/) | 1.5.1 | 2026-12-14 on npm |
| [Announcing coreforge v1.5.0](/coreforge/discussions/announcing-v1.5.0/) | 1.5.0 | 2026-12-13 on npm |
| [Announcing coreforge v1.4.1](/coreforge/discussions/announcing-v1.4.1/) | 1.4.1 | 2026-12-13 on npm |
| [Announcing coreforge v1.4.0](/coreforge/discussions/announcing-v1.4.0/) | 1.4.0 | 2026-12-12 on npm |
| [Announcing coreforge v1.3.2](/coreforge/discussions/announcing-v1.3.2/) | 1.3.2 | 2026-12-08 on npm |
| [Announcing coreforge v1.3.1](/coreforge/discussions/announcing-v1.3.1/) | 1.3.1 | 2026-12-06 on npm |
| [Announcing coreforge v1.3.0](/coreforge/discussions/announcing-v1.3.0/) | 1.3.0 | 2026-12-06 on npm |
| [Announcing coreforge v1.2.0](/coreforge/discussions/announcing-v1.2.0/) | 1.2.0 | 2026-12-05 on npm |
| [Announcing coreforge v1.1.8](/coreforge/discussions/announcing-v1.1.8/) | 1.1.8 | 2026-12-05 on npm |
| [Announcing coreforge v1.1.7](/coreforge/discussions/announcing-v1.1.7/) | 1.1.7 | 2026-12-05 on npm |
| [Announcing coreforge v1.1.6](/coreforge/discussions/announcing-v1.1.6/) | 1.1.6 | 2026-12-05 on npm |
| [Announcing coreforge v1.1.5](/coreforge/discussions/announcing-v1.1.5/) | 1.1.5 | 2026-12-05 on npm |
| [Announcing coreforge v1.1.4](/coreforge/discussions/announcing-v1.1.4/) | 1.1.4 | 2026-12-04 on npm |
| [Announcing coreforge v1.1.3](/coreforge/discussions/announcing-v1.1.3/) | 1.1.3 | 2026-12-04 on npm |
| [Announcing coreforge v1.1.2](/coreforge/discussions/announcing-v1.1.2/) | 1.1.2 | 2026-12-04 on npm |
| [Announcing coreforge v1.1.1](/coreforge/discussions/announcing-v1.1.1/) | 1.1.1 | 2026-12-03 on npm |
| [Announcing coreforge v1.1.0](/coreforge/discussions/announcing-v1.1.0/) | 1.1.0 | 2026-12-03 on npm |
| [Announcing coreforge v1.0.2](/coreforge/discussions/announcing-v1.0.2/) | 1.0.2 | 2026-12-03 on npm |
| [Announcing coreforge v1.0.1](/coreforge/discussions/announcing-v1.0.1/) | 1.0.1 | 2026-12-03 on npm |
| [Announcing coreforge v1.0.0](/coreforge/discussions/announcing-v1.0.0/) | 1.0.0 | 2026-11-13 on npm |
