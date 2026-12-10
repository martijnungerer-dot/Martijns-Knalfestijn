# Projectinstructies — Martijns Knalfestijn

## Begin hier

Lees `STATUS.md`, `ARCHITECTUUR.md` en het relevante deel van `BOUWPROMPT.md` vóór implementatie. `STAPPENPLAN.md` bevat de voorbereiding op de test van vrijdag 4 december 2026, Europe/Amsterdam. Een chatopdracht kan de prioriteit bijstellen.

Dit project is een mobiele spelhost voor een zelfstandig begeleide training van precies 50 minuten (van vijf over tot vijf voor het hele uur). De trainingen zijn van maandag 14 tot en met donderdag 17 december 2026, de week voor de kerstvakantie, in "de Gym". Martijn is die week afwezig. De app mag niet afhankelijk zijn van live hulp van een trainer. Voor de eerste test staat samen trainen centraal; zelfstandig starten blijft onderdeel van het product.

## Wat er nu staat

- `src/prototype.html` is de bron van het interactieve ontwerp.
- `scripts/build.mjs` genereert `index.html`; wijzig de gegenereerde export niet rechtstreeks.
- `scripts/offline-runtime.js` zorgt voor lokale demo-opslag en pictogrammen.
- De demo simuleert medespelers en gebruikt timers van 10, 5 en 8 seconden. Dit is geen server of echte groepssessie.
- `tests/flow.test.cjs` controleert prototypegedrag met een gesimuleerde klok. Het zijn geen browser-, audio- of samenspeltests.
- **De echte app (meerdere telefoons):** `packages/game/inhoud.mjs` (tijden, sets, finales, winkel, kaartindeling) en `packages/game/spel.mjs` (spelregels, krijgen de tijd als invoer), `apps/server/kamer.mjs` (één groep: Fetch-verzoeken, SSE, opslaan na elke wijziging), `apps/server/spelserver.mjs` (lokale Node-server), `apps/server/muziek.mjs` (koppelt mp3's aan de vragenbank op titel), `apps/worker/worker.mjs` (Cloudflare Worker; elke groep een Durable Object, muziek uit R2) en `apps/spel/` (telefoonpagina zonder bouwstap: `basis.js` is het tekenwerk uit de speelversie, `spel.js` volgt de server; `beheer.html` toont welke nummers een bestand hebben; `thuis.html` is de pagina voor de computer met uitleg en poppetjesmaker; `uitnodiging.html` is de opgemaakte mail voor Outlook met een kopieerknop (de afbeeldingen `mail-*.png/jpg` horen erbij); `poppetje.js` is de gedeelde tekening). `apps/server/profiel.mjs` bewaart per naam een poppetje.
- Verouderd, alleen nog voor de oude tests: `packages/game/engine.mjs`, `apps/server/room.mjs`, `apps/server/app.mjs`, `apps/web/` en `content/examples/ronde.json` (mijlpaal 1, één puzzelronde). Niet op voortbouwen.
- Hosting is Cloudflare Workers + Durable Objects + R2 (`wrangler.jsonc`), gekozen door Martijn. Dit vervangt Fastify/SQLite-op-schijf uit `ARCHITECTUUR.md`. React is niet ingevoerd. Spelregels en kamer blijven platformonafhankelijk; zet Cloudflare-specifieke code alleen in `apps/worker/`. De muziek staat in de R2-bucket `martijns-knalfeest`, nooit in deze repository.
- `tests/integration/spel.test.mjs` speelt de nieuwe spelregels door met een nagemaakte klok en test de server via HTTP. De overige bestanden in `tests/integration/` horen bij de verouderde mijlpaal 1.
- `ontwerp/speelversie.html` is het actuele, met Martijn uitgewerkte spelontwerp op één telefoon (nagespeelde medespelers, geen server). Het is de referentie voor spelverloop, schermindeling en teksten bij de volgende bouwstap. `ontwerp/uitleg.html` is de doorklikuitleg voor deelnemers op de laptop.
- `content/muziekvragen.json`: vragenbank voor de muziekronde, 40 nummers met elk 8 vragen (concept, nog te beoordelen door Martijn). Geen audiobestanden in deze repository.
- De huisstijl staat in de skill `.claude/skills/schouten-techniek-huisstijl`.
- Overige mappen uit de voorgestelde architectuur bestaan nog niet. Maak ze pas bij de bijbehorende taak.

## Productregels

- Mobiel eerst. Weinig tekst op het hoofdscherm: kaart, compacte ranglijst, kleine startknop. Regels achter een informatieknop.
- De groep blijft samen. De rondewinnaar loopt voorop; daarna de rest op totaalpunten. Geen fysieke prestatie in de score.
- De groep kiest altijd samen door te stemmen: warming-up (in de lobby, vóór de klok) en daarna per ronde de volgende set. De kaart heeft vier rijen. Ronde 1: vier keuzes; ronde 2 en 3: rechtdoor of schuin naar de rij ernaast; finale: die van de eigen rij of van de rij ernaast. De rondewinnaar krijgt een dubbele stem; staat het daarna nog gelijk, dan wint de keuze van de rondewinnaar; anders kiest het systeem. Er is geen veto op oefeningen. Stemmen duurt 15 seconden; wie al gestemd heeft is zichtbaar, wát niet.
- Na elk sportblok volgt een muziekronde over alle nummers die in dat blok klonken, het laatste eerst (een overgeslagen nummer telt mee): per nummer 8 vragen (titel, artiest, jaar, dan 5 moeilijkere) met 3 opties. De speler bladert vrij door de vragen en kan op "Klaar" tikken. In één keer goed: vraag 1–3 1 punt, 4–6 2, 7–8 3, en 1 munt (met rinkeltje en vallende munten). Fout: het antwoord wordt rood en de speler mag één keer opnieuw kiezen, voor 1 punt zonder munt; twee keer fout is geen punten. Niemand wordt uitgeschakeld. De meeste punten in de ronde (bij gelijke stand wie ze het eerst had) winnen de ronde (3 munten) en de dubbele stem. De ronde duurt max. 90 seconden en eindigt eerder als iedereen die verbonden is klaar is.
- Tijdens de vragen is het niet stil: bij het begin van een vragenronde klinkt van elk nummer om de beurt een fragment van 15 seconden (uit het midden) op de boombox. Daarna kan elke speler met de luidsprekerknop naast de vraag het nummer van die vraag opnieuw laten horen. Er klinkt altijd één fragment tegelijk; verzoeken wachten in de rij, elk nummer hooguit één keer. Het scherm toont welk nummer klinkt. Fragmenten veranderen de klok niet. In de winkel loopt het nummer van de set door.
- Elke set en finale heeft een vaste zwaarte: licht, middelzwaar, zwaar of heel zwaar. Er is geen aparte stemming over intensiteit. De zwaarte van de gekozen sets telt mee in het groepsintensiteitsklassement (balk zonder cijfers, gemiddelde per persoon, ma+di en wo+do apart). Aan gewicht hangt nooit een waarde.
- Telefoons die in hetzelfde tijdslot starten komen automatisch in dezelfde groep met dezelfde grappige groepsnaam. In de lobby kan een speler met "Terug" naar het beginscherm om naam, poppetje of groepstijd te verbeteren; hij is dan uit de groep. Na de start kan dat niet meer. Start geldt voor de hele groep en vraagt eerst om bevestiging, met het aantal spelers erbij. Groepstijden: ma en wo 11, 13, 15, 16; di en do 7, 10, 11, 13, 15, 16 uur.
- De app is een liggende side-scroller. Keuzes en vragen verschijnen als vlakken over de kaart: contextvlak links, inhoud in het midden, aftelkaart rechts (groen, oranje, rood). Alleen functionele tekst; uitleg staat achter ⓘ of in de doorklikuitleg.
- De winkel is een stop op het pad: drie keer 30 seconden, na elke set. In de laatste 15 seconden van een set waarschuwt het oefenscherm dat de winkel opengaat. Iedereen begint met 10 munten. Elke speler krijgt drie artikelen te zien die hij kan betalen en kiest er één. Bij elk artikel staat in één regel wat het doet. Artikelen: toeter (3, één per training), oranje pet (5, ligt er altijd zolang je hem niet kocht), trakteren (5 munten naar wie het minst heeft), dansje bij de uitslag (6), extra herkansing (6), overslaan (8), nummer kiezen (12), slottijd +0:20 (12), extra stem (15). Prijzen en verdiensten zijn zo afgesteld dat een speler ongeveer 15 tot 20 munten heeft bij de eerste winkel en 25 tot 35 bij de tweede. Verrassing, niet uitleggen in de app: koopt de hele groep (minstens drie spelers) een oranje pet, dan krijgt de groep 1 minuut slotronde erbij. Finales zijn vooraf te bekijken, met zichtbare routes ernaartoe. Keuzes moeten werkelijk invloed hebben op de finale. De indeling van sets over de rijen en van de finales wisselt per dag; de telefoon onthoudt wat een speler al deed en toont "al gedaan". De indeling stuurt weg van eenzijdige routes: springsets in ronde 3 komen nooit uit bij De springfabriek, kettlebellsets in ronde 3 nooit bij de Kettlebellknaller, en de springset van ronde 2 kan alleen door naar een kettlebellset.
- Twaalf sets van 5 minuten (vier per ronde) en vier finales van 20 minuten; elke set wisselt een beenoefening af met een arm- of rompoefening. Materiaal: kettlebells, lege stangen, bankjes, lichaamsgewicht. Oefeningen staan kaal bij naam; tikken op een term (EMOM, AMRAP, een oefening) opent Nederlandse uitleg met een bewegend poppetje. Na elke stemming krijgt de groep 20 seconden "Pak je spullen" met het materiaal in beeld. Het oefenscherm toont bij sets met vaste wissels een wisselklok (wat nu, hoe lang nog, wat hierna) en sluit vanzelf. Er is geen pauzeknop: de klok is van de hele groep.
- De opbouw gaat van kracht/hypertrofie naar metcon en hoge intensiteit. Alleen vooraf toegestane, tijdsgelijke keuzes aanbieden.
- Streeftijd 50 minuten, inclusief alle spel-, winkel- en overgangstijd: warming-up 4, drie keer muziekronde 1:30 + stemmen 0:15 + spullen pakken 0:20 + set 5 + winkel 0:30, muziekronde + finalekeuze 1:45 + spullen pakken 0:20, finale 20, slotronde 2 tot 6 minuten. Er is geen cooling-down. Gebruik een centrale klok en vaste tijdvakken; tel interactieve tijd niet achteraf bij. In elke fase met een klok staat een knop "Volgende": tikt iedereen die verbonden is erop, dan gaat het spel meteen door (in een vragenronde heet die knop "Klaar"). Uitzondering: een oefenblok (warming-up, set, finale) maak je af; daar staat in een echte training geen "Volgende".
- Slotronde na de finale: 2 minuten, plus 20 seconden per stap zwaarder die de groep koos (middelzwaar +0:20, zwaar +0:40, heel zwaar +1:00; drie sets en de finale tellen, warming-ups zijn licht). Daardoor mag de training na 50 minuten eindigen, maar van Start tot het einde van de slotronde duurt ze hooguit 53 minuten: is er minder ruimte, dan wordt de slotronde korter (nooit korter dan 2 minuten) en koopt de muntenpot alleen tijd die er nog is. In de slotronde klinkt steeds een fragment uit het midden van een nieuw nummer, met dezelfde vragenreeks als in een muziekronde; zoveel nummers als de tijd toelaat. De muziekrondes tussen de sets zijn voor iedereen even lang. Tijd die overblijft doordat iedereen eerder klaar is, wordt geen extra vragenronde. Er is nooit een uitloop- of cooling-downblok: de training is dan eerder klaar. De munten die de groep over heeft, vormen één pot en kopen vóór de slotronde automatisch tijd: per 10 munten per speler 20 seconden, hooguit 1 minuut. Na de slotronde volgt "Bedankt dat je meedeed aan dit Knalfestijn van Martijn!" en daarna de uitslag: podium 1-2-3, feestelijke animatie en een vergelijking met andere groepen.
- Punten, rondewinsten, munten en veto's zijn verschillende gegevens. Aankopen kosten geen ranglijstpunten. Punten komen alleen uit muziekvragen; er is geen bonuspoppetje op de kaart.
- Sidequests mogen de hoofdklok niet ophouden; beperk bonusclaims en gebruik alleen vastgestelde inhoud.
- Geen e-mail of wachtwoord voor deelnemers. Een schermnaam is geen authenticatie. Gebruik sessiegebonden anonieme toegang en afgeschermd beheer. De snelle proefronde is alleen zichtbaar via `/?proef`; deelnemers zien alleen de echte training. Een proefronde kan via ⓘ worden gestopt; een echte training niet. Tijdelijk, voor Martijns doorloop: via `/?proef` is er ook een doorloopversie (de klok stuurt niets; onderaan staan Terug en Verder). Op elke pagina staat nu voor iedereen een feedbackbalk (`apps/spel/proef.js`: onderdeel markeren, feedback bewaren op het apparaat, kopiëren of downloaden). Dit gaat er vóór de kerstweek uit; zie `STATUS.md`. Ook tijdelijk: bij de groepstijden staat de keuze "Proefgroep", één vaste groep los van dag en tijd, die niet meetelt in de vergelijking met andere groepen. Een poppetje is een heer of een dame (lang haar). Op `/thuis` maakt iemand vooraf op de computer een poppetje bij zijn naam; de telefoon haalt het op zodra dezelfde naam wordt ingevuld. Dat is gemak, geen beveiliging: wie een naam kent, kan dat poppetje aanpassen.
- Eén telefoon speelt groepsgeluid af. Kiest niemand in de lobby, dan is dat de telefoon die op Start tikt; met de luidsprekerknop in de bovenbalk kan een telefoon de muziek op elk moment overnemen. Het geluid gaat via de AquaSound, de vaste muziekset van de Gym (aanzetten met de draaiknop, koppelen via bluetooth onder de naam "AquaSound"); de app noemt die bij naam. Waar hij hangt, weet iedereen in de Gym: dat leggen app en uitnodiging niet uit. Martijns digitale aanwezigheid staat vooraf klaar.

## Bouwen en controleren

De scripts hebben Node.js 22 of nieuwer nodig. Alleen `npm run worker` en `npm run deploy` vereisen `npm install` (wrangler); bouwen en testen niet:

```sh
npm run build
npm test
npm run dev     # prototype op poort 4173
npm start       # Knalfeest-server op poort 3000 (PORT, HOST, MUZIEK_DIR optioneel)
npm run worker  # dezelfde app in de lokale Cloudflare-runtime op poort 8787
npm run deploy  # publiceren naar Cloudflare (vereist inloggen bij Cloudflare)
```

Na aanpassingen aan de bron: export opnieuw bouwen en de relevante tests uitvoeren. Werk instructies, lockfile en commando's bij zodra echte dependencies of de nieuwe applicaties worden toegevoegd. Voeg geen lege productiecomponenten toe om voortgang te suggereren.

Test bij de gedeelde app vooral de betekenisvolle grenzen: twee goede antwoorden tegelijk, deadline verlopen, dubbele inzending, onbevoegde keuze, muntentransactie, sidequest dubbel claimen, herladen en reconnect, audio-overdracht, tijdsgelijke routes en precies 50 minuten. Voer daarnaast een echte repetitie met telefoons en boombox uit.

## Samenwerken met Codex en Claude

- GitHub is de gedeelde bron. Begin met de actuele hoofdbranch en werk per afgebakende taak op een eigen branch, bijvoorbeeld `codex/shared-session` of `claude/puzzle-components`.
- Laat geen twee agents tegelijk dezelfde sessielogica of hetzelfde bestand herschrijven. Spreek scope af en gebruik een pull request om samen te voegen.
- Bewaar werk van anderen. Geen force-pushes of resets over andermans wijzigingen.
- Werk `STATUS.md` bij met wat werkelijk af is, wat is getest en wat de volgende taak is. Een plan is geen implementatie.
- Houd gedeelde projectregels in dit bestand. `CLAUDE.md` importeert het; maak geen tweede afwijkende lijst.
- Een projectinstructiebestand geeft geen GitHub-toegang. OAuth- of appmachtigingen worden apart door de gebruiker geregeld.

## Gegevens en inhoud

Deze repository is openbaar. Commit uitsluitend voorbeelden en configuratieschema's. Geen deelnemerslijsten, echte omzetcijfers, privécitaten, audio-opnames, muziekbibliotheek, cookies, toegangstokens of `.env`-bestanden. Gebruik geen fictieve bedrijfsfeiten als productie-inhoud. Maak de ontbrekende inhoud invulbaar en zet onafgemaakte spelonderdelen uit in de live test.

Communiceer met Martijn in helder, beknopt Nederlands. Vermeld werkende functies, controles en relevante beperkingen. Ga door met geautoriseerd werk; vraag alleen naar beslissingen die daadwerkelijk ontbreken.
