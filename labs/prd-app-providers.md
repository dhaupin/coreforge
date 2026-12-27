# App providers: the 1.11 attachment contract

Status: DRAFT for 1.11.0. Task key: `T383-CORE-8T043`. Audience: coreforge, appstruct, railyard, and any independent package that wants to attach to a coreforge site without inheriting its layout.

## The problem this solves

A coreforge site starts small: a landing, a few pages, docs, a release lane, done in an afternoon. Months later the site needs booking, auth, uploads, a dashboard, or a server. Today the only supported jump is "become an external web app" (`web.mode: 'external'`), which is right when the app IS the web, but too heavy when the site is still a site and one page needs to be interactive.

The same question appears on the other side of the family: appstruct has a runtime and its own project, railyard orchestrates mounts and recipes, and independent packages want to ship one useful capability without becoming a platform. Coreforge must be able to ingest all of them without knowing their internals, without taking over the site's identity, and without making "enabled appstruct" a one-way door.

The rule this document adopts: **coreforge is the host, not the platform.** Coreforge owns identity, layout/build/audit, docs, release, and the attachment contract. A provider owns its own runtime, data, auth, SDK, and project. Railyard owns orchestration, not build logic.

## Principles

- **Data, not code, at connect time.** A provider is described by a descriptor. Coreforge reads it, validates it, plans against it, and writes only the names it was told to write. It never executes arbitrary setup code from a descriptor.
- **Capabilities, not brands.** Coreforge knows `auth`, `booking`, `uploads`, `build`, `template`; it does not have an appstruct-shaped branch in `site.config.js` or `lib/`.
- **Progressive, not forced.** Static remains the default. Islands are an opt-in middle. External web is the full-app end. A site can stop at any rung.
- **Every change is visible and reversible.** `plan` prints the diff before `add`; `remove` reverses it; `doctor` names residue.
- **No layout lock-in.** A provider may request a hook or an island slot. It may not rewrite a page, the identity, the theme, or the nav.
- **No hidden dependency.** The default appstruct descriptor ships with coreforge; the appstruct runtime package remains appstruct's, pinned by the site. Coreforge never imports appstruct.
- **Railyard uses the CLI, never `lib/`.** Machine-readable plans and receipts are the seam.
- **Generated writes go last.** A refused plan or render leaves the tree as it found it (the same discipline T382 applied to `publish declare`).

## Terminology

- **Provider**: anything that implements `coreforge.provider@1`; a platform, one capability, one island, a server connector, or a builder/template adapter.
- **Integration**: a provider selected by a site and recorded in `site.config.js` plus the provider lock.
- **Role**: what the provider can do in the tree (`platform`, `client`, `server`, `build`, `template`).
- **Capability**: the user-facing feature (`auth`, `booking`, `uploads`, `data`, ...).
- **Island**: a server-rendered `<pre-island>` slot whose component mounts in the browser after the page is usable.
- **External layout**: the existing `web.mode: 'external'` shape where the app owns its web source and coreforge owns identity/docs/release/build.
- **Recipe**: a railyard-side bundle of identity, preset, provider list, and optional template/build provider. Coreforge resolves it; railyard records it.

## The provider contract (v1)

Convention: a package or local directory carries `coreforge.provider.json` at its root. A package may also expose it with `package.json` `"coreforge": { "provider": "coreforge.provider.json" }` so a resolver can discover it without guessing. The descriptor is data-only.

```json
{
  "contract": "coreforge.provider@1",
  "id": "appstruct",
  "version": "1.2.0",
  "roles": ["platform"],
  "capabilities": ["auth", "booking", "uploads"],
  "client": {
    "type": "react-islands",
    "islands": [
      { "name": "booking", "entry": "./client/Booking.jsx", "load": "visible" }
    ]
  },
  "server": {
    "kind": "http",
    "base": "/api",
    "health": "/api/health"
  },
  "build": { "script": "build", "cwd": "." },
  "env": [
    { "name": "APPSTRUCT_URL", "public": true },
    { "name": "APPSTRUCT_TOKEN", "public": false }
  ],
  "requires": ["islands", "functions"]
}
```

