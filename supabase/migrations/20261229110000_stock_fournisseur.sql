-- ============================================================================
-- Disponibilité liée au stock du fournisseur (lot 7)
-- ----------------------------------------------------------------------------
-- Le site de commande du fournisseur publie, pour chaque article, la quantité
-- qu'il peut livrer (c'est le nombre qui bloque le bouton « + » de son panier).
-- La fonction Edge « sync-supplier-stock » la relève par petits lots et la
-- rapporte ici. La base décide seule de ce qui change :
--   quantité > 0  ->  « supplier »      (Disponible sur commande), plafond = quantité lue
--   quantité = 0  ->  « out_of_stock »  (En rupture), non commandable
-- Règles de prudence :
--   - seuls les états « on_order », « supplier » et « out_of_stock » sont suivis ;
--     « in_stock », « consignment » (stock AURA), « unavailable » et « discontinued »
--     (décisions de l'équipe) ne sont jamais modifiés ;
--   - une lecture en erreur ou illisible ne change rien ;
--   - un lot où presque tous les articles (plus de 90 %) passeraient à zéro d'un coup est mis de côté
--     (« suspect ») : rien n'est appliqué, l'équipe le voit dans l'administration ;
--   - rien ne tourne tant que le réglage supplier_stock.enabled n'est pas à true
--     et qu'aucun fournisseur n'a stock_sync = true.
-- Un produit disponible chez le fournisseur n'est jamais présenté « en stock ».
-- Aucun nom ni adresse de fournisseur n'est écrit ici : tout est lu dans les
-- tables privées suppliers / variant_suppliers.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Colonnes
-- ---------------------------------------------------------------------------
alter table public.suppliers
  add column if not exists stock_sync boolean not null default false;
comment on column public.suppliers.stock_sync is
  'true : le stock de ce fournisseur est relevé automatiquement sur son site (supplier_url des variantes).';

alter table public.variant_suppliers
  add column if not exists stock_seen_qty   integer,
  add column if not exists stock_checked_at timestamptz,
  add column if not exists stock_tried_at   timestamptz,
  add column if not exists stock_error      text,
  add column if not exists stock_fail_count integer not null default 0;

comment on column public.variant_suppliers.stock_seen_qty   is 'Dernière quantité lue chez le fournisseur (NULL = jamais lue).';
comment on column public.variant_suppliers.stock_checked_at is 'Date de la dernière lecture réussie.';
comment on column public.variant_suppliers.stock_tried_at   is 'Date du dernier essai (sert à faire tourner la file).';
comment on column public.variant_suppliers.stock_error      is 'Raison du dernier échec ; NULL si la dernière lecture a réussi.';
comment on column public.variant_suppliers.stock_fail_count is 'Nombre d''échecs de suite.';

alter table public.product_variants
  add column if not exists max_order_qty integer;
comment on column public.product_variants.max_order_qty is
  'Quantité maximale par commande quand la variante est « supplier » (quantité lue chez le fournisseur). NULL = limite générale.';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'variant_suppliers_stock_seen_qty_check') then
    alter table public.variant_suppliers add constraint variant_suppliers_stock_seen_qty_check check (stock_seen_qty >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'product_variants_max_order_qty_check') then
    alter table public.product_variants add constraint product_variants_max_order_qty_check check (max_order_qty > 0);
  end if;
end $$;

create index if not exists variant_suppliers_stock_tried_idx
  on public.variant_suppliers (stock_tried_at nulls first, id);

-- ---------------------------------------------------------------------------
-- 2. Journal des relevés (privé : ni anon, ni client, ni API)
-- ---------------------------------------------------------------------------
create table if not exists private.supplier_stock_runs (
  id                 bigint generated always as identity primary key,
  started_at         timestamptz not null default now(),
  finished_at        timestamptz,
  claimed            integer not null default 0,   -- articles confiés à la fonction
  read_ok            integer not null default 0,   -- lectures réussies
  read_failed        integer not null default 0,   -- lectures en erreur ou illisibles
  became_available   integer not null default 0,   -- rupture -> disponible sur commande
  became_unavailable integer not null default 0,   -- commandable -> rupture
  status             text not null default 'claimed' check (status in ('claimed', 'applied', 'suspect')),
  note               text
);
comment on table private.supplier_stock_runs is
  'PRIVÉ : un relevé du stock fournisseur par ligne (lot confié, lectures, changements appliqués).';
