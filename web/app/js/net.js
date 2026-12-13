// Conexiunea cu serverul FestOS: cont anonim (doar un nume), grupuri reale cu invitație,
// locații live prin Server-Sent Events, SOS, punct de întâlnire, Fit Check, clasamente, cozi.
// Dacă serverul nu e disponibil (ex. site static sau fără semnal), aplicația rămâne în modul demo/offline.
import { state, on, emit, setLiveFriends, community, setMe } from './store.js';
import { POIS } from './data.js';

const LS = 'festos.net';
const saved = JSON.parse(localStorage.getItem(LS) || '{}');
export const net = {
  ok: false,            // serverul răspunde
  base: saved.base || '', // gol = același domeniu ca aplicația
  user: saved.user || null,
  squad: null,          // grupul activ
  squads: [],           // toate grupurile mele (Gașca, Cortul…)
  chats: [],            // inbox: grupuri, 1:1, canale
  unread: 0,            // mesaje necitite (fără canalele publice)
  mapGroup: 'all',      // ce grup arăt pe hartă
  friends: [],          // prietenii (după @handle), cu locația lor cât au buddy mode pornit
  requests: [],         // cereri de prietenie primite
  live: false,          // stream-ul realtime e conectat
};
const persist = () => localStorage.setItem(LS, JSON.stringify({ base: net.base, user: net.user }));
export const media = p => (p?.startsWith('/') ? net.base + p : p);
export const inviteLink = code => `${net.base || location.origin}/j/${code}`;

