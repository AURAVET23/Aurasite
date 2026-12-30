-- ============================================================================
-- Tests du schéma AURA PET SHOP (local). Chaque bloc lève une exception en cas d'échec.
-- Les blocs s'exécutent dans une transaction annulée à la fin : la base reste propre.
-- ============================================================================
begin;

-- Jeu d'essai : deux clients, un membre du staff --------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.tn', '{"first_name":"Alia","last_name":"A","phone":"20111222"}'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.tn', '{"first_name":"Bilel","last_name":"B"}'),
  ('00000000-0000-4000-8000-00000000000c', 'staff@test.tn', '{"first_name":"Staff","last_name":"S"}');
insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-00000000000c', 'admin');

-- Les données fournisseurs réelles sont privées : elles ne sont pas dans le dépôt public. Une ligne d'essai
-- garantit que les contrôles de confidentialité portent toujours sur une table non vide, avec ou sans elles.
insert into public.suppliers (name) values ('Fournisseur d''essai') on conflict (name) do nothing;
insert into public.variant_suppliers (variant_id, supplier_id, cost_millimes)
select (select id from public.product_variants order by sku limit 1), s.id, 1000
from public.suppliers s where s.name = 'Fournisseur d''essai'
on conflict (variant_id, supplier_id) do nothing;

-- 1. Seed -------------------------------------------------------------------------------------
do $$ begin
  perform test.ok((select count(*) from public.products) = 546, '546 produits attendus (21 nouveautés du 30/12, base 1 : 369 fiches + 17 scindées croquettes / humide ; base 2 : 138 fiches nouvelles + 1 scindée)');
  perform test.ok((select count(*) from public.product_variants) = 2388, '2388 variantes attendues (87 nouveautés du 30/12, 1175 de la base 1 + 1126 de la base 2, 1 doublon écarté)');
  perform test.ok((select count(*) from public.brands) = 39, '39 marques attendues (33 du fichier d''origine + 6 retrouvées par le nom)');
  perform test.ok((select count(*) from public.categories) = 55, '55 catégories attendues (43 + 12 apportées par la base 2)');
  perform test.ok((select count(*) from public.governorates) = 24, '24 gouvernorats attendus');
  perform test.ok(not exists (select 1 from public.product_variants group by sku having count(*) > 1), 'SKU en double');
  perform test.ok(not exists (select 1 from public.product_variants where ean is not null group by ean having count(*) > 1), 'EAN en double');
  perform test.ok(not exists (select 1 from public.products p where not exists (select 1 from public.product_variants v where v.product_id = p.id)), 'produit sans variante');
  perform test.ok((select count(*) from public.products where is_vet) = 60, '60 fiches de la gamme vétérinaire (base 1 : 48 + 7 scindées ; base 2 : 3 + 1 scindée ; 1 ajoutée par correction : Josera Help)');
  perform test.ok(not exists (select 1 from public.product_variants where price_millimes <= 0), 'prix nul ou négatif');
  perform test.ok((select count(*) from public.profiles) = 3, 'le trigger handle_new_user doit créer les profils');
  perform test.ok((select first_name from public.profiles where id = '00000000-0000-4000-8000-00000000000a') = 'Alia', 'prénom repris des métadonnées');
end $$;

-- 2. Visiteur anonyme : catalogue lisible, données privées invisibles ------------------------------
do $$ begin
  perform test.login();
  perform test.ok((select count(*) from public.products) = 546, 'anon lit le catalogue publié');
  perform test.ok((select count(*) from public.product_variants) = 2388, 'anon lit les variantes');
  perform test.ok((select count(*) from public.governorates) = 24, 'anon lit les gouvernorats');
  perform test.ok((select count(*) from public.settings) > 0 and not exists (select 1 from public.settings where not is_public), 'anon ne lit que les réglages publics');
  perform test.expect_error('select 1 from public.variant_suppliers limit 1', '42501');
  perform test.expect_error('select 1 from public.suppliers limit 1', '42501');
  perform test.expect_error('select 1 from public.order_item_costs limit 1', '42501');
  perform test.expect_error('select 1 from public.audit_log limit 1', '42501');
  perform test.expect_error($q$insert into public.orders (number, customer_first_name, customer_last_name, phone, delivery_method, payment_method, subtotal_millimes, total_millimes) values ('X','a','b','20123456','pickup','pay_at_pickup',1,1)$q$, '42501');
  perform test.expect_error($q$update public.product_variants set price_millimes = 1$q$, '42501');
  perform test.expect_error('select 1 from public.orders limit 1', '42501');  -- aucune lecture directe des commandes
  reset role;
