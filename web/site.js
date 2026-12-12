// Site de prezentare FestOS: un iPhone 3D trece prin aplicație pe măsură ce derulezi.
// Ecranele de pe telefon sunt capturi reale din PWA (assets/screens). Datele (cozi, CrowdPulse) vin din aceeași sursă ca aplicația.
import Lenis from './vendor/lenis.min.mjs';
import { POIS, POI_TYPES } from './app/js/data.js';
import { queue } from './app/js/store.js';
import { icon } from './app/js/art.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = x => x * x * (3 - 2 * x);
const lerp = (a, b, k) => a + (b - a) * k;
const narrow = () => innerWidth < 900;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---------- intrarea de la încărcare ----------
document.body.classList.add('intro');
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('loaded')));

// ---------- iconițe (Lucide) ----------
const IC = { map: 'map', clock: 'clock', trophy: 'play', camera: 'camera', gift: 'gift', layers: 'layers', film: 'film', shield: 'shield', user: 'user', trash: 'trash', pulse: 'pulse' };
$$('[data-ic]').forEach(el => { el.innerHTML = icon(IC[el.dataset.ic] || el.dataset.ic, 21); });

// ---------- scroll fin (Lenis) ----------
const lenis = reduce ? null : new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9 });
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'); if (id.length < 2) { if (lenis) { e.preventDefault(); lenis.scrollTo(0); } return; }
  const t = $(id); if (!t) return;
  e.preventDefault();
  lenis ? lenis.scrollTo(t, { offset: -40, duration: 1.6 }) : t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
}));

// ---------- reveal: blur + ridicare, o singură dată ----------
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
$$('.reveal').forEach(el => {
  const sibs = [...el.parentElement.children].filter(c => c.classList.contains('reveal'));
  el.style.setProperty('--d', `${Math.min(sibs.indexOf(el), 4) * 0.08}s`);
  io.observe(el);
});

// ---------- cifre care cresc ----------
const fmtNum = (n, k) => k === 'k' ? n.toLocaleString('ro-RO') : String(n);
const countIO = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; countIO.unobserve(e.target);
  const el = e.target, to = +el.dataset.count, f = el.dataset.format; if (reduce) return;
  const t0 = performance.now(), dur = 1600;
  (function tick(now) { const k = clamp((now - t0) / dur, 0, 1); el.textContent = fmtNum(Math.round(to * (1 - Math.pow(1 - k, 4))), f); if (k < 1) requestAnimationFrame(tick); })(t0);
}), { threshold: 0.6 });
$$('[data-count]').forEach(el => { if (!reduce) el.textContent = '0'; countIO.observe(el); });

// ---------- manifest: cuvintele se aprind pe măsură ce derulezi ----------
const mText = $('[data-words]');
const words = mText.textContent.trim().split(/\s+/);
mText.setAttribute('aria-label', mText.textContent.trim());
mText.innerHTML = words.map(w => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
const wordEls = $$('.w', mText);

// ---------- Festival Waze în card ----------
const qHost = $('[data-queues]');
const qPois = POIS.filter(p => p.q != null).slice(0, 4);
function drawQueues() {
  qHost.innerHTML = qPois.map(p => { const q = queue(p); return `<div class="q"><b>${p.name}</b><em>${q.min} min</em><span class="bar"><i style="width:${Math.min(100, q.min * 4)}%"></i></span></div>`; }).join('');
}
drawQueues(); setInterval(drawQueues, 4000);

// ---------- CrowdPulse ----------
const pc = $('[data-pulse]');
const genres = [['hip-hop', 31], ['trap', 24], ['techno', 16], ['drum & bass', 12], ['pop', 10], ['indie', 7]];
pc.innerHTML = `<h3>Afinitate pe gen muzical · ziua 2</h3>${genres.map(([g, v], i) => `<div class="gbar"><span>${g}</span><div class="t"><i style="width:${v / 31 * 100}%;--d:${i * 0.08}s"></i></div><b>${v}%</b></div>`).join('')}
  <p class="rec">Recomandare: anunță primul un headliner hip-hop. Estimare: <b>+27%</b> bilete early-bird în prima săptămână.</p>`;
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { pc.classList.add('in'); o.disconnect(); } }, { threshold: 0.3 }).observe(pc);

// ---------- nav: margine la scroll, inversată peste secțiunile albe ----------
const nav = $('[data-nav]');
const lights = $$('.light');
function navTone() {
  nav.classList.toggle('scrolled', scrollY > 8);
  const onLight = lights.some(s => { const r = s.getBoundingClientRect(); return r.top <= 28 && r.bottom >= 28; });
  nav.classList.toggle('on-light', onLight);
}

// ---------- telefoane 2D care se așază la scroll ----------
const devices = $$('.group .device, .org .device');
function tiltDevices() {
  if (reduce) return;
  for (const el of devices) {
    const r = el.getBoundingClientRect(), k = clamp((r.top - innerHeight * 0.2) / (innerHeight * 0.8), 0, 1);
    el.style.setProperty('--tilt', `${(k * 16).toFixed(2)}deg`); el.style.setProperty('--tsc', (1 - k * 0.05).toFixed(3));
  }
}

