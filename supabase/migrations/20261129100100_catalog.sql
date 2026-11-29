-- ============================================================================
-- AURA PET SHOP — 02. Catalogue (public) et données fournisseurs (privées)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Marques
-- ---------------------------------------------------------------------------
create table if not exists public.brands (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null check (btrim(name) <> ''),
  is_generic  boolean not null default false,   -- « Générique » : pas de marque affichée
  description text,
  logo_path   text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.brands is 'Marques du catalogue. is_generic = produit sans marque.';

alter table public.brands enable row level security;

-- ---------------------------------------------------------------------------
-- Catégories (arbre ; path = chemin de slugs, ex. chien/alimentation/croquettes)
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id              uuid primary key default gen_random_uuid(),
  parent_id       uuid references public.categories (id) on delete restrict,
  slug            text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  path            text not null unique,
  name            text not null check (btrim(name) <> ''),
  depth           smallint not null default 0 check (depth between 0 and 5),
  position        integer not null default 0,
  description     text,
  seo_title       text,
  seo_description text,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- cohérence racine / enfant : le chemin se termine toujours par le slug
  constraint categories_path_coherent check (
    (parent_id is null and depth = 0 and path = slug)
    or (parent_id is not null and depth > 0 and right(path, length(slug) + 1) = '/' || slug)
  ),
  constraint categories_not_own_parent check (parent_id is distinct from id)
);

comment on table public.categories is 'Arbre des catégories. path est unique et sert d''URL.';

create index if not exists categories_parent_id_idx on public.categories (parent_id);
create index if not exists categories_active_position_idx on public.categories (parent_id, position) where is_active;

alter table public.categories enable row level security;

-- ---------------------------------------------------------------------------
-- Produits
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id                 uuid primary key default gen_random_uuid(),
  ref                text not null unique check (btrim(ref) <> ''),   -- ex. AURA-0001
  slug               text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name               text not null check (btrim(name) <> ''),
  brand_id           uuid not null references public.brands (id) on delete restrict,
  category_id        uuid not null references public.categories (id) on delete restrict,
  species            text[] not null default '{}' check (species <@ array['chien', 'chat']::text[]),
  is_vet             boolean not null default false,   -- gamme vétérinaire
  option_label       text,                             -- libellé du choix de variante (« Saveur », « Poids »…)
  description_blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(description_blocks) = 'array'),
  choices            text,
  format             text,
  meta_title         text,
  meta_description   text,
  tags               text[] not null default '{}',
  attrs              jsonb not null default '{}'::jsonb check (jsonb_typeof(attrs) = 'object'),
  guides             text[] not null default '{}',     -- visuels guides associés (fichiers)
  status             public.product_status not null default 'draft',
  merch_rank         integer not null default 0,       -- tri marchand (plus grand = plus haut)
  -- colonnes de recherche, entretenues par le trigger products_search_refresh
  search_tsv         tsvector,                         -- plein texte français sans accents
  search_text        text,                             -- texte normalisé pour la recherche floue
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

comment on table public.products is 'Fiches produits. Seuls les produits « published » sont visibles du public.';
comment on column public.products.description_blocks is 'Blocs de description : [{type:"p"|"h", text} | {type:"ul", items:[…]}].';
comment on column public.products.attrs is 'Attributs de filtre : {lifeStage:[…], dogSize:[…], sterilised:bool}.';

create index if not exists products_brand_id_idx on public.products (brand_id);
create index if not exists products_category_id_idx on public.products (category_id);
create index if not exists products_status_rank_idx on public.products (status, merch_rank desc);
create index if not exists products_is_vet_idx on public.products (is_vet) where is_vet;
create index if not exists products_species_idx on public.products using gin (species);
create index if not exists products_tags_idx on public.products using gin (tags);
create index if not exists products_attrs_idx on public.products using gin (attrs jsonb_path_ops);
create index if not exists products_search_tsv_idx on public.products using gin (search_tsv);
-- trigram sur le nom : accélère ILIKE '%…%' (autocomplétion, back-office, search_products)
create index if not exists products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);

