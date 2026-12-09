// Het Knalfeest met meerdere telefoons: spelregels (met een nagemaakte klok) en de server via HTTP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as spel from '../../packages/game/spel.mjs';
import * as I from '../../packages/game/inhoud.mjs';
import { createSpel } from '../../apps/server/spelserver.mjs';
import { Kamer, cookieNaam } from '../../apps/server/kamer.mjs';
import { koppel } from '../../apps/server/muziek.mjs';

const bank = JSON.parse(readFileSync(new URL('../../content/muziekvragen.json', import.meta.url), 'utf8'));
spel.gebruikBank(bank);

function groep(namen = ['Nina', 'Samir', 'Eva']) {
  const s = spel.nieuw('2026-12-09-13', '2026-12-09');
  namen.forEach((naam, i) => assert.ok(spel.join(s, { id: 'p' + i, naam, av: {} }).ok));
  return s;
}
// Het juiste antwoord (plek op het scherm) op vraag nr voor deze speler.
function juist(s, pid, now, nr) {
  const q = spel.view(s, now, pid).ronde.vragen[nr], song = bank.songs.find(x => x.playlist_position === s.ronde.liedjes[nr >> 3]);
  const bq = song.questions.find(x => x.question === q.tekst);
  return { nr, keuze: q.opties.indexOf(bq.options.find(o => o.id === bq.correct_option_id).text) };
}
const antwoord = (s, pid, now, nr, goed = true) => { const a = juist(s, pid, now, nr); return spel.act(s, pid, { soort: 'antwoord', nr, keuze: goed ? a.keuze : (a.keuze + 1) % 3 }, now); };
const totFase = (s, fase, now) => { while (s.fase !== fase) { if (s.stem) for (const p of s.spelers) spel.act(s, p.id, { soort: 'stem', keuze: s.stem.opties[0] }, now); now += 1000; spel.advance(s, now); } return now; };

test('een hele training: fases, punten, slotronde en klok', () => {
  for (const tempo of ['echt', 'demo']) {
    let now = 1_000_000; const s = groep(), fases = [];
    assert.ok(spel.act(s, 'p0', { soort: 'start', tempo }, now).ok);
    for (let i = 0; s.fase !== 'klaar' && i < 6000; i++) {
      if (fases.at(-1) !== s.fase) fases.push(s.fase);
      if (s.stem) for (const p of s.spelers) spel.act(s, p.id, { soort: 'stem', keuze: s.stem.opties.at(-1) }, now);
      if (s.ronde) {
        // p0 alles in één keer goed; p1 mist elke zesde vraag eerst en herkanst (1 punt in plaats van 2); p2 antwoordt niet
        for (const pid of ['p0', 'p1']) {
          const open = spel.view(s, now, pid).ronde?.vragen?.find(q => q.stand === 'open'); if (!open) continue;
          if (pid === 'p1' && open.nr % 8 === 5 && !open.mis.length) assert.equal(antwoord(s, pid, now, open.nr, false).goed, false);
          else assert.equal(antwoord(s, pid, now, open.nr).goed, true);
          if (!s.ronde) break;
        }
        now += 2000;
      } else now += 1000;
      spel.advance(s, now);
    }
    assert.equal([...fases, s.fase].join('>'), 'wstem>pak>warmup>muziek>stem>pak>set>winkel>muziek>stem>pak>set>winkel>muziek>stem>pak>set>winkel>muziek>stem>pak>finale>slot>dank>klaar');
    const [a, b, c] = s.spelers;
    assert.equal(c.punten, 0);
    assert.equal(a.winst, 4, 'de meeste punten winnen elke muziekronde');
    assert.ok(a.punten > b.punten && b.punten > 0);
    const slot = spel.view(s, now, 'p0').slot;
    assert.ok(slot >= 120 && slot <= 120 + 240 + 60 + 60, 'slotronde tussen 2 en 8 minuten');
    assert.ok(Math.abs(s.klok - (47 * 60 + 4 * 20 + 30 + slot)) < 2, `klok ${s.klok} klopt met 48:50 plus de slotronde`);
    assert.equal(s.keuzes.length, 5);
  }
});

