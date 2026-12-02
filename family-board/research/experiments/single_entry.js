// Run 9, single entry: with ONE lineup, which should it be? The builder's tournament pick ("aggressive"), its
// "balanced" pick, or simply the highest projection (the builder's reference lineup)? Default settings, fresh report
// simulations, 12 seeds a slate.
//   node exp13.js <projections.json> <slates.json> <labels> [results.json]
const fs = require("fs"); const S = process.env.S, D = require(S + "/prop_research/dfs_corr2.js");
const proj = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), dk = JSON.parse(fs.readFileSync(process.argv[3], "utf8")), want = process.argv[4].split(","), SEEDS = +(process.env.NSEEDS || 12);
const res = process.argv[5] ? JSON.parse(fs.readFileSync(process.argv[5], "utf8")).weeks.find((w) => w.week === proj.week) : null, real = {};
if (res) res.players.forEach((r) => { real[(r[2] === "DST" ? "DST" : D.normName(r[0])) + "|" + D.normTeam(r[1])] = r[4]; });
const pts = (l) => l.slots.reduce((t, x) => t + (real[(x.player.pos === "DST" ? "DST" : D.normName(x.player.name)) + "|" + D.normTeam(x.player.team)] || 0) * (x.captain ? (l.capPtsMult || 1.5) : 1), 0);
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length, se = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) / a.length); };
(async () => { const out = [];
  for (const label of want) { const src = dk.slates.find((s) => s.label === label); if (!src) { console.log(label, "not found"); continue; }
    for (const style of ["aggressive", "balanced"]) { const o = [];
      for (let seed = 1; seed <= SEEDS; seed++) { const sl = D.readSalaryFile(text(src)), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, proj, {});
        const r = await D.generate(pool, proj.model, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, plan: [style], seed: seed * 53 + 7, reportSims: 4000 });
        if (r.error) { console.log(label, r.error); break; } const l = r.lineups[0], ref = r.reference;
        o.push({ top: l.sim.top1, cash: l.sim.cash, proj: l.proj, p85: l.sim.p85, same: l.key === ref.key ? 1 : 0, rTop: ref.sim.top1, rCash: ref.sim.cash, rProj: ref.proj, rP85: ref.sim.p85, real: res ? pts(l) : null, rReal: res ? pts(ref) : null }); }
      const m = (f) => mean(o.map(f)), d = (f, g) => o.map((x) => f(x) - g(x));
      const row = { slate: label, format: src.format, style, seeds: o.length, top: m((x) => x.top), cash: m((x) => x.cash), proj: m((x) => x.proj), p85: m((x) => x.p85), sameAsReference: m((x) => x.same), refTop: m((x) => x.rTop), refCash: m((x) => x.rCash), refProj: m((x) => x.rProj), refP85: m((x) => x.rP85),
        dTop: mean(d((x) => x.top, (x) => x.rTop)), dTopSe: se(d((x) => x.top, (x) => x.rTop)), dCash: mean(d((x) => x.cash, (x) => x.rCash)), dCashSe: se(d((x) => x.cash, (x) => x.rCash)) };
      if (res) { row.real = m((x) => x.real); row.refReal = m((x) => x.rReal); }
      out.push(row);
      console.log(`${label} (${src.format}), one ${style} lineup: top 1% chance ${(100 * row.top).toFixed(2)}%, cash ${(100 * row.cash).toFixed(1)}%, proj ${row.proj.toFixed(1)}, 85th pct ${row.p85.toFixed(1)} | highest projection: top ${(100 * row.refTop).toFixed(2)}%, cash ${(100 * row.refCash).toFixed(1)}%, proj ${row.refProj.toFixed(1)}, 85th pct ${row.refP85.toFixed(1)} | difference: top ${(100 * row.dTop).toFixed(2)} ± ${(100 * row.dTopSe).toFixed(2)}, cash ${(100 * row.dCash).toFixed(1)} ± ${(100 * row.dCashSe).toFixed(1)} | same lineup in ${(100 * row.sameAsReference).toFixed(0)}% of runs` + (res ? ` | real points ${row.real.toFixed(1)} vs ${row.refReal.toFixed(1)}` : "")); } }
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
