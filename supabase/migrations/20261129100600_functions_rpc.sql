-- ============================================================================
-- AURA PET SHOP — 07. Fonctions métier et RPC
-- ----------------------------------------------------------------------------
-- * RPC publiques (schéma public) : quote_cart, create_order, get_order_tracking,
--   validate_promo, search_products, subscribe_newsletter, set_order_status,
--   set_order_shipping.
-- * Fonctions internes (schéma private) : jamais appelables par l'API.
-- * Toutes les fonctions « security definer » ont search_path = '' et des noms
--   pleinement qualifiés ; EXECUTE est révoqué puis accordé explicitement dans
--   20261129100800_grants.sql.
-- * Erreurs métier : SQLSTATE P0001, message en français, code machine stable
--   dans DETAIL (ex. invalid_phone), précision éventuelle dans HINT (ex. le SKU).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Utilitaires internes
-- ---------------------------------------------------------------------------

-- Lève une erreur métier normalisée.
create or replace function private.fail(p_code text, p_message text, p_hint text default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_hint is null then
    raise exception using errcode = 'P0001', message = p_message, detail = p_code;
  else
    raise exception using errcode = 'P0001', message = p_message, detail = p_code, hint = p_hint;
  end if;
end;
$$;

-- Valeur d'un paramètre (jsonb) ; NULL SQL si absent, 'null' JSON si à confirmer.
create or replace function private.setting(p_key text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select s.value from public.settings s where s.key = p_key;
$$;

-- Montant en millimes -> « 12,500 DT » (pour les messages).
create or replace function private.format_tnd(p_millimes bigint)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select (p_millimes / 1000)::text || ',' || lpad((p_millimes % 1000)::text, 3, '0') || ' DT';
$$;

-- Numéro de commande lisible : AP-AAMMJJ-NNNN (date de Tunis + séquence globale).
create or replace function private.next_order_number()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'AP-' || to_char(now() at time zone 'Africa/Tunis', 'YYMMDD') || '-'
         || lpad(s.n::text, greatest(4, length(s.n::text)), '0')
  from (select nextval('private.order_number_seq') as n) s;
$$;

-- Construit un message de panier {level, code, message[, sku][, reason]}.
create or replace function private.cart_message(
  p_level text, p_code text, p_message text, p_sku text default null, p_reason text default null)
returns jsonb
language sql
immutable
parallel safe
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'level', p_level, 'code', p_code, 'message', p_message, 'sku', p_sku, 'reason', p_reason));
$$;

