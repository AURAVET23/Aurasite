-- ============================================================================
-- Frais de livraison (lot 3 de l'analyse du projet)
-- ----------------------------------------------------------------------------
-- Avant : un seul tarif (9 DT jusqu'à 5 kg) et des frais « à confirmer » dès qu'un
-- article n'a pas de poids, soit 4 formats sur 5.
-- 1. Classe d'expédition : un rayon (ou une fiche) peut être déclaré « standard »
--    (petit colis ordinaire). Un article sans poids d'un tel rayon ne bloque plus
--    le calcul : il compte pour 0 g. Aucun poids n'est inventé. « bulky » sur une
--    fiche la sort d'un rayon standard. Le classement est une proposition de
--    l'équipe, à valider par le propriétaire (data/shipping-classes.json).
-- 2. Grille provisoire au-dessus de 5 kg, reprise du tarif public d'un transporteur
--    tunisien (taxes comprises), en attendant le contrat du propriétaire :
--    de 5 à 20 kg 10,700 DT ; de 20 à 50 kg 16,050 DT. Au-delà : à confirmer.
-- Le tarif de 9 DT jusqu'à 5 kg ne change pas.
-- ============================================================================

alter table public.categories add column if not exists shipping_class text;
alter table public.products   add column if not exists shipping_class text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'categories_shipping_class_check') then
    alter table public.categories add constraint categories_shipping_class_check
      check (shipping_class in ('standard', 'bulky'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_shipping_class_check') then
    alter table public.products add constraint products_shipping_class_check
      check (shipping_class in ('standard', 'bulky'));
  end if;
end $$;

comment on column public.categories.shipping_class is
  'Classe d''expédition des articles SANS poids du rayon : standard = petit colis ordinaire (frais calculés, l''article compte pour 0 g) ; NULL ou bulky = frais à confirmer.';
comment on column public.products.shipping_class is
  'Exception au rayon pour cette fiche : standard ou bulky. NULL = suit le rayon.';

-- Grille provisoire au-dessus de 5 kg (modifiable dans l'administration, Réglages).
insert into public.shipping_rates
  (id, name, governorate_id, min_weight_g, max_weight_g, min_order_millimes, price_millimes, is_active)
values
  ('a0000000-0000-4000-8000-000000000002', 'Colis de 5 à 20 kg (tarif provisoire)', null, 5001, 20000, 0, 10700, true),
  ('a0000000-0000-4000-8000-000000000003', 'Colis de 20 à 50 kg (tarif provisoire)', null, 20001, 50000, 0, 16050, true)
on conflict (id) do nothing;

update public.settings
   set value = '"9 DT jusqu''à 5 kg, 10,700 DT de 5 à 20 kg, 16,050 DT de 20 à 50 kg. Articles volumineux : frais confirmés par téléphone."'::jsonb
 where key = 'shipping.reference_note'
   and value = '"9 DT pour les colis de moins de 5 kg — à confirmer avant publication"'::jsonb;

-- ---------------------------------------------------------------------------
-- Calcul du panier : même fonction qu'avant, avec la classe d'expédition
-- ---------------------------------------------------------------------------
create or replace function private.compute_cart(
  p_items jsonb,
  p_delivery_method public.delivery_method,
  p_governorate_id smallint,
  p_promo_code text,
  p_user_id uuid,
  p_phone text
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  c_max_lines constant integer := 30;
  c_max_qty   constant integer := 20;
  v_delivery  public.delivery_method := coalesce(p_delivery_method, 'delivery');
  v_messages  jsonb := '[]'::jsonb;
  v_lines     jsonb := '[]'::jsonb;
  v_ids       uuid[] := '{}';
  v_qtys      integer[] := '{}';
  v_elem      jsonb;
  v_sku       text;
  v_vid       uuid;
  v_found     uuid;
  v_qty_num   numeric;
  v_idx       integer;
  v_line_ok   boolean;
  v_line_err  text;
  v_subtotal  bigint := 0;
  v_weight    bigint := 0;
  v_weight_known boolean := true;
  v_weight_exact boolean := true;   -- faux dès qu'un article sans poids est compté comme « colis ordinaire »
  v_items_count  integer := 0;
  v_ok_lines  integer := 0;
  v_has_error boolean := false;
  v_promo     jsonb;
  v_discount  bigint := 0;
  v_free_shipping boolean := false;
  v_shipping  integer;
  v_to_confirm boolean := false;
  v_confirm_reason text;
  v_rate_name text;
  v_threshold jsonb;
  r           record;
begin
  -- 1. Forme du panier ------------------------------------------------------
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    v_has_error := true;
    v_messages := v_messages || private.cart_message('error', 'invalid_items',
      'Panier invalide : une liste d''articles est attendue.');
  elsif jsonb_array_length(p_items) = 0 then
    v_has_error := true;
    v_messages := v_messages || private.cart_message('error', 'empty_cart', 'Votre panier est vide.');
  elsif jsonb_array_length(p_items) > c_max_lines then
    v_has_error := true;
    v_messages := v_messages || private.cart_message('error', 'too_many_lines',
      format('Un panier est limité à %s lignes.', c_max_lines));
  else
    for v_elem in
      select e.elem from jsonb_array_elements(p_items) with ordinality as e(elem, ord) order by e.ord
    loop
      if jsonb_typeof(v_elem) <> 'object' then
        v_has_error := true;
        v_messages := v_messages || private.cart_message('error', 'invalid_line',
          'Ligne de panier invalide : objet {sku | variant_id, quantity} attendu.');
        continue;
      end if;

      v_sku := nullif(upper(btrim(v_elem ->> 'sku')), '');
      v_vid := null;
      if nullif(btrim(v_elem ->> 'variant_id'), '') is not null then
        if btrim(v_elem ->> 'variant_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
          v_vid := btrim(v_elem ->> 'variant_id')::uuid;
        else
          v_has_error := true;
          v_messages := v_messages || private.cart_message('error', 'invalid_line',
            'Ligne de panier invalide : variant_id n''est pas un UUID.');
          continue;
        end if;
      end if;

      if v_vid is null and v_sku is null then
        v_has_error := true;
        v_messages := v_messages || private.cart_message('error', 'invalid_line',
          'Ligne de panier invalide : sku ou variant_id obligatoire.');
        continue;
      end if;

      -- quantité : nombre JSON entier compris entre 1 et 20
      v_qty_num := null;
      if jsonb_typeof(v_elem -> 'quantity') = 'number' then
        v_qty_num := (v_elem ->> 'quantity')::numeric;
      end if;
      if v_qty_num is null or v_qty_num <> trunc(v_qty_num) or v_qty_num < 1 or v_qty_num > c_max_qty then
        v_has_error := true;
        v_messages := v_messages || private.cart_message('error', 'invalid_quantity',
          format('Quantité invalide : entre 1 et %s par article.', c_max_qty),
          coalesce(v_sku, v_vid::text));
        continue;
      end if;

      -- variante active d'un produit publié (sinon traitée comme inconnue)
      v_found := null;
      if v_vid is not null then
        select pv.id into v_found
        from public.product_variants pv
        join public.products p on p.id = pv.product_id
        where pv.id = v_vid and pv.is_active and p.status = 'published';
      else
        select pv.id into v_found
        from public.product_variants pv
        join public.products p on p.id = pv.product_id
        where pv.sku = v_sku and pv.is_active and p.status = 'published';
      end if;

      if v_found is null then
        v_has_error := true;
        v_messages := v_messages || private.cart_message('error', 'variant_not_found',
          'Article introuvable ou retiré de la vente.', coalesce(v_sku, v_vid::text));
        continue;
      end if;

      -- fusion des doublons
      v_idx := array_position(v_ids, v_found);
      if v_idx is null then
        v_ids  := v_ids || v_found;
        v_qtys := v_qtys || v_qty_num::integer;
      else
        v_qtys[v_idx] := v_qtys[v_idx] + v_qty_num::integer;
      end if;
    end loop;
  end if;

  -- 2. Lignes recalculées depuis la base ---------------------------------------
  for r in
    select
      t.qty,
      pv.id as variant_id, pv.sku, pv.label, pv.price_millimes, pv.compare_at_price_millimes,
      pv.weight_g, pv.availability,
      p.id as product_id, p.ref, p.slug, p.name,
      coalesce(p.shipping_class, cat.shipping_class) as shipping_class,
      coalesce(
        (select pi.file_name from public.product_images pi
          where pi.variant_id = pv.id
          order by pi.position, pi.file_name limit 1),
        (select pi.file_name from public.product_images pi
          where pi.product_id = p.id and pi.variant_id is null
          order by pi.is_main desc, pi.position, pi.file_name limit 1)
      ) as image_file
    from unnest(v_ids, v_qtys) with ordinality as t(vid, qty, ord)
    join public.product_variants pv on pv.id = t.vid
    join public.products p on p.id = pv.product_id
    join public.categories cat on cat.id = p.category_id
    order by t.ord
  loop
    v_line_ok  := true;
    v_line_err := null;

    if r.qty > c_max_qty then
      v_line_ok := false;
      v_line_err := 'invalid_quantity';
      v_messages := v_messages || private.cart_message('error', 'invalid_quantity',
        format('Quantité invalide : entre 1 et %s par article.', c_max_qty), r.sku);
    elsif not private.is_orderable(r.availability) then
      v_line_ok := false;
      v_line_err := 'variant_unavailable';
      v_messages := v_messages || private.cart_message('error', 'variant_unavailable',
        format('« %s – %s » n''est pas disponible à la commande actuellement.', r.name, r.label),
        r.sku, r.availability::text);
    end if;

    if v_line_ok then
      v_ok_lines    := v_ok_lines + 1;
      v_items_count := v_items_count + r.qty;
      v_subtotal    := v_subtotal + r.price_millimes::bigint * r.qty;
      if r.weight_g is null and r.shipping_class = 'standard' then
        -- Poids inconnu, mais petit colis ordinaire (classe validée par le propriétaire) :
        -- l'article compte pour 0 g, aucun poids n'est inventé.
        v_weight_exact := false;
      elsif r.weight_g is null then
        v_weight_known := false;
      else
        v_weight := v_weight + r.weight_g::bigint * r.qty;
      end if;
    else
      v_has_error := true;
    end if;

    v_lines := v_lines || jsonb_build_object(
      'variant_id', r.variant_id,
      'sku', r.sku,
      'product_id', r.product_id,
      'product_ref', r.ref,
      'product_slug', r.slug,
      'name', r.name,
      'variant_label', r.label,
      'image_file', r.image_file,
      'availability', r.availability,
      'unit_price_millimes', r.price_millimes,
      'compare_at_price_millimes', r.compare_at_price_millimes,
      'quantity', r.qty,
      'total_millimes', r.price_millimes::bigint * r.qty,
      'weight_g', r.weight_g,
      'orderable', v_line_ok,
      'error', v_line_err);
  end loop;

  if p_governorate_id is not null
     and not exists (select 1 from public.governorates g where g.id = p_governorate_id) then
    v_has_error := true;
    v_messages := v_messages || private.cart_message('error', 'unknown_governorate', 'Gouvernorat inconnu.');
  end if;

  -- 3. Code promo ---------------------------------------------------------------
  if v_ok_lines > 0 then
    v_promo := private.check_promo(p_promo_code, v_subtotal, p_user_id, p_phone);
    if v_promo is not null then
      if (v_promo ->> 'valid')::boolean then
        v_discount      := (v_promo ->> 'discount_millimes')::bigint;
        v_free_shipping := (v_promo ->> 'free_shipping')::boolean;
      else
        v_has_error := true;
        v_messages := v_messages || private.cart_message('error', 'promo_invalid',
          v_promo ->> 'message', null, v_promo ->> 'reason');
      end if;
    end if;
  end if;

  -- 4. Frais de port --------------------------------------------------------------
  --    retrait : 0 ; livraison : tarif de la grille, sinon NULL = « à confirmer »
  --    (poids d'un article inconnu, ou aucun tarif pour ce poids).
  if v_ok_lines > 0 then
    if v_delivery = 'pickup' then
      v_shipping := 0;
    elsif not v_weight_known then
      v_to_confirm := true;
      v_confirm_reason := 'unknown_weight';
      v_messages := v_messages || private.cart_message('info', 'shipping_to_confirm',
        'Frais de livraison à confirmer : un article de votre panier est volumineux ou son poids n''est pas renseigné.',
        null, 'unknown_weight');
    else
      select sr.name, sr.price_millimes
        into v_rate_name, v_shipping
      from public.shipping_rates sr
      where sr.is_active
        and (sr.governorate_id is null or sr.governorate_id = p_governorate_id)
        and sr.min_weight_g <= v_weight
        and (sr.max_weight_g is null or v_weight <= sr.max_weight_g)
        and sr.min_order_millimes <= v_subtotal - v_discount
      order by (sr.governorate_id is not null) desc, sr.min_order_millimes desc, sr.price_millimes
      limit 1;

      if not found then
        v_shipping := null;
        v_to_confirm := true;
        v_confirm_reason := 'no_rate';
        v_messages := v_messages || private.cart_message('info', 'shipping_to_confirm',
          format('Frais de livraison à confirmer : aucun tarif standard pour un colis de %s kg.',
                 replace(trim(trailing '.' from trim(trailing '0' from round(v_weight / 1000.0, 2)::text)), '.', ',')),
          null, 'no_rate');
      else
        -- livraison offerte : seuil paramétré ou code promo (uniquement si un tarif existe)
        v_threshold := private.setting('shipping.free_threshold_millimes');
        if v_free_shipping then
          v_shipping := 0;
        elsif jsonb_typeof(v_threshold) = 'number'
              and v_subtotal - v_discount >= (v_threshold #>> '{}')::numeric then
          v_shipping := 0;
          v_messages := v_messages || private.cart_message('info', 'free_shipping_threshold',
            'Livraison offerte.');
        end if;
      end if;
    end if;
  end if;

  if v_subtotal - v_discount + coalesce(v_shipping, 0) > 2000000000 then
    v_has_error := true;
    v_messages := v_messages || private.cart_message('error', 'amount_too_large', 'Montant du panier trop élevé.');
  end if;

  return jsonb_build_object(
    'lines', v_lines,
    'items_count', v_items_count,
    'subtotal_millimes', v_subtotal,
    'discount_millimes', v_discount,
    'promo', case when v_promo is null then null else v_promo - 'promo_id' end,
    'delivery_method', v_delivery,
    'governorate_id', p_governorate_id,
    'shipping_millimes', v_shipping,
    'shipping_to_confirm', v_to_confirm,
    'shipping_to_confirm_reason', v_confirm_reason,
    'shipping_rate_name', v_rate_name,
    'total_weight_g', case when v_ok_lines > 0 and v_weight_known and v_weight_exact and v_weight > 0 then v_weight end,
    'total_millimes', v_subtotal - v_discount + coalesce(v_shipping, 0),
    'currency', 'TND',
    'can_order', (not v_has_error) and v_ok_lines > 0,
    'messages', v_messages,
    '_promo_id', case when v_promo is not null and (v_promo ->> 'valid')::boolean then v_promo -> 'promo_id' end
  );
end;
$$;

