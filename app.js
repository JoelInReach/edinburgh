'use strict';
/* ---------- grund ---------- */
const $ = (s, r = document) => r.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const VER = 'a58e2b3';
const CAT = {
  restaurant: { n: 'Restauranger', i: 'utensils', c: '#b3122a' }, cafe: { n: 'Kafé och frukost', i: 'croissant', c: '#a85a00' }, quick: { n: 'Snabbt och gott', i: 'sandwich', c: '#8a6a00' },
  pub: { n: 'Pubar', i: 'beer', c: '#1c5a3c' }, bar: { n: 'Barer och whisky', i: 'martini', c: '#5a2a68' }, music: { n: 'Livemusik', i: 'music', c: '#a32560' },
  sight: { n: 'Museer och slott', i: 'landmark', c: '#1f4a94' }, view: { n: 'Utsikt och natur', i: 'mountain', c: '#0d6c6a' }, street: { n: 'Gränder och kvarter', i: 'signpost', c: '#4b5560' },
  shop: { n: 'Butiker', i: 'shopping-bag', c: '#b44a14' }, event: { n: 'Händer', i: 'party-popper', c: '#c8102e' }, util: { n: 'Praktiskt', i: 'info', c: '#30343b' }
};
const TILES = [
  ['restaurant'], ['cafe'], ['quick'], ['pub'], ['bar'], ['music'], ['sight'], ['view'], ['street'],
  ['outlander', 'Outlander', 'clapperboard', '#6b1f2b'], ['rain', 'Inne när det regnar', 'umbrella', '#2b5d7c'], ['shop'],
  ['toilet', 'Toalett', 'toilet', '#30343b'], ['pharmacy', 'Apotek', 'pill', '#30343b'], ['food', 'Mataffär', 'shopping-cart', '#30343b']
];
const DAYS = [['2026-12-31', '1231', 'tor', 31, 'Torsdag 31 december', 'Nyårsafton'], ['2027-01-01', '0101', 'fre', 1, 'Fredag 1 januari', 'Nyårsdagen'], ['2027-01-02', '0102', 'lör', 2, 'Lördag 2 januari', ''], ['2027-01-03', '0103', 'sön', 3, 'Söndag 3 januari', ''], ['2027-01-04', '0104', 'mån', 4, 'Måndag 4 januari', 'Helgdag i Skottland']];
const BASE = { lat: 55.95205, lon: -3.18960, name: 'Waverley station' };
let D = null, P = new Map(), MV = null;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('edi.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('edi.' + k, JSON.stringify(v)); } catch { } } };
const S = { tab: 'nu', fav: store.get('fav', []), been: store.get('been', []), plan: store.get('plan', null), trip: store.get('trip', null), pos: store.get('pos', null), day: null, gps: null, when: null };
const fmtT = m => { if (m === 1439) return 'sent'; m = ((Math.round(m) % 1440) + 1440) % 1440; return String(m / 60 | 0).padStart(2, '0') + '.' + String(m % 60).padStart(2, '0'); };
const toMin = t => { const [a, b] = t.split(/[:.]/); return +a * 60 + +b; };
const dot = s => String(s ?? '').replace(/\b(\d{1,2}):(\d{2})\b/g, '$1.$2');
const dark = () => matchMedia('(prefers-color-scheme:dark)').matches;
const pal = () => dark() ? 'dark' : 'light';

/* ---------- tid ---------- */
const testNow = new URLSearchParams(location.search).get('nu');
const t0 = Date.now();
function now() {
  if (testNow) { const m = toMin(testNow.slice(11, 16)) + (Date.now() - t0) / 60000; return { date: testNow.slice(0, 10), min: m, real: true }; }
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
const inTrip = d => DAYS.some(x => x[0] === d);
function at() { // tidpunkten som listor räknar på
  if (S.when) return S.when;
  const n = now(); return inTrip(n.date) ? { ...n, now: true } : { date: n.date < DAYS[0][0] ? DAYS[0][0] : DAYS[4][0], min: Math.max(600, Math.min(n.min, 1320)), pre: true };
}
const dayOf = d => DAYS.find(x => x[0] === d) || DAYS[0];
const prevDay = d => { const i = DAYS.findIndex(x => x[0] === d); return i > 0 ? DAYS[i - 1][1] : null; };
const spans = h => h == null ? null : h === 'closed' ? [] : h.split(',').map(r => { let [a, b] = r.trim().replace('late', '23:59').split('-').map(toMin); if (b <= a) b += 1440; return [a, b]; });
function status(p, t = at()) {
  if (p.st) return { k: 'unknown', t: p.st };
  if (p.open_air) return { k: 'open', t: 'Alltid öppet', air: 1 };
  const k = dayOf(t.date)[1], s = p.h ? spans(p.h[k]) : null, pr = p.h && prevDay(t.date) ? spans(p.h[prevDay(t.date)]) : null, m = t.min;
  if (p.h && prevDay(t.date) && /late$/.test(p.h[prevDay(t.date)] || '') && m < 120) return { k: 'unknown', t: 'Kan ha öppet än' };
  if (pr) for (const [a, b] of pr) if (b > 1440 && m < b - 1440) return { k: b - 1440 - m < 45 ? 'soon' : 'open', t: `Öppet till ${fmtT(b)}`, left: b - 1440 - m };
  if (s == null) return { k: 'unknown', t: 'Tid okänd' };
  if (!s.length) return { k: 'closed', t: 'Stängt den dagen' };
  const la = p.last && (typeof p.last === 'string' ? p.last : p.last[k]), L = la ? toMin(la) : null;
  for (const [a, b] of s) {
    if (L && m >= a && m < b) return m > L ? { k: 'closed', t: p.lt ? 'Sista turen har gått' : 'Insläppet har stängt' } : { k: L - m < 45 ? 'soon' : 'open', t: `${p.lt ? 'Sista tur' : 'Sista insläpp'} ${fmtT(L)}`, left: b - m, enter: L - m };
    if (m >= a && m < b) return { k: b - m < 45 ? 'soon' : 'open', t: (b - m < 45 ? 'Stänger ' : 'Öppet till ') + fmtT(b), left: b - m };
    if (m < a) return { k: a - m <= 60 ? 'later' : 'later', t: `Öppnar ${fmtT(a)}`, opens: a - m };
  }
  return { k: 'closed', t: 'Stängt för dagen' };
}
const okDay = (p, d) => p.open_air || (p.hc || []).includes(dayOf(d)[1]);
const hTxt = h => dot(h).replace(/-/g, ' till ').replace(/late/g, 'sent').replace(/,\s*/g, ', ');
const usual = (p, t, s) => !okDay(p, t.date) && s.k !== 'unknown' ? ' <span class="dotq">(vanliga tider)</span>' : '';
const stCls = k => ({ open: 'ok', soon: 'warn', later: 'warn', closed: 'bad', unknown: 'mut' })[k];
const guess = (p, t, s) => (s.k === 'open' || s.k === 'soon' || s.k === 'later') && !okDay(p, t.date);
const stTxt = (p, t, s) => guess(p, t, s) ? s.t.replace('Öppet till', 'Brukar ha öppet till').replace('Stänger', 'Brukar stänga').replace('Öppnar', 'Brukar öppna') : s.t;
const stHtml = (p, t = at()) => { const s = status(p, t); return `<span class="${guess(p, t, s) ? 'warn' : stCls(s.k)}">${stTxt(p, t, s)}</span>${s.k === 'closed' ? usual(p, t, s) : ''}`; };

/* ---------- plats och avstånd ---------- */
const here = () => S.gps && S.gps.ok && !S.pos ? S.gps : S.pos || (S.trip && S.trip.base) || BASE;
const crow = (a, b) => { const x = (a.lon - b.lon) * 62322, y = (a.lat - b.lat) * 111364; return Math.hypot(x, y); };
function dist(p, from = here()) {
  if (p.lat == null) return { sec: Infinity, t: '', u: '' };
  const w = GM.inside(p.lat, p.lon) ? GM.walk(from, p) : null, c = crow(from, p);
  if (w != null && isFinite(w)) { const m = Math.max(1, Math.round(w / 60)); return { sec: w, t: m, u: 'min' }; }
  return { sec: c * 1.3 / 1.28, t: (c / 1000).toFixed(c < 9500 ? 1 : 0).replace('.', ','), u: 'km', far: true };
}
const gmQ = p => p.gq || (p.addr ? `${p.name}, ${p.addr}` : `${p.lat},${p.lon}`);
const gmPlace = p => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(gmQ(p));
const gmDir = (p, mode = 'walking') => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(gmQ(p))}&travelmode=${mode}`;
const gmMulti = a => { const c = p => p.lat.toFixed(5) + ',' + p.lon.toFixed(5), w = a.slice(0, -1).slice(0, 9); return `https://www.google.com/maps/dir/?api=1&destination=${c(a[a.length - 1])}${w.length ? '&waypoints=' + encodeURIComponent(w.map(c).join('|')) : ''}&travelmode=walking`; };
let streetIx = null;
function streetName(p) { // namnet på gatan där ni står
  const l = GM.streets; let best = null, bd = 45 * GM.U; const [x, y] = GM.toW(p.lat, p.lon);
  for (const s of l) { if (x < s.a - bd || x > s.e + bd || y < s.b - bd || y > s.d + bd) continue; const A = s.P; for (let i = 0; i < A.length - 2; i += 2) { const dx = A[i + 2] - A[i], dy = A[i + 3] - A[i + 1], q = Math.max(0, Math.min(1, ((x - A[i]) * dx + (y - A[i + 1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x - A[i] - q * dx, y - A[i + 1] - q * dy); if (d < bd) { bd = d; best = s.n; } } }
  return best;
}
const hereName = () => here() === S.gps ? streetName(S.gps) || 'er position' : here().name;
let watch = null, asked = false;
function gps(force) {
  if (!('geolocation' in navigator)) { if (force) toast('Telefonen ger ingen position här. Välj plats själv.'); return; }
  if (force) { S.pos = null; store.set('pos', null); }
  if (watch != null) { if (force) { if (S.gps && S.gps.ok) { refresh(); MV && MV.center(S.gps); } else if (S.gps) toast('Ni är utanför Edinburgh, så appen utgår från ' + here().name + '.'); } return; }
  asked = !!force;
  watch = navigator.geolocation.watchPosition(g => {
    const p = { lat: g.coords.latitude, lon: g.coords.longitude, acc: g.coords.accuracy }, first = !S.gps, old = S.gps;
    p.ok = GM.inside(p.lat, p.lon); store.set('gpsok', 1);
    const moved = !old || crow(old, p) > 25; S.gps = p.ok && old && old.ok && !moved ? { ...old, acc: p.acc } : p; S.gps.name = 'er position';
    if (first && asked) { p.ok ? MV && S.tab === 'map' && MV.center(p) : toast('Ni är utanför Edinburgh, så appen utgår från ' + here().name + '.'); }
    if (first || moved) refresh(); MV && MV.dirty(); walkGps();
  }, e => { navigator.geolocation.clearWatch(watch); watch = null; if (e.code === 1) store.set('gpsok', 0); if (asked) toast(e.code === 1 ? 'Platstjänster är avstängda för appen. Slå på dem i telefonens inställningar eller välj plats själv.' : 'Hittar ingen position just nu.'); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
}

/* ---------- urval ---------- */
function pick(key) {
  const all = [...P.values()];
  if (key === 'outlander') return all.filter(p => p.outl);
  if (key === 'rain') return all.filter(p => p.cat === 'sight' && p.indoor);
  if (key === 'fav') return all.filter(p => S.fav.includes(p.id));
  if (['toilet', 'pharmacy', 'food'].includes(key)) return D.util.filter(p => p.k === key);
  return all.filter(p => p.cat === key);
}
const tileOf = k => { const t = TILES.find(x => x[0] === k); return t && t[1] ? { n: t[1], i: t[2], c: t[3] } : CAT[k] || { n: 'Sparade', i: 'heart', c: '#c8102e' }; };
const pstyle = p => p.cat === 'util' ? p.k === 'pin' ? { n: 'Plats', i: 'map-pin', c: '#c8102e' } : tileOf(p.k) : CAT[p.cat];
const KIND = [[/pizza/i, 'pizza'], [/fish and|skaldjur|havsmat|ostron/i, 'fish'], [/glass,/i, 'ice-cream-cone'], [/nudlar|dumpling|asiat|japansk bistro/i, 'soup'], [/japansk/i, 'fish'], [/helstekt/i, 'ham'], [/mackor|fralla/i, 'sandwich'], [/pajer/i, 'cake-slice'], [/vegetar|juice/i, 'salad'], [/eld/i, 'flame'], [/kaffe/i, 'coffee'], [/bagel|bageri|tea|tehus/i, 'cake-slice'], [/frukost|brunch/i, 'egg-fried'], [/vinbar|aperitivo/i, 'wine'], [/italien|indisk|avsmakning/i, 'cooking-pot'], [/jazz/i, 'piano'], [/folkmusik|livemusik/i, 'guitar'], [/gastropub|skotsk/i, 'beef']];
const nearName = p => { const q = [...P.values()].filter(x => x.lat != null).map(x => [crow(p, x), x.name]).sort((a, b) => a[0] - b[0])[0]; return q && q[0] < 400 ? 'Nära ' + q[1] : 'Toalett'; };
const picon = p => { const k = ['restaurant', 'cafe', 'quick', 'pub', 'bar', 'music'].includes(p.cat) && KIND.find(x => x[0].test(p.sub || '') && (!['pub', 'bar', 'music'].includes(p.cat) || ['wine', 'piano', 'guitar', 'beef'].includes(x[1]))); return k && IC[k[1]] ? k[1] : pstyle(p).i; };
const thumb = p => p.img ? `<div class="th" style="background-image:url(img/${esc(p.img)}-s.jpg)"></div>` : p.mp ? `<div class="th mp" style="background-image:url(img/m-${esc(p.id)}.jpg)"><i style="background:${pstyle(p).c}">${ic(picon(p), 18)}</i></div>` : `<div class="th" style="background:${pstyle(p).c}">${ic(picon(p), 28)}</div>`;
function row(p, t, from) {
  const d = dist(p, from), meta = [p.sub, p.price && p.price !== 'Gratis' ? p.price : p.price === 'Gratis' ? 'gratis' : '', p.mich ? 'Michelin' : ''].filter(Boolean).join(' · ');
  return `<button class="row" data-a="place" data-id="${esc(p.id)}">${thumb(p)}<div><h3>${esc(p.name)}</h3><div class="mm">${esc(p.k === 'toilet' && p.sub === 'Toalett' && GM.inside(p.lat, p.lon) && streetName(p) ? 'Vid ' + streetName(p) : p.k === 'toilet' && p.sub === 'Toalett' ? nearName(p) : meta || p.area || '')}</div><div class="st">${stHtml(p, t)}${p.cat === 'util' && p.note ? `<span class="mut"> · ${esc(p.note.toLowerCase())}</span>` : ''}</div></div><div class="wk num">${d.t}<small>${d.u}</small></div></button>`;
}

/* ---------- navigering ---------- */
const pages = []; let depth = 0;
function open(render, opt = {}) {
  const el = document.createElement('section'); el.className = 'page'; el.setAttribute('role', 'dialog'); $('#pages').append(el);
  const pg = { el, render, opt }; pages.push(pg); render(el); history.pushState({ d: ++depth }, ''); $('#tabs').inert = true; document.querySelectorAll('.view').forEach(v => v.inert = true);
  const f = $('.bar button,.tl button', el); f && f.focus({ preventScroll: true }); return pg;
}
function closeTop() { const p = pages.pop(); if (!p) return; p.opt.close && p.opt.close(); p.el.remove(); depth--; if (!pages.length) { $('#tabs').inert = false; document.querySelectorAll('.view').forEach(v => v.inert = false); refresh(); } }
const back = () => pages.length ? history.back() : 0;
let skip = 0;
addEventListener('popstate', () => { if (pages.length) closeTop(); });
function closeAll(then) { const n = pages.length; if (!n) return then && then(); while (pages.length) closeTop(); depth = 0; skip = n; const h = () => { removeEventListener('popstate', h, true); then && then(); }; addEventListener('popstate', h, true); history.go(-n); }
const bar = (t, right = '') => `<div class="bar"><button class="ib" data-a="back" aria-label="Tillbaka">${ic('chevron-left', 26)}</button><h1>${esc(t)}</h1>${right}</div>`;
let toastT;
function toast(m, btn, fn) { $('.toast')?.remove(); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.innerHTML = `<span>${esc(m)}</span>${btn ? `<button>${esc(btn)}</button>` : ''}`; if (btn) $('button', e).onclick = () => { e.remove(); fn(); }; document.body.append(e); clearTimeout(toastT); toastT = setTimeout(() => e.remove(), btn ? 9000 : 4200); }
const TABS = [['nu', 'Nu', 'navigation'], ['map', 'Karta', 'map'], ['dagar', 'Dagar', 'calendar-days'], ['prom', 'Promenader', 'footprints'], ['mer', 'Bra att veta', 'info']];
function tab(t) {
  S.tab = t; $('#tabs').innerHTML = TABS.map(([k, n, i]) => `<button data-a="tab" data-k="${k}" class="${k === t ? 'on' : ''}" ${k === t ? 'aria-current="page"' : ''}>${ic(i, 23)}${n}</button>`).join('');
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === t)); refresh();
}
const V = {};
function refresh() { if (!D) return; if (pages.length) { const p = pages[pages.length - 1]; if (p.opt.live) { const y = p.el.scrollTop; p.render(p.el); p.el.scrollTop = y; } return; } V[S.tab](); }

/* ---------- Nu ---------- */
const sunOf = d => D.prac.sun[d] || D.prac.sun[DAYS[0][0]];
function phase(t) { const s = sunOf(t.date), r = toMin(s.rise), e = toMin(s.set); return t.min < r - 45 || t.min > e + 45 ? 'night' : t.min < r + 30 || t.min > e - 40 ? 'dusk' : 'day'; }
function light(t) { const s = sunOf(t.date), r = toMin(s.rise), e = toMin(s.set), h = m => m >= 60 ? `${m / 60 | 0} tim ${m % 60 | 0} min` : `${m | 0} min`; return t.min < r ? [`Ljust ${fmtT(r)}`, `om ${h(r - t.min)}`, 'sunrise'] : t.min < e ? [`Mörkt ${fmtT(e)}`, `${h(e - t.min)} ljus kvar`, 'sunset'] : ['Mörkt', `ljust igen ${fmtT(r)}`, 'moon']; }
const WX = c => c == null ? ['', 'cloud'] : c < 1 ? ['Klart', 'sun'] : c < 3 ? ['Halvklart', 'cloud-sun'] : c === 3 ? ['Mulet', 'cloud'] : c < 50 ? ['Dimma', 'cloud-fog'] : c < 58 ? ['Duggregn', 'cloud-rain'] : c < 70 ? ['Regn', 'cloud-rain'] : c < 78 ? ['Snö', 'cloud-snow'] : c < 83 ? ['Skurar', 'cloud-rain'] : c < 87 ? ['Snöbyar', 'cloud-snow'] : ['Åska', 'cloud-rain'];
let wx = store.get('wx', null);
const wxNow = () => (wx && (!D || wx.at > D.meteo.at) ? wx : D.meteo);
function wxAt(t) { const w = wxNow(), i = w.time.indexOf(t.date + 'T' + String(t.min / 60 | 0).padStart(2, '0') + ':00'); return i < 0 ? null : { t: Math.round(w.t[i]), g: Math.round(w.g[i]), w: Math.round(w.w[i]), c: w.c[i], p: w.p[i] }; }
async function wxFetch() {
  if (testNow || wx && Date.now() - wx.at < 30 * 60000) return;
  try {
    const j = await (await fetch('https://api.open-meteo.com/v1/forecast?latitude=55.95&longitude=-3.19&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_gusts_10m,weather_code&wind_speed_unit=ms&timezone=Europe%2FLondon&start_date=2026-12-30&end_date=2027-01-04')).json();
    if (j.hourly) { wx = { at: Date.now(), time: j.hourly.time, t: j.hourly.temperature_2m, p: j.hourly.precipitation_probability, w: j.hourly.wind_speed_10m, g: j.hourly.wind_gusts_10m, c: j.hourly.weather_code }; store.set('wx', wx); if (S.tab === 'nu') refresh(); }
  } catch { }
}
const vary = (p, t) => { let h = 7; for (const c of p.id + t.date + (t.min / 120 | 0)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 12; };
const sugM = new Map();
function suggest(t) {
  const k = (t.min / 120 | 0), q = [t.date, k, JSON.stringify([here().lat, here().lon]), S.been.length].join(); let a = sugM.get(q);
  if (!a) { a = new Set(); if (k > 3) { let b = new Set(); for (let i = 3; i < k; i++) { const n = new Set(); for (const o of [0, 60, 119]) for (const p of suggestAt({ ...t, min: i * 120 + o }, b)) n.add(p.id); b = n; } a = b; } if (sugM.size > 60) sugM.clear(); sugM.set(q, a); }
  return suggestAt(t, a);
}
function suggestAt(t, avoid) {
  const m = t.min, s = sunOf(t.date), lit = m > toMin(s.rise) - 20 && m < toMin(s.set) - 25, w = wxAt(t), wet = w && w.c >= 51, out = [], used = new Set();
  const want = m < 300 ? ['bar', 'music'] : m < 660 ? [m < 480 ? 'quick' : 'cafe', 'cafe', lit && !wet ? 'view' : m < 480 ? 'quick' : 'sight', lit && !wet ? 'street' : m < 480 ? 'pub' : 'sight'] : m < 870 ? ['quick', lit && !wet ? 'view' : 'sight', 'restaurant', 'sight'] : m < 1020 ? [lit && !wet ? 'view' : 'sight', 'sight', 'pub', 'cafe'] : m < 1290 ? ['restaurant', 'pub', 'bar', 'music'] : ['music', 'bar', 'pub'];
  for (const c of want) {
    const l = [...P.values()].filter(p => p.cat === c && !used.has(p.id) && !S.been.includes(p.id) && !p.nosug && !(p.out && wet) && !(p.early && m >= 540) && !(p.lit && !lit)).map(p => ({ p, s: status(p, t), d: dist(p) })).filter(x => ['open'].includes(x.s.k) && !x.d.far && x.d.sec < 2400 && (x.s.enter == null || x.s.enter > x.d.sec / 60 + 5) && (x.s.air || x.s.left >= Math.max(45, (p => p.cat === 'sight' ? (p.dur || 60) * .8 : 60)(x.p)) + x.d.sec / 60));
    l.sort((a, b) => (a.d.sec / 60 + vary(a.p, t) + a.p.rank * 1.5 + (okDay(a.p, t.date) ? 0 : 6)) - (b.d.sec / 60 + vary(b.p, t) + b.p.rank * 1.5 + (okDay(b.p, t.date) ? 0 : 6)));
    const f = l.find(x => !avoid.has(x.p.id)) || l[0]; if (f) { used.add(f.p.id); out.push(f.p); }
  }
  return out;
}
function nextUp(t) {
  const all = []; for (const [d] of DAYS) for (const x of dayItems(d)) all.push({ ...x, d });
  const di = d => DAYS.findIndex(q => q[0] === d), T = di(t.date) * 1440 + t.min, abs = (x, q) => di(x.d) * 1440 + toMin(q), l = all.filter(x => x.fix).map(x => { const a = abs(x, x.t); let e = x.e ? abs(x, x.e) : a + 30; if (e < a) e += 1440; return { ...x, a, z: e }; });
  const cur = l.filter(x => T >= x.a && T < x.z).pop(); if (cur) return { ...cur, on: 1 };
  const nx = l.find(x => x.a >= T && x.a - T < 1200); const pl = all.filter(x => !x.fix && x.d === t.date && toMin(x.t) >= t.min - 10)[0];
  return nx && nx.d === t.date ? nx : pl || nx;
}
const inFest = t => { const x = nextUp(t); return !!(x && x.on && x.icon === 'party-popper'); };
const festNow = t => { const P5 = D.prac.street_party.program, q = x => (toMin(x.time) + 1440 - 720) % 1440, n = (t.min + 1440 - 720) % 1440, i = P5.findIndex(x => q(x) > n), a = i < 0 ? P5.length : i; return `<p class="mut" style="margin-bottom:6px">Går ni ut från festen kommer ni inte in igen.</p>${P5.slice(Math.max(0, a - 1), a + 2).map(x => `<div style="display:grid;grid-template-columns:56px 1fr;gap:10px;padding:10px 0;border-top:1px solid var(--line)"><b>${dot(x.time)}</b><span>${esc(dot(x.text))}</span></div>`).join('')}<button class="lst" data-a="info" data-k="party">Allt om gatufesten ${ic('arrow-right', 18)}</button>`; };
V.nu = () => {
  const n = now(), t = at(), dd = dayOf(t.date), h = here(), w = wxAt(t), li = light(t), wd = w ? WX(w.c) : ['', 'cloud'], v = $('#nu'), y = v.scrollTop;
  const sign = h === S.gps ? streetName(h) || 'Edinburgh' : h.name, nx = nextUp(t), ph = t.date === '2026-12-31' && t.min > 1080 ? 'fest' : phase(t), ev = [...(prevIso(t.date) ? eventsOn(prevIso(t.date)).filter(e => e.start && e.end && toMin(e.end) < toMin(e.start) && t.min < toMin(e.end)) : []), ...eventsOn(t.date).filter(e => !e.start || toMin(e.end || e.start) + (e.end ? 0 : 60) > t.min || toMin(e.end || '23:59') < toMin(e.start))].slice(0, 4);
  const cnt = k => { if (['toilet', 'pharmacy', 'food'].includes(k)) return ''; return pick(k).filter(p => { const s = status(p, t).k; return (s === 'open' || s === 'soon') && dist(p).sec < 1200; }).length; };
  v.innerHTML = `<div class="hero" style="background-image:url(img/hero-${ph}.jpg)"><div class="in"><div><div class="big">${esc(t.now ? dd[4] : 'Förhandsvisning')}</div><div>${t.now ? `${fmtT(t.min)} i Edinburgh` : `Så ser det ut ${esc(dd[4].toLowerCase())} kl ${fmtT(t.min)}`}</div></div><button class="rb" data-a="search" aria-label="Sök">${ic('search', 22)}</button></div></div>
  <div class="wrap"><div class="here"><button class="plate" data-a="setpos"><span>${esc(sign)}</span></button><button class="sub" data-a="setpos">${ic(S.gps && S.gps.ok && !S.pos ? 'locate-fixed' : 'map-pin', 16)}${S.gps && S.gps.ok && !S.pos ? `Här är ni nu, ${Math.round(S.gps.acc)} m noggrannhet` : `Utgår från ${esc(h.name)}. Tryck för att ändra`}</button>${S.gps && S.gps.ok && !S.pos || S.gps && !S.gps.ok ? '' : `<button class="btn" style="width:100%;margin-bottom:12px" data-a="gpson">${ic('locate-fixed', 20)}Visa vad som finns nära mig</button>`}</div>
  <div class="sky"><div><b>${ic(wd[1], 19)}${w ? w.t + '°' : ''}</b><span>${wd[0]}</span></div><div><b>${ic('wind', 19)}${w ? w.w + ' m/s' : ''}</b><span>${w ? 'byar ' + w.g : ''}</span></div><div><b>${ic(li[2], 19)}</b><span>${li[0]}<br>${li[1]}</span></div></div>
  ${nx ? `<button class="next" data-a="${nx.fix ? 'booking' : nx.ev ? 'event' : nx.id ? 'place' : 'godays'}" data-i="${esc(nx.key || '')}" data-id="${esc(nx.ev || nx.id || '')}">${ic(nx.icon || (nx.fix ? 'ticket' : 'calendar-days'), 28)}<div><b>${esc(nx.name)}</b><span>${nx.on ? 'Pågår' + (nx.e ? ' till ' + dot(nx.e) : '') : (nx.d === t.date ? 'I dag ' : esc(dayOf(nx.d)[4]) + ' ') + dot(nx.t)}${nx.place ? ', ' + esc(nx.place) : ''}</span></div></button>` : ''}
  <div class="sec"><h2>Vad vill ni göra?</h2><div class="front">${TILES.map(([k]) => { const c = tileOf(k), q = cnt(k); return `<button data-a="cat" data-k="${k}" style="background:${c.c}">${ic(c.i, 26)}${q ? `<em>${q} ${q === 1 ? 'öppen' : 'öppna'}</em>` : ''}<b>${c.n}</b></button>`; }).join('')}</div><p class="sm mut" style="margin-top:8px">Siffran är hur många som bör ha öppet inom 20 minuters promenad.</p></div>
  <div class="sec"><h2>${inFest(t) ? 'På gatufesten' : 'Passar just nu'}</h2>${inFest(t) ? festNow(t) : suggest(t).map(p => row(p, t)).join('') || '<p class="mut">Inget säkert öppet i närheten just nu. Titta i kategorierna.</p>'}</div>
  ${ev.length ? `<div class="sec"><h2>Händer ${t.now ? 'i dag' : esc(dd[4].toLowerCase())}</h2>${ev.map(evRow).join('')}<button class="lst" data-a="events">Allt som händer ${ic('arrow-right', 18)}</button></div>` : ''}
  ${S.fav.length ? `<div class="sec"><h2>Sparade</h2>${pick('fav').sort((a, b) => dist(a).sec - dist(b).sec).slice(0, 5).map(p => row(p, t)).join('')}${S.fav.length > 5 ? `<button class="lst" data-a="cat" data-k="fav">Alla sparade ${ic('arrow-right', 18)}</button>` : ''}</div>` : ''}
  ${installBox()}</div>`;
  v.scrollTop = y;
};
const standalone = () => navigator.standalone || matchMedia('(display-mode:standalone)').matches;
function installBox() { if (standalone() || store.get('noinst', 0)) return ''; const a = /android/i.test(navigator.userAgent); return `<div class="install"><h3>Lägg appen på hemskärmen</h3><p>${a ? 'Öppna menyn med tre prickar i Chrome och välj Lägg till på startskärmen.' : 'Öppna sidan i Safari. Tryck på dela-knappen (fyrkanten med en pil upp, ibland under tre prickar) och välj Lägg till på hemskärmen.'} Sedan fungerar den utan nät.</p><button class="lst" data-a="noinst">Göm rutan</button></div>`; }

/* ---------- lista per kategori ---------- */
const WHEN = [['now', 'Nu'], [540, 'Morgon'], [750, 'Lunch'], [900, 'Eftermiddag'], [1140, 'Middag'], [1320, 'Sent']];
function catPage(key) {
  const st = { sort: 'near', open: !['view', 'street', 'outlander', 'fav', 'toilet', 'pharmacy', 'food'].includes(key), area: '', d: null, m: 'now' };
  const c = tileOf(key), util = ['toilet', 'pharmacy', 'food'].includes(key);
  open(el => {
    const base = at(), t = st.m === 'now' && !st.d ? base : { date: st.d || base.date, min: st.m === 'now' ? base.min : st.m }, all = pick(key);
    let l = all.filter(p => !st.area || p.area === st.area).map(p => ({ p, d: dist(p), s: status(p, t) }));
    const full = l.length; if (st.open && !util) l = l.filter(x => ['open', 'soon'].includes(x.s.k) || x.s.k === 'later' && x.s.opens <= (st.m === 'now' ? 180 : 45));
    l.sort(st.sort === 'near' ? (a, b) => a.d.sec - b.d.sec : (a, b) => a.p.rank - b.p.rank); if (util) { const q = x => ({ open: 0, soon: 0, later: 2 })[x.s.k] ?? (x.s.k === 'closed' ? 3 : 1); l.sort((a, b) => (key === 'toilet' ? (a.d.sec + q(a) * 480) - (b.d.sec + q(b) * 480) : 0) || a.d.sec - b.d.sec); const sn = new Set(); l = l.filter(x => { const k = x.p.name + (x.p.sub === 'Toalett' ? GM.inside(x.p.lat, x.p.lon) && streetName(x.p) || nearName(x.p) : x.p.sub); return !sn.has(k) && sn.add(k); }).slice(0, 15); }
    const areas = [...new Set(all.map(p => p.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'sv')), yy = $('.chips.a', el)?.scrollLeft || 0, y2 = $('.chips.b', el)?.scrollLeft || 0;
    el.innerHTML = bar(c.n, `<button class="ib" data-x="map" aria-label="Visa på kartan">${ic('map', 23)}</button>`) + `<div class="wrap"><p class="sm mut" style="padding:12px 0 8px">Gångtid från ${esc(hereName())}. <button data-a="setpos" style="text-decoration:underline;min-height:28px">Ändra</button></p>
    ${util ? '' : `<div class="chips a"><button class="chip ${st.sort === 'near' ? 'on' : ''}" data-x="near">Närmast</button><button class="chip ${st.sort === 'best' ? 'on' : ''}" data-x="best">Bäst först</button><button class="chip ${st.open ? 'on' : ''}" data-x="open" aria-pressed="${st.open}">${st.open ? ic('check', 16) : ''}Öppet</button>${areas.length > 1 ? areas.map(a => `<button class="chip ${st.area === a ? 'on' : ''}" data-x="area" data-v="${esc(a)}">${esc(a)}</button>`).join('') : ''}</div>
    <div class="chips b" style="margin-top:7px"><button class="chip ${st.m === 'now' ? 'on' : ''}" data-x="when" data-v="now">Nu</button>${DAYS.map(d => `<button class="chip ${st.m !== 'now' && (st.d || base.date) === d[0] ? 'on' : ''}" data-x="day" data-v="${d[0]}">${d[2]} ${d[3]}</button>`).join('')}${WHEN.slice(1).map(([m, n]) => `<button class="chip ${st.m === m ? 'on' : ''}" data-x="when" data-v="${m}">${n}</button>`).join('')}</div>`}
    ${key === 'toilet' && inFest(t) ? '<p style="font-weight:650;padding:6px 0 4px">Är ni inne på gatufesten? Fråga personalen var toaletterna finns. Går ni ut kommer ni inte in igen.</p>' : key === 'toilet' && !l.some(x => ['open', 'soon'].includes(x.s.k)) ? `<p style="font-weight:650;padding:6px 0 4px">Vi vet ingen offentlig toalett som är öppen nu. Säkrast är att gå på en pub, ett kafé eller en restaurang som har öppet.</p><button class="btn" data-a="cat" data-k="pub" style="margin:8px 0">${ic('beer', 19)}Visa öppna pubar</button>` : ''}<div style="margin-top:8px">${l.map(x => row(x.p, t)).join('') || `<div class="empty">Inget vi vet är öppet då.</div>`}</div>
    ${!util && full > l.length ? `<button class="btn w" style="width:100%;margin-top:14px" data-x="open">Visa även ${full - l.length} som är stängda eller där tiden är okänd</button>` : ''}
    ${util ? `<p class="sm mut" style="margin-top:14px">Vanliga tider från OpenStreetMap, inte kontrollerade för nyår. Många har stängt eller kortare tid på helgdagarna 1 och 4 januari.</p>` : `<p class="sm mut" style="margin-top:14px">”Brukar” betyder att stället inte har skrivit något om nyår. Ring innan ni går långt.</p>`}</div>`;
    const A = $('.chips.a', el), B = $('.chips.b', el); if (A) A.scrollLeft = yy; if (B) B.scrollLeft = y2;
    el.onclick = e => {
      const b = e.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x, v = b.dataset.v;
      if (x === 'near' || x === 'best') st.sort = x; if (x === 'open') st.open = !st.open; if (x === 'area') st.area = st.area === v ? '' : v; if (x === 'day') { st.d = v; if (st.m === 'now') st.m = { cafe: 540, restaurant: 1140, pub: 1140, bar: 1320, music: 1320 }[key] || 750; } if (x === 'when') { st.m = v === 'now' ? 'now' : +v; if (v === 'now') st.d = null; }
      if (x === 'map') { const ids = l.map(q => q.p); return closeAll(() => { MAPF = new Set(util ? [] : [key]); MAPX = util || key === 'fav' ? ids : null; tab('map'); MV.fit([here(), ...ids.slice(0, 8)]); }); }
      pages[pages.length - 1].render(el);
    };
  }, { live: true });
}

/* ---------- platssida ---------- */
function confTxt(p) { const k = DAYS.filter(d => p.h[d[1]] != null), c = k.filter(d => okDay(p, d[0])); return !k.length ? '<b class="warn">Vi vet inte om det är öppet.</b>' : c.length === k.length ? '<b class="ok">Kollat för nyårshelgen.</b>' : c.length ? `<b class="ok">Kollat för ${c.map(d => d[2] + ' ' + d[3]).join(', ')}.</b> <b class="warn">Övriga dagar är vanliga tider.</b>` : '<b class="warn">Vanliga veckotider, inte bekräftade för nyår.</b>'; }
const get = id => P.get(id) || D.util.find(u => u.id === id);
function placePage(id) {
  const p = get(id); if (!p) return;
  open(el => {
    const t = at(), d = dist(p), c = pstyle(p), fav = S.fav.includes(id), been = S.been.includes(id), im = p.img && !D.photos[p.img].sm && D.photos[p.img];
    const near = p.lat == null ? [] : [...P.values()].filter(q => q.id !== id && q.lat != null).map(q => ({ q, s: crow(p, q) })).filter(x => x.s < 700).sort((a, b) => a.s - b.s).slice(0, 14).filter(x => ['open', 'soon', 'later'].includes(status(x.q, t).k)).slice(0, 5);
    el.innerHTML = `<div class="pic" ${im ? `style="background-image:url(img/${esc(p.img)}.jpg)"` : ''}>${im ? '' : `<canvas></canvas><div class="pin" style="background:${c.c}">${ic(c.i, 22)}</div>`}<div class="tl"><button class="rb" data-a="back" aria-label="Tillbaka">${ic('chevron-left', 26)}</button><button class="rb" data-a="fav" data-id="${esc(id)}" aria-label="Spara" aria-pressed="${fav}" style="${fav ? 'background:#c8102e' : ''}">${ic('heart', 21)}</button></div>${im ? `<a class="cred" href="${esc(im.page)}" target="_blank" rel="noopener">Foto: ${esc(im.by)}, ${esc(im.lic)}</a>` : ''}</div>
    <div class="wrap" style="padding-top:18px"><h2 style="font-size:30px">${esc(p.name)}</h2><p class="mut" style="margin-top:3px">${esc([p.sub, p.area, p.price].filter(Boolean).join(' · '))}</p>
    <p style="font-weight:650;margin-top:8px">${stHtml(p, t)}</p>
    <div class="act">${p.lat != null && GM.inside(p.lat, p.lon) ? `<button class="btn p" data-a="route" data-id="${esc(id)}">${ic('footprints', 20)}Gå hit, ${d.t} ${d.u}</button>` : `<a class="btn p" href="${esc(gmDir(p, 'transit'))}" target="_blank" rel="noopener">${ic('bus', 20)}Åk hit, ${d.t} km</a>`}<a class="btn k" href="${esc(gmPlace(p))}" target="_blank" rel="noopener">${ic('map-pin', 20)}Google Maps</a>
    ${p.book ? `<a class="btn" href="${esc(p.book)}" target="_blank" rel="noopener">${ic('ticket', 20)}Boka</a>` : ''}${p.phone ? `<a class="btn" href="tel:${esc(p.phone.replace(/^0/, '+44').replace(/[^\d+]/g, ''))}">${ic('phone', 19)}Ring</a>` : ''}${p.url ? `<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">${ic('globe', 19)}Webbplats</a>` : ''}${p.cat === 'util' ? '' : `<button class="btn" data-a="addday" data-id="${esc(id)}">${ic('plus', 20)}Lägg i en dag</button>`}</div>
    ${p.why ? `<p style="margin-top:20px;font-size:18px;line-height:1.45">${esc(p.why)}</p>` : p.note ? `<p style="margin-top:18px">${esc(p.note)}</p>` : ''}
    <div class="fact">${p.order ? `<div>${ic('utensils')}<div><h3>Beställ</h3>${esc(p.order)}</div></div>` : ''}${p.tip ? `<div>${ic('sparkles')}<div><h3>Tips</h3>${esc(dot(p.tip))}</div></div>` : ''}${p.outl ? `<div>${ic('clapperboard')}<div><h3>Outlander</h3>${esc(p.outl)}</div></div>` : ''}${p.pn ? `<div>${ic('pound-sterling')}<div><h3>Pris</h3>${esc(p.pn)}</div></div>` : ''}${p.mich ? `<div>${ic('check')}<div><h3>Michelinguiden</h3>${p.mich === 'Utvald' ? 'Utvald av guiden, utan stjärna' : esc(p.mich)}</div></div>` : ''}${p.dur ? `<div>${ic('clock')}<div><h3>Räkna med</h3>${p.dur >= 60 ? `${Math.floor(p.dur / 60)} tim${p.dur % 60 ? ` ${p.dur % 60} min` : ''}` : p.dur + ' min'}</div></div>` : ''}${p.addr ? `<div>${ic('map-pin')}<div><h3>Adress</h3>${esc(p.addr)}</div></div>` : ''}</div>
    ${p.story ? `<div class="story"><h3>Berättelsen</h3><p>${esc(p.story)}</p><button class="lst" data-a="say" data-t="${esc(p.name + '. ' + p.story)}">${ic('volume-2', 20)}Läs upp</button></div>` : ''}
    ${p.h && !p.open_air ? `<div class="sec"><h2>Öppettider</h2><table class="hrs num">${DAYS.map(x => `<tr class="${x[0] === t.date ? 'on' : ''}"><td>${x[4]}</td><td>${p.h[x[1]] == null ? 'okänt' : (p.h[x[1]] === 'closed' ? 'stängt' : esc(hTxt(p.h[x[1]]))) + (okDay(p, x[0]) ? '' : ' <span class="dotq">vanlig tid</span>')}</td></tr>`).join('')}</table><p class="sm" style="margin-top:8px">${confTxt(p)} ${esc(dot(p.hn))}</p>${p.hsrc ? `<a class="lst" href="${esc(p.hsrc)}" target="_blank" rel="noopener">Kolla källan ${ic('external-link', 16)}</a>` : ''}</div>` : p.hn ? `<p class="sm mut" style="margin-top:18px">${esc(dot(p.hn))}</p>` : ''}
    ${near.length ? `<div class="sec"><h2>Runt hörnet</h2>${near.map(x => row(x.q, t, p)).join('')}</div>` : ''}
    ${p.cat === 'util' ? '' : `<button class="lst" data-a="been" data-id="${esc(id)}" style="margin-top:14px;color:${been ? 'var(--ok)' : 'var(--mut)'}">${ic(been ? 'check' : 'flag', 18)}${been ? 'Ni har varit här' : 'Markera att ni har varit här'}</button>`}</div>`;
    const cv = $('.pic canvas', el); if (cv && p.lat != null) GM.inside(p.lat, p.lon) ? GM.thumb(cv, p.lat, p.lon, 1.5, pal(), el.clientWidth, cv.clientHeight || 340) : (cv.remove(), $('.pic', el).style.background = c.c);
  }, { live: true, close: hush });
}

/* ---------- karta ---------- */
let MAPF = new Set(['restaurant', 'sight', 'view', 'street']), MAPO = false, MAPX = null;
class MapView {
  constructor(box) {
    this.box = box; this.b = document.createElement('canvas'); this.o = document.createElement('canvas'); box.append(this.b, this.o);
    this.x = this.b.getContext('2d', { alpha: false }); this.y = this.o.getContext('2d'); this.pt = new Map(); this.sel = null; this.route = null; this.hits = []; this.icons = {}; this.ls = [];
    for (const k in IC) { const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`); this.icons[k] = im; }
    const h = here(), [cx, cy] = GM.toW(h.lat, h.lon); this.cx = cx; this.cy = cy; this.s = .75 / GM.U; this.bv = null;
    new ResizeObserver(() => { this.size(); }).observe(box); this.size(); this.bind();
  }
  size() { const r = this.box.getBoundingClientRect(); if (!r.width) return; this.w = r.width; this.h = r.height; this.dpr = Math.min(devicePixelRatio || 1, 3); this.o.width = this.w * this.dpr; this.o.height = this.h * this.dpr; this.o.style.width = this.w + 'px'; this.o.style.height = this.h + 'px'; this.bv = null; this.dirty(); }
  clamp() { this.s = Math.max(.045, Math.min(2.6, this.s)); this.cx = Math.max(0, Math.min(GM.D.w, this.cx)); this.cy = Math.max(0, Math.min(GM.D.h, this.cy)); }
  dirty() { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.frame(); }); }
  base() {
    const M = 1.35, dpr = Math.min(this.dpr, 2), w = Math.round(this.w * M), h = Math.round(this.h * M); if (this.b.width !== w * dpr) this.b.width = w * dpr; if (this.b.height !== h * dpr) this.b.height = h * dpr;
    this.b.style.width = w + 'px'; this.b.style.height = h + 'px'; GM.draw(this.x, w, h, dpr, this.cx, this.cy, this.s, pal()); this.bv = { cx: this.cx, cy: this.cy, s: this.s, w, h }; this.ls = GM.labels(this.y, w, h, this.cx, this.cy, this.s, pal());
  }
  frame() {
    if (!this.w) return; this.clamp(); const v = this.bv;
    if (!v) this.base(); else {
      const k = this.s / v.s, L = this.w / 2 - (this.cx - v.cx) * this.s - v.w / 2 * k, T = this.h / 2 - (this.cy - v.cy) * this.s - v.h / 2 * k, gap = L > 0 || T > 0 || L + v.w * k < this.w || T + v.h * k < this.h;
      if (gap && performance.now() - (this.lt || 0) > 90 || k > 2.2 || k < .5) { this.base(); this.lt = performance.now(); } else if (k !== 1 || L > 0 || gap) { clearTimeout(this.tm); this.tm = setTimeout(() => { if (!this.pt.size) { this.bv = null; } this.dirty(); }, 140); }
    }
    const q = this.bv, k = this.s / q.s; this.b.style.transform = `translate(${this.w / 2 - (this.cx - q.cx) * this.s - q.w / 2 * k}px,${this.h / 2 - (this.cy - q.cy) * this.s - q.h / 2 * k}px) scale(${k})`;
    this.over();
  }
  X = x => (x - this.cx) * this.s + this.w / 2; Y = y => (y - this.cy) * this.s + this.h / 2;
  over() {
    const c = this.y, d = this.dpr, z = this.s * GM.U; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, this.w, this.h);
    this.hits = []; const pins = [], box = [], R = z > .5 ? 15 : 13;
    for (const p of this.items()) { const [wx, wy] = p._w || (p._w = GM.toW(p.lat, p.lon)), x = this.X(wx), y = this.Y(wy); if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) continue; pins.push({ p, x, y }); }
    const me0 = here(), [mex, mey] = GM.toW(me0.lat, me0.lon), avoid = [...box, { x: this.X(mex), y: this.Y(mey) }]; const drawL = () => GM.drawLabels(c, this.ls.filter(l => { const x = this.X(l.x), y = this.Y(l.y), w = l.r ? 14 : l.n.length * 3.6; return ![...box, avoid[avoid.length - 1]].some(b => Math.abs(b.x - x) < w + 17 && Math.abs(b.y - y) < 22); }), this.X, this.Y);
    if (this.route) { c.lineJoin = c.lineCap = 'round'; for (const [col, wd] of [['#fff', 9], ['#1769e0', 5.5]]) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); for (const r of this.route) r.pts.forEach((p, i) => i ? c.lineTo(this.X(p[0]), this.Y(p[1])) : c.moveTo(this.X(p[0]), this.Y(p[1]))); c.stroke(); } }
    pins.sort((a, b) => (b.p.id === this.sel) - (a.p.id === this.sel) || (b.p.no != null) - (a.p.no != null) || (S.fav.includes(b.p.id) - S.fav.includes(a.p.id)) || (a.p.rank || 99) - (b.p.rank || 99));
    const big = [], small = []; for (const q of pins) { const m = q.p.no != null ? 13 : R * 1.45; if (q.p.id !== this.sel && box.some(b => Math.abs(b.x - q.x) < m && Math.abs(b.y - q.y) < m)) small.push(q); else { box.push(q); big.push(q); } }
    drawL(); const t = at(); for (const q of small) { c.fillStyle = '#fff'; c.beginPath(); c.arc(q.x, q.y, 6, 0, 7); c.fill(); c.fillStyle = pstyle(q.p).c; c.beginPath(); c.arc(q.x, q.y, 4.3, 0, 7); c.fill(); this.hits.push({ ...q, r: 13 }); }
    for (const q of big.reverse()) {
      const on = q.p.id === this.sel, r = on ? 21 : q.p.no != null ? 14 : R, st = q.p.cat === 'util' || q.p.no != null ? 'open' : status(q.p, t).k, off = st === 'closed'; c.save(); c.shadowColor = '#0006'; c.shadowBlur = 5; c.shadowOffsetY = 1.5; c.fillStyle = '#fff'; c.beginPath(); c.arc(q.x, q.y, r + 2, 0, 7); c.fill(); c.restore();
      c.fillStyle = q.p.no != null ? '#121316' : off && !on ? '#8d8a86' : pstyle(q.p).c; c.beginPath(); c.arc(q.x, q.y, r, 0, 7); c.fill();
      if (q.p.no != null) { c.fillStyle = '#fff'; c.font = '700 14px Archivo,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(q.p.no, q.x, q.y + .5); } else { const im = this.icons[pstyle(q.p).i]; if (im && im.complete) c.drawImage(im, q.x - r * .58, q.y - r * .58, r * 1.16, r * 1.16); }
      if (on || z > 1.9 && q.p.no == null) { c.font = '650 13px Archivo,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top'; c.lineWidth = 4; c.strokeStyle = GM.PAL[pal()].halo; c.strokeText(q.p.name, q.x, q.y + r + 4); c.fillStyle = GM.PAL[pal()].area; c.fillText(q.p.name, q.x, q.y + r + 4); }
      this.hits.push({ ...q, r: r + 7 });
    }
    const h = here(), [mx, my] = GM.toW(h.lat, h.lon), x = this.X(mx), y = this.Y(my), g = h === S.gps; if (g && h.acc) { c.fillStyle = '#1769e022'; c.beginPath(); c.arc(x, y, Math.min(h.acc * z, 300), 0, 7); c.fill(); }
    c.save(); c.shadowColor = '#0007'; c.shadowBlur = 5; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill(); c.restore(); c.fillStyle = '#1769e0'; c.beginPath(); c.arc(x, y, 7.5, 0, 7); c.fill(); if (!g) { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); }
  }
  items() { return this.list ? this.list() : []; }
  bind() {
    const b = this.box, ps = this.pt; let mv = 0, st = null, lp, vel = [0, 0], lastTap = 0, lt = 0;
    const xy = e => { const r = b.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    b.addEventListener('pointerdown', e => { if (e.target.closest('button,a,.sheet,.chips')) return; try { b.setPointerCapture(e.pointerId); } catch { } ps.set(e.pointerId, xy(e)); this.fly = 0; if (ps.size === 1) { mv = 0; vel = [0, 0]; st = xy(e); lp = setTimeout(() => { if (mv < 6 && ps.size === 1 && this.hold) { mv = 99; const [x, y] = st, w = [this.cx + (x - this.w / 2) / this.s, this.cy + (y - this.h / 2) / this.s]; this.hold(GM.toLL(...w)); } }, 550); } else clearTimeout(lp); });
    b.addEventListener('pointermove', e => {
      if (!ps.has(e.pointerId)) return; const n = xy(e), o = ps.get(e.pointerId);
      if (ps.size === 1) { const dx = n[0] - o[0], dy = n[1] - o[1]; mv += Math.abs(dx) + Math.abs(dy); if (mv > 5) { clearTimeout(lp); this.cx -= dx / this.s; this.cy -= dy / this.s; const t = performance.now(), q = Math.max(8, t - lt); lt = t; vel = [vel[0] * .6 + dx / q * .4, vel[1] * .6 + dy / q * .4]; } }
      else { mv = 99; const [i, j] = [...ps.keys()], A = ps.get(i), B = ps.get(j), k = e.pointerId === i ? [n, B] : [A, n], d0 = Math.hypot(A[0] - B[0], A[1] - B[1]) || 1, d1 = Math.hypot(k[0][0] - k[1][0], k[0][1] - k[1][1]) || 1, m0 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], m1 = [(k[0][0] + k[1][0]) / 2, (k[0][1] + k[1][1]) / 2]; this.zoomAt(m0[0], m0[1], d1 / d0); this.cx -= (m1[0] - m0[0]) / this.s; this.cy -= (m1[1] - m0[1]) / this.s; }
      ps.set(e.pointerId, n); this.dirty();
    });
    const up = e => {
      if (!ps.has(e.pointerId)) return; clearTimeout(lp); const p = ps.get(e.pointerId); ps.delete(e.pointerId); if (e.type === 'pointercancel') return this.dirty();
      if (mv < 6 && !ps.size) { const t = performance.now(), h = this.hits.map(q => ({ q, d: Math.hypot(q.x - p[0], q.y - p[1]) - q.r })).filter(q => q.d < 0).sort((a, c) => a.d - c.d)[0]; if (h) { this.tap && this.tap(h.q.p); } else if (t - lastTap < 300) { this.zoomTo(p[0], p[1], 2); } else this.tap && this.tap(null); lastTap = t; }
      else if (!ps.size && Math.hypot(...vel) > .15 && performance.now() - lt < 60) { this.fly = 1; let v = vel.map(q => q * 16); const f = () => { if (!this.fly) return; v = v.map(q => q * .94); this.cx -= v[0] / this.s; this.cy -= v[1] / this.s; this.dirty(); Math.hypot(...v) > .4 ? requestAnimationFrame(f) : (this.fly = 0, this.bv = null, this.dirty()); }; f(); }
      this.dirty();
    };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('wheel', e => { if (e.target.closest('.sheet,.chips')) return; e.preventDefault(); const [x, y] = xy(e); this.zoomAt(x, y, Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0022))); this.dirty(); }, { passive: false });
  }
  zoomAt(x, y, k) { const s = Math.max(.045, Math.min(2.6, this.s * k)), wx = this.cx + (x - this.w / 2) / this.s, wy = this.cy + (y - this.h / 2) / this.s; this.s = s; this.cx = wx - (x - this.w / 2) / s; this.cy = wy - (y - this.h / 2) / s; }
  zoomTo(x, y, k) { const n = 9; let i = 0; const f = () => { this.zoomAt(x, y, k ** (1 / n)); this.dirty(); ++i < n ? requestAnimationFrame(f) : 0; }; f(); }
  center(p, z) { const [x, y] = GM.toW(p.lat, p.lon); this.cx = x; this.cy = y; if (z) this.s = z / GM.U; this.bv = null; this.dirty(); }
  fit(l, pad = [120, 40, 60, 40]) { const a = l.filter(p => p.lat != null && GM.inside(p.lat, p.lon)).map(p => GM.toW(p.lat, p.lon)); if (this.route) for (const r of this.route) for (const q of r.pts) a.push(q); if (!a.length) return; if (!this.w) this.size(); const x0 = a.reduce((m, p) => Math.min(m, p[0]), 1e9), x1 = a.reduce((m, p) => Math.max(m, p[0]), -1e9), y0 = a.reduce((m, p) => Math.min(m, p[1]), 1e9), y1 = a.reduce((m, p) => Math.max(m, p[1]), -1e9); this.s = Math.min((this.w - pad[1] - pad[3]) / Math.max(200, x1 - x0), (this.h - pad[0] - pad[2]) / Math.max(200, y1 - y0), 1.6 / GM.U); this.cx = (x0 + x1) / 2 + (pad[1] - pad[3]) / 2 / this.s; this.cy = (y0 + y1) / 2 - (pad[0] - pad[2]) / 2 / this.s; this.bv = null; this.dirty(); }
}
function mapItems() {
  if (MV.stops) return MV.stops; if (MAPX) return MAPX; const t = at(), out = []; for (const p of P.values()) { if (p.lat == null) continue; const f = MAPF.has(p.cat) || MAPF.has('outlander') && p.outl || MAPF.has('fav') && S.fav.includes(p.id) || MAPF.has('rain') && p.cat === 'sight' && p.indoor || p.id === MV.sel; if (!f || MAPO && !['open', 'soon'].includes(status(p, t).k)) continue; out.push(p); } return out;
}
V.map = () => {
  const v = $('#map');
  if (!MV) {
    v.innerHTML = `<div class="mapbox"></div><div class="mtop"><div class="chips"></div></div><div class="mbtn" style="bottom:20px"><button data-a="allmap" aria-label="Visa hela stan">${ic('route', 22)}</button><button data-a="locate" aria-label="Visa var ni är">${ic('locate-fixed', 23)}</button></div><div id="sheet"></div>`;
    MV = new MapView($('.mapbox', v)); MV.list = mapItems; MV.tap = p => { if (MV.stops || !p && MV.route) return; MV.sel = p && p.id; p ? mapCard(p) : mapClear(); MV.dirty(); };
    MV.hold = ([lat, lon]) => { S.pos = { lat, lon, name: streetName({ lat, lon }) || 'vald plats' }; store.set('pos', S.pos); MV.dirty(); toast('Nu utgår appen härifrån.', 'Ångra', () => { S.pos = null; store.set('pos', null); refresh(); MV.dirty(); }); };
  }
  mapChips(); MV.size();
};
function mapChips() { const c = $('.mtop .chips'), x = c.scrollLeft; c.innerHTML = MV.stops ? `<button class="chip" data-a="endmap">${ic('x', 18)}${esc(MV.title || 'Stäng rutten')}</button>` : `<button class="chip nw ${MAPO ? 'on' : ''}" data-a="mopen" aria-pressed="${MAPO}">Öppet nu</button>` + (MAPX ? `<button class="chip on" data-a="mx">${ic('x', 16)}Vald lista</button>` : '') + ['restaurant', 'cafe', 'quick', 'pub', 'bar', 'music', 'sight', 'view', 'street', 'outlander', 'shop', 'fav'].map(k => { const t = tileOf(k), on = !MAPX && MAPF.has(k); return `<button class="chip ${on ? 'on' : ''}" style="--c:${t.c}" data-a="mcat" data-k="${k}" aria-pressed="${on}">${ic(t.i, 17)}${t.n}</button>`; }).join(''); c.scrollLeft = x; }
function mapSheet(h) { const s = $('#sheet'); s.innerHTML = h ? `<div class="sheet">${h}</div>` : ''; $('.mbtn').style.bottom = (h ? Math.min($('.sheet').offsetHeight, $('#map').clientHeight * .56) : 0) + 20 + 'px'; }
function mapClear() { MV.sel = null; MV.route = null; MV.rid = null; if (!MV.stops) mapSheet(''); MV.dirty(); }
function mapCard(p) { const keep = MV.route && MV.rid && MV.rid.id !== p.id && MV.rid; if (!keep) MV.route = null; mapSheet((keep ? `<button class="lst" style="min-height:40px" data-a="backroute">${ic('chevron-left', 18)}Tillbaka till vägen till ${esc(keep.name)}</button>` : '') + row(p, at()).replace('class="row"', 'class="row" style="padding-top:0;border:0"') + `<div class="act" style="margin-top:4px"><button class="btn p" data-a="route" data-id="${esc(p.id)}">${ic('footprints', 19)}Gå hit</button><a class="btn k" href="${esc(gmPlace(p))}" target="_blank" rel="noopener">${ic('map-pin', 19)}Google Maps</a></div>`); }
function showRoute(id) {
  const p = get(id) || id; closeAll(() => {
    tab('map'); const f = here(), r = GM.route(f, p); if (!r) return toast('Hittar ingen gångväg dit.'); if (MV.stops) { MV.stops = null; mapChips(); }
    MV.sel = p.id; MV.rid = p; MV.route = [r]; if (P.has(p.id) === false) { MAPX = [p]; mapChips(); }
    mapSheet(`<div style="display:flex;justify-content:space-between;gap:10px"><div><h2>${Math.max(1, Math.round(r.sec / 60))} min till ${esc(p.name)}</h2><p class="sm mut">${Math.round(r.m / 10) * 10} meter, ${Math.round(r.up)} meter uppför, från ${esc(hereName())}</p></div><button class="ib" data-a="mapclear" aria-label="Stäng">${ic('x', 24)}</button></div><div class="act"><a class="btn p" href="${esc(gmDir(p))}" target="_blank" rel="noopener">${ic('navigation', 19)}Google Maps</a>${get(p.id) ? `<button class="btn" data-a="place" data-id="${esc(p.id)}">Om stället</button>` : ''}</div><details style="border:0"><summary style="min-height:46px;font-size:16px">Gata för gata${ic('chevron-down', 20)}</summary><ol class="steps num">${r.steps.map(s => `<li><span>${esc(s.n)}${s.st && s.n !== 'Trappor' ? ', trappor' : ''}</span><span class="mut">${Math.round(s.m / 5) * 5 || 5} m</span></li>`).join('')}</ol></details>`);
    MV.fit([f, p, ...r.pts.filter((_, i) => i % 6 === 0).map(q => { const [lat, lon] = GM.toLL(...q); return { lat, lon }; })], [100, 45, $('.sheet').offsetHeight + 40, 45]);
  });
}

