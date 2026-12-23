// Online races without a network: four players joined by fake links with delay, jitter and loss.
// jsc js/tracks.js js/track.js js/physics.js js/items.js js/ai.js js/progress.js js/net.js js/replica.js test/net.js
const T=Track,P=Phys,DT=1/120; let bad=0; const ok=(c,m)=>{print((c?'ok    ':'FAIL  ')+m); if(!c) bad++;};
let seed=7; const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
let clock=0; const post=[]; const at=(t,f)=>{post.push([t,f]);}, deliver=()=>{ post.sort((a,b)=>a[0]-b[0]); while(post.length&&post[0][0]<=clock) post.shift()[1](); };
// Two ends of a connection. Ordered messages keep their order; fast ones can be lost or swapped.
function pair(delay,loss) { let open=true; const mk=()=>({onmsg(){},onfast(){},onclose(){},last:0}),a=mk(),b=mk();
  const wire=(x,y)=>{ x.send=m=>{ if(!open) return; const s=JSON.stringify(m); const t=y.last=Math.max(y.last+1e-6,clock+delay+rnd()*delay*.4); at(t,()=>y.onmsg(JSON.parse(s))); }; x.fast=q=>{ if(!open||rnd()<loss) return; const c=q.slice(0); at(clock+delay+rnd()*delay*.4,()=>open&&y.onfast(c)); }; x.close=()=>{ if(!open) return; open=false; at(clock+delay+.01,()=>y.onclose()); }; }; wire(a,b); wire(b,a); a.cut=b.cut=()=>{open=false;}; return [a,b]; }

function player(name,skew) {      // the race part of js/main.js, with a CPU at the wheel
  const q={name,karts:[],closed:null,over:null,gap:[],hits:0,spins:{}}, on={ room(){}, closed(w){q.closed=w;}, over(o){q.over=o;}, go(){q.going=true;},
    load(r){ q.field=r.field; q.karts=r.field.map((e,s)=>P.makeKart(P.combine(P.RACERS[e.ri],e.body),s)); q.items=Items.create(); q.ais=q.karts.map((k,i)=>AI.makeAI(.4+.04*(i%8),i+3)); q.ses=Replica.session(q.room,q.karts,q.items); q.t=-3.6; q.going=false; q.over=null; q.me=q.karts[r.field.findIndex(e=>e.name&&e.own===q.room.id)]; q.room.loaded(); },
    game(m,t){ if(q.ses) q.ses.game(m,t,q.t); }, snap(b,f){ if(q.ses) q.ses.snap(b,f,q.t); }, own(s){ if(q.ses) q.ses.own(s); } };
  q.room=Net.createRoom(on,()=>clock+skew);
  q.frame=()=>{ q.room.tick(); if(!q.going||!q.room.racing) return; const to=q.room.raceNow(); let n=0;
    while(q.t+DT<=to&&n++<60){ q.t+=DT; if(q.t<0) continue; const inps=q.karts.map((k,i)=>k.remote?null:AI.think(q.ais[i],k,q.karts,null,DT,q.t,q.items));
      q.karts.forEach((k,i)=>{ if(k.remote){q.ses.follow(k,q.t,DT);return;} P.stepKart(k,inps[i],DT); if(!k.finished&&k.dist>=T.L*3){k.finished=q.t;q.ses.finish(k);} }); P.interact(q.karts,DT); q.items.step(q.karts,inps,DT); }
    if(q.t>0) q.ses.flush(q.t); for(const k of q.karts){ if(!k.remote) q.hits+=k.ev.filter(e=>e==='spun').length; else for(const e of k.ev) if(e==='spun') q.spins[k.slot]=(q.spins[k.slot]||0)+1; k.ev.length=0; if(k.x!==k.x) q.nan=true; } };
  return q; }
const profile=(name,ri)=>({name,ri,body:'skiff'}), step=(ps,sec)=>{ for(let e=clock+sec;clock<e;){ clock+=1/60; deliver(); ps.forEach(p=>p.frame()); } };
function setup(track,delays,loss) { T.load(track); const h=player('Host',50); h.room.startHost('ABCDE',profile('Host',0),{track,level:1,fill:true}); const ps=[h];
  delays.forEach((d,i)=>{ const p=player('P'+i,-300*i), [a,b]=pair(d,loss); h.room.accept(a); p.room.startJoin(b,profile('P'+i,i+1)); p.link=b; ps.push(p); }); step(ps,3); return ps; }
const grid=h=>{ const f=h.room.players.map(p=>({ri:p.ri,body:p.body,name:p.name,own:p.id,sk:0})); for(let i=f.length;i<12;i++) f.push({ri:i,body:'skiff',own:0,name:'',sk:0}); return f; };

