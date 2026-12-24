// Headless checks: jsc js/tracks.js js/track.js js/physics.js js/items.js js/ai.js test/sim.js
const T = Track, P = Phys, DT = 1/120;
let bad = 0;
const ok = (c, m) => { print((c ? 'ok    ' : 'FAIL  ') + m); if (!c) bad++; };
let maxStep = 0; for (let i=0;i<T.N;i++) maxStep = Math.max(maxStep, Math.abs(Math.hypot(T.x[i+1]-T.x[i],T.z[i+1]-T.z[i])-T.ds));
ok(maxStep < 0.1, 'loop closes evenly, L=' + T.L.toFixed(0) + ' m, worst sample stretch ' + maxStep.toFixed(3));
ok(T.segs.every(g => g.length > 10), 'all segments positive: ' + T.segs.map(g=>g.id+':'+g.length.toFixed(0)).join(' '));
let minR = 1e9; for (let i=0;i<T.N;i++) minR = Math.min(minR, 1/Math.abs(T.k[i]||1e-9)); ok(minR > 20, 'tightest radius ' + minR.toFixed(1));
let near = 1e9; for (let i=0;i<T.N;i++) for (let j=i+40;j<T.N;j++) if (T.N-(j-i)>40) near=Math.min(near,Math.hypot(T.x[i]-T.x[j],T.z[i]-T.z[j])); ok(near > 32, 'closest separate stretches ' + near.toFixed(1) + ' m');
T.rails.forEach(r => print('      rail ' + r.name + ' len ' + r.len + ' s ' + r.s0.toFixed(0) + '-' + r.s1.toFixed(0)));

// Races of twelve CPUs
for (let race = 0; race < 3; race++) {
  const ks = P.RACERS.slice(0,12).map((r,i) => P.makeKart(r,i)), items = Items.create(), ais = ks.map((k,i) => AI.makeAI(0.3+0.06*i, i+1+race*20));
  let t = 0, laps = ks.map(()=>[]), last = ks.map(()=>0), nan = false, stuck = 0;
  while (t < 240 && ks.some(k => k.dist < T.L*3)) {
    const inps = ks.map((k,i) => AI.think(ais[i],k,ks,null,DT,t,items));
    ks.forEach((k,i) => { P.stepKart(k, inps[i], DT); k.ev.length=0; if (!(k.x===k.x&&k.y===k.y&&k.speed===k.speed)) nan=true;
      const l=Math.floor(k.dist/T.L); if (l>laps[i].length && l>0) { laps[i].push(t-last[i]); last[i]=t; } });
    P.interact(ks, DT); items.step(ks, inps, DT); t += DT;
  }
  ok(!nan && ks.every(k=>k.dist>=T.L*3), 'race '+race+' finished in '+t.toFixed(0)+' s');
  ks.forEach((k,i)=>print('      '+k.racer.name.padEnd(7)+laps[i].map(x=>x.toFixed(1)).join(' ')+'  '+JSON.stringify(k.stats)));
}

