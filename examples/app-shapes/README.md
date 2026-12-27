# App shapes

Two real trees coreforge 1.11 must ingest without imposing a layout. Both are recipes plus the smallest web half that proves the declared roots: a root-level app (Gistory) and several nested roots under `web/` (Vant).

`recipe.json` is the railyard seam: identity answers, the web shape, and the provider list. `coreforge app recipe <file> [dir] --json` resolves it without writing. `site.config.js` is the same shape `create`/`sync` reads, so the example is also a fixture for `webApps`, `web.root` and ownership.

The two files are deliberately not full sites: they carry no build output and no provider runtime. They exist to keep the shapes executable and reviewable.
