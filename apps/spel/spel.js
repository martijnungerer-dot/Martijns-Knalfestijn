// Het spelverloop op de telefoon: meedoen, de toestand van de server volgen en die tonen.
// De server (packages/game/spel.mjs) bepaalt fase, klok, vragen en uitslag; dit bestand tekent en stuurt handelingen in.
'use strict';

let S = null;            // laatste toestand van de server
let KEY = null;          // sleutel van de groep (datum + tijdslot)
let offset = 0;          // servertijd − telefoontijd
let bron = null;         // EventSource
let getekend = '';       // welke fase/inhoud nu op het scherm staat
let wachtTot = 0;        // na een antwoord: even de uitslag laten staan
let klaarGetoond = false;
let startVraag = false;  // lobby: Start vraagt eerst om bevestiging
const PROEF = new URLSearchParams(location.search).has('proef'); // de snelle proefronde is alleen zichtbaar via …/?proef
let tapVote = null;      // tikken op de kaart telt als stem zolang er gestemd wordt
const nu = () => Date.now() + offset;
const api = (pad, body) => fetch(`/api/groep/${KEY}/${pad}`, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
const doe = (soort, extra = {}) => api('act', { soort, beurt: S?.beurt, ...extra }).then(r => { if (!r.ok && r.message) toast(r.message); return r; }).catch(() => ({ ok: false }));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const naamVan = id => { const p = S.spelers.find(x => x.id === id); return !p ? '' : p.id === S.ik ? 'Jij' : p.naam; };

// ---------- Bovenbalk ----------
function renderPeople() {
  $('rank').innerHTML = '';
  ranked().forEach(p => { const d = el('div', p.id === 'me' ? 'me' : ''); d.innerHTML = avatarSVG(p.av, 18) + `<span></span><b>${p.points}</b>`; d.querySelector('span').textContent = p.name; $('rank').appendChild(d); });
  const order = leader ? [players.find(p => p.sid === leader), ...ranked().filter(p => p.sid !== leader)].filter(Boolean) : ranked();
  party.innerHTML = ''; order.forEach((p, i) => { const w = el('div', 'walker'); w.innerHTML = avatarSVG(p.av, 44) + (i === 0 && leader ? '<b>★</b>' : ''); party.appendChild(w); });
  const ik = players.find(p => p.id === 'me');
  $('coins').textContent = '● ' + (ik ? ik.coins : 0);
  const nl = x => x.toFixed(1).replace('.', ',');
  const gem = players.length ? players.reduce((a, p) => a + p.points, 0) / players.length : 0;
  $('gscore').querySelector('.ons').textContent = 'Wij ' + nl(gem);
  // Beste andere groep: alleen groepen van minstens drie spelers tellen mee
  const beste = (S?.anderen || []).filter(g => g.n >= 3).sort((a, b) => b.pts - a.pts)[0], b = $('gscore').querySelector('.best');
  b.hidden = !beste;
  if (beste) { b.textContent = '🏆 ' + beste.naam; b.appendChild(el('b', '', nl(beste.pts))); }
}

// ---------- Kaart van vandaag ----------
let kaartVan = '';
function zetKaart(v) {
  const sig = JSON.stringify([v.kaart.sets, v.kaart.exits]);
  if (sig === kaartVan) return; kaartVan = sig;
  for (const [id, d] of Object.entries(v.kaart.sets)) { Object.assign(N[id], d); btn[id].querySelector('span').textContent = d.label; }
  for (const [e, f] of Object.entries(v.kaart.exits)) { EXIT[e] = f; Object.assign(F[f], v.kaart.finales[f]); F[f].y = [70, 190, 310, 430][+e[1] - 1]; }
  fit();
}

// ---------- Klok ----------
const fractie = () => S && S.faseDuur ? Math.min(1, Math.max(0, (nu() - S.faseStart) / (S.faseDuur * 1000))) : 0;
// Resterende tijd van de fase, in de seconden van de echte training (in demotempo loopt die sneller).
const rest = () => !S || !S.eindigt ? 0 : Math.max(0, (S.eindigt - nu()) / 1000) * (S.fasePlan ? S.fasePlan / S.faseDuur : 1);
const totaal = () => S && S.faseDuur ? (S.fasePlan || S.faseDuur) : 1;
function tik() {
  if (!S) return;
  const s = Math.round(S.klok + fractie() * S.fasePlan);
  $('hour').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  $('hourbar').style.width = Math.min(100, s / 2700 * 100) + '%';
  const r = rest(), t = totaal();
  if (['wstem', 'stem', 'winkel'].includes(S.fase)) { $('p-clock').textContent = fmt(r); countdown($('panel'), r, t); }
  if (['muziek', 'slot'].includes(S.fase)) {
    // Klinken er meer nummers in de ronde, dan telt de klok af naar het einde van de vragen over dit nummer.
    const d = S.ronde?.van ? S.ronde.tot ?? S.eindigt : null, sch = S.fasePlan ? S.fasePlan / S.faseDuur : 1, rr = d ? Math.max(0, (d - nu()) / 1000) * sch : r, tt = d ? Math.max(1, (d - S.ronde.van) / 1000 * sch) : t;
    $('pz-clock').textContent = fmt(rr); countdown($('puzzle'), rr, tt); document.querySelectorAll('.slotrest').forEach(e => { e.textContent = 'nog ' + fmt(r); }); if (!$('panel').hidden) { $('p-clock').textContent = fmt(rr); countdown($('panel'), rr, tt); }
  }
  if (['pak', 'warmup', 'set', 'finale'].includes(S.fase)) { $('w-clock').textContent = fmt(r); $('w-bar').style.width = Math.max(0, 100 - fractie() * 100) + '%'; wissel(); beweeg(); winkelStraks(); }
  seinen();
}
setInterval(tik, 200);

// Na elke set gaat de winkel open; de laatste 15 seconden van de set waarschuwt het scherm daarvoor, met een deuntje.
let winkelGewaarschuwd = false;
function winkelStraks() {
  const w = $('w-winkel'), toon = S.fase === 'set' && rest() <= 15;
  w.hidden = !toon;
  if (toon) { w.textContent = '● Winkel open over ' + fmt(rest()) + ' · pak je telefoon'; if (!winkelGewaarschuwd) { winkelGewaarschuwd = true; sein(SEIN.winkel); } }
  else if (S.fase !== 'set') winkelGewaarschuwd = false;
}

// Welk stuk van het oefenblok nu loopt: [nummer, seconden erin, [tekst, duur, rust]].
function stuk() {
  const seg = S.blok?.seg || [];
  let t = fractie() * S.fasePlan, i = 0;
  while (i < seg.length - 1 && t >= seg[i][1]) { t -= seg[i][1]; i++; }
  return [i, t, seg[i]];
}
// De hoeveelste ronde stuk i is: [nummer, totaal, woord]. Staat de telling al in de tekst ("Minuut 2 van 5",
// "Ronde 1 van 6 · Squat"), dan geldt die; anders tellen de werkstukken. Tijdens rust telt de ronde die net was. Geen vaste rondes: null.
function ronde(i) {
  const seg = S.blok?.seg || [];
  let j = i; while (j > 0 && seg[j][2]) j--;
  const m = /(\w+) (\d+) van (\d+)/.exec(seg[j]?.[0] || '');
  if (m) return [+m[2], +m[3], m[1].toLowerCase()];
  const werk = seg.filter(x => !x[2]).length;
  return werk > 1 ? [seg.slice(0, j + 1).filter(x => !x[2]).length, werk, 'ronde'] : null;
}
const NOG = { ronde: 'rondes', minuut: 'minuten' };
// Wisselklok: wat de groep nu doet, de hoeveelste ronde het is, hoe lang nog, en wat er daarna komt.
function wissel() {
  const nuEl = $('w-nu'), seg = S.blok?.seg || [];
  if (S.fase === 'pak') { nuEl.hidden = false; nuEl.className = 'nu pak'; nuEl.innerHTML = '<b></b><i></i><small></small>'; nuEl.querySelector('b').textContent = 'Pak je spullen'; nuEl.querySelector('i').textContent = fmt(rest()); nuEl.querySelector('small').textContent = S.blok.mat ? 'Nodig: ' + S.blok.mat.toLowerCase() : 'Zoek een plek'; return; }
  if (!seg.length) { nuEl.hidden = true; return; }
  const [i, t, [tekst, sec, rust]] = stuk(), hierna = seg.slice(i + 1).find(x => x[0] !== tekst && !(rust && x[2]));
  nuEl.hidden = false; nuEl.className = 'nu' + (rust ? ' rust' : '');
  nuEl.innerHTML = '<b></b><i></i><small></small>'; nuEl.querySelector('b').textContent = tekst; nuEl.querySelector('i').textContent = fmt(sec - t);
  const r = ronde(i), tel = !r ? '' : (/ van /.test(tekst) || rust ? '' : 'Ronde ' + r[0] + ' van ' + r[1] + ' · ') + (r[0] === r[1] ? (rust ? '' : 'laatste ' + r[2]) : 'nog ' + (r[1] - r[0]) + ' ' + (r[1] - r[0] === 1 ? r[2] : NOG[r[2]] || r[2]));
  nuEl.querySelector('small').textContent = [tel, hierna ? 'hierna: ' + hierna[0] : ''].filter(Boolean).join(' · ');
}

// Geluidsseinen bij het oefenen. Ze klinken op de telefoon die de muziek speelt (dus over de AquaSound); bij een wissel en
// bij de winkel trillen de andere telefoons. Elke toon: [hoogte, seconden later, lengte].
// Dezelfde telefoon zegt ook hardop wat de groep gaat doen en wanneer het rust is, met de stem van de telefoon zelf.
const SEIN = {
  start: [[880, 0, .7]],                                   // lange hoge toon: beginnen
  rust: [[440, 0, .7]],                                    // lange lage toon: rust, of het blok is klaar
  tel: [[660, 0, .12]],                                    // korte tik: nog 3, 2, 1
  half: [[1175, 0, .12], [1175, .2, .12]],                 // twee korte hoge tikken: halverwege
  winkel: [[660, 0, .16], [880, .2, .16], [1320, .4, .5]], // oplopend deuntje: de winkel gaat bijna open
};
let zachter = null, zachtTot = 0;
// De muziek even zachter, zodat een sein of de stem erbovenuit komt (een iPhone laat dat niet toe; daar klinkt het over de muziek heen).
function zacht(sec) {
  speler.volume = .3; zachtTot = Math.max(zachtTot, Date.now() + sec * 1000);
  clearTimeout(zachter); zachter = setTimeout(() => { speler.volume = 1; }, zachtTot - Date.now() + 150);
}
// Hardop zeggen, even na het sein zodat toon en stem niet door elkaar klinken.
function zeg(tekst, na = .9) {
  if (!S?.muziek.ikSpeel || !window.speechSynthesis || !tekst) return;
  setTimeout(() => {
    try {
      const u = new SpeechSynthesisUtterance(tekst.replace(/ [·+] /g, m => m.includes('+') ? ' en ' : '. ')), stemmen = speechSynthesis.getVoices();
      u.lang = 'nl-NL'; u.voice = stemmen.find(x => /^nl.NL/i.test(x.lang)) || stemmen.find(x => /^nl/i.test(x.lang)) || null;
      speechSynthesis.speak(u); zacht(1 + tekst.length * .08);
    } catch {}
  }, na * 1000);
}
function sein(tonen, tril = true) {
  if (tril) { try { if (navigator.vibrate) navigator.vibrate(120); } catch {} }
  if (!S?.muziek.ikSpeel) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    let eind = 0;
    for (const [freq, na, lang] of tonen) {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + na;
      o.type = 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.8, t + .02); g.gain.setValueAtTime(.8, t + lang - .05); g.gain.exponentialRampToValueAtTime(.0001, t + lang);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + lang + .05); eind = Math.max(eind, na + lang);
    }
    zacht(eind);
  } catch {}
}
// Volgt de klok van het oefenblok en geeft de seinen: beginnen, halverwege, aftellen naar elke wissel, rust en einde.
let seinStuk = '', seinTel = 0, seinHalf = false, seinKlaar = false;
function seinen() {
  const oefen = ['warmup', 'set', 'finale'].includes(S.fase);
  if (!oefen && S.fase !== 'pak') { if (seinStuk && !seinStuk.startsWith('pak')) { sein(SEIN.rust); if (!seinKlaar) zeg('Klaar'); } seinStuk = ''; seinKlaar = false; return; }
  const [i, t, seg] = oefen ? stuk() : [0, 0, null];
  const duur = seg ? seg[1] : totaal(), over = seg ? duur - t : rest(), rust = !!seg?.[2];
  const id = S.fase + '|' + S.faseStart + '|' + i, snel = S.fasePlan && S.fasePlan / S.faseDuur > 1.5;
  if (id !== seinStuk) {
    // Geen sein bij het eerste beeld na (her)laden; wel bij elke wissel die de telefoon zelf ziet gebeuren.
    if (seinStuk && oefen) {
      sein(rust ? SEIN.rust : SEIN.start);
      const r = seg && ronde(i);
      // De rust na het laatste werkstuk is geen wissel meer: de groep is klaar.
      seinKlaar = rust && i === S.blok.seg.length - 1;
      if (!snel) zeg(seinKlaar ? 'Klaar' : !seg ? 'Start' : rust || / van /.test(seg[0]) || !r ? seg[0] : (r[0] === r[1] ? 'Laatste ronde' : 'Ronde ' + r[0] + ' van ' + r[1]) + '. ' + seg[0]);
    }
    // Bij "Pak je spullen" hoort de groep wat er komt en hoe het gaat (alleen als de telefoon het begin meemaakt).
    if (!oefen && !snel && duur - over < 3) zeg('Pak je spullen' + (S.blok.mat ? ': ' + S.blok.mat.toLowerCase() : '') + '. ' + S.blok.titel + '. ' + (S.blok.hoe || ''), 0);
    seinStuk = id; seinTel = 0; seinHalf = over < duur / 2;
  }
  if (snel) return; // snelle proefronde: alleen de wissels
  const n = Math.ceil(over);
  if (n >= 1 && n <= 3 && n !== seinTel) { seinTel = n; sein(SEIN.tel, false); }
  if (oefen && !rust && duur >= 40 && !seinHalf && over <= duur / 2) { seinHalf = true; sein(SEIN.half, false); if (S.blok.arm && duur >= 45) zeg('Wissel van arm'); }
}

