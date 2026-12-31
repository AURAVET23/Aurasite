-- Tests des scénarios d'e-mails : accord, désabonnement, infolettre confirmée, scénarios automatiques, campagnes.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000c1', 'oui@test.tn', '{"first_name":"Olfa","last_name":"Oui","marketing_email":"true"}'),
  ('00000000-0000-4000-8000-0000000000c2', 'non@test.tn', '{"first_name":"Nabil","last_name":"Non"}'),
  ('00000000-0000-4000-8000-0000000000c3', 'equipe-sc@test.tn', '{"first_name":"Equipe","last_name":"E"}'),
  ('00000000-0000-4000-8000-0000000000c4', 'admin-sc@test.tn', '{"first_name":"Admin","last_name":"A"}');
insert into public.staff (user_id, role) values
  ('00000000-0000-4000-8000-0000000000c3', 'admin'), ('00000000-0000-4000-8000-0000000000c4', 'admin');
update public.settings set value = '"https://www.exemple.tn"'::jsonb where key = 'site.url';
update public.settings set value = '"equipe-sc@test.tn"'::jsonb where key = 'notifications.staff_email';

-- 1. Accord : seuls les comptes vérifiés ayant coché la case reçoivent des offres
do $$ begin
  perform test.ok(private.has_marketing_consent('OUI@test.tn') and not private.has_marketing_consent('non@test.tn') and not private.has_marketing_consent('inconnu@test.tn'), 'accord lu sur le compte');
  perform test.ok(not private.queue_marketing('winback', 'non@test.tn', null, 'x', '{}', 'k1'), 'pas d''e-mail d''offres sans accord');
  perform test.ok(private.queue_marketing('winback', 'oui@test.tn', null, 'Sujet', '{"a":1}', 'k2'), 'e-mail d''offres déposé avec accord');
  perform test.ok((select category = 'marketing' and payload ? 'unsubscribe_token' and payload->>'site_url' = 'https://www.exemple.tn' from public.email_outbox where dedupe_key = 'k2'), 'famille marketing, jeton de désabonnement et adresse du site');
  perform test.ok(not private.queue_marketing('winback', 'oui@test.tn', null, 'Sujet', '{}', 'k3'), 'plafond : pas deux e-mails d''offres en 72 h');
  perform test.ok(private.queue_marketing('welcome', 'oui@test.tn', null, 'Sujet', '{}', 'k4', 0), 'délai 0 : le plafond ne s''applique pas');
  perform test.ok(not private.queue_marketing('welcome', 'oui@test.tn', null, 'Sujet', '{}', 'k4', 0), 'même message : jamais deux fois');
  update auth.users set email_confirmed_at = null where email = 'oui@test.tn';
  perform test.ok(not private.has_marketing_consent('oui@test.tn'), 'adresse non vérifiée : pas d''offres');
  update auth.users set email_confirmed_at = now() where email = 'oui@test.tn';
  update public.email_contacts set last_marketing_at = null;
end $$;

-- 2. Désabonnement en un clic, puis réabonnement
do $$ declare t uuid; m text; begin
  select token into t from public.email_contacts where email = 'oui@test.tn';
  perform private.queue_marketing('winback', 'oui@test.tn', null, 'En attente', '{}', 'k5', 0);
  perform test.login();
  perform test.expect_error('select count(*) from public.email_contacts', '42501');
  perform test.expect_error($q$select public.unsubscribe_email('00000000-0000-4000-8000-00000000dead')$q$, 'invalid_token');
  m := public.unsubscribe_email(t);
  reset role;
  perform test.ok(m = 'o•••@test.tn', 'adresse masquée renvoyée : ' || m);
  perform test.ok(not (select marketing_email from public.profiles where id = '00000000-0000-4000-8000-0000000000c1') and not private.has_marketing_consent('oui@test.tn'), 'désabonné : case décochée dans le compte');
  perform test.ok((select status = 'skipped' from public.email_outbox where dedupe_key = 'k5'), 'e-mail en attente annulé');
  perform test.ok(not private.queue_marketing('winback', 'oui@test.tn', null, 'x', '{}', 'k6', 0), 'plus aucun e-mail d''offres après désabonnement');
  perform test.login();
  perform public.resubscribe_email(t);
  reset role;
  perform test.ok(private.has_marketing_consent('oui@test.tn'), 'réabonnement');
  delete from public.email_outbox;
  update public.email_contacts set last_marketing_at = null;
