// Stare globală, ceasul festivalului, simulări (cozi, mulțime, prieteni), notificări.
import { SCHEDULE, STAGES, POIS, FRIENDS, NODES, EDGES, FACING, artistById, stageById } from './data.js';
export { NODES, EDGES };

const LS = 'festos.v1';
const saved = JSON.parse(localStorage.getItem(LS) || '{}');

export const state = Object.assign({
  onboarded: false,
  consent: { location: false, notifications: false, camera: false, nearby: false, analytics: false },
  clock: { base: 22 * 60 + 40, at: Date.now(), speed: 1 },
  favorites: ['kairo', 'halcyon', 'tidewalker'],
  me: { x: 470, y: 1290, mode: 'demo' },
  gpsAnchor: null,
  buddy: false,
  lastWaterAt: null,
  queueReports: {},
  league: { picks: [], captain: null, predictions: {} },
  quiz: { best: 0 },
  fitVotes: {},
  myFits: [],
  cards: [],
  hunt: { active: 'tr1', found: [] },
  attended: {},
  memories: 0,
  allergies: [],
  orders: [],
}, saved);

// păstrăm doar ce e serializabil
export function save() {
  const { onboarded, consent, clock, favorites, me, buddy, lastWaterAt, queueReports, league, quiz, fitVotes, cards, hunt, attended, memories, allergies, orders } = state;
  localStorage.setItem(LS, JSON.stringify({ onboarded, consent, clock, favorites, me, buddy, lastWaterAt, queueReports, league, quiz, fitVotes, cards, hunt, attended, memories, allergies, orders }));
}

export function resetAll() { localStorage.removeItem(LS); location.reload(); }

// ---------- evenimente simple ----------
const subs = new Map();
export function on(ev, fn) { if (!subs.has(ev)) subs.set(ev, new Set()); subs.get(ev).add(fn); return () => subs.get(ev).delete(fn); }
export function emit(ev, data) { subs.get(ev)?.forEach(fn => fn(data)); }