// ---------- Fases ----------
function verberg(...ids) { ids.forEach(id => { $(id).hidden = true; }); }

function toonLobby(v) {
  verberg('puzzle', 'workout', 'dank', 'finish');
  $('p-verder')?.remove();
  panel('', '', '', { close: false, kind: 'training' });
  $('p-ctx').firstChild.textContent = '▶'; $('p-ctx').lastChild.textContent = 'Klaar voor de start';
  const box = el('div', 'lobby'), wie = el('div', 'wie');
  v.spelers.forEach(p => { const s = el('span'); s.innerHTML = avatarSVG(p.av, 26); s.appendChild(document.createTextNode(p.id === v.ik ? p.naam + ' (jij)' : p.naam)); wie.appendChild(s); });
  box.appendChild(wie);
  const rij1 = el('div', 'rij');
  const bb = el('button', '', v.muziek.ikSpeel ? '🔊 Deze telefoon speelt de muziek' : '🔈 Deze telefoon op de AquaSound'); bb.type = 'button'; bb.setAttribute('aria-pressed', String(v.muziek.ikSpeel));
  bb.addEventListener('click', wisselBoombox);
  rij1.appendChild(bb);
  rij1.appendChild(el('small', '', v.muziek.speler ? (v.muziek.ikSpeel ? 'AquaSound aan: draai de knop open. Koppel via bluetooth met "AquaSound". Geen geluid? Kijk of de stekker erin zit.' : 'Muziek via de telefoon van ' + naamVan(v.muziek.speler) + '.') : 'Kiest niemand, dan speelt de telefoon die op Start tikt.'));
  box.appendChild(rij1);
  const rij2 = el('div', 'rij');
  const opnieuw = () => { getekend = ''; teken(); };
  if (startVraag) {
    // Start geldt voor de hele groep: eerst even vragen, met het aantal spelers erbij.
    const n = v.spelers.length;
    rij2.appendChild(el('b', 'vraag', n === 1 ? 'Je bent nog alleen. Toch starten?' : `Start voor iedereen? Jullie zijn met ${n}.`));
    const nee = el('button', '', 'Nog niet'); nee.type = 'button'; nee.addEventListener('click', () => { startVraag = false; opnieuw(); });
    const st = el('button', 'start', 'Ja, start'); st.type = 'button'; st.addEventListener('click', () => { st.disabled = true; startVraag = false; if (!v.muziek.speler) { ontgrendelGeluid(); blijfWakker(); } doe('start', { tempo: mode }).then(r => { if (!r.ok) opnieuw(); }); });
    rij2.append(nee, st);
  } else {
    if (PROEF) [['echt', 'Echte tijden'], ['demo', 'Snelle proefronde']].forEach(([m, l]) => { const b = el('button', '', l); b.type = 'button'; b.setAttribute('aria-pressed', String(mode === m)); b.addEventListener('click', () => { mode = m; opnieuw(); }); rij2.appendChild(b); });
    const terug = el('button', '', '‹ Terug'); terug.type = 'button'; terug.title = 'Naam, poppetje of groepstijd aanpassen';
    terug.addEventListener('click', async () => { terug.disabled = true; const r = await doe('weg'); if (r.ok) verlaat(); else terug.disabled = false; });
    const st = el('button', 'start', 'Start'); st.type = 'button'; st.addEventListener('click', () => { startVraag = true; opnieuw(); });
    rij2.append(terug, st);
  }
  box.appendChild(rij2);
  $('p-opts').appendChild(box);
}