/* ---------- välj plats, sök ---------- */
function posPage() {
  open(el => {
    el.innerHTML = bar('Var är ni?') + `<div class="wrap" style="padding-top:14px"><button class="btn p" style="width:100%" data-x="gps">${ic('locate-fixed', 20)}Använd telefonens position</button><p class="sm mut" style="margin:8px 0 18px">Eller välj en plats här, eller håll fingret på kartan där ni står.</p><input class="f" id="posq" type="search" placeholder="Sök gata eller plats" autocomplete="off" autocapitalize="off" enterkeyhint="search"><div id="posr"></div></div>`;
    const known = [...(S.trip && S.trip.base ? [{ ...S.trip.base, s: 'Där ni bor' }] : []), { ...BASE, s: 'Station' }, ...['princes-street', 'grassmarket', 'the-shore'].map(i => P.get(i)).filter(Boolean)], q = $('#posq', el), r = $('#posr', el); let l = [];
    const show = () => { const v = norm(q.value); l = v.length < 2 ? known : [...[...P.values()].filter(p => p.lat != null && GM.inside(p.lat, p.lon) && norm(p.name).includes(v)).slice(0, 12).map(p => ({ lat: p.lat, lon: p.lon, name: p.name, s: p.sub })), ...streetsLike(v)]; r.innerHTML = l.map((p, i) => `<button class="row" style="grid-template-columns:minmax(0,1fr) auto" data-x="pick" data-i="${i}"><div><h3>${esc(p.name)}</h3><div class="mm">${esc(p.s || p.sub || '')}</div></div>${ic('chevron-right', 20)}</button>`).join('') || '<div class="empty">Ingen träff</div>'; }; q.oninput = show; show();
    el.onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'gps') { back(); setTimeout(() => gps(true), 50); return; } const p = l[+b.dataset.i]; S.pos = { lat: p.lat, lon: p.lon, name: p.name }; store.set('pos', S.pos); back(); setTimeout(() => { refresh(); if (MV) MV.center(S.pos); }, 60); };
  });
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’'`.]/g, '');
function streetsLike(v) { const o = new Map(); for (const s of GM.streets) if (norm(s.n).includes(v)) { const k = s.n, L = s.P.length; if (!o.has(k) || o.get(k).L < L) { const m = (L / 4 | 0) * 2, [lat, lon] = GM.toLL(s.P[m], s.P[m + 1]); o.set(k, { L, lat, lon, name: k, s: 'Gata' }); } } return [...o.values()].sort((a, b) => norm(a.name).indexOf(v) - norm(b.name).indexOf(v) || a.name.length - b.name.length).slice(0, 15); }
const KW = { restaurant: 'restaurang restauranger mat middag lunch äta', cafe: 'kafé kafe café cafe frukost fika brunch kaffe', quick: 'snabbmat lunch mat matställe', pub: 'pub pubar öl', bar: 'bar barer cocktail cocktails drink drinkar vin', music: 'musik livemusik folkmusik konsert', sight: 'museum museer slott sevärdhet sevärdheter', view: 'utsikt natur', street: 'gränd gränder kvarter gata', shop: 'butik butiker shopping handla', toilet: 'toalett toaletter wc', pharmacy: 'apotek medicin', food: 'mataffär mataffärer matbutik livsmedel' };
const nrm = s => String(s || '').toLowerCase().normalize('NFC').replace(/[åäö]/g, c => ({ å: '\u0001', ä: '\u0002', ö: '\u0003' })[c]).normalize('NFD').replace(/[\u0300-\u036f’'`.]/g, ''), flat = s => s.replace(/[\u0001\u0002]/g, 'a').replace(/\u0003/g, 'o'), words = s => nrm(s).split(/[^a-z0-9\u0001-\u0003]+/).filter(Boolean);
const lev = (a, b, mx) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? (p.pp ? p.pp[j - 2] : 9) + 1 : 99); q.pp = p; p = q; if (Math.min(...q) > mx) return 99; } return p[b.length]; };
let IDX;
function index() {
  if (IDX) return IDX; const mk = (o, name, kw, txt) => ({ ...o, n: ((w) => w.length > 1 ? [...w, w.join('')] : w)(words(name)), k: words(kw), x: words(txt) });
  return IDX = [...[...P.values()].map(p => mk({ p, r: p.rank }, p.name, [p.sub, KW[p.cat], p.area, p.kw, p.outl ? 'outlander' : '', p.mich ? 'michelin' : '', /gratis/i.test(p.price || '') ? 'gratis' : ''].join(' '), [p.why, p.order, p.tip, p.addr].join(' '))),
  ...D.util.map(p => mk({ p, u: 1, r: 60 }, p.name, KW[p.k], p.sub)), ...D.prac.events.map(e => mk({ e, r: 40 }, e.name, 'evenemang händer ' + e.place, e.why)),
  ...[...D.prac.transport.map((x, i) => ['t' + i, x.title, x.facts.join(' ')]), ...D.prac.practical.map((x, i) => ['p' + i, x.title, x.facts.join(' ')]), ['party', 'Gatufesten på nyårsafton', D.prac.street_party.gates + ' ' + D.prac.street_party.bring], ['dagar', 'Väder, soluppgång och solnedgång', ''], ['ord', 'Ord ni kommer höra', D.prac.words.map(w => w.word).join(' ')]].map(([k, n, x]) => mk({ info: k, name: n, r: 5 }, n, ({ t1: 'tram tåg', t2: 'buss flygbuss', t4: 'taxi uber bil' })[k] || (k === 'dagar' ? 'regn sol temperatur grader blåst vind prognos mörkt ljust' : /^Pengar/.test(n) ? 'valuta växla kurs pund kronor kort kontant' : /^Akut/.test(n) ? 'polis ambulans brand läkare nödnummer 999' : ''), x)),
  ...D.walks.flatMap((w, i) => w.stops.map((q, j) => mk({ w: i, j, q, r: 50 }, q.name, 'promenad ' + w.title, '')))];
}
function find(text, add) {
  const Q = words(text); if (!Q.length) return null; const I = index().filter(x => !add || x.p && !x.u);
  const stem = q => q.length > 5 ? q.replace(/(erna|arna|orna|et|en|er|ar|or|a|t)$/, '') : q;
  const one = (x, q, lvl) => { const f = /[\u0001-\u0003]/.test(q) ? w => w : flat, hit = (l, t) => l.some(w => f(w).startsWith(t)); if (hit(x.n, q)) return 100; if (hit(x.k, q)) return 60; if (hit(x.x, q)) return 18; if (!lvl) return 0; const z = stem(q); if (z.length >= 4 && z !== q) { if (hit(x.n, z)) return 70; if (hit(x.k, z)) return 45; if (hit(x.x, z)) return 12; } if (lvl < 2 || q.length < 4) return 0; const mx = q.length > 6 ? 2 : 1, fq = flat(q); return [...x.n.map(w => [w, 40]), ...x.k.map(w => [w, 22])].reduce((b, [w, v]) => { const f0 = flat(w), d = Math.min(...[-1, 0, 1].map(i => lev(fq, q.length > 5 ? f0.slice(0, fq.length + i) : f0, mx))); return d <= mx ? Math.max(b, v - d * 6) : b; }, 0); };
  for (const [lvl, all] of [[1, 1], [2, 1], [2, 0]]) {
    const l = I.map(x => { const v = Q.map(q => one(x, q, lvl)); return { x, ok: all ? v.every(Boolean) : v.some(Boolean), v: v.reduce((a, b) => a + b, 0) }; }).filter(o => o.ok);
    if (l.length) { let nu = 0; return { part: !all, l: l.sort((a, b) => b.v - a.v || (a.x.u && b.x.u ? dist(a.x.p).sec - dist(b.x.p).sec : a.x.r - b.x.r)).filter(o => !o.x.u || nu++ < 6).slice(0, all ? 40 : 12).map(o => o.x) }; }
  }
  return { l: [] };
}
function searchPage(add) {
  open(el => {
    el.innerHTML = bar(add ? 'Lägg till i dagen' : 'Sök') + `<div class="wrap" style="padding-top:14px"><input class="f" id="q" type="search" placeholder="Namn, mat eller område" autocomplete="off" autocapitalize="off" enterkeyhint="search"><div id="qr"></div></div>`;
    const q = $('#q', el), r = $('#qr', el), t = add ? { date: S.day, min: 780 } : at(), show = () => { const F = find(q.value, add); if (F) { r.innerHTML = (F.part && F.l.length ? '<p class="sm mut" style="padding-top:12px">Inget passar på allt. Det här ligger närmast.</p>' : '') + F.l.map(x => x.info ? `<button class="row" style="grid-template-columns:minmax(0,1fr) auto" data-a="info" data-k="${x.info}"><div><h3>${esc(x.name)}</h3><div class="mm">Bra att veta</div></div>${ic('info', 20)}</button>` : x.e ? evRow(x.e) : x.q ? `<button class="row" style="grid-template-columns:minmax(0,1fr) auto" data-a="walk" data-i="${x.w}"><div><h3>${esc(x.q.name)}</h3><div class="mm">Stopp ${x.j + 1} i promenaden ${esc(D.walks[x.w].title)}</div></div>${ic('footprints', 20)}</button>` : add ? row(x.p, t).replace('data-a="place"', 'data-a="addthis"') : row(x.p, t)).join('') || '<div class="empty">Ingen träff. Prova ett område, till exempel Leith, eller en maträtt.</div>'; return; } const w = []; const l = [...P.values()].filter(p => { const h = p._h || (p._h = norm([p.name, p.sub, p.area, CAT[p.cat].n, p.why, p.order, p.outl ? 'outlander' : '', p.mich ? 'michelin' : '', p.addr].join(' '))); return w.every(x => h.includes(x)); }).sort((a, b) => w.length ? (norm(b.name).includes(w[0]) - norm(a.name).includes(w[0])) || a.rank - b.rank : (S.fav.includes(b.id) - S.fav.includes(a.id)) || a.rank - b.rank).slice(0, 40); r.innerHTML = l.map(p => add ? row(p, t).replace('data-a="place"', 'data-a="addthis"') : row(p, t)).join('') || '<div class="empty">Ingen träff. Prova ett område, till exempel Leith, eller en maträtt.</div>'; };
    q.oninput = show; show(); if (!add) q.focus();
  });
}

