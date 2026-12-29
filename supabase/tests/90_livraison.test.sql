-- Tests des frais de livraison : classes d'expédition et grille au poids (local).
-- Transaction annulée à la fin : la base reste propre.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e1', 'equipe-liv@test.tn', '{"first_name":"Equipe","last_name":"L"}');
insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-0000000000e1', 'admin');

-- 1. Le classement vient bien du catalogue ---------------------------------------------------------
do $$ begin
  reset role;
  perform test.ok((select shipping_class from public.categories where path = 'chien/jouets') = 'standard', 'rayon jouets : petit colis ordinaire');
  perform test.ok((select shipping_class from public.categories where path = 'chat/arbres-a-chat-et-griffoirs') is null, 'arbres à chat : non classé, frais à confirmer');
  perform test.ok((select shipping_class from public.products where slug = 'felican-crocky-conteneur-hermetique-a-croquettes') = 'bulky', 'conteneur : exception encombrante dans un rayon ordinaire');
  perform test.ok((select shipping_class from public.products where slug = 'felican-pelle-a-litiere') = 'standard', 'pelle à litière : exception ordinaire dans un rayon non classé');
  perform test.ok((select count(*) from public.categories where shipping_class = 'bulky') = 0 and (select count(*) from public.categories where shipping_class = 'standard') = 31, '31 rayons ordinaires');
  perform test.expect_error($q$update public.categories set shipping_class = 'leger' where path = 'chien/jouets'$q$, '23514');
  perform test.ok((select count(*) from public.shipping_rates where is_active) = 3, 'trois tranches actives');
end $$;