end $$;

-- 3. Devis de panier : prix de la base, règles de livraison ----------------------------------------
do $$ declare q jsonb; begin
  perform test.login();
  -- article léger au poids connu : 9 DT ; le prix envoyé par le client est ignoré
  q := public.quote_cart('[{"sku":"AURA-0006-01","quantity":2,"unit_price_millimes":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'subtotal_millimes')::int = 36000, 'sous-total calculé avec le prix de la base');
  perform test.ok((q->>'shipping_millimes')::int = 9000, '9 DT pour un colis de moins de 5 kg');
  perform test.ok((q->>'total_millimes')::int = 45000, 'total = sous-total + livraison');
  perform test.ok((q->>'total_weight_g')::int = 170, 'poids total');
  -- plus de 5 kg (sac de 11 kg) : tranche provisoire de 5 à 20 kg
  q := public.quote_cart('[{"sku":"AURA-0042-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'shipping_millimes')::int = 10700 and not (q->>'shipping_to_confirm')::boolean, 'colis de 11 kg : 10,700 DT');
  -- poids inconnu dans un rayon non classé (sac de croquettes sans poids lisible) : à confirmer
  q := public.quote_cart('[{"sku":"AURA-0015-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok(q->>'shipping_millimes' is null and q->>'shipping_to_confirm_reason' = 'unknown_weight', 'poids inconnu hors petit colis : frais à confirmer');
  -- retrait : gratuit
  q := public.quote_cart('[{"sku":"AURA-0042-01","quantity":1}]'::jsonb, 'pickup', null, null);
  perform test.ok((q->>'shipping_millimes')::int = 0 and not (q->>'shipping_to_confirm')::boolean, 'retrait gratuit');
  reset role;
end $$;

-- 4. Commande invité : succès et rejets ---------------------------------------------------------------
do $$ declare r jsonb; o public.orders; t jsonb; begin
  perform test.login();
  r := public.create_order('{"first_name":" Sami ","last_name":"Test","phone":"+216 20 123 456","delivery_method":"delivery","governorate_id":16,"city":"Hammamet","address":"12 rue des Jasmins","items":[{"sku":"AURA-0006-01","quantity":2}]}'::jsonb);
  perform test.ok(r->>'number' ~ '^AP-[0-9]{6}-[2-9A-HJ-NP-Z]{6}$', 'format du numéro : ' || (r->>'number'));
  perform test.ok((r->>'total_millimes')::int = 45000 and (r->>'shipping_millimes')::int = 9000 and r->>'status' = 'new', 'totaux et statut initial');
  -- suivi invité : jeton exact uniquement, ou numéro + téléphone
  t := public.get_order_tracking(r->>'number', (r->>'public_token')::uuid);
  perform test.ok(t->>'status' = 'new' and jsonb_array_length(t->'items') = 1 and jsonb_array_length(t->'history') = 1, 'suivi par jeton');
  perform test.ok(public.get_order_tracking(r->>'number', gen_random_uuid()) is null, 'mauvais jeton : rien');
  perform test.ok((public.get_order_tracking_by_phone(r->>'number', '20123456'))->>'number' = r->>'number', 'suivi par téléphone');
  perform test.ok(public.get_order_tracking_by_phone(r->>'number', '20999999') is null, 'mauvais téléphone : rien');
  perform test.ok(public.get_order_tracking_by_phone(r->>'number', '') is null, 'téléphone vide : rien');
  perform test.expect_error('select 1 from public.orders limit 1', '42501');  -- même la sienne : uniquement via le suivi
  -- rejets
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"123","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'invalid_phone');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"20123456","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":0}]}')$q$, 'invalid_quantity');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"20123456","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":21}]}')$q$, 'invalid_quantity');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"20123456","delivery_method":"pickup","items":[{"sku":"INCONNU","quantity":1}]}')$q$, 'variant_not_found');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"20123456","delivery_method":"pickup","items":[]}')$q$, 'empty_cart');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"20123456","delivery_method":"delivery","governorate_id":16,"items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'missing_address');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"20123456","delivery_method":"delivery","address":"rue","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'missing_governorate');
  perform test.expect_error($q$select public.create_order('{"first_name":"","last_name":"B","phone":"20123456","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'missing_name');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"20123456","delivery_method":"delivery","payment_method":"pay_at_pickup","governorate_id":16,"address":"rue x","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'invalid_payment_method');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"20123456","delivery_method":"pickup","is_test":true,"items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'forbidden_is_test');
  reset role;
  -- variante en rupture : non commandable
  update public.product_variants set availability = 'out_of_stock' where sku = 'AURA-0006-02';
  perform test.login();
  perform test.ok(not ((public.quote_cart('[{"sku":"AURA-0006-02","quantity":1}]'::jsonb, 'pickup', null, null))->>'can_order')::boolean, 'une variante en rupture bloque le panier');
  begin
    perform public.create_order('{"first_name":"A","last_name":"B","phone":"20123456","delivery_method":"pickup","items":[{"sku":"AURA-0006-02","quantity":1}]}');
    raise exception 'une variante en rupture ne doit pas être commandable';
  exception when sqlstate 'P0001' then null; end;
  reset role;
  update public.product_variants set availability = 'on_order' where sku = 'AURA-0006-02';
end $$;

-- 5. Idempotence : la même clé ne crée qu'une commande -------------------------------------------------
do $$ declare a jsonb; b jsonb; p jsonb := '{"idempotency_key":"11111111-2222-4333-8444-555555555555","first_name":"Ida","last_name":"Double","phone":"25111222","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}'; begin
  perform test.login();
  a := public.create_order(p); b := public.create_order(p);
  reset role;
  perform test.ok(a->>'number' = b->>'number', 'un double envoi renvoie la même commande');
  perform test.ok((select count(*) from public.orders where phone = '+21625111222') = 1, 'une seule commande créée');
end $$;

-- 6. Isolation entre clients ---------------------------------------------------------------------------
do $$ declare r jsonb; begin
  perform test.login('00000000-0000-4000-8000-00000000000a');
  r := public.create_order('{"first_name":"Alia","last_name":"A","phone":"20111222","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  insert into public.addresses (full_name, phone, governorate_id, city, street) values ('Alia A', '20111222', 16, 'Hammamet', '1 rue A');
  insert into public.pets (name, species) values ('Mimi', 'chat');
  insert into public.favorites (product_id) select id from public.products where ref = 'AURA-0001';
  perform test.ok((select count(*) from public.orders) = 1 and (select count(*) from public.order_items) = 1, 'A voit sa commande et ses lignes');
  perform test.ok((select count(*) from public.notifications) >= 0, 'A lit ses notifications');
  perform test.expect_error($q$update public.orders set total_millimes = 1$q$, '42501');
  perform test.expect_error($q$insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-00000000000a', 'admin')$q$, '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-00000000000b');
  perform test.ok((select count(*) from public.orders) = 0, 'B ne voit pas la commande de A');
  perform test.ok((select count(*) from public.addresses) = 0 and (select count(*) from public.pets) = 0 and (select count(*) from public.favorites) = 0, 'B ne voit ni adresses, ni animaux, ni favoris de A');
  perform test.ok((select count(*) from public.profiles) = 1, 'B ne lit que son profil');
  update public.pets set name = 'Piraté';
  reset role;
  perform test.ok((select name from public.pets limit 1) = 'Mimi', 'B ne peut pas modifier l''animal de A');
end $$;

-- 7. Staff : transitions de statut, historique, notification -------------------------------------------
do $$ declare oid uuid; n_sup bigint; begin
  select id into oid from public.orders where user_id = '00000000-0000-4000-8000-00000000000a';
  perform test.login('00000000-0000-4000-8000-00000000000b');
  perform test.expect_error(format('select public.set_order_status(%L, ''confirmed'', null)', oid), '42501');
  perform test.ok((select count(*) from public.variant_suppliers) = 0 and (select count(*) from public.suppliers) = 0, 'un client connecté ne lit aucun coût ni fournisseur');
  reset role;
  select count(*) into n_sup from public.variant_suppliers;   -- compté hors règles d'accès
  perform test.login('00000000-0000-4000-8000-00000000000c');
  perform test.ok((select count(*) from public.orders) >= 3, 'le staff voit toutes les commandes');
  perform test.ok(n_sup > 0 and (select count(*) from public.variant_suppliers) = n_sup, 'le staff lit toutes les données fournisseurs');
  perform test.expect_error(format('select public.set_order_status(%L, ''delivered'', null)', oid), 'invalid_transition');
  perform public.set_order_status(oid, 'pending_confirmation', null);
  perform public.set_order_status(oid, 'confirmed', 'Confirmée par téléphone');
  perform public.set_order_status(oid, 'preparing', null);
  perform public.set_order_status(oid, 'ready_to_ship', null);
  perform test.expect_error(format('select public.set_order_status(%L, ''shipped'', null)', oid), 'invalid_transition');  -- un retrait ne s'expédie pas
  perform public.set_order_status(oid, 'delivered', null);
  reset role;
  perform test.ok((select status = 'delivered' and confirmed_at is not null and shipped_at is null and delivered_at is not null from public.orders where id = oid), 'statut et horodatages');
  perform test.ok((select count(*) from public.order_status_history where order_id = oid) = 6, 'historique : 6 lignes');
  perform test.ok((select count(*) from public.notifications where user_id = '00000000-0000-4000-8000-00000000000a') >= 5, 'le client est notifié à chaque étape');
  perform test.ok((select count(*) from public.loyalty_transactions) = 0, 'fidélité désactivée : aucun point crédité');
end $$;

-- 8. Avis : réservés aux achats livrés --------------------------------------------------------------------
do $$ declare item uuid; pid uuid; begin
  select oi.id, v.product_id into item, pid from public.order_items oi join public.orders o on o.id = oi.order_id join public.product_variants v on v.id = oi.variant_id where o.user_id = '00000000-0000-4000-8000-00000000000a';
  perform test.login('00000000-0000-4000-8000-00000000000b');
  begin
    insert into public.reviews (order_item_id, rating, body) values (item, 5, 'faux avis');
    raise exception 'B ne doit pas pouvoir déposer un avis sur l''achat de A';
  exception when insufficient_privilege or check_violation then null; end;
  reset role;
  perform test.login('00000000-0000-4000-8000-00000000000a');
  insert into public.reviews (order_item_id, rating, body) values (item, 5, 'Très bien');  -- le produit est déduit de la ligne de commande
  reset role;
  perform test.ok((select status = 'pending' and product_id = pid from public.reviews where order_item_id = item), 'avis en attente de modération, rattaché au bon produit');
  perform test.login();
  perform test.ok((select count(*) from public.reviews) = 0, 'un avis non modéré n''est pas public');
  reset role;
end $$;

-- 9. Codes promo --------------------------------------------------------------------------------------------
do $$ declare q jsonb; begin
  insert into public.promo_codes (code, kind, value, min_order_millimes, starts_at, ends_at, usage_limit, is_active) values
    ('BIENVENUE10', 'percent', 10, 0, null, null, null, true),
    ('MOINS5', 'fixed', 5000, 30000, null, null, null, true),
    ('PORTOFFERT', 'free_shipping', 0, 0, null, null, null, true),
    ('VIEUX', 'percent', 50, 0, now() - interval '10 days', now() - interval '1 day', null, true),
    ('EPUISE', 'percent', 50, 0, null, null, 1, true);
  update public.promo_codes set used_count = 1 where code = 'EPUISE';
  perform test.login();
  q := public.quote_cart('[{"sku":"AURA-0006-01","quantity":2}]'::jsonb, 'delivery', 16::smallint, 'bienvenue10');
  perform test.ok((q->>'discount_millimes')::int = 3600 and (q->>'total_millimes')::int = 36000 - 3600 + 9000, 'remise de 10 %, code insensible à la casse');
  q := public.quote_cart('[{"sku":"AURA-0006-01","quantity":2}]'::jsonb, 'delivery', 16::smallint, 'MOINS5');
  perform test.ok((q->>'discount_millimes')::int = 5000, 'remise fixe de 5 DT');
  q := public.quote_cart('[{"sku":"AURA-0006-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, 'MOINS5');
  perform test.ok((q->>'discount_millimes')::int = 0, 'minimum de commande non atteint : pas de remise');
  q := public.quote_cart('[{"sku":"AURA-0006-01","quantity":2}]'::jsonb, 'delivery', 16::smallint, 'PORTOFFERT');
  perform test.ok((q->>'shipping_millimes')::int = 0, 'livraison offerte');
  perform test.ok(((public.quote_cart('[{"sku":"AURA-0006-01","quantity":2}]'::jsonb, 'pickup', null, 'VIEUX'))->>'discount_millimes')::int = 0, 'code expiré : pas de remise');
  perform test.ok(((public.quote_cart('[{"sku":"AURA-0006-01","quantity":2}]'::jsonb, 'pickup', null, 'EPUISE'))->>'discount_millimes')::int = 0, 'code épuisé : pas de remise');
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"26111222","delivery_method":"pickup","promo_code":"VIEUX","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'promo_invalid');
  perform public.create_order('{"first_name":"A","last_name":"B","phone":"26111222","delivery_method":"pickup","promo_code":"BIENVENUE10","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  reset role;
  perform test.ok((select used_count from public.promo_codes where code = 'BIENVENUE10') = 1, 'compteur d''utilisation incrémenté');
end $$;

-- 10. Garde-fou anti-abus : 5 commandes par téléphone et par heure ----------------------------------------
do $$ begin
  perform test.login();
  for i in 1..5 loop
    perform public.create_order('{"first_name":"A","last_name":"B","phone":"27111222","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}');
  end loop;
  perform test.expect_error($q$select public.create_order('{"first_name":"A","last_name":"B","phone":"27111222","delivery_method":"pickup","items":[{"sku":"AURA-0006-01","quantity":1}]}')$q$, 'too_many_orders');
  reset role;
end $$;

-- 11. Recherche tolérante -------------------------------------------------------------------------------------
do $$ begin
  perform test.login();
  perform test.ok((select count(*) from public.search_products('royal canin', 20)) = 20, 'recherche « royal canin »');
  perform test.ok((select count(*) from public.search_products('croquete chat', 20)) > 0, 'recherche avec faute de frappe');
  perform test.ok((select count(*) from public.search_products('4048422108764', 5)) = 1, 'recherche par EAN');
  perform test.ok((select count(*) from public.search_products('AURA-0001-01', 5)) = 1, 'recherche par SKU');
  reset role;
end $$;

-- 12. Alerte de retour en stock -------------------------------------------------------------------------------
do $$ declare vid uuid; begin
  select id into vid from public.product_variants where sku = 'AURA-0010-01';
  update public.product_variants set availability = 'out_of_stock' where id = vid;
  perform test.login('00000000-0000-4000-8000-00000000000b');
  insert into public.stock_alerts (variant_id, kind) values (vid, 'back_in_stock');
  reset role;
  update public.product_variants set availability = 'in_stock' where id = vid;
  perform test.ok(exists (select 1 from public.notifications where user_id = '00000000-0000-4000-8000-00000000000b' and kind = 'back_in_stock'), 'notification de retour en stock');
  perform test.ok((select notified_at is not null from public.stock_alerts where variant_id = vid), 'alerte marquée comme envoyée');
end $$;

-- 12 bis. Espace client : « Mes avis » et « Mes alertes » ne montrent que les siens --------------------------
do $$ declare vid uuid; n integer; begin
  select id into vid from public.product_variants where sku <> 'AURA-0010-01' order by sku limit 1;
  perform test.login('00000000-0000-4000-8000-00000000000a');
  perform test.ok((select count(*) from public.reviews r join public.order_items oi on oi.id = r.order_item_id
                    where r.user_id = '00000000-0000-4000-8000-00000000000a' and r.status = 'pending') = 1,
                  'le client relit son avis en attente, avec l''article concerné');
  update public.reviews set status = 'approved' where user_id = '00000000-0000-4000-8000-00000000000a';
  get diagnostics n = row_count;
  perform test.ok(n = 0, 'le client ne publie pas lui-même son avis');
  insert into public.stock_alerts (variant_id, kind) values (vid, 'back_in_stock');
  perform test.ok((select count(*) from public.stock_alerts) = 1 and (select count(*) from public.stock_alerts where variant_id = vid and notified_at is null) = 1,
                  'le client voit son alerte, pas celles des autres');
  reset role;
  perform test.login('00000000-0000-4000-8000-00000000000b');
  perform test.ok((select count(*) from public.reviews) = 0, 'l''avis en attente d''un autre client reste invisible');
  perform test.ok((select count(*) from public.stock_alerts where variant_id = vid) = 0, 'l''alerte d''un autre client reste invisible');
  delete from public.stock_alerts where variant_id = vid;
  get diagnostics n = row_count;
  perform test.ok(n = 0, 'un client ne retire pas l''alerte d''un autre');
  reset role;
  perform test.login('00000000-0000-4000-8000-00000000000a');
  delete from public.stock_alerts where variant_id = vid;
  get diagnostics n = row_count;
  perform test.ok(n = 1 and (select count(*) from public.stock_alerts) = 0, 'le client retire sa propre alerte');
  reset role;
end $$;

rollback;
\echo '  12 groupes de tests SQL réussis'
