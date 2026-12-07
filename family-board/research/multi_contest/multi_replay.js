const fs=require("fs"),path=require("path"),ROOT=process.env.ROOT,D=require(path.join(ROOT,"artifact","dfs.js"));
const model=JSON.parse(fs.readFileSync(path.join(ROOT,"refresh","dfs_model.json"),"utf8")),M={dist:model.dist,corr:model.corr};
const arc=JSON.parse(fs.readFileSync(process.env.ARC,"utf8"));const rl=D.rules("dk:showdown");
const C=[[1960,15],[2745,15],[9512,5]].map(([f,fee],i)=>({id:"c"+i,siteId:"c"+i,name:"F"+f,field:f,fee,prizes:Math.round(f*fee*0.85),maxPerUser:1,kind:"tournament"}));
(async()=>{const T={alone:[0,0,0,0,0],multi:[0,0,0,0,0]};let n=0,sameAlone=0;
for(const key of Object.keys(arc.slates)){const a=D.archiveSlate(arc,key);if(!a||!a.final||a.slate.key!=="dk:showdown")continue;n++;
 const pool=D.buildPool(a.slate,{model:M,players:{},dst:{},k:{}},{source:"upload",uploaded:{rows:a.rows}});
 const P=pool.players.filter(p=>!/OUT|IR/.test(p.status||"")),best=D.bestShowdown(P,P.map(p=>a.act[p.id]||0),rl.cap,1.5);
 const base={rules:rl,locks:[],exclude:{},existing:[],sims:1500,single:{oneRb:true,noDstVsQb:false}};
 const alone=[];for(const c of C){const r=await D.autoBuild(pool,M,{...base,contest:c},1);alone.push(r.lineups[0]);}
 const m=await D.buildForContests(pool,M,base,C);if(m.error){console.log(m.error);continue;}
 const multi=C.map(c=>m.lineups.find(l=>l.forContest.siteId===c.siteId));
 const keys=new Set(alone.map(l=>l.key));if(keys.size===1)sameAlone++;
 const row={};for(const [nm,L] of [["alone",alone],["multi",multi]]){const sc=L.map(l=>D.realScore(l,a.act)),mx=Math.max(...sc),avg=sc.reduce((s,x)=>s+x,0)/3;
  T[nm][0]+=avg/best;T[nm][1]+=mx/best;T[nm][2]+=sc.some(x=>x>=0.85*best)?1:0;T[nm][3]+=sc[2]/best;T[nm][4]+=new Set(L.map(l=>l.key)).size;row[nm]=sc.map(x=>x.toFixed(1)).join("/")+" cpt "+L.map(l=>l.slots[0].player.name.split(" ").pop()).join("/");}
 console.log(a.week,a.label,"best",best.toFixed(1),"| alone",row.alone,"| multi",row.multi);}
console.log("slates",n,"alone gave all 3 the same lineup on",sameAlone);
for(const k of ["alone","multi"])console.log(k,"avg %best",(100*T[k][0]/n).toFixed(1),"best-of-3 %best",(100*T[k][1]/n).toFixed(1),"slates with one >=85% best",T[k][2],"biggest-field lineup %best",(100*T[k][3]/n).toFixed(1),"distinct lineups avg",(T[k][4]/n).toFixed(2));})();
