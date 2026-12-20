'use strict'

// `npm publish --dry-run` exports npm_config_dry_run=true into every lifecycle
// child, so a nested npm under prepublishOnly is itself a rehearsal: `npm pack`
// prints the tarball name and writes no file, `npm install --package-lock-only`
// exits 0 and writes no lock. A test that then reads that file fails - and it
// fails ONLY under the dry-run, which is the run the release lane uses to
// rehearse (found by running scripts/ship-from-download.cjs against the real
// v1.9.0 release tree, #313).
//
// Requiring this file is the guard: the variable is dropped from this test
// process, so every npm it spawns - pack, install, ci, publish - reaches the
// verdict the real run would reach. `npmChildEnv()` builds that env explicitly
// for a test that needs to hand a child the raw flag instead.
if (process.env.npm_config_dry_run) delete process.env.npm_config_dry_run

function npmChildEnv(extra = {}) {
  const env = { ...process.env, ...extra }
  delete env.npm_config_dry_run
  return env
}

module.exports = { npmChildEnv }
