// Spelregels van het Knalfeest voor een groep op meerdere telefoons.
// Zuivere functies op één toestand `s`; de tijd komt als invoer binnen. Geen netwerk, geen opslag.
import * as I from './inhoud.mjs';

let BANK = new Map(); // nummer -> { n, t, a, q: [[tekst, [A,B,C], indexGoed] × 8] }
// Neemt de vragenbank uit content/muziekvragen.json over.
export function gebruikBank(data) {
  BANK = new Map(data.songs.map(song => [song.playlist_position, {
    n: song.playlist_position, t: song.title, a: song.artist,
    q: [...song.questions].sort((x, y) => x.step - y.step).map(q => [q.question, q.options.map(o => o.text), q.options.findIndex(o => o.id === q.correct_option_id)]),
  }]));
}

const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fout = (status, code, message) => ({ ok: false, status, code, message });
const HOORBAAR = ['pak', 'warmup', 'set', 'finale'];
// Fases waarin het nummer van de vragen klinkt (of het nummer van de set opnieuw) en er geen nieuw nummer begint.
const STIL = ['winkel', 'muziek', 'stem', 'slot', 'dank'];
const OEFENEN = ['warmup', 'set', 'finale'];
const GEBONDEN = ['stem', 'antwoord', 'herkans', 'klaar', 'volgende', 'koop', 'kies'];
const AV_KEYS = ['type', 'body', 'skin', 'hair', 'shirt', 'head', 'headColor', 'held'];

// Alleen bekende eigenschappen van een poppetje, als korte tekst.
export function schoonAv(av) {
  const schoon = {};
  for (const k of AV_KEYS) if (typeof av?.[k] === 'string' && av[k].length <= 20) schoon[k] = av[k];
  return schoon;
}
// Sleutel waaronder een poppetje bij een naam wordt bewaard (hoofdletters en spaties maken niet uit).
export const naamSleutel = naam => String(naam ?? '').trim().replace(/\s+/g, ' ').slice(0, 16).toLowerCase();

export function nieuw(key, datum) {
  return {
    key, naam: I.groepsnaam(key), rev: 0, tempo: 'echt', fase: 'lobby',
    eindigt: null, faseStart: null, faseDuur: null, fasePlan: 0, klok: 0, gestart: null,
    spelers: [], kaart: I.indeling(datum), cur: 'S', gelopen: ['S'], keuzes: [],
    slotBonus: 0, pot: 0, leider: null, dubbel: null, laatste: null,
    muziek: { volgorde: [], gespeeld: [], wachtrij: [], blok: [], huidig: null, start: null, speler: null, fragment: false },
    ronde: null, stem: null, winkel: null, blok: null, anderen: [],
  };
}

const duur = (s, k) => (s.tempo === 'demo' ? I.DEMO : I.PLAN)[k];
const speler = (s, id) => s.spelers.find(p => p.id === id);

// Sluit de lopende fase af op tijdstip t en start de volgende. plan = seconden op de trainingsklok.
function zetFase(s, fase, t, sec, plan = sec) {
  if (s.faseDuur) s.klok += s.fasePlan * Math.min(1, Math.max(0, (t - s.faseStart) / (s.faseDuur * 1000)));
  s.fase = fase; s.faseStart = t; s.faseDuur = sec ?? null; s.fasePlan = sec ? plan : 0;
  s.verder = []; // wie in deze fase op "Volgende" tikte
  s.beurt = (s.beurt ?? 0) + 1; // elke fase en elke vragenronde heeft een eigen nummer: een tik voor de vorige telt niet voor deze
  s.eindigt = sec ? t + sec * 1000 : null;
}

function volgendLied(s, t) {
  const m = s.muziek;
  let n = m.wachtrij.shift();
  if (n == null) {
    if (m.volgorde.every(x => m.gespeeld.includes(x))) m.gespeeld = [];
    n = m.volgorde.find(x => !m.gespeeld.includes(x));
  }
  m.huidig = n ?? null; m.start = t; m.fragment = false;
  if (n != null) { m.gespeeld.push(n); m.blok.push(n); }
}

// Per speler de acht vragen over het nummer. Per vraag de eigen volgorde van antwoorden, de gekozen antwoorden en de stand:
// open · goed (in één keer) · her (goed bij de herkansing) · fout (twee keer mis) · item (gekochte extra herkansing).
const nieuwPer = () => ({ v: Array.from({ length: 8 }, () => ({ volg: shuffle([0, 1, 2]), t: [], s: 'open' })), pt: 0, mu: 0, at: null, klaar: false });
// Een vragenronde gaat over één nummer tegelijk (deel x van y). Je bladert vrij door de acht vragen en mag elke vraag één keer herkansen.
// Het nummer van de vragen klinkt zolang ze open staan: heel = het loopt gewoon door waar het was, anders begint het in het midden.
function nieuweRonde(s, soort, n, t, { deel = 1, delen = 1, heel = false, start = t } = {}) {
  const per = {};
  for (const p of s.spelers) per[p.id] = nieuwPer();
  s.ronde = { soort, liedjes: [n], per, deel, delen };
  s.beurt = (s.beurt ?? 0) + 1;
  s.frag = { n, start, heel };
}

