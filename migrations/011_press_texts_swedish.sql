-- Svenske presseskriv til /press.
-- Run in Supabase SQL editor. Safe to run multiple times.
--
-- Background: bandet spiller også i Sverige og har et medlem fra Kungsbacka,
-- så /press får en svensk versjon ved siden av engelsk og norsk. Utkast laget
-- fra den norske teksten; bandet retter dem i admin. Seedingen skriver aldri
-- over tekster som allerede finnes.

insert into public.press_texts (key, body) values
('short_sv', $t$Shine On You är ett Pink Floyd-tributeband med medlemmar från Oslo, Hamar och Kungsbacka. Sedan 2017 har bandet spelat för fullsatta salonger i Norge och Sverige och återskapar Pink Floyds musik med precision, passion och respekt – med en spektakulär ljusshow och noggrant utvalt videoinnehåll.$t$),
('long_sv', $t$Shine On You – en kraftfull hyllning till ett av de största banden i musikhistorien.

Sedan starten 2017 har Shine On You spelat för fullsatta salonger i Norge och Sverige. Bandet har medlemmar från Oslo, Hamar och Kungsbacka och har genom åren utvecklat både sitt musikaliska och sitt visuella uttryck, med stort fokus på att fånga djupet och detaljerna i Pink Floyds ikoniska ljud och scenproduktioner.

Målet är att återskapa essensen av Pink Floyd så autentiskt som möjligt och levandegöra det legendariska bandets omfattande katalog med precision, passion och respekt. Med öra för detaljer och stor respekt för konstnärskapet bakom Pink Floyds konceptalbum och liveframträdanden levererar Shine On You konserter med spektakulära ljusshower och noggrant utvalt videoinnehåll på teatrar och konsertscener.

Bland höjdpunkterna finns framförandet av Atom Heart Mother Suite i domkyrkoruinerna i Hamar, tillsammans med blåsensemble, solister och kör. Bandet har också återvänt till fullsatta hus med stora delar av The Dark Side of the Moon, Wish You Were Here och The Wall.

För publiken som växte upp med Pink Floyd, och för dem som upptäcker musiken för första gången, är en konsert med Shine On You en chans att uppleva låtarna så som de var tänkta att höras: högt, detaljerat och live.$t$)
on conflict (key) do nothing;
