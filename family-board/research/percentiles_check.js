// Percentile check, step 1: ROOT=<src> node research/percentiles_check.js <dfs_archive.json> rows.json. Step 2: python3 research/percentiles_check.py rows.json
const fs=require("fs"),path=require("path"),ROOT=process.env.ROOT,D=require(path.join(ROOT,"artifact","dfs.js"));
const model=JSON.parse(fs.readFileSync(path.join(ROOT,"refresh","dfs_model.json"),"utf8"));
const arc=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));const PR=model.dist.probs;const out=[];
for(const [wk,W] of Object.entries(arc.weeks)){const pc=W.pcols,rc=W.rcols;
 for(const [id,p] of Object.entries(W.players)){const r=W.results[id];if(!r)continue;const pos=p[2],proj=p[4];if(proj==null)continue;const tab=model.dist.dk[pos];if(!tab)continue;
  const c=D.outcomeCurve(tab,Math.max(proj,0.01));out.push({wk,id,name:p[0],team:p[1],pos,game:p[3],proj,act:r[4],curve:c});}}
fs.writeFileSync(process.argv[3],JSON.stringify({probs:PR,rows:out}));console.log(out.length);