test('muziekronde: vrij bladeren, één herkansing voor 1 punt, extra herkansing uit de winkel', () => {
  let now = 5_000_000; const s = groep(['Nina', 'Samir']);
  assert.equal(s.spelers[0].munten, I.STARTGELD, 'iedereen begint met startgeld');
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'muziek', now);
  assert.equal(spel.view(s, now, 'p0').ronde.vragen.length, 8);
  // Vraag 6 eerst (bladeren mag): in één keer goed = 2 punten en 1 munt.
  let r = antwoord(s, 'p0', now, 5); assert.deepEqual([r.goed, r.pt, r.mu, r.stand], [true, 2, 1, 'goed']);
  // Vraag 1: eerst fout, dan goed bij de herkansing = 1 punt, geen munt.
  r = antwoord(s, 'p0', now, 0, false); assert.deepEqual([r.goed, r.pt, r.stand, r.juist], [false, 0, 'open', undefined]);
  const mis = spel.view(s, now, 'p0').ronde.vragen[0].mis; assert.equal(mis.length, 1);
  assert.equal(spel.act(s, 'p0', { soort: 'antwoord', nr: 0, keuze: mis[0] }, now).pt, 0, 'hetzelfde foute antwoord nog eens telt niet als poging');
  assert.equal(spel.view(s, now, 'p0').ronde.vragen[0].stand, 'open');
  r = antwoord(s, 'p0', now, 0); assert.deepEqual([r.goed, r.pt, r.mu, r.stand], [true, 1, 0, 'her']);
  // Vraag 2: twee keer fout = geen punten, het goede antwoord wordt getoond.
  const a2 = juist(s, 'p0', now, 1), fouten = [0, 1, 2].filter(k => k !== a2.keuze);
  spel.act(s, 'p0', { soort: 'antwoord', nr: 1, keuze: fouten[0] }, now);
  r = spel.act(s, 'p0', { soort: 'antwoord', nr: 1, keuze: fouten[1] }, now); assert.deepEqual([r.goed, r.pt, r.stand, r.juist], [false, 0, 'fout', a2.keuze]);
  assert.equal(spel.act(s, 'p0', { soort: 'antwoord', nr: 1, keuze: a2.keuze }, now).ok, false, 'geen derde poging');
  // Zonder gekochte herkansing kan het niet; met wel: 1 punt.
  assert.equal(spel.act(s, 'p0', { soort: 'herkans', nr: 1 }, now).ok, false);
  s.spelers[0].items.herkans = 1;
  assert.ok(spel.act(s, 'p0', { soort: 'herkans', nr: 1 }, now).ok);
  assert.equal(spel.view(s, now, 'p0').ronde.vragen[1].stand, 'item');
  assert.equal(spel.view(s, now, 'p0').ronde.mijn.punten, 2 + 1 + 1);
  // "Klaar" zonder alles te beantwoorden; de ronde wacht op de ander.
  assert.ok(spel.act(s, 'p0', { soort: 'klaar' }, now).ok); assert.equal(s.fase, 'muziek');
  for (let nr = 0; nr < 8; nr++) antwoord(s, 'p1', now, nr);
  assert.equal(s.fase, 'stem', 'iedereen klaar: de ronde stopt eerder');
  assert.equal(s.dubbel, 'p1');
  assert.equal(s.spelers[1].punten, 15);
  assert.equal(s.spelers[1].munten, I.STARTGELD + 8 + I.MUNTEN_WINST);
  assert.equal(s.spelers[0].munten, I.STARTGELD + 1, 'alleen de vraag die in één keer goed was levert een munt op');
  assert.equal(s.spelers[0].punten, 4);
});

test('twee nummers in een blok geven twee reeksen vragen; een telefoon die weg is houdt de ronde niet op', () => {
  let now = 7_000_000; const s = groep(['Nina', 'Samir']);
  spel.act(s, 'p0', { soort: 'boombox', aan: true }, now);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'warmup', now);
  const eerste = s.muziek.huidig;
  assert.ok(spel.act(s, 'p0', { soort: 'liedklaar', n: eerste }, now).ok); // het eerste nummer is afgelopen
  assert.notEqual(s.muziek.huidig, eerste);
  assert.equal(spel.view(s, now, 'p0').muziek.n, s.muziek.huidig, 'alleen de boomboxtelefoon krijgt het nummer');
  assert.equal(spel.view(s, now, 'p1').muziek.n, undefined);
  now = totFase(s, 'muziek', now);
  assert.deepEqual(s.ronde.liedjes, [s.muziek.huidig, eerste], 'het laatste nummer eerst');
  for (let nr = 0; nr < 16; nr++) assert.ok(antwoord(s, 'p0', now, nr).goed);
  assert.deepEqual(spel.view(s, now, 'p0').ronde.mijn, { klaar: true, punten: 30 });
  assert.equal(s.fase, 'muziek');
  assert.ok(spel.rondeCheck(s, now, new Set(['p0'])), 'Samir is niet verbonden: Nina klaar is genoeg');
  assert.equal(s.fase, 'stem');
  // Overslaan tijdens het volgende blok: een extra nummer, dat meetelt in de vragen.
  now = totFase(s, 'set', now);
  s.spelers[0].items.skip = 1; const was = s.muziek.huidig;
  assert.ok(spel.act(s, 'p0', { soort: 'skip' }, now).ok);
  assert.deepEqual(s.muziek.blok, [was, s.muziek.huidig]);
  assert.equal(spel.act(s, 'p0', { soort: 'skip' }, now).ok, false);
});

