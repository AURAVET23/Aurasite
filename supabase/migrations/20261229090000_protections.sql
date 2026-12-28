-- ============================================================================
-- Protections contre les abus (lot 2 de l'analyse du projet)
-- ----------------------------------------------------------------------------
-- 1. Numéro de commande non devinable (6 caractères tirés au hasard à la place du compteur).
-- 2. Suivi « numéro + téléphone » : nombre d'essais manqués limité.
-- 3. Commandes de visiteurs : pas d'adresse de site dans le nom ou l'adresse, plafond par e-mail
--    et par connexion ; en cas d'afflux anormal la commande est gardée, marquée « à vérifier »,
--    et n'envoie aucun e-mail automatique.
-- 4. Alertes « retour en stock » des visiteurs : pas de doublon, plafonds.
-- 5. Formulaire de contact : limite par connexion au lieu d'un plafond commun à tout le monde ;
--    un client connecté n'est jamais refusé.
-- Rien ici ne modifie une commande existante. Les plafonds sont réglables dans public.settings.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Outils communs
-- ---------------------------------------------------------------------------
-- Journal court des gestes à limiter. La clé est le téléphone essayé ou une empreinte de
-- l'adresse de connexion (jamais l'adresse elle-même). Vidé au bout d'un jour.
create table if not exists private.rate_events (
  kind text not null,
  key  text not null,
  at   timestamptz not null default now()
);
create index if not exists rate_events_lookup_idx on private.rate_events (kind, key, at);
create index if not exists rate_events_at_idx on private.rate_events (at);
alter table private.rate_events enable row level security;
revoke all on table private.rate_events from public, anon, authenticated;

comment on table private.rate_events is
  'PRIVÉ : essais récents à limiter (suivi, commandes, alertes, contact). Empreintes seulement, purge à 24 h.';

-- Empreinte de la connexion du visiteur, d'après les en-têtes transmis par l'API (NULL hors API).
create or replace function private.client_ip()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  h json;
  v text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return null;
  end;
  if h is null then
    return null;
  end if;
  v := nullif(btrim(coalesce(
         nullif(btrim(h ->> 'cf-connecting-ip'), ''),
         nullif(btrim(h ->> 'x-real-ip'), ''),
         split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1))), '');
  if v is null then
    return null;
  end if;
  return encode(sha256(convert_to(v, 'UTF8')), 'hex');
end;
$$;

create or replace function private.rate_count(p_kind text, p_key text, p_window interval)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from private.rate_events e
  where e.kind = p_kind and e.key = p_key and e.at > now() - p_window;
$$;

create or replace function private.rate_add(p_kind text, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.rate_events e where e.at < now() - interval '1 day';
  insert into private.rate_events (kind, key) values (p_kind, p_key);
end;
$$;

-- Réglage entier, avec une valeur par défaut quand il est absent ou « à confirmer ».
create or replace function private.setting_int(p_key text, p_default integer)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::numeric::integer end
       from public.settings s where s.key = p_key),
    p_default);
$$;

insert into public.settings (key, value, is_public, description) values
  ('orders.max_per_email_per_hour', '3'::jsonb, false,
   'Anti-abus : nombre maximal de commandes de visiteurs avec la même adresse e-mail, par heure.'),
  ('orders.max_per_ip_per_hour', '30'::jsonb, false,
   'Anti-abus : nombre maximal de commandes de visiteurs depuis une même connexion, par heure.'),
  ('orders.review_above_per_hour', '60'::jsonb, false,
   'Anti-abus : au-delà de ce nombre de commandes par heure, les suivantes sont gardées « à vérifier », sans e-mail automatique.'),
  ('tracking.max_failures_per_hour', '10'::jsonb, false,
   'Anti-abus : essais manqués de suivi « numéro + téléphone » tolérés par heure.'),
  ('stock_alerts.max_pending_per_contact', '20'::jsonb, false,
   'Anti-abus : alertes « retour en stock » en attente pour une même adresse ou un même numéro (visiteurs).'),
  ('stock_alerts.max_pending_per_variant', '200'::jsonb, false,
   'Anti-abus : alertes de visiteurs en attente pour un même article.'),
  ('stock_alerts.max_per_ip_per_hour', '30'::jsonb, false,
   'Anti-abus : alertes déposées depuis une même connexion, par heure.'),
  ('contact.max_per_ip_per_hour', '10'::jsonb, false,
   'Anti-abus : messages de contact de visiteurs depuis une même connexion, par heure.'),
  ('contact.max_guest_per_hour', '300'::jsonb, false,
   'Anti-abus : plafond général des messages de visiteurs par heure (les clients connectés ne sont jamais refusés).')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 1. Numéro de commande : AP-AAMMJJ-XXXXXX, six caractères tirés au hasard
