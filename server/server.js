// FestOS server: servește site-ul de prezentare + PWA-ul și oferă API-ul pentru grupuri reale
// (invitații, locații live, SOS, punct de întâlnire), Fit Check, clasamente, cozi raportate și schimb de cartonașe.
// Fără dependențe externe: rulează cu `node server/server.js` pe Node 20+ (Railway, Render, VPS, laptop).
import http from 'node:http';
import net from 'node:net';
import tls from 'node:tls';
import { readFile, writeFile, mkdir, rename, unlink, stat } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { randomBytes, randomInt, timingSafeEqual, scryptSync } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARTISTS } from '../web/app/js/data.js';
import { badWord } from '../web/app/js/badwords.js';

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
// Email (verificare cont, resetare parolă), două variante:
// 1) SMTP, de ex. Gmail: SMTP_USER = adresa Gmail, SMTP_PASS = parola de aplicație Google (16 litere).
//    Mailurile pleacă de pe adresa ta către orice adresă. Opțional SMTP_HOST / SMTP_PORT (implicit smtp.gmail.com:465).
// 2) Resend: RESEND_API_KEY; fără domeniu verificat trimite doar pe emailul contului Resend.
// Dacă sunt setate amândouă, SMTP are prioritate.
const SMTP = process.env.SMTP_USER && process.env.SMTP_PASS ? {
  host: process.env.SMTP_HOST || 'smtp.gmail.com', port: Number(process.env.SMTP_PORT) || 465,
  user: process.env.SMTP_USER.trim(), pass: process.env.SMTP_PASS.replace(/\s+/g, ''),
  starttls: process.env.SMTP_TLS !== 'off', // doar pentru teste locale
} : null;
const RESEND_KEY = process.env.RESEND_API_KEY || '';
const MAIL_FROM = process.env.MAIL_FROM || (SMTP ? `FestOS <${SMTP.user}>` : 'FestOS <onboarding@resend.dev>');
const mailOn = () => !!(SMTP || RESEND_KEY);
const FIT_CATS = ['solo', 'duo', 'grup'];
const metersBetween = (a, b, c, d) => { const R = 6371000, k = Math.PI / 180, x = (d - b) * k * Math.cos((a + c) / 2 * k), y = (c - a) * k; return Math.hypot(x, y) * R; };
const VERSION = '2.0.0';

// ---------------------------------------------------------------- stocare
// JSON pe disc (pe Railway: atașează un volum și setează DATA_DIR=/data). Locațiile NU se scriu pe disc, stau doar în memorie.
let db = { users: {}, squads: {}, fits: {}, scores: {}, queues: [], sos: [], chats: {}, reports: [] };
async function load() {
  await mkdir(MEDIA, { recursive: true });
  try { db = { ...db, ...JSON.parse(await readFile(DB_FILE, 'utf8')) }; } catch { /* prima pornire */ }
  // grupuri multiple: utilizatorii vechi aveau un singur grup în `squad`
  for (const u of Object.values(db.users)) if (!Array.isArray(u.squads)) u.squads = u.squad && db.squads[u.squad] ? [u.squad] : [];
  for (const q of Object.values(db.squads)) if (!q.color) q.color = GROUP_COLORS[0];
}
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const tmp = DB_FILE + '.tmp';
    try { await writeFile(tmp, JSON.stringify(db)); await rename(tmp, DB_FILE); } catch (e) { console.error('save failed', e.message); }
  }, 400);
}
const live = new Map(); // userId -> { x, y, at, battery, mode, until }
// locația e valabilă 30 de minute de la ultima actualizare și, la partajarea temporară, până la `until`
const liveOf = id => { const l = live.get(id); if (!l) return null; if ((l.until && l.until < Date.now()) || Date.now() - l.at > 30 * 60000) { live.delete(id); return null; } return l; };

