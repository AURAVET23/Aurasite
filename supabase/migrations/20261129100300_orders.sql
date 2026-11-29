-- ============================================================================
-- AURA PET SHOP — 04. Commandes : tarifs de livraison, paramètres, commandes, avis
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Tarifs de livraison. Aucune règle applicable => frais « à confirmer »
-- (orders.shipping_millimes NULL). governorate_id NULL = tous les gouvernorats.
-- ---------------------------------------------------------------------------
create table if not exists public.shipping_rates (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (btrim(name) <> ''),
  governorate_id     smallint references public.governorates (id) on delete cascade,
  min_weight_g       integer not null default 0 check (min_weight_g >= 0),
  max_weight_g       integer,   -- borne incluse ; NULL = pas de plafond
  min_order_millimes integer not null default 0 check (min_order_millimes >= 0),
  price_millimes     integer not null check (price_millimes >= 0),
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint shipping_rates_weight_coherent check (max_weight_g is null or max_weight_g >= min_weight_g)
);

comment on table public.shipping_rates is 'Grille de livraison par tranche de poids. Pas de règle applicable = frais à confirmer.';

create index if not exists shipping_rates_governorate_id_idx on public.shipping_rates (governorate_id);
create index if not exists shipping_rates_active_idx on public.shipping_rates (min_weight_g) where is_active;

alter table public.shipping_rates enable row level security;