function toonStem(v) {
  verberg('puzzle', 'workout', 'dank', 'finish');
  const st = v.stem, dubbel = v.dubbel, ikDubbel = dubbel && dubbel === v.ik;
  panel(ikDubbel ? '★ dubbele stem' : dubbel ? '★ ' + naamVan(dubbel) : '', '', '', { close: false, kind: 'training' });
  const box = $('p-opts');
  st.opties.forEach(o => {
    const b = el('button', 'opt'); b.type = 'button'; b.setAttribute('aria-pressed', String(st.mijn === o.id));
    const sleutel = st.soort === 'finale' ? o.f : o.k, al = sleutel && gedaan.has(sleutel) ? ' · ✓ AL GEDAAN' : '';
    // Ronde 1 heeft vier keuzes en vanaf elk daarvan is elke finale nog bereikbaar: de finalestippen zeggen dan niets en maken plaats.
    const vier = st.opties.length > 2;
    const dots = st.soort === 'set' && !vier ? `<span class="dots">${[...reach(o.id)].sort().map(k => `<i style="background:${F[k].color}" title="${F[k].name}">${F[k].icon}</i>`).join('')}</span>` : '';
    b.innerHTML = `<b></b><strong></strong>${o.work && st.soort !== 'warm' ? '<small></small>' : ''}${dots}<span class="intlabel">${TIERS[o.int - 1].name}${o.int > 1 && st.soort !== 'warm' ? '<em>slotronde +' + fmt(20 * (o.int - 1)) + '</em>' : ''}</span><span class="intbar" style="--int:var(--int${o.int})"></span>`;
    b.querySelector('b').textContent = st.soort === 'warm' ? ' ' : (o.mat || '').toUpperCase() + al;
    b.querySelector('strong').textContent = o.label;
    if (b.querySelector('small')) b.querySelector('small').textContent = o.kort || o.work;
    // Set of finale: alle oefeningen voluit en groot op de kaart, met materiaal en vorm eronder. Niets wordt afgekapt.
    if (st.soort !== 'warm' && o.oef) {
      b.classList.add('ruim'); if (vier) b.classList.add('vier');
      if (st.soort === 'set') { b.querySelector('strong').textContent = o.oef.join(' · '); b.querySelector('small').textContent = [o.mat, o.vorm].filter(Boolean).join(vier ? '\n' : ' · ') + al.toLowerCase(); }
      else b.querySelector('small').textContent = o.oef.join(' · ') + al.toLowerCase();
    }
    b.addEventListener('click', () => { st.mijn = o.id; [...box.children].forEach(x => x.setAttribute('aria-pressed', String(x === b))); doe('stem', { keuze: o.id }); });
    box.appendChild(b);
  });
  const wie = $('p-voted'); wie.innerHTML = '';
  v.spelers.forEach(p => { const klaar = st.gestemd.includes(p.id), s = el('span', klaar ? '' : 'nog'); s.innerHTML = avatarSVG(p.av, 22) + '<em style="font-style:normal"></em><i>' + (klaar ? '✓' : '…') + '</i>'; s.querySelector('em').textContent = p.id === v.ik ? 'Jij' : p.naam; wie.appendChild(s); });
  choosing = st.soort === 'warm' ? [] : st.opties.map(o => o.id).filter(id => N[id]); renderMap();
  tapVote = id => { if (st.opties.some(o => o.id === id)) doe('stem', { keuze: id }); };
  verderInVlak(v);
  tik();
  // Past de tekst niet op de kaarten (kleine telefoon, vier keuzes), dan worden de letters kleiner tot alles erop staat.
  box.style.fontSize = '';
  for (let f = .98; f > .6 && [...box.children].some(c => c.scrollHeight > c.clientHeight + 1); f -= .02) box.style.fontSize = f + 'em';
}

// "Volgende": tikt iedereen die verbonden is erop, dan gaat het spel meteen door naar de volgende stap.
function verderKnop(v, cls) {
  // "Pak je spullen": heeft iedereen getikt, dan heeft de server de klok ingekort tot 5 seconden.
  const ik = v.verder.includes(v.ik), kort = v.fase === 'pak' && v.eindigt < v.faseStart + v.faseDuur * 1000 - 500;
  const b = el('button', cls + ' verder' + (ik || kort ? ' aan' : ''), kort ? '✓ Iedereen is klaar: we beginnen' : (ik ? '✓ Wacht op de rest · ' : (['warmup', 'set', 'finale'].includes(v.fase) ? 'Klaar › ' : 'Volgende › ')) + v.verder.length + '/' + v.spelers.length);
  b.type = 'button'; b.disabled = ik || kort; b.addEventListener('click', () => { b.disabled = true; doe('volgende'); });
  return b;
}
function verderInVlak(v) { const oud = $('p-verder'); if (oud) oud.remove(); const b = verderKnop(v, 'pbtn'); b.id = 'p-verder'; $('p-voted').after(b); }

// De poppetjes op het oefenscherm doen allemaal hetzelfde, precies tegelijk: de oefening van het stuk dat nu loopt.
// Bij rust en wissel staan ze stil. Heeft het blok geen vaste wissels (of noemt het stuk geen oefening, zoals
// "Minuut 2 van 5"), dan doen ze samen om de beurt de oefeningen van het blok, elk 6 seconden.
let crewMove = null;
function beweeg() {
  const b = S.blok, alle = movesFor((b.titel + ' ' + b.werk).replace(/emom|amrap|tabata|ladder|continu/gi, ''));
  const s = S.fase !== 'pak' && b.seg?.length ? stuk()[2] : null;
  const m = S.fase === 'pak' ? alle[0] : s?.[2] ? '' : (s && movesFor(s[0], [])[0]) || alle[Math.floor((nu() - S.faseStart) / 6000) % alle.length];
  if (m === crewMove) return; crewMove = m;
  for (const f of $('w-crew').children) { f.className = 'fig' + (m ? ' a-' + m : ''); f.querySelector('.kb')?.remove(); if (m === 'swing') f.querySelector('.body').after(el('i', 'kb')); }
}

