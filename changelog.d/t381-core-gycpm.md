### Fixed

- `check` keeps its config-only gates awake on an external or docs-only tree. T380 grouped them with the web-source gates and silently retired two laws that do not read the app's source: the shared-page Liquid check (a page both halves render) and the app-roster order check (which reads `site.config.apps`). Both run again, and the app-roster gate now wakes on a declared roster even when the app owns its menu at another path, with external-app regressions in `tests/web-root.test.cjs`.