-- ---------------------------------------------------------------------------
-- L'ancien compteur permettait de deviner les numéros voisins (et de compter les commandes du jour).
-- Alphabet sans 0, 1, I ni O : aucun caractère ne se confond à la lecture ou au téléphone.
create or replace function private.next_order_number()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_day  text := to_char(now() at time zone 'Africa/Tunis', 'YYMMDD');
  v_rand bytea;
  v_num  text;
begin
  loop
    v_rand := uuid_send(gen_random_uuid());   -- les six premiers octets sont entièrement aléatoires
    v_num := 'AP-' || v_day || '-';
    for i in 0..5 loop
      v_num := v_num || substr(c_alphabet, 1 + (get_byte(v_rand, i) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.orders o where o.number = v_num);
  end loop;
  return v_num;
end;
$$;

comment on column public.orders.number is
  'Numéro de commande AP-AAMMJJ-XXXXXX (date de Tunis + six caractères aléatoires). Les commandes antérieures gardent leur numéro à compteur.';

-- ---------------------------------------------------------------------------
-- 2. Suivi par numéro + téléphone : essais manqués limités
-- ---------------------------------------------------------------------------
create or replace function public.get_order_tracking_by_phone(p_number text, p_phone text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_phone  text := private.normalize_tn_phone(p_phone);
  v_ip     text := private.client_ip();
  v_max    integer := private.setting_int('tracking.max_failures_per_hour', 10);
  v_result jsonb;
begin
  if v_phone is null then
    return null;
  end if;
  if private.rate_count('track_fail_phone', v_phone, interval '1 hour') >= v_max
     or (v_ip is not null and private.rate_count('track_fail_ip', v_ip, interval '1 hour') >= v_max) then
    perform private.fail('too_many_attempts',
      'Trop d''essais. Réessayez dans une heure, ou ouvrez le lien de suivi reçu par e-mail.');
  end if;

  select public.get_order_tracking(o.number, o.public_token) into v_result
  from public.orders o
  where o.number = upper(btrim(p_number)) and o.phone = v_phone;

  if v_result is null then
    perform private.rate_add('track_fail_phone', v_phone);
    if v_ip is not null then
      perform private.rate_add('track_fail_ip', v_ip);
    end if;
  end if;
  return v_result;
end;
$$;

comment on function public.get_order_tracking_by_phone(text, text) is
  'RPC : suivi d''une commande à partir de son numéro et du téléphone de commande. Essais manqués limités par heure.';

revoke all on function public.get_order_tracking_by_phone(text, text) from public;
grant execute on function public.get_order_tracking_by_phone(text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Commandes : garde-fous à l'enregistrement
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists needs_review boolean not null default false;

comment on column public.orders.needs_review is
  'Vrai quand la commande est arrivée pendant un afflux anormal : à vérifier par l''équipe, aucun e-mail automatique à la réception.';

create or replace function private.orders_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ip text;
  v_n  integer;
begin
  -- L'équipe (commande saisie à la clinique ou par WhatsApp, commande de test) n'est pas limitée.
  if new.is_test or (select public.is_staff()) then
    return new;
  end if;

  -- Un nom ou une adresse ne contient pas d'adresse de site : ces champs sont repris dans les e-mails.
  if concat_ws(' ', new.customer_first_name, new.customer_last_name, new.city, new.address)
       ~* '(https?:|://|www\.)' then
    perform private.fail('invalid_text',
      'Le nom, la ville et l''adresse ne peuvent pas contenir d''adresse de site internet.');
  end if;

  if new.email is not null then
    select count(*) into v_n from public.orders o
    where o.email = new.email and o.created_at > now() - interval '1 hour';
    if v_n >= private.setting_int('orders.max_per_email_per_hour', 3) then
      perform private.fail('too_many_orders',
        'Trop de commandes récentes avec cette adresse e-mail. Merci de réessayer plus tard ou de nous contacter.');
    end if;
  end if;

  v_ip := private.client_ip();
  if v_ip is not null then
    if private.rate_count('order', v_ip, interval '1 hour') >= private.setting_int('orders.max_per_ip_per_hour', 30) then
      perform private.fail('too_many_orders',
        'Trop de commandes récentes depuis cette connexion. Merci de réessayer plus tard ou de nous contacter.');
    end if;
    perform private.rate_add('order', v_ip);
  end if;

  -- Afflux anormal : la commande est gardée (un vrai client n'est jamais refusé), mais elle attend une vérification.
  select count(*) into v_n from public.orders o
  where not o.is_test and o.created_at > now() - interval '1 hour';
  if v_n >= private.setting_int('orders.review_above_per_hour', 60) then
    new.needs_review := true;
  end if;
  return new;
end;
$$;

create or replace trigger orders_guard
  before insert on public.orders
  for each row
  execute function private.orders_guard();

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
  -- Commande reçue pendant un afflux anormal : elle attend la vérification de l'équipe, aucun e-mail automatique.
  if v_order.needs_review and new.status = 'new' then
    return null;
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

-- ---------------------------------------------------------------------------
-- 4. Alertes « retour en stock » des visiteurs : ni doublon, ni envoi en masse
-- ---------------------------------------------------------------------------
create or replace function private.stock_alerts_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ip text;
begin
  if new.user_id is not null or (select public.is_staff()) then
    return new;   -- les comptes ont déjà leur propre règle d'unicité
  end if;
  new.email := nullif(lower(btrim(new.email)), '');
  new.phone := nullif(btrim(new.phone), '');

  -- Même alerte déjà en attente : rien à ajouter, et rien à signaler au visiteur.
  if exists (
       select 1 from public.stock_alerts a
       where a.user_id is null and a.notified_at is null
         and a.variant_id = new.variant_id and a.kind = new.kind
         and ((new.email is not null and a.email = new.email) or (new.phone is not null and a.phone = new.phone))) then
    return null;
  end if;

  if (select count(*) from public.stock_alerts a
       where a.user_id is null and a.notified_at is null
         and ((new.email is not null and a.email = new.email) or (new.phone is not null and a.phone = new.phone)))
     >= private.setting_int('stock_alerts.max_pending_per_contact', 20) then
    perform private.fail('too_many_alerts', 'Vous avez déjà beaucoup d''alertes en attente. Nous vous prévenons dès qu''un article revient.');
  end if;
  if (select count(*) from public.stock_alerts a
       where a.user_id is null and a.notified_at is null and a.variant_id = new.variant_id)
     >= private.setting_int('stock_alerts.max_pending_per_variant', 200) then
    perform private.fail('too_many_alerts', 'Les alertes sont complètes pour cet article. Contactez-nous pour être prévenu.');
  end if;

  v_ip := private.client_ip();
  if v_ip is not null then
    if private.rate_count('stock_alert', v_ip, interval '1 hour') >= private.setting_int('stock_alerts.max_per_ip_per_hour', 30) then
      perform private.fail('too_many_alerts', 'Trop d''alertes déposées en peu de temps. Réessayez plus tard.');
    end if;
    perform private.rate_add('stock_alert', v_ip);
  end if;
  return new;
end;
$$;

create or replace trigger stock_alerts_guard
  before insert on public.stock_alerts
  for each row
  execute function private.stock_alerts_guard();

-- ---------------------------------------------------------------------------
-- 5. Formulaire de contact : limite par connexion, client connecté jamais refusé
-- ---------------------------------------------------------------------------
create or replace function public.send_contact_message(
  p_name text,
  p_contact text,
  p_message text,
  p_topic text default 'question',
  p_order_number text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_name    text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_contact text := btrim(coalesce(p_contact, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_topic   text := coalesce(nullif(btrim(coalesce(p_topic, '')), ''), 'question');
  v_number  text := nullif(upper(btrim(coalesce(p_order_number, ''))), '');
  v_phone   text;
  v_email   text;
  v_id      uuid;
  v_staff   text;
  v_site    text;
  v_ip      text := private.client_ip();
begin
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    perform private.fail('invalid_name', 'Indiquez votre nom.');
  end if;
  if char_length(v_message) < 10 then
    perform private.fail('message_too_short', 'Votre message est trop court pour que nous puissions y répondre.');
  end if;
  if char_length(v_message) > 2000 then
    perform private.fail('message_too_long', 'Votre message dépasse 2 000 caractères.');
  end if;
  if v_topic not in ('question', 'commande', 'produit', 'autre') then
    v_topic := 'autre';
  end if;
  if v_number is not null and char_length(v_number) > 24 then
    v_number := left(v_number, 24);
  end if;

  -- Un moyen de répondre : e-mail ou téléphone tunisien.
  if position('@' in v_contact) > 0 then
    v_email := lower(v_contact);
    if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      perform private.fail('invalid_contact', 'Cette adresse e-mail semble incomplète.');
    end if;
  else
    v_phone := private.normalize_tn_phone(v_contact);
    if v_phone is null then
      perform private.fail('invalid_contact', 'Indiquez un numéro tunisien à 8 chiffres ou une adresse e-mail pour la réponse.');
    end if;
  end if;

  -- Garde-fous contre l'envoi en rafale : par expéditeur, puis pour l'ensemble du site.
  if (select count(*) from public.contact_messages m
       where m.created_at > now() - interval '10 minutes'
         and ((v_phone is not null and m.phone = v_phone) or (v_email is not null and m.email = v_email))) >= 3 then
    perform private.fail('too_many_messages', 'Vous venez de nous écrire plusieurs fois. Nous vous répondons dès que possible.');
  end if;
  -- Un client connecté n'est jamais refusé. Pour un visiteur : limite par connexion, et un plafond général
  -- très large qui ne compte que les messages de visiteurs (il protège la base, pas l'équipe).
  if v_uid is null then
    if v_ip is not null then
      if private.rate_count('contact', v_ip, interval '1 hour') >= private.setting_int('contact.max_per_ip_per_hour', 10) then
        perform private.fail('too_many_messages', 'Vous venez de nous écrire plusieurs fois. Nous vous répondons dès que possible.');
      end if;
      perform private.rate_add('contact', v_ip);
    end if;
    if (select count(*) from public.contact_messages m
         where m.user_id is null and m.created_at > now() - interval '1 hour')
       >= private.setting_int('contact.max_guest_per_hour', 300) then
      perform private.fail('contact_busy', 'Le formulaire est momentanément indisponible. Réessayez dans un moment.');
    end if;
  end if;

  insert into public.contact_messages (name, phone, email, topic, order_number, message, user_id)
  values (v_name, v_phone, v_email, v_topic, v_number, v_message, v_uid)
  returning id into v_id;

  -- L'équipe reçoit un e-mail par message, sauf en cas d'afflux : au-delà de 10 messages en un quart d'heure,
  -- les suivants restent visibles dans l'administration sans remplir la boîte de réception.
  v_staff := private.setting('notifications.staff_email') #>> '{}';
  if v_staff is not null
     and (select count(*) from public.contact_messages m where m.created_at > now() - interval '15 minutes') <= 10 then
    v_site := nullif(rtrim(private.setting('site.url') #>> '{}', '/'), '');
    perform private.queue_email(
      'staff_notice', v_staff,
      format('Nouveau message de %s', v_name),
      jsonb_build_object(
        'title', 'Nouveau message reçu',
        'intro', 'Un client a écrit depuis la page « Nous contacter ».',
        'rows', jsonb_build_array(
          jsonb_build_array('Nom', v_name),
          jsonb_build_array('Réponse', coalesce(v_phone, v_email)),
          jsonb_build_array('Sujet', case v_topic when 'commande' then 'Une commande' when 'produit' then 'Un produit'
                                                  when 'question' then 'Une question' else 'Autre' end),
          jsonb_build_array('Commande', coalesce(v_number, '—'))),
        'message', v_message,
        'site_url', v_site,
        'admin_path', '/admin/messages/'),
      null, 'contact:' || v_id::text);
  end if;
end;
$$;

revoke all on function public.send_contact_message(text, text, text, text, text) from public;
grant execute on function public.send_contact_message(text, text, text, text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Droits : les outils du schéma private ne s'appellent pas depuis l'API
-- ---------------------------------------------------------------------------
revoke all on function private.client_ip() from public, anon, authenticated;
revoke all on function private.rate_count(text, text, interval) from public, anon, authenticated;
revoke all on function private.rate_add(text, text) from public, anon, authenticated;
revoke all on function private.setting_int(text, integer) from public, anon, authenticated;
revoke all on function private.orders_guard() from public, anon, authenticated;
revoke all on function private.stock_alerts_guard() from public, anon, authenticated;
grant execute on function private.client_ip() to service_role;
grant execute on function private.rate_count(text, text, interval) to service_role;
grant execute on function private.rate_add(text, text) to service_role;
grant execute on function private.setting_int(text, integer) to service_role;
