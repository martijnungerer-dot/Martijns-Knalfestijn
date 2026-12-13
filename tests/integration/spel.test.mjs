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
  const q = spel.view(s, now, pid).ronde.vragen[nr], song = bank.songs.find(x => x.playlist_position === s.ronde.liedjes[0]);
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
    assert.ok(Math.abs(s.klok - (37 * 60 + 4 * 20 + 70 + slot)) < 2, `klok ${s.klok} klopt met 39:30 plus de slotronde`);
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

test('twee nummers in een blok: vragen per nummer, het volgende pas als iedereen klaar is; wie weg is houdt niets op', () => {
  let now = 7_000_000; const s = groep(['Nina', 'Samir']);
  spel.act(s, 'p0', { soort: 'boombox', aan: true }, now);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'warmup', now);
  const eerste = s.muziek.huidig;
  assert.ok(spel.act(s, 'p0', { soort: 'liedklaar', n: eerste }, now).ok); // het eerste nummer is afgelopen
  const laatste = s.muziek.huidig; assert.notEqual(laatste, eerste);
  assert.equal(spel.view(s, now, 'p0').muziek.n, laatste, 'alleen de boomboxtelefoon krijgt het nummer');
  assert.equal(spel.view(s, now, 'p1').muziek.n, undefined);
  now = totFase(s, 'muziek', now); const eind = s.eindigt;
  // Deel 1: acht vragen over het nummer dat nog klinkt. Het loopt gewoon door.
  let v = spel.view(s, now, 'p0');
  assert.deepEqual([s.ronde.liedjes, v.ronde.deel, v.ronde.delen, v.ronde.vragen.length], [[laatste], 1, 2, 8]);
  assert.deepEqual([v.muziek.n, v.muziek.fragment, v.muziek.start], [laatste, false, s.muziek.start]);
  for (let nr = 0; nr < 8; nr++) assert.ok(antwoord(s, 'p0', now, nr).goed);
  assert.deepEqual(spel.view(s, now, 'p0').ronde.mijn, { klaar: true, punten: 15 });
  assert.equal(antwoord(s, 'p1', now, 0).goed, true);
  assert.equal(spel.rondeCheck(s, now, new Set(['p0', 'p1'])), false, 'Samir is nog bezig: het volgende nummer wacht');
  assert.equal(s.ronde.liedjes[0], laatste);
  // Deel 2: iedereen is klaar, dus het nummer daarvoor, vanaf het midden. De klok van de ronde loopt gewoon door.
  now += 20_000; assert.ok(spel.act(s, 'p1', { soort: 'klaar', beurt: spel.view(s, now, 'p1').beurt }, now, new Set(['p0', 'p1'])).ok);
  v = spel.view(s, now, 'p0');
  assert.deepEqual([s.fase, s.eindigt, s.ronde.liedjes, v.ronde.deel, v.ronde.mijn.klaar], ['muziek', eind, [eerste], 2, false]);
  assert.deepEqual([v.muziek.n, v.muziek.fragment, v.muziek.start], [eerste, true, now]);
  assert.deepEqual([s.spelers[0].punten, s.spelers[1].punten], [15, 1], 'de punten van deel 1 staan er al');
  for (let nr = 0; nr < 3; nr++) assert.ok(antwoord(s, 'p1', now, nr).goed);
  assert.ok(spel.act(s, 'p0', { soort: 'klaar', beurt: v.beurt }, now, new Set(['p0'])).ok, 'Samir is niet verbonden: Nina klaar is genoeg');
  // De winst gaat over alle nummers samen; tijdens het stemmen klinkt het laatste nummer van de vragen door.
  assert.equal(s.fase, 'stem'); assert.equal(s.dubbel, 'p0');
  assert.deepEqual([s.spelers[0].punten, s.spelers[1].punten], [15, 4]);
  assert.deepEqual([spel.view(s, now, 'p0').muziek.n, spel.view(s, now, 'p0').muziek.fragment], [eerste, true]);
  // Bij "Pak je spullen" start een nieuw nummer.
  now = totFase(s, 'pak', now); v = spel.view(s, now, 'p0');
  assert.equal(s.frag, null); assert.deepEqual([v.muziek.n, v.muziek.fragment], [s.muziek.huidig, false]);
  assert.ok(![eerste, laatste].includes(s.muziek.huidig));
  // Overslaan tijdens het volgende blok: een extra nummer, dat meetelt in de vragen.
  now = totFase(s, 'set', now);
  s.spelers[0].items.skip = 1; const was = s.muziek.huidig;
  assert.ok(spel.act(s, 'p0', { soort: 'skip' }, now).ok);
  assert.deepEqual(s.muziek.blok, [was, s.muziek.huidig]);
  assert.equal(spel.act(s, 'p0', { soort: 'skip' }, now).ok, false);
});