// ---------------------------------------------------------------- utilitare
const COLORS = ['#22D3EE', '#F472B6', '#FDE047', '#4ADE80', '#FB923C', '#A78BFA', '#F87171', '#34D399', '#60A5FA', '#E879F9'];
const id = (n = 9) => randomBytes(n).toString('base64url');
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => { let c; do { c = Array.from({ length: 6 }, () => CODE_ABC[randomInt(CODE_ABC.length)]).join(''); } while (db.squads[c]); return c; };
const clean = (s, max = 40) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
// nume fără emoji sau simboluri: litere (și cu diacritice), spațiu, punct, apostrof, cratimă; la grupuri și cifre
const cleanName = (s, max = 40) => String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{M} .'\u2019-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const cleanGroup = (s, max = 30) => String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'\u2019&!-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null; };
const publicUser = u => u && ({ id: u.id, name: u.name, color: u.color, handle: u.handle || null, photo: u.photo || null });
const GROUP_COLORS = ['#D6FF54', '#22D3EE', '#F472B6', '#FB923C', '#A78BFA'];
// handle: @nume unic, 3–20 caractere: litere mici, cifre, punct, underscore
const HANDLE_RE = /^[a-z0-9](?:[a-z0-9._]{1,18})[a-z0-9]$/;
const normHandle = h => String(h ?? '').trim().replace(/^@/, '').toLowerCase();
const byHandle = h => Object.values(db.users).find(u => u.handle === h);
const FESTS = ['vyra', 'moko', 'playa-rush', 'lunex', 'marelo', 'bassyard', 'zunya', 'wild-hour', 'avora', 'solrift', 'orvia', 'naeva', 'fluxa'];
const cleanFests = a => Array.isArray(a) ? [...new Set(a.map(x => clean(x, 20)).filter(x => FESTS.includes(x)))].slice(0, 20) : [];
function claimHandle(u, raw) {
  const h = normHandle(raw);
  if (!HANDLE_RE.test(h)) throw new HttpError(400, 'Handle-ul are 3–20 caractere: litere mici, cifre, punct sau _.');
  if (badWord(h)) throw new HttpError(400, 'Handle-ul ăsta nu e permis. Alege altul, fără cuvinte urâte.');
  const other = byHandle(h);
  if (other && other.id !== u.id) throw new HttpError(409, `@${h} e deja folosit.`);
  u.handle = h;
}
// profilul văzut de alții: prietenii îți văd și locația, dar doar cât ai buddy mode pornit
function profileView(u, me) {
  const friend = !!me?.friends?.includes(u.id);
  const l = friend ? liveOf(u.id) : null;
  return {
    ...publicUser(u), bio: u.bio || '', fests: u.fests || [], going: u.going || null,
    friends: (u.friends || []).length, friend, requested: !!u.reqIn?.includes(me?.id), wantsMe: !!me?.reqIn?.includes(u.id),
    online: streams.has(u.id) || !!u.seed, loc: l,
    fest: festView(u, me), badges: u.badges || [],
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
  const meet = squad.meet ? { ...squad.meet, yes: squad.meet.yes || [], no: squad.meet.no || [] } : null;
  return {
    code: squad.code, name: squad.name, owner: squad.owner, color: squad.color || GROUP_COLORS[0],
    members: squad.members.map(m => db.users[m]).filter(Boolean).map(u => {
      const l = liveOf(u.id);
      return { ...publicUser(u), me: u.id === me?.id, online: streams.has(u.id) || !!u.seed, loc: l || null };
    }),
    meet,
  };
}
// toate grupurile cuiva; „cercul” = toți membrii din grupurile lui (fără el)
const squadsOf = u => (u.squads || []).map(c => db.squads[c]).filter(Boolean);
const circleOf = u => { const s = new Set(); for (const q of squadsOf(u)) for (const m of q.members) if (m !== u.id) s.add(m); return s; };
const toCircle = (u, event, data) => { for (const m of circleOf(u)) push(m, event, data); };
const squadsView = u => squadsOf(u).map(q => squadView(q, u));
function leaveSquad(u, code = u.squad) {
  u.squads = (u.squads || []).filter(c => c !== code);
  if (u.squad === code || !db.squads[u.squad]) u.squad = u.squads[0] || null;
  const s = db.squads[code]; if (!s) return;
  s.members = s.members.filter(m => m !== u.id);
  if (!u.squads.length) live.delete(u.id);
  if (!s.members.length) { delete db.squads[code]; delete db.chats['g.' + code]; }
  else { if (s.owner === u.id) s.owner = s.members[0]; toSquad(s, 'squad', null); }
}
const leaveAll = u => { for (const c of [...(u.squads || [])]) leaveSquad(u, c); u.squad = null; };

// ---------------------------------------------------------------- rute API
const routes = [];
const api = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

api('GET', '/api/health', () => ({ ok: true, name: 'FestOS', version: VERSION, users: Object.keys(db.users).length, squads: Object.keys(db.squads).length, online: streams.size }));

api('POST', '/api/users', async ({ body }) => {
  const name = cleanName(body.name, 24) || 'Raver';
  if (badWord(name)) throw new HttpError(400, 'Numele ăsta nu e permis. Alege altul, fără cuvinte urâte.');
  const u = { id: id(6), token: id(24), name, color: COLORS[randomInt(COLORS.length)], created: Date.now(), squad: null, squads: [], friends: [], reqIn: [] };
  if (body.handle) claimHandle(u, body.handle);
  if (body.fests) u.fests = cleanFests(body.fests);
  if (body.going) u.going = cleanFests([body.going])[0] || null;
  if (body.friendsWith) for (const h of [].concat(body.friendsWith).slice(0, 10)) { const f = byHandle(normHandle(h)); if (f && f.seed) befriend(u, f); }
  db.users[u.id] = u; persist();
  return { user: { ...publicUser(u), token: u.token } };
});
api('GET', '/api/me', ({ user }) => ({ user: { ...meView(user), token: undefined }, squad: squadView(db.squads[user.squad], user), squads: squadsView(user) }));
api('PATCH', '/api/me', async ({ user, body }) => {
  if (body.name !== undefined) { const n = cleanName(body.name, 40); if (n.length < 2) throw new HttpError(400, 'Numele poate avea doar litere, spații, punct, apostrof sau cratimă.'); if (badWord(n)) throw new HttpError(400, 'Numele ăsta nu e permis. Alege altul, fără cuvinte urâte.'); user.name = n; }
  if (body.photo !== undefined) { if (body.photo) await savePhoto(user, body.photo); else if (user.photo) { unlink(path.join(MEDIA, path.basename(user.photo))).catch(() => {}); user.photo = null; } }
  if (body.handle !== undefined) claimHandle(user, body.handle);
  if (body.bio !== undefined) user.bio = clean(body.bio, 120);
  if (body.fests !== undefined) user.fests = cleanFests(body.fests);
  if (body.going !== undefined) user.going = cleanFests([body.going])[0] || null;
  persist(); toCircle(user, 'squad', null);
  return { user: { ...meView(user), token: undefined } };
});
// dreptul de a fi uitat: șterge tot ce ține de utilizator
api('DELETE', '/api/me', async ({ user }) => {
  if (user.id === 'test-andrei') throw new HttpError(403, 'Contul de test nu poate fi șters.');
  leaveAll(user);
  if (user.photo) unlink(path.join(MEDIA, path.basename(user.photo))).catch(() => {});
  for (const [k, c] of Object.entries(db.chats)) { if (k.startsWith('d.') && k.split('.').includes(user.id)) delete db.chats[k]; else c.msgs = c.msgs.filter(m => m.from !== user.id); }
  for (const f of Object.values(db.fits)) {
    if (f.user === user.id) { delete db.fits[f.id]; unlink(path.join(MEDIA, f.file)).catch(() => {}); }
    else if (f.voters?.includes(user.id)) f.voters = f.voters.filter(v => v !== user.id);
  }
  for (const o of Object.values(db.users)) { if (o.friends) o.friends = o.friends.filter(f => f !== user.id); if (o.reqIn) o.reqIn = o.reqIn.filter(f => f !== user.id); if (o.blocked) o.blocked = o.blocked.filter(f => f !== user.id); }
  delete db.scores[user.id]; delete db.users[user.id]; live.delete(user.id);
  persist(); return { ok: true };
});

// ---- cont FestOS cu email și parolă (parola: scrypt cu sare, niciodată în clar) ----
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const hashPw = (pw, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(String(pw), salt, 32).toString('hex')}`;
const checkPw = (pw, stored) => { if (!stored) return false; const [salt, h] = stored.split(':'); const a = Buffer.from(h, 'hex'), b = scryptSync(String(pw), salt, 32); return a.length === b.length && timingSafeEqual(a, b); };
const byEmail = e => Object.values(db.users).find(u => u.email === e);
const meView = u => ({ ...publicUser(u), token: u.token, email: u.email || null, verified: !u.verify, mail: mailOn(), demo: !!u.demo, bio: u.bio || '', fests: u.fests || [], going: u.going || null, fest: festView(u, u, true), badges: u.badges || [] });
// ---- emailuri: cod de 6 cifre pentru verificarea contului și pentru parola uitată ----
// client SMTP minimal (fără dependențe): TLS direct pe 465 sau STARTTLS pe 587, AUTH LOGIN, un destinatar
function smtpSend({ host, port, user, pass, starttls = true }, from, to, subject, html) {
  const fromAddr = (/<([^>]+)>/.exec(from) || [, from])[1];
  const b64 = t => Buffer.from(t, 'utf8').toString('base64');
  const msg = [
    `From: ${from.replace(/^([^<]+)</, (m, n) => `=?UTF-8?B?${b64(n.trim())}?= <`)}`, `To: <${to}>`, `Subject: =?UTF-8?B?${b64(subject)}?=`,
    `Date: ${new Date().toUTCString()}`, `Message-ID: <${randomBytes(12).toString('hex')}@festos>`, 'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64(html).replace(/.{76}/g, '$&\r\n'),
  ].join('\r\n');
  return new Promise((resolve, reject) => {
    let sock, buf = '', waiter = null, done = false;
    const fail = e => { if (done) return; done = true; try { sock?.destroy(); } catch { } reject(e); };
    const timer = setTimeout(() => fail(new Error('SMTP timeout')), 20000);
    const onData = d => {
      buf += d.toString('utf8');
      // un răspuns complet se termină cu o linie „NNN text” (fără „-” după cod)
      const lines = buf.split('\r\n'); if (lines.length < 2) return;
      const last = lines[lines.length - 2];
      if (!/^\d{3} /.test(last)) return;
      const res = { code: Number(last.slice(0, 3)), text: buf }; buf = '';
      const w = waiter; waiter = null; w?.(res);
    };
    const next = () => new Promise(r => { waiter = r; });
    const cmd = async (line, ok) => {
      const p = next(); if (line != null) sock.write(line + '\r\n');
      const r = await p; if (!ok.includes(r.code)) throw new Error(`SMTP ${r.code} ${r.text.trim().split('\r\n').pop()}`); return r;
    };
    const attach = s => { sock = s; s.on('data', onData); s.on('error', fail); s.setTimeout(20000, () => fail(new Error('SMTP timeout'))); };
    (async () => {
      if (port === 465) attach(tls.connect({ host, port, servername: host }));
      else attach(net.connect({ host, port }));
      await cmd(null, [220]);
      await cmd('EHLO festos', [250]);
      if (port !== 465 && starttls) {
        await cmd('STARTTLS', [220]);
        sock.removeListener('data', onData);
        attach(tls.connect({ socket: sock, servername: host }));
        await cmd('EHLO festos', [250]);
      }
      await cmd('AUTH LOGIN', [334]); await cmd(b64(user), [334]); await cmd(b64(pass), [235]);
      await cmd(`MAIL FROM:<${fromAddr}>`, [250]); await cmd(`RCPT TO:<${to}>`, [250, 251]);
      await cmd('DATA', [354]); await cmd(msg.replace(/^\./gm, '..') + '\r\n.', [250]);
      sock.write('QUIT\r\n'); done = true; clearTimeout(timer); sock.end(); resolve();
    })().catch(e => { clearTimeout(timer); fail(e); });
  });
}
async function sendMail(to, subject, html) {
  if (!mailOn()) throw new HttpError(503, 'Trimiterea de emailuri nu e configurată pe server.');
  if (SMTP) {
    try { await smtpSend(SMTP, MAIL_FROM, to, subject, html); return; }
    catch (e) {
      console.error('SMTP', e.message);
      throw new HttpError(502, /535|534|Username and Password/i.test(e.message) ? 'Serverul de email a refuzat autentificarea (verifică parola de aplicație).' : 'Emailul nu a putut fi trimis. Încearcă din nou.');
    }
  }
  let r;
  try {
    r = await fetch(process.env.RESEND_API_URL || 'https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${RESEND_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, html }), signal: AbortSignal.timeout(10000) });
  } catch { throw new HttpError(502, 'Serviciul de email nu răspunde. Încearcă din nou.'); }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    console.error('Resend', r.status, j.message || '');
    throw new HttpError(502, r.status === 403 ? 'Nu putem trimite încă emailuri pe adresa asta (domeniul de expeditor nu e verificat).' : 'Emailul nu a putut fi trimis. Încearcă din nou.');
  }
}
const mailHtml = (title, intro, code, outro) => `<!doctype html><html><body style="margin:0;background:#0b0614;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#f5f5f7">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center"><table width="100%" style="max-width:440px;background:#160d24;border-radius:24px;padding:32px" cellpadding="0" cellspacing="0">
<tr><td style="font:800 22px -apple-system,Helvetica,Arial;letter-spacing:-.02em">FestOS</td></tr>
<tr><td style="padding-top:22px;font:800 26px -apple-system,Helvetica,Arial;letter-spacing:-.03em">${title}</td></tr>
<tr><td style="padding-top:10px;font-size:15px;line-height:1.5;color:#c9c3d6">${intro}</td></tr>
<tr><td style="padding:24px 0"><div style="background:#d6ff54;color:#0b0614;border-radius:16px;text-align:center;font:800 34px ui-monospace,Menlo,monospace;letter-spacing:.3em;padding:18px 0">${code}</div></td></tr>
<tr><td style="font-size:13px;line-height:1.5;color:#8e8a99">${outro}</td></tr></table></td></tr></table></body></html>`;
const mailCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
const CODE_MS = 15 * 60000;
function checkCode(rec, code) {
  if (!rec || Date.now() > rec.exp) throw new HttpError(400, 'Codul a expirat. Cere unul nou.');
  if ((rec.tries = (rec.tries || 0) + 1) > 6) throw new HttpError(429, 'Prea multe încercări. Cere un cod nou.');
  const a = Buffer.from(hashPw(String(code || '').trim(), rec.salt).split(':')[1], 'hex'), b = Buffer.from(rec.hash, 'hex');
  if (!timingSafeEqual(a, b)) { persist(); throw new HttpError(400, 'Codul nu e corect.'); }
}
const codeRec = code => { const salt = randomBytes(8).toString('hex'); return { salt, hash: hashPw(code, salt).split(':')[1], exp: Date.now() + CODE_MS, sent: Date.now(), tries: 0 }; };
async function sendVerify(u) {
  const code = mailCode();
  await sendMail(u.email, `${code} e codul tău FestOS`, mailHtml('Confirmă-ți emailul', `Salut, ${u.name.split(' ')[0].replace(/[<>&]/g, '')}! Scrie codul de mai jos în aplicația FestOS ca să-ți activezi contul.`, code, 'Codul expiră în 15 minute. Dacă nu tu ai creat contul, ignoră emailul.'));
  u.verify = codeRec(code);
}
api('POST', '/api/auth/signup', async ({ body }) => {
  const email = clean(body.email, 80).toLowerCase(), name = cleanName(body.name, 40);
  if (name.length < 2) throw new HttpError(400, 'Scrie-ți numele: doar litere, spații, punct, apostrof sau cratimă.');
  if (badWord(name)) throw new HttpError(400, 'Numele ăsta nu e permis. Alege altul, fără cuvinte urâte.');
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Emailul nu pare corect.');
  if (String(body.password || '').length < 6) throw new HttpError(400, 'Parola are nevoie de minim 6 caractere.');
  if (byEmail(email)) throw new HttpError(409, 'Există deja un cont cu emailul ăsta. Intră în cont.');
  const u = { id: id(6), token: id(24), name, email, pw: hashPw(body.password), color: COLORS[randomInt(COLORS.length)], created: Date.now(), squad: null, squads: [], friends: [], reqIn: [] };
  claimHandle(u, body.handle);
  u.fests = cleanFests(body.fests); u.going = cleanFests([body.going])[0] || null;
  // emailul se trimite înainte să salvăm contul: dacă nu ajunge, nu rămâne un cont blocat
  if (mailOn()) await sendVerify(u);
  if (body.photo) await savePhoto(u, body.photo).catch(() => {});
  db.users[u.id] = u; persist();
  return { user: meView(u) };
});
api('POST', '/api/auth/verify', ({ user, body }) => {
  if (!user.verify) return { user: { ...meView(user), token: undefined } };
  checkCode(user.verify, body.code);
  delete user.verify; user.verified = Date.now(); persist();
  return { user: { ...meView(user), token: undefined } };
});
api('POST', '/api/auth/verify/resend', async ({ user }) => {
  if (!user.verify) return { ok: true };
  if (Date.now() - (user.verify.sent || 0) < 45000) throw new HttpError(429, 'Așteaptă puțin înainte să ceri alt cod.');
  await sendVerify(user); persist(); return { ok: true };
});
// parola uitată: cod pe email, apoi parolă nouă. Răspunsul e același și pentru emailuri inexistente.
api('POST', '/api/auth/forgot', async ({ body }) => {
  const email = clean(body.email, 80).toLowerCase(), u = byEmail(email);
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Scrie emailul contului.');
  if (!mailOn()) throw new HttpError(503, 'Resetarea parolei pe email nu e încă activă.');
  if (u && !u.seed && (!u.reset || Date.now() - u.reset.sent > 45000)) {
    const code = mailCode();
    await sendMail(u.email, `${code} e codul de resetare FestOS`, mailHtml('Parolă nouă', 'Ai cerut să-ți schimbi parola FestOS. Scrie codul în aplicație și alege o parolă nouă.', code, 'Codul expiră în 15 minute. Dacă nu tu ai cerut, ignoră emailul: parola rămâne aceeași.'));
    u.reset = codeRec(code); persist();
  }
  return { ok: true };
});
api('POST', '/api/auth/reset', ({ body }) => {
  const u = byEmail(clean(body.email, 80).toLowerCase());
  if (!u || !u.reset) throw new HttpError(400, 'Codul a expirat. Cere unul nou.');
  if (u.id === 'test-andrei') throw new HttpError(403, 'Parola contului de test nu se schimbă.');
  if (String(body.password || '').length < 6) throw new HttpError(400, 'Parola are nevoie de minim 6 caractere.');
  checkCode(u.reset, body.code);
  delete u.reset; u.pw = hashPw(body.password); u.token = id(24);
  if (u.verify) { delete u.verify; u.verified = Date.now(); } // codul a ajuns pe email, deci emailul e confirmat
  persist(); return { user: meView(u) };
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
  const bad = badWord(h);
  return { handle: h, valid: HANDLE_RE.test(h) && !bad, bad, available: HANDLE_RE.test(h) && !bad && !byHandle(h) };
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
  if (user.verify) throw new HttpError(403, 'Confirmă-ți emailul ca să adaugi prieteni.');
  const o = friendTarget(user, params);
  if (user.friends?.includes(o.id)) return { status: 'friends' };
  if (o.blocked?.includes(user.id) || user.blocked?.includes(o.id)) throw new HttpError(403, 'Nu poți trimite cerere acestei persoane.');
  if (user.reqIn?.includes(o.id) || o.seed) { befriend(user, o); persist(); push(o.id, 'friends', null); return { status: 'friends' }; }
  o.reqIn = [...new Set([...(o.reqIn || []), user.id])]; persist();
  push(o.id, 'friend-request', { from: publicUser(user) });
  return { status: 'requested' };
});
// mod prezentare: participanții de pornire (ioana.m, vlad.rave…) devin prietenii tăi și apar pe hartă; oprit, dispar
api('POST', '/api/me/demo', ({ user, body }) => {
  const seeds = Object.values(db.users).filter(u => u.seed);
  if (body.on) { for (const f of seeds) if (f.home && !user.friends?.includes(f.id)) befriend(user, f); }
  else if (user.id !== 'test-andrei') for (const f of seeds) { user.friends = (user.friends || []).filter(x => x !== f.id); f.friends = (f.friends || []).filter(x => x !== user.id); user.reqIn = (user.reqIn || []).filter(x => x !== f.id); }
  user.demo = !!body.on; persist();
  push(user.id, 'friends', {});
  return { demo: user.demo };
});
api('DELETE', '/api/friends/:handle', ({ user, params }) => {
  const o = friendTarget(user, params);
  user.friends = (user.friends || []).filter(x => x !== o.id); o.friends = (o.friends || []).filter(x => x !== user.id);
  user.reqIn = (user.reqIn || []).filter(x => x !== o.id); o.reqIn = (o.reqIn || []).filter(x => x !== user.id);
  persist(); push(o.id, 'friends', null); return { ok: true };
});

// ---- grupuri (mai multe per persoană: Gașca, Cortul, Familia…) ----
const MAX_GROUPS = 6;
function pickColor(u) { const used = new Set(squadsOf(u).map(q => q.color)); return GROUP_COLORS.find(c => !used.has(c)) || GROUP_COLORS[randomInt(GROUP_COLORS.length)]; }
function addToSquad(u, s) {
  if (!u.squads.includes(s.code)) {
    if (u.squads.length >= MAX_GROUPS) throw new HttpError(409, `Poți fi în maxim ${MAX_GROUPS} grupuri.`);
    u.squads.push(s.code);
  }
  if (!s.members.includes(u.id)) s.members.push(u.id);
  u.squad = s.code;
}
const reply = u => ({ squad: squadView(db.squads[u.squad], u), squads: squadsView(u) });
api('POST', '/api/squads', ({ user, body }) => {
  const code = newCode();
  const s = db.squads[code] = { code, name: (badWord(body.name || '') ? '' : cleanGroup(body.name, 30)) || `Gașca lui ${user.name.split(' ')[0]}`, owner: user.id, members: [], created: Date.now(), color: pickColor(user) };
  try { addToSquad(user, s); } catch (e) { delete db.squads[code]; throw e; }
  persist();
  return reply(user);
});
api('POST', '/api/squads/join', ({ user, body }) => {
  const code = clean(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const s = db.squads[code];
  if (!s) throw new HttpError(404, 'Nu există un grup cu acest cod.');
  if (s.members.length >= 12 && !s.members.includes(user.id)) throw new HttpError(409, 'Grupul e plin (maxim 12).');
  if ((s.banned || []).includes(user.id)) throw new HttpError(403, 'Ai fost scos din grupul ăsta. Cere-i creatorului o invitație nouă.');
  const fresh = !s.members.includes(user.id);
  addToSquad(user, s);
  persist();
  if (fresh) { toSquad(s, 'joined', { user: publicUser(user), code: s.code, name: s.name }, user.id); toSquad(s, 'squad', null, user.id); }
  return reply(user);
});
api('GET', '/api/squads/:code/preview', ({ params }) => {
  const s = db.squads[clean(params.code, 12).toUpperCase()];
  if (!s) throw new HttpError(404, 'Nu există un grup cu acest cod.');
  return { name: s.name, members: s.members.length, owner: db.users[s.owner]?.name || null, color: s.color };
});
api('POST', '/api/squads/leave', ({ user, body }) => { leaveSquad(user, body?.code ? clean(body.code, 12).toUpperCase() : user.squad); persist(); return { ok: true, ...reply(user) }; });
api('POST', '/api/squads/active', ({ user, body }) => {
  const code = clean(body.code, 12).toUpperCase();
  if (!user.squads.includes(code)) throw new HttpError(404, 'Nu ești în acest grup.');
  user.squad = code; persist(); return reply(user);
});
api('PATCH', '/api/squads/:code', ({ user, params, body }) => {
  const s = db.squads[clean(params.code, 12).toUpperCase()];
  if (!s?.members.includes(user.id)) throw new HttpError(404, 'Nu ești în acest grup.');
  if (body.name) { if (badWord(body.name)) throw new HttpError(400, 'Numele ăsta nu e permis.'); s.name = cleanGroup(body.name, 30) || s.name; }
  if (GROUP_COLORS.includes(body.color)) s.color = body.color;
  persist(); toSquad(s, 'squad', null, user.id); return reply(user);
});
// creatorul grupului scoate pe cineva (ex. a intrat cu codul din greșeală); nu mai poate reintra cu același cod
api('POST', '/api/squads/:code/kick', ({ user, params, body }) => {
  const s = db.squads[clean(params.code, 12).toUpperCase()];
  if (!s?.members.includes(user.id)) throw new HttpError(404, 'Nu ești în acest grup.');
  if (s.owner !== user.id) throw new HttpError(403, 'Doar cine a creat grupul poate scoate membri.');
  const o = db.users[body.id];
  if (!o || !s.members.includes(o.id) || o.id === user.id) throw new HttpError(404, 'Persoana nu e în grup.');
  leaveSquad(o, s.code);
  s.banned = [...new Set([...(s.banned || []), o.id])];
  s.kickedAt = { ...(s.kickedAt || {}), [o.id]: Date.now() };
  persist(); push(o.id, 'kicked', { code: s.code, name: s.name, by: publicUser(user) }); push(o.id, 'squad', null);
  return reply(user);
});
// creatorul poate primi înapoi pe cineva scos din greșeală: după asta intră din nou cu codul
api('POST', '/api/squads/:code/unban', ({ user, params, body }) => {
  const s = db.squads[clean(params.code, 12).toUpperCase()];
  if (!s || s.owner !== user.id) throw new HttpError(403, 'Doar cine a creat grupul poate face asta.');
  s.banned = (s.banned || []).filter(x => x !== body.id);
  // scos din greșeală în ultimele 2 minute: revine direct în grup, fără cod nou
  const o = db.users[body.id], at = s.kickedAt?.[body.id];
  if (s.kickedAt) delete s.kickedAt[body.id];
  if (body.restore && o && at && Date.now() - at < 120_000 && !s.members.includes(o.id) && s.members.length < 12) {
    const prev = o.squad;
    try { addToSquad(o, s); if (prev && db.squads[prev]) o.squad = prev; toSquad(s, 'squad', null); push(o.id, 'squad', null); } catch { /* are deja numărul maxim de grupuri: intră singur cu codul */ }
  }
  persist();
  return reply(user);
});
api('GET', '/api/squad', ({ user }) => reply(user));
api('GET', '/api/squads', ({ user }) => reply(user));

// locația: doar în memorie, doar pentru grupurile tale și prietenii acceptați, doar cât e pornit buddy mode
// `until` (opțional): partajare temporară; după ora asta locația dispare singură
api('POST', '/api/location', ({ user, body }) => {
  const circle = circleOf(user);
  if (body.sharing === false) { live.delete(user.id); for (const m of circle) push(m, 'loc', { id: user.id, loc: null }); for (const f of user.friends || []) if (!circle.has(f)) push(f, 'friend-loc', { id: user.id, loc: null }); return { ok: true }; }
  const x = num(body.x, 0, 1000), y = num(body.y, 0, 1400);
  if (x == null || y == null) throw new HttpError(400, 'Poziție invalidă.');
  const until = num(body.until, Date.now(), Date.now() + 24 * 3600000);
  const loc = { x: Math.round(x), y: Math.round(y), at: Date.now(), battery: num(body.battery, 0, 100), mode: body.mode === 'gps' ? 'gps' : 'demo', until: until || null };
  live.set(user.id, loc);
  for (const m of circle) push(m, 'loc', { id: user.id, loc });
  for (const f of user.friends || []) if (!circle.has(f)) push(f, 'friend-loc', { id: user.id, loc });
  return { ok: true };
});
api('POST', '/api/sos', ({ user, body }) => {
  const active = body.active !== false;
  const sx = num(body.x, 0, 1000), sy = num(body.y, 0, 1400);
  const alert = { id: id(6), kind: 'medical', user: publicUser(user), x: sx == null ? null : Math.round(sx), y: sy == null ? null : Math.round(sy), active, at: Date.now(), squad: user.squad || null };
  db.sos.unshift(alert); db.sos = db.sos.slice(0, 200); persist();
  const circle = circleOf(user);
  for (const m of circle) push(m, 'sos', alert);
  toStaff('sos', alert);
  return { ok: true, notified: circle.size };
});
// raportare problemă (ceartă, furt, hărțuire...): merge doar la echipa de securitate, nu la prieteni
const INCIDENTS = { fight: 'Ceartă / bătaie', theft: 'Furt', harass: 'Hărțuire', unwell: 'Cineva nu se simte bine', crowd: 'Aglomerație periculoasă', other: 'Altă problemă' };
api('POST', '/api/incidents', ({ user, body }) => {
  const type = INCIDENTS[body.type] ? body.type : 'other';
  const sx = num(body.x, 0, 1000), sy = num(body.y, 0, 1400);
  const r = { id: id(6), kind: 'security', type, label: INCIDENTS[type], note: clean(body.note, 300), user: publicUser(user), x: sx == null ? null : Math.round(sx), y: sy == null ? null : Math.round(sy), at: Date.now(), status: 'new' };
  db.incidents = [r, ...(db.incidents || [])].slice(0, 300); persist(); toStaff('incident', r);
  return { ok: true, id: r.id };
});
// staff-ul preia raportul: cine l-a trimis primește confirmarea în aplicație
api('POST', '/api/staff/incidents/:iid/ack', ({ req, url, params }) => {
  staffOk(req, url);
  const r = (db.incidents || []).find(x => x.id === params.iid); if (!r) throw new HttpError(404, 'Raportul nu există.');
  r.status = 'ack'; r.ackAt = Date.now(); persist(); toStaff('incident', r);
  push(r.user.id, 'incident', { id: r.id, status: 'ack', label: r.label });
  return { ok: true };
});
// punct de întâlnire pe grup: reper + oră, cu confirmări „Vin” / „Nu pot”
const squadFor = (user, code) => {
  const s = db.squads[code ? clean(code, 12).toUpperCase() : user.squad];
  if (!s || !s.members.includes(user.id)) throw new HttpError(409, 'Nu ești într-un grup.');
  return s;
};
api('POST', '/api/meet', ({ user, body }) => {
  const s = squadFor(user, body.code);
  if (body.clear) { s.meet = null; persist(); toSquad(s, 'meet', null, user.id); toSquad(s, 'squad', null, user.id); return { ok: true }; }
  const time = typeof body.time === 'string' && /^\d{2}:\d{2}$/.test(body.time) ? body.time : null;
  s.meet = { name: clean(body.name, 40), poi: clean(body.poi, 12) || null, x: num(body.x, 0, 1000), y: num(body.y, 0, 1400), time, by: publicUser(user), at: Date.now(), yes: [user.id], no: [] };
  persist(); toSquad(s, 'meet', { ...s.meet, code: s.code, squad: s.name }, user.id); toSquad(s, 'squad', null, user.id);
  return { ok: true, squad: squadView(s, user) };
});
api('POST', '/api/meet/rsvp', ({ user, body }) => {
  const s = squadFor(user, body.code); if (!s.meet) throw new HttpError(404, 'Grupul nu are punct de întâlnire.');
  const yes = body.answer !== 'no';
  s.meet.yes = (s.meet.yes || []).filter(x => x !== user.id); s.meet.no = (s.meet.no || []).filter(x => x !== user.id);
  (yes ? s.meet.yes : s.meet.no).push(user.id);
  persist(); toSquad(s, 'squad', null, user.id);
  return { ok: true, squad: squadView(s, user) };
});
const PINGS = { where: 'Unde ești?', coming: 'Vin spre tine', ok: 'Sunt OK', water: 'Mergem la apă?', stage: 'Ne vedem la scenă' };
api('POST', '/api/ping', ({ user, body }) => {
  const text = PINGS[body.kind]; if (!text) throw new HttpError(400, 'Mesaj necunoscut.');
  const circle = circleOf(user);
  let to;
  if (body.to) { if (!circle.has(body.to) && !user.friends?.includes(body.to)) throw new HttpError(409, 'Poți trimite ping doar prietenilor și grupului.'); to = [body.to]; }
  else { const s = squadFor(user); to = s.members.filter(m => m !== user.id); }
  for (const m of to) push(m, 'ping', { from: publicUser(user), kind: body.kind, text, at: Date.now() });
  return { ok: true };
});

// ---- profil de festival (separat de contul FestOS): poză, artiști preferați, ediții, vizibilitate, Descoperă ----
const ARTIST_IDS = new Set(ARTISTS.map(a => a.id));
const fpOf = u => u.fp || { artists: [], vis: 'friends', discover: false, adult: false, age: null, editions: 1, status: '' };
function festView(u, me, own = false) {
  const fp = fpOf(u);
  const seeAll = own || fp.vis === 'all' || (fp.vis === 'friends' && me?.friends?.includes(u.id));
  if (!seeAll) return null;
  const mine = new Set(fpOf(me || {}).artists);
  return { artists: fp.artists, common: own ? [] : fp.artists.filter(a => mine.has(a)), editions: fp.editions, age: fp.age, status: fp.status, vis: own ? fp.vis : undefined, discover: own ? fp.discover : undefined, adult: own ? fp.adult : undefined };
}
async function savePhoto(u, data) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(String(data || ''));
  if (!m) throw new HttpError(400, 'Poza trebuie să fie JPG, PNG sau WebP.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 600_000) throw new HttpError(413, 'Poza e prea mare.');
  const file = `p-${u.id}-${id(4)}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  await writeFile(path.join(MEDIA, file), buf);
  if (u.photo) unlink(path.join(MEDIA, path.basename(u.photo))).catch(() => {});
  u.photo = `/media/${file}`;
}
api('PATCH', '/api/me/fest', async ({ user, body }) => {
  const fp = user.fp = fpOf(user);
  if (Array.isArray(body.artists)) fp.artists = [...new Set(body.artists.filter(a => ARTIST_IDS.has(a)))].slice(0, 30);
  if (['all', 'friends', 'hidden'].includes(body.vis)) fp.vis = body.vis;
  if (body.editions !== undefined) fp.editions = num(body.editions, 1, 20) || 1;
  if (body.age !== undefined) fp.age = body.age === null || body.age === '' ? null : num(body.age, 18, 99);
  if (body.status !== undefined) fp.status = clean(body.status, 60);
  if (body.adult === true) fp.adult = true;
  if (body.discover !== undefined) {
    if (body.discover && !fp.adult) throw new HttpError(400, 'Descoperă e doar pentru persoane de peste 18 ani. Confirmă vârsta.');
    fp.discover = !!body.discover;
    if (fp.discover && fp.vis === 'hidden') fp.vis = 'all';
  }
  if (body.photo !== undefined) { if (body.photo) await savePhoto(user, body.photo); else if (user.photo) { unlink(path.join(MEDIA, path.basename(user.photo))).catch(() => {}); user.photo = null; } }
  persist(); toCircle(user, 'squad', null);
  return { user: { ...meView(user), token: undefined } };
});

