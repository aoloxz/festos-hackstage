// Joacă: Liga Line-up, Quiz, Fit Check, Vânătoarea de comori, Cartonașe, After-movie, CrowdPulse.
import { ARTISTS, STAGES, SCHEDULE, QUIZ, FITS, TREASURES, GENRES, FESTIVAL } from './data.js';
import { state, save, now, fmt, crowd, playing, setProgress, artistById, stageById, route, notify, emit, activeTreasure, nextTreasure, huntJoined, huntZone } from './store.js';
import { chestSvg, replayChest } from './chest.js';
import { portrait, stageLogo, icon, artistPhoto } from './art.js';
import { $, $$, esc, openPage, closePage, openSheet, closeSheet, toast, haptic } from './ui.js';
import { on } from './store.js';
import * as N from './net.js';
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
function quiz() {
  const body = openPage('Quiz despre artiști', '');
  let i = 0, score = 0, timer = 0, raf = 0;
  const qs = [...QUIZ].sort(() => Math.random() - .5);
  const next = () => {
    cancelAnimationFrame(raf);
    if (i >= qs.length) {
      state.quiz.best = Math.max(state.quiz.best, score); save();
      body.innerHTML = `<div class="card enter-pop" style="text-align:center;padding:28px"><p class="mute">Scorul tău</p><div style="font:850 56px var(--display)">${score}</div><p class="mute">Cel mai bun: ${state.quiz.best}</p>
        <p style="margin:14px 0">${score >= 700 ? 'Ești în top 5% azi. Intri la extragerea pentru meet & greet.' : 'Mai încearcă: top 3 la finalul zilei primesc merch.'}</p>
        <button class="btn block" data-again>Joacă din nou</button></div>
        ${net.ok ? '<div class="section"><h3>Clasament quiz</h3><div data-lb></div></div>' : ''}`;
      if (net.ok && net.user) N.api('/api/scores', { method: 'POST', body: { quiz: score } }).catch(() => { }).finally(() => liveBoard($('[data-lb]', body), 'quiz'));
      else if (net.ok) liveBoard($('[data-lb]', body), 'quiz');
      $('[data-again]', body).onclick = () => { i = 0; score = 0; next(); };
      return;
    }
    const q = qs[i]; const t0 = performance.now(); const T = 12000;
    body.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><span class="pill">Întrebarea ${i + 1}/${qs.length}</span><b style="font-family:var(--display)">${score} p</b></div>
      <div class="timer"><i></i></div><h2 class="enter-pop" style="margin:22px 0 8px;font-size:24px">${q.q}</h2>
      ${q.a.map((a, k) => `<button class="opt" data-k="${k}">${a}</button>`).join('')}`;
    const bar = $('.timer i', body);
    const loop = () => { const k = 1 - (performance.now() - t0) / T; bar.style.transform = `scaleX(${Math.max(0, k)})`; if (k <= 0) { answer(-1); return; } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const answer = k => {
      cancelAnimationFrame(raf);
      const left = Math.max(0, T - (performance.now() - t0));
      $$('.opt', body).forEach(o => { o.disabled = true; if (+o.dataset.k === q.c) o.classList.add('right'); else if (+o.dataset.k === k) o.classList.add('wrong'); });
      if (k === q.c) { score += 60 + Math.round(left / T * 40); haptic(15); } else haptic([20, 30, 20]);
      i++; setTimeout(next, 900);
    };
    $$('.opt', body).forEach(o => o.onclick = () => answer(+o.dataset.k));
  };
  next();
}

// ============== FIT CHECK ==============
function fitArt(f) {
  return `<svg viewBox="0 0 160 205" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="fa${f.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${f.hue} 80% 55%)"/><stop offset="1" stop-color="hsl(${f.hue + 50} 70% 18%)"/></linearGradient></defs>
  <rect width="160" height="205" fill="url(#fa${f.id})"/><circle cx="80" cy="46" r="20" fill="#0b0820" opacity=".85"/><path d="M48 205l6-90c2-24 14-38 26-38s24 14 26 38l6 90z" fill="#0b0820" opacity=".85"/><path d="M54 110h52l-4 30H58z" fill="hsl(${f.hue + 180} 90% 70%)" opacity=".8"/><rect x="66" y="42" width="28" height="7" rx="3" fill="hsl(${f.hue + 120} 100% 70%)"/></svg>`;
}
function loadMyFits() { try { return JSON.parse(localStorage.getItem('festos.fits') || '[]'); } catch { return []; } }
function fitCheck() {
  const body = openPage('Fit Check', '');
  let remote = null; // fit-urile reale de pe server
  const online = () => net.ok && net.user;
  const load = async () => { if (!online()) return; try { remote = (await N.fits()).fits; draw(); } catch (e) { toast('Fit-urile live nu s-au încărcat', e.message); } };
  const off = onFits(() => load());
  const draw = () => {
    if (!body.isConnected) { off(); return; }
    const mine = online() ? [] : loadMyFits();
    const live = (remote || []).map(f => ({ ...f, img: N.media(f.img), remote: true }));
    const demo = [...FITS.map(f => ({ ...f, votes: f.votes + (state.fitVotes[f.id] ? 1 : 0) })), ...mine.map(m => ({ ...m, votes: m.votes + (state.fitVotes[m.id] ? 1 : 0), mine: true }))];
    const all = [...live.sort((a, b) => b.votes - a.votes), ...demo.sort((a, b) => b.votes - a.votes)]; // fit-urile reale primele
    body.innerHTML = `<p class="mute">Postează-ți ținuta, votează-le pe ale altora. Top 3 la 23:59 câștigă premii.</p>
      ${net.ok && !net.user ? '<p class="note section">Ca să postezi și să votezi live, intră mai întâi într-un grup din Social (îți alegi un nume).</p>' : ''}
      ${online() ? `<p class="mute section" style="font-size:12px"><span class="live-dot"></span>Live · ${live.length} ${live.length === 1 ? 'fit postat' : 'fit-uri postate'} de participanți, plus exemple demo</p>` : ''}
      <label class="btn block section" style="margin-bottom:16px">${icon('camera', 18)}Postează fit-ul meu<input type="file" accept="image/*" capture="user" hidden data-up></label>
      <div class="fits">${all.map((f, i) => `<div class="fit enter-pop" style="animation-delay:${i * 40}ms">${f.img ? `<img src="${f.img}" alt="Fit ${esc(f.user)}">` : fitArt(f)}${i < 3 ? `<span class="rank">${i + 1}</span>` : ''}
        <div class="meta"><span>@${esc(f.user)}${f.mine ? ' (tu)' : ''}${f.remote ? '' : ' · demo'}</span>${f.remote && f.mine ? `<span class="pill">${icon('heart', 12)}${f.votes}</span>` : `<button class="vote" data-vote="${f.id}" ${f.remote ? 'data-remote' : ''} aria-pressed="${f.remote ? f.voted : !!state.fitVotes[f.id]}">${icon('heart', 14, (f.remote ? f.voted : state.fitVotes[f.id]) ? 'fill="currentColor"' : '')}${f.votes}</button>`}</div>${f.remote && f.mine ? `<button class="del" data-del="${f.id}">Șterge</button>` : ''}</div>`).join('')}</div>
      <p class="note section">Moderare: pozele trec printr-un filtru automat și pot fi raportate. Le ștergi oricând; după festival dispar.</p>`;
    $$('[data-vote]', body).forEach(b => b.onclick = async () => {
      const id = b.dataset.vote; haptic(12);
      if (b.hasAttribute('data-remote')) { try { const r = await N.voteFit(id); const f = remote.find(x => x.id === id); Object.assign(f, r); draw(); } catch (e) { toast('Votul nu a mers', e.message); } return; }
      state.fitVotes[id] = !state.fitVotes[id]; save(); draw();
    });
    $$('[data-del]', body).forEach(b => b.onclick = async () => { if (!confirm('Ștergi fit-ul?')) return; try { await N.deleteFit(b.dataset.del); await load(); } catch (e) { toast('Nu a mers', e.message); } });
    $('[data-up]', body).onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      const img = await downscale(file, 520);
      if (online()) {
        try { await N.postFit(img); toast('Fit postat!', 'Toți participanții îl pot vota acum.'); await load(); } catch (err) { toast('Nu s-a putut posta', err.message); }
        return;
      }
      const mine = loadMyFits(); mine.unshift({ id: 'me' + Date.now(), user: 'tu', votes: 0, img });
      localStorage.setItem('festos.fits', JSON.stringify(mine.slice(0, 3)));
      toast('Fit postat!', 'Salvat pe telefon (mod demo, fără server).'); draw();
    };
  };
  draw(); load();
}
// actualizări live când altcineva postează/votează
function onFits(fn) { let t = 0; return on('net:fits', () => { clearTimeout(t); t = setTimeout(fn, 400); }); }
function downscale(file, max) {
  return new Promise(res => {
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .8)); };
    im.src = url;
  });
}

// ============== VÂNĂTOAREA DE COMORI ==============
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
  if (!huntJoined()) return huntJoin(ctx);
  const tr = activeTreasure();
  const H = state.hunt;
  const found = TREASURES.filter(t => H.found.includes(t.id));
  let warmth = '';
  if (tr) {
    const dd = Math.hypot(tr.x - state.me.x, tr.y - state.me.y) * 0.9;
    warmth = dd < 90 ? 'Fierbinte! E chiar lângă tine.' : dd < 220 ? 'Cald. Ești aproape.' : dd < 450 ? 'Călduț.' : 'Rece. E departe.';
  }
  const left = TREASURES.filter(t => !H.found.includes(t.id) && !(H.skipped || []).includes(t.id)).length;
  const body = openPage('Vânătoarea de comori', `
    <div class="th-hero" data-chest title="Atinge ca să deschizi din nou">${chestSvg('open')}</div>
    ${tr ? `<div class="card th-riddle enter-pop">
      <p class="mute" style="font-size:13px">Ghicitoarea ${TREASURES.indexOf(tr) + 1} din ${TREASURES.length}</p>
      <h2 style="margin:8px 0 12px;font-size:20px;line-height:1.3">„${tr.riddle}”</h2>
      <div class="row"><span class="pill" style="color:#ffd36b">${warmth}</span></div>
      <p class="mute" style="font-size:13px;margin-top:10px">Premiu: ${tr.prize}</p>
      <div class="btn-row" style="margin-top:14px"><button class="btn small" data-zone>${icon('map', 16)}Arată zona</button><button class="btn small ghost" data-go>${icon('route', 16)}Mergi acolo</button></div>
      <button class="th-skip" data-skip ${H.skipUsed || left < 2 ? 'disabled' : ''}>${H.skipUsed ? 'Ai folosit deja săritura peste o ghicitoare' : left < 2 ? 'E ultima ghicitoare: nu mai poți sări' : 'Sari peste ghicitoare · o singură dată'}</button></div>`
      : `<div class="card th-riddle">${found.length ? 'Ai terminat ghicitorile de azi. Revino mâine pentru altele noi.' : 'Nu mai ai ghicitori azi. Revino mâine.'}</div>`}
    <div class="section"><h3 style="margin-bottom:8px">Comori găsite</h3>${found.length ? found.map(t => `<div class="card row" style="margin-bottom:10px">${qr(t.id)}<div class="grow"><b>${t.prize}</b><p class="mute" style="font-size:13px;margin-top:6px">Arată codul la Merch Store ca să-ți ridici premiul.</p></div></div>`).join('') : '<p class="mute">Încă nimic. Ghicitorile vin ca notificări în timpul festivalului.</p>'}</div>
    <p class="note">Locul exact nu apare pe hartă: vezi doar o zonă aproximativă. Comoara se deblochează când ajungi fizic acolo (GPS).</p>
    <button class="th-leave" data-leave>Renunț la joc</button>`);
  const hero = $('[data-chest]', body);
  hero.onclick = () => replayChest(hero.querySelector('svg'));
  const z = tr && huntZone(tr);
  $('[data-zone]', body)?.addEventListener('click', () => { closePage(); ctx.goMap({ focus: z, layer: 'hunt' }); });
  // navigare reală spre zona aproximativă (nu spre punctul exact, care rămâne secret)
  $('[data-go]', body)?.addEventListener('click', () => { closePage(); ctx.goMap({ routeTo: z, color: '#FFD36B', layer: 'hunt', dest: { name: 'Zona comorii', sub: 'vânătoarea de comori' } }); });
  $('[data-skip]', body)?.addEventListener('click', () => {
    const sh = openSheet(`<h2>Sari peste ghicitoare?</h2>
      <p class="mute" style="margin:8px 0 16px">Poți face asta o singură dată pe tot festivalul. Premiul acestei ghicitori (${tr.prize}) nu mai poate fi câștigat; treci direct la următoarea.</p>
      <div class="btn-row"><button class="btn" data-yes>Da, sari peste</button><button class="btn ghost" data-no>Rămân la ea</button></div>`);
    sh.querySelector('[data-no]').onclick = closeSheet;
    sh.querySelector('[data-yes]').onclick = () => {
      H.skipped = [...(H.skipped || []), tr.id]; H.skipUsed = true;
      const nx = nextTreasure(); H.active = nx?.id || null; save(); emit('hunt');
      closeSheet(); haptic(15);
      if (nx) notify('Ghicitoare nouă 🗝️', nx.riddle, { tag: 'hunt' });
      hunt(ctx);
    };
  });
  $('[data-leave]', body).addEventListener('click', () => {
    const sh = openSheet(`<h2>Renunți la vânătoare?</h2><p class="mute" style="margin:8px 0 16px">Zona comorii dispare de pe hartă și nu mai primești ghicitori. Comorile deja găsite și codurile lor rămân. Poți reveni oricând.</p>
      <div class="btn-row"><button class="btn danger" data-yes>Renunț</button><button class="btn ghost" data-no>Continui</button></div>`);
    sh.querySelector('[data-no]').onclick = closeSheet;
    sh.querySelector('[data-yes]').onclick = () => { H.joined = false; save(); emit('hunt'); closeSheet(); closePage(); toast('Ai ieșit din joc', 'Zona comorii nu mai apare pe hartă.'); };
  });
}
// Prima intrare: întrebăm dacă vrei să participi și ce poți câștiga
function huntJoin(ctx) {
  const body = openPage('Vânătoarea de comori', `
    <div class="th-join">
      <div class="th-hero">${chestSvg('teaser')}</div>
      <h2>Vrei să participi?</h2>
      <p class="lead">Primești ghicitori care te poartă prin tot festivalul. Fiecare comoară găsită îți aduce un <b>premiu sau un cadou</b>.</p>
      <div class="th-prizes">${TREASURES.map((t, i) => `<div class="th-prize"><span class="gi">${icon('gift', 18)}</span><div class="grow"><b>${t.prize}</b><p class="mute" style="font-size:12px">Comoara ${i + 1}</p></div></div>`).join('')}</div>
      <p class="mute" style="font-size:12.5px;text-align:center;margin-bottom:14px">Pe hartă vezi doar o zonă aproximativă; comoara se deblochează când ajungi acolo. Poți renunța oricând.</p>
      <button class="btn block" data-join>${icon('sparkles', 18)}Particip</button>
      <button class="btn ghost block" style="margin-top:10px" data-no>Nu acum</button>
    </div>`);
  $('[data-no]', body).onclick = closePage;
  $('[data-join]', body).onclick = () => {
    const H = state.hunt; H.joined = true;
    if (!activeTreasure()) H.active = nextTreasure()?.id || null;
    save(); emit('hunt'); haptic([20, 30, 40]);
    const tr = activeTreasure();
    if (tr) setTimeout(() => notify('Prima ghicitoare 🗝️', tr.riddle, { tag: 'hunt' }), 900);
    hunt(ctx);
  };
}
export function onMove() {
  const tr = activeTreasure(); if (!tr) return; // nimic dacă nu participi
  if (Math.hypot(tr.x - state.me.x, tr.y - state.me.y) < 60) {
    state.hunt.found.push(tr.id);
    const nx = nextTreasure();
    state.hunt.active = nx?.id || null; save(); emit('hunt');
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
    body.innerHTML = `<p class="mute">Primești cartonașul doar dacă ai fost la set. Tot setul = rar. După ora 2 = legendar. Le schimbi cu prietenii prin Bluetooth.</p>
      <div class="section row" style="gap:10px"><span class="pill">${state.cards.length}/${ARTISTS.length}</span><span class="pill" style="color:var(--sky)">${state.cards.filter(c => c.rarity === 'rare').length} rare</span><span class="pill" style="color:var(--amber)">${state.cards.filter(c => c.rarity === 'legend').length} legendare</span></div>
      <div class="btn-row section"><button class="btn small" data-trade>${icon('bt', 16)}Schimbă cu cineva</button><button class="btn small ghost" data-demo>Demo: am fost la set</button></div>
      <div class="cards section">${ARTISTS.map(a => { const r = have[a.id]; return `<div class="tcard ${r ? (r === 'legend' ? 'legend' : r === 'rare' ? 'rare' : '') : 'locked'} ${flip === a.id ? 'flip-in' : ''}"><div class="face">${portrait(a)}</div>${r ? `<span class="rar">${RAR[r]}</span><span class="nm">${a.name}</span>` : ''}</div>`; }).join('')}</div>`;
    $('[data-demo]', body).onclick = () => {
      const t = now();
      const live = STAGES.map(s => playing(s.id, t)).filter(Boolean);
      const pick = live.find(s => !have[s.artist]) || live[0];
      if (!pick) { toast('Nimeni nu cântă acum', 'Mută ceasul demo din Social → Permisiuni și date.'); return; }
      const rarity = t >= 26 * 60 ? 'legend' : setProgress(pick, t) > .5 ? 'rare' : 'common';
      if (!award(pick.artist, rarity)) award(pick.artist, rarity === 'common' ? 'rare' : 'legend');
      draw(pick.artist);
    };
    $('[data-trade]', body).onclick = () => trade(() => draw());
  };
  draw();
}
function trade(done) {
  const people = N.others();
  if (net.ok && people.length) return tradeLive(people, done);
  return tradeDemo(done);
}
// schimb real: trimiți unul dintre cartonașele tale unui prieten din grup; îl primește instant
function tradeLive(people, done) {
  if (!state.cards.length) { toast('Nu ai cartonașe încă', 'Mergi la un set (sau apasă „Demo: am fost la set”).'); return; }
  let to = people[0].id;
  const sh = openSheet(`<h2>Trimite un cartonaș</h2><p class="mute" style="margin:6px 0 12px">Alege prietenul, apoi cartonașul. Îl primește instant în aplicație și iese din colecția ta.</p>
    <div class="chips" style="flex-wrap:wrap;margin-bottom:12px">${people.map((p, i) => `<button class="chip" data-to="${p.id}" aria-pressed="${i === 0}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</button>`).join('')}</div>
    <div class="cards">${state.cards.map((c, i) => { const a = artistById[c.artist]; return `<button class="tcard ${c.rarity === 'legend' ? 'legend' : c.rarity === 'rare' ? 'rare' : ''}" data-give="${i}"><div class="face">${portrait(a)}</div><span class="rar">${RAR[c.rarity]}</span><span class="nm">${a.name}</span></button>`; }).join('')}</div>`);
  $$('[data-to]', sh).forEach(b => b.onclick = () => { to = b.dataset.to; $$('[data-to]', sh).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $$('[data-give]', sh).forEach(b => b.onclick = async () => {
    const c = state.cards[+b.dataset.give];
    try {
      await N.sendCard(to, c);
      state.cards.splice(state.cards.indexOf(c), 1); save(); closeSheet(); haptic(20);
      toast('Cartonaș trimis', `${artistById[c.artist].name} a plecat la ${people.find(p => p.id === to)?.name}.`); done();
    } catch (e) { toast('Nu a mers', e.message); }
  });
}
// primești un cartonaș de la un prieten
on('net:card', d => {
  const a = artistById[d?.card?.artist]; if (!a) return;
  const ex = state.cards.find(c => c.artist === a.id); const order = ['common', 'rare', 'legend'];
  if (!ex) state.cards.push({ artist: a.id, rarity: d.card.rarity, at: Date.now(), traded: true });
  else if (order.indexOf(d.card.rarity) > order.indexOf(ex.rarity)) ex.rarity = d.card.rarity;
  save();
  notify(`${d.from.name} ți-a trimis un cartonaș`, `${a.name} · ${RAR[d.card.rarity]}`, { tag: 'card' });
});
function tradeDemo(done) {
  const sh = openSheet(`<h2>Schimb de cartonașe</h2><p class="mute" style="margin:6px 0 16px">Ține telefoanele aproape. Căutăm prieteni în apropiere…</p>
    <div style="position:relative;height:180px;display:grid;place-items:center">${[0, 1, 2].map(i => `<span style="position:absolute;width:160px;height:160px;border-radius:50%;border:2px solid var(--violet);animation:pulse 2.4s ${i * .8}s var(--out) infinite;opacity:0"></span>`).join('')}<span style="width:64px;height:64px;border-radius:50%;background:var(--grad);display:grid;place-items:center">${icon('bt', 28)}</span></div>
    <div data-found></div>`);
  setTimeout(() => {
    const missing = ARTISTS.filter(a => !state.cards.find(c => c.artist === a.id));
    const give = missing[Math.floor(Math.random() * missing.length)];
    const f = $('[data-found]', sh); if (!f || !give) return;
    f.innerHTML = `<div class="card row enter-pop"><span class="avatar round" style="display:grid;place-items:center;background:#22D3EE33;color:#22D3EE;font:800 18px var(--display)">R</span><div class="grow"><b>Radu</b> îți oferă<br><span class="mute">${give.name} · Comun</span></div><button class="btn small" data-acc>Acceptă</button></div>
      <p class="note" style="margin-top:12px">În aplicația iOS schimbul merge real prin Bluetooth/Wi-Fi direct (MultipeerConnectivity). În browser e simulat.</p>`;
    $('[data-acc]', f).onclick = () => { state.cards.push({ artist: give.id, rarity: 'common', at: Date.now(), traded: true }); save(); closeSheet(); toast('Schimb reușit', `${give.name} e acum în colecția ta.`); done(); };
  }, 1800);
}

// ============== AFTER-MOVIE ==============
function movie() {
  const media = [];
  const body = openPage('After-movie', `
    <p class="mute">Adaugă poze și clipuri din festival. Le montăm pe ritm, cu scenele și orele, într-un video vertical de împărtășit.</p>
    <div class="btn-row section"><label class="btn small">${icon('camera', 16)}Adaugă din galerie<input type="file" accept="image/*,video/*" multiple hidden data-in></label><button class="btn small ghost" data-make>Generează montajul</button></div>
    <div class="thumbs" data-th></div>
    <div class="movie section"><canvas width="720" height="1280"></canvas></div>
    <div class="btn-row section"><button class="btn small ghost" data-play>${icon('film', 16)}Redă</button><button class="btn small ghost" data-rec>Salvează video</button></div>
    <p class="note">Fără poze proprii, montajul folosește artiștii la care ai fost. Totul se generează pe telefon; nimic nu se încarcă pe server.</p>`, { onClose: () => cancelAnimationFrame(raf) });
  const cv = $('canvas', body), g = cv.getContext('2d');
  let raf = 0, frames = [];
  $('[data-in]', body).onchange = e => {
    for (const f of e.target.files) {
      const url = URL.createObjectURL(f);
      if (f.type.startsWith('video')) { const v = document.createElement('video'); v.src = url; v.muted = true; v.playsInline = true; v.loop = true; media.push({ v }); $('[data-th]', body).appendChild(v); }
      else { const im = new Image(); im.src = url; media.push({ im }); $('[data-th]', body).appendChild(im.cloneNode()); }
    }
    toast('Adăugat', `${media.length} amintiri în montaj.`);
  };
  async function build() {
    frames = [];
    if (media.length) frames = media.map((m, i) => ({ ...m, cap: `${STAGES.map(s => s.name)[i % 5]} · ${fmt(20 * 60 + i * 37)}` }));
    else {
      const seen = state.cards.length ? state.cards.map(c => artistById[c.artist]) : ARTISTS.filter(a => a.tier === 'headliner');
      for (const a of seen.slice(0, 6)) {
        // poza artistului (o imagine SVG cu <image> extern nu s-ar desena pe canvas)
        const im = new Image(); im.src = artistPhoto(a.id) || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(portrait(a).replace('<svg ', '<svg width="720" height="720" '));
        await im.decode().catch(() => { });
        frames.push({ im, cap: `${a.name} · ${stageById[a.stage].name}` });
      }
    }
  }
  const D = 2200, X = 500;
  function drawAt(t) {
    const total = frames.length * D + 2 * D;
    g.fillStyle = '#000'; g.fillRect(0, 0, 720, 1280);
    if (t < D || t > total - D) { // titlu / final
      const k = t < D ? t / D : (total - t) / D;
      const gr = g.createLinearGradient(0, 0, 720, 1280); gr.addColorStop(0, '#1c1c1e'); gr.addColorStop(1, '#000');
      g.globalAlpha = Math.min(1, k * 2); g.fillStyle = gr; g.fillRect(0, 0, 720, 1280);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '800 84px Montserrat, sans-serif';
      g.fillText(t < D ? FESTIVAL.name : 'Ne vedem', 360, 600); g.font = '700 54px Montserrat, sans-serif'; g.fillText(t < D ? '2027 · amintirile mele' : 'la anul! · FestOS', 360, 690);
      g.globalAlpha = 1; return;
    }
    const lt = t - D, i = Math.floor(lt / D), p = (lt % D) / D;
    const draw = (f, alpha, pp) => {
      if (!f) return;
      const src = f.v || f.im; const sw = f.v ? f.v.videoWidth : f.im.naturalWidth, sh = f.v ? f.v.videoHeight : f.im.naturalHeight;
      if (!sw) return;
      const z = 1.08 + pp * 0.12; const sc = Math.max(720 / sw, 1280 / sh) * z;
      g.globalAlpha = alpha; g.drawImage(src, 360 - sw * sc / 2 + (pp - .5) * 40, 640 - sh * sc / 2, sw * sc, sh * sc); g.globalAlpha = 1;
    };
    draw(frames[i], 1, p);
    if (lt % D > D - X && frames[i + 1]) draw(frames[i + 1], (lt % D - (D - X)) / X, 0);
    const grd = g.createLinearGradient(0, 900, 0, 1280); grd.addColorStop(0, 'rgba(7,5,26,0)'); grd.addColorStop(1, 'rgba(7,5,26,.9)');
    g.fillStyle = grd; g.fillRect(0, 900, 720, 380);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '800 46px Montserrat, sans-serif'; g.fillText(frames[i]?.cap || '', 48, 1200);
    // beat flash
    const beat = (t / 470) % 1; if (beat < .08) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, 720, 1280); }
  }
  function playIt(onEnd) {
    cancelAnimationFrame(raf);
    frames.forEach(f => f.v?.play());
    const t0 = performance.now(), total = frames.length * D + 2 * D;
    const loop = () => { const t = performance.now() - t0; drawAt(Math.min(t, total)); if (t < total) raf = requestAnimationFrame(loop); else { frames.forEach(f => f.v?.pause()); onEnd?.(); } };
    raf = requestAnimationFrame(loop);
  }
  $('[data-make]', body).onclick = async () => { await build(); playIt(); haptic(15); };
  $('[data-play]', body).onclick = async () => { if (!frames.length) await build(); playIt(); };
  $('[data-rec]', body).onclick = async () => {
    if (!frames.length) await build();
    if (!cv.captureStream || !window.MediaRecorder) { toast('Browserul nu poate salva video', 'Folosește aplicația iOS sau un browser recent.'); return; }
    const type = MediaRecorder.isTypeSupported('video/mp4') ? 'video/mp4' : 'video/webm';
    const rec = new MediaRecorder(cv.captureStream(30), { mimeType: type }); const chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(chunks, { type })); a.download = `nova-shore-aftermovie.${type.includes('mp4') ? 'mp4' : 'webm'}`; a.click(); toast('After-movie salvat', 'Îl găsești în descărcări.'); };
    rec.start(); toast('Se înregistrează…', 'Durează cât montajul.');
    playIt(() => rec.stop());
  };
  build().then(() => drawAt(D * 1.5));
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
    <div class="section card"><h3 style="margin-bottom:10px">Simulează un anunț</h3>
      <div class="chips" style="flex-wrap:wrap">${GENRES.slice(0, 8).map(g => `<button class="chip" data-g="${g}">${g}</button>`).join('')}</div><p data-sim class="mute" style="margin-top:12px;font-size:14px">Alege un gen ca să vezi impactul estimat.</p></div>
    <p class="note section">Date agregate și anonime, doar de la cei care au acceptat CrowdPulse. Nicio poziție individuală nu ajunge la organizator.</p>`);
  $$('[data-g]', body).forEach(b => b.onclick = () => {
    $$('[data-g]', body).forEach(x => x.setAttribute('aria-pressed', x === b));
    const share = (byGenre[b.dataset.g] || 0) / (total || 1);
    const uplift = Math.round(6 + share * 70);
    $('[data-sim]', body).innerHTML = `Un headliner <b>${b.dataset.g}</b>: ~<b>${uplift}%</b> mai multe bilete în prima săptămână, ${share > .15 ? 'audiență deja fidelă' : 'public nou de atras'}; ${Math.round(8 + share * 40)}% din cumpărători estimați din afara țării.`;
  });
}
