// Decorul suplimentar al festivalului, calculat o singură dată și folosit de ambele hărți (2D și 3D):
// pâlcuri de pini și palmieri care nu ating aleile, umbrele pe plajă, stâlpi de lumină pe aleile principale, bărci pe mare.
// Pozițiile sunt deterministe (același festival la fiecare deschidere).
import { NODES, EDGES, STAGES, POIS } from './data.js';
import { FENCE, COAST, POND, MAJOR } from './map2d.js';

let cache = null;
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const segDist = (x, y, A, B) => {
  const dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / l2));
  return Math.hypot(x - A[0] - t * dx, y - A[1] - t * dy);
};

export function decor() {
  if (cache) return cache;
  const ctx = document.createElement('canvas').getContext('2d');
  const fence = new Path2D(FENCE), sea = new Path2D(`${COAST} L 1400 1400 L 1400 0 Z`), pond = new Path2D(POND);
  const inFence = (x, y) => ctx.isPointInPath(fence, x, y);
  const inSea = (x, y) => ctx.isPointInPath(sea, x, y);
  // linia apei la o anumită înălțime (primul x care e în mare)
  const coastX = y => { for (let x = 780; x < 1000; x += 2) if (inSea(x, y)) return x; return 900; };
  const pathDist = (x, y) => Math.min(...EDGES.map(([a, b]) => segDist(x, y, NODES[a], NODES[b])));
  const clear = (x, y, pad) =>
    pathDist(x, y) > pad
    && STAGES.every(s => Math.hypot(s.x - x, s.y - y) > 135)
    && POIS.every(p => Math.hypot(p.x - x, p.y - y) > 42)
    && !(x > 35 && x < 225 && y > 118 && y < 366) // camping
    && !ctx.isPointInPath(pond, x, y);
  const R = rng(20270708);

  // pâlcuri de pini în incintă: câteva centre, copaci adunați în jurul lor
  const pines = [];
  for (let tries = 0; tries < 400 && pines.length < 70; tries++) {
    const cx = 60 + R() * 740, cy = 140 + R() * 1170;
    if (!inFence(cx, cy) || !clear(cx, cy, 52)) continue;
    const n = 3 + Math.floor(R() * 4);
    for (let i = 0; i < n; i++) {
      const x = cx + (R() - .5) * 60, y = cy + (R() - .5) * 60;
      if (inFence(x, y) && clear(x, y, 40) && pines.every(p => Math.hypot(p.x - x, p.y - y) > 16)) pines.push({ x, y, s: .8 + R() * .5, r: R() * 6.28 });
    }
  }
  // palmieri spre plajă, pe fâșia de nisip
  const palms = [];
  for (let y = 150; y < 1330; y += 38 + R() * 30) {
    const x = coastX(y) - 70 - R() * 40;
    if (clear(x, y, 34) && palms.every(p => Math.hypot(p.x - x, p.y - y) > 30)) palms.push({ x, y, s: .85 + R() * .4, r: R() * 6.28 });
  }
  // umbrele și șezlonguri pe plajă, aproape de apă
  const umbrellas = [];
  for (let y = 180; y < 1320; y += 46 + R() * 34) {
    const x = coastX(y) - 34 - R() * 12;
    if (pathDist(x, y) > 30 && POIS.every(p => Math.hypot(p.x - x, p.y - y) > 36)) umbrellas.push({ x, y, c: R() < .5 ? 0 : R() < .5 ? 1 : 2 });
  }
  // stâlpi de lumină de-a lungul aleilor principale (pe margine, la ~70 de unități)
  const lamps = [];
  for (const [a, b] of EDGES) {
    if (!MAJOR.has(`${a}-${b}`) && !MAJOR.has(`${b}-${a}`)) continue;
    const A = NODES[a], B = NODES[b], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const nx = -(B[1] - A[1]) / len, ny = (B[0] - A[0]) / len;
    for (let d = 35; d < len - 20; d += 72) {
      const side = (Math.round(d / 72) % 2 ? 1 : -1) * 31;
      const x = A[0] + (B[0] - A[0]) * d / len + nx * side, y = A[1] + (B[1] - A[1]) * d / len + ny * side;
      if (POIS.every(p => Math.hypot(p.x - x, p.y - y) > 24)) lamps.push({ x, y });
    }
  }
  // bărci mici cu luminițe pe mare + un ponton
  const boats = [[0.16, 70], [0.38, 120], [0.62, 85], [0.84, 140]].map(([f, off], i) => {
    const y = 160 + f * 1150; return { x: coastX(y) + off, y, r: (i % 2 ? -1 : 1) * (12 + i * 7) };
  });
  const pierY = 1080, pier = { x: coastX(pierY) - 10, y: pierY, len: 110 };
  // halouri calde de noapte: nodurile aleilor principale + food court + intrări
  const glows = [...new Set([...MAJOR].flatMap(k => k.split('-')))].map(k => ({ x: NODES[k][0], y: NODES[k][1], r: 70 }))
    .concat(POIS.filter(p => p.id === 'f1' || p.type === 'gate').map(p => ({ x: p.x, y: p.y, r: 90 })));
  cache = { pines, palms, umbrellas, lamps, boats, pier, glows, coastX };
  return cache;
}
