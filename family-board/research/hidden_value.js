// Hidden value backtest, step 1: ROOT=<src> node research/hidden_value.js <dfs_archive.json> > hv_rows.json (N sims, default 1000). Step 2: python3 research/hidden_value.py hv_rows.json
const fs=require("fs"),path=require("path"),ROOT=process.env.ROOT,D=require(path.join(ROOT,"artifact","dfs.js"));
const model=JSON.parse(fs.readFileSync(path.join(ROOT,"refresh","dfs_model.json"),"utf8")),M={dist:model.dist,corr:model.corr};
const arc=JSON.parse(fs.readFileSync(process.argv[2],"utf8")),rl=D.rules("dk:showdown"),N=+(process.env.N||1000);
(async()=>{const all=[];let slates=0,t0=Date.now();
for(const key of Object.keys(arc.slates)){const a=D.archiveSlate(arc,key);if(!a||!a.final)continue;slates++;
 const pool=D.buildPool(a.slate,{model:M,players:{},dst:{},k:{}},{source:"upload",uploaded:{rows:a.rows}});
 const h=await D.hiddenValue(pool,M,rl,{sims:N,minP4:0});if(h.error){console.log(key,h.error);continue;}
 h.rows.forEach(r=>{const act=a.act[r.id]||0;all.push({slate:key,week:a.week,label:a.label,name:r.name,pos:r.pos,sal:r.salary,share:r.share,p4:r.x[2],p3:r.x[1],ceilK:r.ceilK,proj:r.proj,role:r.role,out:r.out,act,hit4:act>=4*r.salary/1000,hit3:act>=3*r.salary/1000,hit5:act>=5*r.salary/1000});});
 if(slates===1)console.log("first slate secs",(Date.now()-t0)/1000,"drift",h.drift.toFixed(3));}
fs.writeFileSync(process.argv[3],JSON.stringify(all));console.log("slates",slates,"rows",all.length,"secs",(Date.now()-t0)/1000);})();