-- ---------------------------------------------------------------------------
-- Codes promo : logique unique de validation (validate_promo, quote_cart, create_order)
-- Retourne NULL si aucun code n'est fourni.
-- ---------------------------------------------------------------------------
create or replace function private.check_promo(
  p_code text,
  p_subtotal_millimes bigint,
  p_user_id uuid,
  p_phone text
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_code     text := upper(btrim(coalesce(p_code, '')));
  v_subtotal bigint := greatest(coalesce(p_subtotal_millimes, 0), 0);
  v_promo    public.promo_codes%rowtype;
  v_used     integer;
  v_reason   text;
  v_message  text;
  v_discount bigint := 0;
begin
  if v_code = '' then
    return null;
  end if;

  select * into v_promo from public.promo_codes pc where upper(pc.code) = v_code;

  if not found or not v_promo.is_active then
    -- un code désactivé est traité comme inconnu (ne rien révéler)
    v_reason := 'not_found';
    v_message := 'Code promo invalide.';
  elsif v_promo.starts_at is not null and now() < v_promo.starts_at then
    v_reason := 'not_started';
    v_message := 'Ce code promo n''est pas encore valable.';
  elsif v_promo.ends_at is not null and now() >= v_promo.ends_at then
    v_reason := 'expired';
    v_message := 'Ce code promo a expiré.';
  elsif v_promo.usage_limit is not null and v_promo.used_count >= v_promo.usage_limit then
    v_reason := 'usage_limit_reached';
    v_message := 'Ce code promo a atteint son nombre maximal d''utilisations.';
  elsif v_subtotal < v_promo.min_order_millimes then
    v_reason := 'min_order_not_reached';
    v_message := 'Ce code promo est valable à partir de '
                 || private.format_tnd(v_promo.min_order_millimes) || ' d''achat.';
  elsif v_promo.per_customer_limit is not null and (p_user_id is not null or p_phone is not null) then
    select count(*) into v_used
    from public.orders o
    where o.promo_code_id = v_promo.id
      and o.status <> 'cancelled'
      and ((p_user_id is not null and o.user_id = p_user_id)
        or (p_phone is not null and o.phone = p_phone));
    if v_used >= v_promo.per_customer_limit then
      v_reason := 'per_customer_limit_reached';
      v_message := 'Vous avez déjà utilisé ce code promo.';
    end if;
  end if;

  if v_reason is not null then
    return jsonb_build_object(
      'valid', false, 'code', v_code, 'reason', v_reason, 'message', v_message,
      'kind', null, 'value', null, 'discount_millimes', 0, 'free_shipping', false);
  end if;

  if v_promo.kind = 'percent' then
    v_discount := (v_subtotal * v_promo.value + 50) / 100;   -- arrondi au millime le plus proche
  elsif v_promo.kind = 'fixed' then
    v_discount := least(v_promo.value::bigint, v_subtotal);
  end if;

  return jsonb_build_object(
    'valid', true, 'code', v_promo.code, 'reason', null, 'message', null,
    'kind', v_promo.kind, 'value', v_promo.value,
    'discount_millimes', v_discount,
    'free_shipping', v_promo.kind = 'free_shipping',
    'promo_id', v_promo.id);
end;
$$;

-- RPC : vérifie un code promo pour un sous-total donné.
create or replace function public.validate_promo(p_code text, p_subtotal_millimes integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    private.check_promo(p_code, p_subtotal_millimes, (select auth.uid()), null) - 'promo_id',
    jsonb_build_object(
      'valid', false, 'code', null, 'reason', 'empty', 'message', 'Aucun code promo saisi.',
      'kind', null, 'value', null, 'discount_millimes', 0, 'free_shipping', false));
$$;

comment on function public.validate_promo(text, integer) is
  'RPC : valide un code promo. Retour {valid, code, reason, message, kind, value, discount_millimes, free_shipping}.';

-- ---------------------------------------------------------------------------
-- Calcul du panier : logique UNIQUE partagée par quote_cart et create_order.
-- Les prix, libellés, poids et disponibilités viennent toujours de la base.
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
      if r.weight_g is null then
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
        'Frais de livraison à confirmer : le poids d''au moins un article n''est pas renseigné.',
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
    'total_weight_g', case when v_ok_lines > 0 and v_weight_known then v_weight end,
    'total_millimes', v_subtotal - v_discount + coalesce(v_shipping, 0),
    'currency', 'TND',
    'can_order', (not v_has_error) and v_ok_lines > 0,
    'messages', v_messages,
    '_promo_id', case when v_promo is not null and (v_promo ->> 'valid')::boolean then v_promo -> 'promo_id' end
  );
end;
$$;