// Sluit de vragen over één nummer af: punten en munten bijschrijven, en onthouden voor de rondewinst.
function scoreDeel(s) {
  const per = s.ronde.per, tot = (s.rondeTot ??= {});
  for (const p of s.spelers) {
    const r = per[p.id]; if (!r) continue;
    p.punten += r.pt; p.munten += r.mu;
    if (r.pt > 0) { const x = (tot[p.id] ??= { pt: 0, at: 0 }); x.pt += r.pt; x.at = r.at; }
  }
  s.ronde = null;
}
// Muziekronde: elk nummer krijgt een eerlijk deel van de tijd die er nog is. Is die om, dan volgen de vragen over het
// nummer daarvoor, ook als nog niet iedereen klaar is: anders houdt één speler de hele groep bij het eerste nummer.
function deelTijd(s, t) {
  s.ronde.van = t;
  s.ronde.tot = s.rondeRij?.length ? Math.round(t + (s.eindigt - t) / (1 + s.rondeRij.length)) : null;
}
// Muziekronde: iedereen is klaar met dit nummer of de tijd ervan is om, dus door naar de vragen over het nummer daarvoor.
function volgendDeel(s, t) {
  const { deel, delen } = s.ronde;
  scoreDeel(s);
  nieuweRonde(s, 'muziek', s.rondeRij.shift(), t, { deel: deel + 1, delen });
  deelTijd(s, t);
}

function scoreRonde(s, metWinnaar) {
  scoreDeel(s);
  const tot = s.rondeTot; s.rondeTot = null; s.rondeRij = [];
  s.dubbel = null; s.laatste = null;
  if (metWinnaar) {
    // Meeste punten in de ronde (over alle nummers) wint; bij gelijke stand wie die het eerst had.
    const beste = s.spelers.filter(p => tot[p.id]).sort((a, b) => tot[b.id].pt - tot[a.id].pt || tot[a.id].at - tot[b.id].at)[0];
    if (beste) { beste.winst++; beste.munten += I.MUNTEN_WINST; s.leider = s.dubbel = beste.id; s.laatste = { winnaar: beste.id, punten: tot[beste.id].pt }; }
  }
}

// Iedereen die verbonden is, is klaar met dit nummer: dan volgt meteen het volgende nummer (muziekronde: het nummer dat
// daarvoor klonk; slotronde: een nieuw nummer). Zijn de nummers op of is de tijd bijna om, dan stopt de ronde.
// Geldt in elke fase met een klok: heeft iedereen die verbonden is op "Volgende" getikt, dan gaat het spel meteen door.
// De winkel sluit ook zodra iedereen die verbonden is zijn keuze heeft gemaakt.
export function rondeCheck(s, now, online) {
  if (!s.eindigt || s.fase === 'dank') return false;
  const ronde = s.ronde && ['muziek', 'slot'].includes(s.fase);
  let wie = ronde ? s.spelers.filter(p => s.ronde.per[p.id]) : s.spelers;
  if (online) { const aan = wie.filter(p => online.has(p.id)); if (aan.length) wie = aan; }
  if (!wie.length) return false;
  if (!ronde) {
    // In de winkel is ook klaar wie zijn aankoop deed (en, bij "nummer kiezen", zijn nummer koos) of niets kan kopen.
    const w = s.tempo !== 'loop' && s.fase === 'winkel' && s.winkel; // niet in de doorloopversie: daar stuurt alleen Verder
    // Een oefenblok eindigt alleen eerder als meer dan de helft van de hele groep op "Klaar" tikte: telefoons die tijdens
    // het oefenen in slaap vallen of wegvallen, mogen het blok niet voor iedereen beëindigen.
    if (OEFENEN.includes(s.fase) && s.spelers.filter(p => (s.verder ?? []).includes(p.id)).length <= s.spelers.length / 2) return false;
    const door = p => (s.verder ?? []).includes(p.id) || (w && (w.gekocht[p.id] ? !w.aanbod[p.id] : !w.keuzes[p.id]?.length));
    if (!wie.every(door)) return false; einde(s, now); return true;
  }
  if (!wie.every(p => s.ronde.per[p.id].klaar)) return false;
  const over = (s.eindigt - now) / 1000, tijd = over >= 5;
  // Slotronde: een nieuw nummer begint alleen als er nog tijd is voor de vragen erover (dezelfde grens als in slotTijd).
  if (s.fase === 'slot' && over >= I.SLOT_REST * (s.fasePlan ? s.faseDuur / s.fasePlan : 1)) { if (s.tempo === 'loop') bewaar(s); scoreRonde(s, false); startSlotLied(s, now); s.rev++; }
  else if (s.fase === 'muziek' && tijd && s.rondeRij?.length) { if (s.tempo === 'loop') bewaar(s); volgendDeel(s, now); s.rev++; }
  else einde(s, now);
  return true;
}