end $$;

-- 3. Infolettre : rien tant que l'adresse n'est pas confirmée
do $$ declare t uuid; e public.email_outbox; begin
  perform test.login();
  perform public.subscribe_newsletter(' Visiteur@Exemple.TN ', 'pied-de-page');
  perform public.subscribe_newsletter('visiteur@exemple.tn', 'pied-de-page');
  reset role;
  select * into e from public.email_outbox where kind = 'newsletter_confirm';
  perform test.ok((select count(*) from public.email_outbox where kind = 'newsletter_confirm') = 1 and e.category = 'transactional' and e.to_email = 'visiteur@exemple.tn', 'un seul e-mail de confirmation par jour');
  select token into t from public.newsletter_subscribers where email = 'visiteur@exemple.tn';
  perform test.ok(e.payload->>'confirm_path' = '/infolettre/?confirmer=' || t, 'lien de confirmation');
  perform test.ok(not private.has_marketing_consent('visiteur@exemple.tn') and (select count(*) from private.campaign_audience('all')) = 1, 'non confirmé : hors des destinataires');
  perform test.login();
  perform test.expect_error($q$select public.confirm_newsletter('00000000-0000-4000-8000-00000000dead')$q$, 'invalid_token');
  perform test.ok(public.confirm_newsletter(t) = 'v•••@exemple.tn', 'confirmation');
  reset role;
  perform test.ok(private.has_marketing_consent('visiteur@exemple.tn') and (select count(*) from private.campaign_audience('all')) = 2, 'confirmé : destinataire');
  -- un client connecté qui inscrit sa propre adresse vérifiée n'a pas à confirmer
  perform test.login('00000000-0000-4000-8000-0000000000c2');
  perform public.subscribe_newsletter('non@test.tn', 'compte');
  reset role;
  perform test.ok((select confirmed_at is not null from public.newsletter_subscribers where email = 'non@test.tn') and (select count(*) from public.email_outbox where to_email = 'non@test.tn') = 0, 'adresse du compte déjà vérifiée : confirmée d''office');
  perform test.ok((select marketing_email from public.profiles where id = '00000000-0000-4000-8000-0000000000c2') and private.has_marketing_consent('non@test.tn'), 'la case « offres » de son compte suit');
  -- la case décochée dans le compte vaut pour l'adresse entière : l'infolettre s'arrête aussi
  perform test.login('00000000-0000-4000-8000-0000000000c2');
  update public.profiles set marketing_email = false where id = '00000000-0000-4000-8000-0000000000c2';
  reset role;
  perform test.ok((select unsubscribed_at is not null from public.newsletter_subscribers where email = 'non@test.tn') and not private.has_marketing_consent('non@test.tn'), 'case décochée : infolettre arrêtée aussi');
  delete from public.email_outbox;
end $$;

-- 4. Scénarios éteints par défaut
do $$ declare r jsonb; begin
  insert into public.carts (user_id, items, updated_at) values ('00000000-0000-4000-8000-0000000000c1', '[{"sku":"AURA-0006-01","qty":2},{"sku":"INCONNU","qty":1}]', now() - interval '5 hours');
  r := private.run_email_automations(true);
  perform test.ok(r = '{}'::jsonb and (select count(*) from public.email_outbox) = 0, 'tout est éteint : aucun e-mail');
end $$;