create index if not exists supplier_stock_runs_started_idx on private.supplier_stock_runs (started_at desc);
alter table private.supplier_stock_runs enable row level security;
revoke all on private.supplier_stock_runs from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Réglages (privés, modifiables par un administrateur)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, is_public, description) values
  ('supplier_stock.enabled', 'false'::jsonb, false,
   'Relevé automatique du stock fournisseur : true = actif, false = en pause.'),
  ('supplier_stock.batch_size', '40'::jsonb, false,
   'Nombre d''articles relevés à chaque passage.'),
  ('supplier_stock.min_interval_seconds', '240'::jsonb, false,
   'Délai minimal entre deux passages, en secondes (protège le site du fournisseur).'),
  ('supplier_stock.max_off_share_percent', '90'::jsonb, false,
   'Garde-fou : si plus de ce pourcentage d''un lot passe à zéro d''un coup, le lot est mis de côté sans rien changer.'),
  ('supplier_stock.endpoint', 'null'::jsonb, false,
   'Adresse de la fonction Edge sync-supplier-stock (https://<projet>.supabase.co/functions/v1/sync-supplier-stock).')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Prise d'un lot (fonction Edge uniquement)
--    Le rythme est imposé ici : un appel trop rapproché repart les mains vides,
--    quel que soit celui qui appelle la fonction Edge.
-- ---------------------------------------------------------------------------
create or replace function public.supplier_stock_claim()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch integer := greatest(1, least(100, private.setting_int('supplier_stock.batch_size', 40)));
  v_gap   integer := greatest(60, private.setting_int('supplier_stock.min_interval_seconds', 240));
  v_items jsonb;
  v_run   bigint;
begin
  if private.setting('supplier_stock.enabled') is distinct from 'true'::jsonb then
    return jsonb_build_object('items', '[]'::jsonb, 'reason', 'disabled');
  end if;
  if not pg_try_advisory_xact_lock(hashtext('aura.supplier_stock')) then
    return jsonb_build_object('items', '[]'::jsonb, 'reason', 'busy');
  end if;
  if exists (select 1 from private.supplier_stock_runs r
              where r.started_at > now() - make_interval(secs => v_gap)) then
    return jsonb_build_object('items', '[]'::jsonb, 'reason', 'too_soon');
  end if;

  delete from private.supplier_stock_runs where started_at < now() - interval '30 days';

  with pick as (
    select vs.id
    from public.variant_suppliers vs
    join public.suppliers s on s.id = vs.supplier_id and s.stock_sync and s.is_active
    join public.product_variants pv on pv.id = vs.variant_id and pv.is_active
    where vs.supplier_url ~ '^https://[^/?#]+/([^?#]+/)?product/[0-9]+$'
      and pv.availability in ('on_order', 'supplier', 'out_of_stock')
    order by vs.stock_tried_at nulls first, vs.id
    limit v_batch
    for update of vs skip locked
  ), mark as (
    update public.variant_suppliers vs
       set stock_tried_at = now()
      from pick
     where vs.id = pick.id
    returning vs.id, vs.supplier_url
  )
  select jsonb_agg(jsonb_build_object('id', m.id, 'url', m.supplier_url)) into v_items from mark m;

  if v_items is null then
    return jsonb_build_object('items', '[]'::jsonb, 'reason', 'nothing');
  end if;

  insert into private.supplier_stock_runs (claimed) values (jsonb_array_length(v_items)) returning id into v_run;
  return jsonb_build_object('run', v_run, 'items', v_items);
end;
$$;
comment on function public.supplier_stock_claim() is
  'Fonction Edge (service_role) : confie un lot d''articles à relever chez le fournisseur, au rythme fixé par les réglages.';

