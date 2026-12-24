// Two browsers use the real relays, on the test board (?board=test), whose times vanish after an hour. Run with test/ladder.sh.
(async () => {
  const el = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms)), say = m => console.log('LADDER ' + m), until = async (f, ms) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await wait(50); return !!f(); };
  let errs = 0; addEventListener('error', () => errs++); addEventListener('unhandledrejection', () => errs++);
  const q = new URLSearchParams(location.search), who = q.get('as'), rows = () => [...el('lrows').children].map(l => l.children[2].textContent + ' ' + l.children[3].textContent + (l.className ? '*' : '')), said = () => el('lmsg').textContent;
  const loaded = () => !/Loading|Posting|Taking/.test(said()); await wait(300); say(who + ' opens the board: ' + (await until(loaded, 9000)) + ' "' + said() + '"');
  el('lon').click(); say(who + ' without a name: "' + said() + '"'); el('lname').value = who; el('lname').oninput(); el('lon').click(); await until(loaded, 9000); const up = await until(() => rows().some(r => r.startsWith(who + ' ') && r.endsWith('*')), 9000); say((up ? 'ok ' : 'FAIL ') + who + ' posted: ' + rows().join(', ') + ' "' + said() + '"');
  const other = who === 'Test1' ? 'Test2' : 'Test1', t0 = performance.now(); let saw = false; while (!saw && performance.now() - t0 < 25000) { el('tracks').children[1].click(); await wait(1500); el('tracks').children[0].click(); saw = await until(() => rows().some(r => r.startsWith(other + ' ')), 1500); if (!saw) await wait(2500); if (q.has('quick')) break; }
  say((saw ? 'ok ' : 'FAIL ') + who + ' sees ' + other + ': ' + rows().join(', ') + ' | ' + el('ltitle').textContent); if (q.has('stay')) { say('END'); return; }
  await wait(who === 'Test1' ? 9000 : 6000); el('loff').click(); await until(loaded, 9000); say((/are down/.test(said()) ? 'ok ' : 'FAIL ') + who + ' leaves: "' + said() + '"'); await wait(3000); say((rows().some(r => r.endsWith('*')) ? 'FAIL ' : 'ok ') + who + ' is off the board'); say((errs ? 'FAIL ' : 'ok ') + 'errors ' + errs); say('END');
})();
