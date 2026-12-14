// Vaste inhoud van het Knalfeest: tijden, sets, finales, warming-ups, winkel en de kaart.
// Gebruikt door de server (spelregels) en, via de toestand die de server stuurt, door de telefoons.

export const PLAN = { wstem: 30, pak: 60, warmup: 240, muziek: 90, stem: 25, winkel: 30, set: 300, finale: 600, dank: 6 };
export const DEMO = { wstem: 12, pak: 6, warmup: 15, muziek: 40, stem: 12, winkel: 10, set: 20, finale: 25, dank: 4 };
export const PAK_START = 5;             // heeft iedereen bij "Pak je spullen" op Volgende getikt, dan begint het blok na 5 seconden (met de aftelpiepjes)
export const SLOT_BASIS = 120;          // slotronde: 2 minuten …
export const SLOT_PER_STAP = 20;        // … plus 20 s per stap zwaarder
export const SLOT_MUNTEN_PP = 10;       // groepspot: per 10 munten per speler 20 s
export const SLOT_KOOP_MAX = 3;         // hooguit 1 minuut gekocht
export const MAX_TRAINING = 47 * 60;    // van Start tot het einde van de slotronde hooguit 47 minuten; de 2 minuten basis blijven altijd staan
export const SLOT_PER_LIED = 45;        // slotronde: hooguit 45 s per nummer, daarna een nieuw nummer (als er nog minstens SLOT_REST over is)
export const SLOT_REST = 20;
export const STAP_PUNTEN = [1, 1, 1, 2, 2, 2, 3, 3];
export const MUZIEK_MAX_LIEDJES = 3;     // muziekronde: vragen over hooguit de laatste drie nummers van het blok, de tijd eerlijk verdeeld
export const MUNTEN_GOED = 1;           // één munt voor een vraag die in één keer goed is; een herkansing levert geen munt op
export const MUNTEN_WINST = 3;
export const STARTGELD = 10;           // iedereen begint met 10 munten
export const PET_BONUS = 60;           // heeft de hele groep (minstens drie spelers) een oranje pet gekocht: 1 minuut slotronde erbij
export const DUBBEL = 2;
export const MAX_ZWAARTE = 1 + 2 + 3 + 4 + 4; // warming-up + zwaarste set per ronde + zwaarste finale

export const ZWAARTE = ['Licht', 'Middelzwaar', 'Zwaar', 'Heel zwaar'];

export const WARMUPS = [
  { id: 'kb', label: 'Kettlebell-warming-up', mat: 'Kettlebell', int: 1, r: 'kbw', work: '2 rondes van 4 × 30 s · swing, push press, squat, dynamic row', hoe: 'Twee rondes van vier oefeningen: swing, push press, squat en dynamic row. Elke oefening duurt 30 seconden, rustig aan. De telefoon zegt wanneer je wisselt. Met één arm: ronde 1 links, ronde 2 rechts.' },
  { id: 'mix', label: 'Joggen · huppelen · de beer', int: 1, work: 'Inlopen, huppelen en bear crawls', hoe: 'Rustig opwarmen: inlopen, huppelen en bear crawls. Vier minuten.' },
];

