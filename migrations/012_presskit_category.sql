-- Kategori på dokumentene i «Press Kit»: presse (/press) eller teknisk (/tech).
-- Run in Supabase SQL editor. Safe to run multiple times.
--
-- Background: presse og konserthus trenger ulikt materiale. Presseskriv, bilder
-- og logoer går til markedsføring via /press; rider, stageplot og inputliste
-- går til teknisk sjef via /tech. Dokumentene som finnes i dag er rider og
-- stageplot, så de blir tekniske.

alter table public.presskit_files
  add column if not exists category text not null default 'technical';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'presskit_files_category_check'
  ) then
    alter table public.presskit_files
      add constraint presskit_files_category_check check (category in ('press', 'technical'));
  end if;
end $$;

notify pgrst, 'reload schema';