-- RPC : devis du panier (anon + authenticated). Ne lève pas d'erreur métier : les
-- problèmes sont renvoyés dans « messages » (level = error) et can_order = false.
create or replace function public.quote_cart(
  p_items jsonb,
  p_delivery_method public.delivery_method default 'delivery',
  p_governorate_id smallint default null,
  p_promo_code text default null
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.compute_cart(
    p_items, p_delivery_method, p_governorate_id, p_promo_code, (select auth.uid()), null
  ) - '_promo_id';
$$;

comment on function public.quote_cart(jsonb, public.delivery_method, smallint, text) is
  'RPC : recalcule un panier avec les prix de la base. p_items = [{sku|variant_id, quantity}].';

-- ---------------------------------------------------------------------------
-- RPC : création de commande (seul point d'entrée pour anon / authenticated)
-- ---------------------------------------------------------------------------
create or replace function public.create_order(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := (select auth.uid());
  v_is_staff  boolean := false;
  v_user_id   uuid;
  v_first     text;
  v_last      text;
  v_phone     text;
  v_email     text;
  v_delivery  public.delivery_method;
  v_payment   public.payment_method;
  v_source    public.order_source := 'web';
  v_gov       smallint;
  v_city      text;
  v_postal    text;
  v_address   text;
  v_notes     text;
  v_is_test   boolean := false;
  v_idem      uuid;
  v_raw       text;
  v_cart      jsonb;
  v_msg       jsonb;
  v_promo_id  uuid;
  v_limit     jsonb;
  v_recent    integer;
  v_order     public.orders%rowtype;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    perform private.fail('invalid_payload', 'Requête invalide : un objet JSON est attendu.');
  end if;

  if v_uid is not null then
    v_is_staff := (select public.is_staff());
  end if;

  -- Idempotence : la même clé renvoie la commande déjà créée ---------------------
  v_raw := nullif(btrim(p_payload ->> 'idempotency_key'), '');
  if v_raw is not null then
    if v_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      perform private.fail('invalid_payload', 'idempotency_key doit être un UUID.');
    end if;
    v_idem := v_raw::uuid;
    select * into v_order from public.orders o where o.idempotency_key = v_idem;
    if found then
      return jsonb_build_object(
        'number', v_order.number, 'public_token', v_order.public_token,
        'total_millimes', v_order.total_millimes, 'shipping_millimes', v_order.shipping_millimes,
        'status', v_order.status,
        'subtotal_millimes', v_order.subtotal_millimes, 'discount_millimes', v_order.discount_millimes,
        'shipping_to_confirm', v_order.delivery_method = 'delivery' and v_order.shipping_millimes is null);
    end if;
  end if;

  -- Client -------------------------------------------------------------------------
  v_first := nullif(regexp_replace(btrim(coalesce(p_payload ->> 'first_name', '')), '\s+', ' ', 'g'), '');
  v_last  := nullif(regexp_replace(btrim(coalesce(p_payload ->> 'last_name', '')), '\s+', ' ', 'g'), '');
  if v_first is null or v_last is null then
    perform private.fail('missing_name', 'Le prénom et le nom sont obligatoires.');
  end if;
  if char_length(v_first) > 80 or char_length(v_last) > 80 then
    perform private.fail('missing_name', 'Le prénom et le nom sont limités à 80 caractères.');
  end if;

  v_phone := private.normalize_tn_phone(p_payload ->> 'phone');
  if v_phone is null then
    perform private.fail('invalid_phone',
      'Numéro de téléphone invalide : 8 chiffres attendus (préfixe +216 facultatif).');
  end if;

  v_email := nullif(lower(btrim(coalesce(p_payload ->> 'email', ''))), '');
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    perform private.fail('invalid_email', 'Adresse e-mail invalide.');
  end if;

  -- Livraison / paiement ---------------------------------------------------------------
  v_raw := p_payload ->> 'delivery_method';
  if v_raw is null or v_raw not in ('delivery', 'pickup') then
    perform private.fail('invalid_delivery_method', 'Mode de remise invalide : « delivery » ou « pickup ».');
  end if;
  v_delivery := v_raw::public.delivery_method;

  v_raw := p_payload ->> 'payment_method';
  if v_raw is null then
    v_payment := case when v_delivery = 'pickup' then 'pay_at_pickup' else 'cod' end;
  elsif v_raw not in ('cod', 'pay_at_pickup') then
    perform private.fail('invalid_payment_method', 'Mode de paiement invalide : « cod » ou « pay_at_pickup ».');
  else
    v_payment := v_raw::public.payment_method;
  end if;
  if v_payment = 'pay_at_pickup' and v_delivery <> 'pickup' then
    perform private.fail('invalid_payment_method', 'Le paiement au retrait n''est possible que pour un retrait.');
  end if;

  v_raw := nullif(btrim(p_payload ->> 'governorate_id'), '');
  if v_raw is not null then
    if v_raw !~ '^[0-9]{1,4}$'
       or not exists (select 1 from public.governorates g where g.id = v_raw::smallint) then
      perform private.fail('unknown_governorate', 'Gouvernorat inconnu.');
    end if;
    v_gov := v_raw::smallint;
  end if;

  v_city    := nullif(left(btrim(coalesce(p_payload ->> 'city', '')), 80), '');
  v_address := nullif(btrim(coalesce(p_payload ->> 'address', '')), '');
  v_notes   := nullif(btrim(coalesce(p_payload ->> 'notes', '')), '');
  v_postal  := nullif(btrim(coalesce(p_payload ->> 'postal_code', '')), '');

  if v_delivery = 'delivery' then
    if v_gov is null then
      perform private.fail('missing_governorate', 'Le gouvernorat est obligatoire pour une livraison.');
    end if;
    if v_address is null then
      perform private.fail('missing_address', 'L''adresse est obligatoire pour une livraison.');
    end if;
  end if;
  if char_length(v_address) > 300 then
    perform private.fail('invalid_address', 'L''adresse est limitée à 300 caractères.');
  end if;
  if char_length(v_notes) > 1000 then
    perform private.fail('invalid_notes', 'La note est limitée à 1000 caractères.');
  end if;
  if v_postal is not null and v_postal !~ '^[0-9]{4}$' then
    perform private.fail('invalid_postal_code', 'Code postal invalide : 4 chiffres attendus.');
  end if;

  -- Champs réservés au staff ---------------------------------------------------------
  if coalesce(p_payload ->> 'is_test', 'false') not in ('true', 'false') then
    perform private.fail('invalid_payload', 'is_test doit être un booléen.');
  end if;
  v_is_test := coalesce(p_payload ->> 'is_test', 'false') = 'true';
  if v_is_test and not v_is_staff then
    perform private.fail('forbidden_is_test', 'Seul le staff peut créer une commande de test.');
  end if;

  v_raw := coalesce(p_payload ->> 'source', 'web');
  if v_raw not in ('web', 'whatsapp', 'clinic') then
    perform private.fail('invalid_source', 'Origine de commande invalide.');
  end if;
  if v_raw <> 'web' and not v_is_staff then
    perform private.fail('forbidden_source', 'Seul le staff peut saisir une commande WhatsApp ou clinique.');
  end if;
  v_source := v_raw::public.order_source;

  -- Rattachement au compte : l'utilisateur connecté ; le staff qui saisit une commande
  -- pour un client peut préciser user_id (sinon commande invité).
  v_user_id := v_uid;
  if v_is_staff and (v_source <> 'web' or p_payload ? 'user_id') then
    v_raw := nullif(btrim(p_payload ->> 'user_id'), '');
    if v_raw is null then
      v_user_id := null;
    elsif v_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      perform private.fail('invalid_payload', 'user_id doit être un UUID.');
    else
      v_user_id := v_raw::uuid;
    end if;
  end if;
  if v_user_id is not null
     and not exists (select 1 from public.profiles pr where pr.id = v_user_id) then
    if v_user_id = v_uid then
      v_user_id := null;   -- compte sans profil : la commande reste une commande invité
    else
      perform private.fail('invalid_payload', 'Client (user_id) introuvable.');
    end if;
  end if;

  -- Panier : même calcul que quote_cart, mais toute erreur est bloquante -----------------
  v_cart := private.compute_cart(
    p_payload -> 'items', v_delivery, v_gov, p_payload ->> 'promo_code', v_user_id, v_phone);

  select m.msg into v_msg
  from jsonb_array_elements(v_cart -> 'messages') with ordinality as m(msg, ord)
  where m.msg ->> 'level' = 'error'
  order by m.ord
  limit 1;

  if v_msg is not null then
    perform private.fail(v_msg ->> 'code', v_msg ->> 'message',
                         coalesce(v_msg ->> 'sku', v_msg ->> 'reason'));
  end if;
  if not (v_cart ->> 'can_order')::boolean then
    perform private.fail('empty_cart', 'Votre panier est vide.');
  end if;

  -- Garde-fou anti-abus (hors staff) : nombre de commandes par téléphone et par heure ---
  if not v_is_staff then
    v_limit := private.setting('orders.max_per_phone_per_hour');
    if jsonb_typeof(v_limit) = 'number' then
      select count(*) into v_recent
      from public.orders o
      where o.phone = v_phone and o.created_at > now() - interval '1 hour';
      if v_recent >= (v_limit #>> '{}')::numeric then
        perform private.fail('too_many_orders',
          'Trop de commandes récentes avec ce numéro. Merci de réessayer plus tard ou de nous contacter.');
      end if;
    end if;
  end if;

  -- Code promo : incrément atomique (respecte usage_limit en cas de concurrence) ---------
  v_promo_id := nullif(v_cart ->> '_promo_id', '')::uuid;
  if v_promo_id is not null then
    update public.promo_codes pc
       set used_count = pc.used_count + 1
     where pc.id = v_promo_id
       and (pc.usage_limit is null or pc.used_count < pc.usage_limit);
    if not found then
      perform private.fail('promo_invalid',
        'Ce code promo a atteint son nombre maximal d''utilisations.', 'usage_limit_reached');
    end if;
  end if;

  -- Commande --------------------------------------------------------------------------
  insert into public.orders (
    number, user_id, status, delivery_method, payment_method,
    customer_first_name, customer_last_name, phone, email,
    governorate_id, city, postal_code, address, notes,
    subtotal_millimes, discount_millimes, shipping_millimes, total_millimes, total_weight_g,
    promo_code, promo_code_id, is_test, source, idempotency_key
  ) values (
    private.next_order_number(), v_user_id, 'new', v_delivery, v_payment,
    v_first, v_last, v_phone, v_email,
    v_gov, v_city, v_postal, v_address, v_notes,
    (v_cart ->> 'subtotal_millimes')::integer,
    (v_cart ->> 'discount_millimes')::integer,
    (v_cart ->> 'shipping_millimes')::integer,
    (v_cart ->> 'total_millimes')::integer,
    (v_cart ->> 'total_weight_g')::integer,
    case when v_promo_id is not null then v_cart #>> '{promo,code}' end,
    v_promo_id, v_is_test, v_source, v_idem
  )
  returning * into v_order;

  -- Lignes (copie figée) + coût d'achat connu (table privée)
  with ins as (
    insert into public.order_items (
      order_id, variant_id, product_ref, sku, name, variant_label,
      unit_price_millimes, quantity, total_millimes, weight_g, position)
    select
      v_order.id,
      (l.line ->> 'variant_id')::uuid,
      l.line ->> 'product_ref',
      l.line ->> 'sku',
      l.line ->> 'name',
      l.line ->> 'variant_label',
      (l.line ->> 'unit_price_millimes')::integer,
      (l.line ->> 'quantity')::integer,
      (l.line ->> 'total_millimes')::integer,
      (l.line ->> 'weight_g')::integer,
      l.ord::integer
    from jsonb_array_elements(v_cart -> 'lines') with ordinality as l(line, ord)
    returning id, variant_id
  )
  insert into public.order_item_costs (order_item_id, cost_millimes)
  select ins.id, c.cost_millimes
  from ins
  cross join lateral (
    select min(vs.cost_millimes) as cost_millimes
    from public.variant_suppliers vs
    where vs.variant_id = ins.variant_id
  ) c
  where c.cost_millimes is not null;

  insert into public.order_status_history (order_id, status, note, changed_by)
  values (v_order.id, 'new', null, v_uid);

  return jsonb_build_object(
    'number', v_order.number,
    'public_token', v_order.public_token,
    'total_millimes', v_order.total_millimes,
    'shipping_millimes', v_order.shipping_millimes,
    'status', v_order.status,
    'subtotal_millimes', v_order.subtotal_millimes,
    'discount_millimes', v_order.discount_millimes,
    'shipping_to_confirm', v_order.delivery_method = 'delivery' and v_order.shipping_millimes is null);
end;
$$;

comment on function public.create_order(jsonb) is
  'RPC : crée une commande (invité ou connecté). Retour {number, public_token, total_millimes, shipping_millimes, status, …}.';

-- ---------------------------------------------------------------------------
-- RPC : suivi d'une commande sans compte (le jeton fait foi). NULL si introuvable.
-- ---------------------------------------------------------------------------
create or replace function public.get_order_tracking(p_number text, p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'number', o.number,
    'status', o.status,
    'delivery_method', o.delivery_method,
    'payment_method', o.payment_method,
    'customer_first_name', o.customer_first_name,
    'governorate', g.name,
    'city', o.city,
    'carrier', o.carrier,
    'tracking_number', o.tracking_number,
    'subtotal_millimes', o.subtotal_millimes,
    'discount_millimes', o.discount_millimes,
    'shipping_millimes', o.shipping_millimes,
    'shipping_to_confirm', o.delivery_method = 'delivery' and o.shipping_millimes is null,
    'total_millimes', o.total_millimes,
    'promo_code', o.promo_code,
    'created_at', o.created_at,
    'confirmed_at', o.confirmed_at,
    'shipped_at', o.shipped_at,
    'delivered_at', o.delivered_at,
    'cancelled_at', o.cancelled_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'sku', oi.sku,
               'name', oi.name,
               'variant_label', oi.variant_label,
               'quantity', oi.quantity,
               'unit_price_millimes', oi.unit_price_millimes,
               'total_millimes', oi.total_millimes)
             order by oi.position, oi.id)
      from public.order_items oi
      where oi.order_id = o.id), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
               'status', h.status,
               'note', h.note,
               'created_at', h.created_at)
             order by h.created_at, h.id)
      from public.order_status_history h
      where h.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  left join public.governorates g on g.id = o.governorate_id
  where p_token is not null
    and o.number = upper(btrim(p_number))
    and o.public_token = p_token;
