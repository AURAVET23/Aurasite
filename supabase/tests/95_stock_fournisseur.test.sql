-- Tests du relevé de stock fournisseur (local, sans aucun appel réseau) : rythme, règles de prudence,
-- plafond de quantité, alertes. Transaction annulée à la fin : la base reste propre.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000f1', 'equipe-stock@test.tn', '{"first_name":"Equipe","last_name":"S"}'),
  ('00000000-0000-4000-8000-0000000000f2', 'client-stock@test.tn', '{"first_name":"Client","last_name":"S"}');
insert into public.staff (user_id, role) values ('00000000-0000-4000-8000-0000000000f1', 'admin');

-- Un fournisseur d'essai suivi, un autre non suivi, et 16 articles rattachés (L01 à L16, dans l'ordre des SKU).
insert into public.suppliers (id, name, stock_sync) values
  ('f0000000-0000-4000-8000-000000000001', 'Fournisseur d''essai suivi', true),
  ('f0000000-0000-4000-8000-000000000002', 'Fournisseur d''essai non suivi', false);
-- Identifiants fixes, dans l'ordre des numéros : les lots sont pris dans l'ordre L01, L02… (aucun hasard dans le test).
create temp table t_links on commit drop as
  select x.n, x.variant_id, x.sku, ('f1000000-0000-4000-8000-' || lpad(x.n::text, 12, '0'))::uuid as link_id
  from (select row_number() over (order by pv.sku) as n, pv.id as variant_id, pv.sku
          from public.product_variants pv where pv.is_active and pv.availability = 'on_order' order by pv.sku limit 16) x;
grant select on t_links to public;
insert into public.variant_suppliers (id, variant_id, supplier_id, supplier_product_id, supplier_url)
  select link_id, variant_id, 'f0000000-0000-4000-8000-000000000001', (1000 + n)::text,
         'https://fournisseur.exemple/web/product/' || (1000 + n) from t_links;
-- Aide : compte rendu « quantité q » pour les articles n1..n2, et pause entre deux passages.
create function pg_temp.lus(n1 integer, n2 integer, q integer) returns jsonb language sql as
  $$ select coalesce(jsonb_agg(jsonb_build_object('id', link_id, 'qty', q) order by n), '[]'::jsonb) from t_links where n between n1 and n2 $$;
create function pg_temp.plus_tard() returns void language sql as
  $$ update private.supplier_stock_runs set started_at = started_at - interval '10 minutes' $$;
create function pg_temp.etat(p_n integer) returns text language sql as
  $$ select pv.availability::text || '/' || coalesce(pv.max_order_qty::text, '-') from public.product_variants pv join t_links t on t.variant_id = pv.id where t.n = p_n $$;

-- 1. Personne d'autre que la fonction Edge ne prend ni ne rend un lot -------------------------------
do $$ begin
  perform test.login();
  perform test.expect_error('select public.supplier_stock_claim()', '42501');
  perform test.expect_error($q$select public.supplier_stock_report(1, '[]'::jsonb)$q$, '42501');
  perform test.expect_error('select public.admin_supplier_stock()', '42501');
  perform test.expect_error('select * from private.supplier_stock_runs', '42501');
  reset role;
  perform test.login('00000000-0000-4000-8000-0000000000f2');
  perform test.expect_error('select public.supplier_stock_claim()', '42501');
  perform test.expect_error('select public.admin_supplier_stock()', '42501');
  perform test.ok((select count(*) from public.variant_suppliers) = 0, 'un client ne lit aucune donnée fournisseur');
  reset role;
end $$;

-- 2. En pause par défaut ; une fois activé : un lot, puis rien avant le délai ------------------------
do $$ declare c jsonb; begin
  reset role;
  perform test.ok((select value from public.settings where key = 'supplier_stock.enabled') = 'false'::jsonb, 'relevé en pause tant qu''il n''est pas activé');
  set local role service_role;
  c := public.supplier_stock_claim();
  perform test.ok(c ->> 'reason' = 'disabled' and jsonb_array_length(c -> 'items') = 0, 'en pause : aucun lot');
  reset role;
  update public.settings set value = 'true'::jsonb where key = 'supplier_stock.enabled';
  update public.settings set value = '4'::jsonb where key = 'supplier_stock.batch_size';
  -- articles que le relevé ne doit jamais prendre
  update public.product_variants set availability = 'in_stock' where id = (select variant_id from t_links where n = 13);
  update public.product_variants set availability = 'unavailable' where id = (select variant_id from t_links where n = 14);
  update public.variant_suppliers set supplier_url = 'https://fournisseur.exemple/home/produits/croquettes' where id = (select link_id from t_links where n = 15);
  update public.variant_suppliers set supplier_id = 'f0000000-0000-4000-8000-000000000002' where id = (select link_id from t_links where n = 16);
  set local role service_role;
  c := public.supplier_stock_claim();
  perform test.ok(jsonb_array_length(c -> 'items') = 4 and (c ->> 'run') is not null, 'un lot de la taille réglée');
  perform test.ok((c -> 'items' -> 0 ->> 'url') ~ '^https://fournisseur\.exemple/web/product/[0-9]+$' and (c -> 'items' -> 0 ->> 'id') is not null, 'chaque article : identifiant et adresse de sa fiche');
  perform test.ok(public.supplier_stock_claim() ->> 'reason' = 'too_soon', 'un second appel trop rapproché repart les mains vides');
  reset role;
  perform test.ok((select count(*) from public.variant_suppliers vs join t_links t on t.link_id = vs.id where vs.stock_tried_at is not null) = 4, 'les articles pris sont marqués');
