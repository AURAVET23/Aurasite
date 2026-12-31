-- Tests des corrections issues de la revue de code du 31/12 (local). Transaction annulée à la fin : la base reste propre.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e1', 'cliente-rv@test.tn', '{"first_name":"Salma","last_name":"Ben Amor"}'),
  ('00000000-0000-4000-8000-0000000000e2', 'autre-rv@test.tn', '{"first_name":"Karim","last_name":"Zouari","marketing_email":"true"}'),
  ('00000000-0000-4000-8000-0000000000e3', 'employe-rv@test.tn', '{"first_name":"Employe","last_name":"R"}'),
  ('00000000-0000-4000-8000-0000000000e4', 'gestion-rv@test.tn', '{"first_name":"Gestion","last_name":"R"}'),
  ('00000000-0000-4000-8000-0000000000e5', 'admin-rv@test.tn', '{"first_name":"Admin","last_name":"R"}');
insert into public.staff (user_id, role) values
  ('00000000-0000-4000-8000-0000000000e3', 'support'), ('00000000-0000-4000-8000-0000000000e4', 'manager'),
  ('00000000-0000-4000-8000-0000000000e5', 'admin');
update public.settings set value = '"https://www.exemple.tn"'::jsonb where key = 'site.url';
-- Aide : la requête vient de cette adresse de connexion (comme derrière Supabase).
create function pg_temp.depuis(p_ip text) returns void language sql as
  $$ select set_config('request.headers', case when p_ip is null then '' else json_build_object('x-real-ip', p_ip)::text end, true) $$;
-- Aide : le texte français d'un refus.
create function pg_temp.refus(p_sql text) returns text language plpgsql as $$
declare v text; h text; begin
  execute p_sql;
  return 'accepté';
exception when others then
  get stacked diagnostics v = message_text, h = pg_exception_hint;
  return v || case when h <> '' then ' [' || h || ']' else '' end;
end $$;

-- 1. Renvoi après une coupure : jamais deux commandes, et la base dit si la demande avait changé ----------
do $$ declare a jsonb; b jsonb; p jsonb := '{"idempotency_key":"a1111111-2222-4333-8444-555555555555","first_name":"Ida","last_name":"Coupure","phone":"25 111 333","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}'; begin
  perform test.login();
  a := public.create_order(p);
  perform test.ok(not (a ->> 'already_created')::boolean and not (a ->> 'changed')::boolean, 'premier envoi : commande créée');
  b := public.create_order(p);
  perform test.ok(b ->> 'number' = a ->> 'number' and (b ->> 'already_created')::boolean and not (b ->> 'changed')::boolean, 'même demande renvoyée : même commande, rien n''a changé');
  b := public.create_order(p || '{"phone":"+216 25.111.333","first_name":" Ida ","notes":"","email":null}');
  perform test.ok(not (b ->> 'changed')::boolean, 'autre écriture du même numéro, espaces, champs vides : ce n''est pas un changement');
  b := public.create_order(p || '{"items":[{"sku":"AURA-0006-01","quantity":3}]}');
  perform test.ok(b ->> 'number' = a ->> 'number' and (b ->> 'changed')::boolean and (b ->> 'total_millimes')::int = (a ->> 'total_millimes')::int, 'panier modifié entre les deux envois : signalé, la commande enregistrée ne bouge pas');
  b := public.create_order(p || '{"last_name":"Autre"}');
  perform test.ok((b ->> 'changed')::boolean, 'nom modifié : signalé');
  -- le contrôle du total ne s'applique pas à une commande déjà enregistrée
  b := public.create_order(p || '{"expected_total_millimes":1}');
  perform test.ok(b ->> 'number' = a ->> 'number' and not (b ->> 'changed')::boolean, 'renvoi avec un autre total attendu : la commande existante est rendue');
  reset role;
  perform test.ok((select count(*) from public.orders where phone = '+21625111333') = 1, 'une seule commande enregistrée');
  perform test.expect_error($q$select public.create_order('[]')$q$, 'invalid_payload');
end $$;

-- 2. Le client confirme un montant : s'il a bougé, rien n'est enregistré et le nouveau total est annoncé -----
do $$ declare q jsonb; r jsonb; t text; p jsonb := '{"first_name":"Mona","last_name":"Total","phone":"25111444","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":2}]}'; begin
  perform test.login();
  q := public.quote_cart('[{"sku":"AURA-0006-01","quantity":2}]'::jsonb, 'pickup', null, null);
  reset role;
  update public.product_variants set price_millimes = price_millimes + 1500 where sku = 'AURA-0006-01';
  perform test.login();
  t := format('select public.create_order(%L::jsonb)', p || jsonb_build_object('expected_total_millimes', q -> 'total_millimes'));
  perform test.expect_error(t, 'total_changed');
  perform test.ok(pg_temp.refus(t) ~ '^Le total a changé : il est maintenant de 39,000 DT.*\[39000\]$', 'nouveau total annoncé en français et transmis au site : ' || pg_temp.refus(t));
  reset role;
  perform test.ok((select count(*) from public.orders where phone = '+21625111444') = 0, 'rien n''est enregistré');
  perform test.login();
  r := public.create_order(p || '{"expected_total_millimes":39000}');
  perform test.ok((r ->> 'total_millimes')::int = 39000, 'total confirmé : commande créée');
  r := public.create_order(p);
  perform test.ok((r ->> 'total_millimes')::int = 39000, 'sans total attendu (ancienne page ouverte) : la commande passe toujours');
  reset role;
  update public.product_variants set price_millimes = price_millimes - 1500 where sku = 'AURA-0006-01';
end $$;

