---
permalink: apps/
layout: default
title: App integrations
description: Connect an app provider to a __NAME__ site without copying a layout - the descriptor, the CLI verbs, the lock, and the gates that keep them honest.
---

# App integrations

__NAME__ builds the site shell; it does not decide what an app inside that shell looks like. The app-provider seam is how a site says "this tree also runs this app" without handing its layout to the app, and without the app importing __NAME__'s internals.

The seam is data. A provider is a `__NAME__.provider@1` descriptor, usually `__NAME__.provider.json` beside the provider's code or a `__NAME__.provider` path in its `package.json`. __NAME__ reads the descriptor and never imports the provider runtime. That is what keeps the dependency direction honest: the site depends on the provider, the provider depends on the site's published contract, and __NAME__ depends on neither.

## The site side

An integration is one entry in `site.config.js`:

```js
export default {
  // ...identity, nav, routes...
  integrations: [
    { id: 'appstruct', source: '@appstruct/coreforge-provider', version: '1.4.0', capabilities: ['booking'] },
  ],
}
```

`id` is the local name, `source` is a package, a path, or a built-in id, and `capabilities` narrows what the site actually uses. `__NAME__ app add` writes both this entry and `__NAME__.providers.lock.json`; `__NAME__ app remove` reverses the generated half. The lock records the descriptor path and hash, roles, capabilities, files, hooks, and env names, so a later descriptor edit is drift rather than a silent upgrade.

```bash
__NAME__ app validate ./providers/booking
__NAME__ app plan ./providers/booking --capabilities booking
__NAME__ app add ./providers/booking --capabilities booking
__NAME__ app remove booking
```

`app list` and `app plan` accept `--json`; the shape is the railyard contract (`__NAME__.providers@1`, `__NAME__.plan@1`). A plan is the review artifact: the same object the add command consumes, with the config, lock, island, and hook actions it would take. If the plan has an error, nothing is written.

## The provider side

```json
{
  "contract": "__NAME__.provider@1",
  "id": "booking",
  "version": "1.4.0",
  "roles": ["client", "server"],
  "capabilities": ["booking"],
  "client": {
    "type": "react-islands",
    "islands": [{ "name": "booking", "entry": "./client/Booking.jsx", "load": "visible" }]
  },
  "server": { "type": "prestruct-functions", "base": "/api/booking" },
  "env": [{ "name": "BOOKING_API_KEY", "required": true }],
  "requires": ["islands", "functions"]
}
```

Roles describe what kind of provider this is: a platform provider such as appstruct, a capability provider such as booking, or a thin build provider. Capabilities are the public verbs the site can request; a capability the descriptor does not advertise is refused by name. Hooks are the parts of the shell the provider expects (`islands`, `functions`, `build`, and the rest of the hook table). Env names are declared, never injected.

`__NAME__ app add` registers a local or package provider's client islands in a shell site's `web/src/AppIslands.jsx` as lazy `{ load: () => import(...) }` entries. An external app owns its own registry; __NAME__ writes no shell registry entry for it and says so in the plan. A name the registry already owns refuses before any file is touched. A built-in descriptor such as `appstruct` has no local source to import; it writes only the config and lock, with a warning that the runtime package still has to be installed by the app.

An island receives its props as serializable JSON:

```jsx
<pre-island data-pre-island="booking" data-pre-props='{"service":"cut"}' />
```

`data-pre-load` is `eager`, `visible`, or `idle`. `check-islands` refuses a placeholder with no registry entry, a duplicate registry name, and an unknown strategy; the engine itself fails soft in the browser so a missing island never takes down the page.

## App shapes, no layout lock-in

The integration seam is independent of the tree's web shape. A shell site keeps `web/src`; a root app sets `web: { mode: 'external' }` and owns its entry, layout, routes, and menu; a nested app sets its own web root and dist, and the shell reads the same identity, docs, and release lanes against it. The provider contract does not change between those shapes: only which files own the layout changes.

```js
export default {
  // ...identity...
  web: { mode: 'external', root: '.', identityView: './src/site.config.js', dist: 'dist' },
  integrations: [{ id: 'appstruct', source: '@appstruct/coreforge-provider' }],
}
```

A root app (the gistory shape) can therefore add appstruct without moving into `web/`. A nested app (the vant shape) can keep its web roots where they are. The gates grade the declared dist, not a hard-coded directory, and no gate reads a layout class as a brand fact.

`__COREFORGE_CLI__ check` runs both provider gates: `check-integrations` resolves every declared descriptor and compares the committed lock field by field; `check-islands` holds the site-owned registry and the page placeholders together. `__COREFORGE_CLI__ doctor` runs the same battery. Neither gate imports the provider runtime at build time.

## What is not here

The provider descriptor is not a layout template. It names the hooks and files the site needs, not the JSX the page must render. A provider that wants a page owns that page in its own package; the site's route table and the app's route table stay the site's decision. That boundary is the point: appstruct can ship booking, mycelium can ship its mounts, and neither one can make a __NAME__ site look like a different product.
