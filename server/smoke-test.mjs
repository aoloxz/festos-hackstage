// Test rapid al API-ului: pornește serverul pe un port liber, simulează doi prieteni și verifică fluxurile principale.
// Rulează cu: npm test
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const PORT = 18000 + Math.floor(Math.random() * 1000);
const DATA = mkdtempSync(path.join(tmpdir(), 'festos-'));
const srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT, DATA_DIR: DATA, FESTOS_STAFF_KEY: 'test-key', FESTOS_FOTD_DEMO: 'off' }, stdio: ['ignore', 'pipe', 'inherit'] });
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
  // schimb de cartonașe: ambele confirmări + 3 secunde, anulabil
  let tr = await call('/api/trades', { token: a.token, method: 'POST', body: { to: b.id, card: { artist: 'kairo', rarity: 'rare' } } });
  assert.equal((await sb.wait('trade')).id, tr.id);
  await assert.rejects(call(`/api/trades/${tr.id}/confirm`, { token: a.token, method: 'POST' }), e => e.status === 409);
  await call(`/api/trades/${tr.id}/card`, { token: b.token, method: 'POST', body: { card: { artist: 'amaraa', rarity: 'common' } } });
  await call(`/api/trades/${tr.id}/confirm`, { token: a.token, method: 'POST' });
  tr = await call(`/api/trades/${tr.id}/confirm`, { token: b.token, method: 'POST' });
  assert.equal(tr.status, 'countdown'); assert.ok(tr.left > 2500);
  tr = await call(`/api/trades/${tr.id}/cancel`, { token: a.token, method: 'POST' }); assert.equal(tr.status, 'cancelled'); ok('schimb: confirmare dublă, anulat în cele 3 secunde');
  let t2 = await call('/api/trades', { token: a.token, method: 'POST', body: { to: b.id, card: { artist: 'kairo', rarity: 'rare' } } });
  await call(`/api/trades/${t2.id}/card`, { token: b.token, method: 'POST', body: { card: { artist: 'amaraa', rarity: 'common' } } });
  await call(`/api/trades/${t2.id}/confirm`, { token: b.token, method: 'POST' }); await call(`/api/trades/${t2.id}/confirm`, { token: a.token, method: 'POST' });
  await new Promise(r => setTimeout(r, 3300));
  assert.equal((await call(`/api/trades/${t2.id}`, { token: a.token })).status, 'done'); ok('schimb încheiat după 3 secunde');
  // raportare problemă: doar la securitate, preluată din dispecerat
  const inc = await call('/api/incidents', { token: b.token, method: 'POST', body: { type: 'fight', note: 'lângă bar', x: 500, y: 600 } });
  const st = await call('/api/staff/sos?key=test-key'); assert.equal(st.incidents[0].label, 'Ceartă / bătaie');
  await call(`/api/staff/incidents/${inc.id}/ack?key=test-key`, { method: 'POST' });
  assert.equal((await sb.wait('incident')).status, 'ack'); ok('raport la securitate, preluat de staff');

  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const inside = { lat: 44.2465, lon: 28.6232, accuracy: 20, source: 'camera', takenAt: Date.now() };
  const rules = await call('/api/fits/rules'); assert.deepEqual(rules.categories, ['solo', 'duo', 'grup']); assert.ok(rules.geofence);
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside } }), e => e.status === 400); // fără categorie
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo', source: 'gallery', takenAt: Date.now() - 2 * 86400_000 } }), e => e.status === 422); // galerie, poză veche
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo', source: 'gallery', lat: 44.43, lon: 26.10 } }), e => e.status === 403); // galerie, din afara festivalului
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo', source: 'web' } }), e => e.status === 422);
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo', lat: 44.43, lon: 26.10 } }), e => e.status === 403); // București
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo', takenAt: Date.now() - 3600_000 } }), e => e.status === 422);
  ok('Fit Check: refuză pozele vechi (și din galerie) și pe cele din afara festivalului');
  const gal = await call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'grup', source: 'gallery', takenAt: Date.now() - 5 * 3600_000 } });
  const gal2 = await call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'grup', source: 'gallery', takenAt: undefined } });
  assert.equal((await call(`/api/fits/${gal.id}`)).fit.gallery, true);
  await assert.rejects(call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'grup', source: 'gallery', takenAt: Date.now() - 3600_000, exifLat: 44.43, exifLon: 26.10 } }), e => e.status === 403);
  const gal3 = await call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'grup', source: 'gallery', takenAt: Date.now() - 3600_000, exifLat: inside.lat, exifLon: inside.lon } });
  await call(`/api/fits/${gal3.id}`, { token: a.token, method: 'DELETE' }); ok('galerie: locația din poză (EXIF) trebuie să fie în festival');
  await call(`/api/fits/${gal.id}`, { token: a.token, method: 'DELETE' }); await call(`/api/fits/${gal2.id}`, { token: a.token, method: 'DELETE' });
  ok('Fit Check: acceptă poze din galerie din festival (cu sau fără data pozei)');
  const fit = await call('/api/fits', { token: a.token, method: 'POST', body: { image: png, ...inside, category: 'duo' } });
  assert.equal(fit.category, 'duo');
  await assert.rejects(call(`/api/fits/${fit.id}/vote`, { token: a.token, method: 'POST' }), e => e.status === 409);
  assert.equal((await call(`/api/fits/${fit.id}/vote`, { token: b.token, method: 'POST' })).votes, 1);
  const list = (await call('/api/fits', { token: b.token })).fits; assert.equal(list[0].votes, 1); assert.equal(list[0].voted, true);
  assert.equal((await fetch(B + list[0].img)).status, 200); ok('Fit Check: postare, vot, imagine servită');
  const guest = await call('/api/fits?category=duo'); assert.equal(guest.fits.length, 1); assert.equal(guest.counts.duo, 1); assert.equal(guest.fits[0].voted, false);
  assert.equal((await call('/api/fits?category=solo')).fits.length, 0); ok('Fit Check: categorii, vizibil și fără cont');

  // Fit of the Day (SOLO · Băieți / Fete)
  const jpg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/4QA2RXhpZgAATU0AKgAAAAgAAQEyAAIAAAAUAAAAGgAAAAAyMDI3OjA3OjA5IDIyOjEwOjAwAP/bAEMAEAsMDgwKEA4NDhIREBMYKBoYFhYYMSMlHSg6Mz08OTM4N0BIXE5ARFdFNzhQbVFXX2JnaGc+TXF5cGR4XGVnY//bAEMBERISGBUYLxoaL2NCOEJjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY//AABEIAAQABAMBIgACEQEDEQH/xAAfAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgv/xAC1EAACAQMDAgQDBQUEBAAAAX0BAgMABBEFEiExQQYTUWEHInEUMoGRoQgjQrHBFVLR8CQzYnKCCQoWFxgZGiUmJygpKjQ1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4eLj5OXm5+jp6vHy8/T19vf4+fr/xAAfAQADAQEBAQEBAQEBAAAAAAAAAQIDBAUGBwgJCgv/xAC1EQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fr/2gAMAwEAAhEDEQA/AM6iiiuM+jP/2Q==', 'base64');
  const jpgData = 'data:image/jpeg;base64,' + jpg.toString('base64');
  const fw0 = await call('/api/fitcheck/winners'); assert.equal(fw0.today.n, 2); assert.ok(fw0.current.boys.demo && fw0.current.girls.demo); assert.equal(fw0.archive.length, 1);
  ok('Fit of the Day: ziua 2, cu câștigătorii demo ai zilei 1');
  await assert.rejects(call('/api/fitcheck', { token: a.token, method: 'POST', body: { image: jpgData, ...inside, category: 'boys' } }), e => e.status === 400); // fără opt-in
  await assert.rejects(call('/api/fitcheck', { token: a.token, method: 'POST', body: { image: jpgData, ...inside, category: 'solo', enterContest: true } }), e => e.status === 400);
  const e1 = await call('/api/fitcheck', { token: a.token, method: 'POST', body: { image: jpgData, ...inside, category: 'boys', enterContest: true } });
  const e2 = await call('/api/fitcheck', { token: a.token, method: 'POST', body: { image: jpgData, ...inside, category: 'boys', enterContest: true } });
  assert.equal(e2.replaced, true);
  const fb = await call('/api/fitcheck?category=boys', { token: b.token }); assert.equal(fb.fits.length, 1); assert.equal(fb.fits[0].id, e2.id); assert.ok(fb.day.endsAt > Date.now());
  assert.equal((await call('/api/fitcheck?category=girls')).fits.length, 0); ok('Fit of the Day: o înscriere pe zi, înlocuirea păstrează una singură');
  const saved = Buffer.from(await (await fetch(B + fb.fits[0].img)).arrayBuffer());
  assert.ok(!saved.includes(Buffer.from('Exif'))); ok('Fit of the Day: EXIF eliminat pe server');
  await assert.rejects(call(`/api/fitcheck/${e2.id}/like`, { token: a.token, method: 'POST' }), e => e.status === 409);
  assert.equal((await call(`/api/fitcheck/${e2.id}/like`, { token: b.token, method: 'POST' })).votes, 1);
  assert.equal((await call(`/api/fitcheck/${e2.id}/like`, { token: b.token, method: 'POST' })).votes, 0);
  assert.equal((await call(`/api/fitcheck/${e2.id}/like`, { token: b.token, method: 'POST' })).votes, 1);
  assert.equal((await call('/api/fitcheck?category=boys', { token: b.token })).fits[0].likedByMe, true); ok('Fit of the Day: like toggle, unul de persoană, nu la propria poză');
  await call(`/api/fits/${e2.id}/report`, { token: b.token, method: 'POST' });
  assert.equal((await call('/api/staff/fits?key=test-key')).fits[0].id, e2.id); ok('Fit of the Day: poza raportată apare în dispecerat');
  await assert.rejects(call('/api/fitcheck/next-day', { token: a.token, method: 'POST' }), e => e.status === 403);
  await call('/api/me/demo', { token: a.token, method: 'POST', body: { on: true } });
  const fw1 = await call('/api/fitcheck/next-day', { token: a.token, method: 'POST' });
  assert.equal(fw1.today.n, 3); assert.equal(fw1.current.day, 2); assert.equal(fw1.current.boys.id, e2.id); assert.equal(fw1.current.boys.votes, 1); assert.ok(!fw1.current.boys.demo); assert.ok(fw1.current.girls.demo);
  assert.equal((await call('/api/fitcheck?category=boys')).fits.length, 0);
  await assert.rejects(call(`/api/fitcheck/${e2.id}/like`, { token: b.token, method: 'POST' }), e => e.status === 409);
  assert.ok((await call('/api/me', { token: a.token })).user.badges.some(x => x.kind === 'fotd' && x.day === 2));
  await call('/api/me/demo', { token: a.token, method: 'POST', body: { on: false } });
  ok('Fit of the Day: ziua nouă îngheață câștigătorii, dă insigna și golește runda');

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
  // grupuri multiple, punct de întâlnire cu confirmări, locație temporară
  const g2 = await call('/api/squads', { token: u1.token, method: 'POST', body: { name: 'Cortul' } });
  const g3 = await call('/api/squads', { token: u1.token, method: 'POST', body: { name: 'Familia' } });
  assert.equal(g3.squads.length, 2); assert.notEqual(g3.squads[0].color, g3.squads[1].color); assert.equal(g3.squad.name, 'Familia'); ok('mai multe grupuri, fiecare cu culoarea lui');
  await call('/api/squads/join', { token: u2.token, method: 'POST', body: { code: g2.squad.code } });
  assert.equal((await call('/api/squads/active', { token: u1.token, method: 'POST', body: { code: g2.squad.code } })).squad.name, 'Cortul'); ok('grup activ schimbat');
  await call('/api/meet', { token: u1.token, method: 'POST', body: { code: g2.squad.code, name: 'Turnul cu ceas', poi: 'mp1', x: 450, y: 780, time: '23:30' } });
  const rs = await call('/api/meet/rsvp', { token: u2.token, method: 'POST', body: { code: g2.squad.code, answer: 'yes' } });
  assert.equal(rs.squad.meet.yes.length, 2); assert.equal(rs.squad.meet.time, '23:30'); ok('punct de întâlnire cu oră și confirmări');
  await call('/api/location', { token: u2.token, method: 'POST', body: { x: 500, y: 600, until: Date.now() + 150 } });
  assert.ok((await call('/api/squad', { token: u1.token })).squads.find(q => q.name === 'Cortul').members.find(m => m.handle === 'bob_t').loc);
  await new Promise(r => setTimeout(r, 250));
  assert.equal((await call('/api/squad', { token: u1.token })).squads.find(q => q.name === 'Cortul').members.find(m => m.handle === 'bob_t').loc, null); ok('locația temporară expiră singură');
  await call('/api/squads/leave', { token: u1.token, method: 'POST', body: { code: g3.squad.code } });
  assert.equal((await call('/api/squads', { token: u1.token })).squads.length, 1); ok('ieșire dintr-un singur grup');
  // creatorul grupului scoate un membru; cel scos nu mai poate intra cu același cod până nu e primit înapoi
  await assert.rejects(call(`/api/squads/${g2.squad.code}/kick`, { token: u2.token, method: 'POST', body: { id: u1.id } }), e => e.status === 403);
  await call(`/api/squads/${g2.squad.code}/kick`, { token: u1.token, method: 'POST', body: { id: u2.id } });
  assert.ok(!(await call('/api/squads', { token: u2.token })).squads.some(q => q.code === g2.squad.code));
  await assert.rejects(call('/api/squads/join', { token: u2.token, method: 'POST', body: { code: g2.squad.code } }), e => e.status === 403); ok('creatorul scoate un membru, care nu mai poate reintra');
  await call(`/api/squads/${g2.squad.code}/unban`, { token: u1.token, method: 'POST', body: { id: u2.id, restore: true } });
  assert.ok((await call('/api/squads', { token: u2.token })).squads.some(q => q.code === g2.squad.code)); ok('scos din greșeală: primit înapoi direct');
  // handle și nume fără cuvinte urâte
  await assert.rejects(call('/api/auth/signup', { method: 'POST', body: { name: 'X', email: 'bad@t.ro', password: 'parola1', handle: 'pula.mea' } }), e => e.status === 400);
  await assert.rejects(call('/api/auth/signup', { method: 'POST', body: { name: 'Muie Psd', email: 'bad2@t.ro', password: 'parola1', handle: 'cineva.ok' } }), e => e.status === 400);
  assert.equal((await call('/api/handles/p1zda')).bad, true); assert.equal((await call('/api/handles/future.raver')).bad, false); ok('filtru de înjurături pe handle și nume');

  // chat: grup, 1:1 doar între prieteni, canale cu slow mode, carduri, raportare
  const s1 = listen(u1.token), s2 = listen(u2.token); await s1.wait('hello'); await s2.wait('hello');
  const gc = 'g.' + g2.squad.code;
  await call(`/api/chats/${gc}`, { token: u1.token, method: 'POST', body: { card: { type: 'meet', name: 'Turnul cu ceas', x: 450, y: 780, time: '23:30' } } });
  const got = await s2.wait('msg'); assert.equal(got.chat, gc); assert.equal(got.msg.card.type, 'meet'); ok('card „Ne vedem la…” în chatul grupului');
  const inbox = await call('/api/chats', { token: u2.token }); assert.equal(inbox.chats.find(c => c.id === gc).unread, 1); assert.ok(inbox.unread >= 1);
  await call(`/api/chats/${gc}`, { token: u2.token }); assert.equal((await call('/api/chats', { token: u2.token })).chats.find(c => c.id === gc).unread, 0); ok('necitite și marcare ca citit');
  const dm = (await call('/api/chats', { token: u1.token })).chats.find(c => c.kind === 'dm' && c.handle === 'bob_t');
  await call(`/api/chats/${dm.id}`, { token: u1.token, method: 'POST', body: { text: 'Salut!' } });
  assert.equal((await s2.wait('msg')).msg.text, 'Salut!'); ok('mesaj 1:1 între prieteni');
  const stranger = (await call('/api/auth/signup', { method: 'POST', body: { name: 'Străin', email: 'x@t.ro', password: 'parola3', handle: 'strain' } })).user;
  await assert.rejects(call(`/api/chats/d.${[stranger.id, u2.id].sort().join('.')}`, { token: stranger.token, method: 'POST', body: { text: 'hei' } }), e => e.status === 403); ok('1:1 blocat fără prietenie');
  await call('/api/chats/c.general', { token: u1.token, method: 'POST', body: { text: 'Salut festival' } });
  await assert.rejects(call('/api/chats/c.general', { token: u1.token, method: 'POST', body: { text: 'iar' } }), e => e.status === 429); ok('canal public cu slow mode');
  const pub = (await call('/api/chats/c.general', { token: stranger.token })).msgs.find(m => m.text === 'Salut festival');
  for (const tk of [stranger.token, u2.token, t.token]) await call(`/api/chats/c.general/${pub.id}/report`, { token: tk, method: 'POST', body: {} });
  assert.ok(!(await call('/api/chats/c.general', { token: stranger.token })).msgs.some(m => m.id === pub.id)); ok('mesaj raportat de 3 ori e ascuns');

  // profil de festival și Descoperă
  await assert.rejects(call('/api/me/fest', { token: stranger.token, method: 'PATCH', body: { discover: true } }), e => e.status === 400); ok('Descoperă cere confirmarea vârstei');
  const me2 = (await call('/api/me/fest', { token: stranger.token, method: 'PATCH', body: { adult: true, discover: true, artists: ['kairo', 'amaraa', 'nu-exista'], editions: 2, photo: png } })).user;
  assert.deepEqual(me2.fest.artists, ['kairo', 'amaraa']); assert.ok(me2.photo?.startsWith('/media/')); ok('profil de festival: artiști din line-up, poză');
  const disc = (await call('/api/discover', { token: stranger.token })).people;
  assert.ok(disc.length > 3); assert.ok(disc[0].common.length >= 1); assert.ok(disc.every(p => !('loc' in p))); ok(`Descoperă: ${disc.length} oameni, sortați după artiști comuni, fără locație`);
  const only = (await call('/api/discover?any=halcyon', { token: stranger.token })).people; assert.ok(only.every(p => p.artists.includes('halcyon'))); ok('filtru după artist');
  assert.equal((await call(`/api/friends/${disc[0].handle}`, { token: stranger.token, method: 'POST' })).status, 'friends'); ok('cerere din Descoperă');
  await call(`/api/block/${disc[1].handle}`, { token: stranger.token, method: 'POST' });
  assert.ok(!(await call('/api/discover', { token: stranger.token })).people.some(p => p.handle === disc[1].handle)); ok('blocare');
  const going = await call('/api/going/kairo', { token: stranger.token }); assert.ok(going.count >= 3); ok(`${going.count} persoane merg la KAIRO`);
  const tg = await call('/api/squads', { token: t.token }); assert.ok(tg.squads.length >= 2 && tg.squads[0].meet); ok('contul de test are grupuri demo și punct de întâlnire');
  // portofel: sold pe server, transfer între prieteni, idempotență, validări, notificare live
  const w0 = await call('/api/wallet/sync', { token: u1.token, method: 'POST', body: { balance: 80, tx: [] } });
  assert.equal(w0.balance, 80); assert.equal((await call('/api/wallet/sync', { token: u1.token, method: 'POST', body: { balance: 9999 } })).balance, 80); ok('soldul din telefon se preia o singură dată');
  const tk = 'top-' + Date.now();
  await call('/api/wallet/topup', { token: u1.token, method: 'POST', body: { amount: 100, method: 'apple', idempotencyKey: tk } });
  assert.equal((await call('/api/wallet/topup', { token: u1.token, method: 'POST', body: { amount: 100, method: 'apple', idempotencyKey: tk } })).balance, 180); ok('încărcare idempotentă');
  for (const [amount, code] of [[0, 400], [-5, 400], [1.234, 400], [5000, 400], [181, 409]]) await assert.rejects(call('/api/wallet/transfer', { token: u1.token, method: 'POST', body: { toUserId: u2.id, amount, idempotencyKey: 'x' + amount } }), e => e.status === code);
  await assert.rejects(call('/api/wallet/transfer', { token: u1.token, method: 'POST', body: { toUserId: u1.id, amount: 5, idempotencyKey: 'self' } }), e => e.status === 400);
  await assert.rejects(call('/api/wallet/transfer', { token: u1.token, method: 'POST', body: { toUserId: stranger.id, amount: 5, idempotencyKey: 'str' } }), e => e.status === 403); ok('sume invalide, peste sold, către tine sau către un străin: refuzate');
  const xk = 'xf-' + Date.now();
  const [ra, rb] = await Promise.all([1, 2].map(() => call('/api/wallet/transfer', { token: u1.token, method: 'POST', body: { toUserId: u2.id, amount: 25, note: 'Split <burger>', idempotencyKey: xk } })));
  assert.equal(ra.balance, 155); assert.equal(rb.balance, 155); ok('dublu-click: un singur transfer');
  const live = await s2.wait('wallet'); assert.equal(live.received.amount, 25); assert.equal(live.received.note, 'Split burger'); assert.equal(live.balance, 25); ok('destinatarul primește live soldul și notificarea');
  assert.equal((await call('/api/wallet', { token: u2.token })).tx[0].kind, 'received'); assert.equal((await call('/api/wallet', { token: u1.token })).tx[0].kind, 'sent'); ok('istoric la ambii');
  for (let i = 0; i < 9; i++) await call('/api/wallet/transfer', { token: u1.token, method: 'POST', body: { toUserId: u2.id, amount: 1, idempotencyKey: 'rl' + i } });
  await assert.rejects(call('/api/wallet/transfer', { token: u1.token, method: 'POST', body: { toUserId: u2.id, amount: 1, idempotencyKey: 'rl-x' } }), e => e.status === 429); ok('maxim 10 transferuri pe minut');
  await assert.rejects(call('/api/wallet/charge', { token: u2.token, method: 'POST', body: { amount: 999, what: 'Bar', idempotencyKey: 'c1' } }), e => e.status === 409);
  assert.equal((await call('/api/wallet/charge', { token: u2.token, method: 'POST', body: { amount: 12, what: 'Bar', idempotencyKey: 'c2' } })).balance, 22); ok('plată din sold cu verificare pe server');
  s1.close(); s2.close();
  sa.close(); sb.close();
  console.log('\nToate testele au trecut.');
} catch (e) { console.error('\n✗', e); process.exitCode = 1; }
finally { srv.kill(); await new Promise(r => srv.once("exit", r)); rmSync(DATA, { recursive: true, force: true }); }
