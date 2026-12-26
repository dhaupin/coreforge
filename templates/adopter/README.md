# __NAME__

__NAME__ is a site built on the struct-family shell: a landing (React + prestruct), a docs rig (Jekyll + freestruct), and the CI lanes that keep both honest.

- Site: __SITE_URL__
- Docs: __DOCS_URL__
- Repo: __REPO_URL__

## Run it

```bash
npm install
npm install --prefix web
npm run build          # prerender the landing into web/dist
npm run docs           # build the docs (needs Ruby + bundler)
```

`npm test` runs the gates (`coreforge check`). `npm run sync` regenerates the docs config, the webmanifest, and the other non-JS surfaces from `site.config.js`; `npm run sync:check` refuses drift. `npx coreforge doctor` is the full truth battery.

An external app runs its own install and build in `web.root`, or in each `web.apps` root; the `--prefix web` commands above are the shell's default.

## Identity

Edit `site.config.js`. It is the one identity file: the docs config, the webmanifest, and the SSR config all derive from it, and the brand census refuses a literal that lives anywhere else. The landing copy lives in `web/src/pages/Home.jsx`; the docs home in `docs/index.md`.

## Already have an app?

If this repo already had a web half, set `web: { mode: 'external' }` in `site.config.js` and name its `root`, `dist` and `build` (plus `identityView`/`tokens` when the generated views move) - or name several roots with `web.apps`. coreforge keeps the identity, the docs lane and the release lanes, and leaves the app's entry, layout and routes alone. See coreforge's DEPLOY.md for the full contract.

## Deploy

See [DEPLOY.md](./DEPLOY.md). For the shell's landing, the Cloudflare Pages project is rooted at `web`; an external app uses its own `web.root` and `web.dist` instead. The docs deploy through the shared freestruct lane in `.github/workflows/docs-deploy.yml`.

## Update the shell

```bash
npm update coreforge
npx coreforge update --check
npx coreforge update
```

The update never clobbers the site. Shell-owned files are replaced only when you have not modified them; a modified shell file gets the new version in `.coreforge/updates/` and a report. Site-owned files (`site.config.js`, the pages, the docs, the art, the repo docs, `package.json`) are never overwritten. The receipt is `.coreforge/stamp.json`. If you stamped before the receipt existed, run `npx coreforge update --adopt` once. The update also prints a `needs:` list - site-owned files the new shell imports and your tree does not have yet - and `npx coreforge update --write-needs` seeds them, drafting `pages/routes.jsx` from your own `site.config.js` routes for you to review. [AGENTS.md](./AGENTS.md) carries the ownership contract.
