# Projectstatus — 8 december 2026

## Afgerond en offline — 1 januari 2027

De trainingen zijn gehouden van maandag 14 tot en met donderdag 17 december 2026: 11 groepen maakten de training af. Daarna heeft Martijn gevraagd de site offline te halen en het skelet (deze repository) te bewaren.

- **Verwijderd bij Cloudflare (1 januari 2027):** de Worker `martijns-knalfestijn` met alle Durable Objects, dus alle groepen, uitslagen en poppetjes. `https://martijns-knalfestijn.martijnungerer.workers.dev` geeft sindsdien 404.
- **Uitslagen:** vooraf opgehaald en aan Martijn gegeven, buiten deze repository. Hier staan geen deelnemersgegevens.
- **Muziek:** de R2-bucket `martijns-knalfeest` (40 mp3's) stond er op 1 januari nog: het beschikbare token mocht daar alleen lezen. Verwijderen gebeurt apart.
- **Opnieuw online zetten:** bij Cloudflare een R2-bucket `martijns-knalfeest` maken en de mp3's erin zetten (bestandsnaam "Titel - Artiest.mp3", gekoppeld op titel in `apps/server/muziek.mjs`), dan `npm install` en `npm run deploy`. De eerste publicatie maakt de opslag voor groepen opnieuw aan; er komt niets van de oude gegevens terug. Groepstijden en data staan in de code en horen bij december 2026.
- **Nog bevestigd in de trainingsweek:** delen en bewaren van de uitslag werkt op Martijns telefoon. Het punt "piepjes stoppen de muziek" heeft Martijn losgelaten.

Laatste controle: `npm test` 57/57 (Node 22), 1 januari 2027.

## Onafhankelijke review — 10 december 2026 (Codex)

Beoordeeld: de echte app op main, commit `dd59dcd99d7740255c45cf63fd6ff8a02981181a`, uitsluitend de spelregels/inhoud, kamer, Worker en telefooncode. Geen herbouw en geen wijzigingen aan main.

Twee kleine correcties voorgesteld: cookiecontrole accepteert alleen een eigen opgeslagen token van een bestaande speler (geen geërfde objecteigenschappen zoals `toString`); herladen van een lopende training vraagt opnieuw om de schermvergrendeling tegen te houden. Regressietests controleren beide paden, inclusief identiteit na opslag/herstel en intrekken na `weg`.

Daadwerkelijk gedraaid met Node 22.24.0: `npm test` op main 36/36; met deze correcties 38/38. De suite bevat ook oudere tests, die geen bewijs voor de nieuwe app zijn. Aanvullende lokale reproducties met nagebootste tijd bevestigen onder meer een dubbele `klaar` over een fasegrens, vervangen van een lopende training na verlies van alle verbindingen, en 53:00–55:20 vanaf Start tot het bedankje over alle 32 maandag-routes zonder vroeg afronden, antwoorden of aankopen. Audiofuncties en Worker-alarmen/R2 zijn aanvullend met testobjecten in Node onderzocht, niet op een echte iPhone, AquaSound of Cloudflare-runtime. De overige reviewbevindingen zijn niet door deze twee correcties opgelost.

### Verwerkt na de review (10 december, Claude)

De twee voorstellen van Codex (cookiecontrole, scherm aan na herladen, en opnieuw verbinden als laden tijdelijk mislukt) zijn overgenomen. Daarnaast opgelost, elk met een test in `tests/integration/spel.test.mjs`:

- **Lopende training verdween bij een herstart of verbindingsverlies:** de kamer bewaart elke minuut dat er nog spelers verbonden zijn (`record.gezien`). Verlaten is pas: tien minuten niemand verbonden én niets gebeurd.
- **Dubbel tikken sloeg een fase over:** elke fase en vragenronde heeft een nummer (`beurt`); de telefoon stuurt het mee en een tik voor de vorige vervalt stil. De knop Klaar gaat direct uit.
- **Training langer dan 53 minuten:** van Start tot het einde van de slotronde hooguit 53 minuten (`MAX_TRAINING`). De slotronde is minstens 2 minuten; verdiende tijd en de muntenpot tellen zolang er ruimte is. Wordt er ingekort, dan meldt het scherm dat.
- **Late stem:** na het lezen van een verzoek kijkt de kamer opnieuw op de klok.
- **Na afloop opnieuw beginnen** kan nu ook met de telefoon die net meedeed.
- **Muziek:** een traag geladen nummer start niet meer nadat de muziek is overgenomen; een fragment start niet meer na zijn eindtijd; valt de muziek buiten de app om stil, dan komt de knop terug en gaat het nummer verder waar de groep is. In de browser nagespeeld met een testgeluid, niet op een iPhone.
- **Vergelijking met andere groepen:** alleen echte trainingen tellen (geen proefronde, doorloopversie of testgroep); uitslagen van vóór deze regel doen niet meer mee.
- **Beheer:** `/api/beheer/muziek` is zonder `BEHEER_SLEUTEL` openbaar (in productie is er geen sleutel ingesteld). Het toont alleen welke nummers een bestand hebben; het leest de bucket dan hooguit eens per minuut. Wil Martijn het afsluiten, dan moet er een sleutel in Cloudflare komen.

Niet opgelost, bewust: de schermklok telt de keuze van de warming-up en de eerste keer spullen pakken niet mee (dat is de afspraak "vóór de klok"). Nog steeds niet getest: echte iPhone, bluetooth, AquaSound, een echte herstart bij Cloudflare.

## Werkend

### De echte app: samen spelen op meerdere telefoons (8 december)

De spelregels uit de speelversie draaien nu op de server, voor een hele groep tegelijk.

- **Meedoen:** poppetje en naam kiezen, tijdslot kiezen (of het lopende slot wordt herkend). Telefoons met hetzelfde tijdslot komen in dezelfde groep met dezelfde groepsnaam. Geen code, geen account; de server geeft een anonieme identiteit in een HttpOnly-cookie. Later aansluiten kan tot het einde; een dubbele naam wordt geweigerd.
- **Lobby:** iedereen ziet wie er is. Eén telefoon zet zichzelf op de boombox. Iedereen kan starten, met echte tijden of als snelle proefronde.
- **Verloop op de serverklok:** warming-upstemming, warming-up, en dan per ronde muziekronde, stemmen en set, met twee winkels, de finale, de slotronde, het bedankje en de uitslag. De server bewaakt alle tijden; niemand hoeft iets aan te tikken om door te gaan.
- **Muziekronde en slotronde:** de server stelt de vragen en controleert de antwoorden. Reeks stopt bij de eerste fout, doorspelen voor 1 punt en 1 munt. Iedereen klaar: de ronde stopt eerder.
- **Stemmen:** dubbele stem voor de rondewinnaar, die bij gelijke stand beslist.
- **Winkel:** nummer kiezen (uit zes nummers), overslaan, veto op een nummer, fout antwoord wegstrepen, oranje pet. Eén aankoop per bezoek.
- **Muziek:** de boomboxtelefoon speelt tijdens warming-up, sets en finale hele nummers uit de R2-bucket `martijns-knalfeest`, en in de slotronde een fragment vanaf 40% van het nummer. De muziekronde gaat over het nummer dat aan het eind van het blok speelde.
- **Uitslag:** podium en vergelijking met andere groepen (vanaf drie spelers) die hun training hebben afgemaakt.
- **Herstel:** herladen sluit weer aan bij dezelfde speler. Een afgelopen training, of een gestarte training waar 10 minuten niets gebeurde, maakt plaats voor een nieuwe groep op hetzelfde tijdslot.
- **Beheer:** `/beheer.html` toont per nummer of er een muziekbestand is.

Getest op 8 december:
- `npm test`: 30 tests, waarvan 7 nieuwe voor deze app (hele training in echt en proeftempo, reeks en doorspelen, dubbele stem, winkel en wegstrepen, kaartindeling over 28 dagen, koppeling van bestandsnamen, server via HTTP).
- Playwright, lokale Node-server: drie liggende iPhones spelen samen een hele proefronde; alle drie zien dezelfde uitslag, zonder scriptfouten.
- Playwright, lokale Cloudflare-runtime (`wrangler dev`) met een nagemaakte R2-bucket: dezelfde ronde, met een boomboxtelefoon die muziekbestanden ophaalt.

Bijgewerkt op 8 december (avond): 20 seconden "Pak je spullen" na elke stemming, wisselklok op het oefenscherm, muziekronde over alle nummers van het blok, een telefoon die weg is houdt de ronde niet meer op, de proefronde staat alleen op `/?proef`, het scherm blijft aan tijdens de training en de boomboxtelefoon krijgt een startknop als de telefoon het geluid tegenhoudt. `npm test`: 31 tests. Drie telefoons speelden opnieuw een hele proefronde zonder fouten.

**Gepubliceerd op 8 december** op `https://martijns-knalfestijn.martijnungerer.workers.dev` (Cloudflare bouwt vanaf `main`). Op de echte app gecontroleerd: meedoen, starten, fases lopen vanzelf door, muziek komt uit de bucket (alleen voor deelnemers), alle 40 nummers hebben een bestand.

**Publiceren (9 december):** Cloudflare bouwde na de eerste import niet meer bij wijzigingen, omdat de Cloudflare-app in GitHub geen toegang tot deze repository had. Martijn heeft die toegang op 9 december gegeven; sindsdien hoort elke wijziging op `main` vanzelf een build te starten.

**Herkansen, startgeld en nieuwe winkel (9 december):** niemand wordt meer uitgeschakeld in de muziekronde: vrij bladeren, één herkansing per vraag voor 1 punt, knop "Klaar". Iedereen start met 10 munten. De winkel toont drie betaalbare artikelen (nieuw: toeter, trakteren, dansje, extra herkansing, slottijd, extra stem; veto en wegstrepen zijn vervallen) en heeft een verrassing als de hele groep een oranje pet koopt. Getest: `npm test` 31 tests; drie telefoons tot in de slotronde en twee telefoons tot en met de uitslag, zonder scriptfouten. Daarna zijn verdiensten en prijzen afgesteld: 1 munt per vraag die in één keer goed is, 3 voor de rondewinst, prijzen van 3 tot 15. Dit is een inschatting; na een echte ronde opnieuw bekijken.

**Muziek en Volgende (9 december):** in Martijns proefronde klonk geen muziek omdat geen telefoon als boombox was ingesteld en dat na de start niet meer kon. Nu speelt de telefoon die start als niemand koos, en kan elke telefoon de muziek overnemen met de luidsprekerknop. Daarnaast staat in elke fase een knop "Volgende": als iedereen die verbonden is erop tikt, gaat het spel door. Geluid op een echte telefoon is nog steeds niet door Claude getest.

**Lobby: Terug en bevestiging bij Start (9 december):** in de lobby staat "‹ Terug" (handeling `weg`: de speler verdwijnt uit de groep, zijn cookie vervalt, daarna kan hij opnieuw meedoen) en Start vraagt eerst "Start voor iedereen? Jullie zijn met N." Getest met een integratietest en met twee telefoons in de browser.

**Uitnodiging bewerken (10 december):** op `/uitnodiging` zet "Tekst bewerken" de mail en het onderwerp open om in te typen; de eigen versie blijft in de browser van dat apparaat bewaard (niet op de server) en "Terug naar origineel" gooit haar weg. Kopiëren neemt de bewerkte versie mee. In de browser getest.

**Uitleg in de winkel (10 december):** onder elk artikel staat in één regel wat het doet (bijvoorbeeld "Sla tijdens het trainen één nummer over."). De teksten staan bij de artikelen in `packages/game/inhoud.mjs` (`wat`). Gecontroleerd: `npm test` 44/44 en het winkelscherm in de browser (lokale server, vier telefoons, liggend). Niet getest op een echte telefoon.

**Feedback van Martijns doorloop (10 december, middag):**

- *Muziekronde per nummer.* De vragen gaan over één nummer tegelijk; het volgende (het nummer dat daarvoor klonk) komt pas als iedereen die verbonden is klaar is en er nog minstens 5 seconden over zijn. De 90 seconden gelden voor de hele ronde; de winst gaat over alle nummers samen. Het nummer van de vragen klinkt zolang de vragen open staan en tijdens het stemmen erna; een nieuw nummer start pas bij "Pak je spullen". De fragmenten van 15 seconden en de fragmentknop zijn weg.
- *Nooit stil.* Het eerste nummer begint bij Start (tijdens de warming-upkeuze) en loopt door in de warming-up. Loopt een nummer af tijdens winkel, vragen, stemmen, slotronde of bedankje, dan klinkt het opnieuw vanaf het midden. Het laatste nummer klinkt door bij het bedankje en de uitslag.
- *Vastlopen.* Oorzaak van Martijns vastloper: een publicatie om 12:45 herstartte zijn groep midden in een muziekronde; de telefoon merkte niet dat de verbinding dood was. Nu stuurt de server elke 15 seconden een echt bericht en verbindt de telefoon zelf opnieuw na 40 seconden stilte, of als de klok 5 seconden om is zonder nieuws. Afspraak: niet publiceren terwijl een groep traint.
- *Piepjes.* Start (lange hoge toon), rust en einde (lange lage toon), aftellen 3-2-1 naar elke wissel, halverwege (twee korte tikken) en een deuntje 15 seconden voor de winkel. Op de muziektelefoon; de muziek gaat dan even zachter (niet op iPhone).
- *Kettlebell-warming-up:* sinds 11 december geleid in vaste stukken (zie "Feedback van de proef"). "Dynamic row" heeft nog geen uitleg achter de term.
- *Poppetje bij Push press* stond in de opdrukhouding (het woord "push"); nu drukt het boven het hoofd.

Gecontroleerd: `npm test` 47/47 (nieuwe tests: vragen per nummer, muziek in elke fase van een hele training, winkel). In de browser op een lokale server met een testtoon van een minuut per nummer: twee telefoons door de muziekronde (nummer loopt door, deel 2 pas na "Klaar" van beiden, opnieuw na afloop); een verbinding die open blijft maar niets meer doorlaat herstelt zich na 11 seconden (de oude versie bleef in dezelfde test hangen); de seinen gelogd over een warming-up en een set op echte tijden. Niet getest: het geluid zelf op een echte telefoon en over de AquaSound (hoe hard de piepjes zijn ten opzichte van de muziek), en een iPhone.

**Feedback van de proef (11 december, ochtend):** Martijn vond de oefeningen onduidelijk en wat chaotisch, de piepjes te zacht, en wilde dat de telefoon zegt wat er moet gebeuren en de rondes aftelt.

- **Gewone taal:** elk oefenblok heeft een zin die zegt wat de groep doet (`hoe` in `packages/game/inhoud.mjs`); die staat op het oefenscherm in plaats van de regel met EMOM/AMRAP. De zinnen zijn door Claude geschreven op basis van de bestaande opbouw en **nog niet door Martijn nagelezen**.
- **Stem:** de muziektelefoon leest bij "Pak je spullen" voor wat er komt en zegt bij elk werkstuk de ronde en de oefening, bij rust "Rust" of "Wissel" en aan het einde "Klaar". Het is de stem van de telefoon zelf (`speechSynthesis`), dus hij klinkt per telefoon anders.
- **Rondes aftellen:** de wisselklok toont "Ronde 4 van 10 · nog 6 rondes"; de stem zegt het ook.
- **Piepjes** twee keer zo hard.
- Gecontroleerd: `npm test` 48/48 (nieuwe test voor de zinnen); in de browser op een lokale server één warming-up en één set in echt tempo, waarbij is vastgelegd wat de stem op welk moment zou zeggen; de rondeteller voor tabata, EMOM en beide finales met klok op een reeks momenten. **Niet gehoord:** de stem zelf, op geen enkele telefoon. Ook niet getest: of de stem op een iPhone praat zonder tik, of hij de muziek stoort, en of hij over de AquaSound verstaanbaar is.
- **Uitlegvlak (11 december, nog niet gepubliceerd bij het schrijven):** tikken op een oefening, de wisselklok, de poppetjes of de nieuwe knop "ⓘ Uitleg" opent een groot vlak met de oefening (tijdens rust de volgende), knoppen voor de andere oefeningen van het blok en "Zo gaat dit blok". Squat en push-up hebben nu ook uitleg; sit-up, press, clean en dynamic row nog niet. In de browser bekeken op twee telefoonformaten via de doorloopversie. Daarnaast zegt de stem na de laatste ronde meteen "Klaar" in plaats van nog een keer "Wissel".
- **Finale Onder spanning (11 december, op verzoek van Martijn):** 6 rondes van 4 × 50 seconden in plaats van 3 rondes van 4 × 100 seconden, dus vaker wisselen; 5 herhalingen per oefening in plaats van 10 (5 tellen omlaag, 5 omhoog). Samen nog steeds 20 minuten.
- **Kettlebell-warming-up geleid (11 december, op verzoek van Martijn, nog niet gepubliceerd bij het schrijven):** twee rondes van vier oefeningen (swing, push press, squat, dynamic row), elk 30 seconden, samen precies 4 minuten. De wisselklok toont de oefening, de ronde en wat hierna komt; de stem zegt bij elke wissel de oefening. De volgorde is die uit de oude omschrijving; Martijn heeft hem nog niet bevestigd. De andere twee warming-ups (WAC, joggen/huppelen/de beer) zijn ongewijzigd en hebben geen wisselklok.
- **Poppetjes doen allemaal hetzelfde (11 december, feedback uit de proef: iemand raakte in de war doordat haar poppetje iets anders deed dan de rest):** op het oefenscherm doen alle poppetjes precies tegelijk de oefening van het stuk dat nu loopt; bij rust en wissel staan ze stil. Heeft een blok geen vaste wissels (AMRAP, ladder, EMOM met twee oefeningen per minuut), dan doen ze samen om de beurt de oefeningen van het blok, elk 6 seconden. Bij "Pak je spullen" tonen ze de eerste oefening. Gecontroleerd in de browser met vier spelers (warming-up in echt tempo, andere blokken nagebootst op gekozen momenten).
- **Winkel sluit zodra iedereen gekozen heeft (11 december, feedback uit de proef):** heeft iedereen die verbonden is iets gekocht (en bij "nummer kiezen" zijn nummer gekozen) of op Volgende getikt, dan beginnen meteen de vragen. Niet in de doorloopversie. Test toegevoegd.
- **Vragen over alle nummers van het blok (11 december, feedback uit de proef: in een groep kwamen alleen vragen over het nummer dat nog klonk):** de vragen over het vorige nummer kwamen pas als iedereen op "Klaar" had getikt, en dat gebeurt in een groep vrijwel nooit binnen 90 seconden. Nu krijgt elk nummer een gelijk deel van de tijd (twee nummers: 45 seconden elk; hooguit de laatste drie nummers, dan 30 seconden elk); is iedereen eerder klaar, dan krijgen de volgende nummers de rest. De klok op het vragenscherm telt af per nummer. Test toegevoegd; in de browser met twee telefoons nagespeeld in de snelle proefronde (niemand tikte op Klaar: na de helft van de tijd kwam "nummer 2 van 2" en klonk het vorige nummer). De slotronde is niet veranderd: daar komt een nieuw nummer nog steeds pas als iedereen klaar is.
- **Niet meer inzoomen (11 december, feedback uit de proef: na vergroten van het scherm waren de antwoorden niet meer aan te tikken):** het spel staat knijpen en dubbel tikken om te zoomen niet meer toe (`viewport`, `touch-action`, `gesturestart`); vegen over de kaart blijft werken. **Niet gecontroleerd:** de testbrowser kan niet knijpen, dus dit moet op een echte iPhone en Android worden geprobeerd. Een vergroting die in de telefoon zelf is ingesteld (weergavegrootte, grote letters) houdt de app niet tegen.
- **Klaar-knop tijdens het oefenen (11 december, feedback uit de proef):** op het oefenscherm staat "Klaar › 0/4". Tikt iedereen die verbonden is erop, en is dat meer dan de helft van de hele groep, dan gaat de groep door naar de volgende stop. Dit draait de afspraak van 9 december terug ("een oefenblok maak je af"). De meerderheidseis is een keuze van Claude: zonder die eis zou één tik het blok beëindigen zodra de andere telefoons in slaap vallen. Tests toegevoegd; met twee telefoons nagespeeld op een lokale server.
- **Geen dubbel werk in de finale (11 december, feedback uit de proef: na de set met schaatssprongen en plank shoulder taps koos de groep De springfabriek en kreeg dezelfde oefeningen weer, dat was te zwaar):** met de vaste kaart was dit niet te voorkomen (de springset van ronde 2 komt altijd uit bij het paar met De springfabriek). Nu ruilt een finale waarvan twee of meer oefeningen al in de sets van die training zaten van plaats met een andere finale, zodra de derde set is gekozen; de kaart op de telefoons verandert mee. Zonder de regel had 234 van de 896 aangeboden finales (alle routes, 28 dagen) dubbel werk; een test loopt al die routes af en vindt er nu geen. In de browser is het ruilen van de kaart **niet** bekeken.
- **Dansje bij de uitslag (11 december, feedback: "werkt niet"):** het dansje werkte technisch, maar was een wipje van een paar pixels en buiten het podium alleen een emoji. Nu zwiert en springt het poppetje duidelijk, met muzieknoten erboven, en krijgt ook nummer 4 en lager een dansend poppetje in de lijst. In de browser bekeken met vijf spelers (uitslag nagebootst) op twee telefoonmaten.
- **Training van ruim 40 minuten (11 december, besloten door Martijn):** de finale duurt 10 minuten in plaats van 20 (Onder spanning 3 rondes, De springfabriek 2 rondes, de andere twee 10 minuten zelf tellen). Van Start tot het einde van de slotronde hooguit 43 minuten; de slotronde is daardoor 2 tot ruim 4 minuten. `/thuis` noemt de nieuwe tijden. De uitnodiging voor de week noemt geen duur en is niet veranderd.
- **Slotronde: hooguit 45 seconden per nummer (11 december, besloten door Martijn):** daarna volgt een nieuw nummer, ook als niet iedereen op Klaar tikte; met minder dan 20 seconden over loopt het nummer door. Test toegevoegd; in de snelle proefronde nagespeeld zonder op Klaar te tikken (vijf nummers, klok per nummer).
- **Uitleg van de methode (11 december, gevraagd door Martijn):** op het oefenscherm staat een gele knop met de methode; tikken legt in twee zinnen uit wat je moet doen, met "Zo gaat dit blok" eronder. Oefeningen in de titel zijn knoppen met een ⓘ, oefeningen in de tekst zijn geel onderstreept. Nieuwe uitleg voor Press, Clean en Sit-up (die ontbraken bij de finales); "Dynamic row" heeft nog geen uitleg. Lange tekst krimpt tot het scherm past: het blok "Kettlebell lopen" viel op een iPhone 13 al 9 punten buiten beeld. Gecontroleerd in de browser voor alle 19 blokken op iPhone 13 en Galaxy S8 liggend: scherm past, knop opent de juiste uitleg, Sluiten in beeld; alleen bij De springfabriek op de iPhone schuift het uitlegvlak een paar punten. Niet op een echte telefoon getest.
- **Uitnodiging als koppeling (11 december):** plakken in Outlook ging bij Martijn niet goed. `/uitnodiging` is nu de leesversie voor deelnemers, zonder werkbalk en passend op een telefoon; de werkbalk staat op `/uitnodiging?maak` (en `?proef`). Onder de QR-code staat een koppeling naar het spel voor wie de uitnodiging op zijn telefoon leest. In de browser gecontroleerd op telefoon- en computerformaat. Eigen tekstwijzigingen die Martijn op zijn apparaat bewaarde, staan niet in de leesversie.
- **Sets in vier vormen (13 december, goedgekeurd door Martijn in het voorstel):** de twaalf sets lopen nu allemaal in vaste tijdsblokken; niemand telt meer zelf. Licht: 2 rondes van 4 oefeningen × 30 s. Middelzwaar: 2 rondes van 3 × 45 s. Zwaar: om en om, 3 rondes van 2 × 40 s met 10 s rust. Heel zwaar: Tabata, 10 × 20 s. Martijns kanttekening is verwerkt: herhaling maakt zwaar, dus de zwaarste sets hebben de minste oefeningen. De sets met vier of drie oefeningen kregen er oefeningen bij (onder andere plank, nieuw, met uitleg); de set Wisselsprongen · De beer werd op zijn verzoek Wisselsprongen · Jumping jacks, een Tabata met ook mountain climbers. Bij het stemmen staan de extra oefeningen onder de naam. Doordat sets nu meer oefeningen hebben, ruilt de kaart na de derde keuze vaker een finale om (bij 254 van de 448 routes; was 200). Eigen keuzes, nog niet door Martijn bevestigd: de setnamen blijven de eerste twee oefeningen; bij kettlebellsets staat "Met één arm: ronde 1 links, ronde 2 rechts" of "Wissel elke ronde van arm/hand"; geen richtgetal voor herhalingen. Gecontroleerd: `npm test` 55/55 (nieuwe test: elke set duurt precies 5 minuten en heeft de vorm van zijn zwaarte); in de browser op een lokale server alle negentien oefenschermen op twee telefoonformaten (alles past; het uitlegvlak van de sets met vier oefeningen schuift een paar regels) en een doorloop met drie stemrondes en drie sets, zonder paginafouten. Niet gecontroleerd: stem en piepjes op een echte telefoon.
- **Finales en warming-up (13 december, goedgekeurd door Martijn in het voorstel):** de Kettlebellknaller is nu 2 rondes van 4 × 45 s werk en 15 s wisselen met 1 minuut rust na elke ronde (ronde 1 links, ronde 2 rechts); De vloer is van jou is "trap op, trap af": 4 rondes van 20, 30, 40 en 30 seconden per oefening. In geen enkele set of finale telt de groep nog zelf. De WAC is als warming-up vervallen ("deze mag weg"); er zijn er nu twee. Gecontroleerd: `npm test` 56/56 (nieuwe test: alle finales duren precies 10 minuten); in de browser alle oefenschermen op twee telefoonformaten.
- **Afspraken uit het voorstel verwerkt (13 december, tweede ronde):** Martijn paste in het voorstel zelf drie sets van ronde 3 aan en beantwoordde de open vragen. Gebouwd: Kettlebell lopen is middelzwaar met een eigen vorm (1 minuut lopen, 30 s push press, 1 minuut racked lopen, 30 s lunge met kettlebell, en weer van voren af aan; 6 s wisselen; halverwege het lopen zegt de telefoon "Wissel van arm"); Squat jump · Burpee is een Tabata met ook mountain climbers; de set met kettlebell-deadlift is nu Double swing · Double clean + row met twee kettlebells. De springfabriek: wisselsprongen, schaatssprongen, plank shoulder taps, jumping jacks. Geen twee Tabata's achter elkaar ("Nee"): Step-up · Mountain climber in ronde 2 is daarom zwaar en om en om geworden; Tabata's staan alleen nog in ronde 3. Richtgetal bij de krachtsets met stang of kettlebell ("goed idee"): ongeveer 10 keer per oefening bij 30 s, ongeveer 12 bij 45 s. Per arm ("akkoord"): ronde 1 links, ronde 2 rechts, nu ook in de kettlebell-warming-up. Dynamic row heeft een uitleg. De setnamen blijven de eerste twee oefeningen (Martijn: anders weet niemand wat hij gaat doen). Eigen interpretaties, door Martijn nog te bevestigen bij zijn proefrun: de tijden en volgorde van Kettlebell lopen (hij schreef "1 min, 30 s … AMRAP"), de namen "racked lopen" en "lunge met kettlebell", de keuze om Step-up · Mountain climber om en om te maken, het richtgetal 12 bij 45 s, en de tekst van de uitleg bij dynamic row, double swing en double clean + row. Gecontroleerd: `npm test` 56/56; in de browser op een lokale server alle achttien oefenschermen op twee telefoonformaten (alles past, juiste methodeknop, alle oefeningen als knop in de uitleg), zonder paginafouten. Niet gecontroleerd: stem, "Wissel van arm" en piepjes op een echte telefoon. De opruimronde (rest van de feedbackbalk, Doorloopversie, Proefgroep) is verschoven naar maandag 14 december 07:00, vier uur voor de eerste training: Martijn test op zondagavond nog met de Proefgroep.
- **Leesbaar stemmen en meer schermhoogte (13 december, na feedback van een proefrun):** de keuzekaarten waren niet te lezen: namen en oefeningen werden afgekapt, en op een Android-telefoon bleef door de adresbalk en de feedbackbalk weinig hoogte over. Nu staan alle oefeningen voluit en groot op de kaart (bij vier keuzes over twee regels, met materiaal en vorm rechts; de finalestippen staan er dan niet bij), en krimpen de letters als het niet past. De feedbackbalk is weg voor deelnemers en de proefgroep en staat alleen nog in de doorloopversie (met Terug en Verder); van `/thuis`, de poster en beheer is hij verwijderd. Op Android vraagt het spel bij elke tik om schermvullend, zodat de adresbalk verdwijnt. Gecontroleerd: `npm test` 56/56; in de browser de vier stemschermen op drie schermformaten (342, 360 en 272 px hoog): alles past, letters 16 tot 22 px, geen paginafouten; balk verborgen in lobby en gewone training. Niet gecontroleerd: schermvullend op een echte Android-telefoon (in de testbrowser is alleen vastgesteld dat de aanvraag wordt gedaan); op een iPhone bestaat dit niet en blijft de balk van Safari staan.
- **Stemtijd en duidelijke slotronde (13 december, avond, na Martijns proefrun):** stemmen duurt 25 seconden in plaats van 15 (vier stemmingen, dus 40 seconden meer vóór de slotronde: 39:30 plus slotronde; de grens van 43 minuten blijft, dus bij zware keuzes is er 40 seconden minder ruimte voor verdiende slottijd). Martijn hoorde in de slotronde een nummer zonder vragen: tikte iedereen op Klaar met nog 5 tot 20 seconden over, dan begon er toch een nieuw nummer. Nu begint een nummer alleen met minstens 20 seconden over; anders is de slotronde klaar. Het vlak links in de slotronde is groter, licht op, toont "nog m:ss" en opent bij tikken een korte uitleg; dat blijft zo als de speler klaar is met een nummer. Gecontroleerd: `npm test` (57, met een nieuwe test voor het nummer zonder vragen die zonder de reparatie faalt) en in de browser op drie telefoonformaten (342, 360 en 272 px hoog): vlak en uitleg passen, de uitleg blijft staan bij nieuws van de server, sluiten brengt de vragen terug, na de slotronde is alles weg. Niet getest op echte telefoons.
- **Uitslag over groepen en personen, delen en bewaren (13 december, laat):** op verzoek van Martijn. Het uitslagscherm heeft rechts twee lijsten (Groepen: gemiddelde score; Personen: alle spelers van alle groepen) en de knoppen Deel en Bewaar, die een afbeelding van de uitslag maken. De server bewaart daarvoor per groep ook de punten per speler. De grens voor een nieuw nummer in de slotronde als iedereen klaar is, staat op verzoek van Martijn weer op 5 seconden (de 20 seconden van eerder die avond zijn teruggedraaid). Gecontroleerd: `npm test` (58) en in de browser op drie telefoonformaten met nagemaakte uitslagen van zeven groepen: beide lijsten passen, de eigen regel staat erbij met de juiste plaats, groepen met minder dan drie spelers tellen niet mee, de afbeelding wordt gemaakt, Bewaar levert `knalfestijn-uitslag.png`, Deel geeft dat bestand aan het deelvenster (nagemaakt). Niet getest: het echte deelvenster op een iPhone of Android-telefoon, en waar de afbeelding daar terechtkomt.
- **Open, samen met Martijn te bekijken:** de sets zijn te eentonig (vijf minuten lang twee dezelfde oefeningen); ze moeten uitgebreider. Nog niets aan veranderd.
- **Open:** Martijn meldde dat de piepjes de muziek stoppen. Oorzaak onbekend (welke telefoon, komt de muziek vanzelf terug?); niet opgelost.
- **Meer tijd om spullen te pakken (14 december, na de eerste echte groep):** de groep van maandag 11 uur (3 spelers) vond de training erg leuk, maar had te weinig tijd om de oefeningen te lezen en het materiaal klaar te zetten. Besloten door Martijn: "Pak je spullen" duurt 60 seconden in plaats van 20 (vijf keer per training, dus 3:20 erbij: 43:40 van Start tot de slotronde als elk tijdvak vol wordt benut), de grens gaat van 43 naar 47 minuten (er blijft dan 1:20 ruimte voor verdiende slottijd bovenop de 2 minuten), en tikt iedereen op "Volgende", dan begint het blok na 5 seconden met de aftelpiepjes. De knop is op dat scherm geel. De rust binnen de sets en finales is op verzoek van Martijn niet veranderd. Een training loopt nu van vijf over tot uiterlijk acht voor het hele uur.
- **Buitengesloten door de eigen naam (14 december, gemeld door Martijn):** een collega had vooraf op "Doe mee" getikt voor maandag 13 uur; toen hij terugkwam was zijn cookie weg (het geldt 4 uur) en kreeg hij "Die naam is al gekozen in deze groep". Hij heeft niet getraind. Opgelost: staat de naam al in de groep en is die telefoon niet verbonden, dan neemt wie dezelfde naam invult die plek weer in; is die telefoon wel verbonden, dan volgt de melding, nu met "Kies een andere naam". Test toegevoegd (faalde zonder de wijziging) en in de browser nagespeeld. In de andere groepen van deze week stond op dat moment niemand vooraf in de lobby.

**Uitnodiging volgens het ontwerp, met een versie voor de proefgroep (10 december):** `/uitnodiging` is opnieuw opgebouwd uit Martijns ontwerp (zijn teksten, QR-code in de kop, een schermbeeld met onderschrift bij stap 1 tot en met 4, een apart gekleurd blok over de muziek met het advies Android boven iPhone). Het schermbeeld van de muziekvraag is opnieuw gemaakt (zonder fragmentknop); `mail-trainen.jpg` en `mail-winkel.jpg` zijn nieuw. Tijdelijk: `/uitnodiging?proef` toont dezelfde mail voor de proefgroep van vrijdag 11 december (eigen onderwerp en kopregel, "morgen" in plaats van de trainingsweek, een alinea over de feedbackbalk en de aanwijzing om bij de groepstijd "Proefgroep" te kiezen). De stukken met `data-v` in `uitnodiging.html` horen bij één van beide versies. Weghalen samen met de Proefgroep: de stukken `data-v="proef"`, de link `#versie` en de regels met `PROEF` in het script. Een eerder op het apparaat bewaarde eigen tekst wordt niet meer getoond (nieuwe opslagsleutel). Gecontroleerd in de browser (lokale server): beide versies, alle afbeeldingen laden, de kopieerknop levert de juiste versie zonder de andere. Niet getest: plakken in Outlook.

**Uitnodiging ingekort (10 december, avond):** Martijn vond de mail te lang. Het deel "Zo werkt het spel" (vijf stappen met vier schermbeelden) is eruit, in het ontwerp en op `/uitnodiging` (beide versies); de uitleg loopt nu via de knop naar `/thuis`. De schermbeelden `mail-kiezen.jpg`, `mail-trainen.jpg`, `mail-vragen.jpg` en `mail-winkel.jpg` blijven op de server staan voor het geval een eerdere versie al is verstuurd. De proefversie noemt nu 10:00 uur.

**Uitnodiging verder ingekort (10 december, avond):** Martijns opmerkingen bij het ontwerp zijn overgenomen op `/uitnodiging` (beide versies): ondertitel "Een gymquiz", de alinea "Het Knalfestijn is een training/quiz…" is eruit, "Meenemen: je telefoon!", "Meedoen: scan de QR-code!" (proefversie: daarna Proefgroep kiezen), "Starten: tik op Start!", Android en iPhone vet, en de QR-code ligt gelijk met "Meenemen". "Houd je telefoon liggend" staat daardoor niet meer in de mail. Gecontroleerd: beide versies in de browser op een lokale server, alle afbeeldingen laden. Niet getest in Outlook.

**Proefgroep (10 december, tijdelijk):** op het beginscherm staat bij de groepstijden onder "Uitproberen" de keuze "Proefgroep". Wie die kiest, komt in één vaste groep "De Proefgroep" (sleutel `test-proefgroep`), los van dag en tijd, met de echte tijden. De uitslag telt niet mee in de vergelijking met andere groepen en de keuze wordt niet onthouden: na herladen staat weer het eigen tijdslot voor. Gecontroleerd: `npm test` 45/45 (nieuwe test voor de proefgroep) en in de browser met twee telefoons op een lokale server. Weghalen: het blok "Uitproberen" in `renderSlots` en de twee `proef`-uitzonderingen in `apps/spel/basis.js`, en de uitzondering in `groepsnaam` in `packages/game/inhoud.mjs`. Martijn zei "voor nu"; wanneer het eruit gaat is nog niet afgesproken.

**Uitnodiging en AquaSound (9 december):** `/uitnodiging` toont de opgemaakte mail (concept, inhoud nog met Martijn af te stemmen; de AquaSound staat erin met aanzetten en koppelen; waar hij hangt weet iedereen in de Gym, dat staat er op verzoek van Martijn niet in) met een knop die hem met opmaak kopieert voor Outlook. Niet getest in Outlook zelf. De app en de uitleg noemen de AquaSound in plaats van een boombox, met de aanzet-uitleg in de lobby.

**Laat aanhaken (9 december):** een training gold als verlaten na 10 minuten zonder tik, waardoor een laatkomer tijdens een set of finale de lopende training kon wissen. Nu alleen nog als ook geen telefoon meer verbonden is. Getest met een nagemaakte klok.

**Doorloopversie en feedbackbalk (9 december, tijdelijk):** via `/?proef` kan Martijn in de lobby "Doorloopversie" kiezen. De klok stuurt dan niets; met Terug en Verder onderaan stapt hij door alle schermen, ook terug vanaf de uitslag. In dezelfde balk zit de feedbackmodule: een onderdeel markeren of feedback op het hele scherm, bewaard op het apparaat, te kopiëren of te downloaden. Een doorloopversie telt niet mee in de vergelijking met andere groepen. Getest: spelregels (`npm test`, 34 tests) en één telefoon in de browser door de hele training heen en terug.

De feedbackbalk staat sinds 9 december (middag) op elke pagina en elk scherm, ook zonder `?proef`: iedereen die de app opent ziet hem.

**Testhulpen weggehaald (13 december, laat, na Martijns akkoord op de eindversie):** `apps/spel/proef.js` (feedbackbalk), de Doorloopversie (tempo `loop` met Terug en Verder, `bewaar`, `herstel`, de handelingen `door` en `terug`) en de keuze "Proefgroep" bij de groepstijden zijn eruit, met de twee bijbehorende tests. De snelle proefronde via `/?proef` en `/uitnodiging?maak` blijven. De alinea's hierboven over de Proefgroep en de Doorloopversie beschrijven dus iets wat er niet meer is. Gecontroleerd: `npm test` (56) en in de browser: bij de groepstijden staat geen Proefgroep, de lobby toont via `/?proef` alleen "Echte tijden" en "Snelle proefronde" en zonder `?proef` geen van beide, er is geen balk, en een hele snelle proefronde loopt van Start tot de uitslag zonder paginafouten. Op verzoek van Martijn is daarna ook de versie van de uitnodiging voor de proefgroep van 11 december (`/uitnodiging?proef`) weggehaald; `/uitnodiging` en `/uitnodiging?maak` zijn inhoudelijk niet veranderd.

**Oefenblokken afmaken en dame-poppetje (9 december):** in een echte training staat er geen "Volgende" meer tijdens warming-up, set en finale. De poppetjesmaker (telefoon en `/thuis`) heeft een keuze Heer of Dame.

**Fragmenten tijdens de vragen (9 december):** het was stil tijdens de vragen. Nu klinkt bij het begin van een vragenronde van elk nummer een fragment van 15 seconden, en kan elke speler een nummer opnieuw aanvragen; één tegelijk, de rest in de rij. In de winkel loopt het nummer door. Getest: spelregels (`npm test`, 33 tests) en twee telefoons in de browser; het geluid zelf niet op een echte telefoon.

**Winkel na elke set (9 december):** drie winkelmomenten van 30 seconden in plaats van twee; de training duurt daardoor 48:50 plus de slotronde. De laatste 15 seconden van een set waarschuwt het oefenscherm dat de winkel opengaat (met een piep op de boombox).

**QR-codes (9 december):** `/poster` is een A4 om af te drukken, met een grote QR-code naar de app en een kleine naar de uitleg. De thuispagina toont de QR-code naar de app. De codes zijn vaste afbeeldingen (`apps/spel/qr-*.svg`) voor het adres op workers.dev; verandert het adres, dan moeten ze opnieuw worden gemaakt.

**Thuispagina (8 december):** `/thuis` op de computer geeft uitleg in acht stappen en een poppetjesmaker. Het poppetje wordt bij de naam bewaard en staat op de telefoon klaar zodra dezelfde naam wordt ingevuld. Getest met Playwright (computer en telefoon) en in de lokale Cloudflare-runtime.

Nog niet gedaan of getest:
- **Geluid op een echte telefoon en boombox is niet getest.** Vooral iPhone kan het automatisch starten van een volgend nummer tegenhouden.
- De echte bucket is niet ingelezen: alleen de bestandsnamen uit Martijns schermafdrukken zijn tegen de koppeling gehouden.
- Uitgebreider winkelaanbod, vergelijking met andere groepen op hetzelfde spelmoment.
- De speelversie in `ontwerp/` loopt nu achter op de echte app (geen pakfase, wisselklok of muziekronde over meerdere nummers).

### Speelversie (30 november, ontwerp op één telefoon)

**Bijgewerkt 2 december:** nieuwe indeling met Martijn vastgesteld en gebouwd. Kaart met vier rijen (ronde 1 vier keuzes, daarna steeds twee), twaalf sets en vier finales uit Martijns oefeningenbestand, vaste zwaarte per set (licht tot heel zwaar, geen aparte intensiteitsstemming meer), warming-up 4 en finale 20 minuten, twee winkelmomenten van 30 seconden, dagelijks andere indeling, merkje "al gedaan" en uitleg bij aantikbare termen op het oefenscherm. "Oefening wisselen" is uit de winkel gehaald. Getest met Playwright: volledige ronde zonder fouten op 50:00, veto en pauze werken. De beschrijving hieronder is deels ouder.

**Slotronde (2 december):** de cooling-down en de bonusronde zijn vervangen door een slotronde na de finale: 2 minuten plus 20 seconden per stap zwaarder. Het keuzevlak toont wat een set oplevert en de aftelkaart toont de opgebouwde slotronde. Warming-ups zijn licht. Getest: volledige rondes zonder fouten, meerdere nummers achter elkaar in de slotronde.

**Einde (2 december):** geen uitlopen meer. Overgebleven munten kopen automatisch slottijd (20 munten = 20 s, samen max. 1 minuut). Na de slotronde een bedankscherm en dan de uitslag met podium, ballonnen, bubbels en confetti, en een vergelijking met andere groepen (punten per speler en zwaarte; de andere groepen zijn nagespeeld).

**Na de reviews van ChatGPT en Gemini (2 december):** doorspelen na de eerste fout (1 punt en 1 munt per goed antwoord), rinkeltje en vallende munten, "fout antwoord wegstrepen" in de winkel, veto alleen nog op een nummer, dubbele stem beslist bij gelijke stand, bonuspoppetje van de kaart, munten voor slottijd als groepspot, snatch vervangen door push press, Onder spanning heel zwaar, rust na elke ronde in De springfabriek, en een kaartindeling die eenzijdige routes vermijdt. Getest: volledige rondes zonder fouten. Nog open: wisselklok en tijd om materiaal te pakken op het oefenscherm (wacht op Martijn), en een uitgebreider winkelaanbod.

`ontwerp/speelversie.html` bevat het met Martijn uitgewerkte spelverloop, met nagespeelde medespelers en zonder server: poppetje maken, automatische groep per tijdslot, warming-upstemming, muziekronde met de echte vragenbank, groepsstemming met dubbele stem, intensiteitsniveaus en -klassement, winkel met veto en overslaan, pauzeknop, liggend scherm in de huisstijl en een klok die op precies 50 minuten uitkomt. Getest met Playwright op een liggende iPhone: volledige ronde zonder fouten, 8/8-reeks geeft 15 punten, veto schrapt een optie. Bonusronde: tijd die muziekrondes overhouden, wordt vóór de finale een extra muziekronde; de klok eindigt op 50:00. Bovenbalk toont het gemiddelde per speler van de groep en van de beste andere groep (nagespeeld); de onderbalk met afgelegde onderdelen is vervangen door intensiteitsmarkers onderin de aftelkaart; de aftelkaart van de muziekronde toont per speler punten, stand en items. Kleuren: palet uit de wereldkaart (petrol als tegenkleur van oranje, aarde voor de winkel, goud) in plaats van zwart, contrast WCAG AA; op het oefenscherm doen de poppetjes de oefening ongeveer voor (staan stil bij pauze). Nog niet in de speelversie: echte audio, kennisvragen (nieuw kader volgt).


### Gedeelde ronde (mijlpaal 1, verouderd: vervangen door de echte app hierboven)

- `npm start` draait een server. Op `/` maak je een sessie (eventueel met demotijden 20/10/15 s). De maker krijgt de startknop en een deellink `/s/CODE` met een onvoorspelbare code van acht tekens.
- Meedoen met schermnaam en shirtkleur. De server geeft een anonieme identiteit in een HttpOnly-cookie. Een dubbele naam wordt geweigerd. Meedoen na de start kan niet.
- Starten kan alleen met het beheertoken van de maker.
- De server legt de deadlines als vaste tijdstippen vast: puzzel 60 s, keuzetijdvak 30 s, oefenblok 2 min. Interacties verlengen niets.
- Eén puzzel (twee getallen die samen 10 maken) met maximaal 3 pogingen. De antwoordsleutel blijft op de server.
- De eerste juiste inzending wint, op volgorde van ontvangst door de server. Goed geeft 1 punt en 10 munten. De winnaar krijgt daarnaast een rondewinst en 5 munten.
- De winnaar ziet meteen twee blokken en heeft 30 seconden om te kiezen. Anderen zien "Nina kiest" en kunnen hun puzzelminuut afmaken.
- Kiest de winnaar niet, of wint niemand? Dan kiest het systeem de eerste optie. De winnaar blijft voorop lopen.
- Alle telefoons krijgen via een eventstream (SSE) dezelfde fase, winnaar en route. De klok telt af vanaf de servertijd. Het oefenscherm vult het scherm en sluit vanzelf. Daarna verschijnt de eindstand.
- Na herladen sluit een telefoon weer aan op dezelfde deelnemer, fase en score. Bij verbindingsverlies verschijnt "Verbinding herstellen…".
- De prototypebron en de export `index.html` zijn ongewijzigd.

### Herstel en Cloudflare (mijlpaal 2)

- Hosting: Cloudflare Workers + Durable Objects (keuze van Martijn). Elke sessie is één Durable Object. Dat verwerkt de opdrachten na elkaar, slaat de toestand na elke wijziging op en zet een wekker op de eerstvolgende deadline. Een ronde loopt zo ook door als geen enkele telefoon iets stuurt.
- Na een serverherstart blijven deelnemers (cookies), score, actie-ids en deadlines bewaard. Verstreken fases worden ingehaald zonder het einde op te schuiven.
- Bij netwerkverlies stuurt de telefoon hetzelfde verzoek tot drie keer opnieuw, met dezelfde actie-id. De server verwerkt het één keer.
- De spelregels en de sessiekamer (`apps/server/room.mjs`) zijn dezelfde voor de lokale Node-server en voor Cloudflare.

### Prototype

- Zelfstandig, offline te openen mobiel prototype in `index.html`, met kaart, finales, winkel, sidequest en poppetjes. Het blijft de referentie voor beleving en vormgeving.

## Getest

- `npm test`: 20 tests. Naast 7 prototypecontroles en 2 wekkertests zijn er 11 integratietests tegen de echte server, met drie deelnemers en een nagemaakte klok. Ze dekken:
  - een volledige ronde: één goed, één fout, één herlaadt
  - dubbele inzending met dezelfde actie-id, en opnieuw oplossen
  - twee gelijktijdige goede antwoorden: precies één winnaar
  - het maximum aantal pogingen
  - een timeout zonder winnaar
  - een winnaar die niet kiest, zonder dat deadlines verschuiven
  - een onbevoegde blokkeuze (geen winnaar, andere speler, zonder cookie, onbekend blok)
  - starten zonder token en het overnemen van een naam
  - de eventstream
- Herstarttests (Node, met dezelfde opslag): korte uitval tijdens de keuzetijd, lange uitval tot in het oefenblok, en uitval waarbij de winnaar niet kiest.
- Wekkertests: de wekker staat steeds op de eerstvolgende deadline en stopt na afloop.
- Lokale Cloudflare-runtime (`wrangler dev`, workerd):
  - dezelfde browserronde met drie iPhones geslaagd; de fases liepen door via de wekker
  - de Worker 25 seconden gestopt midden in een demoronde en weer gestart: dezelfde deelnemer, score behouden, systeemkeuze gemaakt, ronde daarna vanzelf afgerond
- Browsercontrole met Playwright: drie losse iPhone-browsers spelen een complete demoronde, inclusief een fout antwoord, herladen tijdens de puzzel, winnaarskeuze, oefenscherm en eindstand. Iedereen zag dezelfde uitkomst, zonder scriptfouten. Dit script staat niet in de repository.

## Nog niet gebouwd of getest

- **Nog niet op Cloudflare gepubliceerd** en niet op echte telefoons getest. Martijn koppelt de repository in Cloudflare (zie README).
- De lokale Node-server bewaart sessies alleen in het geheugen. Bewaard herstel na een herstart geldt voor Cloudflare; de Node-tests bootsen dat na met gedeelde opslag.
- Meer dan één ronde, startstemming, routegraaf, finales, uurindeling van 60 minuten, winkel, veto's, sidequests, geluidstelefoon, beheeromgeving en avatarvoorwerpen.
- React is nog niet ingevoerd. Fastify en SQLite op schijf vervallen door de keuze voor Cloudflare.
- Een late deelnemer, of iemand die zijn cookie kwijt is, kan na de start niet meer meedoen.
- Puzzelinhoud en oefeningen zijn fictieve voorbeelden.

## Bouwcontrole

```sh
npm run build
npm test
npm start          # lokaal, Node
npm run worker     # lokaal, Cloudflare-runtime (na npm install)
```

## Eerstvolgende taak

1. Martijn publiceert op Cloudflare. Daarna één echte ronde op drie telefoons via de testlink: één goed, één fout, één herlaadt of zet even de vliegtuigstand aan.
2. **Mijlpaal 3: trainingsroute.** Inhoudsvalidatie, startstemming, meerdere rondes, zichtbare finales en een 60-minutenschema waarin alle paden even lang duren.

## Openstaande inhoudskeuzes voor Martijn

- Testtijd, testgroep en beschikbare materialen op 4 december.
- De echte oefeningen, belasting, alternatieven en twee finales.
- Definitieve muntprijzen en welke veto-actie als eerste wordt gebouwd.
- Muziekbron, nummers en vooraf vastgelegde hostteksten of opnames.
- Collega-uitspraken en gecontroleerde antwoorden voor bedrijfs-sidequests.
- Kerstweekdata, inschrijfsluiting, einde deelname en gegevensverwijdering.

Deze inhoudskeuzes blokkeren de bouw van de centrale sessielogica niet.
