// Harta 2D în stilul Apple Maps (mod întunecat): SVG vectorial, 100% offline.
// - teren, alei, iarbă, plajă, mare; clădiri pseudo-3D (extrudate) pentru fiecare tip de locație
// - pini cu mărime constantă pe ecran, oricât de mult faci zoom; clădirile cresc/scad cu zoom-ul
// - nivel de detaliu (LOD): mese, umbrele, cabine și etichete apar doar de aproape
// - traseu de navigare în stilul GTA 6 (panglică roz cu margine luminoasă)
import { MAP_W, MAP_H, STAGES, POIS, POI_TYPES, TREASURES, FACING } from './data.js';
import { state, playing, crowd, queue, queueLevel, friends, friendFresh, friendsShown, NODES, EDGES, artistById } from './store.js';
import { portrait, stageLogo, ICONS, LOGO_SIZE, artistPhoto } from './art.js';
import { decor } from './decor.js';
import { heatCanvas, HEAT_BOX } from './heatmap.js';

const NS = 'http://www.w3.org/2000/svg';
// geometria comună cu harta 3D (aceleași forme, ca cele două hărți să arate la fel)
export const FENCE = 'M 30 140 Q 30 110 60 110 L 800 110 Q 830 110 828 140 L 800 1300 Q 798 1330 770 1330 L 60 1330 Q 30 1330 30 1300 Z';
export const LAWNS = [
    'M38 455 Q 125 440 158 515 Q 182 600 146 690 Q 115 748 38 752 Z',
    'M38 950 Q 135 938 158 1035 Q 166 1130 104 1172 Q 66 1188 38 1184 Z',
    'M300 116 Q 440 112 655 116 Q 700 142 668 184 Q 560 208 420 198 Q 322 192 300 150 Z',
    'M190 1268 Q 300 1250 560 1276 Q 720 1266 792 1296 L 790 1324 L 190 1324 Z',
    'M690 1150 Q 760 1140 790 1170 L 788 1240 Q 740 1260 700 1236 Q 672 1200 690 1150 Z',
  ];
export const POND = 'M 560 1010 q 30 -40 80 -20 q 40 20 10 60 q -40 30 -80 10 q -30 -20 -10 -50 z';
export const PLAZAS = [[450, 790, 46], [460, 620, 30], [470, 1300, 34], [690, 990, 26]];
export const TREES = [[70, 520], [95, 560], [60, 640], [118, 610], [90, 1000], [60, 1080], [110, 1120], [70, 1150], [250, 1300], [300, 1290], [345, 1298], [600, 150], [650, 160], [380, 170], [340, 140], [440, 150], [520, 160], [560, 1310], [700, 1300], [760, 200], [740, 1180], [770, 1215], [712, 1210], [52, 860], [60, 940], [400, 1306], [620, 1296]];
export const COAST = 'M865 0 C 830 180, 880 300, 845 420 S 905 690, 880 820 S 850 1080, 900 1200 S 935 1340, 925 1400';
export const MAJOR = new Set(['n1-n2', 'n2-n3', 'n3-n4', 'n4-n5', 'n5-n6', 'n6-n7']);

// paleta: gri închis ca Apple Maps noaptea, culorile categoriilor apar doar în pini și accente
const C = {
  out: '#18181a', ground: '#212124', grass: '#1d2a22', grass2: '#213027', sand: '#35302a',
  path: '#3b3b3f', pathCase: '#2b2b2f', plaza: '#3a3a3e',
  roof: '#3e3e43', wall: '#36363a', deck: '#2f2b27',
};

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

