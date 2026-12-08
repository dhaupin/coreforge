# PRD: coreforge theme layer (the design-system pass)

**Status:** shipped in 1.3.0 (2026-12-06) - kept as the design record · Owner: dhaupin · **Role:** forge - the site rig.
**Depends on:** coreforge 1.2.0 (the shell contracts: theme pack, route table, mount, build, docs, layout slots, performance, profiles).
**Extends:** [prd-shell-contracts.md](./prd-shell-contracts.md) (the host/contracts pass) and [prd-flowforge.md](./prd-flowforge.md) (the rig/site split).
**Core law:** a theme is a **design language**, not a palette. It is tokens (color **and** non-color scales) plus a small set of primitives the shell ships and the site overrides. A visual or interaction capability that cannot be expressed as a token, a primitive, a slot, or a hook is a **contract gap**; fix it in coreforge, never in a per-site copy.

---

## 1. Why now (the audit)

The 1.2.0 theme pack is a real improvement: 13 semantic color tokens, four schemes, both halves, enforced by `theme:check` and `theme-parity`. But an audit of `web/src/styles.css`, `web/src/themes/default.css`, and `web/src/components/` shows the pack is **color-only** and the shell ships almost no primitives:

- The non-color scales — spacing, radius, shadow/elevation, z-index, motion (duration/easing), the type scale/line-height — are hardcoded in layout classes. A theme swap changes color but not rhythm.
- Forms are two dashboard-specific rules (`.dash-urlform input`, `.dash-paste textarea`); there is no field system.
- No loading state (spinner, skeleton, progress, `aria-busy`/`aria-live`), no empty state.
- No tooltip, no dialog/modal/toast/popover primitive, no media (video/audio/iframe/aspect-ratio/figure), no generic prose elements (`blockquote`, `hr`, `dl`, `details`, `mark`, `kbd`, `table`).
- No icon system (inline SVGs scattered), no `.sr-only`/skip link, no `prefers-reduced-motion`, no `prefers-contrast`/`forced-colors`, no `@media print`, no logical properties/RTL, no `::selection`/scrollbar tokens.
- Contrast is not asserted: the gates check token presence and both halves, not WCAG ratios.
- The docs lane (`docs/_layouts/default.html`) **duplicates** the whole palette by hand, and `web/src/theme.js` keeps a third `PAPER` map. Three copies drift.

The adopter evidence: civic-bestiary wanted one palette and had to fork `styles.css`/`theme.js`; a dark-preferring visitor gets `defaultMode: light` until they toggle; the docs theme is a copy, so a scheme change needs three edits.

## 2. The model (three layers)

| layer | owns | examples |
| --- | --- | --- |
| **Pack** (`web/src/themes/<pack>.css`) | tokens: color + non-color scales + type | `--space-*`, `--radius-*`, `--shadow-*`, `--z-*`, `--dur-*`, `--ease-*`, `--text-*`, `--leading-*`, the 13 colors, schemes |
| **Primitives** (shell CSS + small components) | the interaction/visual vocabulary | field, button, spinner, skeleton, tooltip, dialog, toast, media, prose, icon, skip link, `.sr-only` |
| **Layout kit** (R5 of the shell PRD) | the frame | nav/footer/drawer variants that compose the primitives |

The pack stays CSS-only and site-owned; the primitives are shell-owned and slot-overridable; the kit composes them.

## 3. Contracts

### T1 — Token contract (pack schema)
- Extend the pack beyond the 13 colors with named scales: `--space-1..8`, `--radius-{sm,md,lg,full}`, `--shadow-{sm,md,lg}`, `--z-{base,sticky,overlay,modal,toast}`, `--dur-{fast,base,slow}`, `--ease-{out,in-out}`, `--text-{xs..3xl}`, `--leading-{tight,base,loose}`, `--measure`.
- A pack must declare every scale; `theme:check` grows a scale-coverage leg.
- A `check-contrast` gate asserts WCAG AA for `ink/paper`, `ink-soft/paper`, `accent/paper` (and the light half) at 4.5:1 body / 3:1 large; fails a scheme that misses.
- The layout classes read tokens; no hardcoded space/radius/shadow/z/duration/type value in `styles.css` (a `check-tokens` sweep).