end $$;

-- 3. Compte rendu : disponible, rupture, erreur, non traité ----------------------------------------
do $$ declare c jsonb; r jsonb; run bigint; ids uuid[]; begin
  reset role;
  select id into run from private.supplier_stock_runs order by id desc limit 1;
  select array_agg(vs.id order by vs.id) into ids from public.variant_suppliers vs join t_links t on t.link_id = vs.id where vs.stock_tried_at is not null;
  perform test.ok(ids = (select array_agg(link_id order by n) from t_links where n <= 4), 'le premier lot prend les articles dans l''ordre de la file');
  set local role service_role;
  r := public.supplier_stock_report(run, jsonb_build_array(
    jsonb_build_object('id', ids[1], 'qty', 6),
    jsonb_build_object('id', ids[2], 'qty', 0),
    jsonb_build_object('id', ids[3], 'error', 'réponse 500'),
    jsonb_build_object('id', ids[4], 'skipped', true),
    jsonb_build_object('id', gen_random_uuid(), 'qty', 0),          -- article inconnu : ignoré
    jsonb_build_object('id', ids[1], 'qty', 0),                     -- doublon : ignoré
    '"n''importe quoi"'::jsonb), 'essai');
  reset role;
  perform test.ok(r ->> 'status' = 'applied' and (r ->> 'read_ok')::int = 2 and (r ->> 'read_failed')::int = 1 and (r ->> 'skipped')::int = 1, 'bilan du passage');
  perform test.ok((select pv.availability = 'supplier' and pv.max_order_qty = 6 from public.product_variants pv join public.variant_suppliers vs on vs.variant_id = pv.id where vs.id = ids[1]), '6 chez le fournisseur : disponible sur commande, plafond 6');
  perform test.ok((select pv.availability = 'out_of_stock' and pv.max_order_qty is null from public.product_variants pv join public.variant_suppliers vs on vs.variant_id = pv.id where vs.id = ids[2]), '0 chez le fournisseur : en rupture');
  perform test.ok((select pv.availability = 'on_order' and vs.stock_error = 'réponse 500' and vs.stock_fail_count = 1 and vs.stock_seen_qty is null from public.product_variants pv join public.variant_suppliers vs on vs.variant_id = pv.id where vs.id = ids[3]), 'lecture en erreur : rien ne change, l''échec est noté');
  perform test.ok((select vs.stock_tried_at is null from public.variant_suppliers vs where vs.id = ids[4]), 'article non traité : il repasse en tête de file');
  perform test.ok((select status = 'applied' and became_unavailable = 1 and became_available = 0 and note = 'essai' and finished_at is not null from private.supplier_stock_runs where id = run), 'passage inscrit au journal');
  set local role service_role;
  perform test.expect_error(format('select public.supplier_stock_report(%s, %L::jsonb)', run, '[]'), '22023');
  perform test.expect_error($q$select public.supplier_stock_report(987654321, '[]'::jsonb)$q$, '22023');
  reset role;
end $$;

