-- ============================================================================
-- STUB SUPABASE — LOCAL UNIQUEMENT
-- ----------------------------------------------------------------------------
-- Simule le strict minimum de la plateforme Supabase sur un PostgreSQL nu pour
-- pouvoir appliquer les migrations et lancer les tests en local.
-- NE JAMAIS exécuter sur un projet Supabase ni déplacer dans migrations/.
-- ============================================================================

-- Rôles de l'API Supabase (les rôles sont globaux au cluster : création gardée).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

-- Schéma des extensions (comme sur Supabase).
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated, service_role;

-- Schéma auth minimal.
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text,
  raw_user_meta_data jsonb,
  created_at         timestamptz not null default now()
);
-- Adresse vérifiée (sur Supabase : posée quand le client clique le lien ou saisit le code reçu).
alter table auth.users add column if not exists email_confirmed_at timestamptz default now();

-- Identité de l'appelant : lue dans les « claims » JWT posés par PostgREST.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', ''
  )::uuid;
$$;

create or replace function auth.role()
returns text
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role';
$$;

create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
$$;

grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated, service_role;

-- Privilèges par défaut de Supabase sur « public » : TOUT est accordé d'office aux
-- rôles de l'API. On les reproduit volontairement pour que les tests prouvent que
-- la migration des grants referme bien ce qui doit l'être.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
