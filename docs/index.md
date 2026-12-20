---
permalink: /
layout: default
title: coreforge docs
description: The docs rig the struct family ships sites from - this page proves the shell builds, searches, and highlights with your brand aboard.
nav_order: 1
---

# coreforge docs

This is the docs head of the coreforge shell: one sample page, so the frontmatter gate, the link check, and the Rouge highlighter all have real bytes to chew on. Replace it with your own pages, and keep the four required frontmatter fields (permalink, layout, title, description) on every page you add.

The docs are one of the sites the shell ships. The landing, the docs, and the CI/release plumbing all read one brand file (`site.config.js`), so a rebrand is one edit, not a hunt across three languages. The [CLI]({{ '/shell-cli/' | relative_url }}) page covers the verbs that stamp, sync, and prove a site. Three pages frame the rest: [why a shell]({{ '/why/' | relative_url }}) is the argument, [what it is]({{ '/what/' | relative_url }}) is the parts list, and [how a site joins it]({{ '/how/' | relative_url }}) is the path to a green check.

## The content-site hooks

A data-driven site keeps the shell and owns its pages through six site-owned hooks: `web/src/pages/routes.jsx` (extra routes), `nav.js` (nav extras + drawer sections), `shell.jsx` (layout before/after), `seo.js` (prestruct overrides), `web/src/pages.css` (page styles), and `web/head.html` (head extras). The shell wires them; `coreforge update` never overwrites them.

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

Sidebar sections come from `docs/_data/nav.yml`: a list of groups, each with a `title` and an `items` list of `{title, url}` entries. The shipped starter nav links only pages the shell actually carries (this page and the release-posts index) with exemplar rows commented - replace it with yours as your pages land.
