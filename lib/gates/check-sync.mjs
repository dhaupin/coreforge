#!/usr/bin/env node
/**
 * gates/check-sync.mjs - the derived surfaces the identity renders into.
 *
 * `check` is the verb CI calls, so it cannot be green on a tree whose synced
 * surfaces are stale: the web bundle imports `web/src/site.config.js` and the
 * docs lane reads the generated `_config.yml`, so an identity edited without
 * `coreforge sync` renders the OLD site in silence. `doctor` and `build` probe
 * this and the stamped lane runs `coreforge sync --check` beside `check` - this
 * leg makes `check` itself sufficient for a hand-rolled lane that copied only
 * the documented verb.
 *
 * The probe is `sync --check` itself, not a copy of its rules: one comparison,
 * so the gate and the writer cannot disagree about what "current" means.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { flag, rejectUnknown } = require('../gate-flags.cjs')
rejectUnknown(['--root'])
const rootFlag = flag('--root')
const HERE = dirname(fileURLToPath(import.meta.url))
const root = rootFlag ? resolve(rootFlag) : resolve(process.cwd())

const r = spawnSync(process.execPath, [join(HERE, '..', 'sync.mjs'), '--root', root, '--check'], {
  encoding: 'utf8',
})
if (r.status === 0) {
  console.log('SYNC: PASS (the derived surfaces match site.config.js)')
  process.exit(0)
}
const drifted = `${r.stdout || ''}${r.stderr || ''}`
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => /DRIFTED|MISSING/.test(line))
  .map((line) => line.replace(/^sync:\s*/, '').replace(/\s*-\s*run `[^`]*`$/, ''))
if (drifted.length) {
  console.log(`SYNC: FAIL (${drifted.length} drifted file(s) - run \`coreforge sync\`):`)
  for (const line of drifted) console.log(`  ${line}`)
} else {
  // sync refused for a reason that is not drift (a config it cannot render):
  // the reason is the finding, so print it rather than an empty count.
  const why = `${r.stdout || ''}${r.stderr || ''}`.split('\n').map((l) => l.trim()).filter(Boolean)
  console.log(`SYNC: FAIL (sync --check refused - run \`coreforge sync\`):`)
  for (const line of why.slice(-6)) console.log(`  ${line}`)
}
process.exit(1)
