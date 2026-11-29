-- ============================================================================
-- AURA PET SHOP — 05. Fidélité, notifications, alertes, rappels, newsletter
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Fidélité : journal de points (positifs ou négatifs). Le programme reste inactif
-- tant que settings « loyalty.enabled » n'est pas true (voir set_order_status).
-- ---------------------------------------------------------------------------
create table if not exists public.loyalty_transactions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  order_id   uuid references public.orders (id) on delete set null,
  points     integer not null check (points <> 0),   -- signé
  kind       public.loyalty_kind not null,
  note       text,
  created_at timestamptz not null default now()
);

comment on table public.loyalty_transactions is 'Journal des points de fidélité (ajout seul). Solde : vue loyalty_balances.';

create index if not exists loyalty_transactions_user_id_idx on public.loyalty_transactions (user_id, created_at desc);
create index if not exists loyalty_transactions_order_id_idx on public.loyalty_transactions (order_id);
-- une seule attribution « earn » par commande
create unique index if not exists loyalty_transactions_one_earn_per_order_key
  on public.loyalty_transactions (order_id) where kind = 'earn';

alter table public.loyalty_transactions enable row level security;

-- Solde par utilisateur (security_invoker : chacun ne voit que son solde, le staff tous).
create or replace view public.loyalty_balances
with (security_invoker = true)
as
select
  lt.user_id,
  sum(lt.points)::integer as points,
  max(lt.created_at)      as last_activity_at
from public.loyalty_transactions lt
group by lt.user_id;

comment on view public.loyalty_balances is 'Solde de points par utilisateur (RLS de loyalty_transactions appliquée).';

-- ---------------------------------------------------------------------------
-- Notifications in-app
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (btrim(kind) <> ''),   -- order_status, back_in_stock…
  title      text not null check (btrim(title) <> ''),
  body       text,
  url        text,    -- lien relatif proposé (convention à aligner avec le front)
  data       jsonb,   -- données structurées (numéro de commande, slug produit…)
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_id_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;

-- ---------------------------------------------------------------------------
-- Abonnements Web Push
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint   text not null unique check (btrim(endpoint) <> ''),
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- ---------------------------------------------------------------------------
-- Alertes stock / prix. user_id NULL = visiteur (email ou téléphone obligatoire).
-- ---------------------------------------------------------------------------
create table if not exists public.stock_alerts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid default auth.uid() references public.profiles (id) on delete cascade,
  email       text check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone       text check (char_length(phone) <= 30),
  variant_id  uuid not null references public.product_variants (id) on delete cascade,
  kind        public.stock_alert_kind not null default 'back_in_stock',
  notified_at timestamptz,
  created_at  timestamptz not null default now(),
  constraint stock_alerts_contact_required
    check (user_id is not null or email is not null or phone is not null)
);

create index if not exists stock_alerts_user_id_idx on public.stock_alerts (user_id);
create index if not exists stock_alerts_pending_idx on public.stock_alerts (variant_id, kind) where notified_at is null;
-- pas de doublon d'alerte en attente pour un même utilisateur
create unique index if not exists stock_alerts_user_pending_key
  on public.stock_alerts (user_id, variant_id, kind) where user_id is not null and notified_at is null;

alter table public.stock_alerts enable row level security;

-- ---------------------------------------------------------------------------
-- Rappels de réachat (« il est temps de recommander »)
-- ---------------------------------------------------------------------------
create table if not exists public.repeat_reminders (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  variant_id       uuid not null references public.product_variants (id) on delete cascade,
  interval_days    integer not null check (interval_days between 1 and 365),
  next_reminder_at timestamptz not null,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint repeat_reminders_unique unique (user_id, variant_id)
);

create index if not exists repeat_reminders_variant_id_idx on public.repeat_reminders (variant_id);
create index if not exists repeat_reminders_due_idx on public.repeat_reminders (next_reminder_at) where is_active;

alter table public.repeat_reminders enable row level security;

-- ---------------------------------------------------------------------------
-- Newsletter (inscription via subscribe_newsletter : aucune lecture publique)
-- ---------------------------------------------------------------------------
create table if not exists public.newsletter_subscribers (
  id              uuid primary key default gen_random_uuid(),
  email           text not null check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  consent_at      timestamptz not null default now(),
  source          text,
  unsubscribed_at timestamptz,
  created_at      timestamptz not null default now()
);

-- unicité insensible à la casse
create unique index if not exists newsletter_subscribers_email_key on public.newsletter_subscribers (lower(email));

alter table public.newsletter_subscribers enable row level security;

-- ---------------------------------------------------------------------------
-- Triggers updated_at
-- ---------------------------------------------------------------------------
create or replace trigger set_updated_at before update on public.repeat_reminders
  for each row execute function public.set_updated_at();
