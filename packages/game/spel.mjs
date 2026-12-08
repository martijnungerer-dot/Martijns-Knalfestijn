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
const AV_KEYS = ['body', 'skin', 'hair', 'shirt', 'head', 'headColor', 'held'];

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

const nieuwPer = () => ({ li: 0, qi: 0, reeks: 0, fout: false, beste: 0, at: null, pt: 0, mu: 0, klaar: false, volg: shuffle([0, 1, 2]), weg: null, vorig: null });
// Een vragenronde over één of meer nummers. Per nummer: reeks tot de eerste fout, daarna 1 punt per goed antwoord.
function nieuweRonde(s, soort, liedjes) {
  const per = {};
  for (const p of s.spelers) per[p.id] = nieuwPer();
  s.ronde = { soort, liedjes, per };
}

function scoreRonde(s, metWinnaar) {
  const per = s.ronde.per;
  for (const p of s.spelers) { const r = per[p.id]; if (!r) continue; p.punten += r.pt; p.munten += r.mu; }
  s.dubbel = null; s.laatste = null;
  if (metWinnaar) {
    // Langste reeks wint; bij gelijke reeks wie die het eerst haalde.
    const beste = s.spelers.filter(p => per[p.id]?.beste > 0).sort((a, b) => per[b.id].beste - per[a.id].beste || per[a.id].at - per[b.id].at)[0];
    if (beste) { beste.winst++; beste.munten += I.MUNTEN_WINST; s.leider = s.dubbel = beste.id; s.laatste = { winnaar: beste.id, reeks: per[beste.id].beste }; }
  }
  s.ronde = null;
}

// Iedereen die verbonden is, is klaar: de ronde stopt eerder; in de slotronde volgt meteen het volgende nummer.
export function rondeCheck(s, now, online) {
  if (!s.ronde || !['muziek', 'slot'].includes(s.fase)) return false;
  let wie = s.spelers.filter(p => s.ronde.per[p.id]);
  if (online) { const aan = wie.filter(p => online.has(p.id)); if (aan.length) wie = aan; }
  if (!wie.length || !wie.every(p => s.ronde.per[p.id].klaar)) return false;
  if (s.fase === 'slot' && (s.eindigt - now) / 1000 >= 5) { scoreRonde(s, false); startSlotLied(s, now); s.rev++; }
  else einde(s, now);
  return true;
}

// Telt de stemmen. De rondewinnaar telt dubbel; staat het dan nog gelijk, dan wint zijn keuze, anders het lot.
function tel(s) {
  const { opties, stemmen } = s.stem, stand = {};
  for (const [pid, id] of Object.entries(stemmen)) if (opties.includes(id)) stand[id] = (stand[id] || 0) + (pid === s.dubbel ? I.DUBBEL : 1);
  const hoogste = Math.max(0, ...Object.values(stand)), top = opties.filter(id => stand[id] === hoogste && hoogste > 0);
  if (!top.length) return opties[rnd(opties.length)];
  const dv = s.dubbel ? stemmen[s.dubbel] : null;
  return top.length > 1 && top.includes(dv) ? dv : top[rnd(top.length)];
}

// Na een stemming: 20 seconden om spullen te pakken, met het blok al in beeld. De muziek start meteen.
function startBlok(s, t, soort, blok) {
  s.blok = { soort, ...blok, seg: I.segmenten(blok.r, blok.titel) };
  s.keuzes.push({ label: blok.keuze, w: blok.int });
  if (soort !== 'warmup') s.slotBonus += I.SLOT_PER_STAP * (blok.int - 1);
  s.muziek.blok = [];
  volgendLied(s, t);
  zetFase(s, 'pak', t, duur(s, 'pak'), soort === 'warmup' ? 0 : I.PLAN.pak);
}

function startSlotLied(s, t) {
  volgendLied(s, t); s.muziek.fragment = true;
  nieuweRonde(s, 'slot', [s.muziek.huidig]);
}

