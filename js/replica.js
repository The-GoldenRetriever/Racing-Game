// Carries a race between players. Everyone drives their own kart with the normal physics and tells the others about it, so
// steering never waits for the network. The host also drives the CPU karts. Every other kart is k.remote: it is drawn where
// it should be by now, judging by the last report. All times are race time, which every player's clock agrees on.
(function (G) {
  'use strict';
  const { clamp, wrapA } = G.KU, T = G.Track, P = G.Phys;
  const SIZE = 50, RATE = 1 / 20, FLUSH = 1 / 30, STATES = ['GROUND', 'AIR', 'RAIL', 'WALL', 'TORP', 'RESPAWN'], KINDS = ['', 'drift1', 'drift2', 'drift3', 'pad', 'trick', 'draft', 'start', 'tail', 'torp', 'jump'];
  // Events other players should see or hear about
  const SHOWN = new Set(['pearl', 'smash', 'smash2', 'glide', 'spun', 'pop', 'use_horn', 'use_torpedo', 'strike', 'blocked', 'dodged', 'trick', 'rail', 'wall', 'bump', 'tier1', 'tier2', 'tier3']);
  const u8 = (v, k) => clamp(Math.round((v || 0) * k), 0, 255), i8 = (v, k) => clamp(Math.round((v || 0) * k), -127, 127), i16 = (v, k) => clamp(Math.round((v || 0) * k), -32767, 32767);

  function pack(k, t, w, out) {
    const v = new DataView(out.buffer, out.byteOffset), slide = k.driftDir ? -k.driftDir * k.speed * P.TUNE.driftSlide * Math.exp(-k.charge * 1.5) : 0;
    v.setUint8(0, k.slot); v.setUint8(1, Math.max(0, STATES.indexOf(k.state))); v.setFloat32(2, t); v.setFloat32(6, k.x); v.setFloat32(10, k.y); v.setFloat32(14, k.z);
    v.setInt16(18, i16(wrapA(k.dir), 10000)); v.setInt16(20, i16(k.speed, 100)); v.setInt16(22, i16(k.vy, 100)); v.setInt16(24, i16(w, 1000));
    v.setInt8(26, i8(k.steer, 127)); v.setInt8(27, i8(k.slip, 100)); v.setInt8(28, i8(slide - Math.sin(k.dir) * k.px + Math.cos(k.dir) * k.pz, 10));
    v.setUint8(29, (k.driftDir + 1) | (k.tier << 2) | (k.offroad ? 16 : 0) | (k.trick ? 32 : 0) | (k.itemRoll > 0 ? 64 : 0)); v.setUint8(30, u8(Math.max(0, k.jumpCharge), 200));
    v.setUint8(31, u8(k.boostT, 60)); v.setUint8(32, Math.max(0, KINDS.indexOf(k.boostKind))); v.setUint8(33, u8(k.spin, 250)); v.setUint8(34, u8(k.spinT, 100)); v.setUint8(35, u8(k.spinMax, 100));
    v.setUint8(36, u8(k.bubbleT, 25)); v.setUint8(37, u8(k.torpT, 50)); v.setUint8(38, u8(k.tailT, 250)); v.setUint8(39, (k.item ? G.Items.IDS.indexOf(k.item) + 1 : 0) | (k.itemN << 4));
    v.setFloat32(40, k.dist); v.setUint8(44, k.rail ? T.rails.indexOf(k.rail) : k.wall ? T.walls.indexOf(k.wall) : 255); v.setUint16(45, clamp(Math.round((k.state === 'RAIL' ? k.railQ : k.wallH) * 50), 0, 65535)); v.setUint8(47, k.pearls);
    v.setUint8(48, (k.item2 ? G.Items.IDS.indexOf(k.item2) + 1 : 0) | (k.item2N << 4)); v.setUint8(49, k.glide ? 1 : 0);
    return out;
  }
  function unpack(b) {
    const v = new DataView(b.buffer, b.byteOffset), f = v.getUint8(29), it = v.getUint8(39), i2 = v.getUint8(48);
    const n = { slot: v.getUint8(0), state: STATES[v.getUint8(1)], t: v.getFloat32(2), x: v.getFloat32(6), y: v.getFloat32(10), z: v.getFloat32(14), dir: v.getInt16(18) / 10000, speed: v.getInt16(20) / 100, vy: v.getInt16(22) / 100, w: v.getInt16(24) / 1000,
      steer: v.getInt8(26) / 127, slip: v.getInt8(27) / 100, lat: v.getInt8(28) / 10, driftDir: clamp((f & 3) - 1, -1, 1), tier: (f >> 2) & 3, offroad: !!(f & 16), trick: !!(f & 32), rolling: !!(f & 64), jumpCharge: v.getUint8(30) / 200,
      boostT: v.getUint8(31) / 60, boostKind: KINDS[v.getUint8(32)] || '', spin: v.getUint8(33) / 250, spinT: v.getUint8(34) / 100, spinMax: v.getUint8(35) / 100, bubbleT: v.getUint8(36) / 25, torpT: v.getUint8(37) / 50, tailT: v.getUint8(38) / 250,
      item: G.Items.IDS[(it & 15) - 1] || null, itemN: it >> 4, item2: G.Items.IDS[(i2 & 15) - 1] || null, item2N: i2 >> 4, glide: !!(v.getUint8(49) & 1), dist: v.getFloat32(40), on: v.getUint8(44), along: v.getUint16(45) / 50, pearls: Math.min(10, v.getUint8(47)) };
    return n.state && [n.t, n.x, n.y, n.z, n.dist].every(q => Number.isFinite(q) && Math.abs(q) < 1e5) ? n : null;
  }

  // Where a reported kart should be a seconds after the report
  function ahead(n, a) {
    const h = n.dir + n.w * a / 2, c = Math.cos(h), s = Math.sin(h), f = n.state === 'RESPAWN' ? 0 : n.speed * a, l = n.lat * (1 - Math.exp(-4.5 * a)) / 4.5; let y = n.y;
    if (n.state === 'AIR') y += n.vy * a - (n.glide ? 0 : P.TUNE.g * a * a / 2);
    return { x: n.x + c * f - s * l, y, z: n.z + s * f + c * l, dir: n.dir + n.w * a };
  }

  function take(k, n, now) {
    if (k.net && n.t <= k.net.t) return false;
    const first = !k.net, a = clamp(now - n.t, 0, .4), p = ahead(n, a); k.net = n;
    const ex = k.x - p.x, ez = k.z - p.z, ey = k.y - p.y, jump = first || Math.hypot(ex, ez) > 9 || Math.abs(ey) > 5; k.err = jump ? [0, 0, 0, 0] : [ex, ey, ez, wrapA(k.dir - p.dir)]; if (jump) k.loc = T.locate(p.x, p.z);
    Object.assign(k, { state: n.state, speed: n.speed, driftDir: n.driftDir, tier: n.tier, offroad: n.offroad, trick: n.trick, jumpCharge: n.jumpCharge || -1, boostKind: n.boostKind, spinMax: n.spinMax || 1.1, item: n.item, itemN: n.itemN, item2: n.item2, item2N: n.item2N, glide: n.glide && n.state === 'AIR', itemRoll: n.rolling ? 1 : 0, pearls: n.pearls, rail: null, wall: null, railUp: 0 });
    if (n.state === 'RAIL') { k.rail = T.rails[n.on] || null; k.railQ = k.rail ? Math.min(n.along, k.rail.len) : 0; } if (n.state === 'WALL') { k.wall = T.walls[n.on] || null; k.wallH = n.along; }
    if ((n.state === 'RAIL' && !k.rail) || (n.state === 'WALL' && !k.wall)) k.state = 'AIR';
    return true;
  }
  function follow(k, now, dt) {
    const n = k.net; if (!n) return; const a = clamp(now - n.t, 0, .4), p = ahead(n, a), q = Math.exp(-9 * dt), e = k.err; for (let i = 0; i < 4; i++) e[i] *= q;
    k.x = p.x + e[0]; k.z = p.z + e[2]; k.dir = p.dir + e[3]; k.loc = T.locate(k.x, k.z, k.loc.i); let y = p.y + e[1];
    const side = k.loc.d < 0 ? -1 : 1, over = Math.abs(k.loc.d) - (T.lim(k.loc) - .95);
    if (over > 0 && over < 6 && !T.open(k.loc) && (k.state === 'GROUND' || k.state === 'TORP')) { k.x += Math.sin(k.loc.h) * over * side; k.z -= Math.cos(k.loc.h) * over * side; k.loc = T.locate(k.x, k.z, k.loc.i); }
    if (k.state === 'GROUND' || k.state === 'AIR' || k.state === 'TORP') { const g = T.floor(k.loc); if (g != null && Math.abs(g - y) < 3) y = k.state === 'GROUND' ? g : k.state === 'TORP' ? g + .45 : Math.max(y, g); }
    k.y = y; k.vy = k.state === 'AIR' ? n.vy - (n.glide ? 0 : P.TUNE.g * a) : 0; k.steer += (n.steer - k.steer) * Math.min(1, 12 * dt); k.slip += (n.slip - k.slip) * Math.min(1, 12 * dt); k.dist = n.dist + (n.state === 'RESPAWN' ? 0 : n.speed * a);
    for (const f of ['boostT', 'spinT', 'bubbleT', 'torpT', 'tailT']) k[f] = Math.max(0, n[f] - a); k.spin = Math.max(0, n.spin - a / .55);
  }
  // Start driving a kart whose player has left, from wherever it was last seen
  function adopt(k) {
    k.remote = false; k.net = k.raw = null; k.itemRoll = 0; k.jumpCharge = -1; k.px = k.pz = 0; k.charge = k.tier = k.driftDir = 0; k.hop = false;
    if (k.state === 'RESPAWN') k.respawnT = 1; else if (k.state !== 'GROUND' && k.state !== 'TORP') { k.state = 'AIR'; k.rail = k.wall = null; k.air = 0; }
  }

  function session(room, karts, items) {
    let out = [], sent = -9, flushed = -9; const S = {};
    karts.forEach((k, s) => { k.remote = room.owners[s] !== room.id; k.wasDir = k.dir; });
    items.net = m => out.push(m);
    S.follow = (k, t, dt) => follow(k, t, dt);
    S.finish = k => out.push(['fin', k.slot, Math.round(k.finished * 1000) / 1000]);
    // Once a frame, after the simulation and before k.ev is cleared
    S.flush = t => {
      for (const k of karts) if (!k.remote && k.ev.length) { const e = [...new Set(k.ev)].filter(q => SHOWN.has(q)); if (e.length) out.push(['ev', k.slot, e]); }
      if (out.length && t - flushed >= FLUSH) { flushed = t; for (let i = 0; i < out.length; i += 60) room.game(out.slice(i, i + 60), t); out = []; }
      if (t - sent < RATE) return; const gap = Math.max(.01, t - sent), first = sent < 0; sent = t; const list = [];
      for (const k of karts) if (!k.remote) { const w = first ? 0 : clamp(wrapA(k.dir - k.wasDir) / gap, -4, 4); k.wasDir = k.dir; list.push(pack(k, t, w, new Uint8Array(SIZE))); } else if (room.host && k.raw) list.push(k.raw);
      const b = new Uint8Array(list.length * SIZE); list.forEach((r, i) => b.set(r, i * SIZE)); room.snap(b);
    };
    S.snap = (b, from, t) => {
      for (let i = 0; i + SIZE <= b.length; i += SIZE) {
        const r = b.slice(i, i + SIZE), k = karts[r[0]]; if (!k || !k.remote || (room.host && room.owners[r[0]] !== from)) continue;
        const n = unpack(r); if (n && n.t < t + 1 && take(k, n, t)) k.raw = r;
      }
    };
    S.game = (msgs, at, t) => {
      const late = clamp(t - at, 0, 1);
      for (const m of msgs) {
        const k = karts[m[1]];
        if (m[0] === 'ev') { if (k && k.remote && Array.isArray(m[2])) for (const e of m[2].slice(0, 20)) if (SHOWN.has(e)) k.ev.push(e); }
        else if (m[0] === 'fin') { if (k && k.remote && Number.isFinite(m[2]) && m[2] > 0) k.finished = m[2]; }
        else items.recv(m, karts, late);
      }
    };
    S.own = slot => { const k = karts[slot]; if (k && k.remote && room.owners[slot] === room.id) adopt(k); };
    S.end = () => { items.net = null; for (const k of karts) if (k.remote) adopt(k); };      // the result is in: every kart keeps driving here, for show
    return S;
  }
  G.Replica = { SIZE, pack, unpack, session };
})(typeof window !== 'undefined' ? window : globalThis);
