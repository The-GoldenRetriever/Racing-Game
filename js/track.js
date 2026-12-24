// Track geometry and surface queries, built from js/tracks.js. No rendering code in here.
// World: x/z is the ground plane, y is up. Heading 0 faces +x and right turns increase it.
// Track space: s = metres along the centreline, d = metres to the right of it.
(function (G) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  function endPoint(segs) {
    let x = 0, z = 0, h = 0;
    for (const g of segs) {
      g.h = h;
      if (g.r) {
        const a = g.deg * Math.PI / 180, sg = Math.sign(a), c = h + sg * Math.PI / 2;
        const cx = x + Math.cos(c) * g.r, cz = z + Math.sin(c) * g.r;
        h += a;
        x = cx + Math.cos(h - sg * Math.PI / 2) * g.r;
        z = cz + Math.sin(h - sg * Math.PI / 2) * g.r;
      } else { x += Math.cos(h) * g.len; z += Math.sin(h) * g.len; }
    }
    return { x, z };
  }

  function build(def) {
    const segs = def.segs.map(g => Object.assign({}, g));
    // Stretch the two free straights so the loop meets itself.
    const e = endPoint(segs), [A, B] = segs.filter(g => g.solve), det = Math.cos(A.h) * Math.sin(B.h) - Math.sin(A.h) * Math.cos(B.h);
    A.len += (-e.x * Math.sin(B.h) + e.z * Math.cos(B.h)) / det; B.len += (-e.z * Math.cos(A.h) + e.x * Math.sin(A.h)) / det;

    let L = 0;
    const byId = {};
    for (const g of segs) {
      g.s0 = L;
      g.length = g.r ? g.r * Math.abs(g.deg) * Math.PI / 180 : g.len;
      L += g.length; g.s1 = L;
      byId[g.id] = g;
    }
    const N = Math.round(L / 2), ds = L / N;
    const at = (id, f, off) => byId[id].s0 + byId[id].length * f + (off || 0);

    const k = new Float64Array(N), w = new Float64Array(N), y = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const s = i * ds;
      let gi = segs.findIndex(g => s < g.s1); if (gi < 0) gi = segs.length - 1;
      const g = segs[gi], nx = segs[(gi + 1) % segs.length];
      k[i] = g.r ? Math.sign(g.deg) / g.r : 0;
      w[i] = g.w;
      y[i] = lerp(g.y, nx.y, smooth((s - g.s0) / g.length));
    }
    const blur = (a, r) => {
      const o = new Float64Array(N);
      for (let i = 0; i < N; i++) { let t = 0; for (let j = -r; j <= r; j++) t += a[(i + j + N) % N]; o[i] = t / (2 * r + 1); }
      return o;
    };
    const kS = blur(blur(k, 3), 2), wS = blur(w, 6), yS = blur(blur(y, 5), 4);
    let sum = 0; for (let i = 0; i < N; i++) sum += kS[i] * ds;
    const fix = TAU / sum;

    const x = new Float64Array(N + 1), z = new Float64Array(N + 1), h = new Float64Array(N + 1);
    let hh = 0, px = 0, pz = 0;
    for (let i = 0; i <= N; i++) {
      x[i] = px; z[i] = pz; h[i] = hh;
      const kk = kS[i % N] * fix, mid = hh + kk * ds / 2;
      px += Math.cos(mid) * ds; pz += Math.sin(mid) * ds; hh += kk * ds;
    }
    const ex = x[N], ez = z[N];
    for (let i = 0; i <= N; i++) { x[i] -= ex * i / N; z[i] -= ez * i / N; }
    for (let i = 0; i < N; i++) h[i] = Math.atan2(z[i + 1] - z[i], x[i + 1] - x[i]);

    const bank = blur(kS.map(v => clamp(v * 5.5, -0.17, 0.17)), 4);

    // Rideable walls. side: -1 left, +1 right.
    const walls = def.walls.map(q => ({ s0: at(...q.a), s1: at(...q.b), side: q.side, H: q.H, kind: q.kind }));
    const sh = { L: new Float64Array(N), R: new Float64Array(N) };
    for (const key of ['L', 'R']) {
      const side = key === 'L' ? -1 : 1;
      for (let i = 0; i < N; i++) {
        const s = i * ds; let v = 5;
        for (const q of walls) if (q.side === side) {
          const dist = s < q.s0 ? q.s0 - s : s > q.s1 ? s - q.s1 : 0;
          v = Math.min(v, clamp((dist - 3) / 22, 0, 1) * 5);
        }
        // Sand spreads across the inside of the tight corners: slow, unless you are boosting.
        for (const [id, sd] of def.cuts) if (sd === side) {
          const g = byId[id]; if (s > g.s0 && s < g.s1) v += 4 * (v / 5) * smooth(Math.min(s - g.s0, g.s1 - s) / 13);
        }
        sh[key][i] = v;
      }
    }

    // Drifts of sand lying on the road itself: ellipses in track space.
    const sand = def.sand.map(([id, f, ls, d, ld]) => ({ s: at(id, f), ls, d, ld }));
    const lip = at(def.gap[0], def.gap[1]), gap = { s0: lip, s1: lip + def.gap[2] };
    const ramps = [{ s0: lip - 15, s1: lip, d: 0, hw: byId[def.gap[0]].w - 0.4, h: 2.3, big: true, glide: true }, ...def.ramps.map(([id, f, d, hw, h, glide]) => ({ s0: at(id, f), s1: at(id, f) + 9, d, hw, h, glide: !!glide }))];
    const pads = [...def.pads.map(([id, f, d, off]) => ({ s: at(id, f, off), d })), { s: lip - 24, d: -3.5 }, { s: lip - 24, d: 3.5 }].map(p => Object.assign({ hw: 1.9, len: 6 }, p));
    const wallPads = def.wallPads.map(([id, f, side, h]) => ({ s: at(id, f), side, h, hw: 1.7, len: 7 }));

    const T = { def, id: def.id, name: def.name, N, ds, L, x, y: yS, z, h, k: kS, w: wS, bank, sh, segs, byId, at, walls, gap, ramps, pads, wallPads, sand };

    T.idx = i => ((i % N) + N) % N;
    T.wrapS = s => ((s % L) + L) % L;
    T.lerpArr = (a, i, t) => a[i] + (a[(i + 1) % N] - a[i]) * t;
    T.valAt = (a, s) => { s = T.wrapS(s); const f = s / ds, i = Math.floor(f) % N; return T.lerpArr(a, i, f - Math.floor(f)); };
    T.headAt = s => { s = T.wrapS(s); const f = s / ds - 0.5, i = Math.floor(f), t = f - i, a = h[T.idx(i)]; return a + wrapA(h[T.idx(i + 1)] - a) * t; };

    // Nearest centreline point. With a hint it only searches nearby, so shortcuts can't skip half a lap.
    const nearest = (px, pz, hint) => {
      let lo = 0, hi = N;
      if (hint != null) { lo = hint - 14; hi = hint + 16; }
      let best = 1e18, bi = 0, bt = 0;
      for (let j = lo; j < hi; j++) {
        const i = T.idx(j), ax = x[i], az = z[i], bx = x[i + 1] - ax, bz = z[i + 1] - az;
        const t = clamp(((px - ax) * bx + (pz - az) * bz) / (bx * bx + bz * bz), 0, 1);
        const qx = ax + bx * t - px, qz = az + bz * t - pz, q = qx * qx + qz * qz;
        if (q < best) { best = q; bi = i; bt = t; }
      }
      const s = (bi + bt) * ds, hd = T.headAt(s);
      const cx = x[bi] + (x[bi + 1] - x[bi]) * bt, cz = z[bi] + (z[bi + 1] - z[bi]) * bt;
      const d0 = -(px - cx) * Math.sin(hd) + (pz - cz) * Math.cos(hd);
      return { i: bi, t: bt, s: T.wrapS(s), d: Math.sign(d0 || 1) * Math.sqrt(best), h: hd };
    };
    T.base = (s, d) => { const m = T.valAt(wS, s) + 1; return T.valAt(yS, s) - clamp(d, -m, m) * T.valAt(bank, s); };
    T.halfW = s => T.valAt(wS, s);
    T.edge = (s, side) => T.valAt(wS, s) + T.valAt(side < 0 ? sh.L : sh.R, s);
    T.isOff = (s, d) => Math.abs(d) > T.halfW(s) + 0.3 || sand.some(q => ((s - q.s) / q.ls) ** 2 + ((d - q.d) / q.ld) ** 2 < 0.92);
    T.inGap = s => s > gap.s0 && s < gap.s1;
    T.rampH = (s, d) => {
      for (const r of ramps) if (s >= r.s0 && s <= r.s1 && Math.abs(d - r.d) < r.hw) return r.h * Math.pow((s - r.s0) / (r.s1 - r.s0), 1.35);
      return 0;
    };
    // Drivable height at a track position, or null where there is nothing to stand on.
    T.ground = (s, d) => {
      if (T.inGap(s)) return null;
      if (Math.abs(d) > T.edge(s, d) + 0.4) return null;
      return T.base(s, d) + T.rampH(s, d);
    };
    T.wallAt = (s, side) => { for (const q of walls) if (q.side === side && s >= q.s0 && s <= q.s1) return q; return null; };
    T.pos = (s, d, up) => {
      s = T.wrapS(s);
      const f = s / ds, i = Math.floor(f) % N, t = f - Math.floor(f), hd = T.headAt(s);
      return {
        x: x[i] + (x[i + 1] - x[i]) * t - Math.sin(hd) * d,
        y: T.base(s, d) + (up || 0),
        z: z[i] + (z[i + 1] - z[i]) * t + Math.cos(hd) * d,
      };
    };

    // Side paths: sandy short cuts across the land that leave the road and join it again further on. Each has its own
    // centreline. A place on one has loc.cut (the path), loc.u (metres along it) and loc.d (metres right of it), while loc.s
    // still says how far round the lap it counts as.
    T.cuts = (def.paths || []).map((pd, n) => {
      const sa = at(pd.a[0], pd.a[1]), sb = at(pd.b[0], pd.b[1]), ea = pd.a[2], eb = pd.b[2], A = T.pos(sa, ea * T.halfW(sa) * .6), B = T.pos(sb, eb * T.halfW(sb) * .6), ha = T.headAt(sa) + ea * .25, hb = T.headAt(sb) - eb * .25, D = Math.hypot(B.x - A.x, B.z - A.z) * pd.m;
      const raw = []; for (let i = 0; i <= 400; i++) { const t = i / 400, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = 3 * t2 - 2 * t3, e = t3 - t2; raw.push([a * A.x + b * D * Math.cos(ha) + c * B.x + e * D * Math.cos(hb), a * A.z + b * D * Math.sin(ha) + c * B.z + e * D * Math.sin(hb)]); }
      const px = [raw[0][0]], pz = [raw[0][1]]; let acc = 0;
      for (let i = 1; i < raw.length; i++) { let [ax, az] = raw[i - 1]; const [bx, bz] = raw[i]; let m = Math.hypot(bx - ax, bz - az); while (acc + m >= 1) { const f = (1 - acc) / m; ax += (bx - ax) * f; az += (bz - az) * f; px.push(ax); pz.push(az); m = Math.hypot(bx - ax, bz - az); acc = 0; } acc += m; }
      const len = px.length - 1, locs = px.map((v, i) => nearest(v, pz[i])), out = locs.map(l => Math.abs(l.d) > T.edge(l.s, l.d) - 1); let i0 = out.indexOf(true), i1 = out.lastIndexOf(true);
      const span = (i, v0, v1) => lerp(v0, v1, (i - i0) / (i1 - i0)), y0 = T.base(locs[i0].s, locs[i0].d), y1 = T.base(locs[i1].s, locs[i1].d);
      const ps = locs.map((l, i) => (i < i0 || i > i1 ? l.s : span(i, locs[i0].s, locs[i1].s))), py = locs.map((l, i) => (i < i0 || i > i1 ? T.base(l.s, l.d) : lerp(y0, y1, smooth((i - i0) / (i1 - i0))))), ph = px.map((v, i) => { const j = Math.min(i, len - 1); return Math.atan2(pz[j + 1] - pz[j], px[j + 1] - px[j]); });
      const p = { n, len, w: pd.w || 5, i0, i1, sa: ps[i0], sb: ps[i1], x: px, y: py, z: pz };
      const val = (arr, u) => { u = clamp(u, 0, len - 1e-4); const i = Math.floor(u); return lerp(arr[i], arr[i + 1], u - i); };
      p.at = (u, d, up) => { const h = p.head(u); return { x: val(px, u) - Math.sin(h) * (d || 0), y: val(py, u) + (up || 0), z: val(pz, u) + Math.cos(h) * (d || 0), h }; };
      p.head = u => { u = clamp(u, 0, len - 1e-4); const i = Math.floor(u); return ph[i] + wrapA(ph[i + 1] - ph[i]) * (u - i); }; p.height = u => val(py, u); p.sAt = u => val(ps, u);
      p.near = (qx, qz, hint) => {
        let best = 1e18, bi = 0, bt = 0; const lo = hint == null ? 0 : Math.max(0, hint - 14), hi = hint == null ? len : Math.min(len, hint + 16);
        for (let i = lo; i < hi; i++) { const bx = px[i + 1] - px[i], bz = pz[i + 1] - pz[i], t = clamp(((qx - px[i]) * bx + (qz - pz[i]) * bz) / (bx * bx + bz * bz), 0, 1), q = (px[i] + bx * t - qx) ** 2 + (pz[i] + bz * t - qz) ** 2; if (q < best) { best = q; bi = i; bt = t; } }
        const h = p.head(bi + bt), dx = qx - lerp(px[bi], px[bi + 1], bt), dz = qz - lerp(pz[bi], pz[bi + 1], bt); return { s: val(ps, bi + bt), d: -dx * Math.sin(h) + dz * Math.cos(h), h, i: -(1 + n * 1000 + bi), cut: p, u: bi + bt, far: Math.sqrt(best) };
      };
      p.pads = (pd.pads || []).map(([f, d]) => ({ u: lerp(i0, i1, f), d, hw: 1.9, len: 6 })); p.floats = (pd.floats || []).map(([f, ds]) => [lerp(i0, i1, f), ds]); p.pearls = (pd.pearls || []).map(f => lerp(i0, i1, f));
      return p;
    });
    // Where a point is. The road wins wherever the two overlap; hint is the last known loc.i.
    const onRoad = l => Math.abs(l.d) <= T.edge(l.s, l.d) - 1;
    T.locate = (qx, qz, hint) => {
      if (hint == null || hint >= 0) {
        const m = nearest(qx, qz, hint); if (!T.cuts.length || onRoad(m)) return m;
        for (const p of T.cuts) { const a = Math.abs(m.s - p.sa), b = Math.abs(m.s - p.sb); if (hint != null && Math.min(a, b) > 60) continue; const c = p.near(qx, qz); if (Math.abs(c.d) < p.w + .3 && c.far < p.w + .5 && (hint == null || Math.abs(c.s - m.s) < 45)) return c; }
        return m;
      }
      const q = -hint - 1, p = T.cuts[Math.floor(q / 1000)], j = q % 1000;
      if (j < p.i0 + 14 || j > p.i1 - 14) { const m = nearest(qx, qz, Math.round(p.sAt(j) / ds)); if (onRoad(m)) return m; }
      const c = p.near(qx, qz, j); return c.far > p.w + 5 ? nearest(qx, qz, Math.round(c.s / ds)) : c;      // left it, by air or on a rail
    };
    // The same questions as above, for a place found by locate, on the road or on a side path
    T.lim = l => (l.cut ? l.cut.w : T.edge(l.s, l.d));
    T.under = l => (l.cut ? l.cut.height(l.u) : T.base(l.s, l.d));
    T.floor = (l, on) => (l.cut ? (Math.abs(l.d) > l.cut.w + .4 ? null : l.cut.height(l.u + (on || 0))) : T.ground(T.wrapS(l.s + (on || 0)), l.d));
    T.sandy = l => !!l.cut || T.isOff(l.s, l.d);
    T.open = l => !l.cut && T.inGap(l.s);
    T.wallOf = (l, side) => (l.cut ? null : T.wallAt(l.s, side));
    T.grade = l => (l.cut ? (l.cut.height(l.u + 2) - l.cut.height(l.u - 2)) / 4 : (T.valAt(yS, l.s + 2) - T.valAt(yS, l.s - 2)) / 4);
    // Openings in the roadside barrier, where a side path meets the road
    T.mouthAt = (s, side) => { if (!T.cuts.length) return false; const p = T.pos(s, side * T.edge(s, side)); return T.cuts.some(c => { const q = c.near(p.x, p.z); return q.far < c.w + .1; }); };

    // Grind rails: control points in track space, resampled every metre.
    T.rails = def.rails.map(rd => {
      const cp = [];
      if (rd.line) {
        const A = T.pos(at(rd.a[0], rd.a[1]), rd.a[2]), B = T.pos(at(rd.b[0], rd.b[1]), rd.b[2]);
        for (const [f, up] of [[0, .15], [.09, rd.over ? 2.3 : 1.4], [.3, rd.rise * .85], [.5, rd.rise], [.72, rd.rise * .85], [1, rd.over ? 2.1 : 1.5]]) cp.push({ x: lerp(A.x, B.x, f), y: lerp(A.y, B.y, f) + up, z: lerp(A.z, B.z, f) });
      } else for (const p of rd.pts) cp.push(T.pos(at(p[0], p[1]), p[2], p[3]));
      const raw = [];
      const cr = (a, b, c, d, t) => 0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      for (let i = 0; i < cp.length - 1; i++) {
        const p0 = cp[Math.max(0, i - 1)], p1 = cp[i], p2 = cp[i + 1], p3 = cp[Math.min(cp.length - 1, i + 2)];
        for (let j = 0; j < 40; j++) { const t = j / 40; raw.push({ x: cr(p0.x, p1.x, p2.x, p3.x, t), y: cr(p0.y, p1.y, p2.y, p3.y, t), z: cr(p0.z, p1.z, p2.z, p3.z, t) }); }
      }
      raw.push(cp[cp.length - 1]);
      const pts = [raw[0]]; let acc = 0;
      for (let i = 1; i < raw.length; i++) {
        let a = raw[i - 1]; const b = raw[i];
        let m = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        while (acc + m >= 1) {
          const f = (1 - acc) / m, q = { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), z: lerp(a.z, b.z, f) };
          pts.push(q); a = q; m = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); acc = 0;
        }
        acc += m;
      }
      const s0 = T.locate(pts[0].x, pts[0].z).s, last = pts[pts.length - 1], s1 = T.locate(last.x, last.z).s;
      const rail = { pts, len: pts.length - 1, s0, s1, d0: T.locate(pts[0].x, pts[0].z).d };
      rail.at = q => {
        q = clamp(q, 0, rail.len - 1e-4); const i = Math.floor(q), t = q - i, a = pts[i], b = pts[i + 1];
        const m = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), h: Math.atan2(b.z - a.z, b.x - a.x), slope: (b.y - a.y) / m };
      };
      // Posts hold it up, except in the middle of the road under a high rail. low: where a kart on the road would hit it, for the CPUs.
      const spot = p => { const l = T.locate(p.x, p.z), f = T.floor(l); return { s: l.s, d: l.d, h: f == null ? 99 : p.y - f, road: f != null && Math.abs(l.d) < T.halfW(l.s) + 1 }; };
      rail.posts = []; for (let i = 7; i < rail.len; i += 9) { const p = rail.at(i), q = spot(p); if (q.h < 1.3 || !(Math.abs(q.d) < T.halfW(q.s) - 3)) rail.posts.push({ x: p.x, y: p.y, z: p.z, s: q.s, d: q.d, road: q.road }); }
      rail.low = pts.filter((p, i) => i % 3 === 0).map(spot).filter(q => q.road && q.h < 1.9).concat(rail.posts.filter(q => q.road)).sort((a, b) => T.wrapS(a.s - s0 + 5) - T.wrapS(b.s - s0 + 5));
      return rail;
    });
    return T;
  }

  G.KU = { TAU, clamp, lerp, wrapA, smooth };
  // G.Track is one shared object. load() swaps another track's geometry into it, so every module sees the change.
  const cache = {}, get = id => cache[id] || (cache[id] = build(G.TrackDefs.find(d => d.id === id) || G.TrackDefs[0]));
  G.Track = { get, load(id) { return Object.assign(G.Track, get(id)); } };
  G.Track.load('harbor');
})(typeof window !== 'undefined' ? window : globalThis);
