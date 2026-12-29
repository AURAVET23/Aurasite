-- ============================================================================
-- Base légère (offre gratuite) et relevé du stock en une heure
-- ----------------------------------------------------------------------------
-- 1. Journal des modifications : les mesures du relevé du stock (date de lecture,
--    quantité lue, plafond de quantité) n'y entrent plus. Elles y ajoutaient deux
--    lignes par article et par tour : près de 20 000 lignes le premier jour. Les
--    vrais changements (disponibilité, prix, coût, réglages) restent journalisés.
-- 2. Ménage automatique, chaque nuit : lignes de mesure déjà enregistrées,
--    historique des tâches planifiées, vieux passages du relevé, journal de plus
--    d'un an. Rien de ce qui sert à la boutique n'est effacé.
-- 3. Relevé du stock : 80 articles toutes les 2 minutes, soit un tour complet en
--    une heure environ (au lieu de 90 toutes les 5 minutes, deux heures).
-- ============================================================================

create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old  jsonb;
  v_new  jsonb;
  v_diff jsonb;
  v_row  jsonb;
  v_skip constant text[] := array['updated_at', 'search_tsv', 'search_text',
    -- mesures du relevé automatique du stock fournisseur (une à deux par article et par tour)
    'stock_seen_qty', 'stock_checked_at', 'stock_tried_at', 'stock_error', 'stock_fail_count', 'max_order_qty'];
begin
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old) - v_skip;
    v_new := to_jsonb(new) - v_skip;
    select jsonb_object_agg(n.key, jsonb_build_object('old', v_old -> n.key, 'new', n.value))
      into v_diff
      from jsonb_each(v_new) as n
     where n.value is distinct from v_old -> n.key;
    if v_diff is null then
      return null;
    end if;
    v_row := v_new;
  elsif tg_op = 'INSERT' then
    v_row  := to_jsonb(new) - v_skip;
    v_diff := v_row;
  else
    v_row  := to_jsonb(old) - v_skip;
    v_diff := v_row;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, diff)
  values (
    (select auth.uid()),
    tg_op,
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'key', v_row ->> 'user_id', v_row ->> 'order_item_id'),
    v_diff
  );
  return null;
end;
$$;

create or replace function private.housekeeping()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_measures constant text[] := array['stock_seen_qty', 'stock_checked_at', 'stock_tried_at', 'stock_error', 'stock_fail_count', 'max_order_qty'];
  v_measures bigint := 0;
  v_old      bigint := 0;
  v_runs     bigint := 0;
  v_cron     bigint := 0;
begin
  -- lignes qui ne décrivent qu'une mesure du relevé (enregistrées avant la correction du journal)
  delete from public.audit_log a
   where a.action = 'UPDATE' and jsonb_typeof(a.diff) = 'object'
     and not exists (select 1 from jsonb_object_keys(a.diff) as k where k <> all (c_measures));
  get diagnostics v_measures = row_count;

  delete from public.audit_log where created_at < now() - interval '365 days';
  get diagnostics v_old = row_count;

  delete from private.supplier_stock_runs where started_at < now() - interval '14 days';
  get diagnostics v_runs = row_count;

  -- historique des tâches planifiées (une ligne par réveil) : deux jours suffisent pour un diagnostic
  if to_regclass('cron.job_run_details') is not null then
    execute $q$delete from cron.job_run_details where end_time < now() - interval '2 days'$q$;
    get diagnostics v_cron = row_count;
  end if;

  return jsonb_build_object('mesures', v_measures, 'journal_ancien', v_old, 'passages', v_runs, 'taches', v_cron);
end;
$$;
comment on function private.housekeeping() is
  'Ménage nocturne : retire les lignes techniques devenues inutiles pour que la base reste légère.';
revoke all on function private.housekeeping() from public, anon, authenticated;
grant execute on function private.housekeeping() to service_role;

select private.housekeeping();

update public.settings set value = '80'::jsonb  where key = 'supplier_stock.batch_size' and value <> '80'::jsonb;
-- Inférieur à 2 minutes : le réveil suivant ne doit pas être refusé pour quelques secondes d'écart.
update public.settings set value = '100'::jsonb where key = 'supplier_stock.min_interval_seconds' and value <> '100'::jsonb;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('aura-supplier-stock', 'aura-menage');
    perform cron.schedule('aura-supplier-stock', '*/2 * * * *', 'select private.kick_supplier_stock()');
    perform cron.schedule('aura-menage', '17 3 * * *', 'select private.housekeeping()');
  end if;
end $$;
