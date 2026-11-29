-- ============================================================================
-- E-mails : publics « déjà clients » / « pas encore clients » pour les campagnes,
-- et résultats par type d'e-mail (sans pixel de suivi ni lien traqué).
-- Rejouable sans effet de bord.
-- ============================================================================

-- 1. Publics de campagne ------------------------------------------------------
alter table public.email_campaigns drop constraint if exists email_campaigns_audience_check;
alter table public.email_campaigns add constraint email_campaigns_audience_check
  check (audience in ('all', 'chat', 'chien', 'clients', 'prospects'));

comment on column public.email_campaigns.audience is
  'all : toutes les personnes inscrites · chat / chien : propriétaires · clients : ont déjà commandé · prospects : n''ont jamais commandé.';

create or replace function private.campaign_audience(p_audience text)
returns table (email text, user_id uuid, first_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (a.email) a.email, a.user_id, a.first_name
  from (
    select lower(u.email) as email, p.id as user_id, p.first_name
    from public.profiles p join auth.users u on u.id = p.id
    where p.marketing_email and u.email_confirmed_at is not null
    union all
    select lower(s.email), null::uuid, null::text
    from public.newsletter_subscribers s
    where s.confirmed_at is not null and s.unsubscribed_at is null
  ) a
  where not exists (select 1 from public.email_contacts c where c.email = a.email and c.unsubscribed_at is not null)
    and case p_audience
          when 'all' then true
          when 'clients' then exists (
            select 1 from public.orders o
            where not o.is_test and o.status not in ('cancelled', 'refused')
              and (o.user_id = a.user_id or lower(o.email) = a.email))
          when 'prospects' then not exists (
            select 1 from public.orders o
            where not o.is_test and o.status not in ('cancelled', 'refused')
              and (o.user_id = a.user_id or lower(o.email) = a.email))
          else exists (select 1 from public.pets pt where pt.user_id = a.user_id and pt.species = p_audience)
        end
  order by a.email, a.user_id nulls last;
$$;

revoke all on function private.campaign_audience(text) from public, anon, authenticated;

-- 2. Résultats ------------------------------------------------------------------
-- « ordered_7d » compte les destinataires qui ont passé une commande dans les 7 jours suivant l'envoi.
-- C'est un constat (« ils ont commandé après »), pas une preuve que l'e-mail en est la cause.
create or replace function public.email_results(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days  integer := greatest(1, least(coalesce(p_days, 30), 365));
  v_since timestamptz;
begin
  if not public.is_staff() then
    raise exception using errcode = '42501', message = 'Réservé à l''équipe.';
  end if;
  v_since := now() - make_interval(days => v_days);

  return jsonb_build_object(
    'days', v_days,
    'kinds', coalesce((
      select jsonb_agg(to_jsonb(k) order by k.category desc, k.sent desc, k.kind)
      from (
        select e.kind, e.category,
               count(*) filter (where e.status = 'sent')::integer                           as sent,
               count(*) filter (where e.status = 'failed')::integer                         as failed,
               count(*) filter (where e.status in ('skipped', 'expired'))::integer          as not_sent,
               count(*) filter (where e.status in ('pending', 'sending'))::integer          as waiting,
               count(distinct lower(e.to_email)) filter (where e.status = 'sent')::integer  as recipients,
               count(distinct lower(e.to_email)) filter (where e.status = 'sent' and exists (
                 select 1 from public.orders o
                 where not o.is_test and o.status not in ('cancelled', 'refused')
                   and o.created_at > e.sent_at and o.created_at <= e.sent_at + interval '7 days'
                   and (o.user_id = e.user_id or lower(o.email) = lower(e.to_email))))::integer as ordered_7d
        from public.email_outbox e
        where e.created_at > v_since and e.kind not in ('staff_new_order', 'test')
        group by e.kind, e.category
      ) k), '[]'::jsonb),
    'subscribers', (select count(*) from private.campaign_audience('all')),
    'unsubscribed', (select count(*) from public.email_contacts c where c.unsubscribed_at > v_since));
end;
$$;

revoke all on function public.email_results(integer) from public, anon;
grant execute on function public.email_results(integer) to authenticated, service_role;
