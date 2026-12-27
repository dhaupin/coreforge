### Fixed

- `lib/islands.mjs` now reads registry names through its property parser instead of a line regex, so a commented-out key (`// 'old': ...`) or a key-shaped string inside a loader is neither counted nor treated as a duplicate. `check-islands` and `app add` share the same read.
