### Added

- `web.apps` (external mode): one identity, docs lane and release lane with several built web surfaces. Each entry names `root` (required), `dist`, `build`, `identityView` and `tokens` relative to its root; `sync` fans the identity/token views out to every app that asks, `build` runs each app's script in its own root and audits every declared `dist`, `check` runs the head/shipped/performance/static-profile gates per dist and the lock gate over every app manifest/lock pair, and `update` leaves every app root alone. `web.apps` is refused alongside the single-root fields; duplicate roots/dists and missing roots are named (Vant dashboard/home/relay is the reference shape, Vant #816).

### Fixed

- `check-nav` leaves an external app's nav vocabulary alone, because its route table lives in the app's own `ssr.config.js` (the same seam `check-profile` already honors).
- `build` prechecks/installs every declared app root, not only the first, and `check` names the `web apps ... -> ...` fleet in its external skip line.
