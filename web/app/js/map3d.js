// Harta 3D: scenă three.js generată procedural (fără modele grele de descărcat), optimizată pentru telefon.
import * as THREE from '../../vendor/three.bundle.min.js';
import { STAGES, POIS, POI_TYPES, MAP_W, MAP_H } from './data.js';
import { playing, crowd, artistById, NODES, EDGES, state, friends } from './store.js';
import { portrait } from './art.js';

const S = 0.1; // 1 unitate hartă = 0.1 unități 3D
const FACING = { horizon: 90, dome: 0, dune: 180, lagoon: 215, sunset: 10 };
const COAST = 'M865 0 C 830 180, 880 300, 845 420 S 905 690, 880 820 S 850 1080, 900 1200 S 935 1340, 925 1400';

function coastPoints(n = 80) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden';
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', COAST); svg.appendChild(p); document.body.appendChild(svg);
  const L = p.getTotalLength(), pts = [];
  for (let i = 0; i <= n; i++) { const q = p.getPointAtLength((i / n) * L); pts.push([q.x - 48, q.y]); }
  svg.remove();
  return pts;
}

function groundTexture(coast) {
  const c = document.createElement('canvas');
  c.width = 1400; c.height = 1750;
  const ctx = c.getContext('2d');
  // canvasul acoperă hartă de la x -200..1200, y -200..1550
  ctx.translate(200, 200);
  const g = ctx.createLinearGradient(0, 0, 0, MAP_H);
  g.addColorStop(0, '#3a3170'); g.addColorStop(1, '#2f2862');
  ctx.fillStyle = g; ctx.fillRect(-200, -200, 1400, 1800);
  // nisip
  ctx.beginPath(); ctx.moveTo(coast[0][0] - 60, -200);
  coast.forEach(([x, y]) => ctx.lineTo(x - 60, y));
  ctx.lineTo(1200, 1600); ctx.lineTo(1200, -200); ctx.closePath();
  ctx.fillStyle = '#6b5878'; ctx.fill();
  // iarbă
  ctx.fillStyle = '#1f3a3c';
  [[90, 600, 90], [90, 1080, 90], [300, 1300, 80], [600, 160, 110]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.ellipse(x, y, r, r * .7, 0, 0, 7); ctx.fill(); });
  // camping
  ctx.fillStyle = '#332b66'; ctx.beginPath(); ctx.roundRect(45, 125, 170, 230, 26); ctx.fill();
  // alei
  ctx.lineCap = 'round';
  for (const [w, col] of [[30, '#4b4396'], [18, '#5d55b0']]) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
    for (const [a, b] of EDGES) { ctx.moveTo(...NODES[a]); ctx.lineTo(...NODES[b]); }
    ctx.stroke();
  }
  // zonele publicului
  for (const s of STAGES) {
    const a = FACING[s.id] * Math.PI / 180;
    ctx.save(); ctx.translate(s.x + Math.cos(a) * 90, s.y + Math.sin(a) * 90); ctx.rotate(a);
    ctx.fillStyle = s.color + '22'; ctx.beginPath(); ctx.ellipse(0, 0, 65, 95, 0, 0, 7); ctx.fill(); ctx.restore();
  }
  // gard
  ctx.setLineDash([3, 12]); ctx.strokeStyle = '#8B5CF680'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(30, 110, 798, 1220, 30); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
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

