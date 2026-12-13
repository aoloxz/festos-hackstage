// Fit of the Day: concursul zilnic din Fit Check · SOLO, pe Băieți și Fete.
// O rundă pe zi de festival (se schimbă la 04:00). La schimbare, serverul îngheață clasamentul și anunță
// câștigătorii, care rămân afișați toată ziua următoare: card în Acasă și în Fit Check, story o dată pe zi, arhivă.
// Fără server, totul merge local, cu poze demo și o zi demo pe care o poți schimba din Setări → Mod prezentare.
import { FITS } from './data.js';
import { state, save, emit, on } from './store.js';
import { icon } from './art.js';
import { $, $$, esc, toast, haptic, openSheet, closeSheet } from './ui.js';
import * as N from './net.js';
import { personSheet } from './hub.js';
const { net } = N;

export const GENDERS = [{ id: 'boys', label: 'Băieți' }, { id: 'girls', label: 'Fete' }];
export const gLabel = g => (g === 'girls' ? 'Fete' : 'Băieți');
const HOUR = 4, DAY = 86_400_000;
const pad = n => String(n).padStart(2, '0');
const keyShift = (k, d) => new Date(Date.parse(k + 'T12:00:00Z') + d * DAY).toISOString().slice(0, 10);

// câștigătorii demo, aceiași ca pe server
const DEMO_W = {
  boys: [{ user: 'Vlad', handle: 'vlad.cargo', img: '../assets/fits/solo-2.webp' }, { user: 'Tudor', handle: 'tudor.92', img: '../assets/fits/solo-4.webp' }, { user: 'Rareș', handle: 'rares.linen', img: '../assets/fits/solo-5.webp' }],
  girls: [{ user: 'Ana', handle: 'ana.mrc', img: '../assets/fits/solo-1.webp' }, { user: 'Denisa', handle: 'denisa.blue', img: '../assets/fits/solo-3.webp' }, { user: 'Ilinca', handle: 'ilinca.plaid', img: '../assets/fits/solo-6.webp' }],
};
const demoWinner = (n, g) => ({ ...DEMO_W[g][(n - 1) % 3], votes: 280 + ((n * 53 + (g === 'boys' ? 17 : 41)) % 140), demo: true, day: n, category: g });

