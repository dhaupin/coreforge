'use strict'

// The lane the shell has shipped since 1.2.0, described as a connector.
module.exports = {
  id: 'npm',
  registry: 'npm',
  label: 'npm',
  version: { file: 'package.json', field: 'version' },
  artifacts: { command: 'npm pack', extension: '.tgz' },
  publish: {
    command: 'npm publish --provenance',
    idempotent: 'npm view <name>@<version> version',
  },
  verify: {
    leg: '--npm',
    proves: 'the served tarball sha512 equals the local one, and the registry integrity metadata agrees',
  },
  trustedPublisher: {
    host: 'npmjs.com',
    workflow: 'publish.yml',
    environment: null,
    human: 'register the package as a trusted publisher against publish.yml',
  },
}
