#!/usr/bin/env bash
# ============================================================================
# AURA PET SHOP — validation locale du schéma (PostgreSQL 16, sans Supabase)
# ----------------------------------------------------------------------------
# Recrée une base vide puis applique, en s'arrêtant à la première erreur :
#   1. tests/00_supabase_stub.sql   (rôles, schéma auth… — local uniquement)
#   2. migrations/*.sql             (ordre lexicographique)
#   3. seed/*.sql
#   4. une 2e passe migrations + seeds (idempotence : aucune donnée ne doit bouger)
#   5. tests/00_helpers.sql puis tests/*.test.sql
# Code de sortie ≠ 0 au premier échec. Ne touche à aucun projet Supabase distant.
#
# Variables d'environnement (toutes facultatives) :
#   AURA_PG_BIN     dossier des binaires PostgreSQL   (défaut /usr/lib/postgresql/16/bin)
#   AURA_PG_DIR     dossier du cluster jetable        (défaut $TMPDIR/aura-pet-shop-pg)
#   AURA_PG_PORT    port d'écoute sur 127.0.0.1       (défaut 54329)
#   AURA_PG_DB      base de test, recréée à chaque fois (défaut aura_test)
#   AURA_PG_KEEP    1 = laisser le serveur démarré à la fin (défaut 0 : arrêt)
#   AURA_PG_RUNNER  préfixe pour lancer initdb / pg_ctl sous un autre utilisateur.
#                   Défaut en root : « runuser -u postgres -- » (PostgreSQL refuse root).
#                   Si le dossier du cluster est sous un chemin que cet utilisateur ne
#                   peut pas traverser, fournir par exemple :
#                   "setpriv --reuid=postgres --regid=postgres --init-groups \
#                    --inh-caps=+dac_read_search --ambient-caps=+dac_read_search --"
# ============================================================================
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SUPA="$(dirname "$HERE")"

PG_BIN="${AURA_PG_BIN:-/usr/lib/postgresql/16/bin}"
PG_DIR="${AURA_PG_DIR:-${TMPDIR:-/tmp}/aura-pet-shop-pg}"
PG_PORT="${AURA_PG_PORT:-54329}"
PG_DB="${AURA_PG_DB:-aura_test}"
PG_KEEP="${AURA_PG_KEEP:-0}"
PG_DATA="$PG_DIR/data"
PG_LOG="$PG_DIR/postgres.log"

if [[ -n "${AURA_PG_RUNNER:-}" ]]; then
  read -r -a RUNNER <<<"$AURA_PG_RUNNER"
elif [[ "$(id -u)" == "0" ]]; then
  RUNNER=(runuser -u postgres --)
else
  RUNNER=()
fi

say()  { printf '\n\033[1m== %s\033[0m\n' "$*"; }
fail() { printf '\n\033[31mÉCHEC : %s\033[0m\n' "$*" >&2; exit 1; }

for bin in initdb pg_ctl psql; do
  [[ -x "$PG_BIN/$bin" ]] || fail "binaire introuvable : $PG_BIN/$bin (voir AURA_PG_BIN)"
done

as_pg() { "${RUNNER[@]}" "$@"; }
psql_base() { "$PG_BIN/psql" -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "$PG_PORT" -U postgres "$@"; }
psql_db()   { psql_base -d "$PG_DB" "$@"; }

# ---------------------------------------------------------------------------
# Cluster jetable
# ---------------------------------------------------------------------------
STARTED_BY_US=0
stop_server() {
  if [[ "$STARTED_BY_US" == "1" && "$PG_KEEP" != "1" ]]; then
    as_pg "$PG_BIN/pg_ctl" -D "$PG_DATA" -m fast -w stop >/dev/null 2>&1 || true
    echo "Serveur PostgreSQL local arrêté."
  fi
}
trap stop_server EXIT

