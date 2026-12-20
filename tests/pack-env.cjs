'use strict'

// `npm publish --dry-run` exports npm_config_dry_run=true into the lifecycle
// env, so a `npm pack` spawned from a test under prepublishOnly is itself a
// rehearsal: it prints the tarball name and writes no file. A test that then
// asserts the tarball exists fails - and it fails ONLY under the dry-run, which
// is exactly the run the release lane uses to rehearse (found by running
// scripts/ship-from-download.cjs against the v1.9.0 release tree, #313).
//
// Every nested npm in a test takes its env from here, so a rehearsal verdict
// equals a real-publish verdict.
function npmPackEnv(extra = {}) {
  const env = { ...process.env, ...extra }
  delete env.npm_config_dry_run
  return env
}

module.exports = { npmPackEnv }
