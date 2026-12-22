'use strict'

// The one flag reader the gates share.
//
// Every gate used to carry its own `argv[argv.indexOf(name) + 1]`. That read
// treats three malformed invocations as valid: a flag with no value
// (`--root` at the end) silently fell back to the gate's default tree, a value
// that is really the next flag (`--root --dist`) resolved to a directory named
// `--dist`, and a typo'd flag was ignored entirely. Each of those audits the
// wrong tree - or none - and reports a clean result, which is the failure mode
// the gates exist to prevent. A malformed invocation is a usage error: exit 2,
// naming the flag.

const argv = () => process.argv.slice(2)

function flag(name) {
  const list = argv()
  const i = list.indexOf(name)
  if (i === -1) return null
  const value = list[i + 1]
  if (value === undefined || value.startsWith('--')) {
    console.error(`${name} needs a value (got ${value === undefined ? 'nothing' : `"${value}"`})`)
    process.exit(2)
  }
  return value
}

// Call with the flags a gate understands: anything else is a typo that would
// otherwise be silently ignored. Positional arguments and `--help` pass.
function rejectUnknown(known) {
  const list = argv()
  const allowed = new Set(known)
  const unknown = []
  for (let i = 0; i < list.length; i++) {
    const a = list[i]
    if (!a.startsWith('--')) continue
    if (a === '--help' || a === '-h') continue
    if (!allowed.has(a)) { unknown.push(a); continue }
    i++ // skip the value
  }
  if (unknown.length) {
    console.error(`unknown flag(s): ${unknown.join(', ')} - this gate reads ${[...allowed].join(', ')}`)
    process.exit(2)
  }
}

module.exports = { flag, rejectUnknown }
