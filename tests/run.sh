#!/bin/bash
# Runs the rules tests and simulated games in headless Edge. No node needed.
#
#   bash tests/run.sh rules
#   bash tests/run.sh run:PLAYER:GAMES[:PICKS[:TWEAK]]      the six-level run
#   bash tests/run.sh endless:PLAYER:GAMES[:PICKS[:TWEAK]]  endless mode
#
# PLAYER  careful, mid, bold or reckless: how much it cares about being hit
# PICKS   random (default), smart, or an upgrade's id to always take that first
# TWEAK   JavaScript to run first, to try a change without editing config.js,
#         such as "HERO.attack=14" or "settings.difficulty='hard'"
#
# Give several jobs to run them at once, four at a time. Each stops within a
# minute and says how many games it played.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EDGE="${EDGE:-/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK" 2>/dev/null' EXIT
URL="file:///$(cygpath -m "$WORK")"

cp "$ROOT"/{config,sound,game}.js "$ROOT"/tests/*.js "$WORK/"
SETUP='<script>let pending = []; window.setTimeout = (f) => { pending.push(f); }; window.onerror = (m) => { document.body.append("ERR " + m); };</script>'
make_page() { # name, scripts...
  local name=$1 tags=""; shift
  for script in "$@"; do tags="$tags<script src=\"$script.js\"></script>"; done
  sed -e "s#<script src=\"config.js\">#$SETUP&#" -e "s#</body>#$tags</body>#" "$ROOT/index.html" > "$WORK/$name.html"
}
make_page rules rules
make_page run player sim-run
make_page endless player sim-endless

[ $# -eq 0 ] && set -- rules
n=0
for job in "$@"; do
  n=$((n + 1))
  ( timeout 80 "$EDGE" --headless --disable-gpu --allow-file-access-from-files --user-data-dir="$WORK/profile$n" \
      --dump-dom "$URL/${job%%:*}.html#${job#*:}" 2>/dev/null > "$WORK/dump$n.html"
    # The first error is the cause; later ones usually follow from it.
    { grep -o '</script>ERR [^<]*' "$WORK/dump$n.html" | head -1 | sed 's#</script>##'
      sed -n '/<pre>RESULT/,/END<\/pre>/p' "$WORK/dump$n.html"; } > "$WORK/out$n.txt" ) &
  [ $((n % 4)) = 0 ] && wait
done
wait

status=0; n=0
for job in "$@"; do
  n=$((n + 1)); out="$WORK/out$n.txt"
  echo "== $job"
  if grep -q '^ERR ' "$out" || ! grep -q RESULT "$out"; then
    grep '^ERR ' "$out" || echo "No result: it crashed or ran out of time."
    status=1
  elif [ "$job" = rules ]; then
    grep '^FAIL' "$out" && status=1
    echo "passed $(grep -c '^PASS' "$out"), failed $(grep -c '^FAIL' "$out")"
  else
    grep -v 'RESULT\|END</pre>' "$out" | sed 's/&lt;/</g; s/&gt;/>/g'
  fi
done
exit $status