// Twaalf sets van 5 minuten: per ronde vier. De zwaarte bepaalt de vorm: hoe zwaarder, hoe minder verschillende
// oefeningen en hoe vaker elke oefening terugkomt (herhaling maakt zwaar). Na een Tabata volgt nooit nog een Tabata:
// die staan alleen in ronde 3. In elke vorm doet de hele groep tegelijk
// dezelfde oefening; de telefoon zegt en toont wat er aan de beurt is. Niemand telt herhalingen.
const en = o => o.slice(0, -1).join(', ') + ' en ' + o.at(-1), cap = x => x[0].toUpperCase() + x.slice(1);
const VORM = [
  o => ({ r: 'r4', work: '2 rondes van 4 × 30 s · ' + o.join(', '), hoe: `Twee rondes van vier oefeningen: ${en(o)}. Elke oefening duurt 30 seconden. Tussen de rondes 30 seconden rust. De telefoon zegt wanneer je wisselt.` }),
  o => ({ r: 'r3', work: '2 rondes van 3 × 45 s · ' + o.join(', '), hoe: `Twee rondes van drie oefeningen: ${en(o)}. Elke oefening duurt 45 seconden. De telefoon zegt wanneer je wisselt.` }),
  o => ({ r: 'om3', work: 'Om en om · 3 rondes van 2 × 40 s werk, 10 s rust', hoe: `Om en om ${en(o)}, drie rondes. Steeds 40 seconden werken en 10 seconden rust. De telefoon zegt wanneer.` }),
  o => ({ r: 'tabata', work: 'Tabata · 10 × 20 s werk, 10 s rust' + (o.length > 2 ? ' · ' + o.join(', ') : ''), hoe: '20 seconden voluit, 10 seconden rust, tien keer.' }),
];
// k = vaste sleutel, t = soort (voor de indeling van de kaart), oef = de oefeningen; de eerste twee zijn de naam op de kaart.
// hoe = wat de groep moet doen, in gewone taal: staat op het oefenscherm en wordt voorgelezen. extra = een zin erbij.
// kort = de oefeningen die niet in de naam staan, en de vorm; vorm = alleen de vorm. Bij het stemmen staan alle oefeningen
// voluit op de kaart, met materiaal en vorm eronder.
const KORT = ['2 rondes', '2 rondes', 'Om en om · 3 rondes', 'Tabata · 10 × 20 s'];
// eigen = een eigen vorm in plaats van die van de zwaarte: { r, work, hoe, kort } en wat er verder bij het blok hoort.
const set = (k, t, mat, int, oef, extra = '', eigen = null) => {
  const v = eigen ?? VORM[int - 1](oef);
  return { k, t, mat, int, vorm: KORT[int - 1], kort: (oef.length > 2 ? '+ ' + oef.slice(2).join(', ') + ' · ' : '') + KORT[int - 1], ...v, oef: oef.map(cap), label: oef.slice(0, 2).map(cap).join(' · '), hoe: v.hoe + (extra && ' ' + extra) };
};
const ARM = 'Met één arm: ronde 1 links, ronde 2 rechts.';
// Richtgetal bij de krachtsets met stang of kettlebell: de klok bepaalt, het getal geeft het tempo aan.
const TIEN = 'Richtgetal: ongeveer 10 keer per oefening.', TWAALF = 'Richtgetal: ongeveer 12 keer per oefening.';
// Kettlebell lopen: geen rondes maar een rij van zes stukken op de klok. arm = halverwege elk stuk van 45 s of langer zegt de telefoon "Wissel van arm".
const LOPEN = { r: 'loop', arm: true, work: 'Rondes op de klok · 1 min lopen, 30 s oefenen · kettlebell lopen, push press, racked lopen, lunge met kettlebell',
  hoe: 'Om de beurt: 1 minuut kettlebell lopen, 30 seconden push press, 1 minuut racked lopen en 30 seconden lunge met kettlebell. Daarna weer van voren af aan, tot de 5 minuten om zijn. Halverwege het lopen zegt de telefoon: wissel van arm.',
  kort: '+ racked lopen, lunge met kettlebell · om de beurt', vorm: 'Om de beurt · 1 min lopen, 30 s oefenen' };
