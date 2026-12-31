#!/bin/sh
# Kjøres av postgres-imaget én gang, når datavolumet er tomt.
set -eu
psql -v ON_ERROR_STOP=1 -U postgres -d postgres \
     -v api_pw="$SOY_API_PASSWORD" -v auth_pw="$SOY_AUTH_PASSWORD" <<'SQL'
-- Rollene RLS-policyene bruker. Ingen av dem kan logge inn.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
-- Samme tidsgrenser som Supabase, så én tung spørring ikke kan binde opp basen.
-- PostgREST tar dem i bruk når den bytter til rollen.
alter role anon set statement_timeout = '3s';
alter role authenticated set statement_timeout = '8s';
create role service_role nologin noinherit bypassrls;

-- PostgREST logger inn som denne og bytter til rollen i tokenet.
create role soy_api login noinherit password :'api_pw';
grant anon, authenticated, service_role to soy_api;

-- GoTrue eier auth-schemaet.
create role soy_auth login noinherit password :'auth_pw';

-- Tilgangene til selve databasen følger ikke med i en dump. Endres de her, må
-- gjenopprett-shineonyou.sh endres likt.
create database shineonyou;
revoke connect on database shineonyou from public;
grant connect on database shineonyou to soy_api, soy_auth;
-- GoTrue sine migreringer oppretter schemaet selv hvis det mangler.
grant create on database shineonyou to soy_auth;
\connect shineonyou
create schema auth authorization soy_auth;
alter role soy_auth in database shineonyou set search_path = auth;
grant usage on schema auth to anon, authenticated, service_role;
revoke create on schema public from public;
grant usage on schema public to anon, authenticated, service_role;
SQL
