### Fixed

- `check-integrations` compares the whole island receipt in `coreforge.providers.lock.json` (id, local name, and import path), not only the namespaced id. A lock that still points at an old provider source now fails at cause and names `coreforge app add` as the fix.
