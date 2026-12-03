// Run 13: the weekly check exactly as the app runs it (D.weeklyCheck), on an archive file, with its timing.
//   node learning_check_app.js <dfs_archive.json> <out.json>      env: SIMS
const fs = require("fs"), path = require("path"), D = require(path.join(__dirname, "..", "..", "artifact", "dfs.js"));
const model = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "refresh", "dfs_model.json"), "utf8")), arc = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
(async () => { console.log(JSON.stringify(D.learnWeeks(arc))); const L = D.archiveList(arc); console.log(L.length, L.map((a) => a.label + (a.final ? "" : "*")).join(", "));
  const t0 = Date.now(); const wk = await D.weeklyCheck(arc, model, "2026-12", process.env.SIMS ? { sims: +process.env.SIMS } : {}, (f, l) => l && process.stdout.write(l + " "));
  console.log(`\n${wk.n} slates, skipped ${wk.skipped}, ${((Date.now() - t0) / 1000).toFixed(1)} s`); fs.writeFileSync(process.argv[3], JSON.stringify(wk));
  wk.slates.forEach((s) => console.log(s.l, s.s, "top", s.top, "base", s.b, JSON.stringify(s.c)));
  const sum = D.learnSummary({ weeks: { "2026-12": wk } }); sum.forEach((c) => console.log(c.id, JSON.stringify(c.weeks), JSON.stringify(c.verdict)));
  console.log("stored size", JSON.stringify(wk).length);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
