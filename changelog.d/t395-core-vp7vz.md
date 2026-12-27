### Fixed

- **The vendored backstruct was a grammar behind, and it kept passing.** `bin/backstruct.mjs` is a copy taken when the tool had seven gates; the copy carried no `rename`/`key`/`alias` field rules, so `npm run back` passed over a ledger the current grammar refuses: `lane-default` and `routes-derive` are `kind: "key"` moves with no `migration`. Re-vendored from backstruct 1.1.0, both entries name the code that reads the old shape (`lib/update.mjs`), and a battery test asks the vendored source for a rule per kind this repo's `back.json` declares.
