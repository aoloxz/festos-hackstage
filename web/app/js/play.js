// Joacă: Liga Line-up, Quiz, Fit Check, Vânătoarea de comori, Cartonașe, After-movie, CrowdPulse.
import { ARTISTS, STAGES, SCHEDULE, QUIZ, FITS, TREASURES, GENRES, FESTIVAL, POIS } from './data.js';
import { state, save, now, fmt, crowd, playing, setProgress, artistById, stageById, route, notify } from './store.js';
import { portrait, stageLogo, icon, artistPhoto, qrSvg } from './art.js';
import { categoryArt } from './fitart.js';
import { $, $$, esc, openPage, closePage, openSheet, closeSheet, toast, haptic } from './ui.js';
import { on } from './store.js';
import * as N from './net.js';
import { shareFitSheet } from './fitshare.js';
import * as F from './fotd.js';
const { net } = N;

// clasament live de pe serverul FestOS (dacă e disponibil)
async function liveBoard(host, kind, prizes = []) {
  if (!host) return;
  if (!net.ok || !net.user) { host.innerHTML = `<p class="note">${net.ok ? 'Intră într-un grup din Social (îți alegi un nume) ca să apari în clasamentul live.' : 'Clasamentul live apare când aplicația e deschisă de pe serverul FestOS.'}</p>`; return; }
  try {
    const lb = await N.leaderboard(); const rows = lb[kind];
    host.innerHTML = rows.length ? `<p class="mute" style="font-size:12px"><span class="live-dot"></span>Live · ${lb.players} ${lb.players === 1 ? 'jucător' : 'jucători'}${lb.me[kind] ? ` · tu ești pe locul ${lb.me[kind]}` : ''}</p>
      <div class="lb">${rows.map(r => `<div class="r ${r.me ? 'me' : ''}"><b>${r.rank}</b><span class="grow" style="color:${r.color}">${esc(r.name)}${r.me ? ' (tu)' : ''}</span><span style="font:800 15px var(--display)">${r.score}</span>${prizes[r.rank - 1] ? `<span class="pill">${prizes[r.rank - 1]}</span>` : ''}</div>`).join('')}</div>`
      : '<p class="note">Încă nu are nimeni puncte. Fii primul.</p>';
  } catch (e) { host.innerHTML = `<p class="note">Clasamentul nu s-a putut încărca: ${esc(e.message)}</p>`; }
}

export function open(name, ctx) {
  ({ league, quiz, fit: fitCheck, hunt, cards, movie, crowdpulse: crowdPulse })[name]?.(ctx);
}

