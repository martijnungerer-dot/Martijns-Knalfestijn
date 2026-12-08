// Het Knalfeest met meerdere telefoons: spelregels (met een nagemaakte klok) en de server via HTTP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as spel from '../../packages/game/spel.mjs';
import * as I from '../../packages/game/inhoud.mjs';
import { createSpel } from '../../apps/server/spelserver.mjs';
import { koppel } from '../../apps/server/muziek.mjs';

const bank = JSON.parse(readFileSync(new URL('../../content/muziekvragen.json', import.meta.url), 'utf8'));
spel.gebruikBank(bank);

function groep(namen = ['Nina', 'Samir', 'Eva']) {
  const s = spel.nieuw('2026-12-09-13', '2026-12-09');
  namen.forEach((naam, i) => assert.ok(spel.join(s, { id: 'p' + i, naam, av: {} }).ok));
  return s;
}
// Het juiste antwoord op de vraag die deze speler nu ziet.
function juist(s, pid, now) {
  const q = spel.view(s, now, pid).ronde.vraag, song = bank.songs.find(x => x.playlist_position === s.ronde.liedjes[q.li]);
  const bq = song.questions.find(x => x.question === q.tekst);
  return { nr: q.nr, qi: q.qi, keuze: q.opties.indexOf(bq.options.find(o => o.id === bq.correct_option_id).text) };
}

test('een hele training: fases, punten, slotronde en klok', () => {
  for (const tempo of ['echt', 'demo']) {
    let now = 1_000_000; const s = groep(), fases = [];
    assert.ok(spel.act(s, 'p0', { soort: 'start', tempo }, now).ok);
    for (let i = 0; s.fase !== 'klaar' && i < 6000; i++) {
      if (fases.at(-1) !== s.fase) fases.push(s.fase);
      if (s.stem) for (const p of s.spelers) spel.act(s, p.id, { soort: 'stem', keuze: s.stem.opties.at(-1) }, now);
      if (s.ronde) {
        // p0 alles goed; p1 fout op de derde vraag en speelt door; p2 antwoordt niet
        for (const pid of ['p0', 'p1']) {
          if (!spel.view(s, now, pid).ronde?.vraag) continue;
          const a = juist(s, pid, now), mis = pid === 'p1' && a.qi === 2;
          const r = spel.act(s, pid, { soort: 'antwoord', nr: a.nr, keuze: mis ? (a.keuze + 1) % 3 : a.keuze }, now);
          assert.equal(r.goed, !mis);
          if (s.fase === 'klaar') break;
        }
        now += 2000;
      } else now += 1000;
      spel.advance(s, now);
    }
    assert.equal([...fases, s.fase].join('>'), 'wstem>pak>warmup>muziek>stem>pak>set>winkel>muziek>stem>pak>set>muziek>stem>pak>set>winkel>muziek>stem>pak>finale>slot>dank>klaar');
    const [a, b, c] = s.spelers;
    assert.equal(c.punten, 0);
    assert.equal(a.winst, 4, 'de langste reeks wint elke muziekronde');
    assert.ok(a.punten > b.punten && b.punten > 0, 'doorspelen na een fout levert nog punten op');
    const slot = spel.view(s, now, 'p0').slot;
    assert.ok(slot >= 120 && slot <= 120 + 240 + 60, 'slotronde tussen 2 en 7 minuten');
    assert.ok(Math.abs(s.klok - (47 * 60 + 4 * 20 + slot)) < 2, `klok ${s.klok} klopt met 48:20 plus de slotronde`);
    assert.equal(s.keuzes.length, 5);
  }
});