test('meer nummers in een blok: elk nummer krijgt een eerlijk deel van de tijd, ook als niemand op Klaar tikt', () => {
  let now = 7_000_000; const s = groep(['Nina', 'Samir', 'Eva']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'warmup', now);
  const eerste = s.muziek.huidig;
  assert.ok(spel.act(s, 'p0', { soort: 'liedklaar', n: eerste }, now).ok);
  const laatste = s.muziek.huidig;
  now = totFase(s, 'muziek', now); const begin = now, eind = s.eindigt;
  // Twee nummers, 90 seconden: 45 seconden per nummer. Nina antwoordt, niemand tikt op Klaar.
  let v = spel.view(s, now, 'p0');
  assert.deepEqual([s.ronde.liedjes, v.ronde.delen, v.ronde.tot - begin, spel.nextDeadline(s) - begin], [[laatste], 2, 45_000, 45_000]);
  assert.ok(antwoord(s, 'p0', now, 0).goed);
  now = begin + 44_000; assert.equal(spel.advance(s, now), false); assert.equal(s.ronde.liedjes[0], laatste);
  now = begin + 45_000; assert.equal(spel.advance(s, now), true);
  v = spel.view(s, now, 'p0');
  assert.deepEqual([s.fase, s.eindigt, s.ronde.liedjes, v.ronde.deel, v.ronde.tot], ['muziek', eind, [eerste], 2, null], 'het vorige nummer, de ronde eindigt op dezelfde tijd');
  assert.deepEqual([v.muziek.n, v.muziek.fragment, v.muziek.start], [eerste, true, now], 'het klinkt vanaf het midden');
  assert.equal(s.spelers[0].punten, 1, 'de punten van het eerste nummer staan er al');
  assert.ok(antwoord(s, 'p1', now, 0).goed);
  assert.equal(spel.nextDeadline(s), eind);
  spel.advance(s, eind); assert.equal(s.fase, 'stem');
  assert.deepEqual(s.spelers.map(p => p.punten), [1, 1, 0]);
  // Vier nummers in een blok: vragen over de laatste drie, elk 30 seconden. Wie eerder klaar is, geeft de rest meer tijd.
  now = totFase(s, 'set', eind);
  for (let i = 0; i < 3; i++) assert.ok(spel.act(s, 'p0', { soort: 'liedklaar', n: s.muziek.huidig }, now).ok);
  const blok = [...s.muziek.blok]; assert.equal(blok.length, 4);
  now = totFase(s, 'winkel', now); now = totFase(s, 'muziek', now); const b2 = now;
  assert.deepEqual([s.ronde.liedjes[0], s.ronde.delen, s.rondeRij, s.ronde.tot - b2], [blok[3], 3, [blok[2], blok[1]], 30_000]);
  now = b2 + 10_000;
  for (const p of s.spelers) assert.ok(spel.act(s, p.id, { soort: 'klaar', beurt: s.beurt }, now, new Set(['p0', 'p1', 'p2'])).ok);
  assert.deepEqual([s.ronde.liedjes[0], s.ronde.deel, s.ronde.tot - now], [blok[2], 2, 40_000], 'de 80 seconden die over zijn, worden over twee nummers verdeeld');
  // Na een herstart met achterstand loopt de klok alle nummers langs en sluit de ronde af.
  spel.advance(s, s.eindigt + 60_000); assert.notEqual(s.fase, 'muziek');
});

test('slotronde: elk nummer duurt hooguit 45 seconden, ook als niemand op Klaar tikt; het laatste nummer loopt door tot het einde', () => {
  let now = 9_000_000; const s = groep(['Nina', 'Samir']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'finale', now); now = s.eindigt; spel.advance(s, now);
  assert.equal(s.fase, 'slot'); const begin = now, eind = s.eindigt, duur = (eind - begin) / 1000, liedjes = [s.ronde.liedjes[0]];
  assert.ok(duur >= 120);
  assert.equal(spel.view(s, now, 'p0').ronde.tot - begin, 45_000); assert.equal(spel.nextDeadline(s) - begin, 45_000);
  assert.ok(antwoord(s, 'p0', now, 0).goed);
  // Niemand tikt op Klaar: de klok loopt de nummers langs.
  while (s.fase === 'slot') {
    const tot = spel.nextDeadline(s); spel.advance(s, tot - 1); assert.equal(s.ronde.liedjes[0], liedjes.at(-1));
    now = tot; spel.advance(s, now);
    if (s.fase === 'slot') { liedjes.push(s.ronde.liedjes[0]); assert.ok(s.ronde.van === now && s.eindigt === eind); assert.ok(eind - now >= 20_000, 'een nieuw nummer begint alleen met minstens 20 seconden over'); }
  }
  assert.equal(now, eind, 'de slotronde eindigt op haar eigen tijd');
  assert.equal(new Set(liedjes).size, liedjes.length); assert.equal(liedjes.length, Math.floor((duur - 20) / 45) + 1, liedjes.length + ' nummers in ' + duur + ' seconden');
  assert.equal(s.spelers[0].punten >= 1, true, 'de punten van het eerste nummer zijn bijgeschreven');
});

