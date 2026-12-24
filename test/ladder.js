// The online leaderboard against made-up relays: signing, posting, bad data, outages. jsc test/ladder.js (from the project folder)
globalThis.self=globalThis; if(!globalThis.crypto) globalThis.crypto={getRandomValues:a=>{for(let i=0;i<a.length;i++)a[i]=Math.random()*256;return a;}};
for(const f of ['js/tracks.js','js/track.js','js/physics.js','js/progress.js','js/net.js','vendor/noble-secp256k1.js','js/ladder.js']) load(f);
let bad=0; const ok=(c,m)=>{print((c?'ok    ':'FAIL  ')+m); if(!c) bad++;}, hex=nobleSecp256k1.utils.bytesToHex, bytes=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
ok(hex(Ladder.sha256(bytes('abc')))==='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'&&hex(Ladder.sha256(bytes('')))==='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'&&hex(Ladder.sha256(bytes('a'.repeat(1e4)),bytes('a'.repeat(99e4))))==='cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0','SHA-256 matches the published examples');

// A relay keeps the newest note per key, kind and d, like a real one. down: never answers. extra: notes it slips in unchecked.
const net={}, relay=u=>net[u]=net[u]||{notes:new Map(),down:false,extra:[]}, timers=[]; let clock=1.8e9;
function Socket(u){ const r=relay(u), me=this, say=m=>Promise.resolve().then(()=>me.onmessage&&me.onmessage({data:JSON.stringify(m)})); this.close=()=>{me.onmessage=null;}; if(r.down)return; Promise.resolve().then(()=>me.onopen());
  this.send=t=>{ const m=JSON.parse(t); if(m[0]==='EVENT'){ const e=m[1],k=e.pubkey+e.tags[0][1],o=r.notes.get(k); if(!o||e.created_at>o.created_at) r.notes.set(k,e); say(['OK',e.id,true,'']); return; }
    const sent=new Set(); for(const f of m.slice(2)) for(const e of r.notes.values()) if(e.tags[0][1]===f['#d'][0]&&(!f.authors||f.authors.includes(e.pubkey))&&!sent.has(e)){sent.add(e);say(['EVENT',m[1],e]);} for(const e of r.extra) say(['EVENT',m[1],e]); say(['EOSE',m[1]]); }; }
const mem=()=>{const m={};return {m,get:k=>k in m?JSON.parse(m[k]):null,set:(k,v)=>{m[k]=JSON.stringify(v);}};}, urls=['a','b','c'];
const player=(name,time,o)=>{const p=Object.assign({name,store:mem(),recs:{harbor:time}},o); p.make=()=>p.L=Ladder.create({storage:p.store,relays:urls,Socket,later:f=>timers.push(f),now:()=>clock,locked:p.locked,name:()=>p.name,runs:()=>Object.entries(p.recs).map(([track,time])=>({track,time,ri:3,body:'tub'}))}); p.make(); return p;};
const go=p=>{let r,done=false; p.then(v=>{r=v;done=true;},e=>{print('threw '+e+' '+e.stack);bad++;done=true;}); for(let i=0;i<50&&!done;i++){drainMicrotasks(); timers.splice(0).forEach(f=>f()); drainMicrotasks();} if(!done){print('stuck');bad++;} return r;};
// Timers only run when nothing else is left to do, so a relay that is up always answers first.
const names=b=>b.rows.map(r=>r.name+' '+r.time).join(', ');

const ann=player('Ann',112.349), bob=player('Bob',108.2), cy=player('Cy',120);
let b=go(ann.L.load('harbor')); ok(b.of===0&&b.up===3&&!b.mine,'an empty board loads'); ok(go(ann.L.sync())===false&&!relay('a').notes.size,'nothing is posted before you join');
ok(go(ann.L.join())&&go(bob.L.join())&&go(cy.L.join()),'three players join'); b=go(bob.L.load('harbor')); ok(names(b)==='Bob 108.2, Ann 112.35, Cy 120'&&b.mine===1&&b.rows[1].ri===3&&b.rows[1].body==='tub','fastest first, from every relay without repeats: '+names(b));
ok(go(ann.L.load('marsh')).of===0,'tracks are kept apart'); const before=relay('a').notes.get([...relay('a').notes.keys()][0]).id; go(ann.L.sync()); ok(relay('a').notes.get([...relay('a').notes.keys()][0]).id===before,'an unchanged record is not posted twice');
ann.recs.harbor=105; ok(go(ann.L.sync())&&go(ann.L.load('harbor')).mine===1&&go(ann.L.load('harbor')).of===3,'a faster time replaces the old one'); ann.name='Annie'; go(ann.L.sync()); ok(names(go(cy.L.load('harbor'))).startsWith('Annie 105'),'a new name is updated');
ann.make(); ok(ann.L.on&&go(ann.L.load('harbor')).mine===1,'the key survives a reload');

relay('a').down=true; bob.recs.harbor=104; ok(go(bob.L.sync())&&names(go(cy.L.load('harbor'))).startsWith('Bob 104'),'one relay down does not matter'); relay('a').down=false; b=go(bob.L.load('harbor')); drainMicrotasks(); ok([...relay('a').notes.values()].some(e=>e.content.includes('104')),'a relay that was away gets the missing time later'); 
urls.forEach(u=>relay(u).down=true); bob.recs.harbor=103; ok(go(bob.L.sync())===false&&go(bob.L.load('harbor')).up===0,'offline is reported'); ok(go(bob.L.leave())===false&&bob.L.on,'leaving offline fails and says so'); urls.forEach(u=>relay(u).down=false); ok(go(bob.L.sync())&&names(go(cy.L.load('harbor'))).startsWith('Bob 103'),'and the time goes up on the next try');

const real=[...relay('a').notes.values()][0], forged=Object.assign({},real,{created_at:real.created_at+9,content:JSON.stringify({time:80,name:'Forged'})}), copy=Object.assign({},forged,{sig:'00'});
relay('a').extra=[forged,copy,null,5,{},{kind:30078},Object.assign({},real,{tags:7}),Object.assign({},real,{content:7})]; b=go(cy.L.load('harbor')); ok(b.of===3&&!names(b).includes('Forged'),'forged and broken notes are ignored: '+names(b)+', relays '+b.up); relay('a').extra=[];
const cheat=player('Zip',12), evil=player('<b>\u202eLong name that never ends',119); go(cheat.L.join()); go(evil.L.join()); b=go(cy.L.load('harbor')); ok(!names(b).includes('Zip')&&b.rows.some(r=>r.name==='<b>Long name t'&&r.name.length<=14),'impossible times are left out and names are cleaned');
const demo=player('Demo',100,{locked:true}); ok(go(demo.L.join())===false&&go(demo.L.load('harbor')).of===4,'developer modes can look but not post');
ok(go(bob.L.leave())&&!bob.L.on&&!names(b=go(cy.L.load('harbor'))).includes('Bob')&&![...relay('b').notes.values()].some(e=>e.content.includes('Bob')),'leaving takes the time and the name down'); ok(go(bob.L.join())&&go(bob.L.load('harbor')).mine===1,'and you can come back');
print(bad?bad+' FAILED':'LADDER PASSED');
