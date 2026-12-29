-- Tests des nouveaux articles du fournisseur (local, sans appel réseau) : parcours quotidien, liste privée, décision.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'equipe-nouv@test.tn', '{"first_name":"Equipe","last_name":"N"}'),
  ('00000000-0000-4000-8000-0000000000a2', 'client-nouv@test.tn', '{"first_name":"Client","last_name":"N"}');
insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-0000000000a1', 'admin');
insert into public.suppliers (id, name, stock_sync) values ('f0000000-0000-4000-8000-0000000000c1', 'Fournisseur d''essai (catalogue)', true);
insert into public.variant_suppliers (variant_id, supplier_id, supplier_product_id, supplier_url)
  select pv.id, 'f0000000-0000-4000-8000-0000000000c1', (100 + row_number() over (order by pv.sku))::text,
         'https://fournisseur.exemple/web/product/' || (100 + row_number() over (order by pv.sku))
  from public.product_variants pv order by pv.sku limit 3;
create function pg_temp.plus_tard() returns void language sql as
  $$ update private.supplier_catalog_state set claimed_at = claimed_at - interval '6 minutes' $$;

-- 1. Personne d'autre que la fonction Edge ne parcourt ; personne d'autre que l'équipe ne lit --------
do $$ begin
  perform test.login();
  perform test.expect_error('select public.supplier_catalog_claim()', '42501');
  perform test.expect_error($q$select public.supplier_catalog_report('f0000000-0000-4000-8000-0000000000c1', '[]'::jsonb, 2, false)$q$, '42501');
  perform test.expect_error('select * from public.supplier_candidates', '42501');
  perform test.expect_error('select public.admin_supplier_catalog()', '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000a2');
  perform test.ok((select count(*) from public.supplier_candidates) = 0, 'un client ne lit aucun article proposé');
  perform test.expect_error($q$select public.admin_decide_candidate(gen_random_uuid(), 'wanted')$q$, '42501');
  perform test.expect_error('select public.supplier_catalog_claim()', '42501');
  reset role;
end $$;

-- 2. En pause par défaut ; activé : une tranche, la liste de ce qui est déjà connu, puis attente ------
do $$ declare c jsonb; begin
  reset role;
  set local role service_role;
  perform test.ok(public.supplier_catalog_claim() ->> 'reason' = 'disabled', 'recherche en pause tant qu''elle n''est pas activée');
  reset role;
  update public.settings set value = 'true'::jsonb where key = 'supplier_catalog.enabled';
  set local role service_role;
  c := public.supplier_catalog_claim();
  perform test.ok(c ->> 'base' = 'https://fournisseur.exemple/web' and (c ->> 'page')::int = 1 and (c ->> 'pages')::int = 6, 'tranche : site, première page, six pages');
  perform test.ok(c -> 'known' @> '[101, 102, 103]'::jsonb and jsonb_array_length(c -> 'known') = 3, 'les articles déjà dans la boutique sont annoncés comme connus');
  perform test.ok(public.supplier_catalog_claim() ->> 'reason' = 'too_soon', 'pas de seconde tranche avant 5 minutes');
  reset role;
end $$;

-- 3. Compte rendu : les inconnus sont rangés « à trier », les données douteuses sont laissées vides ----
do $$ declare r jsonb; begin
  set local role service_role;
  r := public.supplier_catalog_report('f0000000-0000-4000-8000-0000000000c1', jsonb_build_array(
    jsonb_build_object('pid', '201', 'name', 'Collier ajustable 45 cm noir', 'ean', '4022853242778', 'price', 65000, 'cost', 50000, 'qty', 7, 'image', 'https://fournisseur.exemple/admin/viewimage.php?file=A.jpg'),
    jsonb_build_object('pid', '202', 'name', 'Présentoir de magasin', 'ean', 'pas-un-code', 'price', null, 'cost', 'abc', 'qty', -3, 'image', 'javascript:alert(1)'),
    jsonb_build_object('pid', '101', 'name', 'Déjà dans la boutique'),
    jsonb_build_object('pid', '../etc', 'name', 'Numéro invalide'),
    jsonb_build_object('pid', '203', 'name', '   '),
    '"n''importe quoi"'::jsonb), 7, false, null);
  reset role;
  perform test.ok((r ->> 'recorded')::int = 2, 'deux articles enregistrés sur six lignes reçues');
  perform test.ok((select status = 'new' and price_millimes = 65000 and cost_millimes = 50000 and stock_qty = 7 and ean = '4022853242778' and supplier_url = 'https://fournisseur.exemple/web/product/201' from public.supplier_candidates where supplier_product_id = '201'), 'article complet, à trier, adresse reconstruite par la base');
  perform test.ok((select ean is null and price_millimes is null and cost_millimes is null and stock_qty is null and image_url is null from public.supplier_candidates where supplier_product_id = '202'), 'code-barres, prix, quantité et photo douteux : laissés vides');
  perform test.ok((select count(*) from public.supplier_candidates) = 2, 'article déjà en boutique, numéro invalide, nom vide : ignorés');
  perform test.ok((select next_page = 7 and completed_at is null from private.supplier_catalog_state), 'le parcours reprendra à la page annoncée');
  perform test.ok((select count(*) from public.products where name ilike '%Collier ajustable 45%') = 0 and (select count(*) from public.product_variants) = 2301, 'rien n''entre dans la boutique sans décision');
