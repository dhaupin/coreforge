---
permalink: discussions/announcing-v1.10.0/
layout: default
title: "Announcing coreforge v1.10.0"
description: "A preset is a pack, a test no runner reaches is a failure, and the shell stops asking adopters to pay for its own assumptions."
version: 1.10.0
---

# Announcing coreforge v1.10.0

This cut is about the shell being held to its own contract. The additions it planned - a preset that is a pack, a gate for the test file no runner reaches, task keys from mycelium - are here, and so is the axis a monorepo needs: a package's docs, projected under their own mount instead of copied. The fixes are the ones it did not plan, and most of them share a shape: a rule that was right for the dogfood and wrong for anyone else, or a field the lane carried and never read.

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

## A package's docs are projected, not copied

`release.packages` gives a tree one tag per package. The site half still said one tree, one site, so a fifteen-package tree published fifteen npm packages and served one undifferentiated docs site. `docs.packages: [{ dir, mount }]` adds the missing axis on top of the identity model rather than beside it: the list defaults to `release.packages`, the mount to the package directory's name, a duplicate mount is refused by name, and one identity per tree still holds - no per-package config, no per-package domain.

`sync` projects each `<dir>/docs/*.md` into `docs/<mount>/` as a GENERATED surface, the same contract a shared page has, so a hand edit is drift and `sync --check` refuses it. It also derives `docs/_data/nav_packages.yml`, which the layout renders after the site's own nav, so the section cannot be forgotten. A page links its siblings the way its author writes them - `guide.md`, `./deep/page.md#top`, `../guide.md` - and the projection resolves each to the served permalink, because the natural way to link inside a package's own `docs/` used to resolve against the served URL and 404. A link inside a fence or an inline code span is left exactly as written, because an example is not a link.

`check-docs-packages` is the receipt, and it fails at the source: a declared package with no docs fails by name, a missing or hand-edited projection fails with the sync command, and a package page with no `description` fails at the file to edit rather than on the generated copy nobody may touch. The mount is the one thing that distinguishes one section from another, so it rides every projected page as `section:` and the layout turns it into `<html data-section>`, which is the hook a section needs to style itself with the pack's tokens. The reference page, [a monorepo's docs]({{ '/packages/' | relative_url }}), carries the config shape, the mount rules, and the full list of refusals.

## The docs lane stops carrying claims nobody reads

A page's `version:` was rendered nowhere and compared to nothing: three pages in a stamped site said `0.2.5` while the tree was at `0.9.0`, and the frontmatter gate, `check` and `doctor` were all green. `check-docs-frontmatter` holds it to the tree's packaged version now, naming the page and both numbers. `update` carries the new number on a shell page the site never edited, which is where the field comes from; a page the site wrote is the site's to edit, and dropping the field is always allowed. A post under `docs/discussions/` is exempt, because an announcement states the release it announces.

`nav_order:` was the same shape from the other side. `check-discussion` required it while the docs sidebar is `nav.yml`-driven and the template's own instructions never told an author to write it, so an adopter following those instructions got a red first cut for a field the tool had just told them to skip. It is optional now, and its one reader - the sort of a package's projected pages - is named in the gate.

The gates around those fields were not reading what they claimed either. The NAV gate now reads the docs menu (`docs/_data/nav.yml`), so a dropped page and a file that does not parse both fail by name instead of failing later in Jekyll. `check-docs-style`'s row rule fires for the first time: its separator guard read `/^|[\s|:-]*$/`, whose empty first alternative matches at position 0 of every string, so no row was ever reported - escaped, it refuses a table a paragraph split in two at the row that became a header. And two `check-changelog` rules that had stopped being enforced are written down as retired, with the reason, in the gate that used to claim them.

## The ladder answers its own refusals

`verify-release --pack` resolves a relative path once, where the flag is read. The path was handed to an install that runs in a temp dir, so `--pack out.tgz` failed with npm's own `ENOENT` for a file the tool had just staged, and the offline ladder could not pass from a checkout unless the path was spelled absolute.

The stamped lane derives its verify exemptions from the tree's own `files` (`--allow auto`) instead of passing the shell's site shape, so a package-shaped adopter is not refused on its own directories after the cut has already landed. A scoped package publishes `--access public`, because npm reads a scope as private by default, and a job bound to a declared environment renders that environment instead of a name it never had.

`check`, `sync`, `build` and `doctor` name a directory they cannot read and exit 2 before any gate runs; `check /nope` used to throw an `ENOENT` stack from inside a gate, which reads as a bug in the tool rather than in the argument. `-h` in the verb position prints the help table, and the command the tool printed for a tree with no lane is now the syntax it accepts.

Two more came out of the same pass. The identity's origin grammar is `site-identity`'s again: `1.0.1` refuses credentials, a query, a fragment and a path in `url` and `docs.host` itself, so the shell's own copy of that rule is gone and a test asserts the shell's first error is the package's, byte for byte. And the stamped battery compiles a tree's packages and rehearses the cut, because a tree with packages under `lib/` could be green while its code did not typecheck.

## Upgrading

`npm install -D coreforge@1.10.0`, then `npx coreforge update --check` for a report and `npx coreforge update` to take the shell's changes. The preset frame, the package projection and the new gates arrive with the shell.

The frontmatter needs no hand on the shell's own pages: `npx coreforge update` rewrites a page's `version:` there with the rest of its changes. On a page the site wrote, the number is the site's to edit - and a tree that would rather not carry the field at all can delete the line, because it is optional and a page without one is not refused.