export const SETS = {
  1: [
    set('s1', 'stang', 'Stang', 1, ['squat', 'bent-over row', 'Romanian deadlift', 'overhead press'], TIEN),
    set('s2', 'kb', 'Kettlebell', 1, ['swing', 'push press', 'racked reverse lunges', 'bent-over row'], ARM + ' ' + TIEN),
    set('s3', 'vloer', 'Lichaamsgewicht', 1, ['reverse lunge', 'push-up', 'squat', 'plank']),
    set('s10', 'stang', 'Stang', 2, ['Romanian deadlift', 'push press', 'lunge'], TWAALF),
  ],
  2: [
    set('s4', 'stang', 'Stang', 2, ['lunge', 'overhead press', 'bent-over row'], TWAALF),
    set('s5', 'kb', 'Kettlebell', 1, ['goblet squat', 'push press', 'kettlebell-deadlift', 'bent-over row'], ARM + ' ' + TIEN),
    set('s6', 'vloer', 'Bankje', 3, ['step-up', 'mountain climber']),
    set('s12', 'spring', 'Lichaamsgewicht', 3, ['schaatssprongen', 'plank shoulder taps']),
  ],
  3: [
    set('s7', 'spring', 'Lichaamsgewicht', 4, ['wisselsprongen', 'jumping jacks', 'mountain climber'], 'Om de beurt wisselsprongen, jumping jacks en mountain climbers.'),
    set('s8', 'kb', 'Kettlebell', 2, ['kettlebell lopen', 'push press', 'racked lopen', 'lunge met kettlebell'], '', LOPEN),
    set('s9', 'spring', 'Lichaamsgewicht', 4, ['squat jump', 'burpee', 'mountain climber'], 'Om de beurt squat jumps, burpees en mountain climbers.'),
    set('s11', 'kb', '2 kettlebells', 3, ['double swing', 'double clean + row'], 'Met twee kettlebells tegelijk.'),
  ],
};

// oef = de oefeningen van de finale, om te voorkomen dat een groep een finale krijgt met oefeningen die ze die training al deed.
export const FINALES = {
  F1: { r: 'f1', int: 4, name: 'Onder spanning', oef: ['Squat', 'Press', 'Curl', 'Romanian deadlift'], icon: 'O', color: '#c46a5a', mat: 'Stang', work: '3 rondes van 4 × 50 s · 5 × squat, press, curl, Romanian deadlift · 5 s omlaag, 5 s omhoog', hoe: 'Drie rondes van vier oefeningen: squat, press, curl en Romanian deadlift. Elke oefening duurt 50 seconden: 5 herhalingen, 5 tellen omlaag en 5 tellen omhoog.' },
  F2: { r: 'f2', int: 3, name: 'Kettlebellknaller', oef: ['Swing', 'Clean', 'Racked reverse lunges', 'Push press'], icon: 'K', color: '#f3c649', mat: 'Kettlebell', work: '2 rondes · 45 s werk, 15 s wisselen · 1 min rust na elke ronde · swing, clean, racked reverse lunges, push press', hoe: 'Twee rondes van vier oefeningen: swing, clean, racked reverse lunges en push press. Steeds 45 seconden werken en 15 seconden wisselen. Na elke ronde een minuut rust. Met één arm: ronde 1 links, ronde 2 rechts.' },
  F3: { r: 'f3', int: 3, name: 'De springfabriek', oef: ['Wisselsprongen', 'Schaatssprongen', 'Plank shoulder taps', 'Jumping jacks'], icon: 'S', color: '#7fb5d8', mat: 'Lichaamsgewicht', work: '2 rondes · 40 s werk, 20 s rust · 1 min rust na elke ronde · wisselsprongen, schaatssprongen, plank shoulder taps, jumping jacks', hoe: 'Twee rondes van vier oefeningen: wisselsprongen, schaatssprongen, plank shoulder taps en jumping jacks. Steeds 40 seconden werken en 20 seconden rust. Na elke ronde een minuut rust.' },
  F4: { r: 'f4', int: 2, name: 'De vloer is van jou', oef: ['Squat', 'Push-up', 'Reverse lunge', 'Sit-up'], icon: 'V', color: '#a6cf45', mat: 'Lichaamsgewicht', work: 'Trap op, trap af · 4 rondes · 20, 30, 40 en 30 s per oefening · squat, push-up, reverse lunge, sit-up', hoe: 'Vier rondes van vier oefeningen: squat, push-up, reverse lunge en sit-up. De rondes worden eerst langer en dan weer korter: 20, 30, 40 en 30 seconden per oefening. Na elke ronde 15 seconden rust. De telefoon zegt wanneer je wisselt.' },
};

