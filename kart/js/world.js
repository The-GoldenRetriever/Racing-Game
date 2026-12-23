// Scenery: sky, water, land, road, walls, rails, trees and landmarks. All generated here, coloured by js/themes.js.
(function (G) {
  'use strict';
  const { clamp, lerp, TAU } = G.KU, T = G.Track, TH = G.THREE;
  const V = (x, y, z) => new TH.Vector3(x, y, z);

  let seed = 90210;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function canvasTex(w, h, draw, rx, ry) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new TH.CanvasTexture(c); t.colorSpace = TH.SRGBColorSpace; t.wrapS = t.wrapT = TH.RepeatWrapping; t.anisotropy = 8;
    if (rx) t.repeat.set(rx, ry); return t;
  }
  const speckle = (g, w, h, n, cols, max) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const r = 1 + rnd() * max; g.fillRect(rnd() * w, rnd() * h, r, r); } };

  // Ribbon along the track: prof(s, i) gives cross-section points [d, y offset from the surface].
  function ribbon(s0, s1, prof, mat, uv, skipGap, step) {
    const n = Math.max(2, Math.round((s1 - s0) / (step || 2))), pos = [], uvs = [], idx = []; let cols = 0;
    for (let i = 0; i <= n; i++) {
      const s = s0 + (s1 - s0) * i / n, pr = prof(s); cols = pr.length;
      for (let j = 0; j < cols; j++) {
        const p = T.pos(s, pr[j][0], pr[j][1]); pos.push(p.x, pr[j][2] != null ? pr[j][2] : p.y, p.z);
        uvs.push(uv(j, cols, pr), s / 8);
      }
    }
    for (let i = 0; i < n; i++) {
      const m = T.wrapS(s0 + (s1 - s0) * (i + 0.5) / n);
      if (skipGap && T.inGap(m)) continue;
      for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + cols; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    const g = new TH.BufferGeometry();
    g.setAttribute('position', new TH.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new TH.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const o = new TH.Mesh(g, mat); o.receiveShadow = true; return o;
  }

  function build(scene) {
    seed = 90210; const W = { tick: [] }, TM = G.Themes[T.def.theme], HAZE = TM.haze, col = c => ({ value: new TH.Color(c) });
    scene.fog = new TH.Fog(HAZE, TM.fog[0], TM.fog[1]);
    const std = (color, o) => new TH.MeshStandardMaterial(Object.assign({ color, roughness: 0.8 }, o));

    // Light
    const sunDir = V(...TM.sunDir).normalize(); W.sunDir = sunDir;
    scene.add(new TH.HemisphereLight(...TM.hemi));
    const sun = new TH.DirectionalLight(...TM.sun); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.09;
    Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, near: 10, far: 320 });
    scene.add(sun, sun.target); W.sun = sun;

    // Sky
    const sky = new TH.Mesh(new TH.SphereGeometry(1500, 32, 20), new TH.ShaderMaterial({
      side: TH.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: sunDir }, a: col(TM.sky[0]), b: col(TM.sky[1]), c: col(TM.sky[2]), glow: col(TM.glow), c1: col(TM.cloud[0]), c2: col(TM.cloud[1]), stars: { value: TM.stars }, aur: { value: TM.aurora }, t: { value: 0 } },
      vertexShader: 'varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 v; uniform vec3 sun,a,b,c,glow,c1,c2; uniform float t,stars,aur;
        float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){ vec3 d=normalize(v); float y=max(d.y,0.);
          vec3 k=mix(c,b,smoothstep(0.,.16,y)); k=mix(k,a,smoothstep(.1,.62,y));
          float s=max(dot(d,sun),0.); k+=glow*(pow(s,9.)*.26+smoothstep(.9985,.9992,s)*1.4);
          if(stars>0.){ vec2 g=vec2(atan(d.z,d.x)*60.,d.y*95.),id=floor(g); float r=h(id); vec2 o=fract(g)-.5-(vec2(h(id+3.),h(id+7.))-.5)*.6; k+=stars*step(.93,r)*smoothstep(.13,.0,length(o))*smoothstep(.05,.3,d.y)*(.6+.4*sin(t*2.+r*90.)); }
          if(aur>0.){ float az=atan(d.z,d.x); for(int i=0;i<3;i++){ float fi=float(i),c0=.3+.12*fi+.07*sin(az*3.+fi*2.+t*.15)+.03*sin(az*9.-t*.3+fi); float q0=smoothstep(c0,c0+.02,d.y)*smoothstep(c0+.26,c0,d.y); k+=aur*q0*(.45+.35*n(vec2(az*22.+fi*9.,t*.5)))*mix(vec3(.12,.8,.5),vec3(.45,.25,.85),clamp((d.y-c0)*5.,0.,1.)); } }
          vec2 q=d.xz/(d.y+.12)*vec2(1.3,3.2)+t*.006; float cl=n(q)*.55+n(q*2.3)*.3+n(q*5.1)*.15;
          cl=smoothstep(.54,.74,cl)*smoothstep(.02,.2,d.y); k=mix(k,mix(c1,c2,s),cl*.75);
          gl_FragColor=vec4(k,1.);
          #include <encodings_fragment>
        }`,
    }));
    scene.add(sky); W.tick.push((t, cam) => { sky.position.copy(cam.position); sky.material.uniforms.t.value = t; });

    // Sea
    const sea = new TH.Mesh(new TH.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), new TH.ShaderMaterial({
      uniforms: { t: { value: 0 }, sun: { value: sunDir }, haze: { value: new TH.Color(HAZE) }, deep: col(TM.sea[0]), lit: col(TM.sea[1]), fr: col(TM.sea[2]), glow: col(TM.glow) },
      vertexShader: 'varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
      fragmentShader: `varying vec3 w; uniform float t; uniform vec3 sun,haze,deep,lit,fr,glow;
        float wv(vec2 p){ return sin(p.x*.31+t*.9+sin(p.y*.17+t*.4)*1.7)*.5+sin(p.y*.43-t*.7+sin(p.x*.23)*1.4)*.35+sin((p.x+p.y)*.9+t*1.6)*.15; }
        void main(){ vec2 p=w.xz; float e=.25; float dist=length(cameraPosition-w); float am=1./(1.+dist*.012);
          float a=wv(p); vec3 n=normalize(vec3((a-wv(p+vec2(e,0.)))*.9*am,e*1.6,(a-wv(p+vec2(0.,e)))*.9*am));
          vec3 v=normalize(cameraPosition-w); float f=pow(1.-max(dot(n,v),0.),4.);
          vec3 k=mix(deep,lit,smoothstep(-.7,1.,a)*.42*am+.1); k=mix(k,fr,f*.72);
          float sp=pow(max(dot(reflect(-v,n),sun),0.),90.); k+=glow*sp*${TM.wave ? '1.2' : '0.'};
          k+=smoothstep(.86,.95,a)*.14*am;
          k=mix(k,haze,smoothstep(200.,1100.,dist)); gl_FragColor=vec4(k,1.);
          #include <encodings_fragment>
        }`,
    }));
    sea.position.set(0, -0.2, 90); scene.add(sea); W.tick.push(t => { sea.material.uniforms.t.value = t * TM.wave; });

    // Land
    const inside = (x, z) => { let c = false; for (let i = 0, j = T.N - 1; i < T.N; j = i++) if ((T.z[i] > z) !== (T.z[j] > z) && x < (T.x[j] - T.x[i]) * (z - T.z[i]) / (T.z[j] - T.z[i]) + T.x[i]) c = !c; return c; };
    const near = (x, z) => { let b = 1e9, q = 0; for (let i = 0; i < T.N; i += 2) { const d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (d < b) { b = d; q = i; } } return { d: Math.sqrt(b), s: q * T.ds, y: T.y[q], e: T.w[q] + Math.max(5, T.sh.L[q], T.sh.R[q]) }; };
    const nz = (x, z) => Math.sin(x * .031 + 1.3) * Math.cos(z * .037) + Math.sin(x * .083 + z * .061) * .45 + Math.sin(z * .14 - x * .11) * .2;
    const toCut = (x, z) => { let b = 1e9, y = 0, w = 0; for (const c of T.cuts) for (let i = 0; i <= c.len; i += 3) { const d = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2; if (d < b) { b = d; y = c.y[i]; w = c.w; } } return { d: Math.sqrt(b) - w, y }; };
    const landH = (x, z) => { const h = landH0(x, z), c = toCut(x, z); return c.d > 14 ? h : lerp(c.y - 1.1, h, clamp((c.d - 2.5) / 11, 0, 1)); };
    const landH0 = (x, z) => {
      const n = near(x, z), t = Math.max(0, n.d - n.e), foot = n.y - 3.2, isl = nz(x, z);
      const gl = (T.gap.s1 - T.gap.s0) / 2, g = n.s - T.gap.s0 - gl, gapCut = clamp((gl + 14 - Math.abs(g)) / 20, 0, 1);
      let h = inside(x, z) ? lerp(foot, 3.4 + isl * 3.2 + Math.max(0, isl - .5) * 9, clamp(t / 26, 0, 1)) : lerp(foot, -7, clamp(t / (9 + 9 * (isl + 1)), 0, 1));
      const hull = T.byId.hulls; if (hull && n.s > hull.s0 && n.s < hull.s1 + 40) h = lerp(h, -7, clamp((t + 14) / 8, 0, 1));
      return lerp(h, -7, clamp(gapCut * 1.8, 0, 1));
    };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < T.N; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); }
    W.bounds = { x0, x1, z0, z1 };
    const lw = x1 - x0 + 130, ld = z1 - z0 + 130, lg = new TH.PlaneGeometry(lw, ld, Math.round(lw / 4), Math.round(ld / 4)).rotateX(-Math.PI / 2).toNonIndexed();
    lg.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const lp = lg.attributes.position, lc = new Float32Array(lp.count * 3), C = c => new TH.Color(c), [sand, grass, grass2, rock] = TM.land.map(C);
    const memo = new Map();
    for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), z = lp.getZ(i), key = x.toFixed(1) + ',' + z.toFixed(1); if (!memo.has(key)) memo.set(key, landH(x, z)); lp.setY(i, memo.get(key)); }
    lg.computeVertexNormals();
    for (let i = 0; i < lp.count; i += 3) {
      const y = (lp.getY(i) + lp.getY(i + 1) + lp.getY(i + 2)) / 3, ny = lg.attributes.normal.getY(i), c = y < 1.4 ? sand.clone() : grass.clone().lerp(grass2, clamp((y - 2) / 6 + rnd() * .25, 0, 1));
      if (ny < .8 && y > .8) c.lerp(rock, .75); for (let j = 0; j < 3; j++) c.toArray(lc, (i + j) * 3);
    }
    lg.setAttribute('color', new TH.BufferAttribute(lc, 3));
    const land = new TH.Mesh(lg, std(0xffffff, { vertexColors: true, flatShading: true, roughness: 1 })); land.receiveShadow = true; scene.add(land);

    // Road surface: slate deck with pale edges and a dashed centre line
    const roadTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = TM.road[0]; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, TM.road.slice(1, 4), 3);
      g.fillStyle = 'rgba(28,38,48,.35)'; for (let i = 0; i < 4; i++) g.fillRect(0, i * h / 4, w, 3);
      g.fillStyle = TM.road[4]; g.fillRect(14, 0, 12, h); g.fillRect(w - 26, 0, 12, h);
      g.globalAlpha = .55; g.fillRect(w / 2 - 5, h * .1, 10, h * .42); g.globalAlpha = 1;
    });
    const plankTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#d9b27c'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) { g.fillStyle = ['#d2a870', '#e0bb88', '#cda06a', '#dab47f'][i % 4]; g.fillRect(0, i * 32, w, 30); g.fillStyle = '#8d6540'; g.fillRect(0, i * 32 + 30, w, 2); }
    });
    const stoneTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = TM.stone[0]; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) { g.fillStyle = TM.stone[1 + (r * 3 + c + 4) % 4]; g.fillRect(c * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28); }
    });
    const duneTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = TM.off[0]; g.fillRect(0, 0, w, h); speckle(g, w, h, 3200, TM.off.slice(1), 3); g.lineWidth = 5;
      for (let i = 0; i < 9; i++) { g.globalAlpha = .45; g.strokeStyle = TM.off[i % 2 ? 4 : 1]; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, i * 28.4 + 14 + Math.sin(x / w * TAU * 2 + i) * 6); g.stroke(); }
    });
    const dune = new TH.MeshStandardMaterial({ map: duneTex, roughness: 1, side: TH.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const across = (j, c) => j / (c - 1);
    const hw = s => T.halfW(s), eL = s => -T.edge(s, -1), eR = s => T.edge(s, 1);
    scene.add(ribbon(0, T.L, s => { const w = hw(s); return [[-w, 0], [-w / 2, 0], [0, 0], [w / 2, 0], [w, 0]]; }, new TH.MeshStandardMaterial({ map: roadTex, roughness: .85 }), across, true));
    const plank = new TH.MeshStandardMaterial({ map: plankTex, roughness: .95, side: TH.DoubleSide }), stone = new TH.MeshStandardMaterial({ map: stoneTex, roughness: 1, side: TH.DoubleSide });
    scene.add(ribbon(0, T.L, s => [[eL(s) - .5, -.02], [-hw(s) + .05, -.02]], dune, j => j * 1.1, true));
    scene.add(ribbon(0, T.L, s => [[hw(s) - .05, -.02], [eR(s) + .5, -.02]], dune, j => j * 1.1, true));
    const drop = side => s => { const d = side < 0 ? eL(s) - .5 : eR(s) + .5; return [[d, 0], [d, 0, -4]]; };
    scene.add(ribbon(0, T.L, drop(-1), stone, j => j * 1.6, true), ribbon(0, T.L, drop(1), stone, j => j * 1.6, true));
    for (const q of T.sand) scene.add(ribbon(q.s - q.ls, q.s + q.ls, s => { const r = q.ld * Math.sqrt(Math.max(.001, 1 - ((s - q.s) / q.ls) ** 2)) * (1 + Math.sin(s * 1.9) * .06); return [[q.d - r, .03], [q.d, .13], [q.d + r, .03]]; }, dune, j => j * .6, false, .4));
    for (const s of [T.gap.s0, T.gap.s1]) {        // faces of the broken causeway
      const a = T.pos(s, eL(s) - .5), b = T.pos(s, eR(s) + .5), g = new TH.BufferGeometry();
      g.setAttribute('position', new TH.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, a.x, -4, a.z, b.x, -4, b.z], 3));
      g.setAttribute('uv', new TH.Float32BufferAttribute([0, 1.6, 3.5, 1.6, 0, 0, 3.5, 0], 2)); g.setIndex([0, 1, 2, 1, 3, 2]); g.computeVertexNormals(); scene.add(new TH.Mesh(g, stone));
    }

    // Low barriers, painted like signal flags
    const barTex = canvasTex(64, 256, (g, w, h) => { g.fillStyle = TM.bar[0]; g.fillRect(0, 0, w, h); g.fillStyle = TM.bar[1]; g.fillRect(0, 0, w, h / 2); g.fillStyle = 'rgba(16,36,58,.22)'; g.fillRect(0, 0, 10, h); });
    const barMat = new TH.MeshStandardMaterial({ map: barTex, roughness: .6, side: TH.DoubleSide });
    const mouths = side => { const o = []; let a = -1; for (let s = 0; s <= T.L; s++) { const m = s < T.L && T.mouthAt(s, side); if (m && a < 0) a = s; if (!m && a >= 0) { o.push([a, s]); a = -1; } } return o; };
    const spans = side => {
      const cuts = T.walls.filter(q => q.side === side).map(q => [q.s0, q.s1]).concat([[T.gap.s0, T.gap.s1]], mouths(side)).sort((a, b) => a[0] - b[0]); let p = 0; const o = [];
      for (const [a, b] of cuts) { if (a > p + 1) o.push([p, a]); p = Math.max(p, b); } if (p < T.L) o.push([p, T.L]); return o;
    };
    for (const side of [-1, 1]) for (const [a, b] of spans(side)) {
      const m = ribbon(a, b, s => { const d = side * T.edge(s, side); return [[d - side * .05, 0], [d, .85], [d + side * .4, .85], [d + side * .45, -.1]]; }, barMat, across); m.castShadow = true; scene.add(m);
    }

    // Side paths: sand with a barrier down each side, and a sign over each way in
    const band = (c, u0, u1, prof, mat, step) => {
      const n = Math.max(2, Math.round((u1 - u0) / (step || 2))), pos = [], uv = [], idx = []; let cols = 0;
      for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, i / n), pr = prof(u); cols = pr.length; pr.forEach((q, j) => { const p = c.at(u, q[0], q[1]); pos.push(p.x, q[2] != null ? q[2] : p.y, p.z); uv.push(mat === dune ? q[0] / 9 : j / (cols - 1), u / 8); }); }
      for (let i = 0; i < n; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + cols; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new TH.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const o = new TH.Mesh(g, mat); o.receiveShadow = true; scene.add(o); return o;
    };
    const signTex = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#f2b63d'; g.fillRect(0, 0, w, h); g.fillStyle = '#25364a'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8); for (let i = 0; i < 5; i++) { g.lineWidth = 17; g.strokeStyle = '#25364a'; g.beginPath(); g.moveTo(60 + i * 88, 34); g.lineTo(98 + i * 88, 64); g.lineTo(60 + i * 88, 94); g.stroke(); } });
    for (const c of T.cuts) {
      band(c, c.i0 - 2, c.i1 + 2, () => [[-c.w - .5, .02], [-c.w / 2, .05], [0, .07], [c.w / 2, .05], [c.w + .5, .02]], dune);
      for (const sd of [-1, 1]) {
        const clear = u => { const p = c.at(u, sd * c.w); return !!T.locate(p.x, p.z).cut; }; let a = -1;
        for (let u = c.i0 - 6; u <= c.i1 + 7; u++) { const on = u < c.i1 + 7 && clear(u); if (on && a < 0) a = u; if (!on && a >= 0) { if (u - a > 3) { band(c, a, u, () => [[sd * (c.w - .05), 0], [sd * c.w, .85], [sd * (c.w + .4), .85], [sd * (c.w + .45), -.1]], barMat).castShadow = true; band(c, a, u, () => [[sd * (c.w + .5), 0], [sd * (c.w + .5), 0, -4]], stone); } a = -1; } }
      }
      const u = c.i0 + 6, m = c.at(u, 0), ry = -m.h; for (const e of [-1, 1]) { const p = c.at(u, e * (c.w + .7)); const o = new TH.Mesh(new TH.CylinderGeometry(.16, .2, 6.4, 8), new TH.MeshStandardMaterial({ color: 0xf4ead4, roughness: .8 })); o.position.set(p.x, p.y + 2.8, p.z); o.castShadow = true; scene.add(o); }
      const sm = new TH.MeshStandardMaterial({ map: signTex, roughness: .7 }), dk = new TH.MeshStandardMaterial({ color: 0x25364a }), sg = new TH.Mesh(new TH.BoxGeometry(.25, 1.5, c.w * 2 + 1.6), [sm, sm, dk, dk, dk, dk]); sg.position.set(m.x, m.y + 5.4, m.z); sg.rotation.y = ry; sg.castShadow = true; scene.add(sg);
    }

    // Rideable walls
    const chev = (g, x, y, s, c) => { g.strokeStyle = c; g.lineWidth = s * .3; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(x - s, y + s * .6); g.lineTo(x, y - s * .4); g.lineTo(x + s, y + s * .6); g.stroke(); };
    const hullTex = (base, dark, stripe) => canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h); speckle(g, w, h, 1500, ['rgba(255,255,255,.05)', 'rgba(0,0,0,.06)'], 6);
      g.fillStyle = dark; g.fillRect(0, 0, w * .16, h); g.fillStyle = stripe; g.fillRect(w * .8, 0, w * .05, h);
      g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 3; for (const f of [.16, .4, .62]) { g.beginPath(); g.moveTo(w * f, 0); g.lineTo(w * f, h); g.stroke(); }
      g.beginPath(); g.moveTo(0, 2); g.lineTo(w, 2); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i < 16; i++) for (const f of [.18, .38, .42, .6, .64]) g.fillRect(w * f, i * h / 16 + 8, 5, 5);
      g.save(); g.globalAlpha = .55; chev(g, w * .4, h * .5, 46, stripe); g.restore();
    });
    const hullMats = {
      right: new TH.MeshStandardMaterial({ map: hullTex('#1f7a80', '#7d2f2b', '#f6ecd6'), roughness: .55, metalness: .15, side: TH.DoubleSide }),
      left: new TH.MeshStandardMaterial({ map: hullTex('#d5573b', '#2a3440', '#ffd27a'), roughness: .55, metalness: .15, side: TH.DoubleSide }),
      sea: new TH.MeshStandardMaterial({ map: hullTex(...TM.wall), roughness: .8, side: TH.DoubleSide }),
    };
    const box = (w, h, d, m, x, y, z, ry) => { const o = new TH.Mesh(new TH.BoxGeometry(w, h, d), m); o.position.set(x, y, z); if (ry) o.rotation.y = ry; o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
    const cream = std(0xf4ead4), ink = std(0x25364a), coral = std(0xe4573d), teal = std(0x2a8f8b), brass = std(0xd9a441, { metalness: .4, roughness: .4 });
    for (const q of T.walls) {
      const mat = q.kind !== 'hull' ? hullMats.sea : q.side > 0 ? hullMats.right : hullMats.left, sd = q.side, deck = { hull: 13, rock: 7 }[q.kind] || 1.6;
      const inner = s => sd * (hw(s) + .05);
      const wall = ribbon(q.s0, q.s1, s => { const d = inner(s); return [[d, -.3], [d, q.H * .33], [d, q.H * .66], [d, q.H]]; }, mat, across); wall.castShadow = true; scene.add(wall);
      const top = ribbon(q.s0, q.s1, s => { const d = inner(s); return [[d, q.H], [d + sd * deck, q.H]]; }, q.kind === 'hull' ? plank : stone, across); top.material.side = TH.DoubleSide; scene.add(top);
      const outer = ribbon(q.s0, q.s1, s => { const d = inner(s) + sd * deck; return [[d, q.H], [d, q.H, -4]]; }, mat, across); scene.add(outer);
      const rim = ribbon(q.s0, q.s1, s => { const d = inner(s); return [[d - sd * .12, q.H - .1], [d - sd * .12, q.H + .5], [d + sd * .35, q.H + .5]]; }, cream, across); scene.add(rim);
      for (const s of [q.s0, q.s1]) {
        const a = T.pos(s, inner(s), q.H), b = T.pos(s, inner(s) + sd * deck, q.H), g = new TH.BufferGeometry();
        g.setAttribute('position', new TH.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, a.x, -4, a.z, b.x, -4, b.z], 3)); g.setAttribute('uv', new TH.Float32BufferAttribute([.7, 0, .7, 1, .1, 0, .1, 1], 2));
        g.setIndex([0, 1, 2, 1, 3, 2]); g.computeVertexNormals(); scene.add(new TH.Mesh(g, mat));
      }
      if (q.kind === 'hull') {                      // cargo and bridge houses on the freighters
        const cols = [0xe4573d, 0x2a8f8b, 0xf2c14e, 0x4d6fae, 0xf4ead4, 0x8c5aa8].map(c => std(c, { roughness: .7 }));
        for (let s = q.s0 + 14; s < q.s1 - 28; s += 7.4) for (const off of [4, 8.2]) {
          const n = Math.floor(rnd() * 3.4), hd = -T.headAt(s);
          for (let i = 0; i < n; i++) { const p = T.pos(s, inner(s) + sd * off, q.H + 1.4 + i * 2.7); box(6.6, 2.6, 3, cols[Math.floor(rnd() * 6)], p.x, p.y, p.z, hd); }
        }
        const s = q.s1 - 14, hd = -T.headAt(s), p = T.pos(s, inner(s) + sd * 7, q.H);
        box(10, 6, 9, cream, p.x, p.y + 3, p.z, hd); box(8, 3.4, 10.5, cream, p.x, p.y + 7.6, p.z, hd); box(8.2, 1.2, 10.7, ink, p.x, p.y + 8, p.z, hd);
        const f = new TH.Mesh(new TH.CylinderGeometry(1.3, 1.6, 6, 12), coral); f.position.set(p.x, p.y + 12, p.z); f.castShadow = true; scene.add(f);
      }
    }

    // Ramps
    const rampTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f2b63d'; g.fillRect(0, 0, w, h); chev(g, w / 2, h * .28, 62, '#25364a'); chev(g, w / 2, h * .78, 62, '#25364a'); });
    const flyTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#2b7fd0'; g.fillRect(0, 0, w, h); chev(g, w / 2, h * .28, 62, '#fbf3e2'); chev(g, w / 2, h * .78, 62, '#7dffd9'); });
    for (const r of T.ramps) {
      const n = 10, pos = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const s = lerp(r.s0, r.s1 - .02, i / n);
        for (const [e, lo] of [[-1, 1], [-1, 0], [1, 0], [1, 1]]) { const d = r.d + e * r.hw, p = T.pos(s, d, lo ? -.05 : r.h * Math.pow(i / n, 1.35) + .03); pos.push(p.x, p.y, p.z); uv.push(e * r.hw / 5.2 + .5, (s - r.s0) / 5); }
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const e = n * 4; idx.push(e, e + 1, e + 2, e, e + 2, e + 3);
      const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new TH.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new TH.Mesh(g, new TH.MeshStandardMaterial({ map: r.glide ? flyTex : rampTex, roughness: .6, side: TH.DoubleSide })); m.castShadow = m.receiveShadow = true; scene.add(m);
    }

    // Boost pads: tide-green strips with moving chevrons
    const padTex = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#0f4a55'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) chev(g, w / 2, i * 64 + 34, 36, '#7dffd9'); });
    padTex.repeat.set(1, 1);
    const padMat = new TH.MeshBasicMaterial({ map: padTex, side: TH.DoubleSide, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    W.tick.push(t => { padTex.offset.y = -(t * 1.6) % 1; });
    const quad = (P4) => { const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute(P4.flatMap(p => [p.x, p.y, p.z]), 3)); g.setAttribute('uv', new TH.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 1, 3, 2]); scene.add(new TH.Mesh(g, padMat)); };
    for (const p of T.pads) quad([[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => T.pos(p.s + a * p.len / 2, p.d + b * p.hw, .05)));
    for (const c of T.cuts) for (const p of c.pads) quad([[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => c.at(p.u + a * p.len / 2, p.d + b * p.hw, .12)));
    for (const p of T.wallPads) quad([[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => { const s = p.s + a * p.len / 2; return T.pos(s, p.side * (hw(s) - .04), p.h + b * p.hw); }));

    // Grind rails
    const railMat = new TH.MeshStandardMaterial({ color: 0xff8a4c, emissive: 0xff5a2a, emissiveIntensity: .55, roughness: .3, metalness: .3 });
    for (const r of T.rails) {
      const curve = new TH.CatmullRomCurve3(r.pts.filter((p, i) => i % 3 === 0 || i === r.len).map(p => V(p.x, p.y, p.z)));
      const m = new TH.Mesh(new TH.TubeGeometry(curve, r.len, .15, 8), railMat); m.castShadow = true; scene.add(m);
      for (let i = 7; i < r.len; i += 9) { const p = r.at(i), c = new TH.Mesh(new TH.CylinderGeometry(.09, .16, p.y + 3, 6), cream); c.position.set(p.x, (p.y - 3) / 2 - .1, p.z); c.castShadow = true; scene.add(c); }
      const a = r.at(0), hd = a.h;                  // ring marking the way on
      const ring = new TH.Mesh(new TH.TorusGeometry(1.9, .13, 8, 28), railMat); ring.position.set(a.x, a.y + 1.3, a.z); ring.rotation.y = -hd + Math.PI / 2; scene.add(ring);
    }

    // Start arch
    const arch = T.pos(0, 0), ah = -T.headAt(0), aw = hw(0) + 5.8;
    for (const e of [-1, 1]) { const p = T.pos(0, e * aw); box(1.4, 11, 1.4, cream, p.x, p.y + 5.5, p.z, ah); box(1.8, .8, 1.8, coral, p.x, p.y + 11.3, p.z, ah); }
    const bannerTex = canvasTex(1024, 128, (g, w, h) => {
      g.fillStyle = '#10243a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e4573d'; g.fillRect(0, h - 14, w, 14);
      g.fillStyle = '#fbf3e2'; g.font = 'italic 900 78px "Avenir Next Condensed","Arial Narrow",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(T.name.toUpperCase(), w / 2, h / 2 - 4);
    });
    const banner = new TH.Mesh(new TH.BoxGeometry(.8, 3.2, aw * 2), [new TH.MeshStandardMaterial({ map: bannerTex }), new TH.MeshStandardMaterial({ map: bannerTex }), ink, ink, ink, ink]);
    banner.position.set(arch.x, arch.y + 9, arch.z); banner.rotation.y = ah; banner.castShadow = true; scene.add(banner);
    const chk = canvasTex(256, 64, (g, w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#10243a' : '#fbf3e2'; g.fillRect(i * 16, j * 16, 16, 16); } });
    scene.add(ribbon(-1.6, 1.6, s => [[-hw(s), .03], [hw(s), .03]], new TH.MeshStandardMaterial({ map: chk, polygonOffset: true, polygonOffsetFactor: -2 }), across));

    // Landmark: on the infield, as far from the road as it can get
    let lx = 0, lz = 0, far = 0; for (let x = x0; x < x1; x += 9) for (let z = z0; z < z1; z += 9) if (inside(x, z)) { const n = Math.min(near(x, z).d, toCut(x, z).d + 6); if (n > far) { far = n; lx = x; lz = z; } }
    const ly = landH(lx, lz) - 1, solid = (g, m, x, y, z) => { const o = new TH.Mesh(g, m); o.position.set(lx + x, ly + y, lz + z); o.castShadow = true; scene.add(o); return o; };
    if (TM.landmark === 'lighthouse') {
    const lhTex = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#fbf3e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#e4573d'; g.fillRect(0, 40, w, 46); g.fillRect(0, 150, w, 46); });
    const tower = new TH.Mesh(new TH.CylinderGeometry(3.2, 5.4, 38, 20), new TH.MeshStandardMaterial({ map: lhTex, roughness: .7 })); tower.position.set(lx, ly + 19, lz); tower.castShadow = true; scene.add(tower);
    const gal = new TH.Mesh(new TH.CylinderGeometry(4.6, 4.6, .8, 20), ink); gal.position.set(lx, ly + 38.4, lz); scene.add(gal);
    const lamp = new TH.Mesh(new TH.CylinderGeometry(2.2, 2.2, 4, 12), new TH.MeshBasicMaterial({ color: 0xffe9a8 })); lamp.position.set(lx, ly + 40.8, lz); scene.add(lamp);
    const cap = new TH.Mesh(new TH.ConeGeometry(3.4, 3.2, 16), coral); cap.position.set(lx, ly + 44.4, lz); scene.add(cap);
    const beam = new TH.Group(); beam.position.copy(lamp.position); scene.add(beam);
    for (const e of [0, Math.PI]) { const g = new TH.ConeGeometry(9, 130, 20, 8, true).translate(0, -65, 0), fade = []; for (let i = 0; i < g.attributes.position.count; i++) { const v = Math.pow(clamp(1 + g.attributes.position.getY(i) / 130, 0, 1), 1.5); fade.push(v, v, v); } g.setAttribute('color', new TH.Float32BufferAttribute(fade, 3)); g.rotateZ(Math.PI / 2 - .06); const m = new TH.Mesh(g, new TH.MeshBasicMaterial({ color: 0xffe2a0, vertexColors: true, transparent: true, opacity: .16, depthWrite: false, side: TH.DoubleSide, blending: TH.AdditiveBlending, fog: false })); m.rotation.y = e; beam.add(m); }
    W.tick.push(t => { beam.rotation.y = t * .5; });
    } else if (TM.landmark === 'windmill') {
      solid(new TH.CylinderGeometry(3.4, 5.6, 26, 8), std(0x6f6a8c, { flatShading: true }), 0, 13, 0); solid(new TH.ConeGeometry(4.4, 5, 8), std(0x3a3560, { flatShading: true }), 0, 28.5, 0);
      for (let i = 0; i < 10; i++) solid(new TH.BoxGeometry(1.1, 1.7, .3), new TH.MeshBasicMaterial({ color: 0xffd27a }), Math.sin(i * 2.4) * (5.3 - i * .19), 4 + i * 2.1, Math.cos(i * 2.4) * (5.3 - i * .19)).rotation.y = i * 2.4;
      const mill = new TH.Group(); mill.position.set(lx, ly + 25, lz + 4.8); for (let i = 0; i < 4; i++) { const a = new TH.Group(); a.rotation.z = i * Math.PI / 2; const s = new TH.Mesh(new TH.BoxGeometry(3, 13, .16), std(0xe6dcc0, { side: TH.DoubleSide })); s.position.set(1.5, 8.5, 0); const b = new TH.Mesh(new TH.BoxGeometry(.4, 15, .4), std(0x4a3f52)); b.position.y = 7.5; a.add(s, b); mill.add(a); } scene.add(mill); W.tick.push(t => { mill.rotation.z = t * .45; });
    } else if (TM.landmark === 'kilns') {
      const puffs = [], pm = new TH.MeshStandardMaterial({ color: 0xf0e2d0, transparent: true, opacity: .55, roughness: 1, depthWrite: false });
      for (const [x, z, k] of [[0, 0, 1.25], [11, 7, .95], [-9, 9, .85], [2, -13, 1]]) {
        solid(new TH.LatheGeometry([[5, 0], [5.6, 4], [5.2, 9], [3.4, 15], [2, 20], [1.9, 24], [2.3, 25]].map(p => new TH.Vector2(p[0] * k, p[1] * k)), 20), std(0xb5623d, { side: TH.DoubleSide }), x, 0, z); solid(new TH.TorusGeometry(5.45 * k, .3, 6, 24).rotateX(Math.PI / 2), std(0x7a3b2a), x, 6 * k, z); solid(new TH.BoxGeometry(2.4 * k, 3.4 * k, .6), new TH.MeshBasicMaterial({ color: 0xff9a3d }), x, 2 * k, z + 5.3 * k);
        for (let i = 0; i < 6; i++) { const p = new TH.Mesh(new TH.IcosahedronGeometry(1.6 * k, 1), pm); scene.add(p); puffs.push({ p, x: lx + x, z: lz + z, y: ly + 25 * k, o: i / 6 }); }
      }
      W.tick.push(t => { for (const q of puffs) { const f = (t * .07 + q.o) % 1; q.p.position.set(q.x + f * 14, q.y + f * 24, q.z + Math.sin(f * 5) * 2); q.p.scale.setScalar((.6 + f * 2.2) * Math.min(1, (1 - f) * 4)); } });
    } else {
      solid(new TH.CylinderGeometry(7, 8, 9, 20), std(0xdfeaf2), 0, 4.5, 0); solid(new TH.TorusGeometry(7.1, .35, 8, 28).rotateX(Math.PI / 2), coral, 0, 9, 0);
      const dome = new TH.Group(); dome.position.set(lx, ly + 9, lz); const d = new TH.Mesh(new TH.SphereGeometry(7, 26, 14, 0, TAU, 0, Math.PI / 2), std(0x8fb6cc, { metalness: .5, roughness: .3 })), sl = new TH.Mesh(new TH.BoxGeometry(5.6, 6.2, 1.7), ink), tb = new TH.Mesh(new TH.CylinderGeometry(.8, 1.1, 8, 14).rotateZ(-.8), brass); sl.position.set(3.4, 3.4, 0); tb.position.set(4.6, 5.4, 0); d.castShadow = true; dome.add(d, sl, tb); scene.add(dome); W.tick.push(t => { dome.rotation.y = t * .08; });
      for (let i = 0; i < 6; i++) solid(new TH.BoxGeometry(1.2, 2, .3), new TH.MeshBasicMaterial({ color: 0xffd98a }), Math.sin(i * 1.05) * 7.5, 4.6, Math.cos(i * 1.05) * 7.5).rotation.y = i * 1.05;
    }

    // Town, trees and sea-glass spires scattered on dry land clear of the track
    const winTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.fillStyle = '#6a4a3a'; g.fillRect(14 + i * 40, 18 + j * 56, 22, 32); g.fillStyle = (i + j) % 3 ? '#ffd98a' : '#4f7f93'; g.fillRect(17 + i * 40, 21 + j * 56, 16, 26); } });
    const litTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd98a'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if ((i + j) % 3) g.fillRect(17 + i * 40, 21 + j * 56, 16, 26); });
    const wallsM = TM.wallsC.map(c => new TH.MeshStandardMaterial(Object.assign({ color: c, map: winTex, roughness: .9 }, TM.lit ? { emissive: 0xffffff, emissiveMap: litTex, emissiveIntensity: TM.lit } : {}))), roofM = TM.roofs.map(c => std(c));
    const roofG = new TH.CylinderGeometry(.01, .72, 1, 4, 1).rotateY(Math.PI / 4), spots = [];
    const railClear = (x, z, r) => T.rails.every(q => q.pts.every(p => Math.hypot(p.x - x, p.z - z) > r + 3.5));
    const free = (x, z, r) => { const n = near(x, z); return railClear(x, z, r) && n.d > n.e + r + 2 && toCut(x, z).d > r + 1.5 && Math.hypot(x - lx, z - lz) > 9 + r && spots.every(q => Math.hypot(q.x - x, q.z - z) > q.r + r); };
    for (let i = 0, n = 0; i < 900 && n < TM.houses; i++) {
      const x = lerp(x0, x1, rnd()), z = lerp(z0, z1, rnd()); if (!inside(x, z) || !free(x, z, 5)) continue;
      const y = landH(x, z); if (y < 1.6) continue; spots.push({ x, z, r: 5 }); n++;
      const w = 5 + rnd() * 3, d = 5 + rnd() * 2, h = 5 + Math.floor(rnd() * 3) * 2.4, ry = Math.round(rnd() * 4) * Math.PI / 4;
      box(w, h + 2, d, wallsM[Math.floor(rnd() * wallsM.length)], x, y + h / 2 - 1, z, ry); const rf = new TH.Mesh(roofG, roofM[Math.floor(rnd() * roofM.length)]); rf.scale.set(w * 1.15, 3, d * 1.15); rf.position.set(x, y + h + 1.5, z); rf.rotation.y = ry; rf.castShadow = true; scene.add(rf);
    }
    const trees = []; for (let i = 0; i < 5000 && trees.length < TM.trees; i++) { const x = lerp(x0 - 25, x1 + 25, rnd()), z = lerp(z0 - 25, z1 + 25, rnd()); if (!free(x, z, 1.5)) continue; const y = landH(x, z); if (y > 1.7) { trees.push({ x, y, z, s: .8 + rnd() * .9 }); spots.push({ x, z, r: 1.4 }); } }
    const inst = (g, m, list, f) => { const I = new TH.InstancedMesh(g, m, list.length), M = new TH.Object3D(); list.forEach((q, i) => { f(M, q, i); M.updateMatrix(); I.setMatrixAt(i, M.matrix); }); I.castShadow = true; scene.add(I); return I; };
    const leafs = TM.leaf.map(c => std(c, { flatShading: true })), at = (y, f) => (o, q, i) => { o.position.set(q.x, q.y + y * q.s, q.z); o.scale.setScalar(q.s); o.rotation.set(0, i * 1.7, 0); if (f) f(o, q, i); };
    if (TM.tree === 'round') {
      inst(new TH.CylinderGeometry(.18, .28, 2, 6), std(0x7a5238), trees, at(.8));
      inst(new TH.IcosahedronGeometry(1.7, 0), leafs[0], trees, at(2.9, (o, q) => o.scale.set(q.s, q.s * 1.35, q.s))); inst(new TH.IcosahedronGeometry(1.15, 0), leafs[1], trees, at(4.5, (o, q, i) => o.rotation.set(1, i * 2, 0)));
    } else if (TM.tree === 'pine') {
      inst(new TH.CylinderGeometry(.18, .26, 1.6, 6), std(0x5f4636), trees, at(.6));
      [[2, 3, 2.2], [1.6, 2.6, 3.9], [1.1, 2.2, 5.4]].forEach(([r, h, y]) => { inst(new TH.ConeGeometry(r, h, 7), leafs[0], trees, at(y)); inst(new TH.ConeGeometry(r * .66, h * .55, 7), leafs[1], trees, at(y + h * .27)); });
    } else if (TM.tree === 'willow') {
      inst(new TH.CylinderGeometry(.22, .5, 4.6, 7), std(0x4a4250), trees, at(2)); inst(new TH.SphereGeometry(2.3, 9, 6, 0, TAU, 0, Math.PI * .55), leafs[0], trees, at(3.8));
      for (let k = 0; k < 5; k++) inst(new TH.ConeGeometry(.62, 3.1, 5).rotateX(Math.PI).translate(Math.cos(k * 1.257) * 1.7, 2.7, Math.sin(k * 1.257) * 1.7), leafs[1], trees, at(0));
      const some = trees.filter((q, i) => i % 2 === 0), glow = inst(new TH.SphereGeometry(.36, 10, 8).scale(1, 1.25, 1).translate(1.9, 1.7, .4), new TH.MeshBasicMaterial({ color: 0xffffff }), some, at(0)); some.forEach((q, i) => glow.setColorAt(i, new TH.Color(TM.lamps[i % 3])));
    } else {
      inst(new TH.CapsuleGeometry(.42, 3, 4, 9), leafs[0], trees, at(1.8)); for (const e of [-1, 1]) { inst(new TH.CapsuleGeometry(.25, .7, 3, 8).rotateZ(Math.PI / 2).translate(e * .75, 1.7 + e * .35, 0), leafs[0], trees, at(0)); inst(new TH.CapsuleGeometry(.25, 1, 3, 8).translate(e * 1.18, 2.35 + e * .35, 0), leafs[1], trees, at(0)); }
      inst(new TH.IcosahedronGeometry(.22, 0), std(0xff7fa0), trees, at(3.85));
    }
    const tufts = []; for (let i = 0; i < 620; i++) { const s = rnd() * T.L, sd = rnd() < .5 ? -1 : 1, room = T.edge(s, sd) - T.halfW(s); if (room < 3 || T.inGap(s) || T.mouthAt(s, sd)) continue; const d = sd * (T.halfW(s) + 1.3 + rnd() * (room - 1.8)), p = T.pos(s, d); if (railClear(p.x, p.z, -2)) tufts.push({ x: p.x, y: p.y, z: p.z, s: .6 + rnd() * .7, r: rnd() * 6 }); }
    for (const a of [-.35, .1, .45]) inst(new TH.ConeGeometry(.13, .95, 4).translate(0, .42, 0).rotateZ(a), std(TM.tuft[a > .3 ? 1 : 0], { flatShading: true }), tufts, (o, q) => { o.position.set(q.x, q.y, q.z); o.scale.setScalar(q.s); o.rotation.set(0, q.r, 0); });
    const spires = []; for (let i = 0; i < 1500 && spires.length < TM.spires; i++) { const s = rnd() * T.L, side = rnd() < .5 ? -1 : 1, p = T.pos(s, side * (T.edge(s, side) + 6 + rnd() * 26)); if (T.wallAt(s, side) || !free(p.x, p.z, 1) || landH(p.x, p.z) > .4) continue; spires.push({ x: p.x, z: p.z, s: 1 + rnd() * 1.9, r: rnd() * 6 }); }
    const glass = new TH.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: TM.wave ? .82 : 1, roughness: TM.wave ? .15 : .95, metalness: .1, emissive: TM.spireE, emissiveIntensity: .28, flatShading: true });
    const gI = inst(new TH.ConeGeometry(1.3, 7, 5), glass, spires, (o, q) => { o.position.set(q.x, q.s * 2.4, q.z); o.scale.set(q.s, q.s, q.s); o.rotation.set(Math.sin(q.r) * .16, q.r, Math.cos(q.r) * .16); });
    spires.forEach((q, i) => gI.setColorAt(i, new TH.Color(TM.spire[i % TM.spire.length])));

    // Sailboats and gulls
    const sailG = new TH.BufferGeometry(); sailG.setAttribute('position', new TH.Float32BufferAttribute([0, 1, 0, 0, 9, 0, 4.4, 1.4, 0, -.4, 1.4, 0, -.4, 7.6, 0, -2.8, 1.4, 0], 3)); sailG.computeVertexNormals();
    const boats = []; const sailM = [cream, coral, std(0xf2c14e)].map(m => { m = m.clone(); m.side = TH.DoubleSide; return m; });
    for (let i = 0; i < TM.boats; i++) { const a = i / 16 * TAU, b = new TH.Group(), R = 60 + rnd() * 160; b.position.set((x0 + x1) / 2 + Math.cos(a) * ((x1 - x0) / 2 + R), 0, (z0 + z1) / 2 + Math.sin(a) * ((z1 - z0) / 2 + R)); const h = new TH.Mesh(new TH.CylinderGeometry(1.3, .6, 1.2, 8).scale(2.9, 1, 1), i % 2 ? ink : teal); b.add(h, new TH.Mesh(sailG, sailM[i % 3])); b.rotation.y = rnd() * 6; b.scale.setScalar(1.3); scene.add(b); boats.push(b); }
    const gulls = []; for (let i = 0; i < TM.birds; i++) { const g = new TH.Group(), wg = new TH.PlaneGeometry(1.5, .45).translate(.75, 0, 0).rotateX(-Math.PI / 2), m = new TH.MeshBasicMaterial({ color: 0xfff8ea, side: TH.DoubleSide }), l = new TH.Mesh(wg, m), r = new TH.Mesh(wg, m); r.rotation.y = Math.PI; g.add(l, r); scene.add(g); gulls.push({ g, l, r, a: rnd() * 6, R: 30 + rnd() * 70, y: 24 + rnd() * 20, v: .1 + rnd() * .12 }); }
    W.tick.push(t => {
      boats.forEach((b, i) => { b.position.y = Math.sin(t * .8 + i) * .25; b.rotation.z = Math.sin(t * .6 + i * 2) * .06; });
      for (const q of gulls) { const a = q.a + t * q.v; q.g.position.set(lx + Math.cos(a) * q.R, q.y, lz + Math.sin(a) * q.R); q.g.rotation.y = -a; const f = Math.sin(t * 7 + q.a) * .5; q.l.rotation.z = f; q.r.rotation.z = -f; }
    });

    // Bunting over the front straight
    const flagG = new TH.BufferGeometry(); flagG.setAttribute('position', new TH.Float32BufferAttribute([0, 0, -.55, 0, 0, .55, 0, -1.3, 0], 3)); flagG.computeVertexNormals();
    const flags = []; for (const s of [28, 56, 84, 112].filter(s => s < T.segs[0].length - 6)) { const e = hw(s) + 5.6; for (const sd of [-1, 1]) { const p = T.pos(s, sd * e); box(.35, 9, .35, cream, p.x, p.y + 4.5, p.z); } for (let i = 0; i <= 22; i++) { const f = i / 22, p = T.pos(s, lerp(-e, e, f), 9 - Math.sin(f * Math.PI) * 1.6); flags.push({ x: p.x, y: p.y, z: p.z, h: -T.headAt(s) }); } }
    const fI = inst(flagG, new TH.MeshStandardMaterial({ side: TH.DoubleSide, roughness: .9 }), flags, (o, q) => { o.position.set(q.x, q.y, q.z); o.rotation.set(0, q.h, 0); });
    flags.forEach((q, i) => fI.setColorAt(i, new TH.Color(TM.flags[i % 4])));

    // Lamps along the road at night
    if (TM.lamps) {
      const L = []; for (let s = 6; s < T.L; s += 22) for (const sd of [-1, 1]) if (!T.wallAt(s, sd) && !T.inGap(s) && !T.mouthAt(s, sd)) { const p = T.pos(s, sd * (T.edge(s, sd) + .7)); L.push({ x: p.x, y: p.y, z: p.z }); }
      inst(new TH.CylinderGeometry(.07, .1, 3.4, 6), ink, L, (o, q) => o.position.set(q.x, q.y + 1.5, q.z)); const g = inst(new TH.SphereGeometry(.42, 12, 10).scale(1, 1.2, 1), new TH.MeshBasicMaterial({ color: 0xffffff }), L, (o, q) => o.position.set(q.x, q.y + 3.4, q.z)); g.castShadow = false;
      const pool = inst(new TH.CircleGeometry(3.4, 20).rotateX(-Math.PI / 2), new TH.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .13, depthWrite: false, blending: TH.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }), L, (o, q) => o.position.set(q.x, q.y + .12, q.z)); pool.castShadow = false; L.forEach((q, i) => { const c = new TH.Color(TM.lamps[i % 3]); g.setColorAt(i, c); pool.setColorAt(i, c); });
    }
    // Snow, fireflies or drifting dust in a box that follows the camera
    if (TM.ambient) {
      const A = TM.ambient, g = new TH.BufferGeometry(), P = new Float32Array(A.n * 3); for (let i = 0; i < P.length; i++) P[i] = rnd() * 70; g.setAttribute('position', new TH.BufferAttribute(P, 3));
      const m = new TH.ShaderMaterial({ transparent: true, depthWrite: false, blending: A.glow ? TH.AdditiveBlending : TH.NormalBlending, uniforms: { t: { value: 0 }, c: { value: new TH.Vector3() }, col: col(A.col), px: { value: 800 } },
        vertexShader: `uniform float t,px; uniform vec3 c; varying float a; void main(){ vec3 p=position+vec3(t*${A.drift.toFixed(2)}+sin(t*.7+position.z)*1.5,-t*${A.fall.toFixed(2)},sin(t*.5+position.x)*1.5); p=mod(p-c,70.)-35.+c; vec4 q=viewMatrix*vec4(p,1.); a=smoothstep(35.,18.,length(p-c))*${A.glow ? '(.35+.65*sin(t*2.5+position.x*9.))' : '.85'}; gl_PointSize=${A.size.toFixed(2)}*px/max(.5,-q.z); gl_Position=projectionMatrix*q; }`,
        fragmentShader: 'uniform vec3 col; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(col,max(0.,a)*smoothstep(1.,.2,d)); }' });
      const o = new TH.Points(g, m); o.frustumCulled = false; scene.add(o); W.tick.push((t, cam) => { m.uniforms.t.value = t; m.uniforms.c.value.copy(cam.position); m.uniforms.px.value = innerHeight * Math.min(devicePixelRatio, 2); });
    }
    W.update = (t, cam, focus) => { for (const f of W.tick) f(t, cam); sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDir, 150); };
    return W;
  }
  G.World = { build };
})(window);