test('slotronde: is iedereen klaar met minstens 5 seconden over, dan volgt een nieuw nummer; anders is de slotronde klaar', () => {
  let now = 9_000_000; const s = groep(['Nina', 'Samir']), aan = new Set(['p0', 'p1']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'finale', now); now = s.eindigt; spel.advance(s, now);
  assert.equal(s.fase, 'slot'); const eerste = s.ronde.liedjes[0];
  // Ruim tijd over: iedereen klaar betekent meteen een nieuw nummer.
  now += 10_000; for (const p of s.spelers) assert.ok(spel.act(s, p.id, { soort: 'klaar', beurt: s.beurt }, now, aan).ok);
  assert.equal(s.fase, 'slot'); assert.notEqual(s.ronde.liedjes[0], eerste); const tweede = s.ronde.liedjes[0];
  // Nog 6 seconden: Martijn koos op 13 december voor 5 seconden als grens, dus er volgt nog een nummer.
  now = s.eindigt - 6_000; spel.advance(s, now);
  const derde = s.ronde.liedjes[0]; assert.ok(derde !== eerste && s.fase === 'slot' && tweede != null);
  for (const p of s.spelers) assert.ok(spel.act(s, p.id, { soort: 'klaar', beurt: s.beurt }, now, aan).ok);
  assert.equal(s.fase, 'slot'); assert.notEqual(s.ronde.liedjes[0], derde);
  // Nog 4 seconden: geen nieuw nummer meer, de slotronde is klaar.
  now = s.eindigt - 4_000; const gespeeld = s.muziek.gespeeld.length;
  for (const p of s.spelers) assert.ok(spel.act(s, p.id, { soort: 'klaar', beurt: s.beurt }, now, aan).ok);
  assert.equal(s.fase, 'dank'); assert.equal(s.muziek.gespeeld.length, gespeeld, 'er is geen nummer bij gekomen');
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
    assert.ok(keuzes.every(k => k.wat), 'bij elk artikel staat wat het doet');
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
  assert.equal(s.fase, 'muziek', 'iedereen heeft gekozen: de winkel sluit meteen en de vragen beginnen');
  assert.equal(s.winkel, null);
});

test('winkel: trakteren geeft 5 munten aan wie het minst heeft; de winkel blijft open tot iedereen koos, op Volgende tikte of zijn nummer koos', () => {
  let now = 3_000_000; const s = groep(['Nina', 'Samir', 'Eva']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'winkel', now);
  s.spelers[0].munten = 20; s.spelers[2].munten = 1; s.winkel.keuzes.p0 = ['trakteer', 'slot', 'toeter']; s.winkel.keuzes.p1 = ['song', 'hat', 'toeter']; s.spelers[1].munten = 20;
  assert.ok(spel.act(s, 'p0', { soort: 'koop', item: 'trakteer' }, now).ok);
  assert.deepEqual([s.spelers[0].munten, s.spelers[2].munten], [15, 6]);
  assert.equal(s.fase, 'winkel', 'Samir en Eva kozen nog niet');
  assert.ok(spel.act(s, 'p2', { soort: 'volgende' }, now).ok, 'Eva wil niets kopen');
  assert.ok(spel.act(s, 'p1', { soort: 'koop', item: 'song' }, now).ok);
  assert.equal(s.fase, 'winkel', 'Samir kiest nog zijn nummer');
  assert.ok(spel.act(s, 'p1', { soort: 'kies', n: spel.view(s, now, 'p1').winkel.aanbod[0].n }, now).ok);
  assert.equal(s.fase, 'muziek', 'iedereen is klaar: door naar de vragen');
  // Wie niet verbonden is, houdt de winkel niet op.
  const s2 = groep(['Nina', 'Samir']); spel.act(s2, 'p0', { soort: 'start', tempo: 'echt' }, now);
  const t2 = totFase(s2, 'winkel', now);
  assert.ok(spel.act(s2, 'p0', { soort: 'koop', item: 'hat' }, t2, new Set(['p0'])).ok);
  assert.equal(s2.fase, 'muziek');
});

test('volgende: tikt iedereen die verbonden is erop, dan gaat het spel meteen door; de starter speelt de muziek als niemand koos', () => {
  let now = 4_000_000; const s = groep(['Nina', 'Samir']);
  assert.equal(spel.act(s, 'p0', { soort: 'volgende' }, now).ok, false, 'in de lobby valt niets over te slaan');
  spel.act(s, 'p1', { soort: 'start', tempo: 'echt' }, now);
  assert.equal(s.muziek.speler, 'p1', 'niemand koos de boombox: de starter speelt de muziek');
  assert.equal(s.fase, 'wstem');
  spel.act(s, 'p0', { soort: 'stem', keuze: 'mix' }, now);
  assert.ok(spel.act(s, 'p0', { soort: 'volgende' }, now + 1000).ok);
  assert.equal(s.fase, 'wstem', 'één van de twee is niet genoeg');
  assert.deepEqual(spel.view(s, now, 'p0').verder, ['p0']);
  spel.act(s, 'p1', { soort: 'volgende' }, now + 2000);
  assert.equal(s.fase, 'pak'); assert.equal(s.blok.titel, 'Joggen · huppelen · de beer'); assert.deepEqual(s.verder, []);
  // Ook spullen pakken en het blok zelf; alleen wie verbonden is telt mee.
  spel.act(s, 'p0', { soort: 'volgende' }, now + 3000);
  assert.ok(spel.rondeCheck(s, now + 3000, new Set(['p0']))); assert.equal(s.fase, 'warmup');
  assert.ok(s.klok < 5, 'de klok telt alleen de tijd die echt is gebruikt');
  // Een oefenblok eindigt eerder als iedereen op Klaar tikt. Eén tik is niet genoeg, ook niet als de ander niet verbonden is:
  // een telefoon die tijdens het oefenen in slaap valt, mag het blok niet voor de groep beëindigen.
  assert.ok(spel.act(s, 'p0', { soort: 'volgende' }, now + 4000, new Set(['p0'])).ok);
  assert.equal(spel.rondeCheck(s, now + 4000, new Set(['p0'])), false); assert.equal(s.fase, 'warmup');
  assert.ok(spel.act(s, 'p1', { soort: 'volgende' }, now + 5000, new Set(['p0', 'p1'])).ok);
  assert.equal(s.fase, 'muziek', 'iedereen klaar: door naar de vragen');
  assert.ok(s.klok < 10, 'de training wordt korter: alleen de gebruikte tijd telt');
  now += 5000;
  spel.act(s, 'p0', { soort: 'volgende' }, now); spel.act(s, 'p1', { soort: 'klaar' }, now);
  assert.equal(s.fase, 'stem', 'in een vragenronde werkt Volgende als Klaar');
  // In de snelle proefronde mag een oefenblok wel worden overgeslagen.
  const d = groep(['Nina']); spel.act(d, 'p0', { soort: 'start', tempo: 'demo' }, now);
  now = totFase(d, 'warmup', now);
  assert.ok(spel.act(d, 'p0', { soort: 'volgende' }, now).ok); assert.equal(d.fase, 'muziek');
});

