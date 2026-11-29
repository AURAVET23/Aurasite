-- ============================================================================
-- AURA PET SHOP — 08. Politiques RLS
-- ----------------------------------------------------------------------------
-- Principes :
--   * RLS activée sur toutes les tables de public (garde-fou en fin de fichier) ;
--   * auth.uid() et is_staff()/is_admin() toujours enveloppés dans (select …) :
--     évalués une fois par requête et non par ligne ;
--   * une seule politique permissive par table et par action (pas de cumul) ;
--   * staff : accès complet via is_staff() ; suppressions, table staff et écriture
--     des paramètres : is_admin() ;
--   * tables privées (fournisseurs, coûts, audit, codes promo…) : staff uniquement ;
--   * orders / order_items : aucune politique d'insertion — création uniquement
--     par la fonction create_order (security definer).
-- Les privilèges (GRANT) sont dans la migration suivante : sans GRANT, la
-- politique seule ne donne aucun accès.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Écriture réservée au staff (modèle commun)
--    insert / update : is_staff() ; delete : is_admin()
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    -- catalogue
    'brands', 'categories', 'products', 'product_variants', 'product_images', 'product_relations',
    'collections', 'collection_products', 'banners', 'bundles', 'bundle_items', 'promo_codes',
    -- privé fournisseurs
    'suppliers', 'variant_suppliers', 'supplier_price_imports', 'supplier_price_changes',
    -- commandes / contenu
    'shipping_rates', 'order_item_costs', 'articles', 'newsletter_subscribers'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_staff_insert', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check ((select public.is_staff()))', t || '_staff_insert', t);

    execute format('drop policy if exists %I on public.%I', t || '_staff_update', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using ((select public.is_staff())) with check ((select public.is_staff()))', t || '_staff_update', t);

    execute format('drop policy if exists %I on public.%I', t || '_admin_delete', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
         using ((select public.is_admin()))', t || '_admin_delete', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Lecture staff uniquement (tables privées)
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'promo_codes', 'suppliers', 'variant_suppliers', 'supplier_price_imports', 'supplier_price_changes',
    'order_item_costs', 'newsletter_subscribers', 'search_log', 'audit_log'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_staff_select', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
         using ((select public.is_staff()))', t || '_staff_select', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Lecture publique du catalogue (anon + authenticated) ; le staff voit tout
-- ---------------------------------------------------------------------------
drop policy if exists governorates_select on public.governorates;
create policy governorates_select on public.governorates
  for select to anon, authenticated
  using (true);

drop policy if exists brands_select on public.brands;
create policy brands_select on public.brands
  for select to anon, authenticated
  using (is_active or (select public.is_staff()));

drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories
  for select to anon, authenticated
  using (is_active or (select public.is_staff()));

drop policy if exists products_select on public.products;
create policy products_select on public.products
  for select to anon, authenticated
  using (status = 'published' or (select public.is_staff()));

-- variantes actives de produits publiés
drop policy if exists product_variants_select on public.product_variants;
create policy product_variants_select on public.product_variants
  for select to anon, authenticated
  using (
    (is_active and exists (
       select 1 from public.products p
       where p.id = product_variants.product_id and p.status = 'published'))
    or (select public.is_staff())
  );

-- images et relations : uniquement celles de produits publiés
drop policy if exists product_images_select on public.product_images;
create policy product_images_select on public.product_images
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.products p
      where p.id = product_images.product_id and p.status = 'published')
    or (select public.is_staff())
  );

drop policy if exists product_relations_select on public.product_relations;
create policy product_relations_select on public.product_relations
  for select to anon, authenticated
  using (
    (exists (
       select 1 from public.products p
       where p.id = product_relations.product_id and p.status = 'published')
     and exists (
       select 1 from public.products p
       where p.id = product_relations.related_product_id and p.status = 'published'))
    or (select public.is_staff())
  );

drop policy if exists collections_select on public.collections;
create policy collections_select on public.collections
  for select to anon, authenticated
  using (is_active or (select public.is_staff()));

