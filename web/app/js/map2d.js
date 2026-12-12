// Harta 2D: SVG vectorial (funcționează 100% offline), pan/zoom cu degetele, scene interactive.
import { MAP_W, MAP_H, STAGES, POIS, POI_TYPES, TREASURES } from './data.js';
import { state, playing, crowd, queue, queueLevel, friends, NODES, EDGES, artistById } from './store.js';
import { portrait, stageLogo, ICONS } from './art.js';

const NS = 'http://www.w3.org/2000/svg';
const FACING = { horizon: 90, dome: 0, dune: 180, lagoon: 215, sunset: 10 };

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}
function html(parent, markup) {
  const g = el('g', {}, parent);
  g.innerHTML = markup;
  return g;
}

const COAST = 'M865 0 C 830 180, 880 300, 845 420 S 905 690, 880 820 S 850 1080, 900 1200 S 935 1340, 925 1400';

export function createMap2D(host, { onStage, onPoi, onFriend, onMe, onBackground }) {
  host.innerHTML = '';
  const svg = el('svg', { class: 'map2d', 'aria-label': 'Harta festivalului', role: 'application' }, host);
  svg.innerHTML = `
  <defs>
    <radialGradient id="heat"><stop offset="0" stop-color="#FF3D7F" stop-opacity=".9"/><stop offset=".45" stop-color="#E22BD0" stop-opacity=".45"/><stop offset="1" stop-color="#5B21F5" stop-opacity="0"/></radialGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#123a7a"/><stop offset="1" stop-color="#071430"/></linearGradient>
    <linearGradient id="land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17113a"/><stop offset="1" stop-color="#120d2e"/></linearGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <pattern id="grain" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#fff" opacity=".05"/><circle cx="4" cy="4" r=".6" fill="#fff" opacity=".04"/></pattern>
    <pattern id="sandp" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#3a2a52"/><circle cx="2" cy="3" r=".8" fill="#6d5480" opacity=".6"/><circle cx="5" cy="6" r=".6" fill="#6d5480" opacity=".5"/></pattern>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="soft"><feGaussianBlur stdDeviation="18"/></filter>
  </defs>`;

  const world = el('g', { class: 'world' }, svg);
  // ---- teren ----
  el('rect', { x: -400, y: -400, width: MAP_W + 800, height: MAP_H + 800, fill: '#0d0926' }, world);
  el('path', { d: `${COAST} L 1400 1400 L 1400 0 Z`, fill: 'url(#sea)' }, world);
  const waves = el('g', { class: 'waves' }, world);
  for (let i = 0; i < 4; i++) el('path', { d: COAST, transform: `translate(${28 + i * 26} 0)`, fill: 'none', stroke: '#5fb4ff', 'stroke-opacity': 0.22 - i * 0.04, 'stroke-width': 2, 'stroke-dasharray': '40 26', style: `animation-delay:${-i * 1.3}s` }, waves);
  el('path', { d: `${COAST} L 1400 1400 L 1400 0 Z`, transform: 'translate(-48 0)', fill: 'url(#sandp)' }, world);
  el('path', { d: `M -400 -400 L 865 -400 L 865 0 ${COAST.slice(9)} L 925 1800 L -400 1800 Z`, transform: 'translate(-48 0)', fill: 'url(#land)' }, world);
  el('rect', { x: -400, y: -400, width: MAP_W + 800, height: MAP_H + 800, fill: 'url(#grain)', 'pointer-events': 'none' }, world);

  // gard incintă
  el('path', { d: 'M 30 140 Q 30 110 60 110 L 800 110 Q 830 110 828 140 L 800 1300 Q 798 1330 770 1330 L 60 1330 Q 30 1330 30 1300 Z', fill: 'none', stroke: '#8B5CF6', 'stroke-opacity': .35, 'stroke-width': 3, 'stroke-dasharray': '2 10', 'stroke-linecap': 'round' }, world);

  // camping
  const camp = el('g', { class: 'camp' }, world);
  el('rect', { x: 45, y: 125, width: 170, height: 230, rx: 26, fill: '#1c1648', stroke: '#2c2466' }, camp);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) {
    const x = 70 + c * 40 + (r % 2) * 12, y = 150 + r * 34;
    el('path', { d: `M${x} ${y + 14} l10 -16 l10 16 z`, fill: ['#8B5CF6', '#E22BD0', '#22D3EE', '#FFB547'][(r + c) % 4], opacity: .55 }, camp);
  }
  el('text', { x: 130, y: 345, class: 'zone-label' }, camp).textContent = 'Camping';

  // copaci
  const trees = el('g', { class: 'trees' }, world);
  const tpos = [[70, 520], [95, 560], [60, 640], [90, 1000], [60, 1080], [110, 1120], [250, 1300], [300, 1290], [600, 150], [650, 160], [380, 170], [340, 140], [560, 1310], [700, 1300], [760, 200]];
  tpos.forEach(([x, y], i) => { el('circle', { cx: x, cy: y, r: 16 + (i % 3) * 4, fill: '#173b3a', opacity: .9 }, trees); el('circle', { cx: x - 4, cy: y - 5, r: 7 + (i % 3) * 2, fill: '#1f5450' }, trees); });
  // iaz lângă Lagoon
  el('path', { d: 'M 560 1010 q 30 -40 80 -20 q 40 20 10 60 q -40 30 -80 10 q -30 -20 -10 -50 z', fill: '#163a78', stroke: '#2b67c7', 'stroke-opacity': .5 }, world);

  // ---- alei ----
  const paths = el('g', { class: 'paths' }, world);
  const pd = EDGES.map(([a, b]) => `M${NODES[a][0]} ${NODES[a][1]} L${NODES[b][0]} ${NODES[b][1]}`).join(' ');
  el('path', { d: pd, stroke: '#1f1950', 'stroke-width': 24, 'stroke-linecap': 'round', fill: 'none' }, paths);
  el('path', { d: pd, stroke: '#2a2365', 'stroke-width': 15, 'stroke-linecap': 'round', fill: 'none' }, paths);
  el('path', { d: pd, stroke: '#ffffff', 'stroke-opacity': .07, 'stroke-width': 1.5, 'stroke-dasharray': '6 10', fill: 'none' }, paths);

  // ---- CrowdPulse heat ----
  const heat = el('g', { class: 'heat', 'data-layer': 'heat', filter: 'url(#soft)' }, world);
  const heatBlobs = STAGES.map(s => {
    const a = (FACING[s.id] * Math.PI) / 180;
    return { s, c: el('circle', { cx: s.x + Math.cos(a) * 85, cy: s.y + Math.sin(a) * 85, r: 60, fill: 'url(#heat)' }, heat) };
  });
  const extraHeat = [[430, 640, 0.6], [470, 1290, 0.5], [640, 330, 0.4]].map(([x, y, k]) => ({ k, c: el('circle', { cx: x, cy: y, r: 60, fill: 'url(#heat)' }, heat) }));

  // ---- rută ----
  const routeG = el('g', { class: 'route' }, world);

  // ---- scene ----
  const stageG = el('g', { class: 'stages', 'data-layer': 'stages' }, world);
  const stageRefs = {};
  for (const s of STAGES) {
    const g = el('g', { class: 'stage', tabindex: 0, role: 'button', 'aria-label': `Scena ${s.name}`, 'data-stage': s.id }, stageG);
    const rot = el('g', { transform: `translate(${s.x} ${s.y}) rotate(${FACING[s.id] - 90})` }, g);
    // fascicule de lumină
    const beams = el('g', { class: 'beams' }, rot);
    [-38, -14, 14, 38].forEach((bx, i) => {
      el('path', { d: `M${bx - 2} 4 L${bx - 24} 175 L${bx + 24} 175 L${bx + 2} 4 Z`, class: 'beam', style: `fill:${i % 2 ? s.color : '#fff'};animation-delay:${-i * 0.7}s;opacity:.13` }, beams);
    });
    // zona publicului
    el('ellipse', { cx: 0, cy: 90, rx: 92, ry: 62, fill: s.color, opacity: .08, stroke: s.color, 'stroke-opacity': .35, 'stroke-dasharray': '3 6' }, rot);
    // platforma
    el('rect', { x: -66, y: -40, width: 132, height: 44, rx: 10, fill: '#0b0820', stroke: s.color, 'stroke-width': 2.5 }, rot);
    el('rect', { x: -54, y: -8, width: 108, height: 8, rx: 4, fill: s.color, filter: 'url(#glow)' }, rot);
    // puls
    el('circle', { cx: s.x, cy: s.y - 18, r: 40, class: 'pulse', fill: 'none', stroke: s.color, 'stroke-width': 3 }, g);
    // emblema
    const logo = html(g, stageLogo(s, 64));
    const lsvg = logo.querySelector('svg'); lsvg.setAttribute('x', s.x - 32); lsvg.setAttribute('y', s.y - 50);
    const name = el('text', { x: s.x, y: s.y + 34, class: 'stage-name' }, g); name.textContent = s.name;
    // chip "live" cu artistul
    const chip = el('g', { class: 'live-chip', transform: `translate(${s.x} ${s.y - 74})` }, g);
    const bg = el('rect', { x: -80, y: -22, width: 160, height: 40, rx: 20, class: 'chip-bg' }, chip);
    const av = html(chip, '');
    const dot = el('circle', { cx: 0, cy: -11, r: 4, class: 'live-dot' }, chip);
    const t1 = el('text', { x: 0, y: -4, class: 'chip-name' }, chip);
    const t2 = el('text', { x: 0, y: 11, class: 'chip-sub' }, chip);
    stageRefs[s.id] = { g, chip, bg, av, dot, t1, t2, last: null };
    const open = () => onStage?.(s.id);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    g._tap = open;
  }

  // ---- puncte de interes ----
  const poiG = el('g', { class: 'pois' }, world);
  const poiRefs = {};
  for (const p of POIS) {
    const t = POI_TYPES[p.type];
    const layer = p.type === 'water' ? 'water' : (p.type === 'food' || p.type === 'bar') ? 'food' : 'services';
    const g = el('g', { class: `poi poi-${p.type}`, 'data-layer': layer, transform: `translate(${p.x} ${p.y})`, tabindex: 0, role: 'button', 'aria-label': p.name }, poiG);
    el('circle', { r: 17, class: 'poi-bg', stroke: t.color }, g);
    const ic = el('g', { transform: 'translate(-10 -10) scale(.84)', stroke: t.color, fill: 'none', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    ic.innerHTML = ICONS[t.icon];
    const lab = el('text', { y: 32, class: 'poi-label' }, g); lab.textContent = p.name;
    let badge = null;
    if (p.q != null) {
      badge = el('g', { class: 'qbadge', 'data-layer': 'queues', transform: 'translate(14 -24)' }, g);
      el('rect', { x: 0, y: -11, width: 44, height: 22, rx: 11 }, badge);
      el('text', { x: 22, y: 4.5 }, badge);
    }
    poiRefs[p.id] = { g, badge };
    g._tap = () => onPoi?.(p.id);
  }

  // ---- treasure hunt ----
  const huntG = el('g', { class: 'hunt', 'data-layer': 'hunt' }, world);

  // ---- prieteni ----
  const friendG = el('g', { class: 'friends', 'data-layer': 'friends' }, world);
  const friendRefs = {};
  // prietenii pot apărea/dispărea (grup real pe server), așa că îi sincronizăm la fiecare update
  function syncFriends() {
    const list = friends(); const ids = new Set(list.map(f => f.id));
    for (const k of Object.keys(friendRefs)) if (!ids.has(k)) { friendRefs[k].remove(); delete friendRefs[k]; }
    for (const f of list) {
      let g = friendRefs[f.id];
      if (!g || g._name !== f.name || g._color !== f.color) {
        g?.remove();
        g = el('g', { class: 'friend', role: 'button', tabindex: 0, 'aria-label': f.name }, friendG);
        el('circle', { r: 22, fill: f.color, opacity: .18, class: 'f-halo' }, g);
        el('circle', { r: 14, fill: '#0b0820', stroke: f.color, 'stroke-width': 3 }, g);
        const tx = el('text', { y: 5, class: 'f-initial', fill: f.color }, g); tx.textContent = (f.name[0] || '?').toUpperCase();
        const lab = el('text', { y: 32, class: 'f-label' }, g); lab.textContent = f.name;
        g._name = f.name; g._color = f.color; g._tap = () => onFriend?.(f.id);
        friendRefs[f.id] = g;
      }
      g.setAttribute('transform', `translate(${f.x} ${f.y})`);
    }
  }
  syncFriends();

  // ---- eu ----
  const meG = el('g', { class: 'me' }, world);
  el('circle', { r: 46, class: 'me-acc' }, meG);
  el('path', { d: 'M0 0 L-22 -60 A 64 64 0 0 1 22 -60 Z', class: 'me-cone' }, meG);
  el('circle', { r: 13, fill: '#fff' }, meG);
  el('circle', { r: 9, fill: '#3B82F6' }, meG);
  meG._tap = () => onMe?.();

  // ================= interacțiune: pan / zoom / tap =================
  const view = { x: 0, y: 0, w: MAP_W, h: MAP_H };
  let aspect = 1;
  function resize() {
    const r = host.getBoundingClientRect();
    aspect = (r.height || 1) / (r.width || 1);
    view.h = view.w * aspect;
    apply();
  }
  function clamp() {
    view.w = Math.max(240, Math.min(1300, view.w));
    view.h = view.w * aspect;
    view.x = Math.max(-250, Math.min(MAP_W + 250 - view.w, view.x));
    view.y = Math.max(-250, Math.min(MAP_H + 250 - view.h, view.y));
  }
  function apply() {
    clamp();
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
    svg.classList.toggle('zoomed', view.w < 560);
    svg.classList.toggle('far', view.w > 900);
  }
  const ptrs = new Map();
  let start = null, moved = 0, anim = null;
  const toWorld = (cx, cy) => { const r = svg.getBoundingClientRect(); return [view.x + (cx - r.left) / r.width * view.w, view.y + (cy - r.top) / r.height * view.h]; };

  svg.addEventListener('pointerdown', e => {
    cancelAnimationFrame(anim);
    svg.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    moved = 0;
    start = { view: { ...view }, ptrs: new Map(ptrs), target: e.target };
  });
  svg.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    const r = svg.getBoundingClientRect();
    const pts = [...ptrs.values()], sp = [...start.ptrs.values()];
    if (pts.length === 1 && sp.length === 1) {
      const dx = pts[0][0] - sp[0][0], dy = pts[0][1] - sp[0][1];
      moved = Math.max(moved, Math.hypot(dx, dy));
      view.x = start.view.x - dx / r.width * start.view.w;
      view.y = start.view.y - dy / r.height * start.view.h;
    } else if (pts.length >= 2 && sp.length >= 2) {
      moved = 99;
      const d0 = Math.hypot(sp[0][0] - sp[1][0], sp[0][1] - sp[1][1]);
      const d1 = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      const k = d0 / Math.max(1, d1);
      const mx0 = (sp[0][0] + sp[1][0]) / 2, my0 = (sp[0][1] + sp[1][1]) / 2;
      const mx1 = (pts[0][0] + pts[1][0]) / 2, my1 = (pts[0][1] + pts[1][1]) / 2;
      const wx = start.view.x + (mx0 - r.left) / r.width * start.view.w;
      const wy = start.view.y + (my0 - r.top) / r.height * start.view.h;
      view.w = start.view.w * k; view.h = view.w * aspect;
      view.x = wx - (mx1 - r.left) / r.width * view.w;
      view.y = wy - (my1 - r.top) / r.height * view.h;
    }
    apply();
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size === 0 && moved < 8 && start) {
      let n = start.target;
      while (n && n !== svg && !n._tap) n = n.parentNode;
      if (n && n._tap) n._tap(); else onBackground?.(toWorld(e.clientX, e.clientY));
    }
    // după pinch, reia pan-ul cu degetul rămas
    if (ptrs.size) start = { view: { ...view }, ptrs: new Map(ptrs), target: null };
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const [wx, wy] = toWorld(e.clientX, e.clientY);
    const k = Math.exp(e.deltaY * 0.0015);
    const r = svg.getBoundingClientRect();
    view.w *= k; view.h = view.w * aspect;
    view.x = wx - (e.clientX - r.left) / r.width * view.w;
    view.y = wy - (e.clientY - r.top) / r.height * view.h;
    apply();
  }, { passive: false });
  svg.addEventListener('dblclick', e => { const [x, y] = toWorld(e.clientX, e.clientY); flyTo(x, y, view.w * 0.6); });

  function flyTo(x, y, w = view.w, dur = 700, offsetY = 0) {
    cancelAnimationFrame(anim);
    const from = { ...view };
    const h = w * aspect;
    const to = { x: x - w / 2, y: y - h / 2 + offsetY * h, w };
    const t0 = performance.now();
    const ease = t => 1 - Math.pow(1 - t, 4);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = now => {
      const t = reduce ? 1 : Math.min(1, (now - t0) / dur), k = ease(t);
      view.w = from.w + (to.w - from.w) * k; view.h = view.w * aspect;
      view.x = from.x + (to.x - from.x) * k; view.y = from.y + (to.y - from.y) * k;
      apply();
      if (t < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  // ================= actualizare live =================
  function update() {
    for (const s of STAGES) {
      const ref = stageRefs[s.id];
      const slot = playing(s.id);
      const key = slot ? slot.artist : 'none';
      if (key !== ref.last) {
        ref.last = key;
        const a = slot ? artistById[slot.artist] : null;
        ref.t1.textContent = a ? a.name : 'Pauză de scenă';
        ref.t2.textContent = a ? 'LIVE acum' : 'urmează în curând';
        const w = Math.max(130, (a ? a.name.length : 15) * 9.5 + 70);
        ref.bg.setAttribute('x', -w / 2); ref.bg.setAttribute('width', w);
        ref.av.innerHTML = a ? portrait(a, { round: true }) : '';
        const ps = ref.av.querySelector('svg');
        if (ps) { ps.setAttribute('x', -w / 2 + 4); ps.setAttribute('y', -18); ps.setAttribute('width', 32); ps.setAttribute('height', 32); }
        const tx = a ? -w / 2 + 44 : -w / 2 + 18;
        ref.t1.setAttribute('x', tx); ref.t2.setAttribute('x', tx);
        ref.dot.setAttribute('cx', w / 2 - 14); ref.dot.setAttribute('cy', 0);
        ref.chip.classList.toggle('idle', !a);
      }
    }
    for (const { s, c } of heatBlobs) { const k = crowd(s.id); c.setAttribute('r', 40 + k * 110); c.setAttribute('opacity', 0.25 + k * 0.75); }
    extraHeat.forEach(({ k, c }, i) => c.setAttribute('r', 40 + (k + Math.sin(Date.now() / 9000 + i) * .15) * 90));
    for (const p of POIS) {
      const ref = poiRefs[p.id];
      if (!ref.badge) continue;
      const q = queue(p);
      ref.badge.querySelector('text').textContent = `${q.min} min`;
      ref.badge.setAttribute('class', `qbadge q-${queueLevel(q.min)}`);
    }
    syncFriends();
    friendG.classList.toggle('off', !state.buddy);
    meG.setAttribute('transform', `translate(${state.me.x} ${state.me.y}) rotate(${state.heading || 0})`);
    meG.classList.toggle('gps', state.me.mode === 'gps');
    // treasure hunt: o zonă aproximativă, nu punctul exact
    const tr = TREASURES.find(t => t.id === state.hunt.active && !state.hunt.found.includes(t.id));
    huntG.innerHTML = '';
    if (tr) {
      const ox = Math.sin(tr.x) * 40, oy = Math.cos(tr.y) * 40;
      el('circle', { cx: tr.x + ox, cy: tr.y + oy, r: 95, class: 'hunt-zone' }, huntG);
      const t = el('text', { x: tr.x + ox, y: tr.y + oy - 100, class: 'hunt-label' }, huntG); t.textContent = 'Zona comorii';
    }
  }

  function showRoute(r, color = '#fff') {
    routeG.innerHTML = '';
    const d = r.pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ');
    el('path', { d, class: 'route-under' }, routeG);
    el('path', { d, class: 'route-line', style: `stroke:${color}` }, routeG);
    const end = r.pts[r.pts.length - 1];
    el('circle', { cx: end[0], cy: end[1], r: 10, class: 'route-end', style: `stroke:${color}` }, routeG);
    const xs = r.pts.map(p => p[0]), ys = r.pts.map(p => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const w = Math.max(420, (Math.max(...xs) - Math.min(...xs)) + 200, ((Math.max(...ys) - Math.min(...ys)) + 260) / aspect);
    flyTo(cx, cy, w, 800, 0.12);
  }
  function clearRoute() { routeG.innerHTML = ''; }
  function setLayer(name, on) { svg.classList.toggle(`hide-${name}`, !on); }

  new ResizeObserver(resize).observe(host);
  resize();
  view.w = 700; view.h = view.w * aspect; view.x = 470 - 350; view.y = 690 - view.h / 2; apply();
  update();
  return { update, flyTo, showRoute, clearRoute, setLayer, get view() { return view; } };
}
