-- Bakgrunnsbilde på /reviews, styrt fra admin-fanen «Sitater».
-- Run in Supabase SQL editor. Safe to run multiple times.
--
-- Background: siden viser sitatene som glasskort over et konsertbilde, på
-- samme måte som «Next show»-kortet på forsiden. Bildet skal være et annet enn
-- forsidens, så det får egne felt i stedet for å gjenbruke hero_*.
-- Bildene lastes opp i den eksisterende `hero`-bucketen.

alter table settings
  add column if not exists reviews_background_image  text,
  add column if not exists reviews_background_credit text default '',
  add column if not exists reviews_overlay_opacity   numeric default 0.55,
  add column if not exists reviews_card_opacity      numeric default 0.72;

-- Nye kolonner er ikke synlige for supabase-js før PostgREST har lest skjemaet på nytt.
notify pgrst, 'reload schema';
