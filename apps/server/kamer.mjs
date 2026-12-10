// Eén groep als "kamer": verwerkt Fetch-verzoeken, bewaart de toestand na iedere wijziging
// en stuurt die via SSE naar alle telefoons. Draait in de lokale Node-server en in een Durable Object.
import * as spel from '../../packages/game/spel.mjs';

const enc = new TextEncoder();
const VERLATEN_MS = 10 * 60_000; // een gestarte training waar niemand meer aan verbonden is, begint na 10 minuten zonder activiteit opnieuw
export const KEY_RE = /^(\d{4}-\d{2}-\d{2}-\d{2}|vrij-\d{4}-\d{2}-\d{2}|test-[a-z0-9]{1,12})$/;

function token() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function cookie(request, name) {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === name) return v;
  }
  return undefined;
}
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
});
async function readJson(request) {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return null;
  const raw = await request.text();
  if (raw.length > 10_000) return null;
  try { return JSON.parse(raw || '{}'); } catch { return null; }
}
const datumVan = (key, now) => /^\d{4}-\d{2}-\d{2}/.test(key) ? key.slice(0, 10) : /^vrij-/.test(key) ? key.slice(5) : new Date(now).toISOString().slice(0, 10);
export const cookieNaam = key => 'kf_' + key.replace(/[^a-z0-9]/gi, '');

export class Kamer {
  // record: { state, tokens: { [token]: spelerId }, joins: { [actionId]: token }, actief: ms, gemeld: bool }
  // storage: { save(record) }; klassement: { lijst(), meld(resultaat) } met uitkomsten van andere groepen.
  constructor({ key, record, storage, now = Date.now, schedule = () => {}, klassement = null }) {
    this.key = key;
    this.record = record ?? Kamer.leeg(key, now());
    this.storage = storage;
    this.now = now;
    this.schedule = schedule;
    this.klassement = klassement;
    this.streams = new Set();
  }

  static leeg(key, now) {
    return { state: spel.nieuw(key, datumVan(key, now)), tokens: {}, joins: {}, actief: now, gemeld: false };
  }

  get state() { return this.record.state; }

  // Is dit cookie van een speler in deze groep? (voor het afspelen van muziek)
  spelerId(request) {
    const t = cookie(request, cookieNaam(this.key));
    if (!t || !Object.hasOwn(this.record.tokens, t)) return undefined;
    const id = this.record.tokens[t];
    return this.state.spelers.some(p => p.id === id) ? id : undefined;
  }

  lid(request) { return !!this.spelerId(request); }

  async commit() {
    const s = this.state;
    if (s.fase === 'klaar' && !this.record.gemeld) {
      this.record.gemeld = true;
      // Een doorloopversie is geen training en telt niet mee in de vergelijking met andere groepen.
      if (s.tempo !== 'loop') try { await this.klassement?.meld(spel.resultaat(s)); } catch {}
    }
    await this.storage.save(this.record);
    this.schedule(spel.nextDeadline(s));
    for (const stream of this.streams) this.push(stream);
  }

  push(stream) {
    const data = JSON.stringify(spel.view(this.state, this.now(), stream.viewerId));
    try { stream.controller.enqueue(enc.encode(`id: ${this.state.rev}\nevent: state\ndata: ${data}\n\n`)); }
    catch { this.streams.delete(stream); }
  }

  ping() {
    for (const stream of this.streams) {
      try { stream.controller.enqueue(enc.encode(': ping\n\n')); } catch { this.streams.delete(stream); }
    }
  }

  // Spelers met een open verbinding. Een telefoon die weg is, houdt een vragenronde niet op.
  online() { return new Set([...this.streams].map(st => st.viewerId).filter(Boolean)); }

  async tick() {
    if (spel.advance(this.state, this.now())) await this.commit();
  }

  // action: het deel van het pad na /api/groep/:key/
  async fetch(request, action) {
    await this.tick();
    const naam = cookieNaam(this.key), now = this.now();
    let viewerId = this.spelerId(request);

    if (request.method === 'GET' && action === 'state') return json(200, spel.view(this.state, now, viewerId));
    if (request.method === 'GET' && action === 'events') {
      let stream;
      const body = new ReadableStream({
        start: controller => { stream = { controller, viewerId }; this.streams.add(stream); this.push(stream); },
        cancel: () => { this.streams.delete(stream); if (spel.rondeCheck(this.state, this.now(), this.online())) this.commit().catch(() => {}); },
      });
      return new Response(body, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' } });
    }
    if (request.method !== 'POST') return json(404, { code: 'not_found' });
    const body = await readJson(request);
    if (!body) return json(415, { code: 'json_required' });

    if (action === 'join') {
      // Een afgelopen of verlaten training maakt plaats voor een nieuwe groep op hetzelfde tijdslot.
      const s0 = this.state;
      // Verlaten = niemand verbonden. Tijdens een set of finale tikt niemand, maar de telefoons zijn er nog: dan haakt een laatkomer gewoon aan.
      if (!viewerId && (s0.fase === 'klaar' || s0.fase === 'dank' || (s0.fase !== 'lobby' && now - this.record.actief > VERLATEN_MS && !this.online().size))) {
        this.record = Kamer.leeg(this.key, now);
        for (const st of this.streams) st.viewerId = undefined;
      }
      const s = this.state;
      if (viewerId) return json(200, { ok: true, rev: s.rev });
      const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
      const setCookie = t => ({ 'Set-Cookie': `${naam}=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=14400${secure}` });
      const joinKey = typeof body.actionId === 'string' && body.actionId.length >= 16 && body.actionId.length <= 64 ? body.actionId : null;
      if (joinKey && this.record.joins[joinKey]) return json(200, { ok: true, rev: s.rev }, setCookie(this.record.joins[joinKey]));
      const id = crypto.randomUUID();
      const result = spel.join(s, { id, naam: body.naam, av: body.av });
      if (!result.ok) return json(result.status, result);
      if (s.spelers.length === 1 && this.klassement) { try { s.anderen = (await this.klassement.lijst()).filter(g => g.key !== this.key).slice(0, 30); } catch {} }
      const t = token();
      this.record.tokens[t] = id;
      if (joinKey) this.record.joins[joinKey] = t;
      this.record.actief = now;
      await this.commit();
      return json(200, { ok: true, rev: s.rev }, setCookie(t));
    }
    if (action === 'act') {
      const result = spel.act(this.state, viewerId, body, now, this.online());
      if (!result.ok) return json(result.status, result);
      if (result.weg) {
        for (const [t, id] of Object.entries(this.record.tokens)) if (id === viewerId) delete this.record.tokens[t];
        for (const [k, t] of Object.entries(this.record.joins)) if (!this.record.tokens[t]) delete this.record.joins[k];
        for (const st of this.streams) if (st.viewerId === viewerId) st.viewerId = undefined;
      }
      this.record.actief = now;
      await this.commit();
      return json(200, { ...result, rev: this.state.rev });
    }
    return json(404, { code: 'not_found' });
  }
}