test('stemmen: de dubbele stem beslist bij gelijke stand; een gekochte extra stem telt mee', () => {
  let now = 9_000_000; const s = groep(['Nina', 'Samir', 'Eva']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'muziek', now);
  antwoord(s, 'p2', now, 0); // Eva wint de ronde
  now = totFase(s, 'stem', now + 0);
  while (s.fase !== 'stem') { now += 1000; spel.advance(s, now); }
  assert.equal(s.dubbel, 'p2');
  const [x, y] = s.stem.opties;
  assert.equal(spel.act(s, 'p0', { soort: 'stem', keuze: 'Z9' }, now).ok, false);
  spel.act(s, 'p0', { soort: 'stem', keuze: x }, now); spel.act(s, 'p1', { soort: 'stem', keuze: x }, now); spel.act(s, 'p2', { soort: 'stem', keuze: y }, now);
  now = s.eindigt; spel.advance(s, now);
  assert.equal(s.cur, y, '2 tegen 2 na de dubbele stem: de keuze van de rondewinnaar wint');
  // Volgende stemming: niemand wint de ronde; Nina heeft een extra stem gekocht en staat alleen tegenover twee anderen… 2 tegen 2, het lot beslist niet tegen de regels in.
  now = totFase(s, 'muziek', now);
  while (s.fase !== 'stem') { now += 1000; spel.advance(s, now); }
  assert.equal(s.dubbel, null);
  s.spelers[0].items.stem = 1; s.spelers.push({ id: 'p3', naam: 'Joost', av: {}, punten: 0, winst: 0, munten: 0, items: { skip: 0, herkans: 0, stem: 0, toeter: 0 } });
  const [k1, k2] = s.stem.opties;
  spel.act(s, 'p0', { soort: 'stem', keuze: k1 }, now); spel.act(s, 'p1', { soort: 'stem', keuze: k1 }, now); spel.act(s, 'p2', { soort: 'stem', keuze: k2 }, now); spel.act(s, 'p3', { soort: 'stem', keuze: k2 }, now);
  now = s.eindigt; spel.advance(s, now);
  assert.equal(s.cur, k1, '3 tegen 2 dankzij de extra stem');
  assert.equal(s.spelers[0].items.stem, 0);
});

test('winkel: drie betaalbare keuzes, één aankoop, trakteren, en de verrassing als iedereen een oranje pet koopt', () => {
  let now = 3_000_000; const s = groep(['Nina', 'Samir', 'Eva']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'winkel', now);
  for (const p of s.spelers) {
    const keuzes = spel.view(s, now, p.id).winkel.items;
    assert.equal(keuzes.length, 3);
    assert.ok(keuzes.every(k => k.prijs <= p.munten), 'alleen wat je kunt betalen');
    assert.ok(keuzes.some(k => k.id === 'hat'), 'de oranje pet ligt er altijd');
    assert.equal(new Set(keuzes.map(k => k.id)).size, 3);
  }
  assert.equal(spel.act(s, 'p0', { soort: 'koop', item: 'stem' }, now).ok, false, 'niet in jouw drie keuzes of te duur');
  const slotVoor = spel.view(s, now, 'p0').slot;
  assert.ok(spel.act(s, 'p0', { soort: 'koop', item: 'hat' }, now).ok);
  assert.equal(s.spelers[0].munten, I.STARTGELD - 5);
  assert.equal(spel.act(s, 'p0', { soort: 'koop', item: 'hat' }, now).code, 'al_gekocht');
  assert.ok(spel.act(s, 'p1', { soort: 'koop', item: 'hat' }, now).ok);
  assert.equal(spel.view(s, now, 'p0').slot, slotVoor, 'nog geen bonus: Eva heeft geen pet');
  assert.ok(spel.act(s, 'p2', { soort: 'koop', item: 'hat' }, now).ok);
  assert.equal(spel.view(s, now, 'p0').slot, slotVoor + I.PET_BONUS, 'iedereen een oranje pet: een minuut slotronde erbij');
  assert.equal(spel.view(s, now, 'p0').signaal.soort, 'pet');
  // Volgende winkel: de pet ligt er niet meer; trakteren geeft 5 munten aan wie het minst heeft.
  s.winkel.gekocht = {}; s.spelers[0].munten = 20; s.spelers[2].munten = 1; s.winkel.keuzes.p0 = ['trakteer', 'slot', 'toeter'];
  assert.ok(spel.act(s, 'p0', { soort: 'koop', item: 'trakteer' }, now).ok);
  assert.deepEqual([s.spelers[0].munten, s.spelers[2].munten], [15, 6]);
});

