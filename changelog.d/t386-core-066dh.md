### Added

- `check-integrations` (tier 2): once a site declares `integrations[]`, every provider descriptor resolves and the committed `coreforge.providers.lock.json` matches it field by field. A missing lock, stale lock entry, descriptor drift, missing provider, or malformed lock fails by name; a static tree passes.
- Islands now support lazy registration (`{ load: () => import(...) }`) and serializable `data-pre-props` props. The site-owned `AppIslands.jsx` documents both shapes.
- `check-islands` (tier 2): every literal `<pre-island data-pre-island="name">` has a registry entry, registry names are unique, and `data-pre-load` is one of `eager`, `visible`, `idle`.
