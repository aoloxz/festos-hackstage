// Cufărul animat al vânătorii de comori (SVG + animații CSS, fără imagini externe).
// Secvența: sare, se dezechilibrează, cade înapoi drept; apoi capacul se deschide încet,
// iese o strălucire aurie și se văd monedele, diamantele, rubinul, colierul de perle și lanțul de aur.
// mode: 'open' (secvența completă, o dată; atingerea o reia) · 'teaser' (doar se mișcă, rămâne închis)

let n = 0;
function rnd(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

export function chestSvg(mode = 'open') {
  const id = `ch${n++}`;
  const R = rnd(7);
  // grămada de monede: elipse aurii pe un mal rotunjit deasupra marginii cufărului
  let coins = '';
  for (let i = 0; i < 46; i++) {
    const x = 84 + R() * 152, top = 132 - 30 * Math.sin(((x - 78) / 164) * Math.PI);
    const y = top + R() * (132 - top) + 2;
    coins += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="8.5" ry="3.6" fill="url(#${id}coin)" stroke="#9a6a12" stroke-width=".8"/>`;
  }
  // câteva monede în picioare, cu sclipire
  const standing = [[112, 108], [150, 100], [196, 104], [222, 116]].map(([x, y]) => `<g><circle cx="${x}" cy="${y}" r="8" fill="url(#${id}coin)" stroke="#9a6a12" stroke-width="1"/><circle cx="${x}" cy="${y}" r="5" fill="none" stroke="#b8861f" stroke-width=".8"/><path d="M${x - 3} ${y - 4} l2 2" stroke="#fff6d0" stroke-width="1.2" stroke-linecap="round"/></g>`).join('');
  const diamond = (x, y, s, c1, c2) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9 -4 L-5 -9 H5 L9 -4 L0 9 Z" fill="${c1}" stroke="#fff" stroke-width=".8"/><path d="M-9 -4 H9 M-5 -9 L-2 -4 L0 9 M5 -9 L2 -4 L0 9" stroke="#fff" stroke-opacity=".7" stroke-width=".7" fill="none"/><path d="M-5 -9 L-2 -4 H-9 Z" fill="${c2}" opacity=".7"/></g>`;
  const pearls = Array.from({ length: 15 }, (_, i) => { const t = i / 14, x = 96 + t * 70, y = 134 + Math.sin(t * Math.PI) * 30; return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="url(#${id}pearl)"/>`; }).join('');
  const chain = Array.from({ length: 13 }, (_, i) => { const t = i / 12, x = 192 + t * 42, y = 130 + Math.sin(t * Math.PI * 1.1) * 26; return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="3.6" ry="2.2" fill="none" stroke="url(#${id}gold)" stroke-width="1.8" transform="rotate(${(i % 2 ? 60 : -20)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }).join('');
  const sparkle = (x, y, s, d) => `<path class="ch-spark" style="animation-delay:${d + (mode === 'open' ? 3.2 : 0)}s" d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s} Z" fill="#fff6d0"/>`;
  const rays = Array.from({ length: 12 }, (_, i) => `<path d="M160 118 L${(160 + Math.cos(i / 12 * Math.PI * 2) * 190).toFixed(1)} ${(118 + Math.sin(i / 12 * Math.PI * 2) * 190).toFixed(1)} L${(160 + Math.cos((i + .35) / 12 * Math.PI * 2) * 190).toFixed(1)} ${(118 + Math.sin((i + .35) / 12 * Math.PI * 2) * 190).toFixed(1)} Z"/>`).join('');
  return `<svg class="chest ${mode}" viewBox="0 0 320 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cufăr cu comori">
  <defs>
    <radialGradient id="${id}glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffe9a3" stop-opacity=".95"/><stop offset=".35" stop-color="#ffc83d" stop-opacity=".55"/><stop offset="1" stop-color="#ff9d00" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4f24"/><stop offset="1" stop-color="#5a2f14"/></linearGradient>
    <linearGradient id="${id}woodIn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1d0b"/><stop offset="1" stop-color="#5e3115"/></linearGradient>
    <linearGradient id="${id}gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1a8"/><stop offset=".45" stop-color="#f2c14e"/><stop offset="1" stop-color="#b37a16"/></linearGradient>
    <radialGradient id="${id}coin" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff4b8"/><stop offset=".5" stop-color="#f6c845"/><stop offset="1" stop-color="#c48a1c"/></radialGradient>
    <radialGradient id="${id}pearl" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d8d2e6"/></radialGradient>
  </defs>
  <g class="ch-rays" fill="#ffd36b" opacity="0">${rays}</g>
  <circle class="ch-glow" cx="160" cy="118" r="150" fill="url(#${id}glow)" opacity="0"/>
  <ellipse class="ch-shadow" cx="160" cy="226" rx="104" ry="11" fill="#000" opacity=".45"/>
  <g class="ch-wrap">
    <!-- capacul deschis (interiorul), crește în sus din balama -->
    <g class="ch-lid-open">
      <path d="M72 132 L58 64 Q160 34 262 64 L248 132 Z" fill="url(#${id}woodIn)" stroke="#2a1406" stroke-width="2"/>
      <path d="M58 64 Q160 34 262 64" fill="none" stroke="url(#${id}gold)" stroke-width="6"/>
      <path d="M100 132 L92 54 M220 132 L228 54" stroke="url(#${id}gold)" stroke-width="7" opacity=".85"/>
    </g>
    <!-- comoara -->
    <g class="ch-loot">
      <path d="M78 133 Q160 82 242 133 Z" fill="#c48a1c"/>
      ${coins}${standing}
      ${diamond(132, 104, 1.25, '#7fe3ff', '#bff3ff')}${diamond(182, 96, 1, '#c9b8ff', '#efe8ff')}${diamond(214, 110, .9, '#7fe3ff', '#bff3ff')}
      ${diamond(160, 112, 1.1, '#ff4d6d', '#ff9fb1')}
      <path d="M118 124 q8 -12 18 0" fill="none" stroke="url(#${id}gold)" stroke-width="3"/>
    </g>
    <!-- corpul cufărului -->
    <g class="ch-body">
      <path d="M66 132 H254 V206 Q254 216 244 216 H76 Q66 216 66 206 Z" fill="url(#${id}wood)" stroke="#2a1406" stroke-width="2.5"/>
      <path d="M66 156 H254 M66 182 H254" stroke="#3d1f0c" stroke-width="1.6" opacity=".6"/>
      <rect x="62" y="128" width="196" height="9" rx="3" fill="url(#${id}gold)" stroke="#7a5210" stroke-width="1"/>
      <path d="M94 132 V216 M226 132 V216" stroke="url(#${id}gold)" stroke-width="11"/>
      <path d="M66 208 H254" stroke="url(#${id}gold)" stroke-width="7"/>
      <rect x="145" y="140" width="30" height="34" rx="5" fill="url(#${id}gold)" stroke="#7a5210" stroke-width="1.2"/>
      <circle cx="160" cy="153" r="4" fill="#3a1d0b"/><path d="M158 155 h4 l1.5 9 h-7 z" fill="#3a1d0b"/>
    </g>
    <!-- bijuterii care atârnă peste margine (vizibile doar când e deschis) -->
    <g class="ch-hang">${pearls}${chain}</g>
    <!-- capacul închis -->
    <g class="ch-lid">
      <path d="M66 132 V108 Q66 60 160 60 Q254 60 254 108 V132 Z" fill="url(#${id}wood)" stroke="#2a1406" stroke-width="2.5"/>
      <path d="M72 100 Q160 72 248 100" stroke="#3d1f0c" stroke-width="1.6" fill="none" opacity=".6"/>
      <path d="M94 132 V72 M226 132 V72" stroke="url(#${id}gold)" stroke-width="11"/>
      <path d="M66 108 Q66 60 160 60 Q254 60 254 108" fill="none" stroke="url(#${id}gold)" stroke-width="6"/>
      <rect x="148" y="118" width="24" height="16" rx="4" fill="url(#${id}gold)" stroke="#7a5210" stroke-width="1"/>
    </g>
  </g>
  <g class="ch-sparks">${sparkle(96, 70, 7, 0)}${sparkle(230, 58, 9, .6)}${sparkle(258, 120, 6, 1.1)}${sparkle(64, 120, 6, 1.7)}${sparkle(176, 40, 8, 2.2)}${sparkle(130, 50, 5, 2.8)}</g>
</svg>`;
}

// reia animația (atingere pe cufăr)
export function replayChest(svg) {
  svg.classList.remove('open'); void svg.getBoundingClientRect(); svg.classList.add('open');
}
