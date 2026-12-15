'use strict'

// docs.baseurl is the docs deploy path, and the layouts join it as
// `{{ site.baseurl }}/icon.svg`. Two shapes are correct and they are not
// interchangeable: "" for a site that IS the host root, "/sub" for a project
// page. "/" is neither - it renders every join as "//icon.svg", which a browser
// reads as protocol-relative and resolves the host to "icon.svg".
//
// This file exists because the validator used to demand a leading "/" and so
// refused the root-mount site (dhaupin.github.io, whose docs ARE
// docs.creadev.org) while accepting the one value that breaks its own layouts.
const test = require('node:test')
const assert = require('node:assert/strict')
const { validateIdentity } = require('../lib/identity.mjs')

// The smallest identity that passes everything except the field under test.
const site = (baseurl) => ({
  name: 'probe',
  url: 'https://probe.example',
  repo: 'https://github.com/example/probe',
  docs: {
    title: 'probe docs',
    url: 'https://docs.probe.example',
    host: 'https://docs.probe.example',
    baseurl,
  },
})

const baseurlErrors = (baseurl) =>
  validateIdentity(site(baseurl)).filter((e) => String(e).includes('docs.baseurl'))

test('identity: the empty baseurl is legal - it is the root-mount join', () => {
  assert.deepEqual(baseurlErrors(''), [])
})

test('identity: a subpath with no trailing slash is legal', () => {
  assert.deepEqual(baseurlErrors('/probe'), [])
})

test('identity: "/" is refused - it joins as a protocol-relative URL', () => {
  const errs = baseurlErrors('/')
  assert.equal(errs.length, 1)
  assert.match(errs[0], /no trailing slash/)
})

test('identity: a bare segment and a trailing slash are refused', () => {
  assert.equal(baseurlErrors('probe').length, 1)
  assert.equal(baseurlErrors('/probe/').length, 1)
})