-- 3. Livraison offerte par un code : tenue aussi pour un colis volumineux ----------------------------------
do $$ declare q jsonb; r jsonb; oid uuid; gros text; begin
  insert into public.promo_codes (code, kind, value) values ('PORTRV', 'free_shipping', 0);
  select pv.sku into gros from public.product_variants pv join public.products p on p.id = pv.product_id
   where p.shipping_class = 'bulky' and pv.weight_g is null and pv.availability = 'on_order' and pv.is_active order by pv.sku limit 1;
  perform test.login();
  q := public.quote_cart(jsonb_build_array(jsonb_build_object('sku', gros, 'quantity', 1)), 'delivery', 16::smallint, null);
  perform test.ok(q ->> 'shipping_millimes' is null and (q ->> 'shipping_to_confirm')::boolean, 'sans code : frais d''un volumineux à confirmer');
  q := public.quote_cart(jsonb_build_array(jsonb_build_object('sku', gros, 'quantity', 1)), 'delivery', 16::smallint, 'portrv');
  perform test.ok((q ->> 'shipping_millimes')::int = 0 and not (q ->> 'shipping_to_confirm')::boolean and (q ->> 'total_millimes') = (q ->> 'subtotal_millimes')
                  and not exists (select 1 from jsonb_array_elements(q -> 'messages') m where m ->> 'code' = 'shipping_to_confirm'), 'avec le code : 0 DT, rien à confirmer');
  r := public.create_order(jsonb_build_object('first_name', 'Port', 'last_name', 'Offert', 'phone', '25111555', 'delivery_method', 'delivery', 'governorate_id', 16,
         'city', 'Hammamet', 'address', '3 rue des Essais', 'promo_code', 'PORTRV', 'items', jsonb_build_array(jsonb_build_object('sku', gros, 'quantity', 1))));
  reset role;
  select id into oid from public.orders where number = r ->> 'number';
  perform test.ok((select shipping_millimes = 0 from public.orders where id = oid), 'commande enregistrée avec la livraison à 0');
  perform test.login('00000000-0000-4000-8000-0000000000e4');
  perform test.expect_error(format('select public.set_order_shipping(%L, 9000)', oid), 'free_shipping_code');
  perform test.ok(pg_temp.refus(format('select public.set_order_shipping(%L, 9000)', oid)) ~ 'PORTRV', 'le refus nomme le code');
  perform public.set_order_shipping(oid, 0);
  reset role;
end $$;

-- 4. Commande de test : administrateur seulement -------------------------------------------------------------
do $$ declare r jsonb; oid uuid; p text := '{"first_name":"Essai","last_name":"R","phone":"25111666","delivery_method":"pickup","is_test":true,"items":[{"sku":"AURA-0006-01","quantity":1}]}'; begin
  perform test.login('00000000-0000-4000-8000-0000000000e4');
  perform test.expect_error(format('select public.create_order(%L::jsonb)', p), 'forbidden_is_test');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000e5');
  r := public.create_order(p::jsonb);
  reset role;
  select id into oid from public.orders where number = r ->> 'number';
  perform test.ok((select is_test from public.orders where id = oid), 'un administrateur crée une commande de test');
  for i in 3..4 loop   -- employé, gestionnaire
    perform test.login(('00000000-0000-4000-8000-0000000000e' || i)::uuid);
    perform test.expect_error(format('select public.set_order_test(%L, false)', oid), '42501');
    perform test.expect_error(format('update public.orders set is_test = false where id = %L', oid), '42501');
    reset role;
  end loop;
  perform test.login();
  perform test.expect_error(format('select public.set_order_test(%L, false)', oid), '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000e5');
  perform test.expect_error(format('update public.orders set is_test = false where id = %L', oid), '42501');
  perform test.ok(not public.set_order_test(oid, false) and public.set_order_test(oid, true), 'un administrateur la remet parmi les vraies, et inversement');
  perform test.expect_error($q$select public.set_order_test('00000000-0000-4000-8000-00000000dead', true)$q$, 'order_not_found');
  update public.orders set tracking_number = 'ESSAI-1' where id = oid;
  reset role;
  perform test.ok((select tracking_number = 'ESSAI-1' from public.orders where id = oid), 'le numéro de suivi reste modifiable');
end $$;

