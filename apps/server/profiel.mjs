import { schoonAv, naamSleutel } from '../../packages/game/spel.mjs';

// Poppetje bij een naam: thuis op de computer gemaakt, op de telefoon opgehaald. Geen wachtwoord; een naam is geen bewijs.
export async function profiel(request, url, opslag) {
  const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  if (request.method === 'GET') {
    const k = naamSleutel(url.searchParams.get('naam'));
    const p = k ? await opslag.haal(k) : null;
    return p ? json(200, p) : json(404, { code: 'geen_profiel' });
  }
  if (request.method !== 'POST') return json(405, { code: 'method' });
  let body; try { body = JSON.parse((await request.text()).slice(0, 2000)); } catch { return json(400, { code: 'json' }); }
  const k = naamSleutel(body?.naam);
  if (!k) return json(400, { code: 'naam', message: 'Vul een naam in.' });
  const p = { naam: String(body.naam).trim().replace(/\s+/g, ' ').slice(0, 16), av: schoonAv(body.av) };
  await opslag.zet(k, p);
  return json(200, { ok: true, ...p });
}

