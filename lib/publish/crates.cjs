'use strict'

// crates.io: the token is minted from OIDC in a step, so the publish command
// itself never names a secret.
module.exports = {
  id: 'crates',
  registry: 'crates.io',
  label: 'crates.io',
  version: { file: 'Cargo.toml', field: 'package.version' },
  builds: true,
  artifacts: { command: 'cargo package', extension: '.crate' },
  publish: {
    command: 'cargo publish',
    idempotent: 'cargo search <name> --limit 1',
  },
  verify: {
    leg: '--crates',
    proves: 'the served crate checksum equals the local one',
  },
  trustedPublisher: {
    host: 'crates.io',
    workflow: 'publish.yml',
    environment: 'crates-io',
    human: 'register the crate as a trusted publisher against publish.yml',
  },
}
