// Run 9, which default limit binds at five lineups? Lift one at a time on a Week 13 multi-game slate.
//   node exp12b.js <projections.json> <slates.json> <label>
const fs = require("fs"); const S = process.env.S, D = require(S + "/prop_research/dfs_corr2.js");
const proj = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), dk = JSON.parse(fs.readFileSync(process.argv[3], "utf8")), src = dk.slates.find((s) => s.label === process.argv[4]), SEEDS = +(process.env.NSEEDS || 12);
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
(async () => { for (const [name, extra] of [["default", {}], ["exposure limit lifted only (a player may be in all five)", { maxExposure: 5 }], ["shared-player limit lifted only (two lineups may share 8 of 9)", { maxShared: 8 }], ["both lifted", { maxShared: 8, maxExposure: 5 }]]) { const o = [];
    for (let seed = 1; seed <= SEEDS; seed++) { const sl = D.readSalaryFile(text(src)), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, proj, {});
      const r = await D.generate(pool, proj.model, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, plan: Array(5).fill("aggressive"), seed: seed * 53 + 7, reportSims: 4000, ...extra });
      o.push({ any: r.set.anyTop, cash: r.set.anyCash, sh: r.pairs.shared, keys: r.lineups.map((l) => l.key).join("/") }); }
    console.log(`${src.label}, 5 aggressive, ${name}: top ${(100 * mean(o.map((x) => x.any))).toFixed(2)}%, cash ${(100 * mean(o.map((x) => x.cash))).toFixed(1)}%, pair ${mean(o.map((x) => x.sh)).toFixed(1)} shared`); }
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
