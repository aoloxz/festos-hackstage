// Modul de navigare (turn-by-turn) pe harta 2D.
// - instrucțiuni calculate din ruta Dijkstra: „Fă la dreapta la Turnul cu ceas”, distanțe în metri
// - ETA, distanță, ora sosirii după ceasul festivalului, coada de la destinație
// - camera te urmărește; dacă muți harta, apare „Recentrează”
// - recalculează ruta la fiecare pas (GPS real sau atingere pe hartă în modul demo)
// - „Simulează mersul” pentru demo; la sosire, scurtături utile (ex. meniul barului)
import { POIS, STAGES, POI_TYPES } from './data.js';
import { state, save, emit, route, now, fmt, queue } from './store.js';
import { icon } from './art.js';
import { $, esc, toast, haptic, openSheet } from './ui.js';
import { placePhoto } from './places.js';

let ctx = null;   // { map(): map2d, root(): elementul #map, onArrive(dest) }
let nav = null;   // destinația curentă
let sim = 0, followT = 0, arrivedT = 0;

const TXT = { straight: 'Mergi înainte', 'slight-left': 'Ține stânga', 'slight-right': 'Ține dreapta', left: 'Fă la stânga', right: 'Fă la dreapta', uturn: 'Întoarce-te', arrive: 'Ajungi la' };
const LANDMARKS = [
  ...POIS.map(p => ({ name: p.name, x: p.x, y: p.y })),
  ...STAGES.map(s => ({ name: `scena ${s.name}`, x: s.x, y: s.y })),
];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const meters = u => Math.max(5, Math.round(u * 0.9 / 5) * 5);

export const isNav = () => !!nav;
// direcția de mers după rută: spre primul punct aflat la peste ~13 m de tine (0° = nord, în sensul acelor de ceas)
function routeHeading(r) {
  const me = r.pts[0];
  const p = r.pts.find(q => dist(q, me) > 14) || r.pts[r.pts.length - 1];
  return Math.atan2(p[0] - me[0], -(p[1] - me[1])) * 180 / Math.PI;
}
// urmărire ca în Waze: harta se rotește cu direcția de mers și se înclină în perspectivă
function follow(map, r, dur = 450) {
  const h = sim && state.heading != null ? state.heading : routeHeading(r);
  map.setHeading(h);
  map.setRotation(h, { tilt: true });
  map.flyTo(state.me.x, state.me.y, Math.min(map.view.w, 280), dur, 0.04);
}
export function initNav(c) { ctx = c; }

function simplify(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) if (dist(pts[i], out[out.length - 1]) > 12) out.push(pts[i]);
  out.push(pts[pts.length - 1]);
  return out;
}
/** Manevrele de pe rută: unde și în ce direcție schimbi aleea. */
export function maneuvers(pts, dest) {
  pts = simplify(pts);
  const res = [];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc += dist(pts[i - 1], pts[i]);
    if (i === pts.length - 1) { res.push({ type: 'arrive', at: acc, pt: pts[i] }); break; }
    const a1 = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
    const a2 = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
    let d = (a2 - a1) * 180 / Math.PI;
    while (d > 180) d -= 360; while (d < -180) d += 360;
    const ad = Math.abs(d);
    if (ad < 24) continue;
    // ultimii metri de pe alee spre destinație nu sunt o manevră (altfel apare „Întoarce-te” lângă sosire)
    if (i === pts.length - 2 && dist(pts[i], pts[i + 1]) < 40) continue;
    const side = d > 0 ? 'right' : 'left'; // pe ecran y crește în jos: unghi pozitiv = sensul acelor de ceas = dreapta
    const lm = LANDMARKS.filter(l => dist([l.x, l.y], pts[i]) < 58 && dist([l.x, l.y], dest) > 40).sort((a, b) => dist([a.x, a.y], pts[i]) - dist([b.x, b.y], pts[i]))[0];
    res.push({ type: ad > 150 ? 'uturn' : ad < 60 ? `slight-${side}` : side, at: acc, pt: pts[i], lm: lm?.name });
  }
  return res;
}

function ui() { return ctx.root().querySelector('.nav-ui'); }

// poza reală a locului, mică, tot traseul: un reper ca să-l recunoști când ajungi (atingi = mare)
function navPhoto(cls = '') {
  const src = placePhoto(nav);
  return src ? `<button class="nc-photo ${cls}" data-nphoto aria-label="Poza locului: ${esc(nav.name)}"><img src="${src}" alt="" onerror="this.parentNode.remove()"></button>` : '';
}
function bindPhoto(root) {
  const b = root.querySelector('[data-nphoto]'); if (!b) return;
  b.onclick = () => openSheet(`<p class="mute" style="font-size:13px">Așa arată locul unde mergi</p><h2 style="margin:4px 0 12px">${esc(nav?.name || '')}</h2><img class="place-photo-big" src="${placePhoto(nav)}" alt="${esc(nav?.name || '')}">`);
}