// ============== LIGA LINE-UP (fantasy) ==============
export function leaguePoints(t = now()) {
  let p = 0;
  for (const id of state.league.picks) {
    for (const s of SCHEDULE.filter(x => x.artist === id && x.start < t)) {
      const prog = Math.min(1, (t - s.start) / (s.end - s.start));
      const k = crowd(s.stage, Math.min(t, (s.start + s.end) / 2));
      p += Math.round(prog * k * 12) * (state.league.captain === id ? 2 : 1);
    }
  }
  const pr = state.league.predictions;
  const head = biggestCrowdHeadliner();
  if (pr.biggest && t > 26 * 60) p += pr.biggest === head ? 15 : 0;
  return p;
}
function biggestCrowdHeadliner() {
  const hs = ARTISTS.filter(a => a.tier === 'headliner');
  return hs.map(a => { const s = SCHEDULE.find(x => x.artist === a.id); return { id: a.id, v: crowd(s.stage, (s.start + s.end) / 2) * stageById[s.stage].capacity }; }).sort((a, b) => b.v - a.v)[0].id;
}
function league() {
  const L = state.league;
  const lines = [[0], [1, 2, 3], [4, 5, 6, 7], [8, 9, 10]];
  const draw = () => {
    const me = leaguePoints();
    const board = [['Alex M.', 214], ['bianca.rv', 198], ['Radu', 176], ['Tu', me], ['Ana', 121], ['sorin_g', 97]].sort((a, b) => b[1] - a[1]);
    body.innerHTML = `
      <p class="mute">Alege 11 artiști. Primești puncte după cât public adună la set; căpitanul ia dublu. Top 3 la final câștigă premii.</p>
      <div class="pitch section">${lines.map(l => `<div class="line">${l.map(i => { const a = artistById[L.picks[i]]; return `<button class="slot ${a ? 'filled' : ''}" data-slot="${i}"><div class="avatar">${a ? portrait(a, { round: true }) : '+'}</div>${a ? esc(a.name) : 'Liber'}${a && L.captain === a.id ? ' ©' : ''}</button>`; }).join('')}</div>`).join('')}</div>
      <div class="section card row"><div class="grow"><p class="mute" style="font-size:13px">Punctele tale</p><span style="font:800 34px var(--display)">${me}</span></div><span class="pill">${L.picks.length}/11 artiști</span></div>
      <div class="section card"><h3>Predicția serii</h3><p class="mute" style="font-size:13px;margin:4px 0 10px">Care headliner adună cel mai mare public? +15 puncte. Se decide la 02:00.</p>
        <div class="chips" style="flex-wrap:wrap">${ARTISTS.filter(a => a.tier === 'headliner').map(a => `<button class="chip" data-pred="${a.id}" aria-pressed="${L.predictions.biggest === a.id}">${a.name}</button>`).join('')}</div></div>
      ${net.ok ? '<div class="section"><h3>Clasament live</h3><div data-lb></div></div>' : ''}
      <div class="section"${net.ok ? ' hidden' : ''}><h3 style="margin-bottom:8px">Clasament</h3><div class="card list">${board.map(([n, p], i) => `<div><span style="width:22px;font:800 15px var(--display)">${i + 1}</span><span class="grow" style="${n === 'Tu' ? 'color:#fff;font-weight:800' : ''}">${n}</span><b style="font-family:var(--display)">${p}</b>${i < 3 ? `<span class="pill" style="margin-left:8px">${['2 abonamente 2028', 'Meet & greet', 'Pachet merch'][i]}</span>` : ''}</div>`).join('')}</div></div>
      <div class="section"><h3 style="margin-bottom:6px">Alege artiști</h3><div>${ARTISTS.map(a => { const on = L.picks.includes(a.id); return `<button class="pick" data-pick="${a.id}" aria-pressed="${on}"><span class="avatar">${portrait(a)}</span><span class="grow"><b>${a.name}</b><br><span class="mute" style="font-size:12px">${stageById[a.stage].name} · ${a.genre} · ${a.tier}</span></span>${on ? `<span class="chip" data-cap="${a.id}" aria-pressed="${L.captain === a.id}" style="height:28px">Căpitan</span>` : ''}<span class="tick">${on ? icon('check', 14) : ''}</span></button>`; }).join('')}</div></div>`;
    $$('[data-pick]', body).forEach(b => b.onclick = e => {
      if (e.target.closest('[data-cap]')) { L.captain = e.target.closest('[data-cap]').dataset.cap; save(); haptic(10); draw(); return; }
      const id = b.dataset.pick, i = L.picks.indexOf(id);
      if (i >= 0) { L.picks.splice(i, 1); if (L.captain === id) L.captain = null; }
      else if (L.picks.length >= 11) { toast('Echipa e completă', 'Scoate un artist ca să alegi altul.'); return; }
      else L.picks.push(id);
      if (!L.captain && L.picks.length) L.captain = L.picks[0];
      save(); haptic(8); draw();
    });
    $$('[data-pred]', body).forEach(b => b.onclick = () => { L.predictions.biggest = b.dataset.pred; save(); haptic(10); draw(); toast('Predicție salvată', 'Afli rezultatul la 02:00.'); });
    $$('[data-slot]', body).forEach(b => b.onclick = () => body.querySelector('.pick')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    const lbHost = $('[data-lb]', body);
    if (lbHost) { N.postScores({ league: me }); setTimeout(() => liveBoard(lbHost, 'league', ['2 abonamente 2028', 'Meet & greet', 'Pachet merch']), 300); }
  };
  const body = openPage('Liga Line-up', '');
  draw();
}

// ============== QUIZ ==============
const QUIZ_LEN = 8, QUIZ_MS = 12000;
const COUNTRY = { RO: 'România', UK: 'Marea Britanie', SE: 'Suedia', US: 'SUA', FR: 'Franța', DE: 'Germania', NL: 'Olanda', IT: 'Italia', PL: 'Polonia', ES: 'Spania', BE: 'Belgia', HU: 'Ungaria', NG: 'Nigeria', PT: 'Portugalia', GR: 'Grecia', JP: 'Japonia' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const shuffle = arr => { const a = [...arr]; for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
// întrebare cu răspunsul corect + 3 greșite, în ordine aleatoare
const mcq = (q, right, wrong) => { const a = shuffle([right, ...shuffle([...new Set(wrong)].filter(w => w !== right)).slice(0, 3)]); return { q, a, c: a.indexOf(right) }; };
// toate întrebările posibile: cele scrise de mână + cele generate din line-up
function quizPool() {
  const genres = [...new Set(ARTISTS.map(a => a.genre))], countries = [...new Set(ARTISTS.map(a => COUNTRY[a.origin] || a.origin))];
  const out = [...QUIZ];
  for (const a of ARTISTS) {
    out.push(mcq(`Pe ce scenă cântă ${a.name}?`, stageById[a.stage].name, STAGES.map(s => s.name)));
    out.push(mcq(`Ce gen cântă ${a.name}?`, cap(a.genre), genres.map(cap)));
    out.push(mcq(`De unde e ${a.name}?`, COUNTRY[a.origin] || a.origin, countries));
  }
  for (const s of STAGES) {
    const here = ARTISTS.filter(a => a.stage === s.id), away = ARTISTS.filter(a => a.stage !== s.id);
    const head = here.find(a => a.tier === 'headliner');
    if (head) out.push(mcq(`Care artist e headliner pe ${s.name}?`, head.name, ARTISTS.filter(a => !(a.stage === s.id && a.tier === 'headliner')).map(a => a.name)));
    const odd = away[Math.floor(Math.random() * away.length)];
    if (here.length >= 3) out.push(mcq(`Cine NU cântă pe ${s.name}?`, odd.name, here.map(a => a.name)));
  }
  const seen = new Set();
  return out.filter(x => !seen.has(x.q) && seen.add(x.q));
}
let quizRecent = new Set(); // întrebările din runda trecută, ca runda nouă să fie alt set
function quizRound() {
  const pool = shuffle(quizPool());
  const fresh = pool.filter(x => !quizRecent.has(x.q));
  const qs = [...fresh, ...pool.filter(x => quizRecent.has(x.q))].slice(0, QUIZ_LEN);
  quizRecent = new Set(qs.map(x => x.q));
  return qs;
}
// Quiz cu miză: intri din ecranul de start, toate răspunsurile corecte = merch, o greșeală = mai încerci peste 4 ore
const QUIZ_LOCK_MS = 4 * 3600_000;
const MERCH = [
  { id: 'tee', name: 'Tricou VYRA 2027', sub: 'negru, print lime' },
  { id: 'bandana', name: 'Bandană VYRA', sub: 'pentru praf și soare' },
  { id: 'bottle', name: 'Sticlă reutilizabilă', sub: 'o umpli gratis la punctele de apă' },
  { id: 'tote', name: 'Tote bag VYRA', sub: 'cu logo-urile scenelor' },
  { id: 'cap', name: 'Șapcă VYRA', sub: 'mărime universală' },
];
const quizState = () => { const q = state.quiz; q.prizes ||= []; return q; };
const todayKey = () => new Date().toISOString().slice(0, 10);
const hm = ms => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };
const clockAt = t => new Date(t).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
function prizeCard(p, fresh = false) {
  const it = MERCH.find(m => m.id === p.item) || MERCH[0];
  return `<div class="qz-prize ${fresh ? 'enter-pop' : ''}">${qrSvg(p.code, 108, '#0b0612', '#fff')}
    <div class="grow"><small>${p.claimed ? 'Ridicat' : 'Voucher merch'}</small><b>${it.name}</b><span>${it.sub}</span><code>${p.code}</code></div></div>`;
}
function quiz(ctx) {
  const body = openPage('Quiz despre artiști', '', { onClose: () => { cancelAnimationFrame(raf); clearTimeout(wait); clearInterval(tickLock); } });
  let i = 0, score = 0, raf = 0, wait = 0, qs = [], tickLock = 0;
  const merchPoi = POIS.find(p => p.type === 'merch');
  const goMerch = () => { closePage(); ctx?.goMap?.({ routeTo: [merchPoi.x, merchPoi.y], color: '#FF6482', dest: { name: merchPoi.name, sub: 'ridică merch-ul', poiId: merchPoi.id } }); };
  const intro = () => {
    clearInterval(tickLock);
    const q = quizState(); const left = (q.lockUntil || 0) - Date.now();
    const today = q.prizes.find(p => p.day === todayKey());
    body.innerHTML = `<div class="qz-hero enter-pop">
        <div class="qz-badge">${icon('gift', 30)}</div>
        <h2>Răspunde corect la toate ${QUIZ_LEN} întrebările și câștigi merch</h2>
        <ul class="qz-rules">
          <li>${icon('clock', 16)}<span>${QUIZ_MS / 1000} secunde pentru fiecare întrebare</span></li>
          <li>${icon('x', 16)}<span>O greșeală oprește jocul: mai încerci peste 4 ore</span></li>
          <li>${icon('merch', 16)}<span>Premiul îl ridici de la ${merchPoi.name}, cu voucherul din aplicație</span></li>
        </ul>
        ${left > 0 ? `<div class="qz-lock" data-qz-lock>${icon('lock', 18)}<span>Poți juca din nou la <b>${clockAt(q.lockUntil)}</b>, peste <b data-qz-left>${hm(left)}</b></span></div>
          ${state.demoMode ? '<button class="btn ghost block" data-qz-reset>Deblochează acum</button>' : ''}`
        : `<button class="btn block" data-qz-go>${icon('play', 18)}Intră în joc</button>`}
        ${today ? '<p class="mute" style="margin-top:10px;font-size:13px">Ai câștigat deja merch azi. Poți juca pentru puncte în clasament.</p>' : ''}
      </div>
      ${q.prizes.length ? `<div class="section"><h3>Premiile tale</h3>${q.prizes.map(p => prizeCard(p)).join('')}<button class="btn ghost block" style="margin-top:10px" data-qz-merch>${icon('route', 18)}Du-mă la ${merchPoi.name}</button></div>` : ''}
      <p class="mute section" style="font-size:13px">Cel mai bun scor: ${q.best}</p>
      ${net.ok ? '<div class="section"><h3>Clasament quiz</h3><div data-lb></div></div>' : ''}`;
    if (net.ok) liveBoard($('[data-lb]', body), 'quiz');
    $('[data-qz-go]', body)?.addEventListener('click', () => { haptic(12); start(); });
    $('[data-qz-merch]', body)?.addEventListener('click', goMerch);
    $('[data-qz-reset]', body)?.addEventListener('click', () => { q.lockUntil = 0; save(); intro(); });
    if (left > 0) tickLock = setInterval(() => {
      if (!body.isConnected) { clearInterval(tickLock); return; }
      const l = (q.lockUntil || 0) - Date.now(); if (l <= 0) { intro(); return; }
      const el = $('[data-qz-left]', body); if (el) el.textContent = hm(l);
    }, 30000);
  };
  const start = () => {
    cancelAnimationFrame(raf); clearTimeout(wait);
    if ((quizState().lockUntil || 0) > Date.now()) { intro(); return; }
    qs = quizRound(); i = 0; score = 0; next();
  };
  const end = (won, timedOut) => {
    cancelAnimationFrame(raf); clearTimeout(wait);
    const q = quizState(); q.best = Math.max(q.best, score);
    let prize = null;
    if (won && !q.prizes.some(p => p.day === todayKey())) {
      const it = MERCH[Math.floor(Math.random() * MERCH.length)];
      prize = { item: it.id, code: 'VY-Q' + Math.random().toString(36).slice(2, 7).toUpperCase(), day: todayKey(), at: Date.now() };
      q.prizes.unshift(prize);
    }
    if (!won) q.lockUntil = Date.now() + QUIZ_LOCK_MS;
    save();
    body.innerHTML = won ? `<div class="card enter-pop qz-end win">
        <div class="qz-badge">${icon('gift', 30)}</div>
        <h2>${prize ? 'Ai câștigat merch!' : 'Toate corecte!'}</h2>
        <p class="mute">${QUIZ_LEN}/${QUIZ_LEN} răspunsuri corecte · ${score} puncte</p>
        ${prize ? `${prizeCard(prize, true)}<p style="margin:12px 0 0">Arată codul QR la <b>${merchPoi.name}</b> și primești premiul. Voucherul rămâne salvat în quiz.</p>
          <button class="btn block" style="margin-top:14px" data-qz-merch>${icon('route', 18)}Du-mă la ${merchPoi.name}</button>`
        : '<p style="margin-top:10px">Premiul de azi l-ai luat deja. Scorul intră în clasament.</p>'}
        <button class="btn ghost block" style="margin-top:10px" data-qz-back>${icon('chev', 18, 'style="transform:scaleX(-1)"')}Înapoi la jocuri</button></div>`
      : `<div class="card enter-pop qz-end lose">
        <span class="pill" style="color:var(--danger);border-color:var(--danger)">${timedOut ? 'Timpul a expirat' : 'Răspuns greșit'}</span>
        <h2 style="margin-top:12px">Mai încerci peste 4 ore</h2>
        <p class="mute">Ai răspuns corect la ${i} din ${qs.length} · ${score} puncte</p>
        <div class="qz-lock">${icon('clock', 18)}<span>Quiz-ul se redeschide la <b>${clockAt(q.lockUntil)}</b>. Între timp, prinde câteva seturi: multe întrebări sunt despre artiști.</span></div>
        <button class="btn block" style="margin-top:14px" data-qz-back>${icon('chev', 18, 'style="transform:scaleX(-1)"')}Înapoi la jocuri</button></div>`;
    if (net.ok && net.user) N.api('/api/scores', { method: 'POST', body: { quiz: score } }).catch(() => { });
    $('[data-qz-merch]', body)?.addEventListener('click', goMerch);
    // înapoi la ecranul Jocuri (tab-ul Joacă)
    $('[data-qz-back]', body).onclick = () => { haptic(8); closePage(); ctx?.goPlay?.(); };
    if (prize) haptic([20, 40, 20, 40, 60]);
  };
  const next = () => {
    cancelAnimationFrame(raf);
    if (i >= qs.length) { end(true, false); return; }
    const q = qs[i]; const t0 = performance.now(); const T = QUIZ_MS;
    body.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><span class="pill">Întrebarea ${i + 1}/${qs.length}</span><b style="font-family:var(--display)">${score} p</b></div>
      <div class="timer"><i></i></div><h2 class="enter-pop" style="margin:22px 0 8px;font-size:24px">${esc(q.q)}</h2>
      ${q.a.map((a, k) => `<button class="opt" data-k="${k}">${esc(a)}</button>`).join('')}
      <p class="mute" data-timeout hidden style="margin-top:14px;text-align:center">Timpul a expirat. Răspunsul corect e marcat cu verde.</p>`;
    const bar = $('.timer i', body);
    const loop = () => { const k = 1 - (performance.now() - t0) / T; bar.style.transform = `scaleX(${Math.max(0, k)})`; if (k <= 0) { answer(-1); return; } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const answer = k => {
      cancelAnimationFrame(raf);
      const left = Math.max(0, T - (performance.now() - t0));
      $$('.opt', body).forEach(o => { o.disabled = true; if (+o.dataset.k === q.c) o.classList.add('right'); else if (+o.dataset.k === k) o.classList.add('wrong'); });
      if (k === q.c) { score += 60 + Math.round(left / T * 40); haptic(15); i++; wait = setTimeout(next, 900); return; }
      // greșit sau timp expirat: arătăm răspunsul corect, apoi jocul se oprește
      if (k === -1) $('[data-timeout]', body).hidden = false;
      haptic([20, 30, 20]);
      wait = setTimeout(() => end(false, k === -1), 1600);
    };
    $$('.opt', body).forEach(o => o.onclick = () => answer(+o.dataset.k));
  };
  intro();
}

// ============== FIT CHECK ==============
// 3 categorii: SOLO (1 persoană), DUO (2), GRUP (3+). Poza se face doar cu camera din aplicație,
// iar GPS-ul din momentul pozei trebuie să fie în perimetrul festivalului ca să fie eligibilă.
// Nu e nevoie de grup în Social: la primul like sau la prima postare îți alegi doar un nume.
const FIT_CATS = [
  { id: 'solo', label: 'SOLO', sub: '1 persoană', n: 1 },
  { id: 'duo', label: 'DUO', sub: '2 persoane', n: 2 },
  { id: 'grup', label: 'GRUP', sub: '3+ persoane', n: 4 },
];
function fitArt(f) {
  const n = { solo: 1, duo: 2, grup: 3 }[f.category] || 1;
  const fig = (x, k) => `<g transform="translate(${x} ${k ? 14 : 0}) scale(${k ? .82 : 1})" transform-origin="80 205"><circle cx="80" cy="46" r="20" fill="#0b0820" opacity=".85"/><path d="M48 205l6-90c2-24 14-38 26-38s24 14 26 38l6 90z" fill="#0b0820" opacity=".85"/><path d="M54 110h52l-4 30H58z" fill="hsl(${f.hue + 180 + k * 40} 90% 70%)" opacity=".8"/><rect x="66" y="42" width="28" height="7" rx="3" fill="hsl(${f.hue + 120} 100% 70%)"/></g>`;
  const xs = n === 1 ? [0] : n === 2 ? [-30, 30] : [-48, 48, 0];
  return `<svg viewBox="0 0 160 205" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="fa${f.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${f.hue} 80% 55%)"/><stop offset="1" stop-color="hsl(${f.hue + 50} 70% 18%)"/></linearGradient></defs>
  <rect width="160" height="205" fill="url(#fa${f.id})"/>${xs.map((x, k) => fig(x, n === 3 && k < 2 ? 1 : 0)).join('')}</svg>`;
}
function loadMyFits() { try { return JSON.parse(localStorage.getItem('festos.fits') || '[]'); } catch { return []; } }
const metersBetween = (a, b, c, d) => { const R = 6371000, k = Math.PI / 180; return Math.hypot((d - b) * k * Math.cos((a + c) / 2 * k), (c - a) * k) * R; };
// o singură citire GPS, precisă, pentru momentul pozei
function fixNow() {
  return new Promise((res, rej) => {
    if (!('geolocation' in navigator)) { rej(new Error('Telefonul nu oferă localizare.')); return; }
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      e => rej(new Error(e.code === 1 ? 'Permite accesul la locație: așa confirmăm că poza e făcută în festival.' : 'Nu am putut afla locația. Încearcă din nou în aer liber.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}
let fitCat = null; // categoria aleasă (rămâne cât e aplicația deschisă)
let fitGender = 'boys', fitSort = 'top'; // SOLO = Fit of the Day: Băieți / Fete, Top azi / Cele mai noi
// din Acasă (card sau story): Fit Check direct la SOLO, ca să-ți înscrii fit-ul de azi
export function openFitDay(ctx, gender) { fitCat = 'solo'; if (gender) fitGender = gender; fitCheck(ctx); }
// linkul de vot /f/<id>: deschide Fit Check direct la fit-ul primit (și peste ecranul de login, dacă nu ai cont)
export async function openFit(fid, ctx) {
  let focus;
  try { focus = await N.fit(fid); } catch (e) { toast('Fit-ul nu se poate deschide', e.message); return; }
  fitCat = focus.fit.category;
  const over = !!document.querySelector('.hub.open, body.in-hub');
  if (over) document.body.classList.add('fit-over');
  fitCheck(ctx, focus, () => document.body.classList.remove('fit-over'));
}
const catLabel = id => FIT_CATS.find(c => c.id === id)?.label || 'SOLO';
function fitCheck(ctx, focus = null, onClose = null) {
  const body = openPage('Fit Check', '', { onClose });
  body.classList.add('fit-page');
  let remote = null, counts = null, rules = null; // fit-urile reale de pe server
  let shown = [], viewer = null; // fit-urile din grilă, în ordinea clasamentului, și ecranul de zoom deschis
  let fd = null, W = F.cached(); // runda Fit of the Day (de pe server) și câștigătorii anunțați
  const live = () => net.ok;
  const loadDay = async () => {
    if (live()) { try { fd = await N.fotdList(fitGender, fitSort); } catch (e) { toast('Fit of the Day nu s-a încărcat', e.message); } }
    else fd = null;
    draw();
  };
  const loadWinners = async force => { W = await F.winners(force).catch(() => W); draw(); };
  const load = async () => {
    loadDay();
    if (!live()) return;
    try { const r = await N.fits(); remote = r.fits; counts = r.counts; draw(); } catch (e) { toast('Fit-urile live nu s-au încărcat', e.message); }
  };
  const off0 = onFits(() => load());
  const offD = on('fotd', () => { W = F.cached(); loadDay(); });
  const off = () => { off0(); offD(); };
  loadWinners();
  // ceasul rundei: se actualizează în fiecare secundă; la 04:00 pornește singură runda nouă
  const tick = setInterval(() => {
    if (!body.isConnected) { clearInterval(tick); return; }
    const el = $('[data-left]', body), day = fd?.day || F.localDay(); if (!el) return;
    const left = day.endsAt - Date.now(); el.textContent = F.fmtLeft(left);
    if (left <= 0 && !tick.rolling) { tick.rolling = true; setTimeout(async () => { await loadWinners(true); await loadDay(); tick.rolling = false; }, 2500); }
  }, 1000);
  // fără cont nu primim evenimentele live, așa că reîmprospătăm din când în când
  const poll = setInterval(() => { if (!body.isConnected) { clearInterval(poll); off(); return; } if (live() && !net.user) load(); }, 20000);
  if (live()) N.fitRules().then(r => { rules = r; }).catch(() => { });
  const geofence = () => (live() ? rules?.geofence : FESTIVAL.geo) ?? null;

  const liked = f => (f.remote ? f.voted : !!state.fitVotes[f.id]);
  const vote = async (id, isRemote) => {
    haptic(12);
    if (!isRemote) { state.fitVotes[id] = !state.fitVotes[id]; save(); draw(); return; }
    const fe = fd?.fits?.find(x => x.id === id) || (focus?.fit.id === id && focus.fit.gender ? focus.fit : null);
    if (fe) { // Fit of the Day: like-ul e validat pe server (unul de persoană, toggle)
      const go = async () => { const r = await N.fotdLike(id); Object.assign(fe, { votes: r.votes, likedByMe: r.likedByMe }); draw(); };
      if (net.user) { try { await go(); } catch (e) { toast('Like-ul nu a mers', e.message); } } else ctx.askName(go);
      return;
    }
    const go = async () => { const r = await N.voteFit(id); const f = remote?.find(x => x.id === id); if (f) Object.assign(f, r); if (focus?.fit.id === id) Object.assign(focus.fit, r); draw(); };
    if (net.user) { try { await go(); } catch (e) { toast('Like-ul nu a mers', e.message); } } else ctx.askName(go);
  };

  const draw = () => {
    if (!body.isConnected) { off(); clearInterval(poll); return; }
    const mine = live() ? [] : loadMyFits().map(m => ({ ...m, category: m.category || 'solo' }));
    const liveFits = (remote || []).map(f => ({ ...f, img: N.media(f.img), remote: true }));
    const demo = [...FITS.map(f => ({ ...f, votes: f.votes + (state.fitVotes[f.id] ? 1 : 0) })), ...mine.map(m => ({ ...m, votes: m.votes + (state.fitVotes[m.id] ? 1 : 0), mine: true }))];
    // SOLO = Fit of the Day: runda zilei, pe Băieți / Fete
    const day = fd?.day || F.localDay();
    const solo = fitCat === 'solo';
    const dayMine = live() ? [] : F.myLocal().filter(m => m.day === day.key).map(m => ({ ...m, mine: true, category: 'solo', votes: (m.votes || 0) + (state.fitVotes[m.id] ? 1 : 0) }));
    // cu server, fit-urile demo vin de acolo (concurează cu cele reale); fără server, sunt generate local
    const localDemo = g => (fd ? [] : F.demoEntries(day, g));
    const dayCount = g => (fd?.counts?.[g] || 0) + dayMine.filter(m => m.gender === g).length + localDemo(g).length;
    const hasEntry = !!fd?.mine || dayMine.length > 0;
    const soloList = () => {
      const list = [...(fd?.fits || []).map(f => ({ ...f, img: N.media(f.img), remote: true, voted: f.likedByMe })), ...dayMine.filter(m => m.gender === fitGender), ...localDemo(fitGender)];
      const top = [...list].sort((a, b) => b.votes - a.votes || a.at - b.at); top.forEach((f, i) => { f.rank = i + 1; });
      return fitSort === 'new' ? [...list].sort((a, b) => b.at - a.at) : top;
    };
    const count = c => c === 'solo' ? dayCount('boys') + dayCount('girls') : (counts?.[c] || 0) + demo.filter(f => f.category === c).length;
    const inCat = list => list.filter(f => f.category === fitCat).sort((a, b) => b.votes - a.votes);
    const all = solo ? soloList() : fitCat ? [...inCat(liveFits), ...inCat(demo)] : []; // fit-urile reale primele
    const cat = FIT_CATS.find(c => c.id === fitCat);
    shown = all;
    const ff = focus && (remote?.find(x => x.id === focus.fit.id) || focus.fit);
    const focusHtml = ff ? `<div class="fit-focus enter-pop">
        <div class="ff-img"><img src="${N.media(ff.img)}" alt="Fit ${esc(ff.user)}"><span class="ff-tag">Fit Check · ${catLabel(ff.category)}</span></div>
        <div class="ff-row"><div class="grow"><b>${ff.handle ? '@' + esc(ff.handle) : esc(ff.user)}${ff.mine ? ' (tu)' : ''}</b><small>${focus.rank ? `Locul ${focus.rank} din ${focus.of} în ${catLabel(ff.category)}` : ''}</small></div>
        ${ff.mine ? `<button class="btn ghost" data-share="${ff.id}">${icon('send', 17)}Distribuie</button>` : `<button class="btn ff-vote" data-vote="${ff.id}" data-remote aria-pressed="${!!ff.voted}">${icon('heart', 18, ff.voted ? 'fill="currentColor"' : '')}${ff.voted ? 'Ai votat' : 'Votează'} · ${ff.votes}</button>`}</div>
      </div>` : '';
    const ava = f => { const a = f.author; return a?.photo ? `<img class="ava xs" src="${esc(N.media(a.photo))}" alt="">` : `<span class="ava xs" style="background:${esc(a?.color || `hsl(${[...String(f.user)].reduce((h, c) => h + c.charCodeAt(0), 0) * 37 % 360} 55% 62%)`)}">${esc(String(a?.name || f.user).replace(/^@/, '')[0]?.toUpperCase() || '?')}</span>`; };
    const soloCard = (f, i) => `<div class="fit fotd-card enter-pop" data-fit="${esc(f.id)}" style="animation-delay:${Math.min(i, 8) * 40}ms">${f.img ? `<img src="${esc(f.img)}" alt="Fit ${esc(f.handle || f.user)}" loading="lazy" decoding="async">` : fitArt(f)}
        ${f.rank <= 3 ? `<span class="rank r${f.rank}">#${f.rank}</span>` : ''}
        <button class="fit-more" data-more="${esc(f.id)}" aria-label="Mai multe">${icon('more', 18)}</button>
        <div class="meta"><span class="who-row">${ava(f)}<span class="who">@${esc(f.handle || f.user)}${f.mine ? ' (tu)' : ''}</span></span>${f.mine ? `<span class="vote" aria-disabled="true">${icon('heart', 15)}${f.votes}</span>` : `<button class="vote" data-vote="${esc(f.id)}" ${f.remote ? 'data-remote' : ''} aria-pressed="${liked(f)}" aria-label="${liked(f) ? 'Retrage like-ul' : 'Dă like'}">${icon('heart', 15, liked(f) ? 'fill="currentColor"' : '')}${f.votes}</button>`}</div></div>`;
    const soloHtml = () => `<div class="section enter-pop fotd-zone">
        <div class="fotd-bar"><div class="seg" role="tablist" aria-label="Categoria">${F.GENDERS.map(g => `<button role="tab" data-g="${g.id}" aria-pressed="${fitGender === g.id}">${g.label} <small>${dayCount(g.id)}</small></button>`).join('')}</div>
          <div class="seg sm" aria-label="Ordine">${[['top', 'Top azi'], ['new', 'Cele mai noi']].map(([k, l]) => `<button data-sort="${k}" aria-pressed="${fitSort === k}">${l}</button>`).join('')}</div></div>
        <p class="fotd-clock"><span class="live-dot"></span>Ziua ${day.n} · Votarea se încheie în <b data-left>${F.fmtLeft(day.endsAt - Date.now())}</b></p>
        <div class="fit-rule">${icon('crown', 18)}<p><b>Fit of the Day.</b> O înscriere pe zi, la Băieți sau Fete. Cele mai multe like-uri la 04:00 câștigă și apar o zi întreagă în aplicație. Poza e din festival: cu camera sau din galerie (ultimele 24 de ore), cu locația în perimetru când postezi.</p></div>
        <div class="fit-actions"><button class="btn" data-shoot>${icon('camera', 18)}${hasEntry ? 'Înlocuiește fit-ul de azi' : `Fă poza · ${F.gLabel(fitGender)}`}</button><button class="btn ghost" data-shoot-gal>${icon('image', 18)}Din galerie</button></div>
        ${hasEntry ? '<p class="mute fotd-note">Ai deja un fit în runda de azi. O poză nouă îl înlocuiește, iar like-urile pornesc de la 0.</p>' : ''}
        <div class="fits">${all.map(soloCard).join('') || '<p class="mute">Încă nu e niciun fit aici. Fii primul.</p>'}</div>
      </div>`;
    body.innerHTML = `${focusHtml}${F.heroHtml(W?.current)}<p class="mute">Alege categoria, postează-ți ținuta și dă like celor care îți plac. SOLO e Fit of the Day: în fiecare zi câștigă cel mai tare fit la Băieți și la Fete. La DUO și GRUP, Top 3 câștigă premii.</p>
      <div class="fit-cats section">${FIT_CATS.map(c => `<button class="fit-cat ${fitCat && fitCat !== c.id ? 'dim' : ''}" data-cat="${c.id}" aria-pressed="${fitCat === c.id}">
        ${categoryArt(c.id)}<span class="fc-txt"><b>${c.label}</b><small>${c.sub}</small><em>${count(c.id)} fit-uri</em></span></button>`).join('')}</div>
      ${solo ? soloHtml() : cat ? `<div class="section enter-pop">
        <div class="fit-rule">${icon('pin', 18)}<p><b>Doar poze din festival.</b> Fă poza cu camera din aplicație sau alege una din galerie. Când postezi, locația GPS trebuie să fie în interiorul festivalului. Pozele din galerie trebuie să fie din ultimele 24 de ore și, dacă au locație salvată, făcute în festival.</p></div>
        <div class="fit-actions"><button class="btn" data-shoot>${icon('camera', 18)}Fă poza · ${cat.label}</button><button class="btn ghost" data-shoot-gal>${icon('image', 18)}Din galerie</button></div>
        ${live() ? `<p class="mute" style="font-size:12px;margin-bottom:10px"><span class="live-dot"></span>Live · ${inCat(liveFits).length} ${inCat(liveFits).length === 1 ? 'fit postat' : 'fit-uri postate'} în ${cat.label}, plus exemple demo</p>` : ''}
        <div class="fits">${all.map((f, i) => `<div class="fit enter-pop" data-fit="${esc(f.id)}" style="animation-delay:${i * 40}ms">${f.img ? `<img src="${f.img}" alt="Fit ${esc(f.user)}" loading="lazy" decoding="async">` : fitArt(f)}${i < 3 ? `<span class="rank">${i + 1}</span>` : ''}
          <div class="meta"><span>@${esc(f.user)}${f.mine ? ' (tu)' : ''}</span>${f.remote && f.mine ? `<span class="vote" aria-disabled="true">${icon('heart', 15)}${f.votes}</span>` : `<button class="vote" data-vote="${f.id}" ${f.remote ? 'data-remote' : ''} aria-pressed="${liked(f)}" aria-label="${liked(f) ? 'Retrage like-ul' : 'Dă like'}">${icon('heart', 15, liked(f) ? 'fill="currentColor"' : '')}${f.votes}</button>`}</div>${f.remote && f.mine ? `<button class="del" data-del="${f.id}">Șterge</button><button class="del share" data-share="${f.id}" aria-label="Distribuie">${icon('send', 13)}</button>` : ''}</div>`).join('') || '<p class="mute">Încă nu e niciun fit aici. Fii primul.</p>'}</div>
      </div>` : '<p class="note section">Alege o categorie ca să vezi clasamentul și să-ți postezi fit-ul.</p>'}
      ${F.archiveHtml(W)}
      <p class="note section">Moderare: pozele trec printr-un filtru automat și pot fi raportate. Le ștergi oricând; după festival dispar.</p>`;
    $$('[data-fit]', body).forEach(el => el.onclick = e => { if (!e.target.closest('button')) openViewer(el.dataset.fit, el); });
    viewer?.refresh();
    $$('[data-cat]', body).forEach(b => b.onclick = () => { fitCat = fitCat === b.dataset.cat ? null : b.dataset.cat; haptic(8); draw(); });
    if (W?.current) F.bindHero(body, W.current);
    F.bindArchive(body, W);
    $$('[data-g]', body).forEach(b => b.onclick = () => { if (fitGender === b.dataset.g) return; fitGender = b.dataset.g; haptic(8); loadDay(); draw(); });
    $$('[data-sort]', body).forEach(b => b.onclick = () => { if (fitSort === b.dataset.sort) return; fitSort = b.dataset.sort; haptic(8); loadDay(); draw(); });
    $$('[data-more]', body).forEach(b => b.onclick = e => { e.stopPropagation(); moreMenu(all.find(f => f.id === b.dataset.more)); });
    $$('[data-vote]', body).forEach(b => b.onclick = () => vote(b.dataset.vote, b.hasAttribute('data-remote')));
    $$('[data-del]', body).forEach(b => b.onclick = async () => { if (!confirm('Ștergi fit-ul?')) return; try { await N.deleteFit(b.dataset.del); await load(); } catch (e) { toast('Nu a mers', e.message); } });
    $$('[data-share]', body).forEach(b => b.onclick = () => {
      const f = remote?.find(x => x.id === b.dataset.share) || (focus?.fit.id === b.dataset.share ? focus.fit : null); if (!f) return;
      shareFitSheet({ id: f.id, img: N.media(f.img), user: f.user, handle: f.handle || net.user?.handle, category: catLabel(f.category) });
    });
    const fo = solo ? { fotd: { gender: fitGender, hasEntry } } : {};
    const sh = $('[data-shoot]', body); if (sh) sh.onclick = () => fitCamera(fitCat, post, { geofence, ...fo });
    const sg = $('[data-shoot-gal]', body); if (sg) sg.onclick = () => fitCamera(fitCat, post, { geofence, gallery: true, ...fo });
  };

  // ··· pe un card: raportează poza (merge la moderare în /staff) sau, dacă e a ta, șterge-o
  const moreMenu = f => {
    if (!f) return;
    const sh = openSheet(`<div class="fit-menu"><p class="fr-h">@${esc(f.handle || f.user)}</p>
      ${f.mine ? `<button class="btn ghost block" data-m-del>${icon('trash', 17)}Șterge fit-ul</button>` : `<button class="btn ghost block" data-m-rep>${icon('shield', 17)}Raportează poza</button>`}
      <p class="note" style="margin-top:12px">Pozele raportate ajung la echipa de moderare. După 3 raportări, poza e ascunsă automat.</p></div>`);
    const rp = $('[data-m-rep]', sh); if (rp) rp.onclick = async () => {
      try { if (f.remote && !f.demo) await N.reportFit(f.id); closeSheet(); toast('Mulțumim', 'Poza a fost trimisă la moderare.'); } catch (e) { toast('Nu a mers', e.message); }
    };
    const dl = $('[data-m-del]', sh); if (dl) dl.onclick = async () => {
      try {
        if (f.remote) await N.deleteFit(f.id);
        else localStorage.setItem('festos.fits', JSON.stringify(loadMyFits().filter(m => m.id !== f.id)));
        closeSheet(); toast('Fit șters'); await loadDay();
      } catch (e) { toast('Nu a mers', e.message); }
    };
  };

  // zoom pe un fit: poza crește din card pe tot ecranul, dedesubt inima cu like-urile.
  // Swipe stânga/dreapta = fit-ul următor/anterior, swipe în jos sau tap pe fundal = închide, dublu-tap = like.
  const openViewer = (id, fromEl) => {
    viewer?.close(true);
    let curId = id, lastTap = 0, drag = null;
    const o = document.createElement('div'); o.className = 'fit-view';
    o.innerHTML = `<div class="fv-bg" data-close></div><button class="glass-btn fv-x" data-close aria-label="Închide">${icon('close', 20)}</button>
      <div class="fv-card"><div class="fv-frame"></div><div class="fv-meta"></div></div>`;
    document.body.appendChild(o);
    const card = $('.fv-card', o), frame = $('.fv-frame', o), meta = $('.fv-meta', o);
    const idx = () => shown.findIndex(f => f.id === curId);
    const canVote = f => !f.mine;
    const paintMeta = () => {
      const i = idx(), f = shown[i]; if (!f) return;
      const on = liked(f);
      meta.innerHTML = `<div class="grow"><b>@${esc(f.user)}${f.mine ? ' (tu)' : ''}</b><small>${f.gender ? `Locul ${f.rank} · ${F.gLabel(f.gender)} · Ziua ${(fd?.day || F.localDay()).n}` : `Locul ${i + 1} din ${shown.length} · ${catLabel(f.category)}`}${f.gallery ? ' · din galerie' : ''}</small></div>
        <button class="fv-like" ${canVote(f) ? '' : 'disabled'} aria-pressed="${on}" aria-label="${on ? 'Retrage like-ul' : 'Dă like'}">${icon('heart', 24, on ? 'fill="currentColor"' : '')}<span>${f.votes}</span></button>`;
      $('.fv-like', meta).onclick = () => { if (canVote(f)) vote(f.id, !!f.remote); };
    };
    const paint = dir => {
      const i = idx(), f = shown[i]; if (!f) return;
      frame.className = 'fv-frame' + (dir ? ` in-${dir}` : '');
      frame.innerHTML = `${f.img ? `<img src="${f.img}" alt="Fit ${esc(f.user)}" draggable="false">` : fitArt(f)}${(f.rank || i + 1) <= 3 ? `<span class="rank r${f.rank || i + 1}">${f.gender ? '#' : ''}${f.rank || i + 1}</span>` : ''}<span class="fv-pop">${icon('heart', 92, 'fill="currentColor"')}</span>`;
      paintMeta();
    };
    const step = d => {
      const n = shown[idx() + d];
      if (!n) { card.animate([{ transform: `translateX(${-d * 14}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); return; }
      curId = n.id; haptic(6); paint(d > 0 ? 'r' : 'l');
    };
    const like2 = () => {
      const f = shown[idx()]; if (!f) return;
      const pop = $('.fv-pop', frame); pop.classList.remove('go'); void pop.offsetWidth; pop.classList.add('go');
      if (canVote(f) && !liked(f)) vote(f.id, !!f.remote); else haptic(10);
    };
    // FLIP: pornim din dreptunghiul cardului din grilă
    const flipFrom = el => {
      if (!el?.isConnected) return null;
      const a = el.getBoundingClientRect(), b = frame.getBoundingClientRect();
      return `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`;
    };
    const onKey = e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); };
    const close = (now = false) => {
      if (!o.isConnected) return;
      document.removeEventListener('keydown', onKey); viewer = null;
      if (now) { o.remove(); return; }
      const t = flipFrom(body.querySelector(`[data-fit="${CSS.escape(curId)}"]`));
      card.style.transition = 'transform .3s ease'; card.style.transform = '';
      o.classList.remove('open'); o.classList.add('closing');
      if (t) frame.style.transform = t; else frame.style.opacity = '0';
      setTimeout(() => o.remove(), 380);
    };
    o.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);

    frame.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY }; frame.setPointerCapture(e.pointerId); card.style.transition = 'none'; };
    frame.onpointermove = e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (dy > 0 && dy > Math.abs(dx)) { card.style.transform = `translateY(${dy}px) scale(${1 - Math.min(dy, 400) / 1600})`; o.style.setProperty('--fv-a', String(1 - Math.min(dy, 320) / 420)); }
      else card.style.transform = `translateX(${dx * .55}px)`;
    };
    const end = e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = null;
      card.style.transition = ''; o.style.removeProperty('--fv-a');
      if (e.type === 'pointerup' && dy > 110 && dy > Math.abs(dx)) { close(); return; }
      card.style.transform = '';
      if (e.type !== 'pointerup') return;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { step(dx < 0 ? 1 : -1); return; }
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) { const t = Date.now(); if (t - lastTap < 320) { lastTap = 0; like2(); } else lastTap = t; }
    };
    frame.onpointerup = end; frame.onpointercancel = end;

    paint();
    const t = flipFrom(fromEl);
    if (t) { frame.style.transition = 'none'; frame.style.transform = t; void frame.offsetWidth; frame.style.transition = ''; }
    requestAnimationFrame(() => { o.classList.add('open'); frame.style.transform = ''; });
    haptic(8);
    viewer = { close, refresh: () => { if (!body.isConnected || idx() < 0) close(true); else paintMeta(); } };
  };

  // după poză: verificăm perimetrul și publicăm (pe server sau, fără server, doar pe telefon)
  const post = async shot => {
    if (shot.gender) return postDay(shot);
    const g = geofence();
    if (g && metersBetween(shot.lat, shot.lon, g.lat, g.lon) > g.r + Math.min(shot.accuracy, 50)) throw new Error('Poza nu e făcută în interiorul festivalului, așa că nu e eligibilă.');
    if (live()) {
      const r = await new Promise((res, rej) => {
        const send = async () => { try { res(await N.postFit(shot)); } catch (e) { rej(e); } };
        net.user ? send() : ctx.askName(send);
      });
      await load();
      // pop-up de share: story cu brandul festivalului sau link direct la vot
      setTimeout(() => shareFitSheet({ id: r.id, img: shot.image, user: net.user?.name || 'tu', handle: net.user?.handle || state.account?.handle, category: catLabel(shot.category), fresh: true }), 350);
      return;
    }
    const mine = loadMyFits(); mine.unshift({ id: 'me' + Date.now(), user: 'tu', votes: 0, img: shot.image, category: shot.category });
    localStorage.setItem('festos.fits', JSON.stringify(mine.slice(0, 6)));
    draw();
    setTimeout(() => shareFitSheet({ img: shot.image, user: state.account?.name || 'tu', handle: state.account?.handle, category: catLabel(shot.category), fresh: true }), 350);
  };
  // Fit of the Day: poza intră mereu în amintirile tale; în concurs, doar cu „Particip la Fit of the Day”
  const postDay = async shot => {
    const day = fd?.day || F.localDay();
    if (shot.enterContest) {
      const g = geofence();
      if (g && metersBetween(shot.lat, shot.lon, g.lat, g.lon) > g.r + Math.min(shot.accuracy, 50)) throw new Error('Poza nu e făcută în interiorul festivalului, așa că nu e eligibilă.');
    }
    if (shot.enterContest && live()) {
      const r = await new Promise((res, rej) => {
        const send = async () => { try { res(await N.fotdPost({ ...shot, category: shot.gender, enterContest: true })); } catch (e) { rej(e); } };
        net.user ? send() : ctx.askName(send);
      });
      toast(r.replaced ? 'Fit înlocuit' : 'Ești în Fit of the Day', `${F.gLabel(shot.gender)} · Ziua ${r.day}. ${r.replaced ? 'Like-urile pornesc de la 0.' : 'Spune-le prietenilor să-ți dea like.'}`);
    } else if (shot.enterContest) {
      const mine = loadMyFits().filter(m => !(m.fotd && m.day === day.key));
      mine.unshift({ id: 'me' + Date.now(), user: state.account?.handle || 'tu', votes: 0, img: shot.image, category: 'solo', gender: shot.gender, day: day.key, fotd: true, at: Date.now() });
      localStorage.setItem('festos.fits', JSON.stringify(mine.slice(0, 6)));
      toast('Ești în Fit of the Day', `${F.gLabel(shot.gender)} · Ziua ${day.n}`);
    }
    await saveMemory(shot.image);
    if (!shot.enterContest) { toast('Salvat în amintiri', 'Poza rămâne doar pe telefonul tău.'); return; }
    fitGender = shot.gender; fitSort = 'new'; await loadDay();
    setTimeout(() => shareFitSheet({ img: shot.image, user: net.user?.name || state.account?.name || 'tu', handle: net.user?.handle || state.account?.handle, category: `Fit of the Day · ${F.gLabel(shot.gender)}`, fresh: true }), 350);
  };
  draw(); load();
}
// copie mică în amintirile private (aceeași listă ca în Social → Amintiri și în after-movie)
async function saveMemory(dataUrl) {
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
    const c = document.createElement('canvas'); c.width = 360; c.height = 480; c.getContext('2d').drawImage(im, 0, 0, 360, 480);
    const list = JSON.parse(localStorage.getItem('festos.memories') || '[]');
    list.unshift({ img: c.toDataURL('image/jpeg', .7), at: Date.now(), fit: true });
    localStorage.setItem('festos.memories', JSON.stringify(list.slice(0, 24)));
  } catch { }
}

