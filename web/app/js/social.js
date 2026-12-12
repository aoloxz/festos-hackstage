// Social (#squad): hub social pe 4 sub-tab-uri — Grupuri (Find My Friends), Chat, Descoperă, Profil de festival.
// Confidențialitate: locația pleacă doar la grupurile tale și la prietenii acceptați, doar cât e pornit buddy mode
// (sau până expiră partajarea temporară). În Descoperă nu apare niciodată locația.
import { STAGES, POIS, SCHEDULE, ARTISTS, GENRES, FESTIVAL } from './data.js';
import { state, save, on, now, fmt, playing, route, bestMeetingPoint, friends, stageById, artistById } from './store.js';
import { icon, artistPhoto, portrait } from './art.js';
import { $, $$, esc, openSheet, closeSheet, openPage, closePage, toast, haptic } from './ui.js';
import * as N from './net.js';

const { net } = N;
let ctx = null; // goMap, go, openArtist, toggleBuddy, triggerSos, askName, joinFlow, invite, copy, topbar, bindCommon, openSettings
export function initSocial(c) { ctx = c; }

const TABS = [['groups', 'Grupuri'], ['chat', 'Chat'], ['discover', 'Descoperă'], ['profile', 'Profil']];
const online = () => net.ok && !!net.user;
const first = n => String(n || '').split(' ')[0];
const ago = at => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'acum' : m < 60 ? `acum ${m} min` : `acum ${Math.round(m / 60)} h`; };
const clock = at => new Date(at).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
const countdown = until => { const s = Math.max(0, Math.round((until - Date.now()) / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h ${m} min` : `${m} min`; };
export const ava = (u, cls = '') => u?.photo
  ? `<span class="sx-ava ${cls}"><img src="${esc(N.media(u.photo))}" alt="" loading="lazy"></span>`
  : `<span class="sx-ava ${cls}" style="--c:${u?.color || '#7b6aa8'}">${esc((u?.name || '?').trim()[0]?.toUpperCase() || '?')}</span>`;
const meAva = () => ava({ ...(net.user || {}), name: net.user?.name || state.account?.name || 'Tu', photo: net.user?.photo || null, color: '#D6FF54' });
// reperele din care alegi punctul de întâlnire
const LANDMARKS = () => [
  ...POIS.filter(p => p.type === 'meet'),
  ...STAGES.map(s => ({ id: s.id, name: s.name, x: s.x, y: s.y + 60, type: 'stage' })),
  ...POIS.filter(p => p.id === 'f1' || p.type === 'gate'),
];
const fest = () => net.user?.fest || { artists: [], vis: 'friends', discover: false, adult: false, editions: 1, age: null, status: '' };

// ======================================================================= pagina
let el = null;
export function renderSocial(root) {
  el = root;
  const tab = TABS.some(t => t[0] === state.socialTab) ? state.socialTab : 'groups';
  const sq = net.squads.length, fr = net.friends.length;
  const sub = !online() ? 'Grupuri, chat și oameni noi la ' + FESTIVAL.name
    : sq ? `${sq} ${sq === 1 ? 'grup' : 'grupuri'}${fr ? ` · ${fr} ${fr === 1 ? 'prieten' : 'prieteni'}` : ''}`
    : fr ? `${fr} ${fr === 1 ? 'prieten' : 'prieteni'} pe FestOS · niciun grup încă` : 'Încă nu ești într-un grup';
  root.innerHTML = `${ctx.topbar(`<button class="sos-mini" data-sos-pill>${icon('sos', 15)}SOS</button>`)}
    <div class="sx-head"><h1>Social</h1><p class="mute">${esc(sub)}</p></div>
    <div class="sx-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-sx="${k}" aria-selected="${k === tab}">${l}${k === 'chat' && net.unread > 0 ? `<i class="sx-badge">${net.unread > 99 ? '99+' : net.unread}</i>` : ''}</button>`).join('')}</div>
    <div class="sx-body" data-sx-body></div>
    <div class="sos-band" role="button" tabindex="0" aria-label="SOS: urgență medicală sau raportează o problemă" data-sos-band>${icon('sos', 18)}<span><b>SOS</b> · urgență sau problemă</span><a href="tel:112" data-112>112</a></div>`;
  ctx.bindCommon(root);
  $$('[data-sx]', root).forEach(b => b.onclick = () => { state.socialTab = b.dataset.sx; save(); renderSocial(root); root.scrollTop = 0; });
  $('[data-sos-pill]', root).onclick = () => ctx.sosMenu();
  $('[data-sos-band]', root).addEventListener('click', e => { if (!e.target.closest('[data-112]')) ctx.sosMenu(); });
  const body = $('[data-sx-body]', root);
  ({ groups, chat: chatTab, discover: discoverTab, profile: profileTab })[tab](body);
}
const rerender = () => { if (el && el.isConnected && !document.querySelector('.sheet.open input:focus, .sheet.open textarea:focus')) renderSocial(el); };

function needAccount(body, what) {
  body.innerHTML = `<div class="card sx-empty">${icon('users', 34)}<h3>${what}</h3>
    <p class="mute">${net.ok ? 'Ai nevoie doar de un nume (sau contul tău FestOS). Fără email sau telefon.' : 'Serverul FestOS nu răspunde acum. Grupurile și chatul revin când ai semnal.'}</p>
    ${net.ok ? '<button class="btn" data-sx-login>Continuă</button>' : ''}</div>`;
  $('[data-sx-login]', body)?.addEventListener('click', () => ctx.askName(() => rerender()));
}

// ======================================================================= GRUPURI
function groups(body) {
  if (!online()) return groupsOffline(body);
  const act = net.squad;
  const fr = friendsHere();
  body.innerHTML = `${privacyBanner()}
    <div class="sx-sec-head"><h2>Grupurile tale</h2></div>
    <div class="sx-groups">${net.squads.map(q => `<button class="sx-group${q.code === act?.code ? ' on' : ''}" data-grp="${q.code}" style="--g:${q.color}"><i></i><b>${esc(q.name)}</b><small>${q.members.length}</small></button>`).join('')}
      <button class="sx-group add" data-act="sq-create">${icon('plus', 16)}<b>Creează grup</b></button>
      <button class="sx-group add" data-act="sq-join">${icon('invite', 16)}<b>Am un cod</b></button></div>
    ${act ? groupCard(act) : `<div class="card sx-empty">${icon('users', 34)}<h3>Nu ești încă într-un grup</h3><p class="mute">Creează unul (ex. Gașca, Cortul, Familia) și trimite linkul. Vă vedeți pe hartă doar cu acordul fiecăruia.</p>
      <div class="btn-row"><button class="btn" data-act="sq-create">Creează grup</button><button class="btn ghost" data-act="sq-join">Am un cod</button></div></div>`}
    ${act ? meetCard(act) : ''}
    ${act ? `<div class="sx-sec-head"><h2>În ${esc(act.name)}</h2><span class="mute">${act.members.length - 1} ${act.members.length === 2 ? 'persoană' : 'persoane'}</span></div>
      <div class="sx-people">${act.members.filter(m => !m.me).map(m => personRow(m, act)).join('') || '<p class="mute sx-pad">Ești singur în grup. Trimite linkul de invitație.</p>'}</div>
      ${undoKick && undoKick.code === act.code && undoKick.until > Date.now() ? `<button class="sx-undo" data-unkick>${icon('route', 15)}L-ai scos pe ${esc(first(undoKick.name))} din greșeală? Primește-l înapoi</button>` : ''}` : ''}
    ${fr.length ? `<div class="sx-sec-head"><h2>Prieteni la ${esc(FESTIVAL.name)}</h2><button class="sx-link" data-act="friends-all">Toți</button></div>
      <div class="sx-people">${fr.map(f => personRow(f, null)).join('')}</div>` : net.friends.length ? '' : `<button class="sx-addfr" data-act="friends-all">${icon('userPlus', 20)}<span><b>Adaugă prieteni</b><small>Caută-i după @handle. Prietenii acceptați te pot vedea pe hartă cât ai buddy mode pornit.</small></span>${icon('chev', 16)}</button>`}
    <div class="sx-perm"><button class="btn ghost block" data-act="settings">${icon('shield', 18)}Permisiuni și date</button></div>`;
  ctx.bindCommon(body);
  bindGroups(body);
}
let undoKick = null; // ultimul membru scos, ca să-l poți primi înapoi un minut
function friendsHere() {
  const inGroup = new Set(net.squad?.members.map(m => m.id) || []);
  return net.friends.filter(f => !inGroup.has(f.id) && (f.going === (state.activeFest || 'vyra') || f.loc));
}
function privacyBanner() {
  const names = net.squads.map(q => q.name);
  if (!state.buddy) return `<div class="sx-privacy off">${icon('eyeOff', 16)}<span class="grow">Locația ta e ascunsă</span><button data-act="buddy">Pornește</button></div>`;
  const who = names.length ? names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2}` : '') : 'prietenii tăi';
  return `<div class="sx-privacy"><i class="live-dot"></i><span class="grow">Locația ta: vizibilă pentru <b>${esc(who)}</b>${state.shareUntil ? ` · expiră în <b data-cd>${countdown(state.shareUntil)}</b>` : ''}</span><button data-stop-share>Oprește</button></div>`;
}
const fresh = l => !l ? 'off' : Date.now() - l.at < 2 * 60000 ? 'now' : Date.now() - l.at < 12 * 60000 ? 'min' : 'off';
function groupCard(q) {
  const vis = q.members.filter(m => m.me ? state.buddy : m.loc).length;
  return `<div class="card sx-gcard" style="--g:${q.color}">
    <div class="row"><div class="sx-stack">${q.members.slice(0, 5).map(m => m.me ? meAva() : ava(m)).join('')}${q.members.length > 5 ? `<span class="sx-ava more">+${q.members.length - 5}</span>` : ''}</div>
      <div class="grow"><h3>${esc(q.name)} <button class="sx-icon-btn" data-grp-edit aria-label="Redenumește grupul">${icon('pen', 13)}</button></h3>
      <span class="sx-chip ${state.buddy ? 'on' : ''}">${state.buddy ? `Buddy mode pornit · ${vis}/${q.members.length} vizibili` : `Buddy mode oprit · ${vis}/${q.members.length} vizibili`}</span></div></div>
    <div class="sx-code"><span class="mute">Cod</span><button class="code-pill" data-act="sq-copy" aria-label="Copiază codul">${q.code}${icon('copy', 14)}</button><button class="btn small" data-act="sq-invite">${icon('share', 16)}Invită</button></div>
    <div class="sx-buddy"><div class="grow"><h4>Buddy mode</h4><p class="mute">Vă vedeți pe hartă doar cât e pornit, doar cu acordul fiecăruia.</p></div><button class="switch" role="switch" aria-checked="${state.buddy}" data-act="buddy" aria-label="Buddy mode"></button></div>
    <div class="sx-temp"><p>${icon('clock', 15)}Trimite locația temporar</p><div class="chips">${[['15m', '15 min'], ['1h', '1 h'], ['set', 'Până la finalul setului']].map(([k, l]) => `<button class="chip${state.buddy && state.shareFor === k ? ' on' : ''}" data-share="${k}">${l}</button>`).join('')}</div>
      ${state.buddy && state.shareUntil ? `<p class="sx-timer">${icon('clock', 14)}Se oprește singură în <b data-cd>${countdown(state.shareUntil)}</b></p>` : ''}</div>
    <button class="sx-leave" data-act="sq-leave">Părăsește „${esc(q.name)}”</button>
  </div>`;
}
function personRow(m, q) {
  const l = m.loc && !(m.loc.until && m.loc.until < Date.now()) ? m.loc : null;
  const r = l ? route([state.me.x, state.me.y], [l.x, l.y]) : null;
  const fr = fresh(l);
  const sub = l ? `${r.meters} m · ${r.minutes} min de mers` : m.online ? 'online · nu partajează locația' : 'offline';
  const seen = l ? (fr === 'now' ? 'acum' : ago(l.at)) : '';
  return `<div class="sx-person">
    <button class="sx-pmain" ${l ? `data-p-map="${m.id}"` : `data-p-open="${m.id}"`}>${ava(m)}<i class="sx-fresh ${fr}" title="${fr === 'now' ? 'actualizat acum' : fr === 'min' ? 'acum câteva minute' : 'offline'}"></i>
      <span class="grow"><b>${esc(m.name)}</b><small>${sub}</small>
      <small class="sx-meta">${l ? `<em class="f-${fr}">${seen}</em>` : ''}${l?.battery != null ? `<span>${icon('battery', 13)}${l.battery}%</span>` : ''}${l ? `<span title="Și-a dat acordul să fie văzut">${icon('shield', 12)}acord</span>` : ''}${l?.mode === 'demo' && fr === 'off' ? '<span>prin Bluetooth</span>' : ''}</small></span></button>
    <div class="sx-acts">
      <button ${l ? `data-p-go="${m.id}"` : 'disabled'} aria-label="Du-mă la ${esc(first(m.name))}">${icon('route', 17)}</button>
      <button data-p-msg="${m.id}" aria-label="Mesaj">${icon('chat', 17)}</button>
      <button data-p-ping="${m.id}" aria-label="Ping „Unde ești?”">${icon('wave', 17)}</button>
      ${q && q.owner === net.user?.id && !m.me ? `<button class="sx-kick" data-p-kick="${m.id}" aria-label="Scoate pe ${esc(first(m.name))} din grup">${icon('x', 17)}</button>` : ''}
    </div></div>`;
}
const findPerson = id => net.squads.flatMap(q => q.members).find(m => m.id === id) || net.friends.find(f => f.id === id);
function bindGroups(body) {
  $$('[data-grp]', body).forEach(b => b.onclick = async () => { if (b.dataset.grp === net.squad?.code) return; try { await N.setActiveSquad(b.dataset.grp); haptic(6); rerender(); } catch (e) { toast('Nu a mers', e.message); } });
  $('[data-grp-edit]', body)?.addEventListener('click', () => renameGroup(net.squad));
  $$('[data-share]', body).forEach(b => b.onclick = () => shareFor(b.dataset.share));
  $('[data-stop-share]', body)?.addEventListener('click', stopShare);
  $$('[data-p-map]', body).forEach(b => b.onclick = () => { const m = findPerson(b.dataset.pMap); ctx.goMap({ focus: [m.loc.x, m.loc.y], layer: 'friends' }); });
  $$('[data-p-open]', body).forEach(b => b.onclick = () => { const m = findPerson(b.dataset.pOpen); toast(m.name, m.online ? 'E online, dar nu își partajează locația acum.' : 'Offline. Când pornește buddy mode, apare pe hartă.'); });
  $$('[data-p-go]', body).forEach(b => b.onclick = () => { const m = findPerson(b.dataset.pGo); ctx.goMap({ routeTo: [m.loc.x, m.loc.y], color: N.groupOf(m.id)?.color || m.color, dest: { name: first(m.name), sub: 'prieten' } }); });
  $$('[data-p-msg]', body).forEach(b => b.onclick = () => messagePerson(b.dataset.pMsg));
  $$('[data-p-kick]', body).forEach(b => b.onclick = () => {
    const q = net.squad, m = q?.members.find(x => x.id === b.dataset.pKick); if (!q || !m) return;
    const sh = openSheet(`<h2>Scoți pe ${esc(m.name)} din „${esc(q.name)}”?</h2>
      <p class="mute" style="margin:6px 0 16px">Nu mai vede grupul, chatul și locațiile voastre. Nu mai poate intra cu același cod până nu îl primești înapoi.</p>
      <button class="btn danger block" data-kick-ok>${icon('x', 18)}Scoate din grup</button><button class="btn ghost block" style="margin-top:8px" data-kick-no>Anulează</button>`);
    $('[data-kick-no]', sh).onclick = closeSheet;
    $('[data-kick-ok]', sh).onclick = async () => {
      try {
        await N.kickMember(q.code, m.id); closeSheet(); haptic(14); rerender();
        toast(`${first(m.name)} a fost scos din grup`, 'Dacă a fost o greșeală, îl poți primi înapoi.', { ms: 6000 });
        undoKick = { code: q.code, id: m.id, name: m.name, until: Date.now() + 60000 }; rerender();
      } catch (e) { toast('Nu a mers', e.message); }
    };
  });
  const uk = $('[data-unkick]', body); if (uk) uk.onclick = async () => { const u = undoKick; undoKick = null; try { await N.unbanMember(u.code, u.id); toast(`${first(u.name)} e din nou în grup`, 'A revenit direct, fără cod nou.'); } catch (e) { toast('Nu a mers', e.message); } rerender(); };
  $$('[data-p-ping]', body).forEach(b => b.onclick = async () => { const m = findPerson(b.dataset.pPing); try { await N.sendPing('where', m.id); haptic(12); toast('Ping trimis', `${first(m.name)} a primit „Unde ești?”.`); } catch (e) { toast('Nu a mers', e.message); } });
  bindMeet(body);
  tickCountdown(body);
}
let cdTimer = 0;
function tickCountdown(root) {
  clearInterval(cdTimer);
  if (!state.shareUntil) return;
  cdTimer = setInterval(() => {
    if (!root.isConnected) return clearInterval(cdTimer);
    if (!state.shareUntil || state.shareUntil < Date.now()) { clearInterval(cdTimer); N.shareTick(); rerender(); return; }
    $$('[data-cd]', root).forEach(x => x.textContent = countdown(state.shareUntil));
  }, 15000);
}
function setEnd() {
  // setul la care ești: scena cea mai apropiată care cântă acum
  const t = now();
  const near = STAGES.map(s => ({ s, d: Math.hypot(s.x - state.me.x, s.y - state.me.y), slot: playing(s.id, t) })).filter(x => x.slot).sort((a, b) => a.d - b.d)[0];
  return near ? { ms: Math.max(5, near.slot.end - t) * 60000 / (state.clock.speed || 1), name: artistById[near.slot.artist].name, end: fmt(near.slot.end) } : null;
}
function shareFor(k) {
  let ms = k === '15m' ? 15 * 60000 : k === '1h' ? 3600000 : null, label = k === '15m' ? '15 minute' : '1 oră';
  if (k === 'set') { const e = setEnd(); if (!e) { toast('Nicio scenă nu cântă acum', 'Alege 15 min sau 1 h.'); return; } ms = e.ms; label = `finalul setului ${e.name} (${e.end})`; }
  const apply = () => { state.buddy = true; state.shareUntil = Date.now() + ms; state.shareFor = k; save(); N.shareNow(); haptic(10); toast('Locația ta e vizibilă temporar', `Până la ${label}. Apoi se oprește singură.`); rerender(); };
  if (state.buddy) apply(); else ctx.toggleBuddy(apply, { silent: true });
}
function stopShare() { state.buddy = false; state.shareUntil = null; state.shareFor = null; save(); N.shareTick(); toast('Locația ta e ascunsă', 'Nimeni nu te mai vede pe hartă.'); rerender(); }
on('share-expired', () => { toast('Partajarea temporară s-a încheiat', 'Locația ta nu mai e vizibilă.'); state.shareFor = null; save(); rerender(); });
function renameGroup(q) {
  const sh = openSheet(`<h2>Grupul tău</h2><label class="field" style="margin-top:12px"><span>Nume</span><input data-gname maxlength="30" value="${esc(q.name)}"></label>
    <p class="mute" style="margin:14px 0 8px;font-size:13px">Culoarea pinilor pe hartă</p>
    <div class="sx-colors">${['#D6FF54', '#22D3EE', '#F472B6', '#FB923C', '#A78BFA'].map(c => `<button data-gc="${c}" style="--g:${c}" aria-pressed="${c === q.color}"></button>`).join('')}</div>
    <button class="btn block" style="margin-top:16px" data-ok>Salvează</button>`);
  let color = q.color;
  $$('[data-gc]', sh).forEach(b => b.onclick = () => { color = b.dataset.gc; $$('[data-gc]', sh).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('[data-ok]', sh).onclick = async () => { try { await N.editSquad(q.code, { name: $('[data-gname]', sh).value.trim(), color }); closeSheet(); rerender(); } catch (e) { toast('Nu a mers', e.message); } };
}

// ---- punct de întâlnire: reper + oră, confirmări, pin pe hartă ----
function meetCard(q) {
  const m = q.meet;
  if (!m) return `<button class="card sx-meet empty" data-meet-new><span class="sx-flag">${icon('flag', 20)}</span><span class="grow"><b>Punct de întâlnire</b><small>Alege un reper de pe hartă și ora. Toți primesc ruta.</small></span>${icon('plus', 18)}</button>`;
  const yes = m.yes.map(id => q.members.find(x => x.id === id)).filter(Boolean);
  const me = q.members.find(x => x.me)?.id;
  const mine = m.yes.includes(me) ? 'yes' : m.no.includes(me) ? 'no' : null;
  const r = m.x != null ? route([state.me.x, state.me.y], [m.x, m.y]) : null;
  return `<div class="card sx-meet" style="--g:${q.color}">
    <div class="row"><span class="sx-flag">${icon('flag', 20)}</span><div class="grow"><p class="mute">Punct de întâlnire · ${esc(q.name)}</p><h3>${esc(m.name)}${m.time ? ` · ${m.time}` : ''}</h3>
      <p class="mute sx-sm">${r ? `${r.minutes} min de mers · ` : ''}propus de ${esc(first(m.by?.name))}</p></div><button class="sx-icon-btn" data-meet-new aria-label="Schimbă punctul">${icon('pen', 14)}</button></div>
    <div class="sx-rsvp"><div class="sx-stack sm">${yes.slice(0, 5).map(x => x.me ? meAva() : ava(x)).join('')}</div><b>${m.yes.length}/${q.members.length} vin</b>${m.no.length ? `<span class="mute">· ${m.no.length} nu pot</span>` : ''}</div>
    <div class="btn-row"><button class="btn small ${mine === 'yes' ? '' : 'ghost'}" data-rsvp="yes">${icon('check', 15)}Vin</button><button class="btn small ${mine === 'no' ? 'danger' : 'ghost'}" data-rsvp="no">Nu pot</button><button class="btn small ghost" data-meet-go>${icon('route', 15)}Navighează</button></div>
  </div>`;
}
function bindMeet(body) {
  $$('[data-meet-new]', body).forEach(b => b.onclick = () => pickLandmark({ title: 'Punct de întâlnire', cta: 'Trimite grupului', then: async p => { try { await N.sendMeet(p); toast(`Ne vedem la ${p.name}`, `${p.time ? `La ${p.time}. ` : ''}Grupul a primit punctul și ruta.`); rerender(); } catch (e) { toast('Nu a mers', e.message); } } }));
  $$('[data-rsvp]', body).forEach(b => b.onclick = async () => { try { await N.rsvp(b.dataset.rsvp); haptic(8); rerender(); } catch (e) { toast('Nu a mers', e.message); } });
  $('[data-meet-go]', body)?.addEventListener('click', () => { const m = net.squad.meet; ctx.goMap({ routeTo: [m.x, m.y], color: net.squad.color, layer: 'friends', dest: { name: m.name, sub: `punct de întâlnire${m.time ? ` · ${m.time}` : ''}`, poiId: m.poi } }); });
}
// alegerea unui reper + oră (folosită și din chat, pentru cardul „Ne vedem la…”)
function pickLandmark({ title, cta, then, withTime = true }) {
  const pts = [{ x: state.me.x, y: state.me.y }, ...friends()];
  const best = pts.length > 1 ? bestMeetingPoint(pts) : null;
  const t = Math.ceil((now() + 20) / 5) * 5;
  const list = LANDMARKS();
  const sh = openSheet(`<h2>${title}</h2><p class="mute" style="margin:4px 0 12px">Alege un reper de pe hartă${withTime ? ' și ora' : ''}.</p>
    ${best ? `<button class="sx-lm best" data-lm="${best.id}"><span class="sx-flag">${icon('sparkles', 18)}</span><span class="grow"><b>${esc(best.name)}</b><small>Sugestie: toți ajung în maxim ${best.worst} min</small></span></button>` : ''}
    <div class="sx-lms">${list.map(p => `<button class="sx-lm" data-lm="${p.id}"><span class="sx-flag ${p.type}">${icon(p.type === 'stage' ? 'music' : p.type === 'gate' ? 'gate' : p.type === 'food' ? 'food' : 'flag', 16)}</span><span class="grow"><b>${esc(p.name)}</b><small>${route([state.me.x, state.me.y], [p.x, p.y]).minutes} min de tine</small></span></button>`).join('')}</div>
    ${withTime ? `<label class="field" style="margin-top:12px"><span>Ora</span><input type="time" data-time value="${fmt(t)}"></label>` : ''}
    <button class="btn block" style="margin-top:14px" data-ok disabled>${cta}</button>`);
  let sel = null;
  $$('[data-lm]', sh).forEach(b => b.onclick = () => { sel = list.find(p => p.id === b.dataset.lm) || best; $$('[data-lm]', sh).forEach(x => x.classList.toggle('on', x.dataset.lm === b.dataset.lm)); $('[data-ok]', sh).disabled = false; });
  $('[data-ok]', sh).onclick = () => { if (!sel) return; const time = $('[data-time]', sh)?.value || null; closeSheet(); then({ id: sel.id, poi: sel.id, name: sel.name, x: sel.x, y: sel.y, time }); };
}

// fără server: prietenii demo din buddy mode, ca aplicația să meargă și offline
function groupsOffline(body) {
  const fr = friends();
  body.innerHTML = `${privacyBanner()}
    <div class="card sx-empty sm">${icon('users', 26)}<p class="mute">${net.ok ? 'Intră cu un nume ca să creezi grupuri reale și să vorbești în chat.' : 'Serverul FestOS nu răspunde acum. Mai jos sunt prietenii din grupul demo; fără semnal, aplicația iOS folosește Bluetooth.'}</p>
      ${net.ok ? '<button class="btn small" data-sx-login>Intră</button>' : ''}</div>
    <div class="card sx-buddy solo"><div class="grow"><h4>Buddy mode</h4><p class="mute">Vă vedeți pe hartă doar cât e pornit.</p></div><button class="switch" role="switch" aria-checked="${state.buddy}" data-act="buddy" aria-label="Buddy mode"></button></div>
    ${state.buddy ? `<div class="sx-people">${fr.map(f => { const r = route([state.me.x, state.me.y], [f.x, f.y]); return `<div class="sx-person"><button class="sx-pmain" data-friend="${f.id}">${ava(f)}<i class="sx-fresh ${/Bluetooth/.test(f.seen) ? 'off' : 'now'}"></i><span class="grow"><b>${esc(f.name)}</b><small>${r.meters} m · ${r.minutes} min de mers</small><small class="sx-meta"><em>${esc(f.seen)}</em><span>${icon('battery', 13)}${f.battery}%</span></small></span></button></div>`; }).join('')}</div>
      <button class="btn block" style="margin-top:12px" data-act="meet">${icon('meet', 18)}Găsește punct de întâlnire</button>` : ''}
    <div class="sx-perm"><button class="btn ghost block" data-act="settings">${icon('shield', 18)}Permisiuni și date</button></div>`;
  ctx.bindCommon(body);
  $('[data-sx-login]', body)?.addEventListener('click', () => ctx.askName(() => rerender()));
}

// ======================================================================= CHAT
let chatFilter = 'all';
function chatTab(body) {
  if (!online()) return needAccount(body, 'Festival Chat');
  const F = [['all', 'Toate'], ['squad', 'Găști'], ['dm', 'Prieteni'], ['channel', 'Festival live']];
  const unreadOf = k => net.chats.filter(c => c.kind === k).reduce((n, c) => n + c.unread, 0);
  const pick = net.chats.filter(c => chatFilter === 'all' || c.kind === chatFilter);
  const byLast = (a, b) => (b.last?.at || 0) - (a.last?.at || 0);
  const priv = pick.filter(c => c.kind !== 'channel').filter(c => c.kind === 'squad' || c.last || chatFilter === 'dm').sort(byLast);
  const pub = pick.filter(c => c.kind === 'channel');
  body.innerHTML = `<div class="chips sx-filters">${F.map(([k, l]) => `<button class="chip${chatFilter === k ? ' on' : ''}" data-cf="${k}">${l}${k !== 'all' && k !== 'channel' && unreadOf(k) ? ` <i class="sx-dot"></i>` : ''}</button>`).join('')}</div>
    ${chatFilter !== 'channel' ? `${priv.length ? `<div class="sx-inbox">${priv.map(chatRow).join('')}</div>` : chatFilter === 'channel' ? '' : `<p class="mute sx-pad">${chatFilter === 'dm' ? 'Încă nu ai prieteni. Adaugă-i după @handle sau din Descoperă.' : chatFilter === 'squad' ? 'Fiecare grup are automat chatul lui. Creează unul din Grupuri.' : 'Niciun mesaj încă. Scrie grupului sau unui prieten.'}</p>`}` : ''}
    ${chatFilter === 'all' && net.friends.some(f => !net.chats.find(c => c.kind === 'dm' && c.handle === f.handle)?.last) ? `<button class="sx-link sx-newdm" data-newdm>${icon('plus', 15)}Mesaj nou către un prieten</button>` : ''}
    ${pub.length ? `<div class="sx-sec-head"><h2>Festival live</h2><span class="mute">canale publice · moderate</span></div><div class="sx-inbox">${pub.map(chatRow).join('')}</div>` : ''}`;
  $$('[data-cf]', body).forEach(b => b.onclick = () => { chatFilter = b.dataset.cf; chatTab(body); });
  $$('[data-chat]', body).forEach(b => b.onclick = () => openConversation(b.dataset.chat));
  $('[data-newdm]', body)?.addEventListener('click', newDm);
  if (!net.chats.length) N.loadChats();
}
function chatRow(c) {
  const pic = c.kind === 'squad' ? `<span class="sx-ava grp" style="--c:${c.color}">${icon('users', 18)}</span>`
    : c.kind === 'channel' ? `<span class="sx-ava ch">${icon('hash', 18)}</span>` : ava({ name: c.title, photo: c.photo, color: c.color });
  const last = c.last ? `${c.last.mine ? 'Tu: ' : c.kind !== 'dm' && c.last.from ? `${esc(c.last.from)}: ` : ''}${esc(c.last.text)}` : c.kind === 'channel' ? esc(c.desc || '') : 'Scrie primul mesaj';
  return `<button class="sx-crow${c.unread ? ' unread' : ''}" data-chat="${c.id}">${pic}<span class="grow"><b>${esc(c.title)}${c.kind === 'channel' ? ' <em>slow mode</em>' : ''}</b><small>${last}</small></span>
    <span class="sx-cside">${c.last ? `<time>${clock(c.last.at)}</time>` : ''}${c.unread ? `<i class="sx-badge">${c.unread}</i>` : ''}</span></button>`;
}
function newDm() {
  const sh = openSheet(`<h2>Mesaj nou</h2><p class="mute" style="margin:4px 0 12px">Poți scrie doar prietenilor acceptați.</p>
    <div class="sx-people">${net.friends.map(f => `<button class="sx-person solo" data-to="${f.id}"><span class="sx-pmain">${ava(f)}<span class="grow"><b>${esc(f.name)}</b><small>@${esc(f.handle || '')}</small></span></span></button>`).join('')}</div>`);
  $$('[data-to]', sh).forEach(b => b.onclick = () => { closeSheet(); messagePerson(b.dataset.to); });
}
function messagePerson(id) {
  const f = net.friends.find(x => x.id === id);
  if (!f) { // membru al grupului care nu e prieten: 1:1 doar după prietenie; deschidem chatul grupului
    const q = N.groupOf(id); toast('Mesajele 1:1 merg între prieteni', q ? `Îi poți scrie în chatul „${q.name}”.` : 'Trimite-i o cerere de prietenie.');
    if (q) openConversation('g.' + q.code); return;
  }
  openConversation(N.dmWith(id));
}

// ---- conversația ----
let conv = null; // { cid, body, chat }
export async function openConversation(cid) {
  if (!online()) return;
  state.socialTab = 'chat'; save();
  const c0 = net.chats.find(c => c.id === cid);
  const body = openPage(esc(c0?.title || 'Chat'), `<div class="sx-conv"><div class="sx-msgs" data-msgs><p class="mute sx-pad"><span class="spin"></span> Se încarcă…</p></div></div>`, { onClose: () => { conv = null; N.setOpenChat(null); document.querySelector('.page.chat-page')?.classList.remove('chat-page'); rerender(); } });
  body.closest('.page').classList.add('chat-page');
  conv = { cid, body };
  N.setOpenChat(cid);
  let r;
  try { r = await N.openChat(cid); } catch (e) { $('[data-msgs]', body).innerHTML = `<p class="mute sx-pad">${esc(e.message)}</p>`; return; }
  if (conv?.cid !== cid) return;
  conv.chat = r.chat;
  const ch = r.chat;
  const head = ch.kind === 'channel' ? `<div class="sx-chhead">${icon('hash', 16)}<span class="grow"><b>${esc(ch.title)}</b> · canal public, moderat</span><span class="sx-slow">${icon('clock', 13)}slow mode ${ch.slow} s</span></div>`
    : ch.kind === 'squad' ? `<div class="sx-chhead" style="--g:${ch.color}"><span class="sx-ava grp sm" style="--c:${ch.color}">${icon('users', 14)}</span><span class="grow"><b>${esc(ch.title)}</b> · ${ch.members} persoane</span></div>`
    : `<div class="sx-chhead">${ava({ name: ch.title, photo: ch.photo, color: ch.color }, 'sm')}<span class="grow"><b>${esc(ch.title)}</b>${ch.handle ? ` · @${esc(ch.handle)}` : ''}</span></div>`;
  body.insertAdjacentHTML('afterbegin', head);
  body.insertAdjacentHTML('beforeend', ch.locked ? '<p class="note">Mesajele 1:1 merg doar între prieteni. Trimite o cerere ca să puteți vorbi.</p>' : `
    <div class="sx-compose">
      <div class="sx-tray" data-tray hidden>
        <button data-cardk="meet">${icon('flag', 17)}Ne vedem la…</button>
        <button data-cardk="here">${icon('pin', 17)}Sunt aici</button>
        <button data-cardk="coming">${icon('walk', 17)}Vin acum</button>
        <button data-cardk="set">${icon('music', 17)}Din Line-up</button>
      </div>
      <div class="sx-bar"><button class="sx-plus" data-plus aria-label="Carduri de întâlnire">${icon('plus', 20)}</button>
        <input data-input maxlength="${ch.kind === 'channel' ? 280 : 1000}" placeholder="${ch.kind === 'channel' ? 'Scrie în canal…' : 'Mesaj'}" autocomplete="off" enterkeyhint="send">
        <button class="sx-send" data-send aria-label="Trimite">${icon('send', 18)}</button></div>
    </div>`);
  drawMsgs(r.msgs);
  if (ch.locked) return;
  const inp = $('[data-input]', body), tray = $('[data-tray]', body);
  const send = async (payload) => {
    const sendBtn = $('[data-send]', body); sendBtn.disabled = true;
    try { await N.sendMsg(cid, payload); if (!payload.card) inp.value = ''; drawMsgs(N.chatCache[cid].msgs); haptic(6); }
    catch (e) { toast(e.message.startsWith('Slow mode') ? 'Slow mode' : 'Nu s-a trimis', e.message); }
    finally { sendBtn.disabled = false; }
  };
  $('[data-send]', body).onclick = () => { const t = inp.value.trim(); if (t) send({ text: t }); };
  inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-send]', body).click(); } };
  $('[data-plus]', body).onclick = () => { tray.hidden = !tray.hidden; $('[data-plus]', body).classList.toggle('on', !tray.hidden); };
  $$('[data-cardk]', body).forEach(b => b.onclick = () => { tray.hidden = true; $('[data-plus]', body).classList.remove('on'); composeCard(b.dataset.cardk, ch, send); });
}
function drawMsgs(msgs) {
  if (!conv) return;
  const box = $('[data-msgs]', conv.body); if (!box) return;
  const ch = conv.chat;
  let lastFrom = null;
  box.innerHTML = msgs.length ? msgs.map(m => {
    const showName = !m.mine && ch.kind !== 'dm' && lastFrom !== m.from.id; lastFrom = m.from.id;
    return `<div class="sx-msg${m.mine ? ' mine' : ''}${m.card ? ' has-card' : ''}" data-mid="${m.id}">
      ${!m.mine && ch.kind !== 'dm' ? (showName ? ava(m.from, 'xs') : '<span class="sx-ava xs ghost"></span>') : ''}
      <div class="sx-bub">${showName ? `<b class="sx-from" style="color:${m.from.color}">${esc(first(m.from.name))}</b>` : ''}${m.card ? cardHtml(m.card, m) : ''}${m.text ? `<p>${esc(m.text)}</p>` : ''}<time>${clock(m.at)}</time></div>
      ${!m.mine && ch.kind === 'channel' ? `<button class="sx-more" data-report="${m.id}" aria-label="Raportează mesajul">${icon('more', 16)}</button>` : ''}
    </div>`;
  }).join('') : `<div class="sx-pad mute" style="text-align:center">${ch.kind === 'channel' ? 'Fii primul care scrie aici.' : 'Niciun mesaj încă. Spune salut 👋'}</div>`;
  box.scrollTop = box.scrollHeight;
  bindCards(box);
  $$('[data-report]', box).forEach(b => b.onclick = () => reportMessage(conv.cid, msgs.find(m => m.id === b.dataset.report)));
}
on('net:msg', d => { if (conv?.cid === d.chat) { drawMsgs(N.chatCache[d.chat].msgs); N.markRead(d.chat); } });

// carduri interactive în chat
function cardHtml(c, m) {
  if (c.type === 'meet') return `<div class="sx-card meet"><span class="sx-flag">${icon('flag', 18)}</span><div class="grow"><small>Ne vedem la</small><b>${esc(c.name)}${c.time ? ` · ${c.time}` : ''}</b></div>
    <div class="sx-card-acts"><button data-cmap='${JSON.stringify({ x: c.x, y: c.y })}'>${icon('map', 15)}Pe hartă</button><button data-cnav='${JSON.stringify({ x: c.x, y: c.y, name: c.name, poi: c.poi })}'>${icon('route', 15)}Navighează</button></div></div>`;
  if (c.type === 'here') { const live = c.until > Date.now(); return `<div class="sx-card here"><span class="sx-flag pin">${icon('pin', 18)}</span><div class="grow"><small>${live ? `Locație temporară · expiră în ${countdown(c.until)}` : 'Locația a expirat'}</small><b>${m.mine ? 'Ai trimis unde ești' : `${esc(first(m.from.name))} e aici`}</b></div>
    ${live && !m.mine ? `<div class="sx-card-acts"><button data-cmap='${JSON.stringify({ x: c.x, y: c.y })}'>${icon('map', 15)}Pe hartă</button><button data-cnav='${JSON.stringify({ x: c.x, y: c.y, name: first(m.from.name) })}'>${icon('route', 15)}Du-mă</button></div>` : ''}</div>`; }
  if (c.type === 'coming') return `<div class="sx-card coming"><span class="sx-flag walk">${icon('walk', 18)}</span><div class="grow"><small>Status</small><b>Vin acum · ~${c.eta} min${c.to ? ` spre ${esc(c.to)}` : ''}</b></div></div>`;
  if (c.type === 'set') {
    const a = artistById[c.artist], st = stageById[c.stage] || stageById[a?.stage]; if (!a) return '';
    const fav = state.favorites.includes(a.id);
    return `<div class="sx-card set"><span class="sx-setimg">${artistPhoto(a.id) ? `<img src="${artistPhoto(a.id)}" alt="">` : portrait(a)}</span><div class="grow"><small>Hai la</small><b>${esc(a.name)} · ${c.start != null ? fmt(c.start) : ''}</b><small>${esc(st?.name || '')}</small></div>
      <div class="sx-card-acts"><button data-cfav="${a.id}" class="${fav ? 'on' : ''}">${icon(fav ? 'check' : 'plus', 15)}${fav ? 'În program' : 'Adaugă în program'}</button><button data-cartist="${a.id}">${icon('info', 15)}Detalii</button></div></div>`;
  }
  return '';
}
function bindCards(root) {
  $$('[data-cmap]', root).forEach(b => b.onclick = () => { const p = JSON.parse(b.dataset.cmap); closePage(); ctx.goMap({ focus: [p.x, p.y], layer: 'friends' }); });
  $$('[data-cnav]', root).forEach(b => b.onclick = () => { const p = JSON.parse(b.dataset.cnav); closePage(); ctx.goMap({ routeTo: [p.x, p.y], color: '#D6FF54', dest: { name: p.name, sub: 'din chat', poiId: p.poi } }); });
  $$('[data-cfav]', root).forEach(b => b.onclick = () => { const id = b.dataset.cfav, i = state.favorites.indexOf(id); i >= 0 ? state.favorites.splice(i, 1) : state.favorites.push(id); save(); syncArtists(); haptic(8); if (conv) drawMsgs(N.chatCache[conv.cid].msgs); toast(i >= 0 ? 'Scos din program' : 'Adăugat în program', artistById[id].name); });
  $$('[data-cartist]', root).forEach(b => b.onclick = () => ctx.openArtist(b.dataset.cartist));
}
function composeCard(kind, ch, send) {
  if (kind === 'meet') return pickLandmark({ title: 'Ne vedem la…', cta: 'Trimite cardul', then: p => send({ card: { type: 'meet', name: p.name, poi: p.poi, x: p.x, y: p.y, time: p.time } }) });
  if (kind === 'here') {
    const go = () => send({ card: { type: 'here', x: state.me.x, y: state.me.y, until: Date.now() + 15 * 60000 } });
    const sh = openSheet(`<h2>Sunt aici</h2><p class="mute" style="margin:6px 0 14px">Trimiți poziția ta de acum ca pin în chat. Se vede 15 minute, apoi expiră. Nu pornește buddy mode.</p><button class="btn block" data-ok>${icon('pin', 18)}Trimite locația (15 min)</button>`);
    $('[data-ok]', sh).onclick = () => { closeSheet(); go(); }; return;
  }
  if (kind === 'coming') {
    // ETA: spre punctul de întâlnire al grupului sau spre prieten, dacă îi știm locația
    let target = null;
    if (ch.kind === 'squad') { const q = net.squads.find(x => 'g.' + x.code === ch.id); if (q?.meet) target = { x: q.meet.x, y: q.meet.y, name: q.meet.name }; }
    if (ch.kind === 'dm' && ch.other) { const f = net.friends.find(x => x.id === ch.other.id); if (f?.loc) target = { x: f.loc.x, y: f.loc.y, name: first(f.name) }; }
    const eta = target ? route([state.me.x, state.me.y], [target.x, target.y]).minutes : 5;
    return send({ card: { type: 'coming', eta, to: target?.name || null, x: target?.x, y: target?.y } });
  }
  if (kind === 'set') {
    const t = now();
    const sets = SCHEDULE.filter(s => s.end > t).sort((a, b) => (state.favorites.includes(b.artist) - state.favorites.includes(a.artist)) || a.start - b.start).slice(0, 14);
    const sh = openSheet(`<h2>Din Line-up</h2><p class="mute" style="margin:4px 0 12px">Trimite un set: favoriții tăi sunt primii.</p>
      <div class="sx-sets">${sets.map(s => { const a = artistById[s.artist]; return `<button class="sx-setrow" data-set="${s.id}"><span class="sx-setimg">${artistPhoto(a.id) ? `<img src="${artistPhoto(a.id)}" alt="">` : portrait(a)}</span><span class="grow"><b>${esc(a.name)}</b><small>${stageById[s.stage].name} · ${fmt(s.start)}${s.start <= t ? ' · LIVE' : ''}</small></span>${state.favorites.includes(a.id) ? icon('star', 15, 'fill="currentColor"') : ''}</button>`; }).join('')}</div>`);
    $$('[data-set]', sh).forEach(b => b.onclick = () => { const s = SCHEDULE.find(x => String(x.id) === b.dataset.set); closeSheet(); send({ card: { type: 'set', artist: s.artist, stage: s.stage, start: s.start } }); });
  }
}
function reportMessage(cid, m) {
  if (!m) return;
  const sh = openSheet(`<h2>Mesaj de la ${esc(first(m.from.name))}</h2><p class="sx-quote">${esc(m.text || N.cardText(m.card || {}))}</p>
    <p class="mute" style="margin:10px 0 8px;font-size:13px">De ce îl raportezi?</p>
    <div class="chips">${['Spam', 'Hărțuire', 'Conținut nepotrivit', 'Altceva'].map(r => `<button class="chip" data-r="${r}">${r}</button>`).join('')}</div>
    ${m.from.handle ? `<button class="btn ghost block" style="margin-top:16px" data-block>${icon('block', 16)}Blochează @${esc(m.from.handle)}</button>` : ''}
    <p class="note" style="margin-top:12px">Canalele sunt moderate de echipa festivalului. Un mesaj raportat de mai mulți oameni se ascunde automat.</p>`);
  $$('[data-r]', sh).forEach(b => b.onclick = async () => { try { const r = await N.reportMsg(cid, m.id, b.dataset.r); closeSheet(); toast('Mulțumim', r.hidden ? 'Mesajul a fost ascuns.' : 'Moderatorii au primit raportul.'); } catch (e) { toast('Nu a mers', e.message); } });
  $('[data-block]', sh)?.addEventListener('click', async () => { try { await N.blockPerson(m.from.handle); closeSheet(); toast('Blocat', `Nu mai vezi mesajele lui @${m.from.handle}.`); const r = await N.openChat(cid); drawMsgs(r.msgs); } catch (e) { toast('Nu a mers', e.message); } });
}

// ======================================================================= PROFIL de festival
const BADGES = () => {
  const fp = fest(), stagesSeen = new Set(Object.keys(state.attended || {}).map(id => SCHEDULE.find(s => String(s.id) === id)?.stage).filter(Boolean));
  const hydrated = state.lastWaterAt && Date.now() - state.lastWaterAt < 3 * 3600000;
  const lead = net.squads.some(q => q.owner === net.user?.id);
  return [
    { k: 'first', n: 'Prima ediție', d: 'Ești la VYRA', on: true, i: 'sparkles' },
    { k: 'vet', n: 'Veteran', d: `${Math.min(fp.editions, 3)}/3 ediții`, on: fp.editions >= 3, i: 'star' },
    { k: 'water', n: 'Hidratat', d: hydrated ? 'Apă în ultimele 3 h' : 'Bea apă și apasă „Am băut”', on: !!hydrated, i: 'water' },
    { k: 'explorer', n: 'Explorer 5 scene', d: `${stagesSeen.size}/5 scene`, on: stagesSeen.size >= 5, i: 'compass' },
    { k: 'leader', n: 'Squad Leader', d: lead ? 'Ai creat un grup' : 'Creează un grup', on: lead, i: 'users' },
    { k: 'owl', n: 'Night Owl', d: now() >= 26 * 60 ? 'Treaz după 02:00' : 'Rămâi după 02:00', on: now() >= 26 * 60, i: 'moon' },
    { k: 'social', n: 'Social', d: `${Math.min(net.friends.length, 5)}/5 prieteni`, on: net.friends.length >= 5, i: 'userCheck' },
    { k: 'cards', n: 'Colecționar', d: `${Math.min(state.cards.length, 10)}/10 cartonașe`, on: state.cards.length >= 10, i: 'cards' },
  ];
};
// amintirile stau doar pe telefon (poze mici), plus fit-urile tale din Fit Check
const MEM = 'festos.memories';
const memories = () => { try { return JSON.parse(localStorage.getItem(MEM) || '[]'); } catch { return []; } };
const myFits = () => { try { return JSON.parse(localStorage.getItem('festos.fits') || '[]'); } catch { return []; } };
const dayLabel = at => { const d = new Date(at); return d.toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'short' }); };
function profileTab(body) {
  if (!online()) return needAccount(body, 'Profilul tău de festival');
  const u = net.user, fp = fest();
  const favs = state.favorites.map(id => artistById[id]).filter(Boolean);
  const mem = [...memories().map(m => ({ ...m, kind: 'mem' })), ...myFits().map(f => ({ img: f.img, at: Number(String(f.id).replace(/\D/g, '')) || Date.now(), kind: 'fit' }))].sort((a, b) => b.at - a.at);
  const days = [...new Set(mem.map(m => dayLabel(m.at)))];
  const VIS = [['all', 'Toată lumea', 'eye'], ['friends', 'Doar prietenii', 'users'], ['hidden', 'Ascuns', 'eyeOff']];
  body.innerHTML = `<div class="sx-pf">
    <div class="sx-pf-head"><button class="sx-pf-photo" data-photo aria-label="Schimbă poza">${u.photo ? `<img src="${esc(N.media(u.photo))}" alt="">` : `<span style="--c:${u.color}">${esc((u.name || '?')[0])}</span>`}<i>${icon('camera', 15)}</i></button>
      <h2>${esc(u.name)}</h2>${u.handle ? `<p class="mute">@${esc(u.handle)}</p>` : '<button class="sx-link" data-handle>Alege un @handle</button>'}
      ${u.bio ? `<p class="sx-bio">${esc(u.bio)}</p>` : ''}
      <div class="sx-pf-badges"><span class="sx-chip on">${icon('ticket', 13)}${fp.editions} ${fp.editions === 1 ? 'ediție' : 'ediții'} ${esc(FESTIVAL.name)}</span>${fp.age ? `<span class="sx-chip">${fp.age} ani</span>` : ''}${fp.status ? `<span class="sx-chip">${esc(fp.status)}</span>` : ''}</div>
      <button class="btn small ghost" data-pf-edit>${icon('pen', 15)}Editează profilul</button></div>

    <div class="sx-sec-head"><h2>Artiști preferați</h2><button class="sx-link" data-pick-art>${icon('plus', 15)}Din line-up</button></div>
    <div class="sx-artists">${favs.map(a => `<button class="sx-art" data-artist="${a.id}"><span>${artistPhoto(a.id) ? `<img src="${artistPhoto(a.id)}" alt="">` : portrait(a)}</span><b>${esc(a.name)}</b></button>`).join('') || '<p class="mute sx-pad">Alege artiști din line-up. Îi folosim ca să găsești oameni cu gusturi apropiate în Descoperă.</p>'}</div>

    <div class="sx-sec-head"><h2>Insigne</h2><span class="mute">${BADGES().filter(b => b.on).length}/${BADGES().length}</span></div>
    <div class="sx-badges">${BADGES().map(b => `<div class="sx-badge-card${b.on ? ' on' : ''}"><span>${icon(b.i, 22)}</span><b>${b.n}</b><small>${b.d}</small></div>`).join('')}</div>

    <div class="sx-sec-head"><h2>Amintiri</h2><label class="sx-link">${icon('camera', 15)}Adaugă<input type="file" accept="image/*" multiple hidden data-mem-in></label></div>
    ${mem.length ? days.map(d => `<p class="sx-day">${esc(d)}</p><div class="sx-mem">${mem.filter(m => dayLabel(m.at) === d).map(m => `<span class="sx-mem-i">${m.img ? `<img src="${esc(N.media(m.img))}" alt="" loading="lazy">` : ''}${m.kind === 'fit' ? '<em>Fit Check</em>' : ''}</span>`).join('')}</div>`).join('')
      : `<div class="sx-mem empty"><button data-open="fit">${icon('camera', 22)}<small>Fit Check</small></button><button data-open="movie">${icon('film', 22)}<small>After-movie</small></button><label>${icon('plus', 22)}<small>Poză</small><input type="file" accept="image/*" multiple hidden data-mem-in></label></div>`}
    <p class="note">Amintirile stau doar pe telefonul tău. Din ele se face after-movie-ul.</p>

    <div class="sx-sec-head"><h2>Cine îți vede profilul</h2></div>
    <div class="sx-seg" role="radiogroup">${VIS.map(([k, l, i]) => `<button role="radio" aria-checked="${fp.vis === k}" data-vis="${k}">${icon(i, 16)}${l}</button>`).join('')}</div>
    <p class="mute sx-sm" style="margin-top:8px">${fp.vis === 'all' ? 'Oricine de la festival îți vede profilul de festival (fără locație). Necesar pentru Descoperă.' : fp.vis === 'friends' ? 'Doar prietenii acceptați îți văd artiștii, edițiile și statusul.' : 'Profilul de festival e ascuns. Nu apari în Descoperă.'}</p>
  </div>`;
  ctx.bindCommon(body);
  $('[data-photo]', body).onclick = pickPhoto;
  $('[data-handle]', body)?.addEventListener('click', askHandle);
  $('[data-pf-edit]', body).onclick = editFest;
  $('[data-pick-art]', body).onclick = pickArtists;
  $$('[data-mem-in]', body).forEach(i => i.onchange = e => addMemories(e.target.files));
  $$('[data-vis]', body).forEach(b => b.onclick = async () => { try { await N.updateFest({ vis: b.dataset.vis, ...(b.dataset.vis !== 'all' && fp.discover ? { discover: false } : {}) }); rerender(); } catch (e) { toast('Nu a mers', e.message); } });
}
// poze: micșorate pe telefon înainte de încărcare
function shrink(file, max = 480, q = .82) {
  return new Promise((res, rej) => {
    const im = new Image(); im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src); res(c.toDataURL('image/jpeg', q));
    }; im.onerror = rej; im.src = URL.createObjectURL(file);
  });
}
function pickPhoto() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
  i.onchange = async () => {
    const f = i.files[0]; if (!f) return;
    try { const data = await shrink(f, 512); await N.updateFest({ photo: data }); if (state.account) { state.account.photo = data; save(); } toast('Poza a fost schimbată', 'Prietenii o văd pe hartă și în chat.'); rerender(); }
    catch (e) { toast('Nu a mers', e.message || 'Poza nu a putut fi citită.'); }
  };
  i.click();
}
async function addMemories(files) {
  const list = memories();
  for (const f of [...files].slice(0, 8)) { try { list.unshift({ img: await shrink(f, 360, .7), at: Date.now() }); } catch { } }
  try { localStorage.setItem(MEM, JSON.stringify(list.slice(0, 24))); state.memories = (state.memories || 0) + files.length; save(); toast('Amintiri adăugate', 'Le găsești și în after-movie.'); }
  catch { toast('Spațiu plin', 'Șterge câteva amintiri mai vechi.'); }
  rerender();
}
function askHandle() {
  const sh = openSheet(`<h2>Alege un @handle</h2><p class="mute" style="margin:6px 0 12px">După el te găsesc prietenii. 3–20 caractere: litere mici, cifre, punct sau _.</p>
    <label class="field"><span>@handle</span><input data-h maxlength="20" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="ex. maria.pop"></label><button class="btn block" style="margin-top:14px" data-ok>Salvează</button>`);
  $('[data-ok]', sh).onclick = async () => { try { await N.updateProfile({ handle: $('[data-h]', sh).value }); closeSheet(); rerender(); } catch (e) { toast('Nu a mers', e.message); } };
}
function editFest() {
  const fp = fest(), u = net.user;
  const sh = openSheet(`<h2>Profil de festival</h2>
    <label class="field" style="margin-top:12px"><span>Bio scurt (opțional)</span><input data-bio maxlength="120" value="${esc(u.bio || '')}" placeholder="ex. D&B până dimineața"></label>
    <label class="field" style="margin-top:10px"><span>Status (ex. „Merg la Main Stage la 22:00”)</span><input data-st maxlength="60" value="${esc(fp.status || '')}"></label>
    <div class="row" style="gap:10px;margin-top:10px"><label class="field grow"><span>Ediții VYRA</span><input data-ed type="number" min="1" max="20" value="${fp.editions}"></label>
      <label class="field grow"><span>Vârsta (opțional, 18+)</span><input data-age type="number" min="18" max="99" value="${fp.age || ''}" placeholder="—"></label></div>
    <button class="btn block" style="margin-top:16px" data-ok>Salvează</button>`);
  $('[data-ok]', sh).onclick = async () => {
    const age = $('[data-age]', sh).value;
    if (age && +age < 18) { toast('Vârsta minimă e 18 ani', 'Las-o goală dacă nu vrei s-o arăți.'); return; }
    try {
      await N.updateFest({ status: $('[data-st]', sh).value, editions: +$('[data-ed]', sh).value || 1, age: age ? +age : null });
      if ($('[data-bio]', sh).value !== (u.bio || '')) await N.updateProfile({ bio: $('[data-bio]', sh).value });
      closeSheet(); rerender();
    } catch (e) { toast('Nu a mers', e.message); }
  };
}
// artiștii preferați = steluțele din Line-up (aceeași listă), sincronizați cu profilul de pe server
export function syncArtists() { if (online()) N.updateFest({ artists: state.favorites }).catch(() => { }); }
function pickArtists() {
  const sel = new Set(state.favorites);
  const sh = openSheet(`<h2>Artiști preferați</h2><p class="mute" style="margin:4px 0 12px">Din line-up-ul ${esc(FESTIVAL.name)}. Apar și ca favoriți în Line-up.</p>
    <div class="sx-artgrid">${ARTISTS.map(a => `<button data-a="${a.id}" aria-pressed="${sel.has(a.id)}"><span>${artistPhoto(a.id) ? `<img src="${artistPhoto(a.id)}" alt="" loading="lazy">` : portrait(a)}</span><b>${esc(a.name)}</b><small>${esc(a.genre)}</small></button>`).join('')}</div>
    <button class="btn block" style="margin-top:14px" data-ok>Gata</button>`);
  $$('[data-a]', sh).forEach(b => b.onclick = () => { const id = b.dataset.a; sel.has(id) ? sel.delete(id) : sel.add(id); b.setAttribute('aria-pressed', sel.has(id)); haptic(5); });
  $('[data-ok]', sh).onclick = () => { state.favorites = [...sel]; save(); syncArtists(); closeSheet(); rerender(); };
}