test('volgende: tikt iedereen die verbonden is erop, dan gaat het spel meteen door; de starter speelt de muziek als niemand koos', () => {
  let now = 4_000_000; const s = groep(['Nina', 'Samir']);
  assert.equal(spel.act(s, 'p0', { soort: 'volgende' }, now).ok, false, 'in de lobby valt niets over te slaan');
  spel.act(s, 'p1', { soort: 'start', tempo: 'echt' }, now);
  assert.equal(s.muziek.speler, 'p1', 'niemand koos de boombox: de starter speelt de muziek');
  assert.equal(s.fase, 'wstem');
  spel.act(s, 'p0', { soort: 'stem', keuze: 'wac' }, now);
  assert.ok(spel.act(s, 'p0', { soort: 'volgende' }, now + 1000).ok);
  assert.equal(s.fase, 'wstem', 'één van de twee is niet genoeg');
  assert.deepEqual(spel.view(s, now, 'p0').verder, ['p0']);
  spel.act(s, 'p1', { soort: 'volgende' }, now + 2000);
  assert.equal(s.fase, 'pak'); assert.equal(s.blok.titel, 'WAC'); assert.deepEqual(s.verder, []);
  // Ook spullen pakken en het blok zelf; alleen wie verbonden is telt mee.
  spel.act(s, 'p0', { soort: 'volgende' }, now + 3000);
  assert.ok(spel.rondeCheck(s, now + 3000, new Set(['p0']))); assert.equal(s.fase, 'warmup');
  assert.ok(s.klok < 5, 'de klok telt alleen de tijd die echt is gebruikt');
  // Een oefenblok maak je af: in een echte training kan de groep het niet overslaan.
  assert.equal(spel.act(s, 'p0', { soort: 'volgende' }, now + 4000).code, 'oefenen');
  assert.equal(s.fase, 'warmup'); assert.deepEqual(s.verder, []);
  now = totFase(s, 'muziek', now + 4000);
  spel.act(s, 'p0', { soort: 'volgende' }, now); spel.act(s, 'p1', { soort: 'klaar' }, now);
  assert.equal(s.fase, 'stem', 'in een vragenronde werkt Volgende als Klaar');
  // In de snelle proefronde mag een oefenblok wel worden overgeslagen.
  const d = groep(['Nina']); spel.act(d, 'p0', { soort: 'start', tempo: 'demo' }, now);
  now = totFase(d, 'warmup', now);
  assert.ok(spel.act(d, 'p0', { soort: 'volgende' }, now).ok); assert.equal(d.fase, 'muziek');
});