-- 2. Article sans poids d'un rayon ordinaire : 9 DT, sans poids inventé ----------------------------
do $$ declare q jsonb; begin
  reset role;
  perform test.ok((select weight_g from public.product_variants where sku = 'AURA-0001-01') is null, 'le poids de l''article reste inconnu en base');
  perform test.login();
  q := public.quote_cart('[{"sku":"AURA-0001-01","quantity":3}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'shipping_millimes')::int = 9000 and not (q->>'shipping_to_confirm')::boolean, 'petit colis ordinaire : 9 DT');
  perform test.ok(q->>'total_weight_g' is null, 'le poids total n''est pas annoncé quand il n''est pas connu');
  perform test.ok((q->>'total_millimes')::int = (q->>'subtotal_millimes')::int + 9000, 'total = sous-total + 9 DT');
  -- exception ordinaire dans un rayon non classé
  q := public.quote_cart('[{"sku":"AURA-0195-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'shipping_millimes')::int = 9000, 'fiche déclarée ordinaire : 9 DT');
end $$;

-- 3. Encombrant ou non classé sans poids : à confirmer, même mêlé à un petit colis ------------------
do $$ declare q jsonb; begin
  perform test.login();
  q := public.quote_cart('[{"sku":"AURA-0144-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok(q->>'shipping_millimes' is null and q->>'shipping_to_confirm_reason' = 'unknown_weight', 'fiche encombrante d''un rayon ordinaire : à confirmer');
  q := public.quote_cart('[{"sku":"AURA-0001-01","quantity":1},{"sku":"AURA-0144-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok(q->>'shipping_millimes' is null and (q->>'shipping_to_confirm')::boolean, 'un encombrant dans le panier : tout le panier est à confirmer');
  perform test.ok((q->>'total_millimes')::int = (q->>'subtotal_millimes')::int, 'aucun frais n''est ajouté tant qu''il n''est pas confirmé');
  -- le retrait reste gratuit, quel que soit l'article
  q := public.quote_cart('[{"sku":"AURA-0144-01","quantity":1}]'::jsonb, 'pickup', null, null);
  perform test.ok((q->>'shipping_millimes')::int = 0 and not (q->>'shipping_to_confirm')::boolean, 'retrait : gratuit');
end $$;

-- 4. Grille au poids : 5 kg, 20 kg, 50 kg ---------------------------------------------------------
do $$ declare q jsonb; begin
  perform test.login();
  -- 11 kg : deuxième tranche ; un petit article sans poids à côté ne change pas la tranche
  q := public.quote_cart('[{"sku":"AURA-0042-01","quantity":1},{"sku":"AURA-0001-01","quantity":2}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'shipping_millimes')::int = 10700, '11 kg et deux petits articles : 10,700 DT');
  perform test.ok(q->>'total_weight_g' is null, 'poids total non annoncé : une partie du colis n''est pas pesée');
  -- 22 kg : troisième tranche
  q := public.quote_cart('[{"sku":"AURA-0042-01","quantity":2}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'shipping_millimes')::int = 16050 and (q->>'total_weight_g')::int = 22000, '22 kg : 16,050 DT');
  -- 55 kg : aucun tarif, à confirmer
  q := public.quote_cart('[{"sku":"AURA-0042-01","quantity":5}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok(q->>'shipping_millimes' is null and q->>'shipping_to_confirm_reason' = 'no_rate', '55 kg : à confirmer');
  -- bornes : 5 000 g est encore dans la première tranche
  reset role;
  update public.product_variants set weight_g = 5000 where sku = 'AURA-0006-01';
  perform test.login();
  q := public.quote_cart('[{"sku":"AURA-0006-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'shipping_millimes')::int = 9000, '5 kg tout juste : 9 DT');
  q := public.quote_cart('[{"sku":"AURA-0006-01","quantity":4}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'shipping_millimes')::int = 10700, '20 kg tout juste : 10,700 DT');
  reset role;
  update public.product_variants set weight_g = 85 where sku = 'AURA-0006-01';
end $$;

-- 5. Commande : les frais et le poids enregistrés suivent la même règle ----------------------------
do $$ declare r jsonb; o public.orders; begin
  perform test.login();
  r := public.create_order('{"first_name":"Leila","last_name":"Test","phone":"20990001","delivery_method":"delivery","governorate_id":16,"city":"Hammamet","address":"3 rue du Port","items":[{"sku":"AURA-0001-01","quantity":1}]}'::jsonb);
  reset role;
  select * into o from public.orders where number = r->>'number';
  perform test.ok(o.shipping_millimes = 9000 and o.total_weight_g is null and o.total_millimes = o.subtotal_millimes + 9000, 'commande d''un petit colis : 9 DT, poids non renseigné');
  perform test.login();
  r := public.create_order('{"first_name":"Leila","last_name":"Test","phone":"20990002","delivery_method":"delivery","governorate_id":16,"city":"Hammamet","address":"3 rue du Port","items":[{"sku":"AURA-0144-01","quantity":1}]}'::jsonb);
  reset role;
  select * into o from public.orders where number = r->>'number';
  perform test.ok(o.shipping_millimes is null and o.total_millimes = o.subtotal_millimes, 'commande d''un encombrant : frais à confirmer, non comptés dans le total');
end $$;

-- 6. Livraison offerte : seulement quand un tarif s'applique ----------------------------------------
do $$ declare q jsonb; begin
  reset role;
  update public.settings set value = '1000'::jsonb where key = 'shipping.free_threshold_millimes';
  perform test.login();
  q := public.quote_cart('[{"sku":"AURA-0001-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok((q->>'shipping_millimes')::int = 0, 'seuil atteint, petit colis : livraison offerte');
  q := public.quote_cart('[{"sku":"AURA-0144-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok(q->>'shipping_millimes' is null and (q->>'shipping_to_confirm')::boolean, 'seuil atteint, encombrant : toujours à confirmer');
  reset role;
  update public.settings set value = 'null'::jsonb where key = 'shipping.free_threshold_millimes';
end $$;

-- 7. Le propriétaire peut changer un classement : l'effet est immédiat -------------------------------
do $$ declare q jsonb; begin
  reset role;
  update public.categories set shipping_class = null where path = 'chien/friandises-et-os-a-macher';
  perform test.login();
  q := public.quote_cart('[{"sku":"AURA-0001-01","quantity":1}]'::jsonb, 'delivery', 16::smallint, null);
  perform test.ok(q->>'shipping_millimes' is null and q->>'shipping_to_confirm_reason' = 'unknown_weight', 'rayon déclassé : de nouveau à confirmer');
  reset role;
  update public.categories set shipping_class = 'standard' where path = 'chien/friandises-et-os-a-macher';
end $$;

\echo '  7 groupes de tests de livraison réussis'
rollback;