drop policy if exists collection_products_select on public.collection_products;
create policy collection_products_select on public.collection_products
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.collections c
      where c.id = collection_products.collection_id and c.is_active)
    or (select public.is_staff())
  );

-- bannières actives dans leur période de diffusion
drop policy if exists banners_select on public.banners;
create policy banners_select on public.banners
  for select to anon, authenticated
  using (
    (is_active
     and (starts_at is null or starts_at <= now())
     and (ends_at is null or ends_at > now()))
    or (select public.is_staff())
  );

drop policy if exists bundles_select on public.bundles;
create policy bundles_select on public.bundles
  for select to anon, authenticated
  using (is_active or (select public.is_staff()));

drop policy if exists bundle_items_select on public.bundle_items;
create policy bundle_items_select on public.bundle_items
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.bundles b
      where b.id = bundle_items.bundle_id and b.is_active)
    or (select public.is_staff())
  );

drop policy if exists shipping_rates_select on public.shipping_rates;
create policy shipping_rates_select on public.shipping_rates
  for select to anon, authenticated
  using (is_active or (select public.is_staff()));

drop policy if exists articles_select on public.articles;
create policy articles_select on public.articles
  for select to anon, authenticated
  using (
    (status = 'published' and (published_at is null or published_at <= now()))
    or (select public.is_staff())
  );

-- ---------------------------------------------------------------------------
-- 4. Paramètres : lecture des clés publiques ; écriture réservée aux admins
-- ---------------------------------------------------------------------------
drop policy if exists settings_select on public.settings;
create policy settings_select on public.settings
  for select to anon, authenticated
  using (is_public or (select public.is_staff()));

drop policy if exists settings_admin_insert on public.settings;
create policy settings_admin_insert on public.settings
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists settings_admin_update on public.settings;
create policy settings_admin_update on public.settings
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists settings_admin_delete on public.settings;
create policy settings_admin_delete on public.settings
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 5. Staff : chacun lit sa propre ligne ; gestion réservée aux admins
-- ---------------------------------------------------------------------------
drop policy if exists staff_select on public.staff;
create policy staff_select on public.staff
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists staff_admin_insert on public.staff;
create policy staff_admin_insert on public.staff
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists staff_admin_update on public.staff;
create policy staff_admin_update on public.staff
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists staff_admin_delete on public.staff;
create policy staff_admin_delete on public.staff
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 6. Profils : le client lit / modifie le sien (colonnes limitées par les GRANT)
--    Pas d'insertion (trigger handle_new_user) ni de suppression (cascade auth.users).
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()))
  with check (id = (select auth.uid()) or (select public.is_staff()));

-- ---------------------------------------------------------------------------
-- 7. Données possédées par le client (user_id = auth.uid()) : CRUD complet
--    Le staff lit / écrit tout ; seul un admin supprime les lignes d'autrui.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'addresses', 'pets', 'favorites', 'push_subscriptions', 'carts', 'repeat_reminders'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
         using (user_id = (select auth.uid()) or (select public.is_staff()))', t || '_select', t);

    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check (user_id = (select auth.uid()) or (select public.is_staff()))', t || '_insert', t);

    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using (user_id = (select auth.uid()) or (select public.is_staff()))
         with check (user_id = (select auth.uid()) or (select public.is_staff()))', t || '_update', t);

    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
         using (user_id = (select auth.uid()) or (select public.is_admin()))', t || '_delete', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Alertes stock : le client gère les siennes ; un visiteur peut en déposer une
--    (sans user_id, avec e-mail ou téléphone) mais ne peut rien relire.
-- ---------------------------------------------------------------------------
drop policy if exists stock_alerts_select on public.stock_alerts;
create policy stock_alerts_select on public.stock_alerts
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists stock_alerts_insert_anon on public.stock_alerts;
create policy stock_alerts_insert_anon on public.stock_alerts
  for insert to anon
  with check (user_id is null and notified_at is null);

drop policy if exists stock_alerts_insert on public.stock_alerts;
create policy stock_alerts_insert on public.stock_alerts
  for insert to authenticated
  with check (
    (user_id = (select auth.uid()) and notified_at is null)
    or (select public.is_staff())
  );

