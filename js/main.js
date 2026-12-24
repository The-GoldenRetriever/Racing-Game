// Game loop, input, race modes, camera and HUD. Menus are in js/menu.js, saving and scoring in js/progress.js.
(function (G) {
  'use strict';
  const TH = G.THREE, T = G.Track, P = G.Phys, { clamp, lerp, wrapA } = G.KU, $ = id => document.getElementById(id);
  const DT = 1 / 120, Q = new URLSearchParams(location.search), DEMO = Q.has('demo'), TEST = Q.has('autopilot'), AUTO = TEST && Q.get('autopilot') !== '0', LAPS = ((DEMO || TEST) && +Q.get('laps')) || 3, FAST = (DEMO && +Q.get('fast')) || 1;
  const LEVELS = [['Calm', 0.15], ['Choppy', 0.5], ['Storm', 0.95]];

  const renderer = new TH.WebGLRenderer({ canvas: $('view'), antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = TH.PCFSoftShadowMap;
  renderer.toneMapping = TH.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const cam = new TH.PerspectiveCamera(62, 1, 0.2, 2600), lines = $('lines'), lg = lines.getContext('2d');
  let scene, world, fx, drawItems, map2d;
  function size() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); lines.width = innerWidth; lines.height = innerHeight; }
  addEventListener('resize', size); size();

  const storage = {
    get(k) { try { return JSON.parse(localStorage.getItem('tidebreak.' + k)); } catch (e) { return null; } },
    set(k, v) { if (DEMO && !Q.has('save')) return; try { localStorage.setItem('tidebreak.' + k, JSON.stringify(v)); } catch (e) { /* private mode or full */ } },
    del(k) { try { localStorage.removeItem('tidebreak.' + k); } catch (e) { /* private mode */ } },
  };
  const prog = G.Progress.create(storage), save = prog.d;
  // A CPU can drive in the developer modes, so those never post. ?board=test uses a separate board whose times vanish after an hour.
  const ladder = G.Ladder.create({ storage, test: Q.get('board') === 'test', locked: (DEMO || TEST) && Q.get('board') !== 'test', name: () => save.name, runs: () => G.TrackDefs.map(t => t.id).filter(id => save.rec[id].tt).map(id => { const g = prog.ghost(id) || {}; return { track: id, time: save.rec[id].tt, ri: g.racer == null ? save.racer : g.racer, body: g.body || save.body }; }) });
  // mode: menu, load, intro, count, race, done, podium. kind: race, cup, trial, online.
  let items = null, mode = 'menu', kind = 'race', field = [], karts = [], models = [], ais = [], me = null, raceT = 0, countT = 0, introT = 0, gasT = 0, acc = 0, time = 0, paused = false, lastPlace = 0, lapStart = 0, bestLap = 0, hintT = 0, seen = {}, doneT = 0, menu = null;
  let rec = null, ghost = null, podium = null, confT = 0;
  let room = null, ses = null, final = null, simT = 0, going = false, level = 1, boardT = 0;      // online: see the Online section

  // ---- Tracks: each keeps its own scene, built the first time it is needed
  const built = {};
  function loadTrack(id) {
    T.load(id); let b = built[id];
    if (!b) {
      const sc = new TH.Scene(), w = G.World.build(sc), B = w.bounds, S = 316 / Math.max(B.x1 - B.x0, B.z1 - B.z0), mx = x => 180 + (x - (B.x0 + B.x1) / 2) * S, mz = z => 180 + (z - (B.z0 + B.z1) / 2) * S;
      const path = new Path2D(); for (let i = 0; i <= T.N; i++) path[i ? 'lineTo' : 'moveTo'](mx(T.x[i]), mz(T.z[i]));
      const rails = T.rails.map(r => { const p = new Path2D(); r.pts.forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](mx(q.x), mz(q.z))); return p; });
      const cuts = T.cuts.map(c => { const p = new Path2D(); for (let i = c.i0; i <= c.i1; i += 2) p[i > c.i0 ? 'lineTo' : 'moveTo'](mx(c.x[i]), mz(c.z[i])); return p; });
      b = built[id] = { scene: sc, world: w, fx: G.Fx.particles(sc, 2400), drawItems: G.ItemFx.create(sc, 12), map: { mx, mz, path, rails, cuts } };
    }
    ({ scene, world, fx, drawItems, map: map2d } = b); G.Snd.tune = T.def.tune;
  }
  function withLoading(f) { if (DEMO) { f(); return; } $('load').hidden = false; $('load').textContent = 'Loading track'; setTimeout(() => { $('load').hidden = true; f(); last = performance.now(); }, 60); }

  let last = performance.now();
  // ---- Input
  const keys = {}; let padStart = false;
  const GAME = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
  addEventListener('keydown', e => {
    if (e.target.type === 'text') { if (menu.key(e)) e.preventDefault(); return; }
    if (mode !== 'menu' && GAME.includes(e.code) && !paused && mode !== 'done') e.preventDefault();
    if (mode === 'menu' || paused || !$('results').hidden) { if (menu.key(e)) { e.preventDefault(); return; } }
    if (e.repeat) return; keys[e.code] = true;
    if (mode === 'intro' && (e.code === 'Space' || e.code === 'Enter')) { introT = 0; keys[e.code] = false; }
    if (e.code === 'KeyM') { G.Snd.mute(); }
    if ((e.code === 'KeyP' || e.code === 'Escape') && (mode === 'race' || mode === 'count')) { setPause(!paused); return; }
    if (e.code === 'KeyR' && mode === 'race' && !paused && me.state !== 'RESPAWN') { me.y = -99; me.state = 'AIR'; me.vy = 0; me.torpT = 0; me.rail = me.wall = null; }
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (mode === 'race' && kind !== 'online') setPause(true); });
  function input() {
    const on = (...c) => c.some(k => keys[k]), o = { steer: (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0), gas: on('KeyW', 'ArrowUp') ? 1 : 0, brake: on('KeyS', 'ArrowDown') ? 1 : 0, drift: on('Space', 'ShiftLeft', 'ShiftRight'), look: on('KeyC'), use: on('KeyE', 'KeyF'), alt: on('KeyQ') };
    for (const p of navigator.getGamepads ? navigator.getGamepads() : []) if (p && p.connected) {
      const b = i => p.buttons[i] && p.buttons[i].pressed, x = p.axes[0] || 0;
      if (Math.abs(x) > 0.16) o.steer = clamp(x * 1.1, -1, 1); if (b(14)) o.steer = -1; if (b(15)) o.steer = 1;
      if (b(0) || b(7)) o.gas = 1; if (b(1) || b(6)) o.brake = 1; if (b(4) || b(5)) o.drift = true; if (b(11)) o.look = true; if (b(2)) o.use = true; if (b(3)) o.alt = true;
      if (b(9) && !padStart && (mode === 'race' || mode === 'count')) setPause(!paused); padStart = !!b(9);
    }
    return o;
  }

  // ---- Race setup. field: who is racing, in grid order: { ri: racer index, body, sk: skill offset, me }
  const mine = () => ({ ri: save.racer, body: save.body, sk: 0, me: true });
  function newField() {
    const rest = P.RACERS.map((r, i) => i).filter(i => i !== save.racer).sort(() => Math.random() - .5).slice(0, 11), f = rest.map((ri, i) => ({ ri, body: P.BODIES[Math.floor(Math.random() * P.BODIES.length)].id, sk: (5 - i) * .032 }));
    f.splice(7, 0, mine()); return f;
  }
  function addModel(e, k) { const m = G.Karts.build(k.racer, e.body); scene.add(m.root); models.push(m); return m; }
  const drop = m => { m.root.removeFromParent(); m.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); };
  function grid() {
    models.forEach(drop); models = []; if (ghost) drop(ghost.m); ghost = null; if (podium) podium.removeFromParent(); podium = null; rec = null;
    const solo = kind === 'trial' && mode !== 'menu', base = LEVELS[kind === 'online' ? level : kind === 'cup' && save.cup ? save.cup.level : save.level][1];
    karts = field.map((e, slot) => { const k = P.makeKart(P.combine(P.RACERS[e.ri], e.body), slot); k.entry = e; addModel(e, k); return k; });
    me = karts.find(k => k.entry.me); items = G.Items.create(null, solo); ais = karts.map((k, i) => G.AI.makeAI(clamp(base + k.entry.sk, 0.05, 1), i + 1 + Math.floor(Math.random() * 1e4)));
    karts.forEach(k => { k.ox = k.rx = k.x; k.oy = k.ry = k.y; k.oz = k.rz = k.z; }); raceT = 0; lapStart = 0; bestLap = 0; lastPlace = 0; seen = {}; doneT = 0; gasT = 0; acc = 0; hintT = 0; $('split').textContent = ''; $('hint').className = '';
    if (solo) {
      G.Items.give(me, 'tailwind', 3); rec = []; const g = prog.ghost(T.id);
      if (g) { const e = { ri: g.racer, body: P.BODIES.some(b => b.id === g.body) ? g.body : 'skiff' }, r = P.combine(P.RACERS[e.ri], e.body), m = G.Karts.build(r, e.body); m.root.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity *= .32; o.material.depthWrite = false; o.castShadow = false; } }); scene.add(m.root); ghost = { p: g.p, t: g.t, m, k: Object.assign(P.makeKart(r, 0), { state: 'GHOST' }) }; }
    }
  }
  function show(txt, s) { const b = $('big'); b.textContent = txt; b.style.fontSize = s || ''; b.className = ''; void b.offsetWidth; b.className = 'show'; }
  function enter() { grid(); mode = DEMO ? 'count' : 'intro'; introT = 5.4; countT = 4.2; snapCam(); document.body.className = kind; $('menu').hidden = $('results').hidden = true; $('hud').hidden = true; document.activeElement && document.activeElement.blur(); setPause(false);
    $('iname2').textContent = T.name; $('iblurb').textContent = kind === 'cup' ? 'Race ' + (save.cup.race + 1) + ' of ' + G.TrackDefs.length : kind === 'trial' ? (ghost ? 'Beat your ghost: ' + fmt(ghost.t) : 'Gold: ' + fmt(T.def.medals[0])) : T.def.blurb; $('intro').hidden = mode !== 'intro'; if (mode === 'count') $('hud').hidden = false; }
  function startRace(k, id) { kind = k; mode = 'load'; G.Snd.start(); withLoading(() => { loadTrack(id); field = k === 'trial' ? [mine()] : newField(); enter(); renderer.compile(scene, cam); }); }
  function startCup(fresh) {
    kind = 'cup'; mode = 'load'; G.Snd.start(); if (fresh || !save.cup) prog.cupStart(newField(), save.level);
    withLoading(() => { loadTrack(G.TrackDefs[save.cup.race].id); field = save.cup.field; enter(); renderer.compile(scene, cam); });
  }
  function again() { if (kind === 'cup') startCup(); else startRace(kind, T.id); }
  function toMenu(scr) { setPause(false); mode = 'menu'; ses = final = null; if (kind === 'online') { kind = 'race'; $('load').hidden = true; } document.body.className = ''; $('results').hidden = $('intro').hidden = $('hud').hidden = true; $('menu').hidden = false; $('big').className = ''; field = [mine()]; grid(); snapCam(); menu.go(scr || 'home'); }
  function preview(body) { field = [Object.assign(mine(), body ? { body } : {})]; grid(); }
  function setPause(v) { paused = v; $('pause').hidden = !v; $('ptitle').textContent = kind === 'online' ? 'Race still running' : 'Paused'; $('restart').hidden = kind === 'cup' || kind === 'online'; $('quit').textContent = kind === 'online' ? (room && room.host ? 'Close room (ends the race for everyone)' : 'Leave room') : kind === 'cup' ? 'Leave cup (progress is kept)' : 'Quit to menu'; if (v) $('resume').focus(); }

  // ---- Simulation
  const HINTS = {
    item: [() => me.item && !(me.itemRoll > 0), 'Press E to use your item, or Q to send it the other way'],
    drift: [() => me.loc.s > T.segs[0].length * .45 && me.loc.s < T.segs[0].length * .98, 'Hold Space while steering to drift. Steer in to tighten it, out to go wide, and release when the sparks change colour'],
    wall: [() => T.walls.some(q => me.loc.s > q.s0 - 45 && me.loc.s < q.s0 + 5), 'Hold Space until the meter turns green, then release while steering into the tall wall to ride it'],
    rail: [() => T.rails.some(r => me.loc.s > r.s0 - 60 && me.loc.s < r.s0), 'Drive through the orange ring to grind. Tap Space at the end to cash in the sparks'],
    glide: [() => me.glide || (me.loc.s > T.gap.s0 - 60 && me.loc.s < T.gap.s0), 'Steer while you glide. Hold S to pull up a little and float, or Space to dive'],
    cut: [() => T.cuts.some(c => me.loc.s > c.sa - 60 && me.loc.s < c.sa), 'Short cut on the side: you need a Tailwind to get through the sand'],
    two: [() => me.item && me.item2, 'You can hold two items. The second moves up when you use the first'],
    trick: [() => me.loc.s > T.gap.s0 - 48 && me.loc.s < T.gap.s0 - 8, 'Tap Space at the lip of the ramp to trick, and land with a boost'],
    pearl: [() => me.pearls > 0, 'Pearls raise your top speed, up to ten. You keep them to unlock karts'],
  };
  let stepN = 0;
  function step() {
    time += DT; const net = kind === 'online', inp = DEMO || AUTO || mode === 'done' ? null : paused ? { steer: 0, gas: 0, brake: 0, drift: false } : input();
    for (const k of karts) { k.ox = k.x; k.oy = k.y; k.oz = k.z; }
    if (mode === 'count') {
      const a = Math.ceil(countT - 0.6); countT -= DT; const b = Math.ceil(countT - 0.6);
      if (a !== b && b >= 1 && b <= 3) { show(b); G.Snd.sfx('beep'); }
      gasT = inp && inp.gas ? gasT + DT : 0;
      if (countT <= 0.6) {
        mode = 'race'; show('Go!'); G.Snd.sfx('go');
        if (gasT > 0.2 && gasT < 1.15) P.boost(me, 1.1, 'start'); else if (gasT > 2) me.stall = 0.7;
        karts.forEach((k, i) => { if (k !== me && !k.remote && ais[i].rnd() < ais[i].skill * 0.6) P.boost(k, 0.7, 'start'); });
      }
      return;
    }
    raceT = net ? Math.max(DT, simT) : raceT + DT; if (rec && mode === 'race' && (stepN = (stepN + 1) % 8) === 0) rec.push(Math.round(me.x * 20), Math.round(me.y * 20), Math.round(me.z * 20), Math.round(me.dir * 100));
    const lead = net ? pace() : me, inps = karts.map((k, i) => k.remote ? null : k !== me || !inp || k.finished ? G.AI.think(ais[i], k, karts, lead, DT, raceT, items) : inp);
    karts.forEach((k, i) => {
      if (k.remote) { if (ses) ses.follow(k, raceT, DT); return; }
      const auto = inps[i] !== inp; P.stepKart(k, inps[i], DT);
      if (k === me && !k.finished && auto) k.vmul = 1;
      if (!k.finished && !final && k.dist >= T.L * LAPS) { k.finished = raceT; if (ses) ses.finish(k); if (k === me) finish(); }
      const lap = clamp(Math.floor(k.dist / T.L), 0, LAPS);
      if (lap > k.lap) { k.lap = lap; if (k === me && !final) { const t = raceT - lapStart; lapStart = raceT; bestLap = bestLap ? Math.min(bestLap, t) : t; $('split').textContent = 'Lap ' + lap + '  ' + fmt(t); if (lap < LAPS) { show(lap === LAPS - 1 ? 'Final lap' : 'Lap ' + (lap + 1), 'min(13vw,110px)'); G.Snd.sfx('lap'); } } }
    });
    P.interact(karts, DT); items.step(karts, inps, DT);
  }
  const label = k => (k.entry && k.entry.name) || k.racer.name;
  const ranked = () => final || karts.slice().sort((a, b) => (a.finished || 1e9) - (b.finished || 1e9) || b.dist - a.dist);
  const fmt = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0'), suf = n => ['st', 'nd', 'rd'][n - 1] || 'th';
  function finish() { mode = 'done'; $('hint').className = ''; doneT = 3; me.vmul = 0.94; show('Finish', 'min(17vw,150px)'); G.Snd.sfx('win'); }
  const row = (cells, cls) => { const tr = document.createElement('tr'); if (cls) tr.className = cls; for (const c of cells) { const td = document.createElement('td'); td.textContent = c; tr.append(td); } return tr; };
  function panel(title, rows, notes, next, quiet) {
    $('rtitle').textContent = title; $('rtable').replaceChildren(...rows); $('rnotes').replaceChildren(...notes.filter(Boolean).map(n => { const li = document.createElement('li'); li.textContent = n; return li; }));
    $('results').classList.remove('side'); $('again').textContent = next[0]; $('again').onclick = next[1]; $('back').textContent = quiet[0]; $('back').onclick = quiet[1]; $('again').disabled = false; $('results').hidden = false; $('hud').hidden = true; setTimeout(() => $('again').focus(), 700);
  }
  // After a new time trial record: put it on the online leaderboard and say where it landed
  async function share(id) {
    if (ladder.locked) return; const li = document.createElement('li'); $('rnotes').append(li); if (!ladder.on) { li.textContent = 'You can post your times online from the Time trial menu'; return; }
    li.textContent = 'Posting to the online leaderboard…'; if (!await ladder.sync()) { li.textContent = 'Could not reach the online leaderboard. The game will try again later'; return; }
    const b = await ladder.load(id); li.textContent = b.mine ? 'Online leaderboard: ' + b.mine + suf(b.mine) + ' of ' + b.of + (b.more ? '+' : '') : 'Posted to the online leaderboard';
  }
  function results() {
    if (kind === 'online') return board();
    const id = T.id, r = ranked(), n = r.indexOf(me) + 1;
    if (kind === 'trial') {
      const old = save.rec[id].tt, q = prog.trial(id, me.finished, bestLap); if (q.record) prog.setGhost(id, { t: me.finished, racer: me.entry.ri, body: me.entry.body, p: rec });
      const m = T.def.medals, want = q.medal < 3 ? G.Progress.MEDALS[q.medal + 1] + ' needs ' + fmt(m[2 - q.medal]) : '';
      panel(fmt(me.finished), [row(['Best lap', fmt(bestLap)]), row(['Your record', fmt(save.rec[id].tt || me.finished)]), row(['Medal', G.Progress.MEDALS[q.medal]])],
        [q.record ? (old ? 'New record, ' + (old - me.finished).toFixed(2) + ' s faster. Your ghost is updated' : 'First record set. Your ghost will race you next time') : '', want, q.bonus ? '+' + q.bonus + ' pearls for the medal' : ''], ['Try again', again], ['Menu', () => toMenu('trial')]);
      if (q.record) share(id); return;
    }
    const q = prog.race(id, n, me.finished, bestLap, me.pearlSum), got = '+' + q.earned + ' pearls (' + me.pearlSum + ' picked up, ' + (q.earned - me.pearlSum) + ' for your place)';
    if (kind === 'cup') {
      const c = prog.cupRace(r.map(k => k.entry)), over = c.race >= G.TrackDefs.length;
      return panel(n === 1 ? 'You won' : 'You finished ' + n + suf(n), c.field.map((e, i) => row([i + 1, P.RACERS[e.ri].name, '+' + e.got, e.pts + ' pts'], e.me && 'me')), [got, over ? '' : 'Next: ' + G.TrackDefs[c.race].name], over ? ['See the podium', showPodium] : ['Next race', () => startCup()], ['Leave cup (progress is kept)', () => over ? showPodium() : toMenu('cup')]);
    }
    panel(n === 1 ? 'You won' : 'You finished ' + n + suf(n), r.map((k, i) => row([i + 1, k.racer.name, k.finished ? fmt(k.finished) : 'still racing'], k === me && 'me')),
      ['Best lap ' + fmt(bestLap) + (q.newLap ? ', a new record' : ''), q.newRace ? 'New race record' : 'Race record ' + fmt(save.rec[id].race), got], ['Race again', again], ['Menu', () => toMenu('race')]);
  }
  function showPodium() {
    const q = prog.cupEnd(), top = q.field.slice(0, 3); if (q.place > 3) top.push(q.field[q.place - 1]);
    field = top; mode = 'podium'; kind = 'race'; grid(); items = G.Items.create(null, true); podium = new TH.Group(); scene.add(podium); confT = 0; const s = 40, h = T.headAt(s);
    karts.forEach((k, i) => {
      const H = [1.7, 1.15, .7, 0][i], d = [0, -4, 4, 7.6][i], p = T.pos(s, d); k.state = 'GHOST'; k.x = k.ox = p.x; k.z = k.oz = p.z; k.y = k.oy = p.y + H; k.dir = h; k.speed = 0; k.loc = T.locate(p.x, p.z); if (!H) return;
      const b = new TH.Mesh(new TH.BoxGeometry(3.7, H + 1, 3.7), new TH.MeshStandardMaterial({ color: [0xffc23d, 0xcfd8de, 0xc98452][i], roughness: .45, metalness: .3 })); b.position.set(p.x, p.y + H / 2 - .5, p.z); b.rotation.y = -h; b.castShadow = b.receiveShadow = true; podium.add(b);
    });
    G.Snd.sfx(q.place <= 3 ? 'win' : 'lap');
    panel(q.trophy ? G.Progress.MEDALS[q.trophy] + ' trophy' : 'You placed ' + q.place + suf(q.place), q.field.map((e, i) => row([i + 1, P.RACERS[e.ri].name, e.pts + ' pts'], e.me && 'me')), [LEVELS[q.level][0] + ' cup complete', q.bonus ? '+' + q.bonus + ' pearls' : 'Finish in the top three for a trophy'], ['New cup', () => toMenu('cup')], ['Menu', () => toMenu('home')]);
    $('results').classList.add('side');
  }

  // ---- Online. js/net.js runs the room and its shared clock, js/replica.js keeps the karts in step
  const LAST_CALL = (TEST && +Q.get('last')) || 60;      // seconds everyone else has once the first player is home
  const here = k => k.entry.name && room && room.owners[k.slot] === k.entry.own, people = () => karts.filter(here);
  function pace() { const p = room && room.host ? people().filter(k => !k.finished) : []; return p.length ? { dist: p.reduce((a, k) => a + k.dist, 0) / p.length } : null; }
  const timeLeft = () => { const t = Math.min(...karts.filter(k => k.entry.name && k.finished).map(k => k.finished)); return t < 1e9 ? Math.max(0, LAST_CALL - (raceT - t)) : Infinity; };
  const HOOKS = {
    room() { menu.room(); },
    load(r) {
      kind = 'online'; mode = 'load'; ses = final = null; going = false; level = r.level; setPause(false); G.Snd.start(); $('menu').hidden = $('results').hidden = $('hud').hidden = true;
      withLoading(() => {
        if (!room || !room.racing || room.race !== r.r) return; loadTrack(r.track); field = r.field.map(e => Object.assign({}, e, { me: !!e.name && e.own === room.id })); enter(); renderer.compile(scene, cam);
        ses = G.Replica.session(room, karts, items); mode = 'load'; $('intro').hidden = true; $('load').hidden = false; $('load').textContent = 'Waiting for the other players'; simT = -3.6; room.loaded(); begin();
      });
    },
    go() { going = true; begin(); },
    game(m, t) { if (ses) ses.game(m, t, raceT); }, snap(b, from) { if (ses) ses.snap(b, from, raceT); }, own(slot) { if (ses) ses.own(slot); },
    over(order) {
      if (!ses || !['race', 'done'].includes(mode)) { toMenu('room'); return; }
      final = order.map(([slot, t]) => { karts[slot].finished = t; return karts[slot]; }); ses.end(); ses = null;
      const n = final.indexOf(me) + 1; me.won = me.finished ? prog.race(T.id, n, me.finished, bestLap, me.pearlSum) : { earned: me.pearlSum }; if (!me.finished) { save.pearls += me.pearlSum; prog.save(); }
      if (mode === 'race') { mode = 'done'; doneT = 2; setPause(false); $('hint').className = ''; show('Time’s up', 'min(15vw,130px)'); } else if (doneT <= 0) board();
    },
    closed(why) { room = null; pulse(false); if (final && mode === 'done') { if (doneT <= 0) board(); } else toMenu('online'); menu.notice(why); },
  };
  function begin() { if (!going || !ses || mode !== 'load') return; $('load').hidden = true; mode = 'intro'; $('intro').hidden = false; $('hud').hidden = true; }
  function advanceOnline() {
    const to = room ? room.raceNow() : simT + 1 / 60;
    if (mode === 'intro') { introT = clamp(-.8 - to, .01, 5.4); if (to < -3.6) return; mode = 'count'; $('intro').hidden = true; $('hud').hidden = false; snapCam(); }
    if (to - simT > 1.5) { if (mode === 'count') countT = Math.max(.6, .6 - to); simT = to; }      // this computer was asleep: rejoin the shared clock
    for (let n = 0; simT + DT <= to && n < 240; n++) { simT += DT; step(); } acc = clamp(to - simT, 0, DT);
    if (mode !== 'count' && ses) { ses.flush(raceT); if (room && room.host && room.racing) { const p = people(); if (p.every(k => k.finished) || timeLeft() <= 0) room.finishRace(ranked().map(k => [k.slot, k.finished])); } }
  }
  function startOnline() {
    if (!room || !room.canStart()) return; const mix = a => a.sort(() => Math.random() - .5), f = room.players.map(p => ({ ri: p.ri, body: p.body, name: p.name, own: p.id, sk: 0 })), rest = mix(P.RACERS.map((r, i) => i).filter(i => !f.some(e => e.ri === i)));
    if (room.fill) for (let i = 0; f.length < G.Net.MAX; i++) f.push({ ri: rest[i], body: P.BODIES[Math.floor(Math.random() * P.BODIES.length)].id, name: '', own: 0, sk: .1 - i * .025 });
    room.start(mix(f));
  }
  function boardRows() { return ranked().map((k, i) => row([i + 1, label(k), k.finished ? fmt(k.finished) : final && k.entry.name ? 'did not finish' : 'still racing', final && k.entry.name ? '+' + G.Progress.POINTS[i] : ''], k === me && 'me')); }
  function board() {
    const n = ranked().indexOf(me) + 1, w = me.won;
    panel(!me.finished ? 'Out of time' : n === 1 ? 'You won' : 'You finished ' + n + suf(n), boardRows(), [bestLap ? 'Best lap ' + fmt(bestLap) + (w && w.newLap ? ', a new record' : '') : '', w && w.newRace ? 'New race record' : '', final ? '+' + w.earned + ' pearls' : ' '],
      final ? (room ? ['Back to room', () => toMenu('room')] : ['Play online', () => toMenu('online')]) : ['Waiting', () => {}], room ? ['Leave room', leave] : ['Menu', () => toMenu('home')]);
    $('again').disabled = !final; boardT = 0;
  }
  function boardLive(dt) { if (final || (boardT -= dt) > 0) return; boardT = .4; $('rtable').replaceChildren(...boardRows()); const w = people().filter(k => !k.finished).length, li = $('rnotes').lastChild; if (li) li.textContent = w ? 'Waiting for ' + w + (w > 1 ? ' players' : ' player') + ', ' + Math.ceil(timeLeft()) + ' s left' : 'Adding up the results'; }
  const me2 = () => ({ name: save.name, ri: save.racer, body: save.body });
  function hostRoom() { G.Snd.start(); room = G.Net.host(HOOKS, me2(), { track: save.track, level: save.level, fill: true }); pulse(true); }
  function joinRoom(code) { G.Snd.start(); room = G.Net.join(HOOKS, code, me2()); pulse(true); }
  function leave() { const r = room; room = null; pulse(false); if (r) r.leave(); toMenu('online'); }
  addEventListener('pagehide', () => { if (room) room.leave(); });
  // Browsers stop drawing hidden pages, but other people are counting on this one, so a worker keeps its race running.
  let beat = null, drawn = 0;
  function pulse(on) {
    if (beat) { beat.terminate(); beat = null; } if (!on) return;
    try { beat = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),40)']))); beat.onmessage = hiddenTick; } catch (e) { const t = setInterval(hiddenTick, 100); beat = { terminate() { clearInterval(t); } }; }
  }
  function hiddenTick() { const n = performance.now(); if (!room || (!document.hidden && n - drawn < 300)) return; const dt = clamp((n - last) / 1000, 0, .25); last = n; room.tick(); if (kind === 'online' && mode !== 'load' && mode !== 'menu') { advance(dt); for (const k of karts) k.ev.length = 0; } }
  const tagV = new TH.Vector3();
  function tags() {
    lg.textAlign = 'center'; lg.lineJoin = 'round';
    for (const k of karts) {
      if (k === me || !k.entry.name || k.state === 'RESPAWN') continue; const d = Math.hypot(k.rx - cam.position.x, k.rz - cam.position.z); if (d > 75) continue;
      tagV.set(k.rx, k.ry + 2.7, k.rz).project(cam); if (tagV.z > 1 || Math.abs(tagV.x) > 1.1) continue; const x = (tagV.x + 1) / 2 * lines.width, y = (1 - tagV.y) / 2 * lines.height;
      lg.globalAlpha = clamp((75 - d) / 20, 0, 1); lg.font = '700 ' + Math.round(clamp(190 / d, 13, 22)) + 'px "Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif'; lg.lineWidth = 5; lg.strokeStyle = 'rgba(16,36,58,.85)'; lg.strokeText(label(k), x, y); lg.fillStyle = '#fbf3e2'; lg.fillText(label(k), x, y);
    }
    lg.globalAlpha = 1;
  }

  // ---- Camera
  const cP = new TH.Vector3(), cL = new TH.Vector3(), want = new TH.Vector3(), look = new TH.Vector3(), up = new TH.Vector3(0, 1, 0), wUp = new TH.Vector3(); let cYaw = 0, fov = 62, shake = 0;
  function snapCam() { cYaw = me.dir; cP.set(1e9, 0, 0); }
  function camera(dt, x, y, z) {
    if (Q.has('over')) { const B = world.bounds, a = +Q.get('over'), X = (B.x0 + B.x1) / 2, Z = (B.z0 + B.z1) / 2; cam.up.set(0, 1, 0); cam.fov = 50; cam.updateProjectionMatrix(); cam.position.set(X + Math.cos(a) * 190, 95, Z + Math.sin(a) * 190); cam.lookAt(X, 0, Z); return; }
    if (mode === 'menu') { const a = me.dir + 0.55 + Math.sin(time * .35) * .25, c = Math.cos(a), s = Math.sin(a); cam.fov = 42; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.position.set(x + c * 7.5, y + 2.5, z + s * 7.5); cam.lookAt(x - s * 1.7, y + 1.05, z + c * 1.7); return; }
    if (mode === 'podium') { const p = T.pos(52, Math.sin(time * .3) * 3 - 2, 3.4), q = T.pos(40, -2.6, 1.9); cam.fov = 46; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.position.set(p.x, p.y, p.z); cam.lookAt(q.x, q.y, q.z); return; }
    if (mode === 'intro') {     // three gliding shots of the course, then the grid
      const n = Math.min(2, Math.floor((5.4 - introT) / 1.8)), f = (5.4 - introT) / 1.8 - n, s = T.L * [.2, .5, .78][n] + f * 30, p = T.pos(s, Math.sin(n * 2 + f) * 3, 11 - f * 2.5), q = T.pos(s + 42, 0, 1); cam.fov = 58; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.position.set(p.x, p.y, p.z); cam.lookAt(q.x, q.y, q.z); return;
    }
    const back = mode !== 'done' && (input().look || Q.has('back')), orbit = mode === 'done' ? (3 - doneT) * .5 : 0;
    cYaw += wrapA(me.dir + me.slip * .35 - cYaw) * (1 - Math.exp(-(me.state === 'WALL' ? 6 : 7.5) * dt));
    const a = cYaw + (back ? Math.PI : 0) + orbit, c = Math.cos(a), s = Math.sin(a), bst = me.boostT > 0 ? 1 : 0, D = 6.3 + bst * .7 + (me.glide ? 1.6 : 0), wl = me.state === 'WALL' ? me.wall.side : 0;
    const hd = me.loc.h, ox = Math.sin(hd) * wl * 2.6, oz = -Math.cos(hd) * wl * 2.6;
    want.set(x - c * D + ox, y + (wl ? 1.5 : 2.75), z - s * D + oz); look.set(x + c * 5 + ox * .4, y + 1.15, z + s * 5 + oz * .4);
    if (cP.x > 1e8) { cP.copy(want); cL.copy(look); }
    cP.x = want.x; cP.z = want.z; cP.y += (want.y - cP.y) * (1 - Math.exp(-11 * dt)); cL.x = look.x; cL.z = look.z; cL.y += (look.y - cL.y) * (1 - Math.exp(-13 * dt));
    if (wl) { offX += (ox - offX) * Math.min(1, 7 * dt); offZ += (oz - offZ) * Math.min(1, 7 * dt); cP.x += offX - ox; cP.z += offZ - oz; } else { offX *= Math.exp(-6 * dt); offZ *= Math.exp(-6 * dt); cP.x += offX; cP.z += offZ; }
    wUp.set(Math.sin(hd) * wl * .55, 1, -Math.cos(hd) * wl * .55).normalize(); up.lerp(wUp, 1 - Math.exp(-6 * dt)).normalize();
    shake *= Math.exp(-7 * dt); fov += (lerp(60, 70, clamp(me.speed / 31, 0, 1)) + bst * 11 - fov) * (1 - Math.exp(-5 * dt));
    cam.fov = fov; cam.updateProjectionMatrix(); cam.up.copy(up); cam.position.set(cP.x + (Math.random() - .5) * shake, cP.y + (Math.random() - .5) * shake, cP.z);
    const cl = T.locate(cam.position.x, cam.position.z, me.loc.i), sd = cl.d < 0 ? -1 : 1, over = Math.abs(cl.d) - (T.halfW(cl.s) - .9);   // stay on the track side of walls
    if (over > 0 && T.wallOf(cl, sd)) { cam.position.x += Math.sin(cl.h) * over * sd; cam.position.z -= Math.cos(cl.h) * over * sd; }
    cam.lookAt(cL);
  }
  let offX = 0, offZ = 0;

  // ---- HUD
  const map = $('map').getContext('2d'), css = c => '#' + c.toString(16).padStart(6, '0');
  const rows = Array.from({ length: 12 }, () => { const li = document.createElement('li'), n = document.createElement('span'), i = document.createElement('i'), t = document.createElement('div'); li.append(n, i, t); $('order').append(li); return { li, n, i, t }; });
  const ictx = $('icon').getContext('2d'), ictx2 = $('icon2').getContext('2d'); let shown2 = '', shown = '', roll = 0;
  function slot(dt) {
    const rolling = me.itemRoll > 0; let id = me.item; if (rolling) { const n = Math.floor(time * 13) % G.Items.IDS.length; id = G.Items.IDS[n]; if (n !== roll) { roll = n; G.Snd.sfx('tick'); } }
    const roll2 = me.roll2 > 0, id2 = roll2 ? G.Items.IDS[Math.floor(time * 13 + 3) % G.Items.IDS.length] : me.item2, key2 = (id2 || '') + roll2 + me.item2N;
    if (key2 !== shown2) { shown2 = key2; G.ItemFx.icon(ictx2, id2); $('slot2').className = id2 ? 'full' : ''; $('icount2').textContent = id2 && !roll2 && me.item2N > 1 ? '×' + me.item2N : ''; }
    const key = (id || '') + rolling + me.itemN; if (key === shown) return; shown = key;
    G.ItemFx.icon(ictx, id); $('slot').className = id ? (rolling ? 'full roll' : 'full') : ''; $('iname').textContent = id && !rolling ? G.Items.ITEMS[id].name : ''; $('icount').textContent = id && !rolling && me.itemN > 1 ? '×' + me.itemN : '';
  }
  let hudT = 0;
  function hud(dt) {
    const { mx, mz, path, rails: railPaths, cuts } = map2d;
    const m = $('meter').children, tr = P.TUNE.tiers; for (let i = 0; i < 3; i++) m[i].style.setProperty('--f', me.charge > 0 ? clamp((me.charge - (i ? tr[i - 1] : 0)) / (tr[i] - (i ? tr[i - 1] : 0)), 0, 1) : i === 0 && me.jumpCharge > 0 ? me.jumpCharge : 0);
    $('meter').classList.toggle('low', me.jumpCharge > 0 && me.jumpCharge < P.TUNE.jumpNeed);      // grey until the jump is ready
    slot(dt); hudT -= dt; if (hudT > 0) return; hudT = 0.06;
    const r = ranked(), n = r.indexOf(me) + 1; $('lap').textContent = Math.min(LAPS, Math.max(1, Math.floor(me.dist / T.L) + 1)) + '/' + LAPS; $('time').textContent = fmt(me.finished || raceT); $('kmh').textContent = Math.round(Math.abs(me.speed) * 3.6);
    if (n !== lastPlace) { lastPlace = n; $('place').className = ''; void $('place').offsetWidth; $('place').className = 'bump' + (n === 1 ? ' first' : ''); } $('pnum').textContent = n; $('psuf').textContent = suf(n); $('pcount').textContent = me.pearls;
    if (kind === 'trial') { const t = me.finished || raceT, m = T.def.medals, g = m.findIndex(x => t <= x); $('target').textContent = (g < 0 ? '' : ['Gold', 'Silver', 'Bronze'][g] + ' ' + fmt(m[g])) + (ghost ? '  Record ' + fmt(ghost.t) : ''); }
    if (kind === 'online') { const t = timeLeft(); $('target').textContent = mode === 'race' && t < 1e9 ? 'Race ends in ' + Math.ceil(t) + ' s' : ''; }
    rows.forEach((w, i) => { const k = r[i]; w.li.hidden = !k; if (!k) return; w.li.className = k === me ? 'me' : ''; w.n.textContent = i + 1; w.i.style.background = css(k.racer.col); w.t.textContent = label(k); });
    map.clearRect(0, 0, 360, 360); map.lineJoin = 'round'; for (const [w, c] of [[14, 'rgba(16,36,58,.8)'], [7, '#e6bf74']]) { map.lineWidth = w; map.strokeStyle = c; cuts.forEach(p => map.stroke(p)); } map.lineWidth = 20; map.strokeStyle = 'rgba(16,36,58,.8)'; map.stroke(path); map.lineWidth = 11; map.strokeStyle = '#fbf3e2'; map.stroke(path); map.lineWidth = 4; map.strokeStyle = '#ff7a45'; railPaths.forEach(p => map.stroke(p));
    if (ghost && ghost.m.root.visible) { map.beginPath(); map.arc(mx(ghost.k.x), mz(ghost.k.z), 9, 0, 7); map.fillStyle = 'rgba(125,255,217,.75)'; map.fill(); }
    for (const k of r.slice().reverse().filter(k => k !== me).concat(me)) { map.beginPath(); map.arc(mx(k.x), mz(k.z), k === me ? 13 : 8, 0, 7); map.fillStyle = css(k.racer.col); map.fill(); map.lineWidth = k === me ? 5 : 3; map.strokeStyle = k === me ? '#10243a' : 'rgba(16,36,58,.8)'; map.stroke(); }
    if (mode === 'race' && me.lap === 0 && save.races < 4 && hintT <= 0) for (const h in HINTS) if (!seen[h] && HINTS[h][0]()) { seen[h] = 1; $('hint').textContent = HINTS[h][1]; $('hint').className = 'on'; hintT = 3.6; break; }
    if (hintT > 0) { hintT -= 0.06; if (hintT <= 0) $('hint').className = ''; }
    const mar = items.hunting(me), gl = items.chasing(me) < 45; $('warn').className = mar || gl ? 'on' : ''; if (mar || gl) $('warn').textContent = !mar ? 'Gull behind you' : mar.phase === 'fly' ? 'Marlin incoming' : mar.phase === 'dive' ? 'Tailwind now!' : 'Marlin overhead';
    $('fade').style.opacity = me.state === 'RESPAWN' && me.respawnT > .35 ? .85 : 0;
  }
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let streak = 0;
  function speedLines(dt) {
    const w = lines.width, h = lines.height; streak += ((mode === 'race' && me.boostT > 0 && !calm ? 1 : 0) - streak) * Math.min(1, 8 * dt); lg.clearRect(0, 0, w, h); if (streak < .03) return;
    lg.fillStyle = 'rgba(251,243,226,' + (.3 * streak).toFixed(3) + ')'; for (let i = 0; i < 34; i++) { const a = Math.random() * 6.283, R = Math.hypot(w, h) / 2, r0 = R * (.68 + Math.random() * .25), e = .003 + Math.random() * .005; lg.beginPath(); lg.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0); lg.lineTo(w / 2 + Math.cos(a - e) * R * 1.1, h / 2 + Math.sin(a - e) * R * 1.1); lg.lineTo(w / 2 + Math.cos(a + e) * R * 1.1, h / 2 + Math.sin(a + e) * R * 1.1); lg.fill(); }
  }
  let lastBump = 0;
  function events() {
    for (const k of karts) {
      for (const e of k.ev) {
        if (k === me && mode !== 'menu') { if (e === 'bump' || e === 'knock') { if (time - lastBump > .25) { lastBump = time; G.Snd.sfx(e); if (e === 'bump') shake = .35; } } else G.Snd.sfx(e); if (e === 'spun') shake = .6; if (e === 'boost') shake = Math.max(shake, .12); }
        const hex = { pearl: 0xffd9e4, smash: 0x9ff5e0, smash2: 0xffc95a, glide: 0xdff6ff, spun: 0xffffff, pop: 0xbff5ff, use_horn: 0xffd98a, use_torpedo: 0xffb45a, strike: 0xb9a4ff, blocked: 0xfff0c0, dodged: 0xbff0ff, trick: 0xffe58a, rail: 0xffb45a, wall: 0xbff5ea, bump: 0xffffff }[e] || (e[0] === 't' && e.startsWith('tier') ? G.Fx.TIER[+e[4]] : 0); if (hex) G.Fx.burst(fx, k, hex, e === 'bump' ? 6 : 12, 4);
      }
      k.ev.length = 0;
    }
  }

  function playGhost() {
    const p = ghost.p, k = ghost.k, f = raceT * 15 - 1, n = p.length / 4, i = clamp(Math.floor(f), 0, n - 2), t = clamp(f - i, 0, 1), v = j => lerp(p[(i + 0) * 4 + j], p[(i + 1) * 4 + j], t);
    k.x = v(0) / 20; k.y = v(1) / 20; k.z = v(2) / 20; k.dir = v(3) / 100; k.speed = Math.hypot(p[i * 4 + 4] - p[i * 4], p[i * 4 + 6] - p[i * 4 + 2]) / 20 * 15; k.loc = T.locate(k.x, k.z); const g = T.ground(k.loc.s, k.loc.d); k.state = g != null && Math.abs(g - k.y) < .5 ? 'GROUND' : 'GHOST';
    G.Karts.pose(ghost.m, k, k.x, k.y, k.z, 1 / 60, time); ghost.m.root.visible = f < n && Math.hypot(k.x - me.x, k.z - me.z) > 1.2;
  }

  // ---- Menu wiring
  G.Snd.vol = { music: save.vol.music, fx: save.vol.fx };
  menu = G.Menu.create({ prog, ladder, LEVELS, fmt, css, preview, startRace, startCup, hostRoom, joinRoom, startOnline, leave, room: () => room, profile: me2, paused: () => paused, showTrack(id) { if (T.id !== id) withLoading(() => { if (mode === 'menu') { loadTrack(id); grid(); snapCam(); } }); } });
  $('resume').onclick = () => { setPause(false); $('resume').blur(); }; $('restart').onclick = again; $('quit').onclick = () => kind === 'online' ? leave() : toMenu(kind); $('intro').onclick = () => { introT = 0; };

  // ---- Main loop

  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now; drawn = performance.now(); if (room) room.tick(); draw(dt);
  }
  function confetti(dt) { confT -= dt; if (confT > 0) return; confT = .05; const c = T.def.theme; for (let i = 0; i < 3; i++) { const p = T.pos(40 + Math.random() * 6 - 3, Math.random() * 18 - 9, 9); fx.add(p.x, p.y, p.z, Math.random() * 2 - 1, -1, Math.random() * 2 - 1, G.Themes[c].flags[i], .26, 3.4, { grav: .9 }); } }
  function advance(dt) {
    if (kind === 'online' && mode !== 'menu') { if (mode === 'intro') time += dt; advanceOnline(); if (mode === 'done') { if (doneT > 0) { doneT -= dt; if (doneT <= 0) results(); } else boardLive(dt); } }
    else if (mode === 'menu' || mode === 'podium') time += dt; else if (mode === 'intro') { time += dt; introT -= dt; if (introT <= 0) { mode = 'count'; $('intro').hidden = true; $('hud').hidden = false; snapCam(); } } else { acc += dt * FAST; while (acc >= DT) { step(); acc -= DT; } if (mode === 'done' && doneT > 0) { doneT -= dt * FAST; if (doneT <= 0) results(); } }
  }
  function draw(dt) {
    if ((!paused || kind === 'online') && mode !== 'load') {
      advance(dt); const a = acc / DT; let mxp = me;
      karts.forEach((k, i) => { const far = Math.hypot(k.x - k.ox, k.z - k.oz) > 4, f = far ? 1 : a; k.rx = lerp(k.ox, k.x, f); k.ry = lerp(k.oy, k.y, f); k.rz = lerp(k.oz, k.z, f); G.Karts.pose(models[i], k, k.rx, k.ry, k.rz, dt || .016, time); if (mode !== 'menu' && dt) G.Fx.kartFx(fx, k); });
      drawItems(items, karts, models, time); events(); fx.step(dt); if (ghost) playGhost(); if (mode === 'podium') confetti(dt); camera(dt || .016, mxp.rx, mxp.ry, mxp.rz); if (!$('hud').hidden) hud(dt || .1); speedLines(dt || .016); if (kind === 'online' && !$('hud').hidden) tags();
      world.update(time, cam, look.set(me.rx, me.ry, me.rz));
    }
    G.Snd.engine(me, (mode === 'count' || mode === 'race' || mode === 'done') && !paused); menu.pad(dt); if (!paused || kind === 'online') G.Snd.music(mode === 'race' && me.lap === LAPS - 1);
    renderer.render(scene, cam);
  }

  if (Q.has('racer')) save.racer = clamp(+Q.get('racer') || 0, 0, P.RACERS.length - 1); if (Q.has('body')) save.body = Q.get('body');
  loadTrack(Q.get('track') || save.track); field = [mine()]; grid(); snapCam(); menu.go(Q.has('room') ? 'online' : Q.get('screen') || 'home'); if (Q.has('pearls')) { save.pearls = +Q.get('pearls'); menu.go(Q.get('screen') || 'home'); }
  // Developer view: ?demo&t=20 lets a CPU drive your kart and starts t seconds in; &until=RAIL waits for that state.
  if (DEMO) {
    if (Q.get('kind') === 'cup') startCup(); else startRace(Q.get('kind') || 'race', T.id); if (Q.get('give')) G.Items.give(me, Q.get('give'), +(Q.get('n') || 1)); if (Q.get('give2')) { me.item2 = Q.get('give2'); me.item2N = 1; } if (Q.get('at')) { const s = T.at(...Q.get('at').split(',').map((v, i) => i ? +v : v)), p = T.pos(s, +(Q.get('d') || 0)); mode = 'race'; $('hud').hidden = false; Object.assign(me, { x: p.x, y: p.y, z: p.z, dir: T.headAt(s), speed: 31, dist: s, loc: T.locate(p.x, p.z) }); snapCam(); } const n = +(Q.get('t') || 0) * 60, u = Q.get('until'); let i = 0; for (; i < n; i++) draw0(); if (u) for (i = 0; i < 9000 && !(me.state === u || (u === 'DRIFT' && me.tier > 0) || (u && u.startsWith('i:') && me.stats['use_' + u.slice(2)]) || (u === 'SPUN' && me.spinT > 0) || (u === 'GLIDE' && me.glide) || (u === 'CUT' && me.loc.cut) || (u === 'GAP' && me.state === 'AIR' && T.inGap(me.loc.s))); i++) draw0(); for (i = 0; i < (u ? +(Q.get('plus') || 20) : 0); i++) draw0();
    for (let n = +(Q.get('auto') || 0); n > 0; n--) { for (i = 0; i < 9000 && $('results').hidden; i++) draw0(); $('again').click(); }   // press the results button n times
    for (i = 0; i < +(Q.get('then') || 0) * 60; i++) draw0();
    if (Q.has('results')) for (i = 0; i < 9000 && $('results').hidden; i++) draw0();
    document.title = 'demo ' + me.state + ' s=' + me.loc.s.toFixed(0) + ' place ' + (ranked().indexOf(me) + 1) + ' t=' + raceT.toFixed(1) + ' mode ' + mode + ' calls ' + renderer.info.render.calls;
  }
  function draw0() { const r = renderer.render; renderer.render = () => {}; draw(1 / 60); renderer.render = r; }
  if (Q.has('models')) { const p = T.pos(me.loc.s + 7, me.loc.d - 1, 4.2); items.ents.push({ type: 'marlin', id: 8999, x: p.x, y: p.y, z: p.z, dir: T.headAt(me.loc.s) + 2.2, age: 1, life: 9, owner: me, target: me, phase: 'circle', pt: 0, loc: me.loc }); }
  if (Q.has('models')) ['kelp', 'gull', 'stone'].forEach((type, i) => { const s = me.loc.s + 7, d = me.loc.d + (i - 1) * 4 + (i === 1 ? 1.6 : 0), p = T.pos(s, d, [0.05, 1.8, 0.6][i]); items.ents.push({ type, id: 9000 + i, x: p.x, y: p.y, z: p.z, s, d, dir: T.headAt(s) + 2.2, hop: 0, loc: T.locate(p.x, p.z), life: 9, age: 1, owner: me }); });
  if (Q.has('freeze')) { $('big').hidden = true; draw(1 / 60); document.title += ' calls=' + renderer.info.render.calls + ' tris=' + renderer.info.render.triangles; console.log(document.title); const hold = () => { renderer.render(scene, cam); requestAnimationFrame(hold); }; hold(); } else requestAnimationFrame(frame);
})(window);