// ---- Descoperă: oameni noi cu gusturi muzicale apropiate (opt-in, fără locație, niciodată) ----
const blockedEither = (a, b) => a.blocked?.includes(b.id) || b.blocked?.includes(a.id);
const discoverable = (u, me) => u.id !== me.id && fpOf(u).discover && fpOf(u).vis === 'all' && !blockedEither(u, me);
const discoverCard = (u, me) => {
  const fp = fpOf(u), mine = new Set(fpOf(me).artists);
  return { ...publicUser(u), bio: u.bio || '', age: fp.age, editions: fp.editions, status: fp.status, artists: fp.artists, common: fp.artists.filter(a => mine.has(a)), requested: !!u.reqIn?.includes(me.id), wantsMe: !!me.reqIn?.includes(u.id) };
};
api('GET', '/api/discover', ({ user, url }) => {
  const any = (url.searchParams.get('any') || '').split(',').filter(a => ARTIST_IDS.has(a));
  const eds = num(url.searchParams.get('eds'), 1, 20);
  const skip = new Set(user.skip || []);
  const people = Object.values(db.users)
    .filter(u => discoverable(u, user) && !user.friends?.includes(u.id) && !skip.has(u.id))
    .filter(u => !any.length || fpOf(u).artists.some(a => any.includes(a)))
    .filter(u => !eds || fpOf(u).editions >= eds)
    .map(u => discoverCard(u, user))
    .sort((a, b) => b.common.length - a.common.length || b.editions - a.editions)
    .slice(0, 40);
  return { people, me: { discover: fpOf(user).discover, adult: fpOf(user).adult } };
});
api('POST', '/api/discover/:handle/skip', ({ user, params }) => {
  const o = friendTarget(user, params);
  user.skip = [...new Set([...(user.skip || []), o.id])].slice(-300); persist();
  return { ok: true };
});
api('POST', '/api/discover/reset', ({ user }) => { user.skip = []; persist(); return { ok: true }; });
api('POST', '/api/block/:handle', ({ user, params }) => {
  const o = friendTarget(user, params);
  user.blocked = [...new Set([...(user.blocked || []), o.id])];
  user.friends = (user.friends || []).filter(x => x !== o.id); o.friends = (o.friends || []).filter(x => x !== user.id);
  user.reqIn = (user.reqIn || []).filter(x => x !== o.id); o.reqIn = (o.reqIn || []).filter(x => x !== user.id);
  persist(); push(o.id, 'friends', null);
  return { ok: true };
});
api('POST', '/api/report/:handle', ({ user, params, body }) => {
  const o = friendTarget(user, params);
  const r = { id: id(6), kind: 'user', target: o.id, handle: o.handle, by: user.id, reason: clean(body.reason, 120), at: Date.now() };
  db.reports.unshift(r); db.reports = db.reports.slice(0, 500); persist(); toStaff('report', r);
  return { ok: true };
});
// pe pagina artistului: câți merg la set (doar cei cu Descoperă pornit) și câți au gusturi apropiate de ale tale
api('GET', '/api/going/:artist', ({ user, params }) => {
  const a = clean(params.artist, 30); if (!ARTIST_IDS.has(a)) throw new HttpError(404, 'Artist necunoscut.');
  const mine = new Set(fpOf(user).artists);
  const going = Object.values(db.users).filter(u => discoverable(u, user) && fpOf(u).artists.includes(a));
  return { count: going.length, similar: going.filter(u => fpOf(u).artists.filter(x => mine.has(x)).length >= 2).length };
});