let blokGetekend = '';
function toonBlok(v) {
  verberg('puzzle', 'dank', 'finish'); hidePanel();
  const b = v.blok, sig = b.titel + '|' + v.spelers.length;
  if (sig !== blokGetekend) {
    blokGetekend = sig;
    termen($('w-title'), b.titel); termen($('w-work'), b.hoe || b.werk); $('w-uitleg').hidden = true;
    { const k = el('button', 'term vorm', vormVan(b)[1]); k.type = 'button'; k.onclick = () => toonUitleg(VORM); $('w-work').prepend(k, ' '); }
    $('w-extra').textContent = TIERS[b.int - 1].name;
    const crew = $('w-crew'); crew.innerHTML = ''; crewMove = null;
    v.spelers.forEach(p => { const f = el('div', 'fig'); f.innerHTML = '<div class="body">' + avatarSVG(p.av, 80) + '</div><small></small>'; f.querySelector('small').textContent = p.id === v.ik ? 'Jij' : p.naam; crew.appendChild(f); });
    if (b.k) markDone(b.k); if (b.finale) markDone(b.finale);
  }
  const items = v.spelers.find(p => p.id === v.ik)?.items || {}, box = $('w-btns'); box.innerHTML = '';
  { const k = el('button', 'wbtn', 'ⓘ Uitleg'); k.type = 'button'; k.onclick = uitlegNu; box.appendChild(k); }
  if (items.skip > 0) { const k = el('button', 'wbtn', '⏭ Overslaan (' + items.skip + ')'); k.type = 'button'; k.onclick = () => doe('skip'); box.appendChild(k); }
  if (!v.muziek.speler) { const k = el('button', 'wbtn', '🔈 Speel de muziek op deze telefoon'); k.type = 'button'; k.onclick = wisselBoombox; box.appendChild(k); }
  box.appendChild(verderKnop(v, 'wbtn')); // ook tijdens het oefenen: tikt iedereen op Klaar, dan gaat de groep door
  if (items.toeter > 0) { const k = el('button', 'wbtn', '📣 Toeter'); k.type = 'button'; k.onclick = () => doe('toeter'); box.appendChild(k); }
  $('workout').classList.toggle('pakken', v.fase === 'pak');
  $('workout').hidden = false; tik(); pasBlok();
}
// Past het oefenscherm niet (lange tekst, kleine telefoon), dan worden de letters van de tekst kleiner tot de knoppen in beeld zijn.
function pasBlok() {
  const t = $('w-work'), r = x => $(x).getBoundingClientRect(), past = () => r('w-title').top >= r('workout').top && r('w-btns').bottom <= r('workout').bottom;
  t.style.fontSize = '';
  for (let px = 14; px >= 11 && !past(); px--) t.style.fontSize = px + 'px';
}

function toonWie(v) {
  const box = $('pz-who'); box.innerHTML = '';
  v.spelers.forEach(p => {
    const w = v.ronde.wie[p.id]; if (!w) return;
    const zelf = p.id === v.ik, d = el('div', w.klaar ? 'klaar' : '');
    const it = zelf ? (p.items ? '⏭'.repeat(p.items.skip) + '↻'.repeat(p.items.herkans) + '★'.repeat(p.items.stem) + '📣'.repeat(p.items.toeter) : '') : '';
    d.innerHTML = avatarSVG(p.av, 20) + '<em></em><b></b><small></small>';
    d.querySelector('em').textContent = zelf ? 'Jij' : p.naam;
    d.querySelector('b').textContent = p.punten + w.punten;
    d.querySelector('small').textContent = (w.klaar ? '✓ klaar' : 'bezig…') + (it ? ' · ' + it : '');
    box.appendChild(d);
  });
}

// Slotronde: het vlak links is groter, licht op en toont hoe lang de slotronde nog duurt. Tikken erop geeft een korte uitleg.
let slotUitleg = false;
function slotVlak(c) { c.innerHTML = '<b>♫</b><span>Slotronde</span><em class="slotrest"></em><i>ⓘ uitleg</i>'; }
function sluitSlotUitleg() { if (slotUitleg) { slotUitleg = false; $('p-close').textContent = 'Terug naar de kaart'; } }
function toonSlotUitleg() {
  slotUitleg = true; $('puzzle').hidden = true;
  panel('♫ SLOTRONDE', 'Zo werkt de slotronde', 'Het laatste onderdeel duurt ' + fmt(S.slot) + '. Steeds een nieuw nummer met acht vragen, hooguit 45 seconden per nummer. Is iedereen klaar, dan komt het volgende meteen. Links staat hoe lang de slotronde nog duurt. Daarna volgt de uitslag.', { kind: 'slot' });
  slotVlak($('p-ctx')); $('p-close').textContent = 'Terug naar de vragen'; tik();
}
document.addEventListener('click', e => { if (S?.fase === 'slot' && !slotUitleg && e.target.closest?.('[data-kind="slot"] .ctx')) toonSlotUitleg(); });

