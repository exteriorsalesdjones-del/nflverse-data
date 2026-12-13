// Adds up low_replay.js rows. node low_sum.js *.log
const fs=require("fs"),seen=new Map();
for(const f of process.argv.slice(2))for(const ln of fs.readFileSync(f,"utf8").split("\n")){if(!ln.startsWith("{"))continue;const r=JSON.parse(ln);seen.set(r.wk+r.game,r);}
const rows=[...seen.values()],V=["chiplead","low","lowqb","low1dst"],FEES=44;
for(const v of V){let back=0,cash=0,n=0,pct=0,b85=0,pos=0,big=0,cap=0,cs=0,lowCash=0,lowN=0,lowPct=0;for(const r of rows){const x=r[v];if(!x||typeof x!=="object")continue;n++;back+=x.back;cap+=Math.min(x.back,200);cash+=x.cash;cs+=x.cash>0?1:0;pct+=x.top;b85+=x.top>=85?1:0;pos+=x.back>=FEES?1:0;if(x.back>=500)big++;
  const lo=x.lus.find(s=>s.includes("~"));if(lo){lowN++;if(/\$/.test(lo))lowCash++;}}
 console.log(v.padEnd(9),"slates",n,"| back $"+back.toFixed(0),"of $"+FEES*n,"| capped $200/slate $"+cap.toFixed(0),"| cashes",cash,"of",6*n,"| slates with a cash",cs,"| slates >= $44",pos,"| 1st-sized",big,"| best lineup",(pct/n).toFixed(1)+"%","| >=85%",b85,"| low lineup used",lowN,"cashed",lowCash);}
// low-scoring games only (total <= 37 per realizedScript): need scores -> use game label lookup
