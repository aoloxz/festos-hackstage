// Harta 3D: aceeași hartă ca în 2D (teren, alei, clădiri, repere, culori, iconițe), în three.js,
// generată procedural (fără modele de descărcat) și optimizată pentru telefon.
// Navigarea merge direct aici: traseu roz pe sol, săgeata ta, camera te urmărește din spate.
import * as THREE from '../../vendor/three.bundle.min.js';
import { STAGES, POIS, POI_TYPES, TREASURES, FACING } from './data.js';
import { playing, crowd, artistById, NODES, EDGES, state, friends, friendFresh, friendsShown } from './store.js';
import { ICONS, artistPhoto, logoUrl } from './art.js';
import { COAST, FENCE, LAWNS, POND, PLAZAS, TREES } from './map2d.js';
import { decor } from './decor.js';
import { heatCanvas, HEAT_BOX } from './heatmap.js';

const S = 0.1;   // 1 unitate de hartă = 0.1 unități 3D
const FEST_W = 96; // lățimea festivalului (gard), în unități 3D
const H = 0.2;   // înălțimile din harta 2D, puțin exagerate ca să se citească în perspectivă
const MAJOR = new Set(['n1-n2', 'n2-n3', 'n3-n4', 'n4-n5', 'n5-n6', 'n6-n7']);

function coastPoints(n = 90) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden';
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', COAST); svg.appendChild(p); document.body.appendChild(svg);
  const L = p.getTotalLength(), pts = [];
  for (let i = 0; i <= n; i++) { const q = p.getPointAtLength((i / n) * L); pts.push([q.x, q.y]); }
  svg.remove();
  return pts;
}