test('doorloopversie: de klok stuurt niets, stappen vooruit en terug', () => {
  let now = 7_000_000; const s = groep(['Nina']);
  assert.equal(spel.act(s, 'p0', { soort: 'door' }, now).ok, false, 'alleen in de doorloopversie');
  spel.act(s, 'p0', { soort: 'start', tempo: 'loop' }, now);
  assert.equal(spel.act(s, 'p0', { soort: 'terug' }, now).code, 'begin');
  now += 3_600_000; assert.equal(spel.advance(s, now), false); assert.equal(s.fase, 'wstem', 'ook na een uur gaat het spel niet vanzelf door');
  assert.equal(spel.nextDeadline(s), null);
  // Vooruit tot de eerste winkel; elke fase heeft de echte duur.
  const gezien = [s.fase];
  while (s.fase !== 'winkel') { now += 1000; assert.ok(spel.act(s, 'p0', { soort: 'door' }, now).ok); gezien.push(s.fase); }
  assert.deepEqual(gezien, ['wstem', 'pak', 'warmup', 'muziek', 'stem', 'pak', 'set', 'winkel']);
  assert.equal(s.faseDuur, 30); assert.equal(spel.view(s, now, 'p0').stappen, 7);
  // In de winkel iets kopen en dan terug: de aankoop is ongedaan, de set staat er weer.
  const munten = s.spelers[0].munten, item = spel.view(s, now, 'p0').winkel.items[0];
  assert.ok(spel.act(s, 'p0', { soort: 'koop', item: item.id }, now).ok);
  spel.act(s, 'p0', { soort: 'door' }, now); assert.equal(s.fase, 'muziek');
  now += 5000;
  assert.ok(spel.act(s, 'p0', { soort: 'terug' }, now).ok); assert.equal(s.fase, 'winkel');
  assert.ok(spel.act(s, 'p0', { soort: 'terug' }, now).ok); assert.equal(s.fase, 'set');
  assert.equal(s.spelers[0].munten, munten); assert.equal(s.winkel, null);
  assert.equal(s.eindigt - now, 300_000, 'de klok van de fase begint opnieuw');
  const v = spel.view(s, now, 'p0'); assert.equal(v.stappen, 6); assert.equal(v.hist, undefined, 'de bewaarde stappen gaan niet naar de telefoon');
  // Helemaal door naar het einde.
  let n = 0; while (s.fase !== 'klaar' && n++ < 60) { now += 1000; spel.act(s, 'p0', { soort: 'door' }, now); }
  assert.equal(s.fase, 'klaar'); assert.equal(spel.act(s, 'p0', { soort: 'door' }, now).ok, false);
  assert.ok(JSON.stringify(s).length < 400_000, 'de bewaarde stappen blijven klein genoeg om op te slaan');
});

test('fragmenten tijdens de vragen: om de beurt, één tegelijk, verzoeken in de rij', () => {
  let now = 6_000_000; const s = groep(['Nina', 'Samir']);
  spel.act(s, 'p0', { soort: 'boombox', aan: true }, now);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'warmup', now);
  spel.act(s, 'p0', { soort: 'liedklaar', n: s.muziek.huidig }, now); // tweede nummer in dit blok
  now = totFase(s, 'muziek', now);
  const [l0, l1] = s.ronde.liedjes;
  // De ronde begint met een fragment van het eerste nummer; het tweede staat in de rij.
  let v = spel.view(s, now, 'p0');
  assert.deepEqual([v.frag.li, v.fragRij, v.muziek.n, v.muziek.fragment], [0, [1], l0, true]);
  assert.equal(spel.view(s, now, 'p1').muziek.n, undefined, 'alleen de boomboxtelefoon krijgt het nummer');
  assert.equal(spel.nextDeadline(s), v.frag.eind, 'de wekker staat op het einde van het fragment');
  now = v.frag.eind; spel.advance(s, now);
  v = spel.view(s, now, 'p0'); assert.deepEqual([v.frag.li, v.fragRij, v.muziek.n], [1, [], l1]);
  // Verzoek om nummer 1 terwijl nummer 2 klinkt: komt in de rij, één keer.
  assert.ok(spel.act(s, 'p1', { soort: 'fragment', li: 0 }, now).ok); spel.act(s, 'p0', { soort: 'fragment', li: 0 }, now);
  assert.ok(spel.act(s, 'p1', { soort: 'fragment', li: 1 }, now).ok, 'klinkt al: geen fout, geen extra plek in de rij');
  assert.deepEqual(s.fragRij, [0]);
  assert.equal(spel.act(s, 'p1', { soort: 'fragment', li: 5 }, now).ok, false);
  now = s.frag.eind; spel.advance(s, now); assert.equal(s.frag.li, 0);
  now = s.frag.eind; spel.advance(s, now); assert.equal(s.frag, null, 'rij leeg: het wordt stil tot iemand erom vraagt');
  assert.equal(s.fase, 'muziek', 'fragmenten veranderen de klok van de ronde niet');
  spel.act(s, 'p1', { soort: 'fragment', li: 1 }, now); assert.equal(s.frag.li, 1, 'niets speelt: het verzoek start meteen');
  // Tijdens winkel en oefenen speelt het hele nummer; bij het pakken stopt het fragment.
  now = totFase(s, 'pak', now); assert.equal(s.frag, null);
  v = spel.view(s, now, 'p0'); assert.deepEqual([v.muziek.n, v.muziek.fragment], [s.muziek.huidig, false]);
});