drop policy if exists stock_alerts_staff_update on public.stock_alerts;
create policy stock_alerts_staff_update on public.stock_alerts
  for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

drop policy if exists stock_alerts_delete on public.stock_alerts;
create policy stock_alerts_delete on public.stock_alerts
  for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 9. Notifications : lecture + marquage « lu » (colonne read_at seule, via GRANT)
-- ---------------------------------------------------------------------------
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists notifications_staff_insert on public.notifications;
create policy notifications_staff_insert on public.notifications
  for insert to authenticated
  with check ((select public.is_staff()));

drop policy if exists notifications_admin_delete on public.notifications;
create policy notifications_admin_delete on public.notifications
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 10. Commandes : lecture seule pour le propriétaire ; le staff lit et corrige
--     (colonnes limitées par les GRANT ; statut via set_order_status uniquement).
--     AUCUNE politique d'insertion : création via create_order seulement.
-- ---------------------------------------------------------------------------
drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists orders_staff_update on public.orders;
create policy orders_staff_update on public.orders
  for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

drop policy if exists orders_admin_delete on public.orders;
create policy orders_admin_delete on public.orders
  for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists order_items_select on public.order_items;
create policy order_items_select on public.order_items
  for select to authenticated
  using (
    order_id in (select o.id from public.orders o where o.user_id = (select auth.uid()))
    or (select public.is_staff())
  );

drop policy if exists order_status_history_select on public.order_status_history;
create policy order_status_history_select on public.order_status_history
  for select to authenticated
  using (
    order_id in (select o.id from public.orders o where o.user_id = (select auth.uid()))
    or (select public.is_staff())
  );

-- ---------------------------------------------------------------------------
-- 11. Fidélité : lecture seule pour le client ; ajustements par le staff
-- ---------------------------------------------------------------------------
drop policy if exists loyalty_transactions_select on public.loyalty_transactions;
create policy loyalty_transactions_select on public.loyalty_transactions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists loyalty_transactions_staff_insert on public.loyalty_transactions;
create policy loyalty_transactions_staff_insert on public.loyalty_transactions
  for insert to authenticated
  with check ((select public.is_staff()));

drop policy if exists loyalty_transactions_admin_delete on public.loyalty_transactions;
create policy loyalty_transactions_admin_delete on public.loyalty_transactions
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 12. Avis : publics une fois approuvés ; l'auteur voit les siens ; dépôt réservé
--     à l'acheteur d'une ligne d'une commande livrée ; modération par le staff.
-- ---------------------------------------------------------------------------
drop policy if exists reviews_select on public.reviews;
create policy reviews_select on public.reviews
  for select to anon, authenticated
  using (
    status = 'approved'
    or user_id = (select auth.uid())
    or (select public.is_staff())
  );

drop policy if exists reviews_insert on public.reviews;
create policy reviews_insert on public.reviews
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = reviews.order_item_id
        and o.user_id = (select auth.uid())
        and o.status = 'delivered'
    )
  );

drop policy if exists reviews_staff_update on public.reviews;
create policy reviews_staff_update on public.reviews
  for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

drop policy if exists reviews_admin_delete on public.reviews;
create policy reviews_admin_delete on public.reviews
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 13. Journal de recherche : insertion anonyme ; lecture staff (section 2)
-- ---------------------------------------------------------------------------
drop policy if exists search_log_insert on public.search_log;
create policy search_log_insert on public.search_log
  for insert to anon, authenticated
  with check (true);

drop policy if exists search_log_admin_delete on public.search_log;
create policy search_log_admin_delete on public.search_log
  for delete to authenticated
  using ((select public.is_admin()));

-- audit_log : lecture staff (section 2) ; aucune écriture hors triggers.

-- ---------------------------------------------------------------------------
-- Garde-fou : aucune table de public sans RLS
-- ---------------------------------------------------------------------------
do $$
declare
  v_missing text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into v_missing
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;

  if v_missing is not null then
    raise exception 'RLS non activée sur : %', v_missing;
  end if;
end $$;
