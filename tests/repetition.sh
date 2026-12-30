#!/usr/bin/env bash
# Répétition générale en local : base complète, boutique et administration, sans toucher à la base en ligne.
#   POSTGREST=/chemin/postgrest bash tests/repetition.sh [dossier de captures]
# Le site doit être construit pour la plateforme locale :
#   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=cle-locale npm run build
set -euo pipefail
cd "$(dirname "$0")/.."
export AURA_PG_DB=aura_repetition CLIENT_EMAIL=client@essai.test CLIENT_PASSWORD=essai-local-2026 STAFF_EMAIL=equipe@essai.test STAFF_PASSWORD=essai-local-2026
export HTTPS_PROXY= https_proxy=
grep -rqs "127.0.0.1:54321" out/_next || { echo "Le site n'est pas construit pour la plateforme locale (voir l'en-tête)."; exit 1; }
LOG="$(mktemp -d)"
[ -n "${1:-}" ] && mkdir -p "$1/admin" "$1/compte"
AURA_PG_KEEP=1 bash supabase/tests/run_local.sh > "$LOG/base.log" 2>&1 || { tail -5 "$LOG/base.log"; exit 1; }
PIDS=()
trap 'for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done' EXIT
node tests/local-backend.mjs > "$LOG/plateforme.log" 2>&1 & PIDS+=($!)
curl -s -o /dev/null http://localhost:4173/ || { python3 tests/serve.py > "$LOG/site.log" 2>&1 & PIDS+=($!); }
for _ in $(seq 40); do curl -sf -o /dev/null "http://127.0.0.1:54321/rest/v1/brands?limit=1" && curl -sf -o /dev/null http://localhost:4173/ && break; sleep 0.5; done
node tests/e2e-admin.mjs
psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "${AURA_PG_PORT:-54329}" -U postgres -d "$AURA_PG_DB" -f tests/admin-pages.sql
node tests/admin-pages.mjs "${1:+$1/admin}"
node tests/compte-pages.mjs "${1:+$1/compte}"