export function startNav(dest) {
  stopSim();
  clearTimeout(followT); clearTimeout(arrivedT);
  nav = { ...dest, follow: false, arrived: false };
  ui().innerHTML = '';
  const map = ctx.map();
  ctx.root().classList.add('navigating');
  map.setNav(true);
  map.select(dest.poiId || null);
  const r = route([state.me.x, state.me.y], nav.to);
  // comparăm cu drumul cel mai scurt: dacă ocolim mulțimea, spunem de ce
  const plain = route([state.me.x, state.me.y], nav.to, { avoidCrowd: false });
  nav.note = plain.nodes.join() !== r.nodes.join() && plain.minutes > r.minutes
    ? `Ocolești mulțimea de la ${plain.crowdedAt || 'scenă'} · câștigi ${plain.minutes - r.minutes} min`
    : r.crowdedAt ? `Aglomerat lângă ${r.crowdedAt} · am inclus încetinirea în timp` : '';
  map.showRoute(r, { fit: true });
  render(r);
  haptic(12);
  // întâi vezi tot traseul, apoi camera coboară la tine
  map.setHeading(routeHeading(r));
  followT = setTimeout(() => { if (nav && !nav.arrived) { nav.follow = true; follow(map, route([state.me.x, state.me.y], nav.to), 1000); render(); } }, 2400);
}

export function stopNav() {
  if (!nav) return;
  stopSim();
  clearTimeout(followT); clearTimeout(arrivedT);
  nav = null;
  const map = ctx.map();
  map.clearRoute(); map.setNav(false); map.select(null);
  ctx.root().classList.remove('navigating');
  ui().innerHTML = '';
  state.heading = null;
  map.update();
}

// utilizatorul a schimbat 2D <-> 3D în timpul navigării: mutăm traseul și camera pe harta nouă
export function switchMap(prev) {
  if (!nav || nav.arrived) return;
  prev.clearRoute(); prev.setNav(false); prev.select?.(null);
  const map = ctx.map();
  map.setNav(true); map.select(nav.poiId || null);
  const r = route([state.me.x, state.me.y], nav.to);
  map.setHeading(routeHeading(r));
  map.showRoute(r, { fit: !nav.follow });
  if (nav.follow) follow(map, r, 700);
}

export function onGesture() {
  if (!nav || !nav.follow) return;
  nav.follow = false; nav.panned = true;
  ui().querySelector('.nav-recenter')?.classList.add('on');
}

export function onMove() {
  if (!nav || nav.arrived) return;
  const me = [state.me.x, state.me.y];
  if (dist(me, nav.to) < 26) { arrive(); return; }
  const r = route(me, nav.to);
  const map = ctx.map();
  map.showRoute(r, { fit: false });
  map.setHeading(sim && state.heading != null ? state.heading : routeHeading(r));
  if (nav.follow) follow(map, r, sim ? 0 : 450);
  render(r);
}

function render(r = route([state.me.x, state.me.y], nav.to)) {
  if (!nav) return;
  const steps = maneuvers(r.pts, nav.to);
  const cur = steps[0], next = steps[1];
  const nicon = (t, s) => icon(`nav-${t}`, s);
  const line = s => s.type === 'arrive' ? `Ajungi la ${esc(nav.name)}` : `${TXT[s.type]}${s.lm ? ` la ${esc(s.lm)}` : ''}`;
  const p = nav.poiId ? POIS.find(x => x.id === nav.poiId) : null;
  const q = p ? queue(p) : null;
  const root = ui();
  // scheletul se construiește o singură dată; la fiecare pas actualizăm doar textele (butoanele rămân aceleași)
  if (!root.querySelector('.nav-banner.live')) {
    root.innerHTML = `
      <div class="nav-banner live">
        <div class="nb-main"><span class="nb-ic"></span><div class="grow"><b class="nb-dist"></b><p class="nb-text"></p></div></div>
        <div class="nb-next"></div>
      </div>
      <button class="fab nav-recenter" aria-label="Recentrează">${icon('recenter', 20)}</button>
      <div class="nav-card">
        <div class="row">
          ${navPhoto()}
          <div class="grow">
            <div class="nc-eta"><b></b><span></span></div>
            <p class="nc-dest"><i style="background:${nav.color || '#ff2e97'}"></i>${esc(nav.name)}${nav.sub ? ` <span>· ${esc(nav.sub)}</span>` : ''}</p>
            ${nav.note ? `<p class="nc-note">${icon('squad', 13)}${esc(nav.note)}</p>` : ''}
          </div>
          <div class="nc-q" hidden><b></b><span>coadă</span></div>
        </div>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn small ghost" data-nsim hidden></button>
          <button class="btn small danger" data-nend>Termină</button>
        </div>
      </div>`;
    root.querySelector('[data-nend]').onclick = () => { stopNav(); haptic(10); };
    bindPhoto(root);
    root.querySelector('[data-nsim]').onclick = toggleSim;
    root.querySelector('.nav-recenter').onclick = () => {
      nav.follow = true; nav.panned = false; root.querySelector('.nav-recenter').classList.remove('on');
      follow(ctx.map(), route([state.me.x, state.me.y], nav.to), 700);
    };
  }
  const set = (sel, html) => { const n = root.querySelector(sel); if (n.innerHTML !== html) n.innerHTML = html; };
  const ck = `${cur.type}`;
  if (root.querySelector('.nb-ic').dataset.k !== ck) { root.querySelector('.nb-ic').dataset.k = ck; set('.nb-ic', nicon(cur.type, 34)); }
  set('.nb-dist', `${meters(cur.at)} m`);
  set('.nb-text', line(cur));
  const nx = root.querySelector('.nb-next');
  nx.hidden = !next;
  if (next) set('.nb-next', `Apoi ${nicon(next.type, 16)} <span>${next.type === 'arrive' ? 'ajungi la destinație' : line(next).toLowerCase()}</span>`);
  set('.nc-eta b', `${r.minutes} min`);
  set('.nc-eta span', `${r.meters} m · sosire ${fmt(now() + r.minutes)}`);
  const qe = root.querySelector('.nc-q'); qe.hidden = !q;
  if (q) { const b = qe.querySelector('b'); b.className = `q-${q.min <= 5 ? 'low' : q.min <= 12 ? 'mid' : 'high'}`; b.textContent = `${q.min}′`; }
  const sb = root.querySelector('[data-nsim]');
  sb.hidden = state.me.mode !== 'demo';
  set('[data-nsim]', `${icon('walk', 16)}${sim ? 'Oprește' : 'Parcurge traseul'}`);
  root.querySelector('.nav-recenter').classList.toggle("on", !!nav.panned && !nav.follow);
}