// camera din aplicație: vizor live, declanșator, apoi confirmare. Din galerie se poate alege o poză după acordul utilizatorului.
// GPS-ul pornește odată cu camera, ca locația să fie cea din momentul pozei.
async function fitCamera(category, onPost, opts = {}) {
  const cat = FIT_CATS.find(c => c.id === category);
  const o = document.createElement('div'); o.className = 'fitcam';
  o.innerHTML = `<div class="fc-frame"><video playsinline autoplay muted></video><img hidden alt=""></div><canvas hidden></canvas>
    <div class="fc-top"><button class="glass-btn" data-x aria-label="Închide">${icon('close', 20)}</button><span class="glass-pill">${cat.label} · ${cat.sub}</span><button class="glass-btn" data-flip aria-label="Schimbă camera">${icon('flip', 20)}</button></div>
    <p class="fc-gps" data-gps>${icon('pin', 14)}Caut locația…</p>
    <div class="fc-bottom"><button class="glass-btn fc-gal" data-gal aria-label="Alege din galerie">${icon('image', 22)}</button><button class="fc-shutter" data-snap aria-label="Fă poza"></button><input type="file" accept="image/*" hidden data-gal-in></div>
    <div class="fc-consent" data-consent hidden><div class="fcc-card" role="dialog" aria-modal="true" aria-labelledby="fcc-t">
      <span class="fcc-ic">${icon('image', 26)}</span><h3 id="fcc-t">Permiți accesul la galerie?</h3>
      <p>Alegi o poză din galerie pentru Fit Check. FestOS vede doar poza pe care o alegi. Ca să fie eligibilă, trebuie să fii în festival când o postezi, iar poza să fie din ultimele 24 de ore.</p>
      <button class="btn block" data-consent-yes>Permite</button><button class="btn ghost block" data-consent-no>Nu acum</button></div></div>
    ${opts.fotd ? `<div class="fc-fotd" data-fotd hidden>
      <div class="seg" role="radiogroup" aria-label="Categoria">${F.GENDERS.map(g => `<button role="radio" data-fg="${g.id}" aria-pressed="${opts.fotd.gender === g.id}" aria-checked="${opts.fotd.gender === g.id}">${g.label}</button>`).join('')}</div>
      <div class="fcf-row"><div class="grow"><b>Particip la Fit of the Day</b><small data-fsub>Intri în votul de azi. Oprit, poza rămâne doar în amintirile tale.</small></div><button class="switch" role="switch" aria-checked="true" data-fenter aria-label="Particip la Fit of the Day"></button></div>
      ${opts.fotd.hasEntry ? '<p class="fcf-warn">Ai deja un fit azi. Îl înlocuiești, iar like-urile pornesc de la 0.</p>' : ''}</div>` : ''}
    <div class="fc-bottom" data-confirm hidden><button class="btn ghost" data-retake>Refă</button><button class="btn" data-post>${icon('send', 18)}Postează în ${cat.label}</button></div>`;
  document.body.appendChild(o);
  const video = $('video', o), canvas = $('canvas', o), img = $('img', o), gpsEl = $('[data-gps]', o);
  let stream = null, facing = 'user', shot = null, busy = false;
  // Fit of the Day: categoria (Băieți / Fete) și opt-in-ul la concurs
  const fot = opts.fotd ? { gender: opts.fotd.gender, enter: true } : null;
  const postLabel = () => fot ? (fot.enter ? `${icon('crown', 18)}${opts.fotd.hasEntry ? 'Înlocuiește' : 'Postează'} · ${F.gLabel(fot.gender)}` : `${icon('check', 18)}Salvează în amintiri`) : `${icon('send', 18)}Postează în ${cat.label}`;
  if (fot) {
    const panel = $('[data-fotd]', o);
    $$('[data-fg]', panel).forEach(b => b.onclick = () => { fot.gender = b.dataset.fg; $$('[data-fg]', panel).forEach(x => { x.setAttribute('aria-pressed', x === b); x.setAttribute('aria-checked', x === b); }); $('[data-post]', o).innerHTML = postLabel(); haptic(6); });
    $('[data-fenter]', panel).onclick = e => { fot.enter = !fot.enter; e.currentTarget.setAttribute('aria-checked', fot.enter); $('[data-post]', o).innerHTML = postLabel(); haptic(6); };
    $('[data-post]', o).innerHTML = postLabel();
  }
  const stop = () => stream?.getTracks().forEach(t => t.stop());
  const close = () => { stop(); o.remove(); };
  const start = async () => {
    stop();
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false }); video.srcObject = stream; video.classList.toggle('mirror', facing === 'user'); }
    catch { close(); toast('Camera nu a pornit', 'Permite accesul la cameră: fit-urile se fac doar din aplicație.'); }
  };
  let fix = null, fixErr = null;
  const locate = () => { fix = null; fixErr = null; gpsEl.className = 'fc-gps'; gpsEl.innerHTML = `${icon('pin', 14)}Caut locația…`;
    return fixNow().then(f => { fix = f; gpsEl.classList.add('ok'); gpsEl.innerHTML = `${icon('pin', 14)}Locație confirmată (±${f.accuracy} m)`; return f; })
      .catch(e => { fixErr = e; gpsEl.classList.add('bad'); gpsEl.innerHTML = `${icon('pin', 14)}${esc(e.message)}`; throw e; }); };
  let fixP = locate(); fixP.catch(() => { });
  $('[data-x]', o).onclick = close;
  $('[data-flip]', o).onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; start(); };
  $('[data-snap]', o).onclick = () => {
    if (!video.videoWidth) return;
    shot = { image: crop34(canvas, video, video.videoWidth, video.videoHeight, facing === 'user'), takenAt: Date.now(), source: 'camera' };
    preview();
  };
  const preview = () => {
    img.src = shot.image; img.hidden = false; video.hidden = true; haptic(14);
    $('[data-snap]', o).parentElement.hidden = true; $('[data-confirm]', o).hidden = false;
    const fp = $('[data-fotd]', o); if (fp) fp.hidden = false;
    if (fixErr) { fixP = locate(); fixP.catch(() => { }); } // încă o încercare
  };
  // galeria: întâi acordul nostru (ținut minte), apoi selectorul de poze al telefonului
  const galIn = $('[data-gal-in]', o), consent = $('[data-consent]', o);
  const pick = () => { galIn.value = ''; galIn.click(); };
  $('[data-gal]', o).onclick = () => { if (localStorage.getItem('festos.gallery') === 'yes') pick(); else { consent.hidden = false; haptic(8); } };
  $('[data-consent-yes]', o).onclick = () => { localStorage.setItem('festos.gallery', 'yes'); consent.hidden = true; pick(); };
  $('[data-consent-no]', o).onclick = () => { consent.hidden = true; };
  galIn.onchange = async () => {
    const file = galIn.files?.[0]; if (!file) return;
    try {
      const { takenAt, lat: exifLat, lon: exifLon } = await exifInfo(file);
      if (takenAt && Date.now() - takenAt > 24 * 3600_000) throw new Error('Poza e mai veche de 24 de ore. Alege una făcută în festival.');
      // dacă telefonul a păstrat locația în poză, trebuie să fie din perimetrul festivalului
      const g = opts.geofence?.();
      if (g && exifLat != null && metersBetween(exifLat, exifLon, g.lat, g.lon) > g.r + 150) throw new Error('Locația din poză e în afara festivalului. Alege o poză făcută aici.');
      const pic = await loadImage(file);
      shot = { image: crop34(canvas, pic, pic.naturalWidth, pic.naturalHeight, false), takenAt, source: 'gallery', ...(exifLat != null ? { exifLat, exifLon } : {}) };
      preview();
    } catch (e) { toast('Poza nu se poate folosi', e.message); }
  };
  const hidePanel = () => { const fp = $('[data-fotd]', o); if (fp) fp.hidden = true; };
  $('[data-retake]', o).onclick = () => { hidePanel(); shot = null; img.hidden = true; video.hidden = false; $('[data-snap]', o).parentElement.hidden = false; $('[data-confirm]', o).hidden = true; fixP = locate(); fixP.catch(() => { }); };
  $('[data-post]', o).onclick = async () => {
    if (!shot || busy) return; busy = true; const b = $('[data-post]', o); b.disabled = true; b.textContent = 'Se verifică…';
    try {
      // fără concurs, poza nu are nevoie de locație: rămâne doar pe telefon
      const f = fot && !fot.enter ? (fix || {}) : (fix || await fixP);
      await onPost({ ...shot, ...f, category, ...(fot ? { gender: fot.gender, enterContest: fot.enter } : {}) });
      close();
    } catch (e) { toast('Fit-ul nu a fost postat', e.message); b.disabled = false; b.innerHTML = postLabel(); }
    busy = false;
  };
  if (opts.gallery) {
    // direct din galerie: fără cameră, selectorul de poze se deschide imediat
    o.classList.add('fc-galmode'); $('[data-snap]', o).hidden = true; $('[data-flip]', o).hidden = true;
    $('[data-retake]', o).onclick = () => { hidePanel(); shot = null; img.hidden = true; $('[data-snap]', o).parentElement.hidden = false; $('[data-confirm]', o).hidden = true; $('[data-gal]', o).click(); };
    $('[data-gal]', o).click();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) { close(); toast('Camera nu e disponibilă', 'Deschide aplicația pe telefon (HTTPS) ca să faci poza.'); return; }
  start();
}
// toate fit-urile au același format: 3:4, tăiat din centrul imaginii, 720 x 960
function crop34(canvas, src, w, h, mirror) {
  const R = 3 / 4, sw = w / h > R ? h * R : w, sh = w / h > R ? h : w / R;
  canvas.width = 720; canvas.height = 960;
  const c = canvas.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0);
  if (mirror) { c.translate(canvas.width, 0); c.scale(-1, 1); }
  c.drawImage(src, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', .82);
}
function loadImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); res(im); };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Formatul pozei nu e suportat. Alege o poză JPEG sau PNG.')); };
    im.src = url;
  });
}
// din EXIF (JPEG): data pozei și, dacă telefonul a păstrat-o, locația GPS. Câmpurile lipsă rămân null.
async function exifInfo(file) {
  const out = { takenAt: null, lat: null, lon: null };
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) !== 0xFFD8) return out;
    let p = 2;
    while (p + 4 < v.byteLength) {
      const mk = v.getUint16(p), len = v.getUint16(p + 2);
      if (mk === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) { // "Exif"
        const t = p + 10, le = v.getUint16(t) === 0x4949;
        const u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
        const find = (ifd, tag) => { const n = u16(ifd); for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === tag) return e; } return null; };
        const str = (e, n) => { let s = ''; const o = u32(e + 4) * 1 <= 4 ? e + 8 : u32(e + 8); for (let i = 0; i < n; i++) s += String.fromCharCode(v.getUint8(t + o + i)); return s; };
        const ifd0 = u32(4), sub = find(ifd0, 0x8769);
        const e = (sub && find(u32(sub + 8), 0x9003)) || find(ifd0, 0x0132);
        const m = e && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(str(e, 19));
        if (m) out.takenAt = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
        const gps = find(ifd0, 0x8825);
        if (gps) {
          const g = u32(gps + 8);
          const deg = tag => { const x = find(g, tag); if (!x) return null; const o = u32(x + 8); const r = k => u32(o + k * 8) / (u32(o + k * 8 + 4) || 1); return r(0) + r(1) / 60 + r(2) / 3600; };
          const ref = tag => { const x = find(g, tag); return x ? String.fromCharCode(v.getUint8(t + x + 8)) : ''; };
          const la = deg(2), lo = deg(4);
          if (la != null && lo != null && (la || lo)) { out.lat = ref(1) === 'S' ? -la : la; out.lon = ref(3) === 'W' ? -lo : lo; }
        }
        return out;
      }
      if ((mk & 0xFF00) !== 0xFF00 || mk === 0xFFDA) return out;
      p += 2 + len;
    }
  } catch { }
  return out;
}
const exifDate = async file => (await exifInfo(file)).takenAt;
// actualizări live când altcineva postează/votează
function onFits(fn) { let t = 0; return on('net:fits', () => { clearTimeout(t); t = setTimeout(fn, 400); }); }

