'use strict'

// PyPI: trusted publishing is OIDC, and the publish is a `uses:` action rather
// than a command, which is why check-release-lane reads `uses:` steps too.
module.exports = {
  id: 'pypi',
  registry: 'pypi',
  label: 'PyPI',
  version: { file: 'pyproject.toml', field: 'project.version' },
  builds: true,
  artifacts: { command: 'python -m build', extension: '.whl' },
  publish: {
    command: 'pypa/gh-action-pypi-publish@release/v1 with skip-existing',
    idempotent: 'skip-existing',
  },
  verify: {
    leg: '--pypi',
    proves: 'every served file sha256 equals the local artifact, and the version file set is complete',
  },
  trustedPublisher: {
    host: 'pypi.org',
    workflow: 'publish.yml',
    environment: 'pypi',
    human: 'register the project as a trusted publisher against publish.yml',
  },
}