// Vragenronde over één nummer tegelijk: je bladert vrij door de acht vragen. Fout = rood, en je mag één keer opnieuw kiezen (1 punt).
let vraagNr = 0, rondeVan = '';
const eersteOpen = (vragen, vanaf = 0) => { for (let i = 0; i < vragen.length; i++) { const k = (vanaf + i) % vragen.length; if (vragen[k].stand === 'open') return k; } return -1; };
function toonVraag(v) {
  verberg('workout', 'dank', 'finish');
  const r = v.ronde, slot = r.soort === 'slot';
  const kind = slot ? 'slot' : 'muziek';
  if (slot) slotVlak($('pz-ctx')); else $('pz-ctx').innerHTML = '<b>♫</b><span>Muziekronde</span>';
  toonWie(v);
  if (slot && slotUitleg) return; // de uitleg van de slotronde staat open tot de speler hem sluit
  if (!r.mijn) { $('puzzle').hidden = true; panel('♫ ' + (slot ? 'SLOTRONDE' : 'MUZIEKRONDE'), 'De ronde loopt', 'Je doet mee vanaf de volgende ronde.', { close: false, kind }); if (slot) slotVlak($('p-ctx')); tik(); return; }
  if (r.mijn.klaar) {
    $('puzzle').hidden = true;
    const goed = r.vragen.filter(q => q.stand === 'goed').length;
    panel('♫ ' + (slot ? 'SLOTRONDE' : 'MUZIEKRONDE'), goed + ' van ' + r.vragen.length + ' in één keer goed', r.mijn.punten + (r.mijn.punten === 1 ? ' punt' : ' punten') + (r.deel < r.delen ? ' · hierna volgt het vorige nummer' : ''), { close: false, kind });
    if (slot) slotVlak($('p-ctx'));
    $('panel').dataset.uitslag = goed === r.vragen.length ? 'goed' : 'fout'; tik(); return;
  }
  hidePanel();
  // Nieuwe ronde of nieuw nummer: begin bij de eerste open vraag.
  const sig = r.soort + '|' + r.vragen.map(q => q.tekst).join('|');
  if (sig !== rondeVan) { rondeVan = sig; vraagNr = Math.max(0, eersteOpen(r.vragen)); }
  if (vraagNr >= r.vragen.length) vraagNr = 0;
  const q = r.vragen[vraagNr], items = v.spelers.find(p => p.id === v.ik)?.items || {};
  $('puzzle').classList.remove('fb-goed', 'fb-fout'); $('pz-mark').hidden = true; $('puzzle').dataset.kind = kind;
  $('pz-kind').textContent = `♫ ${vraagNr + 1}/8` + (r.delen > 1 ? ` · nummer ${r.deel} van ${r.delen}` : '');
  // Stand per vraag: ● in één keer goed, ◐ herkanst, ✕ fout, ○ open
  let dots = $('pz-dots'); if (!dots) { dots = el('div', 'dots8'); dots.id = 'pz-dots'; $('pz-kind').after(dots); }
  dots.innerHTML = ''; r.vragen.forEach((x, i) => { const d = el('i', x.stand + (i === vraagNr ? ' nu' : '')); d.addEventListener('click', () => { vraagNr = i; getekend = ''; teken(); }); dots.appendChild(d); });
  const h = $('pz-q'); h.textContent = q.tekst;
  const nav = el('span', 'qnav');
  const knop = (tekst, label, fn, cls = '') => { const b = el('button', cls, tekst); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('click', fn); nav.appendChild(b); return b; };
  const ga = d => { vraagNr = (vraagNr + d + r.vragen.length) % r.vragen.length; getekend = ''; teken(); };
  knop('‹', 'Vorige vraag', () => ga(-1)); knop('›', 'Volgende vraag', () => ga(1));
  const kb = knop('Klaar', 'Ik ben klaar met de vragen over dit nummer', () => { kb.disabled = true; doe('klaar').then(u => { if (!u.ok) kb.disabled = false; }); }, 'klaar');
  h.appendChild(nav);
  const ans = $('pz-ans'); ans.className = 'answers stack'; ans.innerHTML = '';
  const open = q.stand === 'open'; let bezig = false;
  q.opties.forEach((tekst, i) => {
    const mis = q.mis.includes(i), goedAntw = !open && q.juist === i;
    const b = el('button', (mis ? 'fout ' : '') + (goedAntw ? (q.stand === 'fout' ? 'juist' : 'goed') : ''), tekst); b.type = 'button'; b.disabled = !open || mis;
    b.addEventListener('click', async () => {
      if (bezig) return; bezig = true; [...ans.children].forEach(x => { x.disabled = true; });
      wachtTot = Date.now() + 3000;
      const u = await doe('antwoord', { nr: q.nr, keuze: i });
      if (!u.ok) { wachtTot = 0; getekend = ''; teken(); return; }
      b.classList.add(u.goed ? 'goed' : 'fout'); $('puzzle').classList.add(u.goed ? 'fb-goed' : 'fb-fout');
      $('pz-mark').textContent = u.goed ? '✓' : '✗'; $('pz-mark').hidden = false;
      if (u.goed) { $('pz-note').textContent = 'Goed! +' + u.pt + (u.mu ? ' · +' + u.mu + ' ●' : ''); if (u.mu) muntenFeest(u.mu + 1); }
      else if (u.stand === 'open') $('pz-note').textContent = 'Fout · kies nog één keer (1 punt)';
      else { $('pz-note').textContent = 'Fout'; if (ans.children[u.juist]) ans.children[u.juist].classList.add('juist'); }
      // Goed of definitief fout: door naar de volgende open vraag. Eerste fout: blijf hier voor de herkansing.
      const blijf = !u.goed && u.stand === 'open', wacht = u.goed ? 900 : blijf ? 500 : 1300;
      wachtTot = Date.now() + wacht;
      setTimeout(() => { if (!blijf && S?.ronde?.vragen) { const n = eersteOpen(S.ronde.vragen, vraagNr + 1); if (n >= 0) vraagNr = n; } getekend = ''; teken(); }, wacht + 20);
    });
    ans.appendChild(b);
  });
  $('pz-note').textContent = open ? (q.mis.length ? 'Fout · kies nog één keer (1 punt)' : '') : { goed: 'In één keer goed', her: 'Goed bij de herkansing', item: 'Goed met een extra herkansing', fout: 'Fout' }[q.stand];
  if (q.stand === 'fout' && items.herkans > 0) { const hb = el('button', 'streep', '↻ Extra herkansing (' + items.herkans + ')'); hb.type = 'button'; hb.addEventListener('click', () => doe('herkans', { nr: q.nr })); h.appendChild(hb); }
  $('pz-submit').hidden = true; $('puzzle').hidden = false; tik();
}

function toonWinkel(v) {
  verberg('puzzle', 'workout', 'dank', 'finish');
  const w = v.winkel, ik = v.spelers.find(p => p.id === v.ik);
  panel('WINKEL', '', '', { close: false, kind: 'winkel' });
  verderInVlak(v);
  const box = $('p-opts');
  if (w.aanbod) {
    const lijst = el('div', 'liedjes');
    w.aanbod.forEach(l => { const b = el('button'); b.type = 'button'; b.appendChild(el('b', '', l.titel)); b.appendChild(el('span', '', l.artiest)); b.addEventListener('click', () => doe('kies', { n: l.n }).then(r => { if (r.ok) toast('♫ ' + l.titel + ' komt eraan'); })); lijst.appendChild(b); });
    box.appendChild(lijst);
  } else w.items.forEach(it => {
    const b = el('button', 'opt'); b.type = 'button'; b.innerHTML = `<b>${it.prijs} ●</b><strong></strong><small></small>`; b.querySelector('strong').textContent = it.naam; b.querySelector('small').textContent = it.wat;
    b.disabled = !ik || !!w.gekocht; if (w.gekocht === it.id) b.setAttribute('aria-pressed', 'true');
    b.addEventListener('click', () => doe('koop', { item: it.id }).then(r => { if (r.ok) toast(it.naam + ' gekocht'); }));
    box.appendChild(b);
  });
  tik();
}

// Uitslag over alle groepen, in twee lijsten: groepen (gemiddelde score per speler, met de zwaarte als balk zonder cijfers) en
// personen (alle spelers van alle groepen). Andere groepen tellen mee vanaf drie spelers. Gelijke score = gelijke plaats.
let uitslagTab = 'g', uitslagLijst = { g: [], p: [] }, plaatje = null;
const nlGetal = x => x.toFixed(1).replace('.', ',');
function uitslagLijsten(v) {
  const anderen = (v.anderen || []).filter(g => g.n >= 3);
  const plaats = (rij, score) => rij.sort((a, b) => score(b) - score(a)).map((x, i, r) => ({ ...x, nr: r.findIndex(y => score(y) === score(x)) + 1 }));
  return {
    g: plaats([...anderen.map(g => ({ naam: g.naam, pts: g.pts, zwaarte: g.zwaarte })), { naam: 'Jullie · ' + v.naam, pts: v.uitslag.pts, zwaarte: v.uitslag.zwaarte, ons: true }], x => x.pts),
    p: plaats([...anderen.flatMap(g => (g.spelers || []).map(s => ({ naam: s.naam, groep: g.naam, punten: s.punten }))), ...v.spelers.map(s => ({ naam: s.naam + (s.id === v.ik ? ' (jij)' : ''), groep: v.naam, punten: s.punten, ons: s.id === v.ik }))], x => x.punten),
  };
}
// De beste vijf; staat de eigen groep of speler daar niet bij, dan staat die op de vijfde regel met de eigen plaats.
function toonLijst(tab) {
  uitslagTab = tab; const groepen = tab === 'g', alle = uitslagLijst[tab], ik = alle.findIndex(x => x.ons);
  $('fi-tab-g').setAttribute('aria-pressed', String(groepen)); $('fi-tab-p').setAttribute('aria-pressed', String(!groepen));
  $('fi-klassement').classList.toggle('personen', !groepen); $('fi-kop-pt').textContent = groepen ? 'gemiddeld' : 'punten';
  const box = $('fi-kl'); box.innerHTML = '';
  (ik < 5 ? alle.slice(0, 5) : [...alle.slice(0, 4), alle[ik]]).forEach(x => {
    const d = el('div', 'kl-row' + (x.ons ? ' ons' : '')); d.innerHTML = '<i></i><span></span><b></b>' + (groepen ? '<div class="kl-bar"><i></i></div>' : '');
    d.querySelector('i').textContent = x.nr; d.querySelector('span').textContent = x.naam; d.querySelector('b').textContent = groepen ? nlGetal(x.pts) : x.punten;
    if (groepen) d.querySelector('.kl-bar i').style.width = Math.round(Math.min(1, x.zwaarte) * 100) + '%'; else d.querySelector('span').appendChild(el('small', '', x.groep));
    box.appendChild(d);
  });
}
$('fi-tab-g').addEventListener('click', () => toonLijst('g')); $('fi-tab-p').addEventListener('click', () => toonLijst('p'));

