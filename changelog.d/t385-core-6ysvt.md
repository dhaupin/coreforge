### Added

- `coreforge app add <id|path>` materializes the read-only plan: it appends or replaces the integration in `site.config.js` and writes the committed `coreforge.providers.lock.json` with the descriptor hash, roles, capabilities, files, hooks, and env names. It refuses before either file is touched when the plan is not clean.
- `coreforge app remove <id>` reverses the generated half (config entry plus lock entry) and leaves the provider package and its files alone.
- The config edit is a narrow lexer edit: it preserves the site's comments, spreads, nav, routes, and formatting, and refuses a shape it cannot edit by name. Lock writes use sibling temp + rename.
