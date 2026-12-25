// Added at the merge of queue entry dfs-150-easy (Dec 25 2026). The entry's notes say the faster set picker makes
// "the same picks exactly" at 5 and 20 lineups. This builds the same sets with the engine from before the entry and
// the engine now, on the same slate, settings and seed, and compares the lineups one by one.
//   OLD=<dfs.js from before the entry> DATA=<folder with the live data/*.json> [SLATES=id,id] [SEEDS=1,2] node research/dfs_150/same_picks.js
const path = require("path"), { execFileSync } = require("child_process");
if (process.env.ONE) {   // one engine, one slate: print the lineups as JSON
  const { D, pool, model, rl } = require("./pool.js");
  (async () => { const out = {};
    for (const seed of (process.env.SEEDS || "1,2").split(",").map(Number)) for (const n of [5, 20]) for (const mode of ["style", "plan"]) {
      const sty = D.styleSpecs(D.styleMix(n), n, {}), base = { rules: rl, contest: { kind: "tournament", field: 100000, fee: 5, maxPerUser: 150 }, locks: [], exclude: {}, existing: [], sims: 1500, seed, single: rl.single ? { oneRb: true } : undefined, valueEmphasis: 0.5 };
      const t0 = Date.now(), r = await D.generate(pool, model, mode === "style" ? { ...base, specs: sty.specs, risk: sty.risk } : { ...base, plan: Array.from({ length: n }, (_, i) => (i < Math.ceil(n * 0.6) ? "aggressive" : "balanced")), risk: 0.6 });
      out[`${mode} n=${n} seed=${seed}`] = r.error ? { error: r.error } : { keys: r.lineups.map((l) => l.key), anyTop: r.set.anyTop, anyCash: r.set.anyCash, warnings: r.warnings, ms: Date.now() - t0 }; }
    process.stdout.write(JSON.stringify(out)); })();
} else {
  const { dk } = require("./pool.js"), slates = process.env.SLATES ? process.env.SLATES.split(",").map(Number) : [dk.slates.find((s) => s.format === "classic").id, dk.slates.find((s) => s.format === "showdown").id];
  let bad = 0, all = 0;
  for (const id of slates) { const sl = dk.slates.find((s) => s.id === id), run = (eng) => JSON.parse(execFileSync(process.execPath, [__filename], { env: { ...process.env, ONE: "1", SLATE: String(id), ENG: eng }, maxBuffer: 1 << 26 }).toString());
    const a = run(path.resolve(process.env.OLD)), b = run(path.join(__dirname, "../../artifact/dfs.js"));
    for (const k of Object.keys(a)) { all++; const same = JSON.stringify(a[k].keys) === JSON.stringify(b[k].keys) && a[k].anyTop === b[k].anyTop && a[k].anyCash === b[k].anyCash && JSON.stringify(a[k].warnings) === JSON.stringify(b[k].warnings); if (!same) bad++;
      console.log(`${same ? "SAME " : "DIFFERENT "}${sl.label} (${sl.format}) ${k}: ${(a[k].keys || []).length} lineups, before ${a[k].ms} ms, now ${b[k].ms} ms${same ? "" : " | before " + JSON.stringify(a[k]).slice(0, 200) + " | now " + JSON.stringify(b[k]).slice(0, 200)}`); } }
  console.log(`${all - bad} of ${all} builds the same before and now`); process.exit(bad ? 1 : 0);
}