-- ---------------------------------------------------------------------------
-- 5. Compte rendu d'un lot (fonction Edge uniquement)
--    p_results = [{id, qty}] pour une lecture réussie, [{id, error}] pour un échec,
--    [{id, skipped:true}] pour un article non traité (temps écoulé, site injoignable).
--    p_note : remarque du passage (site injoignable, fin de lot reportée).
-- ---------------------------------------------------------------------------
create or replace function public.supplier_stock_report(p_run bigint, p_results jsonb, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run      private.supplier_stock_runs;
  v_share    integer := greatest(1, least(100, private.setting_int('supplier_stock.max_off_share_percent', 60)));
  e          jsonb;
  v_id       uuid;
  v_link     record;
  v_ok_ids   uuid[] := '{}';
  v_ok_qty   integer[] := '{}';
  v_variants uuid[] := '{}';
  v_ko_ids   uuid[] := '{}';
  v_ko_err   text[] := '{}';
  v_skip     uuid[] := '{}';
  v_off      integer := 0;
  v_on       integer := 0;
  v_status   text := 'applied';
  v_note     text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
begin
  select * into v_run from private.supplier_stock_runs where id = p_run for update;
  if not found or v_run.status <> 'claimed' then
    raise exception using errcode = '22023', message = 'Relevé inconnu ou déjà enregistré.';
  end if;
  if p_results is null or jsonb_typeof(p_results) <> 'array' then
    raise exception using errcode = '22023', message = 'Compte rendu illisible : un tableau est attendu.';
  end if;

  -- Lecture du compte rendu : seuls les articles confiés à ce relevé sont acceptés.
  for e in select * from jsonb_array_elements(p_results) loop
    continue when jsonb_typeof(e) <> 'object'
               or coalesce(e ->> 'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
    v_id := (e ->> 'id')::uuid;
    continue when v_id = any (v_ok_ids) or v_id = any (v_ko_ids) or v_id = any (v_skip);

    select vs.id, vs.variant_id, pv.availability into v_link
    from public.variant_suppliers vs
    join public.product_variants pv on pv.id = vs.variant_id
    where vs.id = v_id and vs.stock_tried_at >= v_run.started_at;
    continue when not found;

    if e ->> 'skipped' = 'true' then
      v_skip := v_skip || v_id;
    elsif jsonb_typeof(e -> 'qty') = 'number' and (e ->> 'qty') ~ '^[0-9]{1,7}$' and e ->> 'error' is null then
      v_ok_ids   := v_ok_ids || v_id;
      v_ok_qty   := v_ok_qty || (e ->> 'qty')::integer;
      v_variants := v_variants || v_link.variant_id;
      if (e ->> 'qty')::integer = 0 and v_link.availability in ('on_order', 'supplier') then
        v_off := v_off + 1;
      end if;
    else
      v_ko_ids := v_ko_ids || v_id;
      v_ko_err := v_ko_err || left(coalesce(nullif(btrim(e ->> 'error'), ''), 'réponse illisible'), 200);
    end if;
  end loop;

  -- Articles non traités : ils repassent en tête de file.
  update public.variant_suppliers set stock_tried_at = null where id = any (v_skip);

  -- Échecs : notés, sans effet sur la disponibilité.
  update public.variant_suppliers vs
     set stock_error = k.err, stock_fail_count = vs.stock_fail_count + 1
    from unnest(v_ko_ids, v_ko_err) as k(id, err)
   where vs.id = k.id;

  -- Garde-fou : trop de passages à zéro d'un coup = site du fournisseur en panne ou modifié.
  if coalesce(array_length(v_ok_ids, 1), 0) >= 10 and v_off * 100 > array_length(v_ok_ids, 1) * v_share then
    v_status := 'suspect';
    v_note := concat_ws(' ; ', format('%s article(s) sur %s lus à zéro d''un coup : rien n''a été changé.', v_off, array_length(v_ok_ids, 1)), v_note);
    v_off := 0;
  else
    update public.variant_suppliers vs
       set stock_seen_qty = k.qty, stock_checked_at = now(), stock_error = null, stock_fail_count = 0
      from unnest(v_ok_ids, v_ok_qty) as k(id, qty)
     where vs.id = k.id;

    with tot as (
      -- Une variante peut avoir plusieurs fournisseurs relevés : leurs quantités s'ajoutent.
      select vs.variant_id, sum(vs.stock_seen_qty)::integer as qty
      from public.variant_suppliers vs
      join public.suppliers s on s.id = vs.supplier_id and s.stock_sync and s.is_active
      where vs.variant_id = any (v_variants) and vs.stock_seen_qty is not null
      group by vs.variant_id
    ), before as (
      select pv.id, pv.availability
      from public.product_variants pv
      where pv.id = any (v_variants) and pv.availability in ('on_order', 'supplier', 'out_of_stock')
      for update
    ), changed as (
      update public.product_variants pv
         set availability  = case when tot.qty > 0 then 'supplier' else 'out_of_stock' end::public.availability,
             max_order_qty = case when tot.qty > 0 then tot.qty end
        from tot
        join before b on b.id = tot.variant_id
       where pv.id = tot.variant_id
         and (pv.availability is distinct from (case when tot.qty > 0 then 'supplier' else 'out_of_stock' end::public.availability)
              or pv.max_order_qty is distinct from (case when tot.qty > 0 then tot.qty end))
      returning pv.id, pv.availability as now_is, b.availability as was
    )
    select count(*) filter (where c.now_is = 'supplier' and c.was = 'out_of_stock'),
           count(*) filter (where c.now_is = 'out_of_stock' and c.was <> 'out_of_stock')
      into v_on, v_off
      from changed c;
  end if;

  update private.supplier_stock_runs
     set finished_at = now(), status = v_status, note = v_note,
         read_ok = coalesce(array_length(v_ok_ids, 1), 0),
         read_failed = coalesce(array_length(v_ko_ids, 1), 0),
         became_available = v_on, became_unavailable = v_off
   where id = p_run;

  return jsonb_build_object('status', v_status, 'read_ok', coalesce(array_length(v_ok_ids, 1), 0),
                            'read_failed', coalesce(array_length(v_ko_ids, 1), 0),
                            'skipped', coalesce(array_length(v_skip, 1), 0),
                            'became_available', v_on, 'became_unavailable', v_off);
end;
$$;
comment on function public.supplier_stock_report(bigint, jsonb, text) is
  'Fonction Edge (service_role) : enregistre les quantités lues chez le fournisseur et met à jour la disponibilité.';

revoke all on function public.supplier_stock_claim() from public, anon, authenticated;
revoke all on function public.supplier_stock_report(bigint, jsonb, text) from public, anon, authenticated;
grant execute on function public.supplier_stock_claim() to service_role;
grant execute on function public.supplier_stock_report(bigint, jsonb, text) to service_role;

-- ---------------------------------------------------------------------------
-- 6. État du relevé pour l'administration
-- ---------------------------------------------------------------------------
create or replace function public.admin_supplier_stock()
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
  return (
    with links as (
      select vs.id, vs.stock_seen_qty, vs.stock_checked_at, vs.stock_error, vs.stock_fail_count,
             pv.sku, pv.label, pv.availability, p.name
      from public.variant_suppliers vs
      join public.suppliers s on s.id = vs.supplier_id and s.stock_sync and s.is_active
      join public.product_variants pv on pv.id = vs.variant_id and pv.is_active
      join public.products p on p.id = pv.product_id
      where vs.supplier_url ~ '^https://[^/?#]+/([^?#]+/)?product/[0-9]+$'
    ), followed as (
      select * from links where availability in ('on_order', 'supplier', 'out_of_stock')
    )
    select jsonb_build_object(
      'enabled', private.setting('supplier_stock.enabled') = 'true'::jsonb,
      'ready', private.setting('supplier_stock.endpoint') #>> '{}' is not null and exists (select 1 from links),
      'followed', (select count(*) from followed),
      'not_followed', (select count(*) from links) - (select count(*) from followed),
      'available', (select count(*) from followed where availability = 'supplier'),
      'out', (select count(*) from followed where availability = 'out_of_stock'),
      'never_read', (select count(*) from followed where stock_checked_at is null),
      'oldest_read', (select min(stock_checked_at) from followed where stock_checked_at is not null),
      'last_read', (select max(stock_checked_at) from followed),
      'changes_24h', (select jsonb_build_object('available', coalesce(sum(r.became_available), 0), 'out', coalesce(sum(r.became_unavailable), 0))
                        from private.supplier_stock_runs r where r.started_at > now() - interval '24 hours' and r.status = 'applied'),
      'suspect_24h', (select count(*) from private.supplier_stock_runs r where r.started_at > now() - interval '24 hours' and r.status = 'suspect'),
      'last_suspect', (select jsonb_build_object('at', r.started_at, 'note', r.note)
                         from private.supplier_stock_runs r where r.status = 'suspect' order by r.started_at desc limit 1),
      'last_run', (select jsonb_build_object('at', r.started_at, 'status', r.status, 'claimed', r.claimed, 'read_ok', r.read_ok, 'read_failed', r.read_failed, 'note', r.note)
                     from private.supplier_stock_runs r order by r.started_at desc limit 1),
      'failing', (select coalesce(jsonb_agg(jsonb_build_object('sku', f.sku, 'name', f.name, 'label', f.label, 'error', f.stock_error, 'fails', f.stock_fail_count)
                                            order by f.stock_fail_count desc, f.sku), '[]'::jsonb)
                    from (select * from followed where stock_fail_count >= 3 order by stock_fail_count desc, sku limit 50) f),
      'failing_count', (select count(*) from followed where stock_fail_count >= 3)
    )
  );
end;
$$;
comment on function public.admin_supplier_stock() is
  'RPC équipe : état du relevé du stock fournisseur (articles suivis, dernier passage, lectures en échec).';
revoke all on function public.admin_supplier_stock() from public, anon;
grant execute on function public.admin_supplier_stock() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7. Réveil périodique de la fonction Edge (même mécanisme que les e-mails)
-- ---------------------------------------------------------------------------
create or replace function private.kick_supplier_stock()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := private.setting('supplier_stock.endpoint') #>> '{}';
  v_key text := private.setting('emails.endpoint_key') #>> '{}';
begin
  if private.setting('supplier_stock.enabled') is distinct from 'true'::jsonb
     or v_url is null or v_key is null or to_regproc('net.http_post') is null then
    return;
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3)'
    using v_url,
          jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key),   -- clé publique : en-tête apikey uniquement
          '{}'::jsonb;
