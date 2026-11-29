-- ============================================================================
-- AURA PET SHOP — 01. Extensions, schémas, types, utilitaires, gouvernorats
-- ----------------------------------------------------------------------------
-- Conventions du projet :
--   * tables/colonnes en anglais snake_case, commentaires en français ;
--   * tous les montants sont en millimes (integer, 1 TND = 1000 millimes) ;
--   * RLS activée dès la création de chaque table (refus par défaut) ; les
--     politiques sont dans 20261129100700_rls_policies.sql et les privilèges
--     dans 20261129100800_grants.sql ;
--   * migration ré-exécutable (if not exists / or replace / blocs gardés).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Extensions (schéma dédié « extensions », comme sur Supabase)
-- ---------------------------------------------------------------------------
create schema if not exists extensions;

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Garde-fou : si une extension existait déjà dans un autre schéma, on s'arrête
-- avec un message clair plutôt que d'échouer plus loin sur extensions.unaccent().
do $$
declare
  r record;
begin
  for r in
    select e.extname, n.nspname
    from pg_catalog.pg_extension e
    join pg_catalog.pg_namespace n on n.oid = e.extnamespace
    where e.extname in ('unaccent', 'pg_trgm') and n.nspname <> 'extensions'
  loop
    raise exception 'L''extension % est installée dans le schéma « % » : exécuter « alter extension % set schema extensions; » puis relancer.',
      r.extname, r.nspname, r.extname;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Schéma « private » : fonctions internes, jamais exposées par l'API (PostgREST
-- ne publie que « public »). Les fonctions sensibles y sont en plus privées
-- d'EXECUTE pour anon/authenticated (voir la migration des grants).
-- ---------------------------------------------------------------------------
create schema if not exists private;
comment on schema private is 'Fonctions internes AURA (non exposées par l''API).';

-- ---------------------------------------------------------------------------
-- Types énumérés
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.product_status as enum ('draft', 'published', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  -- Disponibilité d'une variante. Les 3 dernières valeurs ne sont pas commandables.
  create type public.availability as enum (
    'in_stock',      -- stock physique AURA
    'consignment',   -- stock en consignation
    'supplier',      -- disponible chez le fournisseur
    'on_order',      -- sur commande
    'unavailable',   -- temporairement indisponible
    'out_of_stock',  -- rupture
    'discontinued'   -- non commercialisé
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.relation_kind as enum ('cross_sell', 'upsell', 'alternative');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.promo_kind as enum ('percent', 'fixed', 'free_shipping');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.price_change_status as enum ('pending', 'applied', 'ignored');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.staff_role as enum ('admin', 'manager', 'support');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.order_status as enum (
    'new',                   -- reçue, pas encore traitée
    'pending_confirmation',  -- prise en charge, en attente de confirmation du client
    'confirmed',             -- confirmée par le client
    'preparing',             -- en préparation
    'awaiting_supplier',     -- en attente d'un réapprovisionnement fournisseur
    'ready_to_ship',         -- prête (à expédier ou à retirer)
    'shipped',               -- remise au transporteur
    'delivered',             -- livrée / retirée
    'refused',               -- refusée par le client (à la confirmation ou à la livraison)
    'cancelled',             -- annulée
    'returned'               -- retournée
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.delivery_method as enum ('delivery', 'pickup');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_method as enum ('cod', 'pay_at_pickup');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.order_source as enum ('web', 'whatsapp', 'clinic');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.review_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.stock_alert_kind as enum ('back_in_stock', 'price_drop');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.loyalty_kind as enum ('earn', 'redeem', 'adjust', 'referral', 'expire');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.article_status as enum ('draft', 'published');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Recherche plein texte : configuration française insensible aux accents
-- (« litiere » trouve « litière », « boeuf » trouve « bœuf »).
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_ts_config c
    join pg_catalog.pg_namespace n on n.oid = c.cfgnamespace
    where c.cfgname = 'french_unaccent' and n.nspname = 'public'
  ) then
    create text search configuration public.french_unaccent (copy = pg_catalog.french);
  end if;
end $$;

alter text search configuration public.french_unaccent
  alter mapping for hword, hword_part, word
  with extensions.unaccent, pg_catalog.french_stem;

comment on text search configuration public.french_unaccent is
  'Français + suppression des accents (dictionnaire unaccent puis racinisation french_stem).';

-- ---------------------------------------------------------------------------
-- Fonctions utilitaires
-- ---------------------------------------------------------------------------

-- Met à jour updated_at à chaque UPDATE (trigger « set_updated_at » de chaque table).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function public.set_updated_at() is 'Trigger : horodate updated_at à chaque modification.';

-- unaccent() est STABLE ; cette enveloppe IMMUTABLE (dictionnaire pleinement
-- qualifié) permet de l'utiliser dans des index et des colonnes calculées.
create or replace function private.immutable_unaccent(p_text text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, p_text);
$$;

-- Normalisation pour la recherche floue : minuscules, sans accents, séparateurs
-- ramenés à une espace (« Bœuf & Poulet – 2,5 kg » -> « boeuf poulet 2 5 kg »).
create or replace function private.normalize_search(p_text text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select btrim(regexp_replace(
    lower(extensions.unaccent('extensions.unaccent'::regdictionary, p_text)),
    '[^a-z0-9]+', ' ', 'g'));
$$;

-- Échappe %, _ et \ pour un motif LIKE/ILIKE construit depuis une saisie utilisateur.
create or replace function private.like_escape(p_text text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select replace(replace(replace(p_text, '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- Source unique de vérité : une disponibilité est-elle commandable ?
create or replace function private.is_orderable(p_availability public.availability)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select p_availability in ('in_stock', 'consignment', 'supplier', 'on_order');
$$;

-- Normalise un téléphone tunisien : 8 chiffres, préfixe +216 ou 00216 facultatif,
-- espaces / points / tirets / parenthèses tolérés. Retourne « +216XXXXXXXX » ou NULL.
create or replace function private.normalize_tn_phone(p_phone text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when regexp_replace(coalesce(p_phone, ''), '[\s.\-()]', '', 'g') ~ '^(\+216|00216)?[2-9][0-9]{7}$'
      then '+216' || right(regexp_replace(p_phone, '[\s.\-()]', '', 'g'), 8)
  end;
$$;

-- ---------------------------------------------------------------------------
-- Référentiel : gouvernorats de Tunisie (table de référence, clé smallint)
-- ---------------------------------------------------------------------------
create table if not exists public.governorates (
  id   smallint primary key,
  name text not null unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

comment on table public.governorates is 'Les 24 gouvernorats tunisiens (référentiel de livraison).';

alter table public.governorates enable row level security;
