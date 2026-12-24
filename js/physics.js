// Kart handling. Fixed step, no rendering. Tune the feel in TUNE.
(function (G) {
  'use strict';
  const { clamp, lerp, wrapA } = G.KU, T = G.Track;

  const TUNE = {
    vmax: 31, accel: 21, brake: 38, reverse: 9, coast: 7,
    pearl: 0.004,                             // top speed gained per pearl, up to ten
    offroad: 0.36, torpV: 48,
    steerSlow: 2.1, steerFast: 0.82,          // rad/s of turn at a crawl / at top speed
    driftBase: 0.36, driftIn: 0.8, driftOut: 0.5,   // rad/s of turn in a drift with the wheel straight, what steering in adds, what steering out takes away (more than driftBase, so you can run wide)
    driftMin: 13, driftAngle: 0.24, driftSlide: 0.05, driftSteer: 12,   // speed needed, how far the kart turns in, sideways slide, how quickly it answers the wheel
    tiers: [0.75, 1.75, 3.1], tierBoost: [0.7, 1.3, 2.1],
    boostMul: 1.29, boostAccel: 62,
    soft: { drift1: 1.13, drift2: 1.15, drift3: 1.17, trick: 1.13, jump: 1.09 },   // the boosts you make yourself are gentler
    sure: { pad: 1, tail: 1 },                // the only boosts that hold their speed offroad
    g: 26, hopV: 3.5, jumpMin: 5.2, jumpMax: 10.8, jumpTime: 0.75, jumpNeed: 0.5,   // jumpTime: seconds to a full charge; jumpNeed: share of it you must reach, or letting go does nothing
    jumpBoost: 0.45, chargeSlow: 0.17, chargeDrag: 6, chargeSteer: 0.45, chargeLock: 0.28,   // best landing boost (s), speed lost and how fast while charging, steering while charging, when a charge commits
    trickBoost: 0.85, trickEarly: 0.3,        // ramp trick boost, and how early (s) the press may come
    railCharge: 1.3, wallCharge: 1.7,         // spark build-up compared with a neutral drift
    railMul: 1.13, wallMul: 1.07, wallHold: 1.7, wallMinSpeed: 13,
    glideLift: 7.6, glideG: 11, glideSink: 3.2, glideDive: 9.5, glideFloat: 2, glideTire: 3, glideTurn: 1.15,    // opening kick, pull, how fast you come down, and when (s) the wind starts to give out
    glideV: 1.05, diveV: 1.17, floatV: 0.86,
    climbV: 2, climbTime: 0.5,               // pulling up in a glider: how fast it rises, and for how long (s) per flight before it only floats
    railReach: 1.95, railAbove: 1.1, railBelow: 1, railEntry: 9,   // how near (m) a rail catches you: sideways, from above, from below, and along its start when you drive on
    railTall: 1.8, railThick: 0.95,           // a rail or post is solid to a kart this tall (m), this close to its middle
    draftTime: 1.2, radius: 1.05,
  };

  // Small stat spreads: speed, acceleration, handling, weight.
  const RACERS = [
    { id: 'brine',  name: 'Brine',  blurb: 'Retired salvage diver',  col: 0xe2a13a, acc: 0x1f4e6b, sp: 1.01, ac: 0.94, hn: 0.97, wt: 1.25 },
    { id: 'bibi',   name: 'Bibi',   blurb: 'Axolotl, zero brakes',    col: 0xf58fa8, acc: 0xffffff, sp: 0.985, ac: 1.12, hn: 1.07, wt: 0.8 },
    { id: 'tock',   name: 'Tock',   blurb: 'Harbor clock on leave',   col: 0x2f6f73, acc: 0xf1dfb0, sp: 1.0, ac: 1.0, hn: 1.0, wt: 1.0 },
    { id: 'gasket', name: 'Gasket', blurb: 'Boiler with opinions',    col: 0xc6452f, acc: 0x3a3f47, sp: 1.02, ac: 0.88, hn: 0.94, wt: 1.35 },
    { id: 'fern',   name: 'Fern',   blurb: 'Potted, not planted',     col: 0x5da04c, acc: 0xb8623c, sp: 0.99, ac: 1.08, hn: 1.05, wt: 0.85 },
    { id: 'lumen',  name: 'Lumen',  blurb: 'Lighthouse apprentice',   col: 0xf4efe2, acc: 0xd8433b, sp: 0.995, ac: 1.04, hn: 1.03, wt: 0.9 },
    { id: 'pocket', name: 'Pocket', blurb: 'Pelican courier',         col: 0x6a7fdb, acc: 0xffb347, sp: 1.0, ac: 1.02, hn: 1.01, wt: 0.95 },
    { id: 'grit',   name: 'Grit',   blurb: 'Hermit crab, new shell',  col: 0x8c5aa8, acc: 0xff7a59, sp: 1.01, ac: 0.96, hn: 0.99, wt: 1.1 },
    { id: 'dunmore', name: 'Dunmore', blurb: 'Ferry captain, never late', col: 0x24435c, acc: 0xf4efe2, suit: 0xf0bd2c, sp: 1.015, ac: 0.92, hn: 0.96, wt: 1.3 },
    { id: 'wick',   name: 'Wick',   blurb: 'Deckhand, all elbows',    col: 0xf07f3c, acc: 0x2b3a55, suit: 0x7a3f6d, tall: 1.16, sp: 1.0, ac: 1.03, hn: 1.02, wt: 0.92 },
    { id: 'steep',  name: 'Steep',  blurb: 'Teapot, always boiling',  col: 0x35b4d6, acc: 0xf4efe2, suit: 0x23607a, sp: 1.005, ac: 0.98, hn: 0.98, wt: 1.15 },
    { id: 'flurry', name: 'Flurry', blurb: 'Snow globe, easily shaken', col: 0xb9d84a, acc: 0x4a3f7a, sp: 0.99, ac: 1.06, hn: 1.06, wt: 0.88 },
  ];

  // Kart bodies: price in pearls, and what they do to a racer's stats.
  const BODIES = [
    { id: 'skiff',  name: 'Skiff',    price: 0,   blurb: 'Honest all-rounder',        sp: 1, ac: 1, hn: 1, wt: 1 },
    { id: 'tub',    name: 'Bathtub',  price: 80,  blurb: 'Quick off the line',        sp: .99, ac: 1.12, hn: 1.01, wt: .95 },
    { id: 'crab',   name: 'Crab',     price: 160, blurb: 'Corners like it is sideways', sp: .99, ac: 1.03, hn: 1.07, wt: .95 },
    { id: 'barrel', name: 'Barrel',   price: 260, blurb: 'Shoves everyone aside',     sp: 1.008, ac: .96, hn: .98, wt: 1.4 },
    { id: 'dart',   name: 'Dart',     price: 400, blurb: 'Fastest, if you can hold it', sp: 1.022, ac: .92, hn: .97, wt: .95 },
  ];
  const combine = (r, id) => { const b = BODIES.find(q => q.id === id) || BODIES[0]; return Object.assign({}, r, { body: b.id, sp: r.sp * b.sp, ac: r.ac * b.ac, hn: r.hn * b.hn, wt: r.wt * b.wt }); };

  // How far to steer into (+) or out of (-) a drift to turn at this rate.
  const driftWheel = rate => { const e = rate - TUNE.driftBase; return clamp(e / (e > 0 ? TUNE.driftIn : TUNE.driftOut), -1, 1); };

  function makeKart(racer, slot) {
    // Two-wide staggered grid behind the line. Twelve karts must fit the shortest grid straight (60 m).
    const back = 9 + slot * 4.4, s = T.wrapS(-back), d = slot % 2 ? 4 : -4, p = T.pos(s, d);
    const k = {
      racer, slot, x: p.x, y: p.y, z: p.z, dir: T.headAt(s), speed: 0, vy: 0,
      state: 'GROUND', loc: null, base: 0, steer: 0, slip: 0,
      driftDir: 0, charge: 0, tier: 0, jumpCharge: -1, held: false, hop: false, air: 0,
      trick: false, spin: 0, boostT: 0, boostKind: '', px: 0, pz: 0,
      rail: null, railQ: 0, railUp: 0, railVy: 0, railCool: 0, wall: null, wallH: 0, wallT: 0, wallCool: 0, wallV: 0,
      canTrick: false, trickBuf: 0, jumpPay: 0, pearls: 0, pearlSum: 0, draft: 0, offroad: false, spinT: 0, spinMax: 1.1, grace: 0, lift: 0, railOff: null, bubbleT: 0, torpT: 0, tailT: 0, sureT: 0, glide: false, item: null, itemN: 0, itemRoll: 0, itemAge: 0, item2: null, item2N: 0, roll2: 0, useHeld: false, dist: -back, lap: 0, finished: 0, respawnT: 0, stall: 0, vmul: 1, ev: [], stats: {},
    };
    k.loc = T.locate(k.x, k.z);
    return k;
  }

  // k.remote: driven on another player's computer (see js/replica.js). Only its owner moves it, hits it or reports its events.
  const emit = (k, e) => { if (k.remote) return; k.ev.push(e); k.stats[e] = (k.stats[e] || 0) + 1; };
  function boost(k, t, kind) { if (TUNE.sure[kind]) k.sureT = Math.max(k.sureT, t); if (t > k.boostT) { k.boostT = t; k.boostKind = kind; } emit(k, 'boost'); }
  function endDrift(k, pay) {
    if (pay && k.tier > 0) boost(k, TUNE.tierBoost[k.tier - 1], 'drift' + k.tier);
    k.driftDir = 0; k.charge = 0; k.tier = 0;
  }
  function launch(k, vy, kind) { k.state = 'AIR'; k.vy = vy; k.air = 0; k.hop = kind === 'hop'; k.jumpCharge = -1; k.canTrick = kind === 'jump'; k.glide = false; }
  function doTrick(k) { if (!k.trick) { k.trick = true; k.spin = 1; emit(k, 'trick'); } }

  // Sparks build on walls and rails as they do in a drift. A trick off them pays out on landing.
  function buildSparks(k, dt, mul) {
    k.charge += dt * mul; const t = TUNE.tiers.filter(v => k.charge >= v).length;
    if (t > k.tier) { k.tier = t; emit(k, 'tier' + t); }
  }
  function payLanding(k) {
    const sparks = k.trick && !k.driftDir && k.tier > 0 ? TUNE.tierBoost[k.tier - 1] : 0, t = Math.max(k.trick ? TUNE.trickBoost : 0, k.jumpPay, sparks);
    if (t > 0) boost(k, t, sparks === t ? 'drift' + k.tier : k.trick ? 'trick' : 'jump');
    k.trick = false; k.jumpPay = 0; if (!k.driftDir) { k.charge = 0; k.tier = 0; }
  }

  function respawn(k) {
    k.state = 'RESPAWN'; k.respawnT = 1.5; endDrift(k, false);
    k.speed = 0; k.vy = 0; k.boostT = 0; k.px = k.pz = 0; k.rail = k.wall = null; k.trick = false; k.jumpPay = 0; k.jumpCharge = -1; k.glide = false; k.sureT = 0;
    emit(k, 'fall');
  }

  function accelerate(k, inp, dt, mul) {
    const r = k.racer; let top = TUNE.vmax * r.sp * k.vmul * mul * (1 + TUNE.pearl * k.pearls);
    const sure = k.sureT > 0, off = k.offroad && !sure;
    if (off) top *= TUNE.offroad;
    if (k.jumpCharge > 0 && k.state === 'GROUND') {      // crouching for a jump scrubs speed off
      top *= 1 - TUNE.chargeSlow * Math.min(1, k.jumpCharge * 2.5); if (k.speed > top) k.speed += (top - k.speed) * (1 - Math.exp(-TUNE.chargeDrag * dt));
    }
    if (sure || (k.boostT > 0 && !off)) {
      top *= sure ? TUNE.boostMul : TUNE.soft[k.boostKind] || TUNE.boostMul;
      if (k.speed < top) k.speed = Math.min(top, k.speed + TUNE.boostAccel * dt);
    } else if (k.stall > 0) { k.stall -= dt; k.speed *= Math.exp(-3 * dt); return; }
    if (inp.brake && !inp.gas) {
      k.speed = k.speed > 0.2 ? Math.max(0, k.speed - TUNE.brake * dt) : Math.max(-TUNE.reverse, k.speed - 14 * dt);
    } else if (inp.gas) {
      if (k.speed < top) k.speed += TUNE.accel * r.ac * (1 - Math.pow(clamp(k.speed / top, 0, 1), 1.7) * 0.93) * dt;
      else k.speed += (top - k.speed) * (1 - Math.exp(-(off ? 5 : 1.6) * dt));
    } else k.speed -= Math.sign(k.speed) * Math.min(Math.abs(k.speed), TUNE.coast * dt);
  }

  function trackDist(k, ns, os) {
    let q = ns - os; if (q < -T.L / 2) q += T.L; else if (q > T.L / 2) q -= T.L;
    k.dist += q;
  }

  function tryRail(k, grounded) {
    if (k.railCool > 0 || k.speed < 7 || k.loc.cut) return false;
    for (const r of T.rails) {
      let a = k.loc.s - r.s0; if (a < -T.L / 2) a += T.L; if (a > T.L / 2) a -= T.L;
      let span = r.s1 - r.s0; if (span < 0) span += T.L;
      if (a < -4 || a > span + 2) continue;
      const lim = grounded ? TUNE.railEntry : r.len - 3; let bq = -1, bd = TUNE.railReach ** 2;
      for (let i = 0; i <= lim; i++) { const p = r.pts[i], q = (p.x - k.x) ** 2 + (p.z - k.z) ** 2; if (q < bd) { bd = q; bq = i; } }
      if (bq < 0) continue;
      const p = r.at(bq), dy = k.y - p.y;
      if (!grounded && (dy < -TUNE.railBelow || dy > TUNE.railAbove || k.vy > 3)) continue;
      if (Math.cos(wrapA(p.h - k.dir)) < (grounded ? 0.5 : 0.35)) continue;
      if (k.driftDir) endDrift(k, true);
      k.railOff = { x: k.x - p.x, y: Math.max(0, dy - 0.14), z: k.z - p.z };      // slide onto it, not jump
      k.state = 'RAIL'; k.rail = r; k.railQ = bq; k.railUp = 0; k.railVy = 0; k.hop = false; k.glide = false; k.jumpCharge = -1;
      payLanding(k); k.charge = 0; k.tier = 0;
      emit(k, 'rail');
      return true;
    }
    return false;
  }

  function stepRail(k, inp, press, dt) {
    accelerate(k, { gas: 1 }, dt, TUNE.railMul);
    k.speed = Math.max(k.speed, 16);
    k.railQ += k.speed * dt;
    const r = k.rail, p = r.at(k.railQ);
    k.dir += wrapA(p.h - k.dir) * Math.min(1, 14 * dt);
    if (k.railUp > 0 || k.railVy > 0) {
      k.railVy -= TUNE.g * dt; k.railUp += k.railVy * dt;
      if (k.railUp <= 0) { k.railUp = 0; k.railVy = 0; payLanding(k); emit(k, 'clank'); }
    } else buildSparks(k, dt, TUNE.railCharge);
    const o = k.railOff, f = Math.exp(-13 * dt); o.x *= f; o.y *= f; o.z *= f; k.x = p.x + o.x; k.z = p.z + o.z; k.y = p.y + 0.14 + o.y + k.railUp;
    if (press && k.railUp === 0) {
      if (Math.abs(inp.steer) > 0.35) {          // leap off to the side
        k.dir = p.h + Math.sign(inp.steer) * 0.34; k.state = 'AIR'; k.rail = null; k.railCool = 0.55;
        launch(k, 6.6, 'jump'); k.trick = false; doTrick(k); emit(k, 'jump'); return;
      }
      k.railVy = 6; k.railUp = 0.001; k.trick = false; doTrick(k); emit(k, 'jump');
    }
    if (k.railQ >= r.len) {
      k.rail = null; k.railCool = 0.5;          // tap in the air to cash in the sparks
      launch(k, Math.max(2.5, p.slope * k.speed + 5), 'jump');
    }
  }

  // Rails and their posts are solid. You pass under a high one, and slip past where one meets the barrier rather than get stuck.
  function railBlock(k) {
    if (k.railCool > 0 || k.loc.cut) return;
    for (const r of T.rails) {
      let a = k.loc.s - r.s0; if (a < -T.L / 2) a += T.L; if (a > T.L / 2) a -= T.L; let span = r.s1 - r.s0; if (span < 0) span += T.L; if (a < -3 || a > span + 3) continue;
      let bx = 0, bz = 0, bd = TUNE.railThick ** 2;
      for (let i = 0; i < r.len; i++) {
        const p = r.pts[i], n = r.pts[i + 1], ex = n.x - p.x, ez = n.z - p.z; if (Math.abs(p.x - k.x) > 3 || Math.abs(p.z - k.z) > 3) continue;
        const t = clamp(((k.x - p.x) * ex + (k.z - p.z) * ez) / (ex * ex + ez * ez || 1), 0, 1), x = p.x + ex * t, z = p.z + ez * t, up = lerp(p.y, n.y, t) - k.y, q = (k.x - x) ** 2 + (k.z - z) ** 2;
        if (up > 0.35 && up < TUNE.railTall && q < bd) { bd = q; bx = x; bz = z; }
      }
      for (const p of r.posts) { const q = (k.x - p.x) ** 2 + (k.z - p.z) ** 2; if (q < bd && p.y > k.y + 0.35) { bd = q; bx = p.x; bz = p.z; } }
      if (bd >= TUNE.railThick ** 2) continue;
      const m = Math.sqrt(bd), c = Math.cos(k.dir), s = Math.sin(k.dir), nx = m > .01 ? (k.x - bx) / m : -s, nz = m > .01 ? (k.z - bz) / m : c, x = bx + nx * TUNE.railThick, z = bz + nz * TUNE.railThick, l = T.locate(x, z, k.loc.i);
      if (Math.abs(l.d) > T.lim(l) - 0.95 && !T.open(l)) continue;
      const into = -(c * nx + s * nz) * Math.sign(k.speed || 1); k.x = x; k.z = z; k.loc = l;
      if (into > 0) {
        const f = Math.cos(k.dir - l.h) > 0 ? .7 : -.7, e = (c + f * Math.cos(l.h)) * -nz + (s + f * Math.sin(l.h)) * nx > 0 ? 1 : -1;      // which way along it: where you were going, but rather down the road
        if (into > 0.12) { emit(k, 'bump'); k.px += nx * into * 7; k.pz += nz * into * 7; }
        k.speed *= 1 - 0.5 * into; if (into > 0.45) endDrift(k, false);
        if (k.speed > 0) k.dir = Math.atan2(nz, nx) + e * (Math.PI / 2 - 0.03);
      }
    }
  }

  function tryWall(k, side) {
    const q = T.wallOf(k.loc, side);
    if (!q || k.wallCool > 0 || k.speed < TUNE.wallMinSpeed) return false;
    const h = k.y - T.base(k.loc.s, k.loc.d);
    if (h > q.H - 0.8 || Math.cos(wrapA(k.dir - k.loc.h)) < 0.35) return false;
    if (k.driftDir) endDrift(k, true);
    k.state = 'WALL'; k.wall = q; k.wallH = Math.max(0.5, h); k.wallV = Math.max(3.5, k.vy * 0.5 + 3); k.wallT = 0; k.hop = false; k.glide = false; k.jumpCharge = -1;
    payLanding(k); k.charge = 0; k.tier = 0;
    emit(k, 'wall');
    return true;
  }

  function stepWall(k, inp, press, dt) {
    accelerate(k, inp, dt, TUNE.wallMul);
    const q = k.wall, side = q.side;
    k.wallT += dt; buildSparks(k, dt, TUNE.wallCharge);
    const sag = Math.max(0, k.wallT - TUNE.wallHold) * 3.2 + (k.speed < TUNE.wallMinSpeed ? 7 : 0);
    k.wallV += (inp.steer * side * 6.5 - sag - k.wallV) * Math.min(1, 6 * dt);     // steering into the wall climbs
    k.wallH = Math.min(q.H - 1, k.wallH + k.wallV * dt);
    const d = side * (T.halfW(k.loc.s) - 0.35), curve = 1 - d * T.valAt(T.k, k.loc.s);
    const ns = k.loc.s + k.speed * dt / curve, w = T.wrapS(ns), p = T.pos(w, side * (T.halfW(w) - 0.35), k.wallH);
    k.x = p.x; k.y = p.y; k.z = p.z; k.dir = T.headAt(w);
    for (const pad of T.wallPads) if (pad.side === side && Math.abs(w - pad.s) < pad.len / 2 && Math.abs(k.wallH - pad.h) < pad.hw && k.sureT < 0.9) boost(k, 1.1, 'pad');
    if (press) {
      k.dir -= side * 0.3; k.wall = null; k.wallCool = 0.6; k.trick = false;
      launch(k, 6.4, 'jump'); doTrick(k); emit(k, 'jump');
    } else if (ns > q.s1) {
      k.wall = null; k.wallCool = 0.5; k.trick = false; k.dir -= side * 0.12; launch(k, 4.2, 'jump');
    } else if (k.wallH <= 0.15) { k.wall = null; k.wallCool = 0.35; k.dir -= side * 0.08; launch(k, 0, 'drop'); }
  }

  // Torpedo: runs down the road on its own, ignoring steering, sand and the gap.
  function stepTorp(k, dt) {
    if (k.state !== 'TORP') { endDrift(k, false); k.rail = k.wall = null; k.trick = false; k.jumpPay = 0; k.jumpCharge = -1; k.spinT = 0; k.glide = false; k.state = 'TORP'; }
    k.torpT -= dt; k.steer *= Math.exp(-6 * dt); k.slip *= Math.exp(-6 * dt); k.px = k.pz = 0; k.offroad = false;
    k.speed += (TUNE.torpV - k.speed) * (1 - Math.exp(-4 * dt));
    const c = k.loc.cut;
    if (c && k.loc.u + 2 < c.len) {      // on a side path: follow it out
      const q = c.at(k.loc.u + k.speed * dt, k.loc.d * Math.exp(-3 * dt), .45), was = k.loc.s; k.x = q.x; k.z = q.z; k.y += (q.y - k.y) * (1 - Math.exp(-12 * dt)); k.dir += wrapA(q.h - k.dir) * Math.min(1, 10 * dt);
      k.loc = T.locate(k.x, k.z, k.loc.i); trackDist(k, k.loc.s, was); if (k.torpT <= 0) { k.torpT = 0; k.speed = 38; launch(k, 1, 'drop'); boost(k, 0.7, 'torp'); } return;
    }
    const os = k.loc.s, line = clamp(T.valAt(T.k, os + 14) * 180, -1, 1) * 3.5, d = k.loc.d + (line - k.loc.d) * (1 - Math.exp(-2.2 * dt));
    const ns = T.wrapS(os + k.speed * dt / Math.max(0.35, 1 - d * T.valAt(T.k, os))), p = T.pos(ns, d, T.rampH(ns, d) + 0.45);
    k.x = p.x; k.z = p.z; k.y += (p.y - k.y) * (1 - Math.exp(-12 * dt)); k.dir += wrapA(T.headAt(ns) - k.dir) * Math.min(1, 10 * dt);
    k.loc = T.locate(k.x, k.z, k.loc.i); trackDist(k, k.loc.s, os);
    if (k.torpT <= 0 && T.inGap(T.wrapS(k.loc.s + 4)) || T.inGap(k.loc.s)) k.torpT = Math.max(k.torpT, 0.05);
    if (k.torpT <= 0) { k.torpT = 0; k.speed = 38; launch(k, 1, 'drop'); boost(k, 0.7, 'torp'); }
  }

  function stepKart(k, inp, dt) {
    if (k.spinT > 0) { k.spinT -= dt; k.speed *= Math.exp(-0.9 * dt); inp = { steer: 0, gas: 0, brake: 0, drift: false }; }
    const press = inp.drift && !k.held, release = !inp.drift && k.held;
    k.held = !!inp.drift;
    k.railCool -= dt; k.wallCool -= dt; k.boostT = Math.max(0, k.boostT - dt); k.sureT = Math.max(0, k.sureT - dt); k.spin = Math.max(0, k.spin - dt / 0.55);
    k.steer += (inp.steer - k.steer) * (1 - Math.exp(-(k.driftDir ? TUNE.driftSteer : 13) * dt));

    k.tailT = Math.max(0, k.tailT - dt);
    if (k.torpT > 0 && k.state !== 'RESPAWN') { stepTorp(k, dt); return; }
    if (k.state === 'RESPAWN') {
      k.torpT = 0; k.respawnT -= dt;
      if (k.respawnT <= 0) {
        let s = k.loc.s; if (s > T.gap.s0 - 34 && s < T.gap.s1 + 6) s = T.gap.s1 + 8;
        const p = T.pos(s, 0, 1.6); k.x = p.x; k.y = p.y; k.z = p.z; k.dir = T.headAt(s);
        trackDist(k, s, k.loc.s); k.loc = T.locate(k.x, k.z); k.speed = 8; launch(k, 0, 'jump'); boost(k, 0.5, 'start');
      }
      return;
    }

    const os = k.loc.s;
    if (k.state === 'RAIL') stepRail(k, inp, press, dt);
    else if (k.state === 'WALL') stepWall(k, inp, press, dt);
    else {
      const ground = k.state === 'GROUND';
      // Drift button: hop, then drift if steering, or crouch for a charge jump if going straight.
      if (ground) {
        k.trickBuf = Math.max(0, k.trickBuf - dt);
        const lip = press && !k.loc.cut && T.ramps.some(r => { const a = r.s1 - k.loc.s; return a > 0 && a < k.speed * TUNE.trickEarly && Math.abs(k.loc.d - r.d) < r.hw; });
        if (lip) k.trickBuf = TUNE.trickEarly + 0.1;
        else if (press) { launch(k, TUNE.hopV, 'hop'); emit(k, 'hop'); }
        else if (k.driftDir) {
          if (!inp.drift) endDrift(k, true);
          else if (k.speed < TUNE.driftMin * 0.7 || (inp.brake && !inp.gas)) endDrift(k, false);
          else if (!k.offroad || k.sureT > 0) {
            k.charge += dt * (1 + 0.45 * clamp(k.steer * k.driftDir, -0.6, 1));
            const t = TUNE.tiers.filter(v => k.charge >= v).length;
            if (t > k.tier) { k.tier = t; emit(k, 'tier' + t); }
          }
        } else if (inp.drift) {
          if (Math.abs(inp.steer) > 0.4 && k.speed > TUNE.driftMin && k.jumpCharge < TUNE.chargeLock) { k.driftDir = Math.sign(inp.steer); k.charge = 0; k.tier = 0; k.jumpCharge = -1; emit(k, 'drift'); }
          else k.jumpCharge = Math.min(1, Math.max(0, k.jumpCharge) + dt / TUNE.jumpTime);
        } else if (release && k.jumpCharge >= TUNE.jumpNeed) {
          const c = k.jumpCharge; launch(k, lerp(TUNE.jumpMin, TUNE.jumpMax, c), 'charge'); emit(k, 'jump');
          k.jumpPay = TUNE.jumpBoost * clamp((c - TUNE.jumpNeed) / (1 - TUNE.jumpNeed), 0, 1); if (c > 0.6) k.spin = 1;
          k.px -= Math.sin(k.dir) * inp.steer * 7; k.pz += Math.cos(k.dir) * inp.steer * 7; k.dir += inp.steer * 0.12;   // lean the jump
        } else k.jumpCharge = -1;
      } else {
        k.air += dt;
        if (press && k.air > 0.04 && k.canTrick) doTrick(k);
        if (k.driftDir && !inp.drift) endDrift(k, true);
      }

      // Turning
      const v = Math.abs(k.speed), sf = clamp(v / 7, 0, 1);
      if (k.driftDir) {
        const into = clamp(k.steer * k.driftDir, -1, 1);
        k.dir += k.driftDir * (TUNE.driftBase + (into > 0 ? TUNE.driftIn : TUNE.driftOut) * into) * k.racer.hn * dt * (k.state === 'AIR' ? 0.55 : 1);
      } else {
        const rate = lerp(TUNE.steerSlow, TUNE.steerFast, clamp(v / TUNE.vmax, 0, 1)) * k.racer.hn;
        k.dir += k.steer * rate * sf * Math.sign(k.speed || 1) * dt * (k.glide ? TUNE.glideTurn : k.state === 'AIR' && !k.hop ? 0.6 : k.jumpCharge > TUNE.chargeLock ? TUNE.chargeSteer : 1);
      }
      const slipTo = k.driftDir ? k.driftDir * (TUNE.driftAngle + 0.16 * k.steer * k.driftDir) : k.steer * 0.07 * sf;
      k.slip += (slipTo - k.slip) * (1 - Math.exp(-(k.driftDir ? 8 : 10) * dt));

      if (k.state === 'GROUND') {
        accelerate(k, inp, dt, 1);
        const gr = T.grade(k.loc);
        k.speed -= gr * Math.cos(k.dir - k.loc.h) * 9 * dt;
      } else if (k.glide) {
        const top = TUNE.vmax * k.racer.sp * k.vmul * (1 + TUNE.pearl * k.pearls) * (k.boostT > 0 ? 1.2 : inp.brake ? TUNE.floatV : inp.drift ? TUNE.diveV : TUNE.glideV); k.speed += (top - k.speed) * (1 - Math.exp(-1.3 * dt));
      } else k.speed *= Math.exp(-0.05 * dt);

      const decay = Math.exp(-4.5 * dt); k.px *= decay; k.pz *= decay;
      // A drift carries a little sideways, more so just after it starts.
      const out = k.driftDir ? -k.driftDir * k.speed * TUNE.driftSlide * Math.exp(-k.charge * 1.5) : 0;
      k.x += (Math.cos(k.dir) * k.speed - Math.sin(k.dir) * out + k.px) * dt;
      k.z += (Math.sin(k.dir) * k.speed + Math.cos(k.dir) * out + k.pz) * dt;
      k.loc = T.locate(k.x, k.z, k.loc.i);

      // Edges
      const side = k.loc.d < 0 ? -1 : 1, base = T.under(k.loc), lim = T.lim(k.loc) - 0.95;
      const wall = T.wallOf(k.loc, side), top = wall ? wall.H : 1.0;
      if (k.glide && Math.abs(k.loc.d) > lim - 1) { const p = 16 * dt * side; k.px += Math.sin(k.loc.h) * p; k.pz -= Math.cos(k.loc.h) * p; }      // the wind nudges gliders back over the road
      if (Math.abs(k.loc.d) > lim && !T.open(k.loc) && k.y - base < top && k.y - base > -1 && Math.abs(k.loc.d) < lim + 2.6) {
        const rel = wrapA(k.dir - k.loc.h), into = Math.sin(rel) * side;
        if (wall && k.state === 'AIR' && into > -0.02 && tryWall(k, side)) { k.base = base; }
        else {
          const over = Math.abs(k.loc.d) - lim, hd = k.loc.h;
          k.x += Math.sin(hd) * over * side; k.z -= Math.cos(hd) * over * side;
          if (into > 0) {
            const along = Math.cos(rel) >= 0 ? hd : hd + Math.PI;
            if (into > 0.12) { emit(k, 'bump'); k.px += Math.sin(hd) * side * into * 9; k.pz -= Math.cos(hd) * side * into * 9; }
            k.speed *= 1 - 0.55 * into; if (into > 0.45) endDrift(k, false);
            k.dir = along - (Math.cos(rel) >= 0 ? 1 : -1) * side * 0.03;
          }
          k.loc = T.locate(k.x, k.z, k.loc.i);
        }
      }

      if (k.state === 'GROUND' || k.state === 'AIR') {
        const gy = T.floor(k.loc); k.offroad = T.sandy(k.loc);
        if (k.state === 'GROUND') {
          if (gy == null || gy < k.y - 0.45) { const vy = clamp(k.climb || 0, -4, 8), buf = k.trickBuf > 0, fly = gy != null && gy > k.y - 0.45 ? false : !k.loc.cut && T.ramps.some(r => r.glide && Math.abs(k.loc.s - r.s1) < 3.5 && Math.abs(k.loc.d - r.d) < r.hw + .8); launch(k, vy, 'jump'); k.trickBuf = 0; if (fly) { k.glide = true; k.vy = Math.max(vy, TUNE.glideLift); k.lift = TUNE.climbTime; emit(k, 'glide'); } if (buf) doTrick(k); }
          else { k.climb = lerp(k.climb || 0, (gy - k.y) / dt, 0.25); k.y = gy; if (k.railCool <= 0) tryRail(k, true); }
        } else {
          if (k.glide) { const up = inp.brake && k.lift > 0; if (up && k.vy <= TUNE.climbV + 0.01) k.lift -= dt; const to = up ? TUNE.climbV : -(inp.brake ? TUNE.glideFloat : inp.drift ? TUNE.glideDive : TUNE.glideSink) - Math.max(0, k.air - TUNE.glideTire) * 1.6; k.vy = k.vy > to ? Math.max(to, k.vy - (inp.drift ? 26 : TUNE.glideG) * dt) : Math.min(to, k.vy + 14 * dt); } else k.vy -= TUNE.g * dt;
          k.y += k.vy * dt;
          if (!tryRail(k, false) && gy != null && k.y <= gy && k.y > gy - 2.2 && k.vy <= 3) {
            const hard = k.vy < -5; k.y = gy; k.vy = 0; k.climb = 0; k.state = 'GROUND'; k.hop = false; if (k.glide) { k.glide = false; k.held = !!inp.drift; }
            payLanding(k);
            emit(k, hard ? 'land' : 'touch');
          } else if (k.state === 'AIR' && k.y < (k.loc.cut ? base : T.valAt(T.y, k.loc.s)) - 4.5) { respawn(k); return; }
        }
        if (k.state !== 'RAIL') railBlock(k);
        if (k.state === 'GROUND' && k.loc.cut) { for (const p of k.loc.cut.pads) if (Math.abs(k.loc.u - p.u) < p.len / 2 && Math.abs(k.loc.d - p.d) < p.hw + 0.5 && k.sureT < 0.9) boost(k, 1.15, 'pad'); }
        else if (k.state === 'GROUND') for (const p of T.pads) if (Math.abs(k.loc.s - p.s) < p.len / 2 && Math.abs(k.loc.d - p.d) < p.hw + 0.5 && k.sureT < 0.9) boost(k, 1.15, 'pad');
      }
    }
    if (k.state === 'RAIL' || k.state === 'WALL') { k.loc = T.locate(k.x, k.z, k.loc.i); k.offroad = false; k.slip *= Math.exp(-10 * dt); }
    trackDist(k, k.loc.s, os);
  }

  function interact(karts, dt) {
    for (let i = 0; i < karts.length; i++) {
      const a = karts[i];
      if (a.state === 'RESPAWN') continue;
      let drafting = false;
      for (let j = 0; j < karts.length; j++) {
        if (i === j) continue;
        const b = karts[j]; if (b.state === 'RESPAWN') continue;
        const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz;
        if (q < 340 && q > 9 && a.speed > 22 && b.speed > 18 && Math.abs(b.y - a.y) < 3) {
          const f = dx * Math.cos(a.dir) + dz * Math.sin(a.dir), l = Math.abs(-dx * Math.sin(a.dir) + dz * Math.cos(a.dir));
          if (f > 3 && l < 1.7) drafting = true;
        }
        const R = TUNE.radius * 2;
        if (j > i && q < R * R && Math.abs(a.y - b.y) < 1.5) {
          const m = Math.sqrt(q) || 0.01, nx = dx / m, nz = dz / m, pen = R - m, wa = a.racer.wt, wb = b.racer.wt, ta = wb / (wa + wb), tb = 1 - ta;
          const free = k => !k.remote && (k.state === 'GROUND' || k.state === 'AIR');
          if (free(a)) { a.x -= nx * pen * ta; a.z -= nz * pen * ta; a.px -= nx * 5 * ta; a.pz -= nz * 5 * ta; }
          if (free(b)) { b.x += nx * pen * tb; b.z += nz * pen * tb; b.px += nx * 5 * tb; b.pz += nz * 5 * tb; }
          if (pen > 0.04) { emit(a, 'knock'); if (a.remote) emit(b, 'knock'); }
        }
        // Wall riders are pinned to the surface, so they shuffle up, down or back instead.
        if (j > i && a.state === 'WALL' && a.wall === b.wall && q < 7 && Math.abs(a.wallH - b.wallH) < 2.1) {
          const hi = a.wallH >= b.wallH ? a : b, lo = hi === a ? b : a, back = a.dist < b.dist ? a : b;
          if (!hi.remote) hi.wallH = Math.min(hi.wall.H - 1, hi.wallH + 4 * dt); if (!lo.remote) lo.wallH = Math.max(0.5, lo.wallH - 4 * dt); if (!back.remote) back.speed -= 9 * dt;
        }
      }
      if (a.remote) continue;
      if (drafting) { a.draft += dt; if (a.draft > TUNE.draftTime) { a.draft = 0; boost(a, 0.9, 'draft'); emit(a, 'draft'); } }
      else a.draft = Math.max(0, a.draft - dt * 2);
    }
  }

  G.Phys = { TUNE, RACERS, BODIES, combine, driftWheel, makeKart, stepKart, interact, boost };
})(typeof window !== 'undefined' ? window : globalThis);