// ---- Festival Chat: chat de grup, 1:1 între prieteni, canale publice pe scene ----
const CHANNELS = [
  { id: 'general', name: 'General', desc: 'Tot festivalul' },
  { id: 'main', name: 'Main Stage', desc: 'Lângă scena principală' },
  { id: 'pulse', name: 'Pulse', desc: 'Techno & house' },
  { id: 'camping', name: 'Camping', desc: 'Corturi, dușuri, dimineți' },
];
const SLOW_MS = 8000;
const dmId = (a, b) => 'd.' + [a, b].sort().join('.');
function chatInfo(user, cid) {
  const [kind, ...rest] = cid.split('.');
  if (kind === 'g') { const s = db.squads[rest[0]]; if (!s?.members.includes(user.id)) throw new HttpError(403, 'Nu ești în acest grup.'); return { kind: 'squad', title: s.name, color: s.color, members: s.members, code: s.code }; }
  if (kind === 'd') {
    if (rest.length !== 2 || !rest.includes(user.id)) throw new HttpError(403, 'Conversație indisponibilă.');
    const o = db.users[rest.find(x => x !== user.id)]; if (!o) throw new HttpError(404, 'Persoana nu mai există.');
    const ok = user.friends?.includes(o.id) && !blockedEither(user, o);
    return { kind: 'dm', title: o.name, other: o, members: [user.id, o.id], locked: !ok };
  }
  if (kind === 'c') { const c = CHANNELS.find(x => x.id === rest[0]); if (!c) throw new HttpError(404, 'Canal necunoscut.'); return { kind: 'channel', title: c.name, desc: c.desc, members: null, slow: SLOW_MS / 1000 }; }
  throw new HttpError(404, 'Conversație necunoscută.');
}
const chatOf = cid => (db.chats[cid] ||= { msgs: [] });
function sanitizeCard(c) {
  if (!c || typeof c !== 'object') return null;
  if (c.type === 'meet') return { type: 'meet', name: clean(c.name, 40), poi: clean(c.poi, 12) || null, x: num(c.x, 0, 1000), y: num(c.y, 0, 1400), time: /^\d{2}:\d{2}$/.test(c.time || '') ? c.time : null };
  if (c.type === 'here') return { type: 'here', x: num(c.x, 0, 1000), y: num(c.y, 0, 1400), until: num(c.until, Date.now(), Date.now() + 3 * 3600000) || Date.now() + 15 * 60000 };
  if (c.type === 'coming') return { type: 'coming', eta: num(c.eta, 1, 120) || 5, to: clean(c.to, 40) || null, x: num(c.x, 0, 1000), y: num(c.y, 0, 1400) };
  if (c.type === 'set') { const a = clean(c.artist, 30); if (!ARTIST_IDS.has(a)) return null; return { type: 'set', artist: a, stage: clean(c.stage, 20), start: num(c.start, 0, 48 * 60) }; }
  return null;
}
const msgView = (m, me) => ({ id: m.id, text: m.text, card: m.card || null, at: m.at, from: publicUser(db.users[m.from]) || { id: m.from, name: 'Cineva', color: '#888' }, mine: m.from === me.id });
function visibleMsgs(chat, me) { return chat.msgs.filter(m => !m.hidden && !me.blocked?.includes(m.from)); }
function chatSummary(user, cid, info) {
  const msgs = visibleMsgs(chatOf(cid), user), last = msgs[msgs.length - 1];
  const read = user.read?.[cid] || 0;
  return {
    id: cid, kind: info.kind, title: info.title, color: info.color || info.other?.color || null, photo: info.other?.photo || null,
    handle: info.other?.handle || null, desc: info.desc || null, members: info.members?.length || null, locked: !!info.locked,
    last: last ? { text: last.card ? cardPreview(last.card) : last.text, at: last.at, from: db.users[last.from]?.name?.split(' ')[0] || '', mine: last.from === user.id } : null,
    unread: msgs.filter(m => m.at > read && m.from !== user.id).length,
  };
}
const cardPreview = c => ({ meet: `📍 Ne vedem la ${c.name}${c.time ? ` · ${c.time}` : ''}`, here: '📍 Sunt aici', coming: `🏃 Vin acum · ~${c.eta} min`, set: `🎵 Hai la ${ARTISTS.find(a => a.id === c.artist)?.name || c.artist}` }[c.type] || 'Card');
api('GET', '/api/chats', ({ user }) => {
  const list = [];
  for (const s of squadsOf(user)) list.push(chatSummary(user, 'g.' + s.code, chatInfo(user, 'g.' + s.code)));
  for (const f of user.friends || []) { const cid = dmId(user.id, f); if (db.chats[cid]?.msgs.length || db.users[f]) { const info = chatInfo(user, cid); list.push(chatSummary(user, cid, info)); } }
  for (const c of CHANNELS) list.push(chatSummary(user, 'c.' + c.id, chatInfo(user, 'c.' + c.id)));
  const unread = list.filter(c => c.kind !== 'channel').reduce((n, c) => n + c.unread, 0);
  return { chats: list, unread };
});
api('GET', '/api/chats/:cid', ({ user, params }) => {
  const cid = clean(params.cid, 80), info = chatInfo(user, cid);
  const msgs = visibleMsgs(chatOf(cid), user).slice(-120).map(m => msgView(m, user));
  user.read = { ...(user.read || {}), [cid]: Date.now() }; persist();
  return { chat: { ...chatSummary(user, cid, info), slow: info.slow || 0, other: info.other ? publicUser(info.other) : null }, msgs };
});
api('POST', '/api/chats/:cid/read', ({ user, params }) => { const cid = clean(params.cid, 80); chatInfo(user, cid); user.read = { ...(user.read || {}), [cid]: Date.now() }; persist(); return { ok: true }; });
api('POST', '/api/chats/:cid', ({ user, params, body }) => {
  const cid = clean(params.cid, 80), info = chatInfo(user, cid);
  if (info.locked) throw new HttpError(403, 'Mesajele 1:1 merg doar între prieteni.');
  const text = String(body.text ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, info.kind === 'channel' ? 280 : 1000);
  const card = sanitizeCard(body.card);
  if (!text && !card) throw new HttpError(400, 'Mesaj gol.');
  if (info.kind === 'channel') {
    const lp = user.lastPost?.[cid] || 0, wait = SLOW_MS - (Date.now() - lp);
    if (wait > 0) throw new HttpError(429, `Slow mode: mai așteaptă ${Math.ceil(wait / 1000)} s.`);
    user.lastPost = { ...(user.lastPost || {}), [cid]: Date.now() };
  }
  const chat = chatOf(cid);
  const m = { id: id(6), from: user.id, text, card, at: Date.now() };
  chat.msgs.push(m); chat.msgs = chat.msgs.slice(info.kind === 'channel' ? -150 : -400);
  user.read = { ...(user.read || {}), [cid]: m.at };
  persist();
  const out = { chat: cid, msg: msgView(m, { id: null }) };
  if (info.members) for (const uid of info.members) { if (uid !== user.id && !db.users[uid]?.blocked?.includes(user.id)) push(uid, 'msg', out); }
  else toAll('msg', out);
  if (info.kind === 'dm' && info.other.seed) seedReply(info.other, user, cid, m);
  return { msg: msgView(m, user) };
});
api('POST', '/api/chats/:cid/:mid/report', ({ user, params, body }) => {
  const cid = clean(params.cid, 80); chatInfo(user, cid);
  const m = chatOf(cid).msgs.find(x => x.id === params.mid); if (!m) throw new HttpError(404, 'Mesajul nu mai există.');
  m.reports = [...new Set([...(m.reports || []), user.id])];
  if (m.reports.length >= 3) m.hidden = true;
  const r = { id: id(6), kind: 'msg', chat: cid, msg: m.id, text: m.text, target: m.from, by: user.id, reason: clean(body.reason, 120), at: Date.now() };
  db.reports.unshift(r); db.reports = db.reports.slice(0, 500); persist(); toStaff('report', r);
  return { ok: true, hidden: !!m.hidden };
});
// participanții demo răspund scurt în conversațiile 1:1, ca fluxul să poată fi încercat
const SEED_REPLIES = { meet: 'Perfect, ajung acolo 👌', here: 'Te văd pe hartă, vin!', coming: 'Te aștept aici', set: 'Da!! Ne vedem acolo 🔥', text: ['Hei! Unde ești acum?', 'Sună bine 😄', 'Sunt la Food Court, vii?', 'Ne vedem la următorul set'] };
function seedReply(seed, to, cid, m) {
  setTimeout(() => {
    if (!db.users[seed.id] || !db.users[to.id]) return;
    const r = m.card ? SEED_REPLIES[m.card.type] : SEED_REPLIES.text[randomInt(SEED_REPLIES.text.length)];
    const msg = { id: id(6), from: seed.id, text: r, card: null, at: Date.now() };
    const chat = chatOf(cid); chat.msgs.push(msg); chat.msgs = chat.msgs.slice(-400); persist();
    push(to.id, 'msg', { chat: cid, msg: msgView(msg, { id: null }) });
  }, 2200 + randomInt(1500)).unref?.();
}