-- 4. Le stock AURA et les décisions de l'équipe ne sont jamais touchés -----------------------------
do $$ declare c jsonb; r jsonb; begin
  reset role;
  perform pg_temp.plus_tard();
  update public.settings set value = '50'::jsonb where key = 'supplier_stock.batch_size';
  set local role service_role;
  c := public.supplier_stock_claim();
  reset role;
  perform test.ok(jsonb_array_length(c -> 'items') = 12, 'articles suivis : ni le stock AURA, ni l''indisponible, ni l''adresse non reconnue, ni le fournisseur non suivi');
  perform test.ok(not exists (select 1 from jsonb_array_elements(c -> 'items') e join t_links t on t.link_id = (e ->> 'id')::uuid where t.n >= 13), 'les quatre articles hors suivi sont absents du lot');
  -- L'équipe bloque un article pendant le passage : le compte rendu ne le rouvre pas.
  update public.product_variants set availability = 'unavailable' where id = (select variant_id from t_links where n = 5);
  set local role service_role;
  r := public.supplier_stock_report((c ->> 'run')::bigint, pg_temp.lus(1, 16, 9));
  reset role;
  perform test.ok(pg_temp.etat(5) = 'unavailable/-', 'article bloqué par l''équipe : laissé tel quel');
  perform test.ok(pg_temp.etat(13) = 'in_stock/-' and pg_temp.etat(14) = 'unavailable/-', 'stock AURA et indisponible : jamais modifiés');
  perform test.ok(pg_temp.etat(15) = 'on_order/-' and pg_temp.etat(16) = 'on_order/-', 'articles hors suivi : inchangés même s''ils figurent dans un compte rendu');
  perform test.ok((select count(*) from t_links t where pg_temp.etat(t.n::int) = 'supplier/9') = 11, 'les onze autres : disponibles sur commande, plafond 9');
  perform test.ok((r ->> 'became_available')::int = 1, 'un article en rupture est redevenu disponible');
end $$;

-- 5. Garde-fou : trop de passages à zéro d'un coup, rien n'est appliqué -----------------------------
do $$ declare c jsonb; r jsonb; begin
  reset role;
  perform test.ok((select value from public.settings where key = 'supplier_stock.max_off_share_percent') = '90'::jsonb, 'seuil du garde-fou par défaut : 90 % (une vraie rupture touche souvent la moitié d''un lot)');
  update public.settings set value = '60'::jsonb where key = 'supplier_stock.max_off_share_percent';   -- seuil abaissé pour l'essai
  perform pg_temp.plus_tard();
  set local role service_role;
  c := public.supplier_stock_claim();
  r := public.supplier_stock_report((c ->> 'run')::bigint, pg_temp.lus(1, 4, 9) || pg_temp.lus(6, 12, 0));   -- 7 zéros sur 11 lus
  reset role;
  perform test.ok(r ->> 'status' = 'suspect' and (r ->> 'became_unavailable')::int = 0, 'lot suspect : signalé');
  perform test.ok((select count(*) from t_links t where pg_temp.etat(t.n::int) = 'supplier/9') = 11, 'lot suspect : aucune disponibilité changée');
  perform test.ok((select count(*) from public.variant_suppliers vs join t_links t on t.link_id = vs.id where vs.stock_seen_qty = 0) = 0, 'lot suspect : aucune quantité enregistrée');
  perform test.ok((select note ~ '7 article\(s\) sur 11' from private.supplier_stock_runs where status = 'suspect'), 'raison notée pour l''équipe');
  -- Le même constat, en dessous du seuil (5 zéros sur 11), est appliqué.
  perform pg_temp.plus_tard();
  set local role service_role;
  c := public.supplier_stock_claim();
  r := public.supplier_stock_report((c ->> 'run')::bigint, pg_temp.lus(1, 6, 9) || pg_temp.lus(7, 12, 0));
  reset role;
  perform test.ok(r ->> 'status' = 'applied' and (r ->> 'became_unavailable')::int = 6, 'sous le seuil : les ruptures sont appliquées');
  perform test.ok(pg_temp.etat(7) = 'out_of_stock/-' and pg_temp.etat(1) = 'supplier/9', 'rupture et disponible côte à côte');
end $$;