export function createMap3D(host, { onStage }) {
  host.innerHTML = '';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  const labels = document.createElement('div'); labels.className = 'labels3d'; host.appendChild(labels);

  const scene = new THREE.Scene();
  const night = { bg: 0x0a0622, fog: 0x0a0622 };
  scene.background = new THREE.Color(night.bg);
  scene.fog = new THREE.Fog(night.fog, 120, 260);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 600);
  camera.position.set(30, 120, 175);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.set(48, 0, 72);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.maxPolarAngle = 1.32; controls.minDistance = 25; controls.maxDistance = 230;
  controls.screenSpacePanning = false;

  // lumini
  const hemi = new THREE.HemisphereLight(0xa89bff, 0x2a1f60, 1.7); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xbcc8ff, 1.4); moon.position.set(-60, 120, -40); scene.add(moon);

  // sol
  const coast = coastPoints();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 175), new THREE.MeshLambertMaterial({ map: groundTexture(coast) }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(50, 0, 67.5); scene.add(ground);

  // mare animată
  const shape = new THREE.Shape();
  const lastC = coast[coast.length - 1];
  shape.moveTo(coast[0][0] * S, 30);
  coast.forEach(([x, y]) => shape.lineTo(x * S, -y * S));
  shape.lineTo(lastC[0] * S, -lastC[1] * S - 40); shape.lineTo(260, -lastC[1] * S - 40); shape.lineTo(260, 30); shape.closePath();
  const seaMat = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: { t: { value: 0 }, fogColor: { value: new THREE.Color(night.fog) }, fogNear: { value: 120 }, fogFar: { value: 260 }, day: { value: 0 } },
    vertexShader: `varying vec2 vP; varying float vFogDepth; void main(){ vP = position.xy; vec4 mv = modelViewMatrix*vec4(position,1.); vFogDepth=-mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float t; uniform float day; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec2 vP; varying float vFogDepth;
      void main(){ float w = sin(vP.x*1.3 + t*1.2 + sin(vP.y*.35)*2.)*.5+.5; float w2 = sin(vP.x*.6 - t*.8 + vP.y*.15)*.5+.5;
      vec3 deep = mix(vec3(.02,.06,.18), vec3(.05,.35,.6), day); vec3 hi = mix(vec3(.2,.45,1.), vec3(.6,.9,1.), day);
      vec3 c = mix(deep, hi, pow(w*w2, 6.)*.9);
      float f = smoothstep(fogNear, fogFar, vFogDepth); gl_FragColor = vec4(mix(c, fogColor, f), .96); }`,
  });
  const sea = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.y = 0.05; scene.add(sea);

  // stele
  const starGeo = new THREE.BufferGeometry(); const sp = [];
  for (let i = 0; i < 600; i++) { const r = 300, th = Math.random() * Math.PI * 2, ph = Math.random() * 1.2; sp.push(50 + r * Math.cos(th) * Math.cos(ph), 30 + r * Math.sin(ph), 70 + r * Math.sin(th) * Math.cos(ph)); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: false, transparent: true, opacity: .7, fog: false }));
  scene.add(stars);

  // copaci și corturi (instanțiate = ieftin)
  const treeGeo = new THREE.ConeGeometry(1.4, 4, 6); treeGeo.translate(0, 2, 0);
  const tpos = [[70, 520], [95, 560], [60, 640], [90, 1000], [60, 1080], [110, 1120], [250, 1300], [300, 1290], [600, 150], [650, 160], [380, 170], [340, 140], [560, 1310], [700, 1300], [760, 200], [120, 600], [40, 1180], [480, 150]];
  const trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshLambertMaterial({ color: 0x1f5a52 }), tpos.length);
  const m4 = new THREE.Matrix4();
  tpos.forEach(([x, y], i) => { const s = 0.8 + (i % 3) * .25; m4.compose(new THREE.Vector3(x * S, 0, y * S), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); trees.setMatrixAt(i, m4); });
  scene.add(trees);
  const tentGeo = new THREE.ConeGeometry(1, 1.4, 4); tentGeo.translate(0, .7, 0);
  const tents = new THREE.InstancedMesh(tentGeo, new THREE.MeshLambertMaterial(), 24);
  const tcol = [0x8B5CF6, 0xE22BD0, 0x22D3EE, 0xFFB547].map(c => new THREE.Color(c));
  for (let r = 0, i = 0; r < 6; r++) for (let c = 0; c < 4; c++, i++) {
    m4.compose(new THREE.Vector3((75 + c * 40 + (r % 2) * 12) * S, 0, (158 + r * 34) * S), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), new THREE.Vector3(1.6, 1, 1.6));
    tents.setMatrixAt(i, m4); tents.setColorAt(i, tcol[(r + c) % 4]);
  }
  scene.add(tents);

  // POI: stâlpi cu lumină colorată
  const poiGeo = new THREE.CylinderGeometry(.12, .12, 2.4, 6); poiGeo.translate(0, 1.2, 0);
  const orbGeo = new THREE.SphereGeometry(.55, 12, 8);
  for (const p of POIS) {
    const col = new THREE.Color(POI_TYPES[p.type].color);
    const pole = new THREE.Mesh(poiGeo, new THREE.MeshLambertMaterial({ color: 0x3b3570 }));
    pole.position.set(p.x * S, 0, p.y * S); scene.add(pole);
    const orb = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: col }));
    orb.position.set(p.x * S, 2.7, p.y * S); scene.add(orb);
  }

  // scene
  const stageObjs = [];
  const pickables = [];
  const beamGeo = new THREE.ConeGeometry(2.2, 22, 16, 1, true); beamGeo.translate(0, -11, 0);
  const personGeo = new THREE.CapsuleGeometry(.16, .5, 2, 5); personGeo.translate(0, .45, 0);
  for (const s of STAGES) {
    const g = new THREE.Group();
    g.position.set(s.x * S, 0, s.y * S);
    // orientare: fața scenei spre +Z local
    g.rotation.y = Math.PI / 2 - FACING[s.id] * Math.PI / 180;
    const col = new THREE.Color(s.color);
    const dark = new THREE.MeshLambertMaterial({ color: 0x3a3366 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(13, 1.2, 6), dark); deck.position.set(0, .6, -1); g.add(deck);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(13.2, .25, .25), new THREE.MeshBasicMaterial({ color: col })); edge.position.set(0, 1.25, 2); g.add(edge);
    // ecran cu artistul live
    const screenTex = svgTexture(portrait({ id: 'x', stage: s.id, name: '' }));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(7, 5), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
    screen.position.set(0, 5, -3.6); g.add(screen);
    // ecrane laterale (logo/culoare)
    const sideMat = new THREE.MeshBasicMaterial({ color: col, toneMapped: false });
    [-5.2, 5.2].forEach(x => { const sm = new THREE.Mesh(new THREE.PlaneGeometry(2, 4.2), sideMat); sm.position.set(x, 4.8, -3.5); g.add(sm); });
    // truss + acoperiș
    const truss = new THREE.MeshLambertMaterial({ color: 0x6b6890 });
    [-6.4, 6.4].forEach(x => { const t = new THREE.Mesh(new THREE.BoxGeometry(.4, 9, .4), truss); t.position.set(x, 4.5, 1.6); g.add(t); const t2 = t.clone(); t2.position.z = -3.8; g.add(t2); });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14, .5, 6.6), dark); roof.position.set(0, 9.2, -1.1); roof.rotation.x = -.06; g.add(roof);
    const roofLip = new THREE.Mesh(new THREE.BoxGeometry(14, .18, .18), new THREE.MeshBasicMaterial({ color: col })); roofLip.position.set(0, 9.0, 2.2); g.add(roofLip);
    // boxe
    [-8, 8].forEach(x => { const sp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5, 1.4), dark); sp.position.set(x, 2.5, 1); g.add(sp); });
    // fascicule
    const beams = [];
    const beamMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const whiteBeam = beamMat.clone(); whiteBeam.color = new THREE.Color(0xffffff); whiteBeam.opacity = .09;
    [-5, -2, 2, 5].forEach((x, i) => {
      const b = new THREE.Mesh(beamGeo, i % 2 ? beamMat : whiteBeam);
      b.position.set(x, 9, 1.8); b.userData.phase = i * 1.3; b.rotation.x = .9; g.add(b); beams.push(b);
    });
    // lumină reală de scenă (una per scenă)
    const light = new THREE.PointLight(col, 60, 40, 1.6); light.position.set(0, 7, 6); g.add(light);
    // public instanțiat
    const max = Math.round(220 + s.capacity / 100);
    const crowdMesh = new THREE.InstancedMesh(personGeo, new THREE.MeshLambertMaterial(), max);
    const people = [];
    for (let i = 0; i < max; i++) {
      const r = Math.sqrt(Math.random()), th = Math.random() * Math.PI * 2;
      people.push({ x: Math.cos(th) * r * 6.5, z: 9 + Math.sin(th) * r * 8.5, ph: Math.random() * 6.28, d: r });
      crowdMesh.setColorAt(i, Math.random() < .12 ? col : new THREE.Color().setHSL(.7, .2, .55 + Math.random() * .25));
    }
    people.sort((a, b) => a.d - b.d); // cei din față se umplu primii
    g.add(crowdMesh);
    // zona de pick (invizibilă, ușor de atins cu degetul)
    const hit = new THREE.Mesh(new THREE.BoxGeometry(16, 11, 10), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, 5, -1); hit.userData.stage = s.id; g.add(hit); pickables.push(hit);
    scene.add(g);
    // etichetă HTML
    const lab = document.createElement('button');
    lab.className = 'label3d'; lab.style.setProperty('--c', s.color);
    lab.innerHTML = `<span class="l3-name">${s.name}</span><span class="l3-live"></span>`;
    lab.addEventListener('click', () => onStage?.(s.id));
    labels.appendChild(lab);
    stageObjs.push({ s, g, beams, light, crowdMesh, people, screenMat: screen.material, lab, lastArtist: null });
  }

  // prieteni + eu (sfere luminoase)
  const meMesh = new THREE.Mesh(new THREE.SphereGeometry(.9, 16, 12), new THREE.MeshBasicMaterial({ color: 0x3B82F6 }));
  const meRing = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.8, 32), new THREE.MeshBasicMaterial({ color: 0x3B82F6, transparent: true, opacity: .5, side: THREE.DoubleSide }));
  meRing.rotation.x = -Math.PI / 2; scene.add(meMesh, meRing);
  const friendGeo = new THREE.SphereGeometry(.7, 12, 10);
  const friendMeshes = new Map(); // id -> mesh; lista se schimbă când oamenii intră/ies din grup

  // ---- interacțiune: tap pe scenă ----
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (hit) { onStage?.(hit.object.userData.stage); focusStage(hit.object.userData.stage); }
  });

  let focusAnim = null;
  function focusStage(id) {
    const o = stageObjs.find(o => o.s.id === id); if (!o) return;
    const a = FACING[id] * Math.PI / 180;
    const target = new THREE.Vector3(o.s.x * S + Math.cos(a) * 4, 3, o.s.y * S + Math.sin(a) * 4);
    const camTo = new THREE.Vector3(o.s.x * S + Math.cos(a) * 34, 22, o.s.y * S + Math.sin(a) * 34);
    focusAnim = { t0: performance.now(), fromT: controls.target.clone(), fromC: camera.position.clone(), target, camTo };
  }

  function setDay(day) {
    scene.background = new THREE.Color(day ? 0x9cc4ff : night.bg);
    scene.fog.color = new THREE.Color(day ? 0x9cc4ff : night.fog);
    seaMat.uniforms.fogColor.value = scene.fog.color; seaMat.uniforms.day.value = day ? 1 : 0;
    hemi.intensity = day ? 2.6 : 1.7; moon.intensity = day ? 2.4 : 1.4; moon.color = new THREE.Color(day ? 0xfff2d6 : 0xbcc8ff);
    stars.visible = !day;
    stageObjs.forEach(o => o.beams.forEach(b => b.visible = !day));
  }

  // ---- buclă de randare (doar când e vizibilă) ----
  const v3 = new THREE.Vector3(); const dummy = new THREE.Object3D();
  let running = false, raf = 0, last = 0;
  function frame(tms) {
    raf = requestAnimationFrame(frame);
    const t = tms / 1000;
    if (tms - last < 1000 / 60 - 2) return; last = tms;
    if (focusAnim) {
      const k = Math.min(1, (tms - focusAnim.t0) / 900), e = 1 - Math.pow(1 - k, 4);
      controls.target.lerpVectors(focusAnim.fromT, focusAnim.target, e);
      camera.position.lerpVectors(focusAnim.fromC, focusAnim.camTo, e);
      if (k >= 1) focusAnim = null;
    }
    controls.update();
    seaMat.uniforms.t.value = t;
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
      // etichete proiectate
      v3.set(o.s.x * S, 11.5, o.s.y * S).project(camera);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2;
      o.lab.style.transform = `translate(${(v3.x * .5 + .5) * r.width}px, ${(-v3.y * .5 + .5) * r.height}px) translate(-50%, -100%)`;
      o.lab.style.opacity = vis ? 1 : 0;
    }
    meMesh.position.set(state.me.x * S, 1.2 + Math.sin(t * 3) * .2, state.me.y * S);
    meRing.position.set(state.me.x * S, .15, state.me.y * S);
    meRing.scale.setScalar(1 + (t % 1.5) * .6); meRing.material.opacity = .6 - (t % 1.5) * .4;
    const fr = friends(); const ids = new Set(fr.map(f => f.id));
    for (const [k, m] of friendMeshes) if (!ids.has(k)) { scene.remove(m); m.material.dispose(); friendMeshes.delete(k); }
    for (const f of fr) {
      let m = friendMeshes.get(f.id);
      if (!m) { m = new THREE.Mesh(friendGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(f.color) })); scene.add(m); friendMeshes.set(f.id, m); }
      m.visible = state.buddy; m.position.set(f.x * S, 1.1, f.y * S);
    }
    renderer.render(scene, camera);
  }

  function update() {
    for (const o of stageObjs) {
      const slot = playing(o.s.id);
      const a = slot ? artistById[slot.artist] : null;
      const key = a?.id || 'none';
      if (key !== o.lastArtist) {
        o.lastArtist = key;
        o.lab.querySelector('.l3-live').textContent = a ? `● ${a.name}` : 'pauză';
        if (a) { o.screenMat.map?.dispose(); o.screenMat.map = svgTexture(portrait(a)); o.screenMat.needsUpdate = true; }
      }
    }
  }

  function resize() {
    const r = host.getBoundingClientRect();
    if (!r.width) return;
    renderer.setSize(r.width, r.height, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize(); update();

  return {
    start() { if (!running) { running = true; resize(); raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    update, focusStage, setDay,
  };
}