// De uitslag als afbeelding om te delen of te bewaren: het podium van de eigen groep, de eigen plaats en de plaats van de groep.
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const bestand = blob => new File([blob], 'knalfestijn-uitslag.png', { type: 'image/png' });
async function maakPlaatje(v) {
  const B = 1080, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = B;
  const tekst = (t, px, y, { kleur = '#1D1D1D', w = 700, mid = B / 2, max = B - 100 } = {}) => { x.font = `${w} ${px}px Calibri,Carlito,Candara,"Segoe UI",system-ui,Arial,sans-serif`; x.fillStyle = kleur; x.textAlign = 'center'; x.fillText(t, mid, y, max); };
  const g = x.createLinearGradient(0, 0, 0, B); g.addColorStop(0, '#fff9e9'); g.addColorStop(1, '#ffe2a0'); x.fillStyle = g; x.fillRect(0, 0, B, B);
  x.fillStyle = '#0D3C48'; x.fillRect(0, 0, B, 180);
  tekst('MARTIJNS KNALFESTIJN', 68, 92, { kleur: '#fff' });
  tekst(v.naam + ' · ' + new Date().toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }), 36, 148, { kleur: '#F6A923', w: 400 });
  const r = ranked(), ik = r.find(p => p.id === 'me'), plek = ik ? r.findIndex(p => p.points === ik.points) + 1 : 0;
  if (ik) { tekst(plek === 1 ? ik.name + ' wint!' : ik.name + ': plaats ' + plek + ' van ' + r.length, 80, 285); tekst(ik.points + (ik.points === 1 ? ' punt' : ' punten'), 46, 345, { w: 400 }); }
  const svg = (av, h) => new Promise((ok, mis) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mis; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(avatarSVG(av, h).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')); });
  const voet = 910, trede = [[540, 290, '#F6A923', '#0D3C48', 190], [250, 210, '#0E6F86', '#fff', 160], [830, 150, '#9A5A2C', '#fff', 160]];
  for (let k = 0; k < 3; k++) {
    const p = r[k]; if (!p) continue; const [mid, h, kleur, inkt, pop] = trede[k], top = voet - h;
    x.fillStyle = kleur; x.beginPath(); x.roundRect(mid - 135, top, 270, h, [24, 24, 0, 0]); x.fill();
    tekst(String(k + 1), 84, top + 82, { kleur: inkt, mid }); tekst(p.points + ' pt', 38, top + 128, { kleur: inkt, w: 400, mid });
    try { const i = await svg(p.av, pop); x.drawImage(i, mid - pop / 3, top - pop, pop * 2 / 3, pop); } catch {}
    tekst(p.name, 40, top - pop - 12, { mid, max: 270 });
  }
  const L = uitslagLijsten(v), eg = L.g.find(q => q.ons), ep = L.p.find(q => q.ons);
  tekst(v.naam + ': gemiddeld ' + nlGetal(v.uitslag.pts) + ' punten' + (L.g.length > 1 ? ' · plaats ' + eg.nr + ' van ' + L.g.length + ' groepen' : ''), 36, 985, { w: 400 });
  if (ik && ep && L.p.length > r.length) tekst(ik.name + ': plaats ' + ep.nr + ' van alle ' + L.p.length + ' spelers', 36, 1040, { w: 400 });
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}
async function bewaarUitslag() {
  const b = await plaatje; if (!b) { toast('De afbeelding maken lukte niet'); return; }
  const a = el('a'); a.href = URL.createObjectURL(b); a.download = 'knalfestijn-uitslag.png'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000); toast('Bewaard bij je downloads');
}
async function deelUitslag() {
  const b = await plaatje; if (!b) { toast('De afbeelding maken lukte niet'); return; }
  try { await navigator.share({ files: [bestand(b)], title: 'Martijns Knalfestijn' }); } catch (e) { if (e.name !== 'AbortError') bewaarUitslag(); }
}
$('fi-deel').addEventListener('click', deelUitslag); $('fi-bewaar').addEventListener('click', bewaarUitslag);

function toonUitslag(v) {
  verberg('puzzle', 'workout', 'dank'); hidePanel();
  const r = ranked(), top = r.filter(p => p.points === r[0].points && p.wins === r[0].wins);
  tik(); $('fi-clock').textContent = $('hour').textContent;
  $('fi-group').textContent = v.naam;
  $('fi-title').textContent = top.length > 1 ? 'Gedeelde winst: ' + top.map(p => p.name).join(' en ') : r[0].id === 'me' ? 'Jij wint!' : r[0].name + ' wint!';
  const pod = $('fi-podium'); pod.innerHTML = '';
  [1, 0, 2].forEach(k => { const p = r[k]; if (!p) return; const d = el('div', 'trede t' + (k + 1) + (p.dans ? ' dans' : '')); d.innerHTML = avatarSVG(p.av, k === 0 ? 58 : 46) + '<em></em><div><b>' + (k + 1) + '</b><span></span></div>'; d.querySelector('em').textContent = p.name + (p.id === 'me' ? ' (jij)' : ''); d.querySelector('span').textContent = p.points + ' pt'; pod.appendChild(d); });
  $('fi-rank').innerHTML = ''; r.slice(3).forEach(p => { const li = el('li', p.dans ? 'dans' : ''); if (p.dans) li.innerHTML = avatarSVG(p.av, 34); li.appendChild(document.createTextNode(p.name + (p.id === 'me' ? ' (jij)' : '') + ' · ' + p.points + ' pt')); $('fi-rank').appendChild(li); });
  uitslagLijst = uitslagLijsten(v); toonLijst(uitslagTab);
  // Delen moet direct op de tik volgen: de afbeelding staat daarom al klaar.
  plaatje = maakPlaatje(v).catch(() => null);
  const kanDelen = !!navigator.canShare && navigator.canShare({ files: [bestand(new Blob(['']))] });
  $('fi-deel').hidden = !kanDelen; $('fi-deel').textContent = IOS ? 'Deel of bewaar' : 'Deel'; $('fi-bewaar').hidden = kanDelen && IOS;
  const fe = $('fi-feest'); fe.innerHTML = ''; const kl = ['#F6A923', '#f3c649', '#d9533c', '#0E6F86', '#5dbb4f', '#7fb5d8'];
  for (let i = 0; i < 34; i++) { const e = el('i', ['ballon', 'bubbel', 'confetti'][i % 3]); e.style.left = (Math.random() * 100) + '%'; e.style.setProperty('--k', kl[i % kl.length]); e.style.animationDelay = (-Math.random() * 6) + 's'; e.style.animationDuration = (4 + Math.random() * 4) + 's'; fe.appendChild(e); }
  $('finish').hidden = false;
}

// Tekent de huidige fase opnieuw als er iets zichtbaars veranderd is.
function teken() {
  const v = S; if (!v || !v.ik) return;
  if (Date.now() < wachtTot && ['muziek', 'slot'].includes(v.fase) && v.ronde?.mijn) { toonWie(v); return; }
  const r = v.ronde;
  if (r) toonWie(v);
  const sig = JSON.stringify([v.fase, v.stem, r ? [r.soort, r.mijn?.klaar, r.vragen?.map(q => [q.tekst, q.stand, q.mis.length])] : 0, v.winkel, v.blok?.titel, v.fase === 'lobby' ? [v.spelers.map(p => p.naam), v.muziek.speler, mode] : 0, v.spelers.find(p => p.id === v.ik)?.items, v.dubbel, v.spelers.length, v.verder, v.muziek.speler, r?.deel]);
  if (sig === getekend) return; getekend = sig;
  $('p-verder')?.remove();
  if (!v.stem) { choosing = []; tapVote = null; }
  if (v.fase !== 'slot') sluitSlotUitleg();
  if (v.fase !== 'klaar') klaarGetoond = false;
  switch (v.fase) {
    case 'lobby': toonLobby(v); break;
    case 'wstem': case 'stem': toonStem(v); break;
    case 'pak': case 'warmup': case 'set': case 'finale': toonBlok(v); break;
    case 'muziek': case 'slot': toonVraag(v); break;
    case 'winkel': toonWinkel(v); break;
    case 'dank': verberg('puzzle', 'workout', 'finish'); hidePanel(); $('dank').hidden = false; break;
    case 'klaar': if (!klaarGetoond) { klaarGetoond = true; saveDone(); toonUitslag(v); if (bron) { bron.close(); bron = null; } } break;
  }
}

