#!/usr/bin/env bash
# The upgrade matrix: stamp a site with each PUBLISHED coreforge, upgrade it with
# a packed tarball of this tree, and run the battery. This is the proof that a
# supported past still works - backstruct calls it the artifact for `tree-1.5-1.7`
# and `matrix-fixtures`, and it is how #298 was found (1.8+ upgraded clean,
# 1.5.1/1.6.0/1.7.0 went red on three gates).
#
#   TARBALL=/tmp/coreforge-1.10.0.tgz ./labs/fixtures/upgrade-matrix.sh
#
# Network: it installs each version from npm into a prefix under /tmp. Nothing
# in the repo is mutated; every tree lives under /tmp and is disposable.
#
#!/usr/bin/env bash
# BACKSTRUCT: matrix-fixtures - the frozen 1.4-1.9 upgrade matrix: the proof set
# behind every compatibility claim in back.json, run by hand until it is a lane.
set -u
TARGET=${TARBALL:?set TARBALL to the packed coreforge tgz}
OUT=/tmp/bench/out2
mkdir -p "$OUT"
for V in 1.5.1 1.6.0 1.7.0 1.8.1 1.8.3 1.9.0; do
  P=/tmp/bench/prefix-$V
  rm -rf "$P"; npm i -g --prefix "$P" "coreforge@$V" --no-audit --no-fund --silent >"$OUT/$V.install.log" 2>&1
  D=/tmp/bench/t2-$V
  rm -rf "$D"; mkdir -p "$D"; cd "$D" || exit 1
  "$P/bin/coreforge" create . --name bench --url https://bench.example.com --repo dhaupin/bench >"$OUT/$V.create.log" 2>&1
  if [ ! -f site.config.js ]; then echo "CREATE-FAIL $V" >>"$OUT/summary.txt"; continue; fi
  STAMPED=$([ -f .coreforge/stamp.json ] && echo yes || echo no)
  echo "--- $V created (receipt: $STAMPED)" >>"$OUT/summary.txt"
  npm i -D "file:$TARGET" --no-audit --no-fund --silent >"$OUT/$V.upgrade-install.log" 2>&1
  ./node_modules/.bin/coreforge update --check >"$OUT/$V.update-check.log" 2>&1; echo "  update-check=$?" >>"$OUT/summary.txt"
  ./node_modules/.bin/coreforge update >"$OUT/$V.update.log" 2>&1; echo "  update=$?" >>"$OUT/summary.txt"
  ./node_modules/.bin/coreforge doctor >"$OUT/$V.doctor.log" 2>&1; echo "  doctor=$?" >>"$OUT/summary.txt"
  ./node_modules/.bin/coreforge check . --all >"$OUT/$V.check-all.log" 2>&1; echo "  check-all=$?" >>"$OUT/summary.txt"
done
echo DONE >>"$OUT/summary.txt"