end $$;

-- 4. Suite et fin du parcours : un seul par jour ---------------------------------------------------
do $$ declare c jsonb; begin
  reset role;
  perform pg_temp.plus_tard();
  set local role service_role;
  c := public.supplier_catalog_claim();
  perform test.ok((c ->> 'page')::int = 7 and c -> 'known' @> '[201, 202]'::jsonb, 'tranche suivante ; les articles déjà proposés ne seront pas relus');
  perform public.supplier_catalog_report('f0000000-0000-4000-8000-0000000000c1', '[]'::jsonb, 1, true, null);
  reset role;
  perform test.ok((select next_page = 1 and completed_at is not null from private.supplier_catalog_state), 'fin de liste : parcours terminé');
  perform pg_temp.plus_tard();
  set local role service_role;
  perform test.ok(public.supplier_catalog_claim() ->> 'reason' = 'done_today', 'pas de second parcours le même jour');
  reset role;
  update private.supplier_catalog_state set completed_at = now() - interval '21 hours';
  set local role service_role;
  perform test.ok((public.supplier_catalog_claim() ->> 'page')::int = 1, 'le lendemain, le parcours repart de la première page');
  perform test.expect_error($q$select public.supplier_catalog_report('f0000000-0000-4000-8000-0000000000c9', '[]'::jsonb, 2, false)$q$, '22023');
  reset role;
end $$;

-- 5. Décision de l'équipe ; un article revu au parcours suivant garde sa décision --------------------
do $$ declare a jsonb; id1 uuid; id2 uuid; begin
  reset role;
  select id into id1 from public.supplier_candidates where supplier_product_id = '201';
  select id into id2 from public.supplier_candidates where supplier_product_id = '202';
  perform test.login('00000000-0000-4000-8000-0000000000a1');
  perform test.ok((select count(*) from public.supplier_candidates where cost_millimes = 50000) = 1, 'l''équipe lit la liste, prix d''achat compris');
  perform public.admin_decide_candidate(id1, 'wanted');
  perform public.admin_decide_candidate(id2, 'ignored');
  perform test.expect_error(format($q$select public.admin_decide_candidate(%L, 'added')$q$, id1), '22023');
  perform test.expect_error(format($q$update public.supplier_candidates set status = 'added' where id = %L$q$, id1), '42501');
  a := public.admin_supplier_catalog();
  reset role;
  perform test.ok((select status = 'wanted' and decided_by = '00000000-0000-4000-8000-0000000000a1' and decided_at is not null from public.supplier_candidates where id = id1), 'oui : retenu, avec son auteur');
  perform test.ok((select status from public.supplier_candidates where id = id2) = 'ignored', 'non : écarté');
  perform test.ok((a -> 'counts' ->> 'wanted')::int = 1 and (a -> 'counts' ->> 'ignored')::int = 1 and (a ->> 'enabled')::boolean, 'compteurs de l''administration');
  set local role service_role;
  perform public.supplier_catalog_report('f0000000-0000-4000-8000-0000000000c1', jsonb_build_array(jsonb_build_object('pid', '202', 'name', 'Présentoir de magasin', 'qty', 4)), 2, false, 'essai');
  reset role;
  perform test.ok((select status = 'ignored' and stock_qty = 4 from public.supplier_candidates where id = id2), 'article écarté revu plus tard : toujours écarté, quantité mise à jour');
  perform test.ok((select count(*) from public.audit_log where entity = 'supplier_candidates') = 0, 'cette liste n''alimente pas le journal des modifications');
end $$;

\echo '  5 groupes de tests des nouveaux articles réussis'
rollback;
