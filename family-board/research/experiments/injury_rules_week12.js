// Run 13: what the injury rules as built would have done in Week 12 2026 (one week; a small sample).
//   node injury_rules_week12.js <week 12 dfs.json> <dfs_archive.json>
// For every player the Week 12 projection file carried a status for: his projection, what the rule does, what he scored.
const fs = require("fs"), path = require("path"), D = require(path.join(__dirname, "..", "..", "artifact", "dfs.js"));
const proj = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), arc = JSON.parse(fs.readFileSync(process.argv[3], "utf8")), W = arc.weeks[proj.season + "-" + String(proj.week).padStart(2, "0")];
const cv = ((proj.model || {}).dist || {}).yard_cv || {}, graded = new Set(Object.keys(W.games).filter((g) => W.games[g].score)), rows = [];
Object.keys(proj.players).forEach((id) => { const p = proj.players[id]; if (!p.inj || !graded.has(p.g)) return; const r = W.results[id]; rows.push({ n: p.n, pos: p.p, inj: p.inj, proj: D.points(p.c, "dk", cv), act: r ? r[4] : 0, played: !!r }); });
const sum = (a, k) => a.reduce((s, x) => s + x[k], 0), f1 = (v) => v.toFixed(1), grp = (f) => rows.filter(f);
console.log(`projection file made ${proj.generated_at}, Week ${proj.week}; ${rows.length} players with a status in graded games`);
const out = grp((r) => /^(Out|Doubt)/.test(r.inj)), q = grp((r) => r.inj === "Questionable" && D.INJ.positions[r.pos]), qq = grp((r) => r.inj === "Questionable" && !D.INJ.positions[r.pos]), ina = grp((r) => r.inj === "Inactive");
console.log(`Out or Doubtful (left out by the rule): ${out.length} players, ${out.filter((r) => r.played).length} played; projected ${f1(sum(out, "proj"))} points in all, scored ${f1(sum(out, "act"))}`);
console.log(`Questionable backs, receivers, tight ends (counted at 70%): ${q.length} players, ${q.filter((r) => r.played).length} played; projected ${f1(sum(q, "proj"))}, at 70% ${f1(0.7 * sum(q, "proj"))}, scored ${f1(sum(q, "act"))}`);
q.forEach((r) => console.log(`   ${r.n} ${r.pos}: projected ${f1(r.proj)}, at 70% ${f1(0.7 * r.proj)}, scored ${f1(r.act)}${r.played ? "" : " (did not play)"}`));
console.log(`Questionable quarterbacks (flag only): ${qq.length}; inactive on the roster list (flag only): ${ina.length} players, ${ina.filter((r) => r.played).length} played, projected ${f1(sum(ina, "proj"))}, scored ${f1(sum(ina, "act"))}`);
