// Adds up risk_replay.js rows from one or more logs (each line one slate). node risk_sum.js a.log b.log
const fs=require("fs"),seen=new Map();
for(const f of process.argv.slice(2))for(const ln of fs.readFileSync(f,"utf8").split("\n")){if(!ln.startsWith("{"))continue;const r=JSON.parse(ln);seen.set(r.wk+r.game,r);}
const rows=[...seen.values()],V=["cur","chip","chiplead","curlead"],FEES=44;
for(const v of V){let back=0,cash=0,n=0,pct=0,b85=0,pos=0,big=0,cappedBack=0,cs=0;for(const r of rows){const x=r[v];if(!x||typeof x!=="object")continue;n++;back+=x.back;cappedBack+=Math.min(x.back,200);cash+=x.cash;cs+=x.cash>0?1:0;pct+=x.top;b85+=x.top>=85?1:0;pos+=x.back>=FEES?1:0;if(x.back>=500)big++;}
 console.log(v.padEnd(9),"slates",n,"| back $"+back.toFixed(0),"of $"+FEES*n,"| back with any one slate capped at $200: $"+cappedBack.toFixed(0),"| cashes",cash,"of",6*n,"| slates with a cash",cs,"| slates >= $44",pos,"| first-place-sized wins",big,"| best lineup",(pct/n).toFixed(1)+"% of best possible","| slates >=85%",b85);}
