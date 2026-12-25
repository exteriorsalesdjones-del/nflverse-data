const {D,pool,model,rl}=require('./pool.js');
(async()=>{const by=n=>pool.players.find(p=>p.name===n).id;const lock=by(process.env.LK),ex=by(process.env.EX);
const sty=D.styleSpecs(D.styleMix(150),150,{});const t0=Date.now();
const r=await D.generate(pool,model,{rules:rl,contest:{kind:'tournament',field:100000,fee:5,maxPerUser:150},specs:sty.specs,risk:sty.risk,valueEmphasis:0.5,sims:1500,locks:[lock],exclude:{[ex]:1},existing:[],limits:{pct:0.4,players:{[by(process.env.CAP)]:{pct:0.2}}}});
const e=D.exposure(r.lineups);const f=n=>{const x=e.find(z=>z.name===n);return x?x.count:0;};
console.log('ms',Date.now()-t0,'got',r.lineups.length,'lock',process.env.LK,f(process.env.LK),'excluded',f(process.env.EX),'capped 20%',process.env.CAP,f(process.env.CAP),'max other',e.filter(z=>z.name!==process.env.LK).slice(0,3).map(z=>z.name+' '+z.count).join(', '));
console.log('limits',JSON.stringify(r.limits),'warn',(r.warnings||[]).length,(r.warnings||[]).slice(0,2).join(' | ').slice(0,300));})();
