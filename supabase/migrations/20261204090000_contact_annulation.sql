-- ============================================================================
-- AURA PET SHOP — messages de contact et annulation par le client
-- ----------------------------------------------------------------------------
-- 1. Le formulaire « Nous contacter » dépose un message que l'équipe lit dans
--    l'administration. Rien n'est lisible par un visiteur : dépôt par RPC seulement.
-- 2. Le client peut annuler lui-même une commande tant que l'équipe ne l'a pas
--    confirmée (états « new » et « pending_confirmation »). Au-delà, il contacte
--    la boutique : un colis peut déjà être commandé chez le fournisseur.
-- 3. L'équipe est prévenue par e-mail dans les deux cas (si son adresse est réglée).
-- Migration ré-exécutable.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Messages de contact
-- ---------------------------------------------------------------------------
create table if not exists public.contact_messages (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  name         text not null check (char_length(name) between 2 and 80),
  phone        text check (phone is null or phone ~ '^\+216[0-9]{8}$'),
  email        text check (email is null or (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  topic        text not null default 'question' check (topic in ('question', 'commande', 'produit', 'autre')),
  order_number text check (order_number is null or char_length(order_number) <= 24),
  message      text not null check (char_length(message) between 10 and 2000),
  user_id      uuid references public.profiles (id) on delete set null,
  status       text not null default 'new' check (status in ('new', 'answered', 'archived')),
  staff_note   text check (staff_note is null or char_length(staff_note) <= 500),
  handled_at   timestamptz,
  handled_by   uuid references auth.users (id) on delete set null,
  constraint contact_messages_reply_required check (phone is not null or email is not null)
);

comment on table public.contact_messages is
  'PRIVÉ (staff) : messages déposés depuis la page « Nous contacter ». Dépôt par la RPC send_contact_message uniquement.';

create index if not exists contact_messages_status_idx on public.contact_messages (status, created_at desc);
create index if not exists contact_messages_user_id_idx on public.contact_messages (user_id);
create index if not exists contact_messages_handled_by_idx on public.contact_messages (handled_by);

alter table public.contact_messages enable row level security;

drop policy if exists contact_messages_staff_select on public.contact_messages;
create policy contact_messages_staff_select on public.contact_messages
  for select to authenticated
  using ((select public.is_staff()));

drop policy if exists contact_messages_staff_update on public.contact_messages;
create policy contact_messages_staff_update on public.contact_messages
  for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

revoke all on public.contact_messages from public, anon, authenticated;
grant all on public.contact_messages to service_role;
grant select on public.contact_messages to authenticated;
grant update (status, staff_note, handled_at, handled_by) on public.contact_messages to authenticated;

-- ---------------------------------------------------------------------------
-- 2. E-mail d'information à l'équipe (message reçu, commande annulée par le client)
-- ---------------------------------------------------------------------------
alter table public.email_outbox drop constraint if exists email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check check (kind in (
  'order_received', 'order_confirmed', 'order_awaiting_supplier', 'order_ready',
  'order_shipped', 'order_delivered', 'order_cancelled',
  'staff_new_order', 'staff_notice', 'back_in_stock', 'test',
  'auth_signup', 'auth_recovery', 'auth_email_change', 'auth_other',
  'newsletter_confirm', 'review_request',
  'welcome', 'cart_reminder', 'reorder_reminder', 'price_drop', 'winback', 'pet_birthday', 'campaign'));

-- ---------------------------------------------------------------------------
-- 3. Dépôt d'un message de contact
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
  if (select count(*) from public.contact_messages m where m.created_at > now() - interval '1 hour') >= 120 then
    perform private.fail('contact_busy', 'Le formulaire est momentanément indisponible. Réessayez dans un moment.');
  end if;

  insert into public.contact_messages (name, phone, email, topic, order_number, message, user_id)
  values (v_name, v_phone, v_email, v_topic, v_number, v_message, v_uid)
  returning id into v_id;

  v_staff := private.setting('notifications.staff_email') #>> '{}';
  if v_staff is not null then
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

comment on function public.send_contact_message(text, text, text, text, text) is
  'RPC : dépose un message de contact (nom, e-mail ou téléphone pour la réponse, message). L''équipe le lit dans l''administration.';

revoke all on function public.send_contact_message(text, text, text, text, text) from public;
grant execute on function public.send_contact_message(text, text, text, text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Annulation d'une commande par son client
-- ---------------------------------------------------------------------------
-- Le client est reconnu par son compte, par le jeton du lien de suivi ou par le
-- téléphone de la commande (comme pour le suivi). Renvoie le suivi à jour.
create or replace function public.cancel_my_order(p_number text, p_key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_number text := upper(btrim(coalesce(p_number, '')));
  v_key    text := btrim(coalesce(p_key, ''));
  v_phone  text := private.normalize_tn_phone(v_key);
  v_order  public.orders%rowtype;
  v_staff  text;
begin
  select * into v_order from public.orders o where o.number = v_number for update;
  -- Même réponse que la commande soit inconnue ou que la clé soit fausse : rien ne fuit.
  if not found or not (
       (v_uid is not null and v_order.user_id = v_uid)
       or (v_key <> '' and v_order.public_token::text = lower(v_key))
       or (v_phone is not null and v_order.phone = v_phone)) then
    perform private.fail('order_not_found', 'Aucune commande ne correspond à ces informations.');
  end if;

  if v_order.status = 'cancelled' then
    return public.get_order_tracking(v_order.number, v_order.public_token);   -- déjà fait : sans effet
  end if;
  if v_order.status not in ('new', 'pending_confirmation') then
    perform private.fail('order_not_cancellable',
      'Cette commande est déjà confirmée : contactez-nous pour l''annuler.');
  end if;

  update public.orders o set status = 'cancelled', cancelled_at = now() where o.id = v_order.id;
  -- L'historique déclenche l'e-mail « commande annulée » envoyé au client.
  insert into public.order_status_history (order_id, status, note, changed_by)
  values (v_order.id, 'cancelled', 'Annulée par le client', v_uid);

  if v_order.promo_code_id is not null then
    update public.promo_codes pc set used_count = greatest(pc.used_count - 1, 0) where pc.id = v_order.promo_code_id;
  end if;

  if v_order.user_id is not null then
    insert into public.notifications (user_id, kind, title, body, url, data)
    values (v_order.user_id, 'order_status', format('Commande %s : annulée', v_order.number),
            'Vous avez annulé cette commande. Vous n''avez rien à payer.', '/compte/commandes/',
            jsonb_build_object('order_id', v_order.id, 'order_number', v_order.number, 'status', 'cancelled'));
  end if;

  if not v_order.is_test then
    v_staff := private.setting('notifications.staff_email') #>> '{}';
    if v_staff is not null then
      perform private.queue_email(
        'staff_notice', v_staff,
        format('Commande %s annulée par le client', v_order.number),
        jsonb_build_object(
          'title', format('Commande %s annulée', v_order.number),
          'intro', 'Le client a annulé cette commande avant sa confirmation. Il n''y a plus rien à préparer.',
          'rows', jsonb_build_array(
            jsonb_build_array('Client', v_order.customer_first_name || ' ' || v_order.customer_last_name),
            jsonb_build_array('Téléphone', v_order.phone),
            jsonb_build_array('Montant', private.format_tnd(v_order.total_millimes))),
          'site_url', nullif(rtrim(private.setting('site.url') #>> '{}', '/'), ''),
          'admin_path', '/admin/commandes/'),
        v_order.id, v_order.id::text || ':staff_cancelled');
    end if;
  end if;

  return public.get_order_tracking(v_order.number, v_order.public_token);
end;
$$;

comment on function public.cancel_my_order(text, text) is
  'RPC : le client annule sa commande tant qu''elle n''est pas confirmée (compte, jeton de suivi ou téléphone).';

revoke all on function public.cancel_my_order(text, text) from public;
grant execute on function public.cancel_my_order(text, text) to anon, authenticated, service_role;
