### Fixed

- `check-shipped` now reads the tree's `poststruct.config.js` and `.mjs` (poststruct's own precedence), not only `.json`: its `checks`, `packs`, `language.textDirs`, `scope.is404` and `maxWarnings` are preserved instead of being replaced by the shell defaults. Gistory's and Vant's real configs are JS, and Gistory's tree now passes the shipped leg against its own budget and rule overrides.
- An external app with `docs.enabled: false` keeps its own docs nav: `check-nav` no longer grades `docs/_data/nav.yml` against coreforge's permalinks, and `update` no longer adds the docs deploy workflow back.
- `check-profile` no longer requires an external app to duplicate the shell's `/`, `/terms` and `/privacy` routes in `site.config.js`; the app's own route table stays authoritative, and the profile name is still validated.
- Added the dashboard-style nested app (`web.root: 'web/dashboard'`) to the web-root fixture, alongside the Gistory-style root app, so both adoption shapes are held by the battery.
