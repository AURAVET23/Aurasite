-- ============================================================================
-- Protections : formulaires publics, consentement, e-mails (revue de code du 31/12)
-- ----------------------------------------------------------------------------
--   1. Infolettre : un robot ne peut plus faire partir des centaines d'e-mails de confirmation.
--   2. Désabonnement : seul le titulaire de l'adresse peut l'annuler (lien reçu par e-mail, ou son compte).
--   3. Recherches : écriture par une fonction limitée, plus d'accès direct à la table ; conservées 90 jours.
--   4. Taille et nombre des données d'un compte bornés.
--   5. Alertes de stock : un compte ne peut plus faire écrire à une autre adresse ; pas d'alerte pour un article retiré
--      (elle attend, et part quand l'article ou la fiche revient).
--   6. E-mails : un incident d'envoi de quelques minutes ne fait plus perdre un message, ni partir deux fois le même.
--   7. Avis : nom figé au moment de l'avis, même si le compte change ou disparaît.
-- Les limites par connexion restent larges : en Tunisie, beaucoup de téléphones partagent la même adresse.
-- ============================================================================

-- Limites de ce fichier, modifiables sans nouvelle migration.
insert into public.settings (key, value, is_public, description) values
  ('newsletter.max_per_ip_per_hour',  '10',  false, 'Infolettre : demandes par connexion et par heure'),
  ('newsletter.max_per_hour',         '20',  false, 'Infolettre : e-mails de confirmation par heure, tout le site'),
  ('newsletter.max_per_day',          '60',  false, 'Infolettre : e-mails de confirmation par jour, tout le site'),
  ('search.max_per_ip_per_hour',      '120', false, 'Recherches notées par connexion et par heure'),
  ('search.max_per_hour',             '600', false, 'Recherches notées par heure, tout le site'),
  ('contact.max_per_account_per_day', '20',  false, 'Messages par compte et par jour')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 1 et 2. Infolettre et consentement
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
  v_ip    text;
  v_key   text;
begin
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform private.fail('invalid_email', 'Adresse e-mail invalide.');
  end if;

  -- Le client connecté qui inscrit sa propre adresse, déjà vérifiée, n'a pas à la confirmer une seconde fois.
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and lower(u.email) = v_email and u.email_confirmed_at is not null)
    into v_own;

  if not v_own then
    v_ip := private.client_ip();
    if v_ip is not null and private.rate_count('newsletter', v_ip, interval '1 hour')
                            >= private.setting_int('newsletter.max_per_ip_per_hour', 10) then
      perform private.fail('too_many_requests', 'Plusieurs inscriptions viennent d''être demandées. Réessayez dans une heure.');
    end if;
    -- Plafond des e-mails de confirmation, pour tout le site : la boîte d'envoi a une limite par jour, à garder pour les commandes.
    if private.rate_count('newsletter', '*', interval '1 hour') >= private.setting_int('newsletter.max_per_hour', 20)
       or private.rate_count('newsletter', '*', interval '1 day') >= private.setting_int('newsletter.max_per_day', 60) then
      perform private.fail('too_many_requests', 'Les inscriptions sont momentanément fermées. Réessayez un peu plus tard.');
    end if;
    if v_ip is not null then
      perform private.rate_add('newsletter', v_ip);
    end if;
  end if;

  insert into public.newsletter_subscribers (email, source, consent_at)
  values (v_email, nullif(left(btrim(coalesce(p_source, '')), 60), ''), now())
  on conflict ((lower(email))) do nothing;
  select * into v_sub from public.newsletter_subscribers s where lower(s.email) = v_email;

  if v_own then
    update public.newsletter_subscribers
       set confirmed_at = coalesce(confirmed_at, now()), unsubscribed_at = null, consent_at = now()
     where id = v_sub.id;
    update public.email_contacts set unsubscribed_at = null where email = v_email and unsubscribed_at is not null;
    update public.profiles set marketing_email = true where id = (select auth.uid()) and not marketing_email;
  elsif (v_sub.confirmed_at is null or v_sub.unsubscribed_at is not null
         or exists (select 1 from public.email_contacts c where c.email = v_email and c.unsubscribed_at is not null))
        and private.site_url() is not null then
    -- Rien ne change tant que le titulaire n'a pas cliqué : un désabonnement passé reste valable.
    -- Un e-mail par jour et par lien : après un désabonnement le lien change, on peut donc se réinscrire le jour même.
    v_key := 'newsletter:' || v_sub.id || ':' || to_char(now(), 'YYYYMMDD') || ':' || left(v_sub.token::text, 8);
    if not exists (select 1 from public.email_outbox e where e.dedupe_key = v_key) then
      perform private.rate_add('newsletter', '*');
    end if;
    perform private.queue_email(
      'newsletter_confirm', v_email, 'Confirmez votre inscription à nos conseils',
      jsonb_build_object('site_url', private.site_url(), 'confirm_path', '/infolettre/?confirmer=' || v_sub.token),
      null, v_key);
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
     set confirmed_at = coalesce(s.confirmed_at, now()), unsubscribed_at = null, consent_at = now()
   where s.token = p_token
  returning lower(s.email) into v_email;
  if v_email is null then
    perform private.fail('invalid_token', 'Ce lien de confirmation n''est plus valable. Inscrivez-vous de nouveau depuis le site.');
  end if;
  update public.email_contacts set unsubscribed_at = null where email = v_email;
  -- Même adresse qu'un compte vérifié : sa case « offres » dit la vérité.
  update public.profiles p set marketing_email = true
    from auth.users u where u.id = p.id and lower(u.email) = v_email and u.email_confirmed_at is not null and not p.marketing_email;
  return private.mask_email(v_email);
