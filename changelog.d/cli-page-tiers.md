### Fixed

- **The CLI page's `check` and `doctor` sections say what the code does.** `check`'s gate list read as the whole set and named nine gates, two of which - the birth-gate and the brand census - are `--all`-only, so the page promised a law a plain `check` never runs. The paragraph now describes the three tiers, names the eight `--all` gates, and says a gate whose surface is absent reports the skip on its own line. `doctor`'s failure list called a stamp receipt from another version a failure; it is an `UPDATE:` notice, the failure is an unreadable receipt, and an identity that cannot load stops doctor before the gates (`doctor: FAIL (coreforge_bad_site_config: ...)`, exit 1) while one that loads but does not validate is the gates' verdict (`site.config.js is invalid (N error(s)) - the site gates cannot run`).

### Added

- **`changelog.d/` in the README's box contents.** The fragment convention, `release cut`, and `check-changelog` shipped without a row in the table that lists what the box carries.
