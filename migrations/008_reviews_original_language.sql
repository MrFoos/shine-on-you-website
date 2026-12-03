-- Originaltekst og språk på sitatene.
-- Run in Supabase SQL editor. Safe to run multiple times.
--
-- Background: nettsiden er på engelsk, så `quote` er teksten som vises (oftest en
-- oversettelse). Det meste av publikum skriver på svensk eller norsk, og i
-- kampanjepakken til svenske og norske spillesteder er originalordlyden mer
-- verdt enn en oversettelse. Derfor lagres originalen ved siden av.
-- `language` er originalspråket; null betyr at `quote` allerede er originalen.

alter table public.reviews
  add column if not exists quote_original text,
  add column if not exists language text;

alter table public.reviews drop constraint if exists reviews_language_check;
alter table public.reviews
  add constraint reviews_language_check
  check (language is null or language in ('no', 'sv', 'da', 'en'));
