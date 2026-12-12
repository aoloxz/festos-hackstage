// FestOS server: servește site-ul de prezentare + PWA-ul și oferă API-ul pentru grupuri reale
// (invitații, locații live, SOS, punct de întâlnire), Fit Check, clasamente, cozi raportate și schimb de cartonașe.
// Fără dependențe externe: rulează cu `node server/server.js` pe Node 20+ (Railway, Render, VPS, laptop).
import http from 'node:http';
import { readFile, writeFile, mkdir, rename, unlink, stat } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { randomBytes, randomInt, timingSafeEqual, scryptSync } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const PORT = Number(process.env.PORT) || 8080;
const DATA_DIR = path.resolve(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(ROOT, 'data'));
const MEDIA = path.join(DATA_DIR, 'media');
const DB_FILE = path.join(DATA_DIR, 'festos-db.json');
const STAFF_KEY = process.env.FESTOS_STAFF_KEY || '';
// Perimetrul festivalului pentru Fit Check: „lat,lon,rază_în_metri”. „off” dezactivează verificarea (doar pentru teste).
// Implicit: perimetrul demo al VYRA (plaja din Mamaia). Pentru festivalul real, setează FESTOS_GEOFENCE în Railway.
const GEOFENCE = (() => {
  const v = (process.env.FESTOS_GEOFENCE || '44.2465,28.6232,1200').trim();
  if (v === 'off') return null;
  const [lat, lon, r] = v.split(',').map(Number);
  return [lat, lon, r].every(Number.isFinite) ? { lat, lon, r } : null;
})();
const FIT_CATS = ['solo', 'duo', 'grup'];
const metersBetween = (a, b, c, d) => { const R = 6371000, k = Math.PI / 180, x = (d - b) * k * Math.cos((a + c) / 2 * k), y = (c - a) * k; return Math.hypot(x, y) * R; };
const VERSION = '2.0.0';

// ---------------------------------------------------------------- stocare
// JSON pe disc (pe Railway: atașează un volum și setează DATA_DIR=/data). Locațiile NU se scriu pe disc, stau doar în memorie.
let db = { users: {}, squads: {}, fits: {}, scores: {}, queues: [], sos: [] };
async function load() {
  await mkdir(MEDIA, { recursive: true });
  try { db = { ...db, ...JSON.parse(await readFile(DB_FILE, 'utf8')) }; } catch { /* prima pornire */ }
}
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const tmp = DB_FILE + '.tmp';
    try { await writeFile(tmp, JSON.stringify(db)); await rename(tmp, DB_FILE); } catch (e) { console.error('save failed', e.message); }
  }, 400);
}
const live = new Map(); // userId -> { x, y, at, battery, mode }

// ---------------------------------------------------------------- utilitare
const COLORS = ['#22D3EE', '#F472B6', '#FDE047', '#4ADE80', '#FB923C', '#A78BFA', '#F87171', '#34D399', '#60A5FA', '#E879F9'];
const id = (n = 9) => randomBytes(n).toString('base64url');
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => { let c; do { c = Array.from({ length: 6 }, () => CODE_ABC[randomInt(CODE_ABC.length)]).join(''); } while (db.squads[c]); return c; };
const clean = (s, max = 40) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null; };
const publicUser = u => u && ({ id: u.id, name: u.name, color: u.color, handle: u.handle || null });
// handle: @nume unic, 3–20 caractere: litere mici, cifre, punct, underscore
const HANDLE_RE = /^[a-z0-9](?:[a-z0-9._]{1,18})[a-z0-9]$/;
const normHandle = h => String(h ?? '').trim().replace(/^@/, '').toLowerCase();
const byHandle = h => Object.values(db.users).find(u => u.handle === h);
const FESTS = ['vyra', 'moko', 'playa-rush', 'lunex', 'marelo', 'bassyard', 'zunya', 'wild-hour', 'avora', 'solrift', 'orvia', 'naeva', 'fluxa'];
const cleanFests = a => Array.isArray(a) ? [...new Set(a.map(x => clean(x, 20)).filter(x => FESTS.includes(x)))].slice(0, 20) : [];
function claimHandle(u, raw) {
  const h = normHandle(raw);
  if (!HANDLE_RE.test(h)) throw new HttpError(400, 'Handle-ul are 3–20 caractere: litere mici, cifre, punct sau _.');
  const other = byHandle(h);
  if (other && other.id !== u.id) throw new HttpError(409, `@${h} e deja folosit.`);
  u.handle = h;
}
// profilul văzut de alții: prietenii îți văd și locația, dar doar cât ai buddy mode pornit
function profileView(u, me) {
  const friend = !!me?.friends?.includes(u.id);
  const l = friend ? live.get(u.id) : null;
  return {
    ...publicUser(u), bio: u.bio || '', fests: u.fests || [], going: u.going || null,
    friends: (u.friends || []).length, friend, requested: !!u.reqIn?.includes(me?.id), wantsMe: !!me?.reqIn?.includes(u.id),
    online: streams.has(u.id) || !!u.seed, loc: l && Date.now() - l.at < 30 * 60000 ? l : null,
  };
}

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function send(res, status, body, headers = {}) {
  const data = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(data);
}
async function readBody(req, limit = 1_500_000) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new HttpError(413, 'Cererea e prea mare.'); chunks.push(c); }
  if (!size) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'JSON invalid.'); }
}
function auth(req, url) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token');
  const u = token && Object.values(db.users).find(x => x.token === token);
  if (!u) throw new HttpError(401, 'Sesiune necunoscută. Deschide aplicația din nou.');
  u.lastSeen = Date.now();
  return u;
}

