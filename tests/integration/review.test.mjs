import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { Kamer, cookieNaam } from '../../apps/server/kamer.mjs';

test('deelname vereist een eigen token van een bestaande speler, ook na herladen en weg', async () => {
  const key = 'test-cookie';
  let record;
  const storage = { save: async r => { record = structuredClone(r); } };
  let kamer = new Kamer({ key, storage });
  const request = (action, body, value) => new Request('https://example.invalid/' + action, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(value ? { cookie: cookieNaam(key) + '=' + value } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  for (const value of ['toString', 'constructor', '__proto__', 'unknown']) {
    assert.equal(kamer.lid(request('lid', null, value)), false, value);
    assert.equal((await kamer.fetch(request('act', { soort: 'start' }, value), 'act')).status, 403);
  }
  const joined = await kamer.fetch(request('join', { naam: 'Test' }, 'toString'), 'join');
  const value = joined.headers.get('set-cookie').split(';')[0].split('=')[1];
  assert.ok(value, 'een vervalst cookie mag een echte join niet overslaan');
  kamer = new Kamer({ key, record, storage });
  assert.equal(kamer.lid(request('lid', null, value)), true);
  const snapshot = await (await kamer.fetch(request('state', null, value), 'state')).json();
  assert.equal(snapshot.ik, kamer.state.spelers[0].id);
  await kamer.fetch(request('act', { soort: 'weg' }, value), 'act');
  assert.equal(kamer.lid(request('lid', null, value)), false);
  kamer.record.tokens[value] = 'speler-die-niet-bestaat';
  assert.equal(kamer.lid(request('lid', null, value)), false);
});

test('herladen van een lopende training vraagt opnieuw om het scherm aan te houden', async () => {
  const source = readFileSync(new URL('../../apps/spel/spel.js', import.meta.url), 'utf8');
  const wakeCode = source.slice(source.indexOf('let wakker = null;'), source.indexOf('// ---------- Verbinding'));
  const restoreCode = source.slice(source.indexOf('// Na herladen:'));
  for (const [snapshot, expected] of [
    [{ status: 200, ik: 'p1', fase: 'finale' }, 1],
    [{ status: 200, ik: null, fase: 'finale' }, 0],
    [{ status: 200, ik: 'p1', fase: 'klaar' }, 0],
    [{ status: 503 }, 1] // tijdelijke serverfout: de telefoon blijft bij de groep en probeert opnieuw,
  ]) {
    let locks = 0, connections = 0;
    const context = vm.createContext({
      KEY: null, fit() {}, renderMap() {}, verlaat() {}, $: () => ({ hidden: false }),
      localStorage: { getItem: () => 'test-reload', removeItem() {} },
      api: async () => snapshot, verbind: () => { connections++; },
      navigator: { wakeLock: { request: async type => {
        assert.equal(type, 'screen'); locks++;
        return { addEventListener() {} };
      } } },
    });
    vm.runInContext(wakeCode, context);
    await vm.runInContext(restoreCode, context);
    assert.equal(locks, expected);
    assert.equal(connections, expected);
  }
});
