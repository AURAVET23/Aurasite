-- ============================================================================
-- Administration, prix « en direct » et avis clients
-- ----------------------------------------------------------------------------
-- 1. catalog_live()      : prix, promotion et disponibilité de toutes les variantes en un appel.
--                          Le site est statique : c'est ce qui rend visible, sans reconstruction,
--                          un prix ou une disponibilité modifiés dans l'administration.
-- 2. product_reviews()   : avis approuvés d'un produit, avec un nom d'auteur abrégé.
-- 3. admin_dashboard()   : indicateurs de l'équipe (distingue commandes passées, confirmées, livrées).
-- 4. admin_customers()   : clients avec nombre de commandes et montant livré.
-- ============================================================================

create or replace function public.catalog_live()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    jsonb_object_agg(v.sku, jsonb_build_array(v.price_millimes, v.compare_at_price_millimes, v.availability, p.ref)),
    '{}'::jsonb)
  from public.product_variants v
  join public.products p on p.id = v.product_id
  where v.is_active and p.status = 'published';
$$;
comment on function public.catalog_live() is
  'RPC publique : {sku: [prix, prix barré ou null, disponibilité, réf. produit]} pour toutes les variantes actives.';

create or replace function public.product_reviews(p_ref text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'count', count(r.id),
    'average', round(avg(r.rating)::numeric, 1),
    'items', coalesce(jsonb_agg(jsonb_build_object(
        'rating', r.rating, 'title', r.title, 'body', r.body, 'date', r.created_at,
        'author', coalesce(nullif(btrim(pr.first_name), ''), 'Client')
                  || case when nullif(btrim(pr.last_name), '') is not null
                          then ' ' || upper(left(btrim(pr.last_name), 1)) || '.' else '' end)
      order by r.created_at desc) filter (where r.id is not null), '[]'::jsonb))
  from public.products p
  left join public.reviews r on r.product_id = p.id and r.status = 'approved'
  left join public.profiles pr on pr.id = r.user_id
  where p.ref = p_ref and p.status = 'published';
$$;
comment on function public.product_reviews(text) is
  'RPC publique : avis approuvés d''un produit (auteur abrégé « Prénom N. »), nombre et moyenne.';

create or replace function public.admin_dashboard()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today timestamptz := date_trunc('day', now() at time zone 'Africa/Tunis') at time zone 'Africa/Tunis';
  v_30d   timestamptz := now() - interval '30 days';
  r jsonb;
begin
  if not (select public.is_staff()) then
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
              from (select (g.day)::date as day,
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
    'newsletter', (select count(*) from public.newsletter_subscribers where unsubscribed_at is null)
  ) into r;
  return r;
end
$$;
comment on function public.admin_dashboard() is 'RPC équipe : indicateurs du tableau de bord.';

create or replace function public.admin_customers()
returns table (
  id uuid, first_name text, last_name text, phone text, email text, created_at timestamptz,
  marketing_email boolean, orders_count bigint, delivered_total bigint, last_order_at timestamptz, pets_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  return query
    select pr.id, pr.first_name, pr.last_name, pr.phone, u.email::text, pr.created_at, pr.marketing_email,
           (select count(*) from public.orders o where o.user_id = pr.id and not o.is_test),
           (select coalesce(sum(o.total_millimes), 0)::bigint from public.orders o where o.user_id = pr.id and o.status = 'delivered' and not o.is_test),
           (select max(o.created_at) from public.orders o where o.user_id = pr.id),
           (select count(*) from public.pets pt where pt.user_id = pr.id)
    from public.profiles pr
    join auth.users u on u.id = pr.id
    order by pr.created_at desc
    limit 500;
end
$$;
comment on function public.admin_customers() is 'RPC équipe : clients inscrits (500 derniers) avec activité.';

revoke all on function public.catalog_live() from public;
revoke all on function public.product_reviews(text) from public;
revoke all on function public.admin_dashboard() from public, anon;
revoke all on function public.admin_customers() from public, anon;
grant execute on function public.catalog_live() to anon, authenticated, service_role;
grant execute on function public.product_reviews(text) to anon, authenticated, service_role;
grant execute on function public.admin_dashboard() to authenticated, service_role;
grant execute on function public.admin_customers() to authenticated, service_role;
