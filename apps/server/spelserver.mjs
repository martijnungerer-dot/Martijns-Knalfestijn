// Lokale Node-server voor het Knalfeest: dezelfde kamers als op Cloudflare, opslag in het geheugen.
// MUZIEK_DIR (optioneel) wijst naar een map met mp3's; zonder die map speelt er geen geluid.
import { createServer } from 'node:http';
import { readFile, readdir, stat, open } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { join } from 'node:path';
import { Kamer, KEY_RE } from './kamer.mjs';
import { gebruikBank } from '../../packages/game/spel.mjs';
import { profiel } from './profiel.mjs';
import { koppel, overzicht } from './muziek.mjs';

const WEB = new URL('../spel/', import.meta.url);
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml' };

export async function createSpel({ now = Date.now, tickMs = 250, store = new Map(), muziekDir = process.env.MUZIEK_DIR, bank } = {}) {
  bank ??= JSON.parse(await readFile(new URL('../../content/muziekvragen.json', import.meta.url), 'utf8'));
  gebruikBank(bank);
  const kamers = new Map(), uitslagen = [], profielen = new Map();
  const klassement = { lijst: async () => uitslagen, meld: async r => { uitslagen.push(r); } };

  function kamer(key) {
    if (!kamers.has(key)) {
      const storage = { save: record => store.set(key, JSON.stringify(record)) };
      kamers.set(key, new Kamer({ key, record: store.has(key) ? JSON.parse(store.get(key)) : null, storage, now, klassement }));
    }
    return kamers.get(key);
  }
  async function tick() { for (const k of kamers.values()) await k.tick(); }
  const bestanden = async () => muziekDir ? (await readdir(muziekDir)) : [];

  async function audio(request, n) {
    if (!muziekDir) return Response.json({ code: 'geen_muziek' }, { status: 404 });
    const naam = koppel(await bestanden(), bank.songs)[n];
    if (!naam) return Response.json({ code: 'geen_bestand' }, { status: 404 });
    const pad = join(muziekDir, naam);
    const size = (await stat(pad)).size, m = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') ?? '');
    const start = m && m[1] ? +m[1] : 0, end = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    const fh = await open(pad);
    const headers = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1), 'Cache-Control': 'private, max-age=3600' };
    if (m) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    return new Response(Readable.toWeb(fh.createReadStream({ start, end })), { status: m ? 206 : 200, headers });
  }

  async function handle(request) {
    const url = new URL(request.url), parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] !== 'api') {
      if (request.method !== 'GET') return new Response(null, { status: 405 });
      let file = url.pathname === '/' ? 'index.html' : parts.join('/');
      if (/^[a-z]+$/.test(file)) file += '.html';
      if (!/^[a-z0-9.-]+$/i.test(file) || file.includes('..')) return new Response(null, { status: 404 });
      try { return new Response(await readFile(new URL(file, WEB)), { headers: { 'Content-Type': TYPES[file.split('.').pop()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' } }); }
      catch { return new Response(await readFile(new URL('index.html', WEB)), { headers: { 'Content-Type': TYPES.html, 'Cache-Control': 'no-store' } }); }
    }
    if (parts[1] === 'beheer' && parts[2] === 'muziek') return Response.json(overzicht(await bestanden(), bank.songs));
    if (parts[1] === 'profiel') return profiel(request, url, { haal: async k => profielen.get(k) ?? null, zet: async (k, v) => { profielen.set(k, v); } });
    if (parts[1] !== 'groep' || !KEY_RE.test(parts[2] ?? '')) return Response.json({ code: 'not_found' }, { status: 404 });
    const k = kamer(parts[2]);
    if (parts[3] === 'audio') return k.lid(request) ? audio(request, +parts[4]) : Response.json({ code: 'forbidden' }, { status: 403 });
    return k.fetch(request, parts.slice(3).join('/'));
  }

  const server = createServer(async (req, res) => {
    try {
      const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`, {
        method: req.method, headers: req.headers,
        ...(req.method === 'GET' || req.method === 'HEAD' ? {} : { body: Readable.toWeb(req), duplex: 'half' }),
      });
      const response = await handle(request);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (!response.body) return res.end();
      const reader = response.body.getReader();
      req.on('close', () => reader.cancel().catch(() => {}));
      for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(value); }
      res.end();
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 'error' }));
    }
  });
  const timer = tickMs ? setInterval(tick, tickMs) : null;
  const ping = setInterval(() => { for (const k of kamers.values()) k.ping(); }, 15000);
  server.on('close', () => { clearInterval(timer); clearInterval(ping); });
  return { server, tick, kamer };
}
