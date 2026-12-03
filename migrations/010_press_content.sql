-- Presseskriv og lenker til /press (svensk kom i 011), redigert fra admin-fanen «Press Kit».
-- Run in Supabase SQL editor. Safe to run multiple times.
--
-- Background: del 2 av promostrategien (plan soy-press-utvidelse.md),
-- leveranse 1. /press får ferdige presseskriv på engelsk og norsk med
-- kopier-knapp, og en lenkeliste. Tekstene under er utkast laget fra
-- About-teksten; bandet retter dem i admin. Seedingen skriver aldri over
-- tekster som allerede finnes.

create table if not exists public.press_texts (
  id         bigint generated always as identity primary key,
  key        text not null unique,   -- short_en, long_en, short_no, long_no (+ _sv i 011)
  body       text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.press_links (
  id         bigint generated always as identity primary key,
  label      text not null,
  url        text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Fra 2026-10-30 får nye tabeller ikke Data API-tilgang automatisk (CLAUDE.md).
-- /press leses uten innlogging, så anon får lese alt i begge tabellene.
alter table public.press_texts enable row level security;
alter table public.press_links enable row level security;
grant select on public.press_texts, public.press_links to anon;
grant select, insert, update, delete on public.press_texts, public.press_links to authenticated, service_role;

drop policy if exists "Presseskriv er offentlige" on public.press_texts;
create policy "Presseskriv er offentlige" on public.press_texts
  for select to anon using (true);
drop policy if exists "Innloggede har full tilgang" on public.press_texts;
create policy "Innloggede har full tilgang" on public.press_texts
  for all to authenticated using (true) with check (true);

drop policy if exists "Presselenker er offentlige" on public.press_links;
create policy "Presselenker er offentlige" on public.press_links
  for select to anon using (true);
drop policy if exists "Innloggede har full tilgang" on public.press_links;
create policy "Innloggede har full tilgang" on public.press_links
  for all to authenticated using (true) with check (true);

-- Samme audit-funksjon som presskit_files, se 007_reviews.sql.
do $$
declare
  audit_fn regproc;
  tbl text;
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
    raise notice 'Fant ingen audit-trigger på presskit_files; presseinnhold logges ikke.';
    return;
  end if;

  foreach tbl in array array['press_texts', 'press_links'] loop
    if not exists (
      select 1 from pg_trigger
      where tgrelid = format('public.%I', tbl)::regclass and tgname = tbl || '_audit'
    ) then
      execute format(
        'create trigger %I after insert or update or delete on public.%I
         for each row execute function %s()',
        tbl || '_audit', tbl, audit_fn
      );
    end if;
  end loop;
end $$;

-- Utkast. Står det allerede tekst på en nøkkel, beholdes den.
insert into public.press_texts (key, body) values
('short_en', $t$Shine On You is a Pink Floyd tribute band with members from Oslo, Hamar and Kungsbacka. Since 2017 the band has played to sold-out audiences across Norway and Sweden, recreating Pink Floyd's music with precision, passion and respect – complete with a spectacular light show and carefully curated video content.$t$),
('long_en', $t$Shine On You – a powerful tribute to one of the greatest bands in music history.

Since its formation in 2017, Shine On You has performed to sold-out audiences across Norway and Sweden. The band has members from Oslo, Hamar and Kungsbacka, and over the years it has refined both its musical and visual expression, with a strong focus on capturing the depth and detail of Pink Floyd's iconic sound and stage productions.

The ambition is to recreate the essence of Pink Floyd as authentically as possible, bringing the legendary band's extensive catalogue to life with precision, passion and respect. With a keen ear for detail and a deep appreciation for the artistry behind Pink Floyd's concept albums and live performances, Shine On You delivers immersive concerts with spectacular light shows and carefully curated video content in theatres and concert venues.

Among the many highlights, the band has performed the Atom Heart Mother Suite in the cathedral ruins of Hamar, accompanied by a brass ensemble, soloists and choir. Shine On You has also returned to packed venues with large parts of The Dark Side of the Moon, Wish You Were Here and The Wall.

For audiences who grew up with Pink Floyd, and for those discovering the music for the first time, a Shine On You concert is a chance to experience these songs the way they were meant to be heard: loud, detailed and live.$t$),
('short_no', $t$Shine On You er et Pink Floyd-tributeband med medlemmer fra Oslo, Hamar og Kungsbacka. Siden 2017 har bandet spilt for fulle saler i Norge og Sverige, og gjenskaper Pink Floyds musikk med presisjon, lidenskap og respekt – med et spektakulært lysshow og nøye utvalgt videoinnhold.$t$),
('long_no', $t$Shine On You – en kraftfull hyllest til et av de største bandene i musikkhistorien.

Siden starten i 2017 har Shine On You spilt for fulle saler i Norge og Sverige. Bandet har medlemmer fra Oslo, Hamar og Kungsbacka, og har gjennom årene videreutviklet både det musikalske og det visuelle uttrykket, med stor vekt på å fange dybden og detaljene i Pink Floyds ikoniske lyd og sceneproduksjoner.

Målet er å gjenskape essensen av Pink Floyd så autentisk som mulig, og løfte fram det legendariske bandets omfattende katalog med presisjon, lidenskap og respekt. Med øre for detaljer og stor respekt for kunstnerskapet bak Pink Floyds konseptalbum og liveopptredener, leverer Shine On You konserter med spektakulære lysshow og nøye utvalgt videoinnhold på teatre og konsertscener.

Blant høydepunktene er fremføringen av Atom Heart Mother Suite i Domkirkeruinene på Hamar, sammen med messingensemble, solister og kor. Bandet har også kommet tilbake til fulle hus med store deler av The Dark Side of the Moon, Wish You Were Here og The Wall.

For publikum som vokste opp med Pink Floyd, og for dem som oppdager musikken for første gang, er en konsert med Shine On You en mulighet til å oppleve låtene slik de var ment å høres: høyt, detaljert og live.$t$)
on conflict (key) do nothing;

-- Startlenker, bare hvis lista er tom.
insert into public.press_links (label, url, sort_order)
select label, url, sort_order from (values
  ('Website',   'https://shineonyou.no', 0),
  ('YouTube',   'https://www.youtube.com/@shineonyouband', 1),
  ('Facebook',  'https://www.facebook.com/shineonyouband', 2),
  ('Instagram', 'https://www.instagram.com/shineonyouband', 3)
) as v(label, url, sort_order)
where not exists (select 1 from public.press_links);

notify pgrst, 'reload schema';
