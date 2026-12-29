-- ============================================================================
-- Nouveaux articles du fournisseur (lot 8, première étape : détection et tri)
-- ----------------------------------------------------------------------------
-- Le fournisseur ajoute des articles à son catalogue. Une fois par jour, la
-- fonction Edge parcourt sa liste et dépose ici ceux que la boutique ne connaît
-- pas. Le propriétaire dit oui ou non à chacun dans l'administration : rien
-- n'entre dans la boutique sans son accord (son catalogue contient aussi des
-- présentoirs de magasin et des lots pour revendeurs).
-- Table PRIVÉE : elle porte le prix d'achat. Aucun accès anon ni client.
-- ============================================================================

create table if not exists public.supplier_candidates (
  id                  uuid primary key default gen_random_uuid(),
  supplier_id         uuid not null references public.suppliers (id) on delete cascade,
  supplier_product_id text not null check (supplier_product_id ~ '^[0-9]{1,9}$'),
  name                text not null check (btrim(name) <> ''),
  ean                 text,
  price_millimes      integer check (price_millimes >= 0),   -- prix public conseillé
  cost_millimes       integer check (cost_millimes >= 0),    -- prix d'achat : PRIVÉ, jamais publié
  stock_qty           integer check (stock_qty >= 0),
  image_url           text,
  supplier_url        text not null,
  status              text not null default 'new' check (status in ('new', 'wanted', 'ignored', 'added')),
  first_seen_at       timestamptz not null default now(),
  last_seen_at        timestamptz not null default now(),
  decided_at          timestamptz,
  decided_by          uuid,
  constraint supplier_candidates_unique unique (supplier_id, supplier_product_id)
);
comment on table public.supplier_candidates is
  'PRIVÉ (staff) : articles vus chez le fournisseur et absents de la boutique. new = à trier, wanted = à ajouter, ignored = écarté, added = fiche créée.';
create index if not exists supplier_candidates_status_idx on public.supplier_candidates (status, first_seen_at desc);

alter table public.supplier_candidates enable row level security;
drop policy if exists supplier_candidates_staff_select on public.supplier_candidates;
create policy supplier_candidates_staff_select on public.supplier_candidates
  for select to authenticated using ((select public.is_staff()));
-- lecture seule pour l'équipe : toute écriture passe par les fonctions ci-dessous
revoke all on public.supplier_candidates from public, anon, authenticated;
grant select on public.supplier_candidates to authenticated;

-- État du parcours du catalogue (privé, hors journal des modifications)
create table if not exists private.supplier_catalog_state (
  supplier_id  uuid primary key references public.suppliers (id) on delete cascade,
  next_page    integer not null default 1 check (next_page >= 1),
  claimed_at   timestamptz,
  completed_at timestamptz,
  pages_done   integer not null default 0,
  note         text
);
alter table private.supplier_catalog_state enable row level security;
revoke all on private.supplier_catalog_state from public, anon, authenticated;

