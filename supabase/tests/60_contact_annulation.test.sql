-- Tests du formulaire de contact et de l'annulation d'une commande par son client (local).
-- Transaction annulée à la fin : la base reste propre.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000c1', 'client-ct@test.tn', '{"first_name":"Rym","last_name":"Gharbi"}'),
  ('00000000-0000-4000-8000-0000000000c2', 'equipe-ct@test.tn', '{"first_name":"Equipe","last_name":"E"}'),
  ('00000000-0000-4000-8000-0000000000c3', 'autre-ct@test.tn', '{"first_name":"Autre","last_name":"Client"}');
insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-0000000000c2', 'manager');

-- 1. Contact : contrôles de saisie, sans adresse d'équipe aucun e-mail n'est déposé ----------------------
do $$ declare m public.contact_messages; begin
  perform test.login();
  perform test.expect_error($q$select public.send_contact_message('A', '20111222', 'Bonjour, une question sur un produit.')$q$, 'invalid_name');
  perform test.expect_error($q$select public.send_contact_message('Rym', '20111222', 'Court')$q$, 'message_too_short');
  perform test.expect_error($q$select public.send_contact_message('Rym', '20111222', repeat('a', 2001))$q$, 'message_too_long');
  perform test.expect_error($q$select public.send_contact_message('Rym', '12345', 'Bonjour, une question sur un produit.')$q$, 'invalid_contact');
  perform test.expect_error($q$select public.send_contact_message('Rym', 'rym@exemple', 'Bonjour, une question sur un produit.')$q$, 'invalid_contact');
  perform test.expect_error($q$select public.send_contact_message('Rym', '', 'Bonjour, une question sur un produit.')$q$, 'invalid_contact');
  perform public.send_contact_message('  Rym   Gharbi ', ' 20 111 222 ', '  Bonjour, avez-vous ce produit en 2 kg ?  ', 'produit');
  reset role;
  select * into m from public.contact_messages;
  perform test.ok(m.name = 'Rym Gharbi' and m.phone = '+21620111222' and m.email is null and m.topic = 'produit'
                  and m.message = 'Bonjour, avez-vous ce produit en 2 kg ?' and m.status = 'new' and m.user_id is null,
                  'message enregistré : nom et message nettoyés, téléphone normalisé');
  perform test.ok((select count(*) from public.email_outbox) = 0, 'pas d''e-mail à l''équipe tant que son adresse n''est pas réglée');
end $$;

-- 2. Contact : e-mail, sujet inconnu, numéro de commande, client connecté, alerte à l'équipe ---------------
do $$ declare m public.contact_messages; e public.email_outbox; begin
  update public.settings set value = '"equipe-ct@test.tn"'::jsonb where key = 'notifications.staff_email';
  perform test.login('00000000-0000-4000-8000-0000000000c1');
  perform public.send_contact_message('Rym Gharbi', ' Rym@Exemple.TN ', 'Ma commande est-elle partie ?', 'nimporte', ' ap-261201-0007 ');
  reset role;
  select * into m from public.contact_messages where email is not null;
  perform test.ok(m.email = 'rym@exemple.tn' and m.phone is null and m.topic = 'autre' and m.order_number = 'AP-261201-0007'
                  and m.user_id = '00000000-0000-4000-8000-0000000000c1',
                  'adresse en minuscules, sujet inconnu rangé dans « autre », numéro de commande en majuscules, compte rattaché');
  select * into e from public.email_outbox where kind = 'staff_notice';
  perform test.ok(e.to_email = 'equipe-ct@test.tn' and e.status = 'pending' and e.subject = 'Nouveau message de Rym Gharbi'
                  and e.payload->>'message' = 'Ma commande est-elle partie ?' and e.payload->>'admin_path' = '/admin/messages/'
                  and e.payload->'rows'->1->>1 = 'rym@exemple.tn' and e.payload->'rows'->3->>1 = 'AP-261201-0007',
                  'alerte déposée pour l''équipe avec le message et le moyen de répondre');
end $$;

-- 3. Contact : la boîte est privée ; l'équipe lit et classe, mais ne réécrit pas le message ---------------
do $$ declare n int; begin
  perform test.login();
  perform test.expect_error('select count(*) from public.contact_messages', '42501');
  perform test.expect_error($q$insert into public.contact_messages (name, phone, message) values ('Robot', '+21620111222', 'Message direct sans passer par la fonction')$q$, '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000c1');
  perform test.ok((select count(*) from public.contact_messages) = 0, 'un client ne lit aucun message, pas même le sien');
  perform test.expect_error($q$insert into public.contact_messages (name, phone, message) values ('Rym', '+21620111222', 'Message direct sans passer par la fonction')$q$, '42501');
  update public.contact_messages set status = 'archived';
  get diagnostics n = row_count;
  perform test.ok(n = 0, 'un client ne classe aucun message');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000c2');
  perform test.ok((select count(*) from public.contact_messages) = 2, 'l''équipe lit les messages');
  update public.contact_messages set status = 'answered', staff_note = 'Rappelée', handled_at = now() where email = 'rym@exemple.tn';
  perform test.ok((select count(*) from public.contact_messages where status = 'new') = 1, 'l''équipe classe un message');
  perform test.expect_error($q$update public.contact_messages set message = 'Message réécrit par l''équipe'$q$, '42501');
  perform test.expect_error('delete from public.contact_messages', '42501');
  reset role;
end $$;

