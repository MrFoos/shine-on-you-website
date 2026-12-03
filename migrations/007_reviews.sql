-- Publikumssitater og utdrag fra anmeldelser til /reviews.
-- Run in Supabase SQL editor. Safe to run multiple times.
--
-- Background: del 1 av promostrategien. Bandet samler sitater fra Facebook-
-- tråder og anmeldelser, legger dem inn i admin og styrer rekkefølgen der.
-- `is_published` lar dem ligge som utkast mens vi venter på samtykke.
-- `is_featured` markerer de 4–6 beste, som også skal brukes på /press og i
-- kampanjepakken.

create table if not exists public.reviews (
  id           bigint generated always as identity primary key,
  quote        text not null,
  author       text,
  source       text not null default 'facebook'
               check (source in ('facebook', 'anmeldelse', 'epost', 'annet')),
  source_name  text,
  source_url   text,
  venue        text,
  concert_date date,
  is_published boolean not null default false,
  is_featured  boolean not null default false,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);

-- Fra 2026-10-30 får nye tabeller ikke Data API-tilgang automatisk (CLAUDE.md).
alter table public.reviews enable row level security;
grant select on public.reviews to anon;
grant select, insert, update, delete on public.reviews to authenticated, service_role;

drop policy if exists "Publiserte sitater er offentlige" on public.reviews;
create policy "Publiserte sitater er offentlige" on public.reviews
  for select to anon using (is_published);

drop policy if exists "Innloggede har full tilgang" on public.reviews;
create policy "Innloggede har full tilgang" on public.reviews
  for all to authenticated using (true) with check (true);

-- Endringsloggen i admin fylles av en audit-trigger som ble lagt inn direkte i
-- databasen (PR #50) og ikke ligger i repoet. Bruk samme funksjon som
-- presskit_files, så havner endringer på sitatene i Endringslogg-fanen.
do $$
declare
  audit_fn regproc;
begin
  select t.tgfoid::regproc into audit_fn
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_proc p on p.oid = t.tgfoid
  where c.relname = 'presskit_files'
    and not t.tgisinternal
    and p.proname ilike '%audit%'
  limit 1;

  if audit_fn is null then
    raise notice 'Fant ingen audit-trigger på presskit_files; reviews logges ikke.';
  elsif not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.reviews'::regclass and tgname = 'reviews_audit'
  ) then
    execute format(
      'create trigger reviews_audit after insert or update or delete on public.reviews
       for each row execute function %s()',
      audit_fn
    );
  end if;
end $$;
