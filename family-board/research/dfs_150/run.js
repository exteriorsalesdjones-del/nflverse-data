const {D,pool,model,rl,dk,sl}=require('./pool.js');
const n=+(process.env.N||150), mode=process.env.MODE||'style';
const contest=dk.contests.filter(c=>c.slate===sl.id&&c.max_per_user>=150).sort((a,b)=>b.prizes-a.prizes)[0]||{kind:'tournament',field:10000,fee:5,maxPerUser:150};
const c={siteId:String(contest.id),name:contest.name,fee:contest.fee,field:contest.field,maxPerUser:contest.max_per_user,kind:contest.kind,prizes:contest.prizes};
(async()=>{const t0=Date.now();let last=0,ph={};const prog=(f,t)=>{const k=String(t).replace(/\(.*\)|\d+/g,'');ph[k]=(ph[k]||0)+(Date.now()-last);last=Date.now();};last=Date.now();
const base={rules:rl,contest:c,locks:(process.env.LOCK||'').split(',').filter(Boolean),exclude:{},existing:[],sims:1500,single:rl.single?{oneRb:true}:undefined,limits:process.env.LIM?JSON.parse(process.env.LIM):undefined,extra:process.env.EXTRA?+process.env.EXTRA:undefined,candidates:process.env.CANDS?+process.env.CANDS:undefined,seed:process.env.SEED?+process.env.SEED:undefined};
let res;
if(mode==='style'){const sty=D.styleSpecs(D.styleMix(n),n,{});res=await D.generate(pool,model,{...base,specs:sty.specs,risk:sty.risk,valueEmphasis:0.5},prog);}
else if(mode==='auto'){res=await D.autoBuild(pool,model,base,n,prog);}
else {const plan=Array.from({length:n},(_,i)=>i<Math.ceil(n*0.6)?'aggressive':'balanced');res=await D.generate(pool,model,{...base,plan,risk:0.6,valueEmphasis:0.5},prog);}
if(res.error){console.log('ERR',res.error);return;}
const L=res.lineups;const keys=new Set(L.map(l=>l.key));const ex=D.exposure(L);
console.log(sl.label,rl.single?'SD':'CL','n',n,'got',L.length,'unique',keys.size,'cands',res.candidates,'ms',Date.now()-t0,'anyTop',res.set.anyTop.toFixed(3),'anyCash',res.set.anyCash.toFixed(3),'div',JSON.stringify(res.diversity));
const avg=f=>(L.reduce((t,l)=>t+f(l),0)/L.length).toFixed(3);console.log('avg proj',avg(l=>l.proj),'avg top1',avg(l=>l.sim.top1),'avg cash',avg(l=>l.sim.cash),'avg p95',avg(l=>l.sim.p95));
console.log('top exposure',ex.slice(0,5).map(e=>e.name+' '+e.count).join(', '),'| styles',JSON.stringify(L.reduce((m,l)=>{m[l.style||l.type]=(m[l.style||l.type]||0)+1;return m;},{})));
console.log('warn',(res.warnings||[]).slice(0,4).join(' | '));
console.log('phases',JSON.stringify(Object.fromEntries(Object.entries(ph).map(([k,v])=>[k.slice(0,40),v]))));
})();