test('klaar tijdens het oefenen: meer dan de helft van de groep moet tikken, en iedereen die verbonden is', () => {
  let now = 5_000_000; const s = groep(['Nina', 'Samir', 'Eva', 'Joost']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'set', now);
  const aan = new Set(['p0', 'p1']); // de telefoons van Eva en Joost slapen
  spel.act(s, 'p0', { soort: 'volgende' }, now, aan); spel.act(s, 'p1', { soort: 'volgende' }, now, aan);
  assert.equal(s.fase, 'set', 'twee van de vier is niet meer dan de helft');
  spel.act(s, 'p2', { soort: 'volgende' }, now, new Set(['p0', 'p1', 'p2', 'p3']));
  assert.equal(s.fase, 'set', 'Joost is verbonden en nog bezig');
  assert.equal(spel.rondeCheck(s, now, new Set(['p0', 'p1', 'p2'])), true, 'Joost valt weg: drie van de vier is genoeg');
  assert.equal(s.fase, 'winkel');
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

test('muziek bij de vragen: het nummer loopt door, klinkt opnieuw als het uit is, en de tijd kapt de ronde af', () => {
  let now = 6_000_000; const s = groep(['Nina', 'Samir']);
  spel.act(s, 'p0', { soort: 'boombox', aan: true }, now);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'warmup', now);
  spel.act(s, 'p0', { soort: 'liedklaar', n: s.muziek.huidig }, now); // tweede nummer in dit blok
  now = totFase(s, 'muziek', now);
  const lied = s.muziek.huidig;
  // Het nummer is uit terwijl de vragen open staan: het klinkt opnieuw vanaf het midden, er komt geen nieuw nummer bij.
  assert.equal(spel.act(s, 'p1', { soort: 'liedklaar', n: lied }, now).ok, true); assert.equal(s.frag.heel, true, 'alleen de boomboxtelefoon telt');
  now += 30_000; spel.act(s, 'p0', { soort: 'liedklaar', n: lied }, now);
  let v = spel.view(s, now, 'p0');
  assert.deepEqual([s.muziek.huidig, s.muziek.blok.length, v.muziek.n, v.muziek.fragment, v.muziek.start], [lied, 2, lied, true, now]);
  assert.equal(spel.act(s, 'p0', { soort: 'fragment', li: 0 }, now).ok, false, 'los een fragment aanvragen bestaat niet meer');
  // Minder dan vijf seconden over: iedereen klaar sluit de ronde, er komt geen tweede nummer meer.
  now = s.eindigt - 4000;
  for (const p of s.spelers) spel.act(s, p.id, { soort: 'klaar', beurt: v.beurt }, now);
  assert.equal(s.fase, 'stem');
  // Loopt de tijd af terwijl iemand nog bezig is, dan stopt de ronde ook.
  now = totFase(s, 'muziek', now); assert.equal(s.ronde.delen, 1);
  assert.equal(spel.nextDeadline(s), s.eindigt, 'de wekker staat op het einde van de ronde');
  now = s.eindigt; spel.advance(s, now); assert.equal(s.fase, 'stem');
});

test('winkel: is het nummer uit, dan klinkt het opnieuw en loopt het door in de vragen', () => {
  let now = 6_500_000; const s = groep(['Nina']);
  spel.act(s, 'p0', { soort: 'boombox', aan: true }, now);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'winkel', now);
  const lied = s.muziek.huidig, blok = s.muziek.blok.length;
  let v = spel.view(s, now, 'p0'); assert.deepEqual([v.muziek.n, v.muziek.fragment], [lied, false]);
  now += 5000; spel.act(s, 'p0', { soort: 'liedklaar', n: lied }, now); const start = now;
  v = spel.view(s, now, 'p0'); assert.deepEqual([s.muziek.blok.length, v.muziek.n, v.muziek.fragment, v.muziek.start], [blok, lied, true, start]);
  now = totFase(s, 'muziek', now);
  v = spel.view(s, now, 'p0'); assert.deepEqual([s.ronde.liedjes, v.muziek.n, v.muziek.fragment, v.muziek.start], [[lied], lied, true, start], 'het begint niet nóg een keer opnieuw');
});

