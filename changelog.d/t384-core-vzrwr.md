### Added

- `coreforge app list`, `app plan`, and `app validate` read a data-only `coreforge.provider@1` descriptor from a local directory, an installed package (`package.json` `coreforge.provider` or `coreforge.provider.json`), or a built-in id. The verbs resolve roles, capabilities, islands, server mounts, env names, required hooks, and descriptor hashes; `plan` prints the `site.config.js` and future provider-lock actions without writing anything. `--json` is the railyard shape.
- `lib/providers/descriptors/appstruct.json` is the first built-in descriptor. It is data shipped with the tool, not an npm dependency: appstruct keeps its own runtime package, and the default connection never imports it.
