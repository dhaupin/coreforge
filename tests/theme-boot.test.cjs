// The paper is derived from the pack (theme layer R10, T11).
//
// Three surfaces used to spell the paper: theme.js's map, index.html's inline
// pre-paint, and the static theme-color meta. The hand map was even wrong (jade
// carried golden's paper). Now the pack is the only source and both surfaces
// are generated from it; this test pins the cascade and the derivation.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const vm = require('node:vm')

const REPO = path.join(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8')
const dirs = []
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

async function paper() { return import(path.join(REPO, 'lib', 'theme-paper.mjs')) }

test('the cascade resolves base, then scheme, then light', async () => {
  const { paperMap } = await paper()
  const css = `
    :root { --paper: #000; }
    html[data-theme="light"] { --paper: #fff; }
    html[data-scheme="golden"] { --paper: #111; }
    html[data-scheme="golden"][data-theme="light"] { --paper: #eee; }
  `
  assert.deepEqual(paperMap(css), {
    golden: { dark: '#111', light: '#eee' },
    petrol: { dark: '#000', light: '#fff' },
  })
})

test('the generated paper map is the pack\'s, and jade follows petrol (the old hand map was wrong)', async () => {
  const { paperMap } = await paper()
  const { readThemePack } = await import(path.join(REPO, 'lib', 'theme-pack.mjs'))
  const live = paperMap(readThemePack(REPO, 'default'))
  assert.deepEqual(live.petrol, { dark: '#0a1113', light: '#edf3f2' })
  assert.deepEqual(live.jade, live.petrol, 'jade overrides no paper, so it inherits the base')
  assert.deepEqual(live.golden, { dark: '#121011', light: '#f6f1e7' })
  assert.equal(read('web/src/theme-paper.js').includes("jade: { dark: '#121011'"), false)
})

test('both generated surfaces are exactly a fresh render of the live pack', async () => {
  const { renderThemePaper, renderThemeBoot } = await paper()
  const { readThemePack } = await import(path.join(REPO, 'lib', 'theme-pack.mjs'))
  const site = (await import(path.join(REPO, 'site.config.js'))).default
  const css = readThemePack(REPO, site.theme.pack)
  assert.equal(read('web/src/theme-paper.js'), renderThemePaper(css))
  assert.equal(read('web/public/theme-boot.js'), renderThemeBoot(site, css))
})

test('the generated scheme list keeps petrol first and includes a custom pack scheme', async () => {
  const { renderThemePaper } = await paper()
  const css = `
    :root { --paper: #000; }
    html[data-theme="light"] { --paper: #fff; }
    html[data-scheme="ocean"] { --paper: #111; }
    html[data-scheme="ocean"][data-theme="light"] { --paper: #eee; }
  `
  assert.match(renderThemePaper(css), /export const SCHEMES = \['petrol', 'ocean'\]/)
})

test('the boot honors theme.defaultScheme when storage is empty', async () => {
  const { renderThemeBoot } = await paper()
  const { readThemePack } = await import(path.join(REPO, 'lib', 'theme-pack.mjs'))
  const site = (await import(path.join(REPO, 'site.config.js'))).default
  const boot = renderThemeBoot(
    { ...site, theme: { ...site.theme, defaultScheme: 'bestiary' } },
    readThemePack(REPO, site.theme.pack),
  )
  assert.match(boot, /var fallback = 'bestiary'/)
  assert.match(boot, /localStorage\.getItem\('site-paint-scheme'\) \|\| fallback/)
})

test('the boot validates a stored scheme and clears a stale static scheme', async () => {
  const { renderThemeBoot } = await paper()
  const { readThemePack } = await import(path.join(REPO, 'lib', 'theme-pack.mjs'))
  const site = (await import(path.join(REPO, 'site.config.js'))).default
  const css = readThemePack(REPO, site.theme.pack)
  const bootFor = (defaultScheme) =>
    renderThemeBoot({ ...site, theme: { ...site.theme, defaultScheme } }, css)
  const run = (boot, { stored, staticScheme, storedTheme }) => {
    const el = { dataset: {} }
    if (staticScheme !== undefined) el.dataset.scheme = staticScheme
    const attrs = {}
    const meta = { setAttribute: (k, v) => { attrs[k] = v } }
    const document = {
      documentElement: el,
      querySelector: () => meta,
      createElement: () => ({ setAttribute() {} }),
      head: { appendChild() {} },
    }
    const store = { 'site-paint-scheme': stored, 'site-theme': storedTheme }
    const localStorage = { getItem: (k) => store[k] ?? null }
    vm.runInNewContext(boot, { document, localStorage })
    return { scheme: el.dataset.scheme, theme: el.dataset.theme, color: attrs.content }
  }

  // A stale static scheme must not survive an invalid stored value.
  assert.deepEqual(run(bootFor('petrol'), { stored: 'bogus', staticScheme: 'bestiary' }), {
    scheme: undefined, theme: 'light', color: '#edf3f2',
  })
  // The default wins when the stored scheme is unknown.
  assert.deepEqual(run(bootFor('bestiary'), { stored: 'bogus', staticScheme: 'golden' }), {
    scheme: 'bestiary', theme: 'light', color: '#f4efe6',
  })
  // Petrol is the base, so it clears the attribute instead of spelling it.
  assert.deepEqual(run(bootFor('bestiary'), { stored: 'petrol', staticScheme: 'bestiary' }), {
    scheme: undefined, theme: 'light', color: '#edf3f2',
  })
  assert.deepEqual(run(bootFor('bestiary'), { stored: 'golden', staticScheme: 'bestiary', storedTheme: 'dark' }), {
    scheme: 'golden', theme: 'dark', color: '#121011',
  })
})

test('index.html has no static meta and no inline map; it loads the generated boot', () => {
  const html = read('web/index.html')
  assert.doesNotMatch(html, /<meta\s+name="theme-color"/)
  assert.doesNotMatch(html, /var\s+paper\s*=\s*\{/)
  assert.match(html, /<script src="%BASE_URL%theme-boot\.js"><\/script>/)
})

test('theme.js imports the generated map and scheme list instead of carrying them', async () => {
  const js = read('web/src/theme.js')
  assert.match(js, /import \{ PAPER, SCHEMES \} from '\.\/theme-paper\.js'/)
  assert.doesNotMatch(js, /const PAPER = \{/)
  assert.doesNotMatch(js, /const SCHEMES = \[/)
  const { readThemePack, schemesOf } = await import(path.join(REPO, 'lib', 'theme-pack.mjs'))
  const generated = read('web/src/theme-paper.js')
    .match(/export const SCHEMES = \[([^\]]*)\]/)[1]
    .split(',').map((n) => n.trim().replace(/'/g, ''))
  assert.deepEqual(generated, ['petrol', ...schemesOf(readThemePack(REPO))])
})

test('the coreforge-ledger pack derives its own warm paper, so a swap moves the boot too', async () => {
  const { paperMap } = await paper()
  const { readThemePack } = await import(path.join(REPO, 'lib', 'theme-pack.mjs'))
  const ledger = paperMap(readThemePack(REPO, 'coreforge-ledger'))
  assert.deepEqual(ledger.petrol, { dark: '#141310', light: '#f8f5ef' })
})

test('check-theme-boot refuses a drifted boot file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-boot-'))
  dirs.push(dir)
  for (const rel of ['site.config.js', 'web/index.html', 'web/src/theme-paper.js', 'web/public/theme-boot.js']) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.copyFileSync(path.join(REPO, rel), path.join(dir, rel))
  }
  fs.mkdirSync(path.join(dir, 'packs/public'), { recursive: true })
  fs.cpSync(path.join(REPO, 'packs/public/coreforge-ledger'), path.join(dir, 'packs/public/coreforge-ledger'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'site.config.js'),
    read('site.config.js').replace(/pack: 'default'/, "pack: 'coreforge-ledger'"))
  const run = () => {
    try { return { code: 0, out: execFileSync(process.execPath, [path.join(REPO, 'lib/gates/check-theme-boot.mjs'), '--root', dir], { encoding: 'utf8' }) } }
    catch (e) { return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') } }
  }
  const drifted = run()
  assert.equal(drifted.code, 1)
  assert.match(drifted.out, /web\/src\/theme-paper\.js has DRIFTED from theme\.pack "coreforge-ledger"/)
  fs.writeFileSync(path.join(dir, 'web/index.html'), read('web/index.html') + '\n<meta name="theme-color" content="#000" />\n')
  assert.match(run().out, /carries a static theme-color meta/)
})

test('the manifest paints the paper the boot paints first, not the pack\'s dark half', async () => {
  const { prePaintPaper } = await paper()
  const { readThemePack } = await import(path.join(REPO, 'lib', 'theme-pack.mjs'))
  const css = readThemePack(REPO, 'default')
  const site = (mode) => ({ theme: { pack: 'default', defaultMode: mode, defaultScheme: 'petrol' } })
  assert.equal(prePaintPaper(site('light'), css), '#edf3f2')
  assert.equal(prePaintPaper(site('dark'), css), '#0a1113')
  // A site that names no mode boots light, so its manifest has to say light too.
  assert.equal(prePaintPaper({ theme: { pack: 'default' } }, css), '#edf3f2')
  // The dogfood is light-default: its manifest is the light paper.
  const manifest = JSON.parse(read('web/public/site.webmanifest'))
  assert.equal(manifest.theme_color, '#edf3f2')
  assert.equal(manifest.background_color, '#edf3f2')
})

test('check-theme-boot refuses a manifest painted with the wrong half of the pack', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-manifest-'))
  dirs.push(dir)
  for (const rel of ['site.config.js', 'web/index.html', 'web/src/theme-paper.js', 'web/public/theme-boot.js', 'web/public/site.webmanifest']) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.copyFileSync(path.join(REPO, rel), path.join(dir, rel))
  }
  fs.mkdirSync(path.join(dir, 'packs/public'), { recursive: true })
  fs.cpSync(path.join(REPO, 'packs/public/coreforge-ledger'), path.join(dir, 'packs/public/coreforge-ledger'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'site.config.js'),
    read('site.config.js').replace(/pack: 'default'/, "pack: 'coreforge-ledger'"))
  const run = () => {
    try { return { code: 0, out: execFileSync(process.execPath, [path.join(REPO, 'lib/gates/check-theme-boot.mjs'), '--root', dir], { encoding: 'utf8' }) } }
    catch (e) { return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') } }
  }
  // The dogfood manifest carries the default pack's paper; under the ledger pack
  // it is the wrong colour for the scheme, and the gate has to say so.
  const refused = run()
  assert.equal(refused.code, 1)
  assert.match(refused.out, /web\/public\/site\.webmanifest:\d+ theme_color is #edf3f2, but the boot paints #f8f5ef first/)
})