test('kaart: springen leidt nooit rechtstreeks naar De springfabriek, kettlebell nooit naar de Kettlebellknaller', () => {
  for (let d = 1; d <= 28; d++) {
    const k = I.indeling('2026-12-' + String(d).padStart(2, '0'));
    assert.equal(new Set(Object.values(k.sets).map(x => x.k)).size, 12);
    for (let r = 1; r <= 4; r++) {
      const set = k.sets['C' + r], finales = I.NEXT['L' + r].map(e => k.exits[e]);
      if (set.t === 'spring') assert.ok(!finales.includes('F3'));
      if (set.t === 'kb') assert.ok(!finales.includes('F2'));
      if (k.sets['B' + r].t === 'spring') assert.ok(I.NEXT['Q3' + r].every(id => k.sets[id].t === 'kb'));
    }
  }
});

test('muziekbestanden worden op titel aan de vragenbank gekoppeld', () => {
  const map = koppel(['Come Together (2019 Mix) - The Beatles.mp3', 'Jaden Bojsen - ERICA - Snap.mp3', 'Sweet Child O Mine.mp3', 'Thunderstruck - AC_DC.mp3', "Don't Stop Me Now - Queen.mp3", "Don't Stop The Music - Rihanna.mp3", 'Oos Joos - Bier en Zwere Sjek.mp3', 'notities.txt'], bank.songs);
  const titel = n => bank.songs.find(s => s.playlist_position === +n).title;
  assert.deepEqual(Object.keys(map).map(titel).sort(), ['Bier en zwere sjek', 'Come Together', "Don't Stop Me Now", "Don't Stop The Music", 'ERICA', "Sweet Child O' Mine", 'Thunderstruck']);
});

