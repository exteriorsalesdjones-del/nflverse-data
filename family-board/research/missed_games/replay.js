const fs=require("fs"),path=require("path"),ROOT=process.env.ROOT,D=require(path.join(ROOT,"artifact","dfs.js"));
const model=JSON.parse(fs.readFileSync(path.join(ROOT,"refresh","dfs_model.json"),"utf8")),M={dist:model.dist,corr:model.corr};
const arc=JSON.parse(fs.readFileSync(process.env.ARC,"utf8")),FL=JSON.parse(fs.readFileSync(path.join(__dirname,"flagged_1213.json"),"utf8"));
const nm=(s)=>String(s).toLowerCase().replace(/ jr| sr| iii| ii/g,"").replace(/[^a-z]/g,"");
const rl=D.rules("dk:showdown"),fmt=process.argv[2]||"showdown";
(async()=>{let n=0;const tot={off:[0,0],on:[0,0]};
for(const key of Object.keys(arc.slates)){const a=D.archiveSlate(arc,key);if(!a||!a.final)continue;const R=fmt==="showdown"?rl:D.rules(a.slate.key);if(!!R.single!==(fmt==="showdown"))continue;
 const fl=new Set((FL[+String(a.week).split("-")[1]]||[]).map(x=>x[0]));
 const hit=a.rows.filter(r=>fl.has(nm(r.name)+"|"+r.team)&&!/O|IR/.test(r.status||"")&&r.proj>0);
 if(!hit.length)continue;n++;const act=a.act,out={};
 for(const mode of ["off","on"]){const rows=mode==="on"?a.rows.map(r=>hit.includes(r)?{...r,proj:0,floor:0,ceil:0}:r):a.rows;
  const pool=D.buildPool(a.slate,{model:M,players:{},dst:{},k:{}},{source:"upload",uploaded:{rows}});
  const P=pool.players.filter(p=>!/OUT|IR/.test(p.status||"")),best=R.single?D.bestShowdown(P,P.map(p=>act[p.id]||0),R.cap,1.5):null;
  const sc=[],ex={};let used=0,tl=0;for(const seed of [11,23]){const res=await D.generate(pool,M,{rules:R,contest:{kind:"tournament",field:2000,fee:5,maxPerUser:20},exclude:mode==="on"?Object.fromEntries(pool.players.filter(p=>hit.some(h=>h.name===p.name&&h.team===p.team)).map(p=>[p.id,1])):{},plan:Array(5).fill("aggressive").concat(Array(5).fill("ceiling")),sims:600,seed});
   if(res.error){console.log(res.error);continue;}res.lineups.forEach(l=>{tl++;if(l.slots.some(x=>hit.some(h=>h.name===x.player.name&&h.team===x.player.team)))used++;sc.push(D.realScore(l,act));});}
  const avg=sc.reduce((s,x)=>s+x,0)/sc.length,mx=Math.max(...sc);out[mode]={avg,mx,best,used:used/tl};
  if(best){tot[mode][0]+=avg/best;tot[mode][1]+=mx/best;}else{tot[mode][0]+=avg;tot[mode][1]+=mx;}}
 console.log(a.week,a.label,"dropped:",hit.map(h=>h.name+" "+h.proj.toFixed(1)+"->"+(act[a.slate.players.find(p=>p.name===h.name)?.id]||0)).join(", "),"| in lineups now",(100*out.off.used).toFixed(0)+"%","| off avg",out.off.avg.toFixed(1),"top",out.off.mx.toFixed(1),"| on avg",out.on.avg.toFixed(1),"top",out.on.mx.toFixed(1),out.off.best?"best "+out.off.best.toFixed(1):"");}
for(const m of ["off","on"])console.log(m,"slates",n,"avg",(tot[m][0]/n).toFixed(3),"top",(tot[m][1]/n).toFixed(3));})();