Field rules:

- `contract` must be `coreforge.provider@1`. A mismatch refuses by name; no best-effort reading.
- `id` is the integration id. It must be a plain identifier and unique in the site.
- `version` is the provider's own semver. The site pins an exact version; the lock records the resolved descriptor hash.
- `roles` is the allowlist that controls what coreforge may do. An unknown role refuses.
- `capabilities` are advertised, never assumed. A site selects the subset it wants.
- `client` is optional. `type: 'react-islands'` is the initial type; `islands[].entry` is confined to the provider root; `load` is `eager`, `visible`, or `idle`.
- `server` is optional. `kind` is `http`, `pages-functions`, or `external`; `base` and `health` are path names, never credentials.
- `build` is optional. It names the package's own script and cwd; coreforge runs it and audits the configured `dist`.
- `env` declares names and whether they are public. Values never live in the descriptor, `site.config.js`, or the lock.
- `requires` names hooks the site must provide (`islands`, `functions`, `shellAfter`, ...). Coreforge checks them.

A provider that only ships one island is one descriptor with `roles: ['client']` and one island entry. A provider that only ships a server is `roles: ['server']`. A builder adapter is `roles: ['build']`. The same resolver handles all four ingestion paths.

## Site config and the lock

The site config stays small and readable. A provider-specific name never appears as a special field:

```js
integrations: [
  {
    id: 'appstruct',
    source: '@appstruct/coreforge-provider',
    version: '1.2.0',
    capabilities: ['auth', 'booking'],
  },
]
```

`source` may be an npm package, a local path, or a built-in descriptor id. `version` is exact for an external package. The actual dependency lives in `package.json`; the intent lives in `site.config.js`.

A generated, committed lock proves the two agree:

```json
{
  "contract": "coreforge.providers@1",
  "integrations": [
    {
      "id": "appstruct",
      "source": "@appstruct/coreforge-provider",
      "version": "1.2.0",
      "descriptorSha256": "...",
      "roles": ["platform"],
      "capabilities": ["auth", "booking"],
      "files": ["web/src/AppIslands.jsx"],
      "env": ["APPSTRUCT_URL", "APPSTRUCT_TOKEN"]
    }
  ]
}
```

`doctor` refuses a lock whose descriptor hash, package version, or generated files no longer match. `app remove` removes the integration entry, the lock entry, and the files it generated; it never deletes a file the site edited.

## The four ingestion paths

1. **App platform** (`roles: ['platform']`). Appstruct is the first reference. It may contribute client islands, server endpoints, env names, and, when explicitly asked, an external web layout. The platform keeps its own project; coreforge never copies appstruct internals.
2. **A la carte capability** (`roles: ['client']` or `['server']`). A booking widget, an upload button, a contact form handler. One capability, one descriptor, same commands.
3. **Independent package**. Any npm package or local directory with a descriptor. The package's own CI runs `coreforge app validate <dir>`; coreforge does not require family membership or a central registry.
4. **Builder/template adapter** (`roles: ['build']` or `['template']`). Railyard can pass a build system or starter this way. Coreforge runs the build and audits the result; it does not learn Vite, Jekyll, or a vendor's build tool.

The default appstruct connection is a shipped **descriptor**, not a hard dependency: `app add appstruct` works out of the box, prints the install command for the runtime package, and writes only config, lock, and site-owned starter hooks. Appstruct's own project remains the appstruct project.

## The progressive ladder

**Static (default).** `create` stamps the shell; no integration, no app runtime, no global provider. A hair salon can ship a landing, pages, terms, privacy, docs, and a release lane in an afternoon.

**Islands (the middle).** The site keeps its prerendered pages. A provider contributes one island; the page author places `<pre-island>` where it belongs, or `island new` scaffolds a site-owned starter. Only that hole hydrates. Fallback content is visible to crawlers and to a reader before the island mounts.

