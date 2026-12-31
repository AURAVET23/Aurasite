-- ============================================================================
-- Administration : chiffres justes, recherche de clients, campagnes (revue de code du 31/12)
-- ----------------------------------------------------------------------------
--   1. Tableau de bord : les jours étaient décalés d'une journée ; le nombre d'inscrits était 0 pour un gestionnaire,
--      et comptait des adresses jamais confirmées.
--   2. Clients : recherche dans toute la base et nombre total, au lieu des 500 premiers sans le dire.
--   3. Campagnes : si personne ne peut recevoir l'e-mail maintenant, elle reste en brouillon et dit pourquoi.
-- ============================================================================

create or replace function public.admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today timestamptz := date_trunc('day', now() at time zone 'Africa/Tunis') at time zone 'Africa/Tunis';
  v_30d   timestamptz := now() - interval '30 days';
  r jsonb;
begin
  if not (select public.is_manager()) then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  select jsonb_build_object(
    'by_status', (select coalesce(jsonb_object_agg(s.status, s.n), '{}'::jsonb)
                  from (select o.status, count(*) as n from public.orders o where not o.is_test group by o.status) s),
    'today', (select jsonb_build_object('orders', count(*), 'total', coalesce(sum(o.total_millimes), 0))
              from public.orders o where not o.is_test and o.created_at >= v_today),
    -- une commande passée n'est pas une vente : on distingue passée / confirmée / livrée / refusée
    'last_30d', (select jsonb_build_object(
        'placed_count',    count(*),
        'placed_total',    coalesce(sum(o.total_millimes), 0),
        'confirmed_count', count(*) filter (where o.confirmed_at is not null and o.status not in ('cancelled')),
        'confirmed_total', coalesce(sum(o.total_millimes) filter (where o.confirmed_at is not null and o.status not in ('cancelled')), 0),
        'delivered_count', count(*) filter (where o.status = 'delivered'),
        'delivered_total', coalesce(sum(o.total_millimes) filter (where o.status = 'delivered'), 0),
        'refused_count',   count(*) filter (where o.status = 'refused'),
        'cancelled_count', count(*) filter (where o.status = 'cancelled'),
        'returned_count',  count(*) filter (where o.status = 'returned'))
      from public.orders o where not o.is_test and o.created_at >= v_30d),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'orders', d.n, 'total', d.total) order by d.day), '[]'::jsonb)
              from (select (g.day at time zone 'Africa/Tunis')::date as day,
                           count(o.id) as n, coalesce(sum(o.total_millimes), 0) as total
                    from generate_series(v_today - interval '13 days', v_today, interval '1 day') g(day)
                    left join public.orders o on not o.is_test and o.created_at >= g.day and o.created_at < g.day + interval '1 day'
                    group by g.day) d),
    'top_products', (select coalesce(jsonb_agg(t order by t.quantity desc), '[]'::jsonb)
                     from (select oi.name, sum(oi.quantity)::int as quantity, sum(oi.total_millimes) as total
                           from public.order_items oi join public.orders o on o.id = oi.order_id
                           where not o.is_test and o.created_at >= v_30d and o.status not in ('cancelled', 'refused', 'returned')
                           group by oi.name order by sum(oi.quantity) desc limit 8) t),
    'pending_reviews', (select count(*) from public.reviews where status = 'pending'),
    'open_stock_alerts', (select count(*) from public.stock_alerts where notified_at is null),
    'customers', (select count(*) from public.profiles),
    'newsletter', (select count(*) from public.newsletter_subscribers where confirmed_at is not null and unsubscribed_at is null)
  ) into r;
  return r;
end
$$;

