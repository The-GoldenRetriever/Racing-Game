// Menu screens: home, race setup, garage, settings, controls. Works with mouse, arrow keys and gamepad.
(function (G) {
  'use strict';
  const T = G.Track, P = G.Phys, { clamp } = G.KU, $ = id => document.getElementById(id), hex = c => '#' + c.toString(16).padStart(6, '0');
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  function create(ctx) {
    const { prog, LEVELS, fmt } = ctx, d = prog.d, MEDALS = G.Progress.MEDALS; let screen = 'home', look = null, sure = false;
    const ui = () => { G.Snd.start(); G.Snd.sfx('ui'); };
    const btn = (label, cls, f) => { const b = el('button', cls, label); b.onclick = () => { ui(); f(); }; return b; };
    const medal = n => { const i = el('i', 'medal m' + n); i.title = n ? MEDALS[n] : 'None yet'; i.setAttribute('role', 'img'); i.setAttribute('aria-label', i.title); return i; };

    // Small drawing of each course in its own colours
    function thumb(def) {
      const c = el('canvas'), g = c.getContext('2d'), t = G.Track.get(def.id), th = G.Themes[def.theme]; c.width = 340; c.height = 190;
      const s = g.createLinearGradient(0, 0, 0, 190); s.addColorStop(0, hex(th.sky[0])); s.addColorStop(.55, hex(th.sky[1])); s.addColorStop(1, hex(th.sky[2])); g.fillStyle = s; g.fillRect(0, 0, 340, 190);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < t.N; i++) { x0 = Math.min(x0, t.x[i]); x1 = Math.max(x1, t.x[i]); z0 = Math.min(z0, t.z[i]); z1 = Math.max(z1, t.z[i]); }
      const k = Math.min(290 / (x1 - x0), 145 / (z1 - z0)), X = x => 170 + (x - (x0 + x1) / 2) * k, Z = z => 95 + (z - (z0 + z1) / 2) * k; g.beginPath(); for (let i = 0; i < t.N; i++) g[i ? 'lineTo' : 'moveTo'](X(t.x[i]), Z(t.z[i])); g.closePath(); g.lineJoin = 'round';
      g.fillStyle = hex(th.land[1]); g.globalAlpha = .75; g.fill(); g.globalAlpha = 1; g.lineWidth = 13; g.strokeStyle = 'rgba(16,36,58,.85)'; g.stroke(); g.lineWidth = 7; g.strokeStyle = '#fbf3e2'; g.stroke(); g.fillStyle = '#e4573d'; g.beginPath(); g.arc(X(t.x[0]), Z(t.z[0]), 8, 0, 7); g.fill(); return c;
    }
    const thumbs = {}; for (const q of G.TrackDefs) thumbs[q.id] = thumb(q);

    const HEAD = { race: ['Single race', 'Three laps, eleven rivals.'], cup: ['Tidebreak Cup', 'Four races. Points carry over, and the top three win a trophy.'], trial: ['Time trial', 'Three laps alone with three Tailwinds. Spend them on the short cuts. Beat the medals, then your own ghost.'] };
    // Online leaderboard, under the tracks on the time trial screen
    const LD = ctx.ladder, boards = {}, SHOW = 10; let lnote = '';
    const timeRow = (r, n) => { const li = el('li', r.me ? 'me' : ''), i = el('i'); i.style.background = hex(P.RACERS[r.ri].col); i.title = P.RACERS[r.ri].name + ' in the ' + P.BODIES.find(b => b.id === r.body).name; li.append(el('em', '', n), i, el('b', '', r.name), el('span', '', fmt(r.time))); return li; };
    function ladderScr() {
      const b = boards[d.track], rows = b ? b.rows.slice(0, SHOW).map((r, i) => timeRow(r, i + 1)) : []; if (b && b.mine > SHOW) rows.push(timeRow(b.rows[b.mine - 1], b.mine)); $('lrows').replaceChildren(...rows);
      $('ltitle').textContent = 'Online leaderboard' + (b && b.of ? ': ' + b.of + (b.more ? '+' : '') + (b.of === 1 ? ' player' : ' players') : '');
      $('lmsg').textContent = lnote || (!b || (b.busy && !b.of) ? 'Loading times…' : !b.up ? 'Could not reach the leaderboard. Check your internet connection' : !b.of ? 'No times here yet. Be the first' : '');
      $('ljoin').hidden = $('lfine').hidden = LD.on || LD.locked; $('lin').hidden = !LD.on; $('las').textContent = 'Posting as ' + (d.name || 'Player'); if (document.activeElement !== $('lname')) $('lname').value = d.name;
    }
    function loadBoard(fresh) {
      const id = d.track, b = boards[id]; if (!fresh) lnote = ''; ladderScr(); if (!fresh && b && (b.busy || performance.now() - b.t < 20000)) return; const t = performance.now(), n = (b && b.n || 0) + 1; boards[id] = Object.assign({ rows: [], of: 0, mine: 0, up: 0 }, b, { busy: true, t, n });
      LD.load(id, q => { const c = boards[id]; if (c.n !== n || (q.busy && c.of > q.of)) return; boards[id] = Object.assign(q, { t, n }); if (screen === 'trial' && d.track === id) ladderScr(); });
    }
    const ltell = m => { lnote = m; ladderScr(); };
    $('lname').oninput = () => { d.name = G.Net.clean($('lname').value); prog.save(); }; $('lname').onkeydown = e => { if (e.code === 'Enter') $('lon').click(); };
    $('lon').onclick = async () => { ui(); if (!d.name) { ltell('Type a name first'); $('lname').focus(); return; } const p = LD.join(); ltell('Posting your times…'); $('loff').focus(); const ok = await p; ltell(ok ? '' : 'Could not post just now. The game will try again next time you open this screen'); loadBoard(true); };
    $('loff').onclick = async () => { ui(); $('loff').disabled = true; ltell('Taking your times down…'); const ok = await LD.leave(); $('loff').disabled = false; ltell(ok ? 'Your times are down' : 'Could not reach the leaderboard, so your times are still up. Try again later'); loadBoard(true); };

    function setup() {
      const trial = screen === 'trial'; $('ladder').hidden = !trial; $('s-setup').classList.toggle('trial', trial); if (trial) loadBoard();
      $('stitle').textContent = HEAD[screen][0]; $('sblurb').textContent = HEAD[screen][1]; $('diff').hidden = screen === 'trial';
      const resume = screen === 'cup' && d.cup && d.cup.race > 0;
      $('tracks').replaceChildren(...G.TrackDefs.map((q, i) => {
        const r = d.rec[q.id], b = el(screen === 'cup' ? 'div' : 'button', 'track'), n = el('b', '', (screen === 'cup' ? i + 1 + '. ' : '') + q.name), t = el('span', '', screen === 'cup' ? q.blurb : screen === 'trial' ? (r.tt ? fmt(r.tt) : 'No time yet') : (r.race ? 'Record ' + fmt(r.race) : 'Not raced yet'));
        b.append(thumbs[q.id], n, t); if (screen === 'trial') b.append(medal(r.medal)); if (screen === 'cup') { if (resume && i < d.cup.race) b.classList.add('gone'); } else { b.setAttribute('aria-pressed', d.track === q.id); b.onclick = () => { ui(); d.track = q.id; prog.save(); setup(); focusOn(i); ctx.showTrack(q.id); }; } return b;
      }));
      $('diff').replaceChildren(...LEVELS.map((l, i) => { const b = btn(l[0], '', () => { d.level = i; prog.save(); setup(); $('diff').children[i].focus(); }); b.setAttribute('aria-pressed', d.level === i); if (screen === 'cup') b.append(medal(d.trophies[i])); return b; }));
      $('who').textContent = P.RACERS[d.racer].name + ' in the ' + P.BODIES.find(b => b.id === d.body).name;
      const def = G.TrackDefs.find(q => q.id === d.track);
      $('sinfo').textContent = screen === 'trial' ? 'Gold ' + fmt(def.medals[0]) + '   Silver ' + fmt(def.medals[1]) + '   Bronze ' + fmt(def.medals[2]) : resume ? 'Cup in progress (' + LEVELS[d.cup.level][0] + '): race ' + (d.cup.race + 1) + ' of 4, you have ' + d.cup.field.find(e => e.me).pts + ' points' : screen === 'race' ? def.blurb : '';
      $('go').textContent = resume ? 'Continue cup' : screen === 'cup' ? 'Start cup' : 'Start'; $('go').onclick = () => screen === 'cup' ? ctx.startCup(false) : ctx.startRace(screen, d.track);
      $('fresh').hidden = !resume; $('fresh').onclick = () => ctx.startCup(true);
    }
    const focusOn = i => { const c = $('tracks').children[i]; if (c) c.focus(); };

    function garage() {
      const body = P.BODIES.find(b => b.id === (look || d.body)), r = P.combine(P.RACERS[d.racer], body.id), own = d.owned.includes(body.id);
      $('pick').replaceChildren(...P.RACERS.map((q, i) => { const b = btn(q.name, '', () => { d.racer = i; prog.save(); garage(); ctx.preview(look); $('pick').children[i].focus(); }); b.style.setProperty('--rc', hex(q.col)); b.setAttribute('aria-pressed', d.racer === i); return b; }));
      $('bodies').replaceChildren(...P.BODIES.map((q, i) => { const has = d.owned.includes(q.id), b = btn(q.name, '', () => { look = has ? null : q.id; if (has) { d.body = q.id; prog.save(); } garage(); ctx.preview(look); $('bodies').children[i].focus(); }); if (!has) b.append(el('span', 'price', q.price)); b.setAttribute('aria-pressed', body.id === q.id); return b; }));
      $('rname').textContent = r.name + ', ' + body.name; $('rblurb').textContent = P.RACERS[d.racer].blurb + '. ' + body.blurb + '.';
      $('stats').replaceChildren(...[['Top speed', (r.sp - .955) / .1], ['Acceleration', (r.ac - .75) / .55], ['Handling', (r.hn - .88) / .28], ['Weight', (r.wt - .6) / 1.35]].flatMap(([n, v]) => { const dd = el('dd'), i = el('i'); i.style.width = clamp(v, .06, 1) * 100 + '%'; dd.append(i); return [el('dt', '', n), dd]; }));
      const short = body.price - d.pearls; $('buy').hidden = own; $('buy').disabled = short > 0; $('buy').textContent = short > 0 ? short + ' more pearls to unlock' : 'Unlock for ' + body.price + ' pearls';
      $('buy').onclick = () => { if (prog.buy(body.id)) { look = null; G.Snd.start(); G.Snd.sfx('unlock'); garage(); purse(); ctx.preview(); $('bodies').children[P.BODIES.indexOf(body)].focus(); } };
    }
    // Replace a row of controls without losing the keyboard's place in it
    function swap(box, nodes) { const i = [...box.children].indexOf(document.activeElement); box.replaceChildren(...nodes); if (i >= 0 && nodes[i]) nodes[i].focus(); }
    function onlineScr() { $('oname').value = d.name; const q = new URLSearchParams(location.search).get('room'); if (q && !$('ocode').value) $('ocode').value = G.Net.cleanCode(q); busy(''); }
    function busy(msg) { const r = !!ctx.room(); $('omsg').textContent = msg; $('ohost').disabled = $('ojoin').disabled = r; $('oname').disabled = $('ocode').disabled = r; }
    function connect(f, msg) { ui(); if (ctx.room()) return; if (!G.Net.available()) { busy('This browser cannot play online'); return; } f(); busy(msg); }
    $('oname').oninput = () => { d.name = G.Net.clean($('oname').value); prog.save(); }; $('ocode').oninput = () => { $('ocode').value = G.Net.cleanCode($('ocode').value); };
    $('ohost').onclick = () => connect(ctx.hostRoom, 'Creating a room…');
    $('ojoin').onclick = () => { const c = G.Net.cleanCode($('ocode').value); if (c.length < 5) { $('omsg').textContent = 'Type the five-letter code from your host'; $('ocode').focus(); return; } connect(() => ctx.joinRoom(c), 'Joining ' + c + '…'); };
    $('ocode').onkeydown = e => { if (e.code === 'Enter') $('ojoin').click(); };
    $('rcopy').onclick = () => {
      const r = ctx.room(); if (!r) return; ui(); const web = location.protocol.startsWith('http'), text = web ? location.origin + location.pathname + '?room=' + r.code : r.code;
      const said = m => { $('rcopy').textContent = m; setTimeout(roomScr, 1600); }; (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => said('Copied'), () => said('Could not copy'));
    };
    $('rgo').onclick = () => { ui(); ctx.startOnline(); };
    function roomScr() {
      const r = ctx.room(); if (!r || screen !== 'room') return; const host = r.host, wait = r.racing || r.busy, n = r.players.length;
      $('rcode').textContent = r.code; $('rcopy').textContent = location.protocol.startsWith('http') ? 'Copy invite link' : 'Copy code'; $('rwho').textContent = P.RACERS[d.racer].name + ' in the ' + P.BODIES.find(b => b.id === d.body).name;
      $('rplayers').replaceChildren(...r.players.map(p => { const li = el('li', p.id === r.id ? 'me' : ''), i = el('i'); i.style.background = hex(P.RACERS[p.ri].col); li.append(i, el('b', '', p.name), el('span', '', (p.id === 0 ? 'Host, ' : '') + P.RACERS[p.ri].name), el('em', '', p.pts + ' pts')); return li; }));
      swap($('rtracks'), G.TrackDefs.map(q => { const b = el('button', 'track'); b.append(thumbs[q.id], el('b', '', q.name)); b.disabled = !host; b.setAttribute('aria-pressed', r.track === q.id); b.onclick = () => { ui(); d.track = q.id; prog.save(); r.set({ track: q.id }); }; return b; }));
      const pick = (label, on, f) => { const b = btn(label, '', f); b.disabled = !host; b.setAttribute('aria-pressed', on); return b; };
      swap($('rset'), [pick('CPUs fill the grid', r.fill, () => r.set({ fill: !r.fill })), ...(r.fill ? LEVELS.map((l, i) => pick(l[0], r.level === i, () => r.set({ level: i }))) : [])]);
      $('rgo').hidden = !host; $('rgo').disabled = !r.canStart(); $('rinfo').textContent = wait ? 'A race is running. You are in the next one' : !host ? 'Waiting for the host to start' : n < 2 && !r.fill ? 'Waiting for someone to join' : n + ' of 12 here' + (r.fill && n < 12 ? ', CPUs take the other ' + (12 - n) + ' karts' : '');
      ctx.showTrack(r.track);
    }
    const purse = () => { $('purse').textContent = d.pearls; $('cups').replaceChildren(...LEVELS.map((l, i) => { const s = el('span', '', l[0]); s.prepend(medal(d.trophies[i])); return s; })); };

    function settings() { $('vmus').value = Math.round(d.vol.music * 100); $('vfx').value = Math.round(d.vol.fx * 100); $('reset').textContent = 'Erase all progress'; sure = false; }
    for (const [id, k] of [['vmus', 'music'], ['vfx', 'fx']]) $(id).oninput = () => { d.vol[k] = $(id).value / 100; G.Snd.start(); G.Snd.setVol(d.vol.music, d.vol.fx); prog.save(); if (k === 'fx') G.Snd.sfx('ui'); };
    $('reset').onclick = () => { if (!sure) { sure = true; $('reset').textContent = 'Press again to erase trophies, records' + (LD.on ? ', unlocks and online times' : ' and unlocks'); return; } $('reset').disabled = true; $('reset').textContent = 'Erasing…'; (LD.on ? LD.leave() : Promise.resolve(true)).then(ok => { $('reset').disabled = false; if (!ok) { sure = false; $('reset').textContent = 'Could not take your online times down. Try again'; return; } prog.reset(); location.reload(); }); };
    $('full').onclick = () => { ui(); if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
    for (const id of G.Items.IDS) { const c = el('canvas'), q = el('div'), b = el('b', '', G.Items.ITEMS[id].name); c.width = c.height = 120; G.ItemFx.icon(c.getContext('2d'), id); q.append(b, '. ' + G.Items.ITEMS[id].tip); $('guide').append(c, q); }

    let from = 'home';
    function go(name) {
      if (look && name !== 'garage') { look = null; ctx.preview(); }
      if (name === 'room' && !ctx.room()) name = 'online'; if (name === 'garage' && screen !== 'garage') from = screen; if (name === 'room' && screen === 'garage') ctx.room().setMe(ctx.profile()); screen = name; const show = HEAD[name] ? 'setup' : name;
      for (const s of document.querySelectorAll('.scr')) s.hidden = s.id !== 's-' + show; $('back1').hidden = name === 'home';
      if (name === 'trial' && LD.on) LD.sync();
      if (show === 'setup') setup(); if (name === 'garage') garage(); if (name === 'settings') settings(); if (name === 'online') onlineScr(); if (name === 'room') roomScr(); purse(); $('menu').scrollTop = 0;
      const f = show === 'setup' ? $('go') : name === 'online' ? $(d.name ? ($('ocode').value ? 'ojoin' : 'ohost') : 'oname') : name === 'room' ? $($('rgo').hidden || $('rgo').disabled ? 'rcopy' : 'rgo') : $('s-' + show).querySelector(name === 'garage' ? '[aria-pressed=true]' : 'button'); if (f) f.focus();
    }
    const back = () => { if (screen === 'home') return; ui(); if (screen === 'room' || (screen === 'online' && ctx.room())) ctx.leave(); else go(screen === 'garage' ? from : 'home'); };
    // The room changed: open it once we are in, redraw it if it is showing
    function room() { const r = ctx.room(); if (r && r.open && screen === 'online') go('room'); else roomScr(); }
    $('back1').onclick = back; for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { ui(); go(b.dataset.go); };

    // Move focus to the nearest control in a direction
    function move(dx, dy) {
      const box = ctx.paused() ? $('pause') : !$('results').hidden ? $('results') : $('menu'), all = [...box.querySelectorAll('button,summary,input')].filter(b => !b.disabled && b.offsetParent), cur = document.activeElement; if (!all.length) return;
      if (!all.includes(cur)) { all[0].focus(); return; } const a = cur.getBoundingClientRect(); let best = 1e9, to = null;
      for (const b of all) { if (b === cur) continue; const r = b.getBoundingClientRect(), x = (r.left + r.right - a.left - a.right) / 2, y = (r.top + r.bottom - a.top - a.bottom) / 2, f = x * dx + y * dy; if (f < 6) continue; const side = dx ? Math.max(0, Math.max(r.top - a.bottom, a.top - r.bottom)) : Math.max(0, Math.max(r.left - a.right, a.left - r.right)), q = f + side * 4 + Math.abs(dx ? y : x) * .3; if (q < best) { best = q; to = b; } }
      if (to) { to.focus(); to.scrollIntoView({ block: 'nearest' }); }
    }
    const DIR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    function key(e) {
      if (DIR[e.code]) { if (['range', 'text'].includes(document.activeElement.type) && DIR[e.code][0]) return false; move(...DIR[e.code]); return true; }
      if (e.code === 'Escape' && !ctx.paused() && $('results').hidden && !$('menu').hidden) { back(); return true; } return false;
    }
    let held = '', wait = 0;
    function pad(dt) {
      if ($('menu').hidden && $('results').hidden && !ctx.paused()) { held = 'x'; return; }
      let now = ''; for (const p of navigator.getGamepads ? navigator.getGamepads() : []) if (p && p.connected) { const b = i => p.buttons[i] && p.buttons[i].pressed, x = p.axes[0] || 0, y = p.axes[1] || 0; now = b(0) ? 'ok' : b(1) ? 'back' : b(14) || x < -.6 ? 'ArrowLeft' : b(15) || x > .6 ? 'ArrowRight' : b(12) || y < -.6 ? 'ArrowUp' : b(13) || y > .6 ? 'ArrowDown' : ''; if (now) break; }
      if (now === held && (wait -= dt) > 0) return; if (held === 'x' && now) return; if (now === held && !DIR[now]) return; wait = now === held ? .13 : .38; held = now;
      if (DIR[now]) { const f = document.activeElement; if (f.type === 'range' && DIR[now][0]) { f.value = +f.value + DIR[now][0] * 5; f.oninput(); } else move(...DIR[now]); } else if (now === 'ok') document.activeElement.click(); else if (now === 'back' && !$('menu').hidden) back();
    }
    return { go, key, pad, room, notice: busy };
  }
  G.Menu = { create };
})(window);