// Loopt over de kaart tot de volgende stop: een winkel of een keuzepunt (muziekronde, daarna stemmen).
function stap(s, t) {
  for (;;) {
    const next = I.NEXT[s.cur];
    if (next.length === 1) {
      s.cur = next[0]; s.gelopen.push(s.cur);
      if (I.soort(s.cur) === 'winkel') { s.winkel = { gekocht: {}, aanbod: {} }; zetFase(s, 'winkel', t, duur(s, 'winkel'), I.PLAN.winkel); return; }
      continue;
    }
    // De vragen gaan over alle nummers die in dit blok klonken, het laatste eerst.
    const liedjes = [...new Set(s.muziek.blok)].reverse();
    nieuweRonde(s, 'muziek', liedjes.length ? liedjes : [s.muziek.huidig ?? s.muziek.volgorde[0]]);
    zetFase(s, 'muziek', t, duur(s, 'muziek'), I.PLAN.muziek);
    return;
  }
}

// Einde van de lopende fase op tijdstip t.
function einde(s, t) {
  switch (s.fase) {
    case 'wstem': {
      const keuze = tel(s), w = I.WARMUPS.find(x => x.id === keuze); s.stem = null; s.gestart = t;
      startBlok(s, t, 'warmup', { titel: w.label, werk: w.work, int: w.int, keuze: w.label, mat: w.mat ?? '' });
      break;
    }
    case 'winkel':
      for (const [pid, lijst] of Object.entries(s.winkel.aanbod)) if (lijst?.length) s.muziek.wachtrij.push(lijst[0]);
      s.winkel = null; stap(s, t); break;
    case 'pak': { const k = s.blok.soort; zetFase(s, k, t, duur(s, k), I.PLAN[k]); break; }
    case 'warmup': case 'set': stap(s, t); break;
    case 'muziek': {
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
        startBlok(s, t, 'finale', { titel: F.name, werk: F.work, int: F.int, keuze: 'Finale ' + F.name, finale: f, mat: F.mat, r: F.r });
      } else {
        const d = s.kaart.sets[pick];
        startBlok(s, t, 'set', { titel: d.label.replace(' · ', ' + '), werk: d.work, int: d.int, keuze: d.label, k: d.k, mat: d.mat, r: d.r });
      }
      break;
    }
    case 'finale': {
      // Groepspot: per 5 munten per speler 20 seconden extra slotronde, hooguit 3 keer.
      const eenheid = I.SLOT_MUNTEN_PP * Math.max(1, s.spelers.length), pot = s.spelers.reduce((a, p) => a + p.munten, 0);
      const n = Math.min(I.SLOT_KOOP_MAX, Math.floor(pot / eenheid));
      let kosten = n * eenheid;
      for (const p of [...s.spelers].sort((a, b) => b.munten - a.munten)) { const d = Math.min(p.munten, kosten); p.munten -= d; kosten -= d; }
      s.pot = n * I.SLOT_PER_STAP; s.slotBonus += s.pot;
      const plan = I.SLOT_BASIS + s.slotBonus, sec = s.tempo === 'demo' ? Math.round(plan * I.DEMO.muziek / I.PLAN.muziek) : plan;
      startSlotLied(s, t);
      zetFase(s, 'slot', t, sec, plan);
      break;
    }
    case 'slot': if (s.ronde) scoreRonde(s, false); s.muziek.huidig = null; zetFase(s, 'dank', t, duur(s, 'dank'), 0); break;
    case 'dank': zetFase(s, 'klaar', t, null); break;
  }
  s.rev++;
}

// Verwerkt verstreken deadlines (ook met achterstand na een herstart). Geeft true terug als er iets veranderde.
export function advance(s, now) {
  let veranderd = false;
  while (s.eindigt && now >= s.eindigt) { einde(s, s.eindigt); veranderd = true; }
  return veranderd;
}
export const nextDeadline = s => s.eindigt;

export function join(s, { id, naam, av }) {
  naam = String(naam ?? '').trim().replace(/\s+/g, ' ').slice(0, 16);
  if (!naam) return fout(400, 'naam', 'Vul een schermnaam in.');
  if (s.fase === 'klaar' || s.fase === 'dank') return fout(409, 'voorbij', 'Deze training is afgelopen.');
  if (s.spelers.length >= 16) return fout(409, 'vol', 'Deze groep is vol.');
  if (s.spelers.some(p => p.naam.toLowerCase() === naam.toLowerCase())) return fout(409, 'naam_bezet', 'Die naam is al gekozen in deze groep.');
  const schoon = schoonAv(av);
  s.spelers.push({ id, naam, av: schoon, punten: 0, winst: 0, munten: 0, items: { veto: 0, skip: 0, streep: 0 } });
  if (s.ronde) s.ronde.per[id] = nieuwPer();
  s.rev++;
  return { ok: true };
}