### T2 — Form contract
- A field system: `.field`, `.field__label`, `.field__help`, `.field__error`, `input`/`select`/`textarea`/`checkbox`/`radio`/`fieldset`/`legend`, `:focus-visible`, `:user-invalid`, `:disabled`, `aria-describedby`/`aria-invalid` wiring.
- Consistent height, padding, border, radius, error color, focus ring; a form grid.
- `check-forms` refuses a bare `input`/`select`/`textarea` in a site surface that is not inside `.field` (or documents the exception).

### T3 — Loading and feedback contract
- `Spinner`, `Skeleton`, `Progress` primitives; `aria-busy` on the busy region; `aria-live="polite"` for async status; an `Empty` state primitive.
- `check-feedback` refuses a loading surface with no busy/live announcement.

### T4 — Overlay contract
- `Dialog`/`Modal`, `Toast`, `Popover`: backdrop token, scroll-lock, focus trap + return, `Escape`, `aria-modal`/`role="dialog"`/labelled, inert background.
- The drawer and apps menu migrate onto the primitive (or declare a bespoke override).
- `check-overlays` proves the focus trap/return and the labelled role.

### T5 — Media contract
- `video`/`audio`/`iframe`/`embed` base styles, a responsive `aspect-ratio` wrapper, `figure`/`figcaption`, poster/captions guidance, `loading="lazy"`/`preload` convention.
- `check-media` refuses an `<iframe>`/`<video>` with no wrapper or no accessible name.

### T6 — Tooltip contract
- A CSS-only tooltip with hover **and** focus parity, `aria-describedby`, placement (top/bottom/left/right), no hover-only information.
- `check-tooltip` refuses a tooltip that is hover-only.

### T7 — Icon contract
- One registry (`web/src/icons.jsx` or a sprite), size/stroke tokens (`--icon-*`), `currentColor` convention, accessible labeling (`aria-hidden` for decorative, `aria-label`/`<title>` for meaningful).
- `check-icons` refuses a raw inline SVG in a page surface outside the registry (or documents the exception).

### T8 — A11y and utility contract
- Skip-to-content link; `.sr-only`/visually-hidden; `prefers-reduced-motion` guard; `prefers-contrast`/`forced-colors`; `::selection`; scrollbar tokens; `@media print`; logical properties (`margin-inline`, `padding-block`) and RTL readiness.
- `check-a11y` refuses a transition/animation with no reduced-motion guard, and a page with no skip link.

### T9 — Pack/kit registry
- `packs/public/themes/<name>/` and `packs/public/layouts/<name>/` are the shareable packs; the resolvers (`theme-pack`, `layout-kit`) check the site's local file, then the pack, then an npm package.
- `create --theme/--layout/--profile` selects a pack; `update` keeps the site's choice; the pack version is pinned and rollback-able.
- `check-pack` refuses a `site.config.theme.pack`/`layout.kit` that resolves to nothing.

### T10 — Docs-lane theme generation
- The docs lane stops hand-copying the palette: `sync` emits a `docs-theme.css` (or the docs layout imports the pack) from the same tokens.
- The apps-menu CSS lives once (the theme CSS), not in both `AppsMenu.jsx`'s `<style>` and `docs/_includes/apps-menu.html`'s `<style>`.
- `check-docs-theme` refuses a docs token that differs from the pack.

### T11 — One source for the paper/theme-color
- The `PAPER` map, the `index.html` pre-paint, the `theme-color` meta, and the docs layout derive from the pack.
- The `theme-color` updates on theme/scheme change (the switches set it), instead of the static light paper.
- `check-theme-boot` refuses a pre-paint/theme-color that disagrees with the pack.

### T12 — Ownership/template hygiene
- The `ownership` list matches what the template actually ships: `fonts.css`/`consent.js`/`lexicon.js` are either real placeholders or dropped from the list.
- The `AppsMenu` inline `<style>` moves to the theme CSS.
- The `pages.css` stub stays the site's; the shell primitives never live there.

### T13 — Testing the theme
- Source gates now (contrast, scale coverage, primitive presence, reduced-motion); axe-core/look-diff in the eyestruct/crashtest lane later.
- A fixture pack with a different scale proves a theme swap changes rhythm, not just color.

