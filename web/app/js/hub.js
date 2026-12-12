// FestOS Hub: un singur cont FestOS pentru toate festivalurile partenere.
// Adaugi biletul (scanezi sau scrii codul) → se deschide aplicația festivalului → îți legi contul de la festival
// (sau îți faci unul cu poza ta) → ai brățară cashless cu sold, top-up și istoric.
// Contul de test (test@festos.app) vine gata înscris la VYRA, cu bilet VIP și sold pe brățară.
import { FESTIVAL, ARTISTS } from './data.js';
import { state, save, emit } from './store.js';
import { icon, logoUrl, artistPhoto, qrSvg } from './art.js';
import { $, $$, esc, openSheet, closeSheet, openPage, toast, haptic } from './ui.js';

export const PARTNERS = [
  { id: 'vyra', name: 'VYRA', full: 'VYRA Music & Arts Festival', dates: '8 – 11 iulie 2027', place: 'Litoral', genres: ['Electronic', 'Hip-hop', 'Pop'], colors: ['#d6ff54', '#7b2cf5', '#ff55bb'], photo: 'kairo', status: 'live', prefix: 'VYRA', from: 649, logo: true },
  { id: 'aurora', name: 'Aurora Peaks', full: 'Aurora Peaks', dates: '14 – 17 august 2027', place: 'La munte, 1.800 m', genres: ['Electronic', 'Ambient'], colors: ['#5ef2e6', '#3b2bd9', '#b9acff'], status: 'soon', prefix: 'AUR', from: 520, photo: 'aether', duo: true },
  { id: 'delta', name: 'Delta Bloom', full: 'Delta Bloom', dates: '19 – 21 iunie 2027', place: 'În Deltă, pe plajă', genres: ['Indie', 'World'], colors: ['#ffad25', '#ff3d6e', '#ffd36e'], status: 'soon', prefix: 'DLT', from: 390, photo: 'paloma', duo: true },
  { id: 'harbor', name: 'Harbor Nights', full: 'Harbor Nights', dates: '3 – 6 septembrie 2027', place: 'Port, în oraș', genres: ['Hip-hop', 'Bass'], colors: ['#4f8cff', '#ff2e4d', '#7bf0ff'], status: 'soon', prefix: 'HBR', from: 450, photo: 'ricoblanco', duo: true },
];
const byId = Object.fromEntries(PARTNERS.map(p => [p.id, p]));
// cont de test, gata înscris la VYRA
export const TEST_ACCOUNT = { email: 'test@festos.app', password: 'Vyra2027' };
const TEST_PROFILE = () => ({
  account: { name: 'Andrei Popescu', email: TEST_ACCOUNT.email, photo: null, at: Date.now() },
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
export function charge(amount, what, id) {
  const a = festAccount(id);
  if (a.balance < amount) return false;
  a.balance = Math.round((a.balance - amount) * 100) / 100;
  a.tx.unshift({ t: Date.now(), amount: -amount, what });
  a.tx = a.tx.slice(0, 40); save(); emit('wallet');
  return true;
}
function credit(amount, what, id) {
  const a = festAccount(id);
  setTimeout(persistUser, 0);
  a.balance = Math.round((a.balance + amount) * 100) / 100;
  a.tx.unshift({ t: Date.now(), amount, what });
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
      setTimeout(() => {
        credit(amt, method === 'apple' ? 'Încărcare Apple Pay' : 'Încărcare card •• 4242');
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
      <div class="wallet-actions">
        <button data-topup>${icon('plus', 22)}<span>Încarcă</span></button>
        <button data-ticket>${icon('ticket', 22)}<span>Biletul</span></button>
        <button data-hub>${icon('grid', 22)}<span>Festivaluri</span></button>
      </div>
      <div class="section"><div class="section-head"><h2>Tranzacții</h2></div>
        <div class="card list tx-list">${a.tx.length ? a.tx.map(x => `<div><span class="tx-ic ${x.amount > 0 ? 'in' : ''}">${icon(x.amount > 0 ? 'plus' : 'bag', 17)}</span><span class="grow"><h3>${esc(x.what)}</h3><p class="mute" style="font-size:12.5px">${new Date(x.t).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></span><b class="${x.amount > 0 ? 'pos' : ''}">${x.amount > 0 ? '+' : '−'}${lei(Math.abs(x.amount))}</b></div>`).join('') : '<p class="mute" style="padding:6px 2px">Nicio tranzacție încă. Încarcă soldul și plătești cu brățara la orice bar.</p>'}</div></div>
      <p class="note" style="margin-top:18px">Plătești cu brățara sau din aplicație la comenzile fără coadă. Ce rămâne se returnează automat după festival.</p>`;
    $('[data-topup]', body).onclick = () => openTopUp({ then: draw });
    $('[data-ticket]', body).onclick = () => openTicket();
    $('[data-hub]', body).onclick = () => openHub();
  };
  draw();
}

export function openTicket(id = state.activeFest || 'vyra') {
  const p = byId[id], tk = ticketFor(id), a = festAccount(id);
  if (!tk) return;
  openSheet(`<div class="ticket big" style="--c1:${p.colors[0]};--c2:${p.colors[1]}">
      <div class="tk-art">${festArt(p)}<div class="tk-art-meta">${p.logo ? `<img src="${logoUrl('vyra')}" alt="${p.name}" class="tk-logo">` : `<b class="tk-name">${p.name}</b>`}<span>${p.dates}</span></div></div>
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
  return `<span class="fa${p.duo ? ' duo' : ''}" style="--c1:${p.colors[0]};--c2:${p.colors[1]}"><img src="${artistPhoto(p.photo, true)}" alt="" loading="lazy"></span>`;
}

// ---------------------------------------------------------------- overlay-ul hub
let root = null, onEnterFest = null, scanStream = null;
export function initHub({ enter }) { onEnterFest = enter; }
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
  const sc = $('.hub-scroll', mount());
  sc.className = `hub-scroll ${cls}`;
  sc.innerHTML = html;
  sc.scrollTop = 0;
  sc.querySelectorAll('.stagger > *').forEach((el, i) => el.style.setProperty('--i', i));
  return sc;
}
const hubTop = (left = '') => `<div class="hub-top">${left || `<img class="hub-logo" src="../assets/img/logo-white.png" alt="FestOS">`}${state.account ? `<button class="hub-me" data-me aria-label="Contul meu">${avatarHtml(state.account.photo, state.account.name)}</button>` : ''}</div>`;
const backBtn = `<button class="hub-back" data-back aria-label="Înapoi">${icon('chev', 20)}</button>`;

// ---- pas 1: bun venit (mozaic de artiști care curge lent) + cont FestOS
function mosaic() {
  const ids = ARTISTS.map(a => a.id).filter(id => artistPhoto(id));
  const col = (k) => { const l = ids.filter((_, i) => i % 3 === k); return `<div class="mz-col" style="--d:${48 + k * 9}s;--dir:${k % 2 ? 'reverse' : 'normal'}">${[...l, ...l].map(id => `<img src="${artistPhoto(id)}" alt="" loading="lazy">`).join('')}</div>`; };
  return `<div class="mosaic" aria-hidden="true">${col(0)}${col(1)}${col(2)}</div>`;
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
      <p class="hw-legal">Continuând, ești de acord cu <u>Termenii</u> și <u>Politica de confidențialitate</u> FestOS.</p>
    </div>`, 'welcome');
  $('[data-create]', sc).onclick = () => signup();
  $('[data-login]', sc).onclick = () => login();
}

function pwField(label = 'Parolă', ph = 'minim 6 caractere', ac = 'current-password') {
  return `<label class="field pw"><span>${label}</span><input data-pw type="password" autocomplete="${ac}" placeholder="${ph}"><button type="button" class="pw-eye" data-eye aria-label="Arată parola">${icon('eye', 18)}</button></label>`;
}
function bindEye(sc) { const i = $('[data-pw]', sc), b = $('[data-eye]', sc); b.onclick = () => { i.type = i.type === 'password' ? 'text' : 'password'; b.innerHTML = icon(i.type === 'password' ? 'eye' : 'eyeOff', 18); }; }

function login(prefill = '') {
  const sc = view(`${hubTop(backBtn)}
    <form class="hub-form stagger" novalidate>
      <h1 class="hub-h">Bine ai revenit</h1>
      <p class="mute">Intră în contul FestOS ca să-ți vezi biletele și festivalurile.</p>
      <label class="field"><span>Email</span><input data-email type="email" autocomplete="username" inputmode="email" placeholder="nume@email.com" value="${esc(prefill)}"></label>
      ${pwField()}
      <p class="form-err" data-err hidden></p>
      <button class="btn block" data-next type="submit">Intră</button>
      <button type="button" class="link-btn" data-forgot>Ai uitat parola?</button>
    </form>`, 'form');
  bindEye(sc);
  $('[data-back]', sc).onclick = welcome;
  $('[data-forgot]', sc).onclick = () => { const e = $('[data-email]', sc).value.trim(); toast('Verifică emailul', e ? `Ți-am trimis un link de resetare pe ${e}.` : 'Scrie emailul și îți trimitem un link de resetare.'); };
  $('form', sc).onsubmit = ev => {
    ev.preventDefault();
    const email = $('[data-email]', sc).value.trim().toLowerCase(), pw = $('[data-pw]', sc).value, err = $('[data-err]', sc), btn = $('[data-next]', sc);
    const fail = m => { err.textContent = m; err.hidden = false; $('form', sc).classList.remove('shake'); void sc.offsetWidth; $('form', sc).classList.add('shake'); haptic([20, 40, 20]); };
    if (!email || !pw) return fail('Scrie emailul și parola.');
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Se conectează…';
    setTimeout(() => {
      btn.disabled = false; btn.textContent = 'Intră';
      if (email === TEST_ACCOUNT.email && pw === TEST_ACCOUNT.password) { Object.assign(state, TEST_PROFILE(), { activeFest: null }); save(); home(); toast('Salut, Andrei', 'Biletul VIP pentru VYRA e în portofel.'); return; }
      const u = users()[email];
      if (!u || u.hash !== hashPw(email, pw)) return fail('Email sau parolă greșite.');
      Object.assign(state, u.data || {}, { account: u.account, activeFest: null }); save(); home();
    }, 700);
  };
  setTimeout(() => $(prefill ? '[data-pw]' : '[data-email]', sc).focus(), 450);
}

function signup() {
  let photo = null;
  const sc = view(`${hubTop(backBtn)}
    <form class="hub-form stagger" novalidate>
      <h1 class="hub-h">Creează cont</h1>
      <p class="mute">Un singur cont pentru toate festivalurile partenere FestOS.</p>
      <button type="button" class="photo-pick" data-photo aria-label="Adaugă o poză"><span class="pp-ring">${icon('camera', 26)}</span><span><b>Adaugă o poză</b><small>Opțional. Festivalurile o folosesc la intrare și la plata cu brățara, doar dacă le dai voie.</small></span></button>
      <input type="file" accept="image/*" capture="user" data-file hidden>
      <label class="field"><span>Nume</span><input data-name autocomplete="name" placeholder="Prenume și nume" maxlength="40"></label>
      <label class="field"><span>Email</span><input data-email type="email" autocomplete="email" inputmode="email" placeholder="nume@email.com" maxlength="80"></label>
      ${pwField('Parolă', 'minim 6 caractere', 'new-password')}
      <p class="form-err" data-err hidden></p>
      <button class="btn block" data-next type="submit">Continuă</button>
      <p class="hw-legal">Îți poți șterge contul oricând din profil.</p>
    </form>`, 'form');
  bindEye(sc);
  $('[data-back]', sc).onclick = welcome;
  bindPhoto(sc, p => { photo = p; });
  $('form', sc).onsubmit = ev => {
    ev.preventDefault();
    const name = $('[data-name]', sc).value.trim(), email = $('[data-email]', sc).value.trim().toLowerCase(), pw = $('[data-pw]', sc).value, err = $('[data-err]', sc);
    const fail = m => { err.textContent = m; err.hidden = false; haptic([20, 40, 20]); };
    if (name.length < 2) return fail('Scrie-ți numele.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Emailul nu pare corect.');
    if (pw.length < 6) return fail('Parola are nevoie de minim 6 caractere.');
    if (email === TEST_ACCOUNT.email || users()[email]) return fail('Există deja un cont cu emailul ăsta. Intră în cont.');
    createAccount({ name, email, photo });
    const all = users(); all[email] = { hash: hashPw(email, pw), account: state.account }; localStorage.setItem(USERS, JSON.stringify(all));
    home(); toast(`Bun venit, ${name.split(' ')[0]}`, 'Adaugă biletul și se deschide aplicația festivalului.');
  };
  setTimeout(() => $('[data-name]', sc).focus(), 450);
}
function createAccount(a) { state.account = { name: a.name, email: a.email || '', photo: a.photo || null, at: Date.now() }; state.tickets = []; state.festAccounts = {}; state.activeFest = null; save(); }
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
  $('[data-me]', sc).onclick = accountSheet;
}
function ticketCard(t, p) {
  const ready = p.status === 'live';
  return `<div class="tk-card" style="--c1:${p.colors[0]};--c2:${p.colors[1]}">
    <div class="tk-art">${festArt(p)}<div class="tk-art-meta">${p.logo ? `<img src="${logoUrl('vyra')}" alt="${p.name}" class="tk-logo">` : `<b class="tk-name">${p.name}</b>`}<span>${icon('calendar', 13)}${p.dates}</span></div></div>
    <div class="tk-bottom"><div class="grow"><small>${esc(t.type)}</small><b>${ready ? 'Aplicația e gata' : 'Aplicația vine în curând'}</b></div>
      ${ready ? `<button class="tk-go" data-open-fest="${p.id}">Deschide${icon('arrowUR', 16)}</button>` : `<span class="pill">${icon('clock', 13)}în curând</span>`}</div>
  </div>`;
}
function festCard(p) {
  const own = ticketFor(p.id);
  return `<button class="fest-card" data-fest="${p.id}" style="--c1:${p.colors[0]};--c2:${p.colors[1]}">
    <div class="fc-art">${festArt(p, { tall: true })}</div>
    <div class="fc-top">${p.status === 'live' ? '<span class="fc-live"><i></i>Partener activ</span>' : '<span class="fc-soon">În curând pe FestOS</span>'}</div>
    <div class="fc-meta">${p.logo ? `<img src="${logoUrl('vyra')}" alt="${p.name}" class="fc-logo">` : `<h3>${p.name}</h3>`}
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
      <div class="fd-meta">${p.logo ? `<img src="${logoUrl('vyra')}" alt="${p.name}" class="fd-logo">` : `<h1>${p.name}</h1>`}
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
async function startScan(sc, found) {
  const box = $('[data-scanner]', sc), video = $('video', box);
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = scanStream; await video.play();
    box.classList.add('on'); state.consent.camera = true; save();
    if (!('BarcodeDetector' in window)) { toast('Camera e pornită', 'Pe iPhone, browserul nu citește QR-ul: scrie codul de sub el.'); return; }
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

function accountSheet() {
  const a = state.account;
  const sh = openSheet(`<div class="row" style="gap:14px;margin-bottom:16px">${avatarHtml(a.photo, a.name, 'lg')}<div class="grow"><h2>${esc(a.name)}</h2><p class="mute" style="font-size:13px">${esc(a.email || 'fără email')} · cont FestOS</p></div></div>
    <div class="card list">
      <div><span class="grow"><h3>Bilete</h3><p class="mute" style="font-size:13px">${state.tickets.length} în portofel</p></span></div>
      <div><span class="grow"><h3>Festivaluri legate</h3><p class="mute" style="font-size:13px">${Object.entries(state.festAccounts).filter(([, v]) => v.linked).map(([k]) => byId[k]?.name).join(', ') || 'niciunul'}</p></span></div>
    </div>
    <button class="btn block ghost" data-out style="margin-top:16px">${icon('logout', 18)}Ieși din cont</button>
    <button class="link-btn danger" data-del style="margin-top:10px;width:100%">Șterge contul și datele</button>`);
  $('[data-out]', sh).onclick = () => { persistUser(); Object.assign(state, { account: null, tickets: [], festAccounts: {}, activeFest: null }); save(); closeSheet(); welcome(); };
  $('[data-del]', sh).onclick = () => { if (!confirm('Ștergi contul FestOS și toate datele de pe telefon?')) return; localStorage.clear(); location.reload(); };
}

// intrarea în hub: bun venit (fără cont) sau lista de festivaluri
export function openHub() {
  document.querySelector('.page.open')?.classList.remove('open');
  closeSheet();
  if (!state.account) welcome(); else home();
}