// ============== VÂNĂTOAREA DE COMORI ==============
function activeTreasure() { return state.hunt.joined && TREASURES.find(t => t.id === state.hunt.active && !state.hunt.found.includes(t.id)) || null; }
function qr(seed) {
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  let cells = ''; for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
    const on = finder ? ((x % 14 === 0 || x % 14 === 6 || y % 14 === 0 || y % 14 === 6 || (x % 14 >= 2 && x % 14 <= 4 && y % 14 >= 2 && y % 14 <= 4))) : ((h = (h * 1103515245 + 12345) >>> 0) & 4);
    if (on) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }
  return `<svg viewBox="-2 -2 25 25" width="150" height="150" style="background:#fff;border-radius:12px"><g fill="#07051A">${cells}</g></svg>`;
}
function hunt(ctx) {
  if (!state.hunt.joined) {
    const body = openPage('Vânătoarea de comori', `
      <div class="card enter-pop" style="border-color:rgba(253,224,71,.5);background:radial-gradient(120% 100% at 100% 0%, rgba(253,224,71,.15), transparent 60%), var(--night)">
        <h2 style="font-size:22px;line-height:1.25">Ghicitori prin festival, premii reale.</h2>
        <p class="mute" style="margin-top:10px;line-height:1.5">Primești câte o ghicitoare, iar pe hartă apare zona aproximativă. Când ajungi acolo, comoara se deblochează și ridici premiul de la Merch Store. Ghicitorile vin ca notificări doar dacă te înscrii.</p>
        <button class="btn block" data-join style="margin-top:16px">${icon('sparkles', 18)}Mă înscriu</button></div>
      <p class="note">Poți renunța oricând din această pagină. Fără înscriere, nu apare nimic pe hartă și nu primești notificări.</p>`);
    $('[data-join]', body).onclick = () => { state.hunt.joined = true; if (!state.hunt.active && !state.hunt.found.length) state.hunt.active = TREASURES[0].id; save(); haptic([15, 40, 15]); closePage(); ctx.rerender?.(); hunt(ctx); };
    return;
  }
  const tr = activeTreasure();
  const found = TREASURES.filter(t => state.hunt.found.includes(t.id));
  let warmth = '';
  if (tr) {
    const dd = Math.hypot(tr.x - state.me.x, tr.y - state.me.y) * 0.9;
    warmth = dd < 90 ? 'Fierbinte! E chiar lângă tine.' : dd < 220 ? 'Cald. Ești aproape.' : dd < 450 ? 'Călduț.' : 'Rece. E departe.';
  }
  const body = openPage('Vânătoarea de comori', `
    ${tr ? `<div class="card enter-pop" style="border-color:rgba(253,224,71,.5);background:radial-gradient(120% 100% at 100% 0%, rgba(253,224,71,.15), transparent 60%), var(--night)">
      <p class="mute" style="font-size:13px">Ghicitoarea ${TREASURES.indexOf(tr) + 1} din ${TREASURES.length}</p>
      <h2 style="margin:8px 0 12px;font-size:20px;line-height:1.3">„${tr.riddle}”</h2>
      <div class="row"><span class="pill" style="color:#FDE047">${warmth}</span></div>
      <p class="mute" style="font-size:13px;margin-top:10px">Premiu: ${tr.prize}</p>
      <div class="btn-row" style="margin-top:14px"><button class="btn small" data-zone>${icon('map', 16)}Arată zona</button><button class="btn small ghost" data-sim>Mergi acolo</button></div></div>`
      : `<div class="card">Ai găsit toate comorile de azi. Revino mâine pentru ghicitori noi.</div>`}
    <div class="section"><h3 style="margin-bottom:8px">Comori găsite</h3>${found.length ? found.map(t => `<div class="card row" style="margin-bottom:10px">${qr(t.id)}<div class="grow"><b>${t.prize}</b><p class="mute" style="font-size:13px;margin-top:6px">Arată codul la Merch Store ca să-ți ridici premiul.</p></div></div>`).join('') : '<p class="mute">Încă nimic. Ghicitorile vin ca notificări în timpul festivalului.</p>'}</div>
    <p class="note">Locul exact nu apare pe hartă: vezi doar o zonă aproximativă. Comoara se deblochează când ajungi fizic acolo (GPS).</p>
    <button class="btn ghost block" data-leave style="margin-top:6px">Renunț la vânătoare</button>`);
  $('[data-leave]', body).onclick = () => { state.hunt.joined = false; save(); closePage(); ctx.rerender?.(); toast('Ai ieșit din vânătoare', 'Nu mai primești ghicitori și zona dispare de pe hartă.'); };
  $('[data-zone]', body)?.addEventListener('click', () => { closePage(); ctx.goMap({ focus: [tr.x, tr.y], layer: 'hunt' }); });
  $('[data-sim]', body)?.addEventListener('click', () => { closePage(); ctx.goMap({ routeTo: [tr.x, tr.y], color: '#FDE047', layer: 'hunt', dest: { name: 'Zona comorii', sub: 'vânătoarea de comori' }, simulate: true }); });
}
export function onMove() {
  const tr = activeTreasure(); if (!tr) return;
  if (Math.hypot(tr.x - state.me.x, tr.y - state.me.y) < 60) {
    state.hunt.found.push(tr.id);
    const nx = TREASURES.find(t => !state.hunt.found.includes(t.id));
    state.hunt.active = nx?.id || null; save();
    haptic([40, 30, 80]);
    notify('Ai găsit comoara! 🎁', `${tr.prize}. Codul e în Joacă → Vânătoarea de comori.`);
    if (nx) setTimeout(() => notify('Ghicitoare nouă 🗝️', nx.riddle, { tag: 'hunt' }), 8000);
  }
}