## 4. Rounds

- **R1** pack schema: the non-color scales + `theme:check` scale coverage + `check-contrast` + `check-tokens`.
- **R2** forms: the field system + `check-forms`.
- **R3** loading/empty: spinner/skeleton/progress + `check-feedback`.
- **R4** overlays: dialog/toast/popover + focus trap/return + `check-overlays`; migrate the drawer/apps menu.
- **R5** media: video/audio/iframe/aspect-ratio/figure + `check-media`. **Landed 2026-12-05** (the Kit page is its surface).
- **R6** tooltip + icons: the tooltip primitive + the icon registry + `check-tooltip`/`check-icons`. **Landed 2026-12-05**: `check-tooltip` closes the round.
- **R7** a11y/utility: skip link, `.sr-only`, reduced-motion, contrast/forced-colors, print, logical props + `check-a11y`.
- **R8** docs-lane parity: the docs layout reads the same tokens/pack (or a `docs-theme` surface), killing the three-copy drift (`styles.css`, `theme.js` PAPER, `docs/_layouts`). **Decided 2026-12-05** - generated `docs/assets/docs-theme.css` from the pack; see Round 6.

- **R9** pack/kit registry: `packs/public/themes`/`layouts`, the resolvers, `create --theme/--layout/--profile`, `check-pack`. **Landed 2026-12-05**: slices 1 and 2 (resolver + `check-pack`; the `ledger` pack and the swap law) and slice 3 (`create --theme/--layout/--profile`). R9 is complete.
- **R10** docs-lane generation + the paper/theme-color single source + the ownership/template hygiene + the theme testing (`check-docs-theme`, `check-theme-boot`). **Landed 2026-12-05**: the apps menu styled once, the paper derived with `check-theme-boot`, the ownership list cleaned with `check-ownership`, and `check-docs-theme`. R10 is complete.

## 5. Gates and acceptance

- Every round ships a gate **and a fixture that breaks it** (the battery has teeth).
- The dogfood renders with no visual regression; the four schemes keep both halves; the contrast gate passes at AA.
- A theme swap changes color **and** rhythm (space/type/radius), proven by a fixture pack with a different scale.
- The docs lane and `theme.js` stop hand-copying the palette.
- A11y checklist: skip link, focus visible, reduced motion, labelled controls, live regions, dialog focus, media names.

## 6. Risks and open questions

- **Over-abstraction**: too many primitives can be as bad as a fork. Mitigation: the primitives are opt-in classes; the shell default stays a working site.
- **Pack schema drift**: the pack is CSS-only; the scales are variables. Decide whether a pack may be a JS module (for the docs lane) or CSS only.
- **Docs lane**: does the docs theme read the web pack, or a sibling `docs-theme.css` generated from it? (Recommendation: one generated `docs-theme.css` from the pack, so the docs lane never hand-edits tokens.)
- **Version**: this is a **1.3.0** minor (new contracts), not a 1.2.x patch.
- **Testing**: do we adopt axe-core in the battery, or keep the source-level gates? (Recommendation: source gates now, axe in the eyestruct/crashtest lane later.)

## 7. Round findings (the search log)

### Round 1 — the CSS primitives
- Color tokens + four schemes + both halves are solid; everything else is thin. No `.field`, `.spinner`, `.skeleton`, `.tooltip`, `.dialog`, `.toast`, `.badge`, `.sr-only`, `.skip`, `.media`, `.prose`.
- `.btn`/`.btn-primary`/`.btn-ghost` exist but hardcode `padding: 9px 16px`, `border-radius: 8px`, `font-size: 14px`, `gap: 8px` — the non-color scale gap.
- The layout classes hardcode the space/radius/z/duration values; the pack has no scale tokens.
- `prefers-reduced-motion`, `prefers-contrast`, `forced-colors`, `@media print`, `::selection`, scrollbar, logical props, container queries: all absent.

