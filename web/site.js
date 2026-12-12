// Site de prezentare: folosește aceleași date ca aplicația, ca demo-ul să fie viu.
import { STAGES, POIS, POI_TYPES } from './app/js/data.js';
import { playing, queue, queueLevel, artistById, now, fmt, crowd } from './app/js/store.js';

// ticker cu ce se cântă acum
const tk = document.querySelector('[data-ticker]');
function ticker() {
  const items = STAGES.map(s => { const p = playing(s.id); return `<span><i></i><b>${p ? artistById[p.artist].name : 'Pauză'}</b> pe ${s.name}</span>`; }).join('');
  tk.innerHTML = items + items + items + items;
}
ticker();

// cozi live
const qv = document.querySelector('[data-queues]');
const qp = POIS.filter(p => p.q != null).slice(0, 5);
function queues() {
  qv.innerHTML = qp.map(p => { const q = queue(p); const lv = queueLevel(q.min); const col = { low: '#3BF2A5', mid: '#FFB547', high: '#FF3B5C' }[lv];
    return `<div class="q-row"><b>${p.name}</b><em class="${lv}">${q.min}′</em><span>${POI_TYPES[p.type].label} · ${q.trend === 'up' ? 'crește' : 'scade'}</span><div class="bar"><i style="width:${Math.min(100, q.min * 4)}%;background:${col}"></i></div></div>`; }).join('');
}
queues(); setInterval(queues, 4000);

// CrowdPulse
const pc = document.querySelector('[data-pulse]');
const genres = [['hip-hop', 31], ['trap', 24], ['techno', 16], ['drum & bass', 12], ['pop', 10], ['indie', 7]];
pc.innerHTML = `<h3>Afinitate pe gen, ziua 2 · ora ${fmt(now())}</h3>${genres.map(([g, v]) => `<div class="gbar"><span>${g}</span><div class="t"><i style="width:${v / 31 * 100}%"></i></div><b>${v}%</b></div>`).join('')}
  <div class="rec">Recomandare: anunță primul un headliner hip-hop. Estimare: <b>+27%</b> bilete early-bird în prima săptămână, <b>14%</b> din afara țării.</div>`;
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { pc.classList.add('in'); o.disconnect(); } }, { threshold: .3 }).observe(pc);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { });
