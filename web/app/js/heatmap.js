// Filtrul „Densitate”: hartă termică tip radar meteo, din aglomerația live de la scene (crowd)
// și minutele de coadă de la POI-uri (queue). Un singur canvas 512×512, folosit și de 2D (ca <image>) și de 3D (ca textură).
import { STAGES, POIS, FACING } from './data.js';
import { crowd, queue, now } from './store.js';

// zona hărții acoperită de canvas (în unități de hartă)
export const HEAT_BOX = { x0: 0, y0: 60, x1: 1000, y1: 1420 };
const N = 512;

export function densityPoints(t = now()) {
  const pts = [];
  for (const s of STAGES) {
    const a = (FACING[s.id] * Math.PI) / 180, c = crowd(s.id, t);
    if (c > 0.04) pts.push({ x: s.x + Math.cos(a) * 95, y: s.y + Math.sin(a) * 95, weight: Math.min(1, c), radius: 115 + c * 30 });
  }
  for (const p of POIS) {
    const q = queue(p, t); if (!q) continue;
    // 0–3 min ≈ rece, 8–12 ≈ galben-portocaliu, 16+ ≈ roșu
    pts.push({ x: p.x, y: p.y, weight: Math.max(0.15, Math.min(1, q.min / 20)), radius: 65 + Math.min(1, q.min / 20) * 30 });
  }
  return pts;
}

// paleta de 256 de culori: transparent → albastru → cyan → verde → galben → portocaliu → roșu
const STOPS = [[20, '#1e88e5'], [75, '#00d4ff'], [100, '#00e676'], [135, '#ffd600'], [165, '#ff8f00'], [200, '#ff5722'], [230, '#ff1744'], [255, '#ff1744']];
const LUT = (() => {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lut = new Uint8ClampedArray(256 * 4);
  for (let v = 0; v < 256; v++) {
    if (v < 20) continue;
    let i = 0; while (i < STOPS.length - 2 && v > STOPS[i + 1][0]) i++;
    const [v0, c0] = STOPS[i], [v1, c1] = STOPS[i + 1], k = Math.min(1, Math.max(0, (v - v0) / ((v1 - v0) || 1)));
    const a = hex(c0), b = hex(c1);
    for (let j = 0; j < 3; j++) lut[v * 4 + j] = a[j] + (b[j] - a[j]) * k;
    // marginea se topește în transparent; maxim ~0.65 opacitate, ca aleile să se vadă dedesubt
    lut[v * 4 + 3] = Math.min(1, (v - 20) / 45) * 0.65 * 255;
  }
  return lut;
})();

export const heatCanvas = document.createElement('canvas');
heatCanvas.width = heatCanvas.height = N;
const tmp = document.createElement('canvas'); tmp.width = tmp.height = N;
let lastKey = '';

// redesenează doar când s-au schimbat datele; întoarce true dacă imaginea e nouă
export function renderHeat(t = now()) {
  const pts = densityPoints(t);
  const key = pts.map(p => `${Math.round(p.x)},${Math.round(p.y)},${p.weight.toFixed(2)}`).join('|');
  if (key === lastKey) return false;
  lastKey = key;
  const sx = N / (HEAT_BOX.x1 - HEAT_BOX.x0), sy = N / (HEAT_BOX.y1 - HEAT_BOX.y0);
  // pasul 1: hartă de intensitate (doar alpha), gradiente radiale moi care se contopesc
  const g = tmp.getContext('2d', { willReadFrequently: true });
  g.clearRect(0, 0, N, N);
  for (const p of pts) {
    const x = (p.x - HEAT_BOX.x0) * sx, y = (p.y - HEAT_BOX.y0) * sy, r = p.radius * (sx + sy) / 2;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(0,0,0,${p.weight})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // pasul 2: colorare prin LUT
  const src = g.getImageData(0, 0, N, N), out = heatCanvas.getContext('2d').createImageData(N, N);
  const s = src.data, o = out.data;
  for (let i = 3; i < s.length; i += 4) { const v = s[i] * 4; o[i - 3] = LUT[v]; o[i - 2] = LUT[v + 1]; o[i - 1] = LUT[v + 2]; o[i] = LUT[v + 3]; }
  heatCanvas.getContext('2d').putImageData(out, 0, 0);
  return true;
}
