# Deploy __NAME__

## The landing (Cloudflare Pages)

Create a Pages project connected to __REPO_URL__. Use:

- Framework preset: None (or Vite)
- Root directory: `web` (lowercase; `Web` is a different directory)
- Build command: `npm run build`
- Build output directory: `dist`
- Node version: 20.19 or newer

The build runs `prestruct build`: it prerenders every route into `dist/`, writes `dist/robots.txt` from the `robots` block in `site.config.js`, and bakes the 404. Set the custom domain in the Pages project (the canonical URL is __SITE_URL__).

An external web app replaces those three values with its own `web.root`, `web.build` and `web.dist` from `site.config.js` - or one Pages project per `web.apps` root; coreforge reads the same fields for its output audits.

## The docs (GitHub Pages, the shared freestruct lane)

`.github/workflows/docs-deploy.yml` calls the family's shared docs lane. Set the Pages source to GitHub Actions once, set the custom domain (__DOCS_HOST__), and let the workflow build and deploy on main and staging. The docs baseurl is generated from `site.config.js` into `docs/_config.yml`; run `npm run sync` before committing an identity change.

## The first release

1. `npm install` and, for the shell's landing, `npm install --prefix web`; commit the lockfiles. An external app installs in its `web.root`.
2. `npm test` and `npx coreforge doctor`.
3. The site is private by default, and a stamp with no publishers has no `publish.yml`. When you decide to cut, remove `"private": true` from `package.json` and run `coreforge publish declare --publishes npm`; the lane starts on `workflow_dispatch` until `--tag-trigger` arms it. The web and docs deploy on main.
