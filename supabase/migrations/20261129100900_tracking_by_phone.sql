-- ============================================================================
-- Suivi de commande invité par numéro + téléphone
-- ----------------------------------------------------------------------------
-- La page « Suivre ma commande » demande le numéro de commande et le téléphone
-- utilisé à l'achat (le lien de confirmation, lui, porte le jeton public).
-- Les deux doivent correspondre : aucune information n'est renvoyée sinon.
-- Le résultat est celui de get_order_tracking (pas d'adresse ni de nom complet).
-- ============================================================================
create or replace function public.get_order_tracking_by_phone(p_number text, p_phone text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.get_order_tracking(o.number, o.public_token)
  from public.orders o
  where o.number = upper(btrim(p_number))
    and private.normalize_tn_phone(p_phone) is not null
    and o.phone = private.normalize_tn_phone(p_phone);
$$;

comment on function public.get_order_tracking_by_phone(text, text) is
  'RPC : suivi d''une commande à partir de son numéro et du téléphone de commande.';

revoke all on function public.get_order_tracking_by_phone(text, text) from public;
grant execute on function public.get_order_tracking_by_phone(text, text) to anon, authenticated, service_role;
