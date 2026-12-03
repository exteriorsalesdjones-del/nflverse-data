// Run 11: does a finer table of ties (second wide receiver and first tight end get their own numbers) change what the
// builder picks, and does any stack rule start to pay? Trial copy of artifact/dfs.js with two changes: simulate() can
// use roles by rank (model.rank_roles), and the final report can be drawn from a different model (settings.judgeModel).
// Every set is judged on 4,000 fresh slates drawn with the finer table, whichever table it was built with.
//   S=<folder holding run11/dfs_rank.js> node stack_table_trial.js <projections.json> <slates.json> <slate label> <finer_table.json>
const fs = require("fs"), D = require(process.env.S + "/run11/dfs_rank.js");
const proj = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), dk = JSON.parse(fs.readFileSync(process.argv[3], "utf8")), src = dk.slates.find((s) => s.label === process.argv[4]);
const tab = JSON.parse(fs.readFileSync(process.argv[5], "utf8")), SEEDS = +(process.env.NSEEDS || 8);
const coarse = Object.assign({}, proj.model, { corr: tab.role }), fine = Object.assign({}, proj.model, { corr: tab.role2, rank_roles: true });
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length, sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / Math.max(1, a.length - 1)); };
const RUNS = [["built with today's kind of table, no rule", coarse, null], ["built with the finer table, no rule", fine, null], ["finer table, QB + 1", fine, { min: 1 }], ["finer table, QB + 2", fine, { min: 2 }],
  ["finer table, QB + 1 and a bring-back", fine, { min: 1, bringBack: true }], ["finer table, QB + 2 and a bring-back", fine, { min: 2, bringBack: true }]];
(async () => { let base = null;
  for (const [name, model, stack] of RUNS) { const o = [];
    for (let seed = 1; seed <= SEEDS; seed++) { const sl = D.readSalaryFile(text(src)), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, proj, {});
      const r = await D.generate(pool, model, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, plan: Array(5).fill("aggressive"), seed: seed * 53 + 7, reportSims: 4000, judgeModel: fine, ...(stack ? { stack } : {}) });
      const L = r.lineups; o.push({ proj: mean(L.map((l) => l.proj)), one: L.filter((l) => l.stack.pass.length >= 1).length, two: L.filter((l) => l.stack.pass.length >= 2).length, back: L.filter((l) => l.stack.back.length >= 1).length, any: r.set.anyTop, cash: r.set.anyCash, keys: L.map((l) => l.key).sort().join("/") }); }
    const m = (k) => mean(o.map((x) => x[k])); if (!base) base = o;
    const da = o.map((x, i) => 100 * (x.any - base[i].any)), dc = o.map((x, i) => 100 * (x.cash - base[i].cash)), se = (a) => 1.645 * sd(a) / Math.sqrt(a.length), same = o.filter((x, i) => x.keys === base[i].keys).length;
    console.log(`${src.label} | ${name} | projection ${m("proj").toFixed(1)} | of 5: with 1+ ${m("one").toFixed(1)}, 2+ ${m("two").toFixed(1)}, bring-back ${m("back").toFixed(1)} | any in top 1% ${(100 * m("any")).toFixed(2)}%, against the first row ${mean(da).toFixed(2)} ± ${se(da).toFixed(2)} | any paid ${(100 * m("cash")).toFixed(1)}%, against the first row ${mean(dc).toFixed(2)} ± ${se(dc).toFixed(2)} | identical sets ${same} of ${o.length}`); }
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
