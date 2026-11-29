-- ============================================================================
-- AURA PET SHOP — Scénarios d'e-mails clients
-- ----------------------------------------------------------------------------
-- Deux familles d'e-mails, jamais mélangées :
--   « transactional » : suite directe d'une action du client (commande, inscription,
--                       confirmation d'infolettre, demande d'avis après livraison)
--   « marketing »     : conseils et offres. Envoyés uniquement aux personnes qui ont
--                       donné leur accord, avec un lien de désabonnement en un clic,
--                       un plafond de fréquence et des horaires de journée.
--
-- Scénarios automatiques (tous éteints par défaut ; ils s'allument dans l'administration) :
--   welcome            bienvenue après l'accord (compte ou infolettre confirmée)
--   cart_reminder      panier laissé de côté depuis quelques heures
--   reorder_reminder   « il est peut-être temps de recommander » après une livraison
--   review_request     demande d'avis quelques jours après la livraison
--   price_drop         baisse de prix sur un produit mis en favori
--   winback            nouvelles de la boutique après une longue absence
--   pet_birthday       anniversaire de l'animal
-- Campagnes : promotions ou sélection de produits, envoyées à la main par l'équipe.
--
-- Rien n'est inventé : un e-mail de promotion ne part que s'il existe une promotion réelle
-- en base ou un code promo actif désigné dans les réglages.
-- Migration ré-exécutable.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. File d'attente : famille de l'e-mail, client concerné, nouveaux modèles
-- ---------------------------------------------------------------------------
alter table public.email_outbox add column if not exists category text not null default 'transactional';
alter table public.email_outbox add column if not exists user_id uuid references public.profiles (id) on delete set null;

alter table public.email_outbox drop constraint if exists email_outbox_category_check;
alter table public.email_outbox add constraint email_outbox_category_check check (category in ('transactional', 'marketing'));

alter table public.email_outbox drop constraint if exists email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check check (kind in (
  'order_received', 'order_confirmed', 'order_awaiting_supplier', 'order_ready',
  'order_shipped', 'order_delivered', 'order_cancelled',
  'staff_new_order', 'back_in_stock', 'test',
  'auth_signup', 'auth_recovery', 'auth_email_change', 'auth_other',
  'newsletter_confirm', 'review_request',
  'welcome', 'cart_reminder', 'reorder_reminder', 'price_drop', 'winback', 'pet_birthday', 'campaign'));

create index if not exists email_outbox_user_id_idx on public.email_outbox (user_id);

-- ---------------------------------------------------------------------------
-- 2. Contacts : jeton de désabonnement et date du dernier e-mail d'offres
-- ---------------------------------------------------------------------------
create table if not exists public.email_contacts (
  email             text primary key check (email = lower(email) and char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  token             uuid not null unique default gen_random_uuid(),
  unsubscribed_at   timestamptz,
  last_marketing_at timestamptz,
  created_at        timestamptz not null default now()
);
comment on table public.email_contacts is
  'PRIVÉ (staff) : une ligne par adresse ayant reçu un e-mail d''offres. Porte le jeton de désabonnement et le plafond de fréquence.';

alter table public.email_contacts enable row level security;
drop policy if exists email_contacts_staff_select on public.email_contacts;
create policy email_contacts_staff_select on public.email_contacts
  for select to authenticated using ((select public.is_staff()));
revoke all on public.email_contacts from public, anon, authenticated;
grant select on public.email_contacts to authenticated;
grant all on public.email_contacts to service_role;

-- Infolettre : inscription confirmée par un clic dans un e-mail (double accord).
alter table public.newsletter_subscribers add column if not exists confirmed_at timestamptz;
alter table public.newsletter_subscribers add column if not exists token uuid not null default gen_random_uuid();
create unique index if not exists newsletter_subscribers_token_key on public.newsletter_subscribers (token);

-- ---------------------------------------------------------------------------
-- 3. Campagnes préparées par l'équipe
-- ---------------------------------------------------------------------------
create table if not exists public.email_campaigns (
  id                 uuid primary key default gen_random_uuid(),
  subject            text not null check (char_length(btrim(subject)) between 5 and 120),
  preheader          text check (char_length(preheader) <= 160),
  intro              text not null check (char_length(btrim(intro)) between 10 and 2000),
  include_promotions boolean not null default false,          -- ajoute les promotions en cours au moment de l'envoi
  product_refs       text[] not null default '{}' check (cardinality(product_refs) <= 8),
  audience           text not null default 'all' check (audience in ('all', 'chat', 'chien')),
  cta_label          text check (char_length(cta_label) <= 40),
  cta_path           text check (cta_path is null or cta_path ~ '^/[^\s]*$'),
  status             text not null default 'draft' check (status in ('draft', 'sent')),
  recipients         integer,
  sent_at            timestamptz,
  created_by         uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
comment on table public.email_campaigns is 'PRIVÉ (staff) : campagnes d''e-mails (promotions, sélection de produits).';

alter table public.email_campaigns enable row level security;
drop policy if exists email_campaigns_staff_all on public.email_campaigns;
create policy email_campaigns_staff_all on public.email_campaigns
  for all to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()) and status = 'draft');   -- « envoyée » ne se pose que par send_campaign