-- 5. Panier laissé de côté
do $$ declare e public.email_outbox; begin
  update public.settings set value = 'true'::jsonb where key = 'emails.scenario.cart_reminder';
  perform private.run_email_automations(true);
  select * into e from public.email_outbox where kind = 'cart_reminder';
  perform test.ok(e.to_email = 'oui@test.tn' and jsonb_array_length(e.payload->'lines') = 1 and e.payload->>'restore_path' = '/panier/?reprendre=AURA-0006-01:2', 'rappel de panier : article connu repris, lien de reprise');
  perform test.ok((e.payload->'lines'->0->>'total')::int = 36000 and e.payload->'lines'->0->>'path' ~ '^/p/[a-z0-9-]+/$', 'prix du jour et lien vers la fiche');
  perform private.run_email_automations(true);
  perform test.ok((select count(*) from public.email_outbox where kind = 'cart_reminder') = 1, 'un seul rappel par panier');
  -- panier d'un client sans accord : pas d'e-mail, et on ne le réexamine pas à chaque passage
  insert into public.carts (user_id, items, updated_at) values ('00000000-0000-4000-8000-0000000000c2', '[{"sku":"AURA-0006-01","qty":1}]', now() - interval '6 hours');
  perform private.run_email_automations(true);
  perform test.ok((select count(*) from public.email_outbox where kind = 'cart_reminder') = 1 and (select reminded_at is not null from public.carts where user_id = '00000000-0000-4000-8000-0000000000c2'), 'sans accord : aucun rappel');
  update public.settings set value = 'false'::jsonb where key = 'emails.scenario.cart_reminder';
  delete from public.email_outbox; update public.email_contacts set last_marketing_at = null;
end $$;

-- 6. Réassort et demande d'avis après livraison
do $$ declare r jsonb; oid uuid; e public.email_outbox; begin
  perform test.login('00000000-0000-4000-8000-0000000000c1');
  r := public.create_order('{"first_name":"Olfa","last_name":"Oui","phone":"20222001","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":3}]}');
  reset role;
  select id into oid from public.orders where number = r->>'number';
  update public.orders set status = 'delivered', delivered_at = now() - interval '26 days', created_at = now() - interval '28 days' where id = oid;
  delete from public.email_outbox;
  update public.settings set value = 'true'::jsonb where key in ('emails.scenario.reorder_reminder', 'emails.scenario.review_request');
  perform private.run_email_automations(true);
  select * into e from public.email_outbox where kind = 'reorder_reminder';
  perform test.ok(e.to_email = 'oui@test.tn' and e.category = 'marketing' and e.payload->>'restore_path' = '/panier/?reprendre=AURA-0006-01:3' and e.payload->>'number' = r->>'number', 'rappel de réassort 25 jours après la livraison');
  perform test.ok((select count(*) from public.email_outbox where kind = 'review_request') = 0, 'demande d''avis : trop tard après 26 jours');
  perform private.run_email_automations(true);
  perform test.ok((select count(*) from public.email_outbox where kind = 'reorder_reminder') = 1, 'réassort : une seule fois par commande');

  delete from public.email_outbox; update public.email_contacts set last_marketing_at = null;
  update public.orders set delivered_at = now() - interval '6 days' where id = oid;
  perform private.run_email_automations(true);
  select * into e from public.email_outbox where kind = 'review_request';
  perform test.ok(e.category = 'transactional' and e.order_id = oid and e.user_id = '00000000-0000-4000-8000-0000000000c1' and jsonb_array_length(e.payload->'products') = 1, 'demande d''avis 5 jours après la livraison');
  perform test.ok((select count(*) from public.email_outbox where kind = 'reorder_reminder') = 0, 'réassort : pas avant 25 jours');
  perform private.run_email_automations(true);
  perform test.ok((select count(*) from public.email_outbox where kind = 'review_request') = 1, 'demande d''avis : une seule fois');
  update public.settings set value = 'false'::jsonb where key in ('emails.scenario.reorder_reminder', 'emails.scenario.review_request');
  perform set_config('test.order_id', oid::text, true);
  delete from public.email_outbox; update public.email_contacts set last_marketing_at = null;
end $$;

