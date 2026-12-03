-- Tests des fonctions d'administration, des prix en direct et des avis (local).
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'client@test.tn', '{"first_name":"Amira","last_name":"Trabelsi"}'),
  ('00000000-0000-4000-8000-0000000000a2', 'equipe@test.tn', '{"first_name":"Equipe","last_name":"E"}');
insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-0000000000a2', 'manager');

-- 1. Prix en direct : visiteur, toutes les variantes, promotion visible immédiatement
do $$ declare j jsonb; begin
  update public.product_variants set compare_at_price_millimes = 25000, price_millimes = 15000 where sku = 'AURA-0006-01';
  update public.product_variants set availability = 'in_stock' where sku = 'AURA-0006-02';
  perform test.login();
  j := public.catalog_live();
  perform test.ok((select count(*) from jsonb_object_keys(j)) = 2301, 'catalog_live renvoie les 2301 variantes');
  perform test.ok((j->'AURA-0006-01'->>0)::int = 15000 and (j->'AURA-0006-01'->>1)::int = 25000, 'prix et prix barré en direct');
  perform test.ok(j->'AURA-0006-02'->>2 = 'in_stock' and j->'AURA-0006-01'->>3 = 'AURA-0006', 'disponibilité et référence produit');
  perform test.ok(((public.quote_cart('[{"sku":"AURA-0006-01","quantity":1}]'::jsonb, 'pickup', null, null))->>'subtotal_millimes')::int = 15000, 'le devis applique le prix promotionnel');
  reset role;
end $$;

-- 2. Tableau de bord et clients : réservés à l'équipe
do $$ declare d jsonb; r jsonb; oid uuid; begin
  perform test.login('00000000-0000-4000-8000-0000000000a1');
  r := public.create_order('{"first_name":"Amira","last_name":"Trabelsi","phone":"20111333","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":2}]}');
  perform test.expect_error('select public.admin_dashboard()', '42501');
  perform test.expect_error('select * from public.admin_customers()', '42501');
  reset role;
  perform test.login();
  perform test.expect_error('select public.admin_dashboard()', '42501');
  reset role;
  select id into oid from public.orders where number = r->>'number';
  perform test.login('00000000-0000-4000-8000-0000000000a2');
  d := public.admin_dashboard();
  perform test.ok((d->'by_status'->>'new')::int = 1 and (d->'last_30d'->>'placed_count')::int = 1 and (d->'last_30d'->>'delivered_count')::int = 0, 'commande passée, pas encore livrée');
  perform test.ok((d->'today'->>'total')::int = 30000 and jsonb_array_length(d->'daily') = 14, 'total du jour et série de 14 jours');
  perform public.set_order_status(oid, 'pending_confirmation', null);
  perform public.set_order_status(oid, 'confirmed', null);
  perform public.set_order_status(oid, 'preparing', null);
  perform public.set_order_status(oid, 'ready_to_ship', null);
  perform public.set_order_status(oid, 'delivered', null);
  d := public.admin_dashboard();
  perform test.ok((d->'last_30d'->>'delivered_total')::int = 30000 and (d->'last_30d'->>'confirmed_count')::int = 1, 'chiffre livré distinct du chiffre passé');
  perform test.ok((d->'top_products'->0->>'quantity')::int = 2, 'produits les plus commandés');
  perform test.ok((select orders_count = 1 and delivered_total = 30000 and email = 'client@test.tn' from public.admin_customers() where id = '00000000-0000-4000-8000-0000000000a1'), 'fiche client avec activité');
  reset role;
end $$;

