#!/usr/bin/env bash
# Parcours client (tests/e2e.mjs) en quatre tranches simultanées : même contenu, trois fois plus vite.
#   bash tests/e2e.sh            BASE=http://… facultatif
# Un scénario oublié par le découpage fait échouer l'ensemble : le total exécuté doit égaler le total écrit.
set -uo pipefail
cd "$(dirname "$0")/.."
LOG="$(mktemp -d)"; PARTS=(1-35 36-63 64-75 76-93 94-9999); PIDS=()
for part in "${PARTS[@]}"; do PART="$part" node tests/e2e.mjs > "$LOG/$part" 2>&1 & PIDS+=($!); done
status=0; fallen=0
for pid in "${PIDS[@]}"; do wait "$pid"; code=$?; [ "$code" = 1 ] && fallen=1; [ "$code" -gt 1 ] && status=1; done
for part in "${PARTS[@]}"; do cat "$LOG/$part"; done
written=$(grep -c '^await test(' tests/e2e.mjs)
run=$(cat "$LOG"/* | grep -cE '^  (ok  |FAIL) ')
echo; echo "Parcours client : $run scénarios exécutés sur $written."
[ "$run" = "$written" ] || { echo "Le découpage ne couvre pas tous les scénarios."; status=1; }
# Safari et Firefox dessinent sans carte graphique : machine chargée, quelques images par seconde, et un essai qui regarde un mouvement
# tombe alors que tout va bien. Là, et là seulement, un essai tombé est rejoué seul (deux fois au plus). Chrome n'a pas de seconde chance.
if [ "$fallen" = 1 ] && [ -n "${MOTEUR:-}" ]; then
  for n in $(sed -n 's/^À rejouer : //p' "$LOG"/*); do
    echo "Essai $n, rejoué seul :"
    { PART="$n-$n" node tests/e2e.mjs || PART="$n-$n" node tests/e2e.mjs; } > "$LOG/encore.$n" 2>&1 || status=1
    grep -E '^  (ok  |FAIL) ' -A1 "$LOG/encore.$n" | grep -v '^--'
  done
elif [ "$fallen" = 1 ]; then status=1; fi
exit $status
