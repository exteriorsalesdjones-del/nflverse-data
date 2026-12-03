// Run 11: with both corrections in the simulation (finer table of ties; top-player curves on ten ranges with the
// upper half widening with the square root), does any stack rule beat letting the builder decide, and how often does
// the builder stack by itself? Trial copy of artifact/dfs.js: simulate() with roles by rank (model.rank_roles) and
// outcomeCurve() with the exponent tab.k. Every set is built and judged in the corrected simulation.
//   S=<folder holding run11/dfs_both.js> node stack_rules_corrected.js <projections.json> <slates.json> <slate label> <ties.json> <curves.json>
const fs = require("fs"), D = require(process.env.S + "/run11/dfs_both.js");
const proj = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), dk = JSON.parse(fs.readFileSync(process.argv[3], "utf8")), src = dk.slates.find((s) => s.label === process.argv[4]);
const tab = JSON.parse(fs.readFileSync(process.argv[5], "utf8")), cur = JSON.parse(fs.readFileSync(process.argv[6], "utf8")), SEEDS = +(process.env.NSEEDS || 8);
const ten = {}; Object.keys(cur.ten).forEach((p) => { ten[p] = Object.assign({ k: 0.5 }, cur.ten[p]); }); if (proj.model.dist.dk.K) ten.K = proj.model.dist.dk.K;
const model = Object.assign({}, proj.model, { corr: tab.role2, rank_roles: true, dist: Object.assign({}, proj.model.dist, { dk: ten }) }), proj2 = Object.assign({}, proj, { model });
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length, sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / Math.max(1, a.length - 1)); };
const RUNS = [["no rule (builder decides)", null], ["QB + 1", { min: 1 }], ["QB + 2", { min: 2 }], ["QB + 1 and a bring-back", { min: 1, bringBack: true }], ["QB + 2 and a bring-back", { min: 2, bringBack: true }]];
(async () => { let base = null;
  for (const [name, stack] of RUNS) { const o = [];
    for (let seed = 1; seed <= SEEDS; seed++) { const sl = D.readSalaryFile(text(src)), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, proj2, {});
      const r = await D.generate(pool, model, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, plan: Array(5).fill("aggressive"), seed: seed * 53 + 7, reportSims: 4000, ...(stack ? { stack } : {}) });
      const L = r.lineups; o.push({ proj: mean(L.map((l) => l.proj)), ceil: mean(L.map((l) => l.ceil)), one: L.filter((l) => l.stack.pass.length >= 1).length, two: L.filter((l) => l.stack.pass.length >= 2).length, back: L.filter((l) => l.stack.back.length >= 1).length, any: r.set.anyTop, cash: r.set.anyCash }); }
    const m = (k) => mean(o.map((x) => x[k])); if (!base) base = o;
    const da = o.map((x, i) => 100 * (x.any - base[i].any)), dc = o.map((x, i) => 100 * (x.cash - base[i].cash)), dp = o.map((x, i) => x.proj - base[i].proj), se = (a) => 1.645 * sd(a) / Math.sqrt(a.length);
    console.log(`${src.label} | corrected simulation, ${name} | projection ${m("proj").toFixed(1)} (against no rule ${mean(dp).toFixed(2)}) | ceiling ${m("ceil").toFixed(1)} | of 5: with 1+ ${m("one").toFixed(1)}, 2+ ${m("two").toFixed(1)}, bring-back ${m("back").toFixed(1)} | any in top 1% ${(100 * m("any")).toFixed(2)}%, against no rule ${mean(da).toFixed(2)} ± ${se(da).toFixed(2)} | any paid ${(100 * m("cash")).toFixed(1)}%, against no rule ${mean(dc).toFixed(2)} ± ${se(dc).toFixed(2)}`); }
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