-- 7. Baisse de prix sur un favori
do $$ declare pid uuid; e public.email_outbox; begin
  select product_id into pid from public.product_variants where sku = 'AURA-0006-01';
  insert into public.favorites (user_id, product_id) values ('00000000-0000-4000-8000-0000000000c1', pid), ('00000000-0000-4000-8000-0000000000c2', pid);
  update public.settings set value = 'true'::jsonb where key = 'emails.scenario.price_drop';
  update public.product_variants set price_millimes = 17900 where sku = 'AURA-0006-01';   -- moins de 5 % : ignoré
  perform test.ok((select count(*) from private.price_drop_events) = 0, 'petite baisse ignorée');
  update public.product_variants set price_millimes = 15000 where sku = 'AURA-0006-01';
  perform private.run_email_automations(true);
  select * into e from public.email_outbox where kind = 'price_drop';
  perform test.ok((select count(*) from public.email_outbox where kind = 'price_drop') = 1 and e.to_email = 'oui@test.tn' and (e.payload->>'price')::int = 15000 and (e.payload->>'old_price')::int = 17900, 'baisse de prix : seul le client ayant donné son accord est prévenu');
  perform test.ok((select count(*) from private.price_drop_events) = 0, 'événements consommés');
  update public.product_variants set price_millimes = 18000 where sku = 'AURA-0006-01';
  update public.settings set value = 'false'::jsonb where key = 'emails.scenario.price_drop';
  delete from public.email_outbox; update public.email_contacts set last_marketing_at = null;
end $$;

-- 8. Retour après une longue absence, anniversaire, bienvenue avec code promo réel
do $$ declare e public.email_outbox; begin
  update public.orders set created_at = now() - interval '95 days', delivered_at = now() - interval '93 days' where id = current_setting('test.order_id')::uuid;
  insert into public.pets (user_id, name, species, birth_date) values
    ('00000000-0000-4000-8000-0000000000c1', 'Mimi', 'chat', ((now() at time zone 'Africa/Tunis')::date - interval '3 years')::date),
    ('00000000-0000-4000-8000-0000000000c1', 'Bébé', 'chat', (now() at time zone 'Africa/Tunis')::date - 30);
  update public.settings set value = 'true'::jsonb where key in ('emails.scenario.winback', 'emails.scenario.pet_birthday', 'emails.scenario.welcome');
  update public.settings set value = '"BIENVENUE10"'::jsonb where key = 'emails.welcome_promo_code';
  perform private.run_email_automations(true);
  select * into e from public.email_outbox where kind = 'welcome';
  perform test.ok(e.to_email = 'oui@test.tn' and e.payload->'promo' = 'null'::jsonb, 'bienvenue : code promo inexistant, donc aucun code annoncé');
  select * into e from public.email_outbox where kind = 'pet_birthday';
  perform test.ok((select count(*) from public.email_outbox where kind = 'pet_birthday') = 1 and e.payload->>'pet_name' = 'Mimi' and (e.payload->>'age')::int = 3, 'anniversaire : Mimi a 3 ans, pas d''e-mail pour un animal né il y a un mois');
  perform test.ok((select count(*) from public.email_outbox where kind = 'winback') = 0, 'plafond : pas de troisième e-mail d''offres le même jour');
  delete from public.email_outbox; update public.email_contacts set last_marketing_at = null;
  update public.settings set value = 'false'::jsonb where key in ('emails.scenario.pet_birthday', 'emails.scenario.welcome');
  insert into public.promo_codes (code, kind, value) values ('BIENVENUE10', 'percent', 10);
  perform test.ok(private.email_promo('emails.welcome_promo_code')->>'label' = '10 % de réduction', 'code promo réel repris avec son avantage');
  update public.promo_codes set is_active = false where code = 'BIENVENUE10';
  perform test.ok(private.email_promo('emails.welcome_promo_code') is null, 'code désactivé : plus annoncé');
  perform private.run_email_automations(true);
  select * into e from public.email_outbox where kind = 'winback';
  perform test.ok(e.to_email = 'oui@test.tn' and e.payload->'pets' = '["Mimi", "Bébé"]'::jsonb and jsonb_array_length(e.payload->'products') = 0, 'retour : animaux cités, aucune promotion inventée');
  perform private.run_email_automations(true);
  perform test.ok((select count(*) from public.email_outbox where kind = 'winback') = 1, 'retour : une seule fois');
  update public.settings set value = 'false'::jsonb where key = 'emails.scenario.winback';
  delete from public.email_outbox; update public.email_contacts set last_marketing_at = null;
end $$;

