---
permalink: discussions/announcing-v1.7.0/
layout: default
title: Announcing coreforge v1.7.0
description: coreforge v1.7.0 makes the shell read the tree it lands in - a gitignore is the site's, the identity file's module shape follows the tree, and --root reaches the tree it names.
version: 1.7.0
nav_order: 2
---

# Announcing coreforge v1.7.0

v1.7.0 is a minor release, and it is the release about files a shell and a site both claim. Three of its six changes were found the same way: by running 1.6.0 against the nine trees in the family before sweeping them onto it, and watching the shell quietly win an argument it should not have entered. A shell file that overwrites a site file is a bug; a shell file that *loses* to a site file without saying so is a worse one, because the tree stays green and the page is gone.

## What changed

**The shell's CLI reference ships at `shell-cli/`.** The shell's docs page was `docs/cli.md`, served at `cli/` - the same path every adopter's own CLI page wants. `update` cannot merge two pages onto one permalink: it keeps the site's file and drops the shell's, so six of the nine trees lost the reference in silence, and the two that kept it shipped a page they had rewritten. The template now ships `docs/shell-cli.md` at `shell-cli/`, and `update` moves a copy that is still byte-identical to what the shell wrote, reporting `moved: docs/cli.md -> docs/shell-cli.md`. A tree that wrote its own page keeps it at `cli/` untouched, and the shell's reference lands beside it. The shell's own docs page moved with it - `coreforge.dev/shell-cli/` - and carries `redirect_from: cli/`, so the old URL still lands.

**A `.gitignore` is the site's.** Every tree rewrote the shell's copy on day one - it lists that repo's artifacts (`labs/.eyes/`, `.wrangler/`, `coverage/`), and the shell's copy cannot know them. Shell-owned meant `update` staged a conflict copy for `.gitignore`, `web/.gitignore` and `packs/.gitignore` on every run: nine trees, two or three staged copies each, none of them ever merged. That is exactly the noise that teaches people to skip the `conflicts:` line, so the line stops appearing. `create` still writes the shell's copy once; after that the file is the site's, and an update reports it as `siteChanged` at most.

**The identity file's module shape follows the tree.** `site.config.js` is the site's file, so its module shape is the site's too, and the shell only ever wrote one. A tree whose root `package.json` is `"type": "commonjs"` (its own tool half is CJS, as eyestruct's is) could not load what `create` stamps: `sync` died on a raw `SyntaxError: Unexpected token 'export'`, and `check` reported `MOUNT: FAIL (Unexpected token 'export')` - naming neither the file nor the fix. One reader now serves every verb and gate, reads both shapes, and refuses by name when a config does not match the tree it sits in: `coreforge_config_esm_in_cjs_tree` or `coreforge_config_cjs_in_esm_tree`, one line each, with the fix. `create` reads the target's `package.json` and writes `module.exports` when the tree it is joining is commonjs, and the config's own header states the rule.

**A dependency pin is not the site's version.** The template generator tokenizes the shell's version so a stamped site carries its own, and the pass was blind: `"prestruct": "1.7.0"` became `"prestruct": "__SITE_VERSION__"` the day the shell reached 1.7.0 - the first version where the shell and its engine pin are the same number - so every stamp cut from this release would have pinned prestruct to the site's own version and failed its first `npm ci`. The pass now tokenizes the `version` field of a manifest and leaves dependency pins alone, and the self-guard that refuses a leaked identity literal exempts a pin line for the same reason.

**`--root <dir>` reaches the tree it names.** The dispatcher resolved its target from the positional argument only, so `coreforge check --root <tree>` and `coreforge sync --root <tree>` silently acted on the current directory while every lib script underneath honored the flag. The flag now wins for every verb, and `shell-cli` documents it. It cost a wrong diagnosis during this pass, which is the receipt: a gate reporting a failure that belonged to another tree is worse than a gate that refuses.

**A staged conflict copy cannot be committed.** `.coreforge/updates/` stages the shell's side of a conflict, and nothing stopped `git add -A` from committing it, so the tree could ship the shell's file *and* the site's. The staging directory now carries a `.gitignore` that ignores itself, and `update` drops a `.keep` so the directory exists to be ignored.

**The battery stopped healing its own subject.** `tests/template.test.cjs` proved the token pass by regenerating `templates/site/` in place and reading the result, so a drifted template failed once and then reported PASS for every run after. The generator now takes `--out <dir>` and the leg generates into a temp dir, with a second leg pinning that an `--out` run leaves the repo's template byte-identical.

## What it costs an adopter

One `coreforge update`, and then read two lines of its report. `moved:` means the shell's CLI page moved to `shell-cli/` and any hand-written link you have to `.../cli/` now points at your own page or at nothing. `conflicts:` for `docs/theme.md` means you edited a shell page the shell has since fixed - diff `.coreforge/updates/docs/theme.md` against yours, keep what is yours, and delete the staged copy. A commonjs tree has nothing to change: the reader handles its config, and `create` writes the right shape from now on.

## What is next

The nine-tree sweep onto 1.7.0, which is what this release was cut for: every tree moves its shell page, drops its stale roster copy, and gains the shipped-tree leg where it was silently skipping. The sweep is a fleet operation, not a shell change, so it lands as one PR per tree after this tag.
