// Queue entry "exposure" (Dec 7 2026), checked at the merge: with no limit set, does the patched builder give the same
// lineups as the one that was live before it? Runs every build path on the real slates with both copies of
// artifact/dfs.js and compares the lineups (order included) and the notes.
//   node research/experiments/limits_off_same_check.js <folder holding the earlier artifact/dfs.js> <this family-board folder> <data folder>
// The earlier copy: git show <commit>:family-board/artifact/dfs.js (and line_moves.js beside it) into <folder>/artifact/.
const fs = require("fs"), path = require("path");
const [A, B, DATA] = process.argv.slice(2), J = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const proj = J("dfs.json"), dk = J("dfs_dk.json"), bets = J("bets.json"), feed = J("odds_feed.json"), model = proj.model || {};
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
async function run(DFS) { const out = {};
  for (const sl of dk.slates) { const slate = DFS.readSalaryFile(["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n"));
    const props = { index: DFS.propsIndex(+bets.week === +proj.week ? bets.props : [], feed && +feed.week === +proj.week ? feed.rows : []), week: proj.week };
    const rl = DFS.rules(slate.key), pool = DFS.buildPool(slate, proj, { props }), contest = { kind: "tournament", field: 20000, fee: 5, prizes: 85000, maxPerUser: 20 };
    const base = { rules: rl, contest, locks: [], cptLock: undefined, exclude: {}, existing: [], sims: 1500, useOwnership: pool.hasOwnership, single: rl.single ? { oneRb: true, noDstVsQb: false } : undefined };
    const mix = (n) => Array.from({ length: n }, (_, i) => (i % 5 === 4 ? "balanced" : "aggressive")), keys = (r) => (r.error ? "ERR " + r.error : r.lineups.map((l) => l.key).join(" / ") + " || " + (r.warnings || []).join(" | "));
    const put = (k, r) => { out[sl.label + ": " + k] = keys(r); };
    put("manual 10", await DFS.generate(pool, model, { ...base, plan: mix(10), risk: 0.5, valueEmphasis: 0.5 }));
    put("manual 20", await DFS.generate(pool, model, { ...base, plan: mix(20), risk: 0.5, valueEmphasis: 0.5 }));
    const sty = DFS.styleSpecs(DFS.styleMix(10), 10, {}); put("styles 10", await DFS.generate(pool, model, { ...base, specs: sty.specs, risk: sty.risk, valueEmphasis: 0.5 }));
    put("auto 5", await DFS.autoBuild(pool, model, base, 5)); put("auto 10", await DFS.autoBuild(pool, model, base, 10));
    const game = (pool.players.find((p) => p.game) || {}).game;
    if (rl.single) { put("scripts spread 5", await DFS.scriptBuild(pool, model, base, 5, { spread: game })); put("scripts fixed 5", await DFS.scriptBuild(pool, model, base, 5, { scripts: { [game]: DFS.SCRIPT_IDS[0] } })); }
    const C = [1960, 2745, 9512].map((f, i) => ({ id: "c" + i, siteId: "c" + i, name: "F" + f, field: f, fee: 10, prizes: f * 8, maxPerUser: 1, kind: "tournament" }));
    put("3 contests", await DFS.buildForContests(pool, model, { ...base, contest: undefined, existing: [], keepApart: [] }, C));
    put("tonight singles", await DFS.buildForContests(pool, model, { rules: rl, locks: [], exclude: {}, sims: 1500, useOwnership: pool.hasOwnership, single: base.single, contest: undefined, existing: [], allowOne: true, keepApart: [] }, C.slice(0, 2)));
    if (rl.single) { const T = DFS.gppTemplates(pool, {}), chalk = DFS.chalkCaptains(pool, 2);
      for (const n of [5, 10, 20]) put("tonight multi " + n, await DFS.gppBuild(pool, model, { rules: rl, locks: [], exclude: {}, sims: 1500, useOwnership: pool.hasOwnership, single: base.single }, { ...contest, maxPerUser: n }, { n, scripts: T.map((t) => t.id), avoid: chalk })); } }
  return out; }
(async () => { const a = await run(require(path.join(A, "artifact/dfs.js"))), b = await run(require(path.join(B, "artifact/dfs.js"))); let diff = 0;
  Object.keys(a).forEach((k) => { const same = a[k] === b[k]; if (!same) diff++; console.log((same ? "same  " : "DIFFERENT  ") + k + (same ? ` (${a[k].startsWith("ERR") ? a[k] : a[k].split(" || ")[0].split(" / ").length + " lineups"})` : `\n   live: ${a[k].slice(0, 300)}\n   new:  ${b[k].slice(0, 300)}`)); });
  console.log(`${Object.keys(a).length - diff} of ${Object.keys(a).length} builds identical`); process.exit(diff ? 1 : 0); })().catch((e) => { console.error("FAILED", e); process.exit(1); });
