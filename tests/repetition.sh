#!/usr/bin/env bash
# Répétition générale en local : base complète, boutique et administration, sans toucher à la base en ligne.
#   POSTGREST=/chemin/postgrest bash tests/repetition.sh [dossier de captures]
# Le site est construit ici, base en marche, comme à la publication : ses rayons partent de l'état du moment. Le dossier out/
# reste ensuite celui de la plateforme locale ; « npm run build » remet la version de démonstration.
set -euo pipefail
cd "$(dirname "$0")/.."
export AURA_PG_DB=aura_repetition CLIENT_EMAIL=client@essai.test CLIENT_PASSWORD=essai-local-2026 STAFF_EMAIL=equipe@essai.test STAFF_PASSWORD=essai-local-2026
export HTTPS_PROXY= https_proxy=
LOG="$(mktemp -d)"
[ -n "${1:-}" ] && mkdir -p "$1/admin" "$1/compte"
AURA_PG_KEEP=1 bash supabase/tests/run_local.sh > "$LOG/base.log" 2>&1 || { tail -5 "$LOG/base.log"; exit 1; }
PIDS=()
trap 'for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done' EXIT
node tests/local-backend.mjs > "$LOG/plateforme.log" 2>&1 & PIDS+=($!)
for _ in $(seq 40); do curl -sf -o /dev/null "http://127.0.0.1:54321/rest/v1/brands?limit=1" && break; sleep 0.5; done
# Deux articles d'un même rayon, l'un mis en rupture, l'autre retiré de la vente avant la construction :
# tests/rayon-construit.mjs doit les trouver en fin de liste. Un aliment en rupture : l'assistant ne doit pas le proposer.
export ENDED=felican-donut-panier-moelleux-pour-chien-et-chat GONE=felican-sleeper-coussin-pour-chien-et-chat FOOD=royal-canin-indoor-27-croquettes-pour-chat-d-interieur-2-kg
psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "${AURA_PG_PORT:-54329}" -U postgres -d "$AURA_PG_DB" -c "update public.product_variants v set availability = 'out_of_stock' from public.products p where p.id = v.product_id and p.slug in ('$ENDED', '$FOOD'); update public.products set status = 'archived' where slug = '$GONE'"
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=cle-locale npm run build > "$LOG/construction.log" 2>&1 || { tail -20 "$LOG/construction.log"; exit 1; }
grep "État du catalogue" "$LOG/construction.log"
curl -s -o /dev/null http://localhost:4173/ || { python3 tests/serve.py > "$LOG/site.log" 2>&1 & PIDS+=($!); }
for _ in $(seq 40); do curl -sf -o /dev/null http://localhost:4173/ && break; sleep 0.5; done
node tests/rayon-construit.mjs
node tests/e2e-admin.mjs
psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "${AURA_PG_PORT:-54329}" -U postgres -d "$AURA_PG_DB" -f tests/admin-pages.sql
node tests/admin-pages.mjs "${1:+$1/admin}"
node tests/compte-pages.mjs "${1:+$1/compte}"
