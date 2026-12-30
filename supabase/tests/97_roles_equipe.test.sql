-- Droits de l'équipe : ce que chaque niveau peut et ne peut pas faire (local). Transaction annulée à la fin.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000b1', 'patron@role.tn', '{"first_name":"Patron"}'),
  ('00000000-0000-4000-8000-0000000000b2', 'gestion@role.tn', '{"first_name":"Gestion"}'),
  ('00000000-0000-4000-8000-0000000000b3', 'employe@role.tn', '{"first_name":"Employe"}'),
  ('00000000-0000-4000-8000-0000000000b4', 'cliente@role.tn', '{"first_name":"Cliente"}');
insert into public.staff (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'admin'), ('00000000-0000-4000-8000-0000000000b2', 'manager'), ('00000000-0000-4000-8000-0000000000b3', 'support');
insert into public.suppliers (id, name) values ('00000000-0000-4000-8000-0000000000bf', 'Fournisseur test');
insert into public.variant_suppliers (variant_id, supplier_id, supplier_ref, cost_millimes)
  select id, '00000000-0000-4000-8000-0000000000bf', 'REF-1', 12345 from public.product_variants where sku = 'AURA-0006-01';
insert into public.supplier_candidates (supplier_id, supplier_product_id, name, cost_millimes, supplier_url) values ('00000000-0000-4000-8000-0000000000bf', '77', 'Article', 5000, 'https://f.exemple/product/77');
insert into public.contact_messages (name, phone, topic, message) values ('Cliente', '+21620123456', 'question', 'Bonjour, une question sur un article.');
insert into public.promo_codes (code, kind, value) values ('ROLETEST', 'percent', 10);
create temp table t_rol (cle text primary key, id uuid); grant select on t_rol to public;
insert into t_rol select 'variante', id from public.product_variants where sku = 'AURA-0006-01';
do $$ declare r jsonb; begin
  r := public.create_order('{"first_name":"Test","last_name":"Role","phone":"20123456","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  insert into t_rol select 'commande', o.id from public.orders o where o.number = r ->> 'number';
end $$;

-- 1. Employé : commandes et messages, rien d'autre --------------------------------
do $$ declare n integer; v uuid := (select id from t_rol where cle = 'variante'); o uuid := (select id from t_rol where cle = 'commande'); begin
  reset role; perform test.login('00000000-0000-4000-8000-0000000000b3');
  perform test.ok((select public.is_staff() and not public.is_manager() and not public.is_admin()), 'employé : membre, ni gestionnaire ni administrateur');
  perform test.ok((select count(*) from public.orders where id = o) = 1, 'l''employé voit les commandes');
  perform public.set_order_status(o, 'pending_confirmation', null);
  perform test.ok((select status = 'pending_confirmation' from public.orders where id = o), 'l''employé fait avancer une commande');
  update public.contact_messages set status = 'answered' where name = 'Cliente'; get diagnostics n = row_count;
  perform test.ok(n >= 1, 'l''employé classe un message');
  perform test.ok((select supplier = 'Fournisseur test' and supplier_ref = 'REF-1' from public.prep_suppliers(array[v]) where supplier = 'Fournisseur test'), 'l''employé sait à qui commander');

  update public.product_variants set price_millimes = 1 where id = v; get diagnostics n = row_count;
  perform test.ok(n = 0, 'l''employé ne change pas un prix');
  update public.product_variants set availability = 'out_of_stock' where id = v; get diagnostics n = row_count;
  perform test.ok(n = 0, 'l''employé ne change pas une disponibilité');
  update public.products set status = 'archived'; get diagnostics n = row_count;
  perform test.ok(n = 0, 'l''employé ne masque pas un produit');
  perform test.ok((select count(*) from public.promo_codes) = 0, 'l''employé ne voit pas les codes promo');
  perform test.expect_error($q$insert into public.promo_codes (code, kind, value) values ('PIRATE', 'percent', 90)$q$, '42501');
  update public.shipping_rates set price_millimes = 0; get diagnostics n = row_count;
  perform test.ok(n = 0, 'l''employé ne change pas un tarif de livraison');
  perform test.ok((select count(*) from public.variant_suppliers) = 0 and (select count(*) from public.supplier_candidates) = 0 and (select count(*) from public.order_item_costs) = 0, 'l''employé ne voit aucun prix d''achat');
  perform test.ok((select count(*) from public.settings where not is_public) = 0, 'l''employé ne voit pas les réglages privés');
  perform test.expect_error($q$select public.set_setting('shipping.free_threshold_millimes', '1'::jsonb)$q$, '42501');
  perform test.expect_error('select public.admin_dashboard()', '42501');
  perform test.expect_error('select * from public.admin_customers()', '42501');
  perform test.expect_error('select * from public.admin_audit_log()', '42501');
  perform test.expect_error('select * from public.admin_staff_list()', '42501');
  perform test.expect_error('select public.admin_supplier_catalog()', '42501');
  perform test.expect_error($q$select public.admin_staff_save('employe@role.tn', 'admin')$q$, '42501');
  update public.staff set role = 'admin' where user_id = '00000000-0000-4000-8000-0000000000b3'; get diagnostics n = row_count;
  perform test.ok(n = 0, 'l''employé ne se nomme pas administrateur');
  perform test.expect_error('select public.send_test_email()', '42501');
  reset role;
end $$;

-- 2. Gestionnaire : produits et prix, mais ni prix d'achat, ni réglages, ni équipe ------
do $$ declare n integer; v uuid := (select id from t_rol where cle = 'variante'); begin
  reset role; perform test.login('00000000-0000-4000-8000-0000000000b2');
  perform test.ok((select public.is_staff() and public.is_manager() and not public.is_admin()), 'gestionnaire : pas administrateur');
  update public.product_variants set price_millimes = price_millimes + 1000 where id = v; get diagnostics n = row_count;
  perform test.ok(n = 1, 'le gestionnaire change un prix');
  perform test.ok((select count(*) from public.promo_codes where code = 'ROLETEST') = 1, 'le gestionnaire voit les codes promo');
  delete from public.promo_codes where code = 'ROLETEST'; get diagnostics n = row_count;
  perform test.ok(n = 0, 'le gestionnaire ne supprime pas un code promo');
  perform test.ok(public.admin_dashboard() is not null, 'le gestionnaire voit le tableau de bord');
  perform test.ok((select count(*) from public.variant_suppliers) = 0 and (select count(*) from public.supplier_candidates) = 0, 'le gestionnaire ne voit aucun prix d''achat');
  update public.shipping_rates set price_millimes = 0; get diagnostics n = row_count;
  perform test.ok(n = 0, 'le gestionnaire ne change pas un tarif de livraison');
  perform test.expect_error('select * from public.admin_audit_log()', '42501');
  perform test.expect_error('select * from public.admin_staff_list()', '42501');
  perform test.expect_error($q$select public.send_campaign('00000000-0000-4000-8000-0000000000b9')$q$, '42501');
  perform test.expect_error($q$select public.admin_staff_save('gestion@role.tn', 'admin')$q$, '42501');
  reset role;
end $$;

-- 3. Administrateur : tout ; client et visiteur : rien ; employé suspendu : rien ---------
do $$ declare n integer; v uuid := (select id from t_rol where cle = 'variante'); begin
  reset role; perform test.login('00000000-0000-4000-8000-0000000000b1');
  perform test.ok((select cost_millimes = 12345 from public.variant_suppliers where supplier_ref = 'REF-1'), 'l''administrateur voit le prix d''achat');
  update public.shipping_rates set price_millimes = price_millimes; get diagnostics n = row_count;
  perform test.ok(n > 0, 'l''administrateur change un tarif de livraison');
  perform test.ok((select count(*) from public.admin_staff_list()) >= 3, 'l''administrateur voit l''équipe');
  perform public.admin_staff_save('employe@role.tn', 'support', false);
  reset role; perform test.login('00000000-0000-4000-8000-0000000000b3');
  perform test.ok((select count(*) from public.orders) = 0 and not public.is_staff(), 'accès suspendu : plus rien');
  reset role; perform test.login('00000000-0000-4000-8000-0000000000b4');
  perform test.ok((select count(*) from public.orders) = 0 and not public.is_manager(), 'une cliente ne voit pas les commandes des autres');
  perform test.expect_error(format('select * from public.prep_suppliers(array[%L::uuid])', v), '42501');
  reset role; perform test.login();
  perform test.expect_error(format('select * from public.prep_suppliers(array[%L::uuid])', v), '42501');
  reset role;
end $$;
rollback;
