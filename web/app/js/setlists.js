// Setlist-uri de la concertele anterioare ale artiștilor (date demo).
// Artiștii sunt fictivi, deci piesele și concertele sunt generate stabil din numele artistului:
// la fiecare deschidere vezi același catalog. Pentru artiști reali, înlocuiește SETLIST_OVERRIDES cu datele lor.
import { ARTISTS } from './data.js';

// Exemplu de format pentru date reale (sau scrise de mână):
// SETLIST_OVERRIDES.kairo = [{ city: 'București', venue: 'Sala Nova', date: '2027-05-14', songs: ['Piesa 1', ...], encore: ['Bis 1'] }];
export const SETLIST_OVERRIDES = {};

const WORDS = {
  a: ['Neon', 'Midnight', 'Salt', 'Gravity', 'Afterglow', 'Static', 'Golden', 'Low Tide', 'Velvet', 'Paper', 'Silver', 'Electric', 'Last', 'Wild', 'Slow', 'Northern', 'Glass', 'Concrete', 'Summer', 'Lucid'],
  b: ['Hearts', 'Lines', 'Drive', 'Signal', 'Rush', 'Dreams', 'Room', 'City', 'Machine', 'Waves', 'Fever', 'Lights', 'Season', 'Ritual', 'Mirage', 'Echo', 'Horizon', 'Satellite', 'Heat', 'Tape'],
  ro: ['Vara asta', 'Pe acoperiș', 'Fără semnal', 'Până dimineață', 'Litoral', 'Nopți albe', 'Încă o dată', 'Bulevard', 'Departe', 'Sare pe buze', 'Ultimul tren', 'Ora 4'],
};
const PLACES = [
  ['București', 'Sala Nova'], ['Cluj-Napoca', 'Hala 14'], ['Timișoara', 'Docul Vechi'], ['Iași', 'Arena Copou'], ['Berlin', 'Halle Ost'],
  ['Londra', 'Riverside Hall'], ['Amsterdam', 'De Haven'], ['Barcelona', 'Sala Mar'], ['Budapesta', 'Duna Club'], ['Viena', 'Gasometer Saal'],
  ['Lisabona', 'Armazém 9'], ['Varșovia', 'Fabryka'], ['Paris', 'Le Quai'], ['Sofia', 'Zala Sever'],
];
const MONTHS = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.'];

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function catalog(a, R) {
  const ro = a.origin === 'RO';
  const out = new Set();
  while (out.size < 26) {
    const t = ro && R() < .45 ? WORDS.ro[Math.floor(R() * WORDS.ro.length)]
      : R() < .25 ? WORDS.b[Math.floor(R() * WORDS.b.length)]
        : `${WORDS.a[Math.floor(R() * WORDS.a.length)]} ${WORDS.b[Math.floor(R() * WORDS.b.length)]}`;
    out.add(t);
  }
  return [...out];
}

const cache = {};
/** Ultimele concerte ale artistului (cel mai recent primul) + piesele cântate cel mai des. */
export function setlistsFor(artistId) {
  if (cache[artistId]) return cache[artistId];
  const a = ARTISTS.find(x => x.id === artistId);
  const R = rng(hash('setlist:' + artistId));
  let shows = SETLIST_OVERRIDES[artistId];
  if (!shows) {
    const cat = catalog(a, R);
    const hits = cat.slice(0, 4); // piesele „mari”, aproape mereu în set
    const n = 3;
    shows = [];
    let day = 186 - Math.floor(R() * 10); // zile din 2027 (concerte înainte de festival, din martie până în iunie)
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let pi; do pi = Math.floor(R() * PLACES.length); while (used.has(pi)); used.add(pi);
      const len = a.tier === 'headliner' ? 13 : a.tier === 'main' ? 11 : 9;
      const rest = cat.slice(4).sort(() => R() - .5).slice(0, len - hits.length);
      const body = [...rest];
      // hiturile: unul la început, restul spre final
      body.splice(0, 0, hits[1]); body.splice(Math.floor(body.length / 2), 0, hits[2]); body.push(hits[3]);
      const date = new Date(Date.UTC(2027, 0, 1) + day * 864e5);
      shows.push({ city: PLACES[pi][0], venue: PLACES[pi][1], date: date.toISOString().slice(0, 10), songs: body, encore: [hits[0]] });
      day -= 12 + Math.floor(R() * 30);
    }
  }
  // statistici: cât de des apare fiecare piesă; cele noi apar o singură dată
  const count = {};
  for (const s of shows) for (const t of [...s.songs, ...s.encore]) count[t] = (count[t] || 0) + 1;
  const likely = Object.entries(count).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([t]) => t);
  return (cache[artistId] = { shows, count, likely });
}
export function fmtDate(iso) { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; }
