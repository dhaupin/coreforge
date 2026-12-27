### Security

- The generated publish lane no longer trusts a release config value as shell syntax. `cratesPackage` must be a Cargo package name (letters, digits, `-`, `_`): a `release.config.json` value such as `x'; echo PWNED; #` used to render both a broken `SEL='…'` line and an unquoted `cargo publish -p …`. Environment names are held to the characters GitHub environment names actually use, because they land inside a `${{ … }}` expression.

### Fixed

- `create` and `publish declare` refuse a value flag with no value instead of consuming the next flag. `create --name --url https://x --repo o/x` used to read `--url` as the name and report "two destinations" for the URL; `publish declare --publishes` fell through to "no publishers". Both now exit 2 with `--flag needs a value`.
- `publish declare` names a malformed `release.config.json` on the write path (`release.config.json: not valid JSON - …`) instead of printing a bare `JSON.parse` message. It also renders the lane before writing either the config or the lane, so a refused declaration leaves the tree exactly as it found it.
- `update` reads a site's `package.json` / `web/package.json` through the named JSON reader: a truncated manifest is `web/package.json:2: not valid JSON - …`, not a `JSON.parse` stack out of `mergePackage`.

- The island registry (`web/src/AppIslands.jsx`) is site-owned. It says "register your island components here", but the classifier read it as a shell file, so `update` could treat a site's island table as a shell edit (and replace it). The engine (`web/src/islands.js`) stays shell-owned; only the registry moves.
