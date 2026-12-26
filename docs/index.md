---
permalink: /
layout: default
title: coreforge docs
description: The docs rig the struct family ships sites from - this page proves the shell builds, searches, and highlights with your brand aboard.
---

# coreforge docs

This is the docs head of the coreforge shell. The docs half ships the pages that describe the shell itself - the CLI reference, the theme, the connectors, the release lanes, the monorepo axis, and one post per release - so the frontmatter gate, the link check and the Rouge highlighter all have real bytes to chew on. Replace them with your own, and keep the four required frontmatter fields (permalink, layout, title, description) on every page you add.

The docs are one of the two halves the shell ships. The landing, the docs, and the CI/release plumbing all read one brand file (`site.config.js`), so a rebrand is one edit, not a hunt across three languages. The [CLI]({{ '/shell-cli/' | relative_url }}) page covers the verbs that stamp, sync, and prove a site, and [a monorepo's docs]({{ '/packages/' | relative_url }}) covers the one axis that serves a package its own section. Three pages frame the rest: [why a shell]({{ '/why/' | relative_url }}) is the argument, [what it is]({{ '/what/' | relative_url }}) is the parts list, and [how a site joins it]({{ '/how/' | relative_url }}) is the path to a green check.

## The content-site hooks

A data-driven site keeps the shell and owns its pages through six site-owned hooks: `web/src/pages/routes.jsx` (the route registry), `nav.js` (nav extras + drawer sections), `shell.jsx` (layout before/after), `seo.js` (prestruct overrides), `web/src/pages.css` (page styles), and `web/head.html` (head extras). The shell wires them; `coreforge update` never overwrites them.

## Highlighting works out of the box

```js
const hello = 'world'   // strings go green via the shared token block
if (hello === 'world') { // keywords go accent
  console.log(`shell says ${hello}`)
}
```

```bash
# build + deploy the docs rig
bundle exec jekyll build
./pagefind --site _site
```

## The sidebar nav

Sidebar sections come from `docs/_data/nav.yml`: a list of groups, each with a `title` and an `items` list of `{title, url}` entries, with URLs baseurl-relative so one menu works at any deploy path. The starter nav links every page the shell ships, and it has to: the docs-links gate refuses a page the menu does not reach. A package's projected pages arrive in `docs/_data/nav_packages.yml` instead, which the layout renders after this file.