// Telt de stemmen. De rondewinnaar telt dubbel; staat het dan nog gelijk, dan wint zijn keuze, anders het lot.
function tel(s) {
  const { opties, stemmen } = s.stem, stand = {};
  for (const [pid, id] of Object.entries(stemmen)) {
    if (!opties.includes(id)) continue;
    const p = speler(s, pid); let gewicht = pid === s.dubbel ? I.DUBBEL : 1;
    if (p?.items.stem > 0 && s.stem.soort !== 'warm') { p.items.stem--; gewicht++; } // gekochte extra stem
    stand[id] = (stand[id] || 0) + gewicht;
  }
  const hoogste = Math.max(0, ...Object.values(stand)), top = opties.filter(id => stand[id] === hoogste && hoogste > 0);
  if (!top.length) return opties[rnd(opties.length)];
  const dv = s.dubbel ? stemmen[s.dubbel] : null;
  return top.length > 1 && top.includes(dv) ? dv : top[rnd(top.length)];
}

// Na een stemming: 20 seconden om spullen te pakken, met het blok al in beeld. Er start meteen een nieuw nummer;
// alleen bij de warming-up loopt het nummer door dat bij Start begon.
function startBlok(s, t, soort, blok) {
  s.blok = { soort, ...blok, seg: I.segmenten(blok.r, blok.titel, blok.oef) };
  s.keuzes.push({ label: blok.keuze, w: blok.int });
  if (soort !== 'warmup') s.slotBonus += I.SLOT_PER_STAP * (blok.int - 1);
  s.frag = null;
  if (soort === 'warmup' && s.muziek.huidig != null) s.muziek.blok = [s.muziek.huidig];
  else { s.muziek.blok = []; volgendLied(s, t); }
  zetFase(s, 'pak', t, duur(s, 'pak'), soort === 'warmup' ? 0 : I.PLAN.pak);
}

// Slotronde: een nieuw nummer met zijn vragen. Elk nummer duurt hooguit SLOT_PER_LIED; daarna volgt het volgende, ook als
// niet iedereen op Klaar tikte. Blijft er daarna te weinig tijd over voor nog een nummer, dan loopt dit nummer door tot het einde.
function startSlotLied(s, t) {
  volgendLied(s, t); s.muziek.fragment = true;
  nieuweRonde(s, 'slot', s.muziek.huidig, t);
  if (s.fase === 'slot') slotTijd(s, t);
}
function slotTijd(s, t) {
  const schaal = s.fasePlan ? s.faseDuur / s.fasePlan : 1, tot = Math.round(t + I.SLOT_PER_LIED * schaal * 1000);
  s.ronde.van = t; s.ronde.tot = s.eindigt - tot >= I.SLOT_REST * schaal * 1000 ? tot : null;
}

// Drie artikelen die deze speler kan betalen. De oranje pet staat er altijd bij zolang hij hem niet kocht; verder zoveel mogelijk afwisseling.
function biedAan(s, p) {
  const kan = I.WINKEL.filter(x => x.prijs <= p.munten && !(x.id === 'hat' && p.pet) && !(x.id === 'toeter' && p.toeter) && !(x.id === 'dans' && p.dans) && !(x.id === 'trakteer' && s.spelers.length < 2));
  const uit = kan.filter(x => x.id === 'hat'), rest = shuffle(kan.filter(x => x.id !== 'hat'));
  for (const x of rest) if (uit.length < 3 && !uit.some(y => y.cat === x.cat)) uit.push(x);
  for (const x of rest) if (uit.length < 3 && !uit.includes(x)) uit.push(x);
  return uit.map(x => x.id);
}
const signaal = (s, soort, extra = {}) => { s.signaal = { soort, ...extra, nr: (s.signaal?.nr ?? 0) + 1 }; };

// Na de keuze van de derde set staat vast uit welke twee finales de groep straks kiest. Zitten twee of meer oefeningen van zo'n
// finale al in de sets van deze training (bijvoorbeeld schaatssprongen en plank shoulder taps, en dan De springfabriek), dan
// ruilt die finale op de kaart van plaats met een finale die dat niet heeft. Liefst een die ook niet eenzijdig is
// (geen Kettlebellknaller na een kettlebellset, geen springfabriek na een springset); lukt dat niet, dan een andere.
function ruilFinales(s, c) {
  const labels = s.gelopen.filter(id => I.soort(id) === 'set').map(id => s.kaart.sets[id].label);
  const t = s.kaart.sets[c].t, eenzijdig = f => (t === 'kb' && f === 'F2') || (t === 'spring' && f === 'F3');
  const opties = I.NEXT['L' + c[1]], elders = Object.keys(s.kaart.exits).filter(e => !opties.includes(e));
  for (const e of opties) {
    if (I.dubbel(s.kaart.exits[e], labels) < 2) continue;
    const vrij = elders.filter(x => I.dubbel(s.kaart.exits[x], labels) < 2).sort((a, b) => eenzijdig(s.kaart.exits[a]) - eenzijdig(s.kaart.exits[b]) || I.dubbel(s.kaart.exits[a], labels) - I.dubbel(s.kaart.exits[b], labels));
    if (!vrij.length) continue;
    const x = vrij[0]; [s.kaart.exits[e], s.kaart.exits[x]] = [s.kaart.exits[x], s.kaart.exits[e]];
    elders.splice(elders.indexOf(x), 1);
  }
}

