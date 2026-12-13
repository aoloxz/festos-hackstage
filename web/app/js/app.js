// FestOS PWA — punctul de intrare.
import { STAGES, POIS, POI_TYPES, SCHEDULE, ARTISTS, TREASURES, FESTIVAL } from './data.js';
import {
  state, save, on, emit, now, fmt, playing, upNext, setProgress, crowd, people, queue, queueLevel, QUEUE_OK, reportQueue,
  friends, route, bestMeetingPoint, setMe, startGps, stopGps, notify, nearest, stageById, artistById, setClock,
  friendFresh, friendsShown,
} from './store.js';
import { renderHeat } from './heatmap.js';
import { portrait, stageLogo, icon, GAMES, logoUrl, artistPhoto } from './art.js';
import { initHub, openHub, openProfile, hubOpen, openWallet, openTicket, openTopUp, openSend, festAccount, sessionExpired, needsVerify } from './hub.js';
import { $, $$, esc, openSheet, closeSheet, openPage, closePage, toast, haptic } from './ui.js';
import { createMap2D } from './map2d.js';
import { openMenu, hasMenu, openOrder, activeOrders, orderStatus, tickOrders, initOrders } from './menu.js';
import { openSearch, initSearch } from './search.js';
import { setlistsFor, fmtDate } from './setlists.js';
import * as Nav from './nav.js';
import * as play from './play.js';
import * as F from './fotd.js';
import * as N from './net.js';
import { initSocial, renderSocial, artistSocial, updateBadges, syncArtists, openConversation, ava as sxAva } from './social.js';
const { net } = N;

const TABS = [
  { id: 'home', label: 'Acasă', icon: 'home' },
  { id: 'lineup', label: 'Line-up', icon: 'lineup' },
  { id: 'map', label: 'Hartă', icon: 'map' },
  { id: 'squad', label: 'Social', icon: 'squad' },
  { id: 'play', label: 'Joacă', icon: 'play' },
];
let current = null;

// ======================= tab bar =======================
const tabbar = $('.tabbar');
tabbar.insertAdjacentHTML('beforeend', TABS.map(t => `<button class="tab" data-tab="${t.id}">${icon(t.icon, 23)}<span>${t.label}</span></button>`).join(''));
const ind = $('.tab-ind');
function placeIndicator() {
  const b = $(`.tab[data-tab="${current}"]`);
  ind.style.width = `${b.offsetWidth}px`;
  ind.style.transform = `translateX(${b.offsetLeft - 8}px)`;
}
$$('.tab').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));
addEventListener('resize', placeIndicator);

export function go(tab) {
  if (tab === current && tab !== 'map') { $(`#${tab}`).scrollTo({ top: 0, behavior: 'smooth' }); return; }
  current = tab;
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === tab));
  $$('.tab').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  placeIndicator();
  haptic(6);
  if (tab === 'map') { ensureMap(); mapView === '3d' ? map3d?.start() : null; } else map3d?.stop();
  if (tab === 'home') renderHome(); else heroRun(false);
  if (tab === 'squad') renderSquad();
  if (tab === 'lineup') renderLineup();
  if (tab === 'play') renderPlay();
  history.replaceState(null, '', `#${tab}`);
}

const topbar = (extra = '') => `<div class="topbar"><span class="brand-lock" role="button" tabindex="0" aria-label="Festivalurile mele (FestOS)"><img class="brand vyra" src="${logoUrl('vyra')}" alt="VYRA"><span>powered by<b>FestOS</b></span></span><div class="row" style="gap:8px">${extra}<span class="clock" title="Ora festivalului"><i></i><span data-clock>${fmt(now())}</span></span></div></div>`;

// ======================= ACASĂ =======================
function heatIndex() {
  const h = (now() % 1440) / 60;
  return Math.round(24 + 9 * Math.max(0, Math.sin(((h - 9) / 24) * Math.PI * 2 * 0.9)));
}
// „Pleacă la 22:51”: ora la care trebuie să pornești ca să prinzi începutul (mers + 3 min rezervă)
function leaveAt(slot) { const st = stageById[slot.stage]; return slot.start - route([state.me.x, state.me.y], [st.x, st.y]).minutes - 3; }
function leaveLabel(slot, t) { const l = leaveAt(slot); return l <= t ? 'pleacă acum' : l - t < 90 ? `pleacă la ${fmt(l)}` : `în ${Math.round(slot.start - t)} min`; }
// hero-ul de pe Acasă: fotografia artistului live, cross-fade între scenele live, mișcare lentă (Ken Burns)
function photoHero(root) {
  const layers = [0, 1].map(() => { const d = document.createElement('div'); d.className = 'hm-layer'; d.innerHTML = '<img class="hm-blur" alt=""><img class="hm-sharp" alt="">'; root.appendChild(d); return d; });
  let cur = 0, src = '';
  return {
    setPhoto(next) {
      if (!next || next === src) return; src = next;
      const l = layers[cur ^ 1], imgs = l.querySelectorAll('img');
      const show = () => { if (src !== next) return; layers[cur].classList.remove('on'); l.classList.remove('on'); void l.offsetWidth; l.classList.add('on'); cur ^= 1; };
      imgs.forEach(i => i.src = next);
      imgs[1].decode ? imgs[1].decode().then(show, show) : (imgs[1].onload = show);
    },
    setColors(c) { root.style.setProperty('--h1', c[0]); root.style.setProperty('--h2', c[1]); },
    start() { root.classList.remove('paused'); }, stop() { root.classList.add('paused'); },
  };
}
let heroShow = null, heroIdx = 0, heroTimer = 0;
function heroSets(t) {
  const live = STAGES.map(s => ({ s, slot: playing(s.id, t), live: true })).filter(x => x.slot);
  if (live.length) return live.sort((a, b) => (artistById[b.slot.artist].tier === 'headliner') - (artistById[a.slot.artist].tier === 'headliner'));
  const next = SCHEDULE.filter(s => s.start > t).sort((a, b) => a.start - b.start).slice(0, 3);
  if (next.length) return next.map(slot => ({ s: stageById[slot.stage], slot, live: false }));
  // după închidere: capetele de afiș de mâine, cu poza lor (hero-ul nu rămâne niciodată gol)
  return SCHEDULE.filter(x => artistById[x.artist].tier === 'headliner').sort((a, b) => b.start - a.start).slice(0, 3)
    .map(slot => ({ s: stageById[slot.stage], slot, live: false, tomorrow: true }));
}
function heroCopy(t) {
  const sets = heroSets(t);
  if (!sets.length) return '';
  const { s, slot, live, tomorrow } = sets[heroIdx % sets.length], a = artistById[slot.artist];
  return `<div class="hero-kick">${live ? '<span class="live-dot"></span>Live acum' : tomorrow ? `${slot.start >= 1440 ? "Mâine noapte" : "Mâine"} la ${fmt(slot.start)}` : `Urmează la ${fmt(slot.start)}`}<span class="hk-stage">${stageLogo(s, 52)}</span></div>
    <h1 class="hero-name" style="--hn:${Math.max(0.55, Math.min(1, 5.6 / Math.max(...a.name.split(' ').map(w => w.length))))}">${esc(a.name)}</h1>
    ${tomorrow && heroIdx % sets.length === 0 ? `<p class="hero-closed">Scenele s-au închis pentru azi. Mâine primul set începe la ${fmt(Math.min(...SCHEDULE.map(x => x.start)))}.</p>` : ''}
    <p class="hero-sub">${s.name} · ${live ? `până la ${fmt(slot.end)} · ${(people(s.id, t) / 1000).toFixed(1).replace('.', ',')}k oameni` : `${a.genre}`}</p>
    <div class="hero-cta"><button class="btn" data-hero-go="${s.id}">${icon('route', 18)}Du-mă acolo</button><button class="glass-btn" data-artist="${a.id}" aria-label="Despre ${esc(a.name)}">${icon('arrowUR', 20)}</button></div>
    ${sets.length > 1 ? `<div class="hero-dots">${sets.map((_, i) => `<button data-hero-i="${i}" aria-label="Scena ${i + 1}" aria-current="${i === heroIdx % sets.length}"><i style="animation-duration:${HERO_MS}ms"></i></button>`).join('')}</div>` : ''}`;
}
const HERO_MS = 8000;
function heroUpdate({ swap = false } = {}) {
  const el = $('#home [data-hero-copy]'); if (!el) return;
  const t = now(), sets = heroSets(t);
  const cur = sets[heroIdx % (sets.length || 1)];
  const apply = () => {
    el.innerHTML = heroCopy(t);
    bindCommon(el);
    $$('[data-hero-go]', el).forEach(b => b.onclick = () => { const st = stageById[b.dataset.heroGo]; goMap({ routeTo: [st.x, st.y], color: st.color, dest: { name: st.name, sub: 'Scenă' } }); });
    $$('[data-hero-i]', el).forEach(b => b.onclick = () => { heroIdx = +b.dataset.heroI; heroUpdate({ swap: true }); heroLoop(); });
  };
  if (cur && heroShow) { heroShow.setPhoto(artistPhoto(cur.slot.artist, true)); heroShow.setColors([cur.s.color, cur.s.color2, '#ffffff']); }
  if (swap) { el.classList.add('swap'); setTimeout(() => { apply(); el.classList.remove('swap'); }, 260); } else apply();
}
function heroLoop() { clearInterval(heroTimer); heroTimer = setInterval(() => { if (current !== 'home' || document.hidden) return; heroIdx++; heroUpdate({ swap: true }); }, HERO_MS); }
function heroRun(on) { if (!heroShow) return; on && current === 'home' && !hubOpen() && !document.hidden ? heroShow.start() : heroShow.stop(); }
document.addEventListener('visibilitychange', () => heroRun(!document.hidden));