-- 5. Refus d'un changement d'état : en français, sans nom technique -----------------------------------------
do $$ declare r jsonb; oid uuid; m text; begin
  perform test.login();
  r := public.create_order('{"first_name":"Etat","last_name":"R","phone":"25111777","delivery_method":"delivery","governorate_id":16,"city":"Hammamet","address":"4 rue des Essais","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  reset role;
  select id into oid from public.orders where number = r ->> 'number';
  perform test.login('00000000-0000-4000-8000-0000000000e3');
  m := pg_temp.refus(format('select public.set_order_status(%L, ''delivered'', null)', oid));
  perform test.ok(m ~ 'à l''état « Commande reçue » : elle ne peut pas passer à « Livrée »', 'refus lisible : ' || m);
  perform public.set_order_status(oid, 'pending_confirmation', null);
  perform public.set_order_status(oid, 'confirmed', null);
  perform public.set_order_status(oid, 'preparing', null);
  perform public.set_order_status(oid, 'ready_to_ship', null);
  m := pg_temp.refus(format('select public.set_order_status(%L, ''delivered'', null)', oid));
  perform test.ok(m ~ 'd''abord passer à « Expédiée »' and m !~ 'shipped|delivered', 'livraison : l''étape manquante est nommée en français');
  reset role;
end $$;

-- 6. Infolettre : limites par connexion et pour tout le site --------------------------------------------------
do $$ begin
  delete from private.rate_events;
  perform pg_temp.depuis('41.230.0.1');
  perform test.login();
  for i in 1..10 loop perform public.subscribe_newsletter('rafale' || i || '@exemple.tn', 'essai'); end loop;
  perform test.expect_error($q$select public.subscribe_newsletter('rafale11@exemple.tn', 'essai')$q$, 'too_many_requests');
  perform pg_temp.depuis('41.230.0.2');
  for i in 11..20 loop perform public.subscribe_newsletter('rafale' || i || '@exemple.tn', 'essai'); end loop;
  perform pg_temp.depuis('41.230.0.3');
  perform test.expect_error($q$select public.subscribe_newsletter('rafale21@exemple.tn', 'essai')$q$, 'too_many_requests');
  reset role;
  perform test.ok((select count(*) from public.email_outbox where kind = 'newsletter_confirm') = 20, '20 e-mails de confirmation par heure au plus, quel que soit le nombre de connexions');
  update private.rate_events set at = at - interval '2 hours';
  insert into private.rate_events (kind, key, at) select 'newsletter', '*', now() - interval '3 hours' from generate_series(1, 40);
  perform test.login();
  perform test.expect_error($q$select public.subscribe_newsletter('rafale22@exemple.tn', 'essai')$q$, 'too_many_requests');
  reset role;
  -- le client connecté qui inscrit sa propre adresse n'est pas concerné
  perform test.login('00000000-0000-4000-8000-0000000000e1');
  perform test.ok(public.subscribe_newsletter('Cliente-RV@test.tn', 'compte'), 'client connecté, sa propre adresse : jamais refusé');
  perform test.expect_error($q$select public.subscribe_newsletter('quelquun@exemple.tn', 'compte')$q$, 'too_many_requests');
  reset role;
  perform test.ok(private.has_marketing_consent('cliente-rv@test.tn') and (select marketing_email from public.profiles where id = '00000000-0000-4000-8000-0000000000e1'), 'inscrit d''office, et la case de son compte suit');
  -- seuls les e-mails qui partent comptent dans le plafond : 25 demandes pour une adresse déjà confirmée ne ferment rien
  delete from private.rate_events; delete from public.email_outbox;
  insert into public.newsletter_subscribers (email, consent_at, confirmed_at) values ('fidele@exemple.tn', now(), now());
  perform test.login();
  for i in 1..25 loop perform pg_temp.depuis('41.230.1.' || i); perform public.subscribe_newsletter('fidele@exemple.tn', 'essai'); end loop;
  perform test.ok(public.subscribe_newsletter('nouvelle@exemple.tn', 'essai') and public.subscribe_newsletter('nouvelle@exemple.tn', 'essai'), 'le visiteur suivant est accepté');
  reset role;
  perform test.ok((select array_agg(to_email) from public.email_outbox) = array['nouvelle@exemple.tn'] and private.rate_count('newsletter', '*', interval '1 hour') = 1, 'un seul e-mail parti, un seul compté');
  -- le plafond se règle sans nouvelle migration
  perform test.login('00000000-0000-4000-8000-0000000000e5');
  perform public.set_setting('newsletter.max_per_hour', '1');
  perform test.login();
  perform test.expect_error($q$select public.subscribe_newsletter('derniere@exemple.tn', 'essai')$q$, 'too_many_requests');
  reset role;
  update public.settings set value = '20'::jsonb where key = 'newsletter.max_per_hour';
  perform pg_temp.depuis(null);
  delete from private.rate_events; delete from public.newsletter_subscribers; delete from public.email_outbox;
  update public.profiles set marketing_email = false where id = '00000000-0000-4000-8000-0000000000e1';
end $$;

-- 7. Désabonnement : personne d'autre ne peut l'annuler -------------------------------------------------------
do $$ declare t0 uuid := gen_random_uuid(); t1 uuid; t2 uuid; c uuid; begin
  reset role;
  delete from public.email_outbox; delete from public.newsletter_subscribers; delete from public.email_contacts where email = 'lectrice@exemple.tn';
  insert into public.newsletter_subscribers (email, token, consent_at, confirmed_at) values ('lectrice@exemple.tn', t0, now(), now());
  c := (private.email_contact('lectrice@exemple.tn')).token;
  perform test.ok(private.has_marketing_consent('lectrice@exemple.tn'), 'abonnée');
  perform test.login();
  perform public.unsubscribe_email(c);
  perform public.subscribe_newsletter('lectrice@exemple.tn', 'un inconnu');
  perform test.expect_error(format('select public.confirm_newsletter(%L)', t0), 'invalid_token');
  reset role;
  perform test.ok(not private.has_marketing_consent('lectrice@exemple.tn')
                  and (select unsubscribed_at is not null from public.newsletter_subscribers where email = 'lectrice@exemple.tn')
                  and (select unsubscribed_at is not null from public.email_contacts where email = 'lectrice@exemple.tn'), 'désabonnée puis inscrite par un inconnu : toujours désabonnée');
  select token into t1 from public.newsletter_subscribers where email = 'lectrice@exemple.tn';
  perform test.ok(t1 <> t0 and (select payload ->> 'confirm_path' from public.email_outbox where kind = 'newsletter_confirm' and to_email = 'lectrice@exemple.tn') = '/infolettre/?confirmer=' || t1,
                  'l''ancien lien ne vaut plus rien, un nouveau lien part à la titulaire');
  perform test.login();
  perform public.confirm_newsletter(t1);
  reset role;
  perform test.ok(private.has_marketing_consent('lectrice@exemple.tn'), 'la titulaire confirme : réabonnée');
  -- désabonnée puis réinscrite le même jour : le nouveau lien part quand même
  perform test.login();
  perform public.unsubscribe_email(c);
  perform public.subscribe_newsletter('lectrice@exemple.tn', 'essai');
  perform public.subscribe_newsletter('lectrice@exemple.tn', 'essai');
  perform test.expect_error(format('select public.confirm_newsletter(%L)', t1), 'invalid_token');
  reset role;
  select token into t2 from public.newsletter_subscribers where email = 'lectrice@exemple.tn';
  perform test.ok((select array_agg(payload ->> 'confirm_path') from public.email_outbox where kind = 'newsletter_confirm' and to_email = 'lectrice@exemple.tn' and payload ->> 'confirm_path' <> '/infolettre/?confirmer=' || t1)
                  = array['/infolettre/?confirmer=' || t2], 'réinscription le jour même : un nouvel e-mail, un seul');
  perform test.login();
  perform public.confirm_newsletter(t2);
  reset role;
  perform test.ok(private.has_marketing_consent('lectrice@exemple.tn'), 'et son lien réabonne');
  delete from public.email_outbox;
end $$;

-- 8. Case « offres » du compte --------------------------------------------------------------------------------
do $$ begin
  reset role;
  perform private.queue_marketing('winback', 'autre-rv@test.tn', null, 'En attente', '{}', 'rv1', 0);
  perform test.login('00000000-0000-4000-8000-0000000000e2');
  update public.profiles set marketing_email = false where id = '00000000-0000-4000-8000-0000000000e2';
  reset role;
  perform test.ok((select status = 'skipped' from public.email_outbox where dedupe_key = 'rv1') and not private.has_marketing_consent('autre-rv@test.tn'), 'case décochée : l''offre en attente ne part pas');
  perform test.login('00000000-0000-4000-8000-0000000000e2');
  update public.profiles set marketing_email = true where id = '00000000-0000-4000-8000-0000000000e2';
  reset role;
  perform test.ok(private.has_marketing_consent('autre-rv@test.tn'), 'recochée par le titulaire : l''accord revient');
  -- un compte créé avec l'adresse d'une personne désabonnée, sans la vérifier, ne lève rien
  update public.email_contacts set unsubscribed_at = now() where email = 'lectrice@exemple.tn';
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ('00000000-0000-4000-8000-0000000000e9', 'lectrice@exemple.tn', null, '{"marketing_email":"true"}');
  update auth.users set email_confirmed_at = null where id = '00000000-0000-4000-8000-0000000000e9';
  perform test.ok((select unsubscribed_at is not null from public.email_contacts where email = 'lectrice@exemple.tn') and not private.has_marketing_consent('lectrice@exemple.tn'), 'compte non vérifié à son adresse : toujours désabonnée');
  delete from public.email_outbox;
end $$;

-- 9. Recherches : fonction limitée, plus d'écriture directe ---------------------------------------------------
do $$ declare r jsonb; begin
  reset role;
  delete from private.rate_events; delete from public.search_log;
  update public.settings set value = '3'::jsonb where key = 'search.max_per_ip_per_hour';
  if not found then insert into public.settings (key, value, is_public, description) values ('search.max_per_ip_per_hour', '3', false, 'essai'); end if;
  perform pg_temp.depuis('41.230.0.9');
  perform test.login();
  perform test.expect_error($q$insert into public.search_log (query, results_count) values ('direct', 1)$q$, '42501');
  perform public.log_search('  litière   chat ', 5);
  perform public.log_search('x', 5);          -- trop court : ignoré
  perform public.log_search(null, 5);
  perform public.log_search(repeat('a', 300), -4);
  perform public.log_search('croquettes');
  perform public.log_search('une de trop', 1);  -- limite atteinte : ignorée sans erreur
  reset role;
  perform test.ok((select array_agg(query order by char_length(query)) from public.search_log) = array['croquettes', 'litière chat', repeat('a', 80)], 'trois recherches gardées, nettoyées et coupées à 80 caractères');
  perform test.ok((select min(results_count) from public.search_log) = 0, 'nombre de résultats jamais négatif');
  perform test.login('00000000-0000-4000-8000-0000000000e1');
  perform test.expect_error($q$insert into public.search_log (query, results_count) values ('direct', 1)$q$, '42501');
  reset role;
  update public.search_log set created_at = now() - interval '91 days' where query = 'croquettes';
  r := private.housekeeping();
  perform test.ok((r ->> 'recherches')::int = 1 and (select count(*) from public.search_log) = 2, 'ménage : recherches de plus de 90 jours retirées');
  perform pg_temp.depuis(null);
end $$;

-- 10. Données d'un compte : tailles et nombres bornés ---------------------------------------------------------
do $$ begin
  perform test.login('00000000-0000-4000-8000-0000000000e1');
  perform test.expect_error($q$update public.profiles set first_name = repeat('a', 81) where id = '00000000-0000-4000-8000-0000000000e1'$q$, '23514');
  perform test.expect_error($q$insert into public.addresses (full_name, phone, governorate_id, city, street) values ('S', '20111222', 16, 'Hammamet', repeat('r', 301))$q$, '23514');
  perform test.expect_error($q$insert into public.pets (name, species) values (repeat('m', 61), 'chat')$q$, '23514');
  perform test.expect_error($q$insert into public.carts (items) select jsonb_agg(jsonb_build_object('sku', 'AURA-' || i, 'qty', 1)) from generate_series(1, 61) i$q$, '23514');
  insert into public.addresses (full_name, phone, governorate_id, city, street) select 'Salma', '20111222', 16, 'Hammamet', 'rue ' || i from generate_series(1, 30) i;
  perform test.expect_error($q$insert into public.addresses (full_name, phone, governorate_id, city, street) values ('Salma', '20111222', 16, 'Hammamet', 'rue 31')$q$, 'too_many_items');
  update public.addresses set city = 'Nabeul' where street = 'rue 1';
  delete from public.addresses where street = 'rue 2';
  insert into public.addresses (full_name, phone, governorate_id, city, street) values ('Salma', '20111222', 16, 'Hammamet', 'rue 31');
  perform test.expect_error($q$insert into public.pets (name, species) select 'Chat ' || i, 'chat' from generate_series(1, 31) i$q$, 'too_many_items');
  insert into public.pets (name, species) values ('Mimi', 'chat');
  insert into public.favorites (product_id) select id from public.products order by ref limit 60;
  reset role;
  perform test.ok((select count(*) from public.addresses where user_id = '00000000-0000-4000-8000-0000000000e1') = 30 and (select count(*) from public.pets where user_id = '00000000-0000-4000-8000-0000000000e1') = 1, 'plafond : on modifie et on remplace, on ne dépasse pas');
end $$;

-- 11. Messages d'un compte : limite large par jour --------------------------------------------------------------
do $$ begin
  insert into public.contact_messages (name, email, topic, message, user_id, created_at)
    select 'Salma', 'cliente-rv@test.tn', 'question', 'Bonjour, une question', '00000000-0000-4000-8000-0000000000e1', now() - interval '3 hours' from generate_series(1, 19);
  perform test.login('00000000-0000-4000-8000-0000000000e1');
  perform public.send_contact_message('Salma', 'cliente-rv@test.tn', 'Encore une question pour vous');
  perform test.expect_error($q$select public.send_contact_message('Salma', 'cliente-rv@test.tn', 'Et une dernière question')$q$, 'too_many_messages');
  reset role;
  delete from public.email_outbox;
end $$;

-- 12. Alertes de stock ------------------------------------------------------------------------------------------
do $$ declare vid uuid; pid uuid; begin
  select id, product_id into vid, pid from public.product_variants where sku = 'AURA-0006-02';
  update public.product_variants set availability = 'out_of_stock' where id = vid;
  perform test.login('00000000-0000-4000-8000-0000000000e1');
  insert into public.stock_alerts (variant_id, kind, email, phone) values (vid, 'back_in_stock', 'victime@exemple.tn', '20999999');
  reset role;
  perform test.ok((select email is null and phone is null from public.stock_alerts where user_id = '00000000-0000-4000-8000-0000000000e1'), 'alerte d''un compte : jamais vers une autre adresse');
  update public.products set status = 'archived' where id = pid;
  update public.product_variants set availability = 'supplier' where id = vid;
  perform test.ok((select notified_at is null from public.stock_alerts where variant_id = vid) and (select count(*) from public.email_outbox) = 0, 'fiche retirée du site : l''alerte attend');
  update public.products set status = 'published' where id = pid;
  perform test.ok((select notified_at is not null from public.stock_alerts where variant_id = vid)
                  and (select array_agg(to_email) from public.email_outbox where kind = 'back_in_stock') = array['cliente-rv@test.tn'], 'fiche remise en ligne : l''article est revenu entre-temps, le client est prévenu');
  update public.products set status = 'archived' where id = pid;
  update public.products set status = 'published' where id = pid;
  perform test.ok((select count(*) from public.email_outbox) = 1, 'une seule fois');
  delete from public.email_outbox; delete from public.stock_alerts where variant_id = vid;
  update public.product_variants set is_active = false, availability = 'out_of_stock' where id = vid;
  perform test.login('00000000-0000-4000-8000-0000000000e1');
  insert into public.stock_alerts (variant_id, kind) values (vid, 'back_in_stock');
  reset role;
  update public.product_variants set availability = 'supplier' where id = vid;
  perform test.ok((select notified_at is null from public.stock_alerts where variant_id = vid), 'format retiré de la vente : l''alerte attend');
  update public.product_variants set is_active = true where id = vid;
  perform test.ok((select notified_at is not null from public.stock_alerts where variant_id = vid)
                  and (select array_agg(to_email) from public.email_outbox where kind = 'back_in_stock') = array['cliente-rv@test.tn'], 'format remis en vente : le client est prévenu, à sa propre adresse');
  delete from public.email_outbox;
end $$;

-- 13. File d'e-mails : reprise d'un envoi interrompu, commandes avant les confirmations d'infolettre -------------
do $$ declare a uuid; ids uuid[]; begin
  insert into public.email_outbox (kind, to_email, subject, created_at) values ('newsletter_confirm', 'a@exemple.tn', 'Infolettre', now() - interval '2 hours');
  insert into public.email_outbox (kind, to_email, subject, created_at) values ('order_received', 'b@exemple.tn', 'Commande', now() - interval '1 minute') returning id into a;
  set local role service_role;
  perform test.ok((select kind from public.email_claim(1, true)) = 'order_received', 'la commande part avant l''infolettre, même plus récente');
  perform test.ok((select kind from public.email_claim(1, true)) = 'newsletter_confirm', 'puis l''infolettre');
  perform test.ok((select count(*) from public.email_claim(50, true)) = 0, 'message ancien en cours d''envoi : pas repris aussitôt (pas de double envoi)');
  reset role;
  update public.email_outbox set tried_at = now() - interval '11 minutes' where id = a;
  set local role service_role;
  perform test.ok((select array_agg(id) from public.email_claim(50, true)) = array[a], 'fonction arrêtée en route : repris après 10 minutes');
  reset role;
  delete from public.email_outbox;
  -- e-mail de connexion refusé par la messagerie : la file en garde la vraie cause, elle ne le renvoie pas
  insert into public.email_outbox (kind, to_email, subject, status, attempts, last_error, created_at) values ('auth_signup', 'c@exemple.tn', 'Vérifiez votre adresse', 'failed', 1, 'Boîte pleine (552)', now() - interval '2 hours');
  set local role service_role;
  perform test.ok((select count(*) from public.email_claim(50, true)) = 0, 'e-mail de connexion en échec : pas repris');
  reset role;
  perform test.ok((select status = 'failed' and last_error = 'Boîte pleine (552)' from public.email_outbox), 'sa cause reste lisible dans l''administration');
  delete from public.email_outbox;
end $$;

-- 14. Avis : le nom reste celui du jour de l'avis -----------------------------------------------------------------
do $$ declare r jsonb; oid uuid; item uuid; ref text; begin
  perform test.login('00000000-0000-4000-8000-0000000000e1');
  r := public.create_order('{"first_name":"Salma","last_name":"Ben Amor","phone":"25111888","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  reset role;
  select id into oid from public.orders where number = r ->> 'number';
  update public.orders set status = 'delivered', delivered_at = now() where id = oid;
  select id, product_ref into item, ref from public.order_items where order_id = oid;
  perform test.login('00000000-0000-4000-8000-0000000000e1');
  insert into public.reviews (order_item_id, rating, body) values (item, 5, 'Très bien');
  update public.profiles set first_name = 'http://pub.example', last_name = 'Z' where id = '00000000-0000-4000-8000-0000000000e1';
  reset role;
  update public.reviews set status = 'approved' where order_item_id = item;
  perform test.login();
  perform test.ok(public.product_reviews(ref) -> 'items' -> 0 ->> 'author' = 'Salma B.', 'un compte renommé après la validation ne change pas l''avis publié');
  perform test.ok((select author_name from public.reviews where status = 'approved') = 'Salma B.', 'un visiteur lit l''avis publié');
  perform test.expect_error('select user_id from public.reviews', '42501');
  perform test.expect_error('select order_item_id from public.reviews', '42501');
  reset role;
  update public.profiles set first_name = 'Salma', last_name = '' where id = '00000000-0000-4000-8000-0000000000e1';
  delete from public.reviews where order_item_id = item;
  perform test.login('00000000-0000-4000-8000-0000000000e1');
  insert into public.reviews (order_item_id, rating) values (item, 4);
  reset role;
  perform test.ok((select author_name from public.reviews where order_item_id = item) = 'Salma', 'sans nom de famille : prénom seul');
  delete from public.email_outbox;
end $$;

-- 15. Tableau de bord : jours justes, inscrits confirmés visibles d'un gestionnaire ----------------------------------
do $$ declare d jsonb; begin
  delete from public.newsletter_subscribers;
  insert into public.newsletter_subscribers (email, consent_at, confirmed_at, unsubscribed_at) values
    ('n1@exemple.tn', now(), now(), null), ('n2@exemple.tn', now(), now(), null), ('n3@exemple.tn', now(), null, null), ('n4@exemple.tn', now(), now(), now());
  perform test.login('00000000-0000-4000-8000-0000000000e4');
  d := public.admin_dashboard();
  reset role;
  perform test.ok((d ->> 'newsletter')::int = 2, 'inscrits à l''infolettre : confirmés et toujours abonnés');
  perform test.ok((d -> 'daily' -> 13 ->> 'day')::date = (now() at time zone 'Africa/Tunis')::date
                  and (d -> 'daily' -> 0 ->> 'day')::date = (now() at time zone 'Africa/Tunis')::date - 13, 'le dernier jour affiché est aujourd''hui, à l''heure de Tunis');
  perform test.ok((d -> 'daily' -> 13 ->> 'orders')::int = (d -> 'today' ->> 'orders')::int and (d -> 'today' ->> 'orders')::int > 0, 'les commandes du jour sont dans la colonne du jour');
  perform test.login('00000000-0000-4000-8000-0000000000e3');
  perform test.expect_error('select public.admin_dashboard()', '42501');
  reset role;
end $$;

-- 16. Clients : recherche par mots, total annoncé ------------------------------------------------------------------
do $$ declare n bigint; begin
  update public.profiles set first_name = 'Salma', last_name = 'Ben Amor', phone = '+21620111222' where id = '00000000-0000-4000-8000-0000000000e1';
  update public.profiles set first_name = 'أميرة' where id = '00000000-0000-4000-8000-0000000000e2';
  perform test.login('00000000-0000-4000-8000-0000000000e4');
  perform test.ok((select array_agg(email) from public.admin_customers('amor salma')) = array['cliente-rv@test.tn'], 'mots dans le désordre');
  perform test.ok((select count(*) from public.admin_customers('SÀLMA')) = 1, 'majuscules et accents indifférents');
  perform test.ok((select array_agg(email) from public.admin_customers('20 111')) = array['cliente-rv@test.tn'], 'numéro de téléphone écrit avec des espaces');
  perform test.ok((select array_agg(email) from public.admin_customers('+216 20 111 222')) = array['cliente-rv@test.tn']
                  and (select array_agg(email) from public.admin_customers('0021620111222')) = array['cliente-rv@test.tn'], 'numéro collé avec son indicatif');
  perform test.ok((select array_agg(email) from public.admin_customers('أميرة')) = array['autre-rv@test.tn'], 'nom écrit en arabe');
  perform test.ok((select array_agg(email) from public.admin_customers('cliente-rv@test.tn')) = array['cliente-rv@test.tn'], 'adresse e-mail');
  perform test.ok((select count(*) from public.admin_customers('zouari salma')) = 0, 'tous les mots doivent correspondre à la même personne');
  select count(*) into n from public.admin_customers();
  perform test.ok((select count(*) = 1 and min(total_count) = n from public.admin_customers(null, 1)) and n >= 5, 'liste coupée : le nombre total reste annoncé');
  perform test.ok((select count(*) from public.admin_customers('   ')) = n, 'recherche vide : tout le monde');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000e3');
  perform test.expect_error('select * from public.admin_customers()', '42501');
  reset role;
end $$;

-- 17. Campagne : personne à qui l'envoyer, elle reste en brouillon ----------------------------------------------------
do $$ declare cid uuid; d jsonb; begin
  delete from public.newsletter_subscribers; delete from public.email_outbox;
  update public.email_contacts set last_marketing_at = null;
  perform test.login('00000000-0000-4000-8000-0000000000e4');
  perform test.expect_error('select public.campaign_audience_detail()', '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000e5');
  insert into public.email_campaigns (subject, intro) values ('Nos conseils du mois', 'Voici nos conseils du moment.') returning id into cid;
  d := public.campaign_audience_detail('all');
  perform test.ok((d ->> 'reachable')::int = 1 and (d ->> 'waiting')::int = 0, 'une personne joignable');
  perform test.ok(public.send_campaign(cid) = 1, 'campagne envoyée à une personne');
  d := public.campaign_audience_detail();
  perform test.ok((d ->> 'reachable')::int = 0 and (d ->> 'waiting')::int = 1, 'elle vient de recevoir une offre : en attente');
  insert into public.email_campaigns (subject, intro) values ('Seconde campagne', 'Voici une autre nouvelle.') returning id into cid;
  perform test.expect_error(format('select public.send_campaign(%L)', cid), 'campaign_nobody');
  perform test.ok(pg_temp.refus(format('select public.send_campaign(%L)', cid)) ~ 'moins de 24 heures', 'la raison est dite');
  reset role;
  perform test.ok((select status = 'draft' and sent_at is null from public.email_campaigns where id = cid), 'la campagne reste en brouillon');
  update public.profiles set marketing_email = false where id = '00000000-0000-4000-8000-0000000000e2';
  perform test.login('00000000-0000-4000-8000-0000000000e5');
  perform test.ok(pg_temp.refus(format('select public.send_campaign(%L)', cid)) ~ 'n''a encore donné son accord', 'aucun accord : dit clairement');
  reset role;
end $$;

-- 18. Relevé fournisseur : rythme, articles d'une commande relus en priorité ---------------------------------------------
insert into public.suppliers (id, name, stock_sync) values ('f0000000-0000-4000-8000-0000000000b1', 'Fournisseur d''essai R', true);
create temp table r_links on commit drop as
  select x.n, x.variant_id, x.sku, ('f2000000-0000-4000-8000-' || lpad(x.n::text, 12, '0'))::uuid as link_id
  from (select row_number() over (order by pv.sku) as n, pv.id as variant_id, pv.sku from public.product_variants pv
         where pv.is_active and pv.availability = 'on_order' order by pv.sku limit 40) x;
grant select on r_links to public;
do $$ declare c jsonb; r jsonb; lots text[] := '{}'; begin
  reset role;
  delete from private.supplier_stock_runs;
  update public.orders set status = 'cancelled' where status in ('new', 'pending_confirmation');   -- celles des essais précédents
  update public.variant_suppliers set supplier_url = null;   -- seuls les articles de l'essai sont suivis
  insert into public.variant_suppliers (id, variant_id, supplier_id, supplier_url)
    select link_id, variant_id, 'f0000000-0000-4000-8000-0000000000b1', 'https://fournisseur.exemple/product/' || (2000 + n) from r_links;
  update public.settings set value = 'true'::jsonb where key = 'supplier_stock.enabled';
  update public.settings set value = '5'::jsonb where key = 'supplier_stock.batch_size';
  update public.settings set value = '2860'::jsonb where key = 'supplier_stock.min_interval_seconds';
  -- à égalité, l'ordre change : une fiche morte ne bloque pas la file
  for i in 1..6 loop
    set local role service_role;
    c := public.supplier_stock_claim();
    reset role;
    lots := lots || (select string_agg(e ->> 'id', ',' order by e ->> 'id') from jsonb_array_elements(c -> 'items') e);
    update public.variant_suppliers set stock_tried_at = null where supplier_id = 'f0000000-0000-4000-8000-0000000000b1';
    delete from private.supplier_stock_runs;
  end loop;
  perform test.ok((select count(distinct l) from unnest(lots) l) > 1, 'à égalité, le lot est tiré au hasard');

  -- un tour normal, terminé il y a deux minutes
  set local role service_role;
  c := public.supplier_stock_claim();
  r := public.supplier_stock_report((c ->> 'run')::bigint, (select jsonb_agg(jsonb_build_object('id', e ->> 'id', 'qty', 4)) from jsonb_array_elements(c -> 'items') e));
  reset role;
  perform test.ok((select not urgent from private.supplier_stock_runs), 'passage normal du tour');
  update private.supplier_stock_runs set started_at = now() - interval '2 minutes', finished_at = now() - interval '1 minute';
  update public.variant_suppliers set stock_tried_at = now() - interval '2 minutes' where supplier_id = 'f0000000-0000-4000-8000-0000000000b1';
  set local role service_role;
  perform test.ok(public.supplier_stock_claim() ->> 'reason' = 'too_soon', 'rien à relire avant la fin de l''intervalle');
  reset role;
end $$;
do $$ declare c jsonb; r jsonb; s text; v_run bigint; begin
  select sku into s from r_links where n = 33;
  perform test.login();
  r := public.create_order(jsonb_build_object('first_name', 'Urgente', 'last_name', 'R', 'phone', '25111999', 'delivery_method', 'pickup', 'items', jsonb_build_array(jsonb_build_object('sku', s, 'quantity', 2))));
  reset role;
  set local role service_role;
  c := public.supplier_stock_claim();
  reset role;
  perform test.ok(jsonb_array_length(c -> 'items') = 1 and (c -> 'items' -> 0 ->> 'id')::uuid = (select link_id from r_links where n = 33), 'nouvelle commande : ses articles, et eux seuls, sont relus sans attendre');
  v_run := (c ->> 'run')::bigint;
  perform test.ok((select urgent from private.supplier_stock_runs where id = v_run), 'passage marqué comme demandé par une commande');
  set local role service_role;
  perform test.ok(public.supplier_stock_claim() ->> 'reason' = 'too_soon', 'jamais deux passages en même temps');
  r := public.supplier_stock_report(v_run, jsonb_build_array(jsonb_build_object('id', c -> 'items' -> 0 ->> 'id', 'qty', 0)));
  reset role;
  perform test.ok((select availability = 'out_of_stock' from public.product_variants where sku = s), 'l''équipe voit la rupture avant d''appeler le client');
  update private.supplier_stock_runs set started_at = now() - interval '2 minutes' where id = v_run;
  set local role service_role;
  perform test.ok(public.supplier_stock_claim() ->> 'reason' = 'too_soon', 'article déjà relu depuis la commande : pas une seconde fois');
  reset role;
  -- le passage demandé par une commande ne retarde pas le tour
  update private.supplier_stock_runs set started_at = now() - interval '50 minutes' where not urgent;
  set local role service_role;
  c := public.supplier_stock_claim();
  reset role;
  perform test.ok(jsonb_array_length(c -> 'items') = 5 and (select not urgent from private.supplier_stock_runs where id = (c ->> 'run')::bigint), 'le tour reprend à son heure');
  delete from private.supplier_stock_runs;
end $$;

-- 19. Relevé : ne pas insister quand le site ne répond pas ; commandes de test et anciennes ignorées ------------------------
do $$ declare c jsonb; s text; oid uuid; r jsonb; begin
  update public.orders set status = 'cancelled' where status in ('new', 'pending_confirmation');
  update public.variant_suppliers set stock_tried_at = now() - interval '1 hour' where supplier_id = 'f0000000-0000-4000-8000-0000000000b1';
  select sku into s from r_links where n = 20;
  perform test.login();
  r := public.create_order(jsonb_build_object('first_name', 'Urgente', 'last_name', 'R2', 'phone', '25112000', 'delivery_method', 'pickup', 'items', jsonb_build_array(jsonb_build_object('sku', s, 'quantity', 1))));
  reset role;
  select id into oid from public.orders where number = r ->> 'number';
  insert into private.supplier_stock_runs (started_at, finished_at, claimed, read_ok, read_failed, status) values (now() - interval '5 minutes', now() - interval '4 minutes', 5, 0, 0, 'applied');
  set local role service_role;
  perform test.ok(public.supplier_stock_claim() ->> 'reason' = 'too_soon', 'site injoignable au dernier passage : on attend');
  reset role;
  update private.supplier_stock_runs set started_at = now() - interval '31 minutes';
  update public.orders set is_test = true where id = oid;
  set local role service_role;
  perform test.ok(public.supplier_stock_claim() ->> 'reason' = 'too_soon', 'commande de test : aucun passage');
  reset role;
  update public.orders set is_test = false, status = 'cancelled' where id = oid;
  set local role service_role;
  perform test.ok(public.supplier_stock_claim() ->> 'reason' = 'too_soon', 'commande annulée : aucun passage');
  reset role;
  update public.orders set status = 'new' where id = oid;
  update public.settings set value = 'false'::jsonb where key = 'supplier_stock.enabled';
  set local role service_role;
  perform test.ok(public.supplier_stock_claim() ->> 'reason' = 'disabled', 'en pause : aucun passage, même pour une commande');
  reset role;
  update public.settings set value = 'true'::jsonb where key = 'supplier_stock.enabled';
  set local role service_role;
  c := public.supplier_stock_claim();
  reset role;
  perform test.ok(jsonb_array_length(c -> 'items') = 1, 'une demi-heure plus tard : nouvel essai');
  delete from private.supplier_stock_runs;
end $$;

-- 20. Garde-fou : comparé aux articles vus disponibles, pas au lot entier ----------------------------------------------------
do $$ declare c jsonb; r jsonb; begin
  update public.settings set value = '50'::jsonb where key = 'supplier_stock.batch_size';
  update public.orders set status = 'cancelled' where status in ('new', 'pending_confirmation');
  -- 1 à 20 : vus disponibles ; 21 à 40 : déjà en rupture
  update public.variant_suppliers vs set stock_seen_qty = case when l.n <= 20 then 5 else 0 end from r_links l where l.link_id = vs.id;
  update public.product_variants pv set availability = case when l.n <= 20 then 'supplier' else 'out_of_stock' end::public.availability, max_order_qty = case when l.n <= 20 then 5 end from r_links l where l.variant_id = pv.id;
  set local role service_role;
  c := public.supplier_stock_claim();
  r := public.supplier_stock_report((c ->> 'run')::bigint, (select jsonb_agg(jsonb_build_object('id', link_id, 'qty', case when n <= 7 then 5 else 0 end)) from r_links));
  reset role;
  perform test.ok(r ->> 'status' = 'suspect' and (select count(*) from public.product_variants pv join r_links l on l.variant_id = pv.id where pv.availability = 'supplier') = 20,
                  '13 articles disponibles sur 20 tombés à zéro : mis de côté, même si le lot compte 20 ruptures de plus');
  delete from private.supplier_stock_runs;
  -- première lecture d'articles jamais relevés : un zéro n'a rien d'anormal
  update public.variant_suppliers set stock_seen_qty = null, stock_tried_at = null where supplier_id = 'f0000000-0000-4000-8000-0000000000b1';
  set local role service_role;
  c := public.supplier_stock_claim();
  r := public.supplier_stock_report((c ->> 'run')::bigint, (select jsonb_agg(jsonb_build_object('id', link_id, 'qty', 0)) from r_links));
  reset role;
  perform test.ok(r ->> 'status' = 'applied' and (r ->> 'became_unavailable')::int = 20, 'première lecture : les ruptures sont appliquées');
  perform test.login('00000000-0000-4000-8000-0000000000e5');
  r := public.admin_supplier_stock();
  reset role;
  perform test.ok((r ->> 'batch')::int = 50 and (r ->> 'interval_seconds')::int = 2860 and (r ->> 'requests_24h')::int = 40, 'l''administration voit le rythme réglé et les lectures des dernières 24 heures');
end $$;

\echo '  20 groupes de tests des corrections du 31/12 réussis'
rollback;
