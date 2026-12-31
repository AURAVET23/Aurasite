-- Tests des e-mails automatiques (file d'attente, déclencheurs, réservation par la fonction d'envoi).
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000b1', 'client-mail@test.tn', '{"first_name":"Sami","last_name":"Ben Ali"}'),
  ('00000000-0000-4000-8000-0000000000b2', 'equipe-mail@test.tn', '{"first_name":"Equipe","last_name":"E"}'),
  ('00000000-0000-4000-8000-0000000000b3', 'admin-mail@test.tn', '{"first_name":"Admin","last_name":"A"}');
insert into public.staff (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b2', 'admin'), ('00000000-0000-4000-8000-0000000000b3', 'admin');

-- 1. Commande sans e-mail : aucun message ; avec e-mail : accusé de réception, sans donnée privée
do $$ declare r jsonb; e public.email_outbox; begin
  perform test.login();
  r := public.create_order('{"first_name":"Lina","last_name":"Sans Mail","phone":"20111444","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  reset role;
  perform test.ok((select count(*) from public.email_outbox) = 0, 'pas d''e-mail client sans adresse, pas d''e-mail équipe tant que l''adresse n''est pas réglée');

  perform test.login();
  r := public.create_order('{"first_name":"Lina","last_name":"Avec Mail","phone":"20111445","email":" Lina@Exemple.TN ","delivery_method":"delivery","governorate_id":16,"city":"Hammamet","address":"12 rue des Jasmins","items":[{"sku":"AURA-0006-01","quantity":2}]}');
  reset role;
  select * into e from public.email_outbox where kind = 'order_received';
  perform test.ok(e.to_email = 'lina@exemple.tn' and e.status = 'pending' and e.subject like '%' || (r->>'number') || '%', 'accusé de réception déposé, adresse normalisée');
  perform test.ok((e.payload->>'total')::int = 45000 and (e.payload->>'shipping')::int = 9000 and jsonb_array_length(e.payload->'lines') = 1
                  and (e.payload->'lines'->0->>'qty')::int = 2 and e.payload->>'track_path' like '/suivi-commande/?n=' || (r->>'number') || '&t=%',
                  'contenu : lignes, frais, total, lien de suivi');
  perform test.ok(e.payload::text !~* 'cost|supplier|fournisseur|cout', 'aucun coût ni donnée fournisseur dans l''e-mail');
end $$;

-- 2. La file d'attente est privée : ni visiteur ni client ne la lisent ou n'y écrivent ; l'équipe la lit
do $$ begin
  perform test.login();
  perform test.expect_error('select count(*) from public.email_outbox', '42501');
  perform test.expect_error('select * from public.email_claim(5, true)', '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000b1');
  perform test.ok((select count(*) from public.email_outbox) = 0, 'un client ne voit aucun e-mail');
  perform test.expect_error($q$insert into public.email_outbox (kind, to_email, subject) values ('test', 'x@y.tn', 'x')$q$, '42501');
  perform test.expect_error('select * from public.email_claim(5, true)', '42501');
  perform test.expect_error('select public.send_test_email()', '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000b2');
  perform test.ok((select count(*) from public.email_outbox) = 1, 'l''équipe voit la file d''attente');
  perform test.expect_error($q$update public.email_outbox set status = 'sent'$q$, '42501');
  perform test.expect_error('select public.send_test_email()', 'staff_email_missing');
  reset role;
end $$;

-- 3. Adresse de l'équipe réglée : e-mail « nouvelle commande », e-mail d'essai
do $$ declare r jsonb; begin
  perform test.login('00000000-0000-4000-8000-0000000000b3');
  perform public.set_setting('notifications.staff_email', '"Commandes@Boutique.TN"'::jsonb);
  perform public.set_setting('site.url', '"https://www.exemple.tn/"'::jsonb);
  perform test.ok(public.send_test_email() = 'commandes@boutique.tn', 'e-mail d''essai déposé');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000b1');
  r := public.create_order('{"first_name":"Sami","last_name":"Ben Ali","phone":"20111446","email":"client-mail@test.tn","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  reset role;
  perform test.ok((select count(*) from public.email_outbox where kind = 'staff_new_order' and to_email = 'commandes@boutique.tn'
                    and subject like 'Nouvelle commande ' || (r->>'number') || ' — Sami Ben Ali — 18,000 DT') = 1, 'e-mail à l''équipe avec client et montant');
  perform test.ok((select payload->>'site_url' from public.email_outbox where kind = 'order_received' and to_email = 'client-mail@test.tn') = 'https://www.exemple.tn', 'adresse du site sans barre finale');
  perform set_config('test.order', r->>'number', true);
end $$;

-- 4. Suivi : un e-mail par étape utile, jamais deux fois le même, lien de notification corrigé
do $$ declare oid uuid; n int; begin
  select id into oid from public.orders where number = current_setting('test.order');
  perform test.login('00000000-0000-4000-8000-0000000000b2');
  perform public.set_order_status(oid, 'pending_confirmation', null);
  perform public.set_order_status(oid, 'confirmed', null);
  perform public.set_order_status(oid, 'preparing', null);
  perform public.set_order_status(oid, 'ready_to_ship', 'Passez quand vous voulez');
  perform public.set_order_status(oid, 'delivered', null);
  reset role;
  perform test.ok((select array_agg(kind order by created_at) from public.email_outbox where order_id = oid and kind <> 'staff_new_order')
                  = array['order_received', 'order_confirmed', 'order_ready', 'order_delivered'], 'retrait : reçue, confirmée, prête, retirée — pas d''e-mail pour les étapes internes');
  perform test.ok((select subject from public.email_outbox where order_id = oid and kind = 'order_delivered') like 'Commande % retirée : merci !', 'objet adapté au retrait');
  perform test.ok((select payload->>'note' from public.email_outbox where order_id = oid and kind = 'order_ready') = 'Passez quand vous voulez', 'note de l''équipe reprise dans l''e-mail');
  select count(*) into n from public.email_outbox;
  insert into public.order_status_history (order_id, status) values (oid, 'confirmed');
  perform test.ok((select count(*) from public.email_outbox) = n, 'même étape rejouée : aucun doublon');
  perform test.ok((select bool_and(url = '/compte/commandes/') from public.notifications where user_id = '00000000-0000-4000-8000-0000000000b1' and kind = 'order_status'), 'lien des notifications de commande : « Mes commandes »');
end $$;

-- 5. Livraison : expédiée (avec suivi), puis annulation d'une autre commande
do $$ declare r jsonb; oid uuid; begin
  perform test.login();
  r := public.create_order('{"first_name":"Nour","last_name":"Livraison","phone":"20111447","email":"nour@exemple.tn","delivery_method":"delivery","governorate_id":16,"city":"Nabeul","address":"3 avenue Bourguiba","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  reset role;
  select id into oid from public.orders where number = r->>'number';
  perform test.login('00000000-0000-4000-8000-0000000000b2');
  update public.orders set tracking_number = 'TN123456', carrier = 'Transporteur' where id = oid;
  perform public.set_order_status(oid, 'pending_confirmation', null);
  perform public.set_order_status(oid, 'confirmed', null);
  perform public.set_order_status(oid, 'preparing', null);
  perform public.set_order_status(oid, 'ready_to_ship', null);
  perform public.set_order_status(oid, 'shipped', null);
  reset role;
  perform test.ok((select count(*) from public.email_outbox where order_id = oid and kind = 'order_ready') = 0, 'livraison : pas d''e-mail « prête à retirer »');
  perform test.ok((select payload->>'tracking_number' from public.email_outbox where order_id = oid and kind = 'order_shipped') = 'TN123456', 'numéro de suivi dans l''e-mail d''expédition');

  perform test.login();
  r := public.create_order('{"first_name":"Nour","last_name":"Annule","phone":"20111448","email":"nour@exemple.tn","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  reset role;
  select id into oid from public.orders where number = r->>'number';
  perform test.login('00000000-0000-4000-8000-0000000000b2');
  perform public.set_order_status(oid, 'cancelled', 'Demande du client');
  reset role;
  perform test.ok((select count(*) from public.email_outbox where order_id = oid and kind = 'order_cancelled') = 1, 'annulation : e-mail déposé');
end $$;

-- 6. Retour en stock : visiteur prévenu par e-mail, client connecté par notification + e-mail, téléphone seul laissé à l'équipe
do $$ declare vid uuid; begin
  select id into vid from public.product_variants where sku = 'AURA-0006-02';
  update public.product_variants set availability = 'out_of_stock' where id = vid;
  insert into public.stock_alerts (user_id, variant_id, email) values (null, vid, 'visiteur@exemple.tn');
  insert into public.stock_alerts (user_id, variant_id, phone) values (null, vid, '20111449');
  insert into public.stock_alerts (user_id, variant_id) values ('00000000-0000-4000-8000-0000000000b1', vid);
  update public.product_variants set availability = 'in_stock' where id = vid;
  perform test.ok((select array_agg(to_email order by to_email) from public.email_outbox where kind = 'back_in_stock') = array['client-mail@test.tn', 'visiteur@exemple.tn'], 'e-mails de retour en stock : visiteur et client');
  perform test.ok((select url from public.notifications where user_id = '00000000-0000-4000-8000-0000000000b1' and kind = 'back_in_stock') ~ '^/p/[a-z0-9-]+/$', 'notification : lien vers la fiche produit');
  perform test.ok((select count(*) from public.stock_alerts where variant_id = vid and notified_at is null and phone = '20111449') = 1, 'alerte par téléphone seule : reste à traiter par l''équipe');
  update public.product_variants set availability = 'out_of_stock' where id = vid;
  update public.product_variants set availability = 'in_stock' where id = vid;
  perform test.ok((select count(*) from public.email_outbox where kind = 'back_in_stock') = 2, 'pas de second e-mail pour une alerte déjà servie');
end $$;

-- 7. Fonction d'envoi : réservation, résultat, nouvelles tentatives, messages trop anciens, envoi non configuré
do $$ declare ids uuid[]; n int; one uuid; begin
  set local role service_role;
  select count(*) into n from public.email_outbox where status = 'pending';
  select array_agg(id) into ids from public.email_claim(3, true);
  perform test.ok(array_length(ids, 1) = 3 and (select bool_and(status = 'sending' and attempts = 1) from public.email_outbox where id = any(ids)), 'lot de 3 réservé');
  perform test.ok((select count(*) from public.email_claim(50, true)) = n - 3, 'un message réservé n''est pas repris');
  perform public.email_mark(ids[1], true, null);
  perform public.email_mark(ids[2], false, 'Connexion refusée');
  perform test.ok((select status = 'sent' and sent_at is not null from public.email_outbox where id = ids[1]), 'envoi réussi enregistré');
  perform test.ok((select status = 'failed' and last_error = 'Connexion refusée' from public.email_outbox where id = ids[2]), 'échec enregistré avec sa cause');
  perform public.email_mark(ids[1], false, 'trop tard');
  perform test.ok((select status = 'sent' from public.email_outbox where id = ids[1]), 'un message envoyé ne redevient pas « en échec »');
  one := ids[2];
  perform test.ok((select count(*) from public.email_claim(50, true)) = 0, 'échec : pas de nouvel essai dans la minute');
  for n in 1..5 loop   -- essais suivants : 10, 20, 30, 40 puis 50 minutes après le précédent
    reset role;
    update public.email_outbox set tried_at = now() - make_interval(mins => 10 * n - 1) where id = one;
    perform test.ok(not (select private.email_ready(e) from public.email_outbox e where e.id = one), format('essai %s : trop tôt avant %s minutes', n + 1, 10 * n));
    update public.email_outbox set tried_at = now() - make_interval(mins => 10 * n + 1) where id = one;
    set local role service_role;
    perform test.ok((select array_agg(id) from public.email_claim(50, true)) = array[one], format('essai %s, après %s minutes', n + 1, 10 * n));
    perform public.email_mark(one, false, 'encore');
  end loop;
  reset role;
  update public.email_outbox set tried_at = now() - interval '5 hours' where id = one;
  set local role service_role;
  perform test.ok((select count(*) from public.email_claim(50, true)) = 0, 'abandon après 6 essais');
  reset role;

  insert into public.email_outbox (kind, to_email, subject, created_at) values ('test', 'vieux@exemple.tn', 'Ancien', now() - interval '13 hours');
  insert into public.email_outbox (kind, to_email, subject) values ('test', 'neuf@exemple.tn', 'Récent');
  set local role service_role;
  perform test.ok((select count(*) from public.email_claim(50, false)) = 0, 'envoi non configuré : rien n''est remis à la fonction');
  reset role;
  perform test.ok((select status from public.email_outbox where to_email = 'vieux@exemple.tn') = 'expired', 'message de plus de 12 h : jamais envoyé');
  perform test.ok((select status = 'skipped' and last_error like 'Envoi non configuré%' from public.email_outbox where to_email = 'neuf@exemple.tn'), 'envoi non configuré : marqué « non envoyé », pas d''envoi différé');
  set local role service_role;
  perform test.ok((select count(*) from public.email_claim(50, true)) = 0, 'une fois la messagerie configurée, les anciens messages ne partent pas');
  reset role;
end $$;

-- 8. Une adresse invalide ou une commande d'essai ne bloquent rien
do $$ declare r jsonb; n int; oid uuid; begin
  select count(*) into n from public.email_outbox;
  perform private.queue_email('test', 'pas-une-adresse', 'x', '{}'::jsonb, null, null);
  perform private.queue_email('test', null, 'x', '{}'::jsonb, null, null);
  perform test.ok((select count(*) from public.email_outbox) = n, 'adresse invalide : ignorée sans erreur');
  perform test.login();
  r := public.create_order('{"first_name":"Essai","last_name":"Interne","phone":"20111450","email":"essai@exemple.tn","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  reset role;
  select id into oid from public.orders where number = r->>'number';
  update public.orders set is_test = true where id = oid;
  select count(*) into n from public.email_outbox;
  perform test.login('00000000-0000-4000-8000-0000000000b2');
  perform public.set_order_status(oid, 'cancelled', null);
  reset role;
  perform test.ok((select count(*) from public.email_outbox) = n, 'commande marquée « essai » : plus d''e-mail au client');
end $$;

rollback;
\echo '  8 groupes de tests e-mails réussis'
