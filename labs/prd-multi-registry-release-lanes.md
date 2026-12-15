# PRD: `publish.yml` publishes, `release.yml` mirrors

Status: accepted as a coreforge product direction, not scheduled. Refocused 2026-12-15 on the maintainer's split; supersedes the earlier draft of this file.

## The split

Two workflow names, two jobs, no overlap:

- **`publish.yml` is canonical.** It is the only lane that publishes to a registry. One job per publisher (`npm`, `pypi`, `crates`, and later whatever fits OIDC), each OIDC-only, each idempotent, each uploading the artifacts it minted.
- **`release.yml` runs after publish.** It mirrors what publish shipped into the GitHub release - one release object per tag, every artifact attached, notes extracted from the changelog - and it is the home for any other post-publish linkage: a mirror index, an announcement dispatch, a docs rebuild trigger.

A tree has one publisher and one mirror. Today coreforge does both in one file and mycelium does both in one file *plus* a dormant second publisher; the split names the two roles so neither tree has to guess which file owns which.

## Why the roles matter

mycelium's `release.yml` was hand-rolled before it adopted coreforge, so it publishes to four registries *and* mints the GitHub release. The stamped `publish.yml` also publishes npm. The duplicate npm publish was the symptom; the real problem is that one file was doing two jobs with different failure modes:

- a publish is irreversible and must be gated hard (OIDC, tag == version, idempotent, contents checked first)
- a mirror is re-runnable and must be cheap to repeat (attach assets, rewrite notes, re-trigger a downstream)

Splitting them means a failed mirror never touches a registry, and a re-run mirror never risks a second publish.

## `publish.yml`

- Triggered by the tag. Gate: `v*` tag == packaged version; 0.x refused; every publisher idempotent (skip when the registry already serves that version).
- `npm pack --dry-run` (or the connector's equivalent) before anything is minted, because a `files` mistake is the one error a publish cannot undo.
- Uploads each artifact under a stable name, so the mirror needs no registry poll.
- Its verify half is registry truth: served bytes against the registry's own published digest, plus completeness of the version's file set.

## `release.yml`

- Triggered by publish completing (`workflow_run` on `publish`, reading the tag from the triggering run), plus `workflow_dispatch` for re-running a mirror.
- Downloads the artifacts publish uploaded; mints or updates the one GitHub release; attaches every asset; extracts notes from the changelog and refuses an empty extraction.
- Its verify half is release truth: the release targets the tag's commit, its source tarball diffs clean against `git archive`, and each attached asset's digest matches what the registry serves.
- **It never publishes to a registry.** A mirror that publishes is a second publisher wearing the wrong name, which is exactly the shape that produced mycelium's duplicate.

## The mechanism underneath: connectors

`publish.yml` is composed, not hand-written. One module per registry at `lib/publish/<id>.cjs` describing `version(tree)`, `artifacts(tree)`, `publish` steps, `verify` leg, and `trustedPublisher` (what a human registers, against which filename and environment). Built-ins: `npm`, `pypi`, `crates`. A tree may ship `publish/<id>.cjs` for an ecosystem the shell does not curate, held to the same contract. Connectors that need a stored token are out of scope by construction.

`site.config.js` declares the set (`release: { publishers: ['npm', 'pypi'] }`, npm the default), `sync` renders `publish.yml` from it, `sync --check` proves it current, and the pins-never-float guard holds every Action SHA.

## What the gates must say

- At most one workflow publishes to a given registry.
- At most one workflow mints the GitHub release.
- A release lane that publishes to a registry is refused by name.
- A declared publisher with no rendered job fails, and a rendered job the config never declared fails.

The first three replace the "at most one tag-armed workflow" rule shipped in 1.8.0, which forbade exactly the split this PRD chooses. The fourth is the declaration ↔ lane check.

## mycelium's migration (cheap, and the first proof)

1. `publish.yml` becomes the only publisher: npm (already stamped) plus pypi and crates moved over from `release.yml`.
2. `release.yml` keeps only the mirror: release object, assets, notes, and any linkage - its npm/pypi/crates publish jobs are deleted.
3. A human re-registers each registry's trusted publisher against `publish.yml`; npm's registration currently points at `release.yml` and will fail on OIDC until it moves (dhaupin/mycelium#97).
4. Rehearse with `publish.yml` in `verify-only` mode before the next real tag.

## Open questions

- Version truth across `package.json`, `pyproject.toml`, and `Cargo.toml`: one derived census with a refusal naming the disagreeing pair.
- Does the shell ship a native wheel matrix, or accept an artifact set and leave maturin to the adopter?
- Connector versioning: built-ins move with the shell, or carry their own semver like `packs/<name>/pack.json`?
- Which fourth ecosystem, after three prove the contract: Maven Central, NuGet, RubyGems all fit OIDC today.

## Rollout

Not a patch. The connector registry, the render path, the three built-ins, and the publish/release split land together, with mycelium as the first consumer.
