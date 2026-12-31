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
- The tarball is packed and judged before anything is minted, because a `files` mistake is the one error a publish cannot undo: the npm job runs the family pack ladder (`verify-release --pack`) before the upload, with the same rules the verify leg renders. It reads the packed bytes, needs no registry and no published tag, and refuses the run while the version is still unpublished.
- Uploads each artifact under a stable name, so the mirror needs no registry poll.
- Its verify half is registry truth: served bytes against the registry's own published digest, plus completeness of the version's file set.

## `release.yml`

- Triggered by publish completing (`workflow_run` on `publish`, reading the tag from the triggering run), plus `workflow_dispatch` for re-running a mirror.
- Downloads the artifacts publish uploaded; mints or updates the one GitHub release; attaches every asset; extracts notes from the changelog and refuses an empty extraction.
- Its verify half is release truth: the release targets the tag's commit, its source tarball diffs clean against `git archive`, and each attached asset's digest matches what the registry serves.
- **It never publishes to a registry.** A mirror that publishes is a second publisher wearing the wrong name, which is exactly the shape that produced mycelium's duplicate.

## The mechanism underneath: connectors

`publish.yml` is composed, not hand-written. One module per registry at `lib/publish/<id>.cjs` describing `version(tree)`, `artifacts(tree)`, `publish` steps, `verify` leg, and `trustedPublisher` (what a human registers, against which filename and environment). Built-ins: `npm`, `pypi`, `crates`. A registry the shell does not curate is a shell change: a tree-local `publish/<id>.cjs` is not loaded (nothing requires adopter code from a gate, and that trust boundary is the reason), and the refusal names the file when a tree ships one (#405). Connectors that need a stored token are out of scope by construction.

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

## Dry run against the first three-registry consumer (mycelium, 2026-12-05)

Run on a scratch copy of `dhaupin/mycelium` @ 0.3.0 with the packed 1.8.0 shell, declaring `['npm', 'pypi', 'crates']` and rendering the lane. What it proved and what it exposed:

Proved: the renderer produces the five jobs on a real tree, `check-version-census` passes (package.json and pyproject.toml both 0.3.0), and `check-release-lane` refuses mycelium's current two-lane shape by name (7 problems - `release.yml` still mints the release object and publishes npm, pypi, and crates), which is exactly the #97 migration.

Exposed, in the order they bite:

1. **One connector assumes one distribution per registry.** mycelium publishes two PyPI projects: `mycelium-db` (root `pyproject.toml`) and `mycelium-db-native` (maturin wheels built from the crate). The pypi job builds one `dist/` from the root manifest, so the native distribution has no home. Needs either a qualified declaration (`pypi:native`) or a per-connector distribution list.
2. **A workspace crate is invisible.** The root `Cargo.toml` is `[workspace]` with the version in `[workspace.package]` and `version.workspace = true` in the member. The crates job reads `[package].version` from the root manifest, which does not exist here, and `cargo publish` needs `-p mycelium-db`. The census also skips the crate silently, so nothing checks that number at all.
3. **An existing adopter cannot opt in through `sync`.** The lane render is shell-only, so a tree already on the shell has no path to a rendered lane except `applyPublishers` (what `create` calls). Either the guard widens once the fixture copies carry `lib/publish/`, or a `coreforge publish declare` verb gives adopters a door.
4. **`applyPublishers` wrote an unfilled template token.** The release title carries `__NAME__`, so an unfilled render stamps a placeholder into a workflow. Now refused by name; a caller that cannot fill must not write.