// ---- cartonașe: trimite unui membru al grupului ----
api('POST', '/api/cards/send', ({ user, body }) => {
  if (!circleOf(user).has(body.to)) throw new HttpError(409, 'Poți trimite doar cuiva din grupurile tale.');
  const card = { artist: clean(body.artist, 30), rarity: ['common', 'rare', 'legend'].includes(body.rarity) ? body.rarity : 'common' };
  push(body.to, 'card', { from: publicUser(user), card, at: Date.now() });
  return { ok: true };
});

// ---- schimb de cartonașe: amândoi aleg ce dau, amândoi confirmă, apoi 3 secunde în care oricine poate anula ----
// Colecțiile stau pe telefoane; serverul ține doar camera de schimb și anunță ambele părți.
const trades = new Map(); // id -> { id, a, b, cards: {uid: card}, ok: {uid: bool}, status, doneAt, by, at, timer }
const TRADE_MS = 3000;
const cardOf = c => (c && ARTIST_IDS.has(c.artist) ? { artist: c.artist, rarity: ['common', 'rare', 'legend'].includes(c.rarity) ? c.rarity : 'common' } : null);
const tradeView = t => ({ id: t.id, a: publicUser(db.users[t.a]), b: publicUser(db.users[t.b]), cards: t.cards, ok: t.ok, status: t.status, left: t.status === 'countdown' ? Math.max(0, t.doneAt - Date.now()) : 0, by: t.by || null, at: t.at });
const tradeEmit = t => { const v = tradeView(t); push(t.a, 'trade', v); push(t.b, 'trade', v); return v; };
function tradeFor(user, tid) {
  const t = trades.get(tid); if (!t || (t.a !== user.id && t.b !== user.id)) throw new HttpError(404, 'Schimbul nu mai există.');
  return t;
}
function tradeArm(t) {
  // amândoi au ales un cartonaș și amândoi au confirmat: pornește numărătoarea de 3 secunde
  if (t.status !== 'open' || !t.cards[t.a] || !t.cards[t.b] || !t.ok[t.a] || !t.ok[t.b]) return;
  t.status = 'countdown'; t.doneAt = Date.now() + TRADE_MS;
  t.timer = setTimeout(() => { if (t.status !== 'countdown') return; t.status = 'done'; tradeEmit(t); setTimeout(() => trades.delete(t.id), 60_000).unref?.(); }, TRADE_MS);
  t.timer.unref?.();
}
// prietenii demo răspund singuri: pun un cartonaș și confirmă după tine
function seedTrade(t) {
  const seed = db.users[t.b]; if (!seed?.seed) return;
  setTimeout(() => {
    if (t.status !== 'open' || t.cards[t.b]) return;
    const pool = ARTISTS.filter(a => a.id !== t.cards[t.a]?.artist);
    const a = pool[randomInt(pool.length)];
    t.cards[t.b] = { artist: a.id, rarity: randomInt(4) === 0 ? 'rare' : 'common' }; tradeEmit(t);
  }, 1400).unref?.();
}
function seedConfirm(t) {
  const seed = db.users[t.b]; if (!seed?.seed || t.ok[t.b]) return;
  setTimeout(() => { if (t.status !== 'open' || !t.cards[t.b]) return; t.ok[t.b] = true; tradeArm(t); tradeEmit(t); }, 900).unref?.();
}
api('POST', '/api/trades', ({ user, body }) => {
  const to = db.users[body.to];
  if (!to || (!circleOf(user).has(to.id) && !(user.friends || []).includes(to.id))) throw new HttpError(409, 'Poți face schimb doar cu prietenii și cu cei din grupurile tale.');
  const card = cardOf(body.card); if (!card) throw new HttpError(400, 'Alege cartonașul pe care îl dai.');
  for (const t of trades.values()) if ((t.status === 'open' || t.status === 'countdown') && [t.a, t.b].includes(user.id) && [t.a, t.b].includes(to.id)) { t.status = 'cancelled'; t.by = user.id; clearTimeout(t.timer); tradeEmit(t); }
  const t = { id: id(6), a: user.id, b: to.id, cards: { [user.id]: card, [to.id]: null }, ok: { [user.id]: false, [to.id]: false }, status: 'open', at: Date.now() };
  trades.set(t.id, t); seedTrade(t);
  return tradeEmit(t);
});
api('GET', '/api/trades/:tid', ({ user, params }) => tradeView(tradeFor(user, params.tid)));
api('POST', '/api/trades/:tid/card', ({ user, params, body }) => {
  const t = tradeFor(user, params.tid); if (t.status !== 'open') throw new HttpError(409, 'Schimbul nu se mai poate modifica.');
  const card = cardOf(body.card); if (!card) throw new HttpError(400, 'Alege un cartonaș.');
  t.cards[user.id] = card; t.ok[t.a] = false; t.ok[t.b] = false; // oferta s-a schimbat: amândoi confirmă din nou
  return tradeEmit(t);
});
api('POST', '/api/trades/:tid/confirm', ({ user, params }) => {
  const t = tradeFor(user, params.tid); if (t.status !== 'open') throw new HttpError(409, 'Schimbul nu mai e deschis.');
  if (!t.cards[t.a] || !t.cards[t.b]) throw new HttpError(409, 'Așteaptă ca amândoi să aleagă un cartonaș.');
  t.ok[user.id] = true; tradeArm(t); if (user.id === t.a) seedConfirm(t);
  return tradeEmit(t);
});
api('POST', '/api/trades/:tid/cancel', ({ user, params }) => {
  const t = tradeFor(user, params.tid);
  if (t.status === 'open' || t.status === 'countdown') { t.status = 'cancelled'; t.by = user.id; clearTimeout(t.timer); }
  return tradeEmit(t);
});

