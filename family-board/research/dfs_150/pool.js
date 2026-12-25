// Changed at the merge (Dec 25 2026): the engine and the data folder come from the environment, not the building session's own folders.
//   DATA=<folder with the live data/*.json> [ENG=<another dfs.js to time>] [SLATE=<DraftKings slate id; default the "Main" slate>] node research/dfs_150/run.js
const fs=require('fs'),path=require('path');const D=require(process.env.ENG?path.resolve(process.env.ENG):path.join(__dirname,'../../artifact/dfs.js'));
const DATA=process.env.DATA;if(!DATA)throw new Error('set DATA to a folder holding dfs_dk.json, dfs.json, bets.json and odds_feed.json');
const rd=f=>JSON.parse(fs.readFileSync(path.join(DATA,f)));
const dk=rd('dfs_dk.json'), proj=rd('dfs.json');
const sl=process.env.SLATE?dk.slates.find(s=>s.id===+process.env.SLATE):dk.slates.find(s=>s.label==='Main')||dk.slates[0];
const q=v=>`"${String(v).replace(/"/g,'""')}"`;
const text=["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map(r=>[r[2],q(`${r[1]} (${r[0]})`),q(r[1]),r[0],r[3],r[4],q(r[6]),r[5],r[8],r[7]].join(","))).join("\n");
const slate={...D.readSalaryFile(text),label:sl.label,slateId:sl.id};
const bets=rd('bets.json'),feed=rd('odds_feed.json');
const tdIx=D.propsIndex(+bets.week===+proj.week?bets.props:[],+feed.week===+proj.week?feed.rows:[]);
const pool=D.buildPool(slate,proj,{props:{index:tdIx,week:proj.week},source:"app",injuries:{questionable:true,missed:true},weather:{wind:true}});
module.exports={D,pool,model:proj.model,rl:D.rules(slate.key),slate,dk,sl};
