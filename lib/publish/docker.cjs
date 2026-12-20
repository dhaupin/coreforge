'use strict'

// Docker Hub is the one registry in the family without OIDC trusted
// publishing: an image push authenticates with an account and an access token,
// so this connector is the single place the shell permits a stored credential -
// and it declares that credential by name, which is what lets lib/publish/
// index.cjs refuse every other one and check-release-lane refuse a lane that
// reads a secret nobody declared.
//
// The image name is derived at lane time from the tree's own package.json and
// a namespace, so no image coordinate is copied into a config that can drift
// from the package. The namespace defaults to the account the token belongs to
// (a user-owned repository) and is overridden by the DOCKERHUB_ORG repository
// variable: an ORGANIZATION owns the repository while a user authenticates to
// it, so `docker login -u dhaupin` pushes `creadev/<repo>` - one variable
// cannot be both the account and the namespace.
module.exports = {
  id: 'docker',
  registry: 'docker.io',
  label: 'Docker Hub',
  version: { file: 'package.json', field: 'version' },
  builds: true,
  artifacts: { command: 'docker build', extension: '' },
  publish: {
    command: 'docker push',
    idempotent: 'the registry accepts a re-push of the same digest',
  },
  credentials: {
    kind: 'stored',
    names: ['DOCKERHUB_USERNAME', 'DOCKERHUB_TOKEN'],
    vars: ['DOCKERHUB_ORG'],
    why: 'Docker Hub has no OIDC trusted publishing - a push is authenticated with an account and an access token',
    human:
      'create a Docker Hub access token with read/write on the repository, then set DOCKERHUB_USERNAME and DOCKERHUB_TOKEN as repository secrets (never in the tree); ' +
      'set the DOCKERHUB_ORG repository variable when the repository lives under an organization rather than the account',
  },
  verify: {
    leg: '--docker',
    proves: 'the manifest digest the registry serves for the version tag equals the digest this cut pushed',
  },
  trustedPublisher: {
    host: 'hub.docker.com',
    workflow: 'publish.yml',
    environment: null,
    human: 'create the repository (the first push can create it) and an access token with read/write scope',
  },
}
