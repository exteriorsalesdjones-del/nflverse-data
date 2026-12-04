// Run 16 (Fri Dec 4 2026): the frozen engine on every DraftKings slate of the weekend, with Friday's live files.
// For each slate: who is left out and why, and one default set of five (3 aggressive + 2 balanced, fixed limits).
// Checks each set: five lineups, every spot filled, within the cap, nobody who is listed out, the limits kept.
// Reads copies of the live data/dfs.json and data/dfs_dk.json; writes nothing.
//   PROJ=<dfs.json> DK=<dfs_dk.json> node research/experiments/friday_slates_check.js
const fs = require("fs"), path = require("path"), D = require(path.join(__dirname, "../../artifact/dfs.js"));
const proj = JSON.parse(fs.readFileSync(process.env.PROJ, "utf8")), dk = JSON.parse(fs.readFileSync(process.env.DK, "utf8"));
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
(async () => { let bad = 0, sets = 0; const t0 = Date.now();
  console.log(`projections ${proj.generated_at} (Week ${proj.week}, injury report Week ${proj.inj_week}); salaries ${dk.fetched_at}; ${dk.slates.length} slates`);
  for (const src of dk.slates) { const sl = D.readSalaryFile(text(src)), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, proj, {}), P = pool.players;
    const site = P.filter((p) => p.out && p.outBy === "site"), rep = P.filter((p) => p.out && p.outBy === "report"), qs = P.filter((p) => !p.out && (p.status === "Q" || p.status === "QUESTIONABLE"));
    const siteProj = site.filter((p) => p.app !== null && p.app !== undefined && p.app >= 5).sort((a, b) => b.app - a.app);
    const r = await D.generate(pool, proj.model, { rules: rl, plan: ["aggressive", "aggressive", "aggressive", "balanced", "balanced"], contest: { kind: "tournament", field: 100000, fee: 20 }, seed: 11 });
    const why = []; let L = r.lineups || [];
    if (r.error) why.push(r.error); else { sets++;
      if (L.length !== 5) why.push(L.length + " lineups");
      for (const l of L) { if (l.slots.length !== rl.slots.length || l.slots.some((x) => !x.player)) why.push("an empty spot"); if (l.salary > rl.cap) why.push("over the cap"); if (l.slots.some((x) => x.player.out)) why.push("a player who is out"); }
      const ids = L.map((l) => new Set(l.slots.map((x) => x.player.id))), cnt = {}; ids.forEach((s) => s.forEach((id) => { cnt[id] = (cnt[id] || 0) + 1; }));
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if ([...ids[i]].filter((id) => ids[j].has(id)).length > r.diversity.maxShared && !r.diversity.loosened) why.push("two lineups share more than " + r.diversity.maxShared);
      if (Math.max(0, ...Object.values(cnt)) > r.diversity.maxExposure && !r.diversity.loosened) why.push("a player in more than " + r.diversity.maxExposure); }
    if (why.length) bad++;
    console.log(`${why.length ? "FAIL" : "ok  "} ${src.label.padEnd(15)} ${sl.format.padEnd(8)} players ${String(P.length).padStart(3)}, projected ${String(pool.stats.matched).padStart(3)}, left out by DraftKings' mark ${String(site.length).padStart(3)} (${siteProj.length} of them projected for 5+ points${siteProj.length ? ": " + siteProj.slice(0, 4).map((p) => p.name).join(", ") + (siteProj.length > 4 ? ", ..." : "") : ""}), by the injury report ${rep.length}, marked Q by DraftKings and kept ${qs.length}` +
      (r.error ? "" : `; set: mean projection ${(L.reduce((s, l) => s + l.proj, 0) / L.length).toFixed(1)}, salary ${Math.min(...L.map((l) => l.salary))}-${Math.max(...L.map((l) => l.salary))}, two share ${r.diversity.shared.toFixed(1)}, ${(r.ms / 1000).toFixed(1)} s${r.diversity.loosened ? ", limits loosened" : ""}`) + (why.length ? " | " + [...new Set(why)].join("; ") : "")); }
  console.log(`\n${sets} sets built on ${dk.slates.length} slates, ${bad} with a problem, ${((Date.now() - t0) / 1000).toFixed(0)} s in all`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