for (const [track,delays,loss] of [['harbor',[.02,.05,.09],.01],['glacier',[.04,.12,.2],.08]]) {
  const ps=setup(track,delays,loss),[h]=ps, clients=ps.slice(1); ok(ps.every(p=>p.room.players.length===4)&&new Set(ps.map(p=>p.room.id)).size===4,track+': four players in the room');
  h.room.start(grid(h)); step(ps,8); const skew=Math.max(...clients.map(p=>Math.abs(p.t-h.t))); ok(skew<.12&&ps.every(p=>p.t>0),'clocks agree to '+(skew*1000).toFixed(0)+' ms with up to '+delays[2]*1000+' ms delay each way');
  ok(ps.every(p=>p.karts.filter(k=>!k.remote).length===(p===h?9:1)),'each player drives one kart, the host the CPUs too');
  let err=[],jerk=0; const end=clock+260; while(clock<end&&!ps.every(p=>p.me.finished)){ const was=clients[0].karts.map(k=>[k.x,k.z,k.net&&k.net.state]); step(ps,1/60);
    clients[0].karts.forEach((k,i)=>{ if(k.remote&&k.state!=='RESPAWN'&&was[i][2]!=='RESPAWN'){ const d=Math.hypot(k.x-was[i][0],k.z-was[i][1]); if(d>4) jerk++; } });
    for(const p of clients) for(const k of p.karts) if(k.remote){ const o=ps.find(q=>!q.karts[k.slot].remote).karts[k.slot]; if(o.state!=='RESPAWN'&&k.state!=='RESPAWN') err.push(Math.hypot(k.x-o.x,k.z-o.z)); } }
  err.sort((a,b)=>a-b); const mid=err[err.length>>1],p95=err[Math.floor(err.length*.95)]; ok(ps.every(p=>p.me.finished),'everyone finishes: '+ps.map(p=>p.me.finished.toFixed(1)).join(', ')); ok(mid<1&&p95<(delays[2]>.1?6:3),'karts are drawn within '+mid.toFixed(2)+' m of the truth (typical), '+p95.toFixed(2)+' m (worst 5%)'); ok(jerk<40,'visible jumps in one frame: '+jerk);
  const before=ps.reduce((a,p)=>a+p.hits,0); step(ps,1); const order=h.karts.slice().sort((a,b)=>(a.finished||1e9)-(b.finished||1e9)||b.dist-a.dist).map(k=>[k.slot,k.finished]);
  ok(clients.every(p=>p.karts.every(k=>Math.abs(k.finished-h.karts[k.slot].finished)<.002)),'finish times match everywhere');
  h.room.finishRace(order); step(ps,1); ok(clients.every(p=>JSON.stringify(p.over.map(q=>q[0]))===JSON.stringify(order.map(q=>q[0]))),'same final order for all'); ok(ps.every(p=>p.room.players.reduce((a,q)=>a+q.pts,0)===h.room.players.reduce((a,q)=>a+q.pts,0)&&p.room.players.some(q=>q.pts>0)),'points shared: '+clients[0].room.players.map(q=>q.name+' '+q.pts).join(', '));
  const truth=ps.reduce((a,p)=>a+p.hits,0), seen=ps.map(p=>p.hits+Object.values(p.spins).reduce((a,b)=>a+b,0)); ok(truth>5&&seen.every(n=>n>=before&&n<=truth),'all '+before+' item hits were seen by all: '+seen); ok(!ps.some(p=>p.nan),'no broken positions');
  ok(ps.every(p=>p.items.ents.length<60),'leftover items '+ps.map(p=>p.items.ents.length));

  h.room.start(grid(h)); step(ps,40); const gone=clients[1], slot=gone.me.slot; gone.link.cut(); step(ps,14); const k=h.karts[slot], d0=k.dist; step(ps,5);
  ok(!k.remote&&k.dist-d0>60&&h.room.players.length===3&&Math.abs(clients[0].karts[slot].dist-k.dist)<12,'a player vanishes mid-race: a CPU takes the kart over and drives on'); ok(!!gone.closed,'the one who dropped is told: '+gone.closed);
  h.room.leave(); step(ps,1); ok(/closed the room/.test(clients[0].closed)&&/closed the room/.test(clients[2].closed),'host leaves: '+clients[0].closed);
}
{ // hostile or broken input
  const ps=setup('harbor',[.02,.02],0),[h,p,q]=ps; h.room.start(grid(h)); step(ps,12); let e=''; const junk=[null,1,'x',[],{},{k:'g'},{k:'me',name:{},ri:-3,body:7},{k:'g',r:h.room.race,t:1,m:[null,[],['use'],['use',p.me.slot,{id:'stone',x:'a'}],['use',p.me.slot,{id:'nope',e:'z',x:1,y:1,z:1,dir:0,v:1,s:1,d:1}],['fin',p.me.slot,'soon'],['ev',p.me.slot,['constructor',{}]],['box',1e9],['box','length'],['pearl',-1],['mar',1,2,3],['mar','m',99,99,'dive',0,0,0,0],['gone',{}],['got','x']]},{k:'hi',v:1}];
  const mine=h.karts[0].slot; try { for(const j of junk){ p.link.send(j); } p.room.game([['fin',mine,1],['use',mine,{}]],1); for(let i=0;i<60;i++){ const b=new Uint8Array(3+Replica.SIZE*3).map(()=>rnd()*256); b[0]=3; b[1]=h.room.race>>8; b[2]=h.room.race; p.link.fast(b.buffer); p.link.fast(b.buffer.slice(0,i%12)); } step(ps,3); } catch(x){ e=x+' '+x.stack.split('\n')[0]; } 
  ok(!e,'junk messages are ignored '+e); ok(!h.karts[mine].finished&&!q.karts[mine].finished,'nobody can finish a race for someone else'); ok(!ps.some(z=>z.nan)&&h.karts.every(k=>Number.isFinite(k.x+k.dist)),'karts stay sane'); ok(h.room.players.every(z=>typeof z.name==='string'&&z.name.length<=14&&z.name),'names stay clean: '+h.room.players.map(z=>z.name));
  for(let i=0;i<12;i++){ const [a,b]=pair(.01,0), z=player('X'+i,0); h.room.accept(a); z.room.startJoin(b,profile('X'+i,2)); ps.push(z); } step(ps,3); ok(h.room.players.length===12&&ps.filter(z=>z.closed==='That room is full').length===3,'the thirteenth player is turned away: '+h.room.players.length+' in, '+ps.filter(z=>z.closed).length+' refused');
}
print(bad?bad+' FAILED':'NET PASSED');
