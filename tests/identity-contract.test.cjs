'use strict'

// The identity contract is the site-identity package's, not this tree's: the
// shell, the docs layer and the prerenderer all read a site.config.js, so they
// refuse the same shapes in the same words. This leg holds the shipped identity
// to that contract, and holds what the prerenderer reads to the identity.
//
// The second half is not redundant with `sync --check`. ssr.config.js is
// generated, so a hand edit there is drift that sync silently repairs on the
// next run - and a tree that only ever runs `build` never notices. Reading the
// adapter the way prestruct reads it is the only check that fails while the
// built site is serving the wrong name.

const test = require('node:test')
const assert = require('node:assert/strict')
const { join, resolve } = require('node:path')

const ROOT = resolve(__dirname, '..')

const load = async () => ({
  identity: (await import(join(ROOT, 'site.config.js'))).default,
  adapter: (await import(join(ROOT, 'web/ssr.config.js'))).default,
  contract: await import('site-identity'),
})

test('identity: the shipped site.config.js satisfies the published contract', async () => {
  const { identity, contract } = await load()
  assert.deepEqual(contract.validateSite(identity), [])
})

test('identity: the prerenderer reads the identity, not a copy of it', async () => {
  const { identity, adapter } = await load()
  const mount = identity.mount && identity.mount.path !== '/' ? identity.mount.path.replace(/\/$/, '') : ''
  assert.equal(adapter.siteName, identity.name)
  assert.equal(adapter.siteUrl, identity.url + mount)
  assert.equal(adapter.author, identity.author)
  assert.equal(adapter.tagline, identity.tagline)
  assert.equal(adapter.ogImage.alt, `${identity.name} - ${identity.tagline}`)
})

test('identity: a contract refusal is a shell refusal', async () => {
  const { identity, contract } = await load()
  const cases = {
    'no name': { ...identity, name: undefined },
    'trailing slash on url': { ...identity, url: `${identity.url}/` },
    'scheme-less docs host': { ...identity, docs: { ...identity.docs, host: identity.docs.host.replace(/^https?:\/\//, '') } },
    'trailing slash on baseurl': { ...identity, docs: { ...identity.docs, baseurl: `${identity.docs.baseurl}/` } },
  }
  const { validateIdentity, validateRenderable } = require('../lib/identity.mjs')
  // The shell splits the job in two: validateIdentity owns the base contract's
  // url arithmetic, validateRenderable owns the composed shape (name, wordmark,
  // theme). A field the package requires can land in either, so the assertion
  // is over the union - what a `sync` or `build` actually refuses.
  const shellRefusals = (site) => [...validateIdentity(site), ...validateRenderable(site)]
  for (const [label, site] of Object.entries(cases)) {
    assert.notDeepEqual(contract.validateSite(site), [], `the contract must refuse ${label}`)
    assert.notDeepEqual(shellRefusals(site), [], `the shell must refuse ${label}`)
  }
})

test('identity: the shared fields are refused in the contract\'s own words', async () => {
  const { identity, contract } = await load()
  const { validateIdentity } = require('../lib/identity.mjs')
  const broken = {
    ...identity,
    docs: { ...identity.docs, host: identity.docs.host.replace(/^https?:\/\//, '') },
  }
  // The shell delegates the base contract, so its first complaint is the
  // package's sentence verbatim. A hand-rolled check coming back shows up here
  // as two different sentences for one fact.
  assert.equal(validateIdentity(broken)[0], contract.validateSite(broken)[0])
})

// `docs.host` feeds docs/_config.yml's `url:` verbatim, so anything past the
// origin is published: `https://u:p@docs.example` used to pass every check and
// put the credentials into every canonical link and sitemap entry. The rule is
// the package's (site-identity#3) - this leg holds the shell to it word for
// word, so the grammar cannot be re-derived here (coreforge#376).
test('identity: docs.host is an origin - credentials, a query and a fragment are refused', async () => {
  const { identity, contract } = await load()
  const { validateIdentity } = await import(join(ROOT, 'lib', 'identity.mjs'))
  const cases = [
    ['https://u:p@docs.example', /carries credentials/],
    ['https://docs.example#top', /carries a fragment/],
    ['https://docs.example?a=1', /carries a query/],
    ['https://docs.example/sub', /carries a path/],
  ]
  for (const [host, why] of cases) {
    const broken = { ...identity, docs: { ...identity.docs, host, url: host } }
    const errs = validateIdentity(broken)
    assert.match(errs.join('\n'), why, `refused: ${host}`)
    assert.equal(errs[0], contract.validateSite(broken)[0], `the package's sentence, not a second one: ${host}`)
  }
  const port = 'https://docs.example:8443'
  const ok = validateIdentity({ ...identity, docs: { ...identity.docs, host: port, url: port + (identity.docs.baseurl || '') } })
  assert.deepEqual(ok, [], 'a port is part of an origin')
})

// `url` is the base every absolute URL is baked from: canonical, og:url, the
// sitemap, the docs lane's site.url. An http identity therefore advertises http
// URLs from an https origin, the tree still builds, and every gate stays green
// (coreforge#444's sibling: that leg grades FETCHED assets, this one grades the
// identity those URLs are built from). Loopback is the exception - a local
// Jekyll run is http, and `docs.localhost` is a loopback subdomain (RFC 6761).
test('identity: an http url is refused, loopback excepted', async () => {
  const { identity } = await load()
  const { validateIdentity, validateMount } = require('../lib/identity.mjs')
  const httpSite = { ...identity, url: 'http://example.test' }
  const errs = validateIdentity(httpSite)
  assert.match(errs.join('\n'), /url must be https, got "http:\/\/example\.test"/)
  assert.equal(errs.filter((e) => /must be https/.test(e)).length, 1, 'one mistake, one error - the docs trio is derived from url')

  // the create path refuses the same answer set, before it writes a file
  const answers = { url: 'http://example.test', docs: { host: 'http://example.test', baseurl: '/x', url: 'http://example.test/x' } }
  assert.match(validateMount(answers).join('\n'), /url must be https/)

  for (const url of ['http://localhost:4000', 'http://127.0.0.1:4000', 'http://docs.localhost:4000', 'http://site.local']) {
    assert.deepEqual(validateMount({ url, docs: { host: url, baseurl: '/x', url: `${url}/x` } }), [], `loopback is legal: ${url}`)
  }
})
