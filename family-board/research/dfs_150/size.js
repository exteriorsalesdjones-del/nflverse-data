const {D,pool,model,rl}=require('./pool.js');
(async()=>{const r=await D.generate(pool,model,{rules:rl,contest:{kind:'tournament',field:100000,fee:5,maxPerUser:150},plan:Array(150).fill('aggressive'),sims:600,genSims:300,reportSims:300,locks:[],exclude:{},existing:[]});
const packed=r.lineups.map(l=>({id:'l1797000000000'+1,cid:'dk198824627',saved:D.pack(l),savedAt:new Date().toISOString(),entered:false,cfg:{a:1}}));
const s=JSON.stringify(packed);console.log('lineups',packed.length,'bytes',s.length,'per',Math.round(s.length/packed.length),'sim keys',Object.keys(r.lineups[0].sim||{}).join(','));})();
