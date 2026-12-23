// One player in a real online race, driven through the real menus. Run with test/online.sh, which starts several.
const el = i => document.getElementById(i), q = new URLSearchParams(location.search), who = q.get('as'), t00 = performance.now(), say = m => console.log('NET ' + who.padEnd(6) + ((performance.now() - t00) / 1000).toFixed(1).padStart(5) + ' ' + m);
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms, what) => { for (let t = 0; t < ms && !f(); t += 50) await wait(50); if (!f()) { say('FAIL timed out: ' + what); throw 0; } };
const type = (i, v) => { el(i).value = v; el(i).dispatchEvent(new Event('input')); }, seen = i => !el(i).hidden, host = who.startsWith('host'), want = +q.get('n'); let errs = 0, frames = 0; addEventListener('error', e => { errs++; say('FAIL error ' + e.message + ' ' + e.filename.split('/').pop() + ':' + e.lineno); });
const key = (c, d) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true, cancelable: true }));
(function f() { frames++; requestAnimationFrame(f); })();
const order = () => [...el('order').children].filter(l => !l.hidden).map(l => l.children[2].textContent);
(async () => {
  document.querySelector('[data-go=online]').click(); type('oname', who);
  if (q.has('wrong')) { type('ocode', 'ZZZZZ'); el('ojoin').click(); await until(() => !el('ojoin').disabled, 25000, 'wrong code'); say('ok wrong code: ' + el('omsg').textContent); say('END'); return; }
  if (host) el('ohost').click(); else { type('ocode', q.get('code').toLowerCase()); el('ojoin').click(); }
  await until(() => seen('s-room'), 25000, 'room'); say('ok joined'); if (host) console.log('ROOM ' + el('rcode').textContent + ' '); await until(() => el('rplayers').children.length === want, 30000, 'others'); say('ok in room ' + el('rplayers').textContent);
  if (q.has('park')) { document.querySelector('#s-room [data-go=garage]').click(); el('pick').children[11].click(); el('back1').click(); await until(() => /eveFlurry/.test(el('rplayers').textContent), 3000, 'new racer shown'); say('ok changed racer in the garage'); }
  if (host) { await until(() => q.get('n') !== '2' || /Flurry/.test(el('rplayers').textContent), 5000, 'their new racer'); await wait(1500); el('rgo').click(); } await until(() => seen('hud'), 30000, 'race start'); say('ok on the grid, ' + order().length + ' karts'); if (q.has('park')) { await until(() => el('time').textContent !== '0:00.00', 9000, 'go'); key('KeyW', 1); } await until(() => el('kmh').textContent > 60, 9000, 'moving'); const f0 = frames, m0 = performance.now(); await wait(9000); say('ok racing at ' + ((frames - f0) / (performance.now() - m0) * 1000).toFixed(0) + ' fps, order ' + order().slice(0, 5));
  if (q.has('hide')) { window.requestAnimationFrame = () => 0; say('ok page stops drawing, as if hidden'); }
  if (q.has('vanish')) { say('ok pulls the plug'); say('END'); return; }
  if (q.has('park')) {
    key('KeyP', 1); key('KeyP', 0); const a = el('time').textContent; say((seen('pause') && el('restart').hidden ? 'ok ' : 'FAIL ') + 'menu open: ' + el('ptitle').textContent + ', ' + el('quit').textContent); await wait(2500); say((a !== el('time').textContent && +el('kmh').textContent < 60 ? 'ok ' : 'FAIL ') + 'race goes on behind it, kart coasts at ' + el('kmh').textContent + ' km/h'); el('resume').click(); key('KeyW', 0);
    await until(() => /Race ends in/.test(el('target').textContent), 60000, 'last call'); say('ok ' + el('target').textContent);
  }
  await until(() => seen('results') || seen('s-online') && !el('menu').hidden, 80000, 'results'); if (!seen('results')) { say('FAIL dropped from the race: ' + el('omsg').textContent); throw 0; } await until(() => !el('again').disabled, 80000, 'everyone home'); await wait(300); say('ok ' + el('rtitle').textContent + ': ' + [...el('rtable').rows].map(r => r.cells[1].textContent + ' ' + r.cells[2].textContent).join(', '));
  el('again').click(); await until(() => seen('s-room'), 3000, 'back in the room'); await wait(600); say('ok back in the room, ' + el('rplayers').textContent); if (host) { await wait(3500); el('back1').click(); say('ok closed the room'); } else { await until(() => seen('s-online'), 20000, 'room closing'); say('ok told: ' + el('omsg').textContent); }
  say(errs ? 'FAIL ' + errs + ' errors' : 'ok no errors'); say('END');
})().catch(e => { if (e) say('FAIL ' + e); say('END'); });