// =====================================================================
// Povestea cu telefonul 3D
// =====================================================================
const story = $('[data-story]'), pin = $('.story-pin', story), hero = $('[data-hero]'), chapters = $$('.chapters li'), bar = $('[data-progress]');
const fallback = $('[data-fallback]');
const endLine = $('[data-end]');
const SCREENS = ['home', 'map', 'queues', 'squad', 'sos', 'play'];
// cadre cheie: p = progres în secțiune; x/y în unități de scenă; ry/rx rotații; s = ecranul afișat
const CH = [0.24, 0.39, 0.54, 0.69, 0.84];
const KEYS = [
  { p: 0.00, x: 0, y: -1.42, ry: 0, rx: -0.42, rz: 0, s: 0 },
  { p: 0.12, x: 0, y: -0.05, ry: 0, rx: -0.06, rz: 0, s: 0 },
  { p: CH[0], x: 0.78, y: 0, ry: -0.42, rx: -0.04, rz: 0.03, s: 1 },
  { p: CH[1], x: -0.78, y: 0, ry: 0.42, rx: -0.04, rz: -0.03, s: 2 },
  { p: CH[2], x: 0.78, y: 0, ry: -0.38, rx: -0.04, rz: 0.03, s: 3 },
  { p: CH[3], x: -0.78, y: 0, ry: 0.4, rx: -0.04, rz: -0.03, s: 4 },
  { p: CH[4], x: 0.78, y: 0, ry: -0.38, rx: -0.04, rz: 0.03, s: 5 },
  { p: 0.95, x: 0, y: -0.3, ry: -Math.PI, rx: 0, rz: 0, s: 5 },
  { p: 1.00, x: 0, y: -0.26, ry: -Math.PI - 0.25, rx: 0.05, rz: 0, s: 5 },
];
function pose(p) {
  let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  // ține telefonul nemișcat în jurul fiecărui capitol (pauză), apoi tranziție lină
  let k = clamp((p - a.p) / (b.p - a.p), 0, 1);
  k = smooth(clamp((k - 0.18) / 0.64, 0, 1));
  const o = {}; for (const key of ['x', 'y', 'ry', 'rx', 'rz']) o[key] = lerp(a[key], b[key], k);
  o.s = k < 0.5 ? a.s : b.s;
  if (narrow()) { o.x *= 0.08; o.y = o.y * 0.9 + (p > 0.12 ? 0.42 : 0.1); o.ry *= 0.7; if (p < 0.12) o.y -= 0.55 * (1 - p / 0.12); if (p > 0.86) o.y += 0.34 * clamp((p - 0.86) / 0.09, 0, 1); }
  return o;
}

let progress = 0;
function storyProgress() {
  const r = story.getBoundingClientRect();
  return clamp(-r.top / (r.height - innerHeight), 0, 1);
}
function updateStoryDom(p) {
  // hero: se ridică, se estompează și se blurează
  const h = clamp(p / 0.09, 0, 1);
  hero.style.setProperty('--ho', (1 - h).toFixed(3));
  hero.style.setProperty('--hy', (-h * 140).toFixed(1));
  hero.style.setProperty('--hb', (h * 14).toFixed(2));
  hero.style.setProperty('--hs', (1 - h * 0.04).toFixed(3));
  hero.classList.toggle('gone', h >= 1);
  chapters.forEach((li, i) => {
    const d = (p - CH[i]) / 0.075, a = Math.abs(d);
    const o = clamp(1 - (a - 0.55) / 0.45, 0, 1);
    li.style.setProperty('--co', o.toFixed(3));
    li.style.setProperty('--cy', (d * 36).toFixed(1));
    li.style.setProperty('--cb', ((1 - o) * 10).toFixed(2));
  });
  const fin = clamp((p - 0.915) / 0.045, 0, 1);
  endLine.style.setProperty('--co', fin.toFixed(3)); endLine.style.setProperty('--cy', ((1 - fin) * 24).toFixed(1)); endLine.style.setProperty('--cb', ((1 - fin) * 10).toFixed(2));
  pin.style.setProperty('--glow', (0.55 + 0.45 * Math.sin(p * Math.PI)).toFixed(3));
  pin.style.setProperty('--po', p > 0.12 && p < 0.97 ? 1 : 0);
  bar.parentElement.style.setProperty('--p', clamp((p - 0.12) / 0.85, 0, 1).toFixed(3));
  // fallback fără WebGL: aceeași poveste, doar ecranul se schimbă
  if (!phone) { const s = SCREENS[pose(p).s]; const img = fallback.querySelector('img'); if (!img.src.endsWith(`${s}.jpg`)) img.src = `assets/screens/${s}.jpg`; }
}

