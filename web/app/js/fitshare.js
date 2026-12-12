// Fit Check: după postare, fit-ul se poate da mai departe pe story (imagine 1080×1920 cu brandul festivalului)
// sau ca link (/f/<id>) care deschide aplicația direct la votul pentru fit.
import { FESTIVAL } from './data.js';
import { icon } from './art.js';
import { $, esc, openSheet, closeSheet, toast, haptic } from './ui.js';
import * as N from './net.js';

export const fitLink = id => `${N.net.base || location.origin}/f/${id}`;

const W = 1080, H = 1920, LIME = '#d6ff54';
const load = src => new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => rej(new Error('Poza nu s-a încărcat.')); i.src = src; });

// dreptunghi cu colțuri diferite (colțul din dreapta-sus e mult mai rotund: forma „bilet” a fit-ului)
function shape(c, x, y, w, h, [tl, tr, br, bl]) {
  c.beginPath(); c.moveTo(x + tl, y); c.lineTo(x + w - tr, y); c.quadraticCurveTo(x + w, y, x + w, y + tr);
  c.lineTo(x + w, y + h - br); c.quadraticCurveTo(x + w, y + h, x + w - br, y + h); c.lineTo(x + bl, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - bl); c.lineTo(x, y + tl); c.quadraticCurveTo(x, y, x + tl, y); c.closePath();
}
function cover(c, img, x, y, w, h) {
  const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k;
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}
function fitText(c, text, max, size, weight = 800) {
  let s = size; do { c.font = `${weight} ${s}px Montserrat, system-ui, sans-serif`; s -= 2; } while (c.measureText(text).width > max && s > 20);
}
function drawQr(c, text, x, y, size) {
  if (!window.qrcode) return false;
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), pad = 14, cell = (size - pad * 2) / n;
  c.fillStyle = '#fff'; shape(c, x, y, size, size, [22, 22, 22, 22]); c.fill();
  c.fillStyle = '#0b0612';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) c.fillRect(Math.floor(x + pad + k * cell), Math.floor(y + pad + r * cell), Math.ceil(cell), Math.ceil(cell));
  return true;
}