-- ---------------------------------------------------------------------------
-- Paramètres (clé / valeur JSON). value = 'null' : valeur à confirmer.
-- ---------------------------------------------------------------------------
create table if not exists public.settings (
  key         text primary key check (key ~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$'),
  value       jsonb not null default 'null'::jsonb,
  is_public   boolean not null default false,   -- lisible par le site (anon)
  description text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.settings is 'Paramètres de la boutique. is_public = lisible par tous ; écriture réservée aux admins.';

alter table public.settings enable row level security;

-- ---------------------------------------------------------------------------
-- Commandes. Création uniquement via create_order(), statut via set_order_status().
-- ---------------------------------------------------------------------------
-- Séquence des numéros de commande (schéma private : non exposée par l'API).
create sequence if not exists private.order_number_seq;

create table if not exists public.orders (
  id                  uuid primary key default gen_random_uuid(),
  number              text not null unique,   -- AP-AAMMJJ-NNNN (séquence globale)
  user_id             uuid references public.profiles (id) on delete set null,   -- NULL = commande invité
  status              public.order_status not null default 'new',
  delivery_method     public.delivery_method not null,
  payment_method      public.payment_method not null,
  customer_first_name text not null check (btrim(customer_first_name) <> ''),
  customer_last_name  text not null check (btrim(customer_last_name) <> ''),
  phone               text not null check (phone ~ '^\+216[2-9][0-9]{7}$'),   -- normalisé
  email               text,
  governorate_id      smallint references public.governorates (id) on delete restrict,
  city                text,
  postal_code         text,
  address             text,
  notes               text,   -- note du client
  subtotal_millimes   integer not null check (subtotal_millimes >= 0),
  discount_millimes   integer not null default 0,
  shipping_millimes   integer check (shipping_millimes >= 0),   -- NULL = frais à confirmer
  total_millimes      integer not null,
  total_weight_g      integer check (total_weight_g > 0),       -- NULL = poids inconnu
  promo_code          text,                                     -- code saisi (copie figée)
  promo_code_id       uuid references public.promo_codes (id) on delete set null,
  is_test             boolean not null default false,
  source              public.order_source not null default 'web',
  public_token        uuid not null unique default gen_random_uuid(),   -- suivi sans compte
  idempotency_key     uuid unique,   -- anti double-soumission du tunnel de commande
  tracking_number     text,
  carrier             text,
  confirmed_at        timestamptz,
  shipped_at          timestamptz,
  delivered_at        timestamptz,
  cancelled_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint orders_discount_coherent check (discount_millimes between 0 and subtotal_millimes),
  constraint orders_total_coherent
    check (total_millimes = subtotal_millimes - discount_millimes + coalesce(shipping_millimes, 0)),
  constraint orders_delivery_address_required
    check (delivery_method = 'pickup' or (governorate_id is not null and btrim(coalesce(address, '')) <> '')),
  constraint orders_pay_at_pickup_only_pickup
    check (payment_method <> 'pay_at_pickup' or delivery_method = 'pickup')
);

comment on table public.orders is 'Commandes (paiement à la livraison ou au retrait). shipping_millimes NULL = frais de port à confirmer.';
comment on column public.orders.total_millimes is 'subtotal - discount + frais de port (0 tant que les frais sont à confirmer).';

create index if not exists orders_user_id_idx on public.orders (user_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_governorate_id_idx on public.orders (governorate_id);
create index if not exists orders_phone_idx on public.orders (phone, created_at desc);
create index if not exists orders_promo_code_id_idx on public.orders (promo_code_id);

alter table public.orders enable row level security;

-- ---------------------------------------------------------------------------
-- Lignes de commande (copie figée du produit et du prix au moment de l'achat)
-- ---------------------------------------------------------------------------
create table if not exists public.order_items (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null references public.orders (id) on delete cascade,
  variant_id          uuid references public.product_variants (id) on delete set null,
  product_ref         text not null,
  sku                 text not null,
  name                text not null,
  variant_label       text,
  unit_price_millimes integer not null check (unit_price_millimes > 0),
  quantity            integer not null check (quantity > 0),
  total_millimes      integer not null,
  weight_g            integer check (weight_g > 0),   -- poids unitaire au moment de la commande
  position            integer not null default 0,
  created_at          timestamptz not null default now(),
  constraint order_items_total_coherent check (total_millimes = unit_price_millimes * quantity)
);

create index if not exists order_items_order_id_idx on public.order_items (order_id, position);
create index if not exists order_items_variant_id_idx on public.order_items (variant_id);

alter table public.order_items enable row level security;

-- Coût d'achat figé par ligne — PRIVÉ (staff uniquement).
create table if not exists public.order_item_costs (
  order_item_id uuid primary key references public.order_items (id) on delete cascade,
  cost_millimes integer not null check (cost_millimes >= 0),   -- coût unitaire
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.order_item_costs is 'PRIVÉ (staff) : coût d''achat unitaire figé par ligne de commande.';

alter table public.order_item_costs enable row level security;

-- ---------------------------------------------------------------------------
-- Historique des statuts. « note » est visible du client (suivi de commande).
-- ---------------------------------------------------------------------------
create table if not exists public.order_status_history (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  status     public.order_status not null,
  note       text,
  changed_by uuid references public.profiles (id) on delete set null,
  -- clock_timestamp() : l'ordre des étapes reste exact même au sein d'une seule transaction
  created_at timestamptz not null default clock_timestamp()
);

comment on column public.order_status_history.note is 'Note visible par le client dans le suivi : ne pas y mettre de remarque interne.';

create index if not exists order_status_history_order_id_idx on public.order_status_history (order_id, created_at);
create index if not exists order_status_history_changed_by_idx on public.order_status_history (changed_by);

alter table public.order_status_history enable row level security;

-- ---------------------------------------------------------------------------
-- Avis : achat vérifié obligatoire (order_item_id), un avis par ligne de commande
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid not null references public.products (id) on delete cascade,
  user_id       uuid default auth.uid() references public.profiles (id) on delete set null,
  order_item_id uuid not null unique references public.order_items (id) on delete cascade,
  rating        smallint not null check (rating between 1 and 5),
  title         text check (char_length(title) <= 150),
  body          text check (char_length(body) <= 4000),
  status        public.review_status not null default 'pending',
  author_name   text,   -- nom affiché (« Prénom N. »), posé par trigger
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.reviews is 'Avis clients (achat vérifié). Publics une fois « approved ».';

create index if not exists reviews_product_id_idx on public.reviews (product_id, created_at desc) where status = 'approved';
create index if not exists reviews_user_id_idx on public.reviews (user_id);
create index if not exists reviews_pending_idx on public.reviews (created_at) where status = 'pending';

alter table public.reviews enable row level security;

-- À la création d'un avis : le produit est déduit de la ligne de commande (jamais
-- de la saisie du client) et le nom affiché du profil. La possession de la ligne et
-- le statut « delivered » sont vérifiés par la politique RLS d'insertion.
create or replace function private.reviews_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product_id uuid;
begin
  select p.id into v_product_id
  from public.order_items oi
  join public.products p on p.ref = oi.product_ref
  where oi.id = new.order_item_id;

  if v_product_id is null then
    raise exception using
      errcode = 'P0001',
      message = 'Avis impossible : ligne de commande ou produit introuvable.',
      detail  = 'review_order_item_not_found';
  end if;
  new.product_id := v_product_id;

  if new.user_id is not null then
    select nullif(btrim(concat_ws(' ', pr.first_name, left(pr.last_name, 1) || '.')), '')
      into new.author_name
    from public.profiles pr
    where pr.id = new.user_id;
  end if;

  return new;
end;
$$;

create or replace trigger reviews_before_insert
  before insert on public.reviews
  for each row execute function private.reviews_before_insert();

-- ---------------------------------------------------------------------------
-- Triggers updated_at
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['shipping_rates', 'settings', 'orders', 'order_item_costs', 'reviews'] loop
    execute format(
      'create or replace trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
