// Ilustrațiile vectoriale ale categoriilor Fit Check: siluete care pozează în lumina scenei.
// SOLO = 1 persoană, DUO = 2, GRUP = 4. Fără imagini externe, merg offline.

// Un corp într-un cadru local de 100 x 220 (tălpile la y ≈ 214). Poza = cotul și mâna pentru fiecare braț,
// genunchiul și talpa pentru fiecare picior.
const POSES = {
  // mâna stângă în șold, dreapta sus cu V
  hipPeace: { la: [[20, 76], [40, 102]], ra: [[80, 30], [76, 2]], ll: [[40, 160], [34, 213]], rl: [[64, 158], [72, 213]], v: 'r' },
  // ambele mâini sus
  armsUp: { la: [[24, 22], [16, -6]], ra: [[76, 22], [84, -6]], ll: [[34, 160], [24, 213]], rl: [[66, 160], [76, 213]] },
  // mâinile în șolduri, picioarele depărtate (power pose)
  power: { la: [[16, 78], [40, 104]], ra: [[84, 78], [60, 104]], ll: [[32, 160], [22, 213]], rl: [[68, 160], [78, 213]] },
  // brațul drept peste umărul celui din dreapta
  hugR: { la: [[30, 84], [38, 120]], ra: [[84, 40], [108, 44]], ll: [[44, 162], [40, 213]], rl: [[60, 160], [64, 213]] },
  // brațul stâng peste umărul celui din stânga, dreapta cu V la ochi
  hugL: { la: [[16, 40], [-8, 44]], ra: [[82, 52], [66, 24]], ll: [[40, 160], [36, 213]], rl: [[58, 162], [62, 213]], v: 'r' },
  // arată spre cameră
  point: { la: [[26, 84], [36, 118]], ra: [[80, 64], [98, 52]], ll: [[46, 162], [44, 213]], rl: [[58, 160], [70, 213]] },
  // un braț sus, celălalt jos, pas în lateral
  wave: { la: [[28, 86], [30, 122]], ra: [[82, 24], [92, -4]], ll: [[40, 162], [30, 213]], rl: [[60, 160], [62, 213]], v: 'r' },
  // mâinile încrucișate, cool
  cross: { la: [[30, 84], [62, 74]], ra: [[70, 84], [38, 74]], ll: [[42, 162], [38, 213]], rl: [[58, 162], [62, 213]] },
};

const seg = (p, w, col) => `<polyline points="${p.map(q => q.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

function body(pose, hair, col) {
  const P = POSES[pose];
  const S = { l: [37, 46], r: [63, 46] }, H = { l: [43, 106], r: [57, 106] };
  const arm = (s, a) => seg([s, a[0]], 10.5, col) + seg(a, 8.5, col) + `<circle cx="${a[1][0]}" cy="${a[1][1]}" r="5.2" fill="${col}"/>`;
  const leg = (h, l) => seg([h, l[0]], 16, col) + seg(l, 12.5, col);
  const hand = (a, side) => { const [x, y] = a[1]; return P.v === side ? `<path d="M${x - 2},${y + 2} l-4,-11 M${x + 2},${y + 2} l4,-11" stroke="${col}" stroke-width="3.2" stroke-linecap="round"/>` : ''; };
  const hairs = {
    bun: `<circle cx="50" cy="7" r="7" fill="${col}"/>`,
    long: `<path d="M36 26c-1-17 29-17 28 0l3 26c-3 3-7 3-9 0l-1-14H43l-1 14c-2 3-6 3-9 0z" fill="${col}"/>`,
    bucket: `<path d="M35 18h30l5 8H30z M39 18c0-12 22-12 22 0z" fill="${col}"/>`,
    cap: `<path d="M38 19c0-13 24-13 24 0z M60 17h13v4H60z" fill="${col}"/>`,
    puff: `<circle cx="50" cy="15" r="14" fill="${col}"/>`,
    short: '',
  };
  return `${hairs[hair] || ''}<circle cx="50" cy="24" r="12.5" fill="${col}"/><rect x="45" y="32" width="10" height="10" fill="${col}"/>
    <path d="M35 46Q50 39 65 46L61 84Q60 96 59 108H41Q40 96 39 84Z" fill="${col}" stroke="${col}" stroke-width="7" stroke-linejoin="round"/>
    ${arm(S.l, P.la)}${arm(S.r, P.ra)}${hand(P.la, 'l')}${hand(P.ra, 'r')}${leg(H.l, P.ll)}${leg(H.r, P.rl)}
    <ellipse cx="${P.ll[1][0] - 3}" cy="${P.ll[1][1] + 2}" rx="9" ry="4.5" fill="${col}"/><ellipse cx="${P.rl[1][0] + 3}" cy="${P.rl[1][1] + 2}" rx="9" ry="4.5" fill="${col}"/>`;
}

// o persoană: contur luminat din spate (rim light) + silueta închisă + ochelari de soare care prind lumina
function person({ x, y, s, pose, hair, rim, shade, flip }) {
  const t = `translate(${x} ${y}) scale(${flip ? -s : s} ${s}) translate(-50 -214)`;
  return `<g transform="${t}">
    <g transform="translate(1.6 -1)" opacity=".95">${body(pose, hair, rim)}</g>
    ${body(pose, hair, '#07040f')}
    <rect x="40" y="20" width="20" height="5.5" rx="2.6" fill="${shade}" opacity=".9"/>
  </g>`;
}

const SCENES = {
  solo: {
    bg: ['#ff2d87', '#7b2cf5', '#140728'], rim: '#ffd1ec', glow: '#ff7ac1', shade: '#ffe0f2',
    people: [{ x: 90, y: 300, s: 1.18, pose: 'hipPeace', hair: 'long' }],
  },
  duo: {
    bg: ['#29d3ff', '#3a2bd6', '#0b0726'], rim: '#cbf4ff', glow: '#66e3ff', shade: '#dcf8ff',
    people: [
      { x: 60, y: 300, s: 0.98, pose: 'hugR', hair: 'bucket' },
      { x: 122, y: 302, s: 0.96, pose: 'hugL', hair: 'bun' },
    ],
  },
  grup: {
    bg: ['#ffb020', '#e0287a', '#1a0620'], rim: '#ffe7b8', glow: '#ffc35c', shade: '#fff1d6',
    people: [
      { x: 64, y: 262, s: 0.66, pose: 'armsUp', hair: 'puff' },
      { x: 118, y: 262, s: 0.66, pose: 'wave', hair: 'cap', flip: true },
      { x: 38, y: 306, s: 0.8, pose: 'power', hair: 'short' },
      { x: 142, y: 306, s: 0.8, pose: 'point', hair: 'long', flip: true },
    ],
  },
};

/** SVG 9:16 pentru cardul categoriei (cat = 'solo' | 'duo' | 'grup'). */
export function categoryArt(cat) {
  const c = SCENES[cat]; const id = 'fc' + cat;
  const beams = [[-20, 40], [60, 120], [130, 200]].map(([a, b], k) =>
    `<polygon points="${90 + (k - 1) * 18},-10 ${a},330 ${b},330" fill="url(#${id}b)" opacity="${k === 1 ? .55 : .35}"/>`).join('');
  return `<svg viewBox="0 0 180 320" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="${id}g" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${c.bg[0]}"/><stop offset=".55" stop-color="${c.bg[1]}"/><stop offset="1" stop-color="${c.bg[2]}"/></linearGradient>
      <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <radialGradient id="${id}r" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${c.glow}" stop-opacity=".95"/><stop offset=".45" stop-color="${c.glow}" stop-opacity=".35"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></linearGradient>
    </defs>
    <rect width="180" height="320" fill="url(#${id}g)"/>
    ${beams}
    <circle cx="90" cy="${cat === 'grup' ? 150 : 140}" r="110" fill="url(#${id}r)"/>
    ${c.people.map(p => person({ ...p, rim: c.rim, shade: c.shade })).join('')}
    <rect width="180" height="320" fill="url(#${id}f)"/>
  </svg>`;
}