### Round 2 — components, packs, docs includes
- `AppsMenu.jsx` ships a `<style>{STYLE}</style>` block; the docs `_includes/apps-menu.html` ships the same CSS again. Two copies, no tokens.
- `packs/public/` exists but has no `themes/` or `layouts/`; `layout-kit.mjs` resolves to `packs/public/layouts/<kit>/layout.jsx` (absent), and `theme-pack.mjs` only reads `web/src/themes/<pack>.css` — the shareable pack registry is half-built.
- The `ownership` lists `web/src/fonts.css`, `web/src/consent.js`, `web/src/lexicon.js`; the dogfood has none of them (dead refs), and the `head.html` prose promises font preloads + the consent bootstrap with no file.
- The drawer focus trap is real (Escape, Tab cycle, focus in/return) — keep it; the generic dialog primitive is still missing.
- `pages.css` is a 5-line stub (fine; it is the site's).

### Round 3 — content vocabulary
- `Home` uses `.hero`, `.band`, `.card`, `.chip`, `.pipeline`, `.attacks`, `.table-wrap`, `.lede`, `.eyebrow`, `.section`, `.wrap`, `.grid` — a marketing vocabulary, not a generic prose layer.
- No base for `blockquote`, `hr`, `dl`, `ol/ul` variants, `figure`/`figcaption`, `details`/`summary`, `mark`, `kbd`, `abbr`, generic `table`, `sup/sub`, `small`.
- The `.attacks` table is the only table style; a docs/content site needs a generic one.

### Round 4 — the palette copies and the boot
- The palette is hand-copied four times: `web/src/themes/default.css` (the pack), `web/src/theme.js` (`PAPER`), `web/index.html` (the pre-paint + a static `theme-color` of `#edf3f2`), and `docs/_layouts/default.html` (6 `paper:` lines).
- The `theme-color` meta is static light paper; it does not follow dark mode or the scheme, though `paperFor()` exists.
- The font loading is a manual "add your font imports here" comment, not a `fonts.css`/preload convention.
- The docs lane is a full copy, so a scheme change needs four edits and `theme-parity` only proves the copies agree, not that they derive from one source.

### Round 15 — R6 lands, and R5's park is retired (2026-12-05)

R6 was half-shipped: `Tooltip.jsx`, the icon registry, `check-icons`, and a Kit surface existed, but nothing gated the tooltip itself. `check-tooltip` closes it against WCAG 1.4.13 - described not labelled, Escape dismisses, hover and focus both open, the bubble stays in the DOM, the hidden state is `visibility`/`opacity` and not `display: none`, and no interactive element carries a native `title=`.

The first version of the gate passed on a fixture that had removed Escape, because it matched the word in the file's docblock. The gate now strips comments before reading source, and the fixture proves it. That is the same class of bug as the hand-copied paper: a check that reads prose is not a check.

R5's park is retired rather than re-opened. It was parked on "the dogfood ships no video/audio/iframe", and that stopped being true when the Kit page landed: `Media.jsx` (AspectBox, Figure), the `.media`/`.fig` CSS, and `check-media` are all exercised there. The contract is the one the round asked for - a frame holds its shape before the bytes arrive, audio is width-bound, a figure carries its caption - so R5 is landed, not dormant. `check-media` stays as the guard.

The round also caught a gap of its own: `Tooltip` accepts `placement` and T6 names four placements, but only `top` and `bottom` existed in CSS, so `placement="left"` silently rendered above the trigger. Both side placements landed, and the gate now refuses a placement the prop accepts but the stylesheet does not ship - the same "declared but not shipped" class as the dead ownership entries.

**Theme lane status:** R1-R10 landed. What remains in the PRD is T13's second half (axe-core and look-diff, which belong to the eyestruct/crashtest lane, not this one).

### Round 14 — R10 slice 4: the pack root goes flat (2026-12-05)

CI caught what the local battery could not: `npm run lint:packs` runs packstruct over `packs/public`, and packstruct reads every child as a pack. The `themes/` wrapper from R9 had no `pack.json`, so the gate failed with "pack.json missing" while `npm run check` stayed green - the two batteries do not share that gate.

The family convention settles it: poststruct and prestruct ship `packs/public/<name>/` flat, so `themes/` was coreforge inventing a namespace. `ledger` moved to `packs/public/ledger/`, `create --theme` vendors flat, `check-pack` scans `packs/public/*` for a `pack.json` (plus the nested `themes/*` as a fallback), and the resolver keeps the nested path last-but-one so a site stamped before this change still resolves.

The move exposed a second copy: `resolveThemePack` carried its own hardcoded list (`themes/`, then npm) while `packSearchPaths` carried the one the refusal message prints. That is why the flat pack resolved in one place and not the other. The resolver now walks `packSearchPaths`, so the two cannot disagree again.

**R10 is complete**, and this is the lesson worth keeping: a gate that only CI runs is a gate the local battery lies about.

### Round 13 — R10 slice 3: the ownership list, and the docs-theme gate (2026-12-05)

T12's audit found more than the three hooks the PRD named: `web/src/fonts.css`, `web/src/consent.js`, `web/src/lexicon.js`, `ConsentBanner.jsx`, `Email.jsx`, `Inline.jsx`, and `ShareButton.jsx` were all listed as site-owned and none of them existed. A dead entry is not inert: it reads as a promise that the site owns a hook the shell does not ship, and `update` carries a rule for a path nothing writes.

Decision: drop, do not invent placeholders. A stub file with no behavior is a promise too, and the adopter who wants a consent bootstrap is better served by `head.html` saying "add your own" than by an empty `consent.js` that nothing imports. `web/head.html` now says exactly that. `check-ownership` makes the list self-cleaning: every explicit site-owned and shell-owned path must exist (prefixes name slots, so they are exempt, and a docs-only site is exempt from `web/`), so the next dead entry fails the battery instead of aging quietly.

The second gate is `check-docs-theme`, the R10 item that was still open: it re-derives `docs/assets/docs-theme.css` from the pack (catching a generated file left behind by a swap, which `sync --check` also catches) and refuses a hand-copied hex palette in `docs/_layouts/default.html`, which `sync --check` cannot see because the layout is authored. Together the two close the "the docs lane re-copies the theme" risk from both sides.

Tests: `tests/ownership.test.cjs` proves the live list is real, the retired hooks stay out, and a re-added dead entry bites; `tests/docs-theme.test.cjs` proves a drifted asset bites, a hex palette in the layout bites, and a docs-disabled site passes with nothing to paint.

**R10 is complete.** The apps menu is styled once, the paper is derived, the ownership list is honest, and the docs lane is gated. The lane's remaining work is the R5-R7 primitives, which are parked where the dogfood has no surface to prove them.

### Round 12 — R10 slice 2: one paper, derived (2026-12-05)

T11's audit was worse than duplication: the hand-written `PAPER` map was wrong. `theme.js` gave `jade` the golden paper (`#121011`/`#f6f1e7`), but the pack's jade block overrides no `--paper`, so the cascade paints the base one (`#0a1113`/`#edf3f2`). Nothing could catch that, because the map was a copy and the copy was the only record.

`lib/theme-paper.mjs` resolves the effective `--paper` per scheme and per theme by walking the pack's blocks in document order, treating a block with no `[data-scheme]` as the base that applies to every scheme. `sync` generates two surfaces: `web/src/theme-paper.js`, the module the switches import, and `web/public/theme-boot.js`, a synchronous pre-paint script that applies the persisted theme and scheme and creates-or-updates the `theme-color` meta. The static meta and the inline map are gone from `index.html`, which now loads the boot; `check-theme-boot` re-derives both files, refuses drift, and refuses the two retired shapes if they come back.

The ledger pack derives its own warm paper (`#141310` dark, `#f8f5ef` light), so a swap now moves the first frame and the meta along with the CSS. `tests/theme-boot.test.cjs` pins the cascade, the live derivation, the two absences in `index.html`, the import, the ledger values, and the gate's refusal of a drifted file and a returning static meta.

**Remaining in R10:** the ownership list matching what the template ships, and the docs-lane generation beyond the token projection.

### Round 11 — R10 slice 1: the apps menu styled once (2026-12-05)

The audit found the drift T10 predicted, and worse than duplication: the docs copy was pre-tokenization. `web/src/styles.css` styled `.apps-menu__link` with `var(--space-9) var(--space-10)`, `var(--radius-5)`, `var(--text-10)`; `docs/_includes/apps-menu.html` styled the same classes with `10px 12px`, `8px`, `14px`, `12.5px`. So the docs menu did not follow a pack swap at all, which means the ledger pack would have shipped a web surface with one rhythm and a docs surface with another.

What landed: `web/src/apps-menu.css` is the one source, imported by `web/src/main.jsx` after `styles.css`. It carries the shared inner rules (tokenized) and the docs lane's `<details>` shell scoped to `details.apps-menu`, so the web build sees the shared half and ignores the disclosure half. `sync` projects the file into `docs/assets/apps-menu.css` under one GENERATED header, and the include drops its `<style>` block for a link. `sync --check` is the drift gate, the same mechanism R8 used for the palette.

`tests/apps-menu.test.cjs` pins six things: the include has no `<style>` and links the asset, the committed asset is the source verbatim under one header, the shared selectors exist in exactly one file, every pane rule is scoped to `details.apps-menu`, the shared block carries no hardcoded rhythm, and the web entry imports the sheet.

**Remaining in R10:** the paper/theme-color single source (`PAPER` map, pre-paint, meta, with `check-theme-boot`), the ownership list matching what the template ships, and the docs-lane generation beyond the token projection.

### Round 10 — R9 slice 3: create selects the layers (2026-12-05)

`coreforge create` gained the three flags the contract names. `--theme <pack>` resolves the name against the tool, then vendors a pack directory into the site's own `packs/public/themes/<name>/` and writes `theme.pack`. Vendoring is the decision worth recording: a stamped site owns its visual layer, so a retune is a local edit, a rollback is a name change, and `update` never touches the pack because it is not a shell file. A pack that lives only in the tool's own tree (`default`) is not copied, because the template already ships it.

Validation happens before a single file is written, the way the identity is: an unresolvable pack refuses and names the three paths it tried, an installed npm pack refuses with a reason (create cannot vendor what npm will install), and a `--layout` kit that is not under `packs/public/layouts/` refuses. `--profile` is checked with `checkProfile` against the route set the template actually ships, so `landing` and `content` stamp today and `docs`/`app` refuse with the gate's own reasons; when the routes work lands, the flag starts accepting them without a code change here.

`tests/create-theme.test.cjs` runs the real CLI five times: ledger vendored (two files), the config naming it, `active.css` and `docs-theme.css` carrying its paper, `check-pack --root` passing on the newborn site, no flags staying on `default` with nothing vendored, and the three refusals (bad theme naming all three paths and writing no tree, bad kit, unsatisfiable profile).

**R9 is complete.** The registry resolves, validates every shipped pack, proves a swap changes rhythm, and stamps a site that owns its layer. Next in the theme lane is R10: the apps-menu CSS living once, the paper/theme-color single source, the ownership list, and the docs-lane generation beyond the token projection.

### Round 9 — R9 slice 2: a second pack proves the swap (2026-12-05)

`packs/public/themes/ledger/` is the registry's first real pack, and its job is to prove the acceptance line the PRD wrote in section 5: a theme swap changes color AND rhythm. Ledger is print-derived: warm paper and graphite with a rust accent, a compact space ladder (one step tighter than default at most indices), smaller type steps, squarer radii (0/2/3/4 instead of 2/4/5/6), a 600px measure, and shorter durations. The four scheme presets stay (petrol is the base, the other three override only the accent trio), because a print theme's cast should not drift per preset.

`tests/theme-swap.test.cjs` is the teeth: the token name sets must be equal (a swap keeps the contract), at least fifteen of the thirty-plus rhythm steps must differ (the pack retunes the rhythm, not only the paint), the paper must differ, ledger must pass `check-theme-pack --pack ledger` with scale coverage, and a copy that drops `--space-7`, a token the layout reads, must be refused. The last case is the one that keeps the gate honest: the token is only load-bearing because the layout uses it.

`check-pack` grew a registry pass: every directory under `packs/public/themes/` is validated (manifest plus `check-theme-pack`), so a broken shipped pack reds the battery even when the site has not selected it. That is the difference between a registry and a folder.

**Next in R9:** slice 3, `create --theme/--layout/--profile`. The resolver, the manifest, and a second pack are in place, so the flags write a name that already has somewhere to resolve.

### Round 8 — R9 slice 1: the resolver and check-pack (2026-12-05)

The audit for this round found a live hole rather than a missing feature. `theme:check` ran `check-theme-pack` with no `--pack`, so it always validated `default`; nothing validated `site.config.theme.pack`. And `sync`'s `active.css` target returned null when the pack file was missing, so a typo in `theme.pack` produced no stylesheet at all, and every gate stayed green while the site rendered unstyled. `sync --check` could not catch it either, because the target skipped itself and there was nothing to compare.

What landed:

- `resolveThemePack(root, name)` in `lib/theme-pack.mjs`, with the order the PRD wrote: site file, then `packs/public/themes/<name>/`, then `node_modules/<name>/`. `packSearchPaths()` is exported so a refusal can name every place it looked.
- `readPackManifest(dir)` validates a pack that declares itself: schemaVersion 1, kebab name matching its directory, dotted semver, and an entry that stays inside the pack and exists.
- `lib/gates/check-pack.mjs` refuses an unresolvable `theme.pack` or a malformed pack, and refuses a named `layout.kit` that is not under `packs/public/layouts/`. `default` is the shell's own layout, the way petrol is the base scheme, so it needs no pack.
- `sync` keeps its skip (a temp tree may legitimately have no pack), but it prints `sync: WARN theme.pack "x" does not resolve` instead of passing silently. The gate is the refusal; the warning is the trail.
- `tests/pack-resolve.test.cjs`: seven cases over real temp trees. The search order is proven layer by layer, five manifest lies are refused, the gate exits 1 with all three paths named, a resolvable pack passes and names its layer, a named kit is refused while `default` passes, and the live tree passes.

Two decisions worth recording. The resolver accepts a bare npm package (a directory with `theme.css` or a manifest) rather than inventing a scoped naming convention, because a convention nobody has shipped is a guess. And `layout.kit` is checked but not yet consumed: nothing reads a layout pack today, so the gate validates the name and the consumption lands with the layout work.

**Next in R9:** slice 2, a second real pack under `packs/public/themes/` whose scale differs, so a swap changes rhythm and not only color, plus the fixture that proves it. Then slice 3, `create --theme/--layout/--profile`.

### Round 7 — R8 lands (2026-12-05)

The decision from Round 6 is code now. `lib/docs-theme.mjs` projects the pack into `docs/assets/docs-theme.css`: a character-walk scan takes every top-level rule whose selector is `:root`, `html[data-theme=...]`, or `html[data-scheme=...]`, copies the declarations verbatim, and drops everything else (component CSS stays in the pack for the web surface). `coreforge sync` writes it, so `sync --check` is the drift gate with no new gate to build, and `tests/docs-theme.test.cjs` pins the projection contract (every token block present, no component rule, deterministic, a pack with no tokens refuses, the committed file equals a fresh render, the layout links it and carries no hex palette).

`docs/_layouts/default.html` lost its whole hand-copied palette (the `:root`, the light block, and three schemes in both halves) and now keeps only docs-lane layout values plus one alias, `--ink-light: var(--ink-soft)`, which resolves through the generated token so it follows a scheme change for free.

Three things the round taught, each now guarded:

- **The parity gate read the wrong surface.** `check-theme-parity` looked for scheme blocks inside the layout; it now reads the generated file when it exists (the layout is the pre-R8 fallback), so a scheme that lands in the pack and not the docs lane still fails.
- **The brand census bites a comment.** The first draft of the layout comment named `coreforge` as the tool, and `check-brand-census` refused an identity literal in a docs surface. Reworded to "the sync step". The census is right: the docs lane ships to adopters who are not coreforge.
- **A new lib module breaks every temp-tree fixture.** `brand-contract`, `contracts`, and `theme-scale` copy `lib/*.mjs` into a temp tree to run the tool the way an install would; all three needed `docs-theme.mjs` added. That is the cost of the "one door, real code paths" test style, and it is cheap.

**Status:** R8 done. R9 (pack/kit registry) and R10 (docs generation beyond the palette, the paper/theme-color single source, template hygiene, theme testing) are unblocked and next.



The three remaining rounds are coupled, so the decision comes first and the code second.

**Decision: the docs lane reads one generated stylesheet, never a copy.** `coreforge sync` writes `docs/assets/docs-theme.css` from the pack (`web/src/themes/default.css`), and `docs/_layouts/default.html` links it after dropping its hand-copied palette block. Jekyll copies `docs/assets/` verbatim, so the docs lane gets the pack's tokens with no build step and no Ruby-side generation.

Why not the alternative (keep a parity-checked copy): a copy is a second truth, and `check-theme-parity` can only compare what someone remembered to compare. The three-copy drift this PRD opened with - `styles.css`, `theme.js`'s PAPER map, `docs/_layouts` - is exactly that failure mode, already realised once.

What this buys, and what it costs:

- R8's gate comes free: `sync --check` already refuses drift, so a hand-edited `docs-theme.css` is a red check with no new gate. `check-theme-parity` narrows to "the generated file carries both halves and the accent trio", which is the part a byte-compare cannot see.
- The template ships the generated file, so a stamped site's docs and its web surface agree on the day it is created. The adopter's docs deploy needs no change.
- Sub-question settled: the file carries the **default scheme in both halves** (the docs lane has no scheme switch), with the other three schemes emitted as comments naming their selectors - so a future docs switch has the shape without shipping dead rules.
- Sub-question left open for R10: `theme.js`'s PAPER map should read a generated JS module from the same source. Doing it in R8 would put a JS generator in the docs round; it belongs with R10's single-source work.

**Status of the three:** R8 decided, unstarted. R9 (pack/kit registry) and R10 (docs generation, paper/theme-color single source, template hygiene, theme testing) stay blocked behind R8's first commit - a registry of packs is not worth building against a docs lane that still hand-copies tokens.

### Round 5 — the pass, part one (2026-12-05)
Landed and green on `main` + `staging`, each round with its gate and its fixtures:

- **R1** the pack carries the scale (`--space-1..27`, `--radius-1..8`, `--text-1..20`, five leadings, `--z-*`, durations, `--ease-*`, `--measure`), plus `check-theme-pack` scale coverage, `check-contrast` (AA on 8 surfaces x 4 pairs), and `check-tokens` (267 declarations, zero literals). A fixture pack with a different rhythm proves a swap changes rhythm, not just color.
- **R2** the field system (`.field`, `.field__control`/`.control`, base controls, `:focus-visible`, `:user-invalid`, `:disabled`, `fieldset`/`legend`, `.form-grid`) and `check-forms`, which refuses a control that opts into no class `styles.css` declares.
- **R3** `Feedback.jsx` (Spinner/Skeleton/Progress/Empty), each self-announcing, and `check-feedback`, which refuses a silent primitive or a hand-rolled feedback class.
- **R4** `Overlay.jsx` (Dialog with a real Tab trap + scroll lock + focus return, Toast, Popover), `--shadow-1`/`--scrim` in both halves, and the apps menu migrated off its inline `<style>` onto Popover + the themed stylesheet. `check-overlays` reads the contracts from the source and refuses any component that ships a `<style>` block.
- **R7** the skip link -> `<main id="main">`, `.sr-only`, one global reduced-motion guard (the R3 per-primitive guard folded into it), `forced-colors`, and `print`; `check-a11y` holds them.

Findings worth carrying forward:

- **A test that mutates a shipped tree races the packer.** The placeholder-separation guard overwrote `templates/site/web/public/icon-512.png` while another test file ran `npm pack` over the same tree; a truncating write let the packer read a half-written file and die on `npm pack` EOF. Plant with a temp file + `rename` (atomic), never a truncating `writeFileSync`. The same pattern is in monoforge's template tests - check it there.
- **The apps menu was the only component carrying a `<style>` block**, and its radius/padding/stacking/shadow were literals no theme could reach. Any future component CSS goes to `styles.css`.
- **`check-tokens` covers `transition` but not `animation`**, deliberately: a spinner's speed is not rhythm. `line-height: 1` on an icon button is still a literal the sweep refuses - use `--leading-tight`.
- **R5 (media) is parked, not forgotten**: the dogfood ships no `video`/`audio`/`iframe`, so a media contract is dead CSS until a site needs one. It is independent of R8-R10.
- **R8/R9/R10 are the coupled three** (docs-lane parity, the pack/kit registry, docs generation): they all turn on one decision - whether the docs lane reads a generated `docs-theme.css` from the pack (the recommendation in section 6) or keeps a parity-checked copy. Settle that first; doing any of the three alone will be redone.
