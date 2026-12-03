-- Kampanjepakke, faktaboks og kontaktpunkter til /press.
-- Run in Supabase SQL editor. Safe to run multiple times.
--
-- Background: plan soy-press-utvidelse.md, leveranse 5. Alt ligger i den
-- eksisterende tabellen press_texts (010), så det trengs ingen nye tabeller.
-- Tekstene er utkast; bandet retter dem i admin → Press Kit. Hakeparentesene
-- fyller arrangøren ut. Faktaboksen har bare det vi vet sikkert; varighet og
-- besetning legger bandet til. Seedingen skriver aldri over tekster som finnes.

insert into public.press_texts (key, body) values

('campaign_ticket_no', $t$Shine On You – Pink Floyd tribute

Opplev musikken fra The Dark Side of the Moon, Wish You Were Here og The Wall framført live, med fullt lysshow og video. Siden 2017 har Shine On You spilt for fulle saler i Norge og Sverige, og gjenskaper Pink Floyds lyd og sceneuttrykk med presisjon og respekt.

«[SITAT]» – [NAVN, STED]

[DATO] · [STED]
Billetter: [BILLETTLENKE]$t$),

('campaign_event_no', $t$Shine On You kommer til [STED] [DATO]!

Pink Floyd-tributebandet Shine On You tar deg med gjennom musikken fra The Dark Side of the Moon, Wish You Were Here og The Wall – med fullt lysshow, video og lyden du husker.

Siden 2017 har bandet spilt for fulle saler i Norge og Sverige. Publikum skriver:
«[SITAT]» – [NAVN, STED]

Dørene åpner [TID]. Billetter: [BILLETTLENKE]$t$),

('campaign_post1_no', $t$Billettene er ute! Shine On You spiller Pink Floyd i [STED] [DATO]. Fullt lysshow, video og musikken fra The Dark Side of the Moon, Wish You Were Here og The Wall. Sikre deg plass: [BILLETTLENKE]$t$),

('campaign_post2_no', $t$«[SITAT]» – [NAVN] etter konserten i [FORRIGE STED]. Om [ANTALL] uker står Shine On You på scenen i [STED]. Billetter: [BILLETTLENKE]$t$),

('campaign_post3_no', $t$To uker igjen! Shine On You spiller Pink Floyd i [STED] [DATO], med lys, video og lyden fra albumene du kjenner. Fortsatt billetter igjen: [BILLETTLENKE]$t$),

('campaign_post4_no', $t$Denne uka! [UKEDAG] [DATO] spiller Shine On You Pink Floyd i [STED]. Siste sjanse til å sikre seg billett: [BILLETTLENKE]$t$),

('campaign_ticket_sv', $t$Shine On You – Pink Floyd tribute

Upplev musiken från The Dark Side of the Moon, Wish You Were Here och The Wall framförd live, med full ljusshow och video. Sedan 2017 har Shine On You spelat för fullsatta salonger i Norge och Sverige och återskapar Pink Floyds ljud och scenuttryck med precision och respekt.

”[CITAT]” – [NAMN, ORT]

[DATUM] · [PLATS]
Biljetter: [BILJETTLÄNK]$t$),

('campaign_event_sv', $t$Shine On You kommer till [PLATS] [DATUM]!

Pink Floyd-tributebandet Shine On You tar dig med genom musiken från The Dark Side of the Moon, Wish You Were Here och The Wall – med full ljusshow, video och ljudet du minns.

Sedan 2017 har bandet spelat för fullsatta salonger i Norge och Sverige. Publiken skriver:
”[CITAT]” – [NAMN, ORT]

Insläpp [TID]. Biljetter: [BILJETTLÄNK]$t$),

('campaign_post1_sv', $t$Biljetterna är släppta! Shine On You spelar Pink Floyd på [PLATS] [DATUM]. Full ljusshow, video och musiken från The Dark Side of the Moon, Wish You Were Here och The Wall. Säkra din plats: [BILJETTLÄNK]$t$),

('campaign_post2_sv', $t$”[CITAT]” – [NAMN] efter konserten i [FÖREGÅENDE ORT]. Om [ANTAL] veckor står Shine On You på scenen på [PLATS]. Biljetter: [BILJETTLÄNK]$t$),

('campaign_post3_sv', $t$Två veckor kvar! Shine On You spelar Pink Floyd på [PLATS] [DATUM], med ljus, video och ljudet från albumen du känner. Fortfarande biljetter kvar: [BILJETTLÄNK]$t$),

('campaign_post4_sv', $t$Den här veckan! [VECKODAG] [DATUM] spelar Shine On You Pink Floyd på [PLATS]. Sista chansen att köpa biljett: [BILJETTLÄNK]$t$),

('facts', $t$Founded: 2017
Members from: Oslo and Hamar (Norway), Kungsbacka (Sweden)
Repertoire: The Dark Side of the Moon, Wish You Were Here, The Wall, Atom Heart Mother Suite and more
Production: Full light show and curated video content
Venues: Theatres, concert halls and festivals$t$),

('contacts', $t$Booking and general enquiries: shineonyouband@gmail.com$t$)

on conflict (key) do nothing;
