-- ============================================================================
-- AURA PET SHOP — administration : équipe, recherches des clients, journal
-- ----------------------------------------------------------------------------
-- Trois écrans de l'administration lisent des données déjà enregistrées mais
-- jusqu'ici invisibles (membres de l'équipe, journal des recherches, journal
-- des modifications). Aucune table nouvelle : seulement des fonctions de lecture
-- réservées à l'équipe, et la gestion des accès réservée aux administrateurs.
-- Migration ré-exécutable.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Équipe : qui a accès à l'administration
-- ---------------------------------------------------------------------------
create or replace function public.admin_staff_list()
returns table (
  user_id uuid, email text, first_name text, last_name text,
  role public.staff_role, is_active boolean, created_at timestamptz, is_me boolean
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
    select s.user_id, u.email::text, pr.first_name, pr.last_name, s.role, s.is_active, s.created_at,
           s.user_id = (select auth.uid())
    from public.staff s
    join public.profiles pr on pr.id = s.user_id
    join auth.users u on u.id = s.user_id
    order by (s.role = 'admin') desc, s.created_at, s.user_id;
end;
$$;

comment on function public.admin_staff_list() is 'RPC équipe : membres de l''équipe (nom, e-mail, rôle, accès actif).';

-- Ajoute un membre (par l'adresse e-mail de son compte) ou modifie son rôle / son accès.
create or replace function public.admin_staff_save(p_email text, p_role text, p_is_active boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email  text := lower(btrim(coalesce(p_email, '')));
  v_user   uuid;
  v_active boolean := coalesce(p_is_active, true);
begin
  if not (select public.is_admin()) then
    raise exception using errcode = '42501', message = 'Réservé aux administrateurs.';
  end if;
  if p_role is null or p_role not in ('admin', 'manager', 'support') then
    perform private.fail('invalid_role', 'Rôle inconnu.');
  end if;

  select pr.id into v_user
    from auth.users u join public.profiles pr on pr.id = u.id
   where lower(u.email) = v_email;
  if v_user is null then
    perform private.fail('user_not_found',
      'Aucun compte n''utilise cette adresse. La personne doit d''abord créer son compte sur le site, puis vous l''ajoutez ici.');
  end if;

  -- Il doit toujours rester un administrateur actif, sinon plus personne ne peut gérer les accès.
  if exists (select 1 from public.staff s where s.user_id = v_user and s.role = 'admin' and s.is_active)
     and not (p_role = 'admin' and v_active)
     and not exists (select 1 from public.staff s where s.user_id <> v_user and s.role = 'admin' and s.is_active) then
    perform private.fail('last_admin', 'Il doit rester au moins un administrateur actif. Nommez-en un autre d''abord.');
  end if;

  insert into public.staff (user_id, role, is_active)
  values (v_user, p_role::public.staff_role, v_active)
  on conflict (user_id) do update set role = excluded.role, is_active = excluded.is_active, updated_at = now();
end;
$$;

comment on function public.admin_staff_save(text, text, boolean) is
  'RPC administrateur : ajoute un membre de l''équipe par son e-mail, ou change son rôle / son accès.';

create or replace function public.admin_staff_remove(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception using errcode = '42501', message = 'Réservé aux administrateurs.';
  end if;
  if exists (select 1 from public.staff s where s.user_id = p_user_id and s.role = 'admin' and s.is_active)
     and not exists (select 1 from public.staff s where s.user_id <> p_user_id and s.role = 'admin' and s.is_active) then
    perform private.fail('last_admin', 'Il doit rester au moins un administrateur actif. Nommez-en un autre d''abord.');
  end if;
  delete from public.staff s where s.user_id = p_user_id;
end;
$$;

comment on function public.admin_staff_remove(uuid) is
  'RPC administrateur : retire un membre de l''équipe (son compte client reste intact).';

-- ---------------------------------------------------------------------------
-- 2. Recherches des clients : ce qu'ils cherchent, et ce qu'ils ne trouvent pas
-- ---------------------------------------------------------------------------
create or replace function public.admin_search_insights(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days   integer := greatest(1, least(coalesce(p_days, 30), 365));
  v_result jsonb;
begin
  if not (select public.is_staff()) then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  with s as (
    select lower(btrim(regexp_replace(l.query, '\s+', ' ', 'g'))) as q, l.results_count, l.created_at
      from public.search_log l
     where l.created_at > now() - make_interval(days => v_days)
  ), g as (
    select s.q, count(*)::int as n, max(s.created_at) as last_at,
           (array_agg(s.results_count order by s.created_at desc))[1] as results
      from s where s.q <> '' group by s.q
  )
  select jsonb_build_object(
    'days', v_days,
    'total', (select count(*) from s),
    'distinct', (select count(*) from g),
    'top', coalesce((select jsonb_agg(jsonb_build_object('query', t.q, 'count', t.n, 'results', t.results, 'last_at', t.last_at))
                       from (select * from g order by g.n desc, g.last_at desc limit 40) t), '[]'::jsonb),
    'empty', coalesce((select jsonb_agg(jsonb_build_object('query', t.q, 'count', t.n, 'last_at', t.last_at))
                         from (select * from g where g.results = 0 order by g.n desc, g.last_at desc limit 40) t), '[]'::jsonb))
    into v_result;
  return v_result;
end;
$$;

comment on function public.admin_search_insights(integer) is
  'RPC équipe : recherches les plus fréquentes et recherches sans résultat sur la période (aucune donnée personnelle).';

-- ---------------------------------------------------------------------------
-- 3. Journal des modifications : qui a changé quoi (prix, commandes, codes promo, réglages, équipe)
-- ---------------------------------------------------------------------------
create or replace function public.admin_audit_log(p_limit integer default 100, p_entity text default null)
returns table (
  id uuid, created_at timestamptz, actor_name text, actor_is_staff boolean,
  action text, entity text, entity_id text, label text, diff jsonb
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
    select a.id, a.created_at,
           case when a.actor is null then null
                else coalesce(nullif(btrim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, '')), ''), u.email::text) end,
           exists (select 1 from public.staff s where s.user_id = a.actor),
           a.action, a.entity, a.entity_id,
           case a.entity
             when 'product_variants' then coalesce((select v.sku from public.product_variants v where v.id::text = a.entity_id), a.diff ->> 'sku')
             when 'products' then coalesce((select p.name from public.products p where p.id::text = a.entity_id), a.diff ->> 'name')
             when 'orders' then coalesce((select o.number from public.orders o where o.id::text = a.entity_id), a.diff ->> 'number')
             when 'promo_codes' then coalesce((select c.code from public.promo_codes c where c.id::text = a.entity_id), a.diff ->> 'code')
             when 'shipping_rates' then coalesce((select r.name from public.shipping_rates r where r.id::text = a.entity_id), a.diff ->> 'name')
             when 'staff' then (select su.email::text from auth.users su where su.id::text = a.entity_id)
             when 'variant_suppliers' then (select v.sku from public.variant_suppliers vs join public.product_variants v on v.id = vs.variant_id where vs.id::text = a.entity_id)
             when 'order_item_costs' then (select oi.sku from public.order_items oi where oi.id::text = a.entity_id)
             else a.entity_id
           end,
           a.diff
    from public.audit_log a
    left join public.profiles pr on pr.id = a.actor
    left join auth.users u on u.id = a.actor
    where p_entity is null or a.entity = p_entity
    order by a.created_at desc, a.id
    limit greatest(1, least(coalesce(p_limit, 100), 300));
end;
$$;

comment on function public.admin_audit_log(integer, text) is
  'RPC équipe : dernières modifications sensibles (auteur, élément concerné, avant → après).';

-- ---------------------------------------------------------------------------
-- 4. Droits d'exécution
-- ---------------------------------------------------------------------------
revoke all on function public.admin_staff_list() from public, anon;
revoke all on function public.admin_staff_save(text, text, boolean) from public, anon;
revoke all on function public.admin_staff_remove(uuid) from public, anon;
revoke all on function public.admin_search_insights(integer) from public, anon;
revoke all on function public.admin_audit_log(integer, text) from public, anon;
grant execute on function public.admin_staff_list() to authenticated, service_role;
grant execute on function public.admin_staff_save(text, text, boolean) to authenticated, service_role;
grant execute on function public.admin_staff_remove(uuid) to authenticated, service_role;
grant execute on function public.admin_search_insights(integer) to authenticated, service_role;
grant execute on function public.admin_audit_log(integer, text) to authenticated, service_role;
