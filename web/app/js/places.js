// Poze reale cu locurile din festival, arătate în navigare ca reper vizual („așa arată locul unde mergi”).
// Pentru un loc nou: pune poza în web/assets/places/<id>.webp (ex. f1.webp pentru Food Court Central,
// horizon.webp pentru Main Stage) și adaugă id-ul mai jos. Fără poză, navigarea nu arată nimic în plus.
import { POIS, STAGES } from './data.js';

export const PLACE_PHOTOS = new Set([
  // 'f1', 'horizon', 'mp1', …
]);

const url = id => `../assets/places/${id}.webp`;
// locul spre care mergi: după id-ul POI-ului sau, pentru scene și puncte de pe hartă, după cel mai apropiat loc cu poză
export function placePhoto(dest) {
  if (!dest) return null;
  if (dest.poiId && PLACE_PHOTOS.has(dest.poiId)) return url(dest.poiId);
  const [x, y] = dest.to || [];
  if (x == null) return null;
  const near = [...POIS, ...STAGES].filter(p => PLACE_PHOTOS.has(p.id))
    .map(p => ({ p, d: Math.hypot(p.x - x, p.y - y) })).sort((a, b) => a.d - b.d)[0];
  return near && near.d < 70 ? url(near.p.id) : null;
}
