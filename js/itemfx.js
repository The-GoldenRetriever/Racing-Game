// How items look: glass floats, projectiles, shields, and the HUD icons.
(function (G) {
  'use strict';
  const TH = G.THREE, TAU = Math.PI * 2;
  const M = (c, o) => new TH.MeshStandardMaterial(Object.assign({ color: c, roughness: .5 }, o));
  const add = (p, g, m, x, y, z) => { const o = new TH.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; p.add(o); return o; };

  const MAKE = {
    stone() { const g = new TH.Group(), b = add(g, new TH.SphereGeometry(.55, 14, 10).scale(1, .42, .8), M(0x4d6072)); add(b, new TH.TorusGeometry(.5, .07, 6, 22).rotateX(Math.PI / 2).scale(1, 1, .8), M(0xfbf3e2)); return { g, tick: (e, t) => { b.rotation.y = t * 16; } }; },
    gull() {
      const g = new TH.Group(), w = M(0xfdf6e8), grey = M(0x8fa3b3, { side: TH.DoubleSide }); add(g, new TH.SphereGeometry(.36, 12, 10).scale(1.7, .85, .85), w); add(g, new TH.SphereGeometry(.25, 12, 10), w, .58, .22, 0);
      const bk = add(g, new TH.ConeGeometry(.09, .36, 8), M(0xf2a03d), .9, .18, 0); bk.rotation.z = -Math.PI / 2; for (const s of [-1, 1]) add(g, new TH.SphereGeometry(.05, 6, 6), M(0x10161d), .74, .3, s * .15);
      add(g, new TH.BoxGeometry(.42, .3, .34), M(0xe4573d), .1, -.42, 0);                 // the parcel
      const wings = [-1, 1].map(s => { const p = new TH.Group(); p.position.set(0, .12, s * .2); add(p, new TH.BoxGeometry(.5, .05, 1.15), grey, -.05, 0, s * .55); g.add(p); return { p, s }; });
      return { g, tick: (e, t) => wings.forEach(q => { q.p.rotation.x = q.s * Math.sin(t * 18) * .7; }) };
    },
    kelp() {
      const g = new TH.Group(), d = new TH.Mesh(new TH.CircleGeometry(1.7, 22).rotateX(-Math.PI / 2), M(0x1d5a44, { roughness: .08, metalness: .25, transparent: true, opacity: .9, polygonOffset: true, polygonOffsetFactor: -3 })); d.position.y = .04; g.add(d);
      const l = M(0x4fae5c, { side: TH.DoubleSide, flatShading: true }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, f = add(g, new TH.ConeGeometry(.16, 1.1, 4).scale(1, 1, .35), l, Math.cos(a) * .95, .16, Math.sin(a) * .95); f.rotation.set(0, -a, -Math.PI / 2 + .3); }
      return { g, tick: e => g.scale.setScalar(Math.min(1, .3 + e.age * 4)) };
    },
  };

  MAKE.lob = () => { const g = new TH.Group(), m = M(0x2f8d58, { flatShading: true }); for (let i = 0; i < 5; i++) { const f = add(g, new TH.ConeGeometry(.2, .9, 5), m, Math.cos(i * 1.26) * .2, 0, Math.sin(i * 1.26) * .2); f.rotation.set(i, i * 2, i * .7); } return { g, tick: (e, t) => { g.rotation.z = t * 9; } }; };
  MAKE.marlin = () => {                              // long bill, tall sail, violet back
    const g = new TH.Group(), b = new TH.Group(), v = M(0x6b4fc4, { roughness: .25, metalness: .3 }), s = M(0xdfe8ff, { roughness: .2, metalness: .4 }), f = M(0xff8a5c, { side: TH.DoubleSide }); g.add(b);
    add(b, new TH.SphereGeometry(.6, 18, 12).scale(2.1, .8, .62), v); add(b, new TH.SphereGeometry(.56, 18, 12).scale(1.95, .7, .6), s, .05, -.12, 0);
    const bill = add(b, new TH.ConeGeometry(.12, 1.7, 8), s, 1.95, .02, 0); bill.rotation.z = -Math.PI / 2;
    const sail = new TH.Shape(); sail.moveTo(-.9, 0); sail.quadraticCurveTo(-.3, 1.3, .7, .95); sail.quadraticCurveTo(.55, .4, .75, 0); sail.closePath(); add(b, new TH.ShapeGeometry(sail), f, 0, .36, 0);
    const tail = new TH.Group(); tail.position.x = -1.2; for (const e of [-1, 1]) { const q = add(tail, new TH.ConeGeometry(.2, 1, 4).scale(1, 1, .3), f, -.3, e * .4, 0); q.rotation.z = e > 0 ? .7 : Math.PI - .7; } b.add(tail); for (const e of [-1, 1]) add(b, new TH.SphereGeometry(.08, 8, 8), M(0x10161d), .85, .12, e * .32);
    return { g, tick: (e, t) => { tail.rotation.y = Math.sin(t * 20) * .5; b.rotation.z = -(e.dive || 0) * 1.1; g.scale.setScalar(1.15); } };
  };
  function torpedo() {                               // brass harbor torpedo with a striped nose
    const g = new TH.Group(), br = M(0xd9a441, { metalness: .65, roughness: .28 }), rd = M(0xe4573d), dk = M(0x25364a); add(g, new TH.CylinderGeometry(.72, .72, 2.7, 22).rotateZ(Math.PI / 2), br); add(g, new TH.SphereGeometry(.72, 22, 14).scale(1.15, 1, 1), rd, 1.35, 0, 0); add(g, new TH.CylinderGeometry(.74, .74, .22, 22).rotateZ(Math.PI / 2), M(0xfbf3e2), 1.1, 0, 0);
    add(g, new TH.CylinderGeometry(.72, .22, .9, 22).rotateZ(-Math.PI / 2), br, -1.8, 0, 0); for (let i = 0; i < 4; i++) { const p = new TH.Group(); p.rotation.x = i * Math.PI / 2 + .78; add(p, new TH.BoxGeometry(.7, .75, .08), dk, -1.75, .6, 0); g.add(p); }
    const prop = new TH.Group(); prop.position.x = -2.35; for (let i = 0; i < 3; i++) { const p = new TH.Group(); p.rotation.x = i * TAU / 3; add(p, new TH.BoxGeometry(.08, .6, .22), M(0xc4ccd2, { metalness: .6 }), 0, .32, 0); prop.add(p); } g.add(prop); g.userData.prop = prop; return g;
  }

  function create(scene, count) {
    const N = 48, D = new TH.Object3D();
    const inst = (g, m) => { const i = new TH.InstancedMesh(g, m, N * 2); i.frustumCulled = false; scene.add(i); return i; };
    const glass = inst(new TH.SphereGeometry(.78, 20, 16), new TH.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: .8, roughness: .06, metalness: .1, emissive: 0x0fae9a, emissiveIntensity: .5 })); glass.castShadow = true;
    const gold = inst(new TH.SphereGeometry(.78, 20, 16), new TH.MeshStandardMaterial({ color: 0xff9c12, transparent: true, opacity: .86, roughness: .06, metalness: .1, emissive: 0xc25a00, emissiveIntensity: .55 })), none = new TH.Matrix4().makeScale(0, 0, 0); gold.castShadow = true;      // doubles
    const core = inst(new TH.OctahedronGeometry(.36), new TH.MeshBasicMaterial({ color: 0xffe08a })), rope = M(0xffe2a6, { roughness: 1 });
    const ropes = [new TH.TorusGeometry(.8, .055, 6, 26), new TH.TorusGeometry(.8, .055, 6, 26).rotateY(Math.PI / 2), new TH.TorusGeometry(.8, .055, 6, 26).rotateX(Math.PI / 2)].map(g => inst(g, rope));
    const tint = [0x12b89c, 0x2b86e0, 0x7cc02e].map(c => new TH.Color(c)); for (let i = 0; i < N * 2; i++) { glass.setColorAt(i, tint[i % 3]); glass.setMatrixAt(i, none); }
    const live = new Map(), bubM = new TH.MeshStandardMaterial({ color: 0xbff5ff, transparent: true, opacity: .28, roughness: .03, metalness: .2, emissive: 0x58c8d8, emissiveIntensity: .3, depthWrite: false });
    const auras = Array.from({ length: count }, () => { const b = new TH.Mesh(new TH.SphereGeometry(1.9, 22, 16), bubM), w = torpedo(); scene.add(b, w); return { b, w }; });
    const rings = Array.from({ length: 4 }, () => { const m = new TH.Mesh(new TH.TorusGeometry(1, .06, 8, 48).rotateX(Math.PI / 2), new TH.MeshBasicMaterial({ color: 0xffd98a, transparent: true, depthWrite: false })); m.visible = false; scene.add(m); return m; });
    const PN = 84, pearl = new TH.InstancedMesh(new TH.SphereGeometry(.34, 16, 12), new TH.MeshStandardMaterial({ color: 0xfff4ee, roughness: .12, metalness: .25, emissive: 0xffc9d6, emissiveIntensity: .35 }), PN); pearl.frustumCulled = false; pearl.castShadow = true; scene.add(pearl);
    return (I, karts, models, t) => {
      for (let i = 0; i < PN; i++) { const p = I.pearls[i]; if (p) D.position.set(p.x, p.y + Math.sin(t * 3 + i * .8) * .1, p.z); D.rotation.set(0, 0, 0); D.scale.setScalar(!p || p.t > 0 ? .0001 : 1); D.updateMatrix(); pearl.setMatrixAt(i, D.matrix); } pearl.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < N; i++) {
        const b = I.boxes[i]; if (b) { D.position.set(b.x, b.y + Math.sin(t * 2.2 + i) * .13, b.z); D.rotation.set(.35, t * 1.1 + i, .2); }
        D.scale.setScalar(!b || b.t > .35 ? .0001 : 1 - b.t / .35 + .0001); const two = b && b.two && b.t <= .35; if (two) { D.position.y -= .15; D.scale.multiplyScalar(.88); } D.updateMatrix(); for (const q of [core, ...ropes]) q.setMatrixAt(i, D.matrix); glass.setMatrixAt(i, two ? none : D.matrix); gold.setMatrixAt(i, two ? D.matrix : none);
        if (two) { D.position.y += 1.36; D.rotation.y = -D.rotation.y; } else D.scale.setScalar(.0001); D.updateMatrix(); for (const q of [gold, core, ...ropes]) q.setMatrixAt(i + N, D.matrix);      // a double is a stack of two
      }
      for (const q of [glass, gold, core, ...ropes]) q.instanceMatrix.needsUpdate = true;
      const seen = new Set();
      for (const e of I.ents) { seen.add(e.id); let v = live.get(e.id); if (!v) { v = MAKE[e.type](); live.set(e.id, v); scene.add(v.g); } v.g.position.set(e.x, e.show || e.y, e.z); if (e.type !== 'kelp') v.g.rotation.y = -e.dir; v.tick(e, t); }
      for (const k of karts) G.Items.trail(k, k.rx, k.ry, k.rz).forEach((p, i) => {
        const id = 'trail' + k.slot + k.item + i; seen.add(id); let v = live.get(id); if (!v) { v = MAKE[k.item === 'kelp' ? 'lob' : k.item](); live.set(id, v); scene.add(v.g); v.g.scale.setScalar(.85); }
        v.g.position.set(p.x, p.y + Math.sin(t * 6 + i) * .06, p.z); v.g.rotation.y = -k.dir; v.tick({ age: 1 }, k.item === 'kelp' ? t * .25 : t);
      });
      for (const [id, v] of live) if (!seen.has(id)) { scene.remove(v.g); live.delete(id); }
      karts.forEach((k, i) => { const a = auras[i], m = models[i], on = k.state !== 'RESPAWN'; a.b.visible = on && k.bubbleT > 0 && (k.bubbleT > 2 || Math.sin(t * 22) > 0); a.w.visible = on && k.state === 'TORP'; m.body.visible = !a.w.visible; a.b.position.copy(m.root.position).addScaledVector(m.up, .9); a.b.scale.setScalar(1 + Math.sin(t * 5) * .03); a.w.position.copy(a.b.position); a.w.quaternion.copy(m.root.quaternion); a.w.userData.prop.rotation.x = t * 30; });
      for (let i = karts.length; i < count; i++) auras[i].b.visible = auras[i].w.visible = false;
      rings.forEach((m, i) => { const r = I.rings[i]; m.visible = !!r; if (r) { const s = 1 + r.t / .6 * 13; m.position.set(r.x, r.y, r.z); m.scale.set(s, 6, s); m.material.opacity = 1 - r.t / .6; } });
    };
  }

  // HUD icons, drawn on a 120 x 120 canvas.
  const ICON = {
    tailwind(c) { c.strokeStyle = '#bff0ff'; c.lineWidth = 9; c.lineCap = 'round'; for (const [y, w, r] of [[44, 78, 12], [64, 92, 14], [82, 60, 9]]) { c.beginPath(); c.moveTo(18, y); c.lineTo(w - r, y); c.arc(w - r, y - r, r, Math.PI / 2, -Math.PI * .8, true); c.stroke(); } },
    stone(c) { c.fillStyle = '#7e95a8'; c.beginPath(); c.ellipse(62, 50, 34, 18, -.2, 0, 7); c.fill(); c.strokeStyle = '#fbf3e2'; c.lineWidth = 5; c.beginPath(); c.ellipse(62, 50, 34, 7, -.2, 0, 7); c.stroke(); c.strokeStyle = '#7dffd9'; for (const [x, r] of [[34, 9], [60, 13], [90, 9]]) { c.beginPath(); c.ellipse(x, 88, r, r * .35, 0, 0, 7); c.stroke(); } },
    gull(c) { c.strokeStyle = '#fbf3e2'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(14, 50); c.quadraticCurveTo(38, 24, 60, 52); c.quadraticCurveTo(82, 24, 106, 50); c.stroke(); c.fillStyle = '#e4573d'; c.fillRect(46, 64, 28, 24); c.strokeStyle = '#ffc23d'; c.lineWidth = 4; c.strokeRect(46, 64, 28, 24); },
    kelp(c) { c.fillStyle = '#2f8d68'; c.beginPath(); c.ellipse(60, 86, 42, 13, 0, 0, 7); c.fill(); c.strokeStyle = '#74d67e'; c.lineWidth = 9; c.lineCap = 'round'; for (const x of [38, 60, 82]) { c.beginPath(); c.moveTo(x, 84); c.bezierCurveTo(x - 16, 66, x + 16, 52, x - 2, 26); c.stroke(); } },
    bubble(c) { c.fillStyle = 'rgba(159,232,255,.3)'; c.strokeStyle = '#bff5ff'; c.lineWidth = 6; c.beginPath(); c.arc(60, 60, 36, 0, 7); c.fill(); c.stroke(); c.strokeStyle = '#fff'; c.beginPath(); c.arc(60, 60, 24, 3.5, 4.5); c.stroke(); },
    horn(c) { c.fillStyle = '#ffc23d'; c.beginPath(); c.moveTo(22, 50); c.lineTo(44, 50); c.lineTo(70, 28); c.lineTo(70, 92); c.lineTo(44, 70); c.lineTo(22, 70); c.fill(); c.strokeStyle = '#fbf3e2'; c.lineWidth = 6; for (const r of [18, 32]) { c.beginPath(); c.arc(68, 60, r, -.8, .8); c.stroke(); } },
    torpedo(c) { c.save(); c.translate(60, 60); c.rotate(-.6); c.fillStyle = '#d9a441'; c.fillRect(-34, -14, 54, 28); c.fillStyle = '#fbf3e2'; c.fillRect(14, -14, 7, 28); c.fillStyle = '#e4573d'; c.beginPath(); c.ellipse(21, 0, 23, 14, 0, -Math.PI / 2, Math.PI / 2); c.fill(); c.fillStyle = '#8fa3b3'; c.beginPath(); c.moveTo(-22, -14); c.lineTo(-46, -28); c.lineTo(-40, 0); c.lineTo(-46, 28); c.lineTo(-22, 14); c.fill(); c.restore(); },
    marlin(c) { c.save(); c.translate(56, 64); c.rotate(-.35); c.fillStyle = '#ff8a5c'; c.beginPath(); c.moveTo(-24, -8); c.quadraticCurveTo(-8, -46, 20, -30); c.lineTo(20, -6); c.fill(); c.beginPath(); c.moveTo(-28, 0); c.lineTo(-50, -20); c.lineTo(-42, 0); c.lineTo(-50, 20); c.fill(); c.fillStyle = '#9a80f0'; c.beginPath(); c.ellipse(0, 0, 33, 13, 0, 0, 7); c.fill(); c.fillStyle = '#dfe8ff'; c.beginPath(); c.moveTo(26, -5); c.lineTo(62, 0); c.lineTo(26, 5); c.fill(); c.fillStyle = '#10243a'; c.beginPath(); c.arc(20, -3, 3, 0, 7); c.fill(); c.restore(); },
  };
  const icon = (c, id) => { c.clearRect(0, 0, 120, 120); if (id) { c.save(); ICON[id](c); c.restore(); } };
  G.ItemFx = { create, icon };
})(window);