exception when others then
  raise warning 'kick_supplier_stock : %', sqlerrm;
end;
$$;
revoke all on function private.kick_supplier_stock() from public, anon, authenticated;
grant execute on function private.kick_supplier_stock() to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'aura-supplier-stock';
    perform cron.schedule('aura-supplier-stock', '*/5 * * * *', 'select private.kick_supplier_stock()');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Site : le plafond de quantité est publié avec le reste de l'état « en direct »
-- ---------------------------------------------------------------------------
create or replace function public.catalog_live()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    jsonb_object_agg(v.sku, jsonb_build_array(
      v.price_millimes, v.compare_at_price_millimes, v.availability, p.ref,
      case when v.availability = 'supplier' then v.max_order_qty end)),
    '{}'::jsonb)
  from public.product_variants v
  join public.products p on p.id = v.product_id
  where v.is_active and p.status = 'published';
$$;
comment on function public.catalog_live() is
  'RPC publique : {sku: [prix, prix barré ou null, disponibilité, réf. produit, quantité maximale ou null]} pour toutes les variantes actives.';

-- ---------------------------------------------------------------------------
-- 9. Panier : pas plus que ce que le fournisseur peut livrer
--    La fonction de calcul est reprise telle qu'elle est en base, avec deux
--    passages ajoutés (rejouable : sans effet si le plafond y est déjà).
-- ---------------------------------------------------------------------------
do $mig$
declare
  v_src text;
  v_a text[] := array[
$a0$      pv.weight_g, pv.availability,
$a0$,
$a1$        r.sku, r.availability::text);
    end if;
