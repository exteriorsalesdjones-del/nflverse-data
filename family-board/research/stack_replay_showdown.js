// Showdown: Upside style lineups with and without the captain stack (receiver/TE captain + his QB), real points.
const fs=require("fs"),path=require("path"),ROOT=process.env.ROOT,D=require(path.join(ROOT,"artifact","dfs.js"));
const model=JSON.parse(fs.readFileSync(path.join(ROOT,"refresh","dfs_model.json"),"utf8")),M={dist:model.dist,corr:model.corr};
const arc=JSON.parse(fs.readFileSync(process.argv[2],"utf8")),rl=D.rules("dk:showdown"),N=10;
(async()=>{const tot={off:[0,0,0],on:[0,0,0]};let n=0;const rows=[];
for(const key of Object.keys(arc.slates)){const a=D.archiveSlate(arc,key);if(!a||!a.final||a.slate.format!=="showdown"&&arc.slates[key].format!=="showdown")continue;
 const pool=D.buildPool(a.slate,{model:M,players:{},dst:{},k:{}},{source:"upload",uploaded:{rows:a.rows}});
 const P=pool.players.filter(p=>!/OUT|IR/.test(p.status||"")),best=D.bestShowdown(P,P.map(p=>a.act[p.id]||0),rl.cap,1.5);
 const out={};
 for(const mode of ["off","on"]){const sp=D.styleSpecs("upside",N,mode==="on"?{upside:{cstack:true}}:{});const sc=[];
  for(const seed of [11,23]){const res=await D.generate(pool,M,{rules:rl,contest:{kind:"tournament",field:2000,fee:5,maxPerUser:20},plan:Array(N).fill("ceiling"),specs:sp.specs,risk:sp.risk,sims:600,seed});
   if(res.error){console.log(key,mode,res.error);continue;}res.lineups.forEach(l=>sc.push(D.realScore(l,a.act)));}
  if(!sc.length)continue;const avg=sc.reduce((s,x)=>s+x,0)/sc.length,mx=Math.max(...sc);out[mode]=[avg,mx,sc.filter(x=>x>=0.8*best).length/sc.length];}
 if(!out.off||!out.on)continue;n++;for(const m of ["off","on"]){tot[m][0]+=out[m][0]/best;tot[m][1]+=out[m][1]/best;tot[m][2]+=out[m][2];}
 rows.push({key,label:a.label,best,off:out.off,on:out.on});
 console.log(a.label,"best",best.toFixed(1),"| off",out.off.map(x=>x.toFixed(2)).join(" "),"| on",out.on.map(x=>x.toFixed(2)).join(" "));}
for(const m of ["off","on"])console.log(m,"slates",n,"avg % of best",(100*tot[m][0]/n).toFixed(1),"top %",(100*tot[m][1]/n).toFixed(1),"share within 80%",(100*tot[m][2]/n).toFixed(1));
fs.writeFileSync(process.argv[3],JSON.stringify(rows));})().catch(e=>{console.error(e);process.exit(1);});