insert into public.settings (key, value, is_public, description) values
  ('supplier_catalog.enabled', 'false'::jsonb, false,
   'Recherche quotidienne des nouveaux articles du fournisseur : true = active, false = en pause.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Prise d'une tranche de pages (fonction Edge uniquement). Un parcours complet
-- par jour, par tranches de 6 pages espacées d'au moins 5 minutes.
-- ---------------------------------------------------------------------------
create or replace function public.supplier_catalog_claim()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_supplier uuid;
  v_base     text;
  v_state    private.supplier_catalog_state;
  v_known    jsonb;
begin
  if private.setting('supplier_catalog.enabled') is distinct from 'true'::jsonb then
    return jsonb_build_object('reason', 'disabled');
  end if;
  if not pg_try_advisory_xact_lock(hashtext('aura.supplier_catalog')) then
    return jsonb_build_object('reason', 'busy');
  end if;

  select s.id, regexp_replace(max(vs.supplier_url), '/product/[0-9]+$', '')
    into v_supplier, v_base
    from public.suppliers s
    join public.variant_suppliers vs on vs.supplier_id = s.id
   where s.stock_sync and s.is_active and vs.supplier_url ~ '^https://[^/?#]+/([^?#]+/)?product/[0-9]+$'
   group by s.id
   order by count(*) desc
   limit 1;
  if v_supplier is null then
    return jsonb_build_object('reason', 'nothing');
  end if;

  insert into private.supplier_catalog_state (supplier_id) values (v_supplier) on conflict (supplier_id) do nothing;
  select * into v_state from private.supplier_catalog_state where supplier_id = v_supplier for update;
  if v_state.claimed_at > now() - interval '5 minutes' then
    return jsonb_build_object('reason', 'too_soon');
  end if;
  if v_state.next_page = 1 and v_state.completed_at > now() - interval '20 hours' then
    return jsonb_build_object('reason', 'done_today');
  end if;
  update private.supplier_catalog_state set claimed_at = now() where supplier_id = v_supplier;

  select coalesce(jsonb_agg(distinct k.pid), '[]'::jsonb) into v_known from (
    select vs.supplier_product_id::bigint as pid from public.variant_suppliers vs
     where vs.supplier_id = v_supplier and vs.supplier_product_id ~ '^[0-9]{1,9}$'
    union
    select c.supplier_product_id::bigint from public.supplier_candidates c where c.supplier_id = v_supplier
  ) k;

  return jsonb_build_object('supplier', v_supplier, 'base', v_base, 'page', v_state.next_page, 'pages', 6, 'known', v_known);
end;
$$;
comment on function public.supplier_catalog_claim() is
  'Fonction Edge (service_role) : confie une tranche de pages du catalogue du fournisseur à parcourir.';

-- ---------------------------------------------------------------------------
-- Compte rendu : articles inconnus trouvés, page où reprendre, parcours fini ou non.
-- ---------------------------------------------------------------------------
create or replace function public.supplier_catalog_report(
  p_supplier uuid, p_items jsonb, p_next_page integer, p_done boolean, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state private.supplier_catalog_state;
  v_base  text;
  e       jsonb;
  v_new   integer := 0;
  v_n     integer;
  num     constant text := '^[0-9]{1,9}$';
begin
  select * into v_state from private.supplier_catalog_state where supplier_id = p_supplier for update;
  if not found or v_state.claimed_at is null or v_state.claimed_at < now() - interval '10 minutes' then
    raise exception using errcode = '22023', message = 'Parcours inconnu ou trop ancien.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 60 then
    raise exception using errcode = '22023', message = 'Compte rendu illisible.';
  end if;
  select regexp_replace(max(vs.supplier_url), '/product/[0-9]+$', '') into v_base
    from public.variant_suppliers vs
   where vs.supplier_id = p_supplier and vs.supplier_url ~ '^https://[^/?#]+/([^?#]+/)?product/[0-9]+$';

  for e in select * from jsonb_array_elements(p_items) loop
    continue when jsonb_typeof(e) <> 'object'
               or coalesce(e ->> 'pid', '') !~ num
               or btrim(coalesce(e ->> 'name', '')) = ''
               or exists (select 1 from public.variant_suppliers vs where vs.supplier_id = p_supplier and vs.supplier_product_id = e ->> 'pid');
    insert into public.supplier_candidates
      (supplier_id, supplier_product_id, name, ean, price_millimes, cost_millimes, stock_qty, image_url, supplier_url)
    values (
      p_supplier, e ->> 'pid', left(btrim(e ->> 'name'), 200),
      case when e ->> 'ean' ~ '^[0-9]{8,14}$' then e ->> 'ean' end,
      case when e ->> 'price' ~ num then (e ->> 'price')::integer end,
      case when e ->> 'cost' ~ num then (e ->> 'cost')::integer end,
      case when e ->> 'qty' ~ '^[0-9]{1,7}$' then (e ->> 'qty')::integer end,
      case when e ->> 'image' ~ '^https://' and length(e ->> 'image') <= 500 then e ->> 'image' end,
      v_base || '/product/' || (e ->> 'pid'))
    on conflict (supplier_id, supplier_product_id) do update
      set last_seen_at = now(), name = excluded.name, ean = coalesce(excluded.ean, public.supplier_candidates.ean),
          price_millimes = coalesce(excluded.price_millimes, public.supplier_candidates.price_millimes),
          cost_millimes = coalesce(excluded.cost_millimes, public.supplier_candidates.cost_millimes),
          stock_qty = coalesce(excluded.stock_qty, public.supplier_candidates.stock_qty),
          image_url = coalesce(excluded.image_url, public.supplier_candidates.image_url);
    get diagnostics v_n = row_count;
    v_new := v_new + v_n;
  end loop;

  update private.supplier_catalog_state
     set next_page = case when p_done then 1 else greatest(1, coalesce(p_next_page, next_page)) end,
         completed_at = case when p_done then now() else completed_at end,
         pages_done = case when p_done then 0 else pages_done + greatest(0, coalesce(p_next_page, next_page) - next_page) end,
         note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
   where supplier_id = p_supplier;

  return jsonb_build_object('recorded', v_new, 'done', coalesce(p_done, false));
end;
$$;
comment on function public.supplier_catalog_report(uuid, jsonb, integer, boolean, text) is
  'Fonction Edge (service_role) : enregistre les articles du fournisseur inconnus de la boutique et l''avancement du parcours.';

revoke all on function public.supplier_catalog_claim() from public, anon, authenticated;
revoke all on function public.supplier_catalog_report(uuid, jsonb, integer, boolean, text) from public, anon, authenticated;
grant execute on function public.supplier_catalog_claim() to service_role;
grant execute on function public.supplier_catalog_report(uuid, jsonb, integer, boolean, text) to service_role;

-- ---------------------------------------------------------------------------
-- Décision de l'équipe : oui (wanted), non (ignored), ou remise à trier (new)
-- ---------------------------------------------------------------------------
create or replace function public.admin_decide_candidate(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  if p_status not in ('new', 'wanted', 'ignored') then
    raise exception using errcode = '22023', message = 'Décision inconnue.';
  end if;
  update public.supplier_candidates
     set status = p_status,
         decided_at = case when p_status = 'new' then null else now() end,
         decided_by = case when p_status = 'new' then null else (select auth.uid()) end
   where id = p_id and status <> 'added';
  if not found then
    raise exception using errcode = '22023', message = 'Article introuvable, ou déjà ajouté à la boutique.';
  end if;
end;
$$;
comment on function public.admin_decide_candidate(uuid, text) is
  'RPC équipe : retient ou écarte un article proposé par le fournisseur.';
revoke all on function public.admin_decide_candidate(uuid, text) from public, anon;
grant execute on function public.admin_decide_candidate(uuid, text) to authenticated, service_role;

create or replace function public.admin_supplier_catalog()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  return jsonb_build_object(
    'enabled', private.setting('supplier_catalog.enabled') = 'true'::jsonb,
    'counts', (select coalesce(jsonb_object_agg(s.status, s.n), '{}'::jsonb) from (select status, count(*) as n from public.supplier_candidates group by status) s),
    'last_full_scan', (select max(completed_at) from private.supplier_catalog_state),
    'scanning_page', (select max(next_page) from private.supplier_catalog_state where next_page > 1),
    'note', (select max(note) from private.supplier_catalog_state));
end;
$$;
revoke all on function public.admin_supplier_catalog() from public, anon;
grant execute on function public.admin_supplier_catalog() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Réveil : toutes les 10 minutes ; la base répond « fait pour aujourd'hui » le reste du temps.
-- ---------------------------------------------------------------------------
create or replace function private.kick_supplier_catalog()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := private.setting('supplier_stock.endpoint') #>> '{}';
  v_key text := private.setting('emails.endpoint_key') #>> '{}';
begin
  if private.setting('supplier_catalog.enabled') is distinct from 'true'::jsonb
     or v_url is null or v_key is null or to_regproc('net.http_post') is null then
    return;
  end if;
  if exists (select 1 from private.supplier_catalog_state st
              where st.next_page = 1 and st.completed_at > now() - interval '20 hours') then
    return;   -- parcours du jour terminé : inutile de réveiller la fonction
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3)'
    using v_url || '?catalogue=1',
          jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key),
          '{}'::jsonb;
exception when others then
  raise warning 'kick_supplier_catalog : %', sqlerrm;
end;
$$;
revoke all on function private.kick_supplier_catalog() from public, anon, authenticated;
grant execute on function private.kick_supplier_catalog() to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'aura-supplier-catalog';
    perform cron.schedule('aura-supplier-catalog', '3-59/10 * * * *', 'select private.kick_supplier_catalog()');
  end if;
end $$;
