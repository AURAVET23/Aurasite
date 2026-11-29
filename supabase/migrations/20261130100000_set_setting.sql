-- ============================================================================
-- Modification d'un réglage par l'administration
-- ----------------------------------------------------------------------------
-- Un réglage « sans valeur » (pas de seuil de livraison offerte, par exemple) est stocké
-- comme la valeur JSON null. L'API ne sait pas la distinguer d'un NULL SQL, refusé par la
-- colonne : cette fonction fait la conversion. Les droits restent ceux de la table (RLS :
-- administrateurs uniquement).
-- ============================================================================
create or replace function public.set_setting(p_key text, p_value jsonb default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v jsonb;
begin
  update public.settings s
     set value = coalesce(p_value, 'null'::jsonb)
   where s.key = p_key
  returning s.value into v;
  if not found then
    raise exception using errcode = '42501', message = 'Réglage introuvable ou modification réservée aux administrateurs.';
  end if;
  return v;
end
$$;
comment on function public.set_setting(text, jsonb) is
  'RPC administrateur : modifie un réglage existant ; une valeur absente est enregistrée comme JSON null.';

revoke all on function public.set_setting(text, jsonb) from public, anon;
grant execute on function public.set_setting(text, jsonb) to authenticated, service_role;