test('muziekronde: reeks stopt bij de eerste fout, daarna 1 punt per goed antwoord', () => {
  let now = 5_000_000; const s = groep(['Nina', 'Samir']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  while (s.fase !== 'muziek') { now += 1000; spel.advance(s, now); }
  for (let q = 0; q < 8; q++) {
    const a = juist(s, 'p0', now), mis = q === 4;
    const r = spel.act(s, 'p0', { soort: 'antwoord', nr: a.nr, keuze: mis ? (a.keuze + 1) % 3 : a.keuze }, now);
    assert.equal(r.pt, mis ? 0 : q < 4 ? I.STAP_PUNTEN[q] : 1);
    assert.deepEqual(spel.act(s, 'p0', { soort: 'antwoord', nr: a.nr, keuze: a.keuze }, now).pt, r.pt, 'herhaald verzoek geeft dezelfde uitkomst');
  }
  const mijn = spel.view(s, now, 'p0').ronde.mijn;
  assert.deepEqual([mijn.reeks, mijn.klaar, mijn.punten], [4, true, 1 + 1 + 1 + 2 + 3]);
  assert.equal(s.fase, 'muziek', 'de ronde wacht op de andere speler');
  for (let q = 0; q < 8; q++) spel.act(s, 'p1', { soort: 'antwoord', ...juist(s, 'p1', now) }, now);
  assert.equal(s.fase, 'stem', 'iedereen klaar: de ronde stopt eerder');
  assert.equal(s.dubbel, 'p1');
  assert.equal(s.spelers[1].punten, 15);
  assert.equal(s.spelers[1].munten, 16 + I.MUNTEN_WINST);
});

test('twee nummers in een blok geven twee reeksen vragen; een veto haalt een nummer eruit', () => {
  let now = 7_000_000; const s = groep(['Nina', 'Samir']);
  spel.act(s, 'p0', { soort: 'boombox', aan: true }, now);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  while (s.fase !== 'warmup') { now += 1000; spel.advance(s, now); }
  const eerste = s.muziek.huidig;
  assert.ok(spel.act(s, 'p0', { soort: 'liedklaar', n: eerste }, now).ok); // het eerste nummer is afgelopen
  assert.notEqual(s.muziek.huidig, eerste);
  assert.equal(spel.view(s, now, 'p0').muziek.n, s.muziek.huidig, 'alleen de boomboxtelefoon krijgt het nummer');
  assert.equal(spel.view(s, now, 'p1').muziek.n, undefined);
  while (s.fase !== 'muziek') { now += 1000; spel.advance(s, now); }
  assert.deepEqual(s.ronde.liedjes, [s.muziek.huidig, eerste], 'het laatste nummer eerst');
  for (let q = 0; q < 16; q++) assert.ok(spel.act(s, 'p0', { soort: 'antwoord', ...juist(s, 'p0', now) }, now).goed);
  const mijn = spel.view(s, now, 'p0').ronde.mijn;
  assert.deepEqual([mijn.reeks, mijn.klaar, mijn.punten], [8, true, 30]);
  // Samir is niet verbonden: als Nina de enige verbonden speler is, stopt de ronde zodra zij klaar is.
  assert.equal(s.fase, 'muziek');
  assert.ok(spel.rondeCheck(s, now, new Set(['p0'])));
  assert.equal(s.fase, 'stem');
  // Veto tijdens het volgende blok: dat nummer komt niet in de vragen.
  while (s.fase !== 'set') { if (s.stem) spel.act(s, 'p0', { soort: 'stem', keuze: s.stem.opties[0] }, now); now += 1000; spel.advance(s, now); }
  s.spelers[0].items.veto = 1; const weg = s.muziek.huidig;
  assert.ok(spel.act(s, 'p0', { soort: 'veto' }, now).ok);
  assert.ok(!s.muziek.blok.includes(weg)); assert.equal(s.muziek.blok.length, 1);
});

test('stemmen: de dubbele stem beslist bij gelijke stand; onbekende keuze wordt geweigerd', () => {
  let now = 9_000_000; const s = groep(['Nina', 'Samir', 'Eva']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  while (s.fase !== 'muziek') { now += 1000; spel.advance(s, now); }
  spel.act(s, 'p2', { soort: 'antwoord', ...juist(s, 'p2', now) }, now); // Eva wint de ronde
  while (s.fase !== 'stem') { now += 1000; spel.advance(s, now); }
  assert.equal(s.dubbel, 'p2');
  const [x, y] = s.stem.opties;
  assert.equal(spel.act(s, 'p0', { soort: 'stem', keuze: 'Z9' }, now).ok, false);
  spel.act(s, 'p0', { soort: 'stem', keuze: x }, now); spel.act(s, 'p1', { soort: 'stem', keuze: x }, now); spel.act(s, 'p2', { soort: 'stem', keuze: y }, now);
  now = s.eindigt; spel.advance(s, now);
  assert.equal(s.cur, y, '2 tegen 2 na de dubbele stem: de keuze van de rondewinnaar wint');
});

test('winkel: één aankoop per bezoek, munten gaan eraf, wegstrepen werkt', () => {
  let now = 3_000_000; const s = groep(['Nina', 'Samir']);
  spel.act(s, 'p0', { soort: 'start', tempo: 'echt' }, now);
  while (s.fase !== 'winkel') {
    if (s.ronde) for (const pid of ['p0']) while (spel.view(s, now, pid).ronde?.vraag && s.fase === 'muziek') spel.act(s, pid, { soort: 'antwoord', ...juist(s, pid, now) }, now);
    now += 1000; spel.advance(s, now);
  }
  const p = s.spelers[0], voor = p.munten;
  assert.equal(spel.act(s, 'p1', { soort: 'koop', item: 'streep' }, now).code, 'munten');
  assert.ok(spel.act(s, 'p0', { soort: 'koop', item: 'streep' }, now).ok);
  assert.equal(p.munten, voor - 5);
  assert.equal(spel.act(s, 'p0', { soort: 'koop', item: 'hat' }, now).code, 'al_gekocht');
  while (s.fase !== 'muziek') { now += 1000; spel.advance(s, now); }
  const weg = spel.act(s, 'p0', { soort: 'streep' }, now).weg, a = juist(s, 'p0', now);
  assert.notEqual(weg, a.keuze, 'er wordt een fout antwoord weggestreept');
  assert.equal(spel.act(s, 'p0', { soort: 'antwoord', nr: a.nr, keuze: weg }, now).ok, false);
  assert.equal(p.items.streep, 0);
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
