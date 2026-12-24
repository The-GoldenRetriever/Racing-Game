// Everything the game remembers: pearls, unlocked karts, trophies, records, medals, ghosts and the cup in progress.
(function (G) {
  'use strict';
  const LAYOUT = 2, POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], CUP_BONUS = [0, 15, 25, 40], MEDAL_BONUS = 20, MEDALS = ['None', 'Bronze', 'Silver', 'Gold'];
  const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

  // storage needs get(key) and set(key, value); a save that has been damaged falls back to defaults field by field.
  function create(storage) {
    const s = obj(storage.get('save')), old = s.v ? {} : { racer: storage.get('racer'), level: storage.get('level'), best: storage.get('best') };
    const ids = G.Phys.BODIES.map(b => b.id), tracks = G.TrackDefs.map(t => t.id), nR = G.Phys.RACERS.length, vol = obj(s.vol);
    const owned = ids.filter(id => id === 'skiff' || (Array.isArray(s.owned) && s.owned.includes(id)));
    const d = {
      v: 1, pearls: Math.floor(num(s.pearls, 0, 99999, 0)), owned, body: owned.includes(s.body) ? s.body : 'skiff',
      racer: Math.floor(num(s.racer != null ? s.racer : old.racer, 0, nR - 1, 2)), level: Math.floor(num(s.level != null ? s.level : old.level, 0, 2, 1)),
      track: tracks.includes(s.track) ? s.track : tracks[0], trophies: [0, 1, 2].map(i => Math.floor(num((s.trophies || [])[i], 0, 3, 0))), rec: {}, cup: null,
      vol: { music: num(vol.music, 0, 1, .7), fx: num(vol.fx, 0, 1, .8) }, races: Math.floor(num(s.races, 0, 1e6, 0)), name: typeof s.name === 'string' ? s.name.slice(0, 14) : '',
    };
    // Times only count on the tracks they were set on. LAYOUT goes up when the tracks change; older times are set aside, medals stay.
    d.layout = LAYOUT; const now = s.layout === LAYOUT; if (s.v && !now && s.rec && !storage.get('rec.old')) storage.set('rec.old', s.rec);
    for (const id of tracks) { const r = obj(obj(s.rec)[id]); d.rec[id] = { race: now ? num(r.race, 0, 1e5, 0) : 0, lap: now ? num(r.lap, 0, 1e5, 0) : 0, tt: now ? num(r.tt, 0, 1e5, 0) : 0, medal: Math.floor(num(r.medal, 0, 3, 0)) }; }
    const c = obj(s.cup);
    if (Array.isArray(c.field) && (c.field.length === 12 || c.field.length === 8) && c.field.every(e => e && G.Phys.RACERS[e.ri] && ids.includes(e.body) && isFinite(e.pts)) && c.field.filter(e => e.me).length === 1 && c.race > 0 && c.race < tracks.length) d.cup = { race: c.race, level: num(c.level, 0, 2, 1), field: c.field };
    const save = () => storage.set('save', d);
    const better = (r, k, t) => { if (t && (!r[k] || t < r[k])) { r[k] = t; return true; } return false; };
    const medalFor = (id, t) => { const m = G.TrackDefs.find(q => q.id === id).medals; return t <= m[0] ? 3 : t <= m[1] ? 2 : t <= m[2] ? 1 : 0; };

    return {
      d, save, medalFor,
      buy(id) { const b = G.Phys.BODIES.find(q => q.id === id); if (!b || d.owned.includes(id) || d.pearls < b.price) return false; d.pearls -= b.price; d.owned.push(id); d.body = id; save(); return true; },
      // A race against CPUs: you keep the pearls you picked up, plus the points for your place.
      race(track, place, time, lap, pearls) { const r = d.rec[track], earned = pearls + POINTS[place - 1]; d.pearls += earned; d.races++; const out = { earned, newRace: better(r, 'race', time), newLap: better(r, 'lap', lap) }; save(); return out; },
      cupStart(field, level) { d.cup = { race: 0, level, field: field.map(e => Object.assign({}, e, { pts: 0 })) }; save(); return d.cup; },
      // order: cup entries from first to last. Entries end up sorted by points, which is also the next starting grid.
      cupRace(order) { const c = d.cup; order.forEach((e, i) => { e.got = POINTS[i]; e.pts += POINTS[i]; }); c.field = order.slice().sort((a, b) => b.pts - a.pts); c.race++; save(); return c; },
      cupEnd() { const c = d.cup, place = c.field.findIndex(e => e.me) + 1, trophy = Math.max(0, 4 - place), bonus = CUP_BONUS[trophy], best = trophy > d.trophies[c.level]; if (best) d.trophies[c.level] = trophy; d.pearls += bonus; d.cup = null; save(); return { field: c.field, level: c.level, place, trophy, bonus, best }; },
      trial(track, time, lap) { const r = d.rec[track], medal = medalFor(track, time), up = medal > r.medal, bonus = up ? (medal - r.medal) * MEDAL_BONUS : 0; if (up) r.medal = medal; d.pearls += bonus; const record = better(r, 'tt', time); better(r, 'lap', lap); save(); return { medal, up, bonus, record }; },
      ghost(id) { const g = storage.get('ghost' + LAYOUT + '.' + id); return g && Array.isArray(g.p) && g.p.length > 40 && g.p.length % 4 === 0 && G.Phys.RACERS[g.racer] ? g : null; },
      setGhost(id, g) { storage.set('ghost' + LAYOUT + '.' + id, g); },
      reset() { for (const id of tracks) { storage.del('ghost.' + id); storage.del('ghost' + LAYOUT + '.' + id); } for (const k of ['save', 'rec.old', 'racer', 'level', 'best']) storage.del(k); },
    };
  }
  G.Progress = { create, LAYOUT, POINTS, MEDALS };
})(typeof window !== 'undefined' ? window : globalThis);