// imaginea de story: fundal mov VYRA, logo, poza fit-ului, @nume, data festivalului și codul QR pentru vot
export async function storyImage({ img, user, handle, category, url }) {
  await Promise.all(['800 80px Montserrat', '600 30px Montserrat'].map(f => document.fonts?.load(f).catch(() => { })));
  const [photo, logo] = await Promise.all([load(img), load(new URL('../assets/vyra/vyra.webp', document.baseURI).href).catch(() => null)]);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  // fundal: mov închis cu o lumină lime difuză sus-dreapta și una mov jos
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1d0736'); bg.addColorStop(.55, '#0d0319'); bg.addColorStop(1, '#05020a');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  const glow = (gx, gy, r, col) => { const g = c.createRadialGradient(gx, gy, 0, gx, gy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); };
  glow(940, 300, 620, 'rgba(214,255,84,.20)'); glow(120, 1650, 700, 'rgba(123,44,245,.35)');

  // antet (sub bara de profil Instagram, care ocupă ~180 px sus)
  const top = 200;
  if (logo) { const lw = 330, lh = lw * logo.height / logo.width; c.drawImage(logo, 90, top, lw, lh); }
  else { c.fillStyle = '#fff'; c.font = '900 110px Montserrat, system-ui'; c.textBaseline = 'top'; c.fillText(FESTIVAL.name, 90, top); }
  c.textBaseline = 'alphabetic'; c.textAlign = 'right'; c.fillStyle = 'rgba(255,255,255,.72)'; c.font = '600 30px Montserrat, system-ui';
  c.fillText(`Ediția ${FESTIVAL.edition}`, 990, top + 72); // tagline-ul e deja în logo
  c.textAlign = 'left';

  // poza, în forma de „bilet”, cu umbră și contur fin
  const px = 90, py = 390, pw = 900, ph = 1010, rad = [54, 190, 54, 54];
  c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 70; c.shadowOffsetY = 30; shape(c, px, py, pw, ph, rad); c.fillStyle = '#000'; c.fill(); c.restore();
  c.save(); shape(c, px, py, pw, ph, rad); c.clip(); cover(c, photo, px, py, pw, ph);
  const fade = c.createLinearGradient(0, py + ph - 300, 0, py + ph); fade.addColorStop(0, 'rgba(5,2,10,0)'); fade.addColorStop(1, 'rgba(5,2,10,.75)');
  c.fillStyle = fade; c.fillRect(px, py, pw, ph); c.restore();
  c.save(); shape(c, px, py, pw, ph, rad); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 3; c.stroke(); c.restore();

  // eticheta lime, înclinată, peste colțul de sus al pozei
  c.save(); c.translate(px + 40, py + 30); c.rotate(-.07);
  const tag = `Fit Check · ${category}`; c.font = '800 40px Montserrat, system-ui'; const tw = c.measureText(tag).width + 64;
  c.fillStyle = LIME; shape(c, 0, -10, tw, 78, [39, 39, 39, 39]); c.fill();
  c.fillStyle = '#0b0612'; c.fillText(tag, 32, 43); c.restore();

  // numele, peste partea de jos a pozei
  c.fillStyle = '#fff'; const name = handle ? `@${handle}` : user; fitText(c, name, pw - 100, 76);
  c.fillText(name, px + 50, py + ph - 60);

  // data și locul
  c.fillStyle = 'rgba(255,255,255,.78)'; c.font = '600 34px Montserrat, system-ui';
  c.fillText(`${FESTIVAL.dates} · ${FESTIVAL.place}`, px, py + ph + 78);

  // cardul de vot: QR + îndemn + link scurt
  const cy = 1560, ch = 210;
  c.fillStyle = 'rgba(255,255,255,.08)'; shape(c, 90, cy, 900, ch, [44, 44, 44, 44]); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 2; c.stroke();
  const hasQr = url && drawQr(c, url, 110, cy + 20, ch - 40);
  const tx = hasQr ? 110 + ch - 40 + 34 : 140;
  c.fillStyle = LIME; c.font = '800 52px Montserrat, system-ui'; c.fillText('Votează-mi fit-ul', tx, cy + 92);
  c.fillStyle = 'rgba(255,255,255,.75)'; c.font = '600 30px Montserrat, system-ui';
  c.fillText(url ? 'Scanează sau intră pe' : 'În aplicația festivalului, la Fit Check', tx, cy + 142);
  if (url) { c.fillStyle = '#fff'; c.font = '700 30px Montserrat, system-ui'; const short = url.replace(/^https?:\/\//, ''); fitText(c, short, 990 - tx - 30, 30, 700); c.fillText(short, tx, cy + 182); }

  c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '600 26px Montserrat, system-ui'; c.textAlign = 'center';
  c.fillText(`powered by ${FESTIVAL.poweredBy}`, W / 2, 1850);
  return new Promise(res => cv.toBlob(res, 'image/png'));
}

async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// pop-up-ul de după postare (și din butonul „Distribuie” de pe fit-urile tale)
export function shareFitSheet({ id, img, user, handle, category, fresh = false }) {
  const url = id ? fitLink(id) : null;
  const sh = openSheet(`<div class="fs-sheet">
    <h2>${fresh ? 'Fit postat! Adună voturi' : 'Distribuie fit-ul'}</h2>
    <p class="mute">Pune-l pe story sau trimite linkul: prietenii îl deschid direct în aplicație și îți dau like.</p>
    <div class="fs-preview" data-preview><span class="fs-wait">Pregătesc imaginea…</span></div>
    <div class="fs-actions">
      <button class="btn block" data-story disabled>${icon('camera', 18)}Story Instagram</button>
      ${url ? `<button class="btn ghost block" data-link>${icon('send', 18)}Trimite link</button>` : ''}
    </div>
    ${url ? `<p class="fs-url" data-copy title="Copiază linkul">${esc(url.replace(/^https?:\/\//, ''))}</p>` : ''}
  </div>`);
  let blob = null;
  const btn = $('[data-story]', sh);
  // imaginea se face din timp, ca apăsarea pe buton să deschidă direct meniul de share (iOS cere gestul utilizatorului)
  storyImage({ img, user, handle, category, url }).then(b => {
    blob = b; if (!sh.isConnected) return;
    const prev = $('[data-preview]', sh); if (prev) prev.innerHTML = `<img src="${URL.createObjectURL(b)}" alt="Story cu fit-ul tău">`;
    btn.disabled = false;
  }).catch(e => { const prev = $('[data-preview]', sh); if (prev) prev.innerHTML = `<span class="fs-wait">${esc(e.message)}</span>`; });

  btn.onclick = async () => {
    if (!blob) return; haptic(10);
    const file = new File([blob], `fit-${FESTIVAL.name.toLowerCase()}.png`, { type: 'image/png' });
    // linkul în clipboard: pe story îl pui cu stickerul „Link”
    const copied = url ? await copyText(url) : false;
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        toast('Gata de story', copied ? 'Linkul e copiat: adaugă-l pe story cu stickerul Link.' : 'Alege Instagram, apoi Story.');
      } catch (e) { if (e.name !== 'AbortError') toast('Nu am putut deschide meniul de share', e.message); }
      return;
    }
    download(blob, file.name);
    toast('Imaginea e salvată', `Deschide Instagram și adaug-o pe story.${copied ? ' Linkul e copiat pentru stickerul Link.' : ''}`);
  };
  const shareLink = async () => {
    haptic(10);
    const text = `Votează-mi fit-ul de la ${FESTIVAL.name} (${category}) 🔥`;
    if (navigator.share) { try { await navigator.share({ title: 'Fit Check', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    toast(await copyText(url) ? 'Link copiat' : 'Linkul tău', url);
  };
  const lb = $('[data-link]', sh); if (lb) lb.onclick = shareLink;
  const cp = $('[data-copy]', sh); if (cp) cp.onclick = async () => toast(await copyText(url) ? 'Link copiat' : 'Linkul tău', url);
  return sh;
}
