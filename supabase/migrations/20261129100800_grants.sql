-- ============================================================================
-- AURA PET SHOP — 09. Privilèges (GRANT) — moindre privilège
-- ----------------------------------------------------------------------------
-- Sur Supabase, les privilèges par défaut accordent TOUT à anon / authenticated
-- sur chaque nouvelle table et fonction de « public ». On repart donc de zéro sur
-- les objets AURA (et uniquement ceux-là), puis on n'accorde que le nécessaire.
-- L'accès effectif = GRANT (ici) ET politique RLS (migration précédente).
--
--   anon          : visiteur (clé publique)
--   authenticated : client connecté — et staff (distingué par is_staff() en RLS)
--   service_role  : back-office serveur de confiance (contourne la RLS)
--
-- Toute nouvelle table / fonction doit être ajoutée ici explicitement.
-- Migration ré-exécutable.
-- ============================================================================

grant usage on schema public to anon, authenticated, service_role;
-- « private » n'est pas exposé par l'API ; USAGE est requis pour les quelques
-- fonctions utilitaires pures appelées par la vue product_cards / search_products.
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 1. Remise à zéro sur les objets AURA
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'governorates', 'brands', 'categories', 'products', 'product_variants', 'product_images',
    'product_relations', 'collections', 'collection_products', 'banners', 'bundles', 'bundle_items',
    'promo_codes', 'suppliers', 'variant_suppliers', 'supplier_price_imports', 'supplier_price_changes',
    'profiles', 'staff', 'addresses', 'pets', 'favorites', 'carts',
    'shipping_rates', 'settings', 'orders', 'order_items', 'order_item_costs', 'order_status_history',
    'reviews', 'loyalty_transactions', 'notifications', 'push_subscriptions', 'stock_alerts',
    'repeat_reminders', 'newsletter_subscribers', 'articles', 'search_log', 'audit_log',
    -- vues
    'product_cards', 'loyalty_balances'
  ] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Fonctions : EXECUTE est accordé à PUBLIC par défaut -> on révoque tout.
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.is_staff() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.validate_promo(text, integer) from public, anon, authenticated;
revoke all on function public.quote_cart(jsonb, public.delivery_method, smallint, text) from public, anon, authenticated;
revoke all on function public.create_order(jsonb) from public, anon, authenticated;
revoke all on function public.get_order_tracking(text, uuid) from public, anon, authenticated;
revoke all on function public.set_order_status(uuid, public.order_status, text) from public, anon, authenticated;
revoke all on function public.set_order_shipping(uuid, integer) from public, anon, authenticated;
revoke all on function public.subscribe_newsletter(text, text) from public, anon, authenticated;
revoke all on function public.search_products(text, integer) from public, anon, authenticated;

-- Schéma private : entièrement AURA.
revoke all on all routines in schema private from public, anon, authenticated;
revoke all on all sequences in schema private from public, anon, authenticated;
grant execute on all routines in schema private to service_role;
grant usage, select on all sequences in schema private to service_role;

-- ---------------------------------------------------------------------------
-- 2. Lecture publique du catalogue (anon + authenticated ; filtrée par la RLS)
-- ---------------------------------------------------------------------------
grant select on
  public.governorates,
  public.brands,
  public.categories,
  public.products,
  public.product_variants,
  public.product_images,
  public.product_relations,
  public.collections,
  public.collection_products,
  public.banners,
  public.bundles,
  public.bundle_items,
  public.shipping_rates,
  public.settings,
  public.articles,
  public.reviews,
  public.product_cards
to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Visiteur (anon) : deux écritures seulement, colonnes limitées
-- ---------------------------------------------------------------------------
grant insert (query, results_count) on public.search_log to anon, authenticated;
grant insert (variant_id, kind, email, phone) on public.stock_alerts to anon;

-- ---------------------------------------------------------------------------
-- 4. Client connecté : ses données
-- ---------------------------------------------------------------------------
-- profil : lecture ; modification limitée aux champs non sensibles
grant select on public.profiles to authenticated;
grant update (first_name, last_name, phone, marketing_email, marketing_whatsapp)
  on public.profiles to authenticated;