let vorigeFase = '', signaalNr = null;
// De toeter klinkt op de telefoon die de muziek speelt.
function toeter() {
  if (!S?.muziek.ikSpeel) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); [233, 311].forEach(f => { const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime; o.type = 'sawtooth'; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.35, t + .03); g.gain.setValueAtTime(.35, t + .7); g.gain.exponentialRampToValueAtTime(.0001, t + .9); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 1); }); } catch {}
}
function ontvang(v) {
  S = v; offset = v.now - Date.now();
  if (!v.ik) { verlaat(); return; }
  $('grp').textContent = v.naam;
  players = v.spelers.map(p => ({ id: p.id === v.ik ? 'me' : p.id, sid: p.id, name: p.naam, av: p.av, points: p.punten, wins: p.winst, coins: p.munten, dans: p.dans }));
  leader = v.leider; slotTijd = v.slot; picks = v.keuzes;
  zetKaart(v);
  const verplaatst = cur !== v.cur; cur = v.cur; walked = v.gelopen;
  renderPeople(); renderPicks(); if (verplaatst) place(cur); renderMap();
  if (v.fase !== vorigeFase) {
    if (v.laatste && vorigeFase === 'muziek') toast('★ ' + naamVan(v.laatste.winnaar) + ' wint de ronde · ' + v.laatste.punten + ' punten');
    if (v.fase === 'slot' && v.pot) toast('● Munten ingezet: slotronde +' + fmt(v.pot));
    if (v.fase === 'slot' && v.slotKort) setTimeout(() => toast('Het uur is bijna om: slotronde van ' + fmt(v.slot)), v.pot ? 2600 : 0);
    if (v.fase === 'pak' && v.blok) toast('→ ' + v.blok.titel + ' · ' + TIERS[v.blok.int - 1].name);
    vorigeFase = v.fase;
  }
  if (v.signaal && v.signaal.nr !== signaalNr) {
    if (signaalNr !== null) {
      const g = v.signaal;
      if (g.soort === 'toeter') { toast('📣 ' + naamVan(g.door) + ' toetert'); toeter(); }
      if (g.soort === 'trakteer') toast('🎁 ' + naamVan(g.door) + ' trakteert ' + (g.aan === v.ik ? 'jou' : naamVan(g.aan)) + ' op 5 munten');
      if (g.soort === 'pet') { toast('🧢 Iedereen een oranje pet! Slotronde +1:00'); muntenFeest(4); }
    }
    signaalNr = v.signaal.nr;
  } else if (signaalNr === null) signaalNr = v.signaal ? v.signaal.nr : 0;
  $('geluid').textContent = v.muziek.ikSpeel ? '🔊' : v.muziek.speler ? '🔈' : '🔇'; $('geluid').setAttribute('aria-pressed', String(v.muziek.ikSpeel)); $('geluid').classList.toggle('uit', !v.muziek.speler);
  geluid(v);
  teken(); tik();
}

// ---------- Geluid: één telefoon speelt de muziek voor de groep ----------
const speler = new Audio(); speler.preload = 'auto';
let geluidVan = '';
// Een kwart seconde stilte als geluidsbestand, om het afspelen op de telefoon vrij te geven.
let stilteUrl = null;
function stilte() {
  if (stilteUrl) return stilteUrl;
  const n = 2000, b = new Uint8Array(44 + n), d = new DataView(b.buffer), tekst = (o, t) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); });
  tekst(0, 'RIFF'); d.setUint32(4, 36 + n, true); tekst(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); tekst(36, 'data'); d.setUint32(40, n, true); b.fill(128, 44);
  return (stilteUrl = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
}
// Deze telefoon gaat de muziek spelen (of stopt ermee). Moet direct op een tik volgen, anders mag een telefoon geen geluid starten.
function wisselBoombox() {
  const aan = !(S && S.muziek.ikSpeel);
  if (aan) { ontgrendelGeluid(); blijfWakker(); }
  doe('boombox', { aan }).then(r => { if (r.ok && aan) toast('🔊 Deze telefoon speelt de muziek'); });
}
function ontgrendelGeluid() {
  // Een tik is nodig voordat een telefoon geluid mag afspelen; daarna kan de app zelf nummers starten.
  geluidVan = ''; speler.src = stilte(); speler.play().catch(() => {});
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch {}
  // Ook de stem moet één keer op een tik starten (stil), anders mag een iPhone later niet praten.
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch {}
}
const geluidSig = m => m.n + '|' + (m.fragment ? 'f' + m.start : 'v');
function geluid(v) {
  const m = v.muziek;
  if (!m.ikSpeel || m.n == null) { if (geluidVan) { speler.pause(); geluidVan = ''; $('geluidknop').hidden = true; } return; }
  const sig = geluidSig(m);
  if (sig === geluidVan) return; geluidVan = sig;
  speler.src = `/api/groep/${KEY}/audio/${m.n}`;
  // Laden kan even duren. Is de muziek intussen overgenomen of is er al een ander nummer, dan doet een oud bestand niets meer.
  speler.onloadedmetadata = () => {
    if (geluidVan !== sig) return;
    // Bij de vragen begint een nummer in het midden; een heel nummer gaat verder waar de groep is.
    try { speler.currentTime = Math.min((m.fragment ? speler.duration * .4 : 0) + Math.max(0, (nu() - m.start) / 1000), Math.max(0, speler.duration - 5)); } catch {}
    speel();
  };
  speler.onended = () => { if (geluidVan === sig) doe('liedklaar', { n: m.n }); };
  speler.onerror = () => { if (geluidVan !== sig) return; toast('Geen geluid voor dit nummer'); if (!m.fragment) setTimeout(() => doe('liedklaar', { n: m.n }), 4000); };
}
// Hoort deze telefoon op dit moment het geladen nummer te spelen?
function moetSpelen() {
  const m = S?.muziek;
  return !!m && m.ikSpeel && m.n != null && geluidVan === geluidSig(m);
}
function speel() {
  if (!moetSpelen()) { speler.pause(); $('geluidknop').hidden = true; return; }
  speler.play().then(() => { $('geluidknop').hidden = true; }).catch(() => { $('geluidknop').hidden = false; });
}
// Valt de muziek buiten de app om stil (een telefoontje, bluetooth weg, een sein of de stem die de muziek onderbreekt), dan
// probeert de telefoon het na een tel zelf opnieuw; lukt dat niet, dan staat de knop er om verder te spelen.
speler.addEventListener('pause', () => {
  if (speler.ended || !moetSpelen()) return;
  $('geluidknop').hidden = false;
  setTimeout(() => { if (speler.paused && !speler.ended) speel(); }, 1200);
});

$('geluidknop').addEventListener('click', () => {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch {}
  const m = S?.muziek;
  // Een heel nummer gaat verder waar de groep nu is, niet waar deze telefoon bleef steken.
  if (m && !m.fragment && moetSpelen() && speler.duration) { try { speler.currentTime = Math.min(Math.max(0, (nu() - m.start) / 1000), Math.max(0, speler.duration - 5)); } catch {} }
  speel();
});
// Scherm aan houden zolang de training loopt, zodat de telefoon verbonden blijft en de muziek doorspeelt.
let wakker = null;
async function blijfWakker() { try { if ('wakeLock' in navigator && !wakker) { wakker = await navigator.wakeLock.request('screen'); wakker.addEventListener('release', () => { wakker = null; }); } } catch {} }

