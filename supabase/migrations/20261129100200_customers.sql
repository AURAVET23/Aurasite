-- ============================================================================
-- AURA PET SHOP — 03. Clients : profils, staff, adresses, animaux, favoris, paniers
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Profils (1 ligne par utilisateur auth.users, créée par le trigger handle_new_user)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  first_name           text,
  last_name            text,
  phone                text,
  marketing_email      boolean not null default false,
  marketing_whatsapp   boolean not null default false,
  marketing_consent_at timestamptz,   -- horodatage du dernier consentement (posé par trigger)
  -- code de parrainage : 8 caractères hexadécimaux majuscules, généré
  referral_code        text not null unique
                         default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  referred_by          uuid references public.profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint profiles_not_self_referred check (referred_by is distinct from id)
);

comment on table public.profiles is 'Profil client. Champs sensibles (referral_code, referred_by, marketing_consent_at) non modifiables par le client.';

create index if not exists profiles_referred_by_idx on public.profiles (referred_by);

alter table public.profiles enable row level security;

-- Horodate le consentement marketing quand un canal est activé.
create or replace function private.profiles_marketing_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.marketing_email or new.marketing_whatsapp then
      new.marketing_consent_at := coalesce(new.marketing_consent_at, now());
    end if;
  elsif (new.marketing_email and not old.marketing_email)
     or (new.marketing_whatsapp and not old.marketing_whatsapp) then
    new.marketing_consent_at := now();
  end if;
  return new;
end;
$$;

create or replace trigger profiles_marketing_consent
  before insert or update of marketing_email, marketing_whatsapp on public.profiles
  for each row execute function private.profiles_marketing_consent();

-- Crée le profil à l'inscription. Ne lit que des champs sans risque dans
-- raw_user_meta_data (contrôlé par l'utilisateur) ; ne bloque jamais l'inscription
-- pour un code de parrainage inconnu.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta     jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_referrer uuid;
  v_try      integer := 0;
begin
  if jsonb_typeof(v_meta) <> 'object' then
    v_meta := '{}'::jsonb;
  end if;

  if nullif(btrim(v_meta ->> 'referral_code'), '') is not null then
    select p.id into v_referrer
    from public.profiles p
    where p.referral_code = upper(btrim(v_meta ->> 'referral_code'))
      and p.id <> new.id;
  end if;

  loop
    begin
      insert into public.profiles (id, first_name, last_name, phone, marketing_email, marketing_whatsapp, referred_by)
      values (
        new.id,
        nullif(left(btrim(v_meta ->> 'first_name'), 80), ''),
        nullif(left(btrim(v_meta ->> 'last_name'), 80), ''),
        nullif(left(btrim(v_meta ->> 'phone'), 30), ''),
        coalesce(v_meta ->> 'marketing_email', '') = 'true',
        coalesce(v_meta ->> 'marketing_whatsapp', '') = 'true',
        v_referrer
      )
      on conflict (id) do nothing;
      exit;
    exception when unique_violation then
      -- collision (très improbable) sur referral_code : on retente avec un nouveau code
      v_try := v_try + 1;
      if v_try >= 5 then
        raise;
      end if;
    end;
  end loop;

  return new;
end;
$$;

comment on function public.handle_new_user() is 'Trigger sur auth.users : crée public.profiles à l''inscription.';

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Rattrapage : profils des utilisateurs déjà existants.
insert into public.profiles (id)
select u.id from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Staff et fonctions d'autorisation
-- ---------------------------------------------------------------------------
create table if not exists public.staff (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  role       public.staff_role not null default 'support',
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.staff is 'Membres du staff. Gérée par les admins uniquement (premier admin : insertion SQL avec le rôle postgres/service_role).';

alter table public.staff enable row level security;

-- L'appelant est-il un membre actif du staff ? (security definer : lit public.staff
-- sans dépendre de ses politiques RLS ; ne révèle que le statut de l'appelant.)
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff s
    where s.user_id = (select auth.uid()) and s.is_active
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff s
    where s.user_id = (select auth.uid()) and s.is_active and s.role = 'admin'
  );
$$;

comment on function public.is_staff() is 'Vrai si l''utilisateur connecté est un membre actif du staff.';
comment on function public.is_admin() is 'Vrai si l''utilisateur connecté est un admin actif.';

-- Clés étrangères différées depuis la migration catalogue (profils du staff).
do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint
                 where conname = 'supplier_price_imports_imported_by_fkey'
                   and conrelid = 'public.supplier_price_imports'::regclass) then
    alter table public.supplier_price_imports
      add constraint supplier_price_imports_imported_by_fkey
      foreign key (imported_by) references public.profiles (id) on delete set null;
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint
                 where conname = 'supplier_price_changes_applied_by_fkey'
                   and conrelid = 'public.supplier_price_changes'::regclass) then
    alter table public.supplier_price_changes
      add constraint supplier_price_changes_applied_by_fkey
      foreign key (applied_by) references public.profiles (id) on delete set null;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Adresses (une seule adresse par défaut par utilisateur)
