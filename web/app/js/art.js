// Grafică generativă: portrete stilizate pentru artiștii fictivi, embleme de scenă, iconițe POI.
import { stageById } from './data.js';

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

let uid = 0;

export function portrait(artist, { round = false } = {}) {
  const st = stageById[artist.stage];
  const h = hash(artist.id);
  const id = `p${uid++}`;
  const style = h % 5;
  const shades = (h >> 3) % 3 === 0;
  const tilt = ((h >> 5) % 11) - 5;
  const hair = {
    0: `<path d="M62 70c0-26 17-42 38-42s38 16 38 42c-8-10-22-16-38-16s-30 6-38 16z" fill="#0b0820"/>`,
    1: `<path d="M58 66c2-24 20-38 42-38s40 14 42 38H58z" fill="#0b0820"/><rect x="44" y="62" width="70" height="9" rx="4.5" fill="#0b0820"/>`,
    2: `<circle cx="100" cy="62" r="40" fill="#0b0820"/>`,
    3: `<path d="M50 140c-2-58 18-104 50-104s52 46 50 104l-22-8c4-30-8-62-28-62s-32 32-28 62z" fill="#0b0820"/>`,
    4: `<path d="M64 58c6-18 20-26 36-26s30 8 36 26c-10-4-22-6-36-6s-26 2-36 6z" fill="#0b0820"/><path d="M96 20l8 14h-16z" fill="${st.color}"/>`,
  }[style];
  const glasses = shades ? `<rect x="74" y="78" width="52" height="12" rx="6" fill="#0b0820"/><rect x="78" y="80" width="18" height="6" rx="3" fill="${st.color}" opacity=".9"/>` : '';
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

// Embleme de scenă (logo-uri) desenate vectorial
export function stageLogo(stage, size = 64) {
  const id = `s${uid++}`;
  const motif = {
    horizon: `<path d="M18 62a32 32 0 0 1 64 0" fill="none" stroke="#fff" stroke-width="5"/><g stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M50 18v8M26 28l6 6M74 28l-6 6M14 48h8M78 48h8"/></g><path d="M12 70h76M22 78h56" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
    dome: `<path d="M16 72a34 34 0 0 1 68 0z" fill="none" stroke="#fff" stroke-width="4.5"/><path d="M50 38v34M30 46l20 26 20-26M22 60h56" fill="none" stroke="#fff" stroke-width="2.5" opacity=".8"/>`,
    dune: `<path d="M10 70c14-20 26-20 40-4 14-22 28-24 40 4" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="66" cy="32" r="9" fill="#fff"/><path d="M10 80h80" stroke="#fff" stroke-width="3" opacity=".6" stroke-linecap="round"/>`,
    lagoon: `<circle cx="50" cy="50" r="10" fill="#fff"/><circle cx="50" cy="50" r="22" fill="none" stroke="#fff" stroke-width="4"/><circle cx="50" cy="50" r="34" fill="none" stroke="#fff" stroke-width="2.5" opacity=".6"/>`,
    sunset: `<path d="M20 62a30 30 0 0 1 60 0z" fill="#fff"/><g stroke="#0a0722" stroke-width="4"><path d="M18 50h64M18 57h64"/></g><path d="M14 72h72M26 80h48" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  }[stage.id];
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${stage.color}"/><stop offset="1" stop-color="${stage.color2}"/></linearGradient></defs>
  <rect x="2" y="2" width="96" height="96" rx="28" fill="url(#${id})"/>
  <rect x="2" y="2" width="96" height="96" rx="28" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
  ${motif}
</svg>`;
}

export const ICONS = {
  gate: '<path d="M4 20V8l8-4 8 4v12M9 20v-6h6v6"/>',
  food: '<path d="M7 3v8a2 2 0 0 0 2 2v8M5 3v5M9 3v5M17 3c-2 0-3 3-3 6s1 4 3 4v8"/>',
  bar: '<path d="M6 3h12l-6 8zM12 11v9M8 21h8"/>',
  water: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  wc: '<circle cx="8" cy="5" r="2"/><circle cx="16" cy="5" r="2"/><path d="M6 9h4l1 6H9v6M14 9h4l-1 12"/>',
  medic: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
  merch: '<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3c0 2-2 3-4 3S8 5 8 3z"/>',
  charge: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
  meet: '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  home: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
  lineup: '<path d="M4 6h10M4 11h10M4 16h6M18 4v12a3 3 0 1 1-2-2.8"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  squad: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M15 15c3 0 6 1.5 6 4.5"/>',
  play: '<path d="M7 4h10l-1 6a4 4 0 0 1-8 0zM4 5h3M17 5h3M12 14v4M8 21h8"/>',
  sos: '<path d="M12 3 2 20h20zM12 10v4M12 17v.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM12 12l9-5M12 12 3 7M12 12v10"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/>',
  route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  bt: '<path d="m7 7 10 10-5 4V3l5 4L7 17"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  pulse: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  gift: '<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M12 9v12M3 13h18M12 9C10 4 6 5 7.5 8M12 9c2-5 6-4 4.5-1"/>',
  shield: '<path d="M12 3 4 6v6c0 5 4 8 8 9 4-1 8-4 8-9V6z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>',
};

export function icon(name, size = 22, extra = '') {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICONS[name] || ''}</svg>`;
}