// Loopt over de kaart tot de volgende stop: een winkel of een keuzepunt (muziekronde, daarna stemmen).
function stap(s, t) {
  for (;;) {
    const next = I.NEXT[s.cur];
    if (next.length === 1) {
      s.cur = next[0]; s.gelopen.push(s.cur);
      if (I.soort(s.cur) === 'winkel') { s.winkel = { gekocht: {}, aanbod: {}, keuzes: Object.fromEntries(s.spelers.map(p => [p.id, biedAan(s, p)])) }; zetFase(s, 'winkel', t, duur(s, 'winkel'), I.PLAN.winkel); return; }
      continue;
    }
    // De vragen gaan over alle nummers die in dit blok klonken, het laatste eerst en één nummer tegelijk.
    // Het nummer dat nu klinkt loopt gewoon door tijdens zijn vragen.
    const blok = [...new Set(s.muziek.blok)].reverse().slice(0, I.MUZIEK_MAX_LIEDJES), liedjes = blok.length ? blok : [s.muziek.huidig ?? s.muziek.volgorde[0]];
    s.rondeRij = liedjes.slice(1); s.rondeTot = {};
    const opnieuw = s.frag?.n === liedjes[0] ? s.frag.start : null; // het nummer was in de winkel al uit en klinkt opnieuw
    nieuweRonde(s, 'muziek', liedjes[0], t, { delen: liedjes.length, heel: opnieuw == null && liedjes[0] === s.muziek.huidig, start: opnieuw ?? t });
    zetFase(s, 'muziek', t, duur(s, 'muziek'), I.PLAN.muziek);
    deelTijd(s, t);
    return;
  }
}

// Doorloopversie (tempo 'loop', alleen via /?proef): de klok stuurt niets, de speler stapt zelf vooruit en terug.
// Vóór elke stap wordt de toestand bewaard, zodat "Terug" die kan herstellen.
function bewaar(s) { const { hist = [], ...rest } = s; s.hist = [...hist, JSON.stringify(rest)].slice(-60); }
function herstel(s, now) {
  const oud = JSON.parse(s.hist.pop()), d = now - (oud.faseStart ?? now);
  const blijft = { hist: s.hist, rev: s.rev + 1, signaal: s.signaal, boombox: s.muziek.speler };
  const later = s.spelers.filter(p => !oud.spelers.some(x => x.id === p.id)); // wie later aansloot, blijft erbij
  for (const k of Object.keys(s)) delete s[k];
  Object.assign(s, oud, { hist: blijft.hist, rev: blijft.rev, signaal: blijft.signaal, faseStart: now, eindigt: oud.eindigt && oud.eindigt + d, frag: oud.frag ? { ...oud.frag, start: now, heel: false } : null });
  s.spelers.push(...later); s.muziek.start = now; s.muziek.speler = blijft.boombox;
}

