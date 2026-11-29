-- ============================================================================
-- AURA PET SHOP — E-mails automatiques
-- ----------------------------------------------------------------------------
-- Principe : la base ne « sait » pas envoyer un e-mail. Elle dépose chaque message à
-- envoyer dans une file d'attente (email_outbox) ; la fonction Edge « send-emails »
-- vient la vider (SMTP de la boutique). Tant que l'envoi n'est pas configuré, les
-- messages sont marqués « non envoyé » : rien ne part plus tard par surprise.
--
--   commande reçue ............ client (s'il a donné un e-mail) + équipe
--   commande confirmée, prête à retirer, expédiée, livrée, annulée,
--   en attente de réapprovisionnement .......... client
--   retour en stock ........... personnes ayant demandé à être prévenues par e-mail
--
-- Aucun e-mail publicitaire ici : uniquement le suivi de commande et les alertes demandées.
-- Migration ré-exécutable.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. File d'attente
-- ---------------------------------------------------------------------------
create table if not exists public.email_outbox (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in (
               'order_received', 'order_confirmed', 'order_awaiting_supplier', 'order_ready',
               'order_shipped', 'order_delivered', 'order_cancelled',
               'staff_new_order', 'back_in_stock', 'test')),
  to_email   text not null check (char_length(to_email) <= 254 and to_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject    text not null check (btrim(subject) <> ''),
  payload    jsonb not null default '{}'::jsonb,   -- données du modèle (figées au moment du dépôt)
  order_id   uuid references public.orders (id) on delete cascade,
  dedupe_key text unique,                           -- empêche d'envoyer deux fois le même message
  status     text not null default 'pending'
             check (status in ('pending', 'sending', 'sent', 'failed', 'skipped', 'expired')),
  attempts   smallint not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);

comment on table public.email_outbox is
  'PRIVÉ (staff) : e-mails transactionnels à envoyer / envoyés. Alimentée par triggers, vidée par la fonction Edge send-emails.';
comment on column public.email_outbox.status is
  'pending = à envoyer ; sending = en cours ; sent ; failed = échec (réessayé 3 fois) ; skipped = envoi non configuré ; expired = trop ancien pour être envoyé.';

create index if not exists email_outbox_todo_idx on public.email_outbox (created_at) where status in ('pending', 'sending', 'failed');
create index if not exists email_outbox_created_at_idx on public.email_outbox (created_at desc);
create index if not exists email_outbox_order_id_idx on public.email_outbox (order_id);

alter table public.email_outbox enable row level security;

drop policy if exists email_outbox_staff_select on public.email_outbox;
create policy email_outbox_staff_select on public.email_outbox
  for select to authenticated
  using ((select public.is_staff()));
-- Aucune politique d'écriture : seuls les triggers (security definer) et service_role écrivent.

revoke all on public.email_outbox from public, anon, authenticated;
grant select on public.email_outbox to authenticated;
grant all on public.email_outbox to service_role;

-- ---------------------------------------------------------------------------
-- 2. Réglages (valeurs à renseigner dans l'administration)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, is_public, description) values
  ('notifications.staff_email', 'null'::jsonb, false,
   'Adresse e-mail de l''équipe qui reçoit chaque nouvelle commande (null = pas d''e-mail à l''équipe).'),
  ('site.url', 'null'::jsonb, true,
   'Adresse publique du site (ex. https://www.exemple.tn), utilisée pour les liens dans les e-mails. À CONFIRMER.'),
  ('emails.endpoint', 'null'::jsonb, false,
   'Technique : adresse de la fonction d''envoi (…/functions/v1/send-emails). null = pas d''appel automatique.'),
  ('emails.endpoint_key', 'null'::jsonb, false,
   'Technique : clé publique (publishable) du projet, utilisée pour appeler la fonction d''envoi.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Dépôt d'un e-mail
-- ---------------------------------------------------------------------------
create or replace function private.queue_email(
  p_kind text, p_to text, p_subject text, p_payload jsonb,
  p_order_id uuid default null, p_dedupe text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_to text := lower(btrim(coalesce(p_to, '')));
begin
  -- Une adresse absente ou mal formée ne doit jamais faire échouer une commande.
  if v_to = '' or char_length(v_to) > 254 or v_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return;
  end if;
  insert into public.email_outbox (kind, to_email, subject, payload, order_id, dedupe_key)
  values (p_kind, v_to, p_subject, coalesce(p_payload, '{}'::jsonb), p_order_id, p_dedupe)
  on conflict (dedupe_key) do nothing;
end;
$$;

-- Données d'une commande pour les modèles d'e-mail (jamais de coût ni de donnée fournisseur).
create or replace function private.order_email_payload(p_order_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'number', o.number,
    'first_name', o.customer_first_name,
    'last_name', o.customer_last_name,
    'phone', o.phone,
    'email', o.email,
    'delivery_method', o.delivery_method,
    'payment_method', o.payment_method,
    'governorate', g.name,
    'city', o.city,
    'address', o.address,
    'notes', o.notes,
    'subtotal', o.subtotal_millimes,
    'discount', o.discount_millimes,
    'shipping', o.shipping_millimes,          -- null = frais à confirmer
    'total', o.total_millimes,
    'promo_code', o.promo_code,
    'tracking_number', o.tracking_number,
    'carrier', o.carrier,
    'is_account', o.user_id is not null,
    'pickup_location', private.setting('pickup.location') #>> '{}',
    'shop_phone', private.setting('contact.phone') #>> '{}',
    'shop_whatsapp', private.setting('contact.whatsapp') #>> '{}',
    'site_url', nullif(rtrim(private.setting('site.url') #>> '{}', '/'), ''),
    'track_path', '/suivi-commande/?n=' || o.number || '&t=' || o.public_token,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', i.name, 'label', i.variant_label, 'qty', i.quantity,
               'unit', i.unit_price_millimes, 'total', i.total_millimes) order by i.position, i.created_at)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  left join public.governorates g on g.id = o.governorate_id
  where o.id = p_order_id;
$$;

-- ---------------------------------------------------------------------------
-- 4. Commandes : un e-mail à chaque étape utile au client
-- ---------------------------------------------------------------------------
create or replace function private.queue_order_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order   public.orders%rowtype;
  v_kind    text;
  v_subject text;
  v_payload jsonb;
  v_staff   text;
begin
  select * into v_order from public.orders o where o.id = new.order_id;
  if not found or v_order.is_test then
    return null;
  end if;

  v_kind := case new.status
    when 'new'               then 'order_received'
    when 'confirmed'         then 'order_confirmed'
    when 'awaiting_supplier' then 'order_awaiting_supplier'
    when 'ready_to_ship'     then case when v_order.delivery_method = 'pickup' then 'order_ready' end
    when 'shipped'           then 'order_shipped'
    when 'delivered'         then 'order_delivered'
    when 'cancelled'         then 'order_cancelled'
  end;
  if v_kind is null then
    return null;   -- étapes internes : pas d'e-mail (le client les voit dans son suivi)
  end if;

  v_payload := private.order_email_payload(v_order.id) || jsonb_build_object('note', new.note);

  if v_order.email is not null then
    v_subject := case v_kind
      when 'order_received'          then format('Nous avons bien reçu votre commande %s', v_order.number)
      when 'order_confirmed'         then format('Votre commande %s est confirmée', v_order.number)
      when 'order_awaiting_supplier' then format('Votre commande %s : un article arrive bientôt', v_order.number)
      when 'order_ready'             then format('Votre commande %s est prête à être retirée', v_order.number)
      when 'order_shipped'           then format('Votre commande %s est en route', v_order.number)
      when 'order_delivered'         then case when v_order.delivery_method = 'pickup'
                                            then format('Commande %s retirée : merci !', v_order.number)
                                            else format('Commande %s livrée : merci !', v_order.number) end
      when 'order_cancelled'         then format('Votre commande %s a été annulée', v_order.number)
    end;
    perform private.queue_email(v_kind, v_order.email, v_subject, v_payload, v_order.id,
                                v_order.id::text || ':' || v_kind);
  end if;

  if new.status = 'new' then
    v_staff := private.setting('notifications.staff_email') #>> '{}';
    if v_staff is not null then
      perform private.queue_email(
        'staff_new_order', v_staff,
        format('Nouvelle commande %s — %s %s — %s', v_order.number, v_order.customer_first_name,
               v_order.customer_last_name, private.format_tnd(v_order.total_millimes)),
        v_payload, v_order.id, v_order.id::text || ':staff_new_order');
    end if;
  end if;

  return null;
end;
$$;

create or replace trigger order_status_history_emails
  after insert on public.order_status_history
  for each row
  execute function private.queue_order_emails();

-- ---------------------------------------------------------------------------
-- 5. Retour en stock : notification dans le compte ET e-mail
--    (remplace la version précédente : lien de la fiche corrigé, visiteurs prévenus par e-mail)
-- ---------------------------------------------------------------------------
create or replace function private.notify_back_in_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product record;
  r         record;
begin
  select p.id, p.name, p.slug into v_product from public.products p where p.id = new.product_id;

  for r in
    with due as (
      update public.stock_alerts sa
         set notified_at = now()
       where sa.variant_id = new.id
         and sa.kind = 'back_in_stock'
         and sa.notified_at is null
         and (sa.user_id is not null or sa.email is not null)   -- téléphone seul : à traiter par l'équipe
      returning sa.id, sa.user_id, sa.email
    )
    select d.id, d.user_id, coalesce(d.email, u.email) as email
    from due d
    left join auth.users u on u.id = d.user_id
  loop
    if r.user_id is not null then
      insert into public.notifications (user_id, kind, title, body, url, data)
      values (r.user_id, 'back_in_stock', 'De retour en stock',
              v_product.name || ' – ' || new.label || ' est de nouveau disponible.',
              '/p/' || v_product.slug || '/',
              jsonb_build_object('product_id', v_product.id, 'product_slug', v_product.slug,
                                 'variant_id', new.id, 'sku', new.sku));
    end if;
    perform private.queue_email(
      'back_in_stock', r.email,
      format('De retour en stock : %s', v_product.name),
      jsonb_build_object(
        'product_name', v_product.name, 'variant_label', new.label, 'price', new.price_millimes,
        'product_path', '/p/' || v_product.slug || '/',
        'site_url', nullif(rtrim(private.setting('site.url') #>> '{}', '/'), '')),
      null, 'stock:' || r.id::text);
  end loop;

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Fonctions réservées à la fonction Edge (service_role)
-- ---------------------------------------------------------------------------
-- Prend un lot de messages à envoyer. p_configured = false (identifiants SMTP absents) :
-- les messages en attente sont marqués « non envoyé » et rien n'est renvoyé.
create or replace function public.email_claim(p_limit integer default 20, p_configured boolean default true)
returns setof public.email_outbox
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Un message de suivi vieux de plus de 12 h n'a plus de sens : on ne l'envoie pas.
  update public.email_outbox e
     set status = 'expired', last_error = 'Trop ancien pour être envoyé (plus de 12 h).'
   where e.status in ('pending', 'failed', 'sending')
     and e.created_at < now() - interval '12 hours';

  if not coalesce(p_configured, false) then
    update public.email_outbox e
       set status = 'skipped', last_error = 'Envoi non configuré (identifiants de messagerie absents).'
     where e.status in ('pending', 'failed');
    return;
  end if;

  return query
  with todo as (
    select e.id
    from public.email_outbox e
    where e.status = 'pending'
       or (e.status = 'failed' and e.attempts < 3)
       or (e.status = 'sending' and e.attempts < 3 and e.created_at < now() - interval '10 minutes')
    order by e.created_at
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
comment on function public.email_claim(integer, boolean) is
  'Fonction Edge uniquement (service_role) : réserve un lot d''e-mails à envoyer.';

create or replace function public.email_mark(p_id uuid, p_ok boolean, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.email_outbox e
     set status     = case when p_ok then 'sent' else 'failed' end,
         sent_at    = case when p_ok then now() else e.sent_at end,
         last_error = case when p_ok then null else left(coalesce(p_error, 'Erreur inconnue'), 500) end
   where e.id = p_id and e.status = 'sending';
$$;
comment on function public.email_mark(uuid, boolean, text) is
  'Fonction Edge uniquement (service_role) : résultat de l''envoi d''un e-mail.';

revoke all on function public.email_claim(integer, boolean) from public, anon, authenticated;
revoke all on function public.email_mark(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.email_claim(integer, boolean) to service_role;
grant execute on function public.email_mark(uuid, boolean, text) to service_role;

-- ---------------------------------------------------------------------------
-- 7. Administration : e-mail d'essai
-- ---------------------------------------------------------------------------
create or replace function public.send_test_email()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_to text := private.setting('notifications.staff_email') #>> '{}';
begin
  if not public.is_staff() then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  if v_to is null or btrim(v_to) = '' then
    perform private.fail('staff_email_missing', 'Renseignez d''abord l''adresse e-mail de l''équipe.');
  end if;
  perform private.queue_email(
    'test', v_to, 'AURA PET SHOP : e-mail d''essai',
    jsonb_build_object('site_url', nullif(rtrim(private.setting('site.url') #>> '{}', '/'), '')),
    null, null);
  return lower(btrim(v_to));
end;
$$;
comment on function public.send_test_email() is
  'RPC équipe : dépose un e-mail d''essai à l''adresse de l''équipe (notifications.staff_email).';

revoke all on function public.send_test_email() from public, anon;
grant execute on function public.send_test_email() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8. Réveil de la fonction d'envoi
--    À chaque dépôt (et toutes les 10 minutes s'il reste des messages), la base appelle
--    la fonction Edge par pg_net. Sans pg_net ou sans adresse configurée : aucun appel.
-- ---------------------------------------------------------------------------
create or replace function private.kick_email_sender()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := private.setting('emails.endpoint') #>> '{}';
  v_key text := private.setting('emails.endpoint_key') #>> '{}';
begin
  if v_url is null or v_key is null or to_regproc('net.http_post') is null then
    return;
  end if;
  if not exists (
    select 1 from public.email_outbox e
    where e.status = 'pending' or (e.status in ('failed', 'sending') and e.attempts < 3)
  ) then
    return;
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3)'
    using v_url,
          jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key),   -- clé publique : en-tête apikey uniquement
          '{}'::jsonb;
exception when others then
  -- L'envoi d'un e-mail ne doit jamais faire échouer une commande.
  raise warning 'kick_email_sender : %', sqlerrm;
end;
$$;

create or replace function private.email_outbox_kick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.kick_email_sender();
  return null;
end;
$$;

create or replace trigger email_outbox_kick
  after insert on public.email_outbox
  for each statement
  execute function private.email_outbox_kick();

-- Fonctions internes : aucun appel direct (elles ne servent qu'aux triggers et aux RPC ci-dessus).
revoke all on function private.queue_email(text, text, text, jsonb, uuid, text) from public, anon, authenticated;
revoke all on function private.order_email_payload(uuid) from public, anon, authenticated;
revoke all on function private.queue_order_emails() from public, anon, authenticated;
revoke all on function private.notify_back_in_stock() from public, anon, authenticated;
revoke all on function private.kick_email_sender() from public, anon, authenticated;
revoke all on function private.email_outbox_kick() from public, anon, authenticated;
grant execute on all routines in schema private to service_role;

-- Relance périodique (pg_cron), uniquement là où l'extension existe (projet Supabase).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'aura-emails';
    perform cron.schedule('aura-emails', '*/10 * * * *', 'select private.kick_email_sender()');
  end if;
end $$;
