// Koppelt muziekbestanden aan de nummers uit de vragenbank op basis van de titel in de bestandsnaam.
const norm = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’`!?.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// bestanden: lijst bestandsnamen; songs: [{ playlist_position, title, artist }]. Geeft { [nummer]: bestandsnaam }.
export function koppel(bestanden, songs) {
  const lijst = bestanden.filter(k => /\.(mp3|m4a|aac|ogg|wav)$/i.test(k)).map(k => ({ k, n: ' ' + norm(k.replace(/\.[a-z0-9]+$/i, '')) + ' ' }));
  const uit = {}, gebruikt = new Set();
  // Lange titels eerst, zodat een korte titel geen bestand van een langere wegpakt.
  for (const song of [...songs].sort((a, b) => b.title.length - a.title.length)) {
    const kandidaten = [song.title, song.title.replace(/\([^)]*\)/g, ' ')].map(norm).filter(Boolean);
    let hit = null;
    for (const t of kandidaten) {
      const m = lijst.filter(f => !gebruikt.has(f.k) && f.n.includes(' ' + t + ' ')).sort((a, b) => a.k.length - b.k.length)[0];
      if (m) { hit = m; break; }
    }
    if (hit) { uit[song.playlist_position] = hit.k; gebruikt.add(hit.k); }
  }
  return uit;
}

// Overzicht voor de beheerpagina: per nummer het gevonden bestand, en bestanden die nergens bij horen.
export function overzicht(bestanden, songs) {
  const map = koppel(bestanden, songs), gebruikt = new Set(Object.values(map));
  return {
    nummers: [...songs].sort((a, b) => a.title.localeCompare(b.title, 'nl', { sensitivity: 'base' })).map(s => ({ n: s.playlist_position, titel: s.title, artiest: s.artist, bestand: map[s.playlist_position] ?? null })),
    overig: bestanden.filter(k => !gebruikt.has(k)),
  };
}