// ======================================================================= DESCOPERĂ
let dMode = 'cards', dFilter = { artist: '', genre: '', eds: '' }, dPeople = null, dLoading = false;
function discoverTab(body) {
  if (!online()) return needAccount(body, 'Descoperă oameni noi');
  const fp = fest();
  if (!fp.discover) return discoverIntro(body);
  body.innerHTML = `<div class="sx-dhead"><div class="sx-seg sm" role="radiogroup">${[['cards', 'Carduri'], ['list', 'Listă']].map(([k, l]) => `<button role="radio" aria-checked="${dMode === k}" data-dm="${k}">${l}</button>`).join('')}</div>
      <button class="sx-icon-btn" data-d-menu aria-label="Setări Descoperă">${icon('settings', 17)}</button></div>
    ${dMode === 'list' ? `<div class="sx-dfilters">
      <label class="sx-select"><span>Artist</span><select data-df="artist"><option value="">Oricare</option>${ARTISTS.map(a => `<option value="${a.id}"${dFilter.artist === a.id ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      <label class="sx-select"><span>Gen</span><select data-df="genre"><option value="">Oricare</option>${GENRES.map(g => `<option${dFilter.genre === g ? ' selected' : ''}>${g}</option>`).join('')}</select></label>
      <label class="sx-select"><span>Ediții</span><select data-df="eds"><option value="">Oricâte</option>${[2, 3, 4].map(n => `<option value="${n}"${dFilter.eds == n ? ' selected' : ''}>${n}+</option>`).join('')}</select></label></div>` : ''}
    <div data-dlist>${dPeople ? '' : '<p class="mute sx-pad"><span class="spin"></span> Caut oameni cu gusturi apropiate…</p>'}</div>
    <p class="note sx-dnote">${icon('shield', 14)}Nu arătăm niciodată locația cuiva aici. Mesajele 1:1 se deblochează după ce cererea e acceptată.</p>`;
  $$('[data-dm]', body).forEach(b => b.onclick = () => { dMode = b.dataset.dm; discoverTab(body); });
  $$('[data-df]', body).forEach(s => s.onchange = () => { dFilter[s.dataset.df] = s.value; dPeople = null; discoverTab(body); });
  $('[data-d-menu]', body).onclick = discoverMenu;
  if (dPeople) drawPeople(body); else loadPeople(body);
}
async function loadPeople(body) {
  if (dLoading) return; dLoading = true;
  const any = dFilter.artist ? [dFilter.artist] : dFilter.genre ? ARTISTS.filter(a => a.genre === dFilter.genre).map(a => a.id) : [];
  try { dPeople = await N.discover({ any: any.join(','), eds: dFilter.eds }); }
  catch (e) { dPeople = []; toast('Descoperă nu s-a încărcat', e.message); }
  dLoading = false;
  // pagina s-ar fi putut redesena între timp: desenăm în corpul curent
  const cur = body.isConnected ? body : el && $('[data-sx-body]', el);
  if (cur && state.socialTab === 'discover') drawPeople(cur);
}
const genresOf = ids => [...new Set(ids.map(id => artistById[id]?.genre).filter(Boolean))];
function matchLine(p) {
  if (!p.common.length) return `<span class="sx-match none">${icon('music', 13)}Gusturi diferite: poate descoperi ceva nou</span>`;
  const names = p.common.map(id => artistById[id]?.name).filter(Boolean);
  return `<span class="sx-match">${icon('sparkles', 13)}${p.common.length} ${p.common.length === 1 ? 'artist' : 'artiști'} în comun: ${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ', …' : ''}</span>`;
}
function drawPeople(body) {
  const box = $('[data-dlist]', body); if (!box) return;
  const list = dPeople || [];
  if (!list.length) { box.innerHTML = `<div class="card sx-empty">${icon('compass', 32)}<h3>Ai văzut pe toată lumea</h3><p class="mute">${dFilter.artist || dFilter.genre || dFilter.eds ? 'Schimbă filtrele sau revino mai târziu.' : 'Revino mai târziu: apar oameni noi pe parcursul festivalului.'}</p><button class="btn small ghost" data-reset>Arată-i din nou pe cei săriți</button></div>`;
    $('[data-reset]', box).onclick = async () => { await N.resetSkips().catch(() => { }); dPeople = null; discoverTab(body.closest('[data-sx-body]') || body); }; return; }
  if (dMode === 'list') {
    box.innerHTML = `<div class="sx-dlist">${list.map(p => `<div class="sx-drow"><button class="sx-pmain" data-dp="${esc(p.handle)}">${ava(p)}<span class="grow"><b>${esc(first(p.name))}${p.age ? `, ${p.age}` : ''}</b><small>${p.common.length ? `${p.common.length} ${p.common.length === 1 ? 'artist' : 'artiști'} în comun` : genresOf(p.artists).slice(0, 2).join(', ')} · ${p.editions} ${p.editions === 1 ? 'ediție' : 'ediții'}</small></span></button>
      ${p.requested ? '<span class="sx-tag">Cerere trimisă</span>' : `<button class="btn small" data-like="${esc(p.handle)}">${icon('userPlus', 15)}${p.wantsMe ? 'Acceptă' : 'Cerere'}</button>`}</div>`).join('')}</div>`;
    $$('[data-dp]', box).forEach(b => b.onclick = () => personCard(list.find(p => p.handle === b.dataset.dp)));
    $$('[data-like]', box).forEach(b => b.onclick = () => like(list.find(p => p.handle === b.dataset.like), body));
    return;
  }
  const p = list[0], next = list[1];
  box.innerHTML = `<div class="sx-deck">${next ? `<div class="sx-dcard behind">${dCardInner(next)}</div>` : ''}<div class="sx-dcard" data-top>${dCardInner(p)}<i class="sx-stamp like">CERERE</i><i class="sx-stamp skip">SARI</i></div></div>
    <div class="sx-dacts"><button class="sx-dbtn skip" data-skip aria-label="Sari peste">${icon('x', 26)}</button><span class="mute">${list.length} ${list.length === 1 ? 'om' : 'oameni'}</span><button class="sx-dbtn like" data-like aria-label="Trimite cerere">${icon('userPlus', 24)}</button></div>`;
  const top = $('[data-top]', box);
  $('[data-skip]', box).onclick = () => swipeOut(top, -1, () => skip(p, body));
  $('[data-like]', box).onclick = () => swipeOut(top, 1, () => like(p, body));
  $('[data-dc-more]', top).onclick = e => { e.stopPropagation(); safetySheet(p, body); };
  bindSwipe(top, dir => dir > 0 ? like(p, body) : skip(p, body));
}
function dCardInner(p) {
  return `<div class="sx-dphoto" style="--c:${p.color}">${p.photo ? `<img src="${esc(N.media(p.photo))}" alt="">` : `<span>${esc(p.name[0])}</span>`}
      <button class="sx-dc-more" data-dc-more aria-label="Raportează sau blochează">${icon('more', 18)}</button>
      <div class="sx-dname"><h3>${esc(first(p.name))}${p.age ? `, ${p.age}` : ''}</h3><p>${p.editions} ${p.editions === 1 ? 'ediție' : 'ediții'} ${esc(FESTIVAL.name)}</p></div></div>
    <div class="sx-dinfo">${matchLine(p)}
      ${p.status ? `<p class="sx-dstatus">${icon('music', 14)}${esc(p.status)}</p>` : ''}
      ${p.bio ? `<p class="mute sx-sm">${esc(p.bio)}</p>` : ''}
      <div class="sx-genres">${genresOf(p.artists).slice(0, 4).map(g => `<span class="${genresOf(p.common).includes(g) ? 'on' : ''}">${esc(g)}</span>`).join('')}</div></div>`;
}
function bindSwipe(card, done) {
  let x0 = null, dx = 0;
  card.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; x0 = e.clientX; dx = 0; card.setPointerCapture?.(e.pointerId); card.classList.add('drag'); });
  card.addEventListener('pointermove', e => { if (x0 == null) return; dx = e.clientX - x0; card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`; card.style.setProperty('--like', Math.max(0, Math.min(1, dx / 90))); card.style.setProperty('--skip', Math.max(0, Math.min(1, -dx / 90))); });
  const end = () => { if (x0 == null) return; x0 = null; card.classList.remove('drag'); if (Math.abs(dx) > 90) swipeOut(card, Math.sign(dx), () => done(Math.sign(dx))); else { card.style.transform = ''; card.style.setProperty('--like', 0); card.style.setProperty('--skip', 0); } };
  card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
}
function swipeOut(card, dir, then) { card.style.transition = 'transform .3s ease-in, opacity .3s'; card.style.transform = `translateX(${dir * 420}px) rotate(${dir * 18}deg)`; card.style.opacity = '0'; haptic(8); setTimeout(then, 220); }
async function skip(p, body) { dPeople = dPeople.filter(x => x.handle !== p.handle); drawPeople(body); N.skipPerson(p.handle).catch(() => { }); }
async function like(p, body) {
  try {
    const st = await N.addFriend(p.handle);
    dPeople = dPeople.filter(x => x.handle !== p.handle); drawPeople(body); haptic(14);
    if (st === 'friends') {
      const sh = openSheet(`<div class="sx-matched">${meAva()}${ava(p)}</div><h2 style="text-align:center">Sunteți prieteni!</h2><p class="mute" style="text-align:center;margin:6px 0 16px">${esc(first(p.name))} a acceptat. ${p.common.length ? `Aveți ${p.common.length} artiști în comun.` : ''} Acum vă puteți scrie.</p>
        <button class="btn block" data-msg>${icon('chat', 18)}Scrie-i</button><button class="btn ghost block" style="margin-top:8px" data-close>Mai târziu</button>`);
      $('[data-close]', sh).onclick = closeSheet;
      $('[data-msg]', sh).onclick = async () => { closeSheet(); await N.loadChats(); const f = net.friends.find(x => x.handle === p.handle); if (f) openConversation(N.dmWith(f.id)); };
    } else toast('Cerere trimisă', `Dacă ${first(p.name)} acceptă, vă puteți scrie.`);
  } catch (e) { toast('Nu a mers', e.message); }
}
function personCard(p) {
  const sh = openSheet(`<div class="sx-dcard solo">${dCardInner(p)}</div><div class="btn-row" style="margin-top:14px">${p.requested ? '<button class="btn ghost" disabled>Cerere trimisă</button>' : `<button class="btn" data-l>${icon('userPlus', 17)}Trimite cerere</button>`}<button class="btn ghost" data-s>Sari peste</button></div>`);
  $('[data-dc-more]', sh).onclick = () => safetySheet(p);
  $('[data-l]', sh)?.addEventListener('click', () => { closeSheet(); like(p, $('[data-sx-body]', el)); });
  $('[data-s]', sh).onclick = () => { closeSheet(); skip(p, $('[data-sx-body]', el)); };
}
function safetySheet(p, body) {
  const sh = openSheet(`<h2>${esc(first(p.name))}</h2><p class="mute" style="margin:4px 0 14px">@${esc(p.handle)}</p>
    <p class="mute" style="font-size:13px;margin-bottom:8px">Raportează un profil fals sau nepotrivit:</p>
    <div class="chips">${['Profil fals', 'Pare minor', 'Hărțuire', 'Poză nepotrivită', 'Altceva'].map(r => `<button class="chip" data-r="${r}">${r}</button>`).join('')}</div>
    <button class="btn ghost block" style="margin-top:16px" data-block>${icon('block', 16)}Blochează</button>
    <p class="note" style="margin-top:12px">Blocarea e imediată: nu vă mai vedeți în Descoperă, chat sau căutare.</p>`);
  $$('[data-r]', sh).forEach(b => b.onclick = async () => { try { await N.reportPerson(p.handle, b.dataset.r); await N.skipPerson(p.handle); closeSheet(); dPeople = (dPeople || []).filter(x => x.handle !== p.handle); if (body) drawPeople(body); toast('Mulțumim', 'Echipa festivalului verifică profilul.'); } catch (e) { toast('Nu a mers', e.message); } });
  $('[data-block]', sh).onclick = async () => { try { await N.blockPerson(p.handle); closeSheet(); dPeople = (dPeople || []).filter(x => x.handle !== p.handle); if (body) drawPeople(body); toast('Blocat', `@${p.handle} nu te mai vede.`); } catch (e) { toast('Nu a mers', e.message); } };
}
function discoverIntro(body) {
  const fp = fest(), u = net.user;
  body.innerHTML = `<div class="card sx-dintro">
    <div class="sx-dart">${['#D6FF54', '#F472B6', '#22D3EE'].map((c, i) => `<span style="--c:${c};--i:${i}"></span>`).join('')}${icon('compass', 30)}</div>
    <h2>Oameni cu aceeași muzică</h2>
    <p class="mute">Găsește festivalieri care merg la aceiași artiști ca tine. Le trimiți o cerere; dacă acceptă, deveniți prieteni și vă puteți scrie.</p>
    <ul class="sx-rules">
      <li>${icon('shield', 16)}<span>Apari doar cu <b>profilul de festival</b>: poză, prenume, artiști, ediții. <b>Niciodată cu locația ta.</b></span></li>
      <li>${icon('chat', 16)}<span>Mesajele 1:1 se deblochează doar după ce cererea e acceptată.</span></li>
      <li>${icon('block', 16)}<span>Poți raporta sau bloca pe oricine, oricând.</span></li>
    </ul>
    ${!u.handle ? `<p class="note">Ai nevoie de un @handle ca să apari aici. <button class="sx-link" data-handle>Alege unul</button></p>` : ''}
    ${!state.favorites.length ? '<p class="note">Alege câțiva artiști preferați în Profil: după ei potrivim oamenii.</p>' : ''}
    <label class="sx-check"><input type="checkbox" data-adult ${fp.adult ? 'checked' : ''}><span>Confirm că am cel puțin 18 ani</span></label>
    <div class="sx-buddy"><div class="grow"><h4>Apar în Descoperă</h4><p class="mute">Oprit implicit. Îl poți opri oricând.</p></div><button class="switch" role="switch" aria-checked="false" data-dsw aria-label="Apar în Descoperă"></button></div>
  </div>`;
  $('[data-handle]', body)?.addEventListener('click', askHandle);
  $('[data-dsw]', body).onclick = async () => {
    if (!net.user.handle) { askHandle(); return; }
    if (!$('[data-adult]', body).checked) { toast('Confirmă vârsta', 'Descoperă e doar pentru persoane de peste 18 ani.'); $('[data-adult]', body).focus(); return; }
    try { await N.updateFest({ adult: true, discover: true, artists: state.favorites }); dPeople = null; haptic(12); toast('Ești în Descoperă', 'Doar cu profilul de festival, fără locație.'); rerender(); }
    catch (e) { toast('Nu a mers', e.message); }
  };
}
function discoverMenu() {
  const sh = openSheet(`<h2>Descoperă</h2><p class="mute" style="margin:6px 0 14px">Apari cu poza, prenumele, artiștii și edițiile. Locația nu e niciodată vizibilă aici.</p>
    <div class="sx-buddy"><div class="grow"><h4>Apar în Descoperă</h4></div><button class="switch" role="switch" aria-checked="true" data-off aria-label="Apar în Descoperă"></button></div>
    <button class="btn ghost block" style="margin-top:12px" data-reset>Arată-i din nou pe cei săriți</button>`);
  $('[data-off]', sh).onclick = async () => { try { await N.updateFest({ discover: false }); closeSheet(); toast('Nu mai apari în Descoperă', 'Prieteniile existente rămân.'); rerender(); } catch (e) { toast('Nu a mers', e.message); } };
  $('[data-reset]', sh).onclick = async () => { await N.resetSkips().catch(() => { }); closeSheet(); dPeople = null; rerender(); };
}

