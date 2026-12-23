// Items: glass floats on the track, what they hold, and what each item does. No rendering in here.
// Online, every player runs this for the whole race, but each one only decides things for the karts it drives: what they
// pick up, throw and get hit by (karts without k.remote). Those decisions go out through I.net and come back in I.recv.
(function (G) {
  'use strict';
  const { clamp, lerp, wrapA } = G.KU, T = G.Track, P = G.Phys;

  // from / to: race positions that can draw the item, in a field of eight; other field sizes are scaled to that. w: how likely it is among those. n: how many you get.
  const ITEMS = {
    stone:     { name: 'Skipping stone', tip: 'Flies straight and bounces off barriers' },
    gull:      { name: 'Errand gull',    tip: 'Hunts the racer ahead. Thrown back, it just flies straight' },
    kelp:      { name: 'Kelp slick',     tip: 'Drop it behind, or lob it forward. It stays where it lands' },
    tailwind:  { name: 'Tailwind',       tip: 'Speed burst that ignores sand. Dodges a diving marlin' },
    marlin:    { name: 'Marlin',         tip: 'Finds 1st place, circles, then strikes' },
    torpedo:   { name: 'Torpedo',        tip: 'Drives for you, very fast' },
    bubble:    { name: 'Bubble',         tip: 'Blocks one hit, but not a marlin' },
    horn:      { name: 'Foghorn',        tip: 'Blasts everyone near you' },
  };
  const DRAWS = [
    { id: 'stone', n: 1, from: 1, to: 5, w: 3 },     { id: 'stone', n: 3, from: 3, to: 6, w: 1.6 },
    { id: 'gull', n: 1, from: 2, to: 8, w: 2.4 },    { id: 'gull', n: 3, from: 3, to: 6, w: 1.2 },
    { id: 'kelp', n: 1, from: 1, to: 5, w: 3 },      { id: 'kelp', n: 3, from: 3, to: 6, w: 1.4 },
    { id: 'tailwind', n: 1, from: 2, to: 5, w: 3 },  { id: 'tailwind', n: 3, from: 6, to: 8, w: 4 },
    { id: 'marlin', n: 1, from: 3, to: 6, w: 0.8 },  { id: 'torpedo', n: 1, from: 6, to: 8, w: 2.4 },
    { id: 'bubble', n: 1, from: 2, to: 5, w: 1.2 },  { id: 'horn', n: 1, from: 2, to: 8, w: 0.8 },
  ];
  const IDS = Object.keys(ITEMS), TRAILS = { stone: 1, gull: 1, kelp: 1 };
  const RULES = { roll: 0.9, roll2: 1.25, double: 0.2, respawn: 3.5, spin: 1.1, longSpin: 2.3, grace: 1.3, bubble: 9, torpedo: 4.8, dodge: 0.7, stoneV: 56, gullV: 49, marlinV: 78, circle: 2.1, turns: 3, dive: 0.5, kelpLife: 45, kelpMax: 26, hornR: 13 };
  const emit = (k, e) => { if (k.remote) return; k.ev.push(e); k.stats[e] = (k.stats[e] || 0) + 1; };
  const ahead = (a, b) => { let q = b - a; if (q < 0) q += T.L; return q; };
  const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  function layout() {
    const out = [], row = (s, ds) => ds.forEach(d => { const p = T.pos(s, d, 1); out.push({ x: p.x, y: p.y, z: p.z, s: T.wrapS(s), d, t: 0 }); }), sky = T.def.sky || { floats: [], pearls: [] };
    for (const [id, f, ds] of T.def.floats) row(T.at(id, f), ds);
    for (const c of T.cuts) for (const [u, ds] of c.floats) for (const d of ds) { const p = c.at(u, d, 1); out.push({ x: p.x, y: p.y, z: p.z, s: c.sAt(u), d: 99, t: 0 }); }
    for (const [id, f, d, up] of sky.floats) { const s = T.at(id, f), p = T.pos(s, d, up); out.push({ x: p.x, y: p.y, z: p.z, s, d: 99, t: 0, sky: true }); }
    for (const r of T.rails) { const p = r.at(r.len * 0.6); out.push({ x: p.x, y: p.y + 1.2, z: p.z, s: T.locate(p.x, p.z).s, d: 99, t: 0 }); }
    for (const [id, f, side] of T.def.wallFloats) { const s = T.at(id, f), p = T.pos(s, side * (T.halfW(s) - 1.2), 3.6); out.push({ x: p.x, y: p.y, z: p.z, s, d: 99, t: 0 }); }
    out.forEach((b, i) => { b.two = b.sky || i % 6 === 3; });      // double floats: about one in five, and every one in the sky
    return out;
  }

  function pearlLayout() {
    const out = []; for (const [id, f, d] of T.def.pearls) for (let i = 0; i < 4; i++) { const s = T.at(id, f) + (i - 1.5) * 3.2, p = T.pos(s, d, .75); out.push({ x: p.x, y: p.y, z: p.z, t: 0 }); }
    for (const c of T.cuts) for (const u of c.pearls) for (let i = 0; i < 4; i++) { const p = c.at(u + (i - 1.5) * 3.2, 0, .75); out.push({ x: p.x, y: p.y, z: p.z, t: 0 }); }
    for (const [id, f, d, up] of T.def.sky ? T.def.sky.pearls : []) for (let i = 0; i < 4; i++) { const p = T.pos(T.at(id, f) + (i - 1.5) * 3.6, d, up - i * .35); out.push({ x: p.x, y: p.y, z: p.z, t: 0 }); }
    return out;
  }

  function give(k, id, n) { k.item = id; k.itemN = n || 1; k.itemRoll = 0; k.itemAge = 0; }
  // Two slots: item is the one in hand, item2 waits behind it and moves up when the first is gone.
  function pick(k) {
    if (!k.item && !(k.itemRoll > 0)) { k.itemRoll = RULES.roll; return true; }
    if (!k.item2 && !(k.roll2 > 0)) { k.roll2 = RULES.roll2; return true; } return false;
  }
  function moveUp(k) { if (k.item || k.itemRoll > 0 || !(k.item2 || k.roll2 > 0)) return; k.item = k.item2; k.itemN = k.item2N; k.itemRoll = k.roll2; k.item2 = null; k.item2N = 0; k.roll2 = 0; k.itemAge = 0; }
  function draw(place, rnd, of) {
    if (of > 1 && of !== 8) place = 1 + Math.ceil((place - 1) * 7 / (of - 1));
    const can = DRAWS.filter(q => place >= q.from && place <= q.to); let r = rnd() * can.reduce((a, q) => a + q.w, 0);
    for (const q of can) { r -= q.w; if (r <= 0) return q; }
    return can[0];
  }
  // Held stones, gulls and kelp trail behind the kart, where they block incoming shots.
  function trail(k, x, y, z) {
    const out = []; if (!TRAILS[k.item] || k.itemRoll > 0 || k.state === 'RESPAWN' || k.state === 'TORP') return out;
    if (x == null) { x = k.x; y = k.y; z = k.z; }
    for (let i = 0; i < k.itemN; i++) { const b = 2.1 + i * 1.2; out.push({ x: x - Math.cos(k.dir) * b, y: y + 0.45, z: z - Math.sin(k.dir) * b }); }
    return out;
  }

  // Knock a kart into a spin. Returns false when it was protected.
  function hit(k, by, force) {
    if (k.remote || k.state === 'RESPAWN' || k.torpT > 0 || (k.grace > 0 && !force)) return false;
    if (k.bubbleT > 0) { k.bubbleT = 0; if (!force) { k.grace = 0.8; emit(k, 'pop'); return false; } }
    const dur = force ? RULES.longSpin : RULES.spin;
    k.spinT = k.spinMax = dur; k.grace = dur + RULES.grace; k.speed *= force ? 0.15 : 0.4; k.boostT = 0;
    k.driftDir = 0; k.charge = 0; k.tier = 0; k.jumpCharge = -1; k.trick = false; k.jumpPay = 0; k.held = false;
    k.pearls = Math.max(0, k.pearls - 3);
    emit(k, 'spun'); if (by && by !== k) { if (by.remote) k.owes = by.slot; else emit(by, 'gotcha'); }
    return true;
  }

  function create(rnd, solo) {
    rnd = rnd || Math.random;
    const I = { boxes: solo ? [] : layout(), pearls: solo ? [] : pearlLayout(), ents: [], rings: [], id: 0, net: null, dead: new Set() };
    const send = (...m) => { if (I.net) I.net(m); };
    const add = (o, id) => { o.id = id; o.age = 0; I.ents.push(o); return o; };
    const remove = id => { I.dead.add(id); I.dead.add(id + 'k'); for (const e of I.ents) if (e.id === id || e.id === id + 'k') e.life = 0; };
    const kill = e => { remove(e.id); send('gone', e.id); };

    function settle(owner, l, id) {      // l: a place from T.locate
      if (I.dead.has(id)) return null;
      const w = T.lim(l) - 1, d = clamp(l.d, -w, w), s = l.s, p = l.cut ? l.cut.at(l.u, d, .05) : T.pos(s, d, T.rampH(s, d) + 0.05);
      const old = I.ents.filter(e => e.type === 'kelp'); if (old.length >= RULES.kelpMax) old[0].life = 0;
      return add({ type: 'kelp', owner, x: p.x, y: p.y, z: p.z, s, d: l.cut ? 99 : d, life: RULES.kelpLife }, id);
    }

    function use(k, inp, karts, order) {
      const id = k.item; if (!id || k.itemRoll > 0) return;
      if (--k.itemN <= 0) k.item = null;
      k.itemAge = 0; emit(k, 'use_' + id);
      const back = id === 'kelp' ? !inp.alt : !!inp.alt, n = order.indexOf(k), t = id === 'gull' && !back && n > 0 && !order[n - 1].finished ? order[n - 1].slot : -1;
      const c = { id, back, x: k.x, y: k.y, z: k.z, dir: k.dir, v: k.speed, t, e: k.slot + ':' + ++I.id };
      if (id === 'tailwind') { P.boost(k, 1.25, 'tail'); k.tailT = RULES.dodge; }
      else if (id === 'bubble') k.bubbleT = RULES.bubble;
      else if (id === 'torpedo') k.torpT = RULES.torpedo;
      else { cast(k, c, karts, k.loc); send('use', k.slot, c); }
    }

    // Put a thrown item into the world. o describes the throw, so it plays out the same way for every player.
    function cast(k, o, karts, loc) {
      const c = Math.cos(o.dir), s = Math.sin(o.dir), b = o.back ? -1 : 1, id = o.id, turn = o.dir + (o.back ? Math.PI : 0);
      if (id === 'marlin') add({ type: 'marlin', owner: k, target: null, phase: 'fly', pt: 0, x: o.x, y: o.y + 2, z: o.z, dir: o.dir, loc, life: 40 }, o.e);
      else if (id === 'stone') add({ type: 'stone', owner: k, x: o.x + c * 2.4 * b, y: o.y + 0.5, z: o.z + s * 2.4 * b, dir: turn, hop: 0, loc, life: 4.5 }, o.e);
      else if (id === 'gull') {
        const t = karts.find(q => q.slot === o.t) || null;
        add({ type: 'gull', owner: k, target: t, back: o.back, x: o.x + c * 2 * b, y: o.y + (o.back ? 0.9 : 1.6), z: o.z + s * 2 * b, dir: turn, loc, life: o.back ? 3 : 9 }, o.e);
        if (t) emit(t, 'squawk');
      } else if (id === 'kelp' && !o.back) {
        const v = Math.max(8, o.v) + 15; add({ type: 'lob', owner: k, x: o.x + c * 1.5, y: o.y + 1.2, z: o.z + s * 1.5, vx: c * v, vy: 7.5, vz: s * v, dir: o.dir, loc, life: 4 }, o.e);
      } else if (id === 'kelp') {
        let l = T.locate(o.x - c * 3, o.z - s * 3, loc.i); if (T.open(l)) { const p = T.pos(T.gap.s0 - 17, l.d); l = T.locate(p.x, p.z); }
        settle(k, l, o.e);
      } else if (id === 'horn') {
        I.rings.push({ x: o.x, y: o.y + 0.5, z: o.z, t: 0 });
        for (const q of karts) if (q !== k && dist3(q, o) < RULES.hornR) hit(q, k);
        if (!k.remote) for (const e of I.ents) if (dist3(e, o) < RULES.hornR + 4) kill(e);
      }
    }

    function stepStone(e, dt) {
      e.x += Math.cos(e.dir) * RULES.stoneV * dt; e.z += Math.sin(e.dir) * RULES.stoneV * dt; e.hop += dt * 11;
      e.loc = T.locate(e.x, e.z, e.loc.i);
      const side = e.loc.d < 0 ? -1 : 1, over = Math.abs(e.loc.d) - (T.lim(e.loc) - 0.4), h = e.loc.h;
      if (over > 0 && !T.open(e.loc)) {
        e.x += Math.sin(h) * over * side; e.z -= Math.cos(h) * over * side;
        const rel = wrapA(e.dir - h); if (Math.sin(rel) * side > 0) { e.dir = h - rel; e.bounced = (e.bounced || 0) + 1; }
        if (e.bounced > 6) e.life = 0;
      }
      const gy = T.under(e.loc) + (e.loc.cut ? 0 : T.rampH(e.loc.s, e.loc.d)) + 0.35;
      e.y += (gy - e.y) * Math.min(1, 14 * dt); e.show = e.y + Math.abs(Math.sin(e.hop)) * 0.7;
    }
    function stepLob(e, dt) {
      e.vy -= 26 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; e.loc = T.locate(e.x, e.z, e.loc.i);
      const gy = T.floor(e.loc);
      if (gy != null && e.y <= gy + 0.1 && e.vy < 0) { e.life = 0; settle(e.owner, e.loc, e.id + 'k'); } else if (e.y < T.valAt(T.y, e.loc.s) - 5) e.life = 0;
    }
    // Races up the road to 1st place, circles overhead, then strikes. A Tailwind at the last moment dodges it.
    // Whoever threw it picks the target and the phase; everyone else follows, and the target decides whether it was hit.
    function stepMarlin(e, dt, karts, order) {
      const boss = !e.owner.remote, tell = () => send('mar', e.id, e.owner.slot, e.target.slot, e.phase, e.a0 || 0, e.x, e.y, e.z);
      if (boss) {
        const first = order.find(k => !k.finished); if (!first) { kill(e); return; }
        if ((e.phase === 'fly' || e.target.finished) && e.target !== first) { e.target = first; e.phase = 'fly'; emit(first, 'hunted'); tell(); }
      }
      if (!e.target) return;
      const t = e.target; e.pt += dt;
      if (e.phase === 'fly') {
        const far = ahead(e.loc.s, t.loc.s), step = RULES.marlinV * dt;
        if (far < 16 || far > T.L - 25) { if (boss) { e.phase = 'circle'; e.pt = 0; e.a0 = Math.atan2(e.z - t.z, e.x - t.x); tell(); } return; }
        const p = T.pos(e.loc.s + 11, 0, 6), dx = p.x - e.x, dz = p.z - e.z, m = Math.hypot(dx, dz) || 1;
        e.x += dx / m * step; e.z += dz / m * step; e.y += (p.y - e.y) * Math.min(1, 4 * dt); e.dir = Math.atan2(dz, dx); e.loc = T.locate(e.x, e.z, e.loc.i); return;
      }
      if (boss && (t.state === 'RESPAWN' || t.torpT > 0)) { const was = e.phase; e.phase = 'circle'; e.pt = Math.min(e.pt, RULES.circle * 0.6); if (was !== 'circle') tell(); }
      const dive = e.phase === 'dive' ? clamp(e.pt / RULES.dive, 0, 1) : 0, a = e.a0 + (e.phase === 'dive' ? RULES.circle : e.pt) / RULES.circle * RULES.turns * Math.PI * 2, r = 4.6 * (1 - dive), f = Math.min(1, 12 * dt + dive);
      e.x += (t.x + Math.cos(a) * r - e.x) * f; e.z += (t.z + Math.sin(a) * r - e.z) * f; e.y += (t.y + 0.6 + 3.4 * (1 - dive * dive) - e.y) * f; e.dir = a + Math.PI / 2; e.dive = dive; e.loc = t.loc;
      if (e.phase === 'circle' && e.pt >= RULES.circle) { if (boss) { e.phase = 'dive'; e.pt = 0; emit(t, 'dive'); tell(); } }
      else if (e.phase === 'dive' && e.pt >= RULES.dive) {
        e.life = 0; I.rings.push({ x: t.x, y: t.y + 0.5, z: t.z, t: 0.15 }); emit(t, 'strike');
        if (t.tailT > 0) emit(t, 'dodged'); else hit(t, e.owner, true);
        for (const o of karts) if (o !== t && dist3(o, t) < 4.5 && !(o.tailT > 0)) hit(o, e.owner);
      }
    }
    function stepGull(e, dt) {
      if (e.back) {                                  // thrown backwards: straight, no homing, no bounce
        e.x += Math.cos(e.dir) * RULES.gullV * dt; e.z += Math.sin(e.dir) * RULES.gullV * dt; e.loc = T.locate(e.x, e.z, e.loc.i);
        e.y += (T.under(e.loc) + (e.loc.cut ? 0 : T.rampH(e.loc.s, e.loc.d)) + 0.9 - e.y) * Math.min(1, 10 * dt);
        if (Math.abs(e.loc.d) > T.lim(e.loc) - 0.4) e.life = 0; return;
      }
      const t = e.target, step = RULES.gullV * dt;
      if (t && t.state === 'RESPAWN') { e.life = 0; return; }
      const far = t ? ahead(e.loc.s, t.loc.s) : 1e9;
      if (t && (far < 20 || far > T.L - 12)) {       // close enough to dive straight at them
        const dx = t.x - e.x, dy = t.y + 0.8 - e.y, dz = t.z - e.z, m = Math.hypot(dx, dy, dz) || 1, v = Math.min(m, step);
        e.x += dx / m * v; e.y += dy / m * v; e.z += dz / m * v; e.dir = Math.atan2(dz, dx);
      } else {                                      // otherwise follow the road
        const s = e.loc.s + 9, p = T.pos(s, clamp(e.loc.d, -3, 3), 2.4), dx = p.x - e.x, dz = p.z - e.z, m = Math.hypot(dx, dz) || 1;
        e.x += dx / m * step; e.z += dz / m * step; e.y += (p.y - e.y) * Math.min(1, 5 * dt); e.dir = Math.atan2(dz, dx);
        if (!t && e.age > 2.5) e.life = 0;
      }
      e.loc = T.locate(e.x, e.z, e.loc.i);
    }

    function stepEnt(e, dt, karts, order, trails) {
      e.age += dt; e.life -= dt;
      if (e.type === 'stone') stepStone(e, dt); else if (e.type === 'gull') stepGull(e, dt); else if (e.type === 'lob') stepLob(e, dt); else if (e.type === 'marlin') { stepMarlin(e, dt, karts, order); return; }
      if (e.type !== 'kelp') karts.forEach((k, i) => {   // trailing items take the hit
        if (k.remote || e.life <= 0 || !k.item || (k === e.owner && e.age < 0.7)) return;
        if (trails[i].some(p => Math.hypot(p.x - e.x, p.z - e.z) < 1.35 && Math.abs(p.y - e.y) < 1.8)) { kill(e); trails[i].pop(); if (--k.itemN <= 0) k.item = null; emit(k, 'blocked'); }
      });
      const r = e.type === 'kelp' ? 1.75 : e.type === 'gull' ? 1.7 : 1.6;
      for (const k of karts) {
        if (e.life <= 0) break;
        if (k.remote || k.state === 'RESPAWN' || (k === e.owner && e.age < (e.type === 'gull' || e.type === 'lob' ? 99 : 0.7)) || (e.type === 'gull' && e.target && k !== e.target)) continue;
        const dy = k.y - e.y; if (Math.hypot(k.x - e.x, k.z - e.z) < r && dy > -2 && dy < (e.type === 'kelp' ? 0.35 : 1.3)) { hit(k, e.owner); kill(e); }
      }
    }

    // A decision another player made. late: seconds since it happened, so things in flight can catch up. Never trust the contents.
    I.recv = (m, karts, late) => {
      const kart = n => karts.find(k => k.slot === n), num = (...a) => a.every(v => Number.isFinite(v) && Math.abs(v) < 1e5), id = v => typeof v === 'string' && v.length < 16;
      if (m[0] === 'box') { const b = Number.isInteger(m[1]) && I.boxes[m[1]]; if (b) { b.t = Math.max(b.t, RULES.respawn - late); b.two = !!m[2]; } }
      else if (m[0] === 'pearl') { const p = Number.isInteger(m[1]) && I.pearls[m[1]]; if (p) p.t = Math.max(p.t, 9 - late); }
      else if (m[0] === 'gone') { if (id(m[1])) remove(m[1]); }
      else if (m[0] === 'got') { const k = kart(m[1]); if (k) emit(k, 'gotcha'); }
      else if (m[0] === 'use') {
        const k = kart(m[1]), o = m[2]; if (!k || !o || !id(o.e) || I.dead.has(o.e) || I.ents.length > 120 || !num(o.x, o.y, o.z, o.dir, o.v)) return;
        cast(k, o, karts, T.locate(o.x, o.z)); const e = I.ents.find(q => q.id === o.e); if (!e || e.type === 'kelp' || e.type === 'marlin') return;
        const trails = karts.map(q => trail(q)); for (let t = Math.min(late, 0.4); t > 0 && e.life > 0; t -= 1 / 120) stepEnt(e, 1 / 120, karts, karts, trails);
      } else if (m[0] === 'mar') {
        const [, eid, own, to, phase, a0, x, y, z] = m, k = kart(own), t = kart(to); if (!id(eid) || !k || !t || !['fly', 'circle', 'dive'].includes(phase) || !num(a0, x, y, z) || I.dead.has(eid)) return;
        const e = I.ents.find(q => q.id === eid) || add({ type: 'marlin', owner: k, x, y, z, dir: 0, loc: T.locate(x, z), life: 20 }, eid);
        if (phase === 'fly' && e.target !== t) emit(t, 'hunted'); if (phase === 'dive' && e.phase !== 'dive') emit(t, 'dive');
        Object.assign(e, { target: t, phase, a0, pt: phase === 'dive' ? 0 : Math.min(late, 0.4) });
      }
    };

    I.step = (karts, inputs, dt) => {
      const order = karts.slice().sort((a, b) => (a.finished || 1e9) - (b.finished || 1e9) || b.dist - a.dist);
      for (const b of I.boxes) b.t = Math.max(0, b.t - dt);
      for (const p of I.pearls) p.t = Math.max(0, p.t - dt);
      karts.forEach((k, i) => {
        if (k.torpT > 0 && k.state !== 'RESPAWN') { for (const o of karts) if (o !== k && dist3(o, k) < 2.7) hit(o, k); }
        if (k.remote) return;
        k.grace = Math.max(0, (k.grace || 0) - dt); k.bubbleT = Math.max(0, (k.bubbleT || 0) - dt); k.itemAge = (k.itemAge || 0) + dt;
        if (k.itemRoll > 0) { k.itemRoll -= dt; if (k.itemRoll <= 0) { const q = draw(order.indexOf(k) + 1, rnd, karts.length); give(k, q.id, q.n); emit(k, 'item'); } }
        if (k.roll2 > 0) { k.roll2 -= dt; if (k.roll2 <= 0) { const q = draw(order.indexOf(k) + 1, rnd, karts.length); k.item2 = q.id; k.item2N = q.n; emit(k, 'item'); } }
        moveUp(k);
        if (k.state === 'RESPAWN') { k.spinT = 0; k.grace = 1.5; return; }
        I.boxes.forEach((b, n) => { if (b.t <= 0 && Math.abs(b.x - k.x) < 2 && Math.abs(b.z - k.z) < 2 && Math.hypot(b.x - k.x, b.z - k.z) < 1.75 && Math.abs(b.y - k.y - 0.6) < 2) {
          b.t = RULES.respawn; emit(k, b.two ? 'smash2' : 'smash'); if (!k.finished) { pick(k); if (b.two) pick(k); }
          b.two = !!b.sky || rnd() < RULES.double; send('box', n, b.two);      // what grows back may be a double
        } });
        if (!k.finished) I.pearls.forEach((p, n) => { if (p.t <= 0 && Math.abs(p.x - k.x) < 1.5 && Math.abs(p.z - k.z) < 1.5 && Math.abs(p.y - k.y - .5) < 1.7) { p.t = 9; k.pearls = Math.min(10, k.pearls + 1); k.pearlSum++; emit(k, 'pearl'); send('pearl', n); } });
        const inp = inputs[i] || {}, down = !!(inp.use || inp.alt), press = down && !k.useHeld; k.useHeld = down;
        if (press && !k.finished && !(k.spinT > 0) && k.state !== 'RESPAWN' && !(k.torpT > 0)) { use(k, inp, karts, order); moveUp(k); }
      });
      const trails = karts.map(k => trail(k));
      for (const e of I.ents.slice()) if (e.life > 0) stepEnt(e, dt, karts, order, trails);
      for (let i = 0; i < I.ents.length; i++) for (let j = i + 1; j < I.ents.length; j++) {   // stones clear kelp and gulls
        const a = I.ents[i], b = I.ents[j]; if (a.type !== 'marlin' && b.type !== 'marlin' && (a.type === 'stone') !== (b.type === 'stone') && a.life > 0 && b.life > 0 && !(a.type === 'stone' ? a : b).owner.remote && dist3(a, b) < 1.7) { kill(a); kill(b); }
      }
      for (const k of karts) if (k.owes != null) { send('got', k.owes); k.owes = null; }
      I.ents = I.ents.filter(e => e.life > 0);
      for (const r of I.rings) r.t += dt; I.rings = I.rings.filter(r => r.t < 0.6);
    };
    I.chasing = k => I.ents.reduce((m, e) => e.type === 'gull' && e.target === k ? Math.min(m, dist3(e, k)) : m, Infinity);
    I.hunting = k => I.ents.find(e => e.type === 'marlin' && e.target === k) || null;
    return I;
  }
  G.Items = { ITEMS, DRAWS, IDS, RULES, create, hit, give, draw, trail, pick, moveUp };
})(typeof window !== 'undefined' ? window : globalThis);
