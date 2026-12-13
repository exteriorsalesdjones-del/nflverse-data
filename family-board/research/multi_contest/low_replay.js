/* Build all by each contest's chip, and the favourite's lead-back lineup (Dec 8 2026). Every final Showdown in the archive,
   the six contests he entered on Dec 7 (DAL @ SEA), each with a payout table (fill(): his screenshots where read, the rest a
   power curve to the prize pool). Each variant's six lineups are scored with real points against an assumed field of FN
   lineups built from the projections (30% noise, 25% of players skipped): the field is an assumption, not the real field.
   ROOT=<src> ARC=<dfs_archive.json> VARS=cur,chip,chiplead,curlead [ONLY=i,j] node risk_replay.js */
const fs=require("fs"),path=require("path"),ROOT=process.env.ROOT,D=require(path.join(ROOT,"artifact","dfs.js"));
const model=JSON.parse(fs.readFileSync(path.join(ROOT,"refresh","dfs_model.json"),"utf8")),M={dist:model.dist,corr:model.corr};
const arc=JSON.parse(fs.readFileSync(process.env.ARC,"utf8")),rl=D.rules("dk:showdown"),FN=+process.env.FN||1000;
function fill(N,pool,paid,known,m){const k=known.length,rest=pool-known.reduce((a,b)=>a+b,0),last=known[k-1];
  const sumFor=(a)=>{let s=0;for(let r=k+1;r<=paid;r++)s+=m+(last-m)*Math.pow(k/r,a);return s;};
  let lo=0.01,hi=5;for(let i=0;i<80;i++){const x=(lo+hi)/2;if(sumFor(x)>rest)lo=x;else hi=x;}
  const a=(lo+hi)/2,pr=new Float64Array(N+2);known.forEach((v,i)=>pr[i+1]=v);for(let r=k+1;r<=paid;r++)pr[r]=m+(last-m)*Math.pow(k/r,a);return pr;}
const C0=[["$25K Bubble Screen",15,1960,25000,460,[5000,2000,1000,700,500,300]],["$35K Bubble Screen",15,2745,35000,644,[10000]],["$40K Huddle",5,9512,40000,1995,[4000]],
  ["$10K Huddle",5,2378,10000,499,[1000]],["$10K Pylon",3,3963,10000,832,[1000]],["$5K Daily Dollar",1,5945,5000,1248,[500]]];
const C=C0.map(([name,fee,N,pool,paid,known],i)=>{const pr=fill(N,pool,paid,known,Math.max(2,1.8*fee)),tab=[];
  for(let r=1;r<=paid;r++){const v=r<=50?Math.round(pr[r]*100)/100:Math.max(Math.round(pr[r]*2)/2,0.5);if(tab.length&&tab[tab.length-1][2]===v&&tab[tab.length-1][1]===r-1)tab[tab.length-1][1]=r;else tab.push([r,r,v]);}
  return {id:"c"+i,siteId:"c"+i,name,fee,field:N,prizes:pool,maxPerUser:1,kind:"tournament",table:tab,pr};});
const FEES=C.reduce((s,c)=>s+c.fee,0);
const VAR={chiplead:{byRisk:true,leadBack:true},low:{byRisk:true,leadBack:true,lowScore:true},lowqb:{byRisk:true,leadBack:true,lowScore:true,lowOpts:{qb:false}},low1dst:{byRisk:true,leadBack:true,lowScore:true,lowOpts:{bothDst:false}}};
const want=(process.env.VARS||"chiplead,low,lowqb,low1dst").split(",");
(async()=>{const T={},rows=[];want.forEach(v=>T[v]={back:0,cash:0,slates:0,pct:0,best:0,be:0,lead:0});
 const keys=Object.keys(arc.slates).filter(k=>{const a=D.archiveSlate(arc,k);return a&&a.final&&a.slate.key==="dk:showdown";});
 const only=process.env.ONLY?process.env.ONLY.split(",").map(Number):null;
 for(let si=0;si<keys.length;si++){if(only&&(si<only[0]||si>only[1]))continue;const a=D.archiveSlate(arc,keys[si]);
  const pool=D.buildPool(a.slate,{model:M,players:{},dst:{},k:{}},{source:"upload",uploaded:{rows:a.rows}});
  const P=pool.players.filter(p=>p.proj!=null&&!p.out&&p.proj>0),best=D.bestShowdown(P,P.map(p=>a.act[p.id]||0),rl.cap,1.5);
  // assumed field, scored with real points
  let seed=(si*7919+97)%2147483647;const r=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};const fs2=[];
  for(let t=0;fs2.length<FN&&t<FN*4;t++){const ex={};const val=P.map(p=>{if(r()<0.25)ex[p.id]=1;return p.proj*(0.7+0.6*r());});P.forEach((p,i)=>p._v=i);const f=D.solve(P,val,rl,{locked:[],exclude:ex});if(f.error)continue;const l=D.mkLineup(f,rl);if(D.validateLineup(l,rl).length)continue;fs2.push(D.realScore(l,a.act));}
  fs2.sort((x,y)=>x-y);const F=fs2.length;
  const pay=(x,c)=>{let lo=0,hi=F;while(lo<hi){const md=(lo+hi)>>1;if(fs2[md]<=x)lo=md+1;else hi=md;}const rank=Math.max(1,Math.round((F-lo)/F*c.field+0.5));return c.pr[rank]||0;};
  const row={wk:a.week,game:a.label,best:+best.toFixed(1)};
  for(const v of want){const base={rules:rl,locks:[],exclude:{},existing:[],sims:1500,single:{oneRb:true,noDstVsQb:false},allowOne:true,...VAR[v]};
   const m=await D.buildForContests(pool,M,base,C);if(m.error){row[v]=m.error;continue;}
   let back=0,cash=0,mx=0;const det=m.lineups.map(l=>{const c=C.find(c=>c.siteId===l.forContest.siteId),x=D.realScore(l,a.act),p=pay(x,c);back+=p;if(p>0)cash++;mx=Math.max(mx,x);return (l.leadBack?"*":"")+(l.lowScore?"~":"")+l.slots[0].player.name.split(" ").pop()+" "+x.toFixed(1)+(p?" $"+p.toFixed(0):"");});
   const t=T[v];t.back+=back;t.cash+=cash;t.slates++;t.pct+=mx/best;t.best+=mx>=0.85*best?1:0;t.be+=back>=FEES?1:0;t.lead+=m.multi.leadBack?1:0;t.low=(t.low||0)+(m.multi.lowScore?1:0);
   row[v]={back:+back.toFixed(2),cash,top:+(100*mx/best).toFixed(1),lus:det};}
  rows.push(row);console.log(JSON.stringify(row));}
 for(const v of want){const t=T[v];console.log(v.padEnd(9),"slates",t.slates,"| $ back",t.back.toFixed(0),"of $"+FEES*t.slates+" fees ("+(100*t.back/(FEES*t.slates)).toFixed(0)+"%)","| cashes",t.cash,"of",6*t.slates,"| slates >= $"+FEES,t.be,"| best lineup avg",(100*t.pct/t.slates).toFixed(1)+"% of best possible","| slates with one >=85%",t.best,"| lead-back used",t.lead,"| low used",t.low);}
 if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify({T,rows},null,1));})();
