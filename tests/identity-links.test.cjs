'use strict'

// org and maker are rendered as hrefs on every page (the footer, the JSON-LD,
// the maker link), so a bare value bakes a relative link that the browser
// resolves against the page. `create --org qasub` - the natural reading of a
// flag that takes an org - wrote `org: { url: 'qasub' }` and every page then
// carried `href="qasub"`; only the shipped-tree audit saw it, after the tree
// existed and had been built. This is the docs.host rule one field over.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { validateIdentity, validateAnswers } = require('../lib/identity.mjs')

const ROOT = resolve(__dirname, '..')
const CLI = join(ROOT, 'bin/coreforge.mjs')

const site = (org, maker) => ({
  name: 'probe',
  url: 'https://probe.example',
  repo: 'https://github.com/example/probe',
  author: 'Probe',
  description: 'A probe identity, long enough for the meta gate window to accept it as written here.',
  maker: { label: 'Probe', url: maker },
  org: { name: 'Probe', url: org },
  docs: { title: 'probe docs', url: 'https://docs.probe.example', host: 'https://docs.probe.example', baseurl: '' },
})

const linkErrors = (errors) => errors.filter((e) => /org\.url|maker\.url|^org |^npm /.test(String(e)))

test('identity: an absolute org and maker URL is legal', () => {
  assert.deepEqual(linkErrors(validateIdentity(site('https://github.com/probe', 'https://probe.example'))), [])
})

test('identity: a bare org.url is refused by name', () => {
  const errs = linkErrors(validateIdentity(site('probe', 'https://probe.example')))
  assert.equal(errs.length, 1, errs.join('\n'))
  assert.match(errs[0], /org\.url must be an absolute http\(s\) URL, got "probe"/)
})

test('identity: a bare maker.url is refused by name', () => {
  const errs = linkErrors(validateIdentity(site('https://github.com/probe', 'probe')))
  assert.equal(errs.length, 1, errs.join('\n'))
  assert.match(errs[0], /maker\.url must be an absolute http\(s\) URL/)
})

test('answers: a bare org is refused before a file is written', () => {
  const errs = validateAnswers({ ...site('probe', 'https://probe.example'), org: 'probe', descriptionSource: 'derived' })
  assert.equal(linkErrors(errs).length, 1, errs.join('\n'))
})

test('identity: a bare npm value is refused by name (it is rendered as an href)', () => {
  const errs = linkErrors(validateIdentity({ ...site('https://github.com/probe', 'https://probe.example'), npm: 'probe' }))
  assert.equal(errs.length, 1, errs.join('\n'))
  assert.match(errs[0], /npm must be an absolute http\(s\) URL, got "probe"/)
})

test('create expands a bare --npm package name into a URL', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-npm-')), 'site')
  try {
    const res = spawnSync(process.execPath, [CLI, 'create', '--dir', dir, '--name', 'qanpm', '--url', 'https://qanpm.example.com',
      '--repo', 'qanpm/qanpm', '--org', 'https://github.com/qanpm', '--author', 'QA Bot', '--npm', 'qanpm', '--tagline', 'A QA npm',
      '--description', 'A QA site stamped with a bare npm answer, to prove the link is expanded to a URL.',
      '--docsHost', 'https://docs.qanpm.example.com', '--docsUrl', 'https://docs.qanpm.example.com', '--docsBaseurl', ''], { encoding: 'utf8' })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.match(readFileSync(join(dir, 'site.config.js'), 'utf8'), /const npmUrl = 'https:\/\/www\.npmjs\.com\/package\/qanpm'/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('create refuses --org with no scheme, and writes nothing', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-org-')), 'site')
  try {
    const res = spawnSync(process.execPath, [CLI, 'create', '--dir', dir, '--name', 'qaorg', '--url', 'https://qaorg.example.com',
      '--repo', 'qaorg/qaorg', '--org', 'qaorg', '--author', 'QA Bot', '--npm', 'qaorg', '--tagline', 'A QA org',
      '--description', 'A QA site stamped with a bare org answer, to prove the link value is refused.',
      '--docsHost', 'https://docs.qaorg.example.com', '--docsUrl', 'https://docs.qaorg.example.com', '--docsBaseurl', ''], { encoding: 'utf8' })
    assert.equal(res.status, 1, res.stdout + res.stderr)
    assert.match(res.stderr + res.stdout, /org must be an absolute http\(s\) URL, got "qaorg"/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})
