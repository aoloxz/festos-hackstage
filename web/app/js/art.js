// Grafică generativă: portrete stilizate pentru artiștii fictivi, embleme de scenă, iconițe POI.
import { stageById } from './data.js';

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

let uid = 0;

// Pozele artiștilor (web/assets/artists): <id>.webp pătrat pentru liste și pini, <id>-wide.webp pentru bannere.
// Le întoarcem ca <svg><image> ca să meargă identic în HTML și în harta SVG. Un artist fără poză primește portretul generat.
const PHOTOS = new Set(['kairo', 'miravolt', 'lunarkids', 'ozzyrae', 'vela', 'neonsaints', 'halcyon', 'staticbloom', 'polarclub', 'junonyx', 'aether', 'softwire', 'ricoblanco', 'ghostline', 'yungdelta', 'sava', 'nightcourt', 'luxe', 'tidewalker', 'pulsar', 'garageboy', 'liquidmoon', 'subtera', 'raveon', 'amaraa', 'paloma', 'coastal', 'mellow', 'kenji', 'iris']);
export const ASSETS = '../assets/';
export const artistPhoto = (id, wide = false) => PHOTOS.has(id) ? `${ASSETS}artists/${id}${wide ? '-wide' : ''}.webp` : null;
export function portrait(artist, { round = false, wide = false } = {}) {
  const url = artistPhoto(artist.id, wide);
  if (!url) return generatedPortrait(artist, { round });
  const id = `p${uid++}`;
  const [w, h] = wide ? [320, 192] : [200, 200];
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${artist.name}">
  ${round ? `<defs><clipPath id="${id}c"><circle cx="100" cy="100" r="100"/></clipPath></defs>` : ''}
  <image href="${url}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"${round ? ` clip-path="url(#${id}c)"` : ''}/>
</svg>`;
}

function generatedPortrait(artist, { round = false } = {}) {
  const st = stageById[artist.stage];
  const h = hash(artist.id);
  const id = `p${uid++}`;
  const style = h % 5;
  const shades = (h >> 3) % 3 === 0;
  const tilt = ((h >> 5) % 11) - 5;
  const hair = {
    0: `<path d="M62 70c0-26 17-42 38-42s38 16 38 42c-8-10-22-16-38-16s-30 6-38 16z" fill="#0a0a0a"/>`,
    1: `<path d="M58 66c2-24 20-38 42-38s40 14 42 38H58z" fill="#0a0a0a"/><rect x="44" y="62" width="70" height="9" rx="4.5" fill="#0a0a0a"/>`,
    2: `<circle cx="100" cy="62" r="40" fill="#0a0a0a"/>`,
    3: `<path d="M50 140c-2-58 18-104 50-104s52 46 50 104l-22-8c4-30-8-62-28-62s-32 32-28 62z" fill="#0a0a0a"/>`,
    4: `<path d="M64 58c6-18 20-26 36-26s30 8 36 26c-10-4-22-6-36-6s-26 2-36 6z" fill="#0a0a0a"/><path d="M96 20l8 14h-16z" fill="${st.color}"/>`,
  }[style];
  const glasses = shades ? `<rect x="74" y="78" width="52" height="12" rx="6" fill="#0a0a0a"/><rect x="78" y="80" width="18" height="6" rx="3" fill="${st.color}" opacity=".9"/>` : '';
  const r = round ? `<clipPath id="${id}c"><circle cx="100" cy="100" r="100"/></clipPath>` : `<clipPath id="${id}c"><rect width="200" height="200"/></clipPath>`;
  return `<svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${artist.name}">
  <defs>
    <linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${st.color2}"/><stop offset="1" stop-color="#0a0722"/></linearGradient>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="${st.color}"/><stop offset="1" stop-color="${st.color2}"/></linearGradient>
    <pattern id="${id}d" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.4" fill="#fff" opacity=".22"/></pattern>
    <pattern id="${id}l" width="200" height="4" patternUnits="userSpaceOnUse"><rect width="200" height="1.4" fill="#0a0722" opacity=".35"/></pattern>
    ${r}
  </defs>
  <g clip-path="url(#${id}c)">
    <rect width="200" height="200" fill="url(#${id}b)"/>
    <circle cx="${60 + (h % 80)}" cy="${50 + ((h >> 7) % 60)}" r="70" fill="${st.color}" opacity=".35"/>
    <rect width="200" height="200" fill="url(#${id}d)"/>
    <g transform="rotate(${tilt} 100 120)">
      <path d="M28 210c4-44 34-68 72-68s68 24 72 68z" fill="url(#${id}s)"/>
      <rect x="86" y="112" width="28" height="36" rx="10" fill="url(#${id}s)"/>
      <ellipse cx="100" cy="86" rx="34" ry="40" fill="url(#${id}s)"/>
      ${hair}${glasses}
    </g>
    <rect width="200" height="200" fill="url(#${id}l)"/>
  </g>
</svg>`;
}

// Logo-urile scenelor VYRA (web/assets/vyra). size = lățimea; înălțimea urmează proporția logo-ului.
export const LOGO_SIZE = { main: [640, 319], pulse: [640, 261], eclipse: [640, 403], wave: [640, 263], solar: [640, 361], vyra: [640, 275] };
export const logoUrl = name => `${ASSETS}vyra/${name}.webp`;
export function stageLogo(stage, size = 64) {
  const [w, h] = LOGO_SIZE[stage.logo] || [640, 320];
  return `<svg class="stage-logo" viewBox="0 0 ${w} ${h}" width="${size}" height="${Math.round(size * h / w)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${stage.name}"><image href="${logoUrl(stage.logo)}" width="${w}" height="${h}"/></svg>`;
}

// Iconițe: Lucide (ISC, lucide.dev), linie subțire, stil uniform.
export const ICONS = {
  download: '<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.7-.8L3 21l1.9-5.1A8.4 8.4 0 0 1 3 11.5 8.5 8.5 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5z"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
  wave: '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v5M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.3-2.4L3.3 15.8a1.6 1.6 0 0 1 2.5-2L7 15V11"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
  userCheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  pen: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>',
  eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="m2 2 20 20"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  arrowUR: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
  card: '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  scanFace: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01"/><path d="M15 9h.01"/>',
  play2: '<polygon points="6 3 20 12 6 21 6 3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  trash: '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  gate: '<path d="M10 21H2"/><path d="M10 3H7a2 2 0 0 0-2 2v16"/><path d="M14 12h.01"/><path d="M19 21V5a2 2 0 0 0-1.675-1.974l-6.163-1.013A1 1 0 0 0 10 3v18a1 1 0 0 0 1.124.992z"/><path d="M22 21h-3"/>',
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2zm0 0v7"/>',
  bar: '<path d="M8 22h8"/><path d="M7 10h10"/><path d="M12 15v7"/><path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5"/>',
  water: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7"/>',
  wc: '<path d="M7 12h13a1 1 0 0 1 1 1 5 5 0 0 1-5 5h-.598a.5.5 0 0 0-.424.765l1.544 2.47a.5.5 0 0 1-.424.765H5.402a.5.5 0 0 1-.424-.765L7 18"/><path d="M8 18a5 5 0 0 1-5-5V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8"/>',
  medic: '<path d="M4 9a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h4a1 1 0 0 1 1 1v4a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-4a1 1 0 0 1 1-1h4a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-4a1 1 0 0 1-1-1V4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4a1 1 0 0 1-1 1z"/>',
  merch: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23"/>',
  charge: '<path d="M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z"/>',
  meet: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  lineup: '<path d="M16 5H3"/><path d="M11 12H3"/><path d="M11 19H3"/><path d="M21 16V5"/><circle cx="18" cy="16" r="3"/>',
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  squad: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
  play: '<path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2"/><path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2"/><path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"/>',
  sos: '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  locate: '<line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
  layers: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
  cube: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  heart: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
  route: '<path d="M9 5h8.5a1 1 0 0 1 0 7h-11a1 1 0 0 0 0 7H15"/><circle cx="18" cy="19" r="3"/><circle cx="6" cy="5" r="3"/>',
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  camera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  bt: '<path d="m7 7 10 10-5 5V2l5 5L7 17"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  flip: '<path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/><path d="M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5"/><circle cx="12" cy="12" r="3"/><path d="m18 22-3-3 3-3"/><path d="m6 2 3 3-3 3"/>',
  crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>',
  film: '<path d="m12.296 3.464 3.02 3.956"/><path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="m6.18 5.276 3.1 3.899"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  pulse: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  gift: '<path d="M12 7v14"/><path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"/><rect x="3" y="7" width="18" height="4" rx="1"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  settings: '<path d="M14 17H5"/><path d="M19 7h-9"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
  send: '<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/><path d="M20.7 3.3 9.34 14.66"/>',
  share: '<path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
  sparkles: '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>',
  invite: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
  nav: '<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/>',
  // glife pentru pini și navigare
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  coffee: '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M6 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
  beer: '<path d="M17 11h1a3 3 0 0 1 0 6h-1"/><path d="M9 12v6"/><path d="M13 12v6"/><path d="M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/><path d="M4.5 8a2.5 2.5 0 0 1 .5-5c1 0 1.5.6 2.5.6S9.5 2 11 2s2.2 1 3.5 1 1.6-.5 2.5-.5a2.5 2.5 0 0 1 0 5.5Z"/>',
  icecream: '<path d="m7 11 4.08 10.35a1 1 0 0 0 1.84 0L17 11"/><path d="M17 7A5 5 0 0 0 7 7"/><path d="M17 7a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4"/>',
  soup: '<path d="M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z"/><path d="M7 21h10"/><path d="M19.5 12 22 6"/><path d="M15 3c.3.4.6 1 .3 1.8-.4.8-1 1.3-.6 2.6"/><path d="M11 3c.3.4.6 1 .3 1.8-.4.8-1 1.3-.6 2.6"/><path d="M7 3c.3.4.6 1 .3 1.8-.4.8-1 1.3-.6 2.6"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  martini: '<path d="M8 22h8"/><path d="M12 11v11"/><path d="m19 3-7 8-7-8Z"/>',
  burger: '<path d="M4.5 10a7.5 6 0 0 1 15 0Z"/><path d="M3 14h18"/><path d="M5 17.5h14a0 0 0 0 1 0 0 2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 17.5"/>',
  pizza: '<path d="M12 3 3.6 18.4a1 1 0 0 0 .7 1.5 40 40 0 0 0 15.4 0 1 1 0 0 0 .7-1.5Z"/><circle cx="12" cy="10.5" r="1.1"/><circle cx="9.3" cy="15.2" r="1.1"/><circle cx="14.6" cy="15.8" r="1.1"/>',
  ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
  flag: '<path d="M5 22V3"/><path d="M5 3.5h12.5L15 8l2.5 4.5H5"/>',
  umbrella: '<path d="M12 12v8a2 2 0 0 0 4 0"/><path d="M3 12a9 9 0 0 1 18 0Z"/><path d="M12 3v.5"/>',
  menu: '<path d="M4 4h16v16H4z"/><path d="M8 8h8"/><path d="M8 12h8"/><path d="M8 16h5"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  walk: '<circle cx="13" cy="4" r="2"/><path d="m9 20 3-6 3 3v4"/><path d="m6 8 3-2 4 1 2 4 3 1"/><path d="m12 14-1-5"/>',
  recenter: '<path d="M3 11 22 2l-9 19-2-8z"/>',
  'nav-straight': '<path d="M12 21V5"/><path d="m5.5 11.5 6.5-6.5 6.5 6.5"/>',
  'nav-right': '<path d="M6 21v-7a5 5 0 0 1 5-5h9"/><path d="m14.5 3.5 5.5 5.5-5.5 5.5"/>',
  'nav-left': '<path d="M18 21v-7a5 5 0 0 0-5-5H4"/><path d="M9.5 3.5 4 9l5.5 5.5"/>',
  'nav-slight-right': '<path d="M8 21v-7l9-9"/><path d="M10 5h7v7"/>',
  'nav-slight-left': '<path d="M16 21v-7L7 5"/><path d="M14 5H7v7"/>',
  'nav-uturn': '<path d="M8 21V9a5 5 0 0 1 10 0v6"/><path d="m13.5 11.5 4.5 4.5 4.5-4.5"/>',
  'nav-arrive': '<path d="M5 22V3"/><path d="M5 3.5h12.5L15 8l2.5 4.5H5"/>',
};

export function icon(name, size = 22, extra = '') {
  // un atribut repetat (ex. fill) e ignorat de browser: dacă extra aduce propriul fill, nu mai punem fill="none"
  const fill = /\bfill=/.test(extra) ? '' : 'fill="none" ';
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" ${fill}stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICONS[name] || ''}</svg>`;
}