// ---- Portofel (brățara cashless VYRA): soldul e pe server, telefonul doar îl afișează ----
// Încărcările sunt simulate (mod demo, fără procesator de plăți); plățile și transferurile între prieteni
// scad/adaugă atomic în același pas de event loop, cu ledger, idempotență și limită de transferuri.
const WALLET_FEST = 'vyra';
const money = n => Math.round(n * 100) / 100;
const walletOf = u => ((u.wallet ||= {})[WALLET_FEST] ||= { balance: 0, tx: [], seeded: false });
const walletView = u => { const w = walletOf(u); return { balance: w.balance, tx: w.tx.slice(0, 60), seeded: w.seeded, demo: true }; };
function ledger(u, entry) { const w = walletOf(u); w.tx.unshift({ id: id(6), t: Date.now(), ...entry }); w.tx = w.tx.slice(0, 200); }
// același idempotencyKey => același rezultat, fără a debita de două ori (ex. retry de rețea sau dublu-click)
function idem(u, key, run) {
  const k = clean(key, 64); if (!k) throw new HttpError(400, 'Lipsește idempotencyKey.');
  u.idem ||= {};
  if (u.idem[k]) return u.idem[k];
  const res = run();
  u.idem[k] = res;
  const keys = Object.keys(u.idem); if (keys.length > 300) for (const old of keys.slice(0, keys.length - 300)) delete u.idem[old];
  return res;
}
const amountOf = (v, lo, hi) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || Math.round(n * 100) !== n * 100) throw new HttpError(400, 'Sumă invalidă.');
  if (n < lo || n > hi) throw new HttpError(400, `Suma trebuie să fie între ${lo} și ${hi} lei.`);
  return n;
};
api('GET', '/api/wallet', ({ user }) => walletView(user));
// prima sincronizare: soldul din telefon (din demo) devine soldul de pe server, o singură dată
api('POST', '/api/wallet/sync', ({ user, body }) => {
  const w = walletOf(user);
  if (!w.seeded) {
    w.balance = money(num(body.balance, 0, 5000) || 0);
    w.tx = (Array.isArray(body.tx) ? body.tx : []).slice(0, 40).map(x => ({ id: id(6), t: num(x.t, 0, Date.now()) || Date.now(), amount: money(num(x.amount, -5000, 5000) || 0), what: clean(x.what, 60), kind: x.amount > 0 ? 'topup' : 'pay' }));
    w.seeded = true; persist();
  }
  return walletView(user);
});
api('POST', '/api/wallet/topup', ({ user, body }) => idem(user, body.idempotencyKey, () => {
  const amount = amountOf(body.amount, 10, 2000), w = walletOf(user);
  w.balance = money(w.balance + amount); w.seeded = true;
  ledger(user, { amount, kind: 'topup', what: body.method === 'apple' ? 'Încărcare Apple Pay' : 'Încărcare card' });
  persist(); return walletView(user);
}));
api('POST', '/api/wallet/charge', ({ user, body }) => idem(user, body.idempotencyKey, () => {
  const amount = amountOf(body.amount, 1, 2000), w = walletOf(user);
  if (w.balance < amount) throw new HttpError(409, 'Sold insuficient.');
  w.balance = money(w.balance - amount);
  ledger(user, { amount: -amount, kind: 'pay', what: clean(body.what, 60) || 'Plată la festival' });
  persist(); return walletView(user);
}));
// transfer între prieteni: doar către un prieten acceptat sau un coleg de grup
api('POST', '/api/wallet/transfer', ({ user, body }) => idem(user, body.idempotencyKey, () => {
  const to = db.users[clean(body.toUserId, 40)];
  if (!to || to.id === user.id) throw new HttpError(400, 'Destinatar invalid.');
  if (!user.friends?.includes(to.id) && !circleOf(user).has(to.id)) throw new HttpError(403, 'Poți trimite bani doar prietenilor și colegilor de grup.');
  if (user.blocked?.includes(to.id) || to.blocked?.includes(user.id)) throw new HttpError(403, 'Nu poți trimite bani acestei persoane.');
  const amount = amountOf(body.amount, 1, 1000), note = clean(body.note, 40);
  const now = Date.now(); user.xfer = (user.xfer || []).filter(t => now - t < 60000);
  if (user.xfer.length >= 10) throw new HttpError(429, 'Prea multe transferuri. Mai încearcă într-un minut.');
  const w = walletOf(user), tw = walletOf(to);
  if (w.balance < amount) throw new HttpError(409, 'Sold insuficient.');
  // un singur pas sincron: scade, adaugă, scrie ambele intrări în ledger
  w.balance = money(w.balance - amount); tw.balance = money(tw.balance + amount); tw.seeded = true;
  ledger(user, { amount: -amount, kind: 'sent', what: `Trimis către ${to.name.split(' ')[0]}`, peer: publicUser(to), note });
  ledger(to, { amount, kind: 'received', what: `Primit de la ${user.name.split(' ')[0]}`, peer: publicUser(user), note });
  user.xfer.push(now); persist();
  push(to.id, 'wallet', { ...walletView(to), received: { amount, note, from: publicUser(user) } });
  return { ...walletView(user), sent: { amount, note, to: publicUser(to) } };
}));

