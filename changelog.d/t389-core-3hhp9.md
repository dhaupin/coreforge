### Fixed

- `coreforge app plan`/`app add` no longer require `web/src/AppIslands.jsx` for an external app. An external app owns its client island registration; the plan reports that as a warning and writes only `site.config.js` and the provider lock. Shell sites keep the lazy registry write.