-- ---------------------------------------------------------------------------
-- Clients : chaque mot cherché doit se trouver dans le nom, l'e-mail ou le téléphone, dans n'importe quel ordre.
-- ---------------------------------------------------------------------------
drop function if exists public.admin_customers();
create or replace function public.admin_customers(p_search text default null, p_limit integer default 200)
returns table (id uuid, first_name text, last_name text, phone text, email text, created_at timestamptz, marketing_email boolean,
               orders_count bigint, delivered_total bigint, last_order_at timestamptz, pets_count bigint, total_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tel   text := right(private.normalize_tn_phone(p_search), 8);   -- « +216 20 123 456 » = « 20 123 456 »
  -- La recherche ordinaire ne garde que les lettres latines : un nom écrit en arabe est cherché tel quel.
  v_words text[] := case when v_tel is not null then array[v_tel]
    else regexp_split_to_array(coalesce(nullif(private.normalize_search(left(p_search, 100)), ''), lower(btrim(left(p_search, 100))), ''), '\s+') end;
begin
  if not (select public.is_manager()) then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  return query
    with found as (
      select pr.id, pr.first_name, pr.last_name, pr.phone, u.email::text as email, pr.created_at, pr.marketing_email
      from public.profiles pr
      join auth.users u on u.id = pr.id
      where not exists (
        select 1 from unnest(v_words) as w(word)
        where w.word <> ''
          and strpos(coalesce(private.normalize_search(concat_ws(' ', pr.first_name, pr.last_name, u.email)), '')
                     || ' ' || lower(concat_ws(' ', pr.first_name, pr.last_name))
                     || ' ' || regexp_replace(coalesce(pr.phone, ''), '\D', '', 'g'), w.word) = 0)
    )
    select f.id, f.first_name, f.last_name, f.phone, f.email, f.created_at, f.marketing_email,
           (select count(*) from public.orders o where o.user_id = f.id and not o.is_test),
           (select coalesce(sum(o.total_millimes), 0)::bigint from public.orders o where o.user_id = f.id and o.status = 'delivered' and not o.is_test),
           (select max(o.created_at) from public.orders o where o.user_id = f.id and not o.is_test),
           (select count(*) from public.pets pt where pt.user_id = f.id),
           (select count(*) from found)
    from found f
    order by f.created_at desc
    limit greatest(1, least(coalesce(p_limit, 200), 2000));
end
$$;
comment on function public.admin_customers(text, integer) is 'Administration : clients (compte, commandes, animaux), avec recherche ; total_count = nombre total de réponses.';
revoke all on function public.admin_customers(text, integer) from public, anon;
grant execute on function public.admin_customers(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Campagnes : combien de personnes peuvent recevoir l'e-mail maintenant, combien doivent attendre
-- (au plus un e-mail d'offres par jour et par personne).
-- ---------------------------------------------------------------------------
create or replace function public.campaign_audience_detail(p_audience text default 'all')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  if not (select public.is_admin()) then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  select jsonb_build_object('reachable', count(*) filter (where not w.waits), 'waiting', count(*) filter (where w.waits)) into r
  from (select exists (select 1 from public.email_contacts c
                        where c.email = a.email and c.last_marketing_at > now() - interval '24 hours') as waits
        from private.campaign_audience(coalesce(p_audience, 'all')) a) w;
  return r;
end;
$$;
comment on function public.campaign_audience_detail(text) is
  'Administration : destinataires joignables maintenant (reachable) et personnes ayant déjà reçu un e-mail d''offres depuis moins de 24 h (waiting).';
revoke all on function public.campaign_audience_detail(text) from public, anon;
grant execute on function public.campaign_audience_detail(text) to authenticated;

create or replace function public.send_campaign(p_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c         public.email_campaigns;
  v_payload jsonb;
  r         record;
  n         integer := 0;
  v_seen    integer := 0;
begin
  if not public.is_admin() then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  select * into c from public.email_campaigns where id = p_id for update;
  if not found then
    perform private.fail('campaign_not_found', 'Campagne introuvable.');
  end if;
  if c.status <> 'draft' then
    perform private.fail('campaign_already_sent', 'Cette campagne a déjà été envoyée.');
  end if;
  if private.site_url() is null then
    perform private.fail('site_url_missing', 'Renseignez d''abord l''adresse du site (page E-mails) : sans elle, les liens de la campagne ne mèneraient nulle part.');
  end if;
  v_payload := private.campaign_payload(c);
  if c.include_promotions and cardinality(c.product_refs) = 0 and jsonb_array_length(v_payload -> 'products') = 0 then
    perform private.fail('no_promotion', 'Aucune promotion n''est en cours : ajoutez des produits à la campagne ou créez d''abord une promotion.');
  end if;

  for r in select * from private.campaign_audience(c.audience) loop
    v_seen := v_seen + 1;
    -- Au plus une campagne par jour et par personne.
    if private.queue_marketing('campaign', r.email, r.user_id, c.subject,
         v_payload || jsonb_build_object('first_name', r.first_name),
         'campaign:' || c.id || ':' || r.email, 24) then
      n := n + 1;
    end if;
  end loop;

  -- Personne à qui l'envoyer maintenant : la campagne reste en brouillon.
  if n = 0 then
    perform private.fail('campaign_nobody', case when v_seen = 0
      then 'Personne n''a encore donné son accord pour recevoir vos offres dans ce public. La campagne reste en brouillon.'
      else 'Les personnes de ce public ont déjà reçu un e-mail d''offres il y a moins de 24 heures. La campagne reste en brouillon : envoyez-la plus tard.' end);
  end if;

  update public.email_campaigns set status = 'sent', sent_at = now(), recipients = n where id = c.id;
  return n;
end;
$$;