test('er is de hele training muziek: van Start tot en met de uitslag, ook als een nummer afloopt', () => {
  let now = 6_800_000; const s = groep(['Nina', 'Samir']), fases = new Set();
  spel.act(s, 'p0', { soort: 'boombox', aan: true }, now);
  assert.equal(spel.view(s, now, 'p0').muziek.n, undefined, 'in de lobby nog niet');
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  const eerste = s.muziek.huidig; assert.ok(eerste != null, 'het eerste nummer begint bij Start');
  while (s.fase !== 'klaar') {
    const v = spel.view(s, now, 'p0'); fases.add(s.fase);
    assert.ok(v.muziek.n != null, 'geen muziek in fase ' + s.fase);
    if (s.fase === 'warmup') assert.equal(s.muziek.blok[0], eerste, 'het nummer van Start loopt door in de warming-up');
    // Elke tien seconden is het nummer "uit": er moet meteen weer iets klinken, zonder dat de klok verandert.
    if (now % 10_000 === 0) { const eind = s.eindigt; spel.act(s, 'p0', { soort: 'liedklaar', n: v.muziek.n }, now); assert.equal(s.eindigt, eind); assert.ok(spel.view(s, now, 'p0').muziek.n != null, 'stil na een afgelopen nummer in fase ' + s.fase); }
    if (s.stem) for (const p of s.spelers) spel.act(s, p.id, { soort: 'stem', keuze: s.stem.opties[0] }, now);
    now += 1000; spel.advance(s, now);
  }
  assert.deepEqual([...fases].sort(), ['dank', 'finale', 'muziek', 'pak', 'set', 'slot', 'stem', 'warmup', 'winkel', 'wstem']);
  assert.ok(spel.view(s, now, 'p0').muziek.n != null, 'bij de uitslag klinkt het laatste nummer nog');
  assert.equal(spel.view(s, now + 121_000, 'p0').muziek.n, undefined, 'wie de uitslag later opent, krijgt geen muziek meer');
});

test('elk oefenblok heeft een zin in gewone taal, en die gaat mee naar de telefoon', () => {
  for (const x of [...I.WARMUPS, ...Object.values(I.SETS).flat(), ...Object.values(I.FINALES)]) assert.ok(x.hoe && x.hoe.length > 20, (x.label || x.name) + ' mist uitleg');
  let now = 1_000_000; const s = groep();
  assert.ok(spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now).ok);
  while (s.fase !== 'pak') { now = s.eindigt; spel.advance(s, now); }
  const b = spel.view(s, now, 'p0').blok;
  assert.equal(b.hoe, I.WARMUPS.find(w => w.label === b.titel).hoe);
});

test('kettlebell-warming-up: twee rondes van vier oefeningen, elk 30 seconden, samen precies de warming-up', () => {
  let now = 1_000_000; const s = groep();
  assert.ok(spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now).ok);
  for (const p of s.spelers) assert.ok(spel.act(s, p.id, { soort: 'stem', keuze: 'kb' }, now).ok);
  now = totFase(s, 'warmup', now);
  const b = spel.view(s, now, 'p0').blok;
  assert.equal(b.titel, 'Kettlebell-warming-up');
  assert.equal(b.seg.length, 8);
  assert.ok(b.seg.every(x => x[1] === 30 && !x[2]));
  assert.equal(b.seg.reduce((a, x) => a + x[1], 0), I.PLAN.warmup);
  assert.deepEqual(b.seg.slice(0, 4).map(x => x[0]), ['Ronde 1 van 2 · Swing', 'Ronde 1 van 2 · Push press', 'Ronde 1 van 2 · Squat', 'Ronde 1 van 2 · Dynamic row']);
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

test('sets: elke zwaarte heeft zijn vorm, hoe zwaarder hoe minder oefeningen, en elke set duurt precies 5 minuten', () => {
  // zwaarte -> [oefeningen, werkstukken, seconden per werkstuk]
  const vorm = { 1: [4, 8, 30], 2: [3, 6, 45], 3: [2, 6, 40], 4: [2, 10, 20] };
  const alle = Object.values(I.SETS).flat(); assert.equal(alle.length, 12);
  for (const d of alle) {
    const seg = I.segmenten(d.r, d.label, d.oef), werk = seg.filter(x => !x[2]), [oef, stukken, sec] = vorm[d.int];
    assert.equal(seg.reduce((a, x) => a + x[1], 0), I.PLAN.set, d.label + ' duurt geen 5 minuten');
    assert.equal(d.label, d.oef.slice(0, 2).join(' · '));
    // Kettlebell lopen heeft een eigen vorm, op verzoek van Martijn: 1 minuut lopen en 30 seconden oefenen, om de beurt.
    if (d.k === 's8') {
      assert.equal(d.int, 2); assert.ok(d.arm);
      assert.deepEqual(werk, [['Kettlebell lopen', 60], ['Push press', 30], ['Racked lopen', 60], ['Lunge met kettlebell', 30], ['Kettlebell lopen', 60], ['Push press', 30]]);
      continue;
    }
    // De Tabata's in ronde 3 hebben drie oefeningen om de beurt, op verzoek van Martijn.
    assert.equal(d.oef.length, ['s7', 's9'].includes(d.k) ? 3 : oef, d.label); assert.equal(werk.length, stukken, d.label);
    assert.ok(werk.every(x => x[1] === sec), d.label);
    // Elke oefening komt even vaak aan de beurt.
    for (const o of d.oef) assert.ok(Math.abs(werk.filter(x => x[0].endsWith(o)).length - stukken / d.oef.length) < 1, d.label + ': ' + o);
  }
  // Geen twee Tabata's achter elkaar: die staan alleen in ronde 3.
  assert.ok([...I.SETS[1], ...I.SETS[2]].every(d => d.r !== 'tabata'));
  // Richtgetal bij de krachtsets met stang of kettlebell in rondes; niet bij de rest.
  for (const d of alle) assert.equal(/Richtgetal: ongeveer 1[02] keer/.test(d.hoe), ['s1', 's2', 's4', 's5', 's10'].includes(d.k), d.label);
  assert.equal(I.MAX_ZWAARTE, 1 + Math.max(...I.SETS[1].map(d => d.int)) + Math.max(...I.SETS[2].map(d => d.int)) + Math.max(...I.SETS[3].map(d => d.int)) + Math.max(...Object.values(I.FINALES).map(f => f.int)));
  assert.deepEqual(I.segmenten('r4', '', ['A', 'B', 'C', 'D']).slice(6, 10), [['Ronde 1 van 2 · D', 30], ['Rust', 30, 1], ['Ronde 2 van 2 · A', 30], ['Wissel', 5, 1]]);
  assert.deepEqual(I.segmenten('om3', '', ['A', 'B']).slice(-2), [['Ronde 3 van 3 · B', 40], ['Rust', 10, 1]]);
  // De telefoon krijgt de wisselklok van de gekozen set.
  let now = 1_000_000; const s = groep();
  assert.ok(spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now).ok);
  while (s.fase !== 'set') { if (s.stem) for (const p of s.spelers) spel.act(s, p.id, { soort: 'stem', keuze: s.stem.opties[0] }, now); now += 1000; spel.advance(s, now); }
  const b = spel.view(s, now, 'p0').blok, d = alle.find(x => x.k === b.k);
  assert.deepEqual(b.seg, I.segmenten(d.r, d.label, d.oef)); assert.match(b.seg[0][0], /^Ronde 1 van 2 · /);
});

