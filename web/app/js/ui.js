// Componente UI comune: bottom sheet, pagini, toast-uri, haptic.
import { icon } from './art.js';
import { on } from './store.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// nume fără emoji: litere (și cu diacritice), spațiu, punct, apostrof, cratimă; handle: litere mici, cifre, punct, _
export const nameOnly = s => String(s).replace(/[^\p{L}\p{M} .'\u2019-]/gu, '').replace(/\s{2,}/g, ' ');
export const groupOnly = s => String(s).replace(/[^\p{L}\p{M}\p{N} .'\u2019&!-]/gu, '').replace(/\s{2,}/g, ' ');
export const handleOnly = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9._]/g, '').slice(0, 20);
document.addEventListener('input', e => {
  const el = e.target; if (!(el instanceof HTMLInputElement) || e.isComposing) return;
  const f = el.matches('[data-handle]') ? handleOnly : el.matches('[data-group-name]') ? groupOnly : el.matches('[data-name]') ? nameOnly : null;
  if (!f) return;
  const v = f(el.value); if (v === el.value) return;
  const pos = Math.max(0, (el.selectionStart ?? v.length) - (el.value.length - v.length));
  el.value = v; try { el.setSelectionRange(pos, pos); } catch { }
}, true);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function haptic(ms = 10) { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); } catch { } }

const scrim = $('.scrim'), sheet = $('.sheet'), page = $('.page');
let sheetClose = null;

export function openSheet(html, { onClose } = {}) {
  sheet.innerHTML = `<div class="grab"></div><button class="sheet-close" aria-label="Închide">${icon('close', 18)}</button>${html}`;
  sheet.scrollTop = 0;
  requestAnimationFrame(() => { scrim.classList.add('open'); sheet.classList.add('open'); });
  sheet.querySelector('.sheet-close').onclick = closeSheet;
  sheetClose = onClose;
  haptic(8);
  return sheet;
}
export function closeSheet() {
  scrim.classList.remove('open'); sheet.classList.remove('open');
  const f = sheetClose; sheetClose = null; f?.();
}
scrim.addEventListener('click', () => { closeSheet(); });

// glisare în jos pentru a închide sheet-ul
let sy = null;
sheet.addEventListener('touchstart', e => { if (sheet.scrollTop <= 0) sy = e.touches[0].clientY; }, { passive: true });
sheet.addEventListener('touchmove', e => {
  if (sy == null) return;
  const dy = e.touches[0].clientY - sy;
  if (dy > 0) { sheet.style.transition = 'none'; sheet.style.transform = `translateY(${dy}px)`; }
}, { passive: true });
sheet.addEventListener('touchend', e => {
  if (sy == null) return;
  const dy = e.changedTouches[0].clientY - sy; sy = null;
  sheet.style.transition = ''; sheet.style.transform = '';
  if (dy > 110) closeSheet();
});

let pageCleanup = null;
export function openPage(title, html, { onClose } = {}) {
  pageCleanup?.();
  page.innerHTML = `<div class="page-head"><button class="back" aria-label="Înapoi">${icon('chev', 20)}</button><h2>${title}</h2></div><div class="page-body">${html}</div>`;
  page.scrollTop = 0;
  requestAnimationFrame(() => page.classList.add('open'));
  page.querySelector('.back').onclick = closePage;
  pageCleanup = onClose || null;
  return page.querySelector('.page-body');
}
export function closePage() { page.classList.remove('open'); const f = pageCleanup; pageCleanup = null; f?.(); }

const toasts = $('.toasts');
export function toast(title, body = '', { urgent = false, ms = 4200 } = {}) {
  const t = document.createElement('div');
  t.className = 'toast' + (urgent ? ' urgent' : '');
  t.innerHTML = `<img src="../assets/img/icon-192.png" alt=""><div><b>${esc(title)}</b><span>${esc(body)}</span></div>`;
  toasts.appendChild(t);
  haptic(urgent ? [30, 40, 30] : 12);
  const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 350); };
  t.onclick = kill;
  setTimeout(kill, ms);
}
on('toast', ({ title, body, urgent }) => toast(title, body, { urgent }));