// De winkel toont elke speler drie artikelen die hij kan betalen; hij kiest er één. cat = soort, voor afwisseling; wat = de regel uitleg op de kaart.
export const WINKEL = [
  { id: 'toeter', naam: 'Toeter', prijs: 3, cat: 'lol', wat: 'Eén keer toeteren door de muziek heen.' },
  { id: 'hat', naam: 'Oranje pet', prijs: 5, cat: 'pet', wat: 'Je poppetje krijgt een oranje pet.' },
  { id: 'trakteer', naam: 'Trakteren', prijs: 5, cat: 'groep', wat: 'Geef 5 munten aan wie er het minst heeft.' },
  { id: 'dans', naam: 'Dansje', prijs: 6, cat: 'lol', wat: 'Je poppetje danst bij de uitslag.' },
  { id: 'herkans', naam: 'Extra herkansing', prijs: 6, cat: 'vraag', wat: 'Twee keer fout bij een vraag? Toch 1 punt.' },
  { id: 'skip', naam: 'Overslaan', prijs: 8, cat: 'muziek', wat: 'Sla tijdens het trainen één nummer over.' },
  { id: 'song', naam: 'Nummer kiezen', prijs: 12, cat: 'muziek', wat: 'Kies zelf het volgende nummer.' },
  { id: 'slot', naam: 'Slottijd +0:20', prijs: 12, cat: 'groep', wat: 'De slotronde duurt 20 seconden langer.' },
  { id: 'stem', naam: 'Extra stem', prijs: 15, cat: 'groep', wat: 'Bij de volgende keuze telt je stem extra.' },
];

export const GROEPEN = ['De Vrolijke Vogels', 'De Brullende Beren', 'De Kettlekoningen', 'De Squatsquad', 'De Burpeebazen', 'De Moersleutelmeppers', 'De Roeiende Reigers', 'De Zweetdruppels', 'De Plankenkoorts', 'De Knalpotten', 'De Dansende Dumbbells', 'De Sjouwende Schildpadden'];

const hash = t => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export const groepsnaam = key => GROEPEN[hash(key) % GROEPEN.length];

// Ladder: ronde 1 vier keuzes; daarna rechtdoor of schuin naar de rij ernaast; finale: eigen rij of de rij ernaast.
const NB2 = { 1: 2, 2: 1, 3: 4, 4: 3 }, NB3 = { 1: 2, 2: 3, 3: 2, 4: 3 }, NBF = { 1: 2, 2: 1, 3: 4, 4: 3 };
export const NEXT = { S: ['G1'], G1: ['A1', 'A2', 'A3', 'A4'] };
for (let r = 1; r <= 4; r++) {
  NEXT['A' + r] = ['W1' + r]; NEXT['W1' + r] = ['Q2' + r]; NEXT['Q2' + r] = ['B' + r, 'B' + NB2[r]].sort();
  NEXT['B' + r] = ['WM' + r]; NEXT['WM' + r] = ['Q3' + r]; NEXT['Q3' + r] = ['C' + r, 'C' + NB3[r]].sort();
  NEXT['C' + r] = ['W2' + r]; NEXT['W2' + r] = ['L' + r]; NEXT['L' + r] = ['E' + r, 'E' + NBF[r]].sort();
}
export const soort = id => id[0] === 'W' ? 'winkel' : id[0] === 'E' ? 'uitgang' : 'ABC'.includes(id[0]) ? 'set' : 'punt';

// Elke dag een andere indeling. Springsets in ronde 3 komen nooit uit bij De springfabriek,
// kettlebellsets in ronde 3 nooit bij de Kettlebellknaller; de springset van ronde 2 kan alleen door naar kettlebell.
export function indeling(seed) {
  let h = hash(seed);
  const r = () => (h = (h * 1664525 + 1013904223) >>> 0) / 4294967296;
  const sh = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sets = {}, exits = {};
  const top = r() < .5, A = top ? [1, 2] : [3, 4], B = top ? [3, 4] : [1, 2], buitenA = top ? 1 : 4, buitenB = top ? 4 : 1;
  sh(['F1', 'F2']).forEach((f, i) => { exits['E' + A[i]] = f; });
  sh(['F3', 'F4']).forEach((f, i) => { exits['E' + B[i]] = f; });
  sh(SETS[3].filter(d => d.t === 'spring')).forEach((d, i) => { sets['C' + A[i]] = d; });
  sh(SETS[3].filter(d => d.t === 'kb')).forEach((d, i) => { sets['C' + B[i]] = d; });
  const by = t => SETS[2].find(d => d.t === t);
  sets['B' + buitenB] = by('spring'); sets['B' + buitenA] = by('vloer');
  sh([by('stang'), by('kb')]).forEach((d, i) => { sets['B' + [2, 3][i]] = d; });
  sh(SETS[1]).forEach((d, i) => { sets['A' + (i + 1)] = d; });
  return { sets, exits };
}