// ---- Fit Check ----
// 3 categorii (solo = 1 persoană, duo = 2, grup = 3+). Poza e eligibilă dacă e făcută cu camera din aplicație
// sau aleasă din galerie (cu acordul utilizatorului), iar locația GPS din momentul postării e în perimetrul festivalului.
// Camera: poza e postată în maximum 10 minute. Galerie: dacă telefonul trimite data pozei, trebuie să fie din ultimele 24 de ore.
api('GET', '/api/fits/rules', () => ({ categories: FIT_CATS, geofence: GEOFENCE, maxAccuracy: 150, maxAgeMin: 10, gallery: true, galleryMaxAgeH: 24 }));
api('GET', '/api/fits', ({ user, url }) => {
  const cat = url.searchParams.get('category');
  const all = Object.values(db.fits).map(f => ({ ...f, category: f.category || 'solo' }));
  const counts = Object.fromEntries(FIT_CATS.map(c => [c, all.filter(f => f.category === c).length]));
  return {
    counts,
    fits: all.filter(f => !cat || f.category === cat).sort((a, b) => b.voters.length - a.voters.length || b.at - a.at).slice(0, 60).map(f => ({
      ...fitView(f, user),
    })),
  };
});
// un singur fit (linkul de vot /f/<id> trimis pe story sau pe chat); se vede și fără cont
const fitView = (f, user) => ({
  id: f.id, user: db.users[f.user]?.name || 'raver', handle: db.users[f.user]?.handle || null, mine: f.user === user.id, img: `/media/${f.file}`,
  caption: f.caption, category: f.category || 'solo', gender: f.gender || null, day: f.day || null, gallery: f.source === 'gallery', votes: f.voters.length, voted: f.voters.includes(user.id), at: f.at,
});
api('GET', '/api/fits/:fid', ({ user, params }) => {
  const f = db.fits[params.fid]; if (!f) throw new HttpError(404, 'Fit-ul nu mai există. Poate a fost șters de autor.');
  const all = Object.values(db.fits).filter(x => (x.category || 'solo') === (f.category || 'solo')).sort((a, b) => b.voters.length - a.voters.length || b.at - a.at);
  return { fit: fitView(f, user), rank: all.findIndex(x => x.id === f.id) + 1, of: all.length };
});
function checkFitOrigin(body) {
  if (body.source === 'gallery') {
    // data pozei vine din fișier (EXIF); unele telefoane n-o trimit, atunci contează doar locația de acum
    if (body.takenAt != null) {
      const taken = Number(body.takenAt);
      if (!Number.isFinite(taken) || Date.now() - taken > 24 * 3600_000 || taken - Date.now() > 60_000) throw new HttpError(422, 'Poza din galerie trebuie să fie făcută în ultimele 24 de ore.');
    }
    // locația salvată în poză (EXIF GPS), când telefonul o păstrează: trebuie să fie în perimetrul festivalului
    if (body.exifLat != null && GEOFENCE) {
      const el = Number(body.exifLat), eo = Number(body.exifLon);
      if (!Number.isFinite(el) || !Number.isFinite(eo) || Math.abs(el) > 90 || Math.abs(eo) > 180) throw new HttpError(422, 'Locația din poză nu e validă.');
      if (metersBetween(el, eo, GEOFENCE.lat, GEOFENCE.lon) > GEOFENCE.r + 150) throw new HttpError(403, 'Locația din poză e în afara festivalului. Alege o poză făcută aici.');
    }
  } else if (body.source === 'camera') {
    const taken = Number(body.takenAt);
    if (!Number.isFinite(taken) || Date.now() - taken > 10 * 60_000 || taken - Date.now() > 60_000) throw new HttpError(422, 'Poza e prea veche. Fă una nouă din aplicație.');
  } else throw new HttpError(422, 'Fă poza cu camera din aplicație sau alege una din galerie.');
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
  const buf = stripMeta(Buffer.from(m[2], 'base64'), m[1]);
  if (buf.length > 900_000) throw new HttpError(413, 'Poza e prea mare (maxim ~900 KB).');
  // maximum 3 fit-uri pe categorie de persoană: cel mai vechi e înlocuit
  const mine = Object.values(db.fits).filter(f => f.user === user.id && (f.category || 'solo') === category).sort((a, b) => a.at - b.at);
  while (mine.length >= 3) { const old = mine.shift(); delete db.fits[old.id]; unlink(path.join(MEDIA, old.file)).catch(() => {}); }
  const fid = id(8); const file = `${fid}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  await writeFile(path.join(MEDIA, file), buf);
  db.fits[fid] = { id: fid, user: user.id, file, category, caption: clean(body.caption, 80), source: body.source, voters: [], at: Date.now() };
  persist(); toAll('fits', null);
  return { id: fid, category };
});
api('POST', '/api/fits/:fid/vote', ({ user, params }) => {
  const f = db.fits[params.fid]; if (!f) throw new HttpError(404, 'Fit-ul nu mai există.');
  if (f.user === user.id) throw new HttpError(409, 'Nu îți poți vota propriul fit.');
  if (f.contest && f.day !== fotdDay().key) throw new HttpError(409, 'Runda acestei poze s-a încheiat.');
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

// metadatele pozei (EXIF, GPS, XMP, comentarii) se elimină pe server, după ce locația a fost verificată
function stripMeta(buf, type) {
  try {
    if (type === 'jpeg' && buf[0] === 0xFF && buf[1] === 0xD8) {
      const parts = [buf.subarray(0, 2)]; let p = 2;
      while (p + 4 <= buf.length && buf[p] === 0xFF) {
        const mk = buf[p + 1];
        if (mk === 0xDA) { parts.push(buf.subarray(p)); return Buffer.concat(parts); } // de aici încep datele imaginii
        const len = buf.readUInt16BE(p + 2);
        if (!((mk >= 0xE1 && mk <= 0xEF) || mk === 0xFE)) parts.push(buf.subarray(p, p + 2 + len));
        p += 2 + len;
      }
      return buf;
    }
    if (type === 'png' && buf.readUInt32BE(0) === 0x89504E47) {
      const parts = [buf.subarray(0, 8)]; let p = 8;
      while (p + 12 <= buf.length) {
        const len = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8);
        if (!['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(t)) parts.push(buf.subarray(p, p + 12 + len));
        p += 12 + len;
      }
      return Buffer.concat(parts);
    }
  } catch { }
  return buf;
}

// ---- Fit of the Day: SOLO, pe Băieți și Fete, câte o rundă pe zi de festival ----
// Ziua se schimbă la 04:00 ora festivalului (după seturile de noapte). La schimbare, serverul îngheață clasamentul,
// salvează câștigătorii (cele mai multe like-uri; la egalitate, poza postată mai devreme), le dă insigna
// „Fit of the Day” și pornește o rundă nouă. Câștigătorii rămân afișați toată ziua următoare.
const FOTD_TZ = process.env.FESTOS_TZ || 'Europe/Bucharest';
const FOTD_HOUR = Math.min(23, Math.max(0, Number(process.env.FESTOS_FOTD_HOUR ?? 4)));
const GENDERS = ['boys', 'girls'];
const DAY_MS = 86_400_000;
// poze demo, ca anunțul să aibă câștigători și când nu a postat încă nimeni
const FOTD_DEMO = {
  boys: [{ user: 'Vlad', handle: 'vlad.cargo', img: '/assets/fits/solo-2.webp' }, { user: 'Tudor', handle: 'tudor.92', img: '/assets/fits/solo-4.webp' }, { user: 'Rareș', handle: 'rares.linen', img: '/assets/fits/solo-5.webp' }],
  girls: [{ user: 'Ana', handle: 'ana.mrc', img: '/assets/fits/solo-1.webp' }, { user: 'Denisa', handle: 'denisa.blue', img: '/assets/fits/solo-3.webp' }, { user: 'Ilinca', handle: 'ilinca.plaid', img: '/assets/fits/solo-6.webp' }],
};
// în fiecare rundă: 3 fit-uri demo pe categorie, cu like-uri realiste care se schimbă de la o zi la alta;
// concurează cu cele reale (like-urile date lor se țin pe server). FESTOS_FOTD_DEMO=off le oprește (teste).
const FOTD_FEED = { boys: [['fit-solo2', 'Vlad', 'vlad.cargo', 2], ['fit-solo4', 'Tudor', 'tudor.92', 4], ['fit-solo5', 'Rareș', 'rares.linen', 5]], girls: [['fit-solo1', 'Ana', 'ana.mrc', 1], ['fit-solo3', 'Denisa', 'denisa.blue', 3], ['fit-solo6', 'Ilinca', 'ilinca.plaid', 6]] };
const FOTD_DEMO_ON = process.env.FESTOS_FOTD_DEMO !== 'off';
function fotdDemoEntries(k) {
  if (!FOTD_DEMO_ON) return [];
  const n = dayNum(k), start = Date.parse(k + 'T00:00:00Z') + FOTD_HOUR * 3600_000 - tzOffset(Date.parse(k + 'T12:00:00Z')) - fotdShift();
  const likes = (db.fotd.demoLikes ||= {});
  return GENDERS.flatMap(g => FOTD_FEED[g].map(([fid, name, handle, pic], i) => {
    const id = `demo-${fid}-${k}`, voters = likes[id] || [];
    return { id, demo: true, user: null, name, handle, img: `/assets/fits/solo-${pic}.webp`, gender: g, day: k, contest: true, base: 40 + ((n * 97 + i * 61 + (g === 'boys' ? 13 : 29)) % 220), voters,
      at: Math.min(Date.now() - (i + 1) * 9 * 60_000, start + (30 + ((i * 173 + n * 41) % 600)) * 60_000) };
  }));
}
const votesOf = f => f.voters.length + (f.base || 0);
// toate înscrierile dintr-o zi: reale + demo
const fotdEntries = k => [...Object.values(db.fits).filter(f => f.day === k && f.contest), ...fotdDemoEntries(k)];
const fotdRank = (a, b) => votesOf(b) - votesOf(a) || a.at - b.at;
const fotdView = (f, user) => f.demo
  ? { id: f.id, demo: true, user: f.name, handle: f.handle, mine: false, img: f.img, category: 'solo', gender: f.gender, day: f.day, votes: votesOf(f), voted: f.voters.includes(user.id), at: f.at }
  : { ...fitView(f, user), votes: votesOf(f) };
const tzParts = t => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: FOTD_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(t).filter(x => x.type !== 'literal').map(x => [x.type, +x.value]));
const tzOffset = t => { const q = tzParts(t); return Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute, q.second) - Math.floor(t / 1000) * 1000; };
const fotdKey = t => { const q = tzParts(t - FOTD_HOUR * 3600_000); return `${q.year}-${String(q.month).padStart(2, '0')}-${String(q.day).padStart(2, '0')}`; };
const keyShift = (k, d) => new Date(Date.parse(k + 'T12:00:00Z') + d * DAY_MS).toISOString().slice(0, 10);
const fotdShift = () => (db.fotd?.shift || 0) * DAY_MS; // ziua demo (mod prezentare): zile sărite înainte
const fotdNow = () => Date.now() + fotdShift();
const dayNum = k => Math.round((Date.parse(k) - Date.parse(db.fotd.start)) / DAY_MS) + 1;
// când se termină ziua curentă (ora reală)
function fotdEnds() {
  const k = db.fotd.cur, [y, mo, d] = k.split('-').map(Number);
  const local = Date.UTC(y, mo - 1, d + 1, FOTD_HOUR);
  return local - tzOffset(local) - fotdShift();
}
const fotdWinnerView = (w, k, cat) => w && { ...w, day: dayNum(k), key: k, category: cat, ...(w.uid ? { ...publicUser(db.users[w.uid]) || {}, user: db.users[w.uid]?.name || w.user } : {}), id: w.fid || null, uid: undefined, fid: undefined };
function fotdClose(k) {
  const day = { n: dayNum(k), at: Date.now() };
  for (const g of GENDERS) {
    const top = fotdEntries(k).filter(f => f.gender === g).sort(fotdRank)[0];
    if (top?.demo) day[g] = { user: top.name, handle: top.handle, img: top.img, votes: votesOf(top), demo: true };
    else if (top) {
      top.winner = true;
      const u = db.users[top.user];
      if (u) { u.badges = [...(u.badges || []).filter(b => !(b.kind === 'fotd' && b.key === k && b.category === g)), { kind: 'fotd', key: k, day: day.n, category: g, at: Date.now() }]; }
      day[g] = { fid: top.id, uid: top.user, user: u?.name || 'raver', handle: u?.handle || null, img: `/media/${top.file}`, votes: top.voters.length };
    } else {
      const d = FOTD_DEMO[g][(day.n - 1 + FOTD_DEMO[g].length) % FOTD_DEMO[g].length];
      day[g] = { ...d, votes: 280 + ((day.n * 53 + (g === 'boys' ? 17 : 41)) % 140), demo: true };
    }
  }
  db.fotd.days[k] = day;
  // pozele care n-au câștigat ies din concurs (rămân doar la autor, în amintirile din telefon)
  for (const f of Object.values(db.fits)) if (f.day === k && !f.winner) { delete db.fits[f.id]; unlink(path.join(MEDIA, f.file)).catch(() => {}); }
  for (const id of Object.keys(db.fotd.demoLikes || {})) if (id.endsWith(k)) delete db.fotd.demoLikes[id];
}
function fotdTick() {
  db.fotd ||= { shift: 0, days: {} };
  const k = fotdKey(fotdNow());
  if (!db.fotd.cur) { db.fotd.cur = k; db.fotd.start = keyShift(k, -1); fotdClose(db.fotd.start); persist(); return false; } // ziua 1 = demo
  if (db.fotd.cur === k) return false;
  fotdClose(db.fotd.cur); db.fotd.cur = k; persist(); toAll('fits', null); toAll('fotd', { day: dayNum(k) });
  return true;
}
setInterval(() => { try { fotdTick(); } catch (e) { console.error('fotd', e); } }, 30_000).unref();
const fotdDay = () => { fotdTick(); return { key: db.fotd.cur, n: dayNum(db.fotd.cur), endsAt: fotdEnds(), resetHour: FOTD_HOUR }; };
function fotdWinners() {
  const day = fotdDay();
  const keys = Object.keys(db.fotd.days).filter(k => k < day.key).sort();
  const pack = k => ({ day: dayNum(k), key: k, boys: fotdWinnerView(db.fotd.days[k].boys, k, 'boys'), girls: fotdWinnerView(db.fotd.days[k].girls, k, 'girls') });
  const last = keys.at(-1);
  return { today: day, current: last ? { ...pack(last), until: day.endsAt } : null, archive: keys.map(pack) };
}
api('GET', '/api/fitcheck', ({ user, url }) => {
  const day = fotdDay();
  const g = GENDERS.includes(url.searchParams.get('category')) ? url.searchParams.get('category') : null;
  const sort = url.searchParams.get('sort') === 'new' ? 'new' : 'top';
  const all = fotdEntries(day.key);
  const ranked = [...all].sort(fotdRank);
  const list = all.filter(f => !g || f.gender === g).sort(sort === 'new' ? (a, b) => b.at - a.at : fotdRank);
  return {
    day, sort,
    counts: Object.fromEntries(GENDERS.map(x => [x, all.filter(f => f.gender === x).length])),
    mine: user.id ? all.find(f => f.user === user.id)?.id || null : null,
    fits: list.slice(0, 80).map(f => ({ ...fotdView(f, user), likedByMe: f.voters.includes(user.id), rank: ranked.filter(r => r.gender === f.gender).indexOf(f) + 1, author: f.demo ? null : publicUser(db.users[f.user]) })),
  };
});
api('GET', '/api/fitcheck/winners', () => fotdWinners());
api('POST', '/api/fitcheck', async ({ user, body }) => {
  const day = fotdDay();
  const gender = GENDERS.includes(body.category) ? body.category : null;
  if (!gender) throw new HttpError(400, 'Alege categoria: Băieți sau Fete.');
  if (body.enterContest !== true) throw new HttpError(400, 'Pornește „Particip la Fit of the Day” ca să intri în concurs.');
  checkFitOrigin(body);
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(body.image || '');
  if (!m) throw new HttpError(400, 'Trimite o imagine JPEG, PNG sau WebP.');
  const buf = stripMeta(Buffer.from(m[2], 'base64'), m[1]);
  if (buf.length > 900_000) throw new HttpError(413, 'Poza e prea mare (maxim ~900 KB).');
  // o singură înscriere pe zi: poza nouă o înlocuiește pe cea de azi, iar like-urile pornesc de la 0
  const old = Object.values(db.fits).filter(f => f.user === user.id && f.day === day.key && f.contest);
  for (const f of old) { delete db.fits[f.id]; unlink(path.join(MEDIA, f.file)).catch(() => {}); }
  const fid = id(8); const file = `${fid}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  await writeFile(path.join(MEDIA, file), buf);
  db.fits[fid] = { id: fid, user: user.id, file, category: 'solo', gender, day: day.key, contest: true, caption: clean(body.caption, 80), source: body.source, voters: [], at: Date.now() };
  persist(); toAll('fits', null);
  return { id: fid, category: gender, day: day.n, replaced: old.length > 0 };
});
// like: un singur like de persoană pe poză (toggle), nu pe poza ta; limită anti-spam pe minut și pe poză
const likeLog = new Map();
api('POST', '/api/fitcheck/:fid/like', ({ user, params }) => {
  const day = fotdDay();
  const f = db.fits[params.fid] || fotdDemoEntries(day.key).find(x => x.id === params.fid);
  if (!f || !f.contest) throw new HttpError(404, 'Poza nu mai e în concurs.');
  if (f.day !== day.key) throw new HttpError(409, 'Runda acestei poze s-a încheiat.');
  if (f.user === user.id) throw new HttpError(409, 'Nu îți poți da like la propria poză.');
  const t = Date.now(), log = (likeLog.get(user.id) || []).filter(x => t - x.at < 10 * 60_000);
  if (log.filter(x => t - x.at < 60_000).length >= 40) throw new HttpError(429, 'Prea multe like-uri într-un minut. Ia o pauză scurtă.');
  if (log.filter(x => x.fid === f.id).length >= 6) throw new HttpError(429, 'Ai schimbat like-ul la poza asta de prea multe ori.');
  log.push({ at: t, fid: f.id }); likeLog.set(user.id, log);
  f.voters = f.voters.includes(user.id) ? f.voters.filter(v => v !== user.id) : [...f.voters, user.id];
  if (f.demo) db.fotd.demoLikes[f.id] = f.voters;
  persist(); toAll('fits', null);
  return { votes: votesOf(f), voted: f.voters.includes(user.id), likedByMe: f.voters.includes(user.id) };
});
// mod prezentare: sare la ziua următoare (anunțul și runda se actualizează imediat la toți)
api('POST', '/api/fitcheck/next-day', ({ user }) => {
  if (!user.demo) throw new HttpError(403, 'Pornește modul prezentare ca să schimbi ziua demo.');
  fotdTick(); db.fotd.shift = (db.fotd.shift || 0) + 1; // +24h pe ceasul concursului = ziua următoare
  fotdTick(); persist();
  return fotdWinners();
});
// moderare: pozele raportate se văd în dispecerat
api('GET', '/api/staff/fits', ({ req, url }) => {
  staffOk(req, url);
  return { fits: Object.values(db.fits).filter(f => f.reports).sort((a, b) => b.reports - a.reports).map(f => ({ ...fitView(f, {}), reports: f.reports })) };
});
api('DELETE', '/api/staff/fits/:fid', ({ req, url, params }) => {
  staffOk(req, url);
  const f = db.fits[params.fid]; if (!f) throw new HttpError(404, 'Poza nu mai există.');
  delete db.fits[f.id]; unlink(path.join(MEDIA, f.file)).catch(() => {}); persist(); toAll('fits', null);
  return { ok: true };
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
api('GET', '/api/staff/sos', ({ req, url }) => { staffOk(req, url); return { sos: db.sos.slice(0, 50), incidents: (db.incidents || []).slice(0, 50), queues: queueSummary(), online: streams.size, users: Object.keys(db.users).length }; });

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
        openStream(req, res, () => { const s = streams.get(user.id); s?.delete(res); if (!s?.size) { streams.delete(user.id); toCircle(user, 'squad', null); } });
        const first = !streams.has(user.id);
        if (first) streams.set(user.id, new Set());
        streams.get(user.id).add(res);
        res.write(`event: hello\ndata: ${JSON.stringify({ user: publicUser(user), squad: squadView(db.squads[user.squad], user), squads: squadsView(user), queues: queueSummary() })}\n\n`);
        if (first) toCircle(user, 'squad', null);
        return;
      }
      if (p === '/api/staff/stream') { staffOk(req, url); openStream(req, res, () => staffStreams.delete(res)); staffStreams.add(res); return; }

      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.re.exec(p); if (!m) continue;
        const open = p === '/api/health' || p.startsWith('/api/handles/') || p === '/api/fits/rules' || (p === '/api/users' && req.method === 'POST') || (p.startsWith('/api/auth/') && !p.startsWith('/api/auth/verify')) || p.startsWith('/api/staff/') || p.endsWith('/preview');
        const ctx = { req, url, params: m.groups || {}, body: req.method === 'GET' ? {} : await readBody(req) };
        // lista de fit-uri se vede și fără cont (votul și postarea cer doar un nume, fără grup)
        if ((p === '/api/fits' || /^\/api\/fits\/[\w-]+$/.test(p) || p === '/api/fitcheck' || p === '/api/fitcheck/winners') && req.method === 'GET') { try { ctx.user = auth(req, url); } catch { ctx.user = { id: null }; } }
        else if (!open) ctx.user = auth(req, url);
        return send(res, 200, await r.fn(ctx));
      }
      throw new HttpError(404, 'Ruta nu există.');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Metodă nepermisă.');
    // link de invitație scurt: /j/ABC123 -> aplicația cu codul completat
    const j = /^\/j\/([A-Za-z0-9]{4,12})\/?$/.exec(p);
    if (j) { res.writeHead(302, { location: `/app/?join=${j[1].toUpperCase()}` }); return res.end(); }
    // link de vot pentru un fit: /f/<id> -> aplicația deschide direct fit-ul în Fit Check
    const fl = /^\/f\/([\w-]{6,16})\/?$/.exec(p);
    if (fl) { res.writeHead(302, { location: `/app/?fit=${fl[1]}` }); return res.end(); }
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
  // oameni noi pentru Descoperă (nu sunt prieteni cu contul de test)
  { handle: 'bianca.v', name: 'Bianca Vlad', color: '#F472B6', fests: ['vyra', 'playa-rush'], going: 'vyra', bio: 'Caut oameni pentru primul rând la Amaraa.', at: [340, 930] },
  { handle: 'matei.k', name: 'Matei Kovacs', color: '#22D3EE', fests: ['vyra', 'bassyard', 'lunex'], going: 'vyra', bio: 'D&B până dimineața.', at: [760, 1040] },
  { handle: 'irina.l', name: 'Irina Lungu', color: '#FDE047', fests: ['vyra'], going: 'vyra', bio: 'Prima dată la VYRA!', at: [460, 300] },
  { handle: 'dan.costea', name: 'Dan Costea', color: '#4ADE80', fests: ['vyra', 'zunya', 'solrift'], going: 'vyra', bio: 'Techno + răsărit = religie.', at: [230, 620] },
  { handle: 'sofia.r', name: 'Sofia Radu', color: '#A78BFA', fests: ['vyra', 'moko', 'marelo'], going: 'vyra', bio: 'Indie, chill, Solar Stage la apus.', at: [320, 980] },
  { handle: 'alex.t', name: 'Alex Toma', color: '#FB923C', fests: ['vyra', 'wild-hour'], going: 'vyra', bio: 'Rap românesc și pizza.', at: [650, 700] },
];
// profilul de festival al participanților demo (artiști preferați, ediții, Descoperă pornit)
const SEED_FP = {
  'ioana.m': { artists: ['tidewalker', 'pulsar', 'liquidmoon', 'kairo', 'amaraa'], editions: 3, age: 24, status: 'La Wave Stage până la 01:00' },
  'vlad.rave': { artists: ['kairo', 'miravolt', 'vela', 'neonsaints', 'sava'], editions: 4, age: 27, status: 'Rândul doi la Main Stage' },
  'ana.popa': { artists: ['miravolt', 'vela', 'paloma', 'amaraa'], editions: 2, age: 22, status: 'Fit Check, apoi Solar Stage' },
  'radu.s': { artists: ['halcyon', 'polarclub', 'aether', 'junonyx'], editions: 5, age: 29, status: 'Pulse Stage toată noaptea' },
  'mara.dnb': { artists: ['tidewalker', 'raveon', 'pulsar'], editions: 1, age: 23, status: '' },
  'tudor.fx': { artists: ['kenji', 'iris', 'mellow'], editions: 2, age: 31, status: '' },
  'bianca.v': { artists: ['amaraa', 'kairo', 'miravolt', 'kenji'], editions: 2, age: 23, status: 'Merg la Main Stage la 22:00' },
  'matei.k': { artists: ['pulsar', 'tidewalker', 'raveon', 'kairo'], editions: 3, age: 26, status: 'Wave Stage, rândul unu' },
  'irina.l': { artists: ['miravolt', 'vela', 'lunarkids', 'kairo'], editions: 1, age: 20, status: 'Caut gașcă pentru KAIRO' },
  'dan.costea': { artists: ['halcyon', 'aether', 'polarclub', 'staticbloom'], editions: 4, age: 28, status: 'Pulse Stage după miezul nopții' },
  'sofia.r': { artists: ['paloma', 'coastal', 'iris', 'amaraa', 'mellow'], editions: 3, age: 25, status: 'Solar Stage la apus' },
  'alex.t': { artists: ['kairo', 'sava', 'yungdelta', 'ghostline'], editions: 2, age: 24, status: 'Eclipse Stage, vino și tu' },
};
for (const p of SEED) {
  let u = byHandle(p.handle);
  if (!u) { u = { id: 'seed-' + p.handle.replace(/\W/g, ''), token: null, created: Date.now(), squad: null, squads: [], friends: [], reqIn: [] }; db.users[u.id] = u; }
  Object.assign(u, { seed: true, handle: p.handle, name: p.name, color: p.color, fests: p.fests, going: p.going, bio: p.bio, home: p.at });
  u.fp = { vis: 'all', discover: true, adult: true, status: '', ...SEED_FP[p.handle] };
  if (!Array.isArray(u.squads)) u.squads = [];
}
// contul de test: test@festos.app / Vyra2027, prieten cu participanții de mai sus, cu o cerere de prietenie în așteptare
{
  let t = byEmail('test@festos.app');
  if (!t) { t = { id: 'test-andrei', token: id(24), created: Date.now(), squad: null, squads: [], friends: [], reqIn: [], color: '#D6FF54' }; db.users[t.id] = t; }
  if (t.demo === undefined) t.demo = true;
  Object.assign(t, { email: 'test@festos.app', name: 'Andrei Popescu', handle: 'andrei.popescu', bio: 'Primul la poartă, ultimul la after.', fests: ['vyra', 'moko', 'playa-rush', 'lunex', 'bassyard'], going: 'vyra' });
  if (!checkPw('Vyra2027', t.pw)) t.pw = hashPw('Vyra2027');
  for (const h of ['ioana.m', 'vlad.rave', 'ana.popa', 'radu.s', 'tudor.fx']) { const f = byHandle(h); if (f && !t.friends.includes(f.id)) befriend(t, f); }
  const mara = byHandle('mara.dnb'); if (mara && !t.friends.includes(mara.id) && !t.reqIn.includes(mara.id)) t.reqIn.push(mara.id);
}
// contul de test are două grupuri demo (Gașca și Cortul), cu un punct de întâlnire; plus mesaje în chat ca inbox-ul să nu fie gol
{
  const t = db.users['test-andrei'], H = h => byHandle(h)?.id;
  // contul de test: sold de demo pe brățară, ca în profilul din aplicație
  if (!t.wallet?.vyra?.seeded) t.wallet = { vyra: { balance: 240, seeded: true, tx: [
    { id: id(6), t: Date.now() - 50 * 60000, amount: -42, kind: 'pay', what: 'Beach Bar · 2 produse' },
    { id: id(6), t: Date.now() - 3 * 3600000, amount: -18, kind: 'pay', what: 'Food Court Central' },
    { id: id(6), t: Date.now() - 26 * 3600000, amount: 300, kind: 'topup', what: 'Încărcare Apple Pay' },
  ] } };
  t.fp ||= { artists: ['kairo', 'amaraa', 'pulsar', 'miravolt'], vis: 'all', discover: false, adult: false, age: null, editions: 2, status: '' };
  const mk = (code, name, color, members, meet) => {
    let q = db.squads[code];
    if (!q) q = db.squads[code] = { code, name, owner: t.id, members: [], created: Date.now(), color, meet };
    for (const m of [t.id, ...members.map(H)].filter(Boolean)) { if (!q.members.includes(m)) q.members.push(m); const u = db.users[m]; if (!u.squads.includes(code)) u.squads.push(code); if (!u.squad) u.squad = code; }
    return q;
  };
  if (!t.squads.length) {
    mk('GASCA7', 'Gașca', '#D6FF54', ['ioana.m', 'vlad.rave', 'ana.popa', 'radu.s'], { name: 'Turnul cu ceas', poi: 'mp1', x: 450, y: 780, time: '23:30', by: publicUser(byHandle('ioana.m')), at: Date.now(), yes: [H('ioana.m'), H('vlad.rave'), H('ana.popa')].filter(Boolean), no: [] });
    mk('CORT42', 'Cortul', '#22D3EE', ['radu.s', 'tudor.fx'], null);
    t.squad = 'GASCA7';
  }
  const say = (cid, h, text, ago, card = null) => chatOf(cid).msgs.push({ id: id(6), from: H(h) || h, text, card, at: Date.now() - ago * 60000 });
  if (db.squads.GASCA7 && !db.chats['g.GASCA7']?.msgs.length) {
    say('g.GASCA7', 'vlad.rave', 'Cine vine la KAIRO? 🔥', 42);
    say('g.GASCA7', 'ioana.m', '', 30, { type: 'meet', name: 'Turnul cu ceas', poi: 'mp1', x: 450, y: 780, time: '23:30' });
    say('g.GASCA7', 'ana.popa', 'Vin! Iau apă și ajung', 12);
  }
  const dm = dmId(t.id, H('ioana.m') || 'x');
  if (H('ioana.m') && !db.chats[dm]?.msgs.length) { say(dm, 'ioana.m', 'Ai prins finalul la Pulsar Twins?', 18); say(dm, 'ioana.m', 'Sunt la Wave Stage, vino', 6); }
  if (!db.chats['c.general']?.msgs.length) {
    say('c.general', 'matei.k', 'Coada la Poarta B e aproape zero acum', 35);
    say('c.general', 'irina.l', 'Prima dată la VYRA, ce nu trebuie să ratez?', 22);
    say('c.general', 'sofia.r', 'Apusul de la Solar Stage, sigur', 20);
    say('c.main', 'bianca.v', 'Rândul trei la Main Stage, e loc 🙌', 15);
    say('c.pulse', 'dan.costea', 'Halcyon a început mai devreme', 9);
    say('c.camping', 'alex.t', 'Dușurile de lângă poarta C sunt libere', 28);
  }
}
// participanții de pornire se mișcă puțin prin festival (doar cei care sunt la VYRA)
const seedTick = () => { const t = Date.now() / 1000; let i = 0; for (const u of Object.values(db.users)) if (u.seed && u.home) { i++; const loc = { x: Math.round(u.home[0] + Math.sin(t / 40 + i * 2) * 26), y: Math.round(u.home[1] + Math.cos(t / 50 + i) * 22), at: Date.now(), battery: 90 - i * 13, mode: 'gps' }; live.set(u.id, loc); for (const f of u.friends || []) push(f, 'friend-loc', { id: u.id, loc }); } };
seedTick(); setInterval(seedTick, 15_000).unref();
persist();
server.listen(PORT, () => console.log(`FestOS ${VERSION} pornit pe :${PORT} · date în ${DATA_DIR}${existsSync(DB_FILE) ? '' : ' (nou)'}`));
const bye = () => { clearTimeout(saveTimer); writeFile(DB_FILE, JSON.stringify(db)).finally(() => process.exit(0)); };
process.on('SIGTERM', bye); process.on('SIGINT', bye);