test('alle finales hebben vaste wissels en duren precies 10 minuten; de Kettlebellknaller heeft 2 rondes van 4 × 45 s', () => {
  for (const f of ['F1', 'F2', 'F3', 'F4']) assert.equal(I.segmenten(I.FINALES[f].r, I.FINALES[f].name).reduce((a, x) => a + x[1], 0), I.PLAN.finale, I.FINALES[f].name);
  const seg = I.segmenten('f2', 'Kettlebellknaller'), werk = seg.filter(x => !x[2]);
  assert.equal(werk.length, 8); assert.ok(werk.every(x => x[1] === 45));
  assert.deepEqual(seg.slice(0, 2), [['Ronde 1 van 2 · Swing', 45], ['Wissel', 15, 1]]);
  assert.deepEqual(seg.slice(7, 10), [['Wissel', 15, 1], ['Rust tussen de rondes', 60, 1], ['Ronde 2 van 2 · Swing', 45]]);
  // De vloer is van jou: trap op, trap af. Vier rondes van 20, 30, 40 en 30 seconden per oefening.
  const trap = I.segmenten('f4', 'De vloer is van jou').filter(x => !x[2]);
  assert.deepEqual(trap.map(x => x[1]), [20, 20, 20, 20, 30, 30, 30, 30, 40, 40, 40, 40, 30, 30, 30, 30]);
  assert.equal(trap[4][0], 'Ronde 2 van 4 · Squat');
});