// ---------------- geometrie pentru clădiri ----------------
// Camera „privește” dinspre sud, ușor de la est: acoperișul se mută în sus și puțin la stânga.
const OFF = [-0.2, -0.52];
const f1 = v => Math.round(v * 10) / 10;
const P = pts => 'M' + pts.map(p => `${f1(p[0])} ${f1(p[1])}`).join(' L') + ' Z';
function hexRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
function shade(hex, k) { const [r, g, b] = hexRgb(hex); const c = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${c(r)},${c(g)},${c(b)})`; }
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
function box(cx, cy, w, h, rot = 0) {
  const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
}
function ring(cx, cy, r, n = 18) { return Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * Math.PI * 2) * r, cy + Math.sin(i / n * Math.PI * 2) * r]); }
const lift = (pts, z) => pts.map(([x, y]) => [x + OFF[0] * z, y + OFF[1] * z]);
const up = (p, z) => [p[0] + OFF[0] * z, p[1] + OFF[1] * z];

/** Extrudează un poligon convex: umbră, pereții vizibili (umbriți după orientare), acoperiș.
 *  Întoarce grupul și un sub-grup „roofG” deja mutat la înălțimea acoperișului, pentru detalii. */
function extrude(parent, base, ht, o = {}) {
  const z0 = o.z0 || 0;
  const g = el('g', { class: o.cls || 'bld' }, parent);
  const b = lift(base, z0), top = lift(base, z0 + ht);
  if (o.shadow !== false && !z0) el('path', { d: P(hull([...base, ...base.map(([x, y]) => [x + ht * 0.34 + 1, y + ht * 0.2 + 1])])), class: 'b-shadow' }, g);
  const cx = base.reduce((s, p) => s + p[0], 0) / base.length, cy = base.reduce((s, p) => s + p[1], 0) / base.length;
  const wall = o.wall || C.wall;
  for (let i = 0; i < b.length; i++) {
    const a = b[i], c = b[(i + 1) % b.length];
    let nx = c[1] - a[1], ny = -(c[0] - a[0]);
    const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
    const mx = (base[i][0] + base[(i + 1) % b.length][0]) / 2 - cx, my = (base[i][1] + base[(i + 1) % b.length][1]) / 2 - cy;
    if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
    if (nx * OFF[0] + ny * OFF[1] >= -0.02) continue; // fața nu se vede
    const k = 0.62 + 0.26 * Math.max(0, ny) - 0.06 * Math.max(0, nx);
    el('path', { d: P([a, c, top[(i + 1) % b.length], top[i]]), fill: o.faceFill?.(nx, ny) || shade(wall, k / 0.8) }, g);
  }
  el('path', { d: P(top), fill: o.roof || C.roof, class: 'b-roof' }, g);
  const dz = z0 + ht;
  const roofG = el('g', { transform: `translate(${f1(OFF[0] * dz)} ${f1(OFF[1] * dz)})` }, g);
  return { g, roofG, top };
}

// Zona comorii: un medalion ornamental în stil maur (inspirat de arcadele aurii cu filigran),
// în loc de un cerc punctat: inele aurii, o bandă de arce polilobate, stele cu 8 colțuri,
// o rozetă geometrică (girih) estompată în centru și o gemă care strălucește.
function star8(cx, cy, R, r) {
  const pts = [];
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 - Math.PI / 2, q = i % 2 ? r : R; pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
  return P(pts);
}
function treasureZone(parent, cx, cy, R) {
  const g = el('g', { class: 'tz' }, parent);
  el('circle', { cx, cy, r: R + 10, fill: 'url(#tzglow)' }, g);
  el('circle', { cx, cy, r: R, class: 'tz-ring' }, g);
  el('circle', { cx, cy, r: R - 5, class: 'tz-ring thin' }, g);
  // banda de arce polilobate (ca arcadele maure), se rotește încet
  const spin = el('g', { class: 'tz-spin', style: `transform-origin:${f1(cx)}px ${f1(cy)}px` }, g);
  const n = 18, r0 = R - 17;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, am = (a0 + a1) / 2;
    const p0 = [cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0], p1 = [cx + Math.cos(a1) * r0, cy + Math.sin(a1) * r0];
    const tip = [cx + Math.cos(am) * (R - 7), cy + Math.sin(am) * (R - 7)];
    // arc în acoladă (ogee): două curbe care se întâlnesc într-un vârf ascuțit
    const c0 = [cx + Math.cos(a0 + 0.04) * (R - 6), cy + Math.sin(a0 + 0.04) * (R - 6)], c1 = [cx + Math.cos(a1 - 0.04) * (R - 6), cy + Math.sin(a1 - 0.04) * (R - 6)];
    d += `${i ? '' : `M${f1(p0[0])} ${f1(p0[1])}`} Q${f1(c0[0])} ${f1(c0[1])} ${f1(tip[0])} ${f1(tip[1])} Q${f1(c1[0])} ${f1(c1[1])} ${f1(p1[0])} ${f1(p1[1])}`;
    const dot = [cx + Math.cos(a0) * (r0 - 4), cy + Math.sin(a0) * (r0 - 4)];
    el('circle', { cx: f1(dot[0]), cy: f1(dot[1]), r: 1.2, class: 'tz-dot' }, spin);
  }
  el('path', { d: d + ' Z', class: 'tz-arches' }, spin);
  el('circle', { cx, cy, r: r0 - 8, class: 'tz-ring thin faint' }, spin);
  // perle pe marginea exterioară
  const pearls = el('g', { class: 'tz-pearls' }, g);
  for (let i = 0; i < 56; i++) { const a = i / 56 * Math.PI * 2; el('circle', { cx: f1(cx + Math.cos(a) * (R + 6)), cy: f1(cy + Math.sin(a) * (R + 6)), r: i % 7 ? .9 : 1.6 }, pearls); }
  // stele cu 8 colțuri în punctele cardinale
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; el('path', { d: star8(cx + Math.cos(a) * R, cy + Math.sin(a) * R, i % 2 ? 4.2 : 6.5, i % 2 ? 1.8 : 2.6), class: 'tz-star' }, g); }
  // rozeta girih din centru: două pătrate rotite + stea
  const ros = el('g', { class: 'tz-rosette' }, g);
  el('path', { d: P(box(cx, cy, 44, 44, 0)), class: 'tz-geo' }, ros);
  el('path', { d: P(box(cx, cy, 44, 44, 45)), class: 'tz-geo' }, ros);
  el('path', { d: star8(cx, cy, 20, 9), class: 'tz-geo' }, ros);
  el('circle', { cx, cy, r: 31, class: 'tz-geo' }, ros);
  // gema de sus (ca lampa din arcadă)
  const gy = cy - R;
  el('circle', { cx, cy: gy, r: 11, class: 'tz-gemglow' }, g);
  el('path', { d: `M${cx} ${gy - 8} L${cx + 5} ${gy - 3} L${cx + 5} ${gy + 3} L${cx} ${gy + 8} L${cx - 5} ${gy + 3} L${cx - 5} ${gy - 3} Z`, class: 'tz-gem' }, g);
  el('path', { d: `M${cx} ${gy - 8} L${cx} ${gy + 8} M${cx - 5} ${gy - 3} L${cx + 5} ${gy + 3} M${cx + 5} ${gy - 3} L${cx - 5} ${gy + 3}`, class: 'tz-gemfacet' }, g);
  return g;
}

// Nivelul 2 (vizibile și de departe, mărime medie): intrări, prim ajutor, repere, food court-ul și toaletele principale.
// Restul sunt nivelul 3: de departe doar puncte, iconița și coada apar când te apropii.
const TIER2_TYPES = new Set(['gate', 'medic', 'meet']), TIER2_IDS = new Set(['f1', 't2']);
const tierOf = p => (TIER2_TYPES.has(p.type) || TIER2_IDS.has(p.id) ? 2 : 3);
// conturul festivalului (incintă + plajă) folosit la încadrare și la limitele de pan
const catOf = p => (p.type === 'meet' || p.type === 'gate' ? 'repere' : ['food', 'bar', 'water', 'wc', 'medic'].includes(p.type) ? p.type : 'other');
const BOUNDS = { x0: 30, y0: 100, x1: 905, y1: 1340 };

export function createMap2D(host, { onStage, onPoi, onFriend, onMe, onBackground, onLongPress, onGesture, insets, getMeet }) {
  host.innerHTML = '';
  const svg = el('svg', { class: 'map2d', 'aria-label': 'Harta festivalului', role: 'application' }, host);
  svg.innerHTML = `
  <defs>
    <radialGradient id="heat"><stop offset="0" stop-color="#FF3D7F" stop-opacity=".9"/><stop offset=".45" stop-color="#FF6B3D" stop-opacity=".45"/><stop offset="1" stop-color="#FF9F0A" stop-opacity="0"/></radialGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="1" y2="0"><stop class="sea-a" offset="0" stop-color="#11222f"/><stop class="sea-b" offset=".4" stop-color="#0c1824"/><stop class="sea-c" offset="1" stop-color="#08111a"/></linearGradient>
    <linearGradient id="beamg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <radialGradient id="lighthouse" cx="0" cy=".5" r="1"><stop offset="0" stop-color="#fff6d0" stop-opacity=".55"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></radialGradient>
    <pattern id="sandp" width="7" height="7" patternUnits="userSpaceOnUse"><rect class="t-sand" width="7" height="7" fill="${C.sand}"/><circle class="t-sand-dot" cx="2" cy="3" r=".7" fill="#4b453c" opacity=".55"/><circle class="t-sand-dot" cx="5" cy="6" r=".5" fill="#4b453c" opacity=".45"/></pattern>
    <pattern id="deckp" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#352e27"/><rect width="4" height=".6" fill="#2a241f"/></pattern>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="soft"><feGaussianBlur stdDeviation="18"/></filter>
    <radialGradient id="tzglow"><stop offset=".55" stop-color="#e9c46a" stop-opacity="0"/><stop offset=".92" stop-color="#e9c46a" stop-opacity=".13"/><stop offset="1" stop-color="#e9c46a" stop-opacity="0"/></radialGradient>
    <!-- ziua: construcțiile mai luminoase, ca să nu fie pete închise pe un teren deschis -->
    <filter id="dayb"><feComponentTransfer><feFuncR type="linear" slope="1.75" intercept=".08"/><feFuncG type="linear" slope="1.75" intercept=".08"/><feFuncB type="linear" slope="1.7" intercept=".08"/></feComponentTransfer></filter>
    <!-- decor reutilizat prin <use>: pin, palmier, umbrelă de plajă, barcă -->
    <symbol id="pine" overflow="visible"><ellipse cx="5" cy="5" rx="12" ry="7" fill="#000" opacity=".22" class="tree-s"/><path d="M0 -17 L 11 6 L -11 6 Z" fill="#1f4a32" class="pine-a"/><path d="M0 -24 L 8 -3 L -8 -3 Z" fill="#2b6143" class="pine-b"/><path d="M0 -29 L 5 -14 L -5 -14 Z" fill="#3b7a55" class="pine-c"/></symbol>
    <symbol id="palm" overflow="visible"><ellipse cx="7" cy="6" rx="13" ry="6" fill="#000" opacity=".2" class="tree-s"/><g class="palm-f" fill="#2f7a4c"><path d="M0 0 C 6 -4, 14 -4, 18 2 C 12 0, 6 1, 0 0Z"/><path d="M0 0 C -6 -4, -14 -4, -18 2 C -12 0, -6 1, 0 0Z"/><path d="M0 0 C 3 -7, 3 -14, -1 -18 C 2 -12, 1 -6, 0 0Z"/><path d="M0 0 C 5 5, 7 12, 4 16 C 3 10, 1 5, 0 0Z"/><path d="M0 0 C -5 5, -9 10, -8 15 C -5 9, -2 5, 0 0Z"/></g><circle r="2.6" fill="#6b4f2a"/></symbol>
    <symbol id="umb0" overflow="visible"><rect x="5" y="-2" width="7" height="12" rx="2" fill="#efe6d2" opacity=".8" class="lounger"/><circle r="7.5" fill="#ff5a8a"/><path d="M0 -7.5 V 7.5 M -7.5 0 H 7.5" stroke="#fff" stroke-width="1.3" opacity=".8"/></symbol>
    <symbol id="umb1" overflow="visible"><rect x="5" y="-2" width="7" height="12" rx="2" fill="#efe6d2" opacity=".8" class="lounger"/><circle r="7.5" fill="#22d3ee"/><path d="M0 -7.5 V 7.5 M -7.5 0 H 7.5" stroke="#fff" stroke-width="1.3" opacity=".8"/></symbol>
    <symbol id="umb2" overflow="visible"><rect x="5" y="-2" width="7" height="12" rx="2" fill="#efe6d2" opacity=".8" class="lounger"/><circle r="7.5" fill="#d6ff54"/><path d="M0 -7.5 V 7.5 M -7.5 0 H 7.5" stroke="#fff" stroke-width="1.3" opacity=".8"/></symbol>
    <symbol id="boat" overflow="visible"><path d="M-16 0 Q -14 7 0 7 Q 14 7 18 0 Z" fill="#e8e4dc" class="boat-hull"/><rect x="-6" y="-5" width="11" height="5" rx="1.5" fill="#cfd6df"/><circle cx="-12" cy="2" r="1.6" fill="#ffd27a" class="boat-light"/><circle cx="15" cy="2" r="1.6" fill="#ffd27a" class="boat-light"/></symbol>
    <radialGradient id="nglow"><stop offset="0" stop-color="#ffb347" stop-opacity=".55"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
    <radialGradient id="lampg"><stop offset="0" stop-color="#ffd98a" stop-opacity=".9"/><stop offset=".35" stop-color="#ffb347" stop-opacity=".35"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
    <linearGradient id="arrowg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3da0ff"/><stop offset="1" stop-color="#0060df"/></linearGradient>
  </defs>`;

  const world = el('g', { class: 'world' }, svg);
  const layer = (cls, extra = {}) => el('g', { class: cls, ...extra }, world);

  // ================= teren =================
  const terrain = layer('terrain');
  el('rect', { x: -400, y: -400, width: MAP_W + 800, height: MAP_H + 800, fill: C.out, class: 't-out' }, terrain);
  // incinta festivalului: o zonă puțin mai deschisă, ca un campus în Apple Maps
  el('path', { d: FENCE, fill: C.ground, class: 't-ground' }, terrain);
  el('path', { d: `${COAST} L 1400 1400 L 1400 0 Z`, transform: 'translate(-48 0)', fill: 'url(#sandp)' }, terrain); // plaja
  el('path', { d: `${COAST} L 1400 1400 L 1400 0 Z`, fill: 'url(#sea)' }, terrain);
  el('path', { d: COAST, fill: 'none', stroke: '#1d3a52', 'stroke-width': 3, class: 't-shore' }, terrain); // linia apei
  const waves = el('g', { class: 'waves' }, terrain);
  for (let i = 0; i < 4; i++) el('path', { d: COAST, transform: `translate(${22 + i * 24} 0)`, fill: 'none', stroke: '#7fa7c9', 'stroke-opacity': 0.16 - i * 0.03, 'stroke-width': 1.6, 'stroke-dasharray': '46 30', style: `animation-delay:${-i * 1.3}s` }, waves);

  // spumă pe mal (pe nisip, paralel cu țărmul), ponton și bărci cu luminițe
  const D = decor();
  [6, 14].forEach((dx, i) => el('path', { d: COAST, transform: `translate(${-dx} 0)`, fill: 'none', stroke: '#fff', 'stroke-opacity': i ? .12 : .22, 'stroke-width': i ? 1.2 : 2, 'stroke-dasharray': i ? '18 26' : '60 14', class: 'foam' }, terrain));
  el('rect', { x: D.pier.x, y: D.pier.y - 5, width: D.pier.len, height: 10, rx: 2, fill: 'url(#deckp)', class: 'pier' }, terrain);
  for (let k = 0; k < 5; k++) el('circle', { cx: D.pier.x + 12 + k * 22, cy: D.pier.y + 7, r: 1.6, fill: '#5a4d3f' }, terrain);
  const boatsG = el('g', { class: 'boats' }, terrain);
  D.boats.forEach(b => { el('use', { href: '#boat', transform: `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.r})` }, boatsG); el('circle', { cx: b.x, cy: b.y, r: 22, fill: 'url(#nglow)', class: 'night-glow' }, boatsG); });

  // iarbă
  LAWNS.forEach((d, i) => el('path', { d, fill: i % 2 ? C.grass2 : C.grass, class: i % 2 ? 't-lawn2' : 't-lawn' }, terrain));
  // petice organice pe iarbă (nuanțe mai închise/deschise), decupate pe forma peluzelor
  const lawnClip = el('clipPath', { id: 'lawnclip' }, svg.querySelector('defs'));
  LAWNS.forEach(d => el('path', { d }, lawnClip));
  const patches = el('g', { 'clip-path': 'url(#lawnclip)', class: 'lawn-patches' }, terrain);
  [[110, 600, 60, 34], [80, 1080, 52, 40], [300, 260, 70, 30], [620, 280, 58, 36], [700, 560, 46, 30], [160, 860, 64, 28], [300, 1210, 70, 30], [640, 1200, 60, 34], [560, 160, 50, 24]]
    .forEach(([x, y, rx, ry], i) => el('ellipse', { cx: x, cy: y, rx, ry, transform: `rotate(${(i * 37) % 60 - 30} ${x} ${y})`, class: i % 2 ? 't-patch-l' : 't-patch-d' }, patches));
  // camping (iarbă + parcelă)
  el('rect', { x: 45, y: 125, width: 172, height: 234, rx: 22, fill: C.grass, class: 't-lawn' }, terrain);
  el('rect', { x: 45, y: 125, width: 172, height: 234, rx: 22, fill: 'none', stroke: '#2f4236', 'stroke-width': 1.5, class: 't-camp-edge' }, terrain);
  // iaz lângă Wave Stage
  el('path', { d: POND, fill: '#0f1f2e', stroke: '#1d3a52', 'stroke-width': 2.5, class: 't-pond' }, terrain);

  // gard
  el('path', { d: FENCE, fill: 'none', stroke: '#6b6b70', 'stroke-opacity': .5, 'stroke-width': 1.6, 'stroke-dasharray': '1 6', 'stroke-linecap': 'round', class: 't-fence' }, terrain);

  // ================= alei =================
  const paths = layer('paths');
  const seg = ([a, b]) => `M${NODES[a][0]} ${NODES[a][1]} L${NODES[b][0]} ${NODES[b][1]}`;
  const isMajor = ([a, b]) => MAJOR.has(`${a}-${b}`) || MAJOR.has(`${b}-${a}`);
  const minorD = EDGES.filter(e => !isMajor(e)).map(seg).join(' ');
  const majorD = EDGES.filter(isMajor).map(seg).join(' ');
  el('path', { d: minorD, class: 'p-case', stroke: C.pathCase, 'stroke-width': 42, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }, paths);
  el('path', { d: majorD, class: 'p-case', stroke: C.pathCase, 'stroke-width': 54, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }, paths);
  el('path', { d: minorD, class: 'p-fill', stroke: C.path, 'stroke-width': 34, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }, paths);
  el('path', { d: majorD, class: 'p-major', stroke: '#424247', 'stroke-width': 46, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }, paths);
  // pavaj: linie centrală discretă, doar de aproape
  el('path', { d: majorD, stroke: '#fff', 'stroke-opacity': .06, 'stroke-width': 1, 'stroke-dasharray': '10 12', fill: 'none', class: 'lod-near p-dash' }, paths);
  // piațete în intersecții importante
  PLAZAS.forEach(([x, y, r]) => {
    el('circle', { cx: x, cy: y, r: r + 18, fill: C.pathCase, class: 'pz-case' }, paths);
    el('circle', { cx: x, cy: y, r: r + 13, fill: C.plaza, class: 'pz-fill' }, paths);
    el('circle', { cx: x, cy: y, r: r - 9, fill: 'none', stroke: '#fff', 'stroke-opacity': .05, class: 'lod-near' }, paths);
  });
  // numele aleilor (ca străzile din Apple Maps), doar de aproape
  const streetNames = [
    ['Promenada VYRA', ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'], true],
    ['Aleea Eclipse', ['n9', 'n15']],
    ['Aleea Main', ['n6', 'n18']],
    ['Aleea Solar', ['n11', 'n14']],
    ['Aleea Wave', ['n3', 'n10']],
    ['Aleea Pulse', ['n13', 'n8']],
  ];
  const defs = svg.querySelector('defs');
  streetNames.forEach(([name, ns, rev], i) => {
    let pts = ns.map(k => NODES[k]);
    if (pts[0][0] > pts[pts.length - 1][0] + 4 && !rev) pts = pts.reverse(); // textul curge de la stânga la dreapta
    el('path', { id: `st${i}`, d: 'M' + pts.map(p => p.join(' ')).join(' L') }, defs);
    const t = el('text', { class: 'street-name lod-near', dy: 3.6 }, paths);
    const tp = el('textPath', { href: `#st${i}`, startOffset: '50%', 'text-anchor': 'middle' }, t);
    tp.textContent = name;
  });

  // lumini calde de noapte de-a lungul aleilor principale, la food court și la intrări
  const glowG = el('g', { class: 'night-glow' }, paths);
  D.glows.forEach(g => el('circle', { cx: g.x, cy: g.y, r: g.r, fill: 'url(#nglow)', opacity: .35 }, glowG));

  // ================= CrowdPulse (zonele de public conturate au fost scoase) =================
  const L = (s, lx, ly) => {
    const a = (FACING[s.id] - 90) * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
    return [s.x + lx * c - ly * sn, s.y + lx * sn + ly * c];
  };
  const heat = layer('heat', { 'data-layer': 'heat', filter: 'url(#soft)' });
  const heatBlobs = STAGES.map(s => {
    const a = (FACING[s.id] * Math.PI) / 180;
    return { s, c: el('circle', { cx: s.x + Math.cos(a) * 85, cy: s.y + Math.sin(a) * 85, r: 60, fill: 'url(#heat)' }, heat) };
  });
  const extraHeat = [[430, 640, 0.6], [470, 1290, 0.5], [640, 330, 0.4]].map(([x, y, k]) => ({ k, c: el('circle', { cx: x, cy: y, r: 60, fill: 'url(#heat)' }, heat) }));

  // ================= decor la sol (punți, mese, șezlonguri) =================
  const ground = layer('ground-decor');
  const deck = (x, y, w, h, rx = 6, fill = 'url(#deckp)') => el('rect', { x: x - w / 2, y: y - h / 2, width: w, height: h, rx, fill }, ground);
  const tables = (x0, y0, cols, rows, dx, dy, r = 3.2) => {
    const g = el('g', { class: 'lod-near' }, ground);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = x0 + i * dx, y = y0 + j * dy;
      el('circle', { cx: x, cy: y, r, fill: '#57524c' }, g);
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => el('circle', { cx: x + a * (r + 2.2), cy: y + b * (r + 2.2), r: 1.2, fill: '#6e6862' }, g));
    }
  };

  // umbrele și șezlonguri pe plajă
  const umbG = el('g', { class: 'beach-decor' }, ground);
  D.umbrellas.forEach(u => el('use', { href: `#umb${u.c}`, transform: `translate(${u.x.toFixed(1)} ${u.y.toFixed(1)})` }, umbG));

  // ================= clădiri =================
  const bld = layer('buildings');
  const queueB = []; // [y pentru ordonare, funcție de desen]
  const add = (y, fn) => queueB.push([y, fn]);
  const tapFor = new Map(); // grup clădire -> id POI / scenă

  function truck(x, y, rot, accent, poiId) {
    add(y + 6, g => {
      const b = extrude(g, box(x, y, 24, 11, rot), 8, { roof: '#bdbab3', wall: '#7c7a75' });
      const a = box(x, y + (rot ? 0 : 3.6), rot ? 24 : 24, rot ? 11 : 3.4, rot);
      // copertina în culoarea locației, pe partea din față
      el('path', { d: P(rot ? box(x - 3.8, y, 3.4, 24, 0) : a), fill: accent, opacity: .85 }, b.roofG);
      tapFor.set(b.g, poiId);
    });
  }
  function umbrella(x, y, col = '#d9d3c8', r = 7, z = 10) {
    add(y, g => {
      const c = el('g', { class: 'lod-near' }, g);
      el('circle', { cx: x + 4, cy: y + 3, r, fill: '#000', opacity: .22 }, c);
      el('line', { x1: x, y1: y, x2: up([x, y], z)[0], y2: up([x, y], z)[1], stroke: '#8e8e93', 'stroke-width': .8 }, c);
      const [ux, uy] = up([x, y], z);
      el('circle', { cx: ux, cy: uy, r, fill: col }, c);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; el('line', { x1: ux - Math.cos(a) * r, y1: uy - Math.sin(a) * r, x2: ux + Math.cos(a) * r, y2: uy + Math.sin(a) * r, stroke: '#000', 'stroke-opacity': .18, 'stroke-width': .7 }, c); }
    });
  }

  // spațiu de mâncare generic, desenat în jurul locului: food truck + mese, sau chioșc rotund cu umbrele (cafea, deserturi)
  function foodStall(p) {
    const kiosk = p.menu === 'coffee' || p.menu === 'sweets';
    const accent = { coffee: '#c8a27a', sweets: '#ff8fb1', wok: '#ff5a3c', langos: '#ffd36b' }[p.menu] || POI_TYPES.food.color;
    deck(p.x, p.y + 10, 70, 50, 10);
    if (kiosk) {
      add(p.y + 4, g => {
        const b = extrude(g, ring(p.x, p.y - 6, 12, 16), 9, { roof: '#4a3f37', wall: '#3a302a' });
        el('circle', { cx: p.x, cy: p.y - 6, r: 12, fill: 'none', stroke: accent, 'stroke-width': 2.2, opacity: .9 }, b.roofG);
        tapFor.set(b.g, p.id);
      });
      [[p.x - 22, p.y + 16], [p.x + 22, p.y + 16], [p.x, p.y + 26]].forEach(([x, y], i) => umbrella(x, y, i % 2 ? accent : '#ece6da', 6.5, 9));
    } else {
      truck(p.x, p.y - 8, 0, accent, p.id);
      tables(p.x - 20, p.y + 12, 4, 2, 13, 13);
    }
  }

  const POI_BUILD = {
    food(p) {
      if (p.id === 'f1') {
        deck(411, 616, 70, 66, 10);
        tables(390, 618, 4, 2, 13, 13);
        add(604, g => { const b = extrude(g, box(410, 594, 58, 26), 13, { roof: '#4b4037' }); stripes(b.roofG, box(410, 594, 58, 26), '#5a4c40', 6); tapFor.set(b.g, p.id); });
        truck(392, 647, 0, POI_TYPES.food.color, p.id); truck(422, 649, 0, '#e8e8ed', p.id);
      } else if (p.id === 'f2') {
        deck(812, 560, 34, 80, 8, '#3a342c');
        [530, 558, 586].forEach((y, i) => truck(782, y, 90, i % 2 ? '#e8e8ed' : POI_TYPES.food.color, p.id));
        [[808, 532], [822, 560], [808, 588]].forEach(([x, y]) => umbrella(x, y, '#e6dfd2', 7, 9));
      } else if (p.id !== 'f3') {
        foodStall(p);
      } else {
        deck(590, 1134, 56, 26, 8);
        add(1120, g => {
          const b = extrude(g, box(590, 1106, 50, 28), 13, { roof: '#5a3d31' });
          el('rect', { x: 596, y: 1096, width: 7, height: 7, rx: 1.5, fill: '#2a2a2d', class: 'lod-near' }, b.roofG); // horn
          stripes(b.roofG, box(590, 1106, 50, 28), '#4d342a', 5);
          tapFor.set(b.g, p.id);
        });
        [[572, 1132], [590, 1136], [608, 1132]].forEach(([x, y], i) => umbrella(x, y, i % 2 ? '#c2412d' : '#ece6da', 6.5, 9));
      }
    },
    bar(p) {
      if (p.menu === 'beach') {
        deck(842, 826, 74, 56, 10, 'url(#deckp)');
        add(822, g => {
          const b = extrude(g, ring(838, 810, 19, 14), 10, { roof: '#6a5a40', wall: '#4a3e2e' });
          const rg = el('g', { class: 'lod-near' }, b.roofG);
          for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; el('line', { x1: 838, y1: 810, x2: 838 + Math.cos(a) * 19, y2: 810 + Math.sin(a) * 19, stroke: '#7c6a4c', 'stroke-width': .8 }, rg); }
          tapFor.set(b.g, p.id);
        });
        [[866, 806], [870, 832], [852, 848], [826, 846], [880, 852]].forEach(([x, y], i) => umbrella(x, y, i % 2 ? '#f2ede4' : '#e0b85a', 7, 10));
        const sb = el('g', { class: 'lod-near' }, ground);
        [[892, 800], [896, 818], [900, 836]].forEach(([x, y]) => el('rect', { x, y, width: 12, height: 5, rx: 2, fill: '#cfc8bb', opacity: .8 }, sb));
        return;
      }
      deck(p.x, p.y + 8, 76, 56, 10, '#2c2830');
      tables(p.x - 24, p.y + 26, 4, 1, 16, 0, 2.6);
      add(p.y + 12, g => {
        const base = box(p.x, p.y - 4, 56, 28);
        const b = extrude(g, base, 12, { roof: '#463a4c', wall: '#3a3140' });
        // acoperiș tensionat (membrană în pânze)
        const rg = el('g', { class: 'lod-near' }, b.roofG);
        for (let i = 0; i <= 4; i++) el('line', { x1: p.x - 28 + i * 14, y1: p.y - 18, x2: p.x - 28 + i * 14, y2: p.y + 10, stroke: '#574a5e', 'stroke-width': 1 }, rg);
        el('line', { x1: p.x - 28, y1: p.y - 4, x2: p.x + 28, y2: p.y - 4, stroke: '#5e5066', 'stroke-width': 1.2 }, rg);
        // tejghea luminată în culoarea barului
        el('path', { d: `M${p.x - 24} ${p.y + 9} L${p.x + 24} ${p.y + 9}`, stroke: POI_TYPES.bar.color, 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: .9, filter: 'url(#glow)' }, g);
        tapFor.set(b.g, p.id);
      });
    },
    wc(p) {
      deck(p.x, p.y + 2, 74, 40, 6, '#2b2c30');
      for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
        const x = p.x - 26 + c * 13, y = p.y - 6 + r * 14;
        add(y + 5, g => { const b = extrude(g, box(x, y, 10, 10), 10, { roof: '#4c5a78', wall: '#3a455c' }); el('circle', { cx: x, cy: y, r: 1.6, fill: '#2d3547', class: 'lod-near' }, b.roofG); tapFor.set(b.g, p.id); });
      }
      add(p.y + 20, g => { const b = extrude(g, box(p.x + 34, p.y + 12, 8, 14), 7, { roof: '#9aa3b5' }); tapFor.set(b.g, p.id); }); // chiuvete
    },
    medic(p) {
      add(p.y + 11, g => {
        const b = extrude(g, box(p.x, p.y, 42, 22), 11, { roof: '#d9d9de', wall: '#8e8e93' });
        el('rect', { x: p.x - 2.5, y: p.y - 8, width: 5, height: 16, fill: '#ff453a' }, b.roofG);
        el('rect', { x: p.x - 8, y: p.y - 2.5, width: 16, height: 5, fill: '#ff453a' }, b.roofG);
        tapFor.set(b.g, p.id);
      });
      add(p.y + 16, g => { // ambulanță
        const b = extrude(g, box(p.x + 32, p.y + 11, 18, 9), 7, { roof: '#f2f2f7', wall: '#a1a1a6', cls: 'bld lod-near' });
        el('rect', { x: p.x + 23, y: p.y + 10, width: 18, height: 2, fill: '#ff453a' }, b.roofG);
      });
    },
    water(p) {
      add(p.y + 7, g => {
        const b = extrude(g, ring(p.x, p.y, 8, 14), 8, { roof: '#2b5a6e', wall: '#28414d' });
        el('circle', { cx: p.x, cy: p.y, r: 3.2, fill: '#64d2ff', opacity: .8, class: 'lod-near' }, b.roofG);
        tapFor.set(b.g, p.id);
      });
    },
    merch(p) {
      add(p.y + 11, g => {
        const b = extrude(g, box(p.x, p.y, 58, 22), 11, { roof: '#4a3640', wall: '#3c2c34' });
        const rg = el('g', { class: 'lod-near' }, b.roofG);
        for (let i = 1; i < 12; i++) el('line', { x1: p.x - 29 + i * 4.8, y1: p.y - 11, x2: p.x - 29 + i * 4.8, y2: p.y + 11, stroke: '#3a2a32', 'stroke-width': .9 }, rg);
        tapFor.set(b.g, p.id);
      });
    },
    charge(p) {
      add(p.y + 7, g => {
        const b = extrude(g, box(p.x, p.y, 20, 13), 9, { roof: '#2f4a37', wall: '#26392c' });
        el('rect', { x: p.x - 7, y: p.y - 1.5, width: 14, height: 3, rx: 1.5, fill: '#30d158', class: 'lod-near' }, b.roofG);
        tapFor.set(b.g, p.id);
      });
    },
    gate(p) {
      const rot = p.id === 'g2' ? 0 : 90;
      const ax = rot ? 0 : 1, ay = rot ? 1 : 0;
      const L1 = [p.x - ax * 28, p.y - ay * 28], R1 = [p.x + ax * 28, p.y + ay * 28];
      const lanes = el('g', { class: 'lod-near' }, ground);
      for (let i = -2; i <= 2; i++) el('line', { x1: p.x + ax * i * 9 - ay * 12, y1: p.y + ay * i * 9 - ax * 12, x2: p.x + ax * i * 9 + ay * 12, y2: p.y + ay * i * 9 + ax * 12, stroke: '#7c7c80', 'stroke-width': 1.2 }, lanes);
      add(p.y + 8, g => {
        [L1, R1].forEach(q => { const b = extrude(g, box(q[0], q[1], 8, 8), 26, { roof: '#5a5a5f' }); tapFor.set(b.g, p.id); });
        const beam = extrude(g, box(p.x, p.y, rot ? 4 : 60, rot ? 60 : 4), 6, { roof: '#e5e5ea', wall: '#9a9aa0', z0: 20, shadow: false });
        tapFor.set(beam.g, p.id);
      });
    },
    meet(p) {
      if (p.id === 'mp1') { // turnul cu ceas
        add(p.y + 8, g => {
          const b = extrude(g, box(450, 784, 14, 14), 48, { roof: '#5c5c61', wall: '#4a4a4f' });
          const fc = up([450, 791], 38);
          el('circle', { cx: fc[0], cy: fc[1], r: 4.2, fill: '#f2f2f7' }, g);
          el('path', { d: `M${fc[0]} ${fc[1]} l0 -3 M${fc[0]} ${fc[1]} l2.2 1`, stroke: '#1c1c1e', 'stroke-width': .9, 'stroke-linecap': 'round' }, g);
          tapFor.set(b.g, p.id);
        });
      } else if (p.id === 'mp2') { // roata mare
        add(918, g => {
          const b = extrude(g, box(150, 912, 44, 12), 4, { roof: '#4a4a4f' });
          const c = up([150, 912], 64), R = 30;
          const w = el('g', { class: 'wheel' }, g);
          [[-16, 0], [16, 0]].forEach(([dx]) => el('line', { x1: up([150 + dx, 912], 4)[0], y1: up([150 + dx, 912], 4)[1], x2: c[0], y2: c[1], stroke: '#8e8e93', 'stroke-width': 2 }, w));
          const spin = el('g', { class: 'spin', style: `transform-origin:${f1(c[0])}px ${f1(c[1])}px` }, w);
          el('circle', { cx: c[0], cy: c[1], r: R, fill: 'none', stroke: '#d1d1d6', 'stroke-width': 1.8 }, spin);
          el('circle', { cx: c[0], cy: c[1], r: R - 5, fill: 'none', stroke: '#8e8e93', 'stroke-width': .8 }, spin);
          for (let i = 0; i < 12; i++) {
            const a = i / 12 * Math.PI * 2;
            el('line', { x1: c[0], y1: c[1], x2: c[0] + Math.cos(a) * R, y2: c[1] + Math.sin(a) * R, stroke: '#8e8e93', 'stroke-width': .7 }, spin);
            el('circle', { cx: c[0] + Math.cos(a) * R, cy: c[1] + Math.sin(a) * R, r: 2.6, fill: ['#ff9f0a', '#bf5af2', '#40c8e0', '#ff6482'][i % 4] }, spin);
          }
          el('circle', { cx: c[0], cy: c[1], r: 3, fill: '#e5e5ea' }, w);
          tapFor.set(b.g, p.id); tapFor.set(w, p.id);
        });
      } else if (p.id === 'mp3') { // steagul FestOS
        add(p.y + 4, g => {
          const b = extrude(g, box(p.x, p.y + 2, 10, 10), 3, { roof: '#55555a' });
          const top = up([p.x, p.y + 2], 62);
          el('line', { x1: p.x, y1: p.y + 2, x2: top[0], y2: top[1], stroke: '#d1d1d6', 'stroke-width': 1.6 }, g);
          el('path', { d: `M${top[0]} ${top[1]} q 10 -4 20 0 t 20 0 l 0 14 q -10 -4 -20 0 t -20 0 z`, fill: '#f5f5f7', class: 'flag-cloth' }, g);
          tapFor.set(b.g, p.id);
        });
      } else if (p.id === 'mp4') { // farul
        add(p.y + 9, g => {
          const base = ring(p.x, p.y, 9, 16);
          const parts = [[0, 14, '#ececf0'], [14, 12, '#c0392b'], [26, 12, '#ececf0'], [38, 10, '#c0392b']];
          let first = null;
          parts.forEach(([z0, h, col], i) => { const b = extrude(g, base, h, { z0, roof: col, wall: col === '#c0392b' ? '#a3301f' : '#c8c8cc', shadow: i === 0 }); first ||= b; });
          const lan = extrude(g, ring(p.x, p.y, 6.5, 12), 7, { z0: 48, roof: '#2a2a2d', wall: '#fff3b0' });
          const lc = up([p.x, p.y], 52);
          const beam = el('g', { class: 'lh-beam', style: `transform-origin:${f1(lc[0])}px ${f1(lc[1])}px` }, g);
          el('path', { d: `M${lc[0]} ${lc[1]} L${lc[0] + 230} ${lc[1] - 34} L${lc[0] + 230} ${lc[1] + 34} Z`, fill: 'url(#lighthouse)' }, beam);
          tapFor.set(first.g, p.id); tapFor.set(lan.g, p.id);
        });
      }
    },
  };
  function stripes(parent, base, col, n) {
    const g = el('g', { class: 'lod-near' }, parent);
    const [a, b, , d] = base;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      el('line', { x1: a[0] + (b[0] - a[0]) * t, y1: a[1] + (b[1] - a[1]) * t, x2: d[0] + (b[0] - a[0]) * t, y2: d[1] + (b[1] - a[1]) * t, stroke: col, 'stroke-width': 1.4 }, g);
    }
  }
  for (const p of POIS) POI_BUILD[p.type]?.(p);
  // zone de picnic (decor, fără pin): mese și umbrele în spațiile mari dintre alei, ca festivalul să pară plin
  [[612, 548], [232, 1062]].forEach(([x, y]) => {
    deck(x, y, 74, 54, 12, '#2a2a27');
    tables(x - 24, y - 12, 4, 3, 16, 13);
    [[x - 30, y + 22], [x + 30, y - 22]].forEach(([ux, uy], i) => umbrella(ux, uy, i ? '#d6ff54' : '#ece6da', 7, 9));
  });

  // scenele nu mai au construcție desenată: în locul ei stă logo-ul mare al scenei (vezi pinii scenelor)

  // ---- camping: corturi mici ----
  const TENT = ['#4a4a4f', '#56565b', '#3d4a43', '#4a3f47', '#5a5249', '#3f4656'];
  for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
    const x = 66 + c * 31 + (r % 2) * 9, y = 146 + r * 29;
    if (x > 205) continue;
    add(y + 5, g => {
      const b = extrude(g, box(x, y, 15, 11), 5, { roof: TENT[(r * 3 + c) % TENT.length], cls: 'bld tent' });
      el('line', { x1: x - 7, y1: y, x2: x + 7, y2: y, stroke: '#000', 'stroke-opacity': .25, 'stroke-width': .8, class: 'lod-near' }, b.roofG);
    });
  }
  // ---- copaci (coroane rotunde, umbră spre sud-est) ----
  TREES.forEach(([x, y], i) => add(y + 8, g => {
    const r = 11 + (i % 3) * 3;
    el('circle', { cx: x + 5, cy: y + 4, r, fill: '#000', opacity: .25, class: 'tree-s' }, g);
    el('circle', { cx: x, cy: y, r, fill: '#24372b', class: 'tree-c' }, g);
    el('circle', { cx: x - r * .3, cy: y - r * .3, r: r * .6, fill: '#2c4434', class: 'tree-h' }, g);
  }));

  // pâlcuri de pini și palmieri (simboluri reutilizate, ușoare), stâlpi de lumină pe aleile principale
  D.pines.forEach(t => add(t.y + 6, g => el('use', { href: '#pine', transform: `translate(${t.x.toFixed(1)} ${t.y.toFixed(1)}) scale(${t.s.toFixed(2)})` }, g)));
  D.palms.forEach(t => add(t.y + 6, g => el('use', { href: '#palm', transform: `translate(${t.x.toFixed(1)} ${t.y.toFixed(1)}) rotate(${(t.r * 57).toFixed(0)}) scale(${t.s.toFixed(2)})` }, g)));
  D.lamps.forEach(l => add(l.y + 2, g => {
    el('circle', { cx: l.x, cy: l.y, r: 16, fill: 'url(#lampg)', class: 'lamp-glow' }, g);
    el('circle', { cx: l.x, cy: l.y, r: 2.4, class: 'lamp' }, g);
  }));

  queueB.sort((a, b) => a[0] - b[0]).forEach(([, fn]) => fn(bld));
  for (const [g, id] of tapFor) {
    g.style.cursor = 'pointer';
    g._tap = () => (id.startsWith('stage:') ? onStage?.(id.slice(6)) : onPoi?.(id));
  }

  // ---- etichete de zonă ----
  // filtrul „Densitate”: harta termică, peste teren și decor, sub logo-uri, pini, etichete și prieteni
  const densG = layer('density-layer');
  const densImg = el('image', { x: HEAT_BOX.x0, y: HEAT_BOX.y0, width: HEAT_BOX.x1 - HEAT_BOX.x0, height: HEAT_BOX.y1 - HEAT_BOX.y0, preserveAspectRatio: 'none' }, densG);
  function setDensity(on, fresh = false) {
    svg.classList.toggle('density-on', !!on);
    if (on && fresh) densImg.setAttribute('href', heatCanvas.toDataURL());
  }
  const areaG = layer('area-labels');
  const areaDefs = [[131, 116, 'CAMPING', 0, ''], [842, 960, 'PLAJA', -84, ''], [955, 640, 'MAREA', 90, 'sea-label'], [92, 600, 'PARC', 0, 'park-label']];

  // ================= traseu (stil GTA 6) =================
  const routeG = layer('route');
  // ================= comoara =================
  const huntG = layer('hunt', { 'data-layer': 'hunt' });
  // ================= poziția mea (precizia e în metri reali, deci nu se scalează) =================
  const accG = layer('me-acc-layer');
  const meAcc = el('circle', { r: 34, class: 'me-acc' }, accG);

  // ================= pini (mărime constantă pe ecran) =================
  const pinsG = layer('pins');
  const scaled = []; // grupuri interioare care primesc scale(k)
  const pinWrap = (parent, x, y, attrs = {}) => {
    const outer = el('g', { ...attrs, transform: `translate(${x} ${y})` }, parent);
    const inner = el('g', { class: 'pin' }, outer);
    scaled.push(inner);
    return { outer, inner };
  };
  // CAMPING / PLAJA / MAREA / PARC: 12 px pe ecran la orice zoom, cu contur pentru contrast
  for (const [x, y, t, r, cls] of areaDefs) {
    const { inner } = pinWrap(areaG, x, y, { class: `area ${cls}` });
    const tx = el('text', { class: `area-label ${cls}`, transform: r ? `rotate(${r})` : null }, inner); tx.textContent = t;
  }
  const glyph = (parent, name, size, color = '#fff') => {
    if (name === 'wc') { const t = el('text', { class: 'wc-glyph', y: size * 0.18, 'font-size': size * 0.62, fill: color }, parent); t.textContent = 'WC'; return t; }
    const s = size / 24;
    const g = el('g', { transform: `translate(${-size / 2} ${-size / 2}) scale(${s})`, fill: name === 'medic' ? color : 'none', stroke: name === 'medic' ? 'none' : color, 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, parent);
    g.innerHTML = ICONS[name] || '';
    return g;
  };

  const poiG = el('g', { class: 'pois' }, pinsG);
  const poiRefs = {};
  for (const p of POIS) {
    const t = POI_TYPES[p.type];
    const lay = p.type === 'water' ? 'water' : (p.type === 'food' || p.type === 'bar') ? 'food' : 'services';
    const gname = p.icon || t.icon;
    const { outer, inner } = pinWrap(poiG, p.x, p.y, { class: `poi poi-${p.type} tier${tierOf(p)}`, 'data-layer': lay, tabindex: 0, role: 'button', 'aria-label': p.name });
    const body = el('g', { class: 'pin-body' }, inner);
    el('circle', { r: 12.4, cy: 1.4, fill: '#000', opacity: .45 }, body);
    el('circle', { r: 12, fill: '#fff', opacity: .92 }, body);
    el('circle', { r: 10.8, fill: t.color }, body);
    glyph(el('g', { class: 'pin-glyph' }, body), gname, 13);
    const bal = el('g', { class: 'pin-balloon' }, inner);
    el('path', { d: 'M0 0 C-3 -6 -17 -15 -17 -30 A17 17 0 1 1 17 -30 C17 -15 3 -6 0 0Z', fill: '#000', opacity: .4, transform: 'translate(0 2)' }, bal);
    el('path', { d: 'M0 0 C-3 -6 -17 -15 -17 -30 A17 17 0 1 1 17 -30 C17 -15 3 -6 0 0Z', fill: t.color, stroke: '#fff', 'stroke-width': 1.6 }, bal);
    glyph(el('g', { transform: 'translate(0 -30)' }, bal), gname, 19);
    el('circle', { r: 3, fill: '#fff', stroke: t.color, 'stroke-width': 1.5 }, bal);
    // eticheta: pastilă închisă semitransparentă (frosted), text alb, cu un punct în culoarea categoriei
    const lab = el('g', { class: 'poi-label' }, inner);
    const labBg = el('rect', { y: 17, height: 18, rx: 9, class: 'pl-bg' }, lab);
    const labDot = el('circle', { cy: 26, r: 3, fill: t.color }, lab);
    const labTx = el('text', { y: 29.6, class: 'pl-tx' }, lab); labTx.textContent = p.name;
    let badge = null;
    if (p.q != null) {
      badge = el('g', { class: 'qbadge', 'data-layer': 'queues', transform: 'translate(7 -18)' }, inner);
      el('rect', { x: 0, y: -8, width: 36, height: 16, rx: 8 }, badge);
      el('text', { x: 18, y: 3.6 }, badge);
    }
    poiRefs[p.id] = { g: outer, badge, lab, labBg, labDot, labTx, tier: tierOf(p), p, lw: 0, layer: lay };
    outer._tap = () => onPoi?.(p.id);
    outer.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPoi?.(p.id); } });
  }

  // ---- scene: emblema ca pin + chip cu artistul live ----
  const stageG = el('g', { class: 'stages', 'data-layer': 'stages' }, pinsG);
  const stageRefs = {};
  for (const s of STAGES) {
    const pos = L(s, 0, -22); // unde stătea scena
    const { outer: g, inner } = pinWrap(stageG, f1(pos[0]), f1(pos[1]), { class: 'stage', tabindex: 0, role: 'button', 'aria-label': `Scena ${s.name}`, 'data-stage': s.id });
    // logo-ul VYRA al scenei, mare, în locul construcției; mărimea se ajustează la zoom (applyStageLogos)
    const [lw, lh] = LOGO_SIZE[s.logo] || [640, 320], W = 100, Hh = W * lh / lw;
    const pulse = el('circle', { r: 30, class: 'pulse', fill: 'none', stroke: s.color, 'stroke-width': 2.5 }, inner);
    const logoG = el('g', {}, inner);
    el('ellipse', { rx: W / 2, ry: Hh / 2, cy: 3, fill: '#000', opacity: .45, filter: 'url(#glow)' }, logoG);
    const logo = el('g', {}, logoG); logo.innerHTML = stageLogo(s, W);
    const lsvg = logo.querySelector('svg'); lsvg.setAttribute('x', -W / 2); lsvg.setAttribute('y', -Hh / 2);
    const name = el('text', { y: Hh / 2 + 13, class: 'stage-name' }, inner); name.textContent = s.name;
    // de departe: un rând compact sub logo („● LIVE · Artist”); de aproape: chipul cu poza, încadrat în ecran
    const mini = el('g', { class: 'live-mini' }, inner);
    const miniBg = el('rect', { y: -9, height: 18, rx: 9, class: 'lm-bg' }, mini);
    const miniDot = el('circle', { cy: 0, r: 3, class: 'live-dot' }, mini);
    const miniTx = el('text', { y: 3.6, class: 'lm-tx' }, mini);
    const chip = el('g', { class: 'live-chip', transform: `translate(0 ${-Hh / 2 - 20})` }, inner);
    const bg = el('rect', { x: -60, y: -15, width: 120, height: 30, rx: 15, class: 'chip-bg' }, chip);
    const av = el('g', {}, chip);
    const dot = el('circle', { cx: 0, cy: 0, r: 3.2, class: 'live-dot' }, chip);
    const t1 = el('text', { x: 0, y: -1.5, class: 'chip-name' }, chip);
    const t2 = el('text', { x: 0, y: 9.5, class: 'chip-sub' }, chip);
    // cerculețul cu poza artistului LIVE, ca un badge în colțul din dreapta sus al logo-ului (vizibil la orice zoom)
    const ava = el('g', { class: 'live-ava hidden' }, inner);
    const avaIn = el('g', {}, ava);
    const clipId = `lava-${s.id}`;
    el('circle', { r: 16.5, class: 'la-ring', fill: s.color }, avaIn);
    const cp = el('clipPath', { id: clipId }, avaIn); el('circle', { r: 14.5 }, cp);
    el('circle', { r: 14.5, fill: s.color2 || s.color }, avaIn);
    const avaTx = el('text', { y: 4.5, class: 'la-tx' }, avaIn);
    const avaImg = el('image', { x: -14.5, y: -14.5, width: 29, height: 29, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${clipId})` }, avaIn);
    el('circle', { cx: 11, cy: 11, r: 4.4, class: 'la-dot' }, avaIn);
    stageRefs[s.id] = { g, chip, bg, av, dot, t1, t2, last: null, logoG, pulse, name, W, Hh, mini, miniBg, miniDot, miniTx, s, pos, cw: 120, mw: 80, px: 120, chipDx: 0, chipBelow: false, ava, avaIn, avaImg, avaTx };
    const open = () => onStage?.(s.id);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    g._tap = open;
  }

  // ---- prieteni ----
  const friendG = el('g', { class: 'friends', 'data-layer': 'friends' }, pinsG);
  const friendRefs = {};
  function syncFriends() {
    const list = friends(); const ids = new Set(list.map(f => f.id));
    for (const k of Object.keys(friendRefs)) if (!ids.has(k)) { const i = scaled.indexOf(friendRefs[k]._inner); if (i >= 0) scaled.splice(i, 1); friendRefs[k].remove(); delete friendRefs[k]; }
    for (const f of list) {
      let g = friendRefs[f.id];
      const fr = friendFresh(f);
      if (!g || g._name !== f.name || g._color !== f.color || g._photo !== (f.photo || '')) {
        if (g) { const i = scaled.indexOf(g._inner); if (i >= 0) scaled.splice(i, 1); g.remove(); }
        const w = pinWrap(friendG, f.x, f.y, { class: 'friend', role: 'button', tabindex: 0, 'aria-label': `${f.name}, prieten` });
        g = w.outer; g._inner = w.inner; w.inner.setAttribute('transform', `${rot ? `rotate(${rot.toFixed(2)}) ` : ''}scale(${kNow.toFixed(4)})`);
        // avatar social mare: halou pulsant, poză decupată circular (sau inițiala pe culoarea lui), ramă, bulină de status, pastilă cu prenumele
        el('circle', { r: 25, fill: f.color, class: 'f-halo' }, w.inner);
        el('circle', { r: 18.5, cy: 2, fill: '#000', opacity: .5 }, w.inner);
        el('circle', { r: 18.5, fill: f.color, class: 'f-ring' }, w.inner);
        const cid = `fclip-${String(f.id).replace(/[^\w-]/g, '')}`;
        const cp = el('clipPath', { id: cid }, w.inner); el('circle', { r: 16 }, cp);
        if (f.photo) el('image', { href: f.photo, x: -16, y: -16, width: 32, height: 32, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${cid})` }, w.inner);
        else { el('circle', { r: 16, fill: f.color, class: 'f-fill' }, w.inner); const tx = el('text', { y: 6, class: 'f-initial' }, w.inner); tx.textContent = (f.name[0] || '?').toUpperCase(); }
        g._dot = el('circle', { cx: 12.5, cy: 12.5, r: 5, class: 'f-dot' }, w.inner);
        const lab = el('g', { class: 'f-pill' }, w.inner);
        const bg = el('rect', { y: 23, height: 18, rx: 9, stroke: f.color }, lab);
        const lt = el('text', { y: 35.6, class: 'f-label' }, lab); lt.textContent = f.name;
        const lw = (lt.getComputedTextLength?.() || f.name.length * 6.5) + 16;
        bg.setAttribute('x', -lw / 2); bg.setAttribute('width', lw);
        g._name = f.name; g._color = f.color; g._photo = f.photo || ''; g._tap = () => onFriend?.(f.id);
        friendRefs[f.id] = g;
      }
      g.setAttribute('class', `friend fresh-${fr}`);
      g.setAttribute('transform', `translate(${f.x} ${f.y})`);
    }
  }

  // ---- punctul de întâlnire al grupului: steguleț distinct, în culoarea grupului ----
  const meetW = pinWrap(pinsG, -999, -999, { class: 'meet-flag', role: 'button', tabindex: 0, 'aria-label': 'Punct de întâlnire' });
  el('ellipse', { rx: 7, ry: 2.6, fill: '#000', opacity: .45 }, meetW.inner);
  el('path', { d: 'M0 0 V-34', stroke: '#fff', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, meetW.inner);
  const meetCloth = el('path', { d: 'M1 -34 q 9 -4 18 0 t 18 0 v 14 q -9 -4 -18 0 t -18 0 z', class: 'mf-cloth', stroke: '#0b0612', 'stroke-width': 1.2 }, meetW.inner);
  const meetLab = el('g', { class: 'mf-label' }, meetW.inner);
  const meetBg = el('rect', { y: 6, height: 20, rx: 10, class: 'pl-bg' }, meetLab);
  const meetTx = el('text', { y: 19.6, class: 'pl-tx', 'text-anchor': 'middle' }, meetLab);
  let meetKey = '';
  function syncMeet() {
    const m = getMeet?.();
    const key = m ? `${m.x},${m.y},${m.name},${m.time},${m.color}` : '';
    if (key === meetKey) return; meetKey = key;
    if (!m || m.x == null) { meetW.outer.setAttribute('transform', 'translate(-999 -999)'); return; }
    meetW.outer.setAttribute('transform', `translate(${m.x} ${m.y})`);
    meetCloth.setAttribute('fill', m.color || '#D6FF54');
    meetTx.textContent = `${m.name}${m.time ? ` · ${m.time}` : ''}`;
    const w = (meetTx.getComputedTextLength?.() || meetTx.textContent.length * 6) + 22;
    meetBg.setAttribute('x', -w / 2); meetBg.setAttribute('width', w);
    meetW.outer._tap = () => m.onTap?.();
  }

  // ---- destinația navigării (waypoint stil GTA) ----
  const destW = pinWrap(pinsG, -999, -999, { class: 'nav-dest' });
  el('circle', { r: 16, class: 'dest-pulse' }, destW.inner);
  el('circle', { r: 11, cy: 1.5, fill: '#000', opacity: .45 }, destW.inner);
  el('circle', { r: 10, fill: '#FF2E97', stroke: '#fff', 'stroke-width': 2.5 }, destW.inner);
  el('circle', { r: 3, fill: '#fff' }, destW.inner);

  // ---- eu ----
  const meW = pinWrap(pinsG, state.me.x, state.me.y, { class: 'me' });
  const meG = meW.outer;
  const meRot = el('g', {}, meW.inner);
  el('path', { d: 'M0 0 L-15 -42 A 45 45 0 0 1 15 -42 Z', class: 'me-cone' }, meRot);
  const dotG = el('g', { class: 'me-dot' }, meW.inner);
  el('circle', { r: 11, cy: 1.5, fill: '#000', opacity: .4 }, dotG);
  el('circle', { r: 10.5, fill: '#fff' }, dotG);
  el('circle', { r: 7.5, fill: '#0A84FF' }, dotG);
  // săgeata de navigare (ca în Waze): apare doar în modul navigare și arată direcția de mers
  const arrowG = el('g', { class: 'me-arrow' }, meRot);
  el('ellipse', { cx: 0, cy: 6, rx: 17, ry: 7, fill: '#000', opacity: .35 }, arrowG);
  el('path', { d: 'M0 -21 L15.5 15 Q0 7.5 -15.5 15 Z', fill: '#fff', stroke: '#fff', 'stroke-width': 5, 'stroke-linejoin': 'round' }, arrowG);
  el('path', { d: 'M0 -21 L15.5 15 Q0 7.5 -15.5 15 Z', fill: 'url(#arrowg)' }, arrowG);
  el('path', { d: 'M0 -21 L0 9.5 Q-7.5 11.5 -15.5 15 Z', fill: '#fff', opacity: .18 }, arrowG);
  meG._tap = () => onMe?.();

  // scara (ca în Apple Maps, apare cât faci zoom)
  const scaleBar = document.createElement('div');
  scaleBar.className = 'scale-bar';
  scaleBar.innerHTML = '<i></i><span></span>';
  host.appendChild(scaleBar);
  let scaleT = 0;

  // ================= interacțiune: pan / zoom / tap =================
  const view = { x: 0, y: 0, w: MAP_W, h: MAP_H };
  let aspect = 1, hostW = 390, kNow = 1, lastW = 0, userZoomed = false, huntLabel = null, rot = 0, pivot = [0, 0], navHeading = null;
  function resize() {
    const r = host.getBoundingClientRect();
    hostW = r.width || 390;
    aspect = (r.height || 1) / (r.width || 1);
    view.h = view.w * aspect;
    apply(true);
  }
  // ---- încadrare și limite ----
  // zona utilă = ecranul minus bara de căutare (sus) și cardurile + bara de tab-uri (jos)
  let ins = { top: 0, bottom: 0 }, insT = 0;
  function readInsets(force) {
    const t = performance.now();
    if (force || t - insT > 400) { insT = t; ins = insets?.() || { top: 0, bottom: 0 }; }
    return ins;
  }
  let fitW = 1300;
  // vederea care cuprinde tot festivalul în zona utilă (și zoom-ul minim)
  function fitView() {
    const i = readInsets(true), hh = hostW * aspect;
    const bw = BOUNDS.x1 - BOUNDS.x0, bh = BOUNDS.y1 - BOUNDS.y0;
    const usableH = Math.max(120, hh - i.top - i.bottom - 16);
    const sc = Math.min((hostW - 16) / bw, usableH / bh);
    fitW = hostW / sc;
    return { w: fitW, x: (BOUNDS.x0 + BOUNDS.x1) / 2 - fitW / 2, y: (BOUNDS.y0 + BOUNDS.y1) / 2 - (i.top + 8 + usableH / 2) / sc };
  }
  // poziția permisă pentru un zoom dat: festivalul nu iese din zona utilă (cu o mică margine)
  function bounded(v) {
    const i = readInsets(), sc = hostW / v.w, h = v.w * aspect, pad = 26;
    const topU = i.top / sc, botU = i.bottom / sc;
    const bw = BOUNDS.x1 - BOUNDS.x0, bh = BOUNDS.y1 - BOUNDS.y0, usable = h - topU - botU;
    const x = v.w >= bw + 2 * pad ? (BOUNDS.x0 + BOUNDS.x1) / 2 - v.w / 2 : Math.max(BOUNDS.x0 - pad, Math.min(BOUNDS.x1 + pad - v.w, v.x));
    const y = usable >= bh + 2 * pad ? (BOUNDS.y0 + BOUNDS.y1) / 2 - topU - usable / 2 : Math.max(BOUNDS.y0 - pad - topU, Math.min(BOUNDS.y1 + pad - h + botU, v.y));
    return { x, y };
  }
  let rubber = false; // în timpul tragerii, marginile sunt elastice
  function clamp() {
    view.w = Math.max(150, Math.min(fitW, view.w));
    view.h = view.w * aspect;
    if (rot) { // hartă rotită (navigare): doar limite largi
      view.x = Math.max(-250, Math.min(MAP_W + 250 - view.w, view.x));
      view.y = Math.max(-250, Math.min(MAP_H + 250 - view.h, view.y));
      return;
    }
    const b = bounded(view);
    if (rubber) { view.x = b.x + (view.x - b.x) * .3; view.y = b.y + (view.y - b.y) * .3; } else { view.x = b.x; view.y = b.y; }
  }
  // ---- fluiditate: în timpul gesturilor (pinch, tragere, rotiță, zbor) mutăm doar imaginea deja desenată
  // cu un transform CSS (GPU); viewBox-ul real (care redesenează tot SVG-ul) se aplică o singură dată, la final ----
  let cv = null, commitT = 0, moving = false;
  function preview() {
    if (rot || !cv) { apply(); return; }
    clamp();
    const W = host.clientWidth || hostW, sc = cv.w / view.w;
    const tx = (cv.x - view.x) * W / view.w, ty = (cv.y - view.y) * W / view.w;
    if (!moving) { moving = true; svg.classList.add('moving'); host.classList.add('map-moving'); }
    svg.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sc.toFixed(5)})`;
  }
  function commit(force) {
    clearTimeout(commitT);
    if (moving) { moving = false; svg.classList.remove('moving'); host.classList.remove('map-moving'); }
    svg.style.transform = '';
    apply(force);
  }
  const commitSoon = (ms = 140) => { clearTimeout(commitT); commitT = setTimeout(() => commit(), ms); };
  function apply(force) {
    clamp();
    if (moving) { moving = false; svg.classList.remove('moving'); host.classList.remove('map-moving'); svg.style.transform = ''; }
    cv = { ...view };
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
    scheduleDeclutter();
    if (!force && Math.abs(view.w - lastW) < 0.5) return;
    const zoomChanged = lastW && Math.abs(view.w - lastW) > 0.5;
    lastW = view.w;
    // k = unități de hartă pe pixel: pinii au aceeași mărime pe ecran la orice zoom (puțin mai mici de departe)
    kNow = (view.w / hostW) * Math.max(0.72, Math.min(1.08, Math.pow(560 / view.w, 0.3)));
    applyPins();
    // ierarhia pe zoom: far = festivalul întreg; zoomed = apar etichetele importante; near = toate detaliile
    svg.classList.toggle('near', view.w < 420);
    svg.classList.toggle('far', view.w > 760);
    svg.classList.toggle('zoomed', view.w < 600);
    if (zoomChanged && userZoomed) showScale();
  }
  // pinii stau drepți pe ecran și când harta e rotită (heading-up în navigare)
  function applyPins() {
    const tr = `${rot ? `rotate(${rot.toFixed(2)}) ` : ''}scale(${kNow.toFixed(4)})`;
    for (const g of scaled) g.setAttribute('transform', tr);
    huntLabel?.setAttribute('transform', tr);
    applyStageLogos();
  }
  // logo-ul scenei ocupă cât ocupa scena (~170 unități de hartă), dar între 110 și 230 px pe ecran
  function applyStageLogos() {
    const px = Math.max(110, Math.min(230, 170 * hostW / view.w));
    for (const r of Object.values(stageRefs)) {
      const f = px / r.W, h = r.Hh * f;
      r.logoG.setAttribute('transform', `scale(${f.toFixed(3)})`);
      r.pulse.setAttribute('r', (px * .42).toFixed(1));
      r.chip.setAttribute('transform', `translate(0 ${(-h / 2 - 20).toFixed(1)})`);
      r.name.setAttribute('y', (h / 2 + 13).toFixed(1));
      r.name.style.display = 'none'; // logo-ul are deja numele scenei; textul rămâne doar pentru cititoarele de ecran
      r.px = px; r.mini.setAttribute('transform', `translate(0 ${(h / 2 + 4).toFixed(1)})`);
      // badge-ul: puțin peste marginea logo-ului, în dreapta sus; mai mic de departe
      const k = view.w > 760 ? .76 : 1;
      r.ava.setAttribute('transform', `translate(${(px / 2 - 8).toFixed(1)} ${(-h / 2 + 4).toFixed(1)})`);
      r.avaIn.setAttribute('transform', `scale(${k})`);
      placeChip(r);
    }
  }
  function layoutMini(r) {
    const w = (r.miniTx.getComputedTextLength?.() || r.miniTx.textContent.length * 6) + 26;
    r.mw = w;
    r.miniBg.setAttribute('x', -w / 2); r.miniBg.setAttribute('width', w);
    r.miniDot.setAttribute('cx', -w / 2 + 10); r.miniTx.setAttribute('x', -w / 2 + 18);
  }
  function placeChip(r) {
    const h = r.Hh * r.px / r.W;
    const y = r.chipBelow ? h / 2 + 24 : -h / 2 - 20;
    r.chip.setAttribute('transform', `translate(${r.chipDx.toFixed(1)} ${y.toFixed(1)})`);
  }

  // ---- anti-suprapunere: etichetele POI care ar acoperi o scenă, un chip LIVE sau o etichetă mai importantă se ascund ----
  let dcl = 0;
  function scheduleDeclutter() { if (!dcl) dcl = requestAnimationFrame(() => { dcl = 0; declutter(); }); }
  const toScreen = (x, y) => { const v = rot ? rotPt([x, y], -rot) : [x, y], sc = hostW / view.w; return [(v[0] - view.x) * sc, (v[1] - view.y) * sc]; };
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  function declutter() {
    const i = readInsets(), sc = hostW / view.w, kpx = kNow * sc, hh = hostW * aspect;
    const far = view.w > 760, zoomed = view.w < 600, near = view.w < 420;
    const boxes = [];
    // 1) scenele: logo + chipul LIVE (chipul e mutat ca să rămână în ecran și sub bara de căutare)
    for (const r of Object.values(stageRefs)) {
      const [cx, cy] = toScreen(r.pos[0], r.pos[1]);
      const lw = r.px * kpx, lh = r.Hh * r.px / r.W * kpx;
      boxes.push([cx - lw / 2, cy - lh / 2, cx + lw / 2, cy + lh / 2]);
      // numele artistului stă curat sub logo („● KAIRO”) la orice zoom; poza e în cerculețul din colț
      boxes.push([cx - r.mw * kpx / 2, cy + lh / 2, cx + r.mw * kpx / 2, cy + lh / 2 + 22 * kpx]);
      boxes.push([cx + lw / 2 - 26 * kpx, cy - lh / 2 - 14 * kpx, cx + lw / 2 + 10 * kpx, cy - lh / 2 + 22 * kpx]);
      continue;
      const cw = r.cw * kpx, chH = 30 * kpx;
      let dx = 0, below = false;
      let top = cy - lh / 2 - 20 * kpx - chH / 2;
      if (top < i.top + 4) below = true;
      const left = cx - cw / 2, right = cx + cw / 2;
      if (left < 6) dx = 6 - left; else if (right > hostW - 6) dx = hostW - 6 - right;
      if (dx / kpx !== r.chipDx || below !== r.chipBelow) { r.chipDx = dx / kpx; r.chipBelow = below; placeChip(r); }
      const cyc = below ? cy + lh / 2 + 24 * kpx : cy - lh / 2 - 20 * kpx;
      boxes.push([cx + dx - cw / 2, cyc - chH / 2, cx + dx + cw / 2, cyc + chH / 2]);
    }
    // 2) etichetele POI, în ordinea importanței (cea selectată mereu vizibilă)
    const refs = Object.values(poiRefs).sort((a, b) => (b.g.classList.contains('sel') - a.g.classList.contains('sel')) || (catOf(b.p) === filter) - (catOf(a.p) === filter) || a.tier - b.tier);
    for (const r of refs) {
      const sel = r.g.classList.contains('sel');
      const match = filter && catOf(r.p) === filter;
      const want = sel || (filter ? match && !far : near || (zoomed && r.tier === 2));
      let show = false;
      if (want && !svg.classList.contains(`hide-${r.layer}`)) {
        const [px, py] = toScreen(r.p.x, r.p.y);
        const w = (r.lw || 80) * kpx;
        const b = [px - w / 2, py + 16 * kpx, px + w / 2, py + 36 * kpx];
        const inView = b[2] > 0 && b[0] < hostW && b[1] > i.top && b[3] < hh - i.bottom;
        show = sel || (inView && !boxes.some(x => hit(x, b)));
        if (show) boxes.push(b);
      }
      r.lab.classList.toggle('on', show);
    }
  }
  // lățimea pastilelor după textul real (refăcută după ce se încarcă fontul)
  function measureLabels() {
    for (const r of Object.values(poiRefs)) {
      const tw = r.labTx.getComputedTextLength?.() || r.p.name.length * 6;
      const w = tw + 24; r.lw = w;
      r.labBg.setAttribute('x', -w / 2); r.labBg.setAttribute('width', w);
      r.labDot.setAttribute('cx', -w / 2 + 9); r.labTx.setAttribute('x', -w / 2 + 16);
    }
    for (const r of Object.values(stageRefs)) layoutMini(r);
    scheduleDeclutter();
  }
  function showScale() {
    const mPerPx = view.w * 0.9 / hostW;
    const nice = [5, 10, 20, 25, 50, 100, 200, 250, 500];
    const m = nice.find(n => n / mPerPx >= 56) || 500;
    scaleBar.querySelector('i').style.width = `${Math.round(m / mPerPx)}px`;
    scaleBar.querySelector('span').textContent = `${m} m`;
    scaleBar.classList.add('on');
    clearTimeout(scaleT); scaleT = setTimeout(() => scaleBar.classList.remove('on'), 1400);
  }
  const ptrs = new Map();
  let start = null, moved = 0, anim = null;
  // coordonate ecran -> viewBox (ecranul) -> lume (inversăm rotația hărții în jurul pivotului)
  const toView = (cx, cy) => { const r = host.getBoundingClientRect(); return [view.x + (cx - r.left) / r.width * view.w, view.y + (cy - r.top) / r.height * view.h]; };
  const rotPt = ([x, y], deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = x - pivot[0], dy = y - pivot[1]; return [pivot[0] + dx * c - dy * s, pivot[1] + dx * s + dy * c]; };
  const toWorld = (cx, cy) => rotPt(toView(cx, cy), rot);
  const worldToView = p => rotPt(p, -rot);
  let longT = 0, longFired = false;

  svg.addEventListener('pointerdown', e => {
    cancelAnimationFrame(anim);
    try { svg.setPointerCapture(e.pointerId); } catch { /* pointer deja eliberat */ }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    moved = 0; longFired = false; rubber = true;
    start = { view: { ...view }, ptrs: new Map(ptrs), target: e.target };
    clearTimeout(longT);
    // apăsare lungă pe hartă (un deget, fără mișcare)
    if (ptrs.size === 1) longT = setTimeout(() => { if (ptrs.size === 1 && moved < 8) { longFired = true; onLongPress?.(toWorld(e.clientX, e.clientY)); } }, 550);
  });
  svg.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    const r = host.getBoundingClientRect();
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
    if (moved > 8) { userZoomed = true; onGesture?.(); }
    preview();
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    clearTimeout(longT);
    if (ptrs.size === 0 && moved < 8 && start && !longFired) {
      let n = start.target;
      while (n && n !== svg && !n._tap) n = n.parentNode;
      if (n && n._tap) n._tap(); else onBackground?.(toWorld(e.clientX, e.clientY));
    }
    if (ptrs.size) start = { view: { ...view }, ptrs: new Map(ptrs), target: null };
    else { rubber = false; settle(); }
  };
  // după tragere: dacă harta a ieșit din limite (elastic), revine lin
  function settle() {
    if (rot) { if (moving) commit(); return; }
    const b = bounded(view);
    if (Math.abs(b.x - view.x) < .5 && Math.abs(b.y - view.y) < .5) { if (moving) commit(); return; }
    const from = { x: view.x, y: view.y }, t0 = performance.now();
    const step = t => { const k = Math.min(1, (t - t0) / 320), e = 1 - Math.pow(1 - k, 3); view.x = from.x + (b.x - from.x) * e; view.y = from.y + (b.y - from.y) * e; rubber = true; preview(); rubber = false; if (k < 1) anim = requestAnimationFrame(step); else commit(); };
    anim = requestAnimationFrame(step);
  }
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    userZoomed = true; onGesture?.();
    const [wx, wy] = toView(e.clientX, e.clientY);
    const k = Math.exp(e.deltaY * 0.0015);
    const r = host.getBoundingClientRect();
    view.w *= k; view.h = view.w * aspect;
    view.x = wx - (e.clientX - r.left) / r.width * view.w;
    view.y = wy - (e.clientY - r.top) / r.height * view.h;
    preview(); commitSoon();
  }, { passive: false });
  svg.addEventListener('dblclick', e => { const [x, y] = toWorld(e.clientX, e.clientY); flyTo(x, y, view.w * 0.6); });

  function flyTo(x, y, w = view.w, dur = 700, offsetY = 0) {
    cancelAnimationFrame(anim);
    [x, y] = worldToView([x, y]);
    const from = { ...view };
    const h = w * aspect;
    const to = { x: x - w / 2, y: y - h / 2 + offsetY * h, w };
    const t0 = performance.now();
    const ease = t => 1 - Math.pow(1 - t, 4);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = now => {
      const t = reduce || dur <= 0 ? 1 : Math.min(1, (now - t0) / dur), k = ease(t);
      view.w = from.w + (to.w - from.w) * k; view.h = view.w * aspect;
      view.x = from.x + (to.x - from.x) * k; view.y = from.y + (to.y - from.y) * k;
      if (t < 1) { preview(); anim = requestAnimationFrame(step); } else commit();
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
        ref.miniTx.textContent = a ? a.name : 'Pauză';
        // poza artistului care cântă acum; fără artist, cerculețul dispare; fără poză, inițialele lui
        ref.ava.classList.toggle('hidden', !a);
        const ph = a && artistPhoto(a.id);
        if (ph) ref.avaImg.setAttribute('href', ph); else ref.avaImg.removeAttribute('href');
        ref.avaTx.textContent = a && !ph ? a.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() : '';
        ref.mini.classList.toggle('idle', !a);
        layoutMini(ref);
        ref.t2.textContent = a ? 'LIVE acum' : 'urmează în curând';
        const w = Math.max(104, (a ? a.name.length : 15) * 7.2 + 60);
        ref.bg.setAttribute('x', -w / 2); ref.bg.setAttribute('width', w); ref.cw = w;
        ref.av.innerHTML = a ? portrait(a, { round: true }) : '';
        const ps = ref.av.querySelector('svg');
        if (ps) { ps.setAttribute('x', -w / 2 + 4); ps.setAttribute('y', -11); ps.setAttribute('width', 22); ps.setAttribute('height', 22); }
        const tx = a ? -w / 2 + 31 : -w / 2 + 14;
        ref.t1.setAttribute('x', tx); ref.t2.setAttribute('x', tx);
        ref.dot.setAttribute('cx', w / 2 - 11);
        ref.chip.classList.toggle('idle', !a);
      }
    }
    for (const { s, c } of heatBlobs) { const k = crowd(s.id); c.setAttribute('r', 40 + k * 110); c.setAttribute('opacity', 0.25 + k * 0.75); }
    extraHeat.forEach(({ k, c }, i) => c.setAttribute('r', 40 + (k + Math.sin(Date.now() / 9000 + i) * .15) * 90));
    for (const p of POIS) {
      const ref = poiRefs[p.id];
      if (!ref.badge) continue;
      const q = queue(p);
      const w = !!state.queueWatch?.[p.id]; // favorit de coadă: steluță pe insignă
      ref.badge.querySelector('text').textContent = `${w ? '★ ' : ''}${q.min} min`;
      ref.badge.querySelector('rect').setAttribute('width', w ? 48 : 36); ref.badge.querySelector('text').setAttribute('x', w ? 24 : 18);
      ref.badge.setAttribute('class', `qbadge q-${queueLevel(q.min)}${w ? ' watch' : ''}`);
    }
    syncFriends(); syncMeet();
    friendG.classList.toggle('off', !friendsShown());
    meG.setAttribute('transform', `translate(${state.me.x} ${state.me.y})`);
    accG.setAttribute('transform', `translate(${state.me.x} ${state.me.y})`);
    if (rot) setPivot([state.me.x, state.me.y]);
    meRot.setAttribute('transform', `rotate(${((navHeading ?? state.heading) || 0) - rot})`);
    meG.classList.toggle('gps', state.me.mode === 'gps');
    meAcc.classList.toggle('gps', state.me.mode === 'gps');
    // treasure hunt: o zonă aproximativă, nu punctul exact
    const tr = state.hunt.joined ? TREASURES.find(t => t.id === state.hunt.active && !state.hunt.found.includes(t.id)) : null;
    if ((tr?.id || '') === huntG.dataset.k) { /* zona nu s-a schimbat: nu o redesenăm (animațiile continuă) */ } else {
    huntG.dataset.k = tr?.id || '';
    huntG.innerHTML = ''; huntLabel = null;
    if (tr) {
      const ox = Math.sin(tr.x) * 40, oy = Math.cos(tr.y) * 40;
      treasureZone(huntG, tr.x + ox, tr.y + oy, 95);
      const lg = el('g', { transform: `translate(${tr.x + ox} ${tr.y + oy - 112})` }, huntG);
      const t = el('g', { class: 'hunt-label' }, lg);
      el('rect', { x: -74, y: -14, width: 148, height: 26, rx: 13, class: 'hl-bg' }, t);
      el('path', { d: 'M-62 -1 l3.5 -5 3.5 5 -3.5 5 z M55 -1 l3.5 -5 3.5 5 -3.5 5 z', class: 'hl-gem' }, t);
      const tx = el('text', { y: 3.5, class: 'hl-text' }, t); tx.textContent = 'Zona comorii';
      huntLabel = t; applyPins();
    }
    }
  }

  // Traseul: panglică roz ca în GTA 6 (umbră, margine deschisă, corp roz, luciu în centru).
  // Grosimea e în pixeli de ecran (non-scaling-stroke), deci rămâne clară la orice zoom.
  function showRoute(r, { fit = true } = {}) {
    routeG.innerHTML = '';
    const d = r.pts.map((p, i) => `${i ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`).join(' ');
    ['rt-glow', 'rt-shadow', 'rt-edge', 'rt-body', 'rt-shine', 'rt-flow'].forEach(c => el('path', { d, class: `rt ${c}` }, routeG));
    const end = r.pts[r.pts.length - 1];
    destW.outer.setAttribute('transform', `translate(${end[0]} ${end[1]})`);
    svg.classList.add('has-route');
    if (fit) fitPoints(r.pts);
  }
  function fitPoints(pts, dur = 800) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    // doar ~55% din înălțime e liberă între bannerul de sus și cardul de jos
    const w = Math.max(380, (Math.max(...xs) - Math.min(...xs)) + 160, ((Math.max(...ys) - Math.min(...ys)) / 0.52 + 60) / aspect);
    flyTo(cx, cy, w, dur, 0.04);
  }
  function clearRoute() { routeG.innerHTML = ''; svg.classList.remove('has-route'); destW.outer.setAttribute('transform', 'translate(-999 -999)'); }
  // tema hărții: zi (luminoasă) / noapte (contrast mare); comună cu harta 3D
  function setDay(on) { svg.classList.toggle('day', !!on); host.classList.toggle('day', !!on); }
  function setLayer(name, on) { svg.classList.toggle(`hide-${name}`, !on); scheduleDeclutter(); }
  // filtru rapid: categoria aleasă rămâne plină, restul se estompează (harta rămâne ușor de citit)
  let filter = null;
  function setFilter(cat) {
    filter = cat || null;
    svg.classList.toggle('filtering', !!filter);
    for (const r of Object.values(poiRefs)) r.g.classList.toggle('match', catOf(r.p) === filter);
    stageG.classList.toggle('match', filter === 'scene');
    friendG.classList.toggle('match', filter === 'friends');
    scheduleDeclutter();
  }
  function setNav(on) { svg.classList.toggle('nav', on); if (!on) { navHeading = null; setRotation(0); host.classList.remove('tilt'); } }
  // Heading-up + perspectivă (ca în Waze): harta se rotește în jurul poziției tale, săgeata arată în sus
  function setPivot(p) { pivot = p; world.setAttribute('transform', rot ? `rotate(${(-rot).toFixed(2)} ${f1(p[0])} ${f1(p[1])})` : ''); }
  let rotAnim = 0;
  function setRotation(target, { tilt } = {}) {
    if (tilt != null) host.classList.toggle('tilt', tilt);
    cancelAnimationFrame(rotAnim);
    const step = () => {
      let d = ((target - rot) % 360 + 540) % 360 - 180; // drumul cel mai scurt
      rot = Math.abs(d) < 0.4 ? target : rot + d * 0.14;
      rot = ((rot % 360) + 360) % 360; if (rot > 180) rot -= 360;
      if (Math.abs(rot) < 0.05 && target === 0) rot = 0;
      setPivot([state.me.x, state.me.y]);
      applyPins();
      meRot.setAttribute('transform', `rotate(${((navHeading ?? state.heading) || 0) - rot})`);
      if (rot !== target && Math.abs(((target - rot) % 360 + 540) % 360 - 180) > 0.05) rotAnim = requestAnimationFrame(step);
    };
    rotAnim = requestAnimationFrame(step);
  }
  function setHeading(h) { navHeading = h; meRot.setAttribute('transform', `rotate(${(h || 0) - rot})`); }
  function select(id) {
    for (const [k, r] of Object.entries(poiRefs)) r.g.classList.toggle('sel', k === id);
    poiG.classList.toggle('has-sel', !!id);
    if (id) poiG.appendChild(poiRefs[id].g); // pinul selectat deasupra celorlalți
  }

  // dacă se schimbă mărimea ecranului și n-ai mutat harta, rămâne încadrată
  new ResizeObserver(() => { resize(); fitView(); if (!userZoomed) fitAll(0); }).observe(host);
  resize();
  // la deschidere: tot festivalul încape în zona utilă (nu pornim mărit pe centru)
  function fitAll(dur = 600) { const f = fitView(); if (dur) flyTo(f.x + f.w / 2, f.y + f.w * aspect / 2, f.w, dur); else { Object.assign(view, { x: f.x, y: f.y, w: f.w, h: f.w * aspect }); apply(true); } }
  fitAll(0);
  userZoomed = false;
  update();
  measureLabels();
  document.fonts?.ready.then(measureLabels);
  return { setDensity, update, flyTo, fitPoints, fitAll, setDay, showRoute, clearRoute, setLayer, setFilter, setNav, setRotation, setHeading, select, refreshInsets: () => { readInsets(true); fitView(); if (!userZoomed) fitAll(260); else apply(true); }, get view() { return view; }, get rotation() { return rot; } };
}
