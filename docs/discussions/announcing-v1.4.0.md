---
permalink: discussions/announcing-v1.4.0/
layout: default
title: Announcing coreforge v1.4.0
description: coreforge v1.4.0 styles the plain HTML an adopter brings, runs its gates in tiers instead of a third of them, and stamps a static site with no client runtime.
version: 1.4.0
nav_order: 2
---

# Announcing coreforge v1.4.0

The shell has always styled what it rendered. A `pre`, a `table`, a `code` span, or a plain `<ul>` that an adopter brought from an older site was left to the browser, and the browser's answer is legible in the way a document dump is legible. That is how the code-block and table gaps reached an adopter's own pages: the shell had no answer for markup it did not generate, so every site solved it privately, and nobody noticed the shell was missing one.

v1.4.0 answers for that markup, and while wiring the answer it turned out a third of the shell's gates had no adopter entry point at all.

## A base layer that yields

`web/src/content.css` styles the elements an adopter writes rather than the components the shell renders: `pre`, `code`, `table`, `ul`, `p`, `a`, `blockquote`, `hr`, and the headings above them. Every selector sits inside `:where()`, which means specificity zero.

That choice is the whole contract. A site that already styles `<pre>` wins, with no `!important` and no reset, and no need to reorder its imports. A site that wants none of the layer deletes one import. A site that wants all of it does nothing.

The layer carries three things the browser does not: the Rouge and Pygments token palette scoped to any `<pre>` (the shell's own rules only ever reached `.code` and `.highlight`, so highlighted code an adopter brought stayed plain ink), `overflow-x` on `<pre>` with `overflow-wrap` on prose and inline code so a long command cannot push the page wider than the viewport, and `.table-scroll`, which restores table columns on a narrow screen while keeping the mobile scroll guard.

## One source, both surfaces

The docs rig is Jekyll and the landing is Vite, so a stylesheet that lives in only one of them paints one surface. The layer is authored once in `web/src/content.css` and projected by `sync` into `docs/assets/content.css`, the way the launcher's stylesheet already was.

`check-tokens` scans the layer like every other stylesheet, and `tests/content-layer.test.cjs` fails if a selector escapes `:where()`, if a colour or an `!important` appears, or if the docs copy drifts from the source. The drift check is the one that matters: a generated copy with no gate is a copy that goes stale quietly.

## `check` was running a third of its gates

`checkTree()` ran 11 of the 34 gates in `lib/gates/`. `doctor` delegates to the same function, so both faces answered with a third of the battery, and routes, head, shipped, tokens, theme-pack, a11y, contrast, icons, forms, media, overlays, tooltip, feedback, apps, performance, theme-boot, mount, ownership, pack, profile, layout, birth-gate and the release lane had no adopter entry point.

They run in three tiers now. The floor is what every stamped site answers. The second tier wakes when the surface it reads exists, so a gate for a page that is not there stays asleep instead of failing on a file the site never had. The third is opt-in behind `coreforge check --all`.

Every run prints how many gates ran and how many were skipped, which is the point: green is legible instead of assumed, and a gate that slept says so.

Two of those gates are scoped to where they mean something. The release lane compares the shell's own workflow with the stamped copy, so it runs only in the coreforge repo, where `templates/adopter/` exists. A docs-only stamp has no web surface, so the web gates stay asleep there.

## Two gaps the tiers exposed

`docs.url` is what the docs footer renders, and it was the one config field with no gate. A stamp created without docs flags assumed `docs.<domain>` while the site's docs answered on a Pages org domain, and the link shipped dead. `check-docs-url` is a floor gate now: `docs.url` must equal `docs.host + docs.baseurl`, an empty url with docs enabled fails, and a host that is neither the site nor a `docs.` subdomain is reported as a note because the Pages shape is legitimate.

The other is a table. `MANIFEST.md` carries the engine pins, and house rule 4 has said since the table existed that a bump moves the row in the same commit. Nothing read the table, so it rotted through four releases - `packstruct` said 1.1.0 while the lane ran 1.1.4, `poststruct` had no row at all. `check-manifest-pins` reads it now.

## The static profile

A content site paid for a client bundle it never used: on a real adopter, a prerendered page shipped 466 KB of JavaScript whose only job was to hydrate React and drive client-side routing.

`coreforge create --profile static` stamps the same shell with that runtime removed. The decision lives once, in the identity file, and the `ssr.config.js` adapter derives the engine's `hydrate: false` from it, so `npm run build` is the same command for every site and a stamped site cannot forget which profile it is. The emitted pages carry no `<script type="module">`, no `modulepreload`, and no bundle in `dist/assets`.

The trade-off is stated rather than hidden: every navigation is a full page load, there are no SPA transitions, and islands do not run. Choose it for content that is read rather than operated on. Every other profile is unchanged, and its engine config does not carry the key at all.

A gate reads the output afterwards - `static-profile` - because the flag states intent and the gate states what shipped. A static site that loads a client entry, ships an `index-*` or `vendor-*` bundle, or carries a `<pre-island>` placeholder nothing can mount fails `coreforge check`.

The mode belongs to the engine, so this release also moves the prestruct pin to 1.7.0, the first version that carries it. Measured against the published tarball: a fresh static stamp renders 4/4 routes, logs `static: no client runtime; removed 3 orphaned asset(s)`, leaves only the stylesheet in `dist/assets`, and passes `coreforge check` with `STATIC-PROFILE: PASS (static profile: 5 page(s) with no client entry, no island placeholder, no bundle)`. The same tree stamped with the default profile still emits its bundle and one module script.

## What an adopter does

Nothing, unless you want one of these.

If you bring your own markup, the content layer is already in your stamp after `coreforge update`; the import is one line in the layout, and a site that wants its own rules keeps them because the layer yields. If you want the layer out, delete the import.

`coreforge check` runs more gates than it did. A site that was green on 11 may find a real gap on 34 - that is the tier doing its job, and the run names what ran.

For the static profile, `coreforge create --profile static` is the whole instruction, and DEPLOY.md carries the trade-off. The pin this release carries is the engine release that implements it; a site that stays on an older prestruct builds the bundle and the `static-profile` gate says so instead of shipping the payload quietly.
