-- ============================================================================
-- AURA PET SHOP — Seed 000 : données de référence (écrit à la main)
-- ----------------------------------------------------------------------------
-- Gouvernorats, grille de livraison, paramètres. Ré-exécutable :
--   * gouvernorats : référentiel, réaligné à chaque exécution ;
--   * tarifs et paramètres : « on conflict do nothing » — une valeur déjà saisie
--     ou corrigée par un admin n'est JAMAIS écrasée par ce fichier.
-- Les valeurs inconnues sont laissées à null (JSON) : rien n'est inventé.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Les 24 gouvernorats tunisiens (ordre alphabétique)
-- ---------------------------------------------------------------------------
insert into public.governorates (id, name, slug) values
  ( 1, 'Ariana',      'ariana'),
  ( 2, 'Béja',        'beja'),
  ( 3, 'Ben Arous',   'ben-arous'),
  ( 4, 'Bizerte',     'bizerte'),
  ( 5, 'Gabès',       'gabes'),
  ( 6, 'Gafsa',       'gafsa'),
  ( 7, 'Jendouba',    'jendouba'),
  ( 8, 'Kairouan',    'kairouan'),
  ( 9, 'Kasserine',   'kasserine'),
  (10, 'Kébili',      'kebili'),
  (11, 'Le Kef',      'le-kef'),
  (12, 'Mahdia',      'mahdia'),
  (13, 'La Manouba',  'la-manouba'),
  (14, 'Médenine',    'medenine'),
  (15, 'Monastir',    'monastir'),
  (16, 'Nabeul',      'nabeul'),
  (17, 'Sfax',        'sfax'),
  (18, 'Sidi Bouzid', 'sidi-bouzid'),
  (19, 'Siliana',     'siliana'),
  (20, 'Sousse',      'sousse'),
  (21, 'Tataouine',   'tataouine'),
  (22, 'Tozeur',      'tozeur'),
  (23, 'Tunis',       'tunis'),
  (24, 'Zaghouan',    'zaghouan')
on conflict (id) do update
  set name = excluded.name, slug = excluded.slug
  where (public.governorates.name, public.governorates.slug) is distinct from (excluded.name, excluded.slug);

-- ---------------------------------------------------------------------------
-- Livraison : 9 DT jusqu'à 5 kg. Les tranches au-dessus de 5 kg (provisoires) sont
-- ajoutées par la migration 20261229100000_livraison.sql. Au-delà de 50 kg, ou si un
-- article sans poids n'est pas rangé « colis ordinaire », les frais sont « à confirmer »
-- (orders.shipping_millimes NULL).
-- ---------------------------------------------------------------------------
insert into public.shipping_rates
  (id, name, governorate_id, min_weight_g, max_weight_g, min_order_millimes, price_millimes, is_active)
values
  ('a0000000-0000-4000-8000-000000000001', 'Colis jusqu''à 5 kg', null, 0, 5000, 0, 9000, true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Paramètres. value = null : À CONFIRMER (voir docs/base-de-donnees.md).
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, is_public, description) values
  ('shipping.reference_note',
   '"9 DT jusqu''à 5 kg, 10,700 DT de 5 à 20 kg, 16,050 DT de 20 à 50 kg. Articles volumineux : frais confirmés par téléphone."'::jsonb, true,
   'Mention affichée à côté des frais de livraison.'),
  ('shipping.free_threshold_millimes', 'null'::jsonb, true,
   'Seuil de livraison offerte en millimes. À CONFIRMER (null = pas de livraison offerte).'),
  ('loyalty.enabled', 'false'::jsonb, true,
   'Programme de fidélité actif ? Aucun point n''est crédité tant que ce n''est pas true.'),
  ('loyalty.earn_points_per_dinar', 'null'::jsonb, true,
   'Points gagnés par dinar d''achat (hors frais de port). À CONFIRMER.'),
  ('pickup.location', '"Clinique vétérinaire AURA, avenue Assad Ibn El Fourat (route touristique, en face du Radisson Blu), Hammamet, 7j/7 de 9h à 20h"'::jsonb, true,
   'Lieu de retrait des commandes (repris dans l''e-mail « commande prête »).'),
  ('vet_range.mention',
   '"Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet."'::jsonb, true,
   'Mention obligatoire affichée sur les produits de la gamme vétérinaire.'),
  ('contact.phone', '"+21628741717"'::jsonb, true, 'Téléphone de la boutique.'),
  ('contact.whatsapp', 'null'::jsonb, true, 'Numéro WhatsApp de la boutique. À CONFIRMER.'),
  ('contact.address', '"Avenue Assad Ibn El Fourat, route touristique, 8050 Hammamet (en face du Radisson Blu)"'::jsonb, true,
   'Adresse du point de retrait.'),
  ('orders.max_per_phone_per_hour', '5'::jsonb, false,
   'Garde-fou technique anti-abus : nombre maximal de commandes par téléphone et par heure (null = illimité). À CONFIRMER.')
on conflict (key) do nothing;
