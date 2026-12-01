// Confirmation of exp10 on slates the 0.65 threshold was NOT chosen on: other Week 12 DraftKings slates (real salaries,
// the same pre-game v2 projections). Three settings only, fixed in advance: default limits, no limits, and a score
// correlation cap of 0.65 with no other limit.
const fs = require("fs"); const S = process.env.S, D = require(S + "/prop_research/dfs_corr.js"), proj = JSON.parse(fs.readFileSync(S + "/live_v163/data/dfs.json", "utf8")), dk = JSON.parse(fs.readFileSync(S + "/arc_chk/dk18.json", "utf8"));
const SEEDS = +(process.env.NSEEDS || 12), want = (process.argv[2] || "Early Only,Afternoon Only,Sun-Mon,SEA @ SF,NO @ CIN,NE @ LAC").split(",");
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
(async () => { const tot = {};
  for (const label of want) { const src = dk.slates.find((s) => s.label === label); if (!src) { console.log(label, "not found"); continue; }
    for (const plan of [Array(5).fill("aggressive"), ["aggressive", "aggressive", "aggressive", "balanced", "balanced"]]) { const pn = plan[4] === "balanced" ? "3+2" : "5 aggr"; let base = null; const line = [];
      for (const [name, mk] of [["default", () => ({})], ["no limits", (rl) => ({ maxShared: rl.slots.length - 1, maxExposure: 5 })], ["correlation 0.65", (rl) => ({ maxShared: rl.slots.length - 1, maxExposure: 5, maxCorr: 0.65 })]]) { const o = [];
        for (let seed = 1; seed <= SEEDS; seed++) { const sl = D.readSalaryFile(text(src)), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, proj, {});
          const r = await D.generate(pool, proj.model, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, plan, seed: seed * 53 + 7, reportSims: 4000, ...mk(rl) });
          if (r.error) { console.log(label, r.error); break; } const A = r.lineups, a = (f) => A.reduce((s, l) => s + f(l), 0) / A.length; o.push({ any: r.set.anyTop, cash: r.set.anyCash, proj: a((l) => l.proj), sh: r.pairs.shared, corr: r.pairs.corr }); }
        if (!o.length) continue; const m = (f) => o.reduce((s, x) => s + f(x), 0) / o.length; if (!base) base = o;
        const d = o.map((x, i) => x.any - base[i].any), md = d.reduce((s, x) => s + x, 0) / d.length, sd = Math.sqrt(d.reduce((s, x) => s + (x - md) ** 2, 0) / (d.length - 1) / d.length), dc = o.map((x, i) => x.cash - base[i].cash), mc = dc.reduce((s, x) => s + x, 0) / dc.length, sc = Math.sqrt(dc.reduce((s, x) => s + (x - mc) ** 2, 0) / (dc.length - 1) / dc.length);
        line.push(`${name}: top ${(100 * m((x) => x.any)).toFixed(2)}%${name === "default" ? "" : ` (${md >= 0 ? "+" : ""}${(100 * md).toFixed(2)} ± ${(100 * sd).toFixed(2)})`}, cash ${(100 * m((x) => x.cash)).toFixed(1)}%${name === "default" ? "" : ` (${mc >= 0 ? "+" : ""}${(100 * mc).toFixed(1)} ± ${(100 * sc).toFixed(1)})`}, proj ${m((x) => x.proj).toFixed(1)}, pair ${m((x) => x.sh).toFixed(1)} shared / ${m((x) => x.corr).toFixed(2)}`);
        const k = name + "|" + pn + "|" + (src.format); (tot[k] = tot[k] || []).push([md, mc]); }
      console.log(`${label} (${src.format}, ${pn}) | ` + line.join(" | ")); } }
  console.log("\nAVERAGE CHANGE vs default across slates (top slice points, cash points):"); Object.keys(tot).filter((k) => !k.startsWith("default")).forEach((k) => { const v = tot[k]; console.log("  ", k, "slates", v.length, "| any top", (100 * v.reduce((s, x) => s + x[0], 0) / v.length).toFixed(2), "| any cash", (100 * v.reduce((s, x) => s + x[1], 0) / v.length).toFixed(2), "| better on top in", v.filter((x) => x[0] > 0).length, "of", v.length); });
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