$a1$
  ];
  v_b text[] := array[
$b0$      pv.weight_g, pv.availability, pv.max_order_qty,
$b0$,
$b1$        r.sku, r.availability::text);
    elsif r.availability = 'supplier' and r.max_order_qty is not null and r.qty > r.max_order_qty then
      -- Quantité lue chez le fournisseur : on ne promet pas plus qu'il ne peut livrer.
      v_line_ok := false;
      v_line_err := 'insufficient_stock';
      v_messages := v_messages || private.cart_message('error', 'insufficient_stock',
        format('« %s – %s » : %s disponible(s) pour le moment. Réduisez la quantité.', r.name, r.label, r.max_order_qty),
        r.sku, r.max_order_qty::text);
    end if;
$b1$
  ];
begin
  select pg_get_functiondef(p.oid) into strict v_src
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname = 'compute_cart';
  if position('insufficient_stock' in v_src) > 0 then
    return;
  end if;
  for i in 1..array_length(v_a, 1) loop
    if (length(v_src) - length(replace(v_src, v_a[i], ''))) / length(v_a[i]) <> 1 then
      raise exception 'compute_cart : le passage % est introuvable ou en double', i;
    end if;
    v_src := replace(v_src, v_a[i], v_b[i]);
  end loop;
  execute v_src;
