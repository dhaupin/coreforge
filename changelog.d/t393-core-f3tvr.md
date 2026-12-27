### Fixed

- `app add` refreshes a hand-declared provider's registry entries when its source changes and no lock receipt exists; the lock and island imports follow the new source instead of keeping the old package path.
- `app remove` clears every registry entry under the provider's namespace, with or without a lock receipt; a hand-declared provider no longer leaves a stale island that `check-islands` cannot attribute.
- The island registry lexer no longer lets the last property on a single-line `AppIslands.jsx` swallow the object's closing brace, so `app add` and `app remove` keep a one-line registry valid.
