-- Mediabank til /media: bilder, video og reels, styrt fra admin-fanen «Mediabank».
-- Run in Supabase SQL editor. Safe to run multiple times.
--
-- Background: presse og arrangører trenger mer materiale enn galleriet viser.
-- Hvert element er enten en fil lastet opp hit (typisk reels, som må være
-- tilgjengelige direkte) eller en lenke videre, typisk til Jottacloud der
-- bandets tekniske kontakt allerede har lagt bilder og video. Lenker gjør at
-- store filer ikke treffer grensen på filstørrelse i Supabase.
-- `preview_path` er et lite forhåndsbilde i bucketen `media`, laget i admin
-- (eller lastet opp for hånd for lenker), så siden laster raskt.

create table if not exists public.media_items (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('photo', 'video', 'reel')),
  storage_path text,              -- fil i bucketen `media`
  url          text,              -- eller lenke videre (Jottacloud, YouTube, Instagram …)
  preview_path text,              -- forhåndsbilde i bucketen `media`
  caption      text,
  credit       text,
  orientation  text check (orientation in ('landscape', 'portrait', 'square')),
  is_published boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  constraint media_items_has_source check (storage_path is not null or url is not null)
);

alter table public.media_items enable row level security;
grant select on public.media_items to anon;
grant select, insert, update, delete on public.media_items to authenticated, service_role;

drop policy if exists "Publisert media er offentlig" on public.media_items;
create policy "Publisert media er offentlig" on public.media_items
  for select to anon using (is_published);
drop policy if exists "Innloggede har full tilgang" on public.media_items;
create policy "Innloggede har full tilgang" on public.media_items
  for all to authenticated using (true) with check (true);

-- Offentlig bucket: filene kan lastes ned av alle med lenken, som på /press.
-- 50 MB er taket på Supabase sin gratisplan; større filer lenkes til Jottacloud.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 52428800, array['image/*', 'video/*'])
on conflict (id) do nothing;

drop policy if exists "Innloggede laster opp media" on storage.objects;
create policy "Innloggede laster opp media" on storage.objects
  for insert to authenticated with check (bucket_id = 'media');
drop policy if exists "Innloggede endrer media" on storage.objects;
create policy "Innloggede endrer media" on storage.objects
  for update to authenticated using (bucket_id = 'media');
drop policy if exists "Innloggede sletter media" on storage.objects;
create policy "Innloggede sletter media" on storage.objects
  for delete to authenticated using (bucket_id = 'media');

-- Samme audit-funksjon som presskit_files, se 007_reviews.sql.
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
    raise notice 'Fant ingen audit-trigger på presskit_files; media_items logges ikke.';
  elsif not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.media_items'::regclass and tgname = 'media_items_audit'
  ) then
    execute format(
      'create trigger media_items_audit after insert or update or delete on public.media_items
       for each row execute function %s()',
      audit_fn
    );
  end if;
end $$;

notify pgrst, 'reload schema';
