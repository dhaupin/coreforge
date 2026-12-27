### Added

- **Namespaced contributions** (`lib/contributions.mjs`): every hook and island is `${namespace}:${name}`. `coreforge:islands` is the shell's site-owned slot, `prestruct:islands` is the prerender dependency, `freestruct:*` is the docs post-render layer, and a provider island is `<provider-id>:<name>`. A bare `requires: ["islands"]` is refused with the namespace that owns it; a provider id may not shadow `coreforge`, `site`, `prestruct`, or `freestruct`.
- **`coreforge app health [dir]`**: env presence by name (public/private, never values) and declared `server.health` endpoints, with `--resolve` probing them and `--base` setting the origin.
- **`coreforge app recipe <file> [dir]`**: the `coreforge.recipe@1` railyard seam - identity answers, web shape, and providers resolved without writing.
- **App shape examples** (`examples/app-shapes/`): the Gistory repo-root app and the Vant nested `web.apps` tree, each a recipe plus the smallest executable web half.

### Changed

- Provider descriptors require namespaced hooks (`coreforge:islands`, `coreforge:functions`, ...); a dependency hook such as `prestruct:islands` is reported as a dependency requirement, never satisfied by the shell.
- Provider island registry keys are namespaced (`booking:checkout`), so two providers can offer a local island name without colliding. A bare site island remains `site:<name>` for classification.
- `app list` prints the namespaced island ids; `app health` and `app recipe` are in the CLI help and the `--json` seam.

### Fixed

- `lib/template.mjs` protects the `coreforge:` namespace, so a stamped docs page keeps `coreforge:islands` instead of rewriting it to the adopter's name.
- An integration id can no longer shadow a layer namespace (`coreforge`, `site`, `prestruct`, `freestruct`), even when its descriptor names the reserved id. Provider descriptors refuse unknown keys, so a `require` typo cannot be silently ignored.
- `app plan` no longer calls two providers' same local island name a collision; the registry key is namespaced (`one:booking`, `two:booking`), and only an already-owned key is refused. `app add` reconciles a hand-declared integration's registry and lock, removes islands the descriptor dropped, refreshes an island whose entry path or source changed, and `check-integrations` now compares the lock's island receipt and the registry entry it names.
- `app health --base` refuses a non-absolute URL instead of throwing out of the URL parser. A recipe provider plan resolves before its host tree exists (the hook is reported as `missing`, not faked).
- `web.apps` refuses overlapping app roots (including a root app at `.` beside another root), so one app cannot be built and audited twice.
- The config-span lexer now finds a quoted top-level key, so `app add` can edit a JSON-shaped `site.config.js` without rewriting its formatting.