-- ---------------------------------------------------------------------------
create table if not exists public.addresses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  label          text,
  full_name      text not null check (btrim(full_name) <> ''),
  phone          text not null check (btrim(phone) <> ''),
  governorate_id smallint not null references public.governorates (id) on delete restrict,
  city           text not null check (btrim(city) <> ''),
  postal_code    text,
  street         text not null check (btrim(street) <> ''),
  notes          text,
  is_default     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists addresses_user_id_idx on public.addresses (user_id);
create index if not exists addresses_governorate_id_idx on public.addresses (governorate_id);
create unique index if not exists addresses_one_default_key on public.addresses (user_id) where is_default;

alter table public.addresses enable row level security;

-- Quand une adresse devient l'adresse par défaut, les autres cessent de l'être.
create or replace function private.addresses_single_default()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_default then
    update public.addresses a
       set is_default = false
     where a.user_id = new.user_id and a.id <> new.id and a.is_default;
  end if;
  return new;
end;
$$;

create or replace trigger addresses_single_default
  before insert or update of is_default, user_id on public.addresses
  for each row execute function private.addresses_single_default();

-- ---------------------------------------------------------------------------
-- Animaux du client
-- ---------------------------------------------------------------------------
create table if not exists public.pets (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name             text not null check (btrim(name) <> ''),
  species          text not null check (species in ('chien', 'chat')),
  breed            text,
  birth_date       date,
  weight_kg        numeric(5, 2) check (weight_kg > 0),
  size             text check (size in ('mini', 'medium', 'maxi')),   -- même vocabulaire que products.attrs.dogSize
  sterilised       boolean,
  food_preferences text,
  special_needs    text,
  photo_path       text,
  consent_at       timestamptz,   -- consentement à l'usage des données de l'animal
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists pets_user_id_idx on public.pets (user_id);

alter table public.pets enable row level security;

-- ---------------------------------------------------------------------------
-- Favoris
-- ---------------------------------------------------------------------------
create table if not exists public.favorites (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint favorites_unique unique (user_id, product_id)
);

create index if not exists favorites_product_id_idx on public.favorites (product_id);

alter table public.favorites enable row level security;

-- ---------------------------------------------------------------------------
-- Paniers persistants (un par utilisateur connecté)
-- items : [{"sku": "AURA-0001-01", "quantity": 2}] — même forme que quote_cart.p_items
-- ---------------------------------------------------------------------------
create table if not exists public.carts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique default auth.uid() references public.profiles (id) on delete cascade,
  items       jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  reminded_at timestamptz,   -- dernière relance « panier abandonné »
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists carts_abandoned_idx on public.carts (updated_at) where reminded_at is null;

alter table public.carts enable row level security;

-- ---------------------------------------------------------------------------
-- Triggers updated_at
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'staff', 'addresses', 'pets', 'carts'] loop
    execute format(
      'create or replace trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
