-- Aides de test (local uniquement) : usurpation de rôle et vérification d'erreurs métier.
create schema if not exists test;
grant usage on schema test to anon, authenticated, service_role;

-- Compteur d'assertions lu par run_local.sh (une séquence survit au rollback des tests).
create schema if not exists tests;
create sequence if not exists tests.passed_seq;
grant usage on schema tests to anon, authenticated, service_role;
grant usage, select on sequence tests.passed_seq to anon, authenticated, service_role;

-- Se place dans la peau d'un visiteur anonyme ou d'un utilisateur connecté (comme PostgREST).
create or replace function test.login(p_user uuid default null) returns void language plpgsql as $$
begin
  if p_user is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    set local role anon;
  else
    perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
    set local role authenticated;
  end if;
end $$;

-- Exécute une requête qui DOIT échouer ; vérifie le code métier (detail) ou le SQLSTATE.
create or replace function test.expect_error(p_sql text, p_code text) returns void language plpgsql as $$
declare v_detail text; v_state text; v_msg text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_detail = pg_exception_detail, v_state = returned_sqlstate, v_msg = message_text;
    if coalesce(v_detail, '') = p_code or v_state = p_code then perform nextval('tests.passed_seq'); return; end if;
    raise exception 'erreur attendue «%», obtenue «%» / % (%)', p_code, v_detail, v_state, v_msg;
  end;
  raise exception 'aucune erreur alors que «%» était attendue : %', p_code, p_sql;
end $$;

create or replace function test.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'ASSERTION : %', p_msg; end if;
  perform nextval('tests.passed_seq');
end $$;
grant execute on all functions in schema test to anon, authenticated, service_role;