/* ---------- dagar ---------- */
const prevIso = d => { const i = DAYS.findIndex(q => q[0] === d); return i > 0 ? DAYS[i - 1][0] : null; };
const eventsOn = d => D.prac.events.filter(e => e.date === d).sort((a, b) => (a.start || '99').localeCompare(b.start || '99'));
const planOf = d => (S.plan || D.plan)[d] || [];
const savePlan = (d, l) => { S.plan = { ...(S.plan || JSON.parse(JSON.stringify(D.plan))), [d]: l }; store.set('plan', S.plan); };
function dayItems(d) {
  const b = ((S.trip && S.trip.book) || []).filter(x => x.d === d).map((x, i) => ({ key: d + '|' + i, fix: 1, t: x.t, e: x.e, name: x.n, place: x.p, note: x.o, icon: x.i, lat: x.lat, lon: x.lon, id: x.id, gq: x.q }));
  const p = planOf(d).map((x, i) => ({ ...x, ix: i, p: P.get(x.id) || null })).filter(x => x.p || x.name).map(x => ({ ...x, name: x.p ? x.p.name : x.name, lat: x.p ? x.p.lat : x.lat, lon: x.p ? x.p.lon : x.lon }));
  const o = t => { const m = toMin(t); return m < 240 ? m + 1440 : m; };
  return [...b, ...p].sort((a, c) => (d === DAYS[4][0] ? toMin(a.t) - toMin(c.t) : o(a.t) - o(c.t)));
}
function dayWx(d) {
  const w = wxNow(), I = w.time.map((x, i) => [x, i]).filter(([x]) => x.startsWith(d) && +x.slice(11, 13) >= 8 && +x.slice(11, 13) <= 22).map(x => x[1]); if (!I.length) return '';
  const T = I.map(i => w.t[i]), g = Math.max(...I.map(i => w.g[i])), hr = i => +w.time[i].slice(11, 13), wet = I.filter(i => w.c[i] >= 51), snow = wet.some(i => w.c[i] >= 71 && w.c[i] < 78 || w.c[i] === 85 || w.c[i] === 86), dry = I.filter(i => !wet.includes(i) && hr(i) <= 16), c = dry.map(i => w.c[i]).sort((a, b) => a - b)[dry.length >> 1], a = Math.round(Math.min(...T)), b = Math.round(Math.max(...T));
  return `${a === b ? a : a + ' till ' + b} grader. ${wet.length >= 9 ? (snow ? 'Regn eller snö' : 'Regn eller duggregn') + ' större delen av dagen' : wet.length ? (c < 2 ? 'Mest klart' : c === 2 ? 'Halvklart' : 'Mest torrt') + ', men ' + (snow ? 'regn eller snö' : 'regn eller duggregn') + ' runt ' + (wet.length > 1 && hr(wet[wet.length - 1]) !== hr(wet[0]) ? hr(wet[0]) + ' till ' + (hr(wet[wet.length - 1]) + 1) : hr(wet[0])) : c < 2 ? 'Torrt och ganska klart' : c === 2 ? 'Torrt och halvklart' : 'Torrt men mulet'}.${g >= 14 ? ` Blåsigt, byar upp till ${Math.round(g)} m/s.` : ''}`;
}
V.dagar = () => {
  const n = now(), v = $('#dagar'), y = v.scrollTop; if (!S.day || S.dayOn && S.dayOn !== n.date) S.day = inTrip(n.date) ? n.date : DAYS[0][0]; S.dayOn = n.date;
  const d = S.day, D5 = dayOf(d), it = dayItems(d), sun = sunOf(d), ev = eventsOn(d); let prev = S.trip && S.trip.base || BASE;
  const li = it.map(x => {
    const g = x.lat != null && prev ? dist(x, prev) : null, s = x.p ? status(x.p, { date: d, min: toMin(x.t) }) : null, bad = s && ['closed', 'later'].includes(s.k); x.gl = g && !g.far && g.sec > 60 && /^\d\d:\d\d$/.test(x.t || '') && toMin(x.t) > g.t ? fmtT(toMin(x.t) - g.t) : ''; if (x.lat != null) prev = x;
    return `${g && g.sec > 60 ? `<li><span></span><div class="go">${ic(g.far ? 'bus' : 'footprints', 15)}${g.far ? `${g.t} km` : `${g.t} min att gå${x.gl ? `, gå senast ${x.gl}` : ''}`}</div></li>` : ''}<li><button class="tm it" data-a="${x.fix ? 'booking' : 'editstop'}" data-i="${esc(x.fix ? x.key : x.ix)}">${dot(x.t)}</button><button class="it" data-a="${x.fix ? 'booking' : x.ev ? 'event' : x.id ? 'place' : 'editstop'}" data-i="${esc(x.fix ? x.key : x.ix)}" data-id="${esc(x.ev || x.id || '')}"><h3 class="${x.fix ? 'fix' : ''}">${esc(x.name)}</h3><div class="sm mut">${esc(x.fix ? x.place || '' : x.note || (x.p ? x.p.sub : ''))}</div>${s ? `<div class="sm" style="font-weight:600"><span class="${bad ? 'bad' : guess(x.p, { date: d }, s) ? 'warn' : stCls(s.k)}">${bad && s.k === 'later' ? 'Inte öppet då. ' : ''}${stTxt(x.p, { date: d }, s)}</span></div>` : ''}</button>${x.fix ? `<span class="it">${ic(x.icon || 'ticket', 20)}</span>` : `<button class="ib" data-a="editstop" data-i="${x.ix}" aria-label="Ändra ${esc(x.name)}">${ic('pencil', 18)}</button>`}</li>`;
  }).join('');
  v.innerHTML = `<div class="wrap" style="padding-top:calc(var(--top) + 16px)"><div class="days">${DAYS.map(x => `<button data-a="day" data-d="${x[0]}" class="${x[0] === d ? 'on' : ''}" aria-pressed="${x[0] === d}">${x[2]}<b>${x[3]}</b></button>`).join('')}</div>
  <h2 style="margin-top:22px;font-size:28px">${D5[4]}</h2><p class="mut">${[D5[5], `ljust ${dot(sun.rise)} till ${dot(sun.set)}`].filter(Boolean).join(', ')}</p>${dayWx(d) ? `<p class="mut">${esc(dayWx(d))}</p>` : ''}
  ${D.plan.text && D.plan.text[d] ? `<p style="margin-top:12px">${esc(dot(D.plan.text[d]))}</p>` : ''}
  <ol class="tl">${li || '<li><div class="empty" style="grid-column:1/-1">Inget planerat än.</div></li>'}</ol>
  <div class="act"><button class="btn k" data-a="addstop">${ic('plus', 20)}Lägg till</button><button class="btn" data-a="daymap">${ic('map', 20)}Visa på kartan</button></div>
  ${ev.length ? `<div class="sec"><h2>Händer den dagen</h2>${ev.map(evRow).join('')}</div>` : ''}
  <div class="sec"><h2>Samma plan på båda telefonerna</h2><p class="sm mut">Skicka planen och hjärtana till den andra telefonen, och klistra in koden där.</p><div class="act"><button class="btn" data-a="send">${ic('share', 19)}Skicka</button><button class="btn" data-a="recv">${ic('clipboard-paste', 19)}Klistra in</button></div>${S.plan ? `<button class="lst" data-a="resetday">Återställ förslaget för dagen</button>` : ''}</div></div>`;
  v.scrollTop = y;
};
const evRow = e => `<button class="row" style="grid-template-columns:54px minmax(0,1fr) auto" data-a="event" data-id="${esc(e.id)}"><div class="wk num" style="text-align:left">${e.start ? dot(e.start) : ''}<small>${e.end ? 'till ' + dot(e.end) : ''}</small></div><div><h3>${esc(e.name)}</h3><div class="mm">${esc(e.place)}</div><div class="st ${/slutsål/i.test(e.status) ? 'bad' : ''}">${esc([e.price, /slutsål/i.test(e.status) ? 'slutsålt' : ''].filter(Boolean).join(', '))}</div></div>${ic('chevron-right', 20)}</button>`;
function eventPage(id) { const e = D.prac.events.find(x => x.id === id); if (!e) return; open(el => { el.innerHTML = bar(dayOf(e.date)[4]) + `<div class="wrap" style="padding-top:18px"><h2 style="font-size:28px">${esc(e.name)}</h2><p class="mut" style="margin-top:4px">${e.start ? dot(e.start) : ''}${e.end ? ' till ' + dot(e.end) : ''}${e.start ? ', ' : ''}${esc(e.place)}</p><p style="margin-top:14px;font-size:18px">${esc(dot(e.why))}</p><div class="act">${e.gates ? '' : `<a class="btn k" href="${esc(gmPlace({ name: e.place, addr: e.address, lat: e.lat, lon: e.lon }))}" target="_blank" rel="noopener">${ic('map-pin', 20)}Google Maps</a>`}${/^https/.test(e.booking_url || '') ? `<a class="btn" href="${esc(e.booking_url)}" target="_blank" rel="noopener">${ic('globe', 20)}Mer och biljetter</a>` : ''}<button class="btn w" data-a="addevent" data-id="${esc(id)}">${ic('plus', 20)}Lägg i dagen</button></div>${e.gates ? `<h3 style="margin-top:22px">Gå till er port</h3><p class="sm mut">Porten står på biljetten och går inte att byta.</p><div class="act">${e.gates.map(g => `<button class="btn w" data-a="routell" data-lat="${g.lat}" data-lon="${g.lon}" data-n="${esc(g.n)}">${ic('footprints', 20)}${esc(g.n)}, ${esc(g.p)}</button>`).join('')}</div>` : ''}<div class="fact"><div>${ic('pound-sterling')}<div><h3>Pris</h3>${esc(e.price || 'Vet inte')}</div></div><div>${ic('ticket')}<div><h3>Läget</h3>${esc(dot(e.status))}</div></div>${e.note ? `<div>${ic('info')}<div><h3>Bra att veta</h3>${esc(dot(e.note))}</div></div>` : ''}<div>${ic('map-pin')}<div><h3>Adress</h3>${esc(e.address)}</div></div></div></div>`; }); }
function eventsPage() { open(el => { el.innerHTML = bar('Allt som händer') + `<div class="wrap">${DAYS.map(d => { const l = eventsOn(d[0]); return l.length ? `<div class="sec"><h2>${d[4]}</h2>${l.map(evRow).join('')}</div>` : ''; }).join('')}</div>`; }); }
function bookingPage(k) { const [d] = k.split('|'), x = dayItems(d).find(q => q.key === k); if (!x) return; open(el => { const q = { name: x.place || x.name, gq: x.gq, lat: x.lat, lon: x.lon }; el.innerHTML = bar(dayOf(d)[4]) + `<div class="wrap" style="padding-top:18px"><h2 style="font-size:28px">${esc(x.name)}</h2><p class="mut" style="margin-top:4px">${dot(x.t)}${x.e ? ' till ' + dot(x.e) : ''}${x.place ? ', ' + esc(x.place) : ''}</p>${x.note ? `<p style="margin-top:14px;font-size:18px">${esc(dot(x.note))}</p>` : ''}${x.lat != null ? `<div class="act">${GM.inside(x.lat, x.lon) ? `<button class="btn p" data-a="routell" data-lat="${x.lat}" data-lon="${x.lon}" data-n="${esc(x.place || x.name)}">${ic('footprints', 20)}Gå hit</button>` : ''}<a class="btn k" href="${esc(gmPlace(q))}" target="_blank" rel="noopener">${ic('map-pin', 20)}Google Maps</a></div>` : ''}</div>`; }); }
function editStop(i) { const d = S.day, x = planOf(d)[i]; if (!x) return; const nm = x.name || (P.get(x.id) || {}).name; open(el => { el.innerHTML = bar('Ändra') + `<div class="wrap" style="padding-top:18px"><h2>${esc(nm)}</h2><p class="sm mut" style="margin:14px 0 4px"><label for="et">Tid</label></p><input class="f" id="et" type="time" value="${esc(x.t)}"><p class="sm mut" style="margin:14px 0 4px"><label for="ed">Dag</label></p><select class="f" id="ed" style="width:100%;min-height:50px;border:1.5px solid var(--line);background:var(--bg);padding:0 12px;border-radius:4px">${DAYS.map(q => `<option value="${q[0]}" ${q[0] === d ? 'selected' : ''}>${q[4]}</option>`).join('')}</select><div class="act"><button class="btn p" data-x="ok">Spara</button><button class="btn" data-x="del">${ic('trash-2', 18)}Ta bort</button></div></div>`; el.onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; const l = [...planOf(d)], nd = $('#ed', el).value; l.splice(i, 1); if (b.dataset.x === 'del') { const old = planOf(d); savePlan(d, l); back(); toast(nm + ' är borttagen.', 'Ångra', () => { savePlan(d, old); refresh(); }); return; } const y = { ...x, t: $('#et', el).value || x.t }; if (nd === d) savePlan(d, [...l, y]); else { savePlan(d, l); savePlan(nd, [...planOf(nd), y]); } S.day = nd; back(); }; }); }
function addTo(id, extra) { open(el => { const p = extra || P.get(id); el.innerHTML = bar('Vilken dag?') + `<div class="wrap" style="padding-top:8px">${DAYS.map(d => { const h = extra ? '' : p.open_air ? 'Alltid öppet' : p.h && p.h[d[1]] ? (p.h[d[1]] === 'closed' ? 'Stängt' : hTxt(p.h[d[1]])) : 'Tid okänd'; return `<button class="row" style="grid-template-columns:minmax(0,1fr) auto" data-x="${d[0]}"><div><h3>${d[4]}</h3><div class="mm ${h === 'Stängt' ? 'bad' : ''}">${h}</div></div>${ic('plus', 22)}</button>`; }).join('')}</div>`; el.onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; put(b.dataset.x, id, extra); back(); }; }); }
function put(d, id, extra) { const p = P.get(id), l = planOf(d); if (l.some(x => extra ? x.ev && x.ev === extra.ev || x.name === extra.name && x.t === extra.t : x.id === id)) return toast('Den ligger redan den dagen.'); const g = { cafe: 540, quick: 750, restaurant: 1140, pub: 1020, bar: 1290, music: 1260, sight: 840, view: 660, street: 690, shop: 900 }[p ? p.cat : 'x'] || 720; let m = g; if (p && p.h) { const s = spans(p.h[dayOf(d)[1]]); if (s && s.length && !s.some(([a, b]) => m >= a && m < b - 30)) m = s[0][0]; } savePlan(d, [...l, extra ? { ...extra } : { id, t: fmtT(m).replace('.', ':') }]); toast(p && p.h && p.h[dayOf(d)[1]] === 'closed' ? `${p.name} är stängt den dagen, men ligger nu i planen.` : `Tillagd ${dayOf(d)[4].toLowerCase()} ${extra ? dot(extra.t) : fmtT(m)}.`); }
const b64e = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), b64d = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
async function send() { const c = 'EDI1.' + b64e({ plan: S.plan || D.plan, fav: S.fav }); try { if (navigator.share) return await navigator.share({ text: c }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(c); toast('Koden är kopierad. Klistra in den i ett meddelande.'); } catch { toast('Det gick inte att dela.'); } }
function recvPage() { open(el => { el.innerHTML = bar('Klistra in') + `<div class="wrap" style="padding-top:14px"><p>Klistra in koden från den andra telefonen, eller er privata reselänk.</p><textarea class="f" id="rc" style="margin-top:12px" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Kod eller länk"></textarea><button class="btn p" style="width:100%;margin-top:10px" data-x="ok">Hämta</button></div>`; el.onclick = async e => { if (!e.target.closest('[data-x]')) return; const v = $('#rc', el).value.trim(), m = await importTrip(v) || importCode(v); if (m) { back(); setTimeout(() => { refresh(); toast(m); }, 60); } else toast('Koden går inte att läsa. Kopiera hela meddelandet.'); }; }); }
async function importTrip(s) { const m = s.match(/resz=([\w-]+)/); if (!m) return null; try { const b = Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); const o = JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()); if (o.book && o.base) { S.trip = o; store.set('trip', o); return 'Era bokningar är inlagda.'; } } catch { } return null; }
function importCode(s) {
  try {
    let m = s.match(/EDI1\.([\w-]+)/); if (m) { const o = b64d(m[1]); if (o.plan) { const pl = {}; for (const [d] of DAYS) pl[d] = (o.plan[d] || []).filter(x => /^\d\d:\d\d$/.test(x.t) && (P.has(x.id) || x.name)).map(x => ({ ...x })); S.plan = pl; store.set('plan', pl); } if (Array.isArray(o.fav)) { S.fav = [...new Set([...S.fav, ...o.fav.filter(i => P.has(i))])]; store.set('fav', S.fav); } return 'Planen är hämtad.'; }
    m = s.match(/resa=([\w-]+)/); if (m) { const o = b64d(m[1]); if (o.book && o.base) { S.trip = o; store.set('trip', o); return 'Era bokningar är inlagda.'; } }
  } catch { } return null;
}

