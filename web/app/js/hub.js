// FestOS Hub: un singur cont FestOS pentru toate festivalurile partenere.
// Adaugi biletul (scanezi sau scrii codul) → se deschide aplicația festivalului → îți legi contul de la festival
// (sau îți faci unul cu poza ta) → ai brățară cashless cu sold, top-up și istoric.
// Contul de test (test@festos.app) vine gata înscris la VYRA, cu bilet VIP și sold pe brățară.
import { FESTIVAL, ARTISTS } from './data.js';
import { badWord } from './badwords.js';
import { state, save, emit, on, setClock } from './store.js';
import * as N from './net.js';
import { icon, logoUrl, artistPhoto, qrSvg } from './art.js';
import { $, $$, esc, openSheet, closeSheet, openPage, closePage, toast, haptic } from './ui.js';

export const PARTNERS = [
  { id: 'vyra', name: 'VYRA', full: 'VYRA Music & Arts Festival', dates: '8 – 11 iulie 2027', place: 'Litoral', genres: ['Electronic', 'Hip-hop', 'Pop'], colors: ['#d6ff54', '#7b2cf5', '#ff55bb'], photo: 'kairo', status: 'live', prefix: 'VYRA', from: 649, logo: true },
  { id: 'moko', name: 'MOKO', full: 'MOKO Festival', dates: '19 – 21 iunie 2027', place: 'Pe malul lacului', genres: ['Pop', 'Indie'], colors: ['#ff8fe1', '#5a0a2c'], status: 'soon', prefix: 'MOKO', from: 390 },
  { id: 'playa-rush', name: 'Playa Rush', full: 'Playa Rush', dates: '24 – 27 iulie 2027', place: 'Pe plajă', genres: ['Hip-hop', 'Latin'], colors: ['#ffe9c9', '#0110f8'], status: 'soon', prefix: 'PLR', from: 450 },
  { id: 'lunex', name: 'LUNEX', full: 'LUNEX', dates: '14 – 16 august 2027', place: 'La munte, sub cer liber', genres: ['Electronic', 'Techno'], colors: ['#c79bff', '#3a0a6b'], status: 'soon', prefix: 'LNX', from: 520 },
  { id: 'bassyard', name: 'BASSYARD', full: 'BASSYARD', dates: '4 – 6 septembrie 2027', place: 'Hală industrială, în oraș', genres: ['Bass', 'Electronic'], colors: ['#c8ff3d', '#6a1bd1'], status: 'soon', prefix: 'BSY', from: 360 },
  { id: 'zunya', name: 'ZUNYA', full: 'ZUNYA Music & Arts', dates: '10 – 13 iunie 2027', place: 'Parc, în oraș', genres: ['Pop', 'Electronic'], colors: ['#d6ff54', '#4603a7'], status: 'soon', prefix: 'ZNY', from: 420 },
  { id: 'marelo', name: 'marelo', full: 'marelo', dates: '28 – 30 mai 2027', place: 'Pe faleză', genres: ['Indie', 'World'], colors: ['#ff3d1f', '#1d3a9e'], status: 'soon', prefix: 'MRL', from: 310 },
];
// mărcile festivalurilor din rețea (logo pătrat + culoarea de fundal a logo-ului)
export const BRANDS = {
  vyra: { name: 'VYRA', bg: '#2a0b5e' }, moko: { name: 'MOKO', bg: '#fa65d7' }, 'playa-rush': { name: 'Playa Rush', bg: '#010ff8' }, lunex: { name: 'LUNEX', bg: '#170127' },
  bassyard: { name: 'BASSYARD', bg: '#230039' }, zunya: { name: 'ZUNYA', bg: '#4603a7' }, marelo: { name: 'marelo', bg: '#faf1e3' }, 'wild-hour': { name: 'Wild Hour', bg: '#000000' },
  avora: { name: 'AVORA', bg: '#02082e' }, solrift: { name: 'SOLRIFT', bg: '#000000' }, orvia: { name: 'ORVIA', bg: '#02351e' }, naeva: { name: 'NAEVA', bg: '#000000' }, fluxa: { name: 'FLUXA', bg: '#d4fb04' },
};
export const brandLogo = id => id === 'vyra' ? logoUrl('vyra') : `../assets/partners/${id}.webp`;
export const brandTile = (id, cls = '') => `<span class="brand-tile ${cls}${id === 'vyra' ? ' pad' : ''}" style="background:${BRANDS[id]?.bg || '#222'}"><img src="${brandLogo(id)}" alt="${esc(BRANDS[id]?.name || id)}" loading="lazy"></span>`;
const byId = Object.fromEntries(PARTNERS.map(p => [p.id, p]));
// cont de test, gata înscris la VYRA
export const TEST_ACCOUNT = { email: 'test@festos.app', password: 'Vyra2027' };
const TEST_PROFILE = () => ({
  account: { name: 'Andrei Popescu', email: TEST_ACCOUNT.email, handle: 'andrei.popescu', bio: 'Primul la poartă, ultimul la after.', fests: ['vyra', 'moko', 'playa-rush', 'lunex', 'bassyard'], photo: null, at: Date.now() },
  tickets: [{ fest: 'vyra', code: 'VYRA-27-VIP-2K8M', type: 'VIP · 4 zile', at: Date.now() - 86400000 * 40 }],
  festAccounts: { vyra: { linked: 'link', photo: null, balance: 240, at: Date.now() - 86400000 * 40, tx: [
    { t: Date.now() - 50 * 60000, amount: -42, what: 'Beach Bar · 2 produse' },
    { t: Date.now() - 3 * 3600000, amount: -18, what: 'Food Court Central' },
    { t: Date.now() - 26 * 3600000, amount: 300, what: 'Încărcare Apple Pay' },
  ] } },
});
const USERS = 'festos.users';
const users = () => JSON.parse(localStorage.getItem(USERS) || '{}');
const hashPw = (e, pw) => { let h = 2166136261; for (const ch of `${e.toLowerCase()}|${pw}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const lei = n => `${n.toLocaleString('ro-RO')} lei`;

// ---------------------------------------------------------------- portofel (folosit și de meniu)
export function festAccount(id = state.activeFest || 'vyra') {
  if (!state.festAccounts[id]) state.festAccounts[id] = { linked: null, balance: 0, tx: [] };
  return state.festAccounts[id];
}
export const balance = (id) => festAccount(id).balance;
// soldul VYRA e pe server; aici doar îl afișăm (cache care se suprascrie mereu cu răspunsul serverului)
function applyWallet(w) {
  if (!w) return;
  const a = festAccount('vyra');
  a.balance = w.balance;
  a.tx = (w.tx || []).map(x => ({ t: x.t, amount: x.amount, what: x.what, kind: x.kind, peer: x.peer || null, note: x.note || '' }));
  a.server = true; save(); emit('wallet'); setTimeout(persistUser, 0);
}
export async function syncWallet() {
  if (!N.walletReady()) return;
  try {
    let w = await N.getWallet();
    if (!w.seeded) { const a = festAccount('vyra'); w = await N.syncWallet(a.balance || 0, a.tx || []); }
    applyWallet(w);
  } catch { }
}
on('net:hello', () => syncWallet());
on('net:wallet', d => {
  applyWallet(d);
  if (d.received) { haptic([20, 40, 20]); toast(`Ai primit ${lei(d.received.amount)} de la ${d.received.from.name.split(' ')[0]}`, d.received.note ? `„${d.received.note}”` : 'Soldul brățării s-a actualizat.'); }
});
// plată din sold (comenzi): pe server dacă e conectat, altfel local (mod demo)
export async function charge(amount, what, id) {
  if (N.walletReady() && (!id || id === 'vyra')) {
    try { applyWallet(await N.payWallet(amount, what)); return true; }
    catch (e) { if (e.status !== 409) toast('Plata nu a mers', e.message); return false; }
  }
  const a = festAccount(id);
  if (a.balance < amount) return false;
  a.balance = Math.round((a.balance - amount) * 100) / 100;
  a.tx.unshift({ t: Date.now(), amount: -amount, what, kind: 'pay' });
  a.tx = a.tx.slice(0, 40); save(); emit('wallet');
  return true;
}
async function credit(amount, what, id, method) {
  if (N.walletReady() && (!id || id === 'vyra')) { applyWallet(await N.topUp(amount, method)); return; }
  const a = festAccount(id);
  setTimeout(persistUser, 0);
  a.balance = Math.round((a.balance + amount) * 100) / 100;
  a.tx.unshift({ t: Date.now(), amount, what, kind: 'topup' });
  a.tx = a.tx.slice(0, 40); save(); emit('wallet');
}
const ticketFor = id => state.tickets.find(t => t.fest === id);
const avatarHtml = (photo, name, cls = '') => photo ? `<img class="ava ${cls}" src="${photo}" alt="">` : `<span class="ava ${cls}">${esc((name || '?').trim()[0]?.toUpperCase() || '?')}</span>`;

// top-up: sumă + metodă (simulată), apoi soldul crește
export function openTopUp({ need = 0, then } = {}) {
  const a = festAccount();
  let amt = Math.max(100, Math.ceil(need / 50) * 50), method = 'apple';
  const draw = () => {
    const sh = openSheet(`<div class="topup">
      <p class="mute" style="font-size:13px">Brățara cashless ${esc(FESTIVAL.name)} · sold acum ${lei(a.balance)}</p>
      <h2 style="margin-top:4px">Încarcă soldul</h2>
      ${need ? `<p class="note" style="margin-top:10px">Mai ai nevoie de ${lei(Math.ceil(need - a.balance))} pentru comanda asta.</p>` : ''}
      <div class="amt-big"><input data-amt inputmode="numeric" value="${amt}" aria-label="Sumă"><span>lei</span></div>
      <div class="amt-chips">${[50, 100, 200, 300].map(v => `<button class="chip" data-v="${v}" aria-pressed="${amt === v}">${v}</button>`).join('')}</div>
      <h3 style="margin-top:18px">Plătești cu</h3>
      <div class="pay-methods">
        <button data-m="apple" aria-pressed="${method === 'apple'}"><b>Apple Pay</b><small>Face ID</small></button>
        <button data-m="card" aria-pressed="${method === 'card'}">${icon('card', 18)}<b>Card •• 4242</b><small>salvat în FestOS</small></button>
      </div>
      <button class="btn block" data-pay style="margin-top:18px">Încarcă ${lei(amt)}</button>
      <p class="note" style="margin-top:12px">Soldul rămas se returnează automat pe card după festival.</p></div>`);
    const inp = $('[data-amt]', sh);
    inp.oninput = () => { amt = Math.max(0, Math.min(2000, parseInt(inp.value.replace(/\D/g, '') || '0', 10))); $('[data-pay]', sh).textContent = `Încarcă ${lei(amt)}`; $$('[data-v]', sh).forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === amt)); };
    $$('[data-v]', sh).forEach(b => b.onclick = () => { amt = +b.dataset.v; draw(); });
    $$('[data-m]', sh).forEach(b => b.onclick = () => { method = b.dataset.m; draw(); });
    $('[data-pay]', sh).onclick = e => {
      if (amt < 10) { toast('Suma minimă e 10 lei'); return; }
      const b = e.currentTarget; b.disabled = true; b.innerHTML = `<span class="spin"></span>${method === 'apple' ? 'Confirmă cu Face ID…' : 'Se procesează…'}`;
      setTimeout(async () => {
        try { await credit(amt, method === 'apple' ? 'Încărcare Apple Pay' : 'Încărcare card •• 4242', undefined, method); }
        catch (err) { b.disabled = false; b.textContent = `Încarcă ${lei(amt)}`; toast('Încărcarea nu a mers', err.message); return; }
        haptic([15, 30, 15]);
        b.classList.add('done'); b.innerHTML = `${icon('check', 18)}Sold nou: ${lei(a.balance)}`;
        setTimeout(() => { closeSheet(); toast('Sold încărcat', `+${lei(amt)} pe brățara ${FESTIVAL.name}`); then?.(); }, 850);
      }, 1100);
    };
  };
  draw();
}

// pagina portofelului din aplicația festivalului
export function openWallet() {
  const a = festAccount(), tk = ticketFor(state.activeFest || 'vyra');
  const body = openPage('Portofel', '');
  const draw = () => {
    body.innerHTML = `
      <div class="pass-card">
        <div class="pc-top"><img src="${logoUrl('vyra')}" alt="VYRA" class="pc-logo"><span class="pc-chip">${icon('bt', 14)}Cashless</span></div>
        <p class="pc-label">Sold disponibil</p>
        <p class="pc-bal" data-bal>${lei(a.balance)}</p>
        <div class="pc-foot">${avatarHtml(a.photo || state.account?.photo, state.account?.name, 'sm')}<span class="grow"><b>${esc(state.account?.name || 'Participant')}</b><small>${esc(tk?.type || 'Bilet')} · brățară legată</small></span><span class="pc-powered">powered by<b>FestOS</b></span></div>
      </div>
      <div class="wallet-main">
        <button class="wm-top" data-topup>${icon('plus', 20)}Încarcă bani</button>
        <button class="wm-send" data-send>${icon('send', 19)}Trimite prietenilor</button>
      </div>
      <div class="wallet-sub"><button data-ticket>${icon('ticket', 17)}Biletul</button><button data-hub>${icon('grid', 17)}Festivaluri</button></div>
      <div class="section"><div class="section-head"><h2>Activitate recentă</h2></div>
        <div class="card list tx-list">${a.tx.length ? a.tx.slice(0, 30).map(txRow).join('') : '<p class="mute" style="padding:6px 2px">Nicio tranzacție încă.</p>'}</div></div>
      <p class="note" style="margin-top:18px">${a.server ? 'Soldul e păstrat de FestOS și se actualizează live. ' : 'Mod demo: sold simulat în telefon. '}Încărcările sunt simulate (demo). Ce rămâne se returnează automat după festival.</p>`;
    $('[data-topup]', body).onclick = () => openTopUp({ then: draw });
    $('[data-send]', body).onclick = () => openSend();
    $('[data-ticket]', body).onclick = () => openTicket();
    $('[data-hub]', body).onclick = () => openHub();
  };
  draw();
  const off = on('wallet', () => { if (body.isConnected) draw(); else off?.(); });
  syncWallet();
}
// un rând din istoric: încărcare, plată, transfer trimis / primit
function txRow(x) {
  const k = x.kind || (x.amount > 0 ? 'topup' : 'pay');
  const ic = { topup: 'plus', pay: 'bag', sent: 'send', received: 'download' }[k] || 'bag';
  const pic = (k === 'sent' || k === 'received') && x.peer ? avatarHtml(x.peer.photo ? N.media(x.peer.photo) : null, x.peer.name, 'tx-ava') : `<span class="tx-ic ${x.amount > 0 ? 'in' : ''}">${icon(ic, 17)}</span>`;
  const when = new Date(x.t).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `<div class="tx-${k}">${pic}<span class="grow"><h3>${esc(x.what)}</h3><p class="mute" style="font-size:12.5px">${when}${x.note ? ` · „${esc(x.note)}”` : ''}</p></span><b class="${x.amount > 0 ? 'pos' : ''}">${x.amount > 0 ? '+' : '−'}${lei(Math.abs(x.amount))}</b></div>`;
}

// ---------------------------------------------------------------- Trimite prietenilor
const MAX_XFER = 1000;
function recipients() {
  const m = new Map();
  for (const f of N.net.friends || []) m.set(f.id, { id: f.id, name: f.name, handle: f.handle, photo: f.photo ? N.media(f.photo) : null, color: f.color });
  for (const o of N.others?.() || []) if (!m.has(o.id)) m.set(o.id, { id: o.id, name: o.name, handle: o.handle, photo: o.photo ? N.media(o.photo) : null, color: o.color });
  return [...m.values()];
}
export function openSend({ to = null } = {}) {
  const a = festAccount('vyra');
  if (!(a.balance > 0)) {
    const sh = openSheet(`<h2>Soldul tău e 0 lei</h2><p class="mute" style="margin:6px 0 16px">Încarcă brățara ca să le poți trimite bani prietenilor.</p><button class="btn block" data-top>${icon('plus', 18)}Încarcă bani</button>`);
    $('[data-top]', sh).onclick = () => { closeSheet(); setTimeout(() => openTopUp({ then: () => openSend({ to }) }), 300); };
    return;
  }
  if (!N.walletReady()) { toast('Ai nevoie de conexiune', 'Transferurile trec prin serverul FestOS. Încearcă din nou când ai semnal.'); return; }
  const people = recipients();
  let sel = to ? people.find(p => p.id === to) || null : null, amount = 0, note = '', q = '', key = null, sending = false;
  const step1 = () => {
    const list = people.filter(p => !q || p.name.toLowerCase().includes(q) || (p.handle || '').includes(q.replace(/^@/, '')));
    const ok = sel && amount > 0 && amount <= a.balance && amount <= MAX_XFER;
    const err = amount > a.balance ? 'Mai mult decât ai pe brățară.' : amount > MAX_XFER ? `Maxim ${MAX_XFER} lei per transfer.` : '';
    const sh = openSheet(`<h2>Trimite prietenilor</h2>
      ${people.length ? `
        <label class="field xf-search"><span class="sr-only">Caută</span><input data-q placeholder="Caută după nume sau @handle" value="${esc(q)}" autocomplete="off"></label>
        <div class="xf-people">${list.map(p => `<button data-to="${esc(p.id)}" aria-pressed="${sel?.id === p.id}">${avatarHtml(p.photo, p.name, 'xf-ava')}<b>${esc(p.name.split(' ')[0])}</b>${p.handle ? `<small>@${esc(p.handle)}</small>` : ''}</button>`).join('') || '<p class="mute" style="padding:8px">Nimeni cu numele ăsta.</p>'}</div>
        <div class="amt-big"><input data-amt inputmode="decimal" value="${amount || ''}" placeholder="0" aria-label="Sumă"><span>lei</span></div>
        <div class="amt-chips">${[15, 25, 50, 100].map(v => `<button class="chip" data-v="${v}" aria-pressed="${amount === v}">${v} lei</button>`).join('')}</div>
        <p class="xf-avail ${err ? 'bad' : ''}">${err || `Sold disponibil: ${lei(a.balance)}`}</p>
        <label class="field" style="margin-top:10px"><span>Notă (opțional)</span><input data-note maxlength="40" value="${esc(note)}" placeholder="ex. Pentru bere"></label>
        <div class="chips" style="margin-top:8px">${['Pentru bere', 'Split Food Court', 'Mulțumesc!'].map(n => `<button class="chip" data-n="${n}">${n}</button>`).join('')}</div>
        <button class="btn block" style="margin-top:16px" data-next ${ok ? '' : 'disabled'}>Continuă</button>`
      : `<div class="xf-empty">${icon('users', 30)}<p class="mute">Încă nu ai prieteni în FestOS. Adaugă-i după @handle sau găsește oameni noi în Descoperă.</p><button class="btn" data-social>Adaugă prieteni</button></div>`}`);
    $('[data-social]', sh)?.addEventListener('click', () => { closeSheet(); closePage?.(); state.socialTab = 'discover'; save(); location.hash = '#squad'; });
    if (!people.length) return;
    const qi = $('[data-q]', sh); qi.oninput = () => { q = qi.value.trim().toLowerCase(); const pos = qi.selectionStart; step1(); const n = $('[data-q]'); n?.focus(); n?.setSelectionRange(pos, pos); };
    $$('[data-to]', sh).forEach(b => b.onclick = () => { sel = people.find(p => p.id === b.dataset.to); haptic(5); step1(); });
    const ai = $('[data-amt]', sh);
    const upd = () => {
      const v = ai.value.replace(',', '.').replace(/[^\d.]/g, ''); amount = Math.floor(parseFloat(v || '0') * 100) / 100 || 0;
      const e2 = amount > a.balance ? 'Mai mult decât ai pe brățară.' : amount > MAX_XFER ? `Maxim ${MAX_XFER} lei per transfer.` : '';
      const av = $('.xf-avail', sh); av.textContent = e2 || `Sold disponibil: ${lei(a.balance)}`; av.classList.toggle('bad', !!e2);
      $('[data-next]', sh).disabled = !(sel && amount > 0 && amount <= a.balance && amount <= MAX_XFER);
      $$('[data-v]', sh).forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === amount));
    };
    ai.oninput = upd;
    $$('[data-v]', sh).forEach(b => b.onclick = () => { amount = +b.dataset.v; ai.value = amount; upd(); });
    const ni = $('[data-note]', sh); ni.oninput = () => { note = ni.value; };
    $$('[data-n]', sh).forEach(b => b.onclick = () => { note = b.dataset.n; ni.value = note; });
    $('[data-next]', sh).onclick = () => { note = ni.value.trim().slice(0, 40); key = N.newKey(); step2(); };
  };
  // pasul 2: confirmare explicită; aceeași cheie de idempotență pentru orice re-apăsare
  const step2 = () => {
    const sh = openSheet(`<button class="link-btn xf-back" data-back>${icon('chev', 16)} Înapoi</button>
      <div class="xf-sum">${avatarHtml(sel.photo, sel.name, 'xf-ava big')}<b>${esc(sel.name)}</b>${sel.handle ? `<small>@${esc(sel.handle)}</small>` : ''}
        <p class="xf-amt">${lei(amount)}</p>${note ? `<p class="xf-note">„${esc(note)}”</p>` : ''}</div>
      <div class="kv"><span>Sold rămas după transfer</span><b>${lei(Math.round((a.balance - amount) * 100) / 100)}</b></div>
      <button class="btn block" style="margin-top:16px" data-go>Confirmă și trimite ${lei(amount)}</button>`);
    $('[data-back]', sh).onclick = step1;
    const go = $('[data-go]', sh);
    go.onclick = async () => {
      if (sending) return; sending = true;
      go.disabled = true; go.innerHTML = '<span class="spin"></span>Se trimite…';
      try {
        const r = await N.transfer(sel.id, amount, note, key);
        applyWallet(r); haptic([15, 40, 15]); closeSheet();
        toast(`Ai trimis ${lei(amount)} către ${sel.name.split(' ')[0]}`, note ? `„${note}”` : 'Banii au ajuns instant pe brățara lui.');
      } catch (e) { sending = false; go.disabled = false; go.textContent = `Confirmă și trimite ${lei(amount)}`; toast('Transferul nu a mers', e.message); }
    };
  };
  step1();
}

export function openTicket(id = state.activeFest || 'vyra') {
  const p = byId[id], tk = ticketFor(id), a = festAccount(id);
  if (!tk) return;
  openSheet(`<div class="ticket big" style="--c1:${p.colors[0]};--c2:${p.colors[1]}">
      <div class="tk-art">${festArt(p)}<div class="tk-art-meta">${p.logo ? `<img src="${logoUrl('vyra')}" alt="${p.name}" class="tk-logo">` : ''}<span>${p.dates}</span></div></div>
      <div class="tk-body">
        <div class="tk-row"><div><small>Titular</small><b>${esc(state.account?.name || '')}</b></div>${avatarHtml(a.photo || state.account?.photo, state.account?.name, 'sm')}</div>
        <div class="tk-row"><div><small>Tip</small><b>${esc(tk.type)}</b></div><div style="text-align:right"><small>Intrare</small><b>Poarta A · Nord</b></div></div>
      </div>
      <div class="tk-cut"></div>
      <div class="tk-qr">${qrSvg(tk.code, 150)}<code>${esc(tk.code)}</code><small>Arăți codul la intrare. Poza ta e verificată la poartă.</small></div>
    </div>`);
}

// ---------------------------------------------------------------- grafică festivaluri
function festArt(p) {
  if (!p.logo) return `<span class="fa mark" style="background:${BRANDS[p.id]?.bg}"><img src="${brandLogo(p.id)}" alt="" loading="lazy"></span>`;
  return `<span class="fa${p.duo ? ' duo' : ''}" style="--c1:${p.colors[0]};--c2:${p.colors[1]}"><img src="${artistPhoto(p.photo, true)}" alt="" loading="lazy"></span>`;
}

// ---------------------------------------------------------------- overlay-ul hub
let root = null, onEnterFest = null, onShowFriend = null, scanStream = null, curView = '';
export function initHub({ enter, showFriend }) { onEnterFest = enter; onShowFriend = showFriend; }
export const hubOpen = () => !!root;

function mount() {
  if (root) return root;
  root = document.createElement('div');
  root.className = 'hub';
  root.innerHTML = `<div class="hub-aura" aria-hidden="true"><i></i><i></i><i></i></div><div class="hub-scroll"></div>`;
  document.body.appendChild(root);
  document.body.classList.add('in-hub');
  requestAnimationFrame(() => root.classList.add('in'));
  return root;
}
function unmount() {
  stopScan();
  if (!root) return;
  const r = root; root = null;
  r.classList.remove('in'); r.classList.add('out');
  document.body.classList.remove('in-hub');
  setTimeout(() => r.remove(), 600);
}
function view(html, cls = '') {
  curView = cls;
  const sc = $('.hub-scroll', mount());
  sc.className = `hub-scroll ${cls}`;
  sc.innerHTML = html;
  sc.scrollTop = 0;
  sc.querySelectorAll('.stagger > *').forEach((el, i) => el.style.setProperty('--i', i));
  const me = $('[data-me]', sc); if (me) me.onclick = profile;
  return sc;
}
const hubTop = (left = '') => `<div class="hub-top">${left || `<img class="hub-logo" src="../assets/img/logo-white.png" alt="FestOS">`}${state.account ? `<button class="hub-me" data-me aria-label="Contul meu">${avatarHtml(state.account.photo, state.account.name)}</button>` : ''}</div>`;
const backBtn = `<button class="hub-back" data-back aria-label="Înapoi">${icon('chev', 20)}</button>`;

// ---- pas 1: bun venit (mozaic de artiști care curge lent) + cont FestOS
function mosaic() {
  const ids = Object.keys(BRANDS);
  const col = (k) => { const l = ids.filter((_, i) => i % 3 === k); return `<div class="mz-col" style="--d:${44 + k * 9}s;--dir:${k % 2 ? 'reverse' : 'normal'}">${[...l, ...l, ...l].map(id => brandTile(id)).join('')}</div>`; };
  return `<div class="mosaic logos" aria-hidden="true">${col(0)}${col(1)}${col(2)}</div>`;
}
function welcome() {
  const sc = view(`${mosaic()}
    <div class="hub-welcome stagger">
      <img class="hub-logo xl" src="../assets/img/logo-white.png" alt="FestOS">
      <div class="grow"></div>
      <h1 class="hw-title">Toate festivalurile tale.<br><span>O singură aplicație.</span></h1>
      <p class="hw-sub">Biletul, harta, prietenii și brățara cashless pentru fiecare festival la care mergi.</p>
      <button class="btn block" data-create>Creează cont</button>
      <button class="btn block ghost" data-login style="margin-top:10px">Am deja cont</button>
      <button type="button" class="demo-hint" data-demo-login>${icon('sparkles', 16)}<span><b>Vrei doar să vezi aplicația?</b> Intră cu contul demo</span>${icon('chev', 14)}</button>
      <p class="hw-legal">Continuând, ești de acord cu <u>Termenii</u> și <u>Politica de confidențialitate</u> FestOS.</p>
    </div>`, 'welcome');
  $('[data-create]', sc).onclick = () => signup();
  $('[data-login]', sc).onclick = () => login();
  $('[data-demo-login]', sc).onclick = () => login(TEST_ACCOUNT.email, TEST_ACCOUNT.password);
}

function pwField(label = 'Parolă', ph = 'minim 6 caractere', ac = 'current-password') {
  return `<label class="field pw"><span>${label}</span><input data-pw type="password" autocomplete="${ac}" placeholder="${ph}"><button type="button" class="pw-eye" data-eye aria-label="Arată parola">${icon('eye', 18)}</button></label>`;
}
function bindEye(sc) { const i = $('[data-pw]', sc), b = $('[data-eye]', sc); b.onclick = () => { i.type = i.type === 'password' ? 'text' : 'password'; b.innerHTML = icon(i.type === 'password' ? 'eye' : 'eyeOff', 18); }; }

function login(prefill = '', prefillPw = '') {
  const sc = view(`${hubTop(backBtn)}
    <form class="hub-form stagger" novalidate>
      <h1 class="hub-h">Bine ai revenit</h1>
      <p class="mute">Intră în contul FestOS ca să-ți vezi biletele și festivalurile.</p>
      <label class="field"><span>Email</span><input data-email type="email" autocomplete="username" inputmode="email" placeholder="nume@email.com" value="${esc(prefill)}"></label>
      ${pwField()}
      <p class="form-err" data-err hidden></p>
      <button class="btn block" data-next type="submit">Intră</button>
      <button type="button" class="link-btn" data-forgot>Ai uitat parola?</button>
      <div class="demo-card">
        <span class="dc-ic">${icon('sparkles', 18)}</span>
        <div class="grow"><b>Cont demo pentru prezentare</b><small>${TEST_ACCOUNT.email} · parola ${TEST_ACCOUNT.password}</small><small>Deja înscris la VYRA, cu bilet VIP și sold pe brățară.</small></div>
        <button type="button" class="btn small" data-demo-fill>Folosește</button>
      </div>
    </form>`, 'form');
  bindEye(sc);
  if (prefillPw) $('[data-pw]', sc).value = prefillPw;
  $('[data-demo-fill]', sc).onclick = () => { $('[data-email]', sc).value = TEST_ACCOUNT.email; $('[data-pw]', sc).value = TEST_ACCOUNT.password; haptic(8); $('form', sc).requestSubmit(); };
  $('[data-back]', sc).onclick = welcome;
  $('[data-forgot]', sc).onclick = () => forgotView($('[data-email]', sc).value.trim().toLowerCase());
  $('form', sc).onsubmit = ev => {
    ev.preventDefault();
    const email = $('[data-email]', sc).value.trim().toLowerCase(), pw = $('[data-pw]', sc).value, err = $('[data-err]', sc), btn = $('[data-next]', sc);
    const fail = m => { err.textContent = m; err.hidden = false; $('form', sc).classList.remove('shake'); void sc.offsetWidth; $('form', sc).classList.add('shake'); haptic([20, 40, 20]); };
    if (!email || !pw) return fail('Scrie emailul și parola.');
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Se conectează…';
    const done = () => { btn.disabled = false; btn.textContent = 'Intră'; };
    const local = () => {
      if (email === TEST_ACCOUNT.email && pw === TEST_ACCOUNT.password) return { account: TEST_PROFILE().account };
      const u = users()[email]; return u && u.hash === hashPw(email, pw) ? u : null;
    };
    const enter = (account) => {
      const u = users()[email];
      const data = email === TEST_ACCOUNT.email ? (u?.data || TEST_PROFILE()) : (u?.data || { tickets: [], festAccounts: {} });
      Object.assign(state, { tickets: data.tickets || [], festAccounts: data.festAccounts || {} }, { account: { ...(u?.account || {}), ...account, photo: account.photo || u?.account?.photo || null, at: Date.now() }, activeFest: null });
      if (email !== TEST_ACCOUNT.email) demoTicket();
      const all = users(); all[email] = { ...(all[email] || {}), hash: all[email]?.hash || hashPw(email, pw), account: state.account, data: { tickets: state.tickets, festAccounts: state.festAccounts } }; localStorage.setItem(USERS, JSON.stringify(all));
      save(); home(); toast(`Salut, ${state.account.name.split(' ')[0]}`, state.tickets.length ? 'Biletele tale sunt în portofel.' : 'Adaugă biletul și se deschide aplicația festivalului.');
    };
    const go = async () => {
      if (!N.net.ok) await N.connect().catch(() => { });
      if (N.net.ok) {
        try { const u = await N.serverLogin(email, pw); done(); enter({ name: u.name, email, handle: u.handle, bio: u.bio, fests: u.fests, going: u.going, ...(u.photo ? { photo: N.media(u.photo) } : {}) }); if (u.demo !== undefined && !!u.demo !== !!state.demoMode) setDemoMode(!!u.demo, { quiet: true }); if (u.verified === false) verifyEmailView(home); }
        catch (e) { done(); fail(e.message); }
        return;
      }
      const l = local(); done();
      if (!l) return fail(navigator.onLine ? 'Email sau parolă greșite.' : 'Nu ai semnal. Încearcă din nou când revine.');
      enter(l.account);
    };
    setTimeout(go, 350);
  };
  setTimeout(() => (prefillPw ? $('[data-next]', sc) : $(prefill ? '[data-pw]' : '[data-email]', sc))?.focus(), 450);
}

// ---- verificarea emailului: cod de 6 cifre trimis la crearea contului ----
const codeField = () => `<label class="field code6"><span>Codul din email</span><input data-code inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="••••••"></label>`;
export function verifyEmailView(then = home) {
  const email = state.account?.email || N.net.user?.email || '';
  const sc = view(`${hubTop()}
    <form class="hub-form stagger" novalidate>
      <span class="verify-ic">${icon('mail', 30)}</span>
      <h1 class="hub-h">Verifică emailul</h1>
      <p class="mute">Am trimis un cod de 6 cifre la <b>${esc(email)}</b>. Scrie-l aici ca să-ți activezi contul. Dacă nu-l vezi, uită-te și în Spam sau Promoții.</p>
      ${codeField()}
      <p class="form-err" data-err hidden></p>
      <button class="btn block" data-next type="submit">Confirmă</button>
      <button type="button" class="link-btn" data-resend>Trimite codul din nou</button>
      <button type="button" class="link-btn" data-out>Ieși din cont</button>
    </form>`, 'form');
  const inp = $('[data-code]', sc), err = $('[data-err]', sc), btn = $('[data-next]', sc);
  const fail = m => { err.textContent = m; err.hidden = false; $('form', sc).classList.remove('shake'); void sc.offsetWidth; $('form', sc).classList.add('shake'); haptic([20, 40, 20]); };
  const submit = async () => {
    const code = inp.value.replace(/\D/g, '');
    if (code.length !== 6) return fail('Codul are 6 cifre.');
    err.hidden = true; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Verificăm…';
    try { await N.verifyEmail(code); haptic([15, 40, 15]); toast('Email confirmat', 'Contul tău FestOS e activ.'); then(); }
    catch (e) { btn.disabled = false; btn.textContent = 'Confirmă'; fail(e.message); }
  };
  inp.oninput = () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); if (inp.value.length === 6) submit(); };
  $('form', sc).onsubmit = e => { e.preventDefault(); submit(); };
  $('[data-resend]', sc).onclick = async () => { try { await N.resendVerify(); toast('Cod nou trimis', `Verifică ${email}.`); } catch (e) { fail(e.message); } };
  $('[data-out]', sc).onclick = signOut;
  setTimeout(() => inp?.focus(), 450);
}
// ---- parola uitată: cod pe email + parolă nouă ----
function forgotView(prefill = '') {
  let sent = false, email = prefill;
  const draw = () => {
    const sc = view(`${hubTop(backBtn)}
      <form class="hub-form stagger" novalidate>
        <h1 class="hub-h">${sent ? 'Parolă nouă' : 'Ai uitat parola?'}</h1>
        <p class="mute">${sent ? `Dacă există un cont pentru <b>${esc(email)}</b>, ți-am trimis un cod de 6 cifre. Scrie-l și alege parola nouă.` : 'Scrie emailul contului și îți trimitem un cod ca să-ți alegi o parolă nouă.'}</p>
        ${sent ? `${codeField()}${pwField('Parola nouă', 'minim 6 caractere', 'new-password')}` : `<label class="field"><span>Email</span><input data-email type="email" autocomplete="username" inputmode="email" placeholder="nume@email.com" value="${esc(email)}"></label>`}
        <p class="form-err" data-err hidden></p>
        <button class="btn block" data-next type="submit">${sent ? 'Schimbă parola' : 'Trimite codul'}</button>
      </form>`, 'form');
    if (sent) bindEye(sc);
    $('[data-back]', sc).onclick = () => sent ? (sent = false, draw()) : login(email);
    const err = $('[data-err]', sc), btn = $('[data-next]', sc);
    const fail = m => { err.textContent = m; err.hidden = false; haptic([20, 40, 20]); };
    $('form', sc).onsubmit = async e => {
      e.preventDefault(); err.hidden = true;
      if (!N.net.ok) await N.connect().catch(() => { });
      if (!N.net.ok) return fail('Serverul FestOS nu răspunde. Încearcă din nou când ai semnal.');
      btn.disabled = true;
      try {
        if (!sent) {
          email = $('[data-email]', sc).value.trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { btn.disabled = false; return fail('Scrie emailul contului.'); }
          await N.forgotPassword(email); sent = true; draw();
        } else {
          const code = $('[data-code]', sc).value.replace(/\D/g, ''), pw = $('[data-pw]', sc).value;
          if (code.length !== 6) { btn.disabled = false; return fail('Codul are 6 cifre.'); }
          if (pw.length < 6) { btn.disabled = false; return fail('Parola are nevoie de minim 6 caractere.'); }
          await N.resetPassword(email, code, pw);
          toast('Parola a fost schimbată', 'Intră cu parola nouă.'); login(email);
        }
      } catch (x) { btn.disabled = false; fail(x.message); }
    };
  };
  draw();
}

const HANDLE_RE = /^[a-z0-9](?:[a-z0-9._]{1,18})[a-z0-9]$/;
const suggestHandle = name => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, '.').replace(/[^a-z0-9._]/g, '').slice(0, 20);
function signup() {
  let photo = null, handleOk = false, handleTouched = false, checkT = 0;
  const sc = view(`${hubTop(backBtn)}
    <form class="hub-form stagger" novalidate>
      <h1 class="hub-h">Creează cont</h1>
      <p class="mute">Un singur cont pentru toate festivalurile partenere FestOS.</p>
      <button type="button" class="photo-pick" data-photo aria-label="Adaugă o poză"><span class="pp-ring">${icon('camera', 26)}</span><span><b>Adaugă o poză</b><small>Opțional. Prietenii te recunosc după ea, iar festivalurile o folosesc la intrare doar dacă le dai voie.</small></span></button>
      <input type="file" accept="image/*" capture="user" data-file hidden>
      <label class="field"><span>Nume</span><input data-name autocomplete="name" placeholder="Prenume și nume" maxlength="40"></label>
      <label class="field handle"><span>Handle</span><i class="at">@</i><input data-handle autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="numele.tau" maxlength="20"><em class="h-state" data-hstate></em></label>
      <p class="field-hint" data-hhint>Prietenii te găsesc după handle. Litere mici, cifre, punct sau _.</p>
      <label class="field"><span>Email</span><input data-email type="email" autocomplete="email" inputmode="email" placeholder="nume@email.com" maxlength="80"></label>
      ${pwField('Parolă', 'minim 6 caractere', 'new-password')}
      <p class="form-err" data-err hidden></p>
      <button class="btn block" data-next type="submit">Continuă</button>
      <p class="hw-legal">Îți poți șterge contul oricând din profil.</p>
    </form>`, 'form');
  bindEye(sc);
  $('[data-back]', sc).onclick = welcome;
  bindPhoto(sc, p => { photo = p; });
  const hIn = $('[data-handle]', sc), hState = $('[data-hstate]', sc), hHint = $('[data-hhint]', sc);
  const setH = (cls, txt, hint) => { hState.className = `h-state ${cls}`; hState.innerHTML = txt; if (hint) hHint.textContent = hint; };
  const check = () => {
    const h = hIn.value.trim().replace(/^@/, '').toLowerCase(); hIn.value = h; handleOk = false;
    clearTimeout(checkT);
    if (!h) return setH('', '', 'Prietenii te găsesc după handle. Litere mici, cifre, punct sau _.');
    if (!HANDLE_RE.test(h)) return setH('bad', icon('close', 15), 'Între 3 și 20 de caractere: litere mici, cifre, punct sau _ (nu la început sau la final).');
    if (badWord(h)) return setH('bad', icon('close', 15), 'Handle-ul ăsta nu e permis. Alege altul, fără cuvinte urâte.');
    setH('wait', '<span class="spin"></span>', 'Verificăm dacă e liber…');
    checkT = setTimeout(async () => {
      let free;
      if (N.net.ok) { try { free = (await N.checkHandle(h)).available; } catch { free = null; } }
      if (free == null) free = !Object.values(users()).some(u => u.account?.handle === h) && h !== 'andrei.popescu';
      if (hIn.value !== h) return;
      handleOk = free;
      free ? setH('ok', icon('check', 15), `@${h} e liber.`) : setH('bad', icon('close', 15), `@${h} e deja folosit. Încearcă altul.`);
    }, 380);
  };
  hIn.oninput = () => { handleTouched = true; check(); };
  $('[data-name]', sc).oninput = e => { if (!handleTouched) { hIn.value = suggestHandle(e.target.value); check(); } };
  $('form', sc).onsubmit = async ev => {
    ev.preventDefault();
    const name = $('[data-name]', sc).value.trim(), handle = hIn.value.trim(), email = $('[data-email]', sc).value.trim().toLowerCase(), pw = $('[data-pw]', sc).value, err = $('[data-err]', sc), btn = $('[data-next]', sc);
    const fail = m => { err.textContent = m; err.hidden = false; $('form', sc).classList.remove('shake'); void sc.offsetWidth; $('form', sc).classList.add('shake'); haptic([20, 40, 20]); };
    err.hidden = true;
    if (name.length < 2) return fail('Scrie-ți numele.');
    if (!HANDLE_RE.test(handle)) return fail('Alege un handle: 3–20 caractere, litere mici, cifre, punct sau _.');
    if (badWord(handle)) return fail('Handle-ul ăsta nu e permis. Alege altul, fără cuvinte urâte.');
    if (badWord(name)) return fail('Numele ăsta nu e permis. Alege altul, fără cuvinte urâte.');
    if (!handleOk) return fail(`@${handle} nu e disponibil.`);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Emailul nu pare corect.');
    if (pw.length < 6) return fail('Parola are nevoie de minim 6 caractere.');
    if (email === TEST_ACCOUNT.email || users()[email]) return fail('Există deja un cont cu emailul ăsta. Intră în cont.');
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Se creează contul…';
    let su = null;
    if (N.net.ok) { try { su = await N.serverSignup({ name, email, password: pw, handle, photo }); } catch (e) { btn.disabled = false; btn.textContent = 'Continuă'; return fail(e.message); } }
    createAccount({ name, email, photo: su?.photo ? N.media(su.photo) : photo, handle });
    const all = users(); all[email] = { hash: hashPw(email, pw), account: state.account, data: { tickets: state.tickets, festAccounts: state.festAccounts } }; localStorage.setItem(USERS, JSON.stringify(all));
    if (su) setDemoMode(false, { quiet: true });
    if (su && su.verified === false) verifyEmailView(() => pickFests({ first: true })); else pickFests({ first: true });
  };
  setTimeout(() => $('[data-name]', sc)?.focus(), 450);
}
// „La ce festivaluri ai mai fost?”: apar pe profil și îi ajută pe prieteni să te găsească
function pickFests({ first = false } = {}) {
  const sel = new Set(state.account.fests || []);
  const sc = view(`${hubTop(first ? '' : backBtn)}
    <div class="hub-form stagger">
      <h1 class="hub-h">${first ? `Salut, ${esc(state.account.name.split(' ')[0])}!` : 'Festivalurile tale'}</h1>
      <p class="mute">${first ? 'La ce festivaluri ai mai fost? Apar pe profilul tău, ca prietenii să vadă pe unde v-ați întâlnit.' : 'Alege festivalurile la care ai fost.'}</p>
      <div class="fest-pick">${Object.keys(BRANDS).map(id => `<button type="button" data-pick="${id}" aria-pressed="${sel.has(id)}">${brandTile(id)}<i>${icon('check', 16)}</i></button>`).join('')}</div>
      <button class="btn block" data-next>${first ? 'Gata' : 'Salvează'}</button>
      ${first ? '<button type="button" class="link-btn" data-skip>Mai târziu</button>' : ''}
    </div>`, 'form');
  $$('[data-pick]', sc).forEach(b => b.onclick = () => { const id = b.dataset.pick; sel.has(id) ? sel.delete(id) : sel.add(id); b.setAttribute('aria-pressed', sel.has(id)); haptic(6); });
  const finish = async (save_ = true) => {
    if (save_) { state.account.fests = [...sel]; save(); persistUser(); if (N.net.ok && N.net.user) N.updateProfile({ fests: state.account.fests }).catch(() => { }); }
    if (first) { home(); toast(`Bun venit, @${state.account.handle}`, ticketFor('vyra') ? 'Biletul tău VYRA e în portofel. Atinge-l ca să intri în festival.' : 'Adaugă biletul și se deschide aplicația festivalului.'); } else profile();
  };
  $('[data-next]', sc).onclick = () => finish(true);
  if (first) $('[data-skip]', sc).onclick = () => finish(false); else $('[data-back]', sc).onclick = profile;
}
function createAccount(a) { state.account = { name: a.name, email: a.email || '', handle: a.handle || null, bio: '', fests: [], photo: a.photo || null, at: Date.now() }; state.tickets = []; state.festAccounts = {}; state.activeFest = null; demoTicket(); save(); }
// demo / prezentare: orice cont nou are automat bilet la VYRA și contul de festival legat,
// ca aplicația festivalului (harta, line-up, social, jocuri) să se deschidă direct
function demoTicket() {
  if (!ticketFor('vyra')) {
    const tail = Math.random().toString(36).slice(2, 6).toUpperCase();
    state.tickets.push({ fest: 'vyra', code: `VYRA-27-GA-${tail}`, type: 'Full Pass · 4 zile', at: Date.now(), demo: true });
  }
  const fa = festAccount('vyra');
  if (!fa.linked) { fa.linked = 'new'; fa.photo = state.account?.photo || null; fa.at = Date.now(); }
  save();
}
// păstrăm datele contului (bilete, sold) ca să le regăsești după ce ieși și intri din nou
function persistUser() {
  const e = state.account?.email; if (!e || e === TEST_ACCOUNT.email) return;
  const all = users(); if (!all[e]) return;
  all[e].account = state.account; all[e].data = { tickets: state.tickets, festAccounts: state.festAccounts }; localStorage.setItem(USERS, JSON.stringify(all));
}

function bindPhoto(sc, set) {
  const file = $('[data-file]', sc), btn = $('[data-photo]', sc);
  btn.onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files?.[0]; if (!f) return;
    const url = await squareThumb(f);
    set(url);
    btn.classList.add('has'); $('.pp-ring', btn).innerHTML = `<img src="${url}" alt="">`; $('b', btn).textContent = 'Poza ta';
  };
}
// poza: decupaj pătrat 320 px, JPEG ~25 KB, ca să încapă în stocarea locală
async function squareThumb(file) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 320;
  c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 320, 320);
  URL.revokeObjectURL(img.src);
  return c.toDataURL('image/jpeg', 0.8);
}

// ---- hub: biletele mele + festivaluri partenere
let genre = 'Toate';
export function home() {
  const mine = state.tickets.map(t => ({ t, p: byId[t.fest] })).filter(x => x.p);
  const genres = ['Toate', ...new Set(PARTNERS.flatMap(p => p.genres))];
  const list = PARTNERS.filter(p => genre === 'Toate' || p.genres.includes(genre));
  const first = (state.account?.name || '').split(' ')[0];
  const sc = view(`${hubTop()}
    <div class="stagger">
      <h1 class="hub-hello">Salut${first ? `, ${esc(first)}` : ''}.<br><span>Unde mergem vara asta?</span></h1>
      ${friendsStrip()}

      <div class="hub-sec-head"><h2>Biletele mele</h2><button data-add>${icon('plus', 16)}Adaugă bilet</button></div>
      ${mine.length ? `<div class="tk-rail">${mine.map(({ t, p }) => ticketCard(t, p)).join('')}</div>` : `<button class="tk-empty" data-add>${icon('scan', 30)}<b>Adaugă primul bilet</b><span>Scanezi QR-ul de pe bilet sau scrii codul. Aplicația festivalului se deschide imediat.</span></button>`}

      <div class="hub-sec-head"><h2>Festivaluri partenere</h2></div>
      <div class="genre-chips">${genres.map(g => `<button class="gchip" data-g="${g}" aria-pressed="${g === genre}">${g}</button>`).join('')}</div>
      <div class="fest-list">${list.map(p => festCard(p)).join('')}</div>
      <div class="org-cta"><b>Organizezi un festival?</b><span>Aplicația ta, cu hartă offline, cashless și SOS, pe FestOS.</span></div>
    </div>`, 'home');
  $$('[data-add]', sc).forEach(b => b.onclick = () => addTicketView());
  $$('[data-g]', sc).forEach(b => b.onclick = () => { genre = b.dataset.g; home(); });
  $$('[data-open-fest]', sc).forEach(b => b.onclick = e => { e.stopPropagation(); openFest(b.dataset.openFest); });
  $$('[data-fest]', sc).forEach(b => b.onclick = () => festDetail(b.dataset.fest));
  $('[data-me]', sc).onclick = profile;
  $$('[data-friends]', sc).forEach(b => b.onclick = profile);
  $$('[data-person]', sc).forEach(b => b.onclick = () => personSheet(b.dataset.person));
}
function ticketCard(t, p) {
  const ready = p.status === 'live';
  return `<div class="tk-card" style="--c1:${p.colors[0]};--c2:${p.colors[1]}">
    <div class="tk-art">${festArt(p)}<div class="tk-art-meta">${p.logo ? `<img src="${logoUrl('vyra')}" alt="${p.name}" class="tk-logo">` : ''}<span>${icon('calendar', 13)}${p.dates}</span></div></div>
    <div class="tk-bottom"><div class="grow"><small>${esc(t.type)}</small><b>${ready ? 'Aplicația e gata' : 'Aplicația vine în curând'}</b></div>
      ${ready ? `<button class="tk-go" data-open-fest="${p.id}">Deschide${icon('arrowUR', 16)}</button>` : `<span class="pill">${icon('clock', 13)}în curând</span>`}</div>
  </div>`;
}
function festCard(p) {
  const own = ticketFor(p.id);
  return `<button class="fest-card" data-fest="${p.id}" style="--c1:${p.colors[0]};--c2:${p.colors[1]}">
    <div class="fc-art">${festArt(p, { tall: true })}</div>
    <div class="fc-top">${p.status === 'live' ? '<span class="fc-live"><i></i>Partener activ</span>' : '<span class="fc-soon">În curând pe FestOS</span>'}</div>
    <div class="fc-meta">${p.logo ? `<img src="${logoUrl('vyra')}" alt="${p.name}" class="fc-logo">` : ''}
      <p>${icon('pin', 13)}${p.place} · ${p.dates}</p>
      <span class="fc-price">${own ? 'Ai bilet' : `Bilete de la ${p.from} lei`}</span></div>
    <span class="fc-arrow">${icon('arrowUR', 22)}</span>
  </button>`;
}

function festDetail(id) {
  const p = byId[id], own = ticketFor(id);
  const heads = id === 'vyra' ? ARTISTS.filter(a => a.tier === 'headliner').slice(0, 6) : [];
  const sc = view(`
    <div class="fd-hero" style="--c1:${p.colors[0]};--c2:${p.colors[1]}">${festArt(p, { tall: true })}
      <div class="fd-top">${backBtn}</div>
      <div class="fd-meta">${p.logo ? `<img src="${logoUrl('vyra')}" alt="${p.name}" class="fd-logo">` : `<h1 class="sr">${p.name}</h1>`}
        <p>${p.full !== p.name ? `${p.full} · ` : ''}${p.place}</p>
        <div class="fd-date"><b>${p.dates.split(' ')[0]}</b><small>${p.dates.split(' ').slice(-2).join(' ')}</small></div></div>
    </div>
    <div class="fd-body stagger">
      <div class="genre-chips">${p.genres.map(g => `<span class="gchip" aria-pressed="false">${g}</span>`).join('')}</div>
      ${heads.length ? `<h2 style="margin-top:22px">Headlineri</h2><div class="fd-heads">${heads.map(a => `<div><img src="${artistPhoto(a.id)}" alt=""><span>${esc(a.name)}</span></div>`).join('')}</div>` : ''}
      <h2 style="margin-top:22px">Cu biletul primești</h2>
      <div class="fd-feats">${[['map', 'Hartă offline'], ['wallet', 'Brățară cashless'], ['squad', 'Prietenii pe hartă'], ['sos', 'SOS în 2 secunde'], ['bag', 'Comenzi fără coadă'], ['play', 'Jocuri și premii']].map(([ic, t]) => `<div>${icon(ic, 20)}<span>${t}</span></div>`).join('')}</div>
      ${p.status === 'live'
        ? (own ? `<button class="btn block" data-openapp style="margin-top:22px">Deschide aplicația ${p.name}</button>` : `<button class="btn block" data-addt style="margin-top:22px">${icon('scan', 18)}Am bilet, îl adaug</button>`)
        : `<div class="note" style="margin-top:22px">${p.name} își lansează aplicația pe FestOS în curând. Poți adăuga biletul de acum și te anunțăm când se deschide.</div><button class="btn block ghost" data-addt style="margin-top:12px">${icon('scan', 18)}Adaugă biletul</button>`}
    </div>`, 'detail');
  $('[data-back]', sc).onclick = home;
  const o = $('[data-openapp]', sc); if (o) o.onclick = () => openFest(id);
  const a = $('[data-addt]', sc); if (a) a.onclick = () => addTicketView(id);
}

// ---- adaugă bilet: cameră (QR) sau cod
function addTicketView(hint) {
  const sc = view(`${hubTop(backBtn)}
    <div class="stagger">
      <h1 class="hub-h">Adaugă biletul</h1>
      <p class="mute">Scanează QR-ul de pe biletul primit pe email sau scrie codul de sub el.</p>
      <div class="scanner" data-scanner><video playsinline muted></video><div class="sc-frame"><i></i><i></i><i></i><i></i><span class="sc-line"></span></div>
        <button class="sc-start" data-scan>${icon('camera', 22)}<b>Pornește camera</b><small>Folosim camera doar cât scanezi.</small></button></div>
      <label class="field code"><span>Codul biletului</span><input data-code placeholder="ex. VYRA-27-FP-7Q4K" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="24"></label>
      <button class="btn block" data-check disabled>Verifică biletul</button>
    </div>`, 'form');
  const inp = $('[data-code]', sc), chk = $('[data-check]', sc);
  inp.oninput = () => { inp.value = inp.value.toUpperCase(); chk.disabled = inp.value.replace(/\W/g, '').length < 6; };
  $('[data-back]', sc).onclick = () => { stopScan(); hint ? festDetail(hint) : home(); };
  chk.onclick = () => { stopScan(); addTicket(inp.value.trim()); };
  $('[data-scan]', sc).onclick = () => startScan(sc, code => { inp.value = code.toUpperCase(); inp.oninput(); addTicket(inp.value); });
}
// iPhone (Safari și aplicația iOS) nu are BarcodeDetector: citim QR-ul din cadrele camerei cu jsQR
let jsqrLoad = null;
const loadJsQR = () => jsqrLoad ||= new Promise((res, rej) => { if (window.jsQR) return res(window.jsQR); const s = document.createElement('script'); s.src = '../vendor/jsqr.js'; s.onload = () => res(window.jsQR); s.onerror = rej; document.head.append(s); });
async function scanWithJsQR(video, found) {
  let jsQR; try { jsQR = await loadJsQR(); } catch { toast('Camera e pornită', 'Nu am putut porni cititorul de QR. Scrie codul de sub el.'); return; }
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const loop = () => {
    if (!scanStream) return;
    const w = video.videoWidth, h = video.videoHeight;
    if (w && h) {
      const k = Math.min(1, 640 / Math.max(w, h)); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      cx.drawImage(video, 0, 0, cv.width, cv.height);
      const r = jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
      if (r?.data) { haptic(20); stopScan(); found(r.data); return; }
    }
    setTimeout(loop, 180);
  };
  loop();
}
async function startScan(sc, found) {
  const box = $('[data-scanner]', sc), video = $('video', box);
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = scanStream; await video.play();
    box.classList.add('on'); state.consent.camera = true; save();
    if (!('BarcodeDetector' in window)) { scanWithJsQR(video, found); return; }
    const det = new BarcodeDetector({ formats: ['qr_code', 'code_128', 'aztec', 'pdf417'] });
    const loop = async () => {
      if (!scanStream) return;
      try { const r = await det.detect(video); if (r[0]?.rawValue) { haptic(20); const v = r[0].rawValue; stopScan(); found(v); return; } } catch { }
      setTimeout(loop, 250);
    };
    loop();
  } catch { toast('Camera nu e disponibilă', 'Scrie codul de pe bilet.'); }
}
function stopScan() { scanStream?.getTracks().forEach(t => t.stop()); scanStream = null; }

function addTicket(raw, { quick = false } = {}) {
  const code = raw.toUpperCase().replace(/\s+/g, '-');
  const p = PARTNERS.find(x => code.startsWith(x.prefix));
  if (!p) { toast('Nu găsim biletul', 'Verifică codul. Biletele partenere încep cu VYRA, AUR, DLT sau HBR.', { urgent: true }); return; }
  if (!ticketFor(p.id)) {
    const type = /VIP/.test(code) ? 'VIP · 4 zile' : /-D\d/.test(code) ? 'Abonament de o zi' : 'Full Pass · 4 zile';
    state.tickets.push({ fest: p.id, code, type, at: Date.now() }); save();
  }
  haptic([15, 40, 15]);
  if (p.status !== 'live') { toast(`Bilet ${p.name} salvat`, 'Te anunțăm când se deschide aplicația festivalului.'); home(); return; }
  const fa = festAccount(p.id);
  if (fa.linked) { openFest(p.id); return; }
  connect(p, quick);
}

// ---- legarea contului de festival
function connect(p, quick) {
  const t = ticketFor(p.id);
  let mode = 'new', photo = state.account?.photo || null, sent = false;
  const draw = () => {
    const sc = view(`${hubTop(backBtn)}
      <div class="stagger">
        <div class="found" style="--c1:${p.colors[0]};--c2:${p.colors[1]}"><span class="found-ic">${icon('check', 18)}</span><div class="grow"><small>Bilet valid</small><b>${p.full}</b><span>${esc(t.type)} · ${p.dates}</span></div>${p.logo ? `<img src="${logoUrl('vyra')}" alt="">` : ''}</div>
        <h1 class="hub-h" style="margin-top:22px">Contul tău la ${p.name}</h1>
        <p class="mute">Festivalul are nevoie de un cont pentru intrare, brățara cashless și siguranță. Îl faci acum sau îl legi pe cel pe care îl ai.</p>
        <div class="seg2"><button data-mode="new" aria-pressed="${mode === 'new'}">Cont nou</button><button data-mode="link" aria-pressed="${mode === 'link'}">Am deja cont</button></div>
        ${mode === 'new' ? `
          <button class="photo-pick${photo ? ' has' : ''}" data-photo><span class="pp-ring">${photo ? `<img src="${photo}" alt="">` : icon('scanFace', 26)}</span><span><b>${photo ? 'Poza ta, din FestOS' : 'Fă-ți o poză'}</b><small>Te recunoaștem la poartă și la plata cu brățara, fără buletin. ${photo ? 'Atinge ca s-o schimbi.' : ''}</small></span></button>
          <input type="file" accept="image/*" capture="user" data-file hidden>
          <div class="kv"><span>Nume</span><b>${esc(state.account?.name || '')}</b></div>
          ${state.account?.email ? `<div class="kv"><span>Email</span><b>${esc(state.account.email)}</b></div>` : ''}`
        : `
          <label class="field"><span>Emailul contului ${p.name}</span><input data-lemail type="email" placeholder="email@exemplu.ro" value="${esc(state.account?.email || '')}"></label>
          ${sent ? `<label class="field code"><span>Codul primit pe email</span><input data-otp inputmode="numeric" maxlength="6" placeholder="6 cifre"></label><p class="note">Codul expiră în 10 minute. <button type="button" class="link-btn inline" data-resend>Retrimite</button></p>` : ''}`}
        <label class="consent"><input type="checkbox" data-ok checked><span>Îi dau voie FestOS să trimită festivalului ${p.name} numele${mode === 'new' ? ', poza' : ''} și biletul meu. Nimic altceva.</span></label>
        <button class="btn block" data-next>${mode === 'link' && !sent ? 'Trimite cod pe email' : mode === 'link' ? 'Leagă contul' : `Creează contul ${p.name}`}</button>
      </div>`, 'form');
    $('[data-back]', sc).onclick = home;
    const rs = $('[data-resend]', sc); if (rs) rs.onclick = () => toast('Cod retrimis', 'Verifică și folderul Spam.');
    $$('[data-mode]', sc).forEach(b => b.onclick = () => { mode = b.dataset.mode; sent = false; draw(); });
    if (mode === 'new') bindPhoto(sc, ph => { photo = ph; });
    const ok = $('[data-ok]', sc), go = $('[data-next]', sc);
    ok.onchange = () => go.disabled = !ok.checked;
    go.onclick = () => {
      if (mode === 'link' && !sent) { const e = $('[data-lemail]', sc).value.trim(); if (!/.+@.+\..+/.test(e)) { toast('Scrie emailul contului'); return; } sent = true; draw(); toast('Ți-am trimis un cod', `Verifică ${e}.`); return; }
      if (mode === 'link' && !/^\d{6}$/.test($('[data-otp]', sc).value)) { toast('Codul are 6 cifre'); return; }
      const fa = festAccount(p.id);
      fa.linked = mode; fa.photo = mode === 'new' ? photo : null; fa.at = Date.now();
      if (mode === 'link') { fa.balance = 35; fa.tx.unshift({ t: Date.now(), amount: 35, what: `Sold adus din contul ${p.name}` }); }
      save(); persistUser();
      success(p);
    };
  };
  draw();
}

function success(p) {
  const fa = festAccount(p.id);
  const sc = view(`
    <div class="hub-success stagger">
      <div class="burst" style="--c1:${p.colors[0]};--c2:${p.colors[1]}">${icon('check', 44)}</div>
      ${p.logo ? `<img class="ok-logo" src="${logoUrl('vyra')}" alt="${p.name}">` : ''}
      <h1 class="hub-h" style="text-align:center">Gata. Ești pe listă.</h1>
      <p class="mute" style="text-align:center">Aplicația ${p.name} e deblocată, iar brățara ta cashless e activă.</p>
      <div class="mini-pass"><span>Sold brățară</span><b>${lei(fa.balance)}</b><button class="btn small" data-top>${icon('plus', 16)}Încarcă</button></div>
      <button class="btn block" data-enter>Intră în ${p.name}${icon('arrowUR', 18)}</button>
    </div>`, 'success');
  $('[data-top]', sc).onclick = () => { state.activeFest = p.id; openTopUp({ then: () => success(p) }); };
  $('[data-enter]', sc).onclick = () => openFest(p.id);
}

export function openFest(id) {
  const p = byId[id];
  if (!p || p.status !== 'live') return;
  if (!festAccount(id).linked) { connect(p); return; }
  state.activeFest = id; save();
  root?.classList.add('zoom-out');
  setTimeout(() => { unmount(); onEnterFest?.(id); }, 380);
}

// ---------------------------------------------------------------- social: profil, @handle, prieteni
// insigna „Fit of the Day” (câștigător la Băieți sau Fete, într-o zi de festival)
const fotdBadges = list => { const b = (list || []).filter(x => x.kind === 'fotd'); return b.length ? `<div class="pf-badges">${b.map(x => `<span class="pf-badge">${icon('crown', 14)}Fit of the Day · ${x.category === 'girls' ? 'Fete' : 'Băieți'} · Ziua ${x.day}</span>`).join('')}</div>` : ''; };
const ava = (u, cls = '') => u.photo ? `<img class="ava ${cls}" src="${u.photo}" alt="">` : `<span class="ava ${cls}" style="background:${u.color || '#2a2140'};color:#0b0612">${esc((u.name || '?').trim()[0]?.toUpperCase() || '?')}</span>`;
const online = () => N.net.ok && !!N.net.user;
function friendStatus(f) {
  if (f.loc && f.going) return { live: true, txt: `La ${BRANDS[f.going]?.name || 'festival'} acum` };
  if (f.going) return { live: false, txt: `Merge la ${BRANDS[f.going]?.name || f.going}${ticketFor(f.going) ? ', ca și tine' : ''}` };
  return { live: false, txt: `${(f.fests || []).length} festivaluri` };
}
function friendsStrip() {
  if (!online()) return '';
  const fr = N.net.friends;
  if (!fr.length) return `<button class="fr-empty" data-friends>${icon('userPlus', 20)}<span><b>Adaugă prieteni</b><small>Caută-i după @handle și vezi la ce festivaluri merg.</small></span>${icon('chev', 18)}</button>`;
  return `<div class="fr-strip">${fr.map(f => `<button class="fr-ava" data-person="${esc(f.handle)}">${ava(f)}${f.loc ? '<i class="fr-live"></i>' : ''}<b>${esc(f.name.split(' ')[0])}</b></button>`).join('')}
    <button class="fr-ava add" data-friends><span class="ava">${icon('userPlus', 20)}</span><b>Adaugă</b></button></div>`;
}
on('net:friends', () => { if (root && curView === 'home') home(); if (root && curView === 'profile') drawFriends(); });
on('net:friend-request', d => toast('Cerere de prietenie', `${d?.from?.name || 'Cineva'} vrea să te adauge la prieteni.`));

export function profile() {
  const a = state.account; if (!a) return welcome();
  const upcoming = state.tickets.map(t => t.fest);
  const past = (a.fests || []).filter(id => !upcoming.includes(id) || true);
  const sc = view(`${hubTop(backBtn)}
    <div class="profile stagger">
      <div class="pf-head">${ava({ ...a, color: '#d6ff54' }, 'xl')}
        <h1>${esc(a.name)}</h1><p class="pf-handle">${a.handle ? `@${esc(a.handle)}` : 'fără handle'}</p>${a.bio ? `<p class="pf-bio">${esc(a.bio)}</p>` : ''}</div>
      <div class="pf-stats"><div><b>${new Set([...past, ...upcoming]).size}</b><span>festivaluri</span></div><div><b data-fcount>${N.net.friends.length}</b><span>prieteni</span></div><div><b>${state.tickets.length}</b><span>${state.tickets.length === 1 ? 'bilet' : 'bilete'} 2027</span></div></div>
      ${fotdBadges(N.net.user?.badges)}
      <div class="btn-row"><button class="btn ghost" data-edit>${icon('pen', 16)}Editează profilul</button><button class="btn ghost" data-share>${icon('share', 16)}Distribuie</button></div>
      <div class="hub-sec-head"><h2>Festivalurile mele</h2><button data-pickf>${icon('plus', 16)}Adaugă</button></div>
      <div class="pf-fests">${upcoming.map(id => `<button class="pf-fest" data-fest="${id}">${brandTile(id)}<b>${esc(BRANDS[id]?.name || id)}</b><small class="lime">2027 · ai bilet</small></button>`).join('')}
        ${past.filter(id => !upcoming.includes(id)).map(id => `<div class="pf-fest">${brandTile(id)}<b>${esc(BRANDS[id]?.name || id)}</b><small>Am fost</small></div>`).join('')}
        ${!upcoming.length && !past.length ? `<button class="pf-fest add" data-pickf><span class="brand-tile">${icon('plus', 26)}</span><b>Adaugă</b><small>unde ai fost</small></button>` : ''}</div>
      <div class="hub-sec-head"><h2>Prieteni</h2></div>
      ${online() ? `<label class="search-field">${icon('search', 18)}<input data-q type="search" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="Caută după @handle sau nume"></label>
        <div data-results></div><div data-flist></div>` : `<p class="note">Prietenii și căutarea după @handle merg cu internet. Biletele și portofelul merg și offline.</p>`}
      <div class="card pf-demo">
        <div class="row"><span class="pi">${icon('sparkles', 20)}</span><div class="grow"><h3>Mod prezentare</h3><p class="mute">Ora festivalului sare la 22:40, cu seturi live, iar prietenii demo (Ioana, Vlad, Ana, Radu) apar pe hartă. Oprit, aplicația merge pe ora reală și doar cu prietenii tăi.</p></div>
        <button class="switch" role="switch" data-demo aria-checked="${!!state.demoMode}" aria-label="Mod prezentare"></button></div>
      </div>
      <div class="card list pf-acc">
        <button data-out>${icon('logout', 18)}<span class="grow">Ieși din cont</span></button>
        <button data-del class="danger">${icon('trash', 18)}<span class="grow">Șterge contul</span></button>
      </div>
      <p class="hw-legal">${esc(a.email || '')} · cont FestOS</p>
    </div>`, 'profile');
  $('[data-back]', sc).onclick = home;
  $('[data-me]', sc)?.addEventListener('click', () => sc.scrollTo({ top: 0, behavior: 'smooth' }));
  $$('[data-pickf]', sc).forEach(b => b.onclick = () => pickFests());
  $$('.pf-fest[data-fest]', sc).forEach(b => b.onclick = () => festDetail(b.dataset.fest));
  $('[data-edit]', sc).onclick = editProfile;
  $('[data-share]', sc).onclick = async () => {
    const txt = `Adaugă-mă pe FestOS: @${a.handle}`;
    try { if (navigator.share) await navigator.share({ title: 'FestOS', text: txt }); else { await navigator.clipboard.writeText(txt); toast('Copiat', txt); } } catch { }
  };
  $('[data-out]', sc).onclick = signOut;
  $('[data-del]', sc).onclick = deleteAccountSheet;
  $('[data-demo]', sc).onclick = async e => { const b = e.currentTarget; const on = !state.demoMode; b.setAttribute('aria-checked', on); haptic(8); await setDemoMode(on); $('[data-fcount]', sc).textContent = N.net.friends.length; drawFriends?.(); };
  if (online()) {
    const q = $('[data-q]', sc), res = $('[data-results]', sc); let t = 0;
    q.oninput = () => {
      clearTimeout(t); const v = q.value.trim().replace(/^@/, '');
      if (v.length < 2) { res.innerHTML = ''; return; }
      res.innerHTML = '<p class="mute pf-searching"><span class="spin"></span>Caut…</p>';
      t = setTimeout(async () => {
        try {
          const people = await N.searchPeople(v);
          if (q.value.trim().replace(/^@/, '') !== v) return;
          res.innerHTML = people.length ? `<div class="fr-list results">${people.map(personRow).join('')}</div>` : `<p class="mute pf-searching">Nimeni cu @${esc(v)}. Verifică scrierea sau trimite-i linkul tău.</p>`;
          bindRows(res);
        } catch (e) { res.innerHTML = `<p class="mute pf-searching">${esc(e.message)}</p>`; }
      }, 300);
    };
    drawFriends(); N.loadFriends();
  }
}
function personRow(f) {
  const st = friendStatus(f);
  const act = f.friend ? `<span class="fr-tag">${icon('userCheck', 15)}Prieteni</span>`
    : f.wantsMe ? `<button class="fr-btn" data-add="${esc(f.handle)}">Acceptă</button>`
    : f.requested ? '<span class="fr-tag">Cerere trimisă</span>'
    : `<button class="fr-btn" data-add="${esc(f.handle)}">${icon('userPlus', 15)}Adaugă</button>`;
  return `<div class="fr-row"><button class="fr-main" data-person="${esc(f.handle)}">${ava(f)}${f.loc ? '<i class="fr-live"></i>' : ''}<span class="grow"><b>${esc(f.name)}</b><small>@${esc(f.handle)}${f.friend ? ` · <em class="${st.live ? 'on' : ''}">${esc(st.txt)}</em>` : ''}</small></span></button>${act}</div>`;
}
function drawFriends() {
  const el = root && $('[data-flist]', root); if (!el) return;
  const c = $('[data-fcount]', root); if (c) c.textContent = N.net.friends.length;
  const req = N.net.requests, fr = [...N.net.friends].sort((a, b) => !!b.loc - !!a.loc);
  el.innerHTML = `${req.length ? `<p class="fr-h">Cereri de prietenie</p><div class="fr-list">${req.map(r => `<div class="fr-row"><button class="fr-main" data-person="${esc(r.handle)}">${ava(r)}<span class="grow"><b>${esc(r.name)}</b><small>@${esc(r.handle)}</small></span></button><button class="fr-btn" data-add="${esc(r.handle)}">Acceptă</button><button class="fr-x" data-no="${esc(r.handle)}" aria-label="Refuză">${icon('close', 16)}</button></div>`).join('')}</div>` : ''}
    ${fr.length ? `<p class="fr-h">${fr.length} ${fr.length === 1 ? 'prieten' : 'prieteni'}</p><div class="fr-list">${fr.map(personRow).join('')}</div>` : '<p class="mute pf-searching">Încă nu ai prieteni aici. Caută-i după @handle.</p>'}`;
  bindRows(el);
}
function bindRows(el) {
  $$('[data-person]', el).forEach(b => b.onclick = () => personSheet(b.dataset.person));
  $$('[data-add]', el).forEach(b => b.onclick = async e => {
    e.stopPropagation(); b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    try { const st = await N.addFriend(b.dataset.add); haptic(12); toast(st === 'friends' ? 'Sunteți prieteni' : 'Cerere trimisă', `@${b.dataset.add}`); b.outerHTML = `<span class="fr-tag">${st === 'friends' ? `${icon('userCheck', 15)}Prieteni` : 'Cerere trimisă'}</span>`; }
    catch (err) { toast('Nu a mers', err.message); b.disabled = false; b.textContent = 'Adaugă'; }
  });
  $$('[data-no]', el).forEach(b => b.onclick = async () => { await N.removeFriend(b.dataset.no).catch(() => { }); });
}
export async function personSheet(handle) {
  const sh = openSheet(`<div class="pf-sheet"><p class="mute"><span class="spin"></span> Se încarcă @${esc(handle)}…</p></div>`);
  let f; try { f = await N.person(handle); } catch (e) { sh.innerHTML = `<p class="mute">${esc(e.message)}</p>`; return; }
  const mine = new Set([...(state.account?.fests || []), ...state.tickets.map(t => t.fest)]);
  const common = (f.fests || []).filter(x => mine.has(x));
  const st = friendStatus(f);
  const draw = () => {
    sh.innerHTML = `<div class="pf-sheet">
      <div class="pf-head sm">${ava(f, 'xl')}${f.loc ? '<i class="fr-live big"></i>' : ''}<h2>${esc(f.name)}</h2><p class="pf-handle">@${esc(f.handle)}</p>${f.bio ? `<p class="pf-bio">${esc(f.bio)}</p>` : ''}</div>
      <div class="pf-stats"><div><b>${(f.fests || []).length}</b><span>festivaluri</span></div><div><b>${f.friends}</b><span>prieteni</span></div><div><b>${common.length}</b><span>în comun</span></div></div>
      ${fotdBadges(f.badges)}
      ${f.friend ? `<div class="pf-status ${st.live ? 'on' : ''}">${icon(st.live ? 'pin' : 'calendar', 16)}<span class="grow">${esc(st.txt)}</span>${f.loc ? `<button class="btn small" data-map>${icon('map', 15)}Vezi pe hartă</button>` : ''}</div>` : f.going ? `<div class="pf-status">${icon('calendar', 16)}<span class="grow">Merge la ${esc(BRANDS[f.going]?.name || f.going)}</span></div>` : ''}
      ${(f.fests || []).length ? `<p class="fr-h">Festivaluri</p><div class="pf-fests sm">${f.fests.map(id => `<div class="pf-fest">${brandTile(id)}<b>${esc(BRANDS[id]?.name || id)}</b>${common.includes(id) ? '<small class="lime">și tu</small>' : ''}</div>`).join('')}</div>` : ''}
      <div style="margin-top:18px">${f.friend ? `<button class="btn block ghost" data-rm>Elimină din prieteni</button>`
        : f.requested ? '<button class="btn block ghost" disabled>Cerere trimisă</button>'
        : `<button class="btn block" data-add>${icon('userPlus', 18)}${f.wantsMe ? 'Acceptă cererea' : 'Adaugă la prieteni'}</button>`}</div>
      ${!f.friend ? '<p class="note" style="margin-top:12px">Locația o vezi doar la prieteni, și doar cât au pornit modul buddy la festival.</p>' : ''}</div>`;
    $('[data-add]', sh)?.addEventListener('click', async e => { e.currentTarget.disabled = true; try { const r = await N.addFriend(f.handle); f.friend = r === 'friends'; f.requested = r === 'requested'; draw(); toast(f.friend ? 'Sunteți prieteni' : 'Cerere trimisă', `@${f.handle}`); } catch (err) { toast('Nu a mers', err.message); } });
    $('[data-rm]', sh)?.addEventListener('click', async () => { await N.removeFriend(f.handle).catch(() => { }); f.friend = false; f.loc = null; draw(); });
    $('[data-map]', sh)?.addEventListener('click', () => { closeSheet(); showFriendOnMap(f); });
  };
  draw();
}
function showFriendOnMap(f) {
  const fest = f.going || 'vyra';
  if (!festAccount(fest).linked) { toast(`Deschide ${BRANDS[fest]?.name || 'festivalul'}`, 'Harta se vede din aplicația festivalului, după ce adaugi biletul.'); return; }
  state.activeFest = fest; save(); unmount(); onShowFriend?.(f);
}
function editProfile() {
  const a = state.account; let ok = true, t = 0;
  const sh = openSheet(`<form class="hub-form" novalidate><h2>Editează profilul</h2>
    <button type="button" class="photo-pick ${a.photo ? 'has' : ''}" data-photo><span class="pp-ring">${a.photo ? `<img src="${a.photo}" alt="">` : icon('camera', 26)}</span><span><b>${a.photo ? 'Schimbă poza' : 'Adaugă o poză'}</b><small>Prietenii te recunosc după ea.</small></span></button>
    <input type="file" accept="image/*" capture="user" data-file hidden>
    <label class="field"><span>Nume</span><input data-name maxlength="40" value="${esc(a.name)}"></label>
    <label class="field handle"><span>Handle</span><i class="at">@</i><input data-handle autocapitalize="none" spellcheck="false" maxlength="20" value="${esc(a.handle || '')}"><em class="h-state" data-hstate></em></label>
    <label class="field"><span>Despre tine</span><input data-bio maxlength="120" placeholder="ex. Techno, cafea, repeat." value="${esc(a.bio || '')}"></label>
    <p class="form-err" data-err hidden></p>
    <button class="btn block" data-save>Salvează</button></form>`);
  let photo = a.photo; bindPhoto(sh, p => { photo = p; });
  const hIn = $('[data-handle]', sh), hs = $('[data-hstate]', sh);
  hIn.oninput = () => {
    const h = hIn.value.trim().toLowerCase().replace(/^@/, ''); hIn.value = h; clearTimeout(t);
    if (h === a.handle) { ok = true; hs.className = 'h-state'; hs.innerHTML = ''; return; }
    ok = false; if (!HANDLE_RE.test(h) || badWord(h)) { hs.className = 'h-state bad'; hs.innerHTML = icon('close', 15); return; }
    hs.className = 'h-state wait'; hs.innerHTML = '<span class="spin"></span>';
    t = setTimeout(async () => { let free = true; if (N.net.ok) { try { free = (await N.checkHandle(h)).available; } catch { } } ok = free; hs.className = `h-state ${free ? 'ok' : 'bad'}`; hs.innerHTML = icon(free ? 'check' : 'close', 15); }, 350);
  };
  $('form', sh).onsubmit = async e => {
    e.preventDefault();
    const err = $('[data-err]', sh), name = $('[data-name]', sh).value.trim(), handle = hIn.value.trim(), bio = $('[data-bio]', sh).value.trim();
    if (name.length < 2) { err.textContent = 'Scrie-ți numele.'; err.hidden = false; return; }
    if (!ok) { err.textContent = `@${handle} nu e disponibil.`; err.hidden = false; return; }
    if (online()) {
      try {
        const u = await N.updateProfile({ name, handle, bio, ...(photo !== a.photo ? { photo: photo || '' } : {}) });
        if (photo !== a.photo) photo = u.photo ? N.media(u.photo) : null;
      } catch (x) { err.textContent = x.message; err.hidden = false; return; }
    }
    Object.assign(a, { name, handle, bio, photo }); save(); persistUser(); closeSheet(); profile(); toast('Profil salvat');
  };
}
function signOut() {
  persistUser(); N.signOutServer();
  Object.assign(state, { account: null, tickets: [], festAccounts: {}, activeFest: null }); save(); welcome();
}
function deleteAccountSheet() {
  const sh = openSheet(`<div><h2>Ștergi contul?</h2><p class="mute" style="margin-top:8px">Se șterg profilul, prietenii, biletele salvate și soldul de pe telefon. Nu se poate anula.</p>
    <button class="btn block danger" data-yes style="margin-top:18px">Șterge definitiv</button><button class="btn block ghost" data-no style="margin-top:10px">Renunț</button></div>`);
  $('[data-no]', sh).onclick = closeSheet;
  $('[data-yes]', sh).onclick = async () => {
    if (state.account?.email === TEST_ACCOUNT.email) { closeSheet(); toast('Contul de test rămâne', 'Ieși din cont dacă vrei să încerci alt cont.'); return; }
    try { if (online()) await N.deleteAccount(); } catch { }
    const all = users(); delete all[state.account?.email]; localStorage.setItem(USERS, JSON.stringify(all));
    Object.assign(state, { account: null, tickets: [], festAccounts: {}, activeFest: null }); save(); closeSheet(); welcome(); toast('Cont șters');
  };
}

// intrarea în hub: bun venit (fără cont) sau lista de festivaluri
export function openHub() {
  document.querySelector('.page.open')?.classList.remove('open');
  closeSheet();
  if (!state.account) welcome(); else home();
}
// sesiunea de pe server a expirat (ex. serverul a pornit cu date noi): contul de test se reconectează singur,
// celelalte conturi ajung la login cu emailul completat, ca prietenii și locația să meargă din nou
let relogging = false;
// mod prezentare: ceasul festivalului la 22:40 (seturi live) + prietenii demo pe hartă; oprit = ora reală, doar prietenii tăi
export async function setDemoMode(on, { quiet = false } = {}) {
  state.demoMode = on;
  const d = new Date(); setClock(on ? 22 * 60 + 40 : d.getHours() * 60 + d.getMinutes() + (d.getHours() < 6 ? 1440 : 0), 1);
  save();
  if (online()) { try { await N.setDemo(on); await N.loadFriends(); } catch { } }
  if (!quiet) toast(on ? 'Mod prezentare pornit' : 'Mod prezentare oprit', on ? 'E 22:40 la VYRA, iar prietenii demo sunt pe hartă.' : 'Aplicația merge pe ora reală, doar cu prietenii tăi.');
}
export function needsVerify() { if (state.account && N.net.user && N.net.user.verified === false) { document.querySelector('.page.open')?.classList.remove('open'); closeSheet(); verifyEmailView(home); return true; } return false; }
export async function sessionExpired() {
  const a = state.account; if (!a?.email || relogging || N.net.user) return;
  relogging = true;
  try {
    if (a.email === TEST_ACCOUNT.email) {
      try { await N.serverLogin(TEST_ACCOUNT.email, TEST_ACCOUNT.password); N.loadFriends?.().catch(() => { }); return; } catch { }
    }
    persistUser();
    Object.assign(state, { account: null, tickets: [], festAccounts: {}, activeFest: null }); save();
    document.querySelector('.page.open')?.classList.remove('open'); closeSheet();
    login(a.email);
    toast('Intră din nou în cont', 'Sesiunea a expirat. Scrie parola și îți revin prietenii și locația live.');
  } finally { relogging = false; }
}
export function openProfile() { document.querySelector('.page.open')?.classList.remove('open'); closeSheet(); profile(); }
