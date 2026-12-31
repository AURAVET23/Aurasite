-- ============================================================================
-- Commandes : une seule commande par achat, un total toujours juste (revue de code du 31/12)
-- ----------------------------------------------------------------------------
--   1. Renvoi après une coupure : la commande déjà enregistrée est rendue telle quelle, et la base dit si le
--      client avait changé quelque chose entre-temps (le site ne peut plus lui montrer une fausse confirmation).
--   2. Le client confirme un montant : si le total a bougé depuis l'affichage, la commande est refusée et le
--      nouveau total lui est annoncé.
--   3. Code « livraison offerte » : honoré aussi pour un colis volumineux ou hors grille.
--   4. « Commande de test » : réservé aux administrateurs (un employé pouvait sortir une vraie commande des chiffres).
--   5. Refus expliqués avec les mots de l'administration, plus avec les noms internes des états.
-- ============================================================================

alter table public.orders add column if not exists request_hash text;
comment on column public.orders.request_hash is
  'Empreinte de la demande envoyée par le site : dit si un renvoi (même idempotency_key) diffère de la commande enregistrée.';

-- ---------------------------------------------------------------------------
-- Empreinte d'une demande : les espaces, l'écriture du téléphone et les champs vides ne comptent pas.
-- ---------------------------------------------------------------------------
create or replace function private.order_request_hash(p_payload jsonb)
returns text
language sql
stable
set search_path = ''
as $$
  select md5(coalesce(jsonb_object_agg(e.key, case
           when e.key = 'phone' then to_jsonb(private.normalize_tn_phone(e.value #>> '{}'))
           when jsonb_typeof(e.value) = 'string' then to_jsonb(regexp_replace(btrim(e.value #>> '{}'), '\s+', ' ', 'g'))
           else e.value end)::text, ''))
  from jsonb_each(p_payload) as e
  where e.key not in ('idempotency_key', 'expected_total_millimes')
    and e.value <> 'null'::jsonb and btrim(e.value #>> '{}') <> '';
$$;
revoke all on function private.order_request_hash(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Création d'une commande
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
  v_hash      text;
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
  v_hash := private.order_request_hash(p_payload);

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
    -- Deux envois simultanés de la même clé : le second attend le premier, puis retrouve sa commande.
    perform pg_advisory_xact_lock(hashtextextended('aura.order:' || v_idem::text, 0));
    select * into v_order from public.orders o where o.idempotency_key = v_idem;
    if found then
      return jsonb_build_object(
        'number', v_order.number, 'public_token', v_order.public_token,
        'total_millimes', v_order.total_millimes, 'shipping_millimes', v_order.shipping_millimes,
        'status', v_order.status,
        'subtotal_millimes', v_order.subtotal_millimes, 'discount_millimes', v_order.discount_millimes,
        'shipping_to_confirm', v_order.delivery_method = 'delivery' and v_order.shipping_millimes is null,
        'already_created', true,
        'changed', v_order.request_hash is not null and v_order.request_hash <> v_hash);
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
  if v_is_test and not (select public.is_admin()) then
    perform private.fail('forbidden_is_test', 'Seul un administrateur peut créer une commande de test.');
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

  -- Le client confirme un montant affiché : si un prix, les frais ou une remise ont bougé depuis, il doit le revoir.
  if jsonb_typeof(p_payload -> 'expected_total_millimes') = 'number'
     and (p_payload ->> 'expected_total_millimes')::numeric <> (v_cart ->> 'total_millimes')::numeric then
    perform private.fail('total_changed',
      format('Le total a changé : il est maintenant de %s. Vérifiez-le, puis confirmez de nouveau.',
             private.format_tnd((v_cart ->> 'total_millimes')::bigint)),
      v_cart ->> 'total_millimes');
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
    -- Limite par client, revérifiée une fois le code verrouillé : deux commandes envoyées au même instant l'auraient passée toutes les deux.
    if exists (select 1 from public.promo_codes pc where pc.id = v_promo_id and pc.per_customer_limit <=
        (select count(*) from public.orders o where o.promo_code_id = pc.id and o.status <> 'cancelled'
            and (o.phone = v_phone or o.user_id = v_user_id))) then
      perform private.fail('promo_invalid', 'Vous avez déjà utilisé ce code promo.', 'per_customer_limit_reached');
    end if;
  end if;

  -- Commande --------------------------------------------------------------------------
  insert into public.orders (
    number, user_id, status, delivery_method, payment_method,
    customer_first_name, customer_last_name, phone, email,
    governorate_id, city, postal_code, address, notes,
    subtotal_millimes, discount_millimes, shipping_millimes, total_millimes, total_weight_g,
    promo_code, promo_code_id, is_test, source, idempotency_key, request_hash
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
    v_promo_id, v_is_test, v_source, v_idem, case when v_idem is not null then v_hash end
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
    'shipping_to_confirm', v_order.delivery_method = 'delivery' and v_order.shipping_millimes is null,
    'already_created', false,
    'changed', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- Calcul du panier : un code « livraison offerte » accepté met les frais à zéro dans tous les cas.
-- ---------------------------------------------------------------------------
create or replace function private.compute_cart(p_items jsonb, p_delivery_method delivery_method, p_governorate_id smallint, p_promo_code text, p_user_id uuid, p_phone text)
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
      pv.weight_g, pv.availability, pv.max_order_qty,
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
    elsif r.availability = 'supplier' and r.max_order_qty is not null and r.qty > r.max_order_qty then
      -- Quantité lue chez le fournisseur : on ne promet pas plus qu'il ne peut livrer.
      v_line_ok := false;
      v_line_err := 'insufficient_stock';
      v_messages := v_messages || private.cart_message('error', 'insufficient_stock',
        format('« %s – %s » : %s disponible(s) pour le moment. Réduisez la quantité.', r.name, r.label, r.max_order_qty),
        r.sku, r.max_order_qty::text);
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
  --    (poids d'un article inconnu, ou aucun tarif pour ce poids). Un code « livraison offerte » accepté
  --    est une promesse : frais à 0 dans tous les cas, colis volumineux compris.
  if v_ok_lines > 0 then
    if v_delivery = 'pickup' then
      v_shipping := 0;
    elsif not v_weight_known and not v_free_shipping then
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

      if not found and not v_free_shipping then
        v_shipping := null;
        v_to_confirm := true;
        v_confirm_reason := 'no_rate';
        v_messages := v_messages || private.cart_message('info', 'shipping_to_confirm',
          format('Frais de livraison à confirmer : aucun tarif standard pour un colis de %s kg.',
                 replace(trim(trailing '.' from trim(trailing '0' from round(v_weight / 1000.0, 2)::text)), '.', ',')),
          null, 'no_rate');
      else
        -- livraison offerte : seuil paramétré (uniquement si un tarif existe) ou code promo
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

-- ---------------------------------------------------------------------------
-- États d'une commande, avec les mots de l'administration
-- ---------------------------------------------------------------------------
create or replace function private.order_status_label(p_status public.order_status)
returns text
language sql
stable
set search_path = ''
as $$
  select case p_status
    when 'new' then 'Commande reçue' when 'pending_confirmation' then 'En attente de confirmation'
    when 'confirmed' then 'Confirmée' when 'preparing' then 'En préparation'
    when 'awaiting_supplier' then 'En attente du fournisseur' when 'ready_to_ship' then 'Prête'
    when 'shipped' then 'Expédiée' when 'delivered' then 'Livrée' when 'refused' then 'Refusée à la livraison'
    when 'cancelled' then 'Annulée' when 'returned' then 'Retournée' else p_status::text end;
$$;
revoke all on function private.order_status_label(public.order_status) from public, anon, authenticated;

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
  if p_shipping_millimes <> 0 and exists (
       select 1 from public.promo_codes pc where pc.id = v_order.promo_code_id and pc.kind = 'free_shipping') then
    perform private.fail('free_shipping_code',
      format('Cette commande porte le code « %s » (livraison offerte) : les frais restent à 0 DT.', v_order.promo_code));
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

create or replace function public.set_order_status(p_order_id uuid, p_status order_status, p_note text default NULL::text)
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
      format('Cette commande est à l''état « %s » : elle ne peut pas passer à « %s ».',
             private.order_status_label(v_order.status), private.order_status_label(p_status)),
      array_to_string(v_allowed, ','));
  end if;

  -- Règles liées au mode de remise
  if p_status = 'shipped' and v_order.delivery_method = 'pickup' then
    perform private.fail('invalid_transition',
      'Une commande en retrait ne s''expédie pas : passez-la directement à « Livrée » quand le client l''a retirée.');
  end if;
  if p_status = 'delivered' and v_order.status = 'ready_to_ship' and v_order.delivery_method <> 'pickup' then
    perform private.fail('invalid_transition',
      'Une commande en livraison doit d''abord passer à « Expédiée ».');
  end if;
  -- Le total doit être connu avant confirmation par le client
  if p_status = 'confirmed' and v_order.delivery_method = 'delivery' and v_order.shipping_millimes is null then
    perform private.fail('shipping_to_confirm',
      'Renseignez d''abord les frais de livraison : le client doit connaître le total avant de confirmer.');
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
      '/compte/commandes/',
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

-- ---------------------------------------------------------------------------
-- Commande de test : l'administrateur seulement
-- ---------------------------------------------------------------------------
revoke update (is_test) on public.orders from authenticated;

create or replace function public.set_order_test(p_order_id uuid, p_is_test boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v boolean;
begin
  if not (select public.is_admin()) then
    raise exception using errcode = '42501', message = 'Réservé aux administrateurs.';
  end if;
  update public.orders o set is_test = coalesce(p_is_test, false) where o.id = p_order_id returning o.is_test into v;
  if not found then
    perform private.fail('order_not_found', 'Commande introuvable.');
  end if;
  return v;
end;
$$;
comment on function public.set_order_test(uuid, boolean) is
  'Administrateur : marque une commande « de test » (hors des chiffres et sans e-mail au client) ou la remet parmi les vraies.';
revoke all on function public.set_order_test(uuid, boolean) from public, anon;
grant execute on function public.set_order_test(uuid, boolean) to authenticated;
