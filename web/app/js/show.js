// „Video” live pentru fundaluri: poza artistului cu Ken Burns, lumini de scenă care mătură, fum, praf în lumină,
// stroboscop pe beat și publicul în siluetă. Desenat în canvas, fără fișiere video; se oprește când nu se vede.
// Dacă există un video adevărat (ex. assets/video/<nume>.mp4), poate fi pus peste cu <video>; canvasul rămâne rezerva.

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const imgCache = new Map();
function loadImg(src) {
  if (!src) return Promise.resolve(null);
  if (!imgCache.has(src)) imgCache.set(src, new Promise(res => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }));
  return imgCache.get(src);
}
const hex = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// siluete de public: capete, umeri și mâini ridicate, generate o singură dată
function makeCrowd(seed) {
  const r = rng(seed), people = [];
  for (let row = 0; row < 3; row++) {
    const n = 16 + row * 5;
    for (let i = 0; i < n; i++) people.push({ x: (i + r() * 0.8) / n, row, s: 0.75 + row * 0.22 + r() * 0.12, hand: r() < 0.32 ? (r() < 0.5 ? -1 : 1) : 0, ph: r() * 6.28, phone: r() < 0.08 });
  }
  return people;
}

export function liveShow(canvas, { photo, colors = ['#d6ff54', '#7b2cf5'], bpm = 124, seed = 7, crowd = true, intensity = 1, focusY = 0.38, stage = false } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, raf = 0, running = false, img = null, t0 = performance.now();
  const people = makeCrowd(seed);
  const r = rng(seed * 7 + 3);
  const dust = Array.from({ length: 70 }, () => ({ x: r(), y: r(), v: 0.004 + r() * 0.012, s: 0.4 + r() * 1.4, a: 0.2 + r() * 0.6 }));
  const beams = Array.from({ length: 6 }, (_, i) => ({ ox: 0.08 + i * 0.168, sp: 0.18 + r() * 0.25, ph: r() * 6.28, c: colors[i % colors.length], w: 0.05 + r() * 0.05 }));
  let palette = colors;
  const setPhoto = async src => { img = await loadImg(src); if (!running) draw(performance.now()); };
  setPhoto(photo);

  function resize() {
    const b = canvas.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, Math.round(b.width * dpr)); H = Math.max(1, Math.round(b.height * dpr));
    canvas.width = W; canvas.height = H;
  }
  const ro = new ResizeObserver(() => { resize(); if (!running) draw(performance.now()); });
  ro.observe(canvas);
  resize();

  function draw(now) {
    const t = (now - t0) / 1000;
    const beat = (t * bpm / 60) % 1, kick = Math.pow(1 - beat, 6);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#07040d'; ctx.fillRect(0, 0, W, H);

    // poza: cover + Ken Burns lent
    if (img) {
      const z = 1.1 + 0.05 * Math.sin(t / 7) + kick * 0.006 * intensity;
      const s = Math.max(W / img.width, H / img.height) * z;
      const iw = img.width * s, ih = img.height * s;
      const px = (W - iw) / 2 + Math.sin(t / 9) * W * 0.02, py = (H - ih) * focusY + Math.cos(t / 11) * H * 0.012;
      ctx.globalAlpha = 0.92; ctx.drawImage(img, px, py, iw, ih); ctx.globalAlpha = 1;
    }
    // întunecare jos pentru text + vignetă
    let g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(7,4,13,.55)'); g.addColorStop(0.35, 'rgba(7,4,13,.05)'); g.addColorStop(0.72, 'rgba(7,4,13,.55)'); g.addColorStop(1, 'rgba(7,4,13,.97)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // scenă (fără poză): ecran LED cu egalizator, turnuri de boxe, truss cu lumini
    const trussY = stage ? H * 0.2 : -H * 0.02;
    if (stage) {
      const sx = W * 0.14, sw = W * 0.72, sy = H * 0.24, sh = H * 0.2;
      ctx.fillStyle = '#0b0714'; ctx.fillRect(W * 0.04, sy - H * 0.01, W * 0.08, H * 0.42); ctx.fillRect(W * 0.88, sy - H * 0.01, W * 0.08, H * 0.42);
      g = ctx.createLinearGradient(sx, 0, sx + sw, 0);
      g.addColorStop(0, hex(palette[1 % palette.length], 0.55)); g.addColorStop(0.5, hex(palette[0], 0.35 + kick * 0.25)); g.addColorStop(1, hex(palette[2 % palette.length] || palette[0], 0.55));
      ctx.fillStyle = g; ctx.fillRect(sx, sy, sw, sh);
      const bars = 28, bw = sw / bars;
      for (let i = 0; i < bars; i++) {
        const v = 0.25 + 0.75 * Math.abs(Math.sin(t * 2.1 + i * 0.55) * Math.cos(t * 0.7 + i * 0.21)) * (0.6 + kick * 0.4);
        ctx.fillStyle = `rgba(255,255,255,${0.12 + v * 0.22})`; ctx.fillRect(sx + i * bw + bw * 0.2, sy + sh * (1 - v), bw * 0.6, sh * v);
      }
      ctx.fillStyle = '#05030a'; ctx.fillRect(0, trussY - 3 * dpr, W, 6 * dpr);
      ctx.fillStyle = '#05030a'; ctx.fillRect(0, sy + sh, W, H * 0.03);
    }
    ctx.globalCompositeOperation = 'lighter';
    // fum colorat
    for (let i = 0; i < 3; i++) {
      const cx = W * (0.2 + 0.3 * i + 0.06 * Math.sin(t / 5 + i)), cy = H * (0.18 + 0.05 * Math.cos(t / 6 + i * 2));
      g = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.6);
      g.addColorStop(0, hex(palette[i % palette.length], 0.16 * intensity)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // lumini care mătură din truss
    for (const b of beams) {
      const ang = Math.PI / 2 + Math.sin(t * b.sp + b.ph) * 0.62;
      const ox = W * b.ox, oy = trussY, len = H * 1.25;
      const ex = ox + Math.cos(ang) * len, ey = oy + Math.sin(ang) * len, half = W * b.w * (1 + kick * 0.3);
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      g = ctx.createLinearGradient(ox, oy, ex, ey);
      g.addColorStop(0, hex(b.c, 0.5 * intensity)); g.addColorStop(0.55, hex(b.c, 0.1 * intensity)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(ox - nx * 2 * dpr, oy - ny * 2 * dpr); ctx.lineTo(ox + nx * 2 * dpr, oy + ny * 2 * dpr);
      ctx.lineTo(ex + nx * half, ey + ny * half); ctx.lineTo(ex - nx * half, ey - ny * half); ctx.closePath(); ctx.fill();
      // sursa de lumină
      g = ctx.createRadialGradient(ox, oy, 0, ox, oy, 22 * dpr);
      g.addColorStop(0, hex('#ffffff', 0.8)); g.addColorStop(0.3, hex(b.c, 0.6)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(ox - 22 * dpr, oy - 22 * dpr, 44 * dpr, 44 * dpr);
    }
    // praf în lumină
    for (const d of dust) {
      d.y -= d.v / 60; if (d.y < -0.02) { d.y = 1.02; d.x = Math.random(); }
      const x = (d.x + Math.sin(t * 0.4 + d.s * 5) * 0.01) * W, y = d.y * H;
      ctx.fillStyle = `rgba(255,255,255,${d.a * 0.45})`;
      ctx.beginPath(); ctx.arc(x, y, d.s * dpr, 0, 6.283); ctx.fill();
    }
    // stroboscop pe beat (discret)
    if (intensity > 0.6) { ctx.fillStyle = `rgba(255,255,255,${kick * 0.05 * intensity})`; ctx.fillRect(0, 0, W, H); }

    // publicul
    ctx.globalCompositeOperation = 'source-over';
    if (crowd) {
      const base = H * 1.0;
      for (const p of people) {
        const sc = p.s * H * 0.06, bob = Math.max(0, Math.sin(t * Math.PI * 2 * bpm / 120 + p.ph)) * sc * 0.18;
        const x = p.x * W, y = base - (2 - p.row) * sc * 0.55 - bob;
        ctx.fillStyle = p.row === 2 ? '#020104' : p.row === 1 ? '#07040c' : '#0d0816';
        ctx.beginPath(); ctx.ellipse(x, y - sc * 1.05, sc * 0.38, sc * 0.46, 0, 0, 6.283); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, y + sc * 0.5, sc * 1.05, sc * 1.0, 0, Math.PI, 0); ctx.lineTo(x + sc * 1.05, H); ctx.lineTo(x - sc * 1.05, H); ctx.fill();
        if (p.hand) {
          const hx = x + p.hand * sc * 0.7, wave = Math.sin(t * 3 + p.ph) * sc * 0.25;
          ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = sc * 0.28; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(hx, y); ctx.quadraticCurveTo(hx + p.hand * sc * 0.25, y - sc * 1.3, hx + wave, y - sc * 2.3); ctx.stroke();
          if (p.phone && !img) { ctx.fillStyle = `rgba(255,255,255,${0.75 + kick * 0.25})`; ctx.fillRect(hx + wave - sc * 0.16, y - sc * 2.75, sc * 0.32, sc * 0.5); }
        }
      }
    }
  }
  function loop(now) { if (!running) return; draw(now); raf = requestAnimationFrame(loop); }
  const api = {
    start() { if (running || reduce) { draw(performance.now()); return api; } running = true; raf = requestAnimationFrame(loop); return api; },
    stop() { running = false; cancelAnimationFrame(raf); return api; },
    setPhoto, setColors(c) { palette = c; beams.forEach((b, i) => b.c = c[i % c.length]); },
    destroy() { api.stop(); ro.disconnect(); },
  };
  return api;
}

// poster static (SVG) pentru festivaluri partenere: cer, fum, lumini, scenă și public, în paleta festivalului
export function posterSvg({ colors, seed = 1, w = 400, h = 500, overlay = false }) {
  const r = rng(seed), [a, b, c = a] = colors;
  const id = `ps${seed}${overlay ? 'o' : ''}`;
  const ty = overlay ? -10 : h * 0.24;
  const lights = Array.from({ length: 9 }, (_, i) => w * (0.08 + i * 0.105));
  const beams = lights.map((ox, i) => {
    const ang = Math.PI / 2 + (r() - 0.5) * 1.2, len = h * 1.1, half = 10 + r() * 22;
    const ex = ox + Math.cos(ang) * len, ey = ty + Math.sin(ang) * len, nx = -Math.sin(ang), ny = Math.cos(ang);
    return `<polygon points="${ox},${ty} ${ex + nx * half},${ey + ny * half} ${ex - nx * half},${ey - ny * half}" fill="url(#${id}b${i % 3})" opacity="${(overlay ? 0.25 : 0.55) + r() * 0.35}"/>`;
  }).join('');
  let crowd = '';
  for (let row = 0; row < 3; row++) {
    const n = 14 + row * 6, sc = 9 + row * 4, y0 = h - (2 - row) * 16;
    for (let i = 0; i < n; i++) {
      const x = (i + r() * 0.8) / n * w, fill = ['#140c22', '#0a0612', '#030206'][row];
      crowd += `<ellipse cx="${x}" cy="${y0 - sc * 1.1}" rx="${sc * 0.4}" ry="${sc * 0.48}" fill="${fill}"/><path d="M${x - sc} ${h}V${y0 + sc * 0.4}a${sc} ${sc * 0.9} 0 0 1 ${sc * 2} 0V${h}z" fill="${fill}"/>`;
      if (r() < 0.25) crowd += `<path d="M${x + sc * 0.6} ${y0} q${sc * 0.3} ${-sc * 1.3} ${sc * 0.1} ${-sc * 2.4}" stroke="${fill}" stroke-width="${sc * 0.3}" stroke-linecap="round" fill="none"/>`;
    }
  }
  const eq = Array.from({ length: 22 }, (_, i) => { const v = 0.2 + 0.8 * Math.abs(Math.sin(i * 0.7 + seed) * Math.cos(i * 0.31)); const x = w * 0.2 + i * (w * 0.6 / 22); return `<rect x="${x + 2}" y="${h * 0.3 + h * 0.2 * (1 - v)}" width="${w * 0.6 / 22 - 4}" height="${h * 0.2 * v}" rx="1.5" fill="#fff" opacity="${0.18 + v * 0.25}"/>`; }).join('');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07040d"/><stop offset=".55" stop-color="${b}" stop-opacity=".5"/><stop offset="1" stop-color="#07040d"/></linearGradient>
      ${[a, b, c].map((col, i) => `<linearGradient id="${id}b${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".95"/><stop offset=".7" stop-color="${col}" stop-opacity="0"/></linearGradient>`).join('')}
      <linearGradient id="${id}led" x1="0" x2="1"><stop offset="0" stop-color="${b}"/><stop offset=".5" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient>
      <radialGradient id="${id}h" cx=".5" cy=".36" r=".6"><stop offset="0" stop-color="${a}" stop-opacity=".5"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient>
      <filter id="${id}f"><feGaussianBlur stdDeviation="5"/></filter><filter id="${id}g"><feGaussianBlur stdDeviation="14"/></filter>
    </defs>
    ${overlay ? `<rect width="${w}" height="${h}" fill="${b}" opacity=".18"/>` : `<rect width="${w}" height="${h}" fill="url(#${id}s)"/><rect width="${w}" height="${h}" fill="url(#${id}h)"/>
    <rect x="${w * 0.2}" y="${h * 0.3}" width="${w * 0.6}" height="${h * 0.2}" fill="url(#${id}led)" opacity=".5" filter="url(#${id}g)"/>
    <rect x="${w * 0.2}" y="${h * 0.3}" width="${w * 0.6}" height="${h * 0.2}" rx="3" fill="url(#${id}led)" opacity=".42"/>${eq}
    <rect x="${w * 0.05}" y="${h * 0.29}" width="${w * 0.1}" height="${h * 0.4}" fill="#0a0612"/><rect x="${w * 0.85}" y="${h * 0.29}" width="${w * 0.1}" height="${h * 0.4}" fill="#0a0612"/>
    <rect x="0" y="${ty - 3}" width="${w}" height="6" fill="#05030a"/>`}
    <g style="mix-blend-mode:screen" filter="url(#${id}f)">${beams}</g>
    ${overlay ? '' : lights.map(x => `<circle cx="${x}" cy="${ty}" r="3.5" fill="#fff"/><circle cx="${x}" cy="${ty}" r="10" fill="${a}" opacity=".5" filter="url(#${id}f)"/>`).join('')}
    <g>${crowd}</g>
  </svg>`;
}