-- 9. Campagnes
do $$ declare cid uuid; n int; e public.email_outbox; begin
  perform test.login('00000000-0000-4000-8000-0000000000c1');
  perform test.expect_error($q$insert into public.email_campaigns (subject, intro) values ('Promotions de la semaine', 'Voici nos offres du moment.')$q$, '42501');
  perform test.expect_error('select public.campaign_audience_count()', '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000c3');
  insert into public.email_campaigns (subject, intro, include_promotions, cta_label, cta_path) values ('Promotions de la semaine', 'Voici nos offres du moment.', true, 'Voir les promotions', '/promotions/') returning id into cid;
  perform test.expect_error(format($q$insert into public.email_campaigns (subject, intro, status) values ('Déjà envoyée ?', 'Texte de la campagne', 'sent')$q$), '42501');
  perform test.ok(public.campaign_audience_count('all') = 2 and public.campaign_audience_count('chat') = 1 and public.campaign_audience_count('chien') = 0, 'destinataires : tous, propriétaires de chat, de chien');
  perform test.expect_error(format('select public.send_campaign(%L)', cid), 'no_promotion');
  reset role;
  update public.product_variants set compare_at_price_millimes = 20000 where sku = 'AURA-0006-01';
  perform test.login('00000000-0000-4000-8000-0000000000c3');
  perform test.ok(public.send_campaign_test(cid) = 'equipe-sc@test.tn', 'essai envoyé à l''équipe');
  n := public.send_campaign(cid);
  perform test.ok(n = 2, 'campagne déposée pour les 2 personnes ayant donné leur accord');
  perform test.expect_error(format('select public.send_campaign(%L)', cid), 'campaign_already_sent');
  perform test.expect_error(format($q$update public.email_campaigns set subject = 'Autre sujet de campagne' where id = %L$q$, cid), '42501');
  reset role;
  select * into e from public.email_outbox where kind = 'campaign' and to_email = 'oui@test.tn';
  perform test.ok(e.category = 'marketing' and e.payload->>'first_name' = 'Olfa' and jsonb_array_length(e.payload->'products') = 1 and (e.payload->'products'->0->>'compare_at')::int = 20000 and (e.payload->'products'->0->>'price')::int = 18000, 'contenu : prénom, promotion réelle avec prix barré');
  perform test.ok((select subject like '[Essai] %' and payload ? 'unsubscribe_token' from public.email_outbox where to_email = 'equipe-sc@test.tn'), 'essai marqué comme tel');
  perform test.ok((select status = 'sent' and recipients = 2 from public.email_campaigns where id = cid), 'campagne marquée envoyée');
  update public.product_variants set compare_at_price_millimes = null where sku = 'AURA-0006-01';
end $$;

-- 10. Fonction d'envoi : les deux familles sont réservées séparément
do $$ declare n int; begin
  perform private.queue_email('test', 'suivi@exemple.tn', 'Suivi', '{}'::jsonb, null, null);
  set local role service_role;
  select count(*) into n from public.email_claim(50, true, false);
  reset role;
  perform test.ok(n = 1, 'sans messagerie d''offres : seul l''e-mail de suivi est remis');
  perform test.ok((select bool_and(status = 'skipped' and last_error like 'Envoi des e-mails d''offres non configuré%') from public.email_outbox where category = 'marketing'), 'e-mails d''offres marqués « non envoyé », jamais envoyés par le service de suivi');
  perform private.queue_marketing('campaign', 'oui@test.tn', null, 'Autre', '{}', 'k9', 0, true);
  set local role service_role;
  perform test.ok((select count(*) from public.email_claim(50, false, true)) = 1, 'avec messagerie d''offres : e-mail remis');
  perform public.email_log('auth_signup', 'Nouveau@Exemple.TN', 'Votre code de vérification', true, null);
  perform public.email_log('auth_recovery', 'nouveau@exemple.tn', 'Votre nouveau mot de passe', false, 'Boîte refusée');
  reset role;
  perform test.ok((select count(*) from public.email_outbox where to_email = 'nouveau@exemple.tn' and payload = '{}'::jsonb and ((kind = 'auth_signup' and status = 'sent') or (kind = 'auth_recovery' and status = 'failed' and last_error = 'Boîte refusée'))) = 2, 'trace des e-mails de connexion, sans code ni lien');
  set local role service_role;
  perform test.ok((select count(*) from public.email_claim(50, true, true)) = 0, 'un e-mail de connexion en échec n''est jamais renvoyé plus tard');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000c1');
  perform test.expect_error($q$select public.email_log('test', 'a@b.tn', 'x', true)$q$, '42501');
  perform test.expect_error('select * from public.email_claim(5, true, true)', '42501');
  reset role;