/* ---------- promenader ---------- */
let WALK = null;
V.prom = () => { const v = $('#prom'), y = v.scrollTop; v.innerHTML = `<div class="wrap" style="padding-top:calc(var(--top) + 18px)"><h2 style="font-size:30px">Promenader</h2><p class="mut">Berättelser vid varje stopp. Tryck på Läs upp och ha telefonen i fickan.</p>${D.walks.map((w, i) => `<button class="wcard" data-a="walk" data-i="${i}"><div class="im" style="background-image:url(img/${esc(w.img)}.jpg)"><div class="plate s"><span>${esc(w.title)}</span></div></div><p>${esc(w.lead)}</p><p class="sm mut" style="margin-top:3px">${w.stops.length} stopp, ${String(w.km).replace('.', ',')} km från och till Waverley, ungefär ${w.min >= 60 ? `${w.min / 60 | 0} tim${w.min % 60 ? ' ' + w.min % 60 + ' min' : ''}` : w.min + ' min'}. ${esc(w.level)}.</p></button>`).join('')}</div>`; v.scrollTop = y; };
const leg = (w, k) => { const a = [w.stops[k], ...(w.stops[k].via || []).map(v => ({ lat: v[0], lon: v[1] })), w.stops[k + 1]], r = []; for (let i = 0; i < a.length - 1; i++) { const q = GM.route(a[i], a[i + 1]); q && r.push(q); } return r; }, legSum = (w, k) => leg(w, k).reduce((x, q) => x + q.sec, 0);
const wstops = w => w.stops.map((s, i) => ({ ...s, no: i + 1, id: 'w' + i, cat: 'street', rank: i }));
function walkPage(i) { const w = D.walks[i]; open(el => { const to = dist(w.stops[0]); el.innerHTML = bar(w.title) + `<div class="wrap" style="padding-top:14px"><p style="font-size:18px">${esc(w.lead)}</p><div class="fact"><div>${ic('clock')}<div><h3>Bäst tid</h3>${esc(dot(w.best_time))}</div></div>${w.warn ? `<div>${ic('triangle-alert')}<div><h3>Tänk på</h3>${esc(dot(w.warn))}</div></div>` : ''}<div>${ic('footprints')}<div><h3>Till starten</h3>${to.t} ${to.u} från ${esc(hereName())}</div></div></div><div class="act"><button class="btn p" data-a="step" data-w="${i}" data-s="0">${ic('footprints', 20)}Börja gå</button><a class="btn k" href="${esc(gmMulti(w.stops))}" target="_blank" rel="noopener">${ic('map-pin', 20)}Google Maps</a><button class="btn w" data-a="walkmap" data-i="${i}">${ic('map', 20)}Hela rundan på kartan</button></div><ol class="tl" style="margin-top:22px">${w.stops.map((s, k) => `<li style="grid-template-columns:34px minmax(0,1fr) auto"><span class="tm it">${k + 1}</span><button class="it" data-a="step" data-w="${i}" data-s="${k}"><h3>${esc(s.name)}</h3><div class="sm mut">${esc(s.kind)}</div></button><span class="it">${ic('chevron-right', 20)}</span></li>`).join('')}</ol></div>`; }); }
function stepPage(wi, si) {
  const w = D.walks[wi]; WALK = { wi, si, near: 0 };
  const pg = open(el => {
    const s = w.stops[WALK.si], n = w.stops[WALK.si + 1], im = s.img && D.photos[s.img], d = dist(s), leg = n ? { sec: legSum(w, WALK.si) } : null, g = S.gps && S.gps.ok ? crow(S.gps, s) : null;
    el.innerHTML = bar(`Stopp ${WALK.si + 1} av ${w.stops.length}`, `<button class="ib" data-a="walkmap" data-i="${wi}" aria-label="Karta">${ic('map', 23)}</button>`) + `<div class="pic" style="height:min(34vh,270px);${im ? `background-image:url(img/${esc(s.img)}.jpg)` : ''}">${im ? `<a class="cred" href="${esc(im.page)}" target="_blank" rel="noopener">Foto: ${esc(im.by)}, ${esc(im.lic)}</a>` : `<canvas></canvas><div class="pin" style="background:#121316;font-weight:700">${WALK.si + 1}</div>`}</div><div class="wrap" style="padding-top:16px"><h2 style="font-size:28px">${esc(s.name)}</h2><p class="mut">${esc(s.kind)}${g != null ? (g < 45 ? ', ni är framme' : `, ${d.t} ${d.u} bort`) : ''}</p>
    <div class="act"><button class="btn p" data-a="say" data-t="${esc(s.story)}">${ic('volume-2', 21)}Läs upp</button><a class="btn k" href="${esc(gmDir({ lat: s.lat, lon: s.lon }))}" target="_blank" rel="noopener">${ic('navigation', 19)}Google Maps</a></div>
    <p style="margin-top:18px;font-size:18px;line-height:1.52">${esc(s.story)}</p><div class="fact">${s.look ? `<div>${ic('search')}<div><h3>Leta efter</h3>${esc(s.look)}</div></div>` : ''}${s.locked_note ? `<div>${ic('clock')}<div><h3>Öppet</h3>${esc(dot(s.locked_note))}</div></div>` : ''}${s.next && n ? `<div>${ic('footprints')}<div><h3>Vidare till ${esc(n.name)}${leg ? `, ${Math.max(1, Math.round(leg.sec / 60))} min` : ''}</h3>${esc(s.next)}</div></div>` : ''}</div>
    <div class="act" style="margin-top:24px">${WALK.si ? `<button class="btn" data-x="-1">${ic('chevron-left', 20)}Förra</button>` : '<span></span>'}${n ? `<button class="btn k" data-x="1">Nästa${ic('chevron-right', 20)}</button>` : `<button class="btn k" data-a="back">Klart</button>`}</div></div>`;
    const sb = $('[data-a=say]', el); if (sayBtn && sb && sb.dataset.t === sayT) { sayBtn = sb; sb.innerHTML = ic('square', 18) + 'Stoppa'; }
    const cv = $('.pic canvas', el); if (cv) GM.thumb(cv, s.lat, s.lon, 1.7, pal(), el.clientWidth, cv.clientHeight || 260);
    el.onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; hush(); WALK.si += +b.dataset.x; WALK.near = 0; pg.render(el); el.scrollTop = 0; };
  }, { live: true, close: () => { hush(); WALK = null; } });
}
function walkGps() { if (!WALK || !S.gps || !S.gps.ok) return; const s = D.walks[WALK.wi].stops[WALK.si]; if (!WALK.near && crow(S.gps, s) < 40) { WALK.near = 1; try { navigator.vibrate && navigator.vibrate(200); } catch { } refresh(); } }
function showWalk(i) { const w = D.walks[i]; closeAll(() => { tab('map'); const st = wstops(w), r = []; for (let k = 0; k < st.length - 1; k++) { r.push(...leg(w, k)); } MV.stops = st; MV.route = r; MV.title = w.title; mapChips(); mapSheet(`<h2>${esc(w.title)}</h2><p class="sm mut">${(r.reduce((a, q) => a + q.m, 0) / 1000).toFixed(1).replace('.', ',')} km, ${(n => n > 90 ? (n / 60 | 0) + ' tim ' + n % 60 + ' min' : n + ' min')(Math.round(r.reduce((a, q) => a + q.sec, 0) / 60))} att gå utan stopp</p><div class="act"><button class="btn p" data-a="walk" data-i="${i}">Öppna rundan</button><a class="btn k" href="${esc(gmMulti(w.stops))}" target="_blank" rel="noopener">${ic('map-pin', 19)}Google Maps</a></div>`); MV.fit(st, [90, 40, 190, 40]); }); }
function dayMap() { const d = S.day, it = dayItems(d).filter(x => x.lat != null && GM.inside(x.lat, x.lon)); if (!it.length) return toast('Inget att visa på kartan den dagen.'); tab('map'); const st = it.map((x, i) => ({ id: x.id || 'b' + i, name: x.name, lat: x.lat, lon: x.lon, no: i + 1, cat: 'street', rank: i })), r = []; for (let k = 0; k < it.length - 1; k++) { const q = GM.route(it[k], { lat: it[k + 1].lat, lon: it[k + 1].lon }); q && r.push(q); } MV.stops = st; MV.route = r; MV.title = dayOf(d)[4]; mapChips(); mapSheet(`<h2>${dayOf(d)[4]}</h2><p class="sm mut">${(r.reduce((a, q) => a + q.m, 0) / 1000).toFixed(1).replace('.', ',')} km till fots</p><div class="act"><a class="btn k w" href="${esc(gmMulti(it))}" target="_blank" rel="noopener">${ic('map-pin', 19)}Hela dagen i Google Maps</a></div>`); MV.fit(st, [90, 40, 170, 40]); }