// ---------- telefonul 3D ----------
let phone = null;
async function initPhone() {
  const canvas = $('[data-phone]');
  const gl = (() => { try { return canvas.getContext('webgl2', { antialias: true, alpha: true }) || null; } catch { return null; } })();
  if (!gl || reduce) return;
  const T = await import('./vendor/three.site.min.js');
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, narrow() ? 1.75 : 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.035).texture;
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 100);
  camera.position.set(0, 0, 7.6);
  const key = new T.DirectionalLight('#ffffff', 1.4); key.position.set(3, 4, 6); scene.add(key);
  const rim = new T.DirectionalLight('#ffffff', 2.2); rim.position.set(-4, 2, -4); scene.add(rim);
  const rim2 = new T.DirectionalLight('#dfe8ff', 1.4); rim2.position.set(4, -1, -3); scene.add(rim2);

  const gltf = await new T.GLTFLoader().loadAsync('assets/models/iphone18.glb');
  const model = gltf.scene;
  const box = new T.Box3().setFromObject(model), size = box.getSize(new T.Vector3()), centre = box.getCenter(new T.Vector3());
  const k = 2.06 / size.y;
  model.scale.setScalar(k); model.position.copy(centre).multiplyScalar(-k);
  const group = new T.Group(); group.add(model); scene.add(group);

  let screen = null;
  model.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (o.material?.name === 'BASE_Glass') { o.material.transparent = true; o.material.depthWrite = false; o.renderOrder = 3; }
    if (o.name === 'Front_Screen' || o.parent?.name === 'Front_Screen') screen = o;
  });
  // UV-uri plane pe tot ecranul, ca o captură 1170×2532 să-l umple exact
  const g = screen.geometry, pos = g.attributes.position;
  g.computeBoundingBox();
  const bb = g.boundingBox, w = bb.max.x - bb.min.x, hh = bb.max.y - bb.min.y;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) - bb.min.x) / w; uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / hh; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (g.attributes.color) g.deleteAttribute('color');
  const mat = () => new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  screen.material = mat(); screen.renderOrder = 1;
  const scrB = new T.Mesh(g, mat()); scrB.material.opacity = 0; scrB.renderOrder = 2; scrB.frustumCulled = false; screen.add(scrB);

  const loader = new T.TextureLoader();
  const tex = {};
  const getTex = name => tex[name] ||= new Promise(res => loader.load(`assets/screens/${name}.jpg`, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; res(t); }));
  screen.material.map = await getTex('home'); screen.material.needsUpdate = true;
  SCREENS.forEach(getTex); // preîncarcă restul în fundal

  let shown = 'home', fading = null;
  async function showScreen(name) {
    if (name === shown || fading === name) return;
    fading = name;
    const t = await getTex(name); if (fading !== name) return;
    scrB.material.map = t; scrB.material.needsUpdate = true;
    const t0 = performance.now();
    (function step(now) {
      if (fading !== name) return;
      const a = clamp((now - t0) / 420, 0, 1); scrB.material.opacity = smooth(a);
      if (a < 1) requestAnimationFrame(step);
      else { screen.material.map = t; screen.material.needsUpdate = true; scrB.material.opacity = 0; shown = name; fading = null; }
    })(t0);
  }

  function resize() {
    const r = pin.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    // pe ecrane înguste, camera stă mai departe ca telefonul să încapă cu textul dedesubt
    camera.position.z = narrow() ? 9.2 : r.width / r.height < 1.3 ? 8.2 : 6.7;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const cur = { x: 0, y: -1.42, ry: 0, rx: -0.42, rz: 0 };
  let mx = 0, my = 0;
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  phone = {
    render(p, dt, t) {
      const target = pose(p);
      const kk = 1 - Math.exp(-dt * 7);
      for (const key of Object.keys(cur)) cur[key] = lerp(cur[key], target[key], kk);
      const idle = Math.sin(t * 0.6) * 0.025;
      group.position.set(cur.x, cur.y + idle, 0);
      group.rotation.set(cur.rx + my * 0.06, cur.ry + mx * 0.12 + Math.sin(t * 0.35) * 0.03, cur.rz);
      showScreen(SCREENS[target.s]);
      renderer.render(scene, camera);
    },
  };
  canvas.classList.add('ready');
  fallback.classList.add('hide');
}
initPhone().catch(err => { console.warn('Telefonul 3D nu s-a încărcat, rămâne varianta 2D.', err); phone = null; });

// ---------- bucla principală ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lenis?.raf(now);
  const p = storyProgress();
  progress = p;
  updateStoryDom(p);
  const sr = story.getBoundingClientRect();
  if (phone && sr.bottom > 0 && sr.top < innerHeight) phone.render(p, dt, now / 1000);
  // manifest
  const mr = mText.getBoundingClientRect();
  const mp = clamp((innerHeight * 0.85 - mr.top) / (mr.height + innerHeight * 0.35), 0, 1);
  const lit = mp * (wordEls.length + 4);
  wordEls.forEach((w, i) => w.style.setProperty('--o', reduce ? 1 : clamp(lit - i, 0.16, 1).toFixed(2)));
  navTone(); tiltDevices();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { });

// când apare o versiune nouă a aplicației, pagina se reîncarcă o singură dată
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}
