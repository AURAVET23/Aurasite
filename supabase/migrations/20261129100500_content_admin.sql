-- ============================================================================
-- AURA PET SHOP — 06. Contenu éditorial, journal de recherche, journal d'audit
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Articles (conseils). Un article marqué « à relire par le vétérinaire » ne peut
-- pas être publié tant que la relecture n'est pas horodatée.
-- ---------------------------------------------------------------------------
create table if not exists public.articles (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title            text not null check (btrim(title) <> ''),
  excerpt          text,
  body_md          text,
  cover_path       text,
  category         text,
  status           public.article_status not null default 'draft',
  needs_vet_review boolean not null default false,
  vet_reviewed_at  timestamptz,
  published_at     timestamptz,
  seo_title        text,
  seo_description  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint articles_vet_review_before_publish
    check (status <> 'published' or not needs_vet_review or vet_reviewed_at is not null)
);

create index if not exists articles_published_idx on public.articles (published_at desc) where status = 'published';
create index if not exists articles_category_idx on public.articles (category);

alter table public.articles enable row level security;

create or replace trigger set_updated_at before update on public.articles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Journal des recherches du site (insertion anonyme, lecture staff)
-- ---------------------------------------------------------------------------
create table if not exists public.search_log (
  id            uuid primary key default gen_random_uuid(),
  query         text not null check (char_length(query) between 1 and 200),
  results_count integer check (results_count >= 0),
  created_at    timestamptz not null default now()
);

create index if not exists search_log_created_at_idx on public.search_log (created_at desc);

alter table public.search_log enable row level security;

-- ---------------------------------------------------------------------------
-- Journal d'audit — PRIVÉ (staff en lecture, écriture par triggers uniquement)
-- ---------------------------------------------------------------------------
create table if not exists public.audit_log (
  id         uuid primary key default gen_random_uuid(),
  actor      uuid,            -- auth.uid() au moment de l'action (sans FK : le journal survit aux comptes)
  action     text not null,   -- INSERT | UPDATE | DELETE
  entity     text not null,   -- table concernée
  entity_id  text,
  diff       jsonb,           -- UPDATE : {colonne: {old, new}} ; INSERT/DELETE : ligne complète
  created_at timestamptz not null default now()
);

comment on table public.audit_log is 'PRIVÉ (staff) : journal des modifications sensibles, alimenté par triggers.';

create index if not exists audit_log_entity_idx on public.audit_log (entity, entity_id, created_at desc);
create index if not exists audit_log_actor_idx on public.audit_log (actor, created_at desc);
create index if not exists audit_log_created_at_idx on public.audit_log (created_at desc);

alter table public.audit_log enable row level security;

-- Trigger générique d'audit. Les UPDATE sans changement réel (hors colonnes
-- techniques) ne sont pas journalisés : rejouer le seed ne pollue pas le journal.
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
  v_skip constant text[] := array['updated_at', 'search_tsv', 'search_text'];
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

-- Tables auditées. Catalogue : modifications et suppressions (pas les créations en masse).
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('products',          'update or delete'),
      ('product_variants',  'update or delete'),
      ('variant_suppliers', 'update or delete'),
      ('orders',            'update or delete'),
      ('order_item_costs',  'insert or update or delete'),
      ('promo_codes',       'insert or update or delete'),
      ('shipping_rates',    'insert or update or delete'),
      ('settings',          'insert or update or delete'),
      ('staff',             'insert or update or delete'),
      ('bundles',           'insert or update or delete')
    ) as t(tbl, events)
  loop
    execute format(
      'create or replace trigger audit_row after %s on public.%I
         for each row execute function private.audit_row()', r.events, r.tbl);
  end loop;
end $$;