// Einde van de lopende fase op tijdstip t.
function einde(s, t) {
  if (s.tempo === 'loop') bewaar(s);
  switch (s.fase) {
    case 'wstem': {
      const keuze = tel(s), w = I.WARMUPS.find(x => x.id === keuze); s.stem = null; s.gestart = t;
      startBlok(s, t, 'warmup', { titel: w.label, werk: w.work, hoe: w.hoe, int: w.int, keuze: w.label, mat: w.mat ?? '', r: w.r });
      break;
    }
    case 'winkel':
      for (const [pid, lijst] of Object.entries(s.winkel.aanbod)) if (lijst?.length) s.muziek.wachtrij.push(lijst[0]);
      s.winkel = null; stap(s, t); break;
    case 'pak': { const k = s.blok.soort; zetFase(s, k, t, duur(s, k), I.PLAN[k]); break; }
    case 'warmup': case 'set': stap(s, t); break;
    case 'muziek': {
      // Doorloopversie: "Verder" laat eerst de vragen over de andere nummers van het blok zien.
      if (s.tempo === 'loop' && s.rondeRij?.length) { volgendDeel(s, t); break; }
      scoreRonde(s, true);
      const opties = I.NEXT[s.cur], finale = opties.every(id => I.soort(id) === 'uitgang');
      s.stem = { soort: finale ? 'finale' : 'set', opties, stemmen: {} };
      zetFase(s, 'stem', t, duur(s, 'stem'), I.PLAN.stem);
      break;
    }
    case 'stem': {
      const pick = tel(s); s.stem = null; s.cur = pick; s.gelopen.push(pick);
      if (I.soort(pick) === 'uitgang') {
        const f = s.kaart.exits[pick], F = I.FINALES[f];
        startBlok(s, t, 'finale', { titel: F.name, werk: F.work, hoe: F.hoe, int: F.int, keuze: 'Finale ' + F.name, finale: f, mat: F.mat, r: F.r });
      } else {
        const d = s.kaart.sets[pick];
        if (pick[0] === 'C') ruilFinales(s, pick);
        startBlok(s, t, 'set', { titel: d.label.replace(' · ', ' + '), werk: d.work, hoe: d.hoe, int: d.int, keuze: d.label, k: d.k, mat: d.mat, r: d.r, oef: d.oef, arm: d.arm });
      }
      break;
    }
    case 'finale': {
      // Groepspot: per 5 munten per speler 20 seconden extra slotronde, hooguit 3 keer.
      const eenheid = I.SLOT_MUNTEN_PP * Math.max(1, s.spelers.length), pot = s.spelers.reduce((a, p) => a + p.munten, 0);
      // De hele training past binnen MAX_TRAINING: wat de groep erbij verdiende, telt zolang daar ruimte voor is. De basis blijft altijd staan.
      const ruimte = s.tempo === 'echt' && s.begin != null ? Math.max(0, Math.floor((s.begin + I.MAX_TRAINING * 1000 - t) / 1000) - I.SLOT_BASIS) : Infinity;
      s.slotKort = Math.max(0, s.slotBonus - ruimte); s.slotBonus -= s.slotKort;
      const n = Math.min(I.SLOT_KOOP_MAX, Math.floor(pot / eenheid), Math.floor((ruimte - s.slotBonus) / I.SLOT_PER_STAP));
      let kosten = n * eenheid;
      for (const p of [...s.spelers].sort((a, b) => b.munten - a.munten)) { const d = Math.min(p.munten, kosten); p.munten -= d; kosten -= d; }
      s.pot = n * I.SLOT_PER_STAP; s.slotBonus += s.pot;
      const plan = I.SLOT_BASIS + s.slotBonus, sec = s.tempo === 'demo' ? Math.round(plan * I.DEMO.muziek / I.PLAN.muziek) : plan;
      startSlotLied(s, t);
      zetFase(s, 'slot', t, sec, plan);
      slotTijd(s, t);
      break;
    }
    case 'slot': if (s.ronde) scoreRonde(s, false); s.muziek.huidig = null; zetFase(s, 'dank', t, duur(s, 'dank'), 0); break; // het laatste nummer klinkt door bij het bedankje en de uitslag
    case 'dank': zetFase(s, 'klaar', t, null); break;
  }
  s.rev++;
}

// Het eerstvolgende moment waarop de klok iets doet: het einde van de fase, of in een muziekronde het einde van de tijd
// voor dit nummer. Doorloopversie: de klok stuurt niets.
const deadline = s => s.tempo === 'loop' ? Infinity : Math.min(s.eindigt ?? Infinity, (['muziek', 'slot'].includes(s.fase) && s.ronde?.tot) || Infinity);

// Verwerkt verstreken deadlines (ook met achterstand na een herstart). Geeft true terug als er iets veranderde.
export function advance(s, now) {
  let veranderd = false;
  for (;;) {
    const e = deadline(s);
    if (now < e) break;
    if (e < s.eindigt) { if (s.fase === 'slot') { scoreRonde(s, false); startSlotLied(s, e); } else volgendDeel(s, e); s.rev++; } // de tijd van dit nummer is om: door naar het volgende
    else einde(s, e);
    veranderd = true;
  }
  return veranderd;
}
export const nextDeadline = s => { const t = deadline(s); return Number.isFinite(t) ? t : null; };

export function join(s, { id, naam, av }) {
  naam = String(naam ?? '').trim().replace(/\s+/g, ' ').slice(0, 16);
  if (!naam) return fout(400, 'naam', 'Vul een schermnaam in.');
  if (s.fase === 'klaar' || s.fase === 'dank') return fout(409, 'voorbij', 'Deze training is afgelopen.');
  if (s.spelers.length >= 16) return fout(409, 'vol', 'Deze groep is vol.');
  if (s.spelers.some(p => p.naam.toLowerCase() === naam.toLowerCase())) return fout(409, 'naam_bezet', 'Die naam is al gekozen in deze groep.');
  const schoon = schoonAv(av);
  const p = { id, naam, av: schoon, punten: 0, winst: 0, munten: I.STARTGELD, items: { skip: 0, herkans: 0, stem: 0, toeter: 0 } };
  s.spelers.push(p);
  if (s.ronde) s.ronde.per[id] = nieuwPer();
  if (s.winkel) s.winkel.keuzes[id] = biedAan(s, p);
  s.rev++;
  return { ok: true };
}

