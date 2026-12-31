-- ============================================================================
-- Relevé du stock fournisseur : plus doux, et sans blocage (31/12)
-- ----------------------------------------------------------------------------
-- Le relevé d'une heure faisait 2 400 lectures par heure chez le fournisseur pour quelques changements par jour.
--   1. Rythme réglable dans l'administration (deux réglages existants), d'une fois par heure à une fois par semaine.
--   2. Articles d'une nouvelle commande relus tout de suite : l'équipe appelle le client avec le stock du moment,
--      même si le tour complet est lent.
--   3. Un article illisible ne peut plus revenir sans fin en tête de file.
--   4. Garde-fou : il compare aux articles déjà vus disponibles au relevé précédent. Mesuré sur tout le lot, dont la
--      moitié est déjà en rupture, il ne pouvait jamais se déclencher ; et une première lecture à zéro n'a rien d'anormal.
-- ============================================================================

alter table private.supplier_stock_runs add column if not exists urgent boolean not null default false;
comment on column private.supplier_stock_runs.urgent is 'Passage déclenché par une commande : seuls ses articles sont relus. Il ne compte pas dans le rythme du tour.';

update public.settings
   set value = '60'::jsonb,
       description = 'Garde-fou : au-delà de ce pourcentage d''articles vus disponibles et lus à zéro d''un coup, le passage est mis de côté.'
 where key = 'supplier_stock.max_off_share_percent' and value = '90'::jsonb;

create or replace function public.supplier_stock_claim()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch  integer := greatest(1, least(100, private.setting_int('supplier_stock.batch_size', 40)));
  v_gap    integer := greatest(60, private.setting_int('supplier_stock.min_interval_seconds', 240));
  v_last   private.supplier_stock_runs;
  v_due    boolean;
  v_urgent uuid[];
  v_items  jsonb;
  v_run    bigint;
begin
  if private.setting('supplier_stock.enabled') is distinct from 'true'::jsonb then
    return jsonb_build_object('items', '[]'::jsonb, 'reason', 'disabled');
  end if;
  if not pg_try_advisory_xact_lock(hashtext('aura.supplier_stock')) then
    return jsonb_build_object('items', '[]'::jsonb, 'reason', 'busy');
  end if;

  v_due := not exists (select 1 from private.supplier_stock_runs r
                        where not r.urgent and r.started_at > now() - make_interval(secs => v_gap));
  select * into v_last from private.supplier_stock_runs r order by r.started_at desc limit 1;

  -- Articles des commandes à confirmer, pas encore relus depuis la commande. Jamais deux passages en même temps ;
  -- et si le site ne répondait pas au dernier passage, on attend une demi-heure au lieu d'insister.
  if v_last.id is null
     or v_last.started_at <= now() - interval '30 minutes'
     or (v_last.finished_at is not null and v_last.read_ok + v_last.read_failed > 0 and v_last.started_at <= now() - interval '1 minute') then
    select array_agg(distinct vs.id) into v_urgent
    from public.orders o
    join public.order_items oi on oi.order_id = o.id
    join public.variant_suppliers vs on vs.variant_id = oi.variant_id
    where o.created_at > now() - interval '1 day' and not o.is_test
      and o.status in ('new', 'pending_confirmation')
      and (vs.stock_tried_at is null or vs.stock_tried_at < o.created_at);
  end if;

  if not v_due and v_urgent is null then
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
      and (v_due or vs.id = any (v_urgent))
    -- à égalité, au hasard : trois fiches mortes ne se retrouvent pas toujours en tête du lot
    order by (vs.id = any (coalesce(v_urgent, '{}'))) desc, vs.stock_tried_at nulls first, random()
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
    return jsonb_build_object('items', '[]'::jsonb, 'reason', case when v_due then 'nothing' else 'too_soon' end);
  end if;

  insert into private.supplier_stock_runs (claimed, urgent) values (jsonb_array_length(v_items), not v_due) returning id into v_run;
  return jsonb_build_object('run', v_run, 'items', v_items);
end;
$$;

create or replace function public.supplier_stock_report(p_run bigint, p_results jsonb, p_note text default NULL::text)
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
  v_was_on   integer := 0;   -- articles lus, déjà vus disponibles au relevé précédent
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

    select vs.id, vs.variant_id, vs.stock_seen_qty, pv.availability into v_link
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
      if v_link.availability in ('on_order', 'supplier') and v_link.stock_seen_qty > 0 then
        v_was_on := v_was_on + 1;
        if (e ->> 'qty')::integer = 0 then
          v_off := v_off + 1;
        end if;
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
  if v_was_on >= 10 and v_off * 100 > v_was_on * v_share then
    v_status := 'suspect';
    v_note := concat_ws(' ; ', format('%s article(s) sur %s disponibles lus à zéro d''un coup : rien n''a été changé.', v_off, v_was_on), v_note);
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

create or replace function public.admin_supplier_stock()
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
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
      'batch', private.setting_int('supplier_stock.batch_size', 40),
      'interval_seconds', private.setting_int('supplier_stock.min_interval_seconds', 240),
      'requests_24h', (select coalesce(sum(r.claimed), 0) from private.supplier_stock_runs r where r.started_at > now() - interval '24 hours'),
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
