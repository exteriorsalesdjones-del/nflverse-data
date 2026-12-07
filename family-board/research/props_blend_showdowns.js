// Builder check for prop lines in projections (Dec 7 2026): every archived Showdown with 4+ players changed, 20 lineups (2 seeds x 5 aggressive + 5 ceiling) with and without the blend, scored with real points.
// ROOT=src W=0.5 node research/props_blend_showdowns.js data/dfs_archive.json research/props_blend_rows.json   (rows from research/props_blend.py). Dec 7: avg 68.1% -> 69.2% of best possible (W=1: 69.4%), better in 14 of 22.
const fs=require("fs"),path=require("path"),ROOT=process.env.ROOT,D=require(path.join(ROOT,"artifact","dfs.js"));
const model=JSON.parse(fs.readFileSync(path.join(ROOT,"refresh","dfs_model.json"),"utf8")),M={dist:model.dist,corr:model.corr};
const arc=JSON.parse(fs.readFileSync(process.argv[2],"utf8")), BT=JSON.parse(fs.readFileSync(process.argv[3],"utf8"));
const W=+(process.env.W||0.5), delta={};
for(const wk in BT){const P=arc.weeks[wk].players;for(const r of BT[wk]){const p=P[r[0]];delta[D.normName(p[0])+"|"+p[1]]=r[3]+r[4];}}
const rl=D.rules("dk:showdown");
(async()=>{const tot={off:[0,0,0,0],on:[0,0,0,0]};let n=0;
for(const key of Object.keys(arc.slates)){const a=D.archiveSlate(arc,key);if(!a||!a.final)continue;
 const act=a.act;const P0=a.slate.players;
 let changed=0;const rowsOn=a.rows.map(r=>{const d=delta[D.normName(r.name)+"|"+r.team];if(d===undefined||r.pos==="DST")return r;changed++;const np=Math.max(0,r.proj+W*d),f=r.proj>0?np/r.proj:1;return {...r,proj:np,floor:r.floor*f,ceil:r.ceil*f};});
 if(changed<4)continue;n++;
 const out={};
 for(const mode of ["off","on"]){const rows=mode==="on"?rowsOn:a.rows;
  const pool=D.buildPool(a.slate,{model:M,players:{},dst:{},k:{}},{source:"upload",uploaded:{rows}});
  const P=pool.players.filter(p=>!/OUT|IR/.test(p.status||"")),best=D.bestShowdown(P,P.map(p=>act[p.id]||0),rl.cap,1.5);
  const sc=[];for(const seed of [11,23]){const res=await D.generate(pool,M,{rules:rl,contest:{kind:"tournament",field:2000,fee:5,maxPerUser:20},plan:Array(5).fill("aggressive").concat(Array(5).fill("ceiling")),sims:600,seed});
   if(res.error)continue;res.lineups.forEach(l=>sc.push(D.realScore(l,act)));}
  const avg=sc.reduce((s,x)=>s+x,0)/sc.length,mx=Math.max(...sc);out[mode]=[avg,mx,best,sc.filter(x=>x>=0.8*best).length/sc.length];
  tot[mode][0]+=avg/best;tot[mode][1]+=mx/best;tot[mode][3]+=out[mode][3];}
 console.log(a.week,a.label,"changed",changed,"best",out.off[2].toFixed(1),"| off avg",out.off[0].toFixed(1),"top",out.off[1].toFixed(1),"| on avg",out.on[0].toFixed(1),"top",out.on[1].toFixed(1));}
for(const m of ["off","on"])console.log(m,"slates",n,"avg as % of best possible",(100*tot[m][0]/n).toFixed(1),"top lineup %",(100*tot[m][1]/n).toFixed(1),"share within 80% of best",(100*tot[m][3]/n).toFixed(1));})();