alter table public.products enable row level security;

-- Recalcule les colonnes de recherche (nom, marque, catégories, tags, description).
create or replace function private.products_search_refresh()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brand text;
  v_cats  text;
  v_desc  text;
begin
  select b.name into v_brand from public.brands b where b.id = new.brand_id;

  -- noms de la catégorie et de ses ancêtres
  with recursive tree as (
    select c.id, c.parent_id, c.name from public.categories c where c.id = new.category_id
    union all
    select c.id, c.parent_id, c.name from public.categories c join tree t on c.id = t.parent_id
  )
  select string_agg(t.name, ' ') into v_cats from tree t;

  -- texte des blocs de description (paragraphes, titres et éléments de liste)
  select string_agg(
           concat_ws(' ',
             b.blk ->> 'text',
             (select string_agg(i.item, ' ')
                from jsonb_array_elements_text(
                       case when jsonb_typeof(b.blk -> 'items') = 'array' then b.blk -> 'items' else '[]'::jsonb end
                     ) as i(item))),
           ' ')
    into v_desc
    from jsonb_array_elements(new.description_blocks) as b(blk);

  new.search_tsv :=
       setweight(to_tsvector('public.french_unaccent', coalesce(new.name, '')), 'A')
    || setweight(to_tsvector('public.french_unaccent',
         concat_ws(' ', v_brand, array_to_string(new.tags, ' '))), 'B')
    || setweight(to_tsvector('public.french_unaccent',
         concat_ws(' ', v_cats, array_to_string(new.species, ' '), new.choices, new.format, new.meta_description)), 'C')
    || setweight(to_tsvector('public.french_unaccent', coalesce(v_desc, '')), 'D');

  new.search_text := private.normalize_search(
    concat_ws(' ', new.name, v_brand, v_cats, array_to_string(new.tags, ' '), new.choices));

  return new;
end;
$$;

create or replace trigger products_search_refresh
  before insert or update on public.products
  for each row execute function private.products_search_refresh();

-- Un changement de nom de marque ou de catégorie rafraîchit la recherche des produits liés.
create or replace function private.touch_products_search()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'brands' then
    update public.products p set name = p.name where p.brand_id = new.id;
  else
    update public.products p set name = p.name
    where p.category_id in (
      select c.id from public.categories c
      where c.path = new.path or left(c.path, length(new.path) + 1) = new.path || '/'
    );
  end if;
  return null;
end;
$$;

create or replace trigger brands_refresh_products_search
  after update of name on public.brands
  for each row when (old.name is distinct from new.name)
  execute function private.touch_products_search();

create or replace trigger categories_refresh_products_search
  after update of name on public.categories
  for each row when (old.name is distinct from new.name)
  execute function private.touch_products_search();

-- ---------------------------------------------------------------------------
-- Variantes (unité vendable : SKU, prix, disponibilité)
-- ---------------------------------------------------------------------------
create table if not exists public.product_variants (
  id                       uuid primary key default gen_random_uuid(),
  product_id               uuid not null references public.products (id) on delete cascade,
  sku                      text not null unique check (btrim(sku) <> ''),   -- ex. AURA-0001-01
  label                    text not null check (btrim(label) <> ''),
  ean                      text unique check (ean ~ '^[0-9]{8,14}$'),
  price_millimes           integer not null check (price_millimes > 0),
  -- prix barré : uniquement pour une vraie promotion, donc strictement supérieur au prix
  compare_at_price_millimes integer,
  qty_value                integer check (qty_value > 0),   -- contenance totale (g ou ml)
  qty_unit                 text check (qty_unit in ('g', 'ml')),
  qty_count                integer check (qty_count > 0),   -- nombre d'unités du lot
  weight_g                 integer check (weight_g > 0),    -- poids logistique ; NULL = inconnu
  color_hex                text check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  position                 integer not null default 0,
  availability             public.availability not null default 'on_order',
  stock_qty                integer not null default 0 check (stock_qty >= 0),
  is_active                boolean not null default true,
  -- prix au kilo / au litre (millimes), dérivé : toujours cohérent avec le prix
  unit_price_millimes      integer generated always as (
    case when qty_value >= 50
      then round(price_millimes::numeric * 1000 / qty_value)::integer
    end
  ) stored,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint product_variants_compare_at_gt_price
    check (compare_at_price_millimes is null or compare_at_price_millimes > price_millimes),
  constraint product_variants_qty_coherent
    check ((qty_value is null) = (qty_unit is null))
);