// ---------- ziua de festival ----------
const fs = () => (state.fotd ||= { shift: 0, start: null });
const localKey = t => { const d = new Date(t - HOUR * 3600_000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export function localDay() {
  const f = fs(), T = Date.now() + f.shift * DAY, key = localKey(T);
  if (!f.start) { f.start = keyShift(key, -1); save(); } // ziua 1 are câștigători demo
  const d = new Date(T - HOUR * 3600_000);
  const endsAt = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, HOUR).getTime() - f.shift * DAY;
  return { key, n: Math.round((Date.parse(key) - Date.parse(f.start)) / DAY) + 1, endsAt, local: true };
}
function localWinners() {
  const today = localDay(), f = fs();
  const archive = Array.from({ length: today.n - 1 }, (_, i) => ({ day: i + 1, key: keyShift(f.start, i), boys: demoWinner(i + 1, 'boys'), girls: demoWinner(i + 1, 'girls') }));
  // fit-urile tale de ieri (fără server) pot câștiga și ele, dacă au mai multe like-uri decât demo-urile
  for (const a of archive) for (const g of ['boys', 'girls']) {
    const mine = myLocal().find(m => m.day === a.key && m.gender === g);
    if (mine && (mine.votes || 0) + (state.fitVotes[mine.id] ? 1 : 0) > a[g].votes) a[g] = { user: state.account?.name || 'tu', handle: state.account?.handle || null, img: mine.img, votes: mine.votes, day: a.day, category: g, mine: true };
  }
  return { today, current: archive.length ? { ...archive.at(-1), until: today.endsAt } : null, archive };
}
export const myLocal = () => { try { return JSON.parse(localStorage.getItem('festos.fits') || '[]').filter(m => m.fotd); } catch { return []; } };

// pozele demo din runda curentă, cu like-uri care se schimbă de la o zi la alta
export function demoEntries(day, g) {
  const start = day.endsAt - DAY;
  return FITS.filter(f => f.category === 'solo' && f.gender === g).map((f, i) => {
    const id = `${f.id}-d${day.n}`;
    return { ...f, id, demo: true, gender: g, votes: 40 + ((day.n * 97 + i * 61 + (g === 'boys' ? 13 : 29)) % 220) + (state.fitVotes[id] ? 1 : 0), at: Math.max(start + i * 60_000, Math.min(Date.now(), day.endsAt - 60_000) - ((i * 173 + day.n * 41) % 600 + 4) * 60_000) };
  });
}

// ---------- câștigătorii (cu cache scurt) ----------
let W = null, wAt = 0, wP = null;
export async function winners(force = false) {
  // cache scurt; dacă între timp s-a conectat serverul, nu mai folosim varianta locală
  if (!force && W && !!W.today?.local === !net.ok && Date.now() - wAt < 60_000 && Date.now() < (W.today?.endsAt || 0)) return W;
  if (wP) return wP;
  wP = (async () => {
    if (net.ok) { try { W = await N.fotdWinners(); } catch { W = W || localWinners(); } } else W = localWinners();
    wAt = Date.now(); return W;
  })().finally(() => { wP = null; });
  return wP;
}
export const cached = () => W;
on('net:fotd', async () => { await winners(true); emit('fotd'); });

// mod prezentare: ziua următoare (pe server, pentru toți; fără server, doar pe telefon)
export async function nextDay() {
  if (net.ok) {
    try { W = await N.fotdNextDay(); wAt = Date.now(); }
    catch (e) { toast('Ziua nu s-a schimbat', e.message); return null; }
  } else { fs().shift++; save(); W = null; await winners(true); }
  emit('fotd'); haptic(14);
  toast(`Ziua ${W.today.n} a început`, 'Câștigătorii de ieri sunt anunțați, iar votarea pornește de la zero.');
  return W;
}

export function fmtLeft(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}
const img = w => esc(N.media(w.img));
const who = w => esc(w.handle ? '@' + w.handle : w.user);

// ---------- cardul cu cei 2 câștigători ----------
export function heroHtml(cur, { sub = 'Afișat azi · Noua rundă e live', cls = '' } = {}) {
  if (!cur?.boys || !cur?.girls) return '';
  const card = g => { const w = cur[g]; return `<button class="fh-w" data-fotd-w="${g}" aria-label="Câștigătorul la ${gLabel(g)}: ${who(w)}, ${w.votes} like-uri">
      <span class="fh-img"><img src="${img(w)}" alt="" loading="lazy" decoding="async"></span>
      <span class="fh-cat">${icon('crown', 13)}${gLabel(g)}</span>
      <span class="fh-meta"><b>${who(w)}</b><em>${icon('heart', 13, 'fill="currentColor"')}${w.votes}</em></span></button>`; };
  return `<section class="fotd-hero ${cls}"><div class="fh-head"><span class="fh-badge">${icon('crown', 15)}Fit of the Day · Ziua ${cur.day}</span><small>${esc(sub)}</small></div>
    <div class="fh-pair">${card('boys')}${card('girls')}</div></section>`;
}
export function bindHero(root, cur) { $$('[data-fotd-w]', root).forEach(b => b.onclick = () => openWinner(cur, b.dataset.fotdW, b)); }

// arhiva: Ziua 1, Ziua 2… (câștigătorii fiecărei zile)
export function archiveHtml(w) {
  if (!w?.archive?.length) return '';
  return `<div class="fotd-arch"><p class="fa-h">${icon('crown', 15)}Câștigătorii ediției</p><div class="fa-row">${w.archive.map(a => `<button class="fa-day" data-fotd-day="${a.day}">
    <span class="fa-pics"><img src="${img(a.boys)}" alt="" loading="lazy"><img src="${img(a.girls)}" alt="" loading="lazy"></span><b>Ziua ${a.day}</b></button>`).join('')}</div></div>`;
}
export function bindArchive(root, w) {
  $$('[data-fotd-day]', root).forEach(b => b.onclick = () => {
    const a = w.archive.find(x => x.day === +b.dataset.fotdDay); if (!a) return;
    const sh = openSheet(`<div class="fotd-sheet">${heroHtml(a, { sub: a.day === w.current?.day ? 'Câștigătorii anunțați azi' : 'Din arhiva ediției' })}</div>`);
    bindHero(sh, a);
  });
}

// ---------- un câștigător pe tot ecranul (swipe între Băieți și Fete) ----------
export function openWinner(cur, g, fromEl) {
  closeSheet();
  const o = document.createElement('div'); o.className = 'fit-view fv-win';
  o.innerHTML = `<div class="fv-bg" data-close></div><button class="glass-btn fv-x" data-close aria-label="Închide">${icon('close', 20)}</button>
    <div class="fv-card"><div class="fv-frame"></div><div class="fv-meta"></div></div>`;
  document.body.appendChild(o);
  const card = $('.fv-card', o), frame = $('.fv-frame', o), meta = $('.fv-meta', o);
  const paint = dir => {
    const w = cur[g];
    frame.className = 'fv-frame' + (dir ? ` in-${dir}` : '');
    frame.innerHTML = `<img src="${img(w)}" alt="Fit of the Day, ${gLabel(g)}: ${who(w)}" draggable="false"><span class="fv-crown">${icon('crown', 15)}Fit of the Day · ${gLabel(g)}</span>`;
    const canProfile = !w.demo && !w.mine && w.handle && net.ok;
    meta.innerHTML = `<div class="grow"><b>${who(w)}</b><small>Câștigător · ${gLabel(g)} · Ziua ${cur.day}</small></div>
      <span class="fv-like static" aria-label="${w.votes} like-uri">${icon('heart', 22, 'fill="currentColor"')}<span>${w.votes}</span></span>
      ${canProfile ? `<button class="btn small ghost fv-prof" data-prof>${icon('user', 16)}Profil</button>` : ''}`;
    const p = $('[data-prof]', meta); if (p) p.onclick = () => { close(); setTimeout(() => personSheet(w.handle), 200); };
  };
  const other = () => { g = g === 'boys' ? 'girls' : 'boys'; haptic(6); paint(g === 'girls' ? 'r' : 'l'); };
  const onKey = e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') other(); };
  const close = () => {
    if (!o.isConnected) return; document.removeEventListener('keydown', onKey);
    o.classList.remove('open'); o.classList.add('closing'); frame.style.opacity = '0'; setTimeout(() => o.remove(), 320);
  };
  o.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  let drag = null;
  frame.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY }; frame.setPointerCapture(e.pointerId); card.style.transition = 'none'; };
  frame.onpointermove = e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; card.style.transform = dy > 0 && dy > Math.abs(dx) ? `translateY(${dy}px)` : `translateX(${dx * .55}px)`; };
  frame.onpointerup = frame.onpointercancel = e => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = null; card.style.transition = ''; card.style.transform = '';
    if (e.type !== 'pointerup') return;
    if (dy > 110 && dy > Math.abs(dx)) close(); else if (Math.abs(dx) > 60) other();
  };
  paint();
  if (fromEl?.isConnected) {
    const a = fromEl.getBoundingClientRect(), b = frame.getBoundingClientRect();
    frame.style.transition = 'none'; frame.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`; void frame.offsetWidth; frame.style.transition = '';
  }
  requestAnimationFrame(() => { o.classList.add('open'); frame.style.transform = ''; });
  haptic(8);
}

// ---------- story o dată pe zi, la prima deschidere după anunț ----------
export async function maybeStory(onEnter) {
  const w = await winners().catch(() => null); const cur = w?.current; if (!cur) return;
  const k = 'fitOfDaySeen:' + cur.key;
  if (localStorage.getItem(k) || document.querySelector('.fotd-story, .fit-view, .fitcam, .page.open, .sheet.open, .hub.open')) return;
  localStorage.setItem(k, '1');
  const o = document.createElement('div'); o.className = 'fotd-story'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'fs-t');
  const pic = g => `<button class="fs-pic" data-fotd-w="${g}"><img src="${img(cur[g])}" alt=""><span class="fh-cat">${icon('crown', 13)}${gLabel(g)}</span>
    <span class="fs-who"><b>${who(cur[g])}</b><em>${icon('heart', 13, 'fill="currentColor"')}${cur[g].votes}</em></span></button>`;
  o.innerHTML = `<div class="fs-glow" aria-hidden="true"></div><div class="fs-card">
      <span class="fs-bar"><i></i></span>
      <p class="fs-kicker">${icon('crown', 16)}Fit of the Day · Ziua ${cur.day}</p>
      <h2 id="fs-t">Cele mai tari outfit-uri de ieri</h2>
      <p class="fs-sub">Votate de festival, cu like-uri. Azi e o rundă nouă: postează-ți fit-ul până la 04:00.</p>
      <div class="fs-pair">${pic('boys')}${pic('girls')}</div>
      <button class="btn block" data-enter>${icon('camera', 18)}Înscrie-ți fit-ul de azi</button>
      <button class="btn ghost block" data-close>Închide</button></div>`;
  document.body.appendChild(o);
  requestAnimationFrame(() => o.classList.add('open'));
  haptic(12);
  const close = () => { o.classList.remove('open'); setTimeout(() => o.remove(), 300); document.removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc_);
  $('[data-close]', o).onclick = close;
  $('[data-enter]', o).onclick = () => { close(); onEnter?.(); };
  $$('[data-fotd-w]', o).forEach(b => b.onclick = () => openWinner(cur, b.dataset.fotdW, b));
}
