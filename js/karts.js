// Kart and driver models, built from primitives. Local axes: +x forward, +y up, +z right.
(function (G) {
  'use strict';
  const TH = G.THREE, TAU = Math.PI * 2;
  const M = (c, o) => new TH.MeshStandardMaterial(Object.assign({ color: c, roughness: .5 }, o));
  const mesh = (g, m, x, y, z, p) => { const o = new TH.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; if (p) p.add(o); return o; };
  const sph = (r, a, b) => new TH.SphereGeometry(r, a || 18, b || 14), cyl = (a, b, h, n) => new TH.CylinderGeometry(a, b, h, n || 16), box = (a, b, c) => new TH.BoxGeometry(a, b, c);

  function pod(len, w, h) {                        // boat-hull body: rounded in plan, tapered to the nose
    const s = new TH.Shape(); s.moveTo(-len * .5, -w * .42); s.quadraticCurveTo(0, -w * .62, len * .5, -w * .16); s.quadraticCurveTo(len * .58, 0, len * .5, w * .16); s.quadraticCurveTo(0, w * .62, -len * .5, w * .42); s.closePath();
    const g = new TH.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 3, curveSegments: 10 }); g.rotateX(-Math.PI / 2); return g;
  }

  const V3 = (x, y, z) => new TH.Vector3(x, y, z);
  const dark = M(0x1c2530), white = M(0xffffff), black = M(0x10161d, { roughness: .25 }), steel = M(0xc4ccd2, { metalness: .6, roughness: .3 });
  const eyes = (h, x, y, z, r, p) => { for (const e of [-1, 1]) { mesh(sph(r), white, x, y, e * z, h); mesh(sph(r * .58), black, x + r * .62, y, e * z * (p || .96), h); } };

  // Each driver's head sits in a group at neck height.
  const HEADS = {
    brine(h, c, a) {
      const br = M(0xc98a3a, { metalness: .65, roughness: .32 }); mesh(sph(.44, 22, 18), br, 0, .36, 0, h);
      const port = (ry) => { const g = new TH.Group(); g.rotation.y = ry; g.position.y = .36; mesh(cyl(.25, .25, .1, 18).rotateZ(Math.PI / 2), br, .4, 0, 0, g); mesh(cyl(.19, .19, .12, 18).rotateZ(Math.PI / 2), M(0x9fe8ff, { emissive: 0x2a7f95, emissiveIntensity: .5, roughness: .1 }), .41, 0, 0, g); h.add(g); };
      port(0); port(1.45); port(-1.45); mesh(new TH.TorusGeometry(.33, .07, 8, 20).rotateX(Math.PI / 2), br, 0, 0, 0, h); mesh(cyl(.05, .05, .2), br, 0, .86, 0, h);
    },
    bibi(h, c) {
      const m = M(c), f = M(0xe0486e); mesh(sph(.42, 20, 16).scale(1, .82, 1.15), m, .02, .32, 0, h); for (const e of [-1, 1]) { for (let i = 0; i < 3; i++) { const g = mesh(new TH.ConeGeometry(.09, .5, 7), f, -.12 - i * .04, .42 + (i - 1) * .16, e * .58, h); g.rotation.x = e * (1.35 - i * .38); } mesh(sph(.07), black, .37, .4, e * .27, h); mesh(sph(.06), f, .36, .24, e * .33, h); }
      mesh(box(.03, .03, .2), black, .43, .24, 0, h);
    },
    tock(h, c, a) {
      const br = M(0xd9a441, { metalness: .5, roughness: .35 }); mesh(cyl(.44, .44, .34, 26).rotateZ(Math.PI / 2), M(c), 0, .4, 0, h); mesh(new TH.TorusGeometry(.42, .06, 8, 28).rotateY(Math.PI / 2), br, .17, .4, 0, h); mesh(cyl(.38, .38, .02, 26).rotateZ(Math.PI / 2), M(a), .18, .4, 0, h);
      const n = mesh(box(.02, .26, .045), black, .2, .5, .03, h); n.rotation.x = .2; const n2 = mesh(box(.02, .2, .045), black, .2, .4, -.1, h); n2.rotation.x = -1.2; for (const e of [-1, 1]) { mesh(sph(.06), black, .2, .34, e * .17, h); mesh(sph(.15, 12, 8), br, -.02, .86, e * .22, h); }
    },
    gasket(h, c, a) {
      const m = M(c, { metalness: .3 }), d = M(a, { metalness: .5 }); mesh(cyl(.38, .42, .62, 18), m, 0, .33, 0, h); mesh(cyl(.42, .42, .07, 18), d, 0, .62, 0, h); mesh(box(.1, .2, .52), d, .37, .4, 0, h);
      for (const e of [-1, 1]) mesh(sph(.085), new TH.MeshBasicMaterial({ color: 0xffc04d }), .43, .4, e * .14, h); mesh(cyl(.09, .11, .42, 10), d, -.1, .86, .12, h); mesh(cyl(.13, .09, .1, 10), d, -.1, 1.08, .12, h);
    },
    fern(h, c, a) {
      mesh(cyl(.42, .3, .5, 16), M(a), 0, .26, 0, h); mesh(cyl(.47, .47, .12, 16), M(a), 0, .5, 0, h); eyes(h, .34, .32, .15, .1); const lf = M(c, { side: TH.DoubleSide, flatShading: true });
      for (let i = 0; i < 9; i++) { const g = new TH.Group(); g.position.y = .54; g.rotation.y = i * TAU / 9; const l = mesh(new TH.ConeGeometry(.12, .72, 5), lf, .2, .28, 0, g); l.rotation.z = -.55 - (i % 3) * .25; h.add(g); }
    },
    lumen(h, c, a) {
      mesh(cyl(.32, .36, .16, 14), M(a), 0, .06, 0, h); mesh(cyl(.3, .3, .44, 14), new TH.MeshStandardMaterial({ color: 0xfff1b8, emissive: 0xffc24a, emissiveIntensity: .75 }), 0, .36, 0, h); for (let i = 0; i < 6; i++) mesh(cyl(.025, .025, .46, 6), M(a), Math.cos(i * TAU / 6 + .5) * .32, .36, Math.sin(i * TAU / 6 + .5) * .32, h);
      mesh(new TH.ConeGeometry(.45, .36, 14), M(a), 0, .76, 0, h); for (const e of [-1, 1]) mesh(sph(.065), black, .3, .4, e * .13, h);
    },
    pocket(h, c, a) {
      mesh(sph(.34, 18, 14), M(0xfdf6e8), 0, .42, 0, h); const u = mesh(new TH.ConeGeometry(.15, .95, 10).scale(1, 1, 1.2), M(a), .62, .4, 0, h); u.rotation.z = -Math.PI / 2 - .1; mesh(sph(.24, 14, 10).scale(1.6, .75, .85), M(0xf08a4b), .46, .22, 0, h); eyes(h, .2, .56, .2, .1);
      const hat = mesh(cyl(.27, .33, .18, 16), M(c), -.04, .76, 0, h); hat.rotation.z = .12; mesh(box(.26, .04, .42), M(c), .24, .69, 0, h);
    },
    grit(h, c, a) {
      const sh = M(c, { flatShading: true }); for (let i = 0; i < 4; i++) mesh(sph(.44 - i * .09, 12, 9), sh, -.18 - i * .1, .34 + i * .2, 0, h); mesh(sph(.28, 14, 10), M(a), .16, .16, 0, h);
      for (const e of [-1, 1]) { const st = mesh(cyl(.035, .035, .34, 6), M(a), .3, .42, e * .14, h); st.rotation.z = -.3; mesh(sph(.1), white, .36, .6, e * .14, h); mesh(sph(.06), black, .43, .61, e * .14, h); }
    },
  };

  // Two people: a stout captain in yellow oilskins, and a lanky deckhand in a bobble hat.
  HEADS.dunmore = h => {
    const skin = M(0xc98d6a), white2 = M(0xf6f3ea, { roughness: 1 }), oil = M(0xf0bd2c, { roughness: .35 });
    mesh(sph(.37, 18, 14), skin, 0, .36, 0, h); mesh(sph(.36, 14, 10).scale(.8, 1.15, 1), white2, .14, .1, 0, h); mesh(sph(.09), M(0xb87455), .38, .36, 0, h); for (const e of [-1, 1]) { mesh(sph(.05), black, .33, .46, e * .13, h); mesh(box(.05, .05, .14), white2, .35, .56, e * .14, h); }
    mesh(sph(.39, 18, 10, 0).scale(1, .75, 1), oil, -.03, .58, 0, h); const br = mesh(cyl(.42, .58, .08, 20), oil, -.1, .56, 0, h); br.rotation.z = .2;
  };
  HEADS.wick = h => {
    const skin = M(0x8d5b3f), knit = M(0x2fa79b, { roughness: 1 }); mesh(sph(.31, 18, 14).scale(1, 1.2, .95), skin, 0, .4, 0, h); mesh(new TH.ConeGeometry(.07, .24, 8).rotateZ(-Math.PI / 2), skin, .38, .38, 0, h); eyes(h, .2, .47, .12, .085);
    mesh(cyl(.33, .33, .16, 16), M(0xf3d27f, { roughness: 1 }), 0, .66, 0, h); mesh(sph(.31, 16, 10), knit, 0, .74, 0, h); mesh(sph(.12, 10, 8), M(0xf3d27f, { roughness: 1 }), -.04, 1.1, 0, h); mesh(new TH.TorusGeometry(.24, .09, 8, 18).rotateX(Math.PI / 2), M(0xf3d27f, { roughness: 1 }), 0, .02, 0, h); const tail = mesh(box(.5, .06, .16), M(0xf3d27f, { roughness: 1 }), -.42, .06, .12, h); tail.rotation.z = -.2;
  };

  // A glazed teapot, and a snow globe with a fir tree inside.
  HEADS.steep = (h, c, a) => {
    const m = M(c, { roughness: .18 }), t = M(a, { roughness: .25 }); mesh(sph(.42, 22, 16).scale(1, .86, 1), m, 0, .36, 0, h); mesh(cyl(.3, .34, .08, 20), t, 0, .02, 0, h); mesh(sph(.27, 18, 8).scale(1, .5, 1), t, 0, .68, 0, h); mesh(sph(.08), M(0xd9a441, { metalness: .5, roughness: .3 }), 0, .86, 0, h);
    const sp = mesh(cyl(.06, .13, .5, 12), m, .5, .5, 0, h); sp.rotation.z = -.75; mesh(new TH.TorusGeometry(.21, .05, 8, 20), t, -.46, .4, 0, h); eyes(h, .3, .46, .17, .095);
  };
  HEADS.flurry = (h, c, a) => {
    mesh(cyl(.33, .4, .2, 20), M(a), 0, .08, 0, h); mesh(cyl(.36, .36, .06, 20), M(0xd9a441, { metalness: .5, roughness: .3 }), 0, .2, 0, h); mesh(sph(.3, 16, 8).scale(1, .35, 1), white, 0, .28, 0, h);
    for (let i = 0; i < 3; i++) mesh(new TH.ConeGeometry(.17 - i * .04, .22, 9), M(0x2f8d58, { flatShading: true }), -.08, .4 + i * .13, 0, h); for (let i = 0; i < 9; i++) mesh(sph(.025, 6, 5), white, Math.cos(i * 2.4) * .24, .38 + (i % 5) * .1, Math.sin(i * 2.4) * .24, h);
    const gl = mesh(sph(.42, 24, 18), M(0xd8f3ff, { transparent: true, opacity: .42, roughness: .04, metalness: .1, depthWrite: false }), 0, .56, 0, h); gl.castShadow = false; for (const e of [-1, 1]) mesh(sph(.06), black, .4, .58, e * .15, h);
  };

  // Kart bodies. All share the same wheels, seat and handling points.
  const seat = b => mesh(box(.12, .66, .8), dark, -.62, .98, 0, b), pipes = b => { for (const e of [-1, 1]) mesh(cyl(.1, .13, .5, 12).rotateZ(Math.PI / 2), steel, -1.32, .58, e * .3, b); };
  const SHAPES = {
    skiff(b, main, trim) {
      mesh(pod(2.5, 1.15, .34), main, 0, .3, 0, b); mesh(pod(2.2, .5, .1), trim, .1, .74, 0, b); seat(b); pipes(b);
      for (const e of [-1, 1]) { mesh(new TH.CapsuleGeometry(.2, .85, 5, 12).rotateZ(Math.PI / 2), main, -.1, .5, e * .72, b); mesh(box(.7, .05, .05), trim, -.1, .66, e * .8, b); mesh(box(.08, .5, .06), trim, -1.05, 1.02, e * .5, b); }
      mesh(box(.42, .07, 1.5), main, -1.1, 1.28, 0, b); mesh(box(.1, .16, 1.0), steel, 1.38, .4, 0, b);
    },
    tub(b, main, trim) {
      const en = main.clone(); en.side = TH.DoubleSide; mesh(new TH.SphereGeometry(1, 28, 12, 0, TAU, Math.PI / 2, Math.PI / 2).scale(1.38, .8, .76), en, 0, 1.08, 0, b); const rim = mesh(new TH.TorusGeometry(1, .075, 8, 36).rotateX(Math.PI / 2).scale(1.38, 1.2, .76), trim, 0, 1.08, 0, b); void rim;
      const gold = M(0xd9a441, { metalness: .6, roughness: .3 }); mesh(cyl(.05, .05, .4, 8), gold, 1.22, 1.3, 0, b); mesh(cyl(.05, .05, .3, 8).rotateZ(Math.PI / 2), gold, 1.08, 1.48, 0, b); for (const e of [-1, 1]) { mesh(sph(.09), gold, 1.2, 1.2, e * .22, b); for (const x of [-.8, .8]) mesh(sph(.13).scale(1, 1.4, 1), gold, x, .34, e * .5, b); }
      for (const [x, z, r] of [[.75, .3, .2], [.95, -.1, .24], [.6, -.35, .17], [-.75, .38, .18], [-.85, -.3, .2], [.35, .45, .13]]) mesh(sph(r, 12, 8), white, x, 1.1, z, b); pipes(b);
    },
    crab(b, main, trim) {
      mesh(sph(1, 22, 14).scale(1.25, .44, .88), main, -.05, .62, 0, b); mesh(sph(1, 18, 10).scale(1.05, .3, .7), trim, -.05, .42, 0, b); seat(b); pipes(b);
      for (const e of [-1, 1]) { mesh(new TH.CapsuleGeometry(.11, .5, 4, 8).rotateZ(Math.PI / 2).rotateY(-e * .5), main, 1.15, .6, e * .62, b); mesh(sph(.27, 14, 10).scale(1.2, .8, .8), main, 1.6, .64, e * .66, b); for (const q of [-1, 1]) { const c = mesh(new TH.ConeGeometry(.13, .5, 7).rotateZ(-Math.PI / 2), main, 1.95, .64, e * .66 + q * .12, b); c.rotation.y = -q * .25; } mesh(cyl(.035, .035, .34, 6), trim, .92, 1, e * .22, b); mesh(sph(.1), white, .92, 1.2, e * .22, b); mesh(sph(.06), black, 1, 1.21, e * .22, b); for (const x of [-.35, 0, .35]) { const l = mesh(new TH.ConeGeometry(.07, .6, 5), main, x, .42, e * .98, b); l.rotation.x = e * 2.2; } }
    },
    dart(b, main, trim) {
      mesh(pod(3, .86, .3), main, .12, .32, 0, b); mesh(pod(2.7, .34, .12), trim, .2, .7, 0, b); const nose = mesh(new TH.ConeGeometry(.24, .9, 12).rotateZ(-Math.PI / 2), trim, 1.95, .52, 0, b); void nose; seat(b); pipes(b);
      const gl = mesh(box(.05, .36, .74), M(0x9fe8ff, { transparent: true, opacity: .5, roughness: .05 }), .72, 1.02, 0, b); gl.rotation.z = .5; const fin = mesh(box(.75, .62, .07), main, -1.15, 1.12, 0, b); fin.rotation.z = -.35; for (const e of [-1, 1]) { const q = mesh(box(.8, .06, .4), trim, -.9, .72, e * .58, b); q.rotation.x = e * .3; }
    },
    barrel(b, main, trim) {
      const wood = M(0xa8713f, { roughness: .8 }); mesh(cyl(.56, .56, 1.1, 18).rotateZ(Math.PI / 2), wood, 0, .62, 0, b); for (const e of [-1, 1]) { mesh(cyl(e > 0 ? .42 : .56, e > 0 ? .56 : .42, .66, 18).rotateZ(-Math.PI / 2), wood, e * .88, .62, 0, b); mesh(new TH.TorusGeometry(.57, .055, 8, 26).rotateY(Math.PI / 2), main, e * .5, .62, 0, b); mesh(new TH.TorusGeometry(.47, .055, 8, 26).rotateY(Math.PI / 2), main, e * 1.05, .62, 0, b); mesh(new TH.CapsuleGeometry(.13, 1.1, 4, 10).rotateZ(Math.PI / 2), main, 0, .42, e * .66, b); }
      mesh(cyl(.16, .16, .1, 12).rotateZ(Math.PI / 2), trim, 1.22, .62, 0, b); seat(b); pipes(b);
    },
  };

  function build(r, shape) {
    const root = new TH.Group(), body = new TH.Group(); root.add(body);
    const main = M(r.col, { roughness: .32, metalness: .12 }), trim = M(r.acc, { roughness: .4 });
    (SHAPES[shape] || SHAPES.skiff)(body, main, trim);
    const wheelW = new TH.Group(); wheelW.position.set(.42, 1.02, 0); wheelW.rotation.z = .5; mesh(new TH.TorusGeometry(.2, .035, 6, 18).rotateY(Math.PI / 2), dark, 0, 0, 0, wheelW); body.add(wheelW);

    const driver = new TH.Group(); driver.position.set(-.2, .72, 0); body.add(driver);
    const suit = M(r.suit != null ? r.suit : r.id === 'bibi' ? 0x3f7fa6 : r.id === 'lumen' ? 0x2f5d7c : r.acc === 0xffffff ? 0x445 : r.acc); mesh(new TH.CapsuleGeometry(.27, .3, 6, 14), suit, 0, .3, 0, driver);
    for (const e of [-1, 1]) { const a = mesh(new TH.CapsuleGeometry(.08, .42, 4, 8), suit, .3, .4, e * .27, driver); a.rotation.set(0, e * .25, -1.25); mesh(sph(.1, 10, 8), M(0xfbf3e2), .55, .32, e * .19, driver); }
    const head = new TH.Group(); head.position.y = .66; driver.add(head); HEADS[r.id](head, r.col, r.acc); if (r.tall) driver.scale.set(.9, r.tall, .9);

    const wheels = [], tyre = cyl(.34, .34, .3, 20).rotateX(Math.PI / 2), hub = cyl(.17, .17, .32, 8).rotateX(Math.PI / 2);
    for (const [x, z, f] of [[.85, .74, 1], [.85, -.74, 1], [-.85, .78, 0], [-.85, -.78, 0]]) { const p = new TH.Group(), w = new TH.Group(); p.position.set(x, .34, z); mesh(tyre, dark, 0, 0, 0, w); mesh(hub, trim, 0, 0, 0, w); mesh(box(.08, .3, .33), steel, 0, 0, 0, w); p.add(w); body.add(p); wheels.push({ p, w, f }); }

    const fm = new TH.MeshBasicMaterial({ color: 0x8dffe0, transparent: true, opacity: .85, blending: TH.AdditiveBlending, depthWrite: false }), flames = [];
    for (const e of [-1, 1]) { const f = new TH.Mesh(new TH.ConeGeometry(.2, 1.3, 10, 1, true).translate(0, .65, 0).rotateZ(Math.PI / 2), fm); f.position.set(-1.55, .58, e * .3); f.visible = false; body.add(f); flames.push(f); }
    // Glider: a striped canopy that unfolds over the driver
    const sail = new TH.Group(); sail.position.set(-.1, 1.1, 0); sail.visible = false; const sailM = [r.col, r.acc].map(c => M(c, { roughness: .6, side: TH.DoubleSide, flatShading: true })), R = 3, rib = a => [Math.sin(a) * R, Math.cos(a) * R - R + 2.5];
    for (let i = 0; i < 6; i++) { const [z0, y0] = rib(-.84 + i * .28), [z1, y1] = rib(-.56 + i * .28), t0 = 1 - Math.abs(i - 3) * .13, t1 = 1 - Math.abs(i - 2) * .13, g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute([.95 * t0, y0 + .16, z0, .95 * t1, y1 + .16, z1, 0, y0 + .28, z0, 0, y1 + .28, z1, -1.05 * t0, y0 - .1, z0, -1.05 * t1, y1 - .1, z1], 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]); g.computeVertexNormals(); mesh(g, sailM[i % 2], 0, 0, 0, sail); }
    for (const [x, z] of [[.4, .62], [.4, -.62], [-.6, .62], [-.6, -.62]]) { const top = V3(x, 2.3 - Math.abs(z) * .12, z * 2), bot = V3(x * .8, -.35, z * .7), s = mesh(cyl(.025, .025, top.distanceTo(bot), 5), dark, 0, 0, 0, sail); s.position.copy(top).add(bot).multiplyScalar(.5); s.quaternion.setFromUnitVectors(V3(0, 1, 0), top.sub(bot).normalize()); }
    body.add(sail);
    return { sail, fly: 0, root, body, driver, head, wheelW, wheels, flames, flameMat: fm, up: new TH.Vector3(0, 1, 0), yaw: 0, roll: 0, sq: 0, lean: 0, pitch: 0 };
  }

  const vF = new TH.Vector3(), vU = new TH.Vector3(), vR = new TH.Vector3(), mat = new TH.Matrix4(), T = G.Track;
  const BOOST_COL = { drift1: 0x5dffb0, drift2: 0xffc23d, drift3: 0xd08bff, pad: 0x7dffd9, trick: 0xfff0a0, jump: 0xfff0a0, draft: 0xbfe8ff, start: 0xff9a5a, tail: 0xbff0ff, torp: 0xffb45a };

  // Pose the model from the physics state. (x, y, z) is the interpolated position.
  function pose(m, k, x, y, z, dt, t) {
    const c = Math.cos(k.dir), s = Math.sin(k.dir); let slope = 0;
    vU.set(0, 1, 0);
    if (k.state === 'GROUND') {
      const bank = T.valAt(T.bank, k.loc.s), hd = k.loc.h; vU.set(-Math.sin(hd) * bank, 1, Math.cos(hd) * bank).normalize();
      const f = Math.cos(k.dir - hd), a = T.ground(k.loc.s + .9 * f, k.loc.d), b = T.ground(k.loc.s - .9 * f, k.loc.d); if (a != null && b != null) slope = (a - b) / 1.8;
      slope = Math.max(-.6, Math.min(.6, slope));
    } else if (k.state === 'WALL') { const hd = k.loc.h, sd = k.wall.side; vU.set(Math.sin(hd) * sd, .12, -Math.cos(hd) * sd).normalize(); }
    else if (k.state === 'RAIL') { const l = k.steer * .4; vU.set(-s * l, 1, c * l).normalize(); slope = k.rail ? k.rail.at(k.railQ).slope : 0; }
    else if (k.state === 'AIR') slope = Math.max(-.35, Math.min(.35, k.vy / Math.max(12, k.speed)));
    m.up.lerp(vU, 1 - Math.exp(-(k.state === 'WALL' ? 14 : 11) * dt)).normalize();
    m.pitch += (slope - m.pitch) * (1 - Math.exp(-14 * dt));
    vF.set(c, m.pitch, s); vF.addScaledVector(m.up, -vF.dot(m.up)).normalize(); if (k.state !== 'WALL') { vF.set(c, m.pitch, s).normalize(); }
    vR.crossVectors(vF, m.up).normalize(); vU.crossVectors(vR, vF).normalize();
    mat.makeBasis(vF, vU, vR); m.root.quaternion.setFromRotationMatrix(mat); m.root.position.set(x, y, z);

    const spin = k.spin > 0 ? (1 - Math.pow(k.spin, 1.6)) * TAU : 0;
    const whirl = k.spinT > 0 ? (1 - Math.pow(k.spinT / k.spinMax, 2)) * TAU * Math.round(k.spinMax * 1.8) : 0; m.body.rotation.y = -k.slip - spin - whirl; m.roll += ((k.driftDir ? -k.driftDir * .1 : k.steer * (k.glide ? .38 : .07)) - m.roll) * Math.min(1, 9 * dt); m.body.rotation.x = m.roll; m.body.rotation.z = k.state === 'RAIL' ? .06 : m.nose = (m.nose || 0) + ((k.glide ? Math.max(-.3, Math.min(.2, k.vy * .045)) : 0) - (m.nose || 0)) * Math.min(1, 7 * dt);
    m.fly += ((k.glide ? 1 : 0) - m.fly) * Math.min(1, (k.glide ? 9 : 14) * dt); m.sail.visible = m.fly > .04; if (m.sail.visible) { m.sail.scale.set(.5 + m.fly * .5, .3 + m.fly * .7, m.fly); m.sail.rotation.z = k.vy < -5 ? -.22 : 0; }
    const crouch = k.jumpCharge > 0 ? k.jumpCharge * .2 : 0; m.sq += (crouch - m.sq) * Math.min(1, 16 * dt); m.body.scale.set(1 + m.sq * .4, 1 - m.sq, 1 + m.sq * .4);
    m.body.position.y = k.state === 'GROUND' ? Math.sin(t * 43 + k.slot) * .008 * Math.min(1, k.speed / 10) + (k.offroad ? Math.sin(t * 31 + k.slot) * .05 * Math.min(1, k.speed / 10) : 0) : 0;
    m.lean += ((k.driftDir ? k.driftDir * .3 : k.steer * .2) - m.lean) * Math.min(1, 8 * dt); m.driver.rotation.x = m.lean; m.head.rotation.y = -k.steer * .35 - k.driftDir * .3; m.wheelW.rotation.x = k.steer * .9;
    for (const w of m.wheels) { if (k.state !== 'RAIL') w.w.rotation.z -= k.speed * dt / .34; if (w.f) w.p.rotation.y = -k.steer * .42 + (k.driftDir ? k.driftDir * .5 : 0); }
    const on = k.boostT > 0; for (const f of m.flames) { f.visible = on; if (on) f.scale.set(.8 + Math.random() * .7 + Math.min(1, k.boostT) * .5, .85 + Math.random() * .4, .85 + Math.random() * .4); } if (on) m.flameMat.color.setHex(BOOST_COL[k.boostKind] || 0x7dffd9);
    m.root.visible = k.state !== 'RESPAWN';
  }
  G.Karts = { build, pose };
})(window);