comment on table public.product_variants is 'Variantes vendables. Prix en millimes. weight_g NULL = poids inconnu (frais de port à confirmer).';
comment on column public.product_variants.unit_price_millimes is 'Prix au kg ou au litre en millimes (NULL si contenance inconnue ou < 50).';

create index if not exists product_variants_product_id_idx on public.product_variants (product_id, position);
create index if not exists product_variants_availability_idx on public.product_variants (availability);
create index if not exists product_variants_active_idx on public.product_variants (product_id) where is_active;

alter table public.product_variants enable row level security;

-- ---------------------------------------------------------------------------
-- Images : galerie du produit (variant_id NULL) et image propre à une variante
-- ---------------------------------------------------------------------------
create table if not exists public.product_images (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete cascade,
  file_name  text not null check (btrim(file_name) <> ''),
  alt        text,
  position   integer not null default 0,
  is_main    boolean not null default false,
  created_at timestamptz not null default now(),
  constraint product_images_main_is_gallery check (not is_main or variant_id is null)
);

comment on table public.product_images is 'variant_id NULL = image de galerie ; sinon image de la variante. Une seule image principale par produit.';

create unique index if not exists product_images_gallery_key
  on public.product_images (product_id, file_name) where variant_id is null;
create unique index if not exists product_images_variant_key
  on public.product_images (variant_id, file_name) where variant_id is not null;
create unique index if not exists product_images_one_main_key
  on public.product_images (product_id) where is_main;
create index if not exists product_images_product_id_idx on public.product_images (product_id, position);

alter table public.product_images enable row level security;

-- ---------------------------------------------------------------------------
-- Relations entre produits (ventes croisées, montée en gamme, alternatives)
-- ---------------------------------------------------------------------------
create table if not exists public.product_relations (
  id                 uuid primary key default gen_random_uuid(),
  product_id         uuid not null references public.products (id) on delete cascade,
  related_product_id uuid not null references public.products (id) on delete cascade,
  kind               public.relation_kind not null,
  position           integer not null default 0,
  created_at         timestamptz not null default now(),
  constraint product_relations_unique unique (product_id, related_product_id, kind),
  constraint product_relations_not_self check (product_id <> related_product_id)
);

create index if not exists product_relations_related_idx on public.product_relations (related_product_id);

alter table public.product_relations enable row level security;

