-- Tests des écrans d'administration « Équipe », « Recherches » et « Journal » (local).
-- Transaction annulée à la fin : la base reste propre.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'patron@test.tn', '{"first_name":"Patron","last_name":"P"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'vendeuse@test.tn', '{"first_name":"Vendeuse","last_name":"V"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'cliente@test.tn', '{"first_name":"Cliente","last_name":"C"}');
insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-0000000000d1', 'admin');

-- 1. Équipe : réservée ; seul un administrateur ajoute, change un rôle ou retire --------------------------
do $$ begin
  perform test.login();
  perform test.expect_error('select * from public.admin_staff_list()', '42501');
  perform test.expect_error($q$select public.admin_staff_save('vendeuse@test.tn', 'manager')$q$, '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000d3');
  perform test.expect_error('select * from public.admin_staff_list()', '42501');
  perform test.expect_error($q$select public.admin_staff_save('cliente@test.tn', 'admin')$q$, '42501');
  perform test.expect_error($q$select public.admin_staff_remove('00000000-0000-4000-8000-0000000000d1')$q$, '42501');
  reset role;

  perform test.login('00000000-0000-4000-8000-0000000000d1');
  perform test.expect_error($q$select public.admin_staff_save('inconnu@test.tn', 'manager')$q$, 'user_not_found');
  perform test.expect_error($q$select public.admin_staff_save('vendeuse@test.tn', 'patron')$q$, 'invalid_role');
  perform public.admin_staff_save('  Vendeuse@Test.TN ', 'manager');
  perform test.ok((select count(*) from public.admin_staff_list()) = 2, 'membre ajouté par son adresse e-mail, sans tenir compte des majuscules');
  perform test.ok((select email = 'patron@test.tn' and is_me and role = 'admin' from public.admin_staff_list() limit 1), 'l''administrateur en tête, repéré comme « vous »');
  reset role;

  -- Un gestionnaire ne voit ni ne modifie l'équipe
  perform test.login('00000000-0000-4000-8000-0000000000d2');
  perform test.expect_error('select * from public.admin_staff_list()', '42501');
  perform test.expect_error($q$select public.admin_staff_save('vendeuse@test.tn', 'admin')$q$, '42501');
  perform test.expect_error($q$select public.admin_staff_remove('00000000-0000-4000-8000-0000000000d1')$q$, '42501');
  reset role;
end $$;

-- 2. Équipe : il reste toujours un administrateur actif ; suspension, rôle, retrait ------------------------
do $$ begin
  perform test.login('00000000-0000-4000-8000-0000000000d1');
  perform test.expect_error($q$select public.admin_staff_save('patron@test.tn', 'manager')$q$, 'last_admin');
  perform test.expect_error($q$select public.admin_staff_save('patron@test.tn', 'admin', false)$q$, 'last_admin');
  perform test.expect_error($q$select public.admin_staff_remove('00000000-0000-4000-8000-0000000000d1')$q$, 'last_admin');
  perform public.admin_staff_save('vendeuse@test.tn', 'manager', false);
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000d2');
  perform test.expect_error('select * from public.admin_staff_list()', '42501');   -- accès suspendu : plus rien
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000d1');
  perform public.admin_staff_save('vendeuse@test.tn', 'admin', true);
  perform public.admin_staff_save('patron@test.tn', 'manager');                   -- possible : un autre administrateur existe
  reset role;
  perform test.ok((select role = 'manager' from public.staff where user_id = '00000000-0000-4000-8000-0000000000d1'), 'un administrateur peut céder son rôle quand un autre existe');
  perform test.login('00000000-0000-4000-8000-0000000000d2');
  perform public.admin_staff_remove('00000000-0000-4000-8000-0000000000d1');
  reset role;
  perform test.ok((select count(*) from public.staff where user_id = '00000000-0000-4000-8000-0000000000d1') = 0
                  and exists (select 1 from public.profiles where id = '00000000-0000-4000-8000-0000000000d1'),
                  'membre retiré de l''équipe, son compte client reste intact');
end $$;

-- 3. Recherches : fréquence, casse et espaces regroupés, recherches sans résultat --------------------------
do $$ declare j jsonb; begin
  perform test.login();
  perform public.log_search('Croquettes chat', 12), public.log_search(' croquettes   CHAT ', 14), public.log_search('hamster', 0), public.log_search('Hamster', 0), public.log_search('hamster', 0), public.log_search('litière', 5);
  perform test.expect_error('select public.admin_search_insights(30)', '42501');
  reset role;
  update public.search_log set created_at = now() - interval '40 days' where query = 'litière';
  update public.search_log set created_at = now() - interval '1 hour' where query = 'Croquettes chat';   -- la plus ancienne des deux écritures
  perform test.login('00000000-0000-4000-8000-0000000000d2');
  j := public.admin_search_insights(30);
  reset role;
  perform test.ok((j->>'total')::int = 5 and (j->>'distinct')::int = 2, 'période respectée, variantes d''écriture regroupées');
  perform test.ok(j->'top'->0->>'query' = 'hamster' and (j->'top'->0->>'count')::int = 3 and j->'top'->1->>'query' = 'croquettes chat'
                  and (j->'top'->1->>'results')::int = 14, 'classement par fréquence, dernier nombre de résultats');
  perform test.ok(jsonb_array_length(j->'empty') = 1 and j->'empty'->0->>'query' = 'hamster', 'les recherches sans résultat sont isolées');
  perform test.ok(j::text !~* 'user|email|phone', 'aucune donnée personnelle dans les recherches');
end $$;

-- 4. Journal : auteur, élément concerné, avant → après ; réservé à l'équipe ---------------------------------
do $$ declare e record; vid uuid; begin
  select id into vid from public.product_variants where sku = 'AURA-0006-01';
  perform test.login('00000000-0000-4000-8000-0000000000d2');
  update public.product_variants set price_millimes = 19000 where id = vid;
  select * into e from public.admin_audit_log(10, 'product_variants') limit 1;
  reset role;
  perform test.ok(e.actor_name = 'Vendeuse V' and e.actor_is_staff and e.action = 'UPDATE' and e.label = 'AURA-0006-01'
                  and (e.diff->'price_millimes'->>'old')::int = 18000 and (e.diff->'price_millimes'->>'new')::int = 19000,
                  'changement de prix : qui, quelle référence, ancien et nouveau prix');
  perform test.login('00000000-0000-4000-8000-0000000000d2');
  perform test.ok((select count(*) from public.admin_audit_log(300, 'staff')) >= 4 and (select count(*) from public.admin_audit_log(1, null)) = 1,
                  'filtre par type et limite respectés');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000d3');
  perform test.expect_error('select * from public.admin_audit_log()', '42501');
  reset role;
end $$;

\echo '  4 groupes de tests équipe, recherches et journal réussis'
rollback;
