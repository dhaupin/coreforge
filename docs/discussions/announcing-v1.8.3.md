---
permalink: discussions/announcing-v1.8.3/
layout: default
title: Announcing coreforge v1.8.3
description: coreforge v1.8.3 puts the dry-run mode in the adopter's lane too, and makes the guard test render both flavors.
version: 1.8.3
---

# Announcing coreforge v1.8.3

v1.8.2 added a third dispatch mode, `mode: dry-run`: every declared publisher builds and checks, nothing publishes. It reached one of the two lane templates. The shell's lane offered three modes; the adopter's - the one every family tree renders and dispatches - still offered two, so the first dry-run against a real tree was refused by GitHub before a single job started:

```text
Provided value 'dry-run' for input 'mode' not in the list of allowed values
```

The guard test could not see it. It rendered the shell flavor, the half that worked, and said nothing about the half that did not - so it was green on the one surface the adopter never dispatches. A guard that covers one artifact and reads as if it covered the class is the same shape as a floating Action ref, and it fails the same way: quietly, in the tree that adopted the shell for its lanes.

Both templates carry the mode now, and the test renders **both flavors**. A lane change that reaches only one of them fails the battery, which is the property that was missing rather than the line that was.

One fix, one release. There is nothing else in it: the tag exists because a stamped tree's first dry-run dispatch was refused, and a mode nobody can select is not shipped.

This post was written after the cut, from the 1.8.3 tarball and the changelog section it summarizes. v1.8.3 was published on 2026-12-16; the post is the record of what it contained, not an announcement of the day.