// Alle handelingen van een speler. a = { soort, ... }.
export function act(s, pid, a, now, online) {
  const p = speler(s, pid);
  if (!p) return fout(403, 'geen_speler', 'Doe eerst mee.');
  const klaar = extra => { s.rev++; return { ok: true, ...extra }; };
  // Dubbel getikt of een trage verbinding: een handeling die bij een eerdere fase of vragenronde hoorde, vervalt stil.
  if (GEBONDEN.includes(a?.soort) && a.beurt != null && a.beurt !== (s.beurt ?? 0)) return fout(409, 'voorbij', '');
  switch (a?.soort) {
    case 'start': {
      if (s.fase !== 'lobby') return fout(409, 'al_gestart', 'De training is al gestart.');
      s.tempo = ['demo', 'loop'].includes(a.tempo) ? a.tempo : 'echt';
      s.begin = now;
      s.muziek.volgorde = shuffle([...BANK.keys()]);
      s.muziek.speler ??= pid; // koos niemand een telefoon voor de muziek, dan speelt de telefoon die start
      volgendLied(s, now); // geen stilte: het eerste nummer begint bij Start en loopt door in de warming-up
      s.stem = { soort: 'warm', opties: I.WARMUPS.map(w => w.id), stemmen: {} };
      zetFase(s, 'wstem', now, duur(s, 'wstem'), 0);
      return klaar();
    }
    case 'weg': {
      // Foutje bij het aanmelden: in de lobby kan een speler terug naar het beginscherm. Daarna niet meer.
      if (s.fase !== 'lobby') return fout(409, 'al_gestart', 'De training is al gestart.');
      s.spelers = s.spelers.filter(x => x.id !== pid);
      if (s.muziek.speler === pid) s.muziek.speler = null;
      return klaar({ weg: true });
    }
    case 'stop': {
      // Alleen een snelle proefronde kan worden afgebroken; een echte training loopt altijd door.
      if (s.tempo === 'echt' || ['lobby', 'klaar'].includes(s.fase)) return fout(409, 'stop', 'Alleen een proefronde kun je stoppen.');
      s.ronde = null; s.stem = null; s.winkel = null; s.muziek.huidig = null; s.frag = null;
      zetFase(s, 'klaar', now, null);
      return klaar();
    }
    case 'door': case 'terug': {
      // Doorloopversie: één stap vooruit of terug, zonder op de klok of op anderen te wachten.
      if (s.tempo !== 'loop') return fout(409, 'geen_doorloop', 'Dat kan alleen in de doorloopversie.');
      if (a.soort === 'terug') { if (!s.hist?.length) return fout(409, 'begin', 'Je staat aan het begin.'); herstel(s, now); return { ok: true }; }
      if (['lobby', 'klaar'].includes(s.fase)) return fout(409, 'einde', 'Verder kan hier niet.');
      einde(s, now);
      return { ok: true };
    }
    case 'boombox':
      s.muziek.speler = a.aan ? pid : (s.muziek.speler === pid ? null : s.muziek.speler);
      return klaar();
    case 'stem': {
      if (!s.stem) return fout(409, 'geen_stemming', 'Er wordt nu niet gestemd.');
      if (!s.stem.opties.includes(a.keuze)) return fout(400, 'keuze', 'Onbekende keuze.');
      s.stem.stemmen[pid] = a.keuze;
      return klaar();
    }
    case 'antwoord': {
      const r = s.ronde?.per[pid], q = r?.v[a.nr];
      if (!q) return fout(409, 'geen_ronde', 'Deze vraag hoort niet bij de ronde.');
      if (![0, 1, 2].includes(a.keuze)) return fout(400, 'keuze', 'Onbekende keuze.');
      const goedOrig = BANK.get(s.ronde.liedjes[0]).q[a.nr][2], gekozen = q.volg[a.keuze], juist = q.volg.indexOf(goedOrig);
      const uit = (pt, mu) => ({ ok: true, goed: gekozen === goedOrig, pt, mu, stand: q.s, ...(q.s !== 'open' ? { juist } : {}) });
      if (q.t.includes(gekozen)) return uit(0, 0); // herhaald verzoek: zelfde uitkomst, geen nieuwe punten
      if (q.s !== 'open') return fout(409, 'vraag', 'Deze vraag is al beantwoord.');
      q.t.push(gekozen);
      let pt = 0, mu = 0;
      if (gekozen === goedOrig) { const eerste = q.t.length === 1; q.s = eerste ? 'goed' : 'her'; pt = eerste ? I.STAP_PUNTEN[a.nr] : 1; mu = eerste ? I.MUNTEN_GOED : 0; r.pt += pt; r.mu += mu; r.at = now; }
      else if (q.t.length >= 2) q.s = 'fout';
      if (r.v.every(x => x.s !== 'open')) r.klaar = true;
      const antwoord = uit(pt, mu);
      s.rev++;
      rondeCheck(s, now, online);
      return antwoord;
    }
    case 'herkans': {
      // Gekochte extra herkansing: een vraag die twee keer mis ging, telt alsnog voor 1 punt.
      const r = s.ronde?.per[pid], q = r?.v[a.nr];
      if (!q || q.s !== 'fout') return fout(409, 'vraag', 'Hier kun je geen extra herkansing gebruiken.');
      if (p.items.herkans < 1) return fout(409, 'geen_item', 'Je hebt geen extra herkansing.');
      p.items.herkans--; q.s = 'item'; r.pt += 1; r.at = now;
      return klaar();
    }
    case 'klaar': case 'volgende': {
      // In een vragenronde: ik ben klaar. In elke andere fase met een klok: wat mij betreft door naar de volgende stap.
      if (!s.eindigt || s.fase === 'dank') return fout(409, 'geen_klok', 'Er valt nu niets over te slaan.');
      const r = s.ronde?.per[pid];
      if (r) r.klaar = true; else if (!(s.verder ??= []).includes(pid)) s.verder.push(pid);
      s.rev++;
      rondeCheck(s, now, online);
      return { ok: true };
    }
    case 'toeter': {
      if (!HOORBAAR.includes(s.fase)) return fout(409, 'geen_muziek', 'Dat kan alleen tijdens het oefenen.');
      if (p.items.toeter < 1) return fout(409, 'geen_item', 'Je hebt geen toeter.');
      p.items.toeter--; signaal(s, 'toeter', { door: pid });
      return klaar();
    }
    case 'koop': {
      if (s.fase !== 'winkel') return fout(409, 'dicht', 'De winkel is dicht.');
      if (s.winkel.gekocht[pid]) return fout(409, 'al_gekocht', 'Eén aankoop per winkelbezoek.');
      const item = I.WINKEL.find(x => x.id === a.item);
      if (!item || !s.winkel.keuzes[pid]?.includes(item.id)) return fout(400, 'item', 'Dat artikel ligt nu niet voor jou klaar.');
      if (p.munten < item.prijs) return fout(409, 'munten', 'Je hebt te weinig munten.');
      p.munten -= item.prijs; s.winkel.gekocht[pid] = item.id;
      switch (item.id) {
        case 'hat':
          p.av.head = 'pet'; p.av.headColor = 'oranje'; p.pet = true;
          // Verrassing: koopt de hele groep (minstens drie spelers) een oranje pet, dan krijgt de groep een minuut slotronde erbij.
          if (!s.petBonus && s.spelers.length >= 3 && s.spelers.every(x => x.pet)) { s.petBonus = true; s.slotBonus += I.PET_BONUS; signaal(s, 'pet'); }
          break;
        case 'song': s.winkel.aanbod[pid] = shuffle([...BANK.keys()].filter(n => !s.muziek.gespeeld.includes(n) && !s.muziek.wachtrij.includes(n))).slice(0, 6); break;
        case 'trakteer': { const arm = s.spelers.filter(x => x.id !== pid).sort((x, y) => x.munten - y.munten)[0]; if (arm) { arm.munten += item.prijs; signaal(s, 'trakteer', { door: pid, aan: arm.id }); } break; }
        case 'dans': p.dans = true; break;
        case 'slot': s.slotBonus += I.SLOT_PER_STAP; break;
        case 'toeter': p.toeter = true; p.items.toeter++; break;
        default: p.items[item.id]++; // skip, herkans, stem
      }
      s.rev++; rondeCheck(s, now, online); // heeft iedereen gekozen, dan gaat het spel meteen door
      return { ok: true };
    }
    case 'kies': {
      const lijst = s.winkel?.aanbod[pid];
      if (!lijst?.includes(a.n)) return fout(409, 'kies', 'Dat nummer kun je nu niet kiezen.');
      s.muziek.wachtrij.push(a.n); delete s.winkel.aanbod[pid];
      s.rev++; rondeCheck(s, now, online);
      return { ok: true };
    }
    case 'skip': {
      if (!HOORBAAR.includes(s.fase)) return fout(409, 'geen_muziek', 'Dat kan alleen tijdens het oefenen.');
      if (p.items.skip < 1) return fout(409, 'geen_item', 'Dat heb je niet.');
      p.items.skip--;
      volgendLied(s, now); // het overgeslagen nummer telt nog mee in de vragen: een extra nummer met vragen
      return klaar();
    }
    case 'liedklaar': {
      // Er valt nooit een stilte. Tijdens vragen, stemmen, winkel en bedankje komt er geen nieuw nummer bij (de vragen gaan
      // over wat tijdens het oefenen klonk): is het nummer uit, dan klinkt het opnieuw vanaf het midden.
      if (pid !== s.muziek.speler) return { ok: true };
      if (s.frag ? a.n === s.frag.n && STIL.includes(s.fase) : s.fase === 'winkel' && a.n === s.muziek.huidig) { s.frag = { n: a.n, start: now, heel: false }; return klaar(); }
      if (a.n !== s.muziek.huidig || !HOORBAAR.includes(s.fase)) return { ok: true };
      volgendLied(s, now);
      return klaar();
    }
  }
  return fout(400, 'onbekend', 'Onbekende handeling.');
}