end $mig$;

-- ---------------------------------------------------------------------------
-- 10. Alerte « prévenez-moi » : elle part aussi quand un article en rupture
--     redevient disponible sur commande (jusqu'ici : seulement « en stock »).
--     Le message ne dit « en stock » que pour le stock AURA.
-- ---------------------------------------------------------------------------
create or replace function private.notify_back_in_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product record;
  r         record;
  v_title   text := case when new.availability in ('in_stock', 'consignment') then 'De retour en stock' else 'De nouveau disponible' end;
begin
  select p.id, p.name, p.slug into v_product from public.products p where p.id = new.product_id;

  for r in
    with due as (
      update public.stock_alerts sa
         set notified_at = now()
       where sa.variant_id = new.id
         and sa.kind = 'back_in_stock'
         and sa.notified_at is null
         and (sa.user_id is not null or sa.email is not null)   -- téléphone seul : à traiter par l'équipe
      returning sa.id, sa.user_id, sa.email
    )
    select d.id, d.user_id, coalesce(d.email, u.email) as email
    from due d
    left join auth.users u on u.id = d.user_id
  loop
    if r.user_id is not null then
      insert into public.notifications (user_id, kind, title, body, url, data)
      values (r.user_id, 'back_in_stock', v_title,
              v_product.name || ' – ' || new.label || ' est de nouveau disponible.',
              '/p/' || v_product.slug || '/',
              jsonb_build_object('product_id', v_product.id, 'product_slug', v_product.slug,
                                 'variant_id', new.id, 'sku', new.sku));
    end if;
    perform private.queue_email(
      'back_in_stock', r.email,
      format('%s : %s', v_title, v_product.name),
      jsonb_build_object(
        'title', v_title,
        'product_name', v_product.name, 'variant_label', new.label, 'price', new.price_millimes,
        'product_path', '/p/' || v_product.slug || '/',
        'site_url', nullif(rtrim(private.setting('site.url') #>> '{}', '/'), '')),
      null, 'stock:' || r.id::text);
  end loop;

  return null;
end;
$$;
revoke all on function private.notify_back_in_stock() from public, anon, authenticated;

create or replace trigger product_variants_back_in_stock
  after update of availability on public.product_variants
  for each row
  when (old.availability is distinct from new.availability
        and (new.availability = 'in_stock'
             or (new.availability in ('consignment', 'supplier', 'on_order')
                 and old.availability in ('unavailable', 'out_of_stock', 'discontinued'))))
  execute function private.notify_back_in_stock();
