// CPU drivers. They use the same controls and physics as the player.
(function (G) {
  'use strict';
  const { clamp, wrapA } = G.KU, T = G.Track, P = G.Phys;

  function makeAI(skill, seed) {
    let r = seed * 7919 + 17;
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) rnd();
    return { skill, rnd, line: (rnd() - 0.5) * 3, hold: false, plan: {}, planLap: -1, wob: rnd() * 6, stuck: 0, tap: 0, wait: 1 + rnd() * 3 };
  }

  const ahead = (a, b) => { let q = b - a; if (q < 0) q += T.L; return q; };

  function think(ai, k, karts, player, dt, time, items) {
    const out = drive(ai, k, karts, player, dt, time, items);
    ai.alt = false; const go = !!items && wantsItem(ai, k, karts, items, dt); out.use = go && !ai.alt; out.alt = go && ai.alt;
    return out;
  }

  // Decide whether this is a sensible moment to use the held item.
  function wantsItem(ai, k, karts, items, dt) {
    if (!k.item || k.itemRoll > 0 || k.useHeld || k.spinT > 0) return false;
    const mar = items.hunting(k); if (mar && k.item === 'tailwind') return mar.phase === 'dive' && mar.pt > 0.12 && ai.skill > 0.35;   // save it for the dodge
    if (k.itemAge < ai.wait && !(k.loc.cut && k.item === 'tailwind')) return false;
    const near = (lo, hi, side) => karts.some(o => { if (o === k || o.finished) return false; const a = o.dist - k.dist; return a > lo && a < hi && Math.abs(o.loc.d - k.loc.d) < side; });
    const danger = items.chasing(k) < 14, old = k.itemAge > ai.wait + 7, road = k.state === 'GROUND' && !k.offroad;
    let go = false;
    // Save a Tailwind for a side path coming up, and spend it there
    const saving = k.item === 'tailwind' && k.itemAge < 14 && T.cuts.some((c, i) => ai.plan['c' + i] && ahead(k.loc.s, c.sa) < 170);
    if (k.loc.cut) { if (k.item === 'tailwind') go = k.sureT <= 0.05 && k.loc.u < k.loc.cut.i1 - 8; }
    else if (saving) go = false;
    else if (k.item === 'tailwind') go = road && k.boostT <= 0 && !k.driftDir && Math.abs(T.valAt(T.k, k.loc.s + 14)) < 1 / 90;
    else if (k.item === 'stone') go = (road && near(5, 32, 1.6) && Math.abs(T.valAt(T.k, k.loc.s + 10)) < 1 / 90) || old;
    if (k.item === 'stone' && !go && near(-22, -5, 1.4)) go = ai.alt = true;
    if (k.item === 'gull') go = true;
    else if (k.item === 'kelp') { go = near(-13, -3, 3.5) || old; if (!go && near(16, 34, 2.2)) go = ai.alt = true; }
    else if (k.item === 'bubble') go = danger || k.itemAge > ai.wait + 2;
    else if (k.item === 'horn') go = danger || near(-8, 8, 7);
    else if (k.item === 'torpedo') go = road;
    else if (k.item === 'marlin') go = true;
    if (go) ai.wait = 0.6 + ai.rnd() * (4.5 - 3 * ai.skill);
    return go;
  }

  function drive(ai, k, karts, player, dt, time, items) {
    const s = k.loc.s, v = Math.max(k.speed, 6), out = { steer: 0, gas: 1, brake: 0, drift: false };
    const lap = Math.floor(k.dist / T.L);
    if (lap !== ai.planLap) {                       // choose this lap's shortcuts
      ai.planLap = lap; ai.line = (ai.rnd() - 0.5) * 3.5;
      T.rails.forEach((q, i) => { ai.plan['r' + i] = ai.rnd() < 0.25 + 0.4 * ai.skill; });
      T.cuts.forEach((q, i) => { ai.plan['c' + i] = ai.rnd() < 0.35 + 0.6 * ai.skill; });
      T.walls.forEach((q, i) => { ai.plan['w' + i] = ai.rnd() < 0.2 + 0.35 * ai.skill; });
    }
    // Gentle catch-up, so the pack stays around the player without teleporting past.
    const gap = player && player !== k ? k.dist - player.dist : 0;
    k.vmul = 0.935 + 0.055 * ai.skill - clamp(gap / 120, -1, 1) * 0.035;

    if (k.state === 'RESPAWN') { ai.hold = false; return out; }
    if (k.state === 'RAIL') {
      ai.tap -= dt; if (ai.tap < -0.6 && ai.rnd() < dt * 1.2 * ai.skill) ai.tap = 0.1;
      out.drift = ai.tap > 0; ai.hold = false; return out;
    }
    if (k.state === 'WALL') {
      out.steer = clamp((3.6 - k.wallH) * 0.6, -1, 1) * k.wall.side;
      ai.tap -= dt; if (k.wallT > 1.9 && ai.tap < -0.3) ai.tap = 0.1;
      out.drift = ai.tap > 0; ai.hold = false; return out;
    }

    if (k.glide) {      // glide along the road, and dive once there is road below
      const s2 = s + 10 + v * .45, p = T.pos(s2, clamp(T.valAt(T.k, s2 + 6) * 200, -1, 1) * 3 + ai.line * .5), a = ahead(T.gap.s0, s), over = a > T.gap.s1 - T.gap.s0 + 4 && ahead(s, T.gap.s0) > 60;
      out.steer = clamp(wrapA(Math.atan2(p.z - k.z, p.x - k.x) - k.dir) * 4, -1, 1); out.drift = over && ai.skill > .3 && k.y - T.under(k.loc) > 1.5; ai.hold = false; return out;
    }
    // Side paths: only worth it with a Tailwind to get through the sand
    if (!k.loc.cut && !ai.cut) T.cuts.forEach((c, i) => { const a = ahead(s, c.sa); if (a < 34 && a > 12 && ai.plan['c' + i] && k.item === 'tailwind' && !(k.itemRoll > 0) && !k.driftDir) ai.cut = c; });
    if (ai.cut && !k.loc.cut && (ahead(ai.cut.sa - 40, s) > 60 || k.item !== 'tailwind')) ai.cut = null;
    if (k.loc.cut || ai.cut) {
      const c = k.loc.cut || ai.cut, u = k.loc.cut ? k.loc.u : c.near(k.x, k.z).u, q = u + 7 + v * .38, p = q < c.len ? c.at(q, 0) : T.pos(c.sAt(c.len) + q - c.len, 0); ai.cut = k.loc.cut ? null : ai.cut;
      out.steer = clamp(wrapA(Math.atan2(p.z - k.z, p.x - k.x) - k.dir) * 4, -1, 1); ai.hold = false; ai.stuck = k.speed < 4 ? ai.stuck + dt : 0; if (ai.stuck > 1.2) { out.gas = 0; out.brake = 1; out.steer = -out.steer; if (ai.stuck > 2.2) ai.stuck = 0; } return out;
    }

    // Aim for a point up the road, cutting towards the inside of the coming corner.
    const look = 8 + v * 0.5, half = T.halfW(s + look);
    let d = clamp(T.valAt(T.k, s + look + 6) * 260, -1, 1) * half * 0.5 + ai.line + Math.sin(time * 0.7 + ai.wob) * 0.8;
    let wallWant = null;
    T.rails.forEach((q, i) => { const a = ahead(s, q.s0); if (ai.plan['r' + i] && a < 55) { d = q.d0; if (a < look) wallWant = 'rail'; } });
    if (wallWant === 'rail') {
      const q = T.rails.reduce((m, r) => ahead(s, r.s0) < ahead(s, m.s0) ? r : m), p = q.at(3);
      out.steer = clamp(wrapA(Math.atan2(p.z - k.z, p.x - k.x) - k.dir) * 4, -1, 1); ai.hold = false; return out;
    }
    T.walls.forEach((q, i) => { if (ai.plan['w' + i] && !wallWant && k.speed > P.TUNE.wallMinSpeed + 3 && s > q.s0 - 6 && s < q.s1 - 35) wallWant = q; });
    if (wallWant && !(T.walls.indexOf(wallWant) > 0 && k.dist % 2 < -1)) d = wallWant.side * (half + 1);
    else for (const o of karts) {                   // steer round slower traffic
      if (o === k) continue;
      const a = ahead(s, o.loc.s);
      if (a < 9 && a > 0.5 && Math.abs(o.loc.d - k.loc.d) < 2 && o.speed < k.speed + 1) d += k.loc.d >= o.loc.d ? 2.6 : -2.6;
    }
    if (items && !wallWant) {
      if (!k.item2 && !(k.roll2 > 0) && !k.driftDir) {        // line up with a glass float
        let best = null, bd = 5;
        for (const b of items.boxes) { const a = ahead(s, b.s); if (b.t <= 0 && b.d < 50 && a > 5 && a < 42) { const q = Math.abs(b.d - k.loc.d); if (q < bd) { bd = q; best = b; } } }
        if (best) d = best.d;
      }
      for (const e of items.ents) if (e.type === 'kelp') { const a = ahead(s, e.s); if (a > 1 && a < 14 + 14 * ai.skill && Math.abs(e.d - d) < 2.4) d = e.d + (d >= e.d ? 2.8 : -2.8); }
    }
    if (!wallWant && k.sureT < 0.8) for (const q of T.sand) { const a = ahead(s, q.s - q.ls); if ((a < 34 || a > T.L - q.ls * 2) && Math.abs(d - q.d) < q.ld + 1) d = q.d + (q.d < 0 ? 1 : -1) * (q.ld + 1.4); }
    if (!wallWant) for (const r of T.rails) for (const q of r.low) { const a = ahead(s, q.s); if (a < 24 && Math.abs(d - q.d) < 2) d = q.d - Math.sign(q.d) * 2.2; }      // keep clear of low rails
    if (!wallWant) d = clamp(d, -half + 1.6, half - 1.6);

    const p = T.pos(s + look, d), diff = wrapA(Math.atan2(p.z - k.z, p.x - k.x) - k.dir);
    const kNear = T.valAt(T.k, s + v * 0.35), kFar = T.valAt(T.k, s + v * 0.8), toGap = ahead(s, T.gap.s0);

    if (wallWant && Math.abs(k.loc.d) > T.halfW(s) - 2.3 && Math.sign(k.loc.d) === wallWant.side) {
      out.steer = wallWant.side; ai.tap -= dt; if (ai.tap < -0.35) ai.tap = 0.12; out.drift = ai.tap > 0; ai.hold = false; return out;
    }
    if (k.driftDir) {
      const rate = diff * 3.4 * k.driftDir;
      out.steer = P.driftWheel(rate) * k.driftDir;
      const done = Math.abs(kNear) < 1 / 80 && Math.abs(kFar) < 1 / 70;
      ai.hold = !(diff * k.driftDir < -0.1 || done || (toGap < 30));
    } else {
      out.steer = clamp(diff * 3.6, -1, 1);
      const want = Math.abs(kNear) > 1 / 58 && k.speed > 18 && ai.skill > 0.15 && toGap > 45 && !wallWant;
      if (want && k.state === 'GROUND' && diff * Math.sign(kNear) > 0.05) ai.hold = true;
      if (ai.hold) { out.steer = Math.sign(kNear) || 1; if (!want) ai.hold = false; }
    }
    out.drift = ai.hold;
    if (k.state === 'AIR' && k.canTrick && k.air > 0.08 && !k.trick) out.drift = ai.skill > 0.3;

    ai.stuck = k.speed < 4 ? ai.stuck + dt : 0;
    if (ai.stuck > 1.2) { out.gas = 0; out.brake = 1; out.steer = -out.steer; if (ai.stuck > 2.2) ai.stuck = 0; }
    return out;
  }

  G.AI = { makeAI, think };
})(typeof window !== 'undefined' ? window : globalThis);