mkdir -p "$PG_DIR"
if [[ "$(id -u)" == "0" && ${#RUNNER[@]} -gt 0 ]]; then
  chown postgres:postgres "$PG_DIR"
fi

if [[ ! -f "$PG_DATA/PG_VERSION" ]]; then
  say "Initialisation du cluster dans $PG_DATA"
  as_pg "$PG_BIN/initdb" -D "$PG_DATA" -U postgres --auth=trust --encoding=UTF8 --locale=C.UTF-8 >/dev/null
fi

if ! as_pg "$PG_BIN/pg_ctl" -D "$PG_DATA" status >/dev/null 2>&1; then
  say "Démarrage de PostgreSQL sur 127.0.0.1:$PG_PORT"
  as_pg "$PG_BIN/pg_ctl" -D "$PG_DATA" -l "$PG_LOG" -w \
    -o "-p $PG_PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off" start >/dev/null \
    || fail "démarrage impossible (voir $PG_LOG)"
  STARTED_BY_US=1
fi

psql_base -d postgres -Atc "select 'PostgreSQL ' || current_setting('server_version')"

# ---------------------------------------------------------------------------
# Base vide
# ---------------------------------------------------------------------------
say "Base « $PG_DB » recréée"
psql_base -d postgres -c "drop database if exists \"$PG_DB\" with (force)"
psql_base -d postgres -c "create database \"$PG_DB\" encoding 'UTF8' template template0"

apply() {   # apply <libellé> <fichier> [options psql…]
  local label="$1" file="$2"; shift 2
  printf '  %-12s %s\n' "$label" "${file#"$SUPA"/}"
  psql_db "$@" -f "$file" >/dev/null || fail "$label : ${file#"$SUPA"/}"
}

apply_schema_and_seeds() {
  local f
  for f in "$SUPA"/migrations/*.sql; do apply migration "$f" --single-transaction; done
  for f in "$SUPA"/seed/*.sql;       do apply seed "$f" --single-transaction; done
}

# Empreinte des données : nombre de lignes de chaque table de public + dates de
# modification du catalogue. Sert à prouver que la 2e passe ne change rien.
fingerprint() {
  psql_db -At <<'SQL'
select string_agg(t.tbl || '=' || (xpath('/row/n/text()',
         query_to_xml(format('select count(*) as n from public.%I', t.tbl), false, true, '')))[1]::text,
         ',' order by t.tbl)
       || ' | ' || (select md5(string_agg(sku || price_millimes || availability || updated_at, ',' order by sku)) from public.product_variants)
       || ' | ' || (select md5(string_agg(ref || status || updated_at, ',' order by ref)) from public.products)
       || ' | ' || (select md5(string_agg(key || value::text || updated_at, ',' order by key)) from public.settings)
from (select tablename as tbl from pg_tables where schemaname = 'public') t;
SQL
}

say "Stub Supabase (local uniquement)"
apply stub "$HERE/00_supabase_stub.sql"

say "Migrations + seeds — 1re passe"
apply_schema_and_seeds
FP1="$(fingerprint)"

say "Migrations + seeds — 2e passe (idempotence)"
apply_schema_and_seeds
FP2="$(fingerprint)"
[[ "$FP1" == "$FP2" ]] || fail "la 2e passe a modifié des données :
  avant : $FP1
  après : $FP2"
echo "  empreinte des données inchangée après la 2e passe"

# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------
say "Tests SQL"
apply helpers "$HERE/00_helpers.sql"

passed_total() { psql_db -Atc "select case when is_called then last_value else 0 end from tests.passed_seq"; }

FILES=0
for f in "$HERE"/*.test.sql; do
  before="$(passed_total)"
  printf '\n-- %s\n' "$(basename "$f")"
  psql_db -f "$f" 2>&1 | sed -e 's/^psql:[^ ]* NOTICE:  /  /' \
    || fail "test en échec : $(basename "$f")"
  after="$(passed_total)"
  printf '   => %s assertions réussies\n' "$((after - before))"
  FILES=$((FILES + 1))
done

TOTAL="$(passed_total)"
[[ "$TOTAL" -gt 0 ]] || fail "aucune assertion exécutée"

printf '\n\033[32mRÉSULTAT : %s assertions réussies dans %s fichiers de test — 0 échec.\033[0m\n' "$TOTAL" "$FILES"