-- 6. Panier : pas plus que ce que le fournisseur peut livrer --------------------------------------
do $$ declare q jsonb; s text; live jsonb; begin
  reset role;
  select sku into s from t_links where n = 1;
  perform test.login();
  q := public.quote_cart(jsonb_build_array(jsonb_build_object('sku', s, 'quantity', 9)), 'pickup', null, null);
  perform test.ok(jsonb_array_length(coalesce(q -> 'messages', '[]'::jsonb)) = 0 or not exists (select 1 from jsonb_array_elements(q -> 'messages') m where m ->> 'level' = 'error'), '9 demandés, 9 disponibles : accepté');
  q := public.quote_cart(jsonb_build_array(jsonb_build_object('sku', s, 'quantity', 10)), 'pickup', null, null);
  perform test.ok(exists (select 1 from jsonb_array_elements(q -> 'messages') m where m ->> 'code' = 'insufficient_stock' and m ->> 'message' ~ '9 disponible'), '10 demandés, 9 disponibles : refusé avec la quantité possible');
  perform test.expect_error(format($q$select public.create_order('{"first_name":"Leila","last_name":"Test","phone":"20990003","delivery_method":"pickup","items":[{"sku":"%s","quantity":10}]}'::jsonb)$q$, s), 'P0001');
  live := public.catalog_live();
  perform test.ok((live -> s ->> 4)::int = 9 and live -> s ->> 2 = 'supplier', 'le site reçoit le plafond de l''article');
  perform test.ok((select live -> t.sku ->> 4 is null from t_links t where t.n = 13), 'pas de plafond pour un article du stock AURA');
  reset role;
  -- Le plafond ne s'applique qu'à l'état « chez le fournisseur ».
  update public.product_variants set availability = 'in_stock' where sku = s;
  perform test.login();
  q := public.quote_cart(jsonb_build_array(jsonb_build_object('sku', s, 'quantity', 10)), 'pickup', null, null);
  perform test.ok(not exists (select 1 from jsonb_array_elements(coalesce(q -> 'messages', '[]'::jsonb)) m where m ->> 'code' = 'insufficient_stock'), 'article passé en stock AURA : plus de plafond fournisseur');
  reset role;
  update public.product_variants set availability = 'supplier' where sku = s;
end $$;

-- 7. Alerte « prévenez-moi » : elle part quand la rupture prend fin, sans dire « en stock » ---------
do $$ declare c jsonb; vid uuid; begin
  reset role;
  select variant_id into vid from t_links where n = 7;   -- en rupture
  perform test.login('00000000-0000-4000-8000-0000000000f2');
  insert into public.stock_alerts (variant_id, kind) values (vid, 'back_in_stock');
  reset role;
  perform pg_temp.plus_tard();
  set local role service_role;
  c := public.supplier_stock_claim();
  perform public.supplier_stock_report((c ->> 'run')::bigint, pg_temp.lus(1, 6, 9) || pg_temp.lus(7, 7, 3) || pg_temp.lus(8, 12, 0));
  reset role;
  perform test.ok(pg_temp.etat(7) = 'supplier/3', 'le fournisseur est réapprovisionné : de nouveau disponible sur commande');
  perform test.ok((select title = 'De nouveau disponible' from public.notifications where user_id = '00000000-0000-4000-8000-0000000000f2' and kind = 'back_in_stock'), 'le client est prévenu, sans le mot « stock »');
  perform test.ok((select subject ~ '^De nouveau disponible : ' and payload ->> 'title' = 'De nouveau disponible' from public.email_outbox where kind = 'back_in_stock' and to_email = 'client-stock@test.tn'), 'e-mail du même titre');
  perform test.ok((select notified_at is not null from public.stock_alerts where variant_id = vid), 'alerte servie une seule fois');
end $$;

-- 8. Deux fournisseurs suivis pour un même article : les quantités s'ajoutent -----------------------
do $$ declare c jsonb; vid uuid; l2 uuid := gen_random_uuid(); begin
  reset role;
  select variant_id into vid from t_links where n = 8;   -- en rupture chez le premier
  insert into public.suppliers (id, name, stock_sync) values ('f0000000-0000-4000-8000-000000000003', 'Second fournisseur d''essai', true);
  insert into public.variant_suppliers (id, variant_id, supplier_id, supplier_url) values (l2, vid, 'f0000000-0000-4000-8000-000000000003', 'https://second.exemple/product/77');
  perform pg_temp.plus_tard();
  set local role service_role;
  c := public.supplier_stock_claim();
  perform public.supplier_stock_report((c ->> 'run')::bigint, jsonb_build_array(jsonb_build_object('id', l2, 'qty', 5)));
  reset role;
  perform test.ok(pg_temp.etat(8) = 'supplier/5', 'rupture chez l''un, 5 chez l''autre : disponible, plafond 5');
end $$;