grant select, insert, update, delete on
  public.addresses,
  public.pets,
  public.favorites,
  public.push_subscriptions,
  public.carts,
  public.repeat_reminders
to authenticated;

-- alertes : dépôt et suppression par le client ; notified_at réservé au staff / triggers
grant select, delete on public.stock_alerts to authenticated;
grant insert (user_id, variant_id, kind, email, phone) on public.stock_alerts to authenticated;
grant update (notified_at) on public.stock_alerts to authenticated;

-- notifications : lecture + marquage lu (read_at uniquement) ; envoi manuel par le staff
grant select, insert, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- commandes : lecture seule. AUCUN insert direct (create_order uniquement).
-- Mise à jour (staff via RLS) limitée aux coordonnées et au suivi ; statut, montants,
-- numéro et jeton ne changent que par set_order_status / set_order_shipping.
grant select on public.orders, public.order_items, public.order_status_history to authenticated;
grant update (
  customer_first_name, customer_last_name, phone, email,
  governorate_id, city, postal_code, address, notes,
  tracking_number, carrier, is_test
) on public.orders to authenticated;
grant delete on public.orders to authenticated;   -- admin uniquement (RLS)

-- fidélité : lecture ; ajustements staff (journal en ajout seul, suppression admin)
grant select, insert, delete on public.loyalty_transactions to authenticated;
grant select on public.loyalty_balances to authenticated;

-- avis : dépôt par l'acheteur (produit, statut et auteur fixés côté serveur), modération staff
grant insert (order_item_id, rating, title, body, user_id) on public.reviews to authenticated;
grant update (status) on public.reviews to authenticated;
grant delete on public.reviews to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Staff (rôle authenticated + is_staff()/is_admin() dans la RLS)
-- ---------------------------------------------------------------------------
grant insert, update, delete on
  public.brands,
  public.categories,
  public.products,
  public.product_variants,
  public.product_images,
  public.product_relations,
  public.collections,
  public.collection_products,
  public.banners,
  public.bundles,
  public.bundle_items,
  public.shipping_rates,
  public.articles,
  public.settings
to authenticated;

-- tables privées : aucun privilège pour anon ; lecture / écriture staff via RLS
grant select, insert, update, delete on
  public.promo_codes,
  public.suppliers,
  public.variant_suppliers,
  public.supplier_price_imports,
  public.supplier_price_changes,
  public.order_item_costs,
  public.newsletter_subscribers,
  public.staff
to authenticated;

grant select, delete on public.search_log to authenticated;
grant select on public.audit_log to authenticated;   -- écriture par triggers uniquement

-- ---------------------------------------------------------------------------
-- 6. Fonctions
-- ---------------------------------------------------------------------------
-- RPC ouvertes au site (visiteur et client)
grant execute on function public.quote_cart(jsonb, public.delivery_method, smallint, text) to anon, authenticated, service_role;
grant execute on function public.create_order(jsonb) to anon, authenticated, service_role;
grant execute on function public.get_order_tracking(text, uuid) to anon, authenticated, service_role;
grant execute on function public.validate_promo(text, integer) to anon, authenticated, service_role;
grant execute on function public.search_products(text, integer) to anon, authenticated, service_role;
grant execute on function public.subscribe_newsletter(text, text) to anon, authenticated, service_role;

-- utilisées par les politiques RLS (y compris pour anon) : ne révèlent que le statut de l'appelant
grant execute on function public.is_staff() to anon, authenticated, service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- RPC staff : jamais pour anon (la fonction revérifie is_staff())
grant execute on function public.set_order_status(uuid, public.order_status, text) to authenticated, service_role;
grant execute on function public.set_order_shipping(uuid, integer) to authenticated, service_role;

-- fonctions de trigger : aucun appel direct
grant execute on function public.set_updated_at() to service_role;
grant execute on function public.handle_new_user() to service_role;

-- utilitaires purs de « private » nécessaires en contexte appelant
-- (vue product_cards en security_invoker, search_products)
grant execute on function private.immutable_unaccent(text) to anon, authenticated;
grant execute on function private.normalize_search(text) to anon, authenticated;
grant execute on function private.like_escape(text) to anon, authenticated;
grant execute on function private.is_orderable(public.availability) to anon, authenticated;
