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