// Scripted player checks
let nextSlot = 0;
const put = (s,d,v) => { const k=P.makeKart(P.RACERS[2],0), p=T.pos(s,d); k.x=p.x;k.y=p.y;k.z=p.z;k.dir=T.headAt(s);k.loc=T.locate(k.x,k.z);k.speed=v;k.dist=k.loc.s; k.slot=nextSlot++; return k; };
const run = (k,f,sec,stop) => { let t=0; while(t<sec){ P.stepKart(k,Object.assign({steer:0,gas:1,brake:0,drift:false},f(t,k)),DT); t+=DT; if(stop&&stop(k))break; } return t; };
// Steers towards track offset d; while drifting it modulates the drift instead.
const aim = (k,d) => { const p=T.pos(k.loc.s+16,d), e=KU.wrapA(Math.atan2(p.z-k.z,p.x-k.x)-k.dir); return k.driftDir ? P.driftWheel(e*3.4*k.driftDir)*k.driftDir : KU.clamp(e*4,-1,1); };
let k = put(5,0,0); let t = run(k,()=>({}),6,k=>k.speed>27); ok(t<4, '0 to 27 m/s in '+t.toFixed(2)+' s'); 
k = put(5,0,31); run(k,()=>({}),1); print('      cruise '+k.speed.toFixed(1)+' m/s');
k = put(T.at('turn1',0),0,31); t=run(k,(t,k)=>({drift:t>0.05,steer:k.driftDir?aim(k,2):0.8}),3.2,k=>k.tier>=2||!k.driftDir&&k.stats.drift); ok(k.tier===2,'drift through turn 1 reaches tier 2 in '+t.toFixed(2)+' s, d='+k.loc.d.toFixed(1)); 
run(k,()=>({}),0.05); ok(k.boostT>1.1,'release pays out '+k.boostT.toFixed(2)+' s boost'); run(k,()=>({}),0.4); print('      boosted speed '+k.speed.toFixed(1));
k = put(10,0,30); let top=0; run(k,t=>({drift:t<1.3}),2.6,k=>{top=Math.max(top,k.y-T.base(k.loc.s,k.loc.d));return false;}); ok(top>1.8,'charge jump height '+top.toFixed(2)+' m');
const before=s=>{const q=s-25;return q>T.gap.s0-20&&q<T.gap.s1+2?T.gap.s1+2:q;};
T.rails.forEach(r=>{ const k=put(before(r.s0),r.d0,31); run(k,()=>({steer:aim(k,r.d0)}),12,k=>k.stats.rail||KU.wrapA((k.loc.s-r.s0)/T.L*KU.TAU)>0.1); const got=!!k.stats.rail; t=run(k,()=>({}),12,k=>k.state==='GROUND'||k.state==='RESPAWN'); ok(got&&k.state==='GROUND','drive onto '+r.name+', lands '+k.state+' d='+k.loc.d.toFixed(1)+' boost '+k.boostT.toFixed(2)); });
T.walls.forEach((q,i)=>{ const k=put(q.s0+8,q.side*(T.halfW(q.s0+8)-3),31); k.dir+=q.side*0.2; run(k,(t)=>({drift:t>0.12&&t<0.2,steer:q.side*0.5}),2,k=>k.stats.wall); const got=!!k.stats.wall; let hi=0; t=run(k,(t)=>({steer:q.side*(t<1?0.6:0)}),12,k=>{hi=Math.max(hi,k.wallH);return k.state!=='WALL';}); ok(got&&t>1.5,'wall '+i+' ride lasted '+t.toFixed(2)+' s, up to '+hi.toFixed(1)+' m'); run(k,()=>({}),3,k=>k.state==='GROUND'); ok(k.state==='GROUND','wall '+i+' returns to road'); });
k = put(T.gap.s0-34,0,28); run(k,()=>({steer:aim(k,0)}),5,k=>k.loc.s>T.gap.s1+12); ok(!k.stats.fall,'clears the gap without boost pads, y-off '+(k.y-T.base(k.loc.s,k.loc.d)).toFixed(2)); 
k = put(T.gap.s0+8,0,6); run(k,t=>({gas:0}),6,k=>k.stats.fall); run(k,()=>({}),3); ok(k.stats.fall===1&&k.state==='GROUND','slow kart recovers after falling, stats '+JSON.stringify(k.stats));
// Move-by-move handling checks
const jumpRun = hold => { const k = put(10,0,30); let paid=0; run(k,t=>({drift:t<hold}),2.6,k=>{paid=Math.max(paid,k.stats.jump&&k.state==='GROUND'?k.boostT:0);return false;}); return paid; };
{ const go=h=>{ const k=put(10,0,30); run(k,t=>({drift:t<h}),1.5); return k.stats.jump||0; }; ok(!go(.1)&&!go(.5)&&go(.75)===1,'a charge jump needs a charge: letting go at 0.1 or 0.5 s does nothing, 0.75 s jumps'); }
{ const s=jumpRun(0.7), l=jumpRun(1.3); ok(s<.1&&l>.3,'longer charge gives a longer landing boost: '+s.toFixed(2)+' s, '+l.toFixed(2)+' s'); }
{ const turn = c => { const k=put(10,0,30), d0=k.dir; run(k,t=>({drift:c,steer:t>0.75?1:0}),1.15); return [k.dir-d0,k.driftDir]; }, a=turn(false), b=turn(true); ok(b[1]===0&&b[0]>0.03&&b[0]<a[0]*0.7,'steering while charging is reduced and does not drift: '+b[0].toFixed(2)+' vs '+a[0].toFixed(2)+' rad'); }
{ const k=put(10,0,30); run(k,t=>({drift:true,steer:t>0.02?1:0}),0.8); ok(k.driftDir===1,'steering straight after the hop drifts'); }
T.walls.forEach((q,i)=>{ const s=q.s0+10, k=put(s,q.side*(T.halfW(s)-5.5),31); run(k,t=>({drift:t<0.7,steer:t>0.62?q.side:0}),2,k=>k.stats.wall); const got=!!k.stats.wall; run(k,()=>({}),1.35,k=>k.state!=='WALL'); const tier=k.tier; const was=k.state; run(k,()=>({drift:true}),0.05); let paid=0; run(k,()=>({}),2,k=>{paid=k.boostT;return k.state==='GROUND';}); ok(got&&was==='WALL'&&tier===2&&paid>1.2,'charge jump onto wall '+i+', tier '+tier+' after 1.35 s, leap pays '+paid.toFixed(2)+' s'); });
T.rails.forEach(r=>{ const go = tap => { const k=put(before(r.s0),r.d0,31); run(k,()=>({steer:aim(k,r.d0)}),4,k=>k.stats.rail); let paid=0,tier=0,left=0; run(k,()=>{ if(k.state==='RAIL')tier=k.tier; else left+=DT; return {drift:tap&&left>0.06&&left<0.12}; },8,k=>{paid=k.boostT;return left>0&&k.state==='GROUND';}); return [tier,paid]; }, a=go(true), b=go(false); ok(a[0]>=2&&a[1]>1.2&&b[1]<0.1,r.name+': tier '+a[0]+', trick pays '+a[1].toFixed(2)+' s, no trick pays '+b[1].toFixed(2)+' s'); });
{ const k=put(T.gap.s0-30,0,31); let paid=0; run(k,(t,k)=>({drift:k.loc.s>T.gap.s0-6&&k.loc.s<T.gap.s0-2}),4,k=>{paid=k.boostT;return k.loc.s>T.gap.s1&&k.state==='GROUND';}); ok(k.stats.trick===1&&!k.stats.hop&&paid>0.8,'pressing just before the lip tricks, pays '+paid.toFixed(2)+' s'); }
{ const k=put(5,0,31); let on=0,n=0; run(k,t=>({drift:(t%1.15)<0.7||((t%1.15)>0.8&&(t%1.15)<0.86)}),4,k=>{n++;on+=k.boostT>0?1:0;return false;}); ok(k.stats.jump>=3&&!k.stats.trick&&on/n<0.45,k.stats.jump+' tiny jumps cannot be spammed for boost: boosted '+(100*on/n).toFixed(0)+'% of the time'); }
{ const t = st => { const k=put(10,0,31); k.driftDir=1; k.held=true; const d0=k.dir; run(k,()=>({drift:true,steer:st}),0.5); return [(k.dir-d0)/0.5,k.charge]; }, o=t(-1), n=t(0), i=t(1); ok(i[0]>n[0]&&n[0]>o[0]&&o[0]<0.02&&i[0]>n[0]*2&&i[1]>n[1]&&n[1]>o[1],'drift turn out/neutral/in '+[o,n,i].map(v=>v[0].toFixed(2)).join('/')+' rad/s, tighter charges faster'); }

