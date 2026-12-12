// Test rapid al API-ului: pornește serverul pe un port liber, simulează doi prieteni și verifică fluxurile principale.
// Rulează cu: npm test
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const PORT = 18000 + Math.floor(Math.random() * 1000);
const DATA = mkdtempSync(path.join(tmpdir(), 'festos-'));
const srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT, DATA_DIR: DATA, FESTOS_STAFF_KEY: 'test-key' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const B = `http://127.0.0.1:${PORT}`;
const call = async (p, { token, method = 'GET', body } = {}) => {
  const r = await fetch(B + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status }); return j;
};
// ascultă evenimentele SSE ale unui utilizator
function listen(token) {
  const events = []; const ctl = new AbortController();
  fetch(`${B}/api/stream?token=${token}`, { signal: ctl.signal }).then(async r => {
    const dec = new TextDecoder(); let buf = '';
    for await (const chunk of r.body) {
      buf += dec.decode(chunk);
      let i; while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = /event: (.+)/.exec(block)?.[1]; const data = /data: (.+)/.exec(block)?.[1];
        if (ev) events.push({ ev, data: data ? JSON.parse(data) : null });
      }
    }
  }).catch(() => { });
  return { events, close: () => ctl.abort(), wait: async (ev, ms = 2000) => { const t = Date.now(); while (Date.now() - t < ms) { const e = events.find(x => x.ev === ev); if (e) { events.splice(events.indexOf(e), 1); return e.data; } await new Promise(r => setTimeout(r, 30)); } throw new Error(`n-a venit evenimentul ${ev}`); } };
}
const ok = m => console.log('  ✓', m);
try {
  assert.equal((await call('/api/health')).name, 'FestOS'); ok('health');
  const html = await fetch(`${B}/app/`).then(r => r.text()); assert.match(html, /FestOS/); ok('PWA servit');
  assert.equal((await fetch(`${B}/j/ABC234`, { redirect: 'manual' })).headers.get('location'), '/app/?join=ABC234'); ok('link scurt de invitație');
  assert.equal((await fetch(`${B}/../server/server.js`)).status, 404); ok('fără acces în afara web/');

  const a = (await call('/api/users', { method: 'POST', body: { name: 'Bogdan' } })).user;
  const b = (await call('/api/users', { method: 'POST', body: { name: 'Radu<script>' } })).user;
  assert.equal(b.name, 'Raduscript'); ok('utilizatori creați, nume curățate');
  const sa = listen(a.token), sb = listen(b.token);
  await sa.wait('hello'); await sb.wait('hello'); ok('stream realtime');

  const { squad } = await call('/api/squads', { token: a.token, method: 'POST', body: {} });
  assert.match(squad.code, /^[A-Z2-9]{6}$/);
  assert.equal((await call(`/api/squads/${squad.code}/preview`)).members, 1); ok(`grup creat ${squad.code}`);
  await call('/api/squads/join', { token: b.token, method: 'POST', body: { code: squad.code.toLowerCase() } });
  assert.equal((await sa.wait('joined')).user.name, 'Raduscript'); ok('Bogdan află că Radu a intrat');

  await call('/api/location', { token: b.token, method: 'POST', body: { x: 610, y: 760, battery: 77, mode: 'gps' } });
  const loc = await sa.wait('loc'); assert.equal(loc.loc.x, 610); ok('locația lui Radu ajunge la Bogdan');
  const view = (await call('/api/squad', { token: a.token })).squad; assert.equal(view.members.length, 2); assert.equal(view.members.find(m => !m.me).loc.battery, 77); ok('lista grupului cu baterie');
  await call('/api/location', { token: b.token, method: 'POST', body: { sharing: false } });
  assert.equal((await sa.wait('loc')).loc, null); ok('oprirea partajării șterge locația');

  await call('/api/ping', { token: a.token, method: 'POST', body: { kind: 'where' } });
  assert.equal((await sb.wait('ping')).text, 'Unde ești?'); ok('ping');
  await call('/api/meet', { token: a.token, method: 'POST', body: { name: 'Roata mare', x: 160, y: 900 } });
  assert.equal((await sb.wait('meet')).name, 'Roata mare'); ok('punct de întâlnire');
  const sos = await call('/api/sos', { token: b.token, method: 'POST', body: { x: 300, y: 650 } });
  assert.equal(sos.notified, 1); assert.equal((await sa.wait('sos')).user.name, 'Raduscript'); ok('SOS la grup');
  assert.equal((await call('/api/staff/sos?key=test-key')).sos.length, 1); ok('SOS vizibil în dispecerat');
  await assert.rejects(call('/api/staff/sos?key=gresit'), e => e.status === 403); ok('dispecerat protejat');

  await call('/api/cards/send', { token: a.token, method: 'POST', body: { to: b.id, artist: 'kairo', rarity: 'rare' } });
  assert.equal((await sb.wait('card')).card.artist, 'kairo'); ok('cartonaș trimis');

  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const inside = { lat: 44.2465, lon: 28.6232, accuracy: 20, source: 'camera', takenAt: Date.now() };
  const rules = await call('/api/fits/rules'); assert.deepEqual(rules.categories, ['solo', 'duo', 'grup']); assert.ok(rules.geofence);
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside } }), e => e.status === 400); // fără categorie
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo', source: 'gallery' } }), e => e.status === 422);
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo', lat: 44.43, lon: 26.10 } }), e => e.status === 403); // București
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo', takenAt: Date.now() - 3600_000 } }), e => e.status === 422);
  ok('Fit Check: refuză galeria, pozele vechi și pe cele din afara festivalului');
  const fit = await call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo' } });
  assert.equal(fit.category, 'duo');
  await assert.rejects(call(`/api/fits/${fit.id}/vote`, { token: a.token, method: 'POST' }), e => e.status === 409);
  assert.equal((await call(`/api/fits/${fit.id}/vote`, { token: b.token, method: 'POST' })).votes, 1);
  const list = (await call('/api/fits', { token: b.token })).fits; assert.equal(list[0].votes, 1); assert.equal(list[0].voted, true);
  assert.equal((await fetch(B + list[0].img)).status, 200); ok('Fit Check: postare, vot, imagine servită');
  const guest = await call('/api/fits?category=duo'); assert.equal(guest.fits.length, 1); assert.equal(guest.counts.duo, 1); assert.equal(guest.fits[0].voted, false);
  assert.equal((await call('/api/fits?category=solo')).fits.length, 0); ok('Fit Check: categorii, vizibil și fără cont');

  await call('/api/scores', { token: a.token, method: 'POST', body: { league: 120, quiz: 640 } });
  await call('/api/scores', { token: b.token, method: 'POST', body: { league: 180, quiz: 300 } });
  const lb = await call('/api/leaderboard', { token: a.token });
  assert.equal(lb.league[0].name, 'Raduscript'); assert.equal(lb.me.quiz, 1); ok('clasamente');

  await call('/api/queues', { token: a.token, method: 'POST', body: { poi: 'f1', min: 20 } });
  await call('/api/queues', { token: b.token, method: 'POST', body: { poi: 'f1', min: 10 } });
  const q = (await call('/api/queues', { token: a.token })).queues.f1; assert.equal(q.n, 2); assert.ok(q.min >= 10 && q.min <= 20); ok(`cozi raportate: f1 ≈ ${q.min} min din ${q.n} rapoarte`);

  await call('/api/me', { token: b.token, method: 'DELETE' });
  await assert.rejects(call('/api/me', { token: b.token }), e => e.status === 401);
  assert.equal((await call('/api/squad', { token: a.token })).squad.members.length, 1); ok('ștergerea contului scoate tot');
  // conturi cu parolă, @handle unic, prieteni
  const u1 = (await call('/api/auth/signup', { method: 'POST', body: { name: 'Ana Test', email: 'ana@t.ro', password: 'parola1', handle: 'Ana.Test' } })).user;
  assert.equal(u1.handle, 'ana.test'); ok('cont nou cu @handle');
  await assert.rejects(call('/api/auth/signup', { method: 'POST', body: { name: 'Alt', email: 'alt@t.ro', password: 'parola1', handle: 'ana.test' } }), e => e.status === 409); ok('handle-ul e unic');
  assert.equal((await call('/api/handles/ana.test')).available, false);
  await assert.rejects(call('/api/auth/login', { method: 'POST', body: { email: 'ana@t.ro', password: 'gresit' } }), e => e.status === 401);
  const u1b = (await call('/api/auth/login', { method: 'POST', body: { email: 'ana@t.ro', password: 'parola1' } })).user; assert.equal(u1b.token, u1.token); ok('login cu parolă');
  const u2 = (await call('/api/auth/signup', { method: 'POST', body: { name: 'Bob Test', email: 'bob@t.ro', password: 'parola2', handle: 'bob_t', going: 'vyra' } })).user;
  assert.equal((await call('/api/people?q=bob', { token: u1.token })).people[0].handle, 'bob_t'); ok('căutare după handle');
  assert.equal((await call('/api/friends/bob_t', { token: u1.token, method: 'POST' })).status, 'requested');
  assert.equal((await call('/api/friends', { token: u2.token })).requests[0].handle, 'ana.test');
  assert.equal((await call('/api/friends/ana.test', { token: u2.token, method: 'POST' })).status, 'friends');
  await call('/api/location', { token: u2.token, method: 'POST', body: { x: 500, y: 600 } });
  const f1 = (await call('/api/friends', { token: u1.token })).friends[0]; assert.equal(f1.going, 'vyra'); assert.equal(f1.loc.x, 500); ok('cerere acceptată, prietenul se vede pe hartă');
  const t = (await call('/api/auth/login', { method: 'POST', body: { email: 'test@festos.app', password: 'Vyra2027' } })).user;
  assert.ok((await call('/api/friends', { token: t.token })).friends.length >= 4); ok('contul de test are prieteni');
  await assert.rejects(call('/api/me', { token: t.token, method: 'DELETE' }), e => e.status === 403); ok('contul de test nu se poate șterge');
  sa.close(); sb.close();
  console.log('\nToate testele au trecut.');
} catch (e) { console.error('\n✗', e); process.exitCode = 1; }
finally { srv.kill(); rmSync(DATA, { recursive: true, force: true }); }