-- ---------------------------------------------------------------------------
-- Sélections commerciales (ex. « Notre sélection ») et bannières
-- ---------------------------------------------------------------------------
create table if not exists public.collections (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null check (btrim(name) <> ''),
  description text,
  position    integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.collections enable row level security;

create table if not exists public.collection_products (
  id            uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections (id) on delete cascade,
  product_id    uuid not null references public.products (id) on delete cascade,
  position      integer not null default 0,
  created_at    timestamptz not null default now(),
  constraint collection_products_unique unique (collection_id, product_id)
);

create index if not exists collection_products_product_id_idx on public.collection_products (product_id);

alter table public.collection_products enable row level security;

create table if not exists public.banners (
  id                uuid primary key default gen_random_uuid(),
  placement         text not null check (btrim(placement) <> ''),   -- ex. home_hero
  title             text,
  subtitle          text,
  cta_label         text,
  cta_url           text,
  image_path        text,
  mobile_image_path text,
  starts_at         timestamptz,
  ends_at           timestamptz,
  position          integer not null default 0,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint banners_period_coherent check (starts_at is null or ends_at is null or ends_at > starts_at)
);

create index if not exists banners_placement_idx on public.banners (placement, position) where is_active;

alter table public.banners enable row level security;

-- ---------------------------------------------------------------------------
-- Packs
-- ---------------------------------------------------------------------------
create table if not exists public.bundles (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name           text not null check (btrim(name) <> ''),
  description    text,
  price_millimes integer not null check (price_millimes > 0),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table public.bundles enable row level security;

create table if not exists public.bundle_items (
  id         uuid primary key default gen_random_uuid(),
  bundle_id  uuid not null references public.bundles (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  quantity   integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default now(),
  constraint bundle_items_unique unique (bundle_id, variant_id)
);

create index if not exists bundle_items_variant_id_idx on public.bundle_items (variant_id);

alter table public.bundle_items enable row level security;

-- ---------------------------------------------------------------------------
-- Codes promo (jamais lisibles du public : validation via validate_promo)
-- ---------------------------------------------------------------------------
create table if not exists public.promo_codes (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null check (code = btrim(code) and code <> '' and code !~ '\s'),
  kind               public.promo_kind not null,
  -- percent : 1..100 (%) ; fixed : montant en millimes ; free_shipping : 0
  value              integer not null default 0,
  min_order_millimes integer not null default 0 check (min_order_millimes >= 0),
  starts_at          timestamptz,
  ends_at            timestamptz,
  usage_limit        integer check (usage_limit > 0),
  used_count         integer not null default 0 check (used_count >= 0),
  per_customer_limit integer check (per_customer_limit > 0),
  is_active          boolean not null default true,
  description        text,   -- note interne
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint promo_codes_value_coherent check (
    (kind = 'percent' and value between 1 and 100)
    or (kind = 'fixed' and value > 0)
    or (kind = 'free_shipping' and value = 0)
  ),
  constraint promo_codes_period_coherent check (starts_at is null or ends_at is null or ends_at > starts_at)
);

-- unicité insensible à la casse
create unique index if not exists promo_codes_code_key on public.promo_codes (upper(code));

alter table public.promo_codes enable row level security;

-- ===========================================================================
-- DONNÉES PRIVÉES — staff uniquement, aucun accès anon / client
-- ===========================================================================
create table if not exists public.suppliers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (btrim(name) <> ''),
  website    text,
  notes      text,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.suppliers is 'PRIVÉ (staff) : fournisseurs.';

alter table public.suppliers enable row level security;

create table if not exists public.variant_suppliers (
  id                    uuid primary key default gen_random_uuid(),
  variant_id            uuid not null references public.product_variants (id) on delete cascade,
  supplier_id           uuid not null references public.suppliers (id) on delete restrict,
  supplier_ref          text,
  supplier_product_id   text,
  supplier_label        text,
  supplier_url          text,
  pack_size             integer check (pack_size > 0),            -- colisage (PCB)
  cost_millimes         integer check (cost_millimes >= 0),       -- prix d'achat ; NULL = inconnu
  match_quality         text,                                     -- fiabilité du rapprochement
  photo_quality         text,
  photo_source_url      text,
  price_source_millimes integer check (price_source_millimes >= 0),  -- prix public conseillé d'origine
  ean_source            text,                                     -- EAN d'origine (même invalide)
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint variant_suppliers_unique unique (variant_id, supplier_id)
);

comment on table public.variant_suppliers is 'PRIVÉ (staff) : rattachement variante ↔ fournisseur, coûts et références.';

create index if not exists variant_suppliers_supplier_id_idx on public.variant_suppliers (supplier_id);
create index if not exists variant_suppliers_supplier_ref_idx on public.variant_suppliers (supplier_id, supplier_ref);

alter table public.variant_suppliers enable row level security;

-- Import de fichiers de prix fournisseurs : un import = un fichier, des lignes de changement.
create table if not exists public.supplier_price_imports (
  id           uuid primary key default gen_random_uuid(),
  supplier_id  uuid not null references public.suppliers (id) on delete restrict,
  file_name    text not null,
  imported_by  uuid,   -- profil du staff (FK ajoutée dans la migration « clients »)
  rows_total   integer not null default 0 check (rows_total >= 0),
  rows_matched integer not null default 0 check (rows_matched >= 0),
  note         text,
  created_at   timestamptz not null default now()
);

comment on table public.supplier_price_imports is 'PRIVÉ (staff) : fichiers de prix fournisseurs importés.';

create index if not exists supplier_price_imports_supplier_id_idx on public.supplier_price_imports (supplier_id, created_at desc);
create index if not exists supplier_price_imports_imported_by_idx on public.supplier_price_imports (imported_by);

alter table public.supplier_price_imports enable row level security;

create table if not exists public.supplier_price_changes (
  id                 uuid primary key default gen_random_uuid(),
  import_id          uuid not null references public.supplier_price_imports (id) on delete cascade,
  variant_id         uuid not null references public.product_variants (id) on delete cascade,
  supplier_ref       text,
  old_price_millimes integer check (old_price_millimes >= 0),
  new_price_millimes integer check (new_price_millimes >= 0),
  old_cost_millimes  integer check (old_cost_millimes >= 0),
  new_cost_millimes  integer check (new_cost_millimes >= 0),
  old_availability   public.availability,
  new_availability   public.availability,
  status             public.price_change_status not null default 'pending',
  applied_at         timestamptz,
  applied_by         uuid,   -- profil du staff (FK ajoutée dans la migration « clients »)
  created_at         timestamptz not null default now()
);

comment on table public.supplier_price_changes is 'PRIVÉ (staff) : changements de prix / disponibilité proposés par un import.';

create index if not exists supplier_price_changes_import_id_idx on public.supplier_price_changes (import_id);
create index if not exists supplier_price_changes_variant_id_idx on public.supplier_price_changes (variant_id);
create index if not exists supplier_price_changes_pending_idx on public.supplier_price_changes (status) where status = 'pending';
create index if not exists supplier_price_changes_applied_by_idx on public.supplier_price_changes (applied_by);

alter table public.supplier_price_changes enable row level security;

-- ---------------------------------------------------------------------------
-- Triggers updated_at
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'brands', 'categories', 'products', 'product_variants', 'collections', 'banners',
    'bundles', 'promo_codes', 'suppliers', 'variant_suppliers'
  ] loop
    execute format(
      'create or replace trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Vue « carte produit » pour les listes et la recherche (security_invoker :
-- les règles RLS de l'appelant s'appliquent aux tables sous-jacentes).
-- ---------------------------------------------------------------------------
create or replace view public.product_cards
with (security_invoker = true)
as
select
  p.id,
  p.ref,
  p.slug,
  p.name,
  p.species,
  p.is_vet,
  p.tags,
  p.attrs,
  p.merch_rank,
  p.created_at,
  b.id          as brand_id,
  b.name        as brand_name,
  b.slug        as brand_slug,
  b.is_generic  as brand_is_generic,
  c.id          as category_id,
  c.path        as category_path,
  c.name        as category_name,
  v.price_min_millimes,
  v.price_max_millimes,
  v.variants_count,
  coalesce(v.orderable, false) as orderable,
  i.file_name   as image_file,
  i.alt         as image_alt
from public.products p
join public.brands b on b.id = p.brand_id
join public.categories c on c.id = p.category_id
left join lateral (
  select
    min(pv.price_millimes)  as price_min_millimes,
    max(pv.price_millimes)  as price_max_millimes,
    count(*)::integer       as variants_count,
    bool_or(private.is_orderable(pv.availability)) as orderable
  from public.product_variants pv
  where pv.product_id = p.id and pv.is_active
) v on true
left join lateral (
  select pi.file_name, pi.alt
  from public.product_images pi
  where pi.product_id = p.id and pi.variant_id is null
  order by pi.is_main desc, pi.position, pi.file_name
  limit 1
) i on true
where p.status = 'published';

comment on view public.product_cards is
  'Produits publiés avec marque, catégorie, fourchette de prix (variantes actives) et image principale.';
