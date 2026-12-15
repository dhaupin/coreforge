# PRD: multi-registry release connectors (npm, pypi, crates, and beyond)

Status: accepted as a coreforge product direction, not scheduled. Drafted 2026-12-15 while comparing the shell's npm lane with mycelium's hand-written four-registry lane; the product decision below is the maintainer's, taken the same day.

## The decision

The shell's release lane stops being an npm lane with a note about adapting it. It becomes a **composed lane**: `coreforge create` stamps npm by default, and the tree declares any additional publishers it needs - `pypi`, `crates`, and later whatever fits the same OIDC shape. The declaration is config, the lane is generated from it, and a gate proves the two agree.

Three registries out of the box is the point: in 2026 a package is routinely an npm tarball, a wheel, and a crate from one tag, and a tree that has to hand-write its own lane to get that is a tree that will hand-write it twice.

## The problem it solves

Today the shell stamps one lane, and that lane publishes npm. An adopter whose artifact is not an npm package has no stamped path, so it writes a second workflow beside the stamped one. mycelium did exactly that, and the result was two npm publish lanes in one tree: the stamped lane (dormant on `workflow_dispatch`) and a `release.yml` publishing pypi, native wheels, npm, and crates.io. Two answers to "how does a cut happen", one of them able to mint a second release object for a version that already had one.

`check-release-lane` now refuses that shape. Refusing is the right default, but it leaves the adopter with no supported alternative - "delete the stamped lane and hand-write your own" is how the drift started.

## Who this is for

Not only the struct family. Any project shipping one version to more than one registry - a JS package with a Python binding, a Rust core with a wheel, a docs site plus a library - has this shape, and the OIDC trusted-publishing story is now the same on npm, PyPI, and crates.io: no token secret, a per-workflow registration on the registry side, provenance attestations.

## The model: connectors, not a hardcoded lane

The shell already has this shape twice - `lib/profiles.mjs` is a registry of site profiles that a config declares, `create` stamps, and `check-profile` proves; `packs/public/` is a registry of packs a config names. Publishers follow the same law.

**A connector is one module, one registry.** `lib/publish/<id>.cjs`, exporting a descriptor:

- `id` and `registry` - `npm`, `pypi`, `crates`
- `version(tree)` - where this ecosystem keeps its version, and how to read it without trusting a hand-copied number
- `artifacts(tree)` - what the lane builds or expects (an npm tarball; an sdist plus wheels; a `.crate`), as steps the lane runs and names it can upload
- `publish` - the steps that push to the registry, OIDC only, idempotent (skip when the version is already served)
- `verify` - the leg that proves the registry serves the bytes this commit built: local digest against the registry's own published digest, plus completeness of the version's file set
- `trustedPublisher` - what a human must register on the registry's side, and against which workflow filename and environment

**Built-ins:** `npm` (today's lane, unchanged in guarantees), `pypi`, `crates`. Curated, versioned with the shell, proven by the battery.

**Local connectors:** a tree may ship `publish/<id>.cjs` in its own repo for an ecosystem the shell does not curate. `sync` renders it like a built-in, and the same gate holds it to the same contract - a connector that publishes without a verify leg is refused. The shell stays small; the adopter is not blocked.

**Out of scope by construction:** any connector that needs a stored token. The contract is OIDC only; a registry without a trusted-publishing story is not a connector.

## How the lane is produced

`site.config.js` declares the set:

```js
release: {
  publishers: ['npm', 'pypi'],   // npm is the default; the rest are opt-in
}
```

`coreforge sync` renders `.github/workflows/publish.yml` from the declared connectors, the same way it renders `theme-paper.js` and `docs-theme.css`: the lane becomes a generated surface with `sync --check` proving it current, and the pins-never-float guard holding every Action SHA in the rendered output. `create` writes the declaration from `--publishes npm,pypi,crates`.

The rendered lane keeps the three stages and adds one job per publisher:

- `publish-<id>` per declared connector, each with its own OIDC job and its own artifact upload
- one `release` job: one tag, one GitHub release object, every artifact attached, notes extracted from the changelog (unchanged)
- one `verify` job: every connector's verify leg, plus the existing `--gh` truth check (release targets the tag's commit, source tarball diffs clean against `git archive`)

One cut lane per tree, however wide it gets. The one-lane rules stay exactly as they are.

## Laws the design keeps

1. **One tag, one lane, one release object.** Width is a config decision; the number of ways to cut is not.
2. **No publish without proof.** Every connector must ship a verify leg that compares served bytes to the registry's own metadata. A connector without one is refused at render time, not discovered on release day.
3. **The battery rides the publish.** Each connector's `publish` must run the tree's own checks before it can mint anything (npm does this through `prepublishOnly`; the other two declare their equivalent).
4. **The human step is recorded, not implied.** Trusted publishing binds OIDC to a workflow filename - and on PyPI, an environment. Each connector names what must be registered, and the adoption docs say the registration changes when the filename does.
5. **Version truth is derived.** The lane must refuse a cut where the declared manifests disagree; the tree derives the number, it never trusts a copy.

## What the gates gain

- `check-release-lane` proves the declaration and the rendered lane agree in both directions: a tree declaring `pypi` with no pypi job fails, and a pypi job the config never declared fails. The one-lane and one-registry-per-lane rules are unchanged.
- A new leg on the same gate: every declared connector is registered in `lib/publish/` (or ships locally), and its `verify` is present. This is the "no publish without proof" law made checkable.
- The offline proof stays: each connector's verify leg is exercised in the battery against fixtures, the way `tests/release-verify.test.cjs` already does for npm, so the assertions have a standing receipt instead of living only on release day.

## Open questions

- **Version truth across three manifests.** `package.json`, `pyproject.toml`, and `Cargo.toml` each carry a version. The family law is that a tree derives its census rather than trusting a hand-copied number, so the lane needs one census across all declared ecosystems, with a refusal naming the disagreeing pair.
- **Does the shell ship a native wheel matrix?** maturin across four runners is real cost and a real maintenance surface. The cheaper first cut is sdist plus a pure-Python wheel; a matrix belongs to the adopter's own build, with the lane accepting the artifact set.
- **Connector versioning.** Built-in connectors move with the shell, so an adopter's rendered lane changes on a bump and `sync --check` catches it. Should a connector carry its own semver the way `packs/<name>/pack.json` does, so a lane can pin one connector and move another?
- **The first three are the product; what is the fourth?** Candidates that fit OIDC today: Maven Central (central.sonatype.com trusted publishing), NuGet (trusted publishing via GitHub OIDC), RubyGems (OIDC). The contract should be proven by three before a fourth is promised.

## Acceptance

- A stamped fixture declaring `npm,pypi` passes `coreforge check` offline, and the rendered lane is proven current by `sync --check`.
- Each connector's verify leg is proven against fixtures in the battery.
- mycelium migrates to one lane: npm, pypi, and crates from `publish.yml`, `release.yml` deleted, and the npm trusted publisher re-registered against `publish.yml` by a human (dhaupin/mycelium#97).
- A local connector (a tree's own `publish/<id>.cjs`) renders and passes the same gate, proving the extension point is real rather than aspirational.

## Rollout

Not a patch. The connector registry, the render path, and the three built-ins are one version of their own. mycelium is the first consumer and the proof that one tag can carry three artifact types from one lane.