// Alle handelingen van een speler. a = { soort, ... }.
export function act(s, pid, a, now, online) {
  const p = speler(s, pid);
  if (!p) return fout(403, 'geen_speler', 'Doe eerst mee.');
  const klaar = extra => { s.rev++; return { ok: true, ...extra }; };
  switch (a?.soort) {
    case 'start': {
      if (s.fase !== 'lobby') return fout(409, 'al_gestart', 'De training is al gestart.');
      s.tempo = a.tempo === 'demo' ? 'demo' : 'echt';
      s.muziek.volgorde = shuffle([...BANK.keys()]);
      s.stem = { soort: 'warm', opties: I.WARMUPS.map(w => w.id), stemmen: {} };
      zetFase(s, 'wstem', now, duur(s, 'wstem'), 0);
      return klaar();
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
      const r = s.ronde?.per[pid];
      if (!r) return fout(409, 'geen_ronde', 'Er loopt geen vragenronde.');
      if (r.vorig && a.nr === r.vorig.nr) return { ok: true, ...r.vorig }; // herhaald verzoek: zelfde uitkomst
      if (r.klaar || a.nr !== r.li * 8 + r.qi) return fout(409, 'vraag', 'Deze vraag is al voorbij.');
      if (![0, 1, 2].includes(a.keuze) || a.keuze === r.weg) return fout(400, 'keuze', 'Onbekende keuze.');
      const goedOrig = BANK.get(s.ronde.liedjes[r.li]).q[r.qi][2], goed = r.volg[a.keuze] === goedOrig, juist = r.volg.indexOf(goedOrig);
      let pt = 0, mu = 0; const eerste = !goed && !r.fout;
      if (goed) { if (r.fout) pt = mu = 1; else { pt = I.STAP_PUNTEN[r.qi]; mu = I.MUNTEN_GOED; r.reeks++; if (r.reeks > r.beste) { r.beste = r.reeks; r.at = now; } } }
      else r.fout = true;
      r.pt += pt; r.mu += mu;
      r.vorig = { nr: a.nr, goed, juist, pt, mu, eerste };
      r.qi++; r.weg = null; r.volg = shuffle([0, 1, 2]);
      if (r.qi === 8) { r.li++; r.qi = 0; r.reeks = 0; r.fout = false; if (r.li >= s.ronde.liedjes.length) r.klaar = true; }
      const uit = { ok: true, ...r.vorig };
      s.rev++;
      rondeCheck(s, now, online);
      return uit;
    }
    case 'streep': {
      const r = s.ronde?.per[pid];
      if (!r || r.klaar) return fout(409, 'geen_ronde', 'Er loopt geen vraag.');
      if (p.items.streep < 1 || r.weg != null) return fout(409, 'geen_streep', 'Je kunt nu niets wegstrepen.');
      const goedOrig = BANK.get(s.ronde.liedjes[r.li]).q[r.qi][2], fouten = [0, 1, 2].filter(i => r.volg[i] !== goedOrig);
      r.weg = fouten[rnd(fouten.length)]; p.items.streep--;
      return klaar({ weg: r.weg });
    }
    case 'koop': {
      if (s.fase !== 'winkel') return fout(409, 'dicht', 'De winkel is dicht.');
      if (s.winkel.gekocht[pid]) return fout(409, 'al_gekocht', 'Eén aankoop per winkelbezoek.');
      const item = I.WINKEL.find(x => x.id === a.item);
      if (!item) return fout(400, 'item', 'Onbekend artikel.');
      if (p.munten < item.prijs) return fout(409, 'munten', 'Je hebt te weinig munten.');
      p.munten -= item.prijs; s.winkel.gekocht[pid] = item.id;
      if (item.id === 'hat') { p.av.head = 'pet'; p.av.headColor = 'oranje'; }
      else if (item.id === 'song') s.winkel.aanbod[pid] = shuffle([...BANK.keys()].filter(n => !s.muziek.gespeeld.includes(n) && !s.muziek.wachtrij.includes(n))).slice(0, 6);
      else p.items[item.id]++;
      return klaar();
    }
    case 'kies': {
      const lijst = s.winkel?.aanbod[pid];
      if (!lijst?.includes(a.n)) return fout(409, 'kies', 'Dat nummer kun je nu niet kiezen.');
      s.muziek.wachtrij.push(a.n); delete s.winkel.aanbod[pid];
      return klaar();
    }
    case 'skip': case 'veto': {
      if (!HOORBAAR.includes(s.fase)) return fout(409, 'geen_muziek', 'Dat kan alleen tijdens het oefenen.');
      if (p.items[a.soort] < 1) return fout(409, 'geen_item', 'Dat heb je niet.');
      p.items[a.soort]--;
      // Overslaan: het nummer telt nog mee in de vragen (dus een extra nummer met vragen). Veto: het nummer is helemaal weg.
      if (a.soort === 'veto') s.muziek.blok = s.muziek.blok.filter(n => n !== s.muziek.huidig);
      volgendLied(s, now);
      return klaar();
    }
    case 'liedklaar': {
      if (pid !== s.muziek.speler || a.n !== s.muziek.huidig || !HOORBAAR.includes(s.fase)) return { ok: true };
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
    spelers: s.spelers.map(p => ({ id: p.id, naam: p.naam, av: p.av, punten: p.punten, winst: p.winst, munten: p.munten, ...(p.id === ik ? { items: p.items } : {}) })),
    kaart: { ...s.kaart, finales: I.FINALES }, cur: s.cur, gelopen: s.gelopen, keuzes: s.keuzes,
    slot: I.SLOT_BASIS + s.slotBonus, pot: s.pot, leider: s.leider, dubbel: s.dubbel, laatste: s.laatste, blok: s.blok,
    anderen: s.anderen,
    muziek: { speler: s.muziek.speler, ikSpeel: !!ik && s.muziek.speler === ik, start: s.muziek.start, fragment: s.muziek.fragment },
  };
  if (v.muziek.ikSpeel && (HOORBAAR.includes(s.fase) || s.fase === 'slot')) v.muziek.n = s.muziek.huidig;
  if (s.stem) {
    const info = id => s.stem.soort === 'warm' ? I.WARMUPS.find(w => w.id === id)
      : s.stem.soort === 'finale' ? { id, f: s.kaart.exits[id], ...I.FINALES[s.kaart.exits[id]], label: I.FINALES[s.kaart.exits[id]].name }
      : { id, ...s.kaart.sets[id] };
    v.stem = { soort: s.stem.soort, opties: s.stem.opties.map(info), gestemd: Object.keys(s.stem.stemmen), mijn: ik ? s.stem.stemmen[ik] ?? null : null };
  }
  if (r) {
    v.ronde = { soort: r.soort, wie: Object.fromEntries(s.spelers.filter(p => r.per[p.id]).map(p => { const x = r.per[p.id]; return [p.id, x.klaar ? { klaar: true, reeks: x.beste, punten: x.pt } : { klaar: false }]; })), nummers: r.liedjes.length };
    if (mr) {
      v.ronde.mijn = { reeks: mr.beste, fout: mr.fout, klaar: mr.klaar, punten: mr.pt };
      if (!mr.klaar) { const q = BANK.get(r.liedjes[mr.li]).q[mr.qi]; v.ronde.vraag = { nr: mr.li * 8 + mr.qi, qi: mr.qi, li: mr.li, tekst: q[0], opties: mr.volg.map(i => q[1][i]), weg: mr.weg }; }
    }
  }
  if (s.winkel) {
    v.winkel = { items: I.WINKEL, gekocht: ik ? s.winkel.gekocht[ik] ?? null : null };
    const lijst = ik && s.winkel.aanbod[ik];
    if (lijst) v.winkel.aanbod = lijst.map(n => ({ n, titel: BANK.get(n).t, artiest: BANK.get(n).a }));
  }
  if (s.fase === 'klaar') v.uitslag = resultaat(s);
  return v;
}