revoke all on public.email_campaigns from public, anon, authenticated;
grant select, delete on public.email_campaigns to authenticated;
grant insert (subject, preheader, intro, include_promotions, product_refs, audience, cta_label, cta_path) on public.email_campaigns to authenticated;
grant update (subject, preheader, intro, include_promotions, product_refs, audience, cta_label, cta_path) on public.email_campaigns to authenticated;
grant all on public.email_campaigns to service_role;

create or replace trigger email_campaigns_set_updated_at
  before update on public.email_campaigns
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Réglages (éteints par défaut)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, is_public, description) values
  ('emails.scenario.welcome', 'false'::jsonb, false, 'E-mail de bienvenue après l''accord pour recevoir conseils et offres.'),
  ('emails.scenario.cart_reminder', 'false'::jsonb, false, 'Rappel d''un panier laissé de côté (clients connectés ayant donné leur accord).'),
  ('emails.scenario.reorder_reminder', 'false'::jsonb, false, 'Rappel de réassort après une livraison d''aliments ou de friandises.'),
  ('emails.scenario.review_request', 'false'::jsonb, false, 'Demande d''avis quelques jours après la livraison.'),
  ('emails.scenario.price_drop', 'false'::jsonb, false, 'Baisse de prix sur un produit mis en favori.'),
  ('emails.scenario.winback', 'false'::jsonb, false, 'Nouvelles de la boutique après une longue absence.'),
  ('emails.scenario.pet_birthday', 'false'::jsonb, false, 'Anniversaire de l''animal enregistré dans le compte.'),
  ('emails.cart_reminder_hours', '4'::jsonb, false, 'Délai avant le rappel de panier, en heures.'),
  ('emails.reorder_days', '25'::jsonb, false, 'Délai après livraison avant le rappel de réassort, en jours.'),
  ('emails.review_request_days', '5'::jsonb, false, 'Délai après livraison avant la demande d''avis, en jours.'),
  ('emails.winback_days', '90'::jsonb, false, 'Nombre de jours sans commande avant l''e-mail de retour.'),
  ('emails.marketing_min_gap_hours', '72'::jsonb, false, 'Délai minimal entre deux e-mails d''offres automatiques à la même personne, en heures.'),
  ('emails.welcome_promo_code', 'null'::jsonb, false, 'Code promo (existant et actif) offert dans l''e-mail de bienvenue. null = aucun.'),
  ('emails.birthday_promo_code', 'null'::jsonb, false, 'Code promo (existant et actif) offert pour l''anniversaire de l''animal. null = aucun.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Outils internes
-- ---------------------------------------------------------------------------
create or replace function private.scenario_on(p_name text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.setting('emails.scenario.' || p_name) = 'true'::jsonb, false);
$$;

create or replace function private.setting_int(p_key text, p_default integer)
returns integer
language sql
stable
set search_path = ''
as $$
  select case when jsonb_typeof(private.setting(p_key)) = 'number'
              then greatest((private.setting(p_key) #>> '{}')::numeric::integer, 0)
              else p_default end;
$$;

create or replace function private.site_url()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(rtrim(private.setting('site.url') #>> '{}', '/'), '');
$$;

create or replace function private.mask_email(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(p_email, '^(.).*(@.*)$', '\1•••\2');
$$;

-- Ligne de contact (créée au besoin) : porte le jeton de désabonnement.
create or replace function private.email_contact(p_email text)
returns public.email_contacts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v text := lower(btrim(coalesce(p_email, '')));
  r public.email_contacts;
begin
  if v = '' or char_length(v) > 254 or v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return null;
  end if;
  insert into public.email_contacts (email) values (v) on conflict (email) do nothing;
  select * into r from public.email_contacts c where c.email = v;
  return r;
end;
$$;

-- Accord pour les e-mails d'offres : compte (adresse vérifiée, case cochée) ou infolettre confirmée,
-- et aucun désabonnement.
create or replace function private.has_marketing_consent(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
           select 1 from public.email_contacts c
           where c.email = lower(btrim(p_email)) and c.unsubscribed_at is not null)
     and (exists (
           select 1 from auth.users u join public.profiles p on p.id = u.id
           where lower(u.email) = lower(btrim(p_email)) and p.marketing_email and u.email_confirmed_at is not null)
       or exists (
           select 1 from public.newsletter_subscribers n
           where lower(n.email) = lower(btrim(p_email)) and n.confirmed_at is not null and n.unsubscribed_at is null));
$$;

-- Dépôt d'un e-mail d'offres. Renvoie true s'il a été déposé.
-- p_gap_hours : délai minimal depuis le dernier e-mail d'offres (null = réglage général, 0 = pas de délai).
-- p_force : e-mail d'essai destiné à l'équipe (pas de contrôle d'accord).
create or replace function private.queue_marketing(
  p_kind text, p_email text, p_user uuid, p_subject text, p_payload jsonb, p_dedupe text,
  p_gap_hours integer default null, p_force boolean default false)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c     public.email_contacts;
  v_gap integer := coalesce(p_gap_hours, private.setting_int('emails.marketing_min_gap_hours', 72));
begin
  if not p_force and not private.has_marketing_consent(p_email) then
    return false;
  end if;
  c := private.email_contact(p_email);
  if c.email is null then
    return false;
  end if;
  if not p_force and v_gap > 0 and c.last_marketing_at is not null
     and c.last_marketing_at > now() - make_interval(hours => v_gap) then
    return false;
  end if;

  insert into public.email_outbox (kind, category, to_email, user_id, subject, payload, dedupe_key)
  values (p_kind, 'marketing', c.email, p_user, p_subject,
          coalesce(p_payload, '{}'::jsonb)
            || jsonb_build_object('site_url', private.site_url(), 'unsubscribe_token', c.token),
          p_dedupe)
  on conflict (dedupe_key) do nothing;
  if not found then
    return false;
  end if;
  if not p_force then
    update public.email_contacts set last_marketing_at = now() where email = c.email;
  end if;
  return true;
end;
$$;

-- Lignes d'un panier ou d'une commande, relues dans le catalogue au moment de l'envoi :
-- seuls les articles encore commandables sont repris, au prix du jour.
create or replace function private.email_lines(p_items jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'sku', v.sku, 'name', p.name, 'label', v.label, 'qty', q.qty,
           'unit', v.price_millimes, 'total', v.price_millimes * q.qty,
           'path', '/p/' || p.slug || '/',
           'image', case when img.file_name is null then null
                         else '/media/p/s/' || regexp_replace(img.file_name, '\.[^.]+$', '') || '.webp' end)
         order by q.ord), '[]'::jsonb)
  from (
    select e.item ->> 'sku' as sku, e.ord,
           case when coalesce(e.item ->> 'qty', e.item ->> 'quantity', '') ~ '^[0-9]{1,2}$'
                then greatest((coalesce(e.item ->> 'qty', e.item ->> 'quantity'))::integer, 1) else 1 end as qty
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end)
         with ordinality as e(item, ord)
    where jsonb_typeof(e.item) = 'object'
    limit 20
  ) q
  join public.product_variants v on v.sku = q.sku and v.is_active and private.is_orderable(v.availability)
  join public.products p on p.id = v.product_id and p.status = 'published'
  left join lateral (
    select pi.file_name from public.product_images pi
    where pi.product_id = p.id and (pi.variant_id = v.id or pi.variant_id is null)
    order by (pi.variant_id = v.id) desc nulls last, pi.is_main desc, pi.position
    limit 1) img on true;
$$;

-- Lien qui reconstitue un panier sur le site : /panier/?reprendre=SKU:2,SKU:1
create or replace function private.restore_path(p_lines jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select '/panier/?reprendre=' || string_agg((l ->> 'sku') || ':' || (l ->> 'qty'), ',' order by ord)
  from jsonb_array_elements(p_lines) with ordinality as t(l, ord);
$$;

-- Fiches produit pour un e-mail : prix « à partir de » du jour, prix barré s'il y a une promotion réelle.
create or replace function private.email_products(p_refs text[], p_promotions boolean, p_limit integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.card order by x.rank, x.name), '[]'::jsonb)
  from (
    select p.name,
           coalesce(array_position(p_refs, p.ref), 1000) as rank,
           jsonb_build_object(
             'name', p.name, 'brand', b.name, 'path', '/p/' || p.slug || '/',
             'price', s.price_min,
             'compare_at', s.compare_at,
             'from', s.n > 1,
             'image', case when img.file_name is null then null
                           else '/media/p/s/' || regexp_replace(img.file_name, '\.[^.]+$', '') || '.webp' end) as card
    from public.products p
    join public.brands b on b.id = p.brand_id
    join lateral (
      select min(v.price_millimes) as price_min, count(*) as n,
             max(v.compare_at_price_millimes) filter (
               where v.compare_at_price_millimes > v.price_millimes
                 and v.price_millimes = (select min(v2.price_millimes) from public.product_variants v2
                                         where v2.product_id = p.id and v2.is_active and private.is_orderable(v2.availability))
             ) as compare_at,
             bool_or(v.compare_at_price_millimes > v.price_millimes) as promo
      from public.product_variants v
      where v.product_id = p.id and v.is_active and private.is_orderable(v.availability)
    ) s on s.n > 0
    left join lateral (
      select pi.file_name from public.product_images pi
      where pi.product_id = p.id order by pi.is_main desc, pi.position limit 1) img on true
    where p.status = 'published'
      and (p.ref = any (coalesce(p_refs, '{}')) or (p_promotions and s.promo))
    order by coalesce(array_position(p_refs, p.ref), 1000), p.merch_rank desc, p.name
    limit greatest(1, least(coalesce(p_limit, 6), 12))
  ) x;
$$;

-- Code promo désigné dans un réglage : repris seulement s'il existe et qu'il est utilisable aujourd'hui.
create or replace function private.email_promo(p_setting text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'code', pc.code,
           'label', case pc.kind
                      when 'percent' then pc.value || ' % de réduction'
                      when 'fixed' then private.format_tnd(pc.value) || ' de réduction'
                      else 'Livraison offerte' end,
           'min_order', nullif(pc.min_order_millimes, 0),
           'ends_at', pc.ends_at)
  from public.promo_codes pc
  where lower(pc.code) = lower(private.setting(p_setting) #>> '{}')
    and pc.is_active
    and (pc.starts_at is null or pc.starts_at <= now())
    and (pc.ends_at is null or pc.ends_at > now())
    and (pc.usage_limit is null or pc.used_count < pc.usage_limit)
  limit 1;
$$;

-- Aliments, friandises et litières : ce qui se rachète régulièrement.
create or replace function private.is_consumable(p_product_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.products p join public.categories c on c.id = p.category_id
    where p.id = p_product_id
      and (c.path ~ '(alimentation|friandises)'
           or (c.path ~ 'litiere' and p.name ~* 'liti[èe]re' and p.name !~* '(pelle|bac|maison|d[ée]sodorisant|tapis|sacs?) ')));
$$;

-- ---------------------------------------------------------------------------
-- 6. Baisses de prix : notées au fil de l'eau, envoyées par le passage horaire
-- ---------------------------------------------------------------------------
create table if not exists private.price_drop_events (
  id         bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  old_price  integer not null,
  new_price  integer not null,
  created_at timestamptz not null default now()
);

create or replace function private.note_price_drop()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Baisse d'au moins 5 % sur une variante commandable.
  if new.is_active and private.is_orderable(new.availability)
     and new.price_millimes <= old.price_millimes * 0.95 then
    insert into private.price_drop_events (variant_id, old_price, new_price)
    values (new.id, old.price_millimes, new.price_millimes);
  end if;
  return null;
end;
$$;

create or replace trigger product_variants_price_drop
  after update of price_millimes on public.product_variants
  for each row
  when (new.price_millimes < old.price_millimes)
  execute function private.note_price_drop();

-- ---------------------------------------------------------------------------
-- 7. Passage horaire : dépose les e-mails des scénarios allumés
-- ---------------------------------------------------------------------------
create or replace function private.run_email_automations(p_force_hours boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour   integer := extract(hour from now() at time zone 'Africa/Tunis');
  v_counts jsonb := '{}'::jsonb;
  n        integer;
  r        record;
  v_lines  jsonb;
  v_days   integer;
begin
  -- Jamais d'e-mail d'offres la nuit : le passage ne travaille qu'entre 9 h et 20 h (heure de Tunis).
  if not p_force_hours and (v_hour < 9 or v_hour >= 20) then
    return jsonb_build_object('skipped', 'hors horaires');
  end if;

  -- Bienvenue
  if private.scenario_on('welcome') then
    n := 0;
    for r in
      select p.id as user_id, lower(u.email) as email, p.first_name
      from public.profiles p join auth.users u on u.id = p.id
      where p.marketing_email and u.email_confirmed_at is not null
        and p.marketing_consent_at > now() - interval '3 days'
      union all
      select null, lower(s.email), null
      from public.newsletter_subscribers s
      where s.confirmed_at > now() - interval '3 days' and s.unsubscribed_at is null
    loop
      if private.queue_marketing('welcome', r.email, r.user_id, 'Bienvenue chez AURA PET SHOP',
           jsonb_build_object('first_name', r.first_name, 'promo', private.email_promo('emails.welcome_promo_code')),
           'welcome:' || r.email, 0) then
        n := n + 1;
      end if;
    end loop;
    v_counts := v_counts || jsonb_build_object('welcome', n);
  end if;

  -- Panier laissé de côté
  if private.scenario_on('cart_reminder') then
    n := 0;
    for r in
      select c.id, c.user_id, c.items, c.updated_at, lower(u.email) as email, p.first_name
      from public.carts c
      join public.profiles p on p.id = c.user_id
      join auth.users u on u.id = c.user_id
      where jsonb_array_length(c.items) > 0
        and c.updated_at <= now() - make_interval(hours => private.setting_int('emails.cart_reminder_hours', 4))
        and c.updated_at > now() - interval '7 days'
        and (c.reminded_at is null or c.reminded_at < c.updated_at)
        and not exists (select 1 from public.orders o where o.user_id = c.user_id and o.created_at >= c.updated_at)
    loop
      v_lines := private.email_lines(r.items);
      continue when jsonb_array_length(v_lines) = 0;
      if private.queue_marketing('cart_reminder', r.email, r.user_id, 'Votre panier vous attend',
           jsonb_build_object('first_name', r.first_name, 'lines', v_lines, 'restore_path', private.restore_path(v_lines)),
           'cart:' || r.id || ':' || extract(epoch from r.updated_at)::bigint) then
        n := n + 1;
      end if;
      -- Un seul rappel par état du panier, que l'e-mail soit parti ou non (accord absent, plafond atteint).
      update public.carts set reminded_at = now() where id = r.id;
    end loop;
    v_counts := v_counts || jsonb_build_object('cart_reminder', n);
  end if;

  -- Réassort
  if private.scenario_on('reorder_reminder') then
    n := 0;
    v_days := private.setting_int('emails.reorder_days', 25);
    for r in
      select o.id, o.user_id, o.number, o.customer_first_name, lower(u.email) as email
      from public.orders o join auth.users u on u.id = o.user_id
      where o.status = 'delivered' and not o.is_test
        and o.delivered_at <= now() - make_interval(days => v_days)
        and o.delivered_at > now() - make_interval(days => v_days + 10)
        and not exists (
          select 1 from public.orders o2
          where o2.user_id = o.user_id and o2.created_at > o.created_at and o2.status not in ('cancelled', 'refused'))
    loop
      select private.email_lines(coalesce(jsonb_agg(jsonb_build_object('sku', i.sku, 'qty', i.quantity) order by i.position), '[]'::jsonb))
        into v_lines
      from public.order_items i
      join public.product_variants v on v.id = i.variant_id
      where i.order_id = r.id and private.is_consumable(v.product_id);
      continue when jsonb_array_length(v_lines) = 0;
      if private.queue_marketing('reorder_reminder', r.email, r.user_id, 'Bientôt la fin du sac ?',
           jsonb_build_object('first_name', r.customer_first_name, 'number', r.number, 'lines', v_lines,
                              'restore_path', private.restore_path(v_lines)),
           'reorder:' || r.id) then
        n := n + 1;
      end if;
    end loop;
    v_counts := v_counts || jsonb_build_object('reorder_reminder', n);
  end if;

  -- Demande d'avis (suite d'une commande : pas un e-mail d'offres, une seule fois par commande)
  if private.scenario_on('review_request') then
    n := 0;
    v_days := private.setting_int('emails.review_request_days', 5);
    for r in
      select o.id, o.user_id, o.number, o.customer_first_name, lower(u.email) as email
      from public.orders o join auth.users u on u.id = o.user_id
      where o.status = 'delivered' and not o.is_test
        and o.delivered_at <= now() - make_interval(days => v_days)
        and o.delivered_at > now() - make_interval(days => v_days + 14)
        and exists (
          select 1 from public.order_items i
          where i.order_id = o.id and not exists (select 1 from public.reviews rv where rv.order_item_id = i.id))
        and not exists (select 1 from public.email_outbox e where e.dedupe_key = o.id::text || ':review_request')
    loop
      perform private.queue_email('review_request', r.email,
        format('Votre avis sur la commande %s', r.number),
        jsonb_build_object('first_name', r.customer_first_name, 'number', r.number, 'site_url', private.site_url(),
          'products', (select coalesce(jsonb_agg(i.name order by i.position), '[]'::jsonb) from public.order_items i where i.order_id = r.id)),
        r.id, r.id::text || ':review_request');
      update public.email_outbox set user_id = r.user_id where dedupe_key = r.id::text || ':review_request';
      n := n + 1;
    end loop;
    v_counts := v_counts || jsonb_build_object('review_request', n);
  end if;

  -- Baisse de prix sur un favori
  if private.scenario_on('price_drop') then
    n := 0;
    for r in
      select distinct on (f.user_id, pr.id)
             f.user_id, lower(u.email) as email, p.first_name, pr.name, pr.slug, v.id as variant_id, v.label,
             e.old_price, v.price_millimes as new_price
      from private.price_drop_events e
      join public.product_variants v on v.id = e.variant_id and v.is_active and private.is_orderable(v.availability)
      join public.products pr on pr.id = v.product_id and pr.status = 'published'
      join public.favorites f on f.product_id = pr.id
      join public.profiles p on p.id = f.user_id
      join auth.users u on u.id = f.user_id
      where e.created_at > now() - interval '2 days' and v.price_millimes < e.old_price
      order by f.user_id, pr.id, (e.old_price - v.price_millimes) desc
    loop
      if private.queue_marketing('price_drop', r.email, r.user_id, format('Prix en baisse : %s', r.name),
           jsonb_build_object('first_name', r.first_name, 'product_name', r.name, 'variant_label', r.label,
                              'old_price', r.old_price, 'price', r.new_price, 'product_path', '/p/' || r.slug || '/'),
           'price:' || r.variant_id || ':' || r.user_id || ':' || r.new_price) then
        n := n + 1;
      end if;
    end loop;
    delete from private.price_drop_events;
    v_counts := v_counts || jsonb_build_object('price_drop', n);
  else
    delete from private.price_drop_events where created_at < now() - interval '2 days';
  end if;

  -- Retour après une longue absence
  if private.scenario_on('winback') then
    n := 0;
    v_days := private.setting_int('emails.winback_days', 90);
    for r in
      select p.id as user_id, lower(u.email) as email, p.first_name, max(o.created_at) as last_order
      from public.profiles p
      join auth.users u on u.id = p.id
      join public.orders o on o.user_id = p.id and not o.is_test and o.status not in ('cancelled', 'refused')
      where p.marketing_email
      group by p.id, u.email, p.first_name
      having max(o.created_at) <= now() - make_interval(days => v_days)
         and max(o.created_at) > now() - make_interval(days => v_days + 14)
    loop
      if private.queue_marketing('winback', r.email, r.user_id, 'Des nouvelles d''AURA PET SHOP',
           jsonb_build_object('first_name', r.first_name,
             'pets', (select coalesce(jsonb_agg(pt.name order by pt.created_at), '[]'::jsonb) from public.pets pt where pt.user_id = r.user_id),
             'products', private.email_products('{}', true, 4)),
           'winback:' || r.user_id || ':' || to_char(r.last_order, 'YYYYMMDD')) then
        n := n + 1;
      end if;
    end loop;
    v_counts := v_counts || jsonb_build_object('winback', n);
  end if;

  -- Anniversaire de l'animal
  if private.scenario_on('pet_birthday') then
    n := 0;
    for r in
      select pt.id, pt.name, pt.species, pt.birth_date, p.id as user_id, p.first_name, lower(u.email) as email
      from public.pets pt
      join public.profiles p on p.id = pt.user_id
      join auth.users u on u.id = pt.user_id
      where pt.birth_date is not null
        and to_char(pt.birth_date, 'MM-DD') = to_char(now() at time zone 'Africa/Tunis', 'MM-DD')
        and pt.birth_date <= (now() at time zone 'Africa/Tunis')::date - 300
    loop
      if private.queue_marketing('pet_birthday', r.email, r.user_id, format('Joyeux anniversaire %s !', r.name),
           jsonb_build_object('first_name', r.first_name, 'pet_name', r.name, 'species', r.species,
             'age', extract(year from age((now() at time zone 'Africa/Tunis')::date, r.birth_date))::integer,
             'promo', private.email_promo('emails.birthday_promo_code')),
           'birthday:' || r.id || ':' || to_char(now() at time zone 'Africa/Tunis', 'YYYY'), 0) then
        n := n + 1;
      end if;
    end loop;
    v_counts := v_counts || jsonb_build_object('pet_birthday', n);
  end if;

  return v_counts;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Infolettre : inscription confirmée par e-mail
-- ---------------------------------------------------------------------------
create or replace function public.subscribe_newsletter(p_email text, p_source text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_sub   public.newsletter_subscribers;
  v_own   boolean;
begin
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform private.fail('invalid_email', 'Adresse e-mail invalide.');
  end if;

  insert into public.newsletter_subscribers (email, source, consent_at)
  values (v_email, nullif(left(btrim(coalesce(p_source, '')), 60), ''), now())
  on conflict ((lower(email))) do update
     set unsubscribed_at = null,
         consent_at = now();
  select * into v_sub from public.newsletter_subscribers s where lower(s.email) = v_email;

  -- Se réinscrire annule un désabonnement passé.
  update public.email_contacts set unsubscribed_at = null where email = v_email and unsubscribed_at is not null;

  if v_sub.confirmed_at is null then
    -- Le client connecté qui inscrit sa propre adresse, déjà vérifiée, n'a pas à la confirmer une seconde fois.
    select exists (
      select 1 from auth.users u
      where u.id = (select auth.uid()) and lower(u.email) = v_email and u.email_confirmed_at is not null)
      into v_own;
    if v_own then
      update public.newsletter_subscribers set confirmed_at = now() where id = v_sub.id;
    elsif private.site_url() is not null then
      perform private.queue_email(
        'newsletter_confirm', v_email, 'Confirmez votre inscription à nos conseils',
        jsonb_build_object('site_url', private.site_url(), 'confirm_path', '/infolettre/?confirmer=' || v_sub.token),
        null, 'newsletter:' || v_sub.id || ':' || to_char(now(), 'YYYYMMDD'));
    end if;
  end if;

  return true;
end;
$$;

create or replace function public.confirm_newsletter(p_token uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  update public.newsletter_subscribers s
     set confirmed_at = coalesce(s.confirmed_at, now()), unsubscribed_at = null
   where s.token = p_token
  returning lower(s.email) into v_email;
  if v_email is null then
    perform private.fail('invalid_token', 'Ce lien de confirmation n''est plus valable. Inscrivez-vous de nouveau depuis le site.');
  end if;
  update public.email_contacts set unsubscribed_at = null where email = v_email;
  return private.mask_email(v_email);
end;
$$;
comment on function public.confirm_newsletter(uuid) is 'RPC : confirme une inscription à l''infolettre depuis le lien reçu par e-mail.';

-- ---------------------------------------------------------------------------
-- 9. Désabonnement en un clic (lien présent dans chaque e-mail d'offres)
-- ---------------------------------------------------------------------------
create or replace function public.unsubscribe_email(p_token uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  update public.email_contacts c
     set unsubscribed_at = coalesce(c.unsubscribed_at, now())
   where c.token = p_token
  returning c.email into v_email;
  if v_email is null then
    perform private.fail('invalid_token', 'Ce lien de désabonnement n''est plus valable.');
  end if;
  update public.profiles p set marketing_email = false
    from auth.users u where u.id = p.id and lower(u.email) = v_email and p.marketing_email;
  update public.newsletter_subscribers set unsubscribed_at = now()
   where lower(email) = v_email and unsubscribed_at is null;
  update public.email_outbox set status = 'skipped', last_error = 'Désabonné avant l''envoi.'
   where to_email = v_email and category = 'marketing' and status in ('pending', 'failed');
  return private.mask_email(v_email);
end;
$$;
comment on function public.unsubscribe_email(uuid) is 'RPC : désabonne une adresse des e-mails d''offres (compte et infolettre).';

create or replace function public.resubscribe_email(p_token uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  update public.email_contacts c set unsubscribed_at = null where c.token = p_token returning c.email into v_email;
  if v_email is null then
    perform private.fail('invalid_token', 'Ce lien n''est plus valable.');
  end if;
  update public.profiles p set marketing_email = true
    from auth.users u where u.id = p.id and lower(u.email) = v_email and u.email_confirmed_at is not null;
  update public.newsletter_subscribers set unsubscribed_at = null where lower(email) = v_email;
  return private.mask_email(v_email);
end;
$$;
comment on function public.resubscribe_email(uuid) is 'RPC : annule un désabonnement (bouton « Me réabonner »).';

-- ---------------------------------------------------------------------------
-- 10. Campagnes : destinataires, essai, envoi
-- ---------------------------------------------------------------------------
create or replace function private.campaign_audience(p_audience text)
returns table (email text, user_id uuid, first_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (a.email) a.email, a.user_id, a.first_name
  from (
    select lower(u.email) as email, p.id as user_id, p.first_name
    from public.profiles p join auth.users u on u.id = p.id
    where p.marketing_email and u.email_confirmed_at is not null
    union all
    select lower(s.email), null::uuid, null::text
    from public.newsletter_subscribers s
    where s.confirmed_at is not null and s.unsubscribed_at is null
  ) a
  where not exists (select 1 from public.email_contacts c where c.email = a.email and c.unsubscribed_at is not null)
    and (p_audience = 'all'
         or exists (select 1 from public.pets pt where pt.user_id = a.user_id and pt.species = p_audience))
  order by a.email, a.user_id nulls last;
$$;

create or replace function private.campaign_payload(c public.email_campaigns)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', c.subject, 'preheader', c.preheader, 'intro', c.intro,
    'cta_label', c.cta_label, 'cta_path', c.cta_path,
    'products', private.email_products(c.product_refs, c.include_promotions, 8));
$$;

-- Nombre de personnes qui recevraient la campagne aujourd'hui.
create or replace function public.campaign_audience_count(p_audience text default 'all')
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  return (select count(*) from private.campaign_audience(coalesce(p_audience, 'all')));
end;
$$;

-- E-mail d'essai de la campagne, envoyé à l'adresse de l'équipe.
create or replace function public.send_campaign_test(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c    public.email_campaigns;
  v_to text := private.setting('notifications.staff_email') #>> '{}';
begin
  if not public.is_staff() then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  select * into c from public.email_campaigns where id = p_id;
  if not found then
    perform private.fail('campaign_not_found', 'Campagne introuvable.');
  end if;
  if v_to is null or btrim(v_to) = '' then
    perform private.fail('staff_email_missing', 'Renseignez d''abord l''adresse e-mail de l''équipe (page E-mails).');
  end if;
  perform private.queue_marketing('campaign', v_to, null, '[Essai] ' || c.subject, private.campaign_payload(c), null, 0, true);
  return lower(btrim(v_to));
end;
$$;

-- Envoi de la campagne : une seule fois, aux personnes ayant donné leur accord.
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
begin
  if not public.is_staff() then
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
    -- Au plus une campagne par jour et par personne.
    if private.queue_marketing('campaign', r.email, r.user_id, c.subject,
         v_payload || jsonb_build_object('first_name', r.first_name),
         'campaign:' || c.id || ':' || r.email, 24) then
      n := n + 1;
    end if;
  end loop;

  update public.email_campaigns set status = 'sent', sent_at = now(), recipients = n where id = c.id;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- 11. Fonction Edge : réservation par famille, journal des e-mails de connexion
-- ---------------------------------------------------------------------------
drop function if exists public.email_claim(integer, boolean);

create or replace function public.email_claim(
  p_limit integer default 20, p_transactional boolean default false, p_marketing boolean default false)
returns setof public.email_outbox
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Un message de suivi vieux de 12 h, ou une offre vieille de 48 h, n'a plus de sens.
  update public.email_outbox e
     set status = 'expired', last_error = 'Trop ancien pour être envoyé.'
   where e.status in ('pending', 'failed', 'sending')
     and e.created_at < now() - case when e.category = 'marketing' then interval '48 hours' else interval '12 hours' end;

  if not coalesce(p_transactional, false) then
    update public.email_outbox e
       set status = 'skipped', last_error = 'Envoi non configuré (identifiants de messagerie absents).'
     where e.status in ('pending', 'failed') and e.category = 'transactional';
  end if;
  if not coalesce(p_marketing, false) then
    update public.email_outbox e
       set status = 'skipped', last_error = 'Envoi des e-mails d''offres non configuré (service de messagerie dédié requis).'
     where e.status in ('pending', 'failed') and e.category = 'marketing';
  end if;

  return query
  with todo as (
    select e.id
    from public.email_outbox e
    where ((e.category = 'transactional' and coalesce(p_transactional, false))
        or (e.category = 'marketing' and coalesce(p_marketing, false)))
      and (e.status = 'pending'
        or (e.status = 'failed' and e.attempts < 3)
        or (e.status = 'sending' and e.attempts < 3 and e.created_at < now() - interval '10 minutes'))
    order by (e.category = 'transactional') desc, e.created_at
    limit greatest(1, least(coalesce(p_limit, 20), 50))
    for update skip locked
  )
  update public.email_outbox e
     set status = 'sending', attempts = e.attempts + 1
    from todo
   where e.id = todo.id
  returning e.*;
end;
$$;
comment on function public.email_claim(integer, boolean, boolean) is
  'Fonction Edge uniquement (service_role) : réserve un lot d''e-mails pour les familles dont l''envoi est configuré.';

-- Les e-mails de connexion partent tout de suite (ils portent un code à durée courte) :
-- on n'en garde que la trace, sans le code ni le lien.
create or replace function public.email_log(p_kind text, p_to text, p_subject text, p_ok boolean, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.email_outbox (kind, category, to_email, subject, status, attempts, sent_at, last_error)
  select p_kind, 'transactional', lower(btrim(p_to)), p_subject,
         case when p_ok then 'sent' else 'failed' end, 3,
         case when p_ok then now() end,
         case when p_ok then null else left(coalesce(p_error, 'Erreur inconnue'), 500) end
  where lower(btrim(coalesce(p_to, ''))) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$';
$$;
comment on function public.email_log(text, text, text, boolean, text) is
  'Fonction Edge uniquement (service_role) : trace d''un e-mail de connexion envoyé directement.';

-- ---------------------------------------------------------------------------
-- 12. Droits
-- ---------------------------------------------------------------------------
revoke all on function public.confirm_newsletter(uuid) from public;
revoke all on function public.unsubscribe_email(uuid) from public;
revoke all on function public.resubscribe_email(uuid) from public;
grant execute on function public.confirm_newsletter(uuid) to anon, authenticated, service_role;
grant execute on function public.unsubscribe_email(uuid) to anon, authenticated, service_role;
grant execute on function public.resubscribe_email(uuid) to anon, authenticated, service_role;

revoke all on function public.campaign_audience_count(text) from public, anon;
revoke all on function public.send_campaign_test(uuid) from public, anon;
revoke all on function public.send_campaign(uuid) from public, anon;
grant execute on function public.campaign_audience_count(text) to authenticated, service_role;
grant execute on function public.send_campaign_test(uuid) to authenticated, service_role;
grant execute on function public.send_campaign(uuid) to authenticated, service_role;

revoke all on function public.email_claim(integer, boolean, boolean) from public, anon, authenticated;
revoke all on function public.email_log(text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.email_claim(integer, boolean, boolean) to service_role;
grant execute on function public.email_log(text, text, text, boolean, text) to service_role;

revoke all on function private.scenario_on(text) from public, anon, authenticated;
revoke all on function private.setting_int(text, integer) from public, anon, authenticated;
revoke all on function private.site_url() from public, anon, authenticated;
revoke all on function private.mask_email(text) from public, anon, authenticated;
revoke all on function private.email_contact(text) from public, anon, authenticated;
revoke all on function private.has_marketing_consent(text) from public, anon, authenticated;
revoke all on function private.queue_marketing(text, text, uuid, text, jsonb, text, integer, boolean) from public, anon, authenticated;
revoke all on function private.email_lines(jsonb) from public, anon, authenticated;
revoke all on function private.restore_path(jsonb) from public, anon, authenticated;
revoke all on function private.email_products(text[], boolean, integer) from public, anon, authenticated;
revoke all on function private.email_promo(text) from public, anon, authenticated;
revoke all on function private.is_consumable(uuid) from public, anon, authenticated;
revoke all on function private.note_price_drop() from public, anon, authenticated;
revoke all on function private.run_email_automations(boolean) from public, anon, authenticated;
revoke all on function private.campaign_audience(text) from public, anon, authenticated;
revoke all on function private.campaign_payload(public.email_campaigns) from public, anon, authenticated;
revoke all on private.price_drop_events from public, anon, authenticated;
grant execute on all routines in schema private to service_role;

-- ---------------------------------------------------------------------------
-- 13. Passage horaire (pg_cron), uniquement là où l'extension existe
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'aura-email-scenarios';
    perform cron.schedule('aura-email-scenarios', '7 * * * *', 'select private.run_email_automations()');
  end if;
end $$;