// ---------- Verbinding ----------
let gehoord = 0;
function verbind() {
  if (bron) bron.close();
  const stroom = bron = new EventSource(`/api/groep/${KEY}/events`);
  gehoord = Date.now();
  stroom.addEventListener('state', e => {
    if (bron !== stroom) return;
    gehoord = Date.now(); $('verbinding').hidden = true; ontvang(JSON.parse(e.data));
  });
  stroom.addEventListener('ping', () => { if (bron === stroom) gehoord = Date.now(); });
  stroom.onerror = () => {
    if (bron !== stroom) return;
    $('verbinding').hidden = false;
    // EventSource herprobeert zelf zolang het niet definitief gesloten is (bijvoorbeeld na een HTTP 503).
    if (stroom.readyState === 2) setTimeout(() => { if (KEY && bron === stroom) verbind(); }, 3000);
  };
}
// Bewaking: een verbinding kan stilvallen zonder foutmelding (server herstart, wifi wisselt, telefoon sliep even). De server
// stuurt elke 15 seconden een teken van leven. Blijft dat uit, of is de klok van de fase al om zonder nieuws, dan verbindt de
// telefoon opnieuw; de server stuurt dan meteen de actuele stand.
setInterval(() => {
  if (!KEY || !bron) return;
  const stil = Date.now() - gehoord, teLaat = S && S.eindigt && nu() > S.eindigt + 5000;
  if (stil > 40000 || (teLaat && stil > 5000)) { $('verbinding').hidden = false; verbind(); }
}, 5000);
function verlaat() {
  if (bron) { bron.close(); bron = null; }
  S = null; KEY = null; startVraag = false; getekend = ''; blokGetekend = ''; vorigeFase = ''; klaarGetoond = false; kaartVan = ''; signaalNr = null; rondeVan = '';
  try { localStorage.removeItem('knalfeest-groep'); } catch {}
  verberg('puzzle', 'workout', 'dank', 'finish'); hidePanel(); $('start').hidden = false;
}

function sleutel() {
  if (slot) return groupKey(slot);
  const d = new Date(); return 'vrij-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
$('st-go').addEventListener('click', async () => {
  const naam = $('st-name').value.trim().slice(0, 16), meld = t => { $('st-fout').textContent = t; $('st-fout').hidden = !t; };
  if (!naam) { meld('Vul je naam in.'); $('st-name').focus(); return; }
  try { localStorage.setItem('knalfeest-naam', naam); localStorage.setItem('knalfeest-poppetje', JSON.stringify(av)); localStorage.setItem('knalfeest-groepstijd', JSON.stringify(slot)); } catch {}
  KEY = sleutel(); meld(''); $('st-go').disabled = true;
  let actionId; try { actionId = crypto.randomUUID(); } catch { actionId = String(Math.random()).slice(2) + String(Date.now()); }
  let r = { ok: false };
  for (let poging = 0; poging < 3 && !r.ok; poging++) { try { r = await api('join', { naam, av, actionId }); if (!r.ok && r.status < 500) break; } catch { r = { ok: false, message: 'Geen verbinding. Probeer het opnieuw.' }; } }
  $('st-go').disabled = false;
  if (!r.ok) { meld(r.message || 'Meedoen lukt nu niet.'); KEY = null; return; }
  try { localStorage.setItem('knalfeest-groep', KEY); } catch {}
  fetch('/api/profiel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ naam, av }) }).catch(() => {});
  klaarGetoond = false; $('start').hidden = true; blijfWakker(); verbind();
});
// Poppetje dat thuis op de computer is gemaakt: zodra de naam is ingevuld, haalt de telefoon het op.
let profielVan = '', profielT = null;
async function haalProfiel() {
  const naam = $('st-name').value.trim(); if (!naam || naam.toLowerCase() === profielVan) return;
  try {
    const r = await fetch('/api/profiel?naam=' + encodeURIComponent(naam), { cache: 'no-store' }); if (!r.ok) { $('st-profiel').hidden = true; return; }
    const p = await r.json(); profielVan = naam.toLowerCase(); av = { ...DEFAULT_AV, ...p.av }; renderMaker();
    $('st-profiel').textContent = 'Poppetje van ' + p.naam + ' geladen'; $('st-profiel').hidden = false;
  } catch {}
}
$('st-name').addEventListener('input', () => { clearTimeout(profielT); profielT = setTimeout(haalProfiel, 500); });
$('st-name').addEventListener('change', haalProfiel);
$('geluid').addEventListener('click', () => { if (S) wisselBoombox(); });
$('fi-again').addEventListener('click', verlaat);
$('info').addEventListener('click', () => { if (S && (S.stem || S.winkel || S.fase === 'lobby')) return; panel('SPELREGELS', 'Zo werkt het', 'Muziekronde: acht vragen over het nummer dat je hoort. Blader vrij door de vragen en tik op Klaar. Is iedereen klaar, dan volgt het nummer dat daarvoor klonk. In één keer goed: 1, 2 of 3 punten en een munt. Fout? Dan mag je één keer opnieuw kiezen, voor 1 punt. Wie de meeste punten haalt, wint de ronde en krijgt de dubbele stem. Daarna stemt de groep over de volgende set; elke set heeft een vaste zwaarte. Dan is er een minuut om de oefeningen te lezen en je spullen te pakken; tikt iedereen op Volgende, dan begint het na 5 seconden. In de winkel kies je één van drie artikelen. Na de finale volgt de slotronde: 2 minuten, plus 20 seconden per stap zwaarder die jullie kozen. Munten die de groep over heeft, kopen daar tijd bij. Tik tijdens het oefenen op een woord voor uitleg.');
  if (S && S.tempo !== 'echt' && !['lobby', 'klaar'].includes(S.fase)) { const b = el('button', 'pbtn', 'Stop deze proefronde'); b.type = 'button'; b.addEventListener('click', () => doe('stop')); $('p-opts').appendChild(b); } });
$('p-close').addEventListener('click', () => { sluitSlotUitleg(); hidePanel(); getekend = ''; teken(); });
$('u-dicht').addEventListener('click', () => { $('w-uitleg').hidden = true; });
// Uitleg bij wat de groep nu doet: de oefening van dit moment (tijdens rust de volgende), met eronder hoe het blok gaat.
uitlegBlok = () => S && S.blok;
function uitlegNu() {
  const seg = S?.blok?.seg || [], oefen = ['warmup', 'set', 'finale'].includes(S?.fase);
  const [i] = oefen && seg.length ? stuk() : [0], nu = oefen && seg.slice(i).find(x => !x[2]);
  toonUitleg(nu ? oefeningenIn(nu[0])[0] : undefined);
}
$('w-nu').addEventListener('click', uitlegNu);
$('w-crew').addEventListener('click', uitlegNu);
// Niet inzoomen met twee vingers (oudere iPhones luisteren niet naar de instelling in de pagina).
document.addEventListener('gesturestart', e => e.preventDefault());
$('rotate-ok').addEventListener('click', () => $('rotate').classList.add('weg'));
window.addEventListener('resize', fit);
document.addEventListener('visibilitychange', () => { if (document.hidden || !KEY) return; blijfWakker(); if (!klaarGetoond && (!bron || bron.readyState === 2)) verbind(); });
try { const n = localStorage.getItem('knalfeest-naam'); if (n) { $('st-name').value = n; haalProfiel(); } } catch {}

// Schermvullend op een telefoon die dat kan (Android): de adresbalk van de browser neemt in liggende stand veel hoogte in.
// Elke tik probeert het opnieuw, zodat het spel schermvullend blijft als iemand er per ongeluk uit veegt. Een iPhone kan dit niet.
if (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches && document.documentElement.requestFullscreen) {
  document.addEventListener('click', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); }, true);
}

// Na herladen: sluit weer aan bij de groep waarin deze telefoon meedeed.
fit(); renderMap();
(async () => {
  let k = null; try { k = localStorage.getItem('knalfeest-groep'); } catch {}
  if (!k) return;
  KEY = k;
  try {
    const v = await api('state');
    // Alleen een geldige servertoestand mag het hervatten afwijzen; offline is niet hetzelfde als uit de groep.
    if (v.status === 200 && (v.ik === null || v.fase === 'klaar')) { verlaat(); return; }
  } catch {}
  $('start').hidden = true;
  $('verbinding').hidden = false;
  blijfWakker(); verbind(); // EventSource blijft zelf proberen als de telefoon tijdelijk geen netwerk heeft.
})();
