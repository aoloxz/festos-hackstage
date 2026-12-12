// Căutare în stilul Apple Maps: locuri, scene, artiști și produse din meniuri, într-un singur câmp.
// Fără text: scurtături pe categorii care arată locurile ordonate după timpul total (mers + coadă).
import { POIS, POI_TYPES, STAGES, ARTISTS, SCHEDULE, stageById } from './data.js';
import { state, route, queue, queueLevel, now, fmt, playing } from './store.js';
import { icon, portrait, stageLogo } from './art.js';
import { $, $$, esc, openPage, closePage } from './ui.js';
import { menuFor, hasMenu } from './menu.js';

const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const CATS = [
  ['food', 'Mâncare', p => p.type === 'food'], ['bar', 'Bar', p => p.type === 'bar'], ['water', 'Apă', p => p.type === 'water'],
  ['wc', 'Toalete', p => p.type === 'wc'], ['medic', 'Prim ajutor', p => p.type === 'medic'], ['charge', 'Încărcare', p => p.type === 'charge'],
  ['meet', 'Întâlnire', p => p.type === 'meet'], ['gate', 'Ieșiri', p => p.type === 'gate'],
];
let ctx = null;
export function initSearch(c) { ctx = c; }

function scored(list) {
  return list.map(p => {
    const r = route([state.me.x, state.me.y], [p.x, p.y]);
    const q = queue(p);
    return { p, r, q, total: r.minutes + (q ? q.min : 0) };
  }).sort((a, b) => a.total - b.total);
}
const poiRow = ({ p, r, q, total }, best) => {
  const T = POI_TYPES[p.type];
  return `<button class="sr" data-poi="${p.id}"><span class="sr-ic" style="--c:${T.color}">${icon(p.icon || T.icon, 18)}</span>
    <span class="grow"><b>${esc(p.name)}${best ? '<em>cel mai rapid</em>' : ''}</b><small>${T.label} · ${r.minutes} min de mers${q ? ` · coadă <span class="q-${queueLevel(q.min)}">${q.min} min</span>` : ''}${hasMenu(p) ? ' · meniu' : ''}</small></span>
    <span class="sr-t">${total}′</span></button>`;
};

export function openSearch(initial = '') {
  const body = openPage('Caută', `
    <label class="search-field">${icon('search', 18)}<input data-q type="search" placeholder="Locuri, artiști, mojito, pizza…" autocomplete="off" enterkeyhint="search" value="${esc(initial)}"></label>
    <div class="chips search-cats">${CATS.map(([k, l]) => `<button class="chip" data-cat="${k}">${l}</button>`).join('')}</div>
    <div data-results></div>`);
  const inp = $('[data-q]', body), out = $('[data-results]', body);
  let cat = null;
  const draw = () => {
    const q = norm(inp.value.trim());
    $$('[data-cat]', body).forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === cat && !q));
    if (!q && cat) {
      const [, label, f] = CATS.find(c => c[0] === cat);
      const list = scored(POIS.filter(f));
      out.innerHTML = `<h3 class="sr-h">${label} · ordonate după timpul total (mers + coadă)</h3>${list.map((x, i) => poiRow(x, i === 0 && list.length > 1)).join('')}`;
    } else if (!q) {
      const t = now();
      const live = STAGES.map(s => ({ s, slot: playing(s.id, t) })).filter(x => x.slot);
      out.innerHTML = `<h3 class="sr-h">Live acum</h3>${live.map(({ s, slot }) => { const a = ARTISTS.find(x => x.id === slot.artist); return `<button class="sr" data-stage="${s.id}"><span class="sr-ic img">${portrait(a)}</span><span class="grow"><b>${esc(a.name)}</b><small>${s.name} · până la ${fmt(slot.end)}</small></span>${icon('chev', 16)}</button>`; }).join('')}
        <h3 class="sr-h">Cel mai aproape de tine</h3>${['water', 'wc', 'bar'].map(k => poiRow(scored(POIS.filter(p => p.type === k))[0])).join('')}`;
    } else {
      const has = s => norm(s).includes(q);
      const places = scored(POIS.filter(p => has(p.name) || has(POI_TYPES[p.type].label)));
      const stages = STAGES.filter(s => has(s.name) || has(s.kind));
      const artists = ARTISTS.filter(a => has(a.name) || has(a.genre));
      // produse: același nume la mai multe baruri -> un rând, cu cel mai apropiat loc
      const prods = new Map();
      for (const p of POIS.filter(hasMenu)) for (const sec of menuFor(p).sections) for (const it of sec.items) {
        if (!has(it.name) && !has(it.desc)) continue;
        const e = prods.get(it.name) || { name: it.name, at: [] };
        e.at.push({ p, price: it.price }); prods.set(it.name, e);
      }
      const prodList = [...prods.values()].slice(0, 8).map(e => ({ ...e, best: scored(e.at.map(a => a.p))[0], min: Math.min(...e.at.map(a => a.price)) }));
      const sec = (t, html) => html ? `<h3 class="sr-h">${t}</h3>${html}` : '';
      out.innerHTML = sec('Locuri', places.map(x => poiRow(x)).join(''))
        + sec('Scene', stages.map(s => `<button class="sr" data-stage="${s.id}"><span class="sr-ic img">${stageLogo(s, 36)}</span><span class="grow"><b>${s.name}</b><small>${s.kind} · ${route([state.me.x, state.me.y], [s.x, s.y]).minutes} min de mers</small></span>${icon('chev', 16)}</button>`).join(''))
        + sec('Artiști', artists.map(a => { const sl = SCHEDULE.find(x => x.artist === a.id); return `<button class="sr" data-artist="${a.id}"><span class="sr-ic img">${portrait(a)}</span><span class="grow"><b>${esc(a.name)}</b><small>${a.genre} · ${stageById[a.stage].name} · ${fmt(sl.start)}</small></span>${icon('chev', 16)}</button>`; }).join(''))
        + sec('Din meniuri', prodList.map(e => `<button class="sr" data-menu-poi="${e.best.p.id}"><span class="sr-ic" style="--c:${POI_TYPES[e.best.p.type].color}">${icon('menu', 18)}</span><span class="grow"><b>${esc(e.name)}</b><small>de la ${e.min} lei · ${e.at.length > 1 ? `${e.at.length} locuri, cel mai aproape ` : ''}${esc(e.best.p.name)} (${e.best.total}′)</small></span>${icon('chev', 16)}</button>`).join(''))
        || `<p class="mute" style="padding:20px 0;text-align:center">Nimic pentru „${esc(inp.value)}”.</p>`;
    }
    $$('[data-poi]', out).forEach(b => b.onclick = () => { closePage(); ctx.openPoiOnMap(b.dataset.poi); });
    $$('[data-stage]', out).forEach(b => b.onclick = () => { closePage(); ctx.openStageOnMap(b.dataset.stage); });
    $$('[data-artist]', out).forEach(b => b.onclick = () => { closePage(); ctx.openArtist(b.dataset.artist); });
    $$('[data-menu-poi]', out).forEach(b => b.onclick = () => ctx.openMenu(POIS.find(p => p.id === b.dataset.menuPoi)));
  };
  inp.oninput = draw;
  $$('[data-cat]', body).forEach(b => b.onclick = () => { cat = cat === b.dataset.cat ? null : b.dataset.cat; inp.value = ''; draw(); });
  draw();
  setTimeout(() => inp.focus(), 350);
}
