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
  squad: null,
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
  if (r.status === 401 && net.user) { net.user = null; net.squad = null; persist(); applySquad(); closeStream(); emit('session-expired'); }
  if (!r.ok) throw new Error(j.error || `Eroare ${r.status}`);
  return j;
}

// ---------- conectare ----------
export async function connect(base = net.base) {
  net.base = base.replace(/\/+$/, ''); persist();
  try { const h = await api('/api/health', { timeout: 4000 }); net.ok = h?.name === 'FestOS'; }
  catch { net.ok = false; }
  if (net.ok && net.user) {
    try { const me = await api('/api/me'); net.user = { ...net.user, ...me.user }; net.squad = me.squad; persist(); }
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
export function signOutServer() { closeStream(); net.user = null; net.squad = null; net.friends = []; net.requests = []; persist(); applySquad(); emit('net'); }
export function useServerUser(u) { closeStream(); net.user = u; persist(); if (net.ok) { openStream(); loadFriends(); } emit('net'); }
export async function rename(name) { const { user } = await api('/api/me', { method: 'PATCH', body: { name } }); net.user = { ...net.user, ...user }; persist(); emit('net'); }
export async function deleteAccount() { await api('/api/me', { method: 'DELETE' }); closeStream(); net.user = null; net.squad = null; persist(); applySquad(); emit('net'); }

// ---------- grup ----------
export async function createSquad(name) { const { squad } = await api('/api/squads', { method: 'POST', body: { name } }); net.squad = squad; applySquad(); shareNow(); emit('net'); return squad; }
export async function joinSquad(code) { const { squad } = await api('/api/squads/join', { method: 'POST', body: { code } }); net.squad = squad; applySquad(); shareNow(); emit('net'); return squad; }
export async function leaveSquad() { await api('/api/squads/leave', { method: 'POST' }); net.squad = null; applySquad(); emit('net'); }
export const previewSquad = code => api(`/api/squads/${encodeURIComponent(code)}/preview`);
async function refreshSquad() { try { net.squad = (await api('/api/squad')).squad; applySquad(); emit('net'); } catch { } }

function ago(at) {
  const m = Math.round((Date.now() - at) / 60000);
  return m < 1 ? 'acum' : `acum ${m} min`;
}
// membrii grupului (fără tine) care își partajează locația devin „prieteni” pe hartă
function applySquad() {
  const s = net.squad, fr = net.friends.filter(f => f.loc);
  if (!s && !fr.length) { setLiveFriends(null); return; }
  const list = [...(s?.members || []).filter(m => !m.me), ...fr.filter(f => !s?.members.some(m => m.id === f.id))];
  setLiveFriends(list.filter(m => m.loc && Date.now() - m.loc.at < 30 * 60000).map(m => ({
    id: m.id, name: m.handle ? m.name.split(' ')[0] : m.name, handle: m.handle, color: m.color, x: m.loc.x, y: m.loc.y,
    battery: m.loc.battery ?? '–', seen: `${ago(m.loc.at)}${m.loc.mode === 'gps' ? ' · GPS' : ''}`, live: true,
  })));
}
export const others = () => (net.squad?.members || []).filter(m => !m.me);

// ---------- locația mea: trimisă doar cât e pornit buddy mode, doar grupului ----------
let lastSent = 0, lastPos = '', battery = null;
navigator.getBattery?.().then(b => { battery = Math.round(b.level * 100); b.onlevelchange = () => { battery = Math.round(b.level * 100); }; }).catch(() => { });
export function shareNow() { lastSent = 0; lastPos = ''; shareTick(); }
export function shareTick() {
  if (!net.ok || !net.user || (!net.squad && !net.friends.length)) return;
  if (!state.buddy) {
    if (lastPos !== 'off') { lastPos = 'off'; api('/api/location', { method: 'POST', body: { sharing: false } }).catch(() => { lastPos = ''; }); }
    return;
  }
  const pos = `${Math.round(state.me.x)},${Math.round(state.me.y)}`;
  if (pos === lastPos && Date.now() - lastSent < 25000) return;
  if (Date.now() - lastSent < 3000) return;
  lastSent = Date.now(); lastPos = pos;
  api('/api/location', { method: 'POST', body: { x: state.me.x, y: state.me.y, mode: state.me.mode, battery } }).catch(() => { lastPos = ''; });
}
on('me', shareTick);
setInterval(shareTick, 5000);

// ---------- acțiuni de grup ----------
export const sendSos = (active = true) => api('/api/sos', { method: 'POST', body: { x: state.me.x, y: state.me.y, active } });
export const sendMeet = m => api('/api/meet', { method: 'POST', body: { name: m.name, x: m.x, y: m.y } });
export const sendPing = (kind, to) => api('/api/ping', { method: 'POST', body: { kind, to } });
export const sendCard = (to, card) => api('/api/cards/send', { method: 'POST', body: { to, artist: card.artist, rarity: card.rarity } });

// ---------- social ----------
export const fits = category => api('/api/fits' + (category ? `?category=${encodeURIComponent(category)}` : ''));
export const fitRules = () => api('/api/fits/rules');
// fit = { image, category, lat, lon, accuracy, takenAt, source: 'camera' }
export const postFit = fit => api('/api/fits', { method: 'POST', body: fit, timeout: 30000 });
export const voteFit = id => api(`/api/fits/${id}/vote`, { method: 'POST' });
export const deleteFit = id => api(`/api/fits/${id}`, { method: 'DELETE' });
export const reportFit = id => api(`/api/fits/${id}/report`, { method: 'POST' });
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
    retry = 0; net.live = true; net.squad = d.squad; Object.assign(community, d.queues || {});
    applySquad(); shareNow(); emit('net'); emit('queues'); loadFriends();
  }));
  es.addEventListener('squad', () => refreshSquad());
  es.addEventListener('friends', () => loadFriends());
  es.addEventListener('friend-request', J(d => { loadFriends(); emit('net:friend-request', d); }));
  es.addEventListener('friend-loc', J(d => { const f = net.friends.find(x => x.id === d.id); if (f) { f.loc = d.loc; applySquad(); } }));
  es.addEventListener('loc', J(d => {
    const m = net.squad?.members.find(x => x.id === d.id); if (!m) return refreshSquad();
    m.loc = d.loc; m.online = true; applySquad();
  }));
  es.addEventListener('queue', J(d => { if (d?.poi) { community[d.poi] = d; emit('queues'); } }));
  for (const ev of ['sos', 'meet', 'ping', 'card', 'joined', 'fits']) es.addEventListener(ev, J(d => emit(`net:${ev}`, d)));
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
export async function serverLogin(email, password) { const { user } = await api('/api/auth/login', { method: 'POST', body: { email, password } }); useServerUser(user); return user; }