// limitare simplă de rată pe IP (protejează serverul de spam)
const hits = new Map();
function rateLimit(req) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now(); const h = hits.get(ip) || { n: 0, t: now };
  if (now - h.t > 60_000) { h.n = 0; h.t = now; }
  h.n++; hits.set(ip, h);
  if (h.n > 240) throw new HttpError(429, 'Prea multe cereri. Mai încearcă într-un minut.');
}
setInterval(() => { const t = Date.now() - 120_000; for (const [k, v] of hits) if (v.t < t) hits.delete(k); }, 60_000).unref();

// ---------------------------------------------------------------- realtime (Server-Sent Events)
const streams = new Map(); // userId -> Set<res>
const staffStreams = new Set();
function push(userId, event, data) {
  const set = streams.get(userId); if (!set) return;
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of set) res.write(msg);
}
function toSquad(squad, event, data, exceptId) { for (const m of squad?.members || []) if (m !== exceptId) push(m, event, data); }
function toAll(event, data) { for (const uid of streams.keys()) push(uid, event, data); }
function toStaff(event, data) { const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`; for (const r of staffStreams) r.write(msg); }
setInterval(() => { for (const set of streams.values()) for (const r of set) r.write(': ping\n\n'); for (const r of staffStreams) r.write(': ping\n\n'); }, 20_000).unref();

function openStream(req, res, onClose) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
  res.write('retry: 3000\n\n');
  req.on('close', onClose);
}

function squadView(squad, me) {
  if (!squad) return null;
  return {
    code: squad.code, name: squad.name, owner: squad.owner,
    members: squad.members.map(m => db.users[m]).filter(Boolean).map(u => {
      const l = live.get(u.id);
      return { ...publicUser(u), me: u.id === me?.id, online: streams.has(u.id), loc: l || null };
    }),
    meet: squad.meet || null,
  };
}
function leaveSquad(u) {
  const s = db.squads[u.squad]; if (!s) { u.squad = null; return; }
  s.members = s.members.filter(m => m !== u.id);
  u.squad = null; live.delete(u.id);
  if (!s.members.length) delete db.squads[s.code];
  else { if (s.owner === u.id) s.owner = s.members[0]; toSquad(s, 'squad', null); }
}

// ---------------------------------------------------------------- rute API
const routes = [];
const api = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

api('GET', '/api/health', () => ({ ok: true, name: 'FestOS', version: VERSION, users: Object.keys(db.users).length, squads: Object.keys(db.squads).length, online: streams.size }));

api('POST', '/api/users', async ({ body }) => {
  const name = clean(body.name, 24) || 'Raver';
  const u = { id: id(6), token: id(24), name, color: COLORS[randomInt(COLORS.length)], created: Date.now(), squad: null, friends: [], reqIn: [] };
  if (body.handle) claimHandle(u, body.handle);
  if (body.fests) u.fests = cleanFests(body.fests);
  if (body.going) u.going = cleanFests([body.going])[0] || null;
  if (body.friendsWith) for (const h of [].concat(body.friendsWith).slice(0, 10)) { const f = byHandle(normHandle(h)); if (f && f.seed) befriend(u, f); }
  db.users[u.id] = u; persist();
  return { user: { ...publicUser(u), token: u.token } };
});
api('GET', '/api/me', ({ user }) => ({ user: { ...meView(user), token: undefined }, squad: squadView(db.squads[user.squad], user) }));
api('PATCH', '/api/me', ({ user, body }) => {
  if (body.name) user.name = clean(body.name, 24) || user.name;
  if (body.handle !== undefined) claimHandle(user, body.handle);
  if (body.bio !== undefined) user.bio = clean(body.bio, 120);
  if (body.fests !== undefined) user.fests = cleanFests(body.fests);
  if (body.going !== undefined) user.going = cleanFests([body.going])[0] || null;
  persist(); toSquad(db.squads[user.squad], 'squad', null);
  return { user: { ...meView(user), token: undefined } };
});
// dreptul de a fi uitat: șterge tot ce ține de utilizator
api('DELETE', '/api/me', async ({ user }) => {
  if (user.id === 'test-andrei') throw new HttpError(403, 'Contul de test nu poate fi șters.');
  leaveSquad(user);
  for (const f of Object.values(db.fits)) {
    if (f.user === user.id) { delete db.fits[f.id]; unlink(path.join(MEDIA, f.file)).catch(() => {}); }
    else if (f.voters?.includes(user.id)) f.voters = f.voters.filter(v => v !== user.id);
  }
  for (const o of Object.values(db.users)) { if (o.friends) o.friends = o.friends.filter(f => f !== user.id); if (o.reqIn) o.reqIn = o.reqIn.filter(f => f !== user.id); }
  delete db.scores[user.id]; delete db.users[user.id]; live.delete(user.id);
  persist(); return { ok: true };
});

// ---- cont FestOS cu email și parolă (parola: scrypt cu sare, niciodată în clar) ----
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const hashPw = (pw, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(String(pw), salt, 32).toString('hex')}`;
const checkPw = (pw, stored) => { if (!stored) return false; const [salt, h] = stored.split(':'); const a = Buffer.from(h, 'hex'), b = scryptSync(String(pw), salt, 32); return a.length === b.length && timingSafeEqual(a, b); };
const byEmail = e => Object.values(db.users).find(u => u.email === e);
const meView = u => ({ ...publicUser(u), token: u.token, email: u.email || null, bio: u.bio || '', fests: u.fests || [], going: u.going || null });
api('POST', '/api/auth/signup', ({ body }) => {
  const email = clean(body.email, 80).toLowerCase(), name = clean(body.name, 40);
  if (name.length < 2) throw new HttpError(400, 'Scrie-ți numele.');
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Emailul nu pare corect.');
  if (String(body.password || '').length < 6) throw new HttpError(400, 'Parola are nevoie de minim 6 caractere.');
  if (byEmail(email)) throw new HttpError(409, 'Există deja un cont cu emailul ăsta. Intră în cont.');
  const u = { id: id(6), token: id(24), name, email, pw: hashPw(body.password), color: COLORS[randomInt(COLORS.length)], created: Date.now(), squad: null, friends: [], reqIn: [] };
  claimHandle(u, body.handle);
  u.fests = cleanFests(body.fests); u.going = cleanFests([body.going])[0] || null;
  db.users[u.id] = u; persist();
  return { user: meView(u) };
});
const loginFails = new Map();
api('POST', '/api/auth/login', ({ body }) => {
  const email = clean(body.email, 80).toLowerCase();
  const f = loginFails.get(email) || { n: 0, t: 0 };
  if (f.n >= 8 && Date.now() - f.t < 10 * 60000) throw new HttpError(429, 'Prea multe încercări. Mai încearcă peste 10 minute.');
  const u = byEmail(email);
  if (!u || !checkPw(body.password, u.pw)) { loginFails.set(email, { n: f.n + 1, t: Date.now() }); throw new HttpError(401, 'Email sau parolă greșite.'); }
  loginFails.delete(email);
  if (!u.token) u.token = id(24);
  persist(); return { user: meView(u) };
});

// ---- handle, căutare, prieteni ----
function befriend(a, b) {
  a.friends = [...new Set([...(a.friends || []), b.id])]; b.friends = [...new Set([...(b.friends || []), a.id])];
  a.reqIn = (a.reqIn || []).filter(x => x !== b.id); b.reqIn = (b.reqIn || []).filter(x => x !== a.id);
}
const friendTarget = (user, params) => {
  const o = byHandle(normHandle(params.handle));
  if (!o) throw new HttpError(404, 'Nu există nimeni cu acest handle.');
  if (o.id === user.id) throw new HttpError(400, 'Ăsta ești tu.');
  return o;
};
api('GET', '/api/handles/:handle', ({ params }) => {
  const h = normHandle(decodeURIComponent(params.handle));
  return { handle: h, valid: HANDLE_RE.test(h), available: HANDLE_RE.test(h) && !byHandle(h) };
});
api('GET', '/api/people', ({ user, url }) => {
  const q = normHandle(url.searchParams.get('q')).slice(0, 30);
  if (q.length < 2) return { people: [] };
  const people = Object.values(db.users).filter(u => u.id !== user.id && u.handle && (u.handle.includes(q) || u.name.toLowerCase().includes(q)))
    .sort((a, b) => (b.handle.startsWith(q) - a.handle.startsWith(q))).slice(0, 12).map(u => profileView(u, user));
  return { people };
});
api('GET', '/api/people/:handle', ({ user, params }) => ({ person: profileView(friendTarget(user, params), user) }));
api('GET', '/api/friends', ({ user }) => ({
  friends: (user.friends || []).map(f => db.users[f]).filter(Boolean).map(u => profileView(u, user)),
  requests: (user.reqIn || []).map(f => db.users[f]).filter(Boolean).map(u => profileView(u, user)),
}));
api('POST', '/api/friends/:handle', ({ user, params }) => {
  const o = friendTarget(user, params);
  if (user.friends?.includes(o.id)) return { status: 'friends' };
  if (user.reqIn?.includes(o.id) || o.seed) { befriend(user, o); persist(); push(o.id, 'friends', null); return { status: 'friends' }; }
  o.reqIn = [...new Set([...(o.reqIn || []), user.id])]; persist();
  push(o.id, 'friend-request', { from: publicUser(user) });
  return { status: 'requested' };
});
api('DELETE', '/api/friends/:handle', ({ user, params }) => {
  const o = friendTarget(user, params);
  user.friends = (user.friends || []).filter(x => x !== o.id); o.friends = (o.friends || []).filter(x => x !== user.id);
  user.reqIn = (user.reqIn || []).filter(x => x !== o.id); o.reqIn = (o.reqIn || []).filter(x => x !== user.id);
  persist(); push(o.id, 'friends', null); return { ok: true };
});

// ---- grupuri ----
api('POST', '/api/squads', ({ user, body }) => {
  leaveSquad(user);
  const code = newCode();
  db.squads[code] = { code, name: clean(body.name, 30) || `Gașca lui ${user.name}`, owner: user.id, members: [user.id], created: Date.now() };
  user.squad = code; persist();
  return { squad: squadView(db.squads[code], user) };
});
api('POST', '/api/squads/join', ({ user, body }) => {
  const code = clean(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const s = db.squads[code];
  if (!s) throw new HttpError(404, 'Nu există un grup cu acest cod.');
  if (s.members.length >= 12 && !s.members.includes(user.id)) throw new HttpError(409, 'Grupul e plin (maxim 12).');
  if (user.squad !== code) { leaveSquad(user); s.members.push(user.id); user.squad = code; }
  persist();
  toSquad(s, 'joined', { user: publicUser(user) }, user.id);
  toSquad(s, 'squad', null, user.id);
  return { squad: squadView(s, user) };
});
api('GET', '/api/squads/:code/preview', ({ params }) => {
  const s = db.squads[clean(params.code, 12).toUpperCase()];
  if (!s) throw new HttpError(404, 'Nu există un grup cu acest cod.');
  return { name: s.name, members: s.members.length, owner: db.users[s.owner]?.name || null };
});
api('POST', '/api/squads/leave', ({ user }) => { leaveSquad(user); persist(); return { ok: true }; });
api('GET', '/api/squad', ({ user }) => ({ squad: squadView(db.squads[user.squad], user) }));

// locația: doar în memorie, doar pentru membrii grupului, doar cât e pornit buddy mode
api('POST', '/api/location', ({ user, body }) => {
  const s = db.squads[user.squad];
  if (body.sharing === false) { live.delete(user.id); toSquad(s, 'loc', { id: user.id, loc: null }, user.id); for (const f of user.friends || []) push(f, 'friend-loc', { id: user.id, loc: null }); return { ok: true }; }
  const x = num(body.x, 0, 1000), y = num(body.y, 0, 1400);
  if (x == null || y == null) throw new HttpError(400, 'Poziție invalidă.');
  const loc = { x: Math.round(x), y: Math.round(y), at: Date.now(), battery: num(body.battery, 0, 100), mode: body.mode === 'gps' ? 'gps' : 'demo' };
  live.set(user.id, loc);
  toSquad(s, 'loc', { id: user.id, loc }, user.id);
  for (const f of user.friends || []) if (!s?.members.includes(f)) push(f, 'friend-loc', { id: user.id, loc });
  return { ok: true };
});
api('POST', '/api/sos', ({ user, body }) => {
  const s = db.squads[user.squad];
  const active = body.active !== false;
  const sx = num(body.x, 0, 1000), sy = num(body.y, 0, 1400);
  const alert = { id: id(6), user: publicUser(user), x: sx == null ? null : Math.round(sx), y: sy == null ? null : Math.round(sy), active, at: Date.now(), squad: s?.code || null };
  db.sos.unshift(alert); db.sos = db.sos.slice(0, 200); persist();
  toSquad(s, 'sos', alert, user.id);
  toStaff('sos', alert);
  return { ok: true, notified: Math.max(0, (s?.members.length || 1) - 1) };
});
api('POST', '/api/meet', ({ user, body }) => {
  const s = db.squads[user.squad]; if (!s) throw new HttpError(409, 'Nu ești într-un grup.');
  s.meet = { name: clean(body.name, 40), x: num(body.x, 0, 1000), y: num(body.y, 0, 1400), by: publicUser(user), at: Date.now() };
  persist(); toSquad(s, 'meet', s.meet, user.id);
  return { ok: true };
});
const PINGS = { where: 'Unde ești?', coming: 'Vin spre tine', ok: 'Sunt OK', water: 'Mergem la apă?', stage: 'Ne vedem la scenă' };
api('POST', '/api/ping', ({ user, body }) => {
  const s = db.squads[user.squad]; if (!s) throw new HttpError(409, 'Nu ești într-un grup.');
  const text = PINGS[body.kind]; if (!text) throw new HttpError(400, 'Mesaj necunoscut.');
  const to = body.to && s.members.includes(body.to) ? [body.to] : s.members.filter(m => m !== user.id);
  for (const m of to) push(m, 'ping', { from: publicUser(user), kind: body.kind, text, at: Date.now() });
  return { ok: true };
});

// ---- cartonașe: trimite unui membru al grupului ----
api('POST', '/api/cards/send', ({ user, body }) => {
  const s = db.squads[user.squad]; if (!s || !s.members.includes(body.to) || body.to === user.id) throw new HttpError(409, 'Poți trimite doar cuiva din grupul tău.');
  const card = { artist: clean(body.artist, 30), rarity: ['common', 'rare', 'legend'].includes(body.rarity) ? body.rarity : 'common' };
  push(body.to, 'card', { from: publicUser(user), card, at: Date.now() });
  return { ok: true };
});

// ---- Fit Check ----
// 3 categorii (solo = 1 persoană, duo = 2, grup = 3+). Poza e eligibilă doar dacă e făcută cu camera din aplicație,
// în perimetrul festivalului (GPS la momentul pozei) și postată la scurt timp după.
api('GET', '/api/fits/rules', () => ({ categories: FIT_CATS, geofence: GEOFENCE, maxAccuracy: 150, maxAgeMin: 10 }));
api('GET', '/api/fits', ({ user, url }) => {
  const cat = url.searchParams.get('category');
  const all = Object.values(db.fits).map(f => ({ ...f, category: f.category || 'solo' }));
  const counts = Object.fromEntries(FIT_CATS.map(c => [c, all.filter(f => f.category === c).length]));
  return {
    counts,
    fits: all.filter(f => !cat || f.category === cat).sort((a, b) => b.voters.length - a.voters.length || b.at - a.at).slice(0, 60).map(f => ({
      id: f.id, user: db.users[f.user]?.name || 'raver', mine: f.user === user.id, img: `/media/${f.file}`, caption: f.caption, category: f.category,
      votes: f.voters.length, voted: f.voters.includes(user.id), at: f.at,
    })),
  };
});
function checkFitOrigin(body) {
  if (body.source !== 'camera') throw new HttpError(422, 'Poza trebuie făcută acum, cu camera din aplicație (nu din galerie).');
  const taken = Number(body.takenAt);
  if (!Number.isFinite(taken) || Date.now() - taken > 10 * 60_000 || taken - Date.now() > 60_000) throw new HttpError(422, 'Poza e prea veche. Fă una nouă din aplicație.');
  if (!GEOFENCE) return;
  const lat = Number(body.lat), lon = Number(body.lon), acc = Number(body.accuracy);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new HttpError(422, 'Pornește localizarea: verificăm că poza e făcută în festival.');
  if (!Number.isFinite(acc) || acc > 150) throw new HttpError(422, 'Semnalul GPS e prea slab. Ieși puțin în aer liber și încearcă din nou.');
  if (metersBetween(lat, lon, GEOFENCE.lat, GEOFENCE.lon) > GEOFENCE.r + Math.min(acc, 50)) throw new HttpError(403, 'Poza nu e făcută în interiorul festivalului, așa că nu e eligibilă.');
}
api('POST', '/api/fits', async ({ user, body }) => {
  const category = FIT_CATS.includes(body.category) ? body.category : null;
  if (!category) throw new HttpError(400, 'Alege categoria: solo, duo sau grup.');
  checkFitOrigin(body);
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(body.image || '');
  if (!m) throw new HttpError(400, 'Trimite o imagine JPEG, PNG sau WebP.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 900_000) throw new HttpError(413, 'Poza e prea mare (maxim ~900 KB).');
  // maximum 3 fit-uri pe categorie de persoană: cel mai vechi e înlocuit
  const mine = Object.values(db.fits).filter(f => f.user === user.id && (f.category || 'solo') === category).sort((a, b) => a.at - b.at);
  while (mine.length >= 3) { const old = mine.shift(); delete db.fits[old.id]; unlink(path.join(MEDIA, old.file)).catch(() => {}); }
  const fid = id(8); const file = `${fid}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  await writeFile(path.join(MEDIA, file), buf);
  db.fits[fid] = { id: fid, user: user.id, file, category, caption: clean(body.caption, 80), voters: [], at: Date.now() };
  persist(); toAll('fits', null);
  return { id: fid, category };
});
api('POST', '/api/fits/:fid/vote', ({ user, params }) => {
  const f = db.fits[params.fid]; if (!f) throw new HttpError(404, 'Fit-ul nu mai există.');
  if (f.user === user.id) throw new HttpError(409, 'Nu îți poți vota propriul fit.');
  f.voters = f.voters.includes(user.id) ? f.voters.filter(v => v !== user.id) : [...f.voters, user.id];
  persist(); toAll('fits', null);
  return { votes: f.voters.length, voted: f.voters.includes(user.id) };
});
api('DELETE', '/api/fits/:fid', ({ user, params }) => {
  const f = db.fits[params.fid]; if (!f || f.user !== user.id) throw new HttpError(404, 'Fit-ul nu e al tău.');
  delete db.fits[f.id]; unlink(path.join(MEDIA, f.file)).catch(() => {}); persist(); toAll('fits', null);
  return { ok: true };
});
api('POST', '/api/fits/:fid/report', ({ params }) => {
  const f = db.fits[params.fid]; if (!f) throw new HttpError(404, 'Fit-ul nu mai există.');
  f.reports = (f.reports || 0) + 1;
  if (f.reports >= 3) { delete db.fits[f.id]; unlink(path.join(MEDIA, f.file)).catch(() => {}); toAll('fits', null); }
  persist(); return { ok: true };
});

// ---- clasamente: liga line-up + quiz ----
api('POST', '/api/scores', ({ user, body }) => {
  const s = db.scores[user.id] || { league: 0, quiz: 0 };
  const league = num(body.league, 0, 100000), quiz = num(body.quiz, 0, 1000);
  if (league != null) s.league = Math.round(league);
  if (quiz != null) s.quiz = Math.max(s.quiz, Math.round(quiz));
  s.at = Date.now(); db.scores[user.id] = s; persist();
  return { ok: true };
});
api('GET', '/api/leaderboard', ({ user }) => {
  const rows = Object.entries(db.scores).map(([uid, s]) => ({ ...publicUser(db.users[uid]), ...s, me: uid === user.id })).filter(r => r.name);
  const top = k => rows.filter(r => r[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 20).map((r, i) => ({ rank: i + 1, name: r.name, color: r.color, score: r[k], me: r.me }));
  const rank = k => { const sorted = rows.filter(r => r[k] > 0).sort((a, b) => b[k] - a[k]); const i = sorted.findIndex(r => r.me); return i < 0 ? null : i + 1; };
  return { league: top('league'), quiz: top('quiz'), me: { league: rank('league'), quiz: rank('quiz') }, players: rows.length };
});

// ---- Festival Waze: cozi raportate de oameni ----
const QWIN = 20 * 60_000;
function queueSummary() {
  const t = Date.now(); db.queues = db.queues.filter(q => t - q.at < QWIN);
  const by = {};
  for (const q of db.queues) (by[q.poi] ||= []).push(q);
  return Object.fromEntries(Object.entries(by).map(([poi, list]) => {
    const w = list.map(q => 1 - (t - q.at) / QWIN); const sw = w.reduce((a, b) => a + b, 0);
    return [poi, { min: Math.round(list.reduce((s, q, i) => s + q.min * w[i], 0) / sw), n: list.length, at: Math.max(...list.map(q => q.at)) }];
  }));
}
api('GET', '/api/queues', () => ({ queues: queueSummary() }));
api('POST', '/api/queues', ({ user, body }) => {
  const poi = clean(body.poi, 12), min = num(body.min, 0, 120);
  if (!poi || min == null) throw new HttpError(400, 'Raport invalid.');
  db.queues = db.queues.filter(q => !(q.poi === poi && q.user === user.id));
  db.queues.push({ poi, min, user: user.id, at: Date.now() }); persist();
  const sum = queueSummary(); toAll('queue', { poi, ...sum[poi] });
  return { queue: sum[poi] };
});

// ---- dispecerat (staff): alerte SOS live, protejat cu FESTOS_STAFF_KEY ----
function staffOk(req, url) {
  const k = url.searchParams.get('key') || req.headers['x-staff-key'] || '';
  if (!STAFF_KEY) throw new HttpError(503, 'Setează variabila FESTOS_STAFF_KEY ca să activezi dispeceratul.');
  const a = Buffer.from(String(k)), b = Buffer.from(STAFF_KEY);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(403, 'Cheie de staff greșită.');
}
api('GET', '/api/staff/sos', ({ req, url }) => { staffOk(req, url); return { sos: db.sos.slice(0, 50), queues: queueSummary(), online: streams.size, users: Object.keys(db.users).length }; });

// ---------------------------------------------------------------- fișiere statice
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.glb': 'model/gltf-binary' };
async function serveFile(res, base, rel, cache) {
  const file = path.join(base, path.normalize('/' + decodeURIComponent(rel)).replace(/^([/\\])+/, ''));
  if (!file.startsWith(base)) throw new HttpError(403, 'Interzis.');
  let st = await stat(file).catch(() => null);
  let target = file;
  if (st?.isDirectory()) { target = path.join(file, 'index.html'); st = await stat(target).catch(() => null); }
  if (!st) return false;
  res.writeHead(200, { 'content-type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': cache });
  createReadStream(target).pipe(res);
  return true;
}

// ---------------------------------------------------------------- server
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
  res.setHeader('permissions-policy', 'geolocation=(self), camera=(self), microphone=()');
  try {
    if (p.startsWith('/api/')) {
      // CORS: aplicația iOS și PWA-ul găzduit în altă parte pot vorbi cu serverul
      res.setHeader('access-control-allow-origin', '*');
      res.setHeader('access-control-allow-headers', 'authorization, content-type, x-staff-key');
      res.setHeader('access-control-allow-methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      if (req.method !== 'GET') rateLimit(req);

      if (p === '/api/stream') {
        const user = auth(req, url);
        openStream(req, res, () => { const s = streams.get(user.id); s?.delete(res); if (!s?.size) { streams.delete(user.id); toSquad(db.squads[user.squad], 'squad', null); } });
        const first = !streams.has(user.id);
        if (first) streams.set(user.id, new Set());
        streams.get(user.id).add(res);
        res.write(`event: hello\ndata: ${JSON.stringify({ user: publicUser(user), squad: squadView(db.squads[user.squad], user), queues: queueSummary() })}\n\n`);
        if (first) toSquad(db.squads[user.squad], 'squad', null, user.id);
        return;
      }
      if (p === '/api/staff/stream') { staffOk(req, url); openStream(req, res, () => staffStreams.delete(res)); staffStreams.add(res); return; }

      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.re.exec(p); if (!m) continue;
        const open = p === '/api/health' || p.startsWith('/api/handles/') || p === '/api/fits/rules' || (p === '/api/users' && req.method === 'POST') || p.startsWith('/api/auth/') || p.startsWith('/api/staff/') || p.endsWith('/preview');
        const ctx = { req, url, params: m.groups || {}, body: req.method === 'GET' ? {} : await readBody(req) };
        // lista de fit-uri se vede și fără cont (votul și postarea cer doar un nume, fără grup)
        if (p === '/api/fits' && req.method === 'GET') { try { ctx.user = auth(req, url); } catch { ctx.user = { id: null }; } }
        else if (!open) ctx.user = auth(req, url);
        return send(res, 200, await r.fn(ctx));
      }
      throw new HttpError(404, 'Ruta nu există.');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Metodă nepermisă.');
    // link de invitație scurt: /j/ABC123 -> aplicația cu codul completat
    const j = /^\/j\/([A-Za-z0-9]{4,12})\/?$/.exec(p);
    if (j) { res.writeHead(302, { location: `/app/?join=${j[1].toUpperCase()}` }); return res.end(); }
    if (p.startsWith('/media/')) { if (await serveFile(res, MEDIA, p.slice(7), 'public, max-age=86400')) return; throw new HttpError(404, 'Nu există.'); }
    // site-ul deschide direct aplicația (login-ul FestOS); prezentarea rămâne la /site
    if (p === '/' || p === '/index.html') { res.writeHead(302, { location: '/app/' + (url.search || '') }); return res.end(); }
    if (p === '/site' || p === '/site/') { if (await serveFile(res, WEB, '/index.html', 'no-cache')) return; }
    if (p === '/staff' ) { res.writeHead(301, { location: '/staff/' }); return res.end(); }
    const noCache = p.endsWith('/') || /\.(html|js|mjs|css|webmanifest)$/.test(p);
    if (await serveFile(res, WEB, p, noCache ? 'no-cache' : 'public, max-age=86400')) return;
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><meta charset="utf-8"><title>FestOS</title><body style="font-family:system-ui;background:#07051A;color:#fff;display:grid;place-items:center;height:100vh"><p>Pagina nu există. <a style="color:#E22BD0" href="/">Înapoi la FestOS</a></p>');
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) send(res, status, { error: status === 500 ? 'Eroare de server.' : e.message });
    else res.end();
  }
});

await load();
// comunitatea de pornire: câțiva participanți VYRA cu profil public, ca rețeaua să nu fie goală la prima deschidere
const SEED = [
  { handle: 'ioana.m', name: 'Ioana Marin', color: '#4ADE80', fests: ['vyra', 'moko', 'marelo'], going: 'vyra', bio: 'Drum & bass și răsărituri pe plajă.', at: [700, 980] },
  { handle: 'vlad.rave', name: 'Vlad Ionescu', color: '#FDE047', fests: ['vyra', 'bassyard', 'lunex', 'wild-hour'], going: 'vyra', bio: 'Rândul doi la Main Stage, mereu.', at: [520, 330] },
  { handle: 'ana.popa', name: 'Ana Popa', color: '#F472B6', fests: ['vyra', 'playa-rush'], going: 'vyra', bio: 'Fit Check champion 2026.', at: [300, 650] },
  { handle: 'radu.s', name: 'Radu Stan', color: '#22D3EE', fests: ['vyra', 'zunya', 'solrift', 'naeva'], going: 'vyra', bio: 'Techno, cafea, repeat.', at: [610, 760] },
  { handle: 'mara.dnb', name: 'Mara Dobre', color: '#A78BFA', fests: ['lunex', 'orvia'], going: 'lunex', bio: '', at: null },
  { handle: 'tudor.fx', name: 'Tudor Fx', color: '#FB923C', fests: ['vyra', 'moko', 'fluxa'], going: 'moko', bio: 'Fac poze la festivaluri.', at: null },
];
for (const p of SEED) {
  let u = byHandle(p.handle);
  if (!u) { u = { id: 'seed-' + p.handle.replace(/\W/g, ''), token: null, created: Date.now(), squad: null, friends: [], reqIn: [] }; db.users[u.id] = u; }
  Object.assign(u, { seed: true, handle: p.handle, name: p.name, color: p.color, fests: p.fests, going: p.going, bio: p.bio, home: p.at });
}
// contul de test: test@festos.app / Vyra2027, prieten cu participanții de mai sus, cu o cerere de prietenie în așteptare
{
  let t = byEmail('test@festos.app');
  if (!t) { t = { id: 'test-andrei', token: id(24), created: Date.now(), squad: null, friends: [], reqIn: [], color: '#D6FF54' }; db.users[t.id] = t; }
  Object.assign(t, { email: 'test@festos.app', name: 'Andrei Popescu', handle: 'andrei.popescu', bio: 'Primul la poartă, ultimul la after.', fests: ['vyra', 'moko', 'playa-rush', 'lunex', 'bassyard'], going: 'vyra' });
  if (!checkPw('Vyra2027', t.pw)) t.pw = hashPw('Vyra2027');
  for (const h of ['ioana.m', 'vlad.rave', 'ana.popa', 'radu.s', 'tudor.fx']) { const f = byHandle(h); if (f && !t.friends.includes(f.id)) befriend(t, f); }
  const mara = byHandle('mara.dnb'); if (mara && !t.friends.includes(mara.id) && !t.reqIn.includes(mara.id)) t.reqIn.push(mara.id);
}
// participanții de pornire se mișcă puțin prin festival (doar cei care sunt la VYRA)
const seedTick = () => { const t = Date.now() / 1000; let i = 0; for (const u of Object.values(db.users)) if (u.seed && u.home) { i++; const loc = { x: Math.round(u.home[0] + Math.sin(t / 40 + i * 2) * 26), y: Math.round(u.home[1] + Math.cos(t / 50 + i) * 22), at: Date.now(), battery: 90 - i * 13, mode: 'gps' }; live.set(u.id, loc); for (const f of u.friends || []) push(f, 'friend-loc', { id: u.id, loc }); } };
seedTick(); setInterval(seedTick, 15_000).unref();
persist();
server.listen(PORT, () => console.log(`FestOS ${VERSION} pornit pe :${PORT} · date în ${DATA_DIR}${existsSync(DB_FILE) ? '' : ' (nou)'}`));
const bye = () => { clearTimeout(saveTimer); writeFile(DB_FILE, JSON.stringify(db)).finally(() => process.exit(0)); };
process.on('SIGTERM', bye); process.on('SIGINT', bye);
