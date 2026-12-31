-- Données d'essai de tests/admin-pages.mjs (base locale jetable uniquement).
insert into public.suppliers (id, name, stock_sync) values ('f0000000-0000-4000-8000-0000000000d1', 'Fournisseur d''essai', true) on conflict do nothing;
insert into public.variant_suppliers (variant_id, supplier_id, supplier_product_id, supplier_url, stock_seen_qty, stock_checked_at)
  select id, 'f0000000-0000-4000-8000-0000000000d1', '9' || right(replace(sku, '-', ''), 6), 'https://fournisseur.exemple/web/product/9' || right(replace(sku, '-', ''), 6), case when sku = 'AURA-0007-01' then 0 else 12 end, now()
  from public.product_variants where sku in ('AURA-0006-01', 'AURA-0007-01') on conflict do nothing;
insert into public.supplier_candidates (supplier_id, supplier_product_id, name, ean, price_millimes, cost_millimes, stock_qty, supplier_url) values
  ('f0000000-0000-4000-8000-0000000000d1', '1', 'Collier d''essai 45 cm', '4022853242778', 65000, 50000, 7, 'https://fournisseur.exemple/web/product/1'),
  ('f0000000-0000-4000-8000-0000000000d1', '2', 'Présentoir de magasin', null, 2213999, 1800000, 10, 'https://fournisseur.exemple/web/product/2'),
  ('f0000000-0000-4000-8000-0000000000d1', '3', 'Présentoir vide 4 faces', null, null, null, null, 'https://fournisseur.exemple/web/product/3') on conflict do nothing;
insert into public.contact_messages (name, phone, message) values ('Essai Note', '+21622333555', 'Message d''essai : le collier est-il disponible ?');
insert into private.supplier_stock_runs (finished_at, claimed, read_ok, status) values (now(), 2, 2, 'applied');
insert into public.stock_alerts (user_id, email, phone, variant_id)
  select null, a.email, a.phone, v.id from public.product_variants v, (values (null, '+21622333444'), ('attente@essai.test', null)) a (email, phone) where v.sku = 'AURA-0006-01';
