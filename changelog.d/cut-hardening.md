### Fixed
- **`release cut` keeps what it was given**: a CRLF changelog stays CRLF, the compare-link footer is not folded into the release it follows, a first cut links the tag instead of `vnull`, an entry written with the wrong extension is refused instead of silently never shipping, and `--root`/`--dir` select the tree instead of being read as positionals.
- **A fragment with no `CHANGELOG.md` to fold it into is refused**: `check-changelog` used to SKIP such a tree, so an entry could sit in `changelog.d/` shipping never, with the battery green until someone ran `release cut`.
