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
    human:
      'register the package as a trusted publisher against publish.yml and allow direct publishing: ' +
      'npm trust github <pkg> --file publish.yml --repo <owner>/<repo> --allow-publish ' +
      '(or tick "npm publish" under Allowed actions in the web form) - the lane runs npm publish, and a ' +
      'configuration created after 2026-09-03 only stages by default, so a registration without it refuses the lane. ' +
      'The package must already exist on the registry (npm trust refuses otherwise, so the first publish is manual), ' +
      'npm >= 11.15.0 and 2FA are required, and npm does not verify the configuration when you save it - ' +
      'a typo in the workflow filename fails at the first cut, not at registration',
  },
}
