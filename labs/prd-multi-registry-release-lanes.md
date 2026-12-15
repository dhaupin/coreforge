# PRD: multi-registry release lanes (pypi, crates.io, and beyond)

Status: draft, not scheduled. Written 2026-12-15 while comparing coreforge's npm lane with mycelium's hand-written four-registry lane.

## The problem

The shell stamps one release lane, and that lane publishes npm. An adopter whose artifact is not an npm package - a Python library, a Rust crate, a set of native wheels - has no stamped path, so it hand-writes a second workflow beside the stamped one. mycelium did exactly that, and the result was two npm publish lanes in one tree: the stamped lane (dormant on `workflow_dispatch`) and a `release.yml` that publishes pypi, native wheels, npm, and crates.io. Two answers to "how does a cut happen", one of them able to mint a second release object for a version that already had one.

`check-release-lane` now refuses that shape (one tag-armed lane per tree, one lane per registry). Refusing is the right default, but it leaves the adopter with no supported alternative: the honest advice today is "delete the stamped lane and hand-write your own", which is how the drift started.

## Who this is for

Not only the struct family. Any project that ships one version to more than one registry - a JS package with a Python binding, a Rust core with a wheel, a docs site plus a library - has this shape, and the OIDC trusted-publishing story is now the same on npm, PyPI, and crates.io: no token secret, a per-workflow registration on the registry side, provenance attestations.

## Goal

`coreforge create` can stamp a lane that publishes the tree's actual artifacts, with the same three stages the npm lane has - publish, release, verify - and the same truth at the end: the bytes the registry serves are the bytes this commit built.

First two ecosystems: PyPI (sdist + wheel) and crates.io. npm keeps working exactly as it does today.

## Non-goals

- Not a general CI generator. The lane covers publish, release, and verify. Tests, builds, and matrices stay the tree's own.
- No secrets. Every leg is OIDC; a lane that needs a token is out of scope.
- No change to the npm lane's guarantees, and no re-litigating its no-poll artifact handoff.
- Native wheel matrices are the adopter's build, not the shell's: the lane accepts an artifact set, it does not decide how to produce it.

## What exists to build on (receipts)

- `mycelium/.github/workflows/release.yml` - four registries in one tag: `pypa/gh-action-pypi-publish` with `skip-existing`, `PyO3/maturin-action` for native wheels across four runners, `rust-lang/crates-io-auth-action` minting the crates token from OIDC, an idempotency probe per registry, `gh release create --verify-tag`, and one release object carrying every artifact.
- `mycelium/scripts/verify_release.py` - compares local SHA-256 against PyPI's published digests and npm's `dist.integrity`, with a wait/interval retry for registry lag.
- `coreforge/.github/workflows/publish.yml` - the three-stage ladder, the artifact handoff that removes polling, `lib/release-notes.cjs` for the release body, and `lib/verify-release.cjs` (`--npm`, `--gh`, `--asset`) for the post-publish truth.
- `lib/gates/check-release-lane.cjs` - the shape guard, now with the one-lane rules.

## Design sketch

1. **`lib/verify-release.cjs` gains two legs.** `--pypi <dist-dir>` compares each local artifact's SHA-256 against the digest the registry serves for that filename, and requires the version's file set to be complete (sdist plus the wheels the tree declares). `--crates <crate-file>` compares the local `.crate` checksum against the version record's own checksum. Both reuse the existing retry/wait behaviour rather than a new poll loop.
2. **The stamped lane becomes a job graph.** `publish-npm` (today's job), `publish-pypi`, `publish-crates`, then one `release` that attaches every artifact to one GH release, then one `verify` that runs each declared leg. Same tag, same release object, N assets.
3. **`create --publishes npm,pypi,crates`** selects the legs; the default stays `npm`. The selection is recorded in `site.config.js` (or a new `release` block), so the tree declares what it ships.
4. **`check-release-lane` proves the declaration and the lane agree**: a tree declaring `pypi` with no pypi job fails, and a lane with a pypi job the config never declared fails too. The one-lane rule stays - the stamped lane is the only lane, however wide.
5. **The trusted-publisher binding is part of the adoption, not the code.** npm, PyPI, and crates.io each bind OIDC to a specific workflow filename (and, on PyPI, an environment). The stamped filename must therefore be stable - `publish.yml` - and the docs must state that renaming or merging lanes requires re-registering the publisher on each registry by hand.

## Open questions

- **One lane or one workflow per registry?** Both are "one cut". A single lane keeps one release object and one verify stage; per-registry workflows let each ecosystem fail independently but need a coordinator for the release object. The sketch above assumes one lane.
- **Version truth across three manifests.** `package.json`, `pyproject.toml`, and `Cargo.toml` all carry a version. The family law is that the tree derives its version census rather than trusting a hand-copied number; a multi-registry lane needs that census to cover all three, and a refusal when they disagree.
- **Do we ship a wheel matrix at all?** maturin across four runners is a real cost and a real maintenance surface. The cheaper first cut is sdist plus a pure-Python wheel, with the matrix left to the adopter.
- **Does the family want this, or only mycelium?** One adopter is a request; three is a product.

## Acceptance

- A stamped fixture declaring `npm,pypi` passes `coreforge check` offline, and its lane's verify legs are proven in the battery against fixtures (the same offline trick `tests/release-verify.test.cjs` uses for npm), so the assertions have a standing receipt rather than living only on release day.
- mycelium migrates to one lane: npm through the stamped lane for parity, pypi and crates through the same file, `release.yml` deleted.
- A human re-registers each registry's trusted publisher against `publish.yml` as part of that migration.

## Rollout

PRD review, then a version of its own - not a patch. mycelium is the first consumer and the proof that the shape works for a tree that ships three artifact types from one tag.
