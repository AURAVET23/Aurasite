-- Tests des protections contre les abus (local). Transaction annulée à la fin : la base reste propre.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'client-pr@test.tn', '{"first_name":"Ines","last_name":"Ben Salah"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'equipe-pr@test.tn', '{"first_name":"Equipe","last_name":"P"}');
insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-0000000000d2', 'manager');

-- 1. Numéro de commande : six caractères au hasard, jamais deux fois le même, plus de compteur -----------
do $$ declare r jsonb; n text; vus text[] := '{}'; begin
  reset role;
  perform test.login();
  for i in 1..12 loop
    r := public.create_order(format('{"first_name":"Sami","last_name":"Test","phone":"2010%s","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}', lpad(i::text, 4, '0'))::jsonb);
    n := r->>'number';
    perform test.ok(n ~ '^AP-[0-9]{6}-[2-9A-HJ-NP-Z]{6}$', 'numéro au nouveau format : ' || n);
    perform test.ok(not (n = any(vus)), 'numéro jamais répété : ' || n);
    vus := vus || n;
  end loop;
  perform test.ok((select count(distinct right(v, 6)) from unnest(vus) v) = 12, 'douze suffixes différents');
  perform test.ok(not exists (select 1 from unnest(vus) v where right(v, 6) ~ '^[0-9]+$'), 'aucun suffixe n''est un simple compteur');
end $$;

