// Online rooms. One player hosts; everyone else connects straight to them (WebRTC, through PeerJS), and the host passes
// messages on. No karts or DOM in here: js/replica.js carries the race itself, js/main.js and js/menu.js show it.
(function (G) {
  'use strict';
  const VERSION = 3, MAX = 12, PREFIX = 'tidebreak-gp-', LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  const SILENCE = 12, READY_WAIT = 25, LEAD = 6.2;      // seconds: drop a quiet player, wait for slow loaders, from "everyone is ready" to "Go!"
  // The free public PeerJS service introduces players to each other. To run your own (https://github.com/peers/peerjs-server),
  // put { host, port, path, secure } here. Players must all use the same one.
  const SERVICE = {};
  const clean = v => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14);
  const cleanCode = v => String(v || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
  const int = (v, hi, d) => (Number.isInteger(v) && v >= 0 && v < hi ? v : d);

  // on: what the game wants to hear about. room(), load(race), go(), game(msgs, t), snap(bytes), own(slot), over(order), closed(why)
  function createRoom(on, clock) {
    const now = clock || (() => performance.now() / 1000);
    const R = { id: 0, host: false, code: '', players: [], track: '', level: 1, fill: true, racing: false, race: 0, owners: [], humans: [], startAt: 0, open: false, rtt: 0 };
    let links = [], up = null, nextId = 1, offset = 0, best = 1e9, pings = 0, pingT = 0, waiting = null, loadAt = 0, heard = 0, shut = false;
    const bodies = G.Phys.BODIES.map(b => b.id), profile = m => ({ name: clean(m.name), ri: int(m.ri, G.Phys.RACERS.length, 2), body: bodies.includes(m.body) ? m.body : 'skiff' });
    const all = (m, but) => { for (const l of links) if (l.id && l !== but) l.send(m); };
    const me = () => R.players.find(p => p.id === R.id);
    R.me = me; R.now = () => now() + offset; R.raceNow = () => R.now() - R.startAt; R.synced = () => R.host || best < 1e9;

    function publish() {
      if (!R.host || shut) return;
      all({ k: 'room', players: R.players, track: R.track, level: R.level, fill: R.fill, racing: R.racing }); on.room();
    }
    function close(why) { if (shut) return; shut = true; R.open = false; for (const l of links) l.close(); if (up) up.close(); links = []; if (R.onshut) R.onshut(); if (why) on.closed(why); }
    R.leave = () => { if (R.host) all({ k: 'bye' }); else if (up) up.send({ k: 'bye' }); close(''); };

    // ---- Host
    R.startHost = (code, p, set) => { Object.assign(R, { host: true, open: true, code }, set); R.players = [Object.assign({ id: 0, pts: 0 }, profile(p))]; if (!R.players[0].name) R.players[0].name = 'Player 1'; on.room(); };
    R.accept = link => { link.id = 0; link.heard = now(); links.push(link); link.onmsg = m => { link.heard = now(); if (m && typeof m === 'object') fromPlayer(link, m); }; link.onfast = b => { link.heard = now(); fastFromPlayer(link, b); }; link.onclose = () => drop(link); };
    function drop(link) {
      if (!links.includes(link)) return; links = links.filter(l => l !== link); link.close(); if (!link.id) return;
      R.players = R.players.filter(p => p.id !== link.id);
      R.owners.forEach((o, s) => { if (o === link.id) { R.owners[s] = 0; all({ k: 'own', s, id: 0 }); if (R.racing) on.own(s); } });   // a CPU takes over
      if (waiting) { waiting.delete(link.id); ready(); } publish();
    }
    function fromPlayer(link, m) {
      if (m.k === 'hi' && !link.id) {
        const no = m.v !== VERSION ? 'The host has a different version of the game. Everyone needs the same one' : R.players.length >= MAX ? 'That room is full' : '';
        if (no) { link.send({ k: 'no', why: no }); link.gone = now() + 1; return; }
        link.id = nextId++; const p = Object.assign({ id: link.id, pts: 0 }, profile(m)); if (!p.name) p.name = 'Player ' + (link.id + 1); R.players.push(p); link.send({ k: 'you', id: link.id, code: R.code }); publish(); return;
      }
      if (!link.id) return;
      if (m.k === 'me') { const p = R.players.find(q => q.id === link.id), n = profile(m); if (!n.name) n.name = p.name; Object.assign(p, n); publish(); }
      else if (m.k === 'bye') drop(link);
      else if (m.k === 'ready') { if (waiting && m.r === R.race) { waiting.delete(link.id); ready(); } }
      else if (m.k === 'g' && R.racing && m.r === R.race && Array.isArray(m.m) && Number.isFinite(m.t)) {
        const ok = m.m.slice(0, 80).filter(q => Array.isArray(q) && (!['use', 'ev', 'fin'].includes(q[0]) || R.owners[q[1]] === link.id)); if (!ok.length) return;
        all({ k: 'g', r: R.race, t: m.t, m: ok }, link); on.game(ok, m.t);
      }
    }
    function fastFromPlayer(link, b) {
      const v = new DataView(b); if (b.byteLength < 9) return;
      if (v.getUint8(0) === 1) { const o = new DataView(new ArrayBuffer(17)); o.setUint8(0, 2); o.setFloat64(1, v.getFloat64(1)); o.setFloat64(9, now()); link.fast(o.buffer); }
      else if (v.getUint8(0) === 3 && link.id && R.racing && v.getUint16(1) === R.race) on.snap(new Uint8Array(b, 3), link.id);
    }
    R.set = o => { if (!R.host || R.racing) return; Object.assign(R, o); publish(); };
    R.canStart = () => R.host && !R.racing && (R.fill || R.players.length > 1);
    R.start = field => {      // field: grid order, each { ri, body, own, name, sk }
      if (!R.canStart()) return; R.racing = true; R.race = (R.race + 1) % 65536; R.owners = field.map(e => e.own); R.humans = field.map(e => (e.name ? e.own : null)); waiting = new Set(R.players.map(p => p.id)); loadAt = now(); R.startAt = 1e12;
      const race = { r: R.race, track: R.track, level: R.level, field }; all(Object.assign({ k: 'load' }, race)); publish(); on.load(race);
    };
    function ready() { if (!waiting || waiting.size) return; waiting = null; R.startAt = now() + LEAD; all({ k: 'go', r: R.race, at: R.startAt }); on.go(); }
    R.finishRace = order => {      // order: [slot, time or 0] from first to last
      if (!R.host || !R.racing) return; R.racing = false; waiting = null;
      order.forEach(([s], i) => { const p = R.humans[s] != null && R.players.find(q => q.id === R.humans[s] && R.owners[s] === q.id); if (p) p.pts += G.Progress.POINTS[i]; });
      all({ k: 'over', r: R.race, order }); on.over(order); publish();
    };

    // ---- Player in someone else's room
    R.startJoin = (link, p) => {
      up = link; heard = pingT = now(); link.onmsg = m => { heard = now(); if (m && typeof m === 'object') fromHost(m); }; link.onfast = b => { heard = now(); fastFromHost(b); };
      link.onclose = () => close(R.open ? 'The host closed the room, or the connection dropped' : 'Could not join that room'); link.send(Object.assign({ k: 'hi', v: VERSION }, profile(p)));
    };
    const field = f => f.map(e => Object.assign(profile(e || {}), { own: e && e.name && Number.isInteger(e.own) ? e.own : 0, sk: 0 }));
    function fromHost(m) {
      if (m.k === 'no') close(clean(m.why).length ? String(m.why).slice(0, 120) : 'The host turned you away');
      else if (m.k === 'bye') close('The host closed the room');
      else if (m.k === 'you') { R.id = m.id; R.open = true; }
      else if (m.k === 'room' && Array.isArray(m.players)) {
        R.players = m.players.slice(0, MAX).filter(p => p && Number.isInteger(p.id)).map(p => Object.assign({ id: p.id, pts: Number.isFinite(p.pts) ? p.pts : 0 }, profile(p)));
        R.track = G.TrackDefs.some(t => t.id === m.track) ? m.track : G.TrackDefs[0].id; R.level = int(m.level, 3, 1); R.fill = !!m.fill; R.busy = !!m.racing; if (R.open) on.room();
      } else if (m.k === 'load' && Array.isArray(m.field) && m.field.length <= MAX && G.TrackDefs.some(t => t.id === m.track)) {
        const f = field(m.field); if (f.filter(e => e.name && e.own === R.id).length !== 1) return;
        R.race = m.r; R.racing = true; R.startAt = 1e12; R.owners = f.map(e => e.own); on.load({ r: m.r, track: m.track, level: int(m.level, 3, 1), field: f });
      } else if (!R.racing || (m.r != null && m.r !== R.race)) return;
      else if (m.k === 'go' && Number.isFinite(m.at)) { R.startAt = m.at; on.go(); }
      else if (m.k === 'g' && Array.isArray(m.m) && Number.isFinite(m.t)) on.game(m.m.filter(Array.isArray), m.t);
      else if (m.k === 'own' && int(m.s, R.owners.length, -1) >= 0) { R.owners[m.s] = m.id; on.own(m.s); }
      else if (m.k === 'over' && Array.isArray(m.order)) { R.racing = false; on.over(m.order.filter(q => Array.isArray(q) && int(q[0], R.owners.length, -1) >= 0 && Number.isFinite(q[1]))); }
    }
    function fastFromHost(b) {
      const v = new DataView(b), t = v.getUint8(0);
      if (t === 2 && b.byteLength >= 17) {      // clock check: trust the quickest recent round trip. Never moves during a race
        const n = now(), rtt = n - v.getFloat64(1); R.rtt = R.rtt ? R.rtt * .8 + rtt * .2 : rtt; best += .0002;
        if ((rtt < best && !R.racing) || best > 1e8) { best = rtt; offset = v.getFloat64(9) + rtt / 2 - n; }
      } else if (t === 3 && b.byteLength > 3 && R.racing && v.getUint16(1) === R.race) on.snap(new Uint8Array(b, 3), 0);
    }
    R.setMe = p => { if (R.host) { const q = me(), n = profile(p); if (!n.name) n.name = q.name; Object.assign(q, n); publish(); } else if (up) up.send(Object.assign({ k: 'me' }, profile(p))); };

    // ---- Both
    R.loaded = () => { if (R.host) { if (waiting) { waiting.delete(0); ready(); } } else R.owesReady = true; };
    R.game = (msgs, t) => { if (!R.racing || !msgs.length) return; const m = { k: 'g', r: R.race, t: Math.round(t * 1000) / 1000, m: msgs }; if (R.host) all(m); else up.send(m); };
    R.snap = bytes => { if (!R.racing || !bytes.length) return; const b = new Uint8Array(3 + bytes.length), v = new DataView(b.buffer); v.setUint8(0, 3); v.setUint16(1, R.race); b.set(bytes, 3); if (R.host) { for (const l of links) if (l.id) l.fast(b.buffer); } else up.fast(b.buffer); };
    R.tick = () => {      // call often, even when the page is hidden
      if (shut) return; const t = now();
      if (R.host) {
        for (const l of links.slice()) if (t - l.heard > SILENCE || (l.gone && t > l.gone)) drop(l);
        if (waiting && !waiting.has(0) && t - loadAt > READY_WAIT) { waiting.clear(); ready(); }
      } else if (up) {
        if (t - heard > SILENCE) { close(R.open ? 'Lost the connection to the host' : 'Could not reach the host. A strict network or firewall may be blocking it'); return; }
        if (t >= pingT) { pingT = t + (pings++ < 8 ? .15 : 1); const v = new DataView(new ArrayBuffer(9)); v.setUint8(0, 1); v.setFloat64(1, t); up.fast(v.buffer); }
        if (R.owesReady && best < 1e9) { R.owesReady = false; up.send({ k: 'ready', r: R.race }); }
      }
    };
    R.close = close;
    return R;
  }

  // ---- PeerJS transport. A link carries ordered messages, plus a second channel for snapshots where late is worse than lost.
  function wrap(conn) {
    let fast = null, done = false;
    const link = { send(m) { if (conn.open) conn.send(m); }, fast(b) { if (fast && fast.readyState === 'open' && fast.bufferedAmount < 60000) try { fast.send(b); } catch (e) { /* closing */ } }, close() { done = true; setTimeout(() => conn.close(), 250); } };   // let a last message out
    link.open = () => { fast = conn.peerConnection.createDataChannel('fast', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 }); fast.binaryType = 'arraybuffer'; fast.onmessage = e => { if (!done && e.data instanceof ArrayBuffer && e.data.byteLength) link.onfast(e.data); }; };
    conn.on('data', m => { if (!done) link.onmsg(m); }); const end = () => { if (!done) { done = true; link.onclose(); } }; conn.on('close', end); conn.on('error', end);
    return link;
  }
  const WHY = { 'peer-unavailable': 'No room with that code. Check it with the host', 'browser-incompatible': 'This browser cannot play online', network: 'Could not reach the matchmaking service. Check your internet connection', 'server-error': 'The matchmaking service is not responding. Try again in a minute', 'socket-error': 'Could not reach the matchmaking service. Check your internet connection' };
  const options = () => Object.assign({ debug: 0 }, SERVICE);
  const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), v => LETTERS[v % LETTERS.length]).join('');

  function host(on, profile, set) {
    const R = createRoom(on); let peer = null, tries = 0, dead = false;
    R.onshut = () => { dead = true; setTimeout(() => peer && peer.destroy(), 400); };
    const begin = () => {
      const code = newCode(); peer = new G.Peer(PREFIX + code, options());
      peer.on('open', () => { if (!R.open && !dead) R.startHost(code, profile, set); });
      peer.on('connection', conn => { const link = wrap(conn); conn.on('open', () => { link.open(); R.accept(link); }); link.onmsg = link.onfast = link.onclose = () => {}; });
      peer.on('disconnected', () => { if (!dead && R.open) setTimeout(() => { if (!dead && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 3000); });   // only new players need the service
      peer.on('error', e => { if (dead || R.open) return; if (e.type === 'unavailable-id' && tries++ < 4) { peer.destroy(); begin(); } else R.close(WHY[e.type] || 'Could not create a room'); });
    };
    begin(); return R;
  }
  function join(on, code, profile) {
    const R = createRoom(on), peer = new G.Peer(options()); let link = null; R.code = code = cleanCode(code);
    const slow = setTimeout(() => R.close(link ? 'Could not reach the host. A strict network or firewall may be blocking it' : WHY.network), 20000);
    R.onshut = () => { clearTimeout(slow); setTimeout(() => peer.destroy(), 400); };
    peer.on('open', () => { if (link) return; const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }); link = wrap(conn); link.onmsg = link.onfast = () => {}; link.onclose = () => R.close('Could not join that room'); conn.on('open', () => { clearTimeout(slow); link.open(); R.startJoin(link, profile); }); });
    peer.on('error', e => { if (!R.open) R.close(WHY[e.type] || 'Could not join that room'); });
    return R;
  }

  G.Net = { host, join, createRoom, clean, cleanCode, MAX, available: () => !!(G.Peer && G.RTCPeerConnection) };
})(typeof window !== 'undefined' ? window : globalThis);