// ============== CARTONAȘE DE ARTIST ==============
const RAR = { common: 'Comun', rare: 'Rar', legend: 'Legendar' };
function award(artistId, rarity) {
  const ex = state.cards.find(c => c.artist === artistId);
  const order = ['common', 'rare', 'legend'];
  if (ex && order.indexOf(ex.rarity) >= order.indexOf(rarity)) return false;
  if (ex) ex.rarity = rarity; else state.cards.push({ artist: artistId, rarity, at: Date.now() });
  save();
  notify(`Cartonaș nou: ${artistById[artistId].name}`, `${RAR[rarity]}${rarity === 'legend' ? ' · set după ora 2' : rarity === 'rare' ? ' · ai stat tot setul' : ''}`);
  return true;
}
export function onMinute(t) {
  // prezența la set: ești în zona publicului (≈150 m) cât cântă artistul
  for (const s of STAGES) {
    const slot = playing(s.id, t); if (!slot) continue;
    if (Math.hypot(s.x - state.me.x, s.y - state.me.y) > 170) continue;
    state.attended[slot.id] = (state.attended[slot.id] || 0) + 1;
    const mins = state.attended[slot.id], dur = slot.end - slot.start;
    if (slot.start >= 26 * 60 && mins >= 15) award(slot.artist, 'legend');
    else if (mins >= dur * 0.85) award(slot.artist, 'rare');
    else if (mins >= 15) award(slot.artist, 'common');
  }
  save();
}
function cards() {
  const body = openPage('Cartonașe de artist', '');
  const draw = (flip) => {
    const have = Object.fromEntries(state.cards.map(c => [c.artist, c.rarity]));
    body.innerHTML = `<p class="mute">Primești cartonașul doar dacă ai fost la set. Tot setul = rar. După ora 2 = legendar. Le schimbi cu prietenii: fiecare alege ce dă, confirmați amândoi și ai 3 secunde să te răzgândești.</p>
      <div class="section row" style="gap:10px"><span class="pill">${state.cards.length}/${ARTISTS.length}</span><span class="pill" style="color:var(--sky)">${state.cards.filter(c => c.rarity === 'rare').length} rare</span><span class="pill" style="color:var(--amber)">${state.cards.filter(c => c.rarity === 'legend').length} legendare</span></div>
      <div class="btn-row section"><button class="btn small" data-trade>${icon('bt', 16)}Schimbă cu cineva</button><button class="btn small ghost" data-demo>Am fost la set</button></div>
      <div class="cards section">${ARTISTS.map(a => { const r = have[a.id]; return `<div class="tcard ${r ? (r === 'legend' ? 'legend' : r === 'rare' ? 'rare' : '') : 'locked'} ${flip === a.id ? 'flip-in' : ''}"><div class="face">${portrait(a)}</div>${r ? `<span class="rar">${RAR[r]}</span><span class="nm">${a.name}</span>` : ''}</div>`; }).join('')}</div>`;
    $('[data-demo]', body).onclick = () => {
      const t = now();
      const live = STAGES.map(s => playing(s.id, t)).filter(Boolean);
      const pick = live.find(s => !have[s.artist]) || live[0];
      if (!pick) { toast('Nimeni nu cântă acum', 'Revino când începe următorul set.'); return; }
      const rarity = t >= 26 * 60 ? 'legend' : setProgress(pick, t) > .5 ? 'rare' : 'common';
      if (!award(pick.artist, rarity)) award(pick.artist, rarity === 'common' ? 'rare' : 'legend');
      draw(pick.artist);
    };
    $('[data-trade]', body).onclick = () => trade(() => draw());
  };
  draw();
}
// ---- schimb de cartonașe: amândoi aleg ce dau, amândoi confirmă, apoi 3 secunde în care oricine poate anula ----
const TRADE_MS = 3000;
const tradePartners = () => { const m = new Map(); for (const p of N.others()) m.set(p.id, p); for (const f of net.friends || []) if (!m.has(f.id)) m.set(f.id, f); return [...m.values()]; };
function trade(done) {
  if (!state.cards.length) { toast('Nu ai cartonașe încă', 'Mergi la un set (sau apasă „Am fost la set”).'); return; }
  const people = net.ok && net.user ? tradePartners() : [];
  if (!people.length) return tradeDemo(done);
  let to = people[0].id;
  const sh = openSheet(`<h2>Schimb de cartonașe</h2><p class="mute" style="margin:6px 0 12px">Alege cu cine faci schimb și ce cartonaș dai. Celălalt alege ce îți dă, apoi confirmați amândoi.</p>
    <div class="chips" style="flex-wrap:wrap;margin-bottom:12px">${people.map((p, i) => `<button class="chip" data-to="${p.id}" aria-pressed="${i === 0}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</button>`).join('')}</div>
    <div class="cards">${state.cards.map((c, i) => cardBtn(c, `data-give="${i}"`)).join('')}</div>`);
  $$('[data-to]', sh).forEach(b => b.onclick = () => { to = b.dataset.to; $$('[data-to]', sh).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $$('[data-give]', sh).forEach(b => b.onclick = async () => {
    const c = state.cards[+b.dataset.give];
    try { const v = await N.tradeStart(to, { artist: c.artist, rarity: c.rarity }); tradeRoom(liveTrade(v), done); }
    catch (e) { toast('Schimbul nu a pornit', e.message); }
  });
}
const cardBtn = (c, attr = '') => { const a = artistById[c.artist]; return `<button class="tcard ${c.rarity === 'legend' ? 'legend' : c.rarity === 'rare' ? 'rare' : ''}" ${attr}><div class="face">${portrait(a)}</div><span class="rar">${RAR[c.rarity]}</span><span class="nm">${a.name}</span></button>`; };
function receiveCard(card) {
  const order = ['common', 'rare', 'legend'];
  const ex = state.cards.find(c => c.artist === card.artist);
  if (!ex) state.cards.push({ artist: card.artist, rarity: card.rarity, at: Date.now(), traded: true });
  else if (order.indexOf(card.rarity) > order.indexOf(ex.rarity)) ex.rarity = card.rarity;
}
// camera de schimb: aceeași interfață pentru schimbul real (server) și pentru cel de prezentare (Radu, local)
let roomId = null, roomRender = null;
const applied = new Set();
function liveTrade(v) {
  return {
    me: net.user.id, view: v,
    card: c => N.tradeCard(v.id, c), confirm: () => N.tradeConfirm(v.id), cancel: () => N.tradeCancel(v.id),
  };
}
function tradeRoom(t, done = () => { }) {
  roomId = t.view.id;
  const sh = openSheet('<div class="trade-room" data-room></div>', { onClose: () => { const v = t.view; if (roomId === v.id) { roomId = null; roomRender = null; } if (v.status === 'open' || v.status === 'countdown') t.cancel().catch(() => { }); } });
  let tick = 0, picking = false;
  const render = () => {
    const v = t.view, room = $('[data-room]', sh);
    if (!room) { clearInterval(tick); return; }
    const other = v.a.id === t.me ? v.b : v.a;
    const mine = v.cards[t.me], theirs = v.cards[other.id];
    const okMe = v.ok[t.me], okThem = v.ok[other.id];
    const slot = (c, label, ok, empty) => `<div class="tr-slot ${ok ? 'ok' : ''}"><small>${label}</small>${c ? cardBtn(c, 'disabled') : `<div class="tr-empty">${empty}</div>`}<span class="tr-ok">${ok ? `${icon('check', 14)}Confirmat` : 'Neconfirmat'}</span></div>`;
    clearInterval(tick);
    if (v.status === 'done') {
      if (!applied.has(v.id)) {
        applied.add(v.id);
        const idx = state.cards.findIndex(c => c.artist === mine?.artist); if (idx >= 0) state.cards.splice(idx, 1);
        if (theirs) receiveCard(theirs); save(); haptic([20, 40, 60]); done();
      }
      room.innerHTML = `<div class="tr-done enter-pop">${icon('check', 34)}<h2>Schimb reușit</h2><p class="mute">${theirs ? `${artistById[theirs.artist].name} (${RAR[theirs.rarity]}) e acum în colecția ta.` : ''}</p>
        <div class="tr-row">${slot(mine, 'Ai dat', true, '')}${icon('route', 22)}${slot(theirs, 'Ai primit', true, '')}</div>
        <button class="btn block" data-close>Gata</button></div>`;
      $('[data-close]', room).onclick = closeSheet; return;
    }
    if (v.status === 'cancelled') {
      room.innerHTML = `<div class="tr-done enter-pop">${icon('x', 30)}<h2>Schimb anulat</h2><p class="mute">${v.by === t.me ? 'Ai anulat schimbul.' : `${esc(other.name)} a anulat schimbul.`} Cartonașele au rămas la fiecare.</p><button class="btn ghost block" data-close>Închide</button></div>`;
      $('[data-close]', room).onclick = closeSheet; return;
    }
    const counting = v.status === 'countdown';
    room.innerHTML = `<h2>Schimb cu ${esc(other.name)}</h2>
      <p class="mute" style="margin:4px 0 14px">${counting ? 'Amândoi ați confirmat. Schimbul se face în câteva secunde.' : !mine ? 'Alege cartonașul pe care îl dai.' : !theirs ? `Așteptăm ca ${esc(other.name)} să aleagă un cartonaș.` : okMe ? `Ai confirmat. Așteptăm confirmarea lui ${esc(other.name)}.` : 'Verifică oferta și confirmă schimbul.'}</p>
      <div class="tr-row">${slot(mine, 'Tu dai', okMe, 'Alege mai jos')}<span class="tr-swap">${icon('route', 22)}</span>${slot(theirs, `Primești de la ${esc(other.name)}`, okThem, '<i class="tr-dots"><b></b><b></b><b></b></i>Alege…')}</div>
      ${counting ? `<div class="tr-count"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52"/><circle class="arc" cx="60" cy="60" r="52" data-arc/></svg><b data-sec>3</b></div>
        <button class="btn danger block" data-cancel>Anulează schimbul</button>`
      : `${mine && !picking ? '<button class="tr-link" data-change>Schimbă cartonașul tău</button>' : ''}
        ${!mine || picking ? `<div class="cards tr-pick">${state.cards.map((c, i) => cardBtn(c, `data-pick="${i}"`)).join('')}</div>` : ''}
        <button class="btn block" data-confirm ${!mine || !theirs || okMe ? 'disabled' : ''}>${icon('check', 18)}${okMe ? 'Confirmat' : 'Confirmă schimbul'}</button>
        <button class="btn ghost block" style="margin-top:8px" data-cancel>Renunță</button>`}`;
    $$('[data-pick]', room).forEach(b => b.onclick = async () => { const c = state.cards[+b.dataset.pick]; picking = false; haptic(8); try { await t.card({ artist: c.artist, rarity: c.rarity }); } catch (e) { toast('Nu a mers', e.message); } render(); });
    $('[data-change]', room)?.addEventListener('click', () => { picking = true; render(); });
    $('[data-confirm]', room)?.addEventListener('click', async e => { e.currentTarget.disabled = true; haptic(14); try { await t.confirm(); } catch (err) { toast('Nu a mers', err.message); render(); } });
    $('[data-cancel]', room)?.addEventListener('click', async () => { haptic(10); try { await t.cancel(); } catch (e) { toast('Nu a mers', e.message); } });
    if (counting) {
      const end = performance.now() + v.left, arc = $('[data-arc]', room), sec = $('[data-sec]', room);
      const step = () => { const l = Math.max(0, end - performance.now()); sec.textContent = Math.ceil(l / 1000) || '✓'; arc.style.strokeDashoffset = 327 * (1 - l / TRADE_MS); };
      step(); tick = setInterval(step, 100);
    }
  };
  roomRender = v => { t.view = v; render(); };
  render();
}
// evenimente de la server: oferte noi (se deschid singure) și actualizări pentru camera deschisă
on('net:trade', v => {
  if (!v || !net.user) return;
  if (roomId === v.id && roomRender) { roomRender(v); return; }
  if (v.status === 'done' && !applied.has(v.id)) { // schimbul s-a încheiat cu sheet-ul închis
    const me = net.user.id, other = v.a.id === me ? v.b.id : v.a.id;
    applied.add(v.id); const idx = state.cards.findIndex(c => c.artist === v.cards[me]?.artist); if (idx >= 0) state.cards.splice(idx, 1);
    if (v.cards[other]) receiveCard(v.cards[other]); save(); return;
  }
  if (v.status === 'open' && v.b.id === net.user.id && !v.cards[v.b.id]) {
    notify(`${v.a.name} vrea să facă schimb de cartonașe`, `Îți oferă ${artistById[v.cards[v.a.id]?.artist]?.name || 'un cartonaș'}. Alege ce îi dai.`, { tag: 'trade' });
    tradeRoom(liveTrade(v));
  }
});
// primești un cartonaș trimis direct (versiunile vechi ale aplicației)
on('net:card', d => {
  const a = artistById[d?.card?.artist]; if (!a) return;
  receiveCard(d.card); save();
  notify(`${d.from.name} ți-a trimis un cartonaș`, `${a.name} · ${RAR[d.card.rarity]}`, { tag: 'card' });
});
// schimb de prezentare (fără prieteni online): Radu alege un cartonaș și confirmă după tine
function tradeDemo(done) {
  const radu = { id: 'radu', name: 'Radu', color: '#22D3EE' };
  const v = { id: 'demo' + Date.now(), a: { id: 'me', name: 'Tu' }, b: radu, cards: { me: null, radu: null }, ok: { me: false, radu: false }, status: 'open', left: 0 };
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(() => { fn(); roomRender?.({ ...v }); }, ms));
  const arm = () => { if (v.cards.me && v.cards.radu && v.ok.me && v.ok.radu && v.status === 'open') { v.status = 'countdown'; v.left = TRADE_MS; later(() => { if (v.status === 'countdown') v.status = 'done'; }, TRADE_MS); } };
  const t = {
    me: 'me', view: v,
    card: async c => { v.cards.me = c; v.ok.me = v.ok.radu = false; roomRender({ ...v });
      if (!v.cards.radu) later(() => { const missing = ARTISTS.filter(a => !state.cards.find(x => x.artist === a.id)); const give = missing[Math.floor(Math.random() * missing.length)] || ARTISTS[0]; v.cards.radu = { artist: give.id, rarity: 'common' }; }, 1400); },
    confirm: async () => { v.ok.me = true; roomRender({ ...v }); later(() => { v.ok.radu = true; arm(); }, 900); },
    cancel: async () => { timers.forEach(clearTimeout); if (v.status === 'open' || v.status === 'countdown') { v.status = 'cancelled'; v.by = 'me'; } roomRender?.({ ...v }); },
  };
  tradeRoom(t, done);
}

// ============== AFTER-MOVIE ==============
// After-movie: video vertical real (MP4/WebM, 720×1280, cu muzică generată pe ritm), făcut pe telefon din pozele și clipurile tale
const BPM = 124, BEAT = 60 / BPM, CUT = BEAT * 4; // fiecare amintire = o măsură
function movieMusic(ac, dest, t0, dur) {
  // beat house simplu: kick pe fiecare timp, clap pe 2 și 4, hi-hat pe contratimp, bas pe optimi (la minor: A F C G)
  const master = ac.createGain(); master.gain.value = .8; master.connect(dest);
  const comp = ac.createDynamicsCompressor(); comp.connect(master);
  const noise = ac.createBuffer(1, ac.sampleRate * .3, ac.sampleRate); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const roots = [55, 43.65, 65.41, 49];
  const beats = Math.ceil(dur / BEAT);
  for (let b = 0; b < beats; b++) {
    const t = t0 + b * BEAT, fade = Math.min(1, (dur - b * BEAT) / 2);
    // kick
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .12);
    g.gain.setValueAtTime(.9 * fade, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(g).connect(comp); o.start(t); o.stop(t + .36);
    // hi-hat pe contratimp
    const h = ac.createBufferSource(), hf = ac.createBiquadFilter(), hg = ac.createGain(); h.buffer = noise; hf.type = 'highpass'; hf.frequency.value = 7000;
    hg.gain.setValueAtTime(.22 * fade, t + BEAT / 2); hg.gain.exponentialRampToValueAtTime(.001, t + BEAT / 2 + .06); h.connect(hf).connect(hg).connect(comp); h.start(t + BEAT / 2); h.stop(t + BEAT / 2 + .08);
    // clap pe 2 și 4
    if (b % 2 === 1) { const c = ac.createBufferSource(), cf = ac.createBiquadFilter(), cg = ac.createGain(); c.buffer = noise; cf.type = 'bandpass'; cf.frequency.value = 1500; cg.gain.setValueAtTime(.35 * fade, t); cg.gain.exponentialRampToValueAtTime(.001, t + .18); c.connect(cf).connect(cg).connect(comp); c.start(t); c.stop(t + .2); }
    // bas pe optimi
    const root = roots[Math.floor(b / 4) % 4];
    for (const off of [0, BEAT / 2]) {
      const bo = ac.createOscillator(), bf = ac.createBiquadFilter(), bg = ac.createGain(); bo.type = 'sawtooth'; bo.frequency.value = root * (off ? 2 : 1);
      bf.type = 'lowpass'; bf.frequency.value = 420; bg.gain.setValueAtTime(.0001, t + off); bg.gain.linearRampToValueAtTime(.22 * fade, t + off + .01); bg.gain.exponentialRampToValueAtTime(.001, t + off + BEAT / 2 - .02);
      bo.connect(bf).connect(bg).connect(comp); bo.start(t + off); bo.stop(t + off + BEAT / 2);
    }
  }
}
const DAYS = ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'];
const capOf = ts => { if (!ts) return ''; const d = new Date(ts); return `${DAYS[d.getDay()]} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function movie() {
  const media = []; // { im | v, at, url }
  let result = null, busy = false, raf = 0;
  const body = openPage('After-movie', `
    <p class="mute">Alege pozele și clipurile din festival. Facem din ele un video vertical, tăiat pe ritmul unei piese, cu brandul ${FESTIVAL.name} și ora fiecărei amintiri. Totul se face pe telefon.</p>
    <div class="mv-pick section"><label class="btn block">${icon('camera', 18)}Alege poze și clipuri<input type="file" accept="image/*,video/*" multiple hidden data-in></label></div>
    <div class="mv-thumbs" data-th></div>
    <div class="movie section" data-stage><canvas width="720" height="1280"></canvas><div class="mv-prog" data-prog hidden><i></i><span>Se creează video-ul…</span></div></div>
    <div class="section" data-out></div>
    <button class="btn block section" data-make>${icon('film', 18)}Creează after-movie</button>
    <p class="note">Fără poze proprii, video-ul folosește artiștii pe care i-ai văzut. Nimic nu se încarcă pe server.</p>`, { onClose: () => { cancelAnimationFrame(raf); media.forEach(m => URL.revokeObjectURL(m.url)); } });
  const cv = $('canvas', body), g = cv.getContext('2d');
  const thumbs = () => {
    $('[data-th]', body).innerHTML = media.map((m, i) => `<div class="mv-th">${m.v ? `<video src="${m.url}" muted playsinline></video><i>${icon('film', 12)}</i>` : `<img src="${m.url}" alt="">`}<button data-rm="${i}" aria-label="Scoate">${icon('x', 12)}</button></div>`).join('');
    $$('[data-rm]', body).forEach(b => b.onclick = () => { const [m] = media.splice(+b.dataset.rm, 1); URL.revokeObjectURL(m.url); thumbs(); });
    $('[data-make]', body).innerHTML = `${icon('film', 18)}Creează after-movie${media.length ? ` (${media.length})` : ''}`;
  };
  $('[data-in]', body).onchange = async e => {
    for (const f of [...e.target.files].slice(0, 24 - media.length)) {
      const url = URL.createObjectURL(f);
      if (f.type.startsWith('video')) {
        const v = document.createElement('video'); v.src = url; v.muted = true; v.playsInline = true; v.preload = 'auto';
        await new Promise(r => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 4000); });
        media.push({ v, url, at: f.lastModified });
      } else {
        const im = new Image(); im.src = url; await im.decode().catch(() => { });
        media.push({ im, url, at: (await exifInfo(f)).takenAt || f.lastModified });
      }
    }
    e.target.value = '';
    media.sort((a, b) => a.at - b.at); thumbs(); preview();
  };
  const logo = new Image(); logo.src = '../assets/vyra/vyra.webp';
  async function scenes() {
    if (media.length) return media.map(m => ({ ...m, cap: capOf(m.at) }));
    const seen = state.cards.length ? state.cards.map(c => artistById[c.artist]) : ARTISTS.filter(a => a.tier === 'headliner');
    const out = [];
    for (const a of seen.slice(0, 8)) {
      const im = new Image(); im.src = artistPhoto(a.id) || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(portrait(a).replace('<svg ', '<svg width="720" height="720" '));
      await im.decode().catch(() => { });
      out.push({ im, cap: `${a.name} · ${stageById[a.stage].name}` });
    }
    return out;
  }
  const INTRO = BEAT * 4, OUTRO = BEAT * 6;
  const total = n => INTRO + n * CUT + OUTRO;
  const handle = () => net.user?.handle ? '@' + net.user.handle : state.account?.handle ? '@' + state.account.handle : '';
  function cover(src, sw, sh, z, dx) { const sc = Math.max(720 / sw, 1280 / sh) * z; g.drawImage(src, 360 - sw * sc / 2 + dx, 640 - sh * sc / 2, sw * sc, sh * sc); }
  function logoAt(x, y, w, a = 1) { if (!logo.naturalWidth) return; g.globalAlpha = a; g.drawImage(logo, x, y, w, w * logo.naturalHeight / logo.naturalWidth); g.globalAlpha = 1; }
  function drawAt(list, t) {
    const T = total(list.length);
    g.fillStyle = '#05020a'; g.fillRect(0, 0, 720, 1280);
    const beatK = (t % BEAT) / BEAT; // 0 la fiecare bătaie
    if (t < INTRO || t > T - OUTRO) {
      const intro = t < INTRO, k = intro ? t / INTRO : (T - t) / OUTRO;
      const gr = g.createRadialGradient(360, 520, 40, 360, 640, 900); gr.addColorStop(0, '#3a0c66'); gr.addColorStop(1, '#05020a');
      g.fillStyle = gr; g.fillRect(0, 0, 720, 1280);
      const pulse = 1 + (1 - beatK) * .04;
      const w = 520 * pulse; logoAt(360 - w / 2, 430 - (w * .43) / 2, w, Math.min(1, k * 3));
      g.globalAlpha = Math.min(1, k * 3); g.fillStyle = '#fff'; g.textAlign = 'center';
      g.font = '800 46px Montserrat, sans-serif'; g.fillText(intro ? 'After-movie' : 'Ne vedem la anul', 360, 690);
      g.fillStyle = '#d6ff54'; g.font = '700 32px Montserrat, sans-serif'; g.fillText(intro ? (handle() || FESTIVAL.dates) : `${FESTIVAL.name} ${FESTIVAL.edition} · powered by ${FESTIVAL.poweredBy}`, 360, 744);
      g.globalAlpha = 1; return;
    }
    const lt = t - INTRO, i = Math.min(list.length - 1, Math.floor(lt / CUT)), p = (lt % CUT) / CUT, f = list[i];
    const src = f.v || f.im, sw = f.v ? f.v.videoWidth : f.im.naturalWidth, sh = f.v ? f.v.videoHeight : f.im.naturalHeight;
    if (sw) cover(src, sw, sh, 1.04 + p * .1 + (1 - beatK) * .012, (i % 2 ? 1 : -1) * (p - .5) * 50);
    // flash scurt la fiecare tăietură
    if (p < .06) { g.fillStyle = `rgba(255,255,255,${(1 - p / .06) * .55})`; g.fillRect(0, 0, 720, 1280); }
    const grd = g.createLinearGradient(0, 940, 0, 1280); grd.addColorStop(0, 'rgba(5,2,10,0)'); grd.addColorStop(1, 'rgba(5,2,10,.85)');
    g.fillStyle = grd; g.fillRect(0, 940, 720, 340);
    logoAt(40, 48, 150, .95);
    if (f.cap) { g.fillStyle = '#d6ff54'; g.fillRect(48, 1150, 10, 56); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '800 44px Montserrat, sans-serif'; g.fillText(f.cap, 74, 1194); }
    // bara de progres
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(48, 1240, 624, 5); g.fillStyle = '#d6ff54'; g.fillRect(48, 1240, 624 * (lt / (list.length * CUT)), 5);
  }
  let previewList = null;
  async function preview() { previewList = await scenes(); drawAt(previewList, INTRO + CUT * .3); }
  const pickType = () => ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t));
  $('[data-make]', body).onclick = async () => {
    if (busy) return;
    const type = pickType();
    if (!cv.captureStream || !type) { toast('Telefonul nu poate crea video aici', 'Actualizează iOS sau deschide aplicația într-un browser recent.'); return; }
    busy = true; haptic(15);
    const btn = $('[data-make]', body); btn.disabled = true; $('[data-out]', body).innerHTML = '';
    const list = await scenes(); const T = total(list.length);
    await document.fonts?.load('800 44px Montserrat').catch(() => { });
    const ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
    const dest = ac.createMediaStreamDestination();
    const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000 }); const chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const prog = $('[data-prog]', body); prog.hidden = false;
    const t0a = ac.currentTime + .15; movieMusic(ac, dest, t0a, T);
    rec.start(250);
    const startAt = performance.now() + 150; let lastI = -1;
    const loop = () => {
      const t = Math.max(0, (performance.now() - startAt) / 1000);
      // clipurile pornesc când le vine rândul și se opresc după
      const i = t < INTRO ? -1 : Math.floor((t - INTRO) / CUT);
      if (i !== lastI) { list[lastI]?.v?.pause(); const v = list[i]?.v; if (v) { v.currentTime = Math.min(1, (v.duration || 2) / 4); v.play().catch(() => { }); } lastI = i; }
      drawAt(list, Math.min(t, T));
      $('i', prog).style.width = `${Math.min(100, t / T * 100)}%`; $('span', prog).textContent = `Se creează video-ul… ${Math.min(100, Math.round(t / T * 100))}%`;
      if (t < T && body.isConnected) raf = requestAnimationFrame(loop); else finish();
    };
    const finish = () => {
      list.forEach(f => f.v?.pause());
      rec.onstop = () => {
        ac.close(); prog.hidden = true; busy = false; btn.disabled = false;
        if (!body.isConnected) return;
        result = new Blob(chunks, { type: type.split(';')[0] });
        const ext = type.includes('mp4') ? 'mp4' : 'webm', url = URL.createObjectURL(result);
        $('[data-out]', body).innerHTML = `<video class="mv-result" src="${url}" controls playsinline></video>
          <div class="btn-row" style="margin-top:12px"><button class="btn" data-share>${icon('share', 18)}Distribuie</button><a class="btn ghost" href="${url}" download="${FESTIVAL.name.toLowerCase()}-aftermovie.${ext}">Salvează</a></div>
          <p class="mute" style="font-size:12px;margin-top:8px">${Math.round(T)} secunde · ${(result.size / 1048576).toFixed(1)} MB · ${ext.toUpperCase()}</p>`;
        $('[data-share]', body).onclick = async () => {
          const file = new File([result], `${FESTIVAL.name.toLowerCase()}-aftermovie.${ext}`, { type: result.type });
          if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { } }
          else toast('Folosește „Salvează”', 'Telefonul nu permite share direct pentru video aici.');
        };
        haptic([20, 40, 20]); toast('After-movie gata', 'Îl poți reda, salva sau distribui.');
        $('[data-out]', body).scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      rec.stop();
    };
    raf = requestAnimationFrame(loop);
  };
  logo.onload = () => preview(); preview();
}