-- 2. Un nom ou une adresse ne porte pas d'adresse de site ; l'équipe n'est pas limitée -------------------
do $$ declare r jsonb; begin
  reset role;
  perform test.login();
  perform test.expect_error($q$select public.create_order('{"first_name":"Colis bloque payez sur http://x.tn","last_name":"B","phone":"20220001","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'invalid_text');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"voir www.exemple.tn","phone":"20220002","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'invalid_text');
  perform test.expect_error($q$select public.create_order('{"first_name":"Amel","last_name":"B","phone":"20220003","delivery_method":"delivery","governorate_id":16,"city":"Hammamet","address":"suivez ce lien://x","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'invalid_text');
  -- un vrai nom avec apostrophe, tiret ou point passe sans difficulté
  r := public.create_order('{"first_name":"Jean-Marc","last_name":"O''Brien Jr.","phone":"20220004","delivery_method":"delivery","governorate_id":16,"city":"Hammamet","address":"12, rue de l''Httpôtel, apt. 3","items":[{"sku":"AURA-0006-01","quantity":1}]}'::jsonb);
  perform test.ok(r->>'status' = 'new', 'un vrai nom et une vraie adresse sont acceptés');
end $$;

-- 3. Plafond par adresse e-mail (visiteurs) : la 4e commande de l'heure est refusée ---------------------
do $$ declare r jsonb; begin
  reset role;
  perform test.login();
  for i in 1..3 loop
    r := public.create_order(format('{"first_name":"Rim","last_name":"Test","phone":"2033000%s","email":"Rim.Test@Exemple.tn","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}', i)::jsonb);
  end loop;
  perform test.expect_error($q$select public.create_order('{"first_name":"Rim","last_name":"Test","phone":"20330009","email":"rim.test@exemple.tn","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'too_many_orders');
  r := public.create_order('{"first_name":"Rim","last_name":"Test","phone":"20330008","email":"autre@exemple.tn","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}'::jsonb);
  perform test.ok(r->>'status' = 'new', 'une autre adresse e-mail n''est pas concernée');
end $$;

-- 4. Plafond par connexion : la limite suit l'en-tête transmis par l'API, pas l'adresse elle-même --------
do $$ declare r jsonb; begin
  reset role;
  update public.settings set value = '2'::jsonb where key = 'orders.max_per_ip_per_hour';
  perform test.login();
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.7"}', true);
  r := public.create_order('{"first_name":"A","last_name":"B","phone":"20440001","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}'::jsonb);
  r := public.create_order('{"first_name":"A","last_name":"B","phone":"20440002","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}'::jsonb);
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"20440003","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'too_many_orders');
  perform set_config('request.headers', '{"x-forwarded-for":"198.51.100.9, 10.0.0.1"}', true);
  r := public.create_order('{"first_name":"A","last_name":"B","phone":"20440004","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}'::jsonb);
  perform test.ok(r->>'status' = 'new', 'une autre connexion commande normalement');
  reset role;
  perform test.ok(not exists (select 1 from private.rate_events e where e.key like '%203.0.113%' or e.key like '%198.51%'), 'aucune adresse de connexion n''est gardée en clair');
  perform test.ok((select count(*) from private.rate_events e where e.kind = 'order' and e.key ~ '^[0-9a-f]{64}$') = 3, 'trois empreintes de commande enregistrées');
  perform set_config('request.headers', '', true);
  update public.settings set value = '30'::jsonb where key = 'orders.max_per_ip_per_hour';
end $$;

-- 5. Afflux anormal : la commande est gardée « à vérifier », sans e-mail automatique à la réception ------
do $$ declare r jsonb; o public.orders; begin
  reset role;
  update public.settings set value = '"equipe-pr@test.tn"'::jsonb where key = 'notifications.staff_email';
  update public.settings set value = '0'::jsonb where key = 'orders.review_above_per_hour';
  delete from public.email_outbox;
  perform test.login();
  r := public.create_order('{"first_name":"Nour","last_name":"Test","phone":"20550001","email":"nour@exemple.tn","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}'::jsonb);
  reset role;
  select * into o from public.orders where number = r->>'number';
  perform test.ok(o.needs_review and o.status = 'new', 'la commande est acceptée et marquée à vérifier');
  perform test.ok((select count(*) from public.email_outbox) = 0, 'aucun e-mail automatique, ni au client ni à l''équipe');
  -- l'équipe confirme : le client reçoit alors l'e-mail de confirmation, comme d'habitude
  perform test.login('00000000-0000-4000-8000-0000000000d2');
  perform public.set_order_status(o.id, 'pending_confirmation', null);
  perform public.set_order_status(o.id, 'confirmed', null);
  reset role;
  perform test.ok((select count(*) from public.email_outbox where kind = 'order_confirmed' and to_email = 'nour@exemple.tn') = 1, 'après vérification, l''e-mail de confirmation part normalement');
  -- en temps normal, rien ne change
  update public.settings set value = '60'::jsonb where key = 'orders.review_above_per_hour';
  delete from public.email_outbox;
  perform test.login();
  r := public.create_order('{"first_name":"Nour","last_name":"Test","phone":"20550002","email":"nour2@exemple.tn","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}'::jsonb);
  reset role;
  perform test.ok(not (select needs_review from public.orders where number = r->>'number'), 'en temps normal la commande n''est pas marquée');
  perform test.ok((select count(*) from public.email_outbox where kind = 'order_received') = 1 and (select count(*) from public.email_outbox where kind = 'staff_new_order') = 1, 'en temps normal le client et l''équipe sont prévenus');
  update public.settings set value = 'null'::jsonb where key = 'notifications.staff_email';
end $$;

-- 6. Suivi « numéro + téléphone » : dix essais manqués, puis refus pendant une heure ---------------------
do $$ declare r jsonb; begin
  reset role;
  perform test.login();
  r := public.create_order('{"first_name":"Hela","last_name":"Test","phone":"20660001","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}'::jsonb);
  perform test.ok((public.get_order_tracking_by_phone(r->>'number', '20 660 001'))->>'number' = r->>'number', 'le bon numéro et le bon téléphone donnent le suivi');
  for i in 1..10 loop
    perform test.ok(public.get_order_tracking_by_phone('AP-000000-' || lpad(i::text, 6, '2'), '20660001') is null, 'essai manqué ' || i || ' : rien');
  end loop;
  perform test.expect_error(format($q$select public.get_order_tracking_by_phone(%L, '20660001')$q$, r->>'number'), 'too_many_attempts');
  perform test.ok((public.get_order_tracking(r->>'number', (r->>'public_token')::uuid))->>'number' = r->>'number', 'le lien de suivi, lui, fonctionne toujours');
  perform test.ok(public.get_order_tracking_by_phone(r->>'number', '20660002') is null, 'un autre téléphone n''est pas bloqué');
  -- une réussite ne compte pas comme un essai manqué
  reset role;
  delete from private.rate_events where kind like 'track_fail%';
  perform test.login();
  for i in 1..12 loop
    perform test.ok((public.get_order_tracking_by_phone(r->>'number', '20660001'))->>'number' = r->>'number', 'suivi réussi ' || i);
  end loop;
end $$;

-- 7. Alertes « retour en stock » des visiteurs : pas de doublon, plafond par adresse -------------------
do $$ declare v1 uuid; v2 uuid; v3 uuid; begin
  reset role;
  select id into v1 from public.product_variants order by sku limit 1;
  select id into v2 from public.product_variants order by sku offset 1 limit 1;
  select id into v3 from public.product_variants order by sku offset 2 limit 1;
  delete from public.stock_alerts;
  update public.settings set value = '2'::jsonb where key = 'stock_alerts.max_pending_per_contact';
  perform test.login();
  insert into public.stock_alerts (variant_id, kind, email) values (v1, 'back_in_stock', 'Alerte@Exemple.tn');
  insert into public.stock_alerts (variant_id, kind, email) values (v1, 'back_in_stock', 'alerte@exemple.tn');
  insert into public.stock_alerts (variant_id, kind, email) values (v1, 'back_in_stock', ' alerte@exemple.tn');
  insert into public.stock_alerts (variant_id, kind, email) values (v2, 'back_in_stock', 'alerte@exemple.tn');
  perform test.expect_error(format($q$insert into public.stock_alerts (variant_id, kind, email) values (%L, 'back_in_stock', 'alerte@exemple.tn')$q$, v3), 'too_many_alerts');
  insert into public.stock_alerts (variant_id, kind, phone) values (v1, 'back_in_stock', '+21620770001');
  insert into public.stock_alerts (variant_id, kind, phone) values (v1, 'back_in_stock', '+21620770001');
  reset role;
  perform test.ok((select count(*) from public.stock_alerts where email = 'alerte@exemple.tn') = 2, 'une seule alerte par article pour la même adresse, écrite en minuscules');
  perform test.ok((select count(*) from public.stock_alerts where phone = '+21620770001') = 1, 'une seule alerte par article pour le même numéro');
  -- plafond par article
  update public.settings set value = '3'::jsonb where key = 'stock_alerts.max_pending_per_variant';
  perform test.login();
  insert into public.stock_alerts (variant_id, kind, email) values (v1, 'back_in_stock', 'b@exemple.tn');
  perform test.expect_error(format($q$insert into public.stock_alerts (variant_id, kind, email) values (%L, 'back_in_stock', 'c@exemple.tn')$q$, v1), 'too_many_alerts');
  -- un client connecté garde sa propre règle
  perform test.login('00000000-0000-4000-8000-0000000000d1');
  insert into public.stock_alerts (variant_id, kind) values (v1, 'back_in_stock');
  reset role;
  perform test.ok((select count(*) from public.stock_alerts where user_id = '00000000-0000-4000-8000-0000000000d1') = 1, 'l''alerte d''un client connecté passe malgré le plafond des visiteurs');
  update public.settings set value = '20'::jsonb where key = 'stock_alerts.max_pending_per_contact';
  update public.settings set value = '200'::jsonb where key = 'stock_alerts.max_pending_per_variant';
end $$;

-- 8. Contact : limite par connexion pour les visiteurs, jamais de refus pour un client connecté ---------
do $$ begin
  reset role;
  delete from public.contact_messages;
  update public.settings set value = '2'::jsonb where key = 'contact.max_per_ip_per_hour';
  perform test.login();
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.50"}', true);
  perform public.send_contact_message('Visiteur Un', 'un@exemple.tn', 'Bonjour, une question sur un produit.');
  perform public.send_contact_message('Visiteur Deux', 'deux@exemple.tn', 'Bonjour, une question sur un produit.');
  perform test.expect_error($q$select public.send_contact_message('Visiteur Trois', 'trois@exemple.tn', 'Bonjour, une question sur un produit.')$q$, 'too_many_messages');
  -- une autre connexion écrit normalement : le formulaire n'est plus verrouillé pour tout le monde
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.51"}', true);
  perform public.send_contact_message('Vraie Cliente', 'cliente@exemple.tn', 'Bonjour, une question sur un produit.');
  -- un client connecté, même depuis la connexion limitée, n'est pas refusé
  perform test.login('00000000-0000-4000-8000-0000000000d1');
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.50"}', true);
  perform public.send_contact_message('Ines Ben Salah', 'client-pr@test.tn', 'Bonjour, je souhaite modifier ma commande.');
  reset role;
  perform test.ok((select count(*) from public.contact_messages) = 4, 'quatre messages enregistrés, un refusé');
  -- plafond général : il ne compte que les visiteurs, et ne bloque jamais un client connecté
  update public.settings set value = '3'::jsonb where key = 'contact.max_guest_per_hour';
  perform set_config('request.headers', '', true);
  perform test.login();
  perform test.expect_error($q$select public.send_contact_message('Visiteur Quatre', 'quatre@exemple.tn', 'Bonjour, une question sur un produit.')$q$, 'contact_busy');
  perform test.login('00000000-0000-4000-8000-0000000000d1');
  perform public.send_contact_message('Ines Ben Salah', '20880001', 'Bonjour, un second message de ma part.');
  reset role;
  perform test.ok((select count(*) from public.contact_messages where user_id is not null) = 2, 'le client connecté écrit même quand le formulaire des visiteurs est saturé');
  update public.settings set value = '10'::jsonb where key = 'contact.max_per_ip_per_hour';
  update public.settings set value = '300'::jsonb where key = 'contact.max_guest_per_hour';
end $$;

-- 9. Les outils internes ne s'appellent pas depuis l'API -------------------------------------------------
do $$ begin
  reset role;
  perform test.login();
  perform test.expect_error($q$select private.rate_add('order', 'x')$q$, '42501');
  perform test.expect_error($q$select private.rate_count('order', 'x', interval '1 hour')$q$, '42501');
  perform test.expect_error('select count(*) from private.rate_events', '42501');
end $$;

\echo '  9 groupes de tests de protections réussis'
rollback;