-- 3. Avis : dépôt par l'acheteur livré, modération, publication avec auteur abrégé
do $$ declare item uuid; j jsonb; begin
  select oi.id into item from public.order_items oi join public.orders o on o.id = oi.order_id where o.user_id = '00000000-0000-4000-8000-0000000000a1';
  perform test.login('00000000-0000-4000-8000-0000000000a1');
  insert into public.reviews (order_item_id, rating, title, body) values (item, 4, 'Très bien', 'Mon chien adore.');
  reset role;
  perform test.login();
  j := public.product_reviews('AURA-0006');
  perform test.ok((j->>'count')::int = 0 and jsonb_array_length(j->'items') = 0, 'avis non modéré : invisible');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000a2');
  perform test.ok((select count(*) from public.reviews where status = 'pending') = 1, 'l''équipe voit l''avis en attente');
  update public.reviews set status = 'approved' where order_item_id = item;
  reset role;
  perform test.login();
  j := public.product_reviews('AURA-0006');
  perform test.ok((j->>'count')::int = 1 and (j->>'average')::numeric = 4.0, 'avis publié, moyenne calculée');
  perform test.ok(j->'items'->0->>'author' = 'Amira T.', 'auteur abrégé : ' || (j->'items'->0->>'author'));
  perform test.ok((public.product_reviews('INCONNU'))->>'count' is null or ((public.product_reviews('INCONNU'))->>'count')::int = 0, 'produit inconnu : aucun avis');
  reset role;
end $$;

-- 4. L'équipe modifie prix et disponibilité ; un client ne le peut pas
do $$ begin
  perform test.login('00000000-0000-4000-8000-0000000000a1');
  update public.product_variants set price_millimes = 1 where sku = 'AURA-0006-01';
  reset role;
  perform test.ok((select price_millimes from public.product_variants where sku = 'AURA-0006-01') = 15000, 'un client ne peut pas changer un prix');
  perform test.login('00000000-0000-4000-8000-0000000000a2');
  update public.product_variants set price_millimes = 16000, availability = 'out_of_stock' where sku = 'AURA-0006-01';
  insert into public.promo_codes (code, kind, value) values ('EQUIPE10', 'percent', 10);
  update public.settings set value = '99000'::jsonb where key = 'shipping.free_threshold_millimes';
  reset role;
  perform test.ok((select price_millimes = 16000 and availability = 'out_of_stock' from public.product_variants where sku = 'AURA-0006-01'), 'l''équipe modifie prix et disponibilité');
  perform test.ok((select count(*) from public.promo_codes where code = 'EQUIPE10') = 1, 'l''équipe crée un code promo');
end $$;

-- 5. Réglages : un administrateur fixe puis retire le seuil de livraison offerte ; un gestionnaire ne peut pas
do $$ declare q jsonb; begin
  insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-4000-8000-0000000000a3', 'admin@test.tn', '{"first_name":"Admin","last_name":"A"}');
  insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-0000000000a3', 'admin');
  perform test.login('00000000-0000-4000-8000-0000000000a2');   -- gestionnaire
  perform test.expect_error($q$select public.set_setting('shipping.free_threshold_millimes', '5000'::jsonb)$q$, '42501');
  reset role;
  perform test.login();
  perform test.expect_error($q$select public.set_setting('shipping.free_threshold_millimes', '5000'::jsonb)$q$, '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000a3');   -- administrateur
  perform public.set_setting('shipping.free_threshold_millimes', '10000'::jsonb);
  reset role;
  perform test.login();
  q := public.quote_cart('[{"sku":"AURA-0007-01","quantity":2}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'subtotal_millimes')::int >= 10000 and (q->>'shipping_millimes')::int = 0, 'livraison offerte au-dessus du seuil');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000a3');
  perform public.set_setting('shipping.free_threshold_millimes', null);
  perform test.expect_error($q$select public.set_setting('reglage.inconnu', '1'::jsonb)$q$, '42501');
  reset role;
  perform test.ok((select value = 'null'::jsonb from public.settings where key = 'shipping.free_threshold_millimes'), 'seuil retiré : valeur JSON null');
  perform test.login();
  q := public.quote_cart('[{"sku":"AURA-0007-01","quantity":2}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok(coalesce((q->>'shipping_millimes')::int, -1) <> 0, 'sans seuil, la livraison n''est plus offerte');
  reset role;
end $$;

rollback;
\echo '  5 groupes de tests administration réussis'