// Ilustrații minimaliste pentru jocuri (linii, în culoarea jocului): fundalul fiecărei plăci din „Joacă”.
const svgArt = (body, vb = '0 0 200 140') => `<svg viewBox="${vb}" preserveAspectRatio="xMaxYMid meet" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const GAMES = {
  league: { color: '#30D158', icon: 'star', art: svgArt(`
    <rect x="70" y="14" width="160" height="112" rx="6"/><path d="M150 14v112"/><circle cx="150" cy="70" r="20"/><circle cx="150" cy="70" r="2" fill="currentColor"/>
    <path d="M70 42h26v56H70M230 42h-26v56h26"/><path d="M70 58h10v24H70M230 58h-10v24h10"/>
    <circle cx="118" cy="48" r="5" fill="currentColor"/><circle cx="126" cy="92" r="5" fill="currentColor"/><circle cx="178" cy="60" r="5"/><circle cx="186" cy="96" r="5"/>`, '0 0 240 140') },
  quiz: { color: '#FFB340', icon: 'bell', art: svgArt(`
    <path d="M86 20h88a14 14 0 0 1 14 14v52a14 14 0 0 1-14 14h-46l-24 20v-20h-18a14 14 0 0 1-14-14V34a14 14 0 0 1 14-14z"/>
    <path d="M118 46a12 12 0 1 1 18 10c-4 3-6 5-6 10"/><circle cx="130" cy="78" r="2.5" fill="currentColor"/>`) },
  fit: { color: '#FF6482', icon: 'camera', art: svgArt(`
    <path d="M130 22a9 9 0 1 1 9 9v8"/><path d="M139 39l-52 30h104z"/>
    <path d="M100 69l-14 12 10 12 8-6v42h62V87l8 6 10-12-14-12"/><path d="M126 69c2 8 8 12 13 12s11-4 13-12"/>`) },
  hunt: { color: '#E9C46A', icon: 'gift', art: svgArt(`
    <path d="M72 30l36-12 40 12 40-12v94l-40 12-40-12-36 12z"/><path d="M108 18v94M148 30v94" opacity=".5"/>
    <path d="M84 96c10-6 14-20 26-22s16 10 28 6 12-22 26-24" stroke-dasharray="4 6"/>
    <path d="M164 48l10 10M174 48l-10 10" stroke-width="3"/><path d="M84 96l-4 4" />`) },
  cards: { color: '#64D2FF', icon: 'layers', art: svgArt(`
    <rect x="104" y="30" width="56" height="80" rx="8" transform="rotate(-16 132 70)"/>
    <rect x="118" y="26" width="56" height="80" rx="8"/>
    <rect x="132" y="30" width="56" height="80" rx="8" transform="rotate(16 160 70)"/>
    <path d="M146 56l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z"/>`) },
  movie: { color: '#BF5AF2', icon: 'film', art: svgArt(`
    <rect x="92" y="24" width="140" height="92" rx="8"/><path d="M92 40h140M92 100h140"/>
    <path d="M106 24v16M124 24v16M142 24v16M160 24v16M178 24v16M196 24v16M214 24v16M106 100v16M124 100v16M142 100v16M160 100v16M178 100v16M196 100v16M214 100v16"/>
    <path d="M152 56v28l22-14z" fill="currentColor" fill-opacity=".25"/>`, '0 0 240 140') },
};

// cod QR stilizat (demo, nu e un QR valid), deterministic după seed
// QR real (scanabil) cu qrcode-generator din vendor/qrcode.js; fără el, un model decorativ
export function qrSvg(seed, size = 132, fg = '#000', bg = '#fff') {
  if (window.qrcode) {
    try {
      const q = window.qrcode(0, 'M'); q.addData(String(seed)); q.make();
      const n = q.getModuleCount(); let d = '';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
      return `<svg class="qr" viewBox="-3 -3 ${n + 6} ${n + 6}" width="${size}" height="${size}" style="background:${bg};border-radius:16px" shape-rendering="crispEdges"><path fill="${fg}" d="${d}"/></svg>`;
    } catch { }
  }
  let h = hash(String(seed)), cells = '';
  for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) {
    const f = (x < 7 && y < 7) || (x > 17 && y < 7) || (x < 7 && y > 17);
    const fx = x > 17 ? x - 18 : x, fy = y > 17 ? y - 18 : y;
    const on = f ? (fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4)) : ((h = (Math.imul(h, 1103515245) + 12345) >>> 0) & 4);
    if (on) cells += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
  }
  return `<svg class="qr" viewBox="-2 -2 29 29" width="${size}" height="${size}" style="background:${bg};border-radius:16px"><g fill="${fg}">${cells}</g></svg>`;
}