function arrive() {
  stopSim();
  nav.arrived = true;
  haptic([30, 40, 60]);
  const map = ctx.map();
  map.clearRoute();
  map.setRotation(0, { tilt: false });
  map.flyTo(nav.to[0], nav.to[1], 340, 900, -0.05);
  const p = nav.poiId ? POIS.find(x => x.id === nav.poiId) : null;
  const extra = ctx.arrivalActions?.(nav, p) || [];
  ui().innerHTML = `
    <div class="nav-banner arrived">
      <div class="nb-main">${navPhoto('arr') || `<span class="nb-ic ok">${icon('check', 30)}</span>`}
        <div class="grow"><b class="nb-dist">Ai ajuns</b><p class="nb-text">${esc(nav.name)}</p></div></div>
    </div>
    <div class="nav-card">
      ${p && queue(p) ? `<p class="mute" style="font-size:13px;margin-bottom:10px">Coada acum: ${queue(p).min} min. Raportează cât e ca să-i ajuți pe ceilalți.</p>` : ''}
      <div class="btn-row">${extra.map((e, i) => `<button class="btn small${i ? ' ghost' : ''}" data-xa="${i}">${e.icon ? icon(e.icon, 16) : ''}${e.label}</button>`).join('')}<button class="btn small ghost" data-nend>Gata</button></div>
    </div>`;
  ui().querySelectorAll('[data-xa]').forEach(b => b.onclick = () => { const e = extra[+b.dataset.xa]; stopNav(); e.run(); });
  ui().querySelector('[data-nend]').onclick = () => stopNav();
  bindPhoto(ui());
  arrivedT = setTimeout(() => { if (nav?.arrived && !extra.length) stopNav(); }, 6000);
}

// ---------- simulare de mers (demo) ----------
function stopSim() { if (sim) cancelAnimationFrame(sim); sim = 0; }
export function toggleSim() {
  if (sim) { stopSim(); save(); render(); return; }
  if (!nav) return;
  const pts = route([state.me.x, state.me.y], nav.to).pts;
  let i = 1, last = performance.now();
  const speed = 70; // unități de hartă pe secundă (demo accelerat)
  nav.follow = true; nav.panned = false;
  follow(ctx.map(), route([state.me.x, state.me.y], nav.to), 500);
  const step = t => {
    if (!nav || nav.arrived) { sim = 0; return; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    let mv = speed * dt;
    while (mv > 0 && i < pts.length) {
      const [tx, ty] = pts[i];
      const dx = tx - state.me.x, dy = ty - state.me.y, d = Math.hypot(dx, dy);
      if (d > 0.01) state.heading = Math.atan2(dx, -dy) * 180 / Math.PI;
      if (d <= mv) { state.me.x = tx; state.me.y = ty; mv -= d; i++; } else { state.me.x += dx / d * mv; state.me.y += dy / d * mv; mv = 0; }
    }
    emit('me');
    if (i >= pts.length) { sim = 0; save(); return; }
    sim = requestAnimationFrame(step);
  };
  sim = requestAnimationFrame(step);
  render();
}
export function simulate() { if (nav && !sim) setTimeout(toggleSim, 1900); }
