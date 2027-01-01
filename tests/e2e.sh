#!/usr/bin/env bash
# Parcours client (tests/e2e.mjs) en quatre tranches simultanées : même contenu, trois fois plus vite.
#   bash tests/e2e.sh            BASE=http://… facultatif
# Un scénario oublié par le découpage fait échouer l'ensemble : le total exécuté doit égaler le total écrit.
set -uo pipefail
cd "$(dirname "$0")/.."
LOG="$(mktemp -d)"; PARTS=(1-35 36-63 64-75 76-93 94-9999); PIDS=()
for part in "${PARTS[@]}"; do PART="$part" node tests/e2e.mjs > "$LOG/$part" 2>&1 & PIDS+=($!); done
status=0
for pid in "${PIDS[@]}"; do wait "$pid" || status=1; done
for part in "${PARTS[@]}"; do cat "$LOG/$part"; done
written=$(grep -c '^await test(' tests/e2e.mjs)
run=$(cat "$LOG"/* | grep -cE '^  (ok  |FAIL) ')
echo; echo "Parcours client : $run scénarios exécutés sur $written."
[ "$run" = "$written" ] || { echo "Le découpage ne couvre pas tous les scénarios."; status=1; }
exit $status