// ======================================================================= legături cu restul aplicației
// rândul de pe pagina artistului: câți merg la set (doar cei cu opt-in) + „Invită gașca”
export function artistSocial(box, artist) {
  if (!box) return;
  if (!online()) { box.remove(); return; }
  box.innerHTML = `<span class="sx-going-ic">${icon('users', 18)}</span><span class="grow" data-gt><span class="spin"></span></span>${net.squad ? `<button class="btn small" data-inv>${icon('send', 15)}Invită gașca</button>` : ''}`;
  N.goingTo(artist.id).then(r => {
    const t = $('[data-gt]', box); if (!t) return;
    t.innerHTML = r.count ? `<b>${r.count} ${r.count === 1 ? 'persoană merge' : 'persoane merg'} la acest set</b><small>${r.similar ? `${r.similar} cu gusturi similare` : 'din cei care apar în Descoperă'}</small>` : '<b>Fii primul din Descoperă care merge</b><small>Invită-ți gașca</small>';
  }).catch(() => box.remove());
  $('[data-inv]', box)?.addEventListener('click', async () => {
    const s = SCHEDULE.find(x => x.artist === artist.id);
    try { await N.sendMsg('g.' + net.squad.code, { card: { type: 'set', artist: artist.id, stage: s?.stage || artist.stage, start: s?.start } }); toast('Invitație trimisă', `„${net.squad.name}” a primit „Hai la ${artist.name}”.`); }
    catch (e) { toast('Nu a mers', e.message); }
  });
}
// badge-ul cu mesaje necitite pe tab-ul Social
export function updateBadges() {
  const t = document.querySelector('.tab[data-tab="squad"]'); if (!t) return;
  let b = t.querySelector('.tab-badge');
  if (net.unread > 0) { if (!b) { b = document.createElement('i'); b.className = 'tab-badge'; t.appendChild(b); } b.textContent = net.unread > 9 ? '9+' : net.unread; }
  else b?.remove();
  const sb = el?.querySelector('[data-sx="chat"]');
  if (sb && el.isConnected) { const cur = sb.querySelector('.sx-badge'); if (net.unread > 0) { if (cur) cur.textContent = net.unread; else sb.insertAdjacentHTML('beforeend', `<i class="sx-badge">${net.unread}</i>`); } else cur?.remove(); }
}
on('net:chats', () => {
  updateBadges();
  if (el?.isConnected && state.socialTab === 'chat' && !conv && !document.querySelector('.sheet.open')) { const b = $('[data-sx-body]', el); if (b) chatTab(b); }
});

// ai fost scos dintr-un grup
on('net:kicked', d => { toast(`Ai ieșit din „${d.name}”`, `${d.by?.name || 'Creatorul grupului'} te-a scos din grup.`, { ms: 6000 }); rerender(); });
