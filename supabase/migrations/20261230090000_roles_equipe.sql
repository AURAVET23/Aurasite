-- ============================================================================
-- Trois niveaux de droits dans l'équipe (demande du propriétaire, 30/12)
-- ----------------------------------------------------------------------------
--   admin    Administrateur : tout.
--   manager  Gestionnaire   : commandes, messages, clients, avis, produits, prix, codes promo.
--   support  Employé        : commandes, préparation et messages. Rien d'autre.
-- Prix d'achat, fournisseurs, réglages, tarifs de livraison, e-mails, campagnes, journal et équipe :
-- administrateurs seulement. La règle est dans la base : cacher un menu ne suffirait pas.
-- ============================================================================

create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff s
    where s.user_id = (select auth.uid()) and s.is_active and s.role in ('admin', 'manager')
  );
$$;
comment on function public.is_manager() is 'Vrai si l''utilisateur connecté est un gestionnaire ou un administrateur actif.';
comment on function public.is_staff() is 'Vrai pour tout membre actif de l''équipe, employé compris : commandes et messages seulement.';
revoke all on function public.is_manager() from public;
grant execute on function public.is_manager() to anon, authenticated, service_role;

-- 1. Règles d'accès aux tables ------------------------------------------------
do $$
declare
  v_path  text := current_setting('search_path');
  v_staff constant text[] := array['orders', 'order_items', 'order_status_history', 'contact_messages'];
  v_admin constant text[] := array[
    'suppliers', 'variant_suppliers', 'supplier_price_imports', 'supplier_price_changes', 'supplier_candidates', 'order_item_costs',
    'settings', 'shipping_rates', 'audit_log', 'email_outbox', 'email_contacts', 'email_campaigns', 'newsletter_subscribers', 'loyalty_transactions'];
  v_read  constant text[] := array['products', 'product_variants', 'product_images'];   -- lecture utile à la préparation, sans prix d'achat
  p     record;
  v_new text;
begin
  perform set_config('search_path', '', true);   -- les expressions sont alors écrites avec leur schéma
  for p in
    select tablename, policyname, cmd, qual, with_check from pg_catalog.pg_policies
     where schemaname = 'public' and (coalesce(qual, '') || coalesce(with_check, '')) like '%public.is_staff()%'
  loop
    continue when p.tablename = any (v_staff) or (p.cmd = 'SELECT' and p.tablename = any (v_read));
    v_new := case when p.tablename = any (v_admin) then 'public.is_admin()' else 'public.is_manager()' end;
    execute format('alter policy %I on public.%I', p.policyname, p.tablename)
      || case when p.qual is not null then ' using (' || replace(p.qual, 'public.is_staff()', v_new) || ')' else '' end
      || case when p.with_check is not null then ' with check (' || replace(p.with_check, 'public.is_staff()', v_new) || ')' else '' end;
  end loop;

  if exists (select 1 from pg_catalog.pg_policies
              where schemaname = 'public' and (coalesce(qual, '') || coalesce(with_check, '')) like '%public.is_staff()%'
                and not (tablename = any (v_staff) or (cmd = 'SELECT' and tablename = any (v_read)))) then
    raise exception 'Droits de l''équipe : une règle est restée ouverte à tous les membres.';
  end if;
  perform set_config('search_path', v_path, true);
end $$;

-- 2. Fonctions de l'administration ---------------------------------------------
do $$
declare
  f     record;
  v_def text;
begin
  for f in
    select p.oid, p.proname, r.droit
      from (values
        ('admin_audit_log', 'is_admin'), ('admin_decide_candidate', 'is_admin'), ('admin_supplier_catalog', 'is_admin'),
        ('admin_supplier_stock', 'is_admin'), ('admin_staff_list', 'is_admin'), ('email_results', 'is_admin'),
        ('campaign_audience_count', 'is_admin'), ('send_campaign', 'is_admin'), ('send_campaign_test', 'is_admin'), ('send_test_email', 'is_admin'),
        ('admin_dashboard', 'is_manager'), ('admin_customers', 'is_manager'), ('admin_search_insights', 'is_manager')) as r (nom, droit)
      left join pg_catalog.pg_proc p on p.proname = r.nom and p.pronamespace = 'public'::regnamespace
  loop
    if f.oid is null then raise exception 'Droits de l''équipe : fonction introuvable.'; end if;
    v_def := pg_catalog.pg_get_functiondef(f.oid);
    if v_def like '%public.is_staff()%' then
      execute replace(v_def, 'public.is_staff()', 'public.' || f.droit || '()');
    elsif v_def not like '%public.' || f.droit || '()%' then
      raise exception 'Droits de l''équipe : contrôle absent de %.', f.proname;
    end if;
  end loop;
end $$;

-- 3. Préparation : nom et référence du fournisseur, sans le prix d'achat ------------
create or replace function public.prep_suppliers(p_variant_ids uuid[])
returns table (variant_id uuid, supplier text, supplier_ref text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  return query
    select vs.variant_id, s.name, vs.supplier_ref
      from public.variant_suppliers vs join public.suppliers s on s.id = vs.supplier_id
     where vs.variant_id = any (p_variant_ids[1:1000]);
end;
$$;
comment on function public.prep_suppliers(uuid[]) is 'RPC équipe : à qui commander chaque article à préparer. Ne donne jamais le prix d''achat.';
revoke all on function public.prep_suppliers(uuid[]) from public, anon;
grant execute on function public.prep_suppliers(uuid[]) to authenticated, service_role;
