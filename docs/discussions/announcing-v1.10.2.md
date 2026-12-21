---
permalink: discussions/announcing-v1.10.2/
layout: default
title: "Announcing coreforge v1.10.2"
description: "A multi-package lane GitHub accepts - the package directory rides each step, because a job default cannot read a step's output."
version: 1.10.2
---

# Announcing coreforge v1.10.2

One line of a rendered workflow kept every multi-package lane from running.

A tree that declares `release.packages` gets a publish job whose first step resolves which package a tag names, and whose remaining steps work there. The renderer put that directory in the job's defaults:

```yaml
    defaults:
      run:
        working-directory: ${{ steps.resolve.outputs.dir }}
```

A job's `defaults.run.working-directory` may read `github`, `needs`, `strategy`, `matrix`, `env`, `vars` and `inputs`. It may not read `steps`, because defaults are resolved before any step has run. GitHub's answer to the file is a refusal of the whole workflow: the push creates a run with no jobs and the line "This run likely failed because of a workflow file issue". Not on a tag, not by `workflow_dispatch` - the lane never started, so nothing inside it was ever wrong or right.

The directory rides the steps now, which is the one place the context exists. The resolve step, which reads every declared `package.json` by relative path, keeps `working-directory: .`; every other step that runs a command carries the resolved directory. The image job is untouched, because `needs.publish.outputs.dir` is a context a job default may use.

The test covering this asserted the shape the renderer produced, so it agreed with the bug. It asserts the contract now: no job default, the resolve step at the root, the directory on each of the others.

## Taking it

```bash
npm install -D coreforge@1.10.2
npx coreforge publish declare
npx coreforge publish declare --check
```

A tree that declares packages has a lane GitHub refuses until `declare` rewrites it. A single-package tree renders the lane it always did, and needs nothing.
