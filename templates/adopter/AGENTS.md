# AGENTS.md - __NAME__

## Identity
- Name: __NAME__
- Site: __SITE_URL__
- Docs: __DOCS_URL__
- Repo: __REPO_URL__

This is a site built on the struct-family shell. `site.config.js` is the one identity file.

## Layout
    site.config.js   the identity (name, url, repo, docs, nav, theme, robots, apps)
    web/             the landing (React + prestruct); `npm run build` prerenders to web/dist
    docs/            the Jekyll docs (the freestruct layer rides the deploy lane)
    packs/           the pack slot (one packstruct manifest per pack)
    .github/         the test/docs/staging/publish lanes
    .coreforge/      the stamp receipt (`stamp.json`); `updates/` is the conflict drop

An external app (`web: { mode: 'external' }` in `site.config.js`) names its own `web.root`/`dist`/`build`, or several roots with `web.apps`; the `web/` paths above are the shell's default.

## Commands
    npm test             the gates (`coreforge check`)
    npm run check        the gates directly
    npm run sync         regenerate the derived surfaces
    npm run sync:check   refuse drift
    npm run build        prerender the landing
    npm run docs         build the docs
    npm run update       move the shell to the installed coreforge
    npm run update:check report what an update would do (exit 1 when behind)
    npx coreforge doctor the truth battery

## Ownership and updates
Shell-owned files (the web components, the docs layout, the workflows, the packs shell files) may be replaced by `coreforge update` only when this site has not modified them. A modified shell file is never clobbered; the new version lands in `.coreforge/updates/` and the report names it. Site-owned files (`site.config.js`, the pages, the docs, the art, the repo docs, `package.json`) are never overwritten; the JSON manifests get a managed-key merge. The receipt `.coreforge/stamp.json` is committed. `coreforge update --check` is the fleet/CI probe; the doctor prints a one-line notice when the installed coreforge is newer than the receipt.

## The log
Every session appends to `labs/TASKS.md`. This repo is a site, not a package: the release surface is `CHANGELOG.md` and the deploy lanes.
