// Run 14 (Dec 3 2026): check of the score-correlation rule as BUILT into artifact/dfs.js, against the limits it replaces.
// Real Week 13 DraftKings salaries and the app's Week 13 projections as published on Dec 3; nothing here writes anywhere.
// "old" = the fixed limits the app used until now for five lineups on a multi-game slate (two lineups share at most 6 of 9,
// one player in at most 4 of 5), still the default; "new" = the score rule as built (scores of two lineups correlate at most
// 0.65, in place of both limits; settings.scoreRule). The log beside this file was made while the rule was briefly the
// default; the lineups are the same either way. Its result (level on Main, ahead on Thu-Mon) is why it became a choice.
// Every rate is measured on 4,000 simulated slates that were not used to build or choose the lineups.
//   S=<scratch> node research/experiments/corr_rule_port_check.js [slate labels, comma separated]
const fs = require("fs"), path = require("path"); const S = process.env.S, D = require(path.join(__dirname, "../../artifact/dfs.js"));
const proj = JSON.parse(fs.readFileSync(process.env.PROJ || S + "/pub15/live/data/dfs.json", "utf8")), dk = JSON.parse(fs.readFileSync(process.env.DK || S + "/sync2/livedata/data/dfs_dk.json", "utf8"));
const SEEDS = +(process.env.NSEEDS || 8), want = (process.argv[2] || "Main,Thu-Mon").split(",");
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
const se = (d) => { const m = d.reduce((s, x) => s + x, 0) / d.length; return [m, Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / (d.length - 1) / d.length)]; };
(async () => { const all = [];
  for (const label of want) { const src = dk.slates.find((s) => s.label === label); if (!src) { console.log(label, "not found"); continue; }
    for (const plan of [Array(5).fill("aggressive"), ["aggressive", "aggressive", "aggressive", "balanced", "balanced"]]) { const pn = plan[4] === "balanced" ? "3 aggressive + 2 balanced" : "5 aggressive", rows = {};
      for (const [name, extra] of [["old", { maxShared: 6, maxExposure: 4 }], ["new", { scoreRule: true }]]) { rows[name] = [];
        for (let seed = 1; seed <= SEEDS; seed++) { const sl = D.readSalaryFile(text(src)), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, proj, {});
          const r = await D.generate(pool, proj.model, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, plan, seed: seed * 53 + 7, reportSims: 4000, ...extra });
          if (r.error) { console.log(label, r.error); break; }
          rows[name].push({ any: r.set.anyTop, cash: r.set.anyCash, proj: r.lineups.reduce((s, l) => s + l.proj, 0) / r.lineups.length, sh: r.diversity.shared, corr: r.diversity.corr, rule: r.diversity.rule, loose: r.diversity.loosened ? 1 : 0, ms: r.ms,
            all5: Object.values(r.lineups.reduce((m, l) => { l.slots.forEach((x) => { m[x.player.id] = (m[x.player.id] || 0) + 1; }); return m; }, {})).filter((n) => n === r.lineups.length).length }); } }
      const m = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length, o = rows.old, n = rows.new; if (!o.length || o.length !== n.length) continue;
      const [dt, st] = se(n.map((x, i) => x.any - o[i].any)), [dc, sc] = se(n.map((x, i) => x.cash - o[i].cash));
      const line = (a) => `top slice ${(100 * m(a, (x) => x.any)).toFixed(2)}%, cash ${(100 * m(a, (x) => x.cash)).toFixed(1)}%, projection ${m(a, (x) => x.proj).toFixed(1)}, two lineups share ${m(a, (x) => x.sh).toFixed(1)} and correlate ${m(a, (x) => x.corr).toFixed(2)}, players in all five ${m(a, (x) => x.all5).toFixed(1)}, loosened in ${a.filter((x) => x.loose).length} of ${a.length}, ${(m(a, (x) => x.ms) / 1000).toFixed(1)} s (rule: ${a[0].rule})`;
      console.log(`${label}, ${pn}, ${o.length} seeds\n  old: ${line(o)}\n  new: ${line(n)}\n  change: top slice ${dt >= 0 ? "+" : ""}${(100 * dt).toFixed(2)} ± ${(100 * st).toFixed(2)} points (ahead in ${n.filter((x, i) => x.any > o[i].any).length} of ${o.length} seeds), cash ${dc >= 0 ? "+" : ""}${(100 * dc).toFixed(1)} ± ${(100 * sc).toFixed(1)}`);
      all.push([dt, st, dc, sc]); } }
  if (all.length) console.log(`\nCells: ${all.length}; top slice ahead in ${all.filter((x) => x[0] > 0).length}, clearly (more than two standard errors) in ${all.filter((x) => x[0] > 2 * x[1]).length}, clearly behind in ${all.filter((x) => x[0] < -2 * x[1]).length}; mean change ${(100 * all.reduce((s, x) => s + x[0], 0) / all.length).toFixed(2)} points; cash mean change ${(100 * all.reduce((s, x) => s + x[2], 0) / all.length).toFixed(1)} (from ${(100 * Math.min(...all.map((x) => x[2]))).toFixed(1)} to ${(100 * Math.max(...all.map((x) => x[2]))).toFixed(1)})`);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
