// The online leaderboard for time trials. There is no server of our own: times are small signed notes on public Nostr
// relays (https://github.com/nostr-protocol/nips), which anyone may use without an account. Each browser makes its own key,
// so nobody can change someone else's time. A relay keeps one note per key and track, and a newer one replaces it.
(function (G) {
  'use strict';
  const RELAYS = ['wss://nos.lol', 'wss://relay.damus.io', 'wss://relay.primal.net', 'wss://offchain.pub', 'wss://nostr.mom'];
  const SEASON = 1;             // raise this when handling changes enough that old times are unfair: everyone starts an empty board
  const BLOCKED = [];           // public keys to leave off the board
  const KIND = 30078, SLOW = 7000, LIMIT = 500, FLOOR = .7, CEIL = 1200;      // app data; ms to wait for a relay; most notes to read; believable times: this share of gold, up to so many seconds
  const N = G.nobleSecp256k1, U = N.utils, cs = t => Math.round(t * 100) / 100;

  // SHA-256, because the browser's own is missing on plain http pages
  const K = [], H0 = []; for (let n = 2; K.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { const f = x => ((x - Math.floor(x)) * 4294967296) | 0; if (H0.length < 8) H0.push(f(Math.sqrt(n))); K.push(f(Math.cbrt(n))); } }
  function sha256(...parts) {
    const len = parts.reduce((a, p) => a + p.length, 0), b = new Uint8Array(((len + 72) >> 6) << 6), v = new DataView(b.buffer), h = H0.slice(), w = new Int32Array(64), rr = (x, n) => (x >>> n) | (x << (32 - n));
    let o = 0; for (const p of parts) { b.set(p, o); o += p.length; } b[len] = 128; v.setUint32(b.length - 8, Math.floor(len / 536870912)); v.setUint32(b.length - 4, (len * 8) >>> 0);
    for (o = 0; o < b.length; o += 64) {
      for (let i = 0; i < 64; i++) w[i] = i < 16 ? v.getInt32(o + i * 4) : (w[i - 16] + (rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0;
      let [A, B, C, D, E, F, J, L] = h;
      for (let i = 0; i < 64; i++) { const x = (L + (rr(E, 6) ^ rr(E, 11) ^ rr(E, 25)) + ((E & F) ^ (~E & J)) + K[i] + w[i]) | 0, y = ((rr(A, 2) ^ rr(A, 13) ^ rr(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) | 0; L = J; J = F; F = E; E = (D + x) | 0; D = C; C = B; B = A; A = (x + y) | 0; }
      [A, B, C, D, E, F, J, L].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
    }
    const out = new Uint8Array(32), q = new DataView(out.buffer); h.forEach((x, i) => q.setInt32(i * 4, x)); return out;
  }
  if (!U.sha256Sync) U.sha256Sync = sha256;
  const utf8 = s => Uint8Array.from(unescape(encodeURIComponent(s)), c => c.charCodeAt(0));
  const idOf = e => U.bytesToHex(sha256(utf8(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]))));

  // runs(): this player's records, [{ track, time, ri, body }]. name(): what to call them. locked: look, but never post.
  function create(o) {
    const Socket = o.Socket || G.WebSocket, later = o.later || ((f, ms) => setTimeout(f, ms)), now = o.now || (() => Math.floor(Date.now() / 1000)), relays = o.relays || RELAYS, app = o.test ? 'tidebreak-gp-test' : 'tidebreak-gp';
    const saved = o.storage.get('ladder') || {}, s = { key: /^[0-9a-f]{64}$/.test(saved.key) ? saved.key : '', on: !!saved.on && !!saved.key, last: +saved.last || 0, posted: Object.assign({}, saved.posted) };
    const save = () => o.storage.set('ladder', s), tag = track => app + '/' + G.Progress.LAYOUT + '.' + SEASON + '/' + track, pub = () => (s.key ? U.bytesToHex(N.schnorr.getPublicKey(s.key)) : '');
    let mine = pub(), queue = Promise.resolve(); const seen = new Map();

    // One short visit to a relay: say something, listen until on() returns an answer, hang up. false if it did not work out.
    const visit = (url, msgs, on) => new Promise(done => {
      let ws = null, over = false; const end = r => { if (over) return; over = true; try { ws.close(); } catch (e) { /* never opened */ } done(r); };
      later(() => end(false), SLOW); try { ws = new Socket(url); } catch (e) { end(false); return; }
      ws.onopen = () => { for (const m of msgs) ws.send(JSON.stringify(m)); }; ws.onerror = ws.onclose = () => end(false);
      ws.onmessage = q => { let m; try { m = JSON.parse(q.data); } catch (e) { return; } if (Array.isArray(m)) { const r = on(m); if (r != null) end(r); } };
    });

    function sign(track, content) {
      s.last = Math.max(now(), s.last + 1); const e = { pubkey: mine, created_at: s.last, kind: KIND, tags: [['d', tag(track)], ['t', app]], content: JSON.stringify(content) };
      if (o.test) e.tags.push(['expiration', String(s.last + 3600)]); e.id = idOf(e); e.sig = U.bytesToHex(N.schnorr.signSync(e.id, s.key)); return e;
    }
    // Resolves to the ids that at least one relay took
    async function send(events) {
      const took = new Set(); if (!events.length) return took;
      await Promise.all(relays.map(url => { let left = events.length; return visit(url, events.map(e => ['EVENT', e]), m => { if (m[0] !== 'OK') return null; if (m[2]) took.add(m[1]); return --left > 0 ? null : true; }); })); return took;
    }

    // What other people send is not to be trusted: anything odd is dropped, and a time that cannot be real counts as no time.
    function genuine(e) { const id = idOf(e), k = id + e.sig; if (id !== e.id) return false; if (!seen.has(k)) { let ok = false; try { ok = N.schnorr.verifySync(e.sig, id, e.pubkey); } catch (x) { /* not a signature */ } seen.set(k, ok); } return seen.get(k); }
    function read(e, track) {
      if (!e || typeof e !== 'object' || e.kind !== KIND || typeof e.pubkey !== 'string' || !Number.isInteger(e.created_at) || typeof e.content !== 'string' || e.content.length > 400 || !Array.isArray(e.tags) || BLOCKED.includes(e.pubkey)) return null;
      const d = e.tags.find(t => Array.isArray(t) && t[0] === 'd'); if (!d || d[1] !== tag(track) || !genuine(e)) return null;
      let c = null; try { c = JSON.parse(e.content); } catch (x) { /* not ours */ } c = c && typeof c === 'object' ? c : {}; const gold = G.TrackDefs.find(t => t.id === track).medals[0], P = G.Phys;
      return { key: e.pubkey, at: e.created_at, e, time: typeof c.time === 'number' && c.time >= gold * FLOOR && c.time <= CEIL ? cs(c.time) : 0, name: G.Net.clean(c.name) || 'Player', ri: P.RACERS[c.ri] && Number.isInteger(c.ri) ? c.ri : 0, body: P.BODIES.some(b => b.id === c.body) ? c.body : 'skiff', me: e.pubkey === mine };
    }

    const R = { get on() { return s.on; }, locked: !!o.locked };
    // Reads one track's board. show() is called each time another relay answers: { rows, of, more, mine: place or 0, busy, up }
    R.load = async (track, show) => {
      const best = new Map(), had = new Map(), d = tag(track), ask = ['REQ', 'top', { kinds: [KIND], '#d': [d], limit: LIMIT }]; let left = relays.length, up = 0, more = false; if (mine) ask.push({ kinds: [KIND], '#d': [d], authors: [mine], limit: 1 });
      const state = () => { const rows = [...best.values()].filter(r => r.time).sort((a, b) => a.time - b.time || a.at - b.at); return { rows, of: rows.length, more, mine: rows.findIndex(r => r.me) + 1, busy: left > 0, up }; };
      await Promise.all(relays.map(async url => {
        let n = 0; const ok = await visit(url, [ask], m => {
          if (m[0] === 'EOSE') return true; if (m[0] === 'CLOSED') return false; if (m[0] !== 'EVENT') return null; const r = ++n <= LIMIT + 1 && read(m[2], track); if (!r) return null;
          if (r.me) had.set(url, r.e.id); const b = best.get(r.key); if (!b || r.at > b.at || (r.at === b.at && r.e.id < b.e.id)) best.set(r.key, r); return null;
        });
        left--; if (ok) { up++; if (!had.has(url)) had.set(url, ''); if (n >= LIMIT) more = true; } if (show) show(state());
      }));
      const own = best.get(mine); if (own && !R.locked) for (const [url, id] of had) if (id !== own.e.id) visit(url, [['EVENT', own.e]], m => (m[0] === 'OK' ? true : null));      // a relay that missed our note gets it now
      return state();
    };
    // Posts every record that is not up yet, or is up under an old name. Resolves to true once all of them are.
    R.sync = () => (queue = queue.then(async () => {
      if (!s.on || R.locked) return false; const name = G.Net.clean(o.name()) || 'Player', due = o.runs().filter(r => { const p = s.posted[tag(r.track)]; return r.time && (!p || p.name !== name || cs(r.time) < p.time); });
      const events = due.map(r => sign(r.track, { time: cs(r.time), name, ri: r.ri, body: r.body })); if (!events.length) return true; save(); const took = await send(events);
      due.forEach((r, i) => { if (took.has(events[i].id)) s.posted[tag(r.track)] = { time: cs(r.time), name }; }); save(); return took.size === events.length;
    }).catch(() => false));
    R.join = () => { if (R.locked) return Promise.resolve(false); if (!s.key) { s.key = U.bytesToHex(U.randomPrivateKey()); mine = pub(); } s.on = true; save(); return R.sync(); };
    // Replaces every posted time with an empty note. The key stays, so that a relay that was away can still be told later.
    R.leave = () => (queue = queue.then(async () => {
      const ran = o.runs().map(r => r.track), tracks = G.TrackDefs.map(t => t.id).filter(id => s.posted[tag(id)] || ran.includes(id)), events = tracks.map(id => sign(id, {})); save(); const took = await send(events);
      tracks.forEach((id, i) => { if (took.has(events[i].id)) delete s.posted[tag(id)]; }); if (took.size < events.length) { save(); return false; } s.on = false; save(); return true;
    }).catch(() => false));
    return R;
  }
  G.Ladder = { create, sha256, available: () => !!G.WebSocket };
})(typeof window !== 'undefined' ? window : globalThis);