function renderHome() {
  const el = $('#home');
  const t = now();
  if (!$('.home-hero', el)) {
    el.innerHTML = `<div class="home-hero"><div class="hero-media" aria-hidden="true"></div>
      <div class="hero-top" data-hero-top></div><div class="hero-copy" data-hero-copy></div></div>
      <div data-home-body></div>`;
    heroShow = photoHero($('.hero-media', el));
    heroLoop();
  }
  $('[data-hero-top]', el).innerHTML = topbar(`<button class="sos-mini" data-act="sos">${icon('sos', 15)}SOS</button>`);
  bindCommon($('[data-hero-top]', el)); bindBrand($('[data-hero-top]', el));
  heroUpdate();
  heroRun(true);

  const live = STAGES.map(s => ({ s, slot: playing(s.id, t) })).filter(x => x.slot);
  const temp = heatIndex();
  const water = nearest('water');
  const sinceWater = state.lastWaterAt ? Math.round((Date.now() - state.lastWaterAt) / 60000) : null;
  const shortQ = POIS.filter(p => p.q != null && p.type !== 'gate').map(p => ({ p, q: queue(p, t) })).sort((a, b) => a.q.min - b.q.min).slice(0, 3);
  const myNext = SCHEDULE.filter(s => state.favorites.includes(s.artist) && s.end > t).slice(0, 3);
  const fa = festAccount();
  const body = $('[data-home-body]', el);
  body.innerHTML = `
    <div data-fotd-home>${F.heroHtml(F.cached()?.current, { cls: 'home' })}</div>
    <div class="wallet-strip">
      <button class="ws-main" data-wallet>${state.account?.photo || fa.photo ? `<img class="ava sm" src="${fa.photo || state.account.photo}" alt="">` : `<span class="ws-ic">${icon('wallet', 20)}</span>`}<span class="grow"><small>Sold brățară</small><b>${fa.balance.toLocaleString('ro-RO')} lei</b></span></button>
      <button class="ws-btn" data-topup aria-label="Încarcă soldul">${icon('plus', 20)}<span>Încarcă</span></button>
      <button class="ws-btn" data-ticket aria-label="Biletul meu">${icon('ticket', 20)}<span>Bilet</span></button>
    </div>

    <div class="section">
      <div class="section-head"><h2>Acum pe scene</h2><button data-go="map">Vezi pe hartă</button></div>
      <div class="np-rail">${live.map(({ s, slot }) => {
        const a = artistById[slot.artist];
        return `<button class="np2" data-stage="${s.id}" style="--sc:${s.color}">
          <span class="np2-bg"><img src="${artistPhoto(a.id, true) || ''}" alt="" loading="lazy"></span>
          <span class="np2-stage">${stageLogo(s, 54)}</span>
          <span class="np2-meta"><span class="pill live">LIVE · ${fmt(slot.end)}</span><b>${esc(a.name)}</b>
          <span class="progress"><i data-prog="${slot.id}" style="width:${setProgress(slot, t) * 100}%"></i></span></span>
          <span class="np2-go">${icon('arrowUR', 20)}</span>
        </button>`;
      }).join('') || `<div class="card">${SCHEDULE.some(x => x.start > t) ? 'Scenele sunt în pauză. Următorul set începe la ' + fmt(Math.min(...SCHEDULE.filter(x => x.start > t).map(x => x.start))) + '.' : 'Scenele s-au închis pentru azi. Ne vedem mâine de la ' + fmt(Math.min(...SCHEDULE.map(x => x.start))) + '.'}</div>`}</div>
    </div>

    ${activeOrders().map(o => { const st = orderStatus(o); return `<div class="section card order-card${st.k === 'ready' ? ' ready' : ''}" data-order="${o.id}" role="button"><span class="oc-code">#${o.code}</span><div class="grow"><h3>${st.k === 'ready' ? 'Comanda ta e gata' : 'Comanda ta se prepară'}</h3><p class="mute" style="font-size:13px">${o.poiName} · ghișeul Pre-order</p><div class="progress"><i style="width:${st.p * 100}%"></i></div></div>${icon('chev', 18)}</div>`; }).join('')}

    <div class="section">
      <div class="section-head"><h2>Planul meu</h2><button data-go="lineup">Line-up</button></div>
      <div class="plan-rail">${myNext.map(s => { const a = artistById[s.artist]; const st = stageById[s.stage]; const isLive = s.start <= t; return `<button class="plan-card" data-artist="${a.id}"><img src="${artistPhoto(a.id) || ''}" alt="" loading="lazy"><span class="pc-time">${fmt(s.start)}</span><b>${esc(a.name)}</b><small>${st.name}</small>${isLive ? '<span class="pill live">LIVE</span>' : `<span class="pill">${leaveLabel(s, t)}</span>`}</button>`; }).join('') || '<p class="mute">Adaugă artiști la favorite din Line-up și îi vezi aici.</p>'}</div>
    </div>

    <div class="section card alert">
      <div class="row"><div class="grow"><p class="mute" style="font-size:13px">Siguranță · hidratare</p>
        <div class="row" style="gap:10px;margin-top:4px"><span class="temp">${temp}°C</span><p style="font-size:14px">${sinceWater == null ? 'Nu ai înregistrat apă azi.' : `Ultima apă acum ${sinceWater} min.`}<br><span class="mute">Cea mai apropiată apă gratuită: ${water.name}, ${water.r.minutes} min pe jos</span></p></div></div></div>
      <div class="btn-row" style="margin-top:14px"><button class="btn small" data-route-poi="${water.id}">${icon('route', 16)}Du-mă la apă</button><button class="btn small ghost" data-act="drank">${icon('water', 16)}Am băut apă</button></div>
      <p class="mute hyd-auto">${icon('bell', 14)}Siguranță automată: după temperatură și ultima apă cumpărată cu brățara, primești notificare cu cea mai apropiată apă gratuită. <button data-act="sim-heat">Testează alerta</button></p>
    </div>

    <div class="section">
      <div class="section-head"><h2>Cele mai scurte cozi</h2><button data-go="map" data-layer="queues">Festival Waze</button></div>
      <div class="card list">${shortQ.map(({ p, q }) => `<button data-poi="${p.id}"><span class="avatar round" style="display:grid;place-items:center;background:rgba(255,255,255,.06);color:${POI_TYPES[p.type].color}">${icon(POI_TYPES[p.type].icon, 20)}</span><span class="grow"><h3>${p.name}</h3><p class="mute" style="font-size:13px">${route([state.me.x, state.me.y], [p.x, p.y]).minutes} min de mers · ${q.trend === 'up' ? 'crește' : 'scade'}</p></span><span class="qmin q-${queueLevel(q.min)}">${q.min}′</span></button>`).join('')}</div>
    </div>

    <div class="section">
      <button class="tile wide" data-open="crowdpulse" style="width:100%">
        <span class="glyph">${icon('pulse', 110)}</span>
        <h3>CrowdPulse</h3><p>Ce gen muzical preferă publicul, live, din prezența pe scene. Pentru organizatori și pentru anunțurile de line-up de anul viitor.</p>
      </button>
    </div>`;
  bindCommon(body);
  $('[data-wallet]', body).onclick = openWallet;
  $('[data-topup]', body).onclick = () => openTopUp({ then: () => current === 'home' && renderHome() });
  $('[data-ticket]', body).onclick = () => openTicket();
  // Fit of the Day: câștigătorii zilei în Acasă + story o dată pe zi
  const fh = $('[data-fotd-home]', body);
  const paintFotd = w => { if (!fh.isConnected) return; fh.innerHTML = F.heroHtml(w?.current, { cls: 'home' }); if (w?.current) F.bindHero(fh, w.current); };
  paintFotd(F.cached());
  F.winners().then(w => { paintFotd(w); if (current === 'home' && !hubOpen()) setTimeout(() => F.maybeStory(() => play.openFitDay(ctx)), 700); }).catch(() => { });
}
on('fotd', () => { if (current === 'home' && !document.querySelector('.sheet.open input')) renderHome(); });
function bindBrand(root) { const b = $('.brand-lock', root); if (b) b.onclick = () => { heroRun(false); openHub(); }; }

// ======================= LINE-UP =======================
let lineupFilter = 'all';
function renderLineup() {
  const el = $('#lineup');
  const t = now();
  const list = SCHEDULE.filter(s => lineupFilter === 'all' || (lineupFilter === 'fav' ? state.favorites.includes(s.artist) : s.stage === lineupFilter)).sort((a, b) => a.start - b.start);
  const heads = SCHEDULE.filter(s => artistById[s.artist].tier === 'headliner').sort((a, b) => a.start - b.start);
  const done = list.filter(s => s.end <= t), todo = list.filter(s => s.end > t);
  const hours = [...new Set(todo.map(s => Math.floor(s.start / 60)))];
  const setCard = s => {
    const a = artistById[s.artist], st = stageById[s.stage];
    const isLive = s.start <= t && s.end > t, past = s.end <= t;
    return `<div class="set-card${past ? ' past' : ''}${a.tier === 'headliner' && !past ? ' big' : ''}" data-artist="${a.id}" role="button" tabindex="0" style="--sc:${st.color}">
      <img src="${artistPhoto(a.id, a.tier === 'headliner' && !past) || ''}" alt="" loading="lazy">
      <div class="sc-top">${isLive ? '<span class="pill live">LIVE</span>' : `<span class="glass-pill">${fmt(s.start)}</span>`}${favBtn(a, 'sm')}</div>
      <div class="sc-meta"><b>${esc(a.name)}</b><small><i style="background:${st.color}"></i>${st.name.replace(' Stage', '')} · ${fmt(s.start)}–${fmt(s.end)}</small></div>
    </div>`;
  };
  const favBtn = (a, cls = '') => { const fav = state.favorites.includes(a.id); return `<button class="fav-btn ${cls}" data-fav="${a.id}" aria-label="${fav ? 'Scoate din plan' : 'Adaugă în plan'}" aria-pressed="${fav}">${icon('heart', 19, fav ? 'fill="currentColor"' : '')}</button>`; };
  el.innerHTML = `${topbar()}
    <h1 class="lu-title">Line-up</h1><p class="mute" style="margin-top:6px">Vineri, 9 iulie · ${SCHEDULE.length} seturi pe ${STAGES.length} scene</p>
    ${lineupFilter === 'all' ? `<div class="head-rail">${heads.map(s => {
      const a = artistById[s.artist], st = stageById[s.stage], isLive = s.start <= t && s.end > t;
      return `<div class="head-card" data-artist="${a.id}" role="button" tabindex="0" style="--sc:${st.color}">
        <span class="hc-bg"><img src="${artistPhoto(a.id, true) || ''}" alt="" loading="lazy"></span>
        <div class="hc-top">${isLive ? '<span class="pill live">LIVE</span>' : `<span class="glass-pill">${icon('clock', 13)}${fmt(s.start)}</span>`}${favBtn(a)}</div>
        <div class="hc-meta"><span class="hc-stage">${stageLogo(st, 58)}</span><h2>${esc(a.name)}</h2><p>${st.name} · ${a.genre} · ${a.origin}</p></div>
        <span class="hc-go">${icon('arrowUR', 22)}</span>
      </div>`;
    }).join('')}</div>` : ''}
    <div class="chips lu-chips">
      <button class="chip" data-f="all" aria-pressed="${lineupFilter === 'all'}">Toate</button>
      <button class="chip" data-f="fav" aria-pressed="${lineupFilter === 'fav'}">${icon('heart', 14)}Planul meu</button>
      ${STAGES.map(s => `<button class="chip" data-f="${s.id}" aria-pressed="${lineupFilter === s.id}"><span class="dot" style="background:${s.color}"></span>${s.name.replace(' Stage', '')}</button>`).join('')}
    </div>
    ${hours.map(h => `<div class="lu-hour"><h3 class="lu-h">${String(h).padStart(2, '0')}:00</h3><div class="lu-grid">${todo.filter(s => Math.floor(s.start / 60) === h).map(setCard).join('')}</div></div>`).join('')}
    ${!todo.length && !done.length ? '<p class="mute" style="margin-top:20px">Nimic aici încă. Apasă inima pe un artist ca să-l adaugi în plan.</p>' : ''}
    ${done.length ? `<details class="lu-done"${todo.length ? '' : ' open'}><summary>Au cântat deja <span>${done.length}</span>${icon('chev', 16)}</summary><div class="lu-grid">${done.map(setCard).join('')}</div></details>` : ''}`;
  $$('[data-f]', el).forEach(b => b.onclick = () => { lineupFilter = b.dataset.f; renderLineup(); });
  bindCommon(el); bindBrand(el);
}

// ======================= HARTĂ =======================
let map2d = null, map3d = null, mapView = '2d', day = false; // day = tema zi pentru ambele hărți
const layers = { stages: true, queues: true, water: true, food: true, services: true, friends: true, heat: false, hunt: true };
const LAYER_UI = [['queues', 'Cozi live', '#FFB340'], ['heat', 'CrowdPulse', '#FF6B3D'], ['water', 'Apă', '#40C8E0'], ['food', 'Mâncare & bar', '#FF9F0A'], ['friends', 'Prieteni', '#30D158'], ['services', 'Servicii', '#5E5CE6'], ['hunt', 'Comoara', '#FFD60A']];

function ensureMap() {
  if (map2d) { map2d.update(); return; }
  const el = $('#map');
  el.innerHTML = `
    <div class="map-host" id="m2"></div>
    <div class="map-host hidden" id="m3"></div>
    <div class="map-top">
      <button class="search-pill" data-act="search">${icon('search', 18)}<span>Caută în ${FESTIVAL.name}</span></button>
      <div class="map-chips" role="toolbar" aria-label="Filtrează harta">${MAP_CATS.map(c => `<button class="mchip" data-cat="${c.id}" aria-pressed="false" style="--c:${c.color}"><span class="mc-pin">${c.glyph === 'wc' ? '<b>WC</b>' : icon(c.glyph, 12)}</span>${c.label}</button>`).join('')}</div>
      <div class="map-groups" hidden></div>
      <div class="map-buddy-hint" hidden><i></i><span></span><button data-hint-on>Pornește</button><button class="x" data-hint-x aria-label="Închide">${icon('close', 14)}</button></div>
    </div>
    <div class="fabs ctrl" role="group" aria-label="Controale hartă">
      <button class="fab" data-act="view" aria-label="Treci pe harta 3D"><b>3D</b></button>
      <button class="fab" data-act="layers" aria-label="Straturi și legendă">${icon('layers', 19)}</button>
      <button class="fab" data-act="daynight" aria-label="Treci pe zi">${icon('sun', 19)}</button>
      <button class="fab" data-act="density" aria-pressed="false" aria-label="Densitate: harta termică a aglomerației">${icon('flame', 19)}</button>
      <button class="fab" data-act="locate" aria-label="Poziția mea">${icon('locate', 19)}</button>
    </div>
    <div class="map-sheet" data-open="false">
      <button class="ms-handle" aria-expanded="false" aria-label="Acum pe scene"><i class="grab"></i><span class="ms-avs"></span><span class="ms-title"></span>${icon('chev', 16)}</button>
      <div class="map-rail"></div>
    </div>
    <div class="density-legend" hidden><div class="dl-bar"></div><div class="dl-lab"><span>0 min · Liber</span><span>20+ min · Plin</span></div></div>
    <div class="nav-ui"></div>`;
  map2d = createMap2D($('#m2'), {
    onStage: openStage, onPoi: openPoi, onFriend: openFriend,
    // punctul de întâlnire al grupului activ (steguleț pe hartă)
    getMeet: () => { const q = net.squad, m = q?.meet; return m && m.x != null ? { ...m, color: q.color, onTap: () => toast(`Ne vedem la ${m.name}${m.time ? ` · ${m.time}` : ''}`, `${m.yes.length}/${q.members.length} vin · ${q.name}`) } : null; },
    onMe: () => toast('Tu ești aici', state.me.mode === 'gps' ? 'Poziție din GPS.' : 'Ține apăsat pe hartă ca să-ți alegi poziția.'),
    // o atingere pe un loc gol doar închide selecția; poziția ta nu se mai schimbă din greșeală
    onBackground: () => { if (!Nav.isNav()) map2d.select(null); },
    // demo: apăsare lungă = „sunt aici” (cu GPS pornit, poziția vine doar din GPS)
    onLongPress: ([x, y]) => {
      if (state.me.mode !== 'demo' || Nav.isNav()) return;
      setMe(x, y); map2d.update(); haptic(25);
      toast('Te-ai mutat aici', 'Cu localizarea pornită, poziția vine din GPS.');
    },
    onGesture: () => Nav.onGesture(),
    // zona utilă a hărții: sub bara de căutare, deasupra cardurilor cu artiști și a barei de tab-uri
    insets: () => {
      const hr = $('#m2').getBoundingClientRect();
      const top = $('#map .map-top')?.getBoundingClientRect().bottom ?? hr.top;
      const lows = [$('#map .map-sheet'), $('.tabbar')].map(e => e?.getBoundingClientRect()).filter(r => r && r.height);
      const bottom = lows.length ? Math.min(...lows.map(r => r.top)) : hr.bottom;
      return { top: Math.max(0, top - hr.top + 4), bottom: Math.max(0, hr.bottom - bottom + 4) };
    },
  });
  Nav.initNav({
    map: activeMap, root: () => $('#map'),
    // la sosire: scurtături utile în funcție de loc
    arrivalActions: (d, p) => p && hasMenu(p) ? [{ label: 'Vezi meniul', icon: 'menu', run: () => openMenu(p) }]
      : p && p.q != null ? [{ label: 'Raportează coada', icon: 'clock', run: () => openPoi(p.id) }] : [],
  });
  for (const [k, v] of Object.entries(layers)) map2d.setLayer(k, v);
  $('[data-act="layers"]', el).onclick = openLayers;
  $('[data-act="search"]', el).onclick = () => openSearch();
  $('[data-act="view"]', el).onclick = () => setView(mapView === '2d' ? '3d' : '2d');
  $('[data-hint-on]', el).onclick = () => toggleBuddy(() => refreshFriendChip());
  $('[data-hint-x]', el).onclick = () => { hintClosed = true; refreshFriendChip(); };
  refreshFriendChip();
  // filtre rapide (un singur tap, încă un tap pe același = toate)
  $$('[data-cat]', el).forEach(b => b.onclick = () => setMapFilter(mapFilter === b.dataset.cat ? null : b.dataset.cat));
  // cardurile cu artiști: bandă colapsabilă (tap sau swipe pe mâner)
  const sheet = $('.map-sheet', el), hd = $('.ms-handle', el);
  let y0 = null;
  hd.addEventListener('pointerdown', e => { y0 = e.clientY; });
  hd.addEventListener('pointerup', e => { const dy = y0 == null ? 0 : e.clientY - y0; y0 = null; setSheet(Math.abs(dy) < 12 ? sheet.dataset.open !== 'true' : dy < 0); });
  $('[data-act="locate"]', el).onclick = locate;
  // zi / noapte: aceeași temă pe 2D și 3D
  $('[data-act="density"]', el).onclick = () => setDensity(!densityOn);
  const dn = $('[data-act="daynight"]', el);
  dn.onclick = () => { day = !day; map2d?.setDay(day); map3d?.setDay(day); dn.innerHTML = icon(day ? 'moon' : 'sun', 20); dn.setAttribute('aria-label', day ? 'Treci pe noapte' : 'Treci pe zi'); haptic(6); };
  renderRail();
}
// filtrul „Densitate”: harta termică din aglomerația scenelor și cozile de la POI-uri, live
let densityOn = false, densityT = 0;
function refreshDensity(force = false) {
  if (!densityOn) return;
  const fresh = renderHeat() || force;
  map2d?.setDensity(true, fresh); map3d?.setDensity?.(true, fresh);
}
function setDensity(on) {
  densityOn = on;
  const b = $('#map [data-act="density"]');
  b?.classList.toggle('dens-on', on); b?.setAttribute('aria-pressed', on);
  const lg = $('#map .density-legend'); if (lg) lg.hidden = !on;
  clearInterval(densityT);
  if (on) { refreshDensity(true); densityT = setInterval(() => { if (current === 'map') refreshDensity(); }, 5000); }
  else { map2d?.setDensity(false); map3d?.setDensity?.(false); }
  haptic(6);
}
on('tick', () => refreshDensity());
on('queues', () => refreshDensity());
// Categoriile pentru filtrele rapide și legendă (aceleași iconițe ca pinii de pe hartă)
const MAP_CATS = [
  { id: 'scene', label: 'Scene', color: '#D6FF54', glyph: 'music' },
  { id: 'friends', label: 'Prieteni', color: '#F472B6', glyph: 'users' },
  { id: 'food', label: 'Mâncare', color: POI_TYPES.food.color, glyph: 'food' },
  { id: 'bar', label: 'Bar', color: POI_TYPES.bar.color, glyph: 'martini' },
  { id: 'water', label: 'Apă', color: POI_TYPES.water.color, glyph: 'water' },
  { id: 'wc', label: 'Toalete', color: POI_TYPES.wc.color, glyph: 'wc' },
  { id: 'medic', label: 'Prim ajutor', color: POI_TYPES.medic.color, glyph: 'medic' },
  { id: 'repere', label: 'Repere', color: POI_TYPES.meet.color, glyph: 'flag' },
];
export const poiCat = p => (p.type === 'meet' || p.type === 'gate' ? 'repere' : ['food', 'bar', 'water', 'wc', 'medic'].includes(p.type) ? p.type : 'other');
const catCount = id => (id === 'scene' ? STAGES.length : id === 'friends' ? friends().length : POIS.filter(p => poiCat(p) === id).length);
let mapFilter = null;
function setMapFilter(cat) {
  mapFilter = cat;
  // categoria aleasă trebuie să fie vizibilă chiar dacă stratul ei era oprit
  const need = { food: 'food', bar: 'food', water: 'water', wc: 'services', medic: 'services', repere: 'services' }[cat];
  if (need && !layers[need]) setLayerOn(need, true);
  if (cat === 'friends') {
    if (!layers.friends) setLayerOn('friends', true);
    const fr = friendsShown() ? friends() : [];
    // niciun prieten vizibil: un prompt scurt, cu acțiunea directă
    if (!fr.length) { mapFilter = null; friendsPrompt(); return; }
    // tu + toți prietenii live, încadrați pe hartă
    const pts = [[state.me.x, state.me.y], ...fr.map(f => [f.x, f.y])];
    (mapView === '3d' ? map3d : map2d)?.fitPoints(pts);
  }
  map2d?.setFilter(cat); map3d?.setFilter?.(cat);
  $$('#map [data-cat]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === cat));
  drawMapGroups();
  haptic(6);
}
function friendsPrompt() {
  const has = net.friends.length || net.squads.length || !net.ok;
  const sh = openSheet(`<h2>Niciun prieten pe hartă acum</h2>
    <p class="mute" style="margin:6px 0 16px">${!state.buddy ? 'Buddy mode e oprit. Pornește-l ca prietenii să te vadă și ca să-i vezi pe cei din grupul demo.' : has ? 'Prietenii tăi nu își partajează locația acum. Le poți trimite un ping din Social.' : 'Adaugă prieteni după @handle sau creează un grup și trimite linkul.'}</p>
    ${!state.buddy ? `<button class="btn block" data-fp="buddy">${icon('locate', 18)}Pornește Buddy mode</button>` : ''}
    <button class="btn ${state.buddy ? '' : 'ghost '}block" style="margin-top:8px" data-fp="invite">${icon('userPlus', 18)}Invită prieteni</button>`);
  sh.querySelector('[data-fp="buddy"]')?.addEventListener('click', () => { closeSheet(); toggleBuddy(() => { refreshFriendChip(); if (friends().length) setMapFilter('friends'); }); });
  sh.querySelector('[data-fp="invite"]').onclick = () => { closeSheet(); state.socialTab = 'groups'; save(); go('squad'); };
}
// chip-ul „Prieteni (N)” cu avatare mini + indiciul „X prieteni pe hartă · pornește Buddy mode”
function refreshFriendChip() {
  const b = $('#map [data-cat="friends"]'); if (!b) return;
  const fr = friendsShown() ? friends() : [];
  const avs = fr.slice(0, 3).map(f => `<span style="--c:${/^#[0-9a-f]{6}$/i.test(f.color) ? f.color : '#F472B6'}">${f.photo ? `<img src="${esc(f.photo)}" alt="">` : esc((f.name[0] || '?').toUpperCase())}</span>`).join('');
  b.innerHTML = `<span class="mc-pin">${icon('users', 12)}</span>Prieteni${fr.length ? ` <span class="mc-n">${fr.length}</span><span class="mc-avs">${avs}</span>` : ''}`;
  const hint = $('#map .map-buddy-hint'); if (!hint) return;
  const show = !state.buddy && fr.length > 0 && !hintClosed;
  hint.hidden = !show;
  if (show) hint.querySelector('span').textContent = `${fr.length} ${fr.length === 1 ? 'prieten' : 'prieteni'} pe hartă · Activează Buddy mode ca să te vadă și ei`;
}
let hintClosed = false;
// selector rapid de grup pe hartă (apare cu filtrul „Prieteni”, dacă ai mai multe grupuri)
function drawMapGroups() {
  const box = $('#map .map-groups'); if (!box) return;
  const show = mapFilter === 'friends' && net.squads.length > 1;
  box.hidden = !show;
  if (!show) { if (net.mapGroup !== 'all') N.setMapGroup('all'); return; }
  box.innerHTML = [{ code: 'all', name: 'Toate grupurile', color: '#fff' }, ...net.squads].map(q => `<button data-mg="${q.code}" aria-pressed="${net.mapGroup === q.code}" style="--g:${q.color}"><i></i>${esc(q.name)}</button>`).join('');
  $$('[data-mg]', box).forEach(b => b.onclick = () => { N.setMapGroup(b.dataset.mg); drawMapGroups(); map2d?.update(); haptic(5); });
}
// banda cu artiști: închisă = un singur rând („Acum pe scene · 5 live”), ca harta să ocupe aproape tot ecranul
function setSheet(open) {
  const sh = $('#map .map-sheet'); if (!sh) return;
  sh.dataset.open = open; $('.ms-handle', sh).setAttribute('aria-expanded', open);
  setTimeout(() => map2d?.refreshInsets(), 320);
}
function renderRail() {
  const rail = $('#map .map-rail'); if (!rail) return;
  const t = now();
  const live = STAGES.map(s => playing(s.id, t)).filter(Boolean);
  const hd = $('#map .ms-title');
  if (hd) {
    hd.innerHTML = `Acum pe scene · <b>${live.length} live</b>`;
    $('#map .ms-avs').innerHTML = live.slice(0, 3).map(sl => `<span>${portrait(artistById[sl.artist])}</span>`).join('');
  }
  rail.innerHTML = STAGES.map(s => {
    const slot = playing(s.id, t), a = slot && artistById[slot.artist], nx = upNext(s.id, t);
    return `<button class="mini" data-stage="${s.id}"><span class="avatar">${a ? portrait(a) : stageLogo(s, 54)}</span>
      <span class="grow"><h3>${a ? a.name : s.name}</h3><p>${a ? `${s.name} · până la ${fmt(slot.end)}` : `Urmează ${nx ? artistById[nx.artist].name + ' la ' + fmt(nx.start) : '—'}`}</p>
      <div class="progress" style="margin-top:6px"><i style="width:${slot ? setProgress(slot, t) * 100 : 0}%"></i></div></span></button>`;
  }).join('');
  $$('[data-stage]', rail).forEach(b => b.onclick = () => openStage(b.dataset.stage));
}
function setLayerOn(k, on) {
  layers[k] = on; map2d?.setLayer(k, on); map3d?.setLayer(k, on);
  if (k === 'friends' && on && !state.buddy) toast('Buddy mode e oprit', 'Pornește-l din Social ca să-ți vezi prietenii.');
}
// Straturile hărții, într-un singur buton (ca în Apple Maps), în loc de rândul de chipuri
function openLayers() {
  const desc = { queues: 'Minutele de așteptare la baruri, mâncare și toalete', heat: 'Unde e aglomerat acum', water: 'Puncte de apă gratuită', food: 'Baruri și mâncare', friends: 'Prietenii din grup (buddy mode)', services: 'Toalete, medical, încărcare, intrări', hunt: 'Zona comorii' };
  const legend = `<div class="legend">${MAP_CATS.map(c => `<button class="lg-row" data-lg="${c.id}" aria-pressed="${mapFilter === c.id}"><span class="lg-pin" style="--c:${c.color}">${c.glyph === 'wc' ? '<b>WC</b>' : icon(c.glyph, 14)}</span><span class="grow">${c.label}</span><span class="lg-n">${catCount(c.id)}</span></button>`).join('')}</div>
    <button class="btn ghost lg-all" data-lg-all ${mapFilter ? '' : 'disabled'}>Afișează tot</button>`;
  const sh = openSheet(`<h2>Legendă</h2><p class="mute" style="font-size:13px;margin:4px 0 8px">Atinge o categorie ca să o evidențiezi pe hartă.</p>${legend}
    <h2 style="margin-top:18px">Straturi</h2><p class="mute" style="font-size:13px;margin:4px 0 8px">Alege ce vezi pe hartă.</p>
    ${LAYER_UI.filter(([k]) => k !== 'hunt' || state.hunt.joined).map(([k, l, c]) => `<div class="row layer-row"><span class="dot" style="background:${c}"></span><div class="grow"><h3>${l}</h3><p class="mute" style="font-size:12.5px">${desc[k]}</p></div><button class="switch" role="switch" aria-checked="${layers[k]}" data-ly="${k}" aria-label="${l}"></button></div>`).join('')}`);
  $$('[data-ly]', sh).forEach(b => b.onclick = () => { const k = b.dataset.ly; setLayerOn(k, !layers[k]); b.setAttribute('aria-checked', layers[k]); haptic(6); });
  const syncLg = () => { $$('[data-lg]', sh).forEach(b => b.setAttribute('aria-pressed', b.dataset.lg === mapFilter)); $('[data-lg-all]', sh).disabled = !mapFilter; $$('[data-ly]', sh).forEach(b => b.setAttribute('aria-checked', layers[b.dataset.ly])); };
  $$('[data-lg]', sh).forEach(b => b.onclick = () => { setMapFilter(mapFilter === b.dataset.lg ? null : b.dataset.lg); syncLg(); });
  $('[data-lg-all]', sh).onclick = () => { setMapFilter(null); syncLg(); };
}
const openPoiOnMap = id => { go('map'); const p = POIS.find(x => x.id === id); setTimeout(() => { activeMap().flyTo(p.x, p.y, 380, 600, 0.2); openPoi(id); }, 80); };
const openStageOnMap = id => { go('map'); setTimeout(() => openStage(id), 80); };

async function setView(v) {
  mapView = v;
  const vb = $('#map [data-act="view"]');
  if (vb) { vb.innerHTML = `<b>${v === '2d' ? '3D' : '2D'}</b>`; vb.setAttribute('aria-label', v === '2d' ? 'Treci pe harta 3D' : 'Treci pe harta 2D'); }
  $('#m2').classList.toggle('hidden', v !== '2d');
  $('#m3').classList.toggle('hidden', v !== '3d');
  const prev = v === '3d' ? map2d : map3d;
  if (v === '3d') {
    if (!map3d) {
      $('#m3').innerHTML = '<div class="loading3d">Se încarcă scena 3D…</div>';
      try {
        const { createMap3D } = await import('./map3d.js');
        map3d = createMap3D($('#m3'), { onStage: openStage, onPoi: openPoi, onFriend: openFriend, onGesture: () => Nav.onGesture() });
        for (const [k, on] of Object.entries(layers)) map3d.setLayer(k, on);
        if (day) map3d.setDay(true); if (densityOn) { renderHeat(); map3d.setDensity(true, true); } if (mapFilter) map3d.setFilter(mapFilter);
      } catch (e) { $('#m3').innerHTML = `<div class="loading3d">3D nu e disponibil pe acest dispozitiv (${esc(e.message)}).</div>`; mapView = '2d'; if (vb) vb.innerHTML = '<b>3D</b>'; return; }
    }
    map3d.start();
  } else map3d?.stop();
  // navigarea continuă în vederea nouă (2D <-> 3D), cu același traseu
  if (prev) Nav.switchMap(prev);
}
// harta vizibilă acum: navigarea, selecția și zborurile camerei merg pe ea
function activeMap() { return mapView === '3d' && map3d ? map3d : map2d; }
function locate() {
  if (state.consent.location && state.me.mode !== 'gps') {
    startGps(err => toast('Nu am putut porni GPS-ul', err));
    toast('Localizare pornită', 'Pornești din poziția curentă de pe hartă; mișcarea ta reală se vede pe hartă.');
  }
  activeMap()?.flyTo(state.me.x, state.me.y, 420);
}
// routeTo pornește modul de navigare; dest = { name, sub, poiId } pentru instrucțiuni și ecranul de sosire
export function goMap({ routeTo, color, focus, layer, dest = {}, simulate } = {}) {
  go('map');
  if (layer && !layers[layer]) setLayerOn(layer, true);
  setTimeout(() => {
    if (routeTo) {
      Nav.startNav({ to: routeTo, color, name: dest.name || 'Destinație', sub: dest.sub, poiId: dest.poiId });
      if (simulate) Nav.simulate();
    } else if (focus) activeMap().flyTo(focus[0], focus[1], 420, 700, 0.12);
  }, 60);
}

function openStage(id) {
  const s = stageById[id];
  const t = now();
  const slot = playing(id, t), nx = upNext(id, t);
  const a = slot ? artistById[slot.artist] : nx ? artistById[nx.artist] : null;
  const r = route([state.me.x, state.me.y], [s.x, s.y]);
  const c = crowd(id, t);
  const later = SCHEDULE.filter(x => x.stage === id && x.end > t && x !== slot).slice(0, 4);
  const sh = openSheet(`
    <div class="stage-hero enter-pop">
      <div class="art">${a ? portrait(a, { wide: true }) : ''}</div>
      <div class="logo">${stageLogo(s, 120)}<span class="mute" style="font:600 12px var(--body)">${s.kind}</span></div>
      <div class="over">${slot ? `<span class="pill live">LIVE acum · până la ${fmt(slot.end)}</span>` : `<span class="pill">Urmează la ${nx ? fmt(nx.start) : '—'}</span>`}
        <h2 style="margin-top:8px">${a ? a.name : 'Pauză'}</h2>
        ${slot ? `<div class="progress"><i style="width:${setProgress(slot, t) * 100}%"></i></div>` : ''}</div>
    </div>
    <div class="stats">
      <div class="stat"><b>${Math.round(c * 100)}%</b><span>aglomerare</span></div>
      <div class="stat"><b>${(people(id, t) / 1000).toFixed(1)}k</b><span>oameni acum</span></div>
      <div class="stat"><b>${r.minutes} min</b><span>${r.meters} m de tine</span></div>
    </div>
    <div class="btn-row"><button class="btn" data-nav>${icon('route', 18)}Navighează</button>${a ? `<button class="btn ghost" data-artist="${a.id}">Profil artist</button>` : ''}</div>
    <div class="section"><h3 style="margin-bottom:6px">Mai târziu pe ${s.name}</h3>
      <div class="list">${later.map(x => { const ar = artistById[x.artist]; return `<button data-artist="${ar.id}"><span class="avatar">${portrait(ar)}</span><span class="grow"><h3>${ar.name}</h3><p class="mute" style="font-size:13px">${fmt(x.start)} – ${fmt(x.end)} · ${ar.genre}</p></span>${icon('chev', 18)}</button>`; }).join('')}</div></div>`);
  sh.querySelector('[data-nav]').onclick = () => { closeSheet(); goMap({ routeTo: [s.x, s.y], color: s.color, dest: { name: s.name, sub: 'scenă' } }); };
  bindCommon(sh);
  if (current === 'map' && mapView === '2d') map2d.flyTo(s.x, s.y, 520, 700, 0.18);
  if (current === 'map' && mapView === '3d' && !Nav.isNav()) map3d?.focusStage(id);
}

// POI aglomerat (coadă ≥ 10 min): cel mai apropiat loc din aceeași categorie cu coadă ≤ 5 min și mai mică
function altFree(p, q) {
  if (!q || q.min < 10) return '';
  const best = POIS.filter(x => x.id !== p.id && x.type === p.type).map(x => ({ x, q: queue(x) })).filter(o => o.q && o.q.min <= 5 && o.q.min < q.min)
    .map(o => ({ ...o, r: route([state.me.x, state.me.y], [o.x.x, o.x.y]) })).sort((a, b) => a.r.minutes - b.r.minutes)[0];
  if (!best) return '';
  return `<div class="alt-free"><span class="af-ic">${icon('sparkles', 20)}</span><div class="grow"><small>Alternativă liberă la ${best.r.minutes} min de mers</small><b>${esc(best.x.name)} · ${best.q.min} min coadă</b></div></div>
    <button class="btn block" style="margin:-4px 0 14px" data-alt="${best.x.id}">${icon('route', 18)}Navighează spre ${esc(best.x.name)}</button>`;
}
function openPoi(id) {
  const p = POIS.find(x => x.id === id), T = POI_TYPES[p.type];
  const q = queue(p), r = route([state.me.x, state.me.y], [p.x, p.y]);
  const menu = hasMenu(p);
  const am = current === 'map' ? activeMap() : null;
  if (am) { am.select(id); if (!Nav.isNav()) am.flyTo(p.x, p.y, Math.min(am.view.w, 420), 700, 0.2); }
  const sh = openSheet(`
    <div class="poi-head"><span class="poi-ic" style="--c:${T.color}">${icon(p.icon || T.icon, 26)}</span>
      <div class="grow"><p class="mute" style="font-size:13px">${T.label}${menu ? ' · meniu disponibil' : ''}</p><h2>${p.name}</h2></div></div>
    <div class="stats">
      ${q ? `<div class="stat q-stat"><b class="q-${queueLevel(q.min)}">${q.min} min</b><span>coadă ${q.trend === 'up' ? '↑ crește' : '↓ scade'}</span>
        <button class="q-star fav-star" data-qwatch aria-pressed="${!!state.queueWatch?.[p.id]}" aria-label="Favorit: anunță-mă când coada e mică">${icon('star', 20, state.queueWatch?.[p.id] ? 'fill="currentColor"' : '')}</button></div>` : `<div class="stat"><b>${p.type === 'water' ? 'Gratuit' : 'Deschis'}</b><span>non-stop</span></div>`}
      <div class="stat"><b>${r.minutes} min</b><span>de mers</span></div>
      <div class="stat"><b>${q ? Math.max(1, r.minutes + q.min) : r.minutes} min</b><span>total estimat</span></div>
    </div>
    ${altFree(p, q)}
    ${q ? `<p class="q-watch-note" data-qnote ${state.queueWatch?.[p.id] ? '' : 'hidden'}>${icon('bell', 14)}Favorit: te anunțăm când coada scade la ${QUEUE_OK} min sau mai puțin, apoi scoatem steaua.</p>` : ''}
    <div class="btn-row" style="margin-bottom:14px">${menu ? `<button class="btn menu-btn" data-menu>${icon('menu', 18)}Meniu</button>` : ''}<button class="btn${menu ? ' ghost' : ''}" data-nav>${icon('route', 18)}Navighează</button></div>
    ${q ? `<div class="card"><h3>Cât e coada acum?</h3><p class="mute" style="font-size:13px;margin:4px 0 10px">Raportările voastre corectează estimarea pentru toată lumea, ca în Waze.</p>
      <div class="btn-row">${[[3, 'Mică'], [10, 'Medie'], [22, 'Mare']].map(([m, l]) => `<button class="btn small ghost" data-rep="${m}">${l}</button>`).join('')}</div></div>` : ''}`,
  { onClose: () => { if (!Nav.isNav()) activeMap()?.select(null); } });
  sh.querySelector('[data-nav]').onclick = () => { closeSheet(); goMap({ routeTo: [p.x, p.y], color: T.color, dest: { name: p.name, sub: T.label, poiId: p.id } }); };
  if (sh.querySelector('[data-alt]')) sh.querySelector('[data-nav]').classList.add('ghost'); // alternativa e acțiunea principală
  sh.querySelector('[data-alt]')?.addEventListener('click', e => { const a = POIS.find(x => x.id === e.currentTarget.dataset.alt); closeSheet(); goMap({ routeTo: [a.x, a.y], color: POI_TYPES[a.type].color, dest: { name: a.name, sub: `${POI_TYPES[a.type].label} · alternativă liberă`, poiId: a.id } }); });
  const mb = sh.querySelector('[data-menu]'); if (mb) mb.onclick = () => { closeSheet(); openMenu(p); };
  const qs = sh.querySelector('[data-qwatch]');
  if (qs) qs.onclick = async () => {
    const on = !state.queueWatch?.[p.id];
    if (on && queue(p).min <= QUEUE_OK) { haptic(10); toast(`Coada e mică acum: ${queue(p).min} min`, 'E momentul bun să mergi. Steaua o pui când e aglomerat.'); return; }
    state.queueWatch = { ...(state.queueWatch || {}) };
    if (on) state.queueWatch[p.id] = { at: Date.now() }; else delete state.queueWatch[p.id];
    save(); haptic(on ? [10, 30, 10] : 8);
    qs.setAttribute('aria-pressed', on); qs.innerHTML = icon('star', 20, on ? 'fill="currentColor"' : '');
    sh.querySelector('[data-qnote]').hidden = !on;
    map2d?.update();
    if (on) {
      toast('Adăugat la favorite', `Te anunțăm când coada la ${p.name} scade la ${QUEUE_OK} min sau mai puțin.`);
      if (!state.consent.notifications) requestPermission('notifications').then(() => save()).catch(() => { });
    }
  };
  $$('[data-rep]', sh).forEach(b => b.onclick = () => { reportQueue(p.id, +b.dataset.rep); haptic(15); toast('Mulțumim!', 'Raportul tău a actualizat coada pentru toți.'); closeSheet(); map2d?.update(); });
}

function openFriend(id) {
  const f = friends().find(x => x.id === id); if (!f) return;
  const r = route([state.me.x, state.me.y], [f.x, f.y]);
  const col = /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : '#F472B6';
  const fr = friendFresh(f);
  const seen = f.at ? (fr === 'now' ? 'acum' : `acum ${Math.max(1, Math.round((Date.now() - f.at) / 60000))} min`) : f.seen;
  const sh = openSheet(`<div class="fr-card">
      <span class="fr-av" style="--c:${col}">${f.photo ? `<img src="${esc(f.photo)}" alt="">` : esc((f.name[0] || '?').toUpperCase())}<i class="fr-dot ${fr}"></i></span>
      <div class="grow"><h2>${esc(f.name)}</h2><p class="mute" style="font-size:13px">${f.group ? `${esc(f.group)} · ` : ''}actualizat ${esc(seen)}${f.battery !== '–' && f.battery != null ? ` · baterie ${f.battery}%` : ''}</p></div></div>
    <div class="stats"><div class="stat"><b>${r.meters} m</b><span>distanță</span></div><div class="stat"><b>${r.minutes} min</b><span>de mers</span></div><div class="stat"><b>${f.battery}${f.battery !== '–' ? '%' : ''}</b><span>baterie</span></div></div>
    ${f.live ? `<div class="chips" style="margin-bottom:12px">${[['where', 'Unde ești?'], ['coming', 'Vin spre tine'], ['stage', 'Ne vedem la scenă']].map(([k, l]) => `<button class="chip" data-fping="${k}">${l}</button>`).join('')}</div>` : ''}
    <div class="btn-row"><button class="btn" data-nav>${icon('route', 18)}Navighează spre ${esc(f.name)}</button>${f.live && net.ok ? `<button class="btn ghost" data-fmsg>${icon('chat', 18)}Mesaj</button>` : ''}</div>
    ${f.live && net.ok ? `<button class="btn ghost block" style="margin-top:8px" data-fsend>${icon('send', 17)}Trimite bani</button>` : ''}`);
  $$('[data-fping]', sh).forEach(b => b.onclick = async () => { try { await N.sendPing(b.dataset.fping, f.id); toast('Trimis', `${f.name} a primit „${b.textContent}”.`); } catch (e) { toast('Nu a mers', e.message); } });
  sh.querySelector('[data-nav]').onclick = () => { closeSheet(); goMap({ routeTo: [f.x, f.y], color: col, dest: { name: f.name, sub: 'prieten' } }); };
  sh.querySelector('[data-fsend]')?.addEventListener('click', () => { closeSheet(); setTimeout(() => openSend({ to: f.id }), 250); });
  sh.querySelector('[data-fmsg]')?.addEventListener('click', () => { closeSheet(); go('squad'); const fn = net.friends.find(x => x.id === f.id); const q = N.groupOf(f.id); openConversation(fn ? N.dmWith(f.id) : q ? 'g.' + q.code : null); });
}

export function openArtist(id) {
  const a = artistById[id], st = stageById[a.stage];
  const slot = SCHEDULE.find(s => s.artist === id);
  const fav = state.favorites.includes(id);
  const has = state.cards.find(c => c.artist === id);
  const sh = openSheet(`
    <div class="stage-hero enter-pop"><div class="art">${portrait(a, { wide: true })}</div>
      <div class="logo">${stageLogo(st, 96)}</div>
      <div class="over"><span class="pill">${a.genre} · ${a.origin}</span><h2 style="margin-top:8px">${a.name}</h2></div></div>
    <div class="stats"><div class="stat"><b>${fmt(slot.start)}</b><span>început</span></div><div class="stat"><b>${slot.end - slot.start} min</b><span>durată set</span></div><div class="stat"><b>${has ? has.rarity : '—'}</b><span>cartonaș</span></div></div>
    <p class="mute" style="font-size:14px;margin-bottom:14px">${a.tier === 'headliner' ? 'Headliner' : a.tier === 'main' ? 'Pe afiș' : 'Artist în ascensiune'} · ${a.genre}, ${a.origin}. Setul începe la ${fmt(slot.start)} pe ${st.name}.</p>
    <div class="btn-row"><button class="btn ghost fav-star" data-fav="${id}" aria-pressed="${fav}">${icon('star', 18, fav ? 'fill="currentColor"' : '')}${fav ? 'În plan' : 'Adaugă în plan'}</button><button class="btn" data-nav>${icon('route', 18)}Spre scenă</button></div>
    <div class="sx-going" data-going></div>
    ${setlistSection(id)}`);
  bindSetlists(sh, id);
  artistSocial(sh.querySelector('[data-going]'), a);
  sh.querySelector('[data-nav]').onclick = () => { closeSheet(); goMap({ routeTo: [st.x, st.y], color: st.color, dest: { name: st.name, sub: `scena lui ${a.name}` } }); };
  bindCommon(sh);
}

// Setlist-uri de la concertele anterioare (în fișa artistului)
function setlistSection(id, i = 0) {
  const { shows, count, likely } = setlistsFor(id);
  const sh = shows[i];
  const li = (t, n) => `<li><span class="sl-n">${n}</span><span class="grow">${esc(t)}</span>${count[t] === 1 && shows.length > 1 ? '<span class="sl-new">doar aici</span>' : count[t] === shows.length ? '<span class="sl-always">mereu</span>' : ''}</li>`;
  return `<div class="section setlists" data-setlists>
    <div class="section-head"><h3>Setlist-uri anterioare</h3><span class="mute" style="font-size:12px">${shows.length} concerte</span></div>
    <div class="chips">${shows.map((x, k) => `<button class="chip" data-show="${k}" aria-pressed="${k === i}">${esc(x.city)} · ${fmtDate(x.date).replace(/ \d{4}$/, '')}</button>`).join('')}</div>
    <div class="setlist card">
      <p class="mute" style="font-size:13px">${esc(sh.venue)}, ${esc(sh.city)} · ${fmtDate(sh.date)} · ${sh.songs.length + sh.encore.length} piese</p>
      <ol>${sh.songs.map((t, k) => li(t, k + 1)).join('')}</ol>
      <p class="sl-encore">Bis</p>
      <ol>${sh.encore.map((t, k) => li(t, sh.songs.length + k + 1)).join('')}</ol>
    </div>
    <div class="likely"><p class="mute" style="font-size:13px;margin-bottom:8px">Cel mai probabil și la ${FESTIVAL.name}</p><div class="chips" style="flex-wrap:wrap">${likely.map(t => `<span class="pill">${esc(t)}</span>`).join('')}</div></div>
  </div>`;
}
function bindSetlists(root, id) {
  root.querySelectorAll('[data-show]').forEach(b => b.onclick = () => {
    const box = root.querySelector('[data-setlists]');
    box.outerHTML = setlistSection(id, +b.dataset.show);
    bindSetlists(root, id); haptic(6);
  });
}

// ======================= SQUAD =======================
// prietenul pe hartă: prietenii se văd doar cu buddy mode pornit (consimțământ de ambele părți)
function showFriendAt(f) {
  const go2 = () => goMap({ focus: [f.loc.x, f.loc.y], layer: 'friends' });
  if (!f?.loc) return;
  if (state.buddy) go2(); else { go('squad'); setTimeout(() => toggleBuddy(go2), 300); }
}
function renderSquad() { renderSocial($('#squad')); }

function bindSos(btn) {
  if (!btn) return;
  const ring = btn.querySelector('circle');
  let t0 = 0, raf = 0;
  const reset = () => { cancelAnimationFrame(raf); ring.style.strokeDashoffset = 572; };
  const tick = () => {
    const k = Math.min(1, (performance.now() - t0) / 2000);
    ring.style.strokeDashoffset = 572 * (1 - k);
    if (k >= 1) { reset(); triggerSos(); return; }
    raf = requestAnimationFrame(tick);
  };
  btn.addEventListener('pointerdown', e => { e.preventDefault(); t0 = performance.now(); haptic(20); raf = requestAnimationFrame(tick); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, reset));
}
// SOS: întâi alegi ce s-a întâmplat. Urgența medicală pleacă imediat la echipa medicală și la grup;
// o problemă (ceartă, furt, hărțuire...) pleacă doar la echipa de securitate, cu locația ta.
const INCIDENTS = [
  ['fight', 'Ceartă / bătaie'], ['harass', 'Hărțuire'], ['theft', 'Furt'],
  ['unwell', 'Cineva nu se simte bine'], ['crowd', 'Aglomerație periculoasă'], ['other', 'Altceva'],
];
function sosMenu() {
  haptic(20);
  const sh = openSheet(`<div class="sos-menu"><h2>Ai nevoie de ajutor?</h2><p class="mute">Alege ce se întâmplă. Trimitem locația ta echipei potrivite.</p>
    <button class="sos-opt med" data-med>${icon('medic', 26)}<span><b>Urgență medicală</b><small>Echipa medicală vine la tine, iar grupul tău e anunțat.</small></span></button>
    <button class="sos-opt sec" data-sec>${icon('shield', 26)}<span><b>Raportează o problemă</b><small>Ceartă, hărțuire, furt sau altceva. Ajunge la echipa de securitate.</small></span></button>
    <a class="btn danger block" href="tel:112" style="margin-top:14px;text-decoration:none">Sună 112</a></div>`);
  $('[data-med]', sh).onclick = () => triggerSos();
  $('[data-sec]', sh).onclick = () => reportProblem();
}
function reportProblem() {
  let type = null;
  const sh = openSheet(`<div class="sos-menu"><h2>Raportează o problemă</h2><p class="mute">Raportul ajunge la echipa de securitate a festivalului, cu locația ta de acum. Prietenii nu îl văd.</p>
    <div class="inc-grid">${INCIDENTS.map(([k, l]) => `<button class="inc" data-inc="${k}" aria-pressed="false">${l}</button>`).join('')}</div>
    <label class="field" style="margin-top:12px"><span>Detalii (opțional)</span><textarea data-note maxlength="300" rows="3" placeholder="ex. doi tipi se împing lângă barul de la Pulse"></textarea></label>
    <button class="btn block" data-send disabled style="margin-top:14px">${icon('shield', 18)}Trimite la securitate</button>
    <p class="note" style="margin-top:12px">Dacă e cineva rănit sau în pericol imediat, sună la 112.</p></div>`);
  const send = $('[data-send]', sh);
  $$('[data-inc]', sh).forEach(b => b.onclick = () => { type = b.dataset.inc; haptic(8); $$('[data-inc]', sh).forEach(x => x.setAttribute('aria-pressed', x === b)); send.disabled = false; });
  send.onclick = () => {
    if (!type) return;
    if (!net.ok) { toast('Raportul nu a plecat', 'Nu ai semnal acum. Mergi la cel mai apropiat punct medical sau sună la 112.', { urgent: true }); return; }
    const note = $('[data-note]', sh).value.trim(); send.disabled = true; send.textContent = 'Se trimite…';
    const go3 = async () => {
      try {
        await N.reportIncident(type, note); haptic([30, 30, 30]); closeSheet();
        toast('Raport trimis la securitate', 'Echipa vede locația ta. Primești o notificare când preia cineva raportul.');
      } catch (e) { send.disabled = false; send.innerHTML = `${icon('shield', 18)}Trimite la securitate`; toast('Raportul nu a plecat', e.message, { urgent: true }); }
    };
    net.user ? go3() : askName(go3);
  };
}
on('net:incident', d => { if (d?.status === 'ack') notify('Securitatea a preluat raportul', `${d.label}: echipa e pe drum spre locația ta.`, { urgent: true, tag: 'inc-' + d.id }); });
function triggerSos() {
  haptic([60, 40, 60, 40, 120]);
  const m = nearest('medic');
  const real = net.ok && net.user;
  if (real) N.sendSos(true).then(r => toast('SOS livrat', `${r.notified} ${r.notified === 1 ? 'prieten anunțat' : 'prieteni anunțați'} + dispeceratul festivalului.`)).catch(e => toast('SOS netrimis prin internet', `${e.message} Sună la 112.`, { urgent: true }));
  notify('SOS trimis', `Echipa medicală și grupul tău au primit locația. Cel mai apropiat punct medical: ${m.name}, ${m.r.minutes} min.`, { urgent: true, tag: 'sos' });
  openSheet(`<h2 style="color:#FF7B92">SOS activ</h2>
    <p style="margin:8px 0 14px">Locația ta a fost trimisă echipei medicale a festivalului și ${friends().length === 1 ? 'prietenului tău din grup' : `celor ${friends().length} prieteni din grup`}. Rămâi unde ești dacă poți.</p>
    <div class="stats"><div class="stat"><b>~3 min</b><span>sosire echipă</span></div><div class="stat"><b>${m.r.minutes} min</b><span>${m.name}</span></div><div class="stat"><b>${friends().length}</b><span>prieteni anunțați</span></div></div>
    <div class="btn-row"><a class="btn danger" href="tel:112">Sună 112</a><button class="btn ghost" data-cancel>Anulează SOS</button></div>
    <p class="note" style="margin-top:14px">${real ? 'Alerta a plecat la grupul tău și la dispeceratul festivalului. Echipa medicală vine la locația ta.' : 'Alerta a plecat la grupul tău. Dispeceratul o primește imediat ce telefonul prinde semnal.'}</p>`);
  $('.sheet [data-cancel]').onclick = () => { closeSheet(); if (real) N.sendSos(false).catch(() => { }); toast('SOS anulat', 'Grupul a fost anunțat că ești OK.'); };
}

function meetUp() {
  const pts = [{ x: state.me.x, y: state.me.y }, ...friends()];
  const m = bestMeetingPoint(pts);
  goMap({ routeTo: [m.x, m.y], color: '#FDE047', layer: 'friends', dest: { name: m.name, sub: 'punct de întâlnire', poiId: m.id } });
  if (net.ok && net.squad) N.sendMeet(m).catch(e => toast('Nu am putut anunța grupul', e.message));
  toast(`Ne vedem la ${m.name}`, `Toți ajung în maxim ${m.worst} min. Am trimis ruta fiecăruia.`);
  notify('Punct de întâlnire', `${m.name} · toți ajung în ≤ ${m.worst} min`, { tag: 'meet' });
}

// ======================= JOACĂ =======================
// placă de joc: fundal cu ilustrația jocului, în culoarea lui
function gameTile(k, wide, title, desc) {
  const g = GAMES[k];
  return `<button class="tile game${wide ? ' wide' : ''}" data-open="${k}" style="--c:${g.color}"><span class="game-art">${g.art}</span><span class="glyph">${icon(g.icon, 110)}</span><h3>${title}</h3><p>${desc}</p></button>`;
}
function renderPlay() {
  const el = $('#play');
  const pts = play.leaguePoints();
  el.innerHTML = `${topbar()}
    <h1>Joacă</h1><p class="mute" style="margin-top:6px">Puncte, premii și amintiri din festival</p>
    <div class="section play-grid">
      ${gameTile('league', true, 'Liga Line-up', `Fă-ți primul 11 de artiști și ghicește ce se întâmplă pe scenă. ${pts} puncte acum.`)}
      ${gameTile('quiz', false, 'Quiz', 'Totul corect = merch')}
      ${gameTile('fit', false, 'Fit Check', 'Votează ținute. Top 3 câștigă.')}
      ${gameTile('hunt', false, 'Vânătoarea de comori', 'Ghicitori pe hartă, merch real.')}
      ${gameTile('cards', false, 'Cartonașe', `${state.cards.length}/${ARTISTS.length} colectate`)}
      ${gameTile('movie', true, 'After-movie', 'Adaugă poze și clipuri; la final primești montajul tău.')}
    </div>`;
  bindCommon(el);
}

// ======================= legături comune =======================
const ctx = { goMap, openArtist, openStage, askName, rerender: () => go(current), goHome: () => go('home'), goPlay: () => go('play') };
function bindCommon(root) {
  bindBrand(root);
  $$('[data-stage]', root).forEach(b => b.onclick = () => openStage(b.dataset.stage));
  $$('[data-artist]', root).forEach(b => b.onclick = () => openArtist(b.dataset.artist));
  $$('[data-poi]', root).forEach(b => b.onclick = () => openPoi(b.dataset.poi));
  $$('[data-friend]', root).forEach(b => b.onclick = () => { goMap({ focus: (() => { const f = friends().find(x => x.id === b.dataset.friend); return [f.x, f.y]; })(), layer: 'friends' }); });
  $$('[data-go]', root).forEach(b => b.onclick = () => { if (b.dataset.layer) goMap({ layer: b.dataset.layer }); else go(b.dataset.go); });
  $$('[data-route-poi]', root).forEach(b => b.onclick = () => { const p = POIS.find(x => x.id === b.dataset.routePoi); goMap({ routeTo: [p.x, p.y], color: POI_TYPES[p.type].color, dest: { name: p.name, sub: POI_TYPES[p.type].label, poiId: p.id } }); });
  $$('[data-fav]', root).forEach(b => b.onclick = e => {
    e.stopPropagation();
    const id = b.dataset.fav; const i = state.favorites.indexOf(id);
    i >= 0 ? state.favorites.splice(i, 1) : state.favorites.push(id); save(); haptic(10); syncArtists();
    if (root.classList.contains('sheet')) { closeSheet(); openArtist(id); }
    if (current === 'lineup') renderLineup();
  });
  $$('[data-open]', root).forEach(b => b.onclick = () => play.open(b.dataset.open, ctx));
  $$('[data-order]', root).forEach(b => b.onclick = () => openOrder(b.dataset.order));
  $$('[data-act]', root).forEach(b => {
    const a = b.dataset.act;
    if (a === 'sos') b.onclick = () => sosMenu();
    if (a === 'drank') b.onclick = () => { state.lastWaterAt = Date.now(); save(); toast('Notat', 'Îți amintim din nou peste 2 ore dacă e cald.'); if (current === 'home') renderHome(); };
    if (a === 'buddy') b.onclick = () => toggleBuddy();
    if (a === 'meet') b.onclick = meetUp;
    if (a === 'sim-heat') b.onclick = () => { state.lastWaterAt = Date.now() - 4.2 * 3600000; heatCheck(true); };
    if (a === 'settings') b.onclick = openSettings;
    if (a === 'sq-create') b.onclick = () => askName(createGroup);
    if (a === 'friends-all') b.onclick = () => { heroRun(false); openProfile(); };
    if (a === 'sq-join') b.onclick = () => joinFlow();
    if (a === 'sq-invite') b.onclick = invite;
    if (a === 'sq-copy') b.onclick = () => copy(net.squad.code, 'Cod copiat');
    if (a === 'sq-leave') b.onclick = async () => { const q = net.squad; if (!q || !confirm(`Ieși din „${q.name}”? Membrii lui nu te mai văd pe hartă.`)) return; try { await N.leaveSquad(q.code); renderSquad(); map2d?.update(); } catch (e) { toast('Nu a mers', e.message); } };
  });
  $$('[data-ping]', root).forEach(b => {
    b.onclick = async () => { try { await N.sendPing(b.dataset.ping); haptic(12); toast('Trimis', `„${b.textContent}” a ajuns la grup.`); } catch (e) { toast('Nu a mers', e.message); } };
  });
}

let pendingJoin = null;
// grup nou: un nume (Gașca, Cortul, Familia…) și o culoare automată, diferită de a celorlalte grupuri
function createGroup() {
  const sh = openSheet(`<h2>Grup nou</h2><p class="mute" style="margin:6px 0 12px">Fiecare grup are culoarea lui pe hartă și chatul lui.</p>
    <div class="chips">${['Gașca', 'Cortul', 'Familia', 'Colegii'].map(n => `<button class="chip" data-gn="${n}">${n}</button>`).join('')}</div>
    <label class="field" style="margin-top:12px"><span>Nume</span><input data-name data-group-name maxlength="30" placeholder="ex. Gașca"></label>
    <button class="btn block" style="margin-top:14px" data-ok>Creează</button>`);
  const inp = $('[data-name]', sh);
  $$('[data-gn]', sh).forEach(b => b.onclick = () => { inp.value = b.dataset.gn; });
  $('[data-ok]', sh).onclick = async () => {
    try { const q = await N.createSquad(inp.value.trim()); closeSheet(); state.socialTab = 'groups'; save(); toast(`„${q.name}” e gata`, 'Acum trimite linkul prietenilor.'); renderSquad(); }
    catch (e) { toast('Nu a mers', e.message); }
  };
}
function copy(text, title) {
  (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => toast(title, text)).catch(() => prompt('Copiază:', text));
}
function invite() {
  const s = net.squad; const url = N.inviteLink(s.code);
  const text = `Intră în grupul meu „${s.name}” pe FestOS ca să ne vedem pe harta festivalului. Cod: ${s.code}`;
  if (navigator.share) navigator.share({ title: 'FestOS · invitație', text, url }).catch(() => { });
  else copy(url, 'Link de invitație copiat');
}
// cere numele o singură dată (profil anonim pe server: doar nume + culoare)
function askName(then, force = false) {
  if (net.user && !force) return Promise.resolve(then()).catch(e => toast('Nu a mers', e.message));
  const sh = openSheet(`<h2>Cum să te vadă prietenii?</h2><p class="mute" style="margin:6px 0 14px">Doar un nume, fără email sau telefon. Îl poți șterge oricând din Permisiuni și date.</p>
    <label class="field"><span>Numele tău</span><input data-name maxlength="24" placeholder="ex. Bogdan" value="${esc(net.user?.name || '')}" autocomplete="nickname"></label>
    <button class="btn block" style="margin-top:14px" data-ok>Continuă</button>`);
  const inp = $('[data-name]', sh); setTimeout(() => inp.focus(), 300);
  const ok = async () => {
    const name = inp.value.trim(); if (!name) { inp.focus(); return; }
    try { await N.ensureUser(name); closeSheet(); await then(); } catch (e) { toast('Nu a mers', e.message); }
  };
  $('[data-ok]', sh).onclick = ok; inp.onkeydown = e => { if (e.key === 'Enter') ok(); };
}
async function joinFlow(code) {
  if (!code) {
    const sh = openSheet(`<h2>Intră într-un grup</h2><p class="mute" style="margin:6px 0 14px">Scrie codul de 6 caractere primit de la prieteni.</p>
      <label class="field"><span>Cod grup</span><input data-code maxlength="6" placeholder="ABC234" autocapitalize="characters" autocomplete="off" style="text-transform:uppercase;letter-spacing:.2em;font-weight:800"></label>
      <button class="btn block" style="margin-top:14px" data-ok>Caută grupul</button>`);
    const inp = $('[data-code]', sh); setTimeout(() => inp.focus(), 300);
    $('[data-ok]', sh).onclick = () => { const c = inp.value.trim().toUpperCase(); if (c.length >= 4) { closeSheet(); setTimeout(() => joinFlow(c), 350); } };
    return;
  }
  let pv;
  try { pv = await N.previewSquad(code); } catch (e) { toast('Cod invalid', e.message); return; }
  if (net.squads.some(q => q.code === code)) { go('squad'); toast('Ești deja în grup', pv.name); return; }
  const sh = openSheet(`<p class="mute">Invitație</p><h2 style="margin-top:4px">${esc(pv.name)}</h2>
    <p class="mute" style="margin:6px 0 14px">${pv.members} ${pv.members === 1 ? 'persoană' : 'persoane'} în grup${pv.owner ? `, creat de ${esc(pv.owner)}` : ''}. Membrii își văd locația doar cât au pornit buddy mode.</p>
    ${net.squads.length ? `<p class="note" style="margin-bottom:12px">Grupurile tale de acum rămân; „${esc(pv.name)}” se adaugă lângă ele.</p>` : ''}
    <button class="btn block" data-ok>Intră în grup</button>
    ${/iPhone|iPad/.test(navigator.userAgent) ? `<a class="btn ghost block" style="margin-top:10px" href="festos://join/${code}">Am aplicația FestOS pe iPhone</a>` : ''}`);
  $('[data-ok]', sh).onclick = () => { closeSheet(); askName(async () => { await N.joinSquad(code); go('squad'); toast('Ai intrat în grup', `Pornește buddy mode ca să vă vedeți pe hartă.`); }); };
}

// evenimente live de la grup
const nameOf = d => d?.from?.name || d?.user?.name || d?.by?.name || 'Cineva';
on('net', () => { map2d?.update(); drawMapGroups(); if (current === 'squad' && !document.querySelector('.sheet.open input')) renderSquad(); });
on('net:friends', () => { if (current === 'squad' && !document.querySelector('.sheet.open input')) renderSquad(); });
on('friends', () => { map2d?.update(); refreshFriendChip(); if (current === 'squad' && state.socialTab === 'groups' && !document.querySelector('.sheet.open input')) renderSquad(); });
on('queues', () => map2d?.update());
on('wallet', () => { if (current === 'home' && !document.querySelector('.sheet.open input')) renderHome(); });
on('orders', () => { if (current === 'home' && !document.querySelector('.sheet.open input')) renderHome(); });
on('net:joined', d => { notify(`${nameOf(d)} a intrat în grup`, 'Vă vedeți pe hartă când pornește buddy mode.', { tag: 'squad' }); });
on('net:ping', d => { haptic(30); notify(`${nameOf(d)}: ${d.text}`, 'Atinge ca să vezi unde e pe hartă.', { tag: 'ping-' + d.from.id }); });
on('net:meet', d => {
  if (!d) return;
  notify(`Punct de întâlnire: ${d.name}${d.time ? ` · ${d.time}` : ''}`, `Propus de ${nameOf(d.by ? { from: d.by } : d)} în „${d.squad || 'grup'}”. Confirmă în Social.`, { tag: 'meet' });
  map2d?.update();
});
on('net:chats', () => updateBadges());
on('net:msg', d => { if (d.msg.mine || (current === 'squad' && state.socialTab === 'chat')) return; const c = net.chats.find(x => x.id === d.chat); if (c?.kind === 'channel') return; notify(`${d.msg.from.name.split(' ')[0]}${c?.kind === 'squad' ? ` · ${c.title}` : ''}`, d.msg.text || N.cardText(d.msg.card || {}), { tag: 'msg-' + d.chat }); });
on('net:sos', d => {
  if (!d.active) { notify(`${nameOf(d)} e OK`, 'Alerta SOS a fost anulată.', { tag: 'sos-' + d.user.id }); return; }
  haptic([200, 80, 200, 80, 400]);
  notify(`SOS de la ${nameOf(d)}`, 'Are nevoie de ajutor. Atinge ca să vezi ruta până la ea/el.', { urgent: true, tag: 'sos-' + d.user.id });
  const r = d.x != null ? route([state.me.x, state.me.y], [d.x, d.y]) : null;
  const sh = openSheet(`<h2 style="color:#FF7B92">SOS de la ${esc(nameOf(d))}</h2>
    <p style="margin:8px 0 14px">A apăsat butonul de urgență ${r ? `la ${r.meters} m de tine (${r.minutes} min)` : ''}. Echipa medicală a festivalului a primit și ea alerta.</p>
    <div class="btn-row">${r ? '<button class="btn" data-go-sos>Mergi la ea/el</button>' : ''}<a class="btn danger" href="tel:112">Sună 112</a></div>`);
  const g = sh.querySelector('[data-go-sos]'); if (g) g.onclick = () => { closeSheet(); goMap({ routeTo: [d.x, d.y], color: '#FF4D6D', layer: 'friends', dest: { name: nameOf(d), sub: 'SOS' } }); };
});

function toggleBuddy(after) {
  if (!state.buddy) {
    openSheet(`<h2>Pornești buddy mode?</h2>
      <p style="margin:10px 0" class="mute">Prietenii din grup și prietenii tăi FestOS îți vor vedea poziția pe hartă, iar tu pe a lor. Fiecare persoană trebuie să accepte separat. Poți opri oricând; poziția nu se păstrează după festival.</p>
      <div class="note" style="margin-bottom:14px">Fără semnal, aplicația iOS trimite pozițiile direct între telefoane prin Bluetooth/Wi-Fi.</div>
      <button class="btn block" data-yes>Accept și pornesc</button>`);
    $('.sheet [data-yes]').onclick = () => { state.buddy = true; save(); closeSheet(); renderSquad(); map2d?.update(); N.shareNow(); toast('Buddy mode pornit', net.squad || net.friends.length ? 'Prietenii îți văd poziția cât e pornit. Fiecare își pornește separat buddy mode.' : 'Radu, Ana, Vlad și Ioana au acceptat.'); after?.(); };
  } else { state.buddy = false; state.shareUntil = null; state.shareFor = null; save(); N.shareTick(); renderSquad(); map2d?.update(); }
}

function openSettings() {
  const C = state.consent;
  const row = (k, t, d) => `<div class="row" style="padding:12px 0;border-bottom:1px solid var(--line)"><div class="grow"><h3>${t}</h3><p class="mute" style="font-size:13px">${d}</p></div><button class="switch" role="switch" aria-checked="${C[k]}" data-c="${k}" aria-label="${t}"></button></div>`;
  const body = openPage('Permisiuni și date', `
    ${row('location', 'Localizare', 'Pentru poziția ta pe hartă și rute.')}
    ${row('notifications', 'Notificări', 'Apă, SOS, comori, set-uri favorite.')}
    ${row('camera', 'Cameră', 'Fit Check și after-movie.')}
    ${row('nearby', 'Dispozitive din apropiere', 'Prieteni offline și schimb de cartonașe (iOS).')}
    ${row('analytics', 'CrowdPulse anonim', 'Prezența ta la scene, agregată, fără nume.')}
    <div class="section card"><h3>Cum se partajează locația</h3>
      <p class="mute" style="font-size:13px;margin-top:4px">Cu semnal, grupurile se sincronizează prin serverul FestOS: locația ta pleacă doar la membrii grupurilor tale și la prietenii acceptați, doar cât e pornit buddy mode (sau până expiră partajarea temporară), și nu se salvează pe disc. În Descoperă nu apare niciodată. Fără semnal, aplicația iOS trimite pozițiile direct telefon la telefon prin Bluetooth și Wi-Fi.</p></div>
    <div class="section card"><h3>Server FestOS</h3>
      <p class="mute" style="font-size:13px;margin:4px 0 10px">${net.ok ? `Conectat${net.base ? ` la ${esc(net.base.replace(/^https?:\/\//, ''))}` : ''}. ${net.user ? `Numele tău în grup: <b>${esc(net.user.name)}</b>.` : 'Nu ai încă un profil (se creează când intri într-un grup).'}` : 'Nu sunt conectat. Aplicația merge offline.'}</p>
      <label class="field"><span>Adresa serverului (gol = acest site)</span><input data-srv placeholder="https://festos.up.railway.app" value="${esc(net.base)}" inputmode="url" autocomplete="off"></label>
      <div class="btn-row" style="margin-top:10px"><button class="btn small ghost" data-srv-save>Conectează</button>${net.user ? '<button class="btn small ghost" data-rename>Schimbă numele</button><button class="btn small ghost" data-delacc>Șterge-mă de pe server</button>' : ''}</div></div>
    <div class="section"><h3>Mod prezentare</h3><p class="mute" style="font-size:13px;margin:4px 0 8px">Mută ora festivalului ca să vezi alte seturi. Acum: <b data-clock>${fmt(now())}</b></p>
      <input type="range" min="${17 * 60}" max="${29 * 60}" step="5" value="${Math.round(now())}" data-scrub>
      <div class="btn-row" style="margin-top:10px"><button class="btn small ghost" data-speed="1">Timp real</button><button class="btn small ghost" data-speed="30">×30 mai rapid</button></div>
      <div class="row fotd-demo"><div class="grow"><h3>Fit of the Day · <span data-fday>Ziua ${F.cached()?.today?.n || F.localDay().n}</span></h3><p class="mute" style="font-size:13px">Sari la ziua următoare: se anunță câștigătorii și pornește o rundă nouă.${net.ok ? ' Pe server, cu modul prezentare pornit.' : ''}</p></div><button class="btn small ghost" data-fnext>Ziua următoare</button></div></div>
    <div class="section"><button class="btn ghost block" data-reset>Șterge toate datele mele</button></div>`);
  $$('[data-c]', body).forEach(b => b.onclick = async () => {
    const k = b.dataset.c; const v = !C[k];
    if (v) await requestPermission(k); else C[k] = false;
    save(); b.setAttribute('aria-checked', C[k]);
    if (k === 'location' && !C[k]) stopGps();
  });
  $('[data-srv-save]', body).onclick = async () => {
    const ok = await N.connect($('[data-srv]', body).value.trim());
    toast(ok ? 'Conectat la server' : 'Serverul nu răspunde', ok ? 'Grupurile și clasamentele sunt live.' : 'Verifică adresa (https://…) și că serverul FestOS rulează.');
    closePage(); openSettings();
  };
  const rn = $('[data-rename]', body); if (rn) rn.onclick = () => askName(() => { closePage(); openSettings(); }, true);
  const da = $('[data-delacc]', body); if (da) da.onclick = async () => { if (!confirm('Ștergem profilul, fit-urile și scorurile tale de pe server?')) return; try { await N.deleteAccount(); toast('Gata', 'Datele tale au fost șterse de pe server.'); closePage(); } catch (e) { toast('Nu a mers', e.message); } };
  $('[data-scrub]', body).oninput = e => { setClock(+e.target.value); };
  $$('[data-speed]', body).forEach(b => b.onclick = () => { setClock(now(), +b.dataset.speed); toast('Mod prezentare', b.dataset.speed === '1' ? 'Timp real.' : 'Timpul trece de 30 de ori mai repede.'); });
  $('[data-fnext]', body).onclick = async e => { e.currentTarget.disabled = true; const w = await F.nextDay(); e.currentTarget.disabled = false; if (w) $('[data-fday]', body).textContent = `Ziua ${w.today.n}`; };
  $('[data-reset]', body).onclick = () => { if (confirm('Ștergi toate datele FestOS de pe acest telefon?')) { localStorage.clear(); location.reload(); } };
}

// ======================= permisiuni (cerute real) =======================
const denied = new Set();
export async function requestPermission(k) {
  const C = state.consent;
  try {
    if (k === 'location') {
      if (!('geolocation' in navigator)) throw new Error('indisponibil');
      await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { timeout: 12000 }));
      C.location = true;
    } else if (k === 'notifications') {
      if (!('Notification' in window)) { toast('Notificările necesită instalarea aplicației', 'Pe iPhone: Share → Adaugă pe ecranul principal, apoi deschide FestOS de acolo.'); C.notifications = false; return false; }
      C.notifications = (await Notification.requestPermission()) === 'granted';
      if (!C.notifications) throw new Error('refuzat');
    } else if (k === 'camera') {
      const s = await navigator.mediaDevices.getUserMedia({ video: true }); s.getTracks().forEach(t => t.stop());
      C.camera = true;
    } else if (k === 'nearby') {
      C.nearby = true;
      toast('Prieteni prin Bluetooth', 'Pe iPhone merge în aplicația FestOS. În browser, grupul tău se vede prin internet.');
    } else if (k === 'analytics') C.analytics = true;
  } catch (e) {
    C[k] = false; denied.add(k);
    toast('Permisiune refuzată', 'O poți activa oricând din Setări → Safari sau din Permisiuni și date.');
  }
  save();
  return C[k];
}

// ======================= onboarding =======================
function onboarding() {
  const o = document.createElement('div'); o.className = 'onboard';
  const perms = [
    ['location', 'map', 'Localizare', 'Îți arătăm unde ești pe hartă și cel mai scurt drum. Folosită doar cât e aplicația deschisă.'],
    ['notifications', 'bell', 'Notificări', 'Alertă de caniculă cu cea mai apropiată apă gratuită, SOS de la grup, ghicitori pentru comori.'],
    ['camera', 'camera', 'Cameră', 'Pentru Fit Check și after-movie. Nimic nu se publică fără să apeși tu.'],
    ['nearby', 'bt', 'Prieteni prin Bluetooth', 'Vă găsiți în grup și fără semnal, doar cu acordul fiecăruia. (Doar în aplicația iOS.)'],
    ['analytics', 'pulse', 'CrowdPulse anonim', 'Prezența ta la scene, agregată și fără nume, ajută festivalul să aleagă line-up-ul de anul viitor.'],
  ];
  const render = () => {
    o.innerHTML = `<img class="logo vyra" src="${logoUrl('vyra')}" alt="VYRA"><p class="powered">powered by <img src="../assets/img/logo-white.png" alt="FestOS"></p>
      <h1 style="margin-top:26px;font-size:34px">Festivalul tău,<br>fără cozi și fără griji.</h1>
      <p class="mute" style="margin-top:10px">${FESTIVAL.name} ${FESTIVAL.edition} · ${FESTIVAL.dates}. Alege ce ne lași să folosim; poți schimba oricând.</p>
      <div style="margin-top:18px">${perms.map(([k, ic, t, d]) => `<div class="perm"><span class="pi">${icon(ic, 20)}</span><div class="grow"><h3>${t}</h3><p>${d}</p>
        <div class="state">${state.consent[k] ? `<span class="ok-tag">${icon('check', 14)}Permis</span>` : denied.has(k) ? `<span class="no-tag">Refuzat. Poți activa din Setări.</span><button class="btn small ghost" data-p="${k}">Încearcă din nou</button>` : `<button class="btn small" data-p="${k}">Permite</button><span class="no-tag">sau mai târziu</span>`}</div></div></div>`).join('')}</div>
      <div style="flex:1;min-height:20px"></div>
      <div class="ob-foot"><button class="btn block" data-done>Intră în festival</button></div>`;
    $$('[data-p]', o).forEach(b => b.onclick = async () => { b.disabled = true; b.innerHTML = '<span class="spin"></span>Se cere…'; const ok = await requestPermission(b.dataset.p); haptic(ok ? 12 : [20, 40, 20]); render(); });
    $('[data-done]', o).onclick = () => { state.onboarded = true; save(); o.style.transition = 'opacity .4s, transform .5s var(--out)'; o.style.opacity = 0; o.style.transform = 'scale(1.03)'; setTimeout(() => o.remove(), 450); startDemoMoments(); if (pendingJoin) { const f = pendingJoin; pendingJoin = null; setTimeout(f, 500); } };
  };
  render();
  document.body.appendChild(o);
}

// ======================= bucla live =======================
let heatShown = false;
function heatCheck(force = false) {
  const temp = heatIndex();
  const since = state.lastWaterAt ? (Date.now() - state.lastWaterAt) / 3600000 : 99;
  if (force || (temp >= 28 && since >= 4 && !heatShown)) {
    heatShown = true;
    const w = nearest('water');
    notify(`${force ? 34 : temp}°C și n-ai mai luat apă de 4 ore`, `Apă gratuită la ${w.name}, ${w.r.minutes} min de tine. Atinge Acasă → Du-mă la apă.`, { tag: 'heat' });
  }
}
function startDemoMoments() {
  setTimeout(() => {
    const tr = state.hunt.joined && TREASURES.find(t => t.id === state.hunt.active && !state.hunt.found.includes(t.id));
    if (tr) notify('Ghicitoare nouă 🗝️', tr.riddle, { tag: 'hunt' });
  }, 45000);
}

// Navigare spre următorul favorit: când e momentul să pleci (după drumul de acum, cu mulțimea inclusă),
// primești notificare și, dacă nu faci altceva în aplicație, o propunere de traseu.
const leavePrompted = new Set();
function leaveCheck(t) {
  for (const s of SCHEDULE) {
    if (!state.favorites.includes(s.artist) || leavePrompted.has(s.id) || s.start <= t || s.start - t > 60) continue;
    const l = leaveAt(s);
    if (t < l) continue;
    leavePrompted.add(s.id);
    const a = artistById[s.artist], st = stageById[s.stage];
    const r = route([state.me.x, state.me.y], [st.x, st.y]);
    if (r.meters < 60) continue; // ești deja acolo
    notify(`E timpul să pleci spre ${a.name}`, `Începe la ${fmt(s.start)} pe ${st.name}. Drumul durează ${r.minutes} min${r.crowdedAt ? `, ocolind mulțimea` : ''}.`, { tag: 'leave-' + s.id });
    if (Nav.isNav() || document.querySelector('.sheet.open') || document.querySelector('.page.open')) continue;
    const sh = openSheet(`<p class="mute" style="font-size:13px">Din planul tău</p>
      <div class="row" style="margin:10px 0 14px"><span class="avatar" style="width:56px;height:56px">${portrait(a)}</span><div class="grow"><h2>${a.name}</h2><p class="mute" style="font-size:14px">${st.name} · începe la ${fmt(s.start)}</p></div></div>
      <div class="stats"><div class="stat"><b>${Math.max(0, Math.round(s.start - t))} min</b><span>până începe</span></div><div class="stat"><b>${r.minutes} min</b><span>de mers</span></div><div class="stat"><b>${fmt(t + r.minutes)}</b><span>ajungi la</span></div></div>
      <div class="btn-row"><button class="btn" data-go-fav>${icon('route', 18)}Pornește navigarea</button><button class="btn ghost" data-later>Mai târziu</button></div>`);
    $('[data-go-fav]', sh).onclick = () => { closeSheet(); goMap({ routeTo: [st.x, st.y], color: st.color, dest: { name: st.name, sub: `${a.name} la ${fmt(s.start)}` } }); };
    $('[data-later]', sh).onclick = closeSheet;
    break;
  }
}

let lastMin = -1;
function tick() {
  const t = now();
  $$('[data-clock]').forEach(e => e.textContent = fmt(t));
  tickOrders();
  $$('[data-prog]').forEach(e => { const s = SCHEDULE.find(x => x.id === e.dataset.prog); if (s) e.style.width = `${setProgress(s, t) * 100}%`; });
  const m = Math.floor(t);
  if (m !== lastMin) {
    lastMin = m;
    map2d?.update(); map3d?.update(); renderRail();
    play.onMinute(t, ctx);
    N.postScores({ league: play.leaguePoints(t) });
    leaveCheck(t);
    queueWatchCheck(t);
  }
}
// favorite de coadă: când locul cu stea ajunge la coadă mică, notificare și steaua se scoate singură
function queueWatchCheck(t) {
  const w = state.queueWatch || {}; let changed = false;
  for (const id of Object.keys(w)) {
    const p = POIS.find(x => x.id === id); const q = p && queue(p, t);
    if (!q) { delete w[id]; changed = true; continue; }
    if (q.min > QUEUE_OK) continue;
    delete w[id]; changed = true;
    const r = route([state.me.x, state.me.y], [p.x, p.y]);
    notify(`Coadă mică la ${p.name}: ${q.min} min`, `Ajungi în ${r.minutes} min. Am scos locul de la favorite.`, { tag: 'q-' + id });
  }
  if (changed) { state.queueWatch = { ...w }; save(); map2d?.update(); }
}
on('tick', () => { lastMin = -1; tick(); if (current === 'home') renderHome(); if (current === 'lineup') renderLineup(); });
on('me', () => { map2d?.update(); play.onMove(ctx); Nav.onMove(); });

initOrders({ goMap });
initSearch({ openPoiOnMap, openStageOnMap, openArtist, openMenu });

// ======================= start =======================
const start = (location.hash || '#home').slice(1);
initSocial({ goMap, go, openArtist, toggleBuddy, triggerSos, sosMenu, askName, joinFlow, invite, copy, topbar, bindCommon, openSettings });
go(TABS.some(t => t.id === start) ? start : 'home');
requestAnimationFrame(placeIndicator);
setInterval(tick, 1000);
const embedded = new URLSearchParams(location.search).has('embed');
if (embedded) document.body.classList.add('embed');
if (new URLSearchParams(location.search).has('inframe')) document.body.classList.add('inframe');
// FestOS hub: fără cont sau fără festival deschis, pornești din lista de festivaluri; ?hub îl deschide oricum (pentru capturi)
initHub({ showFriend: f => showFriendAt(f), enter: () => { current === 'home' ? (renderHome(), placeIndicator()) : go('home'); if (!state.onboarded && !embedded) onboarding(); else startDemoMoments(); } });
const wantHub = new URLSearchParams(location.search).has('hub');
// la pornire: fără cont -> login; cu cont -> hub-ul FestOS cu biletele (festivalul se deschide din „Intră în festival”)
if (wantHub || !embedded) { heroRun(false); openHub(); }
else if (!state.onboarded && !embedded) onboarding(); else startDemoMoments();
setTimeout(() => heatCheck(), 60000);

// service worker = funcționare offline
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => { });
const onlineFlag = () => document.body.classList.toggle('offline', !navigator.onLine);
addEventListener('online', onlineFlag); addEventListener('offline', onlineFlag); onlineFlag();

// ======================= server FestOS (grupuri reale) =======================
const joinCode = new URLSearchParams(location.search).get('join');
const fitId = new URLSearchParams(location.search).get('fit'); // linkul de vot /f/<id>
if (joinCode || fitId) history.replaceState(null, '', location.pathname + location.hash);
on('session-expired', sessionExpired);
N.connect().then(ok => {
  if (ok && state.account && !N.net.user) sessionExpired();
  else if (ok) needsVerify();
  if (joinCode) {
    if (!ok) { toast('Invitația are nevoie de serverul FestOS', 'Deschide linkul cu semnal, de pe site-ul FestOS.'); return; }
    const go2 = () => joinFlow(joinCode);
    if (document.querySelector('.onboard')) pendingJoin = go2; else go2();
  }
  if (fitId) {
    if (!ok) { toast('Fit-ul are nevoie de internet', 'Deschide linkul din nou când ai semnal.'); return; }
    const go3 = () => play.openFit(fitId, ctx);
    if (document.querySelector('.onboard')) pendingJoin = go3; else go3();
  }
});

// când apare o versiune nouă a aplicației, pagina se reîncarcă o singură dată
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}