// ============== CROWDPULSE ==============
function crowdPulse() {
  const t = now();
  const byGenre = Object.fromEntries(GENRES.map(g => [g, 0]));
  let total = 0;
  for (const s of SCHEDULE) {
    if (s.start > t) continue;
    const mid = Math.min(t, (s.start + s.end) / 2);
    const v = crowd(s.stage, mid) * stageById[s.stage].capacity * Math.min(1, (t - s.start) / (s.end - s.start));
    byGenre[artistById[s.artist].genre] += v; total += v;
  }
  const genres = Object.entries(byGenre).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const top = genres[0]?.[0] || 'hip-hop';
  const hours = Array.from({ length: 12 }, (_, i) => 17 + i);
  const body = openPage('CrowdPulse', `
    <p class="mute">Din prezența anonimă la scene, AI-ul vede ce gen ține publicul cel mai mult în fața scenei. Festivalul folosește asta ca să anunțe artiștii potriviți mai devreme și să vândă bilete din primul anunț.</p>
    <div class="section card"><h3 style="margin-bottom:12px">Afinitate pe gen muzical (azi)</h3><div class="bars">${genres.map(([g, v]) => `<div class="bar"><span>${g}</span><div class="track"><div class="fill" style="width:${(v / genres[0][1] * 100).toFixed(1)}%"></div></div><b>${(v / total * 100).toFixed(0)}%</b></div>`).join('')}</div></div>
    <div class="section card"><h3 style="margin-bottom:12px">Aglomerare pe scene și ore</h3>
      <div class="hm"><span></span>${hours.map(h => `<span style="text-align:center">${h % 24}</span>`).join('')}
      ${STAGES.map(s => `<span>${s.name}</span>${hours.map(h => { const c = crowd(s.id, h * 60 + 30); return `<i title="${s.name} ${h % 24}:30 · ${Math.round(c * 100)}%" style="background:color-mix(in srgb, ${s.color} ${Math.round(c * 100)}%, #1a1444)"></i>`; }).join('')}`).join('')}</div></div>
    <div class="section card" style="border-color:rgba(255,255,255,.3)"><h3>Recomandare pentru 2028</h3>
      <p style="margin-top:8px">Publicul stă cel mai mult la <b>${top}</b>. Un headliner ${top} anunțat primul ar aduce, estimat, <b>+${(18 + genres.length).toFixed(0)}%</b> bilete early-bird în prima săptămână.</p>
      <p class="mute" style="font-size:13px;margin-top:8px">Fanii de drum & bass vin din ${['UK', 'Belgia', 'Ungaria'].join(', ')}: anunță Tidewalker pe piețele externe ca să atragi turiști.</p></div>
    <div class="section card"><h3 style="margin-bottom:10px">Testează un anunț</h3>
      <div class="chips" style="flex-wrap:wrap">${GENRES.slice(0, 8).map(g => `<button class="chip" data-g="${g}">${g}</button>`).join('')}</div><p data-sim class="mute" style="margin-top:12px;font-size:14px">Alege un gen ca să vezi impactul estimat.</p></div>
    <p class="note section">Date agregate și anonime, doar de la cei care au acceptat CrowdPulse. Nicio poziție individuală nu ajunge la organizator.</p>`);
  $$('[data-g]', body).forEach(b => b.onclick = () => {
    $$('[data-g]', body).forEach(x => x.setAttribute('aria-pressed', x === b));
    const share = (byGenre[b.dataset.g] || 0) / (total || 1);
    const uplift = Math.round(6 + share * 70);
    $('[data-sim]', body).innerHTML = `Un headliner <b>${b.dataset.g}</b>: ~<b>${uplift}%</b> mai multe bilete în prima săptămână, ${share > .15 ? 'audiență deja fidelă' : 'public nou de atras'}; ${Math.round(8 + share * 40)}% din cumpărători estimați din afara țării.`;
  });
}