// ---------- ceasul festivalului (demo) ----------
export function now() {
  const c = state.clock;
  return c.base + ((Date.now() - c.at) / 60000) * c.speed;
}
export function setClock(minutes, speed = state.clock.speed) {
  state.clock = { base: minutes, at: Date.now(), speed };
  save(); emit('tick');
}
export function fmt(min) {
  const m = ((Math.floor(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function playing(stageId, t = now()) {
  return SCHEDULE.find(s => s.stage === stageId && s.start <= t && s.end > t) || null;
}
export function upNext(stageId, t = now()) {
  return SCHEDULE.find(s => s.stage === stageId && s.start > t) || null;
}
export function setProgress(slot, t = now()) {
  return Math.min(1, Math.max(0, (t - slot.start) / (slot.end - slot.start)));
}

// ---------- CrowdPulse: densitate estimată pe scenă (0..1) ----------
function noise(seed, t) { return (Math.sin(t / 7 + seed) + Math.sin(t / 3.1 + seed * 2.3)) * 0.04; }
export function crowd(stageId, t = now()) {
  const slot = playing(stageId, t);
  const seed = stageId.length * 1.7;
  if (!slot) return Math.max(0.08, 0.18 + noise(seed, t));
  const a = artistById[slot.artist];
  const base = a.tier === 'headliner' ? 0.92 : a.tier === 'main' ? 0.68 : 0.42;
  const p = setProgress(slot, t);
  const ramp = Math.min(1, p * 4) * (p > 0.9 ? 0.85 : 1);
  return Math.min(1, Math.max(0.1, base * (0.55 + 0.45 * ramp) + noise(seed, t)));
}
export function people(stageId, t) { return Math.round(crowd(stageId, t) * stageById[stageId].capacity); }

// ---------- Festival Waze: cozi estimate ----------
export function queue(poi, t = now()) {
  if (poi.q == null) return null;
  const seed = poi.id.charCodeAt(1) * 0.9;
  let m = poi.q * (1 + 0.45 * Math.sin(t / 11 + seed));
  if (poi.type === 'gate') m *= t > 23 * 60 ? 0.6 : 1.2;
  // raportările comunității (de pe server, de la toți participanții) cântăresc mult
  const com = community[poi.id];
  if (com && Date.now() - com.at < 20 * 60000) m = m * 0.35 + com.min * 0.65;
  const rep = state.queueReports[poi.id];
  if (rep && Date.now() - rep.at < 20 * 60000) m = m * 0.4 + rep.min * 0.6;
  const trend = Math.cos(t / 11 + seed) > 0 ? 'up' : 'down';
  return { min: Math.max(1, Math.round(m)), trend };
}
export function queueLevel(min) { return min <= 5 ? 'low' : min <= 12 ? 'mid' : 'high'; }
export const community = {}; // poi -> { min, n, at } primit de la server
export function reportQueue(poiId, min) {
  state.queueReports[poiId] = { min, at: Date.now() };
  save(); emit('queues'); emit('report', { poi: poiId, min });
}

// ---------- prieteni (buddy mode) ----------
// Când ești într-un grup real (server FestOS), lista vine de la server; altfel, prieteni demo.
let liveFriends = null;
export function setLiveFriends(list) { liveFriends = list; emit('friends'); }
export const hasLiveSquad = () => liveFriends !== null;
export function friends(t = now()) {
  if (liveFriends) return liveFriends;
  return FRIENDS.map((f, i) => ({
    ...f,
    x: f.x + Math.sin(t / 4 + i * 2) * 26,
    y: f.y + Math.cos(t / 5 + i) * 22,
    battery: 84 - i * 17,
    seen: i === 3 ? 'acum 6 min · prin Bluetooth' : 'acum',
  }));
}

// ---------- drumuri pe hartă & rutare (Dijkstra) ----------
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function nearestNode(p) {
  let best, bd = Infinity;
  for (const [k, v] of Object.entries(NODES)) { const dd = d(p, v); if (dd < bd) { bd = dd; best = k; } }
  return best;
}
// Zonele de public din fața scenelor: cu cât e mai plin, cu atât aleile din apropiere „costă” mai mult.
export function crowdZones(t = now()) {
  return STAGES.map(st => {
    const a = FACING[st.id] * Math.PI / 180;
    return { id: st.id, name: st.name, x: st.x + Math.cos(a) * 90, y: st.y + Math.sin(a) * 90, k: crowd(st.id, t) };
  });
}
function segDist(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}
// penalizarea unei alei: 0 = liber, ~2 = trece prin mijlocul unei mulțimi la headliner
function crowdPenalty(a, b, zones) {
  let p = 0;
  for (const z of zones) { const dd = segDist(z.x, z.y, a, b); if (dd < 130) p += z.k * z.k * 2.4 * (1 - dd / 130); }
  return p;
}
// cât de încet mergi prin mulțime (×1 liber … ×2 prin mijlocul publicului la headliner)
const slowFactor = pen => 1 + Math.min(1.6, pen) * 0.62;
/** Ruta pe alei (Dijkstra). Implicit ocolește mulțimea din fața scenelor pline (ca Waze cu traficul).
 *  Întoarce punctele, metrii reali, minutele (mersul prin mulțime e mai lent) și scena cea mai aglomerată de pe traseu. */
export function route(from, to, { avoidCrowd = true, t = now() } = {}) {
  const s = nearestNode(from), e = nearestNode(to);
  const zones = crowdZones(t);
  const dist = {}, prev = {}, q = new Set(Object.keys(NODES));
  for (const k of q) dist[k] = Infinity;
  dist[s] = 0;
  while (q.size) {
    let u = null; for (const k of q) if (u === null || dist[k] < dist[u]) u = k;
    q.delete(u); if (u === e) break;
    for (const [a, b] of EDGES) {
      const v = a === u ? b : b === u ? a : null;
      if (!v || !q.has(v)) continue;
      const len = d(NODES[u], NODES[v]);
      const alt = dist[u] + len * (avoidCrowd ? slowFactor(crowdPenalty(NODES[u], NODES[v], zones)) : 1);
      if (alt < dist[v]) { dist[v] = alt; prev[v] = u; }
    }
  }
  const path = [e]; let c = e; while (prev[c]) { c = prev[c]; path.unshift(c); }
  const pts = [from, ...path.map(k => NODES[k]), to];
  let len = 0, slow = 0, worst = null, wk = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = d(pts[i - 1], pts[i]), pen = crowdPenalty(pts[i - 1], pts[i], zones);
    len += l; slow += l * (slowFactor(pen) - 1);
    for (const z of zones) { const dd = segDist(z.x, z.y, pts[i - 1], pts[i]); const k = z.k * (1 - dd / 130); if (dd < 130 && k > wk) { wk = k; worst = z.name; } }
  }
  // 1 unitate de hartă ≈ 0.9 m; mers prin mulțime ~55 m/min
  const meters = Math.round(len * 0.9);
  return { pts, nodes: path, meters, minutes: Math.max(1, Math.round((len + slow) * 0.9 / 55)), crowdedAt: wk > 0.45 ? worst : null };
}

// cel mai apropiat punct de întâlnire față de centrul de greutate al grupului (cu penalizare de aglomerație)
export function bestMeetingPoint(points) {
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  const meets = POIS.filter(p => p.type === 'meet');
  let best, score = Infinity;
  for (const m of meets) {
    const worst = Math.max(...points.map(p => route([p.x, p.y], [m.x, m.y]).minutes));
    const crowdNear = STAGES.reduce((s, st) => s + (Math.hypot(st.x - m.x, st.y - m.y) < 200 ? crowd(st.id) : 0), 0);
    const sc = worst + crowdNear * 3;
    if (sc < score) { score = sc; best = { ...m, worst, center: [cx, cy] }; }
  }
  return best;
}

// ---------- poziția mea ----------
export function setMe(x, y, mode = state.me.mode) {
  state.me = { x: Math.max(20, Math.min(980, x)), y: Math.max(20, Math.min(1380, y)), mode };
  save(); emit('me');
}

let watchId = null;
export function startGps(onErr) {
  if (!('geolocation' in navigator)) { onErr?.('Browserul nu oferă localizare.'); return; }
  if (watchId != null) return;
  watchId = navigator.geolocation.watchPosition(pos => {
    const { latitude, longitude, heading } = pos.coords;
    if (!state.gpsAnchor) state.gpsAnchor = { lat: latitude, lon: longitude, x: state.me.x, y: state.me.y };
    const a = state.gpsAnchor;
    // Proiectăm deplasarea reală (metri) pe harta demo: festivalul e fictiv, așa că poziția ta pornește din punctul curent de pe hartă
    const dy = (latitude - a.lat) * 111320;
    const dx = (longitude - a.lon) * 111320 * Math.cos(latitude * Math.PI / 180);
    setMe(a.x + dx / 0.9, a.y - dy / 0.9, 'gps');
    state.heading = heading;
  }, err => { onErr?.(err.message); }, { enableHighAccuracy: true, maximumAge: 5000 });
}
export function stopGps() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; state.gpsAnchor = null; setMe(state.me.x, state.me.y, 'demo'); }

// ---------- notificări ----------
export async function notify(title, body, { tag, urgent } = {}) {
  emit('toast', { title, body, urgent });
  if (!state.consent.notifications || !('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) reg.showNotification(title, { body, tag, icon: '../assets/img/icon-192.png', badge: '../assets/img/icon-192.png' });
    else new Notification(title, { body, tag });
  } catch { /* in-app toast e deja afișat */ }
}

export const nearest = (type, p = state.me) => POIS.filter(x => x.type === type)
  .map(x => ({ ...x, r: route([p.x, p.y], [x.x, x.y]) }))
  .sort((a, b) => a.r.meters - b.r.meters)[0];

export { stageById, artistById };