test('geen dubbel werk: de groep krijgt geen finale met twee of meer oefeningen die ze die training al deed', () => {
  // Loop elke route over de kaart, op elke dag: A-rij, B-rij, C-rij, en kijk welke twee finales de groep dan kan kiezen.
  let routes = 0, geruild = 0;
  for (let d = 1; d <= 28; d++) for (const a of [1, 2, 3, 4]) for (const b of I.NEXT['Q2' + a]) for (const c of I.NEXT['Q3' + b[1]]) {
    const dag = '2026-12-' + String(d).padStart(2, '0'), s = spel.nieuw(dag + '-13', dag); let now = 1_000_000;
    ['Nina', 'Samir'].forEach((naam, i) => spel.join(s, { id: 'p' + i, naam, av: {} }));
    spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
    const voor = JSON.stringify(s.kaart.exits), wil = ['A' + a, b, c];
    while (!(s.stem && s.stem.soort === 'finale')) {
      if (s.stem) { const k = s.stem.opties.find(o => wil.includes(o)) ?? s.stem.opties[0]; for (const p of s.spelers) spel.act(s, p.id, { soort: 'stem', keuze: k }, now); }
      now += 1000; spel.advance(s, now);
    }
    assert.deepEqual(s.gelopen.filter(id => I.soort(id) === 'set'), wil);
    const labels = wil.map(id => s.kaart.sets[id].label), keuze = spel.view(s, now, 'p0').stem.opties;
    assert.equal(keuze.length, 2); assert.deepEqual(Object.values(s.kaart.exits).sort(), ['F1', 'F2', 'F3', 'F4']);
    for (const o of keuze) assert.ok(I.dubbel(o.f, labels) < 2, `${dag} ${labels.join(' → ')}: ${o.name} herhaalt ${I.dubbel(o.f, labels)} oefeningen`);
    if (labels.some(l => /Schaatssprongen/.test(l))) assert.ok(!keuze.some(o => o.f === 'F3'), 'na schaatssprongen en plank shoulder taps geen springfabriek');
    // Er wordt alleen geruild waar het nodig is: als een van de twee finales van deze rij twee of meer oefeningen zou herhalen.
    const was = JSON.parse(voor), nodig = I.NEXT['L' + c[1]].some(e => I.dubbel(was[e], labels) >= 2);
    assert.equal(JSON.stringify(s.kaart.exits) !== voor, nodig, `${dag} ${labels.join(' → ')}: ruilen ${nodig ? 'was nodig' : 'was niet nodig'}`);
    routes++; if (nodig) geruild++;
  }
  assert.equal(routes, 28 * 16); assert.ok(geruild > 0 && geruild < routes, 'soms ruilen, niet altijd: ' + geruild + ' van ' + routes);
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
  // Nina's telefoon blijft verbonden; tien minuten lang tikt niemand (finale).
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

// ---------- Uit de onafhankelijke review van 10 december ----------
const minuten = n => n * 60_000;
function kamerMet(key, opties = {}) {
  const t = { now: 9_000_000, record: undefined };
  const storage = { save: async r => { t.record = structuredClone(r); } };
  const maak = () => new Kamer({ key, record: t.record && structuredClone(t.record), storage, now: () => t.now, ...opties });
  t.kamer = maak(); t.herstart = () => { t.kamer = maak(); };
  t.post = (pad, body, cookie) => t.kamer.fetch(new Request('http://x/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }), pad);
  t.koek = async (naam, cookie) => (await t.post('join', { naam }, cookie)).headers.get('set-cookie').split(';')[0];
  t.stroom = async cookie => { const r = await t.kamer.fetch(new Request('http://x/events', { headers: { cookie } }), 'events'), lezer = r.body.getReader(); await lezer.read(); return lezer; };
  t.rust = () => new Promise(r => setImmediate(r));
  return t;
}

test('dubbel tikken: een tik die bij de vorige fase of vragenronde hoorde, telt niet voor de volgende', () => {
  let now = 1_000_000; const s = groep(['Nina']), aan = new Set(['p0']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  now = totFase(s, 'muziek', now);
  let beurt = spel.view(s, now, 'p0').beurt;
  assert.ok(spel.act(s, 'p0', { soort: 'klaar', beurt }, now, aan).ok);
  assert.equal(s.fase, 'stem');
  const twee = spel.act(s, 'p0', { soort: 'klaar', beurt }, now, aan);
  assert.equal(twee.ok, false); assert.equal(twee.message, '', 'de tweede tik vervalt zonder melding');
  assert.equal(s.fase, 'stem', 'de stemming wordt niet overgeslagen');
  assert.equal(spel.act(s, 'p0', { soort: 'antwoord', nr: 0, keuze: 0, beurt }, now).ok, false, 'een antwoord voor de vorige ronde telt niet');
  // Slotronde: de tweede tik slaat het volgende nummer niet over.
  now = totFase(s, 'slot', now);
  beurt = spel.view(s, now, 'p0').beurt; const eerste = s.ronde.liedjes[0];
  assert.ok(spel.act(s, 'p0', { soort: 'klaar', beurt }, now, aan).ok);
  const tweede = s.ronde.liedjes[0]; assert.notEqual(tweede, eerste);
  assert.equal(spel.act(s, 'p0', { soort: 'klaar', beurt }, now, aan).ok, false);
  assert.equal(s.ronde.liedjes[0], tweede); assert.equal(s.ronde.per.p0.klaar, false);
  // Een telefoon met een oudere versie stuurt geen beurt mee en werkt zoals voorheen.
  assert.ok(spel.act(s, 'p0', { soort: 'klaar' }, now, aan).ok);
});

test('de hele training past binnen 43 minuten: de slotronde wordt zo nodig korter, maar nooit korter dan 2 minuten', () => {
  const totFinaleEinde = (vlot = 0) => {
    let now = 1_000_000; const begin = now, s = groep();
    spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
    now = totFase(s, 'finale', now);
    s.slotBonus += 600; s.begin += vlot; // veel verdiend; vlot = zoveel later begonnen, alsof de groep sneller door de rondes ging
    const munten = s.spelers.reduce((a, p) => a + p.munten, 0);
    now = s.eindigt; spel.advance(s, now);
    assert.equal(s.fase, 'slot');
    return { s, duur: (s.eindigt - begin - vlot) / 1000, munten, over: s.spelers.reduce((a, p) => a + p.munten, 0) };
  };
  const vol = totFinaleEinde();
  assert.equal(vol.duur, I.MAX_TRAINING, 'alle tijdvakken vol benut: precies 43 minuten');
  assert.ok(vol.s.faseDuur >= I.SLOT_BASIS && vol.s.slotKort > 0);
  assert.equal(vol.s.pot, 0); assert.equal(vol.over, vol.munten, 'munten kopen geen tijd waar geen ruimte voor is');
  assert.equal(spel.view(vol.s, vol.s.faseStart, 'p0').slot, vol.s.faseDuur, 'het scherm toont de werkelijke slotronde');
  const laat = totFinaleEinde(-minuten(10));
  assert.equal(laat.s.faseDuur, I.SLOT_BASIS, 'ook als het uur al om is: 2 minuten slotronde');
  const vlot = totFinaleEinde(minuten(15));
  assert.equal(vlot.s.slotKort, 0); assert.ok(vlot.s.faseDuur > I.SLOT_BASIS + 600, 'een vlotte groep krijgt alles wat ze verdiende');
});

test('een stem die na de deadline binnenkomt, telt niet meer mee', async () => {
  const t = kamerMet('2026-12-10-11'), nina = await t.koek('Nina');
  await t.post('act', { soort: 'start', tempo: 'echt' }, nina);
  assert.equal(t.kamer.state.fase, 'wstem');
  // Het verzoek begint vóór de deadline, maar de inhoud komt pas een seconde erna binnen.
  const traag = { method: 'POST', url: 'http://x/act', headers: new Headers({ 'content-type': 'application/json', cookie: nina }), text: async () => { t.now += I.PLAN.wstem * 1000 + 1000; return JSON.stringify({ soort: 'stem', keuze: 'wac' }); } };
  t.now += 100;
  const r = await t.kamer.fetch(traag, 'act');
  assert.equal(r.status, 409); assert.equal(t.kamer.state.fase, 'pak');
});

test('na afloop begint dezelfde telefoon op hetzelfde tijdslot een nieuwe training', async () => {
  const t = kamerMet('2026-12-10-13'), nina = await t.koek('Nina');
  await t.post('act', { soort: 'start', tempo: 'demo' }, nina);
  t.now += minuten(30); await t.kamer.tick();
  assert.equal(t.kamer.state.fase, 'klaar');
  const opnieuw = await t.koek('Nina', nina);
  assert.notEqual(opnieuw, nina, 'een nieuwe deelname, niet de oude uitslag');
  assert.equal(t.kamer.state.fase, 'lobby'); assert.deepEqual(t.kamer.state.spelers.map(p => p.naam), ['Nina']);
});

test('na een herstart van de server wist een nieuwkomer de lopende training niet', async () => {
  const t = kamerMet('2026-12-10-15'), nina = await t.koek('Nina');
  await t.post('act', { soort: 'start', tempo: 'echt' }, nina);
  await t.stroom(nina);
  // Tien minuten trainen: niemand tikt, de telefoon blijft verbonden en krijgt elke 15 seconden een ping.
  for (let i = 0; i < 80; i++) { t.now += 15_000; await t.kamer.tick(); t.kamer.ping(); await t.rust(); }
  t.herstart(); // alle verbindingen zijn weg; de telefoons melden zich pas over een paar seconden weer
  t.now += 2000;
  assert.equal((await t.post('join', { naam: 'Samir' })).status, 200);
  assert.deepEqual(t.kamer.state.spelers.map(p => p.naam), ['Nina', 'Samir'], 'de laatkomer haakt aan');
  assert.notEqual(t.kamer.state.fase, 'lobby');
  // Echt verlaten: tien minuten niemand verbonden en niets gebeurd.
  t.herstart(); t.now += minuten(11);
  assert.equal((await t.post('join', { naam: 'Eva' })).status, 200);
  assert.deepEqual(t.kamer.state.spelers.map(p => p.naam), ['Eva']);
});

test('alleen een echte training komt in de vergelijking met andere groepen', async () => {
  const gemeld = [], klassement = { lijst: async () => [{ key: 'oud', naam: 'Oude proef', n: 4, pts: 9 }, { key: 'a', naam: 'Echte groep', n: 4, pts: 7, echt: true }], meld: async r => { gemeld.push(r); } };
  for (const [key, tempo] of [['2026-12-10-16', 'demo'], ['test-abc', 'echt'], ['2026-12-10-10', 'echt']]) {
    const t = kamerMet(key, { klassement }), nina = await t.koek('Nina');
    assert.deepEqual(t.kamer.state.anderen.map(g => g.naam), ['Echte groep'], 'uitslagen van vóór deze regel tellen niet mee');
    await t.post('act', { soort: 'start', tempo }, nina);
    t.now += minuten(70); await t.kamer.tick();
    assert.equal(t.kamer.state.fase, 'klaar');
  }
  assert.deepEqual(gemeld.map(r => [r.key, r.echt]), [['2026-12-10-10', true]]);
});

test('uitslag over groepen en personen: de punten per speler gaan mee, en de spelers van andere groepen pas bij de uitslag', async () => {
  const ander = { key: 'a', naam: 'Echte groep', n: 3, pts: 7, zwaarte: .5, echt: true, spelers: [{ naam: 'Bo', punten: 12 }, { naam: 'Cas', punten: 6 }, { naam: 'Dee', punten: 3 }] };
  const gemeld = [], klassement = { lijst: async () => [ander], meld: async r => { gemeld.push(r); } };
  const t = kamerMet('2026-12-10-11', { klassement }), nina = await t.koek('Nina');
  assert.equal(spel.view(t.kamer.state, t.now, null).anderen[0].spelers, undefined, 'tijdens de training gaan de namen van andere groepen niet mee');
  assert.equal(spel.view(t.kamer.state, t.now, null).anderen[0].pts, 7);
  await t.post('act', { soort: 'start', tempo: 'echt' }, nina);
  t.now += minuten(70); await t.kamer.tick();
  const v = spel.view(t.kamer.state, t.now, null);
  assert.equal(v.fase, 'klaar'); assert.deepEqual(v.anderen[0].spelers.map(p => p.naam), ['Bo', 'Cas', 'Dee']);
  assert.deepEqual(gemeld[0].spelers, [{ naam: 'Nina', punten: 0 }], 'de eigen uitslag bewaart de punten per speler');
});

test('proefgroep: te kiezen bij de groepstijden, heeft een eigen naam en telt niet mee in de vergelijking', async () => {
  const { KEY_RE } = await import('../../apps/server/kamer.mjs');
  assert.ok(KEY_RE.test('test-proefgroep'));
  const gemeld = [], klassement = { lijst: async () => [], meld: async r => { gemeld.push(r); } };
  const t = kamerMet('test-proefgroep', { klassement }), nina = await t.koek('Nina');
  assert.equal(t.kamer.state.naam, 'De Proefgroep');
  await t.post('act', { soort: 'start', tempo: 'echt' }, nina);
  t.now += minuten(70); await t.kamer.tick();
  assert.equal(t.kamer.state.fase, 'klaar');
  assert.deepEqual(gemeld, []);
});
