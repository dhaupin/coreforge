#!/usr/bin/env bash
# The 1.9.0 QA matrix: every profile x publisher x theme, plus the docs-only and
# docs-off shapes. create -> doctor for each cell; prints one line per cell.
CF="$(cd "$(dirname "$0")/.." && pwd)/bin/coreforge.mjs"
mkdir -p /tmp/qa
FAILED=0

run() {
  local label="$1"; shift
  local d="/tmp/qa/$label"
  rm -rf "$d"
  local out
  out=$(node "$CF" create --name "qa$label" --url "https://q$label.example.com" --repo "qa/q$label" \
    --author QA --tagline "QA site $label" --description "QA site for the $label matrix cell, stamped by the shell to prove its battery." \
    --docsHost "https://d.q$label.example.com" --docsUrl "https://d.q$label.example.com/q$label" --docsBaseurl "/q$label" \
    --dir "$d" "$@" 2>&1)
  if [ $? -ne 0 ]; then
    echo "CREATE-FAIL $label :: $(echo "$out" | grep -E 'FAIL|does not|missing' | head -2 | tr '\n' ' ')"
    FAILED=1
    return
  fi
  [ "${NO_DOCTOR:-0}" = 1 ] && return
  local doc
  doc=$(node "$CF" doctor "$d" 2>&1 | tail -1)
  case "$doc" in
    *PASS*) echo "OK $label :: $doc" ;;
    *) echo "DOCTOR-FAIL $label :: $doc"; FAILED=1 ;;
  esac
}

for p in landing content static; do
  for pub in none npm; do
    for th in default ledger; do
      extra=()
      [ "$pub" = npm ] && extra+=(--publishes npm)
      [ "$th" = ledger ] && extra+=(--theme coreforge-ledger)
      run "p${p}-${pub}-${th}" --profile "$p" "${extra[@]}"
    done
  done
done

run "docs-only" --profile docs
run "docs-only-npm" --profile docs --publishes npm

# docs.enabled: false on a landing tree: the docs half off by config, not by type.
NO_DOCTOR=1 run "landing-nodocs" --profile landing
if [ -d /tmp/qa/landing-nodocs ]; then
  python3 - <<'PY'
import pathlib, re
p = pathlib.Path('/tmp/qa/landing-nodocs/site.config.js')
s = p.read_text()
s, n = re.subn(r"docs: \{\n(\s+)enabled: true,", r"docs: {\n\1enabled: false,", s, count=1)
assert n == 1, 'the generated docs block no longer starts with enabled: true'
p.write_text(s)
PY
  rm -rf /tmp/qa/landing-nodocs/docs
  ( cd /tmp/qa/landing-nodocs && node "$CF" sync . >/dev/null 2>&1 )
  doc=$(node "$CF" doctor /tmp/qa/landing-nodocs 2>&1 | tail -1)
  case "$doc" in
    *PASS*) echo "OK landing-nodocs :: $doc" ;;
    *) echo "DOCTOR-FAIL landing-nodocs :: $doc"; FAILED=1 ;;
  esac
fi

if [ "$FAILED" -ne 0 ]; then
  echo "QA MATRIX: FAIL"
  exit 1
fi
echo "QA MATRIX: PASS"