// Items: one check each
const duel = (id, gap, sec, o) => { o = o || {}; const a = put(12,0,28), b = put(12+gap,o.d||0,o.vb==null?28:o.vb), items = Items.create(), ks=[a,b]; Items.give(a,id); if (o.shield) b.bubbleT = 9;
  const inA = Object.assign({steer:0,gas:1,brake:0,drift:false,use:true},o.inp||{}); let t=0, top=0; while(t<sec){ [a,b].forEach((k,i)=>P.stepKart(k,i?{steer:0,gas:o.vb===0?0:1,brake:0,drift:false}:inA,DT)); P.interact(ks,DT); items.step(ks,[inA,{}],DT); top=Math.max(top,a.speed); t+=DT; } return {a,b,items,top}; };
let r = duel('stone',18,1.5); ok(r.b.stats.spun===1 && r.a.stats.gotcha===1 && !r.a.item,'stone hits the kart ahead');
r = duel('stone',-16,1.5,{inp:{use:false,alt:true}}); ok(r.b.stats.spun===1,'stone thrown backwards hits the kart behind');
r = duel('gull',60,5,{d:4}); ok(r.b.stats.spun===1 && r.b.stats.squawk===1,'gull catches a kart 60 m ahead');
r = duel('gull',60,5,{shield:true}); ok(!r.b.stats.spun && r.b.stats.pop===1,'bubble blocks the gull');
r = duel('kelp',-14,1.5); ok(r.b.stats.spun===1 && !r.a.stats.spun,'kelp slick spins the kart behind, not the owner');
r = duel('horn',7,0.3,{d:3}); ok(r.b.stats.spun===1 && !r.a.stats.spun,'foghorn hits a kart 7 m away');
r = duel('horn',30,0.3); ok(!r.b.stats.spun,'foghorn misses at 30 m');
r = duel('torpedo',12,3,{vb:12}); ok(r.b.stats.spun>=1 && r.top>45,'torpedo bowls a kart over, top '+r.top.toFixed(1)+' m/s');
{ let bad2=0,min=1e9; for (let q=0;q<12;q++){ const k=put(T.L*q/12+3,q%2?6:-6,20), items=Items.create(); Items.give(k,'torpedo'); const d0=k.dist; let t=0; while(t<7){ P.stepKart(k,{steer:1,gas:0,brake:0,drift:false},DT); if(t<4.8){items.step([k],[{use:true}],DT); min=Math.min(min,t>4.6?k.dist-d0:1e9);} t+=DT; } if(k.stats.fall) bad2++; } ok(min>170&&bad2<=1,'torpedo steers itself from 12 places: at least '+min.toFixed(0)+' m in 4.6 s, falls afterwards with the wheel held hard over: '+bad2); }
r = duel('gull',-20,1.5,{inp:{use:false,alt:true}}); ok(r.b.stats.spun===1,'gull thrown backwards hits a kart straight behind');
r = duel('gull',-20,1.5,{d:5,inp:{use:false,alt:true}}); ok(!r.b.stats.spun&&!r.b.stats.squawk,'gull thrown backwards does not home');
{ const a=put(12,0,28), items=Items.create(); Items.give(a,'kelp'); let t=0,land=null; while(t<2){ P.stepKart(a,{steer:0,gas:0,brake:1,drift:false},DT); items.step([a],[{alt:true}],DT); const e=items.ents.find(e=>e.type==='kelp'); if(e&&!land) land=e.s; t+=DT; } const e=items.ents[0]; ok(land>28&&e&&e.s===land,'kelp lobbed forward lands '+(land-12).toFixed(0)+' m ahead and stays'); }
{ const shot = (guard,n) => { const a=put(12,0,28), b=put(30,0,28), items=Items.create(), ks=[a,b]; Items.give(a,guard==='back'?'gull':'stone'); if(n) Items.give(b,'kelp',n); let t=0; while(t<1.5){ ks.forEach(k=>P.stepKart(k,{steer:0,gas:1,brake:0,drift:false},DT)); items.step(ks,[{use:true},{}],DT); t+=DT; } return b; };
  const n=shot('',0), b1=shot('',1), b3=shot('back',3); ok(n.stats.spun===1&&!b1.stats.spun&&b1.stats.blocked===1&&!b1.item&&!b3.stats.spun&&b3.itemN===2,'a trailing item blocks a stone; a trailing trio blocks a gull and drops to 2'); }
{ const hunt = (dodge,bub) => { const a=put(12,0,28), b=put(160,0,28), items=Items.create(), ks=[b,a]; Items.give(a,'marlin'); if(dodge) Items.give(b,'tailwind'); if(bub) b.bubbleT=60; let t=0,turn=0,pa=null,dive=0,stun=0; while(t<9){ ks.forEach(k=>P.stepKart(k,{steer:aim(k,0),gas:1,brake:0,drift:false},DT)); const m=items.hunting(b); if(m&&m.phase==='circle'){ const an=Math.atan2(m.z-b.z,m.x-b.x); if(pa!=null) turn+=KU.wrapA(an-pa); pa=an; } if(m&&m.phase==='dive') dive+=DT;
    items.step(ks,[{use:dodge&&dive>0.15},{use:true}],DT); if(b.spinT>0) stun+=DT; t+=DT; } return {b,turn:turn/KU.TAU,stun}; };
  const h=hunt(false), d=hunt(true), p=hunt(false,true); ok(h.b.stats.spun===1&&h.stun>2&&h.turn>2.4,'marlin circles 1st '+h.turn.toFixed(1)+' times, stuns for '+h.stun.toFixed(1)+' s'); ok(!d.b.stats.spun&&d.b.stats.dodged===1,'a Tailwind during the dive dodges it'); ok(p.b.stats.spun===1,'a bubble does not stop it'); }
{ const off = tail => { const g=T.byId.climb, k=put(g.s0+30,T.halfW(g.s0+30)+2,30); if(tail) P.boost(k,1.25,'tail'); let t=0; while(t<1.1){ P.stepKart(k,{steer:aim(k,11),gas:1,brake:0,drift:false},DT); t+=DT; } return [k.speed,k.offroad]; }, a=off(false), b=off(true); ok(a[1]&&b[1]&&a[0]<17&&b[0]>36,'sand slows you to '+a[0].toFixed(0)+' m/s, a Tailwind keeps '+b[0].toFixed(0)); }
ok(T.sand.every(q=>T.isOff(q.s,q.d)&&!T.isOff(q.s,q.d<0?2:-2)),'sand on the road counts as offroad, with a clear lane beside it');
r = duel('tailwind',200,1); ok(r.top>38,'tailwind boosts to '+r.top.toFixed(1)+' m/s');
{ const a = put(T.at('front',0.3)-12,1.5,28), items=Items.create(); let t=0; while(t<2){ P.stepKart(a,{steer:0,gas:1,brake:0,drift:false},DT); items.step([a],[{}],DT); t+=DT; } ok((a.stats.smash||0)+(a.stats.smash2||0)===1&&!!a.item,'float gives an item: '+a.item); }
{ const seen = p => { const n={}; for (let i=0;i<3000;i++){ const q=Items.draw(p,Math.random), id=q.id+(q.n>1?q.n:''); n[id]=1; } return Object.keys(n); }, by=[1,2,3,4,5,6,7,8].map(seen), at=id=>by.map((l,i)=>l.includes(id)?i+1:0).filter(Boolean).join('');
  ok(by[0].sort().join()==='kelp,stone','1st place draws only: '+by[0].join(', ')); ok(at('tailwind')==='2345'&&at('tailwind3')==='678','Tailwind in '+at('tailwind')+', triple in '+at('tailwind3')); ok(at('torpedo')==='678','torpedo in '+at('torpedo'));
  ok(['marlin','stone3','gull3','kelp3'].every(q=>at(q)==='3456'),'marlin and triple attacks in '+at('marlin')); }