-- 4. Contact : pas d'envoi en rafale depuis le même numéro ------------------------------------------
do $$ begin
  perform test.login();
  perform public.send_contact_message('Rym Gharbi', '20111222', 'Deuxième message du même numéro.');
  perform public.send_contact_message('Rym Gharbi', '+216 20 111 222', 'Troisième message du même numéro.');
  perform test.expect_error($q$select public.send_contact_message('Rym Gharbi', '20111222', 'Quatrième message du même numéro.')$q$, 'too_many_messages');
  perform public.send_contact_message('Sami Autre', '20999888', 'Un autre client écrit sans être bloqué.');
  reset role;
  perform test.ok((select count(*) from public.contact_messages) = 5, 'trois messages au plus par expéditeur en dix minutes');
end $$;

-- 5. Annulation : par le jeton du lien, par le téléphone ; une mauvaise clé ne révèle rien -----------------
do $$ declare r jsonb; t jsonb; o public.orders; begin
  delete from public.email_outbox;
  insert into public.promo_codes (code, kind, value, is_active) values ('ANNUL10', 'percent', 10, true);
  perform test.login();
  r := public.create_order('{"first_name":"Lina","last_name":"Invitée","phone":"20555111","email":"lina-ct@exemple.tn","delivery_method":"pickup","promo_code":"ANNUL10","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  reset role;
  perform test.ok((select used_count from public.promo_codes where code = 'ANNUL10') = 1, 'le code promo est compté à la commande');
  delete from public.email_outbox;

  perform test.login();
  perform test.expect_error(format($q$select public.cancel_my_order(%L, null)$q$, r->>'number'), 'order_not_found');
  perform test.expect_error(format($q$select public.cancel_my_order(%L, '20555999')$q$, r->>'number'), 'order_not_found');
  perform test.expect_error(format($q$select public.cancel_my_order(%L, %L)$q$, r->>'number', gen_random_uuid()), 'order_not_found');
  perform test.expect_error(format($q$select public.cancel_my_order('AP-000000-9999', %L)$q$, r->>'public_token'), 'order_not_found');
  t := public.cancel_my_order(lower(r->>'number') || ' ', r->>'public_token');
  reset role;
  select * into o from public.orders where number = r->>'number';
  perform test.ok(t->>'status' = 'cancelled' and o.status = 'cancelled' and o.cancelled_at is not null, 'commande annulée par le jeton du lien de suivi');
  perform test.ok((select count(*) from public.order_status_history h where h.order_id = o.id and h.status = 'cancelled' and h.note = 'Annulée par le client') = 1,
                  'l''annulation est inscrite à l''historique');
  perform test.ok((select used_count from public.promo_codes where code = 'ANNUL10') = 0, 'le code promo est libéré');
  perform test.ok((select count(*) from public.email_outbox where kind = 'order_cancelled' and to_email = 'lina-ct@exemple.tn') = 1, 'le client reçoit l''e-mail d''annulation');
  perform test.ok((select count(*) from public.email_outbox e where e.kind = 'staff_notice' and e.to_email = 'equipe-ct@test.tn'
                    and e.subject = format('Commande %s annulée par le client', o.number) and e.payload->>'admin_path' = '/admin/commandes/') = 1,
                  'l''équipe est prévenue');

  -- Deuxième appel : sans effet, sans second e-mail ni second décompte
  perform test.login();
  t := public.cancel_my_order(r->>'number', '20 555 111');
  reset role;
  perform test.ok(t->>'status' = 'cancelled' and (select count(*) from public.order_status_history h where h.order_id = o.id and h.status = 'cancelled') = 1
                  and (select count(*) from public.email_outbox where kind = 'staff_notice') = 1,
                  'annuler deux fois ne change rien');

  -- Par le téléphone de la commande
  perform test.login();
  r := public.create_order('{"first_name":"Lina","last_name":"Invitée","phone":"20555111","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  t := public.cancel_my_order(r->>'number', '+216 20 555 111');
  reset role;
  perform test.ok(t->>'status' = 'cancelled', 'commande annulée avec le téléphone de la commande');
end $$;

-- 6. Annulation : client connecté sans clé, jamais la commande d'un autre, plus possible après confirmation --
do $$ declare r jsonb; r2 jsonb; t jsonb; oid uuid; begin
  perform test.login('00000000-0000-4000-8000-0000000000c1');
  r := public.create_order('{"first_name":"Rym","last_name":"Gharbi","phone":"20777111","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  r2 := public.create_order('{"first_name":"Rym","last_name":"Gharbi","phone":"20777111","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":2}]}');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000c3');
  perform test.expect_error(format($q$select public.cancel_my_order(%L)$q$, r->>'number'), 'order_not_found');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000c1');
  t := public.cancel_my_order(r->>'number');
  reset role;
  perform test.ok(t->>'status' = 'cancelled', 'un client connecté annule sa commande sans clé');
  perform test.ok((select count(*) from public.notifications n where n.user_id = '00000000-0000-4000-8000-0000000000c1'
                    and n.data->>'order_number' = r->>'number' and n.data->>'status' = 'cancelled') = 1, 'notification dans son compte');

  -- L'équipe confirme la seconde : le client ne peut plus l'annuler seul
  select id into oid from public.orders where number = r2->>'number';
  perform test.login('00000000-0000-4000-8000-0000000000c2');
  perform public.set_order_status(oid, 'pending_confirmation', null);
  perform public.set_order_status(oid, 'confirmed', null);
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000c1');
  perform test.expect_error(format($q$select public.cancel_my_order(%L)$q$, r2->>'number'), 'order_not_cancellable');
  reset role;
  perform test.ok((select status from public.orders where id = oid) = 'confirmed', 'une commande confirmée reste confirmée');
end $$;

\echo '  6 groupes de tests contact et annulation réussis'
rollback;
