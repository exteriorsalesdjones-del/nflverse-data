// Run 9: (a) the queued confirmation of the 0.65 score-correlation cap on Week 13's multi-game slates (new slates, new
// projections, never used to choose the cap) and (b) sets of 2, 3, 4 and 5 lineups. Three settings fixed in advance:
// default limits, no limits, and a score correlation cap of 0.65 with no other limit.
//   node exp12.js <projections.json> <slates.json> <labels> [sizes] [results.json]
// With results.json (a graded week): also the real points of each set's best lineup.
const fs = require("fs"); const S = process.env.S, D = require(S + "/prop_research/dfs_corr2.js");
const proj = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), dk = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const want = process.argv[4].split(","), sizes = (process.argv[5] || "2,3,4,5").split(",").map(Number), SEEDS = +(process.env.NSEEDS || 12);
const res = process.argv[6] ? JSON.parse(fs.readFileSync(process.argv[6], "utf8")).weeks.find((w) => w.week === proj.week) : null, real = {};
if (res) res.players.forEach((r) => { real[(r[2] === "DST" ? "DST" : D.normName(r[0])) + "|" + D.normTeam(r[1])] = r[4]; });
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length, se = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) / a.length); };
const pts = (l) => { let t = 0, miss = 0; l.slots.forEach((x) => { const p = x.player, v = real[(p.pos === "DST" ? "DST" : D.normName(p.name)) + "|" + D.normTeam(p.team)]; if (v === undefined) miss++; else t += v * (x.captain ? (l.capPtsMult || 1.5) : 1); }); return { t, miss }; };
(async () => { const out = [];
  for (const label of want) { const src = dk.slates.find((s) => s.label === label); if (!src) { console.log(label, "not found"); continue; }
    for (const n of sizes) { const plans = [["all aggressive", Array(n).fill("aggressive")]]; if (n === 5) plans.push(["3+2", ["aggressive", "aggressive", "aggressive", "balanced", "balanced"]]);
      for (const [pn, plan] of plans) { let base = null; const line = [];
        for (const [name, mk] of [["default", () => ({})], ["no limits", (rl) => ({ maxShared: rl.slots.length - 1, maxExposure: n })], ["correlation 0.65", (rl) => ({ maxShared: rl.slots.length - 1, maxExposure: n, maxCorr: 0.65 })]]) { const o = [];
          for (let seed = 1; seed <= SEEDS; seed++) { const sl = D.readSalaryFile(text(src)), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, proj, {});
            const r = await D.generate(pool, proj.model, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, plan, seed: seed * 53 + 7, reportSims: 4000, ...mk(rl) });
            if (r.error) { console.log(label, r.error); break; } const A = r.lineups, a = (f) => mean(A.map(f));
            if (process.env.KEYS && seed === 1 && name === "default") console.log("sim keys:", Object.keys(A[0].sim).join(","), "| lineup keys:", Object.keys(A[0]).join(","), "| ms", r.ms, "| loosened", r.pairs.loosened, "| lineup 1 sim", JSON.stringify(A[0].sim), "| set", JSON.stringify(r.set));
            const rec = { any: r.set.anyTop, cash: r.set.anyCash, sumTop: A.reduce((s, l) => s + (l.sim.top1 || 0), 0), proj: a((l) => l.proj), sh: r.pairs.shared, corr: r.pairs.corr, n: A.length };
            if (res) { const g = A.map(pts); rec.best = Math.max(...g.map((x) => x.t)); rec.avg = mean(g.map((x) => x.t)); rec.miss = g.reduce((s, x) => s + x.miss, 0); }
            o.push(rec); }
          if (!o.length) continue; if (!base) base = o; const m = (f) => mean(o.map(f)), d = (f) => o.map((x, i) => f(x) - f(base[i]));
          const row = { slate: label, format: src.format, n, plan: pn, setting: name, seeds: o.length, anyTop: m((x) => x.any), anyCash: m((x) => x.cash), sumTop: m((x) => x.sumTop), proj: m((x) => x.proj), shared: m((x) => x.sh), corr: m((x) => x.corr), made: m((x) => x.n) };
          if (name !== "default") { row.dTop = mean(d((x) => x.any)); row.dTopSe = se(d((x) => x.any)); row.dCash = mean(d((x) => x.cash)); row.dCashSe = se(d((x) => x.cash)); row.dSum = mean(d((x) => x.sumTop)); row.dSumSe = se(d((x) => x.sumTop)); }
          if (res) { row.realBest = m((x) => x.best); row.realAvg = m((x) => x.avg); row.miss = m((x) => x.miss); if (name !== "default") { row.dBest = mean(d((x) => x.best)); row.dBestSe = se(d((x) => x.best)); row.dAvg = mean(d((x) => x.avg)); row.dAvgSe = se(d((x) => x.avg)); } }
          out.push(row);
          line.push(`${name}: top ${(100 * row.anyTop).toFixed(2)}%${name === "default" ? "" : ` (${row.dTop >= 0 ? "+" : ""}${(100 * row.dTop).toFixed(2)} ± ${(100 * row.dTopSe).toFixed(2)})`}, cash ${(100 * row.anyCash).toFixed(1)}%${name === "default" ? "" : ` (${row.dCash >= 0 ? "+" : ""}${(100 * row.dCash).toFixed(1)} ± ${(100 * row.dCashSe).toFixed(1)})`}, sum of top chances ${(100 * row.sumTop).toFixed(2)}, proj ${row.proj.toFixed(1)}, pair ${row.shared === null ? "-" : row.shared.toFixed(1)} shared / ${row.corr === null ? "-" : row.corr.toFixed(2)}` + (res ? `, real best ${row.realBest.toFixed(1)}${name === "default" ? "" : ` (${row.dBest >= 0 ? "+" : ""}${row.dBest.toFixed(1)} ± ${row.dBestSe.toFixed(1)})`}, real avg ${row.realAvg.toFixed(1)}, unmatched ${row.miss.toFixed(1)}` : "")); }
        console.log(`${label} (${src.format}, ${n} lineups, ${pn}) | ` + line.join(" | ")); } } }
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