// Boosts: which ones there are, and what sand does to them
{ const flat=kind=>{ const k=put(12,-3,31); P.boost(k,1.2,kind); run(k,()=>({}),.6); return k.speed; }, sand=kind=>{ const g=T.byId.climb, k=put(g.s0+30,T.halfW(g.s0+30)+2,30); if(kind) P.boost(k,1.25,kind); run(k,()=>({steer:aim(k,11)}),1.1); return k.speed; };
  const mine=['drift1','drift2','drift3','trick','jump'], sure=['pad','tail'], v=mine.map(flat), w=sure.map(flat); ok(v.every(x=>x>32.5)&&Math.max(...v)<Math.min(...w)-3,'drift, trick and jump boosts reach '+v.map(x=>x.toFixed(0))+' m/s, panels and Tailwinds '+w.map(x=>x.toFixed(0)));
  const a=[null,...mine,'draft','start','torp'].map(sand), b=sure.map(sand); ok(a.every(x=>x<15)&&b.every(x=>x>36),'only panels and Tailwinds hold speed in sand: '+a.map(x=>x.toFixed(0))+' against '+b.map(x=>x.toFixed(0)));
  const k=put(12,-3,31); P.boost(k,.3,'pad'); P.boost(k,2,'drift3'); k.offroad=true; run(k,()=>({}),.5); ok(k.sureT===0&&k.boostT>1,'a drift boost cannot stretch a panel'); }
{ const avg=f=>{ const k=put(8,0,31); let t=0,m=0; while(t<16){ const x=k.x,z=k.z; P.stepKart(k,Object.assign({steer:aim(k,0),gas:1,brake:0,drift:false},f(t)),DT); m+=Math.hypot(k.x-x,k.z-z); t+=DT; if(k.loc.s>80){ const h=k.y-T.base(k.loc.s,k.loc.d),p=T.pos(8,k.loc.d); k.x=p.x; k.z=p.z; k.y=p.y+h; k.loc=T.locate(k.x,k.z); } } return m/16; }, plain=avg(()=>({})); let best=-99,at='';
  for(let h=.05;h<1.5;h+=.09) for(let g=.06;g<1.2;g+=.14){ const q=100*(avg(t=>({drift:(t%(h+g))<h}))/plain-1); if(q>best){best=q;at=h.toFixed(2)+'/'+g.toFixed(2);} } ok(best<0,'no rhythm of jumps beats driving: the best is '+best.toFixed(2)+'% ('+at+')');
  const c=put(8,0,31); run(c,()=>({drift:true}),1.1); ok(c.speed<28,'holding a charge slows you to '+c.speed.toFixed(1)+' m/s'); }
// Two item slots
{ const a=put(12,0,28), items=Items.create(()=>.5), b=items.boxes[0]; items.boxes.length=1; Object.assign(b,{two:true,x:a.x,y:a.y+.6,z:a.z}); const go=(n,inp)=>{ for(let i=0;i<n;i++) items.step([a],[inp||{}],DT); };
  go(1); ok(a.itemRoll>0&&a.roll2>0,'a double float fills both slots'); go(200); const one=a.item, two=a.item2; ok(!!one&&!!two,'holding '+one+' and '+two); b.t=0; b.two=true; go(200); ok(a.item===one&&a.item2===two,'a third item is not picked up');
  a.itemN=1; const n2=a.item2N; go(1,{use:true}); ok(a.item===two&&a.itemN===n2&&!a.item2,'using one moves the other up'); go(5,{use:true}); ok(a.item===two&&a.itemN===n2,'holding the button does not use both'); b.t=0; b.two=false; go(200); ok(!!a.item2&&a.item===two,'a single float fills the free slot'); }
print(bad ? bad+' FAILED' : 'ALL PASSED');