test('laat aanhaken tijdens een lang oefenblok wist de training niet; een verlaten training maakt wel plaats', async () => {
  let now = 9_000_000; const key = '2026-12-09-15';
  const kamer = new Kamer({ key, storage: { save: async () => {} }, now: () => now });
  const post = (pad, body, cookie) => kamer.fetch(new Request('http://x/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }), pad);
  const nina = (await post('join', { naam: 'Nina' })).headers.get('set-cookie').split(';')[0];
  assert.ok(nina.startsWith(cookieNaam(key) + '='));
  await post('act', { soort: 'start', tempo: 'echt' }, nina);
  // Nina's telefoon blijft verbonden; twintig minuten lang tikt niemand (finale).
  const stroom = await kamer.fetch(new Request('http://x/events', { headers: { cookie: nina } }), 'events'), lezer = stroom.body.getReader(); await lezer.read();
  now += 20 * 60_000;
  assert.equal((await post('join', { naam: 'Samir' })).status, 200);
  assert.deepEqual(kamer.state.spelers.map(p => p.naam), ['Nina', 'Samir'], 'de laatkomer haakt aan bij de lopende training');
  assert.notEqual(kamer.state.fase, 'lobby');
  // Iedereen weg en tien minuten stil: de volgende die komt, begint een nieuwe groep.
  await lezer.cancel(); now += 11 * 60_000;
  assert.equal((await post('join', { naam: 'Eva' })).status, 200);
  assert.deepEqual(kamer.state.spelers.map(p => p.naam), ['Eva']); assert.equal(kamer.state.fase, 'lobby');
});

test('terug in de lobby: de speler is weg uit de groep en kan opnieuw meedoen; na de start kan het niet meer', async () => {
  const now = 9_000_000, key = '2026-12-09-16';
  const kamer = new Kamer({ key, storage: { save: async () => {} }, now: () => now });
  const post = (pad, body, cookie) => kamer.fetch(new Request('http://x/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }), pad);
  const koek = async naam => (await post('join', { naam })).headers.get('set-cookie').split(';')[0];
  const nina = await koek('Nina'), samir = await koek('Samir');
  await post('act', { soort: 'boombox', aan: true }, samir);
  assert.equal((await post('act', { soort: 'weg' }, samir)).status, 200);
  assert.deepEqual(kamer.state.spelers.map(p => p.naam), ['Nina']);
  assert.equal(kamer.state.muziek.speler, null, 'zijn telefoon speelt de muziek niet meer');
  assert.equal((await post('act', { soort: 'stem', keuze: 'x' }, samir)).status, 403, 'het oude cookie hoort niet meer bij een speler');
  // Dezelfde telefoon doet opnieuw mee, nu met de goede naam.
  const sam = (await post('join', { naam: 'Sam' }, samir)).headers.get('set-cookie').split(';')[0];
  assert.deepEqual(kamer.state.spelers.map(p => p.naam), ['Nina', 'Sam']);
  await post('act', { soort: 'start', tempo: 'echt' }, nina);
  assert.equal((await post('act', { soort: 'weg' }, sam)).status, 409, 'na de start blijft iedereen in de groep');
  assert.equal(kamer.state.spelers.length, 2);
});

test('server: meedoen, dubbele naam, handelen zonder deelname, herladen en een nieuwe groep na afloop', async () => {
  let now = 20_000_000;
  const { server, tick, kamer } = await createSpel({ now: () => now, tickMs: 0 });
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/api/groep/test-abc`;
  const post = (pad, body, cookie) => fetch(`${base}/${pad}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  try {
    const r1 = await post('join', { naam: 'Nina', av: { shirt: 'oranje' }, actionId: 'a'.repeat(20) });
    assert.equal(r1.status, 200);
    const nina = r1.headers.get('set-cookie').split(';')[0];
    assert.match(r1.headers.get('set-cookie'), /HttpOnly/);
    assert.equal((await post('join', { naam: 'nina', av: {} })).status, 409);
    assert.equal((await post('act', { soort: 'start' })).status, 403, 'zonder deelname geen handelingen');
    assert.equal((await post('join', { naam: 'Nina', av: {}, actionId: 'a'.repeat(20) })).headers.get('set-cookie').split(';')[0], nina, 'herhaald verzoek geeft dezelfde identiteit');
    const r2 = await post('join', { naam: 'Samir', av: {} }); const samir = r2.headers.get('set-cookie').split(';')[0];
    assert.equal((await post('act', { soort: 'start', tempo: 'demo' }, samir)).status, 200);
    assert.equal((await post('act', { soort: 'start', tempo: 'demo' }, nina)).status, 409);
    let v = await (await fetch(`${base}/state`, { headers: { cookie: nina } })).json();
    assert.equal(v.fase, 'wstem'); assert.equal(v.spelers.length, 2); assert.ok(v.spelers.find(p => p.id === v.ik).items);
    assert.equal((await (await fetch(`${base}/state`)).json()).ik, null);
    // Niemand doet iets: de training loopt op de klok door tot het einde.
    for (let i = 0; i < 400 && kamer('test-abc').state.fase !== 'klaar'; i++) { now += 5000; await tick(); }
    v = await (await fetch(`${base}/state`, { headers: { cookie: nina } })).json();
    assert.equal(v.fase, 'klaar'); assert.equal(v.uitslag.n, 2);
    // Na afloop begint een nieuwe speler op hetzelfde tijdslot een nieuwe groep.
    assert.equal((await post('join', { naam: 'Eva', av: {} })).status, 200);
    v = await (await fetch(`${base}/state`)).json();
    assert.equal(v.fase, 'lobby'); assert.deepEqual(v.spelers.map(p => p.naam), ['Eva']);
    assert.equal((await fetch(`http://localhost:${server.address().port}/api/groep/geen-geldige-sleutel!/state`)).status, 404);
    // Poppetje thuis bewaren en op de telefoon ophalen, op naam (hoofdletters maken niet uit).
    const P = `http://localhost:${server.address().port}/api/profiel`;
    assert.equal((await fetch(P + '?naam=Joost')).status, 404);
    const zet = await fetch(P, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ naam: ' Joost ', av: { shirt: 'paars', kwaad: '<script>', head: 'x'.repeat(50) } }) });
    assert.equal(zet.status, 200);
    assert.deepEqual(await (await fetch(P + '?naam=joost')).json(), { naam: 'Joost', av: { shirt: 'paars' } });
    assert.equal((await fetch(P, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ naam: '  ', av: {} }) })).status, 400);
  } finally { server.close(); }
});