-- 9. Ce que l'équipe voit dans l'administration ---------------------------------------------------
do $$ declare a jsonb; begin
  reset role;
  update public.variant_suppliers set stock_fail_count = 3, stock_error = 'réponse 500' where id = (select link_id from t_links where n = 9);
  perform test.login('00000000-0000-4000-8000-0000000000f1');
  a := public.admin_supplier_stock();
  reset role;
  perform test.ok((a ->> 'enabled')::boolean and not (a ->> 'ready')::boolean, 'actif, mais adresse de la fonction pas encore réglée');
  -- 15 rattachements relevables (14 chez le premier fournisseur, 1 chez le second) ; 3 hors suivi (stock AURA, 2 indisponibles).
  perform test.ok((a ->> 'followed')::int = 12 and (a ->> 'not_followed')::int = 3, 'articles suivis et non suivis');
  perform test.ok((a ->> 'available')::int = 8 and (a ->> 'out')::int = 4, 'répartition disponible / rupture');
  perform test.ok((a ->> 'suspect_24h')::int = 1 and a -> 'last_suspect' ->> 'note' ~ 'zéro', 'lot suspect visible');
  perform test.ok((a ->> 'failing_count')::int = 1 and a -> 'failing' -> 0 ->> 'error' = 'réponse 500' and (a -> 'failing' -> 0 ->> 'sku') is not null, 'lectures en échec répété listées');
  perform test.ok(a::text !~ 'fournisseur\.exemple' and a::text !~ 'Fournisseur d''essai', 'ni nom ni adresse de fournisseur dans ce bilan');
  -- Mise en pause par un administrateur : plus aucun lot.
  perform test.login('00000000-0000-4000-8000-0000000000f1');
  perform public.set_setting('supplier_stock.enabled', 'false'::jsonb);
  reset role;
  perform pg_temp.plus_tard();
  set local role service_role;
  perform test.ok(public.supplier_stock_claim() ->> 'reason' = 'disabled', 'mis en pause par un administrateur : plus aucun lot');
  reset role;
end $$;

-- 10. Journal d'audit : les mesures du relevé n'y entrent pas, les vrais changements si ---------------
do $$ declare c jsonb; n0 integer; vid uuid; begin
  reset role;
  perform test.ok((select value from public.settings where key = 'supplier_stock.min_interval_seconds') = '100'::jsonb, 'délai entre deux passages : moins de 2 minutes');
  update public.settings set value = 'true'::jsonb where key = 'supplier_stock.enabled';
  perform pg_temp.plus_tard();
  delete from public.audit_log;
  set local role service_role;
  c := public.supplier_stock_claim();
  perform public.supplier_stock_report((c ->> 'run')::bigint, pg_temp.lus(1, 4, 9) || pg_temp.lus(6, 6, 0));
  reset role;
  perform test.ok((select count(*) from public.audit_log where entity = 'variant_suppliers') = 0, 'un passage du relevé n''ajoute aucune ligne de mesure au journal');
  select variant_id into vid from t_links where n = 6;
  perform test.ok((select count(*) from public.audit_log where entity = 'product_variants' and entity_id = vid::text and diff -> 'availability' ->> 'new' = 'out_of_stock' and not diff ? 'max_order_qty') = 1, 'un passage en rupture reste journalisé');
  update public.variant_suppliers set cost_millimes = 1234 where id = (select link_id from t_links where n = 1);
  perform test.ok((select count(*) from public.audit_log where entity = 'variant_suppliers' and diff ? 'cost_millimes') = 1, 'un changement de coût reste journalisé');
end $$;

-- 11. Ménage nocturne : il retire les lignes techniques, pas les vrais changements -------------------
do $$ declare r jsonb; begin
  reset role;
  delete from public.audit_log;
  insert into public.audit_log (action, entity, entity_id, diff, created_at) values
    ('UPDATE', 'variant_suppliers', 'a', '{"stock_tried_at":{"old":null,"new":"2026-12-29"}}', now()),
    ('UPDATE', 'product_variants', 'b', '{"max_order_qty":{"old":5,"new":4}}', now()),
    ('UPDATE', 'product_variants', 'c', '{"availability":{"old":"supplier","new":"out_of_stock"},"max_order_qty":{"old":5,"new":null}}', now()),
    ('UPDATE', 'product_variants', 'd', '{"price_millimes":{"old":1000,"new":1200}}', now()),
    ('UPDATE', 'product_variants', 'e', '{"price_millimes":{"old":1000,"new":1200}}', now() - interval '400 days'),
    ('DELETE', 'promo_codes', 'f', '{"code":"X"}', now());
  insert into private.supplier_stock_runs (started_at, status) values (now() - interval '20 days', 'applied');
  r := private.housekeeping();
  perform test.ok((r ->> 'mesures')::int = 2 and (r ->> 'journal_ancien')::int = 1 and (r ->> 'passages')::int = 1, 'ménage : 2 lignes de mesure, 1 ligne de plus d''un an, 1 vieux passage');
  perform test.ok((select array_agg(entity_id order by entity_id) from public.audit_log) = array['c', 'd', 'f'], 'changement de disponibilité, de prix et suppression : conservés');
  perform test.ok((private.housekeeping() ->> 'mesures')::int = 0, 'un second ménage ne trouve plus rien');
  perform test.login();
  perform test.expect_error('select private.housekeeping()', '42501');
  reset role;
end $$;

\echo '  11 groupes de tests du stock fournisseur réussis'
rollback;