**External web (the full app).** `web.mode: 'external'` remains the shape for an app that is the whole web. Coreforge owns identity, docs, release, build, and output audits; the app owns its entry, layout, routes, index.html, vite/ssr config, and source. `web.root`, `web.dist`, `web.build`, and `web.apps` already cover root-level and nested app shapes (issue #477).

A provider may request `layout: 'external'` only with an explicit flag (`coreforge app add appstruct --layout external --root ./salon-app`). The default is never to replace the site's web half.

The salon timeline is the acceptance story: month one is a static `coreforge create`; month six is `coreforge app plan appstruct --capabilities booking` followed by `app add`; month twelve is `--layout external` only if the whole site has become the app.

## Hooks

The existing site-owned hooks become a named contract rather than prose. One table in `lib/hooks.mjs` (or the equivalent) should own the paths, ownership, and slot names; gates and providers read it.

| Hook | Path / mechanism | Owner |
| --- | --- | --- |
| head | `web/head.html` | site |
| shell before / after | `web/src/pages/shell.jsx` | site |
| layout slots | `web/src/pages/layout.jsx` (`Nav`, `Main`, `Aside`, `Footer`, `Layout`) | site |
| nav | `web/src/pages/nav.js` + `site.config.nav` | site |
| routes | `web/src/pages/routes.jsx` + `site.config.routes` | site |
| SEO | `web/src/pages/seo.js` | site |
| styles | `web/src/pages.css` | site |
| islands | `web/src/AppIslands.jsx` (registry) + `web/src/islands.js` (engine) | site registry, shell engine |
| server | `functions/`, `migrations/` | site |
| build lifecycle | `site.config.build.prebuild/postbuild/check/verify` | site |

A provider declares `requires`; coreforge verifies the site has those slots. Coreforge may append to a site-owned registry or scaffold a missing site-owned file, but it never rewrites a page to inject itself. In an external app, coreforge does not write app source at all: it names the hooks the app must provide and stops.

## Islands

The island contract is deliberately prestruct-like and HTML-first:

```html
<pre-island data-pre-island="booking" data-pre-load="visible" data-pre-props='{"service":"cut"}'>
  <span class="island-loading">Loading booking…</span>
</pre-island>
```

Rules:

- `<pre-island>` is a custom element. Server prerender passes it through; only the browser mounts the component.
- Props travel as serializable JSON in `data-pre-props`, validated and escaped at the boundary. No functions, DOM nodes, or secrets.
- The registry maps names to lazy imports (`() => import(...)`) so an island is code-split and does not run on every page.
- Load strategies are `eager`, `visible` (IntersectionObserver), and `idle` (requestIdleCallback).
- Fallback children stay visible until the island mounts; they are the no-JS/crawler story.
- An island owns its own provider if it needs one. Coreforge does not add a global React provider.
- The `static` profile continues to refuse any island: no client entry, no island placeholder, no bundle.
- `check-islands` will compare registry keys, source placeholders, and the built output; an unknown placeholder, duplicate registration, invalid load strategy, or malformed props refuse by name.

The T382 hardening pass already moved `web/src/AppIslands.jsx` into the site-owned set, because its own comment invites a site to register components. `web/src/islands.js` stays the shell engine.

## Server / srv

`functions/` and `migrations/` remain site-owned product code. A provider's `server` block says what it needs:

- `kind: 'http'`: an external API; coreforge knows the base path and health URL, and links to it.
- `kind: 'pages-functions'`: the provider or site ships Pages Functions under `functions/`; coreforge audits the route boundary but does not deploy or migrate.
- `kind: 'external'`: the integration is a hosted service; coreforge only records the mount and health check.

Coreforge never runs migrations, never stores secrets, and never reads a secret value. `doctor` checks that required env names exist and that the health target is configured; it does not make a network call unless `--resolve` is explicitly passed.

## Commands and UX

The user-facing verb is `coreforge app`; the config key is `integrations` to avoid colliding with `site.apps` (the suite launcher) and `web.apps` (the external fleet shape).

- `coreforge app list` — resolved integrations, versions, roles, capabilities, missing env names.
- `coreforge app plan <id|path> [--capabilities ...] [--layout ...]` — the diff: config, lock, generated files, required hooks, env names, conflicts. No writes by default.
- `coreforge app add <id|path> ...` — apply the plan; writes config, lock, and site-owned starters only.
- `coreforge app remove <id>` — reverse the generated half; leave user edits and report residue.
- `coreforge app validate <dir>` — validate a package's descriptor in its own CI.
- `coreforge app doctor` — versions, hashes, hooks, env names, mount collisions, residue.
- `coreforge island new <name>` — scaffold a site-owned island and registry entry; `coreforge island list`.

Every mutating verb needs `--json` for railyard. `plan` is the trust surface: it prints exactly what would change, and `add` is the only verb that writes.

A plan should read like this:

```text
+ site.config.js: integrations[] entry
+ coreforge.providers.lock.json: appstruct 1.2.0 (resolved)
+ web/src/AppIslands.jsx: booking -> ./islands/Booking.jsx (site-owned)
+ .env.example: APPSTRUCT_URL
  no page rewritten
  no theme changed
  no identity changed
```

## Railyard seam

Railyard is the orchestrator: it holds mounts, selects recipes, and opens PRs. It should use only the CLI and JSON, never `lib/` internals.

- `coreforge app plan --json` — planned writes, conflicts, hook requirements, env names, descriptor hash.
- `coreforge app list --json` — resolved providers and capabilities.
- `coreforge app validate --json` — a provider package's own conformance.
- `coreforge doctor --json` — health and residue.
- `coreforge blocks --json` — template bytes and hashes (the existing factory seam).
- `coreforge build` — the one build entrypoint. A provider's `build` role names the script; coreforge runs it and the output audits. Railyard does not need to know the build system.

A railyard recipe is data: identity answers, preset, provider list, and an optional template/build provider. Coreforge resolves it and returns a plan/receipt; railyard records and opens the PR. If a package has no build contract, coreforge refuses by name and says to supply one (or take it to monoforge); it does not guess.

## Security and stability guardrails

- Descriptor files are data only. No remote code, no `postinstall`, no hidden installs. Any install is an explicit user action, or a documented flag.
- Paths in `client`, `server`, and `build` are confined to the provider root: no absolute paths, no `..`, no symlink escape.
- Roles and capabilities are allowlists; unknown values refuse.
- Mounts and routes must not collide with `site.config.routes`, the docs nav, or another integration's mount.
- Env entries carry names and public/private only; `doctor` checks presence, never prints values.
- Exact version pins plus descriptor hashes in the lock; drift refuses.
- Generated shell/YAML must be quoted for the data that reaches it. T382 fixed the analogous `cratesPackage` and environment-name injection; provider descriptors get the same treatment.
- `add` writes only after a successful render/plan; `remove` is first class; `doctor` reports residue it cannot safely delete.
- No identity, theme, nav, or page overwrite. A provider can advertise an island; the site chooses the slot.

## What coreforge will not do

- It will not become a platform or host appstruct's data/auth runtime.
- It will not import appstruct, or special-case appstruct fields in `site.config.js`.
- It will not force an SPA, a global provider, or a client bundle onto a static site.
- It will not copy a provider's project into the shell.
- It will not silently scaffold a page an adopter did not ask for.
- It will not run a build system it does not have a provider contract for.

## Landed file layout (1.11.0 so far)

```text
lib/providers/contract.mjs        validate coreforge.provider@1
lib/providers/resolve.mjs         descriptor lookup, package/local/built-in resolution
lib/contributions.mjs             namespaced hook/island classifier (shell/site/dependency/provider)
lib/providers/plan.mjs            diff, collisions, namespaced hooks, env names, registry actions
lib/providers/health.mjs          env presence + declared health endpoints
lib/providers/recipe.mjs          coreforge.recipe@1 resolution (railyard seam)
examples/app-shapes/              gistory root + vant nested recipe/tree fixtures
lib/providers/config.mjs          narrow site.config.js integrations[] lexer edit
lib/providers/materialize.mjs     add/remove writes, lock/receipt
lib/providers/descriptors/appstruct.json   the default descriptor (data only)
lib/islands.mjs                   shared island-registry lexer/editor
lib/gates/check-integrations.mjs  installed, pinned, hooked, collision-free, lock match
lib/gates/check-islands.mjs       placeholder/registry/load-strategy contract
web/src/AppIslands.jsx            site-owned registry (T382; lazy shape documented)
web/src/islands.js                shell-owned engine (lazy + data-pre-props)
docs/apps.md                      adopter-facing seam, commands, shapes, gates
```

## Phases for 1.11.0 (status at T388)

1. **Contract + resolver + read-only CLI.** DONE (T384): descriptor schema, local/package/built-in lookup, `app list`, `app plan`, `app validate`, `--json`, fixture providers, appstruct as the first built-in data descriptor.
2. **Materializer + lock + doctor.** DONE (T385/T386): `app add/remove`, `coreforge.providers.lock.json`, narrow config/registry edits, `check-integrations`, and lock drift. Provider files are never copied or edited.
3. **Island contract.** DONE (T386/T387): lazy `{ load }` registry, `data-pre-props`, `check-islands`, starter registration on `app add`, collision refusal, `app remove` reversal. `island new` remains a convenience, not a correctness gap.
4. **Server/srv role + appstruct baseline.** DONE (T391-CORE-8YTY2): the descriptor validates `server.base`/`kind`/`health`, role, env names (including optional `required: false`), and mounts; `coreforge app health` checks env presence without reading values and probes declared health endpoints with `--resolve`. The appstruct baseline is the built-in descriptor plus the booking fixture; the hair-salon example remains a provider package outside this repo.
5. **External/platform layout + railyard recipe JSON.** DONE (T391-CORE-8YTY2): `web.mode: 'external'`/`web.root`/`web.apps`/identity view/dist ship (issue #477); `coreforge.recipe@1` and `coreforge app recipe <file> [dir] --json` resolve identity answers, web shape, and providers without writing; `examples/app-shapes/gistory-root/` and `examples/app-shapes/vant-nested/` are executable fixtures for a root app and nested roots.

The read-only slice did what it promised: a platform provider, a one-capability package, and a builder adapter all resolve through one descriptor and produce the same plan shape. Both gates fail at cause and run in `coreforge check` and the local battery.

## Decisions taken by the landed slices

- **A contribution is namespaced by layer.** Every hook or island is `${namespace}:${name}`: `coreforge:islands` is the shell's site-owned registry, `prestruct:islands` is the dependency runtime, `freestruct:postBuild` is the docs post-render seam, and `<provider-id>:<island>` is a provider's component. A bare `requires: ["islands"]` is refused; a bare island key is `site:<name>`. The classifier is `lib/contributions.mjs`, and the contract, plan, gates, and docs read it. Provider ids may not shadow `coreforge`, `site`, `prestruct`, or `freestruct`.

- Config name: `integrations` (confirmed; `app` already means the roster and the external web mode).
- Descriptor file name: both `coreforge.provider.json` and `package.json` `coreforge.provider`; a local path may point at either.
- The built-in appstruct descriptor ships inside coreforge as data. The runtime package stays appstruct's; `app add` warns when it is not installed, and the lock records `builtin: true`.
- Lock file: `coreforge.providers.lock.json`, committed; `check-integrations` compares it field by field and names the provider to re-add.
- External composition: islands are the default; multi-output composition is still its own design.
- `template` stays the `coreforge blocks`/`create --preset` seam; `app add` does not copy arbitrary template trees.
- `check-islands`: literal placeholders must be registered, names unique, `data-pre-load` in `eager|visible|idle`; props size stays a runtime concern until a real payload needs a bound.

## Links

- coreforge#477 — `web.mode: 'external'` root/nested app roots (shipped).
- T382-CORE-V8PBD — input-boundary hardening, including the site-owned island registry.
- `AGENTS.md` — the ownership contract and the six (soon seven) site-owned hooks.
- `DEPLOY.md` — the external app, functions/migrations boundary, and build lifecycle.
- `packs/README.md` — the family pack contract; providers are not required to be packs, but a pack can ship one.