// Geen dubbel werk: hoeveel oefeningen van finale f zaten al in de sets die de groep deed (labels als "Swing · Push press").
const alleSets = Object.values(SETS).flat();
export const oefeningenVan = label => (alleSets.find(d => d.label === label)?.oef ?? String(label).split(/ · | \+ /)).map(x => x.trim().toLowerCase());
export const dubbel = (f, labels) => { const al = new Set(labels.flatMap(oefeningenVan)); return FINALES[f].oef.filter(x => al.has(x.toLowerCase())).length; };

// Wisselklok: de stukjes van een set of finale, als [tekst, seconden, rust?]. Leeg = geen vaste wissels (de vrije warming-up).
// oef = de oefeningen van een set; zonder oef komen ze uit de titel.
export function segmenten(r, label, oef = String(label).split(/ · | \+ /)) {
  const uit = [];
  // n rondes van alle oefeningen. Met wissel: 5 s wisselen tussen de oefeningen en rust tussen de rondes; zonder: rust na elke oefening.
  const rondes = (n, sec, wissel, rust) => {
    for (let ronde = 1; ronde <= n; ronde++) oef.forEach((x, i) => {
      uit.push([`Ronde ${ronde} van ${n} · ${x}`, sec]);
      if (!wissel) uit.push(['Rust', rust, 1]);
      else if (i < oef.length - 1) uit.push(['Wissel', wissel, 1]);
      else if (ronde < n) uit.push(['Rust', rust, 1]);
    });
  };
  if (r === 'r4') rondes(2, 30, 5, 30);
  if (r === 'r3') rondes(2, 45, 5, 10);
  if (r === 'om3') rondes(3, 40, 0, 10);
  if (r === 'loop') [60, 30, 60, 30, 60, 30].forEach((sec, i) => uit.push([oef[i % oef.length], sec], ...(i < 5 ? [['Wissel', 6, 1]] : [])));
  if (r === 'tabata') for (let i = 0; i < 10; i++) uit.push([oef[i % oef.length], 20], ['Rust', 10, 1]);
  if (r === 'kbw') for (let ronde = 1; ronde <= 2; ronde++) for (const x of ['Swing', 'Push press', 'Squat', 'Dynamic row']) uit.push([`Ronde ${ronde} van 2 · ${x}`, 30]);
  if (r === 'f1') for (let ronde = 1; ronde <= 3; ronde++) for (const x of ['Squat', 'Press', 'Curl', 'Romanian deadlift']) uit.push([`Ronde ${ronde} van 3 · ${x}`, 50]);
  if (r === 'f2') for (let ronde = 1; ronde <= 2; ronde++) {
    for (const x of FINALES.F2.oef) uit.push([`Ronde ${ronde} van 2 · ${x}`, 45], ['Wissel', 15, 1]);
    uit.push(['Rust tussen de rondes', 60, 1]);
  }
  if (r === 'f3') for (let ronde = 1; ronde <= 2; ronde++) {
    for (const x of FINALES.F3.oef) uit.push([`Ronde ${ronde} van 2 · ${x}`, 40], ['Rust', 20, 1]);
    uit.push(['Rust tussen de rondes', 60, 1]);
  }
  if (r === 'f4') [20, 30, 40, 30].forEach((sec, k) => {
    FINALES.F4.oef.forEach((x, i) => uit.push([`Ronde ${k + 1} van 4 · ${x}`, sec], i < 3 ? ['Wissel', 5, 1] : ['Rust', 15, 1]));
  });
  return uit;
}
