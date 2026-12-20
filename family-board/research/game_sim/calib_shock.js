const G=require('../../artifact/game_sim.js');const P=require(process.argv[2]);
const mk=()=>({players:[{id:'qb',pos:'QB',carry:0.12},{id:'rb1',pos:'RB',carry:0.6,target:0.12,i5:0.6},{id:'wr1',pos:'WR',target:0.3,ez:0.3}]});
const m=a=>a.reduce((x,y)=>x+y,0)/a.length;
for (const [st,sc] of JSON.parse(process.argv[3])){
 let rh=[],ra=[];
 for (const [sp,tot] of [[3,45],[-6.5,42],[1.5,48],[-2.5,44],[9.5,50]]){
  const g={home:mk(),away:mk(),sd_team:0,sd_common:0}; G.tune(P,g,sp,tot,{n:3000});
  g.sd_team=st; g.sd_common=sc; const r=G.simulate(P,g,8000,99);
  const ih=tot/2+sp/2, ia=tot/2-sp/2; for(let i=0;i<r.n;i++){rh.push(r.home.pts[i]-ih);ra.push(r.away.pts[i]-ia);} }
 const mh=m(rh),ma=m(ra),sh=Math.sqrt(m(rh.map(x=>(x-mh)**2))),sa=Math.sqrt(m(ra.map(x=>(x-ma)**2)));
 const c=m(rh.map((x,i)=>(x-mh)*(ra[i]-ma)))/sh/sa;
 console.log(st,sc,'mean res',mh.toFixed(2),ma.toFixed(2),'sd',sh.toFixed(2),sa.toFixed(2),'corr',c.toFixed(3),'total sd',Math.sqrt(sh*sh+sa*sa+2*c*sh*sa).toFixed(2));}