end;
$$;

create or replace function public.unsubscribe_email(p_token uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  -- Même ordre de verrous que la case « offres » du compte : le profil d'abord.
  perform 1 from public.email_contacts c join auth.users u on lower(u.email) = c.email join public.profiles p on p.id = u.id
   where c.token = p_token for no key update of p;
  update public.email_contacts c
     set unsubscribed_at = coalesce(c.unsubscribed_at, now())
   where c.token = p_token
  returning c.email into v_email;
  if v_email is null then
    perform private.fail('invalid_token', 'Ce lien de désabonnement n''est plus valable.');
  end if;
  update public.profiles p set marketing_email = false
    from auth.users u where u.id = p.id and lower(u.email) = v_email and p.marketing_email;
  -- Nouveau jeton : un ancien lien « Confirmer mon inscription » ne réabonne plus personne.
  update public.newsletter_subscribers set unsubscribed_at = now(), token = gen_random_uuid()
   where lower(email) = v_email and unsubscribed_at is null;
  update public.email_outbox set status = 'skipped', last_error = 'Désabonné avant l''envoi.'
   where to_email = v_email and category = 'marketing' and status in ('pending', 'failed');
  return private.mask_email(v_email);
end;
$$;

-- Inchangée, sauf l'ordre des verrous.
create or replace function public.resubscribe_email(p_token uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  perform 1 from public.email_contacts c join auth.users u on lower(u.email) = c.email join public.profiles p on p.id = u.id
   where c.token = p_token for no key update of p;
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

-- Personnes désabonnées avant cette migration : leur ancien lien de confirmation ne vaut plus rien.
update public.newsletter_subscribers s set token = gen_random_uuid()
 where s.unsubscribed_at is not null
   and not exists (select 1 from public.email_outbox e where e.kind = 'newsletter_confirm' and lower(e.to_email) = lower(s.email) and e.created_at > s.unsubscribed_at);

-- La case « offres par e-mail » du compte vaut pour l'adresse entière : la décocher arrête aussi l'infolettre,
-- la recocher soi-même (compte à l'adresse vérifiée) lève un ancien désabonnement. Rien à la création du compte :
-- l'adresse n'est pas encore vérifiée.
create or replace function private.profiles_marketing_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  select lower(u.email) into v_email from auth.users u where u.id = new.id and u.email_confirmed_at is not null;
  if v_email is null then
    return null;
  end if;
  if new.marketing_email then
    if (select auth.uid()) = new.id then
      update public.email_contacts set unsubscribed_at = null where email = v_email and unsubscribed_at is not null;
    end if;
  else
    perform private.email_contact(v_email);
    update public.email_contacts set unsubscribed_at = now() where email = v_email and unsubscribed_at is null;
    update public.newsletter_subscribers set unsubscribed_at = now(), token = gen_random_uuid()
     where lower(email) = v_email and unsubscribed_at is null;
    update public.email_outbox set status = 'skipped', last_error = 'Désabonné avant l''envoi.'
     where to_email = v_email and category = 'marketing' and status in ('pending', 'failed');
  end if;
  return null;
end;
$$;
revoke all on function private.profiles_marketing_sync() from public, anon, authenticated;
drop trigger if exists profiles_marketing_sync on public.profiles;
create trigger profiles_marketing_sync
  after update of marketing_email on public.profiles
  for each row when (old.marketing_email is distinct from new.marketing_email)
  execute function private.profiles_marketing_sync();

-- ---------------------------------------------------------------------------
-- 3. Recherches des visiteurs : une fonction limitée, sans message d'erreur (ce n'est qu'une statistique)
-- ---------------------------------------------------------------------------
drop policy if exists search_log_insert on public.search_log;
revoke insert on public.search_log from anon, authenticated;
revoke insert (query, results_count) on public.search_log from anon, authenticated;

create or replace function public.log_search(p_query text, p_results integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_query text := left(btrim(regexp_replace(coalesce(p_query, ''), '\s+', ' ', 'g')), 80);
  v_ip    text := private.client_ip();
begin
  if char_length(v_query) < 2
     or (v_ip is not null and private.rate_count('search', v_ip, interval '1 hour') >= private.setting_int('search.max_per_ip_per_hour', 120))
     or (select count(*) from public.search_log l where l.created_at > now() - interval '1 hour')
        >= private.setting_int('search.max_per_hour', 600) then
    return;
  end if;
  if v_ip is not null then
    perform private.rate_add('search', v_ip);
  end if;
  insert into public.search_log (query, results_count) values (v_query, greatest(0, least(coalesce(p_results, 0), 100000)));
end;
$$;
comment on function public.log_search(text, integer) is
  'Site : note une recherche et son nombre de résultats (page « Recherches » de l''administration). Limité par connexion et pour tout le site.';
revoke all on function public.log_search(text, integer) from public;
grant execute on function public.log_search(text, integer) to anon, authenticated;

create or replace function private.housekeeping()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_measures constant text[] := array['stock_seen_qty', 'stock_checked_at', 'stock_tried_at', 'stock_error', 'stock_fail_count', 'max_order_qty'];
  v_measures bigint := 0;
  v_old      bigint := 0;
  v_runs     bigint := 0;
  v_cron     bigint := 0;
  v_search   bigint := 0;
begin
  -- lignes qui ne décrivent qu'une mesure du relevé (enregistrées avant la correction du journal)
  delete from public.audit_log a
   where a.action = 'UPDATE' and jsonb_typeof(a.diff) = 'object'
     and not exists (select 1 from jsonb_object_keys(a.diff) as k where k <> all (c_measures));
  get diagnostics v_measures = row_count;

  delete from public.audit_log where created_at < now() - interval '365 days';
  get diagnostics v_old = row_count;

  delete from private.supplier_stock_runs where started_at < now() - interval '14 days';
  get diagnostics v_runs = row_count;

  -- la page « Recherches » montre 90 jours au plus
  delete from public.search_log where created_at < now() - interval '90 days';
  get diagnostics v_search = row_count;

  -- historique des tâches planifiées (une ligne par réveil) : deux jours suffisent pour un diagnostic
  if to_regclass('cron.job_run_details') is not null then
    execute $q$delete from cron.job_run_details where end_time < now() - interval '2 days'$q$;
    get diagnostics v_cron = row_count;
  end if;

  return jsonb_build_object('mesures', v_measures, 'journal_ancien', v_old, 'passages', v_runs, 'taches', v_cron, 'recherches', v_search);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Données d'un compte : tailles et nombres bornés (un compte ne peut pas remplir la base à lui seul)
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in select * from (values
    ('profiles',  'profiles_sizes',  'char_length(first_name) <= 80 and char_length(last_name) <= 80 and char_length(phone) <= 30'),
    ('addresses', 'addresses_sizes', 'char_length(label) <= 60 and char_length(full_name) <= 160 and char_length(phone) <= 30 and char_length(city) <= 80 and char_length(postal_code) <= 10 and char_length(street) <= 300 and char_length(notes) <= 500'),
    ('pets',      'pets_sizes',      'char_length(name) <= 60 and char_length(breed) <= 80 and char_length(food_preferences) <= 500 and char_length(special_needs) <= 500 and char_length(photo_path) <= 300'),
    ('carts',     'carts_size',      'jsonb_array_length(items) <= 60 and octet_length(items::text) <= 20000')
  ) as v(tbl, con, rule) loop
    execute format('alter table public.%I drop constraint if exists %I', r.tbl, r.con);
    -- « is not false » : un champ facultatif vide est accepté
    execute format('alter table public.%I add constraint %I check ((%s) is not false)', r.tbl, r.con, r.rule);
  end loop;
end $$;

create or replace function private.account_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max constant integer := tg_argv[0]::integer;
  v_n   integer;
begin
  execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into v_n using new.user_id;
  if v_n >= v_max then
    perform private.fail('too_many_items', format('Votre compte est limité à %s %s. Supprimez-en pour en ajouter.', v_max, tg_argv[1]));
  end if;
  return new;
end;
$$;
revoke all on function private.account_cap() from public, anon, authenticated;
create or replace trigger account_cap before insert on public.addresses        for each row execute function private.account_cap('30', 'adresses');
create or replace trigger account_cap before insert on public.pets             for each row execute function private.account_cap('30', 'animaux');
create or replace trigger account_cap before insert on public.favorites        for each row execute function private.account_cap('500', 'favoris');
create or replace trigger account_cap before insert on public.repeat_reminders for each row execute function private.account_cap('100', 'rappels');

create or replace function public.send_contact_message(p_name text, p_contact text, p_message text, p_topic text default 'question'::text, p_order_number text default NULL::text)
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
  -- Client connecté : une limite large par jour. Visiteur : limite par connexion, et un plafond général
  -- très large qui ne compte que les messages de visiteurs (il protège la base, pas l'équipe).
  if v_uid is not null then
    if (select count(*) from public.contact_messages m
         where m.user_id = v_uid and m.created_at > now() - interval '1 day')
       >= private.setting_int('contact.max_per_account_per_day', 20) then
      perform private.fail('too_many_messages', 'Vous nous avez déjà beaucoup écrit aujourd''hui. Nous vous répondons dès que possible.');
    end if;
  else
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

-- ---------------------------------------------------------------------------
-- 5. Alertes de stock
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
  if (select public.is_staff()) then
    return new;
  end if;
  if new.user_id is not null then
    -- Un compte est prévenu à sa propre adresse, jamais à une autre (son unicité par article a déjà sa règle).
    new.email := null;
    new.phone := null;
    if (select count(*) from public.stock_alerts a where a.user_id = new.user_id and a.notified_at is null) >= 100 then
      perform private.fail('too_many_alerts', 'Vous avez déjà beaucoup d''alertes en attente. Retirez-en depuis « Mes alertes » pour en ajouter.');
    end if;
    return new;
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

create or replace function private.serve_stock_alerts(p_variant public.product_variants)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product record;
  r         record;
  v_title   text := case when p_variant.availability in ('in_stock', 'consignment') then 'De retour en stock' else 'De nouveau disponible' end;
begin
  -- Fiche retirée du site : l'alerte attend, le lien ne mènerait nulle part.
  select p.id, p.name, p.slug into v_product from public.products p where p.id = p_variant.product_id and p.status = 'published';
  if not found then
    return;
  end if;

  for r in
    with due as (
      update public.stock_alerts sa
         set notified_at = now()
       where sa.variant_id = p_variant.id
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
      values (r.user_id, 'back_in_stock', v_title,
              v_product.name || ' – ' || p_variant.label || ' est de nouveau disponible.',
              '/p/' || v_product.slug || '/',
              jsonb_build_object('product_id', v_product.id, 'product_slug', v_product.slug,
                                 'variant_id', p_variant.id, 'sku', p_variant.sku));
    end if;
    perform private.queue_email(
      'back_in_stock', r.email,
      format('%s : %s', v_title, v_product.name),
      jsonb_build_object(
        'title', v_title,
        'product_name', v_product.name, 'variant_label', p_variant.label, 'price', p_variant.price_millimes,
        'product_path', '/p/' || v_product.slug || '/',
        'site_url', nullif(rtrim(private.setting('site.url') #>> '{}', '/'), '')),
      null, 'stock:' || r.id::text);
  end loop;
end;
$$;
revoke all on function private.serve_stock_alerts(public.product_variants) from public, anon, authenticated;

create or replace function private.notify_back_in_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.serve_stock_alerts(new);
  return null;
end;
$$;

-- Aussi quand un format retiré est remis en vente alors qu'il est disponible.
drop trigger if exists product_variants_back_in_stock on public.product_variants;
create trigger product_variants_back_in_stock
  after update of availability, is_active on public.product_variants
  for each row
  when (new.is_active and (
        (old.availability is distinct from new.availability
         and (new.availability = 'in_stock'
              or (new.availability in ('consignment', 'supplier', 'on_order')
                  and old.availability in ('unavailable', 'out_of_stock', 'discontinued'))))
        or (not old.is_active and new.availability in ('in_stock', 'consignment', 'supplier', 'on_order'))))
  execute function private.notify_back_in_stock();

-- Et quand une fiche retirée revient en ligne : ses articles ont pu être de nouveau disponibles entre-temps.
create or replace function private.products_republished()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.product_variants;
begin
  for v in
    select pv.* from public.product_variants pv
    where pv.product_id = new.id and pv.is_active and pv.availability in ('in_stock', 'consignment', 'supplier', 'on_order')
      and exists (select 1 from public.stock_alerts a where a.variant_id = pv.id and a.kind = 'back_in_stock' and a.notified_at is null)
  loop
    perform private.serve_stock_alerts(v);
  end loop;
  return null;
end;
$$;
revoke all on function private.products_republished() from public, anon, authenticated;
drop trigger if exists products_republished on public.products;
create trigger products_republished
  after update of status on public.products
  for each row when (new.status = 'published' and old.status is distinct from new.status)
  execute function private.products_republished();

-- ---------------------------------------------------------------------------
-- 6. File d'e-mails : heure du dernier essai, nouvelles tentatives espacées
-- ---------------------------------------------------------------------------
alter table public.email_outbox add column if not exists tried_at timestamptz;
comment on column public.email_outbox.tried_at is 'Dernière remise à la fonction d''envoi : espace les nouvelles tentatives et empêche un double envoi.';

-- Une seule règle, partagée par le réveil de la fonction d'envoi et par la prise d'un lot.
-- Échec : six essais, espacés de 10, 20, 30… minutes (une panne de messagerie dure rarement quelques secondes).
-- « En cours » depuis plus de 10 minutes : la fonction s'est arrêtée en route, le message est repris.
-- Les e-mails de connexion (auth_…) partent par un autre chemin : la file n'en garde que la trace, avec la cause d'un échec.
create or replace function private.email_ready(p public.email_outbox)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p.status = 'pending'
      or (p.attempts < 6 and p.kind !~ '^auth_' and (
            (p.status = 'failed' and coalesce(p.tried_at, p.created_at) < now() - make_interval(mins => 10 * p.attempts))
         or (p.status = 'sending' and coalesce(p.tried_at, p.created_at) < now() - interval '10 minutes')));
$$;
revoke all on function private.email_ready(public.email_outbox) from public, anon, authenticated;

create or replace function public.email_claim(p_limit integer default 20, p_transactional boolean default false, p_marketing boolean default false)
returns SETOF email_outbox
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
      and e.status in ('pending', 'failed', 'sending') and private.email_ready(e)
    -- commandes et alertes d'abord, puis confirmations d'infolettre, puis offres
    order by (e.category = 'transactional') desc, (e.kind = 'newsletter_confirm'), e.created_at
    limit greatest(1, least(coalesce(p_limit, 20), 50))
    for update skip locked
  )
  update public.email_outbox e
     set status = 'sending', attempts = e.attempts + 1, tried_at = now()
    from todo
   where e.id = todo.id
  returning e.*;
end;
$$;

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
    where e.status in ('pending', 'failed', 'sending') and private.email_ready(e)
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

-- ---------------------------------------------------------------------------
-- 7. Avis publiés : nom enregistré avec l'avis
-- ---------------------------------------------------------------------------
create or replace function public.product_reviews(p_ref text)
returns jsonb
language sql
stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'count', count(r.id),
    'average', round(avg(r.rating)::numeric, 1),
    'items', coalesce(jsonb_agg(jsonb_build_object(
        'rating', r.rating, 'title', r.title, 'body', r.body, 'date', r.created_at,
        'author', coalesce(nullif(btrim(r.author_name), ''), 'Client'))
      order by r.created_at desc) filter (where r.id is not null), '[]'::jsonb))
  from public.products p
  left join public.reviews r on r.product_id = p.id and r.status = 'approved'
  where p.ref = p_ref and p.status = 'published';
$$;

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
    select nullif(concat_ws(' ', nullif(btrim(pr.first_name), ''), upper(left(nullif(btrim(pr.last_name), ''), 1)) || '.'), '')
      into new.author_name
    from public.profiles pr
    where pr.id = new.user_id;
  end if;

  return new;
end;
$$;

-- Un visiteur ne lit que ce que la fiche montre : ni l'identifiant du compte, ni la ligne de commande.
revoke select on public.reviews from anon;
grant select (id, product_id, rating, title, body, status, author_name, created_at) on public.reviews to anon;

-- ---------------------------------------------------------------------------
-- Index manquants sur deux clés étrangères (signalés par le contrôle de la base)
-- ---------------------------------------------------------------------------
create index if not exists price_drop_events_variant_id_idx on private.price_drop_events (variant_id);
create index if not exists email_campaigns_created_by_idx on public.email_campaigns (created_by);