// Solul: aceleași forme și culori ca harta 2D, desenate pe un canvas (x -200..1200, y -200..1550)
// două palete: noapte (închisă) și zi (pământ crem, alei albe, iarbă verde), ca pe harta 2D
const GROUND = {
  // noapte: aleile clar mai deschise decât terenul, ca să se citească și de la distanța maximă
  night: { out: '#151519', in: '#25232d', sand: '#3d362b', lawn: ['#1f3326', '#243a2b'], pond: '#12283b', pondEdge: '#2b5576', paths: [[26, 34, '#35333f', '#35333f'], [20, 28, '#4e4b5a', '#5a5768']], plaza: ['#35333f', '#4e4b5a'], fence: '#6b6b7080', zone: ['14', '55'] },
  // lumina de zi din 3D e puternică, așa că pe textură culorile sunt mai închise: pe ecran ies crem
  day: { out: '#a8905f', in: '#bea676', sand: '#c49a4c', lawn: ['#6f9a55', '#76a35c'], pond: '#5c9fc4', pondEdge: '#e8eef2', paths: [[26, 34, '#a38c5f', '#9f885b'], [20, 28, '#e2d4b4', '#e9dcbd']], plaza: ['#a38c5f', '#e2d4b4'], fence: '#7a674480', zone: ['22', '88'] },
};
function groundTexture(day = false) {
  const P = day ? GROUND.day : GROUND.night;
  const c = document.createElement('canvas');
  c.width = 1400; c.height = 1750;
  const ctx = c.getContext('2d');
  ctx.translate(200, 200);
  ctx.fillStyle = P.out; ctx.fillRect(-200, -200, 1400, 1800);
  ctx.fillStyle = P.in; ctx.fill(new Path2D(FENCE));
  ctx.save(); ctx.translate(-48, 0); ctx.fillStyle = P.sand; ctx.fill(new Path2D(`${COAST} L 1400 1400 L 1400 1700 L 1400 -200 L 865 -200 Z`)); ctx.restore();
  LAWNS.forEach((d, i) => { ctx.fillStyle = P.lawn[i % 2]; ctx.fill(new Path2D(d)); });
  ctx.fillStyle = P.lawn[0]; ctx.beginPath(); ctx.roundRect(45, 125, 172, 234, 22); ctx.fill();
  ctx.fillStyle = P.pond; ctx.fill(new Path2D(POND)); ctx.strokeStyle = P.pondEdge; ctx.lineWidth = 2.5; ctx.stroke(new Path2D(POND));
  // alei: contur + umplere, aleea principală mai lată
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const isMajor = ([a, b]) => MAJOR.has(`${a}-${b}`) || MAJOR.has(`${b}-${a}`);
  for (const [w, wm, col, colM] of P.paths) {
    for (const major of [false, true]) {
      ctx.strokeStyle = major ? colM : col; ctx.lineWidth = major ? wm : w; ctx.beginPath();
      for (const e of EDGES) if (isMajor(e) === major) { ctx.moveTo(...NODES[e[0]]); ctx.lineTo(...NODES[e[1]]); }
      ctx.stroke();
    }
  }
  for (const [x, y, r] of PLAZAS) { ctx.fillStyle = P.plaza[0]; ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 7); ctx.fill(); ctx.fillStyle = P.plaza[1]; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  // zonele publicului, colorate discret în culoarea scenei
  for (const s of STAGES) {
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate((FACING[s.id] - 90) * Math.PI / 180);
    ctx.fillStyle = s.color + P.zone[0]; ctx.beginPath(); ctx.ellipse(0, 92, 94, 64, 0, 0, 7); ctx.fill();
    ctx.setLineDash([2, 7]); ctx.strokeStyle = s.color + P.zone[1]; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
  }
  ctx.setLineDash([1, 6]); ctx.strokeStyle = P.fence; ctx.lineWidth = 1.6; ctx.stroke(new Path2D(FENCE));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

// textură dintr-o imagine (poza artistului, logo-ul scenei), încărcată asincron
function imgTexture(url, w = 512, h = 320, fit = 'cover', bg = '#0c0c10') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    const k = fit === 'cover' ? Math.max(w / img.width, h / img.height) : Math.min(w / img.width, h / img.height) * .86;
    const iw = img.width * k, ih = img.height * k;
    g.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih); tex.needsUpdate = true;
  };
  img.src = url;
  return tex;
}
function svgTexture(svgStr, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => { c.getContext('2d').drawImage(img, 0, 0, size, size); tex.needsUpdate = true; };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr.replace('<svg ', `<svg width="${size}" height="${size}" `));
  return tex;
}
// pin în stilul hărții 2D: cerc colorat, margine albă, glifă albă
function pinSvg(color, glyph) {
  const inner = glyph === 'wc'
    ? '<text x="32" y="38.5" text-anchor="middle" font-family="Montserrat, Arial, sans-serif" font-weight="800" font-size="17" fill="#fff">WC</text>'
    : `<g transform="translate(17 17) scale(1.25)" fill="${glyph === 'medic' ? '#fff' : 'none'}" stroke="${glyph === 'medic' ? 'none' : '#fff'}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[glyph] || ''}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="34" r="29" fill="#000" opacity=".35"/><circle cx="32" cy="32" r="29" fill="#fff"/><circle cx="32" cy="32" r="26" fill="${color}"/>${inner}</svg>`;
}
// medalionul zonei comorii (aceeași idee ca în 2D), ca textură transparentă pe sol
function treasureSvg() {
  let arches = '', stars = '', pearls = '';
  const R = 230, cx = 256, cy = 256, r0 = R - 40, n = 18;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, am = (a0 + a1) / 2;
    const p = (a, r) => `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
    arches += `${i ? '' : `M${p(a0, r0)}`} Q${p(a0 + .04, R - 14)} ${p(am, R - 16)} Q${p(a1 - .04, R - 14)} ${p(a1, r0)}`;
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; stars += `<circle cx="${(cx + Math.cos(a) * R).toFixed(1)}" cy="${(cy + Math.sin(a) * R).toFixed(1)}" r="${i % 2 ? 6 : 9}" fill="#f6e7bd"/>`; }
  for (let i = 0; i < 56; i++) { const a = i / 56 * Math.PI * 2; pearls += `<circle cx="${(cx + Math.cos(a) * (R + 13)).toFixed(1)}" cy="${(cy + Math.sin(a) * (R + 13)).toFixed(1)}" r="${i % 7 ? 2 : 3.5}" fill="#f3e2b3"/>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g fill="none" stroke="#e9c46a">
    <circle cx="${cx}" cy="${cy}" r="${R}" stroke-width="4"/><circle cx="${cx}" cy="${cy}" r="${R - 12}" stroke-width="1.6" opacity=".7"/>
    <path d="${arches} Z" stroke-width="2.4"/><circle cx="${cx}" cy="${cy}" r="70" stroke-width="1.4" opacity=".4"/>
    <rect x="${cx - 50}" y="${cy - 50}" width="100" height="100" stroke-width="1.4" opacity=".35"/><rect x="${cx - 50}" y="${cy - 50}" width="100" height="100" stroke-width="1.4" opacity=".35" transform="rotate(45 ${cx} ${cy})"/></g>
    ${stars}${pearls}</svg>`;
}

export function createMap3D(host, { onStage, onPoi, onGesture, onFriend }) {
  host.innerHTML = '';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  const labels = document.createElement('div'); labels.className = 'labels3d'; host.appendChild(labels);

  const scene = new THREE.Scene();
  const night = { bg: 0x0c0c10, fog: 0x0c0c10 };
  scene.background = new THREE.Color(night.bg);
  scene.fog = new THREE.Fog(night.fog, 120, 270);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 600);
  camera.position.set(30, 120, 175);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.set(48, 0, 72);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.maxPolarAngle = 1.32; controls.minDistance = 12; controls.maxDistance = 165; // recalculat în resize(): cât să încapă tot festivalul, nu mai mult
  controls.screenSpacePanning = false;
  controls.addEventListener('start', () => { follow = null; onGesture?.(); });

  // lumini neutre (ca harta 2D: gri închis, culorile vin din locuri și scene)
  const hemi = new THREE.HemisphereLight(0xdfe3ff, 0x2a2a34, 2.1); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xc9d2ff, 1.6); moon.position.set(-60, 120, -40); scene.add(moon);

  // sol
  const groundTex = { night: groundTexture(false), day: null };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 175), new THREE.MeshLambertMaterial({ map: groundTex.night }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(50, 0, 67.5); scene.add(ground);

  // mare animată, de la linia țărmului spre est
  const coast = coastPoints();
  const shape = new THREE.Shape();
  const lastC = coast[coast.length - 1];
  shape.moveTo(coast[0][0] * S, 30);
  coast.forEach(([x, y]) => shape.lineTo(x * S, -y * S));
  shape.lineTo(lastC[0] * S, -lastC[1] * S - 40); shape.lineTo(260, -lastC[1] * S - 40); shape.lineTo(260, 30); shape.closePath();
  const seaMat = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: { t: { value: 0 }, fogColor: { value: new THREE.Color(night.fog) }, fogNear: { value: 120 }, fogFar: { value: 270 }, day: { value: 0 } },
    vertexShader: `varying vec2 vP; varying float vFogDepth; void main(){ vP = position.xy; vec4 mv = modelViewMatrix*vec4(position,1.); vFogDepth=-mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float t; uniform float day; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec2 vP; varying float vFogDepth;
      void main(){ float w = sin(vP.x*1.3 + t*1.2 + sin(vP.y*.35)*2.)*.5+.5; float w2 = sin(vP.x*.6 - t*.8 + vP.y*.15)*.5+.5;
      vec3 deep = mix(vec3(.04,.08,.12), vec3(.05,.35,.6), day); vec3 hi = mix(vec3(.3,.45,.6), vec3(.6,.9,1.), day);
      vec3 c = mix(deep, hi, pow(w*w2, 6.)*.7);
      float f = smoothstep(fogNear, fogFar, vFogDepth); gl_FragColor = vec4(mix(c, fogColor, f), .97); }`,
  });
  const sea = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.y = 0.05; scene.add(sea);

  // stele
  const starGeo = new THREE.BufferGeometry(); const sp = [];
  for (let i = 0; i < 600; i++) { const r = 300, th = Math.random() * Math.PI * 2, ph = Math.random() * 1.2; sp.push(50 + r * Math.cos(th) * Math.cos(ph), 30 + r * Math.sin(ph), 70 + r * Math.sin(th) * Math.cos(ph)); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: false, transparent: true, opacity: .6, fog: false }));
  scene.add(stars);

  // ================= clădiri (aceleași ca în 2D) =================
  const BOX = new THREE.BoxGeometry(1, 1, 1); BOX.translate(0, .5, 0);
  const CYL = new THREE.CylinderGeometry(1, 1, 1, 18); CYL.translate(0, .5, 0);
  const CONE = new THREE.ConeGeometry(1, 1, 18); CONE.translate(0, .5, 0);
  const mats = new Map();
  const mat = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshLambertMaterial({ color: c })); return mats.get(c); };
  const glowMat = c => { const k = 'g' + c; if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); return mats.get(k); };
  const pickables = [];
  const tag = (m, id) => { if (id) { m.userData.poi = id; pickables.push(m); } return m; };
  // x, y = centrul pe hartă; w, d = lățime/adâncime (unități de hartă); h = înălțime (ca în 2D); z0 = cotă de pornire
  function box(x, y, w, d, h, color, { z0 = 0, ry = 0, poi, m } = {}) {
    const o = new THREE.Mesh(BOX, m || mat(color));
    o.scale.set(w * S, Math.max(.01, h * H), d * S); o.position.set(x * S, z0 * H, y * S); o.rotation.y = ry;
    scene.add(o); return tag(o, poi);
  }
  function cyl(x, y, r, h, color, { z0 = 0, poi, m, geo = CYL, r2 } = {}) {
    const o = new THREE.Mesh(geo, m || mat(color));
    o.scale.set(r * S, h * H, (r2 ?? r) * S); o.position.set(x * S, z0 * H, y * S);
    scene.add(o); return tag(o, poi);
  }
  function umbrella(x, y, col) { cyl(x, y, .5, 10, '#8e8e93'); cyl(x, y, 7, 3, col, { z0: 9, geo: CONE }); }
  function truck(x, y, rot, accent, poi) {
    const w = rot ? 11 : 24, d = rot ? 24 : 11;
    box(x, y, w, d, 8, '#c9c6bf', { poi });
    box(rot ? x - 4.5 : x, rot ? y : y + 4.5, rot ? 2 : 24, rot ? 24 : 2, 8.6, accent, { poi });
  }
  const POI_3D = {
    food(p) {
      if (p.id === 'f1') {
        box(411, 616, 70, 66, .4, '#3a332c');
        box(410, 594, 58, 26, 13, '#5a4c40', { poi: p.id });
        truck(392, 647, 0, POI_TYPES.food.color, p.id); truck(422, 649, 0, '#e8e8ed', p.id);
      } else if (p.id === 'f2') {
        box(812, 560, 34, 80, .4, '#3e372e');
        [530, 558, 586].forEach((y, i) => truck(782, y, 1, i % 2 ? '#e8e8ed' : POI_TYPES.food.color, p.id));
        [[808, 532], [822, 560], [808, 588]].forEach(([x, y]) => umbrella(x, y, '#e6dfd2'));
      } else if (p.id !== 'f3') {
        // spațiu generic (ca în 2D): chioșc rotund cu umbrele sau food truck cu platformă
        box(p.x, p.y + 10, 70, 50, .4, '#3a332c');
        if (p.menu === 'coffee' || p.menu === 'sweets') {
          cyl(p.x, p.y - 6, 12, 9, '#5a4c40', { poi: p.id });
          [[p.x - 22, p.y + 16], [p.x + 22, p.y + 16], [p.x, p.y + 26]].forEach(([x, y]) => umbrella(x, y, '#ece6da'));
        } else truck(p.x, p.y - 8, 0, POI_TYPES.food.color, p.id);
      } else {
        box(590, 1134, 56, 26, .4, '#3a332c');
        box(590, 1106, 50, 28, 13, '#6a463a', { poi: p.id });
        box(600, 1100, 7, 7, 20, '#2a2a2d', { poi: p.id });
        [[572, 1132], [590, 1136], [608, 1132]].forEach(([x, y], i) => umbrella(x, y, i % 2 ? '#c2412d' : '#ece6da'));
      }
    },
    bar(p) {
      if (p.menu === 'beach') {
        box(842, 826, 74, 56, .4, '#4a3b2c');
        cyl(838, 810, 19, 10, '#5a4a34', { poi: p.id });
        cyl(838, 810, 23, 8, '#8a7550', { z0: 10, geo: CONE, poi: p.id });
        [[866, 806], [870, 832], [852, 848], [826, 846], [880, 852]].forEach(([x, y], i) => umbrella(x, y, i % 2 ? '#f2ede4' : '#e0b85a'));
        return;
      }
      box(p.x, p.y + 8, 76, 56, .4, '#2c2830');
      box(p.x, p.y - 4, 56, 28, 12, '#56485e', { poi: p.id });
      box(p.x, p.y + 10.5, 48, 3, 4, null, { m: glowMat(POI_TYPES.bar.color), poi: p.id }); // tejghea luminată
    },
    wc(p) {
      for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) box(p.x - 26 + c * 13, p.y - 6 + r * 14, 10, 10, 10, '#5a6a8c', { poi: p.id });
      box(p.x + 34, p.y + 12, 8, 14, 7, '#9aa3b5', { poi: p.id });
    },
    medic(p) {
      box(p.x, p.y, 42, 22, 11, '#e5e5ea', { poi: p.id });
      box(p.x, p.y, 5, 16, .3, null, { z0: 11, m: glowMat('#ff453a') });
      box(p.x, p.y, 16, 5, .3, null, { z0: 11, m: glowMat('#ff453a') });
      box(p.x + 32, p.y + 11, 18, 9, 7, '#f2f2f7', { poi: p.id });
      box(p.x + 32, p.y + 15.7, 18, .6, 2, null, { z0: 3, m: glowMat('#ff453a') });
    },
    water(p) { cyl(p.x, p.y, 8, 8, '#2b5a6e', { poi: p.id }); cyl(p.x, p.y, 3.2, .3, null, { z0: 8, m: glowMat('#64d2ff') }); },
    merch(p) { box(p.x, p.y, 58, 22, 11, '#5a4250', { poi: p.id }); },
    charge(p) { box(p.x, p.y, 20, 13, 9, '#2f4a37', { poi: p.id }); box(p.x, p.y, 14, 3, .3, null, { z0: 9, m: glowMat('#30d158') }); },
    gate(p) {
      const ax = p.id === 'g2' ? 1 : 0, ay = 1 - ax;
      [-1, 1].forEach(k => box(p.x + ax * 28 * k, p.y + ay * 28 * k, 8, 8, 26, '#5a5a5f', { poi: p.id }));
      box(p.x, p.y, ax ? 60 : 4, ax ? 4 : 60, 6, '#e5e5ea', { z0: 20, poi: p.id });
    },
    meet(p) {
      if (p.id === 'mp1') {
        box(450, 784, 14, 14, 48, '#6a6a70', { poi: p.id });
        box(450, 791.5, 7, 1, 7, '#f2f2f7', { z0: 36 });
      } else if (p.id === 'mp2') {
        box(150, 912, 44, 12, 4, '#4a4a4f', { poi: p.id });
        const wheel = new THREE.Group(); wheel.position.set(150 * S, 64 * H, 912 * S);
        const rim = new THREE.Mesh(new THREE.RingGeometry(2.85, 3.05, 48), new THREE.MeshLambertMaterial({ color: 0xd1d1d6, side: THREE.DoubleSide }));
        wheel.add(rim);
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * Math.PI * 2;
          const sp = new THREE.Mesh(new THREE.BoxGeometry(.06, 3, .06), mat('#8e8e93')); sp.position.set(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0); sp.rotation.z = a - Math.PI / 2; wheel.add(sp);
          const gd = new THREE.Mesh(new THREE.BoxGeometry(.35, .35, .35), glowMat(['#ff9f0a', '#bf5af2', '#40c8e0', '#ff6482'][i % 4])); gd.position.set(Math.cos(a) * 3, Math.sin(a) * 3, 0); wheel.add(gd);
        }
        scene.add(wheel); spinners.push(wheel);
        [-1, 1].forEach(k => { const leg = new THREE.Mesh(new THREE.BoxGeometry(.12, 13.2, .12), mat('#8e8e93')); leg.position.set((150 + k * 10) * S, 6.6, 912 * S); leg.rotation.z = k * .24; scene.add(leg); });
        tag(rim, p.id);
      } else if (p.id === 'mp3') {
        box(p.x, p.y + 2, 10, 10, 3, '#55555a', { poi: p.id });
        cyl(p.x, p.y + 2, .8, 62, '#d1d1d6');
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.4, 8, 1), new THREE.MeshLambertMaterial({ color: 0xf5f5f7, side: THREE.DoubleSide }));
        flag.position.set(p.x * S + 2, 62 * H - .7, (p.y + 2) * S); scene.add(flag); flags.push(flag); tag(flag, p.id);
      } else if (p.id === 'mp4') {
        [[0, 14, '#ececf0'], [14, 12, '#c0392b'], [26, 12, '#ececf0'], [38, 10, '#c0392b']].forEach(([z0, h, col]) => cyl(p.x, p.y, 9, h, col, { z0, poi: p.id }));
        cyl(p.x, p.y, 6.5, 7, null, { z0: 48, m: glowMat('#fff3b0'), poi: p.id });
        const beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, 26, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        beam.geometry.translate(0, -13, 0); beam.rotation.z = Math.PI / 2;
        const pivot = new THREE.Group(); pivot.position.set(p.x * S, 51.5 * H, p.y * S); pivot.add(beam); scene.add(pivot); lighthouse = pivot;
      }
    },
  };
  const spinners = [], flags = []; let lighthouse = null;
  for (const p of POIS) POI_3D[p.type]?.(p);

  // camping: corturi mici (aceleași poziții ca în 2D), copaci rotunzi
  const tentGeo = new THREE.ConeGeometry(1, 1, 4); tentGeo.translate(0, .5, 0);
  const tentPos = [];
  for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) { const x = 66 + c * 31 + (r % 2) * 9, y = 146 + r * 29; if (x <= 205) tentPos.push([x, y, r, c]); }
  const tents = new THREE.InstancedMesh(tentGeo, new THREE.MeshLambertMaterial(), tentPos.length);
  const TENT = ['#5a5a5f', '#66666b', '#4d5a53', '#5a4f57', '#6a6259', '#4f5666'].map(c => new THREE.Color(c));
  const m4 = new THREE.Matrix4();
  tentPos.forEach(([x, y, r, c], i) => { m4.compose(new THREE.Vector3(x * S, 0, y * S), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), new THREE.Vector3(1.05, 1.1, .8)); tents.setMatrixAt(i, m4); tents.setColorAt(i, TENT[(r * 3 + c) % TENT.length]); });
  scene.add(tents);
  const treeGeo = new THREE.SphereGeometry(1, 10, 8); treeGeo.translate(0, 1, 0);
  const trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshLambertMaterial({ color: 0x2c4434 }), TREES.length);
  TREES.forEach(([x, y], i) => { const r = (11 + (i % 3) * 3) * S; m4.compose(new THREE.Vector3(x * S, 0, y * S), new THREE.Quaternion(), new THREE.Vector3(r, r * 1.1, r)); trees.setMatrixAt(i, m4); });
  scene.add(trees);

  // ---- decor bogat: câte un singur draw call pe tip (InstancedMesh), aceleași poziții ca pe 2D ----
  const D = decor();
  const inst = (geo, mat, list, fn) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((it, i) => { fn(it, i); m.setMatrixAt(i, m4); }); m.instanceMatrix.needsUpdate = true; scene.add(m); return m; };
  const q0 = new THREE.Quaternion(), yRot = r => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r, 0));
  // pini: două conuri suprapuse, cu variație de scară și rotație
  const pineGeo = new THREE.ConeGeometry(1, 2.4, 7); pineGeo.translate(0, 1.6, 0);
  const pineTop = new THREE.ConeGeometry(.7, 1.6, 7); pineTop.translate(0, 2.9, 0);
  const pineMat = new THREE.MeshLambertMaterial({ color: 0x24563a });
  inst(pineGeo, pineMat, D.pines, t => m4.compose(new THREE.Vector3(t.x * S, 0, t.y * S), yRot(t.r), new THREE.Vector3(1, 1, 1).multiplyScalar(t.s * 1.3)));
  inst(pineTop, new THREE.MeshLambertMaterial({ color: 0x2f6e48 }), D.pines, t => m4.compose(new THREE.Vector3(t.x * S, 0, t.y * S), yRot(t.r), new THREE.Vector3(1, 1, 1).multiplyScalar(t.s * 1.3)));
  // palmieri: trunchi subțire + coroană turtită
  const trunkGeo = new THREE.CylinderGeometry(.12, .2, 3.2, 6); trunkGeo.translate(0, 1.6, 0);
  inst(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x7a5a36 }), D.palms, t => m4.compose(new THREE.Vector3(t.x * S, 0, t.y * S), q0, new THREE.Vector3(1, t.s, 1)));
  const crownGeo = new THREE.ConeGeometry(1.5, .7, 7); crownGeo.rotateX(Math.PI); crownGeo.translate(0, 3.3, 0);
  inst(crownGeo, new THREE.MeshLambertMaterial({ color: 0x2f7a4c }), D.palms, t => m4.compose(new THREE.Vector3(t.x * S, 0, t.y * S), yRot(t.r), new THREE.Vector3(t.s, t.s, t.s)));
  // stâlpișori cu lumină caldă pe aleile principale
  const poleGeo = new THREE.CylinderGeometry(.06, .08, 1.8, 5); poleGeo.translate(0, .9, 0);
  inst(poleGeo, new THREE.MeshLambertMaterial({ color: 0x3a3442 }), D.lamps, l => m4.compose(new THREE.Vector3(l.x * S, 0, l.y * S), q0, new THREE.Vector3(1, 1, 1)));
  const bulbGeo = new THREE.SphereGeometry(.22, 8, 6); bulbGeo.translate(0, 1.9, 0);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  inst(bulbGeo, bulbMat, D.lamps, l => m4.compose(new THREE.Vector3(l.x * S, 0, l.y * S), q0, new THREE.Vector3(1, 1, 1)));
  // umbrele pe plajă
  const umbGeo = new THREE.ConeGeometry(.75, .35, 8); umbGeo.translate(0, 1.15, 0);
  const umb = inst(umbGeo, new THREE.MeshLambertMaterial(), D.umbrellas, u => m4.compose(new THREE.Vector3(u.x * S, 0, u.y * S), q0, new THREE.Vector3(1, 1, 1)));
  const UMB = [0xff5a8a, 0x22d3ee, 0xd6ff54].map(c => new THREE.Color(c)); D.umbrellas.forEach((u, i) => umb.setColorAt(i, UMB[u.c])); umb.instanceColor.needsUpdate = true;
  // bărci mici pe mare, cu luminițe, și pontonul
  const hullGeo = new THREE.BoxGeometry(3.2, .5, 1.1); hullGeo.translate(0, .3, 0);
  inst(hullGeo, new THREE.MeshLambertMaterial({ color: 0xe8e4dc }), D.boats, b => m4.compose(new THREE.Vector3(b.x * S, 0, b.y * S), yRot(b.r * Math.PI / 180), new THREE.Vector3(1, 1, 1)));
  const blGeo = new THREE.SphereGeometry(.16, 6, 5); blGeo.translate(0, .8, 0);
  inst(blGeo, bulbMat, D.boats, b => m4.compose(new THREE.Vector3(b.x * S, 0, b.y * S), q0, new THREE.Vector3(1, 1, 1)));
  const pier = new THREE.Mesh(new THREE.BoxGeometry(D.pier.len * S, .25, 1), new THREE.MeshLambertMaterial({ color: 0x6b5440 }));
  pier.position.set((D.pier.x + D.pier.len / 2) * S, .2, D.pier.y * S); scene.add(pier);

  // ---- filtrul „Densitate”: același canvas ca pe 2D, ca textură pe un plan lipit de teren ----
  const heatTex = new THREE.CanvasTexture(heatCanvas); heatTex.colorSpace = THREE.SRGBColorSpace;
  const heatPlane = new THREE.Mesh(new THREE.PlaneGeometry((HEAT_BOX.x1 - HEAT_BOX.x0) * S, (HEAT_BOX.y1 - HEAT_BOX.y0) * S),
    new THREE.MeshBasicMaterial({ map: heatTex, transparent: true, opacity: .72, depthWrite: false, toneMapped: false, fog: false }));
  heatPlane.rotation.x = -Math.PI / 2;
  heatPlane.position.set((HEAT_BOX.x0 + HEAT_BOX.x1) / 2 * S, .18, (HEAT_BOX.y0 + HEAT_BOX.y1) / 2 * S);
  heatPlane.renderOrder = 1; heatPlane.visible = false; heatPlane.raycast = () => { }; // nu blochează tap-urile
  scene.add(heatPlane);
  function setDensity(on, fresh = false) { heatPlane.visible = !!on; if (fresh) heatTex.needsUpdate = true; }

  // ================= scene =================
  const stageObjs = [];
  const beamGeo = new THREE.ConeGeometry(2.2, 22, 16, 1, true); beamGeo.translate(0, -11, 0);
  const personGeo = new THREE.CapsuleGeometry(.16, .5, 2, 5); personGeo.translate(0, .45, 0);
  for (const s of STAGES) {
    const g = new THREE.Group();
    g.position.set(s.x * S, 0, s.y * S);
    g.rotation.y = Math.PI / 2 - FACING[s.id] * Math.PI / 180; // fața scenei spre +Z local
    const col = new THREE.Color(s.color);
    const dark = mat('#2c2c31');
    const deck = new THREE.Mesh(new THREE.BoxGeometry(13, 1.2, 6), dark); deck.position.set(0, .6, -1); g.add(deck);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(13.2, .25, .25), new THREE.MeshBasicMaterial({ color: col })); edge.position.set(0, 1.25, 2); g.add(edge);
    const screenTex = imgTexture(logoUrl(s.logo), 512, 366, 'contain', '#08050f'); // fără artist: logo-ul scenei
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(7, 5), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
    screen.position.set(0, 5, -3.6); g.add(screen);
    const sideMat = new THREE.MeshBasicMaterial({ color: col, toneMapped: false });
    [-5.2, 5.2].forEach(x => { const sm = new THREE.Mesh(new THREE.PlaneGeometry(2, 4.2), sideMat); sm.position.set(x, 4.8, -3.5); g.add(sm); });
    const truss = mat('#55555c');
    [-6.4, 6.4].forEach(x => { const t = new THREE.Mesh(new THREE.BoxGeometry(.4, 9, .4), truss); t.position.set(x, 4.5, 1.6); g.add(t); const t2 = t.clone(); t2.position.z = -3.8; g.add(t2); });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14, .5, 6.6), dark); roof.position.set(0, 9.2, -1.1); roof.rotation.x = -.06; g.add(roof);
    const roofLip = new THREE.Mesh(new THREE.BoxGeometry(14, .18, .18), new THREE.MeshBasicMaterial({ color: col })); roofLip.position.set(0, 9.0, 2.2); g.add(roofLip);
    [-8, 8].forEach(x => { const sp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8, 1.2), mat('#1f1f23')); sp.position.set(x, 4, .4); g.add(sp); });
    // backstage + masa de mixaj, ca în 2D
    [-4.2, 0, 4.2].forEach(x => { const c = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 1.2), mat('#47474c')); c.position.set(x, 1, -7.5); g.add(c); });
    const foh = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 1.4), mat('#3a3a3f')); foh.position.set(0, .8, 12.8); g.add(foh);
    const beams = [];
    const beamMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const whiteBeam = beamMat.clone(); whiteBeam.color = new THREE.Color(0xffffff); whiteBeam.opacity = .08;
    [-5, -2, 2, 5].forEach((x, i) => {
      const b = new THREE.Mesh(beamGeo, i % 2 ? beamMat : whiteBeam);
      b.position.set(x, 9, 1.8); b.userData.phase = i * 1.3; b.rotation.x = .9; g.add(b); beams.push(b);
    });
    const light = new THREE.PointLight(col, 60, 40, 1.6); light.position.set(0, 7, 6); g.add(light);
    const max = Math.round(220 + s.capacity / 100);
    const crowdMesh = new THREE.InstancedMesh(personGeo, new THREE.MeshLambertMaterial(), max);
    const people = [];
    for (let i = 0; i < max; i++) {
      const r = Math.sqrt(Math.random()), th = Math.random() * Math.PI * 2;
      people.push({ x: Math.cos(th) * r * 6.5, z: 9 + Math.sin(th) * r * 8.5, ph: Math.random() * 6.28, d: r });
      crowdMesh.setColorAt(i, Math.random() < .12 ? col : new THREE.Color().setHSL(.65, .06, .5 + Math.random() * .25));
    }
    people.sort((a, b) => a.d - b.d);
    g.add(crowdMesh);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(16, 11, 10), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, 5, -1); hit.userData.stage = s.id; g.add(hit); pickables.push(hit);
    scene.add(g);
    const lab = document.createElement('button');
    lab.className = 'label3d'; lab.style.setProperty('--c', s.color);
    lab.innerHTML = `<img class="l3-logo" src="${logoUrl(s.logo)}" alt=""><span class="l3-name">${s.name}</span><span class="l3-live"></span><span class="l3-ava" hidden></span>`;
    lab.addEventListener('click', () => onStage?.(s.id));
    labels.appendChild(lab);
    stageObjs.push({ s, g, beams, light, crowdMesh, people, screenMat: screen.material, lab, lastArtist: null });
  }

  // ================= pini (iconițele din 2D), mereu cu fața spre cameră, mărime constantă pe ecran =================
  const pinGeo = new THREE.PlaneGeometry(1, 1);
  const pins = POIS.map(p => {
    const T = POI_TYPES[p.type];
    const m = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ map: svgTexture(pinSvg(T.color, p.icon || T.icon), 128), transparent: true, depthTest: false, toneMapped: false, fog: false }));
    m.renderOrder = 10; m.position.set(p.x * S, 6.5, p.y * S); m.userData.poi = p.id; m.userData.layer = p.type === 'water' ? 'water' : (p.type === 'food' || p.type === 'bar') ? 'food' : 'services';
    scene.add(m); pickables.push(m);
    return m;
  });
  let selected = null;

  // ================= zona comorii (medalion transparent pe sol) =================
  const tz = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: svgTexture(treasureSvg(), 512), transparent: true, opacity: .45, depthWrite: false, toneMapped: false }));
  tz.rotation.x = -Math.PI / 2; tz.position.y = .12; tz.scale.set(22, 22, 1); scene.add(tz);

  // ================= eu: punct albastru; în navigare, săgeată =================
  const meMesh = new THREE.Mesh(new THREE.SphereGeometry(.9, 16, 12), new THREE.MeshBasicMaterial({ color: 0x0A84FF }));
  const meRing = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.8, 32), new THREE.MeshBasicMaterial({ color: 0x0A84FF, transparent: true, opacity: .5, side: THREE.DoubleSide }));
  meRing.rotation.x = -Math.PI / 2; scene.add(meMesh, meRing);
  const arrowShape = s => { const sh = new THREE.Shape(); sh.moveTo(0, 2.1 * s); sh.lineTo(1.55 * s, -1.5 * s); sh.lineTo(0, -.75 * s); sh.lineTo(-1.55 * s, -1.5 * s); sh.closePath(); return new THREE.ShapeGeometry(sh); };
  const arrow = new THREE.Group();
  const aw = new THREE.Mesh(arrowShape(1.25), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })); aw.rotation.x = -Math.PI / 2;
  const ab = new THREE.Mesh(arrowShape(1), new THREE.MeshBasicMaterial({ color: 0x0A84FF, side: THREE.DoubleSide, toneMapped: false })); ab.rotation.x = -Math.PI / 2; ab.position.y = .02;
  arrow.add(aw, ab); arrow.visible = false; scene.add(arrow);
  // prietenii: beacon pe teren (inel + rază verticală discretă) și un pin HTML cu avatar și prenume, apăsabil
  const fRingGeo = new THREE.RingGeometry(1.1, 1.6, 32); fRingGeo.rotateX(-Math.PI / 2);
  const fBeamGeo = new THREE.CylinderGeometry(.18, .18, 9, 10, 1, true); fBeamGeo.translate(0, 4.5, 0);
  const friendMeshes = new Map(); // id -> { g, ring, beam, lab, key }
  function friendLabel(f) {
    const lab = document.createElement('button');
    lab.type = 'button'; lab.className = 'f3d'; lab.style.setProperty('--c', f.color);
    lab.setAttribute('aria-label', `${f.name}, prieten`);
    const av = document.createElement('span'); av.className = 'f3d-av';
    if (f.photo) { const im = document.createElement('img'); im.src = f.photo; im.alt = ''; av.appendChild(im); }
    else { const b = document.createElement('b'); b.textContent = (f.name[0] || '?').toUpperCase(); av.appendChild(b); }
    const dot = document.createElement('i'); dot.className = 'f3d-dot'; av.appendChild(dot);
    const nm = document.createElement('span'); nm.className = 'f3d-name'; nm.textContent = f.name;
    lab.append(av, nm);
    lab.addEventListener('click', e => { e.stopPropagation(); onFriend?.(f.id); });
    labels.appendChild(lab);
    return lab;
  }

  // ================= traseu (panglică roz GTA) + destinație =================
  const routeG = new THREE.Group(); scene.add(routeG);
  const routeMats = [
    new THREE.MeshBasicMaterial({ color: 0xff2e97, transparent: true, opacity: .22, depthWrite: false, toneMapped: false, fog: false }),
    new THREE.MeshBasicMaterial({ color: 0xffc3e3, toneMapped: false, fog: false }),
    new THREE.MeshBasicMaterial({ color: 0xff2e97, toneMapped: false, fog: false }),
  ];
  function ribbon(pts, w, y) {
    // bandă plată pe sol, cu colțuri rotunjite simplu (un mic disc la fiecare vârf)
    const pos = [];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2;
      pos.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz);
    }
    for (const [x, z] of pts) for (let k = 0; k < 12; k++) {
      const a0 = k / 12 * Math.PI * 2, a1 = (k + 1) / 12 * Math.PI * 2;
      pos.push(x, y, z, x + Math.cos(a1) * w / 2, y, z + Math.sin(a1) * w / 2, x + Math.cos(a0) * w / 2, y, z + Math.sin(a0) * w / 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }
  const dest = new THREE.Group();
  const destBeam = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 16, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xff2e97, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  destBeam.position.y = 8;
  const destRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.5, 32), new THREE.MeshBasicMaterial({ color: 0xff2e97, side: THREE.DoubleSide, toneMapped: false })); destRing.rotation.x = -Math.PI / 2; destRing.position.y = .3;
  dest.add(destBeam, destRing); dest.visible = false; scene.add(dest);
  let routeKey = '', routeT = 0;
  function showRoute(r, { fit = true } = {}) {
    const now = performance.now();
    const key = r.pts.map(p => p.map(Math.round).join(',')).join(';');
    if (key === routeKey) return;
    if (!fit && now - routeT < 120) return; // în simulare reconstruim banda de cel mult ~8 ori pe secundă
    routeKey = key; routeT = now;
    clearRibbon();
    const pts = r.pts.map(([x, y]) => [x * S, y * S]);
    [[2.4, .16], [1.25, .2], [.85, .24]].forEach(([w, y], i) => routeG.add(new THREE.Mesh(ribbon(pts, w, y), routeMats[i])));
    const e = r.pts[r.pts.length - 1]; dest.position.set(e[0] * S, 0, e[1] * S); dest.visible = true;
    if (fit) fitPoints(r.pts);
  }
  function clearRibbon() { for (const m of [...routeG.children]) { m.geometry.dispose(); routeG.remove(m); } }
  function clearRoute() { clearRibbon(); routeKey = ''; dest.visible = false; }

  // ================= cameră: zbor lin + urmărire din spate în navigare =================
  let camAnim = null, follow = null, heading = 0, navOn = false;
  function camTo(target, camPos, dur = 900) {
    follow = null;
    camAnim = { t0: performance.now(), dur: Math.max(1, dur), fromT: controls.target.clone(), fromC: camera.position.clone(), target, camPos };
  }
  // vedere de sus, ușor înclinată, centrată pe (x, y); w = lățimea zonei vizibile, în unități de hartă (ca în 2D)
  function flyTo(x, y, w = 420, dur = 800) {
    if (navOn && navFollow) { follow = { x, y, w }; return; }
    const t = new THREE.Vector3(x * S, 0, y * S);
    const dist = Math.max(14, w * S * 1.5);
    camTo(t, new THREE.Vector3(t.x, dist * .82, t.z + dist * .55), dur);
  }
  // vedere de ansamblu a traseului: camera aproape de sus, depărtată cât să încapă tot pe ecranul îngust al telefonului
  function fitPoints(pts, dur = 900) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    navFollow = false;
    const dx = (Math.max(...xs) - Math.min(...xs)) * S + 8, dy = (Math.max(...ys) - Math.min(...ys)) * S + 8;
    const tanH = Math.tan(camera.fov * Math.PI / 360);
    // ~55% din înălțime e liberă între bannerul de sus și cardul de jos
    const dist = Math.max(dx / (2 * tanH * camera.aspect), dy / (2 * tanH * .55), 30);
    const t = new THREE.Vector3((Math.min(...xs) + Math.max(...xs)) / 2 * S, 0, ((Math.min(...ys) + Math.max(...ys)) / 2) * S + dist * .1);
    camTo(t, new THREE.Vector3(t.x, dist * .96, t.z + dist * .28), dur);
  }
  let navFollow = false;
  function setRotation(h, { tilt } = {}) { heading = h; if (tilt != null) navFollow = tilt; if (navFollow) follow = follow || { x: state.me.x, y: state.me.y, w: 280 }; }
  function setHeading(h) { heading = h ?? heading; }

  function focusStage(id) {
    const o = stageObjs.find(o => o.s.id === id); if (!o) return;
    const a = FACING[id] * Math.PI / 180;
    camTo(new THREE.Vector3(o.s.x * S + Math.cos(a) * 4, 3, o.s.y * S + Math.sin(a) * 4), new THREE.Vector3(o.s.x * S + Math.cos(a) * 34, 22, o.s.y * S + Math.sin(a) * 34));
  }

  // ---- interacțiune: tap pe scenă / loc ----
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    // pinii au prioritate (sunt desenați deasupra tuturor)
    const pinHit = ray.intersectObjects(pins.filter(p => p.visible), false)[0];
    const hit = pinHit || ray.intersectObjects(pickables, false)[0];
    if (!hit) return;
    if (hit.object.userData.stage) { onStage?.(hit.object.userData.stage); if (!navOn) focusStage(hit.object.userData.stage); }
    else if (hit.object.userData.poi) onPoi?.(hit.object.userData.poi);
  });

  function setDay(day) {
    scene.background = new THREE.Color(day ? 0x9cc4ff : night.bg);
    scene.fog.color = new THREE.Color(day ? 0x9cc4ff : night.fog);
    seaMat.uniforms.fogColor.value = scene.fog.color; seaMat.uniforms.day.value = day ? 1 : 0;
    hemi.intensity = day ? 2.6 : 2.1; moon.intensity = day ? 2.4 : 1.6; moon.color = new THREE.Color(day ? 0xfff2d6 : 0xc9d2ff);
    stars.visible = !day;
    // solul: pământ crem ziua, închis noaptea (texturile se fac o singură dată)
    const g = ground.material, want = day ? (groundTex.day ||= groundTexture(true)) : groundTex.night;
    if (g.map !== want) { g.map = want; g.needsUpdate = true; }
    stageObjs.forEach(o => o.beams.forEach(b => b.visible = !day));
  }

  // ---- buclă de randare (doar când e vizibilă) ----
  const v3 = new THREE.Vector3(); const dummy = new THREE.Object3D();
  const wantT = new THREE.Vector3(), wantC = new THREE.Vector3();
  let running = false, raf = 0, last = 0;
  function frame(tms) {
    raf = requestAnimationFrame(frame);
    const t = tms / 1000;
    if (tms - last < 1000 / 60 - 2) return; last = tms;
    if (camAnim) {
      const k = Math.min(1, (tms - camAnim.t0) / camAnim.dur), e = 1 - Math.pow(1 - k, 4);
      controls.target.lerpVectors(camAnim.fromT, camAnim.target, e);
      camera.position.lerpVectors(camAnim.fromC, camAnim.camPos, e);
      if (k >= 1) camAnim = null;
    } else if (follow && navFollow) {
      // camera stă în spatele săgeții, privind în direcția de mers
      const a = heading * Math.PI / 180, dx = Math.sin(a), dz = -Math.cos(a);
      const mx = state.me.x * S, mz = state.me.y * S;
      wantT.set(mx + dx * 7, 0, mz + dz * 7);
      wantC.set(mx - dx * 15, 13, mz - dz * 15);
      controls.target.lerp(wantT, .12); camera.position.lerp(wantC, .12);
    }
    controls.update();
    seaMat.uniforms.t.value = t;
    // ceața estompează doar orizontul, niciodată suprafața festivalului, oricât de departe e camera
    const camDist = camera.position.distanceTo(controls.target);
    const fNear = Math.max(180, camDist + 45), fFar = Math.max(360, camDist + 220);
    if (scene.fog.near !== fNear || scene.fog.far !== fFar) { scene.fog.near = fNear; scene.fog.far = fFar; seaMat.uniforms.fogNear.value = fNear; seaMat.uniforms.fogFar.value = fFar; }
    const r = renderer.domElement.getBoundingClientRect();
    for (const o of stageObjs) {
      const c = crowd(o.s.id);
      if (!reduce) o.beams.forEach(b => { b.rotation.z = Math.sin(t * .9 + b.userData.phase) * .5; b.rotation.x = .7 + Math.sin(t * .6 + b.userData.phase) * .25; });
      o.light.intensity = 30 + c * 70 + (reduce ? 0 : Math.sin(t * 6 + o.s.x) * 12);
      const n = Math.round(o.people.length * c);
      o.crowdMesh.count = n;
      for (let i = 0; i < n; i++) {
        const p = o.people[i];
        dummy.position.set(p.x, reduce ? 0 : Math.max(0, Math.sin(t * 7 + p.ph)) * .25 * c, p.z);
        dummy.updateMatrix(); o.crowdMesh.setMatrixAt(i, dummy.matrix);
      }
      o.crowdMesh.instanceMatrix.needsUpdate = true;
      v3.set(o.s.x * S, 11.5, o.s.y * S).project(camera);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2;
      o.lab.style.transform = `translate(${(v3.x * .5 + .5) * r.width}px, ${(-v3.y * .5 + .5) * r.height}px) translate(-50%, -100%)`;
      o.lab.style.opacity = vis ? 1 : 0;
    }
    // pinii: cu fața spre cameră și ~30 px pe ecran, oricât de departe
    const px = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, r.height);
    for (const pm of pins) {
      pm.quaternion.copy(camera.quaternion);
      const d = camera.position.distanceTo(pm.position);
      pm.scale.setScalar(d * px * (pm.userData.poi === selected ? 46 : 30));
    }
    if (!reduce) { spinners.forEach(w => { w.rotation.z = t * .15; }); flags.forEach(f => { f.rotation.y = Math.sin(t * 1.4) * .25; }); if (lighthouse) lighthouse.rotation.y = t * .6; }
    const mx = state.me.x * S, mz = state.me.y * S;
    meMesh.position.set(mx, 1.2 + Math.sin(t * 3) * .2, mz);
    meRing.position.set(mx, .15, mz);
    meRing.scale.setScalar(1 + (t % 1.5) * .6); meRing.material.opacity = .6 - (t % 1.5) * .4;
    meMesh.visible = !navOn; arrow.visible = navOn;
    arrow.position.set(mx, .35, mz); arrow.rotation.y = -heading * Math.PI / 180;
    destRing.scale.setScalar(1 + (t % 1.4) * .5);
    const fr = friends(); const ids = new Set(fr.map(f => f.id));
    const showF = friendsShown() && layerOn.friends;
    for (const [k, o] of friendMeshes) if (!ids.has(k)) { scene.remove(o.g); o.ring.material.dispose(); o.beam.material.dispose(); o.lab.remove(); friendMeshes.delete(k); }
    for (const f of fr) {
      let o = friendMeshes.get(f.id);
      const key = `${f.name}|${f.color}|${f.photo || ''}`;
      if (o && o.key !== key) { scene.remove(o.g); o.ring.material.dispose(); o.beam.material.dispose(); o.lab.remove(); o = null; }
      if (!o) {
        const col = new THREE.Color(f.color), g = new THREE.Group();
        const ring = new THREE.Mesh(fRingGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .85, depthWrite: false }));
        const beam = new THREE.Mesh(fBeamGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .28, depthWrite: false }));
        ring.position.y = .12; g.add(ring, beam); scene.add(g);
        o = { g, ring, beam, lab: friendLabel(f), key }; friendMeshes.set(f.id, o);
      }
      o.g.visible = showF; o.g.position.set(f.x * S, 0, f.y * S);
      if (!reduce) { const k = 1 + (t % 1.6) * .35; o.ring.scale.setScalar(k); o.ring.material.opacity = .85 - (t % 1.6) * .4; }
      o.lab.dataset.fresh = friendFresh(f);
      v3.set(f.x * S, 9.6, f.y * S).project(camera);
      const vis = showF && v3.z < 1 && Math.abs(v3.x) < 1.15 && Math.abs(v3.y) < 1.15;
      o.lab.style.transform = `translate(${(v3.x * .5 + .5) * r.width}px, ${(-v3.y * .5 + .5) * r.height}px) translate(-50%, -100%)`;
      o.lab.style.visibility = vis ? 'visible' : 'hidden';
    }
    renderer.render(scene, camera);
  }

  const layerOn = { water: true, food: true, services: true, friends: true, hunt: true };
  // filtru rapid: pinii din alte categorii se ascund (pe 3D estomparea nu se citește)
  let filt = null;
  const catOf = id => { const p = POIS.find(q => q.id === id); return p.type === 'meet' || p.type === 'gate' ? 'repere' : ['food', 'bar', 'water', 'wc', 'medic'].includes(p.type) ? p.type : 'other'; };
  function setFilter(cat) { filt = cat || null; pins.forEach(p => { p.visible = layerOn[p.userData.layer] !== false && (!filt || catOf(p.userData.poi) === filt); }); }
  function setLayer(name, on) { layerOn[name] = on; setFilter(filt); if (name === 'hunt') updateHunt(); }
  function updateHunt() {
    const tr = state.hunt.joined ? TREASURES.find(t => t.id === state.hunt.active && !state.hunt.found.includes(t.id)) : null;
    tz.visible = !!tr && layerOn.hunt;
    if (tr) tz.position.set((tr.x + Math.sin(tr.x) * 40) * S, .12, (tr.y + Math.cos(tr.y) * 40) * S);
  }
  function update() {
    for (const o of stageObjs) {
      const slot = playing(o.s.id);
      const a = slot ? artistById[slot.artist] : null;
      const key = a?.id || 'none';
      if (key !== o.lastArtist) {
        o.lastArtist = key;
        o.lab.querySelector('.l3-live').textContent = a ? `● ${a.name}` : 'pauză';
        // cerculețul cu poza artistului live, în colțul din dreapta sus al etichetei
        const av = o.lab.querySelector('.l3-ava'), ph = a && artistPhoto(a.id);
        av.hidden = !a; av.replaceChildren();
        if (ph) { const im = document.createElement('img'); im.src = ph; im.alt = ''; av.appendChild(im); }
        else if (a) { const b = document.createElement('b'); b.textContent = a.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase(); av.appendChild(b); }
        o.screenMat.map?.dispose();
        const photo = a && artistPhoto(a.id, true);
        o.screenMat.map = photo ? imgTexture(photo, 512, 366) : imgTexture(logoUrl(o.s.logo), 512, 366, 'contain', '#08050f');
        o.screenMat.needsUpdate = true;
      }
    }
    updateHunt();
  }

  function resize() {
    const r = host.getBoundingClientRect();
    if (!r.width) return;
    renderer.setSize(r.width, r.height, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
    // zoom-out maxim = festivalul întreg în lățimea ecranului (+5%); pe ecran lat ~160, pe telefon îngust mai mult
    const tanH = Math.tan(camera.fov * Math.PI / 360);
    controls.maxDistance = Math.max(160, Math.min(260, FEST_W / (2 * tanH * camera.aspect) * 1.05));
  }
  new ResizeObserver(resize).observe(host);
  resize(); update();

  return {
    start() { if (!running) { running = true; resize(); raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    update, focusStage, setDay, setLayer, setFilter,
    // aceeași interfață ca harta 2D, folosită de modul de navigare
    setDensity, flyTo, fitPoints, showRoute, clearRoute, setHeading, setRotation,
    setNav(on) { navOn = on; if (!on) { navFollow = false; follow = null; clearRoute(); } },
    select(id) { selected = id; },
    get view() { return { w: 280 }; },
  };
}
