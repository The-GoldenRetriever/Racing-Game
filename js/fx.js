// Particles, plus synthesised sound and music.
(function (G) {
  'use strict';
  const TH = G.THREE;

  function particles(scene, max) {
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), siz = new Float32Array(max), P = [];
    for (let i = 0; i < max; i++) P.push({ life: 0 });
    const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.BufferAttribute(pos, 3)); g.setAttribute('col', new TH.BufferAttribute(col, 4)); g.setAttribute('siz', new TH.BufferAttribute(siz, 1));
    const m = new TH.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: innerHeight } },
      vertexShader: 'attribute vec4 col; attribute float siz; uniform float px; varying vec4 c; void main(){ c=col; vec4 q=modelViewMatrix*vec4(position,1.); gl_PointSize=siz*px/max(.1,-q.z); gl_Position=projectionMatrix*q; }',
      fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=c.a*smoothstep(1.,.35,d); if(a<.01) discard; gl_FragColor=vec4(c.rgb+(1.-smoothstep(0.,.4,d))*.35*c.a,a); }' });
    const pts = new TH.Points(g, m); pts.frustumCulled = false; scene.add(pts); let head = 0; const tmp = new TH.Color();
    return {
      add(x, y, z, vx, vy, vz, hex, size, life, o) { const p = P[head]; head = (head + 1) % max; tmp.setHex(hex, TH.LinearSRGBColorSpace); Object.assign(p, { x, y, z, vx, vy, vz, r: tmp.r, g: tmp.g, b: tmp.b, size, life, max: life, grav: 0, grow: 0, a: 1 }, o); },
      step(dt) {
        for (let i = 0; i < max; i++) { const p = P[i]; if (p.life <= 0) { siz[i] = 0; continue; } p.life -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt; const f = Math.max(0, p.life / p.max); pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; col[i * 4] = p.r; col[i * 4 + 1] = p.g; col[i * 4 + 2] = p.b; col[i * 4 + 3] = p.a * f; siz[i] = p.size; }
        g.attributes.position.needsUpdate = g.attributes.col.needsUpdate = g.attributes.siz.needsUpdate = true; m.uniforms.px.value = innerHeight * Math.min(devicePixelRatio, 2) * .9;
      },
    };
  }

  const TIER = [0xd9e6ea, 0x5dffb0, 0xffc23d, 0xd08bff];
  const R = (a) => (Math.random() - .5) * a;
  function kartFx(fx, k, y0) {
    if (k.state === 'RESPAWN') return;
    const c = Math.cos(k.dir + k.slip), s = Math.sin(k.dir + k.slip), rear = e => [k.x - c * .95 - s * e * .8, k.y + .12, k.z - s * .95 + c * e * .8];
    if (k.driftDir && k.state === 'GROUND') for (const e of [-1, 1]) { const [x, y, z] = rear(e), n = k.tier ? 2 : 1; for (let i = 0; i < n; i++) fx.add(x, y, z, -c * 3 + R(5), 2 + Math.random() * 3.5, -s * 3 + R(5), TIER[k.tier], k.tier ? .2 + k.tier * .05 : .3, k.tier ? .35 : .4, k.tier ? { grav: 14 } : { grow: 1, a: .5 }); }
    if (k.offroad && k.state === 'GROUND' && k.speed > 6) { const [x, y, z] = rear(Math.random() < .5 ? -1 : 1); fx.add(x, y, z, R(3), 1.6 + Math.random() * 2, R(3), G.Themes[G.Track.def.theme].dust, .5, .55, { grow: 1.6, a: .6 }); }
    if (k.boostT > 0 && Math.random() < .7) { const [x, y, z] = rear(R(1)); fx.add(x, y + .4, z, R(2), R(2), R(2), 0xeafff8, .4, .3, { grow: 1.4, a: .4 }); }
    if (k.state === 'RAIL' && k.railUp <= .01) for (let i = 0; i < 3; i++) fx.add(k.x + R(.4), k.y, k.z + R(.4), -c * 7 + R(6), 1 + Math.random() * 4, -s * 7 + R(6), i && k.tier ? TIER[k.tier] : i ? 0xffb45a : 0xfff0c0, k.tier ? .24 : .17, .4, { grav: 16 });
    if (k.state === 'WALL' && k.speed > 5) { const hd = k.loc.h, sd = k.wall.side; fx.add(k.x - c, k.y + R(1.2), k.z - s, Math.sin(hd) * sd * 3 + R(3), R(3), -Math.cos(hd) * sd * 3 + R(3), k.tier ? TIER[k.tier] : 0xbff5ea, .28, .4, { a: k.tier ? 1 : .7 }); }
    if (k.glide) for (const e of [-1, 1]) { const sc = Math.cos(k.dir), ss = Math.sin(k.dir); fx.add(k.x - ss * e * 2.2 - sc * .8, k.y + 3.1, k.z + sc * e * 2.2 - ss * .8, -sc * 2, 0, -ss * 2, 0xfbfdff, .16, .45, { a: .55 }); }
    if (k.jumpCharge >= G.Phys.TUNE.jumpNeed) { const a = Math.random() * 6.3; fx.add(k.x + Math.cos(a) * 1.5, k.y + .1, k.z + Math.sin(a) * 1.5, c * k.speed - Math.cos(a) * 3, 1.5, s * k.speed - Math.sin(a) * 3, k.jumpCharge >= 1 ? 0xffd45e : 0x9fe8ff, .2, .3, {}); }
  }
  function burst(fx, k, hex, n, v) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3; fx.add(k.x, k.y + .4, k.z, Math.cos(k.dir) * k.speed * .8 + Math.cos(a) * v, 1 + Math.random() * v * .7, Math.sin(k.dir) * k.speed * .8 + Math.sin(a) * v, hex, .28, .5, { grav: 9 }); } }

  // ---- Sound -------------------------------------------------------------
  const S = { on: false, muted: false };
  S.start = () => {
    if (S.on) { S.ctx.resume(); return; }
    const A = G.AudioContext || G.webkitAudioContext; if (!A) return; const c = S.ctx = new A(); S.on = true;
    const out = S.out = c.createGain(); out.gain.value = S.muted ? 0 : S.vol.fx; const cp = c.createDynamicsCompressor(); out.connect(cp); cp.connect(c.destination);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; S.nb = nb;
    const loopN = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out); s.start(); return { b, g }; };
    S.skid = loopN('bandpass', 1400, 2.5); S.grind = loopN('bandpass', 3100, 7); S.wind = loopN('lowpass', 500, .5);
    const eg = S.eg = c.createGain(); eg.gain.value = 0; const ef = S.ef = c.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 600; ef.connect(eg); eg.connect(out);
    S.osc = [['sawtooth', 1, .5], ['square', .5, .35], ['triangle', 2.01, .25]].map(([t, m, v]) => { const o = c.createOscillator(), g = c.createGain(); o.type = t; g.gain.value = v; o.connect(g); g.connect(ef); o.start(); return { o, m }; });
    S.mus = c.createGain(); S.mus.gain.value = S.vol.music * .43 / Math.max(.05, S.vol.fx); S.mus.connect(out); S.next = c.currentTime + .1; S.stepN = 0;
  };
  const tone = (f, t, d, type, v, dest, f2) => { const c = S.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(dest || S.out); o.start(t); o.stop(t + d + .02); };
  const hiss = (t, d, f, v, type, dest, f2) => { const c = S.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = S.nb; b.type = type || 'highpass'; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(b); b.connect(g); g.connect(dest || S.out); s.start(t, Math.random()); s.stop(t + d + .02); };
  S.sfx = n => {
    if (!S.on) return; const t = S.ctx.currentTime;
    ({
      hop: () => tone(280, t, .12, 'triangle', .22, null, 430), jump: () => tone(240, t, .25, 'triangle', .3, null, 760),
      boost: () => { hiss(t, .55, 500, .4, 'bandpass', null, 3800); tone(150, t, .4, 'sawtooth', .12, null, 420); },
      tier1: () => tone(780, t, .12, 'square', .09), tier2: () => { tone(930, t, .1, 'square', .1); tone(1170, t + .06, .12, 'square', .1); }, tier3: () => [1040, 1310, 1570].forEach((f, i) => tone(f, t + i * .05, .14, 'square', .1)),
      trick: () => [620, 830, 1240].forEach((f, i) => tone(f, t + i * .045, .14, 'triangle', .2)), rail: () => { tone(1900, t, .3, 'triangle', .16, null, 900); hiss(t, .15, 3000, .25); }, clank: () => tone(1700, t, .15, 'triangle', .14, null, 1100),
      wall: () => hiss(t, .3, 900, .35, 'bandpass'), land: () => { tone(110, t, .16, 'sine', .4, null, 55); hiss(t, .12, 400, .15, 'lowpass'); }, bump: () => { tone(150, t, .16, 'square', .22, null, 60); hiss(t, .1, 700, .3, 'lowpass'); }, knock: () => tone(210, t, .1, 'square', .1, null, 110),
      draft: () => hiss(t, .5, 900, .3, 'bandpass', null, 2600), fall: () => tone(520, t, .8, 'triangle', .25, null, 90), beep: () => tone(440, t, .22, 'square', .2), go: () => { tone(880, t, .6, 'square', .2); tone(1320, t, .6, 'square', .1); },
      pearl: () => { tone(1320, t, .09, 'sine', .22); tone(1760, t + .05, .14, 'sine', .2); }, unlock: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .09, .35, 'triangle', .22)), smash: () => { [2100, 2750, 3400].forEach((f, i) => tone(f, t + i * .025, .12, 'triangle', .12)); hiss(t, .12, 5000, .22); }, item: () => { tone(740, t, .1, 'triangle', .2); tone(1110, t + .08, .16, 'triangle', .2); }, tick: () => tone(900, t, .03, 'square', .05),
      spun: () => { tone(620, t, .75, 'sawtooth', .16, null, 110); hiss(t, .5, 1300, .22, 'bandpass'); }, gotcha: () => [880, 1175].forEach((f, i) => tone(f, t + i * .07, .13, 'square', .1)), pop: () => tone(420, t, .1, 'sine', .4, null, 1500),
      smash2: () => { S.sfx('smash'); [1568, 2093].forEach((f, i) => tone(f, t + .06 + i * .07, .16, 'triangle', .16)); }, glide: () => { hiss(t, .5, 700, .4, 'bandpass', null, 2200); tone(330, t, .3, 'triangle', .16, null, 660); },
      squawk: () => [0, .16].forEach(o => tone(1250, t + o, .13, 'sawtooth', .13, null, 700)), use_stone: () => hiss(t, .2, 1500, .3, 'bandpass', null, 3500), use_gull: () => tone(700, t, .18, 'sawtooth', .1, null, 1200), use_kelp: () => tone(300, t, .2, 'sine', .3, null, 120), use_bubble: () => tone(300, t, .3, 'sine', .3, null, 900),
      use_horn: () => { tone(98, t, .8, 'sawtooth', .4); tone(147, t, .8, 'square', .16); }, use_torpedo: () => { hiss(t, 1.2, 300, .5, 'lowpass', null, 2600); tone(90, t, 1, 'sawtooth', .25, null, 320); },
      use_marlin: () => tone(330, t, .5, 'triangle', .3, null, 990), hunted: () => [0, .2, .4].forEach(o => tone(988, t + o, .12, 'square', .14)), dive: () => tone(1500, t, .5, 'sawtooth', .16, null, 260), strike: () => { hiss(t, .5, 900, .5, 'lowpass'); tone(80, t, .5, 'sine', .6, null, 35); }, dodged: () => [784, 1047, 1568].forEach((f, i) => tone(f, t + i * .06, .18, 'square', .13)), blocked: () => { tone(520, t, .12, 'square', .16, null, 240); hiss(t, .1, 2500, .25); },
      lap: () => [660, 880, 990].forEach((f, i) => tone(f, t + i * .09, .2, 'square', .13)), win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, t + i * .13, .3, 'square', .14)), ui: () => tone(600, t, .07, 'triangle', .16),
    }[n] || (() => {}))();
  };
  S.engine = (k, live) => {
    if (!S.on) return; const t = S.ctx.currentTime, v = Math.abs(k.speed), set = (p, x) => p.setTargetAtTime(x, t, .05);
    const f = 52 + v * 3.1 + (k.boostT > 0 ? 24 : 0) + (k.state === 'AIR' ? 14 : 0); for (const o of S.osc) set(o.o.frequency, f * o.m); set(S.ef.frequency, 320 + v * 38); set(S.eg.gain, live ? .1 : 0);
    set(S.skid.g.gain, live && k.driftDir && k.state === 'GROUND' ? .13 : 0); set(S.skid.b.frequency, 1100 + k.tier * 260); set(S.grind.g.gain, live && k.state === 'RAIL' && k.railUp <= 0 ? .28 : live && k.state === 'WALL' ? .06 : 0); set(S.wind.g.gain, live ? v / 40 * (k.glide ? .34 : .13) : 0);
  };
  S.mute = () => { S.muted = !S.muted; if (S.on) S.out.gain.setTargetAtTime(S.muted ? 0 : S.vol.fx, S.ctx.currentTime, .02); return S.muted; };
  // Four original looping tunes, one per track. Each: tempo, swing, eight one-bar chords, and two picked lead patterns.
  const TUNES = [
    { bpm: 132, sw: .12, wave: 'square', ch: [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [57, 60, 64, 67], [50, 53, 57, 60], [55, 59, 62, 65], [53, 57, 60, 64], [52, 55, 59, 62]], lead: [[3, 0, 0, 2, 0, 3, 0, 0, 1, 0, 2, 0, 3, 0, 2, 0], [0, 0, 3, 0, 2, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0]] },
    { bpm: 118, sw: .26, wave: 'triangle', ch: [[52, 55, 59, 62], [52, 55, 59, 62], [57, 60, 64, 67], [57, 60, 64, 67], [48, 52, 55, 59], [54, 57, 60, 64], [59, 62, 65, 69], [59, 63, 66, 69]], lead: [[0, 0, 2, 0, 0, 0, 3, 0, 0, 1, 0, 0, 2, 0, 0, 0], [3, 0, 0, 0, 2, 0, 1, 0, 0, 0, 3, 0, 0, 2, 0, 1]] },
    { bpm: 144, sw: 0, wave: 'sawtooth', ch: [[45, 49, 52, 55], [45, 49, 52, 55], [46, 50, 53, 57], [46, 50, 53, 57], [45, 49, 52, 55], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 58]], lead: [[3, 2, 3, 0, 1, 0, 2, 0, 3, 2, 3, 0, 1, 2, 0, 0], [0, 3, 0, 2, 0, 3, 0, 1, 2, 0, 1, 0, 3, 0, 3, 0]] },
    { bpm: 126, sw: .06, wave: 'sine', ch: [[53, 57, 60, 64], [55, 59, 62, 66], [52, 55, 59, 62], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 66], [48, 52, 55, 59], [48, 52, 55, 62]], lead: [[1, 0, 2, 0, 3, 0, 2, 0, 1, 0, 3, 0, 2, 0, 0, 0], [3, 0, 0, 2, 0, 0, 3, 0, 0, 2, 0, 0, 1, 0, 2, 0]] },
  ], hz = m => 440 * Math.pow(2, (m - 69) / 12);
  S.tune = 0; S.vol = { music: .7, fx: .8 };
  S.setVol = (m, f) => { S.vol = { music: m, fx: f }; if (S.on) { S.mus.gain.setTargetAtTime(m * .43 / Math.max(.05, f), S.ctx.currentTime, .05); if (!S.muted) S.out.gain.setTargetAtTime(f, S.ctx.currentTime, .05); } };
  S.music = fast => {
    if (!S.on || S.ctx.state !== 'running') return; const U = TUNES[S.tune % TUNES.length], c = S.ctx, dt = 60 / (U.bpm * (fast ? 1.11 : 1)) / 4; if (S.next < c.currentTime - .3) S.next = c.currentTime;
    while (S.next < c.currentTime + .14) {
      const n = S.stepN++, st = n % 16, bar = Math.floor(n / 16), ch = U.ch[bar % 8], t = S.next + (st % 2 ? dt * U.sw : 0), m = S.mus;
      if (st % 8 === 0 || st === 10) { tone(140, t, .16, 'sine', .8, m, 45); } if (st % 8 === 4) hiss(t, .13, 1500, .38, 'highpass', m); if (st % 2 === 0) hiss(t, .035, 7500, .15, 'highpass', m);
      if ([0, 3, 6, 8, 11, 14].includes(st)) tone(hz(ch[0] - 12 + (st === 14 ? 7 : 0)), t, dt * 2, 'triangle', .55, m); if ([2, 6, 7, 10, 14].includes(st)) for (const q of ch.slice(1)) tone(hz(q + 12), t, .11, 'sawtooth', .07, m);
      const l = U.lead[bar % 2][(st + (bar % 16 > 7 ? 4 : 0)) % 16]; if (l) tone(hz(ch[l] + 24 - (bar % 4 === 3 && st > 8 ? 12 : 0)), t, .22, U.wave, U.wave === 'sine' ? .24 : U.wave === 'triangle' ? .2 : U.wave === 'sawtooth' ? .075 : .11, m); S.next += dt;
    }
  };
  G.Fx = { particles, kartFx, burst, TIER }; G.Snd = S;
})(window);