/* ---------- uppläsning ---------- */
let sayBtn = null, sayT = ''; const synth = window.speechSynthesis;
function hush() { try { synth && synth.cancel(); } catch { } if (sayBtn) { sayBtn.innerHTML = ic('volume-2', 21) + 'Läs upp'; sayBtn = null; } }
function say(b) { if (sayBtn && sayT === b.dataset.t) { sayBtn = b; return hush(); } hush(); sayT = b.dataset.t; if (!synth) return toast('Telefonen kan inte läsa upp här.'); const v = synth.getVoices().filter(x => /^sv/i.test(x.lang)); const best = v.find(x => /premium|enhanced|förbättrad/i.test(x.name + x.voiceURI)) || v[0]; sayBtn = b; b.innerHTML = ic('square', 18) + 'Stoppa'; const parts = b.dataset.t.match(/[^.!?]+[.!?]+["”]?|\S[^.!?]*$/g) || [b.dataset.t]; parts.forEach((x, i) => { const u = new SpeechSynthesisUtterance(x.trim()); u.lang = 'sv-SE'; if (best) u.voice = best; u.rate = 1; if (i === parts.length - 1) u.onend = () => sayBtn && sayT === b.dataset.t && hush(); synth.speak(u); }); }

/* ---------- bra att veta ---------- */
let offline = 0;
V.mer = () => {
  const v = $('#mer'), y = v.scrollTop, op = new Set([...v.querySelectorAll('details[open]')].map(d => d.dataset.k)), q = D.prac, sp = q.street_party, det = (k, i, t, h) => `<details data-k="${k}" ${op.has(k) ? 'open' : ''}><summary>${ic(i, 21)}${t}${ic('chevron-down', 20)}</summary><div>${h}</div></details>`, ul = l => `<ul>${l.map(f => `<li>${esc(dot(f))}</li>`).join('')}</ul>`;
  v.innerHTML = `<div class="wrap" style="padding-top:calc(var(--top) + 18px)"><h2 style="font-size:30px">Bra att veta</h2>
  <div class="sos"><a href="tel:999"><b>999</b>Ambulans, polis, brand</a><a href="tel:111"><b>111</b>Sjukvårdsråd dygnet runt</a><a href="tel:101"><b>101</b>Polis, inte akut</a></div>
  ${S.trip && S.trip.tips ? `<div class="sec"><h2>Er resa</h2>${S.trip.tips.map((x, i) => det('my' + i, x.icon || 'info', esc(x.title), ul(x.facts))).join('')}</div>` : ''}
  <div class="sec"><h2>Pund till kronor</h2><div class="fx"><div><label for="gbp">Pund</label><input class="f num" id="gbp" inputmode="decimal" value="${esc(store.get('gbp', '20'))}"></div><span style="padding-top:20px">=</span><div><label for="sek">Kronor</label><input class="f num" id="sek" inputmode="decimal"></div></div><p class="sm mut" style="margin-top:6px">Kurs ${q.fx.rate.toFixed(2).replace('.', ',')} från ${esc(q.fx.date)}</p></div>
  <div class="sec">${det('party', 'party-popper', 'Gatufesten på nyårsafton', `<p>${esc(dot(sp.gates))}</p><h3 style="margin-top:14px">Får tas med</h3><p>${esc(dot(sp.bring))}</p><h3 style="margin-top:14px">Lämna hemma</h3><p>${esc(dot(sp.forbidden))}</p><h3 style="margin-top:14px">Kvällen</h3><ol class="steps num">${sp.program.map(x => `<li style="justify-content:flex-start"><b style="flex:0 0 48px">${dot(x.time)}</b><span>${esc(dot(x.text))}</span></li>`).join('')}</ol><h3 style="margin-top:14px">Tips</h3>${ul(sp.tips)}<h3 style="margin-top:14px">Om vädret stoppar festen</h3><p>${esc(dot(sp.cancel_policy))}</p><a class="lst" href="${esc(sp.updates_url)}" target="_blank" rel="noopener">Senaste nytt ${ic('external-link', 16)}</a>`)}
  ${[...q.transport.map((x, i) => ['t' + i, x]), ...q.practical.map((x, i) => ['p' + i, x])].map(([k, x]) => det(k, x.icon || 'info', esc(x.title), ul(x.facts))).join('')}
  ${det('ord', 'languages', 'Ord ni kommer höra', `<table class="hrs">${q.words.map(w => `<tr><td style="width:42%"><b>${esc(w.word)}</b><br><span class="sm mut">${esc(w.say)}</span></td><td style="text-align:left">${esc(w.means)}</td></tr>`).join('')}</table>`)}
  ${det('osk', 'triangle-alert', 'Det vi inte kunde bekräfta', ul(q.unverified))}
  ${det('app', 'download', 'Appen och era bokningar', `<p>${offline >= 1 ? 'Allt är sparat på telefonen. Kartan, vägarna och guiden fungerar utan nät. Google Maps och bokningssidor behöver nät.' : offline ? `Sparar på telefonen, ${Math.round(offline * 100)} procent klart.` : 'Appen sparas på telefonen när ni öppnar den från hemskärmen eller i Safari.'}</p><p style="margin-top:8px">${S.trip ? 'Era bokningar är inlagda och finns bara på den här telefonen.' : 'Inga egna bokningar är inlagda. Klistra in er privata reselänk.'}</p><div class="act"><button class="btn" data-a="recv">${ic('clipboard-paste', 19)}Klistra in</button><button class="btn" data-a="update">${ic('download', 19)}Sök ny version</button></div><p class="sm mut" style="margin-top:12px">Version ${VER}. Öppettider och priser kollade 30 december 2026.</p>`)}
  ${det('src', 'camera', 'Bilder och källor', `<p class="sm">Karta och platser: © OpenStreetMaps bidragsgivare, ODbL. Höjder: Terrain Tiles på AWS. Väder: Open-Meteo. Ikoner: Lucide. Typsnitt: Archivo.</p><ul class="sm">${Object.values(D.photos).map(p => `<li><a href="${esc(p.page)}" target="_blank" rel="noopener">${esc(p.t)}</a>, ${esc(p.by)}, ${esc(p.lic)}. Beskuren.</li>`).join('')}</ul>`)}</div></div>`;
  v.scrollTop = y; const a = $('#gbp'), b = $('#sek'), f = x => String(Math.round(x * 100) / 100).replace('.', ','), n = x => parseFloat(x.replace(/\s/g, '').replace(',', '.')) || 0; b.value = f(n(a.value) * q.fx.rate); a.oninput = () => { b.value = f(n(a.value) * q.fx.rate); store.set('gbp', a.value); }; b.oninput = () => { a.value = f(n(b.value) / q.fx.rate); store.set('gbp', a.value); };
};

/* ---------- knappar ---------- */
const tog = (k, id) => { S[k] = S[k].includes(id) ? S[k].filter(x => x !== id) : [...S[k], id]; store.set(k, S[k]); refresh(); };
const ACT = {
  tab: b => { if (S.tab === b.dataset.k) $('#' + S.tab).scrollTo({ top: 0, behavior: 'smooth' }); else tab(b.dataset.k); }, back, cat: b => catPage(b.dataset.k), place: b => placePage(b.dataset.id), search: () => searchPage(), setpos: posPage, fav: b => tog('fav', b.dataset.id), been: b => tog('been', b.dataset.id),
  route: b => showRoute(b.dataset.id), routell: b => { const q = [...P.values()].find(p => norm(p.name) === norm(b.dataset.n)); showRoute(q ? q.id : { id: 'x', name: b.dataset.n, lat: +b.dataset.lat, lon: +b.dataset.lon, cat: 'util', k: 'pin', note: '' }); }, mapclear: () => { mapClear(); MAPX = null; mapChips(); }, locate: () => { gps(true); MV.center(here(), Math.max(MV.s * GM.U, .8)); }, gpson: () => gps(true), allmap: () => { MV.center({ lat: 55.957, lon: -3.189 }, .085); },
  mcat: b => { const k = b.dataset.k; if (MAPX) { MAPX = null; MAPF = new Set([k]); } else MAPF.has(k) ? MAPF.delete(k) : MAPF.add(k); mapChips(); MV.dirty(); }, mopen: () => { MAPO = !MAPO; mapChips(); MV.dirty(); }, mx: () => { MAPX = null; mapClear(); mapChips(); }, endmap: () => { MV.stops = null; mapClear(); mapChips(); },
  godays: () => { S.day = at().date; tab('dagar'); }, day: b => { S.day = b.dataset.d; refresh(); $('#dagar').scrollTop = 0; }, addday: b => addTo(b.dataset.id), addstop: () => searchPage(true), addthis: b => { put(S.day, b.dataset.id); back(); }, editstop: b => editStop(+b.dataset.i), booking: b => bookingPage(b.dataset.i), event: b => eventPage(b.dataset.id), events: eventsPage, daymap: dayMap, send, recv: recvPage,
  info: b => { const k = b.dataset.k; if (k === 'dagar') return closeAll(() => tab('dagar')); closeAll(() => { tab('mer'); const d = $(`#mer details[data-k="${k}"]`); if (d) { d.open = true; $('#mer').scrollTop += d.getBoundingClientRect().top - 70; } }); },
  backroute: () => showRoute(P.has(MV.rid.id) ? MV.rid.id : MV.rid),
  addevent: b => { const e = D.prac.events.find(x => x.id === b.dataset.id); put(e.date, null, { ev: e.id, name: e.name, t: e.start || '12:00', note: e.place, lat: e.lat, lon: e.lon }); }, resetday: () => { const o = S.plan; savePlan(S.day, D.plan[S.day] || []); refresh(); toast('Förslaget är tillbaka.', 'Ångra', () => { S.plan = o; store.set('plan', o); refresh(); }); },
  walk: b => walkPage(+b.dataset.i), step: b => stepPage(+b.dataset.w, +b.dataset.s), walkmap: b => showWalk(+b.dataset.i), say: say, noinst: () => { store.set('noinst', 1); refresh(); },
  update: async () => { try { const r = await navigator.serviceWorker.getRegistration(); await r.update(); toast(r.installing || r.waiting ? 'Ny version hämtas.' : 'Ni har den senaste versionen.'); } catch { toast('Kräver nät.'); } }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](b); });

/* ---------- start ---------- */
(async () => {
  try {
    const [m, d] = await Promise.all(['map.json', 'data.json'].map(u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.json(); })));
    GM.init(m); D = d; D.places.forEach(p => P.set(p.id, p));
    const h = location.hash; if (/resz=/.test(h)) await importTrip(h); else if (/resa=/.test(h)) importCode(h);
    if (h.length > 1 && MapView && /^#(nu|map|dagar|prom|mer)$/.test(h)) S.tab = h.slice(1);
    history.replaceState({ d: 0 }, ''); try { await document.fonts.load('700 14px Archivo'); } catch { }
    tab(S.tab); $('#boot').remove(); wxFetch(); if (store.get('gpsok', 0) || standalone()) gps(false);
    setInterval(() => { if (document.visibilityState === 'visible' && S.tab === 'nu' && !pages.length) refresh(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refresh(); wxFetch(); } });
    matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { if (MV) { MV.bv = null; MV.dirty(); } refresh(); });
  } catch (e) { console.error(e); const q = $('#bootmsg'); if (q) q.innerHTML = 'Appen kunde inte starta. Kolla nätet och försök igen.<br><br><button class="btn p" onclick="location.reload()">Försök igen</button>'; }
  if ('serviceWorker' in navigator && !testNow) {
    const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.p != null && !had) { offline = e.data.p; if (offline >= 1) toast('Klart. Appen fungerar nu utan nät.'); } });
    try { const r = await navigator.serviceWorker.register('sw.js'); if (navigator.serviceWorker.controller) offline = 1; const has = !!navigator.serviceWorker.controller; const offer = n => { if (has && n && n.state === 'installed' && offer.n !== n) { offer.n = n; toast('En ny version är hämtad.', 'Använd den', () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload()); n.postMessage('go'); }); } }, watch = n => { if (n) { n.addEventListener('statechange', () => offer(n)); offer(n); } }; watch(r.installing); offer(r.waiting); r.addEventListener('updatefound', () => watch(r.installing)); } catch { }
  }
})();