$$;

comment on function public.get_order_tracking(text, uuid) is
  'RPC : statut, historique et lignes d''une commande à partir de son numéro et de son jeton public.';

-- ---------------------------------------------------------------------------
-- RPC staff : changement de statut (transitions valides uniquement)
-- ---------------------------------------------------------------------------
create or replace function public.set_order_status(
  p_order_id uuid,
  p_status public.order_status,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_order   public.orders%rowtype;
  v_allowed public.order_status[];
  v_label   text;
  v_note    text := nullif(btrim(coalesce(p_note, '')), '');
  v_enabled jsonb;
  v_rate    jsonb;
  v_points  integer;
begin
  if not (select public.is_staff()) then
    raise exception using errcode = '42501', message = 'Action réservée au staff.';
  end if;
  if p_order_id is null or p_status is null then
    perform private.fail('invalid_payload', 'p_order_id et p_status sont obligatoires.');
  end if;

  select * into v_order from public.orders o where o.id = p_order_id for update;
  if not found then
    perform private.fail('order_not_found', 'Commande introuvable.');
  end if;

  -- Graphe des transitions
  v_allowed := case v_order.status
    when 'new'                  then array['pending_confirmation', 'cancelled', 'refused']
    when 'pending_confirmation' then array['confirmed', 'cancelled', 'refused']
    when 'confirmed'            then array['preparing', 'awaiting_supplier', 'cancelled']
    when 'preparing'            then array['awaiting_supplier', 'ready_to_ship', 'cancelled']
    when 'awaiting_supplier'    then array['preparing', 'ready_to_ship', 'cancelled']
    when 'ready_to_ship'        then array['shipped', 'delivered', 'cancelled']
    when 'shipped'              then array['delivered', 'refused', 'returned']
    when 'delivered'            then array['returned']
    when 'refused'              then array['returned']
    else array[]::text[]        -- cancelled, returned : états finaux
  end::public.order_status[];

  if not (p_status = any (v_allowed)) then
    perform private.fail('invalid_transition',
      format('Transition de statut invalide : %s → %s.', v_order.status, p_status),
      array_to_string(v_allowed, ','));
  end if;

  -- Règles liées au mode de remise
  if p_status = 'shipped' and v_order.delivery_method = 'pickup' then
    perform private.fail('invalid_transition',
      'Une commande en retrait ne s''expédie pas : passer directement à « delivered ».');
  end if;
  if p_status = 'delivered' and v_order.status = 'ready_to_ship' and v_order.delivery_method <> 'pickup' then
    perform private.fail('invalid_transition',
      'Une commande en livraison doit passer par « shipped » avant « delivered ».');
  end if;
  -- Le total doit être connu avant confirmation par le client
  if p_status = 'confirmed' and v_order.delivery_method = 'delivery' and v_order.shipping_millimes is null then
    perform private.fail('shipping_to_confirm',
      'Frais de livraison à confirmer : les renseigner (set_order_shipping) avant de confirmer la commande.');
  end if;

  update public.orders o
     set status       = p_status,
         confirmed_at = case when p_status = 'confirmed' then now() else o.confirmed_at end,
         shipped_at   = case when p_status = 'shipped'   then now() else o.shipped_at end,
         delivered_at = case when p_status = 'delivered' then now() else o.delivered_at end,
         cancelled_at = case when p_status = 'cancelled' then now() else o.cancelled_at end
   where o.id = v_order.id;

  insert into public.order_status_history (order_id, status, note, changed_by)
  values (v_order.id, p_status, v_note, v_uid);

  -- Une commande annulée libère l'utilisation du code promo
  if p_status = 'cancelled' and v_order.promo_code_id is not null then
    update public.promo_codes pc
       set used_count = greatest(pc.used_count - 1, 0)
     where pc.id = v_order.promo_code_id;
  end if;

  -- Notification au client connecté
  if v_order.user_id is not null then
    v_label := case p_status
      when 'pending_confirmation' then 'en attente de votre confirmation'
      when 'confirmed'            then 'confirmée'
      when 'preparing'            then 'en préparation'
      when 'awaiting_supplier'    then 'en attente de réapprovisionnement'
      when 'ready_to_ship'        then case when v_order.delivery_method = 'pickup'
                                         then 'prête à être retirée' else 'prête à être expédiée' end
      when 'shipped'              then 'expédiée'
      when 'delivered'            then case when v_order.delivery_method = 'pickup'
                                         then 'retirée' else 'livrée' end
      when 'refused'              then 'refusée'
      when 'cancelled'            then 'annulée'
      when 'returned'             then 'retournée'
      else p_status::text
    end;
    insert into public.notifications (user_id, kind, title, body, url, data)
    values (
      v_order.user_id,
      'order_status',
      format('Commande %s : %s', v_order.number, v_label),
      v_note,
      '/compte/commandes/' || v_order.number,
      jsonb_build_object('order_id', v_order.id, 'order_number', v_order.number, 'status', p_status)
    );
  end if;

  -- Fidélité : crédit à la livraison UNIQUEMENT si le programme est activé et le taux défini
  if p_status = 'delivered' and v_order.user_id is not null and not v_order.is_test then
    v_enabled := private.setting('loyalty.enabled');
    v_rate    := private.setting('loyalty.earn_points_per_dinar');
    if v_enabled = 'true'::jsonb and jsonb_typeof(v_rate) = 'number' and (v_rate #>> '{}')::numeric > 0 then
      v_points := floor(
        (v_order.subtotal_millimes - v_order.discount_millimes) / 1000.0 * (v_rate #>> '{}')::numeric
      )::integer;
      if v_points > 0 then
        insert into public.loyalty_transactions (user_id, order_id, points, kind, note)
        values (v_order.user_id, v_order.id, v_points, 'earn', 'Commande ' || v_order.number)
        on conflict (order_id) where kind = 'earn' do nothing;
      end if;
    end if;
  end if;

  -- Retour : annule le solde de points encore attaché à cette commande
  if p_status = 'returned' and v_order.user_id is not null then
    select coalesce(sum(lt.points), 0)::integer into v_points
    from public.loyalty_transactions lt
    where lt.order_id = v_order.id;
    if v_points > 0 then
      insert into public.loyalty_transactions (user_id, order_id, points, kind, note)
      values (v_order.user_id, v_order.id, -v_points, 'adjust',
              'Annulation des points : commande ' || v_order.number || ' retournée');
    end if;
  end if;

  return jsonb_build_object(
    'id', v_order.id,
    'number', v_order.number,
    'previous_status', v_order.status,
    'status', p_status);
end;
$$;

comment on function public.set_order_status(uuid, public.order_status, text) is
  'RPC staff : change le statut d''une commande (transitions valides), horodate, journalise et notifie. p_note est visible du client.';

-- ---------------------------------------------------------------------------
-- RPC staff : fixe les frais de livraison d'une commande « à confirmer »
-- (ou les corrige) tant que la commande n'est pas confirmée.
-- ---------------------------------------------------------------------------
create or replace function public.set_order_shipping(p_order_id uuid, p_shipping_millimes integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  if not (select public.is_staff()) then
    raise exception using errcode = '42501', message = 'Action réservée au staff.';
  end if;
  if p_order_id is null or p_shipping_millimes is null or p_shipping_millimes < 0 then
    perform private.fail('invalid_payload', 'Frais de livraison invalides (millimes, entier ≥ 0).');
  end if;

  select * into v_order from public.orders o where o.id = p_order_id for update;
  if not found then
    perform private.fail('order_not_found', 'Commande introuvable.');
  end if;
  if v_order.delivery_method <> 'delivery' then
    perform private.fail('invalid_transition', 'Pas de frais de livraison pour une commande en retrait.');
  end if;
  if v_order.status not in ('new', 'pending_confirmation') then
    perform private.fail('invalid_transition',
      'Les frais de livraison ne se modifient plus après confirmation de la commande.');
  end if;

  update public.orders o
     set shipping_millimes = p_shipping_millimes,
         total_millimes    = o.subtotal_millimes - o.discount_millimes + p_shipping_millimes
   where o.id = v_order.id
  returning * into v_order;

  return jsonb_build_object(
    'id', v_order.id,
    'number', v_order.number,
    'shipping_millimes', v_order.shipping_millimes,
    'total_millimes', v_order.total_millimes);
end;
$$;

comment on function public.set_order_shipping(uuid, integer) is
  'RPC staff : renseigne les frais de livraison (millimes) et recalcule le total, avant confirmation.';

-- ---------------------------------------------------------------------------
-- RPC : inscription à la newsletter (idempotente, ne révèle pas si l'e-mail existe)
-- ---------------------------------------------------------------------------
create or replace function public.subscribe_newsletter(p_email text, p_source text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform private.fail('invalid_email', 'Adresse e-mail invalide.');
  end if;

  insert into public.newsletter_subscribers (email, source, consent_at)
  values (v_email, nullif(left(btrim(coalesce(p_source, '')), 60), ''), now())
  on conflict ((lower(email))) do update
     set unsubscribed_at = null,
         consent_at = now()
   where public.newsletter_subscribers.unsubscribed_at is not null;

  return true;
end;
$$;

comment on function public.subscribe_newsletter(text, text) is
  'RPC : inscrit (ou réinscrit) un e-mail à la newsletter avec horodatage du consentement.';

-- ---------------------------------------------------------------------------
-- Trigger : une variante repasse « in_stock » -> notification des alertes
-- back_in_stock non notifiées des utilisateurs connectés. Les alertes de
-- visiteurs (email / téléphone, user_id NULL) restent à traiter par un envoi externe.
-- ---------------------------------------------------------------------------
create or replace function private.notify_back_in_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  with due as (
    update public.stock_alerts sa
       set notified_at = now()
     where sa.variant_id = new.id
       and sa.kind = 'back_in_stock'
       and sa.notified_at is null
       and sa.user_id is not null
    returning sa.user_id
  )
  insert into public.notifications (user_id, kind, title, body, url, data)
  select
    d.user_id,
    'back_in_stock',
    'De retour en stock',
    p.name || ' – ' || new.label || ' est de nouveau disponible.',
    '/produits/' || p.slug,
    jsonb_build_object('product_id', p.id, 'product_slug', p.slug, 'variant_id', new.id, 'sku', new.sku)
  from (select distinct user_id from due) d
  join public.products p on p.id = new.product_id;

  return null;
end;
$$;

create or replace trigger product_variants_back_in_stock
  after update of availability on public.product_variants
  for each row
  when (new.availability = 'in_stock' and old.availability is distinct from new.availability)
  execute function private.notify_back_in_stock();

-- ---------------------------------------------------------------------------
-- RPC : recherche de produits publiés, tolérante aux fautes.
--   1. code exact : EAN (8 à 14 chiffres), SKU ou référence produit ;
--   2. plein texte français sans accents (tous les mots) ;
--   3. nom contenant la saisie (index trigram) ;
--   4. repli flou (trigrammes, chaque mot doit ressembler à un mot du produit),
--      évalué seulement si les étapes 1 à 3 ne remplissent pas p_limit.
-- security invoker : les règles RLS de l'appelant s'appliquent.
-- ---------------------------------------------------------------------------
create or replace function public.search_products(p_query text, p_limit integer default 20)
returns table (
  product_id         uuid,
  ref                text,
  slug               text,
  name               text,
  brand_name         text,
  brand_slug         text,
  category_path      text,
  species            text[],
  is_vet             boolean,
  price_min_millimes integer,
  price_max_millimes integer,
  image_file         text,
  image_alt          text,
  orderable          boolean,
  match_type         text,
  score              real
)
language sql
stable
set search_path = ''
as $$
  with q as (
    select
      btrim(coalesce(p_query, ''))                               as raw,
      private.normalize_search(coalesce(p_query, ''))            as norm,
      regexp_replace(coalesce(p_query, ''), '[\s\-]', '', 'g')   as digits,
      least(greatest(coalesce(p_limit, 20), 1), 50)              as lim
  ),
  tok as (
    select distinct t.word
    from q, unnest(string_to_array(q.norm, ' ')) as t(word)
    where char_length(t.word) >= 2
  ),
  code_hits as (
    select pv.product_id, 1000::real as score, 'code'::text as match_type
    from q
    join public.product_variants pv on pv.ean = q.digits
    where q.digits ~ '^[0-9]{8,14}$'
    union all
    select pv.product_id, 1000::real, 'code'::text
    from q
    join public.product_variants pv on pv.sku = upper(q.raw)
    union all
    select p.id, 900::real, 'code'::text
    from q
    join public.products p on p.ref = upper(q.raw)
  ),
  text_hits as (
    select p.id as product_id,
           (100 + ts_rank_cd(p.search_tsv, tsq.query))::real as score,
           'text'::text as match_type
    from q
    cross join lateral websearch_to_tsquery('public.french_unaccent', q.raw) as tsq(query)
    join public.products p on p.search_tsv @@ tsq.query
    where q.raw <> '' and p.status = 'published'
  ),
  name_hits as (
    select p.id as product_id, 50::real as score, 'name'::text as match_type
    from q
    join public.products p on p.name ilike '%' || private.like_escape(q.raw) || '%'
    where char_length(q.raw) >= 3 and p.status = 'published'
  ),
  strict_hits as (
    select * from code_hits
    union all
    select * from text_hits
    union all
    select * from name_hits
  ),
  fuzzy_hits as (
    select p.id as product_id, (10 * s.avg_sim)::real as score, 'fuzzy'::text as match_type
    from public.products p
    cross join lateral (
      select min(extensions.word_similarity(t.word, p.search_text)) as min_sim,
             avg(extensions.word_similarity(t.word, p.search_text)) as avg_sim
      from tok t
    ) s
    where (select count(distinct sh.product_id) from strict_hits sh) < (select q.lim from q)
      and p.status = 'published'
      and s.min_sim >= 0.5
  ),
  best as (
    select h.product_id,
           max(h.score) as score,
           (array_agg(h.match_type order by h.score desc))[1] as match_type
    from (
      select * from strict_hits
      union all
      select * from fuzzy_hits
    ) h
    group by h.product_id
  )
  select
    pc.id, pc.ref, pc.slug, pc.name, pc.brand_name, pc.brand_slug, pc.category_path,
    pc.species, pc.is_vet, pc.price_min_millimes, pc.price_max_millimes,
    pc.image_file, pc.image_alt, pc.orderable, b.match_type, b.score
  from best b
  join public.product_cards pc on pc.id = b.product_id
  order by b.score desc, pc.merch_rank desc, pc.name
  limit (select q.lim from q);
$$;

comment on function public.search_products(text, integer) is
  'RPC : recherche de produits publiés (EAN/SKU exact, plein texte, nom, repli flou). p_limit borné à 50.';
