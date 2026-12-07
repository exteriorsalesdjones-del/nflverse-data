// Player limits on real results (Dec 7 2026). Rebuilds past DraftKings Showdown slates from the app's pregame
// projections (archive), once with the builder's own limits and once with player limits on top, and scores every
// lineup with real DraftKings points. usage: ROOT=<src> ARC=<dfs_archive.json> node exposure_replay.js
const fs=require("fs"),path=require("path"),ROOT=process.env.ROOT,D=require(path.join(ROOT,"artifact","dfs.js"));
const model=JSON.parse(fs.readFileSync(path.join(ROOT,"refresh","dfs_model.json"),"utf8")),M={dist:model.dist,corr:model.corr};
const arc=JSON.parse(fs.readFileSync(process.env.ARC,"utf8"));const rl=D.rules("dk:showdown");
const contest={kind:"tournament",field:20000,fee:5,prizes:85000,maxPerUser:20};
const CASES=process.env.CASES?JSON.parse(process.env.CASES):[["10 lineups, builder only",10,undefined],["10 lineups, 40% and same captain at most 2",10,{pct:0.4,cpt:2}],["10 lineups, 30% and a different captain each",10,{pct:0.3,cpt:1}],
  ["20 lineups, builder only",20,undefined],["20 lineups, 40% and same captain at most 3",20,{pct:0.4,cpt:3}]];
(async()=>{const T={};CASES.forEach(([nm])=>T[nm]={n:0,best:0,avg:0,hit85:0,maxExp:0,caps:0,anyTop:0,made:0,nl:0});
for(const key of Object.keys(arc.slates)){const a=D.archiveSlate(arc,key);if(!a||!a.final||a.slate.key!=="dk:showdown")continue;
 const pool=D.buildPool(a.slate,{model:M,players:{},dst:{},k:{}},{source:"upload",uploaded:{rows:a.rows}});
 const P=pool.players.filter(p=>!/OUT|IR/.test(p.status||"")),best=D.bestShowdown(P,P.map(p=>a.act[p.id]||0),rl.cap,1.5);
 const row=[];
 for(const [nm,n,lim] of CASES){const plan=Array.from({length:n},(_,i)=>i%5===4?"balanced":"aggressive");
  const r=await D.generate(pool,M,{rules:rl,contest,locks:[],exclude:{},existing:[],sims:1000,reportSims:1500,single:{oneRb:true,noDstVsQb:false},plan,limits:lim});
  if(r.error){row.push(nm+" ERR");continue;}const L=r.lineups,sc=L.map(l=>D.realScore(l,a.act)),mx=Math.max(...sc),av=sc.reduce((s,x)=>s+x,0)/sc.length,e={},c={};
  L.forEach(l=>l.slots.forEach((x,i)=>{e[x.player.id]=(e[x.player.id]||0)+1;if(!i)c[x.player.id]=1;}));
  const t=T[nm];t.n++;t.best+=mx/best;t.avg+=av/best;t.hit85+=sc.some(x=>x>=0.85*best)?1:0;t.maxExp+=Math.max(...Object.values(e))/L.length;t.caps+=Object.keys(c).length;t.anyTop+=r.set.anyTop;t.made+=L.length;t.nl+=n;
  row.push(`${(100*mx/best).toFixed(0)}/${(100*av/best).toFixed(0)}`);}
 console.log(a.week,a.label,"best",best.toFixed(1),"|",row.join(" | "));}
const out={};for(const [nm] of CASES){const t=T[nm];out[nm]={slates:t.n,bestPct:+(100*t.best/t.n).toFixed(1),avgPct:+(100*t.avg/t.n).toFixed(1),slatesWithOne85:t.hit85,mostUsedPlayerShare:+(100*t.maxExp/t.n).toFixed(1),captains:+(t.caps/t.n).toFixed(1),simAnyTop1:+(100*t.anyTop/t.n).toFixed(1),lineupsMade:t.made,lineupsAsked:t.nl};console.log(nm,JSON.stringify(out[nm]));}
fs.writeFileSync(path.join(__dirname,process.env.OUT||"exposure_results.json"),JSON.stringify({date:"2026-12-07",archive:"24 DraftKings Showdown slates, 2026 Weeks 12-14",contest,results:out},null,1));})();