// Wat de groep op het eindscherm laat zien en aan andere groepen meldt.
export function resultaat(s) {
  const n = Math.max(1, s.spelers.length);
  return { key: s.key, naam: s.naam, n: s.spelers.length, pts: s.spelers.reduce((a, p) => a + p.punten, 0) / n, zwaarte: Math.min(1, s.keuzes.reduce((a, k) => a + k.w, 0) / I.MAX_ZWAARTE) };
}

// De toestand zoals één telefoon die mag zien.
export function view(s, now, pid) {
  const ik = speler(s, pid) ? pid : null, r = s.ronde, mr = ik && r ? r.per[ik] : null;
  const v = {
    now, key: s.key, naam: s.naam, rev: s.rev, tempo: s.tempo, fase: s.fase, ik,
    eindigt: s.eindigt, faseStart: s.faseStart, faseDuur: s.faseDuur, fasePlan: s.fasePlan, klok: s.klok,
    spelers: s.spelers.map(p => ({ id: p.id, naam: p.naam, av: p.av, punten: p.punten, winst: p.winst, munten: p.munten, dans: !!p.dans, ...(p.id === ik ? { items: p.items } : {}) })),
    kaart: { ...s.kaart, finales: I.FINALES }, cur: s.cur, gelopen: s.gelopen, keuzes: s.keuzes,
    beurt: s.beurt ?? 0, slot: I.SLOT_BASIS + s.slotBonus, slotKort: s.slotKort ?? 0, pot: s.pot, leider: s.leider, dubbel: s.dubbel, laatste: s.laatste, blok: s.blok,
    anderen: s.anderen, signaal: s.signaal ?? null, verder: s.verder ?? [], ...(s.tempo === 'loop' ? { stappen: s.hist?.length ?? 0 } : {}),
    muziek: { speler: s.muziek.speler, ikSpeel: !!ik && s.muziek.speler === ik, start: s.muziek.start, fragment: s.muziek.fragment },
  };
  // Wat de boomboxtelefoon moet spelen. Er is altijd muziek, van Start tot en met de uitslag: tijdens vragen, het stemmen
  // erna en het slot het nummer van de vragen (het loopt door, of begint in het midden); anders het hele nummer.
  if (v.muziek.ikSpeel) {
    if (s.frag && (STIL.includes(s.fase) || (s.fase === 'klaar' && now - s.faseStart < 120_000))) Object.assign(v.muziek, s.frag.heel ? { n: s.frag.n, fragment: false } : { n: s.frag.n, start: s.frag.start, fragment: true });
    else if (HOORBAAR.includes(s.fase) || ['wstem', 'winkel'].includes(s.fase)) Object.assign(v.muziek, { n: s.muziek.huidig, fragment: false });
  }
  if (s.stem) {
    const info = id => s.stem.soort === 'warm' ? I.WARMUPS.find(w => w.id === id)
      : s.stem.soort === 'finale' ? { id, f: s.kaart.exits[id], ...I.FINALES[s.kaart.exits[id]], label: I.FINALES[s.kaart.exits[id]].name }
      : { id, ...s.kaart.sets[id] };
    v.stem = { soort: s.stem.soort, opties: s.stem.opties.map(info), gestemd: Object.keys(s.stem.stemmen), mijn: ik ? s.stem.stemmen[ik] ?? null : null };
  }
  if (r) {
    v.ronde = { soort: r.soort, deel: r.deel, delen: r.delen, van: r.van ?? null, tot: r.tot ?? null, wie: Object.fromEntries(s.spelers.filter(p => r.per[p.id]).map(p => [p.id, { klaar: r.per[p.id].klaar, punten: r.per[p.id].pt }])) };
    if (mr) {
      v.ronde.mijn = { klaar: mr.klaar, punten: mr.pt };
      v.ronde.vragen = mr.v.map((q, nr) => {
        const bq = BANK.get(r.liedjes[0]).q[nr];
        return { nr, tekst: bq[0], opties: q.volg.map(i => bq[1][i]), stand: q.s, mis: q.t.filter(o => o !== bq[2]).map(o => q.volg.indexOf(o)), ...(q.s !== 'open' ? { juist: q.volg.indexOf(bq[2]) } : {}) };
      });
    }
  }
  if (s.winkel) {
    v.winkel = { items: (ik && s.winkel.keuzes[ik] || []).map(id => I.WINKEL.find(x => x.id === id)), gekocht: ik ? s.winkel.gekocht[ik] ?? null : null };
    const lijst = ik && s.winkel.aanbod[ik];
    if (lijst) v.winkel.aanbod = lijst.map(n => ({ n, titel: BANK.get(n).t, artiest: BANK.get(n).a }));
  }
  if (s.fase === 'klaar') v.uitslag = resultaat(s);
  return v;
}
