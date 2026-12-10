// Cloudflare Worker voor het Knalfeest: telefoonpagina via Workers Assets, elke groep in een eigen
// Durable Object (toestand, opslag en wekker), muziek uit een afgesloten R2-bucket.
import { DurableObject } from 'cloudflare:workers';
import bank from '../../content/muziekvragen.json';
import { Kamer, KEY_RE } from '../server/kamer.mjs';
import { gebruikBank, nextDeadline } from '../../packages/game/spel.mjs';
import { profiel } from '../server/profiel.mjs';
import { koppel, overzicht } from '../server/muziek.mjs';

gebruikBank(bank);
const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export class GroepObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.kamer = null;
    ctx.blockConcurrencyWhile(async () => {
      this.key = await ctx.storage.get('key');
      if (this.key) this.laad(await ctx.storage.get('record'));
    });
  }

  laad(record) {
    const stub = () => this.env.GROEPEN.get(this.env.GROEPEN.idFromName('klassement'));
    this.kamer = new Kamer({
      key: this.key, record,
      storage: { save: r => this.ctx.storage.put('record', r) },
      schedule: () => this.wekker(),
      klassement: { lijst: () => stub().klassementLijst(), meld: r => stub().klassementMeld(r) },
    });
  }

  // Eén wekker per groep: de eerstvolgende deadline, of eerder een SSE-ping zolang er telefoons verbonden zijn.
  wekker() {
    const times = [nextDeadline(this.kamer.state)];
    if (this.kamer.streams.size) times.push(Date.now() + 15_000);
    const at = Math.min(...times.filter(Boolean));
    return Number.isFinite(at) ? this.ctx.storage.setAlarm(at) : this.ctx.storage.deleteAlarm();
  }

  async fetch(request) {
    const parts = new URL(request.url).pathname.split('/').filter(Boolean); // api, groep, key, actie…
    if (!this.kamer) { this.key = parts[2]; await this.ctx.storage.put('key', this.key); this.laad(null); }
    const actie = parts.slice(3).join('/');
    if (actie === 'lid') return json(200, { lid: this.kamer.lid(request) });
    const response = await this.kamer.fetch(request, actie);
    if (actie === 'events') await this.wekker();
    return response;
  }

  async alarm() {
    if (!this.kamer) return;
    await this.kamer.tick();
    this.kamer.ping();
    await this.wekker();
  }

  // Het object met de naam 'profielen' bewaart per naam het poppetje dat iemand thuis maakte.
  async profielHaal(k) { return (await this.ctx.storage.get('p:' + k)) ?? null; }
  async profielZet(k, v) { await this.ctx.storage.put('p:' + k, v); }

  // Het object met de naam 'klassement' bewaart de uitslagen van alle groepen (hooguit de laatste 200).
  async klassementLijst() { return (await this.ctx.storage.get('uitslagen')) ?? []; }
  async klassementMeld(r) {
    const lijst = ((await this.ctx.storage.get('uitslagen')) ?? []).filter(x => x.key !== r.key);
    lijst.push({ ...r, op: Date.now() });
    await this.ctx.storage.put('uitslagen', lijst.slice(-200));
  }
}

// Bestandsnamen in de bucket, kort onthouden zodat niet elk verzoek de lijst opnieuw ophaalt.
let lijstCache = null;
async function bestanden(env) {
  if (!env.MUZIEK) return [];
  if (lijstCache && Date.now() - lijstCache.op < 60_000) return lijstCache.keys;
  const keys = []; let cursor;
  do { const r = await env.MUZIEK.list({ cursor }); keys.push(...r.objects.map(o => o.key)); cursor = r.truncated ? r.cursor : undefined; } while (cursor);
  lijstCache = { keys, op: Date.now() };
  return keys;
}

async function audio(request, env, n) {
  const key = koppel(await bestanden(env), bank.songs)[n];
  if (!key) return json(404, { code: 'geen_bestand' });
  const obj = await env.MUZIEK.get(key, { range: request.headers });
  if (!obj) return json(404, { code: 'geen_bestand' });
  const h = new Headers({ 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' });
  if (request.headers.has('range') && obj.range) {
    const off = obj.range.offset ?? (obj.range.suffix ? obj.size - obj.range.suffix : 0), len = obj.range.length ?? obj.size - off;
    h.set('Content-Range', `bytes ${off}-${off + len - 1}/${obj.size}`); h.set('Content-Length', String(len));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set('Content-Length', String(obj.size));
  return new Response(obj.body, { headers: h });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] !== 'api') return env.ASSETS.fetch(request);
    if (parts[1] === 'beheer' && parts[2] === 'muziek') {
      if (env.BEHEER_SLEUTEL && url.searchParams.get('sleutel') !== env.BEHEER_SLEUTEL) return json(403, { code: 'forbidden', message: 'Beheersleutel vereist.' });
      if (env.BEHEER_SLEUTEL) lijstCache = null; // zonder sleutel is dit overzicht openbaar: dan hooguit eens per minuut de bucket lezen
      return json(200, { bucket: !!env.MUZIEK, ...overzicht(await bestanden(env), bank.songs) });
    }
    if (parts[1] === 'profiel') {
      const p = env.GROEPEN.get(env.GROEPEN.idFromName('profielen'));
      return profiel(request, url, { haal: k => p.profielHaal(k), zet: (k, v) => p.profielZet(k, v) });
    }
    if (parts[1] !== 'groep' || !KEY_RE.test(parts[2] ?? '')) return json(404, { code: 'not_found' });
    const stub = env.GROEPEN.get(env.GROEPEN.idFromName('groep:' + parts[2]));
    if (parts[3] === 'audio') {
      const check = await stub.fetch(new Request(new URL(`/api/groep/${parts[2]}/lid`, url), { headers: { cookie: request.headers.get('cookie') ?? '' } }));
      if (!(await check.json()).lid) return json(403, { code: 'forbidden' });
      return audio(request, env, Number(parts[4]));
    }
    return stub.fetch(request);
  },
};