export async function api(path, { method = 'GET', body, timeout = 10000 } = {}) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), timeout);
  let r;
  try {
    r = await fetch(net.base + path, {
      method, signal: ctl.signal,
      headers: { 'content-type': 'application/json', ...(net.user ? { authorization: `Bearer ${net.user.token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new Error(navigator.onLine ? 'Serverul FestOS nu răspunde.' : 'Nu ai semnal. Încearcă din nou când revine.'); }
  finally { clearTimeout(tm); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && net.user) { net.user = null; net.squad = null; net.squads = []; net.chats = []; net.unread = 0; persist(); applySquad(); closeStream(); emit('session-expired'); }
  if (!r.ok) throw new Error(j.error || `Eroare ${r.status}`);
  return j;
}

// ---------- conectare ----------
export async function connect(base = net.base) {
  net.base = base.replace(/\/+$/, ''); persist();
  try { const h = await api('/api/health', { timeout: 4000 }); net.ok = h?.name === 'FestOS'; }
  catch { net.ok = false; }
  if (net.ok && net.user) {
    try { const me = await api('/api/me'); net.user = { ...net.user, ...me.user }; setSquads(me); persist(); }
    catch { /* token expirat: api() a emis 'session-expired', hub-ul cere login din nou */ }
  }
  applySquad();
  if (net.ok && net.user) openStream(); else closeStream();
  emit('net');
  return net.ok;
}

export async function ensureUser(name, profile = {}) {
  if (net.user) { if (name && name !== net.user.name) await rename(name); return net.user; }
  const { user } = await api('/api/users', { method: 'POST', body: { name, ...profile } });
  net.user = user; persist();
  // fiecare telefon pornește din alt loc al festivalului (altfel toți ar sta suprapuși la intrare);
  // cu GPS pornit, deplasarea reală se proiectează de aici încolo
  const spots = POIS.filter(p => ['meet', 'bar', 'food', 'water'].includes(p.type));
  const sp = spots[Math.floor(Math.random() * spots.length)];
  state.gpsAnchor = null; setMe(sp.x + (Math.random() - .5) * 60, sp.y + (Math.random() - .5) * 60);
  openStream(); emit('net');
  return user;
}
// ---------- profil, @handle și prieteni ----------
export const checkHandle = h => api(`/api/handles/${encodeURIComponent(String(h).replace(/^@/, '').toLowerCase())}`, { timeout: 5000 });
export async function updateProfile(p) { const { user } = await api('/api/me', { method: 'PATCH', body: p }); net.user = { ...net.user, ...user }; persist(); emit('net'); return net.user; }
export const searchPeople = q => api(`/api/people?q=${encodeURIComponent(q)}`).then(r => r.people);
export const person = h => api(`/api/people/${encodeURIComponent(h)}`).then(r => r.person);
export async function loadFriends() {
  if (!net.ok || !net.user) return net.friends;
  try { const r = await api('/api/friends'); net.friends = r.friends; net.requests = r.requests; applySquad(); emit('net:friends'); } catch { }
  return net.friends;
}
export async function addFriend(h) { const r = await api(`/api/friends/${encodeURIComponent(h)}`, { method: 'POST' }); await loadFriends(); return r.status; }
export async function removeFriend(h) { await api(`/api/friends/${encodeURIComponent(h)}`, { method: 'DELETE' }); await loadFriends(); }
// iese din contul de pe server de pe acest telefon (contul rămâne; altă persoană poate intra)
export function signOutServer() { closeStream(); net.user = null; net.squad = null; net.squads = []; net.chats = []; net.unread = 0; net.friends = []; net.requests = []; persist(); applySquad(); emit('net'); }
export function useServerUser(u) { closeStream(); net.user = u; net.squad = null; net.squads = []; net.chats = []; net.unread = 0; persist(); if (net.ok) { openStream(); loadFriends(); } emit('net'); }
export async function rename(name) { const { user } = await api('/api/me', { method: 'PATCH', body: { name } }); net.user = { ...net.user, ...user }; persist(); emit('net'); }
export async function deleteAccount() { await api('/api/me', { method: 'DELETE' }); closeStream(); net.user = null; net.squad = null; net.squads = []; net.chats = []; persist(); applySquad(); emit('net'); }

// ---------- grupuri (mai multe) ----------
function setSquads(r) {
  if (r && 'squads' in r) net.squads = r.squads || [];
  if (r && 'squad' in r) net.squad = r.squad;
  if (net.squad && !net.squads.some(q => q.code === net.squad.code)) net.squads = [net.squad, ...net.squads];
  if (net.mapGroup !== 'all' && !net.squads.some(q => q.code === net.mapGroup)) net.mapGroup = 'all';
}
const after = r => { setSquads(r); applySquad(); emit('net'); loadChats(); return net.squad; };
export async function createSquad(name) { const r = await api('/api/squads', { method: 'POST', body: { name } }); after(r); shareNow(); return net.squad; }
export async function joinSquad(code) { const r = await api('/api/squads/join', { method: 'POST', body: { code } }); after(r); shareNow(); return net.squad; }
export async function leaveSquad(code = net.squad?.code) { const r = await api('/api/squads/leave', { method: 'POST', body: { code } }); after(r); }
export async function kickMember(code, id) { const r = await api(`/api/squads/${code}/kick`, { method: 'POST', body: { id } }); after(r); }
export async function unbanMember(code, id) { const r = await api(`/api/squads/${code}/unban`, { method: 'POST', body: { id, restore: true } }); after(r); }
export async function setActiveSquad(code) { const r = await api('/api/squads/active', { method: 'POST', body: { code } }); after(r); }
export async function editSquad(code, p) { const r = await api(`/api/squads/${code}`, { method: 'PATCH', body: p }); after(r); }
export const previewSquad = code => api(`/api/squads/${encodeURIComponent(code)}/preview`);
async function refreshSquad() { try { setSquads(await api('/api/squads')); applySquad(); emit('net'); } catch { } }
export function setMapGroup(code) { net.mapGroup = code || 'all'; applySquad(); }
export const groupOf = id => net.squads.find(q => q.code === net.squad?.code && q.members.some(m => m.id === id)) || net.squads.find(q => q.members.some(m => m.id === id));

function ago(at) {
  const m = Math.round((Date.now() - at) / 60000);
  return m < 1 ? 'acum' : `acum ${m} min`;
}
// membrii grupurilor (fără tine) și prietenii care își partajează locația apar pe hartă, în culoarea grupului
const fresh = l => l && Date.now() - l.at < 30 * 60000 && !(l.until && l.until < Date.now());
function applySquad() {
  const fr = net.friends.filter(f => f.loc);
  if (!net.squads.length && !fr.length) { setLiveFriends(null); return; }
  const seen = new Map();
  const groups = net.mapGroup === 'all' ? net.squads : net.squads.filter(q => q.code === net.mapGroup);
  const ordered = [...groups].sort((a, b) => (b.code === net.squad?.code) - (a.code === net.squad?.code));
  for (const q of ordered) for (const m of q.members) if (!m.me && !seen.has(m.id)) seen.set(m.id, { ...m, gcolor: q.color, group: q.name });
  if (net.mapGroup === 'all') for (const f of fr) if (!seen.has(f.id)) seen.set(f.id, { ...f, gcolor: null, group: null });
  setLiveFriends([...seen.values()].filter(m => fresh(m.loc)).map(m => ({
    id: m.id, name: m.handle ? m.name.split(' ')[0] : m.name, handle: m.handle, color: m.gcolor || m.color, photo: m.photo ? media(m.photo) : null, group: m.group, x: m.loc.x, y: m.loc.y,
    battery: m.loc.battery ?? '–', seen: `${ago(m.loc.at)}${m.loc.mode === 'gps' ? ' · GPS' : ''}`, at: m.loc.at, live: true,
  })));
}
export const others = () => { const s = new Map(); for (const q of net.squads) for (const m of q.members) if (!m.me) s.set(m.id, m); return [...s.values()]; };

// ---------- locația mea: trimisă doar cât e pornit buddy mode, doar grupului ----------
let lastSent = 0, lastPos = '', battery = null;
navigator.getBattery?.().then(b => { battery = Math.round(b.level * 100); b.onlevelchange = () => { battery = Math.round(b.level * 100); }; }).catch(() => { });
export function shareNow() { lastSent = 0; lastPos = ''; shareTick(); }
export function shareTick() {
  if (!net.ok || !net.user || (!net.squads.length && !net.friends.length)) return;
  if (state.buddy && state.shareUntil && state.shareUntil < Date.now()) { state.buddy = false; state.shareUntil = null; emit('share-expired'); }
  if (!state.buddy) {
    if (lastPos !== 'off') { lastPos = 'off'; api('/api/location', { method: 'POST', body: { sharing: false } }).catch(() => { lastPos = ''; }); }
    return;
  }
  const pos = `${Math.round(state.me.x)},${Math.round(state.me.y)}`;
  if (pos === lastPos && Date.now() - lastSent < 25000) return;
  if (Date.now() - lastSent < 3000) return;
  lastSent = Date.now(); lastPos = pos;
  api('/api/location', { method: 'POST', body: { x: state.me.x, y: state.me.y, mode: state.me.mode, battery, until: state.shareUntil || undefined } }).catch(() => { lastPos = ''; });
}
on('me', shareTick);
setInterval(shareTick, 5000);

// ---------- acțiuni de grup ----------
export const sendSos = (active = true) => api('/api/sos', { method: 'POST', body: { x: state.me.x, y: state.me.y, active } });
export const reportIncident = (type, note) => api('/api/incidents', { method: 'POST', body: { type, note, x: state.me.x, y: state.me.y } });
// schimb de cartonașe cu confirmare de ambele părți
export const tradeStart = (to, card) => api('/api/trades', { method: 'POST', body: { to, card } });
export const tradeCard = (id, card) => api(`/api/trades/${id}/card`, { method: 'POST', body: { card } });
export const tradeConfirm = id => api(`/api/trades/${id}/confirm`, { method: 'POST' });
export const tradeCancel = id => api(`/api/trades/${id}/cancel`, { method: 'POST' });
export const sendMeet = (m, code = net.squad?.code) => api('/api/meet', { method: 'POST', body: { code, name: m.name, poi: m.poi || m.id, x: m.x, y: m.y, time: m.time } }).then(r => { if (r.squad) { net.squads = net.squads.map(q => q.code === r.squad.code ? r.squad : q); if (net.squad?.code === r.squad.code) net.squad = r.squad; emit('net'); } return r; });
export const clearMeet = (code = net.squad?.code) => api('/api/meet', { method: 'POST', body: { code, clear: true } }).then(() => refreshSquad());
export const rsvp = (answer, code = net.squad?.code) => api('/api/meet/rsvp', { method: 'POST', body: { code, answer } }).then(r => { setSquads({ squads: net.squads.map(q => q.code === r.squad.code ? r.squad : q), squad: net.squad?.code === r.squad.code ? r.squad : net.squad }); emit('net'); return r; });

// ---------- chat ----------
export const chatCache = {}; // cid -> { chat, msgs }
export async function loadChats() {
  if (!net.ok || !net.user) return net.chats;
  try { const r = await api('/api/chats'); net.chats = r.chats; net.unread = r.unread; emit('net:chats'); } catch { }
  return net.chats;
}
export async function openChat(cid) { const r = await api(`/api/chats/${encodeURIComponent(cid)}`); chatCache[cid] = r; const c = net.chats.find(x => x.id === cid); if (c) { net.unread -= c.kind === 'channel' ? 0 : c.unread; c.unread = 0; emit('net:chats'); } return r; }
export async function sendMsg(cid, body) { const r = await api(`/api/chats/${encodeURIComponent(cid)}`, { method: 'POST', body }); chatCache[cid]?.msgs.push(r.msg); bumpChat(cid, r.msg, true); return r.msg; }
export const reportMsg = (cid, mid, reason) => api(`/api/chats/${encodeURIComponent(cid)}/${mid}/report`, { method: 'POST', body: { reason } });
export const markRead = cid => api(`/api/chats/${encodeURIComponent(cid)}/read`, { method: 'POST' }).catch(() => { });
export const dmWith = id => net.chats.find(c => c.kind === 'dm' && c.id.split('.').includes(id))?.id || (net.user ? 'd.' + [net.user.id, id].sort().join('.') : null);
let openCid = null; export const setOpenChat = cid => { openCid = cid; };
function bumpChat(cid, msg, mine) {
  const c = net.chats.find(x => x.id === cid);
  if (!c) { loadChats(); return; }
  c.last = { text: msg.card ? cardText(msg.card) : msg.text, at: msg.at, from: msg.from.name.split(' ')[0], mine };
  if (!mine && openCid !== cid) { c.unread++; if (c.kind !== 'channel') net.unread++; }
  emit('net:chats');
}
export const cardText = c => ({ meet: `📍 Ne vedem la ${c.name}${c.time ? ` · ${c.time}` : ''}`, here: '📍 Sunt aici', coming: `🏃 Vin acum · ~${c.eta} min`, set: '🎵 Hai la un set' }[c.type] || 'Card');

// ---------- profil de festival și Descoperă ----------
export async function updateFest(p) { const { user } = await api('/api/me/fest', { method: 'PATCH', body: p, timeout: 20000 }); net.user = { ...net.user, ...user }; persist(); emit('net'); return net.user; }
export const discover = (q = {}) => api('/api/discover?' + new URLSearchParams(Object.entries(q).filter(([, v]) => v))).then(r => r.people);
export const skipPerson = h => api(`/api/discover/${encodeURIComponent(h)}/skip`, { method: 'POST' });
export const resetSkips = () => api('/api/discover/reset', { method: 'POST' });
export const blockPerson = h => api(`/api/block/${encodeURIComponent(h)}`, { method: 'POST' }).then(() => loadFriends());
export const reportPerson = (h, reason) => api(`/api/report/${encodeURIComponent(h)}`, { method: 'POST', body: { reason } });
export const goingTo = artist => api(`/api/going/${encodeURIComponent(artist)}`);
export const sendPing = (kind, to) => api('/api/ping', { method: 'POST', body: { kind, to } });
export const sendCard = (to, card) => api('/api/cards/send', { method: 'POST', body: { to, artist: card.artist, rarity: card.rarity } });

// ---------- social ----------
export const fits = category => api('/api/fits' + (category ? `?category=${encodeURIComponent(category)}` : ''));
export const fit = id => api(`/api/fits/${encodeURIComponent(id)}`);
export const fitRules = () => api('/api/fits/rules');
// fit = { image, category, lat, lon, accuracy, takenAt, source: 'camera' }
export const postFit = fit => api('/api/fits', { method: 'POST', body: fit, timeout: 30000 });
export const voteFit = id => api(`/api/fits/${id}/vote`, { method: 'POST' });
export const deleteFit = id => api(`/api/fits/${id}`, { method: 'DELETE' });
export const reportFit = id => api(`/api/fits/${id}/report`, { method: 'POST' });
// Fit of the Day (SOLO · Băieți / Fete)
export const fotdList = (category, sort = 'top') => api(`/api/fitcheck?category=${encodeURIComponent(category)}&sort=${sort}`);
export const fotdWinners = () => api('/api/fitcheck/winners');
export const fotdPost = body => api('/api/fitcheck', { method: 'POST', body, timeout: 30000 });
export const fotdLike = id => api(`/api/fitcheck/${encodeURIComponent(id)}/like`, { method: 'POST' });
export const fotdNextDay = () => api('/api/fitcheck/next-day', { method: 'POST' });
export const leaderboard = () => api('/api/leaderboard');
let lastScore = '';
export function postScores(scores) {
  if (!net.ok || !net.user) return;
  const k = JSON.stringify(scores); if (k === lastScore) return; lastScore = k;
  api('/api/scores', { method: 'POST', body: scores }).catch(() => { lastScore = ''; });
}
on('report', ({ poi, min }) => { if (net.ok && net.user) api('/api/queues', { method: 'POST', body: { poi, min } }).catch(() => { }); });

// ---------- realtime ----------
let es = null, retry = 0;
function openStream() {
  if (es || !net.user || !net.ok || typeof EventSource === 'undefined') return;
  es = new EventSource(`${net.base}/api/stream?token=${encodeURIComponent(net.user.token)}`);
  const J = f => e => { let d = null; try { d = JSON.parse(e.data); } catch { } f(d); };
  es.addEventListener('hello', J(d => {
    retry = 0; net.live = true; setSquads(d); Object.assign(community, d.queues || {});
    applySquad(); shareNow(); emit('net'); emit('queues'); loadFriends(); loadChats(); emit('net:hello');
  }));
  es.addEventListener('wallet', J(d => d && emit('net:wallet', d)));
  es.addEventListener('squad', () => refreshSquad());
  es.addEventListener('friends', () => loadFriends());
  es.addEventListener('friend-request', J(d => { loadFriends(); emit('net:friend-request', d); }));
  es.addEventListener('friend-loc', J(d => { const f = net.friends.find(x => x.id === d.id); if (f) { f.loc = d.loc; applySquad(); } }));
  es.addEventListener('loc', J(d => {
    let hit = false;
    for (const q of net.squads) { const m = q.members.find(x => x.id === d.id); if (m) { m.loc = d.loc; m.online = true; hit = true; } }
    if (!hit) return refreshSquad();
    applySquad(); emit('net:loc');
  }));
  es.addEventListener('queue', J(d => { if (d?.poi) { community[d.poi] = d; emit('queues'); } }));
  for (const ev of ['sos', 'meet', 'ping', 'card', 'joined', 'fits', 'fotd', 'trade', 'incident', 'kicked']) es.addEventListener(ev, J(d => emit(`net:${ev}`, d)));
  es.addEventListener('msg', J(d => { if (!d) return; const c = chatCache[d.chat]; if (c && !c.msgs.some(m => m.id === d.msg.id)) c.msgs.push(d.msg); bumpChat(d.chat, d.msg, false); emit('net:msg', d); }));
  es.addEventListener('meet', () => refreshSquad());
  es.onerror = () => {
    net.live = false; emit('net');
    if (es.readyState === EventSource.CLOSED) { es = null; setTimeout(openStream, Math.min(30000, 2000 * 2 ** retry++)); }
  };
}
function closeStream() { es?.close(); es = null; net.live = false; }
addEventListener('online', () => { if (!net.ok) connect(); });
setInterval(applySquad, 30000); // reîmprospătează „văzut acum X min”

// ---------- cont FestOS (email + parolă, pe server) ----------
export async function serverSignup(body) { const { user } = await api('/api/auth/signup', { method: 'POST', body }); useServerUser(user); return user; }
export async function verifyEmail(code) { const { user } = await api('/api/auth/verify', { method: 'POST', body: { code } }); net.user = { ...net.user, ...user }; persist(); emit('net'); return net.user; }
export const setDemo = on => api('/api/me/demo', { method: 'POST', body: { on } });
export const resendVerify = () => api('/api/auth/verify/resend', { method: 'POST' });
export const forgotPassword = email => api('/api/auth/forgot', { method: 'POST', body: { email } });
export async function resetPassword(email, code, password) { const { user } = await api('/api/auth/reset', { method: 'POST', body: { email, code, password } }); useServerUser(user); return user; }
export async function serverLogin(email, password) { const { user } = await api('/api/auth/login', { method: 'POST', body: { email, password } }); useServerUser(user); return user; }

// ---------- portofel (soldul e pe server; telefonul îl afișează) ----------
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
export const walletReady = () => net.ok && !!net.user;
export const getWallet = () => api('/api/wallet');
export const syncWallet = (balance, tx) => api('/api/wallet/sync', { method: 'POST', body: { balance, tx } });
export const topUp = (amount, method, key = uuid()) => api('/api/wallet/topup', { method: 'POST', body: { amount, method, idempotencyKey: key } });
export const payWallet = (amount, what, key = uuid()) => api('/api/wallet/charge', { method: 'POST', body: { amount, what, idempotencyKey: key } });
export const transfer = (toUserId, amount, note, key) => api('/api/wallet/transfer', { method: 'POST', body: { toUserId, amount, note, idempotencyKey: key } });
export const newKey = uuid;
