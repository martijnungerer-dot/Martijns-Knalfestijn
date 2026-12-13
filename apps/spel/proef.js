// Proefbalk: doorklikken in de doorloopversie en feedback verzamelen. TIJDELIJK, voor Martijns doorloop.
// Staat sinds 13 december alleen nog in de doorloopversie (tempo 'loop') in beeld: deelnemers en de proefgroep zien geen balk meer.
// Weghalen vóór de kerstweek: dit bestand verwijderen, de regel <script src="/proef.js"> uit index.html halen en `proefBalk` in spel.js weghalen.
// Feedback blijft op dit apparaat (localStorage) tot je hem kopieert of downloadt; er gaat niets naar de server.
'use strict';
(() => {
  if (document.getElementById('pb')) return; // al geladen (bijvoorbeeld door een oudere versie van spel.js in het geheugen van de telefoon)
  const OPSLAG = 'knalfeest-feedback', HOOGTE = 44;
  const SCHERM = { lobby: 'Lobby', wstem: 'Warming-up kiezen', pak: 'Pak je spullen', warmup: 'Warming-up', set: 'Set', finale: 'Finale', muziek: 'Muziekronde', stem: 'Stemmen', winkel: 'Winkel', slot: 'Slotronde', dank: 'Bedankt', klaar: 'Uitslag' };
  const SOORTEN = ['Fout', 'Onduidelijk', 'Idee', 'Goed zo'];
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const knop = (tekst, label, fn, cls = '') => { const b = mk('button', cls, tekst); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; };

  const stijl = mk('style');
  stijl.textContent = `
body.proef{padding-bottom:${HOOGTE + 8}px}
@media (orientation:landscape) and (max-height:520px){body.proef:has(#phone){padding-bottom:0}body.proef .phone{height:calc(100dvh - ${HOOGTE}px - env(safe-area-inset-bottom,0px))}}
@media (max-width:640px){#pb .waar{display:none}}
@media print{#pb{display:none}body.proef{padding-bottom:0}}
#pb{position:fixed;left:0;right:0;bottom:0;height:${HOOGTE}px;box-sizing:content-box;z-index:2147483000;display:flex;align-items:center;gap:6px;overflow-x:auto;padding:0 max(8px,env(safe-area-inset-right,0px)) env(safe-area-inset-bottom,0px) max(8px,env(safe-area-inset-left,0px));background:#1D1D1D;color:#fff;font:700 .85rem/1 var(--font,system-ui,Arial,sans-serif)}
#pb button{flex:none;font:inherit;border:0;border-radius:999px;height:32px;padding:0 12px;background:#3a3735;color:#fff;cursor:pointer;white-space:nowrap}
#pb button.stap{background:var(--st-oranje,#F6A923);color:#1D1D1D}
#pb button[aria-pressed="true"]{background:#F2D541;color:#1D1D1D}
#pb button:disabled{opacity:.4;cursor:default}
#pb .waar{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400;color:#d8cdbf;text-align:center}
body.pb-markeer #phone{cursor:crosshair}
.pb-geel{outline:3px solid #F2D541!important;outline-offset:1px;background-color:#F2D54155!important}
dialog.pb{border:0;border-radius:16px;padding:16px;width:min(520px,92vw);max-height:90dvh;overflow:auto;font:1rem/1.4 var(--font,system-ui,Arial,sans-serif);color:#1D1D1D;box-shadow:0 10px 40px rgba(0,0,0,.35)}
dialog.pb::backdrop{background:#1D1D1D99}
dialog.pb h2{margin:0 0 4px;font-size:1.15rem}
dialog.pb .pb-ctx{margin:0 0 10px;color:#667085;font-size:.85rem}
dialog.pb .soort{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
dialog.pb .soort label{border:2px solid #E9DED0;border-radius:999px;padding:4px 12px;cursor:pointer;font-weight:700}
dialog.pb .soort input{position:absolute;opacity:0}
dialog.pb .soort label:has(input:checked){background:#1D1D1D;color:#fff;border-color:#1D1D1D}
dialog.pb .soort label:has(input:focus-visible){outline:2px solid var(--st-oranje,#F6A923);outline-offset:2px}
dialog.pb textarea{width:100%;box-sizing:border-box;min-height:84px;font:inherit;padding:8px;border:2px solid #E9DED0;border-radius:10px}
dialog.pb .rij{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
dialog.pb .rij button{font:700 .95rem var(--font,system-ui,Arial,sans-serif);border:0;border-radius:999px;padding:9px 16px;cursor:pointer;background:#E9DED0;color:#1D1D1D}
dialog.pb .rij button.hoofd{background:var(--st-oranje,#F6A923)}
dialog.pb ol{margin:8px 0 0;padding:0;list-style:none;display:grid;gap:8px}
dialog.pb li{border:1px solid #E9DED0;border-radius:10px;padding:8px 10px;display:grid;grid-template-columns:1fr auto;gap:2px 8px}
dialog.pb li small{color:#667085}
dialog.pb li p{margin:0;grid-column:1;white-space:pre-wrap}
dialog.pb li button{grid-row:1/3;grid-column:2;align-self:start;border:0;background:none;font-size:1.1rem;cursor:pointer;color:#667085}
dialog.pb .leeg,dialog.pb .meld{color:#667085;margin:8px 0 0}`;
  document.head.appendChild(stijl);

  // ---------- Opslag ----------
  const lees = () => { try { return JSON.parse(localStorage.getItem(OPSLAG)) || []; } catch { return []; } };
  const schrijf = lijst => { try { localStorage.setItem(OPSLAG, JSON.stringify(lijst)); return true; } catch { return false; } };

  // ---------- Waar ben ik: scherm en onderdeel ----------
  function scherm() {
    if (!document.getElementById('phone')) return 'Pagina: ' + (document.title || location.pathname);
    if (typeof S === 'undefined' || !S || !S.ik) return 'Beginscherm (naam en poppetje)';
    let t = SCHERM[S.fase] || S.fase;
    if (['pak', 'warmup', 'set', 'finale'].includes(S.fase) && S.blok) t += ' · ' + S.blok.titel;
    if (['muziek', 'slot'].includes(S.fase)) { const k = document.getElementById('pz-kind'); if (k && k.textContent) t += ' · ' + k.textContent; }
    if (!document.getElementById('w-uitleg').hidden) t += ' · uitleg open';
    return t + (S.tempo === 'loop' ? ' · doorloop' : S.tempo === 'demo' ? ' · snelle proefronde' : '');
  }
  function onderdeel(e) {
    const soort = e.closest('button') ? 'Knop' : e.closest('input,select,textarea') ? 'Invoer' : e.closest('h1,h2,h3') ? 'Titel' : e.closest('svg,img') ? 'Tekening' : 'Tekst';
    const bron = e.closest('button,h1,h2,h3,li,label,p') || e, tekst = (bron.getAttribute('aria-label') || bron.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70);
    const vak = e.closest('[id]');
    return soort + (tekst ? ' “' + tekst + '”' : '') + (vak ? ' (' + vak.id + ')' : '');
  }

  // ---------- Balk ----------
  const balk = mk('div'); balk.id = 'pb'; balk.setAttribute('role', 'toolbar'); balk.setAttribute('aria-label', 'Proefbalk');
  const stuur = soort => () => doe(soort);
  const bTerug = knop('‹ Terug', 'Eén stap terug', stuur('terug'), 'stap'), bDoor = knop('Verder ›', 'Eén stap verder', stuur('door'), 'stap');
  const waar = mk('span', 'waar');
  const bMark = knop('✎ Markeren', 'Tik een onderdeel aan en geef er feedback op', () => markeer(!markeren));
  const bScherm = knop('Over dit scherm', 'Feedback op het hele scherm', () => formulier(null));
  const bLijst = knop('Mijn feedback', 'Bekijk, kopieer of download je feedback', lijst);
  balk.append(bTerug, bDoor, waar, bMark, bScherm, bLijst);
  balk.hidden = true; document.body.appendChild(balk);

  function werkBij() {
    const loop = typeof S !== 'undefined' && S && S.ik && S.tempo === 'loop';
    // De balk neemt ruimte van het spel in: alleen in de doorloopversie.
    if (balk.hidden === loop) { balk.hidden = !loop; document.body.classList.toggle('proef', loop); if (typeof fit === 'function') fit(); }
    bTerug.hidden = bDoor.hidden = !loop;
    if (loop) { bTerug.disabled = !S.stappen; bDoor.disabled = S.fase === 'klaar'; }
    waar.textContent = scherm();
    bLijst.textContent = 'Mijn feedback (' + lees().length + ')';
  }
  window.proefBij = werkBij;

  // ---------- Markeren: de volgende tik kiest een onderdeel in plaats van het te bedienen ----------
  let markeren = false, geel = null;
  function markeer(aan) {
    markeren = aan; bMark.setAttribute('aria-pressed', String(aan)); document.body.classList.toggle('pb-markeer', aan);
    bMark.textContent = aan ? 'Tik iets aan…' : '✎ Markeren';
  }
  function vang(e) {
    if (!markeren || balk.contains(e.target) || e.target.closest('dialog.pb')) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (e.type !== 'click') return;
    markeer(false); geel = e.target; geel.classList.add('pb-geel');
    formulier(onderdeel(e.target));
  }
  for (const t of ['click', 'pointerdown', 'mousedown', 'touchstart']) document.addEventListener(t, vang, { capture: true, passive: false });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && markeren) markeer(false); });
  const ontgeel = () => { if (geel) geel.classList.remove('pb-geel'); geel = null; };

  // ---------- Formulier ----------
  function formulier(deel) {
    const d = mk('dialog', 'pb'), waarNu = scherm();
    d.append(mk('h2', '', deel ? 'Feedback op dit onderdeel' : 'Feedback op dit scherm'), mk('p', 'pb-ctx', waarNu + (deel ? ' · ' + deel : '')));
    const soort = mk('div', 'soort'); soort.setAttribute('role', 'radiogroup'); soort.setAttribute('aria-label', 'Soort feedback');
    SOORTEN.forEach((naam, i) => { const l = mk('label'), r = mk('input'); r.type = 'radio'; r.name = 'pb-soort'; r.value = naam; r.checked = i === 0; l.append(r, naam); soort.appendChild(l); });
    const tekst = mk('textarea'); tekst.setAttribute('aria-label', 'Je feedback'); tekst.placeholder = 'Wat valt je op?'; tekst.maxLength = 2000;
    const meld = mk('p', 'meld'); meld.setAttribute('role', 'status');
    const rij = mk('div', 'rij');
    rij.append(knop('Bewaar', 'Bewaar deze feedback', () => {
      if (!tekst.value.trim()) { meld.textContent = 'Schrijf eerst wat je opvalt.'; tekst.focus(); return; }
      const lijstNu = lees(); lijstNu.push({ id: Date.now().toString(36), tijd: new Date().toISOString(), scherm: waarNu, onderdeel: deel, soort: d.querySelector('input:checked').value, tekst: tekst.value.trim() });
      if (!schrijf(lijstNu)) { meld.textContent = 'Bewaren lukte niet op dit apparaat. Kopieer je tekst voordat je sluit.'; return; }
      d.close();
    }, 'hoofd'), knop('Annuleer', 'Sluit zonder te bewaren', () => d.close()));
    d.append(soort, tekst, meld, rij);
    toon(d); tekst.focus();
  }

  // ---------- Mijn feedback ----------
  const alsTekst = l => 'Feedback Knalfeest · ' + new Date().toLocaleString('nl-NL') + ' · ' + l.length + (l.length === 1 ? ' melding' : ' meldingen') + '\n\n'
    + l.map((m, i) => (i + 1) + '. [' + m.soort + '] ' + m.scherm + (m.onderdeel ? '\n   Onderdeel: ' + m.onderdeel : '') + '\n   ' + m.tekst.replace(/\n/g, '\n   ')).join('\n\n') + '\n';
  function lijst() {
    const d = mk('dialog', 'pb'), meld = mk('p', 'meld'); meld.setAttribute('role', 'status');
    const ol = mk('ol');
    const teken = () => {
      const l = lees(); ol.innerHTML = '';
      kop.textContent = 'Mijn feedback (' + l.length + ')';
      leeg.hidden = l.length > 0;
      l.forEach(m => {
        const li = mk('li');
        li.append(mk('small', '', '[' + m.soort + '] ' + m.scherm + (m.onderdeel ? ' · ' + m.onderdeel : '')), mk('p', '', m.tekst),
          knop('✕', 'Verwijder deze melding', () => { schrijf(lees().filter(x => x.id !== m.id)); teken(); }));
        ol.appendChild(li);
      });
    };
    const kop = mk('h2'), leeg = mk('p', 'leeg', 'Nog geen feedback. Tik op "Markeren" of "Over dit scherm".');
    const rij = mk('div', 'rij');
    rij.append(
      knop('Kopieer alles', 'Kopieer alle feedback als tekst', async () => {
        const l = lees(); if (!l.length) { meld.textContent = 'Er is nog niets om te kopiëren.'; return; }
        try { await navigator.clipboard.writeText(alsTekst(l)); meld.textContent = 'Gekopieerd. Plak het in het gesprek met Claude.'; }
        catch { meld.textContent = 'Kopiëren lukte niet. Gebruik "Download".'; }
      }, 'hoofd'),
      knop('Download', 'Download alle feedback als tekstbestand', () => {
        const l = lees(); if (!l.length) { meld.textContent = 'Er is nog niets om te downloaden.'; return; }
        const a = mk('a'); a.href = URL.createObjectURL(new Blob([alsTekst(l)], { type: 'text/plain;charset=utf-8' })); a.download = 'knalfeest-feedback.txt';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }),
      knop('Wis alles', 'Verwijder alle feedback van dit apparaat', () => { if (confirm('Alle feedback op dit apparaat verwijderen?')) { schrijf([]); teken(); } }),
      knop('Sluiten', 'Sluit dit venster', () => d.close()));
    d.append(kop, leeg, ol, meld, rij);
    teken(); toon(d);
  }

  function toon(d) {
    d.addEventListener('close', () => { d.remove(); ontgeel(); werkBij(); });
    document.body.appendChild(d); d.showModal();
  }

  werkBij();
})();