end $$;

-- 11. Publics « déjà clients » / « pas encore clients » et résultats par type d'e-mail
do $$ declare r jsonb; j jsonb; k jsonb; begin
  perform test.login('00000000-0000-4000-8000-0000000000c3');
  perform test.ok(public.campaign_audience_count('clients') = 1 and public.campaign_audience_count('prospects') = 1, 'publics : 1 cliente ayant déjà commandé, 1 inscrit qui n''a jamais commandé');
  perform test.expect_error($q$insert into public.email_campaigns (subject, intro, audience) values ('Public inconnu', 'Texte de la campagne', 'tout-le-monde')$q$, '23514');
  reset role;
  delete from public.email_outbox;
  insert into public.email_outbox (kind, category, to_email, user_id, subject, status, sent_at) values
    ('reorder_reminder', 'marketing', 'oui@test.tn', '00000000-0000-4000-8000-0000000000c1', 'Bientôt la fin du sac ?', 'sent', now() - interval '3 days'),
    ('reorder_reminder', 'marketing', 'autre@exemple.tn', null, 'Bientôt la fin du sac ?', 'sent', now() - interval '3 days'),
    ('reorder_reminder', 'marketing', 'refus@exemple.tn', null, 'Bientôt la fin du sac ?', 'failed', null),
    ('welcome', 'marketing', 'oui@test.tn', '00000000-0000-4000-8000-0000000000c1', 'Bienvenue', 'sent', now() - interval '20 days'),
    ('test', 'transactional', 'equipe-sc@test.tn', null, 'Essai', 'sent', now());
  perform test.login('00000000-0000-4000-8000-0000000000c1');
  r := public.create_order('{"first_name":"Olfa","last_name":"Oui","phone":"20222001","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  perform test.expect_error('select public.email_results(30)', '42501');
  reset role;
  update public.orders set created_at = now() - interval '1 day' where number = r->>'number';
  delete from public.email_outbox where kind like 'order\_%' or kind = 'staff_new_order';
  perform test.login('00000000-0000-4000-8000-0000000000c3');
  j := public.email_results(30);
  reset role;
  select x into k from jsonb_array_elements(j->'kinds') x where x->>'kind' = 'reorder_reminder';
  perform test.ok((k->>'sent')::int = 2 and (k->>'failed')::int = 1 and (k->>'recipients')::int = 2 and (k->>'ordered_7d')::int = 1, 'réassort : 2 envoyés, 1 échec, 1 destinataire a commandé dans les 7 jours');
  select x into k from jsonb_array_elements(j->'kinds') x where x->>'kind' = 'welcome';
  perform test.ok((k->>'sent')::int = 1 and (k->>'ordered_7d')::int = 0, 'bienvenue : commande trop tardive, non comptée');
  perform test.ok(not exists (select 1 from jsonb_array_elements(j->'kinds') x where x->>'kind' in ('test', 'staff_new_order')), 'les e-mails internes ne sont pas comptés');
  perform test.ok((j->>'subscribers')::int = 2 and (j->>'days')::int = 30 and j ? 'unsubscribed', 'abonnés et désabonnements de la période');
  update public.orders set status = 'cancelled' where number = r->>'number';
  perform test.login('00000000-0000-4000-8000-0000000000c3');
  j := public.email_results(30);
  reset role;
  select x into k from jsonb_array_elements(j->'kinds') x where x->>'kind' = 'reorder_reminder';
  perform test.ok((k->>'ordered_7d')::int = 0, 'une commande annulée n''est pas comptée');
end $$;

rollback;
\echo '  11 groupes de tests scénarios d''e-mails réussis'
