// Run 11: what does each stack rule cost in projected points, with real DraftKings salaries?
// Five "aggressive" lineups per build, the rule passed to the app's own builder (artifact/dfs.js, unchanged).
//   node stack_cost.js <projections.json> <slates.json> <slate label>      (env NSEEDS, default 8)
// Printed per rule: average projection of the five lineups, the best single projection, how many of the five have
// 1+ and 2+ pass catchers with their quarterback and a bring-back, and the chance at least one lineup lands in the
// top 1% of the app's assumed field on 4,000 fresh simulated slates.
const fs = require("fs"), path = require("path"), D = require(path.join(__dirname, "..", "..", "artifact", "dfs.js"));
const proj = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), dk = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const src = dk.slates.find((s) => s.label === process.argv[4]), SEEDS = +(process.env.NSEEDS || 8);
if (!src) { console.error("no slate labeled", process.argv[4]); process.exit(1); }
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length, sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / Math.max(1, a.length - 1)); };
const RULES = [["no rule (builder decides)", null], ["QB + 1", { min: 1 }], ["QB + 2", { min: 2 }], ["QB + 1 and a bring-back", { min: 1, bringBack: true }], ["QB + 2 and a bring-back", { min: 2, bringBack: true }]];
(async () => { const base = {};
  for (const [name, stack] of RULES) { const o = [];
    for (let seed = 1; seed <= SEEDS; seed++) { const sl = D.readSalaryFile(text(src)), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, proj, {});
      const r = await D.generate(pool, proj.model, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, plan: Array(5).fill("aggressive"), seed: seed * 53 + 7, reportSims: 4000, ...(stack ? { stack } : {}) });
      const L = r.lineups; o.push({ proj: mean(L.map((l) => l.proj)), best: Math.max(...L.map((l) => l.proj)), ceil: mean(L.map((l) => l.ceil)), one: L.filter((l) => l.stack.pass.length >= 1).length, two: L.filter((l) => l.stack.pass.length >= 2).length, back: L.filter((l) => l.stack.back.length >= 1).length, any: r.set.anyTop, cash: r.set.anyCash }); }
    const m = (k) => mean(o.map((x) => x[k])); if (!stack) { base.proj = o.map((x) => x.proj); base.any = o.map((x) => x.any); }
    const dp = o.map((x, i) => x.proj - base.proj[i]), da = o.map((x, i) => 100 * (x.any - base.any[i])), se = (a) => 1.645 * sd(a) / Math.sqrt(a.length);
    console.log(`${src.label} | ${name} | projection ${m("proj").toFixed(1)} (best ${m("best").toFixed(1)}), against no rule ${mean(dp).toFixed(2)} ± ${se(dp).toFixed(2)} | ceiling ${m("ceil").toFixed(1)} | of 5: with 1+ ${m("one").toFixed(1)}, 2+ ${m("two").toFixed(1)}, bring-back ${m("back").toFixed(1)} | any in top 1% ${(100 * m("any")).toFixed(2)}%, against no rule ${mean(da).toFixed(2)} ± ${se(da).toFixed(2)} | any paid ${(100 * m("cash")).toFixed(1)}%`); }
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
