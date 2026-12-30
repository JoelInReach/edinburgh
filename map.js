// Egen offlinekarta: avkodar kartdata, ritar på canvas och räknar gångvägar.
// Kartdata © OpenStreetMaps bidragsgivare (ODbL). Höjddata: Terrain Tiles.
'use strict';
const GM = (() => {
  let D, U, NE = 0, NN = 0;
  let eu, ev, ec, en, ed, eup, edn, eo, ex, ey;           // kanter
  let main, adjO, adjE;                                          // grannlista
  const CELL = 500;
  let grid;                                                // kantindex för närmaste väg
  const L = {};                                            // ritlager
  const shade = new Image();
  const dec = b64 => {
    const s = atob(b64), a = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    let p = 0;
    const u = () => { let r = 0, m = 1, b; do { b = a[p++]; r += (b & 127) * m; m *= 128; } while (b > 127); return r; };
    const i = () => { const v = u(); return v & 1 ? -(v + 1) / 2 : v / 2; };
    return { u, i };
  };
  const toW = (lat, lon) => [(lon - D.W) * D.KX * U, (D.N - lat) * D.KY * U];
  const toLL = (x, y) => [D.N - y / U / D.KY, x / U / D.KX + D.W];

  // ----- lager i rutor
  function layer() { const m = new Map(); return { m, get(x, y) { const k = (y / CELL | 0) * 1000 + (x / CELL | 0); let c = m.get(k); if (!c) m.set(k, c = { p: {}, a: 1e9, b: 1e9, c: -1e9, d: -1e9 }); return c; } }; }
  const grow = (c, x, y) => { if (x < c.a) c.a = x; if (x > c.c) c.c = x; if (y < c.b) c.b = y; if (y > c.d) c.d = y; };
  const pathOf = (c, k) => c.p[k] || (c.p[k] = new Path2D());

  function polyLayer(b64) {
    const r = dec(b64), n = r.u(), l = layer(); let x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const rings = r.u(); let c, p;
      for (let k = 0; k < rings; k++) {
        const m = r.u();
        for (let j = 0; j < m; j++) {
          x += r.i(); y += r.i();
          if (!c) { c = l.get(x, y); p = pathOf(c, 0); }
          grow(c, x, y); j ? p.lineTo(x, y) : p.moveTo(x, y);
        }
        p.closePath();
      }
    }
    return l;
  }
  function lineLayer(b64) {
    const r = dec(b64), n = r.u(), l = layer(); let x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const m = r.u(); let c, p;
      for (let j = 0; j < m; j++) { x += r.i(); y += r.i(); if (!c) { c = l.get(x, y); p = pathOf(c, 0); } grow(c, x, y); j ? p.lineTo(x, y) : p.moveTo(x, y); }
    }
    return l;
  }

  function init(data) {
    D = data; U = D.u;
    const r = dec(D.edges); NE = r.u();
    eu = new Int32Array(NE); ev = new Int32Array(NE); ec = new Uint8Array(NE); en = new Uint16Array(NE);
    ed = new Float32Array(NE); eup = new Float32Array(NE); edn = new Float32Array(NE); eo = new Int32Array(NE + 1);
    const X = [], Y = []; let x = 0, y = 0; L.road = layer(); grid = new Map();
    for (let i = 0; i < NE; i++) {
      eu[i] = r.u(); ev[i] = r.u(); ec[i] = r.u(); en[i] = r.u(); ed[i] = r.u(); eup[i] = r.u(); edn[i] = r.u();
      NN = Math.max(NN, eu[i] + 1, ev[i] + 1);
      const m = r.u(); eo[i] = X.length; let c, p, px, py;
      const cls = ec[i] & 7, key = (ec[i] & 16) ? 't' + cls : (ec[i] & 8) ? 'b' + cls : '' + cls;
      for (let j = 0; j < m; j++) {
        x += r.i(); y += r.i(); X.push(x); Y.push(y);
        if (!c) { c = L.road.get(x, y); p = pathOf(c, key); }
        grow(c, x, y); j ? p.lineTo(x, y) : p.moveTo(x, y);
        if (j && !(ec[i] & 32)) { // sökruta
          const x0 = Math.min(px, x) / CELL | 0, x1 = Math.max(px, x) / CELL | 0, y0 = Math.min(py, y) / CELL | 0, y1 = Math.max(py, y) / CELL | 0;
          for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const k = b * 1000 + a; let g = grid.get(k); if (!g) grid.set(k, g = []); g.push(i, X.length - 2); }
        }
        px = x; py = y;
      }
    }
    eo[NE] = X.length; ex = Float32Array.from(X); ey = Float32Array.from(Y);
    const deg = new Int32Array(NN + 1);
    for (let i = 0; i < NE; i++) if (!(ec[i] & 32)) { deg[eu[i] + 1]++; deg[ev[i] + 1]++; }
    for (let i = 0; i < NN; i++) deg[i + 1] += deg[i];
    adjO = deg; adjE = new Int32Array(adjO[NN]); const f = Int32Array.from(adjO);
    for (let i = 0; i < NE; i++) if (!(ec[i] & 32)) { adjE[f[eu[i]]++] = i; adjE[f[ev[i]]++] = i; }
    // bara det sammanhängande vägnätet räknas när en plats knyts till en gata
    const cmp = new Int32Array(NN).fill(-1); let big = 0, bn = 0;
    for (let i = 0; i < NN; i++) if (cmp[i] < 0) { let c = 0; const st = [i]; cmp[i] = i; while (st.length) { const n = st.pop(); c++; for (let k = adjO[n]; k < adjO[n + 1]; k++) { const e = adjE[k], o = eu[e] === n ? ev[e] : eu[e]; if (cmp[o] < 0) { cmp[o] = i; st.push(o); } } } if (c > bn) { bn = c; big = i; } }
    main = i => cmp[eu[i]] === big; main.size = bn;
    L.water = polyLayer(D.water); L.park = polyLayer(D.park); L.wood = polyLayer(D.wood); L.bld = polyLayer(D.bld);
    L.riv = lineLayer(D.rivers); L.cliff = lineLayer(D.cliff); L.rail = lineLayer(D.rail); L.tram = lineLayer(D.tram);
    const q = dec(D.lbl), n = q.u(); L.lbl = []; x = y = 0;
    for (let i = 0; i < n; i++) {
      const nm = q.u(), c = q.u(), m = q.u(), P = []; let a = 1e9, b = 1e9, cc = -1e9, d = -1e9;
      for (let j = 0; j < m; j++) { x += q.i(); y += q.i(); P.push(x, y); a = Math.min(a, x); cc = Math.max(cc, x); b = Math.min(b, y); d = Math.max(d, y); }
      L.lbl.push({ n: D.names[nm], c, P, a, b, d, e: cc });
    }
    shade.src = D.shade;
    delete D.edges; delete D.bld; delete D.park; delete D.lbl;
    return shade.decode ? shade.decode().catch(() => { }) : null;
  }

  // ----- gångvägar
  const V = 1.28, CLIMB = 6;                       // m/s på plan mark, sekunder per höjdmeter
  const cost = (i, fwd) => ed[i] / V + (fwd ? eup[i] : edn[i]) * CLIMB;
  function snap(wx, wy, maxM = 400) {
    let best = null, bd = Infinity;
    const cx = wx / CELL | 0, cy = wy / CELL | 0;
    for (let ring = 0; ring < 4; ring++) {
      for (let a = cx - ring; a <= cx + ring; a++) for (let b = cy - ring; b <= cy + ring; b++) {
        if (ring && Math.abs(a - cx) < ring && Math.abs(b - cy) < ring) continue;
        const g = grid.get(b * 1000 + a); if (!g) continue;
        for (let k = 0; k < g.length; k += 2) {
          if (!main(g[k])) continue;
          const s = g[k + 1], x0 = ex[s], y0 = ey[s], dx = ex[s + 1] - x0, dy = ey[s + 1] - y0, l = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((wx - x0) * dx + (wy - y0) * dy) / l)), qx = x0 + t * dx, qy = y0 + t * dy;
          const d = (wx - qx) ** 2 + (wy - qy) ** 2;
          if (d < bd) { bd = d; best = { e: g[k], s, t, x: qx, y: qy }; }
        }
      }
      if (best && Math.sqrt(bd) < ring * CELL) break;
    }
    if (!best || Math.sqrt(bd) / U > maxM) return null;
    let a = 0, tot = 0; const o = eo[best.e], z = eo[best.e + 1];
    for (let j = o; j < z - 1; j++) { const l = Math.hypot(ex[j + 1] - ex[j], ey[j + 1] - ey[j]); if (j < best.s) a += l; if (j === best.s) a += l * best.t; tot += l; }
    best.f = tot ? a / tot : 0; best.off = Math.sqrt(bd) / U;
    return best;
  }
  let fieldKey = '', F = null;
  function field(lat, lon) {
    const key = lat.toFixed(5) + ',' + lon.toFixed(5);
    if (key === fieldKey) return F;
    const [wx, wy] = toW(lat, lon), s = snap(wx, wy, 600); fieldKey = key;
    if (!s) return F = null;
    const T = new Float64Array(NN).fill(Infinity), P = new Int32Array(NN).fill(-1), H = [], push = (n, t) => {
      let i = H.length; H.push([t, n]); while (i) { const p = i - 1 >> 1; if (H[p][0] <= t) break; H[i] = H[p]; i = p; } H[i] = [t, n];
    }, pop = () => {
      const r = H[0], l = H.pop(); if (H.length) { let i = 0; const n = H.length; for (; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= l[0]) break; H[i] = H[c]; i = c; } H[i] = l; } return r;
    };
    const a = eu[s.e], b = ev[s.e];
    T[a] = cost(s.e, false) * s.f + s.off / V; T[b] = cost(s.e, true) * (1 - s.f) + s.off / V; push(a, T[a]); push(b, T[b]);
    while (H.length) {
      const [t, n] = pop(); if (t > T[n]) continue;
      for (let k = adjO[n]; k < adjO[n + 1]; k++) { const e = adjE[k], fw = eu[e] === n, m = fw ? ev[e] : eu[e], c = t + cost(e, fw); if (c < T[m]) { T[m] = c; P[m] = e; push(m, c); } }
    }
    return F = { T, P, s, lat, lon };
  }
  const snapOf = p => { if (p._s === undefined) { const [x, y] = toW(p.lat, p.lon); p._s = x < 0 || y < 0 || x > D.w || y > D.h ? null : snap(x, y); } return p._s; };
  function walk(from, p) { // sekunder till fots, eller null
    const f = field(from.lat, from.lon), s = snapOf(p); if (!f || !s) return null;
    if (s.e === f.s.e) return Math.abs(s.f - f.s.f) * ed[s.e] / V + (s.off + f.s.off) / V;
    return Math.min(f.T[eu[s.e]] + cost(s.e, true) * s.f, f.T[ev[s.e]] + cost(s.e, false) * (1 - s.f)) + s.off / V;
  }
  function part(e, f0, f1) { // del av en kant
    const o = eo[e], z = eo[e + 1], pts = []; for (let j = o; j < z; j++) pts.push([ex[j], ey[j]]);
    let tot = 0; const cum = [0]; for (let j = 1; j < pts.length; j++) cum.push(tot += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
    const rev = f0 > f1; if (rev) [f0, f1] = [f1, f0];
    const at = d => { let j = 1; while (j < pts.length - 1 && cum[j] < d) j++; const l = cum[j] - cum[j - 1] || 1, t = (d - cum[j - 1]) / l; return [pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * t, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * t]; };
    const r = [at(f0 * tot)]; pts.forEach((p, j) => { if (cum[j] > f0 * tot && cum[j] < f1 * tot) r.push(p); }); r.push(at(f1 * tot));
    return rev ? r.reverse() : r;
  }
  function route(from, p) {
    const f = field(from.lat, from.lon), s = snapOf(p); if (!f || !s) return null;
    const sec = walk(from, p); if (!isFinite(sec)) return null; let legs = [], up = 0;
    if (s.e === f.s.e) legs = [[s.e, f.s.f, s.f]];
    else {
      const viaU = f.T[eu[s.e]] + cost(s.e, true) * s.f <= f.T[ev[s.e]] + cost(s.e, false) * (1 - s.f);
      let n = viaU ? eu[s.e] : ev[s.e]; const back = [[s.e, viaU ? 0 : 1, s.f]];
      while (f.P[n] >= 0) { const e = f.P[n], fw = ev[e] === n && T(f, eu[e]) <= T(f, ev[e]) || ev[e] === n && eu[e] !== n; back.push(fw ? [e, 0, 1] : [e, 1, 0]); n = fw ? eu[e] : ev[e]; }
      back.push([f.s.e, f.s.f, eu[f.s.e] === n ? 0 : 1]); legs = back.reverse();
    }
    const a = toW(from.lat, from.lon), b = toW(p.lat, p.lon), pts = [a]; let m = 0; const steps = [];
    for (const [e, x, y] of legs) {
      const d = ed[e] * Math.abs(y - x); if (d < .5 && legs.length > 1) continue; m += d; up += (y > x ? eup[e] : edn[e]) * Math.abs(y - x);
      pts.push(...part(e, x, y));
      const cl = ec[e] & 7, nm = D.names[en[e]] || (cl === 7 ? 'Trappor' : ''), l = steps[steps.length - 1];
      if (l && (l.n === nm || !nm && d < 60 || d < 12)) { l.m += d; if (cl === 7) l.st = 1; } else steps.push({ n: nm || 'Gångväg', m: d, st: cl === 7 ? 1 : 0 });
    }
    pts.push(b);
    const S = []; for (const q of steps) { const l = S[S.length - 1]; if (l && (l.n === q.n || q.m < 15)) { l.m += q.m; l.st |= q.st; } else S.push(q); }
    return { sec, m, up, pts, steps: S };
  }
  const T = (f, n) => f.T[n];

  // ----- ritning
  const PAL = {
    light: { land: '#f1efec', park: '#d5e2c6', wood: '#c2d5b2', water: '#b9d6e6', bld: '#dcd5cc', bldS: '#c8beb2', road: '#ffffff', major: '#ffffff', case: '#d2ccc4', foot: '#fff', footS: '#b6ada2', rail: '#a49d96', tram: '#c8102e', cliff: '#a59c8c', txt: '#3a3733', halo: '#ffffffee', area: '#1b1a19', watT: '#3f7590', parkT: '#4c6b3a', sh: 'multiply', sa: .62 },
    dark: { land: '#1d1e22', park: '#26352a', wood: '#21301f', water: '#15303f', bld: '#33343b', bldS: '#44454e', road: '#4b4d57', major: '#5e606c', case: '#17181b', foot: '#5a5c68', footS: '#5a5c68', rail: '#6b6d78', tram: '#ff5a6e', cliff: '#50525c', txt: '#d9d8d6', halo: '#1a1b1eee', area: '#ffffff', watT: '#79afc9', parkT: '#93b487', sh: 'overlay', sa: .5 }
  };
  const RW = [13, 11, 10, 7.5, 8, 4.5, 2.4, 3.2];
  const vis = (l, a, b, c, d, f) => { for (const q of l.m.values()) if (q.a <= c && q.c >= a && q.b <= d && q.d >= b) f(q.p); };
  function draw(ctx, w, h, dpr, cx, cy, s, pal) { // s = px per enhet
    const P = PAL[pal], z = s * U, a = cx - w / 2 / s, b = cy - h / 2 / s, c = cx + w / 2 / s, d = cy + h / 2 / s;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = P.land; ctx.fillRect(0, 0, w * dpr, h * dpr);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, -a * s * dpr, -b * s * dpr);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const px = 1 / s, fill = (l, col) => { ctx.fillStyle = col; vis(l, a, b, c, d, p => ctx.fill(p[0], 'evenodd')); };
    const line = (l, col, wd) => { ctx.strokeStyle = col; ctx.lineWidth = wd; vis(l, a, b, c, d, p => ctx.stroke(p[0])); };
    fill(L.park, P.park); fill(L.wood, P.wood);
    if (shade.complete && shade.naturalWidth) { ctx.save(); ctx.globalCompositeOperation = P.sh; ctx.globalAlpha = P.sa; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(shade, 0, 0, shade.naturalWidth * 6 * U, shade.naturalHeight * 6 * U); ctx.restore(); }
    fill(L.water, P.water); line(L.riv, P.water, Math.max(6 * U, 1.4 * px));
    if (z > .25) line(L.cliff, P.cliff, Math.max(1.2 * U, .8 * px));
    if (z > .16) { fill(L.bld, P.bld); if (z > .9) line(L.bld, P.bldS, .7 * px); }
    const show = [.0, .0, .07, .13, .3, .5, .34, .3], wdt = k => Math.max(RW[k] * U, (k < 3 ? 1.5 : k < 5 ? 1 : .9) * px);
    const road = pre => {
      ctx.lineCap = pre === 'b' ? 'butt' : 'round';
      if (z > .3) for (let k = 5; k >= 0; k--) if (z > show[k]) { ctx.strokeStyle = P.case; ctx.lineWidth = wdt(k) + (pre === 'b' ? 3 : 1.7) * px; vis(L.road, a, b, c, d, p => p[pre + k] && ctx.stroke(p[pre + k])); }
      if (z > show[6]) { ctx.save(); ctx.strokeStyle = P.footS; ctx.lineWidth = Math.max(1.3 * px, 1.2 * U); ctx.setLineDash([3.4 * px, 2.6 * px]); ctx.lineCap = 'butt'; vis(L.road, a, b, c, d, p => p[pre + 6] && ctx.stroke(p[pre + 6])); ctx.restore(); }
      if (z > show[7]) { ctx.save(); ctx.strokeStyle = P.footS; ctx.lineWidth = Math.max(3 * px, 3 * U); ctx.setLineDash([1.2 * px, 1.4 * px]); ctx.lineCap = 'butt'; vis(L.road, a, b, c, d, p => p[pre + 7] && ctx.stroke(p[pre + 7])); ctx.restore(); }
      for (let k = 5; k >= 0; k--) if (z > show[k]) { ctx.strokeStyle = k < 2 ? P.major : P.road; ctx.lineWidth = wdt(k); vis(L.road, a, b, c, d, p => p[pre + k] && ctx.stroke(p[pre + k])); }
    };
    road(''); if (z > .1) line(L.rail, P.rail, Math.max(1.4 * U, 1 * px)); road('b'); line(L.tram, P.tram, Math.max(1 * U, 1.3 * px));
  }
  const AREA = [['Gamla stan', 55.9497, -3.1905, 0], ['Nya stan', 55.9545, -3.1985, 0], ['Stockbridge', 55.9585, -3.2095, 0], ['Leith', 55.9715, -3.1722, 0], ['Broughton', 55.9592, -3.1893, 1], ['Southside', 55.9432, -3.1815, 1], ['West End', 55.9487, -3.2125, 1], ['Bruntsfield', 55.9373, -3.2045, 1], ['Dean Village', 55.9519, -3.2186, 1], ['The Shore', 55.9764, -3.1695, 1], ['Canongate', 55.9515, -3.1782, 2], ['Grassmarket', 55.9473, -3.1965, 2], ['Marchmont', 55.9374, -3.1945, 2], ['Newington', 55.9365, -3.1785, 2], ['Tollcross', 55.9441, -3.2037, 2], ['Inverleith', 55.9655, -3.2105, 2], ['Newhaven', 55.9795, -3.1935, 2], ['Haymarket', 55.9457, -3.2185, 2], ['Abbeyhill', 55.9573, -3.1705, 2]];
  const SPOT = [["Arthur's Seat 251 m", 55.94408, -3.16184, 'p'], ['Calton Hill', 55.9549, -3.1826, 'p'], ['Holyrood Park', 55.9478, -3.1655, 'p'], ['The Meadows', 55.9412, -3.1915, 'p'], ['Princes Street Gardens', 55.9503, -3.2005, 'p'], ['Salisbury Crags', 55.9462, -3.1722, 'p'], ['Botaniska trädgården', 55.9653, -3.2092, 'p'], ['Inverleith Park', 55.9635, -3.217, 'p'], ['Firth of Forth', 55.9885, -3.2, 'w'], ['Waverley station', 55.9519, -3.1895, 's'], ['Haymarket station', 55.9453, -3.2186, 's'], ["St Margaret's Loch", 55.9527, -3.1615, 'w'], ['Duddingston Loch', 55.9408, -3.151, 'w']];
  function labels(ctx, w, h, cx, cy, s, pal) {
    const P = PAL[pal], z = s * U, out = [], box = [], a = cx - w / 2 / s, b = cy - h / 2 / s, c = cx + w / 2 / s, d = cy + h / 2 / s;
    const hit = (x, y, r1, r2) => { for (const q of box) if (Math.abs(q[0] - x) < q[2] + r1 && Math.abs(q[1] - y) < q[3] + r2) return true; box.push([x, y, r1, r2]); return false; };
    for (const [n, la, lo, r] of AREA) { if (z < [.03, .13, .28][r] || z > [1.6, 1.8, 1.6][r]) continue; const [x, y] = toW(la, lo); if (x < a || x > c || y < b || y > d) continue; const f = `700 ${r ? 12.5 : 14.5}px Archivo,sans-serif`; ctx.font = f; const tw = ctx.measureText(n).width; if (!hit(x * s, y * s, tw / 2 + 6, 10)) out.push({ n, x, y, r: 0, f, c: P.area, h: P.halo, plate: 1, tw }); }
    for (const [n, la, lo, k] of SPOT) { if (z < .16) continue; const [x, y] = toW(la, lo); if (x < a || x > c || y < b || y > d) continue; const f = `italic 600 12px Archivo,sans-serif`; ctx.font = f; const tw = ctx.measureText(n).width; if (!hit(x * s, y * s, tw / 2 + 4, 8)) out.push({ n, x, y, r: 0, f, c: k === 'p' ? P.parkT : k === 'w' ? P.watT : P.txt, h: P.halo }); }
    if (z > .28) {
      const cand = [], used = new Map();
      for (const l of L.lbl) { if (l.a > c || l.e < a || l.b > d || l.d < b) continue; if (l.c > 5 && z < 1.1 || l.c > 2 && z < .55 || l.c === 5 && z < 1.1) continue; cand.push(l); }
      const len = l => Math.hypot(Math.min(l.e, c) - Math.max(l.a, a), Math.min(l.d, d) - Math.max(l.b, b));
      cand.sort((p, q) => (p.c - q.c) || len(q) - len(p));
      for (const l of cand) {
        if (out.length > 90) break;
        const fs = l.c < 3 ? 11.5 : 10.5, f = `600 ${fs}px Archivo,sans-serif`; ctx.font = f; const tw = ctx.measureText(l.n).width, need = (tw + 6) / s, A = l.P; let best = null, bs = 1e9;
        for (let i = 0; i < A.length - 2; i += 2) for (let j = i + 2; j < A.length; j += 2) {
          const dx = A[j] - A[i], dy = A[j + 1] - A[i + 1], ch = Math.hypot(dx, dy); if (ch < need) continue;
          let dev = 0; for (let k = i + 2; k < j; k += 2) dev = Math.max(dev, Math.abs((A[k] - A[i]) * dy - (A[k + 1] - A[i + 1]) * dx) / ch);
          if (dev * s > 5) break;
          for (const t of [.5, .25, .75]) { if (ch * Math.min(t, 1 - t) < need / 2) continue; const x = A[i] + dx * t, y = A[i + 1] + dy * t; if (x < a + tw / 3 / s || x > c - tw / 3 / s || y < b || y > d) continue; const sc = Math.hypot(x - cx, y - cy); if (sc < bs) { bs = sc; let an = Math.atan2(dy, dx); if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI; best = { x, y, an }; } }
          break;
        }
        if (!best) continue;
        const u = used.get(l.n); if (u && u.some(q => Math.hypot(q[0] - best.x, q[1] - best.y) * s < 260)) continue;
        const co = Math.abs(Math.cos(best.an)), si = Math.abs(Math.sin(best.an));
        if (hit(best.x * s, best.y * s, tw / 2 * co + 7 * si + 2, tw / 2 * si + 7 * co + 2)) continue;
        used.set(l.n, [...(u || []), [best.x, best.y]]); out.push({ n: l.n, x: best.x, y: best.y, r: best.an, f, c: P.txt, h: P.halo });
      }
    }
    return out;
  }
  function drawLabels(ctx, ls, X, Y, dim) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const l of ls) {
      ctx.save(); ctx.translate(X(l.x), Y(l.y)); if (l.r) ctx.rotate(l.r); ctx.font = l.f;
      ctx.strokeStyle = l.h; ctx.lineWidth = 3.2; ctx.strokeText(l.n, 0, 0); ctx.fillStyle = l.c; ctx.fillText(l.n, 0, 0.5); ctx.restore();
    }
  }
  function thumb(cv, lat, lon, z, pal, w, h) {
    const dpr = Math.min(devicePixelRatio || 1, 2.5); cv.width = w * dpr; cv.height = h * dpr;
    const x = cv.getContext('2d'), [cx, cy] = toW(lat, lon), s = z / U; draw(x, w, h, dpr, cx, cy, s, pal);
    x.setTransform(dpr, 0, 0, dpr, 0, 0); const ls = labels(x, w, h, cx, cy, s, pal); drawLabels(x, ls, q => (q - cx) * s + w / 2, q => (q - cy) * s + h / 2);
  }
  return { init, toW, toLL, draw, labels, drawLabels, thumb, walk, route, field, net: () => [main.size, NN], snap, PAL, get U() { return U; }, get streets() { return L.lbl; }, get D() { return D; }, inside: (lat, lon) => { const [x, y] = toW(lat, lon); return x > 0 && y > 0 && x < D.w && y < D.h; } };
})();
