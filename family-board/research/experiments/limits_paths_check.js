// Queue entry "exposure" (Dec 7 2026), checked at the merge: do the player limits hold in every way the page builds
// lineups? The entry's unit tests use the two fixture files with made-up projections. This runs each build the page
// can start (ui/src/dfs.jsx build(), ui/src/tonight.jsx buildAll()) on the real slates in the data folder, with the
// same arguments, and counts every player and captain in the result against the limits.
// It checks that the limits hold. It does not say whether limits make lineups better (research/exposure/ covers that).
//   DATA=<folder with dfs.json, dfs_dk.json, bets.json, odds_feed.json> node research/experiments/limits_paths_check.js
const fs = require("fs"), path = require("path");
const DFS = require("../../artifact/dfs.js");
const DATA = process.env.DATA, J = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const proj = J("dfs.json"), dk = J("dfs_dk.json"), bets = J("bets.json"), feed = J("odds_feed.json"), model = proj.model || {};
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
// the page's own conversion of an imported slate (ui/src/dfs.jsx slateFromDk)
const slateOf = (sl) => DFS.readSalaryFile(["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n"));
const props = { index: DFS.propsIndex(+bets.week === +proj.week ? bets.props : [], feed && +feed.week === +proj.week ? feed.rows : []), week: proj.week };
let bad = 0, runs = 0;
const count = (L) => { const e = {}, c = {}; L.forEach((l) => l.slots.forEach((x, i) => { e[x.player.id] = (e[x.player.id] || 0) + 1; if (!i && l.slots[0].captain) c[x.player.id] = (c[x.player.id] || 0) + 1; })); return { e, c }; };
// res: a build result; n: lineups asked for (the number the share is taken of); lim: the limits; locked: ids not held to them
function audit(label, res, n, lim, names, locked) {
  runs++; if (!res || res.error) { console.log(`  ${label}: no lineups (${res ? res.error : "no result"})`); return res; }
  const L = DFS.limitsFor(lim, n), { e, c } = count(res.lineups), over = [];
  Object.keys(e).forEach((id) => { if (locked && locked[id]) return; if (e[id] > DFS.limitOf(L, id)) over.push(`${names[id]} in ${e[id]} (limit ${DFS.limitOf(L, id)})`); });
  Object.keys(c).forEach((id) => { if (locked && locked[id]) return; if (c[id] > DFS.cptLimitOf(L, id)) over.push(`${names[id]} captain ${c[id]} times (limit ${DFS.cptLimitOf(L, id)})`); });
  const most = Math.max(...Object.values(e)), mostC = Object.values(c).length ? Math.max(...Object.values(c)) : null, said = (res.warnings || []).filter((w) => /player limits|limit for him/.test(w));
  console.log(`  ${label}: ${res.lineups.length} of ${n} lineups; most-used player in ${most}${mostC === null ? "" : `, most-used captain ${mostC}`}; ${over.length ? "BROKEN: " + over.join("; ") : "limits held"}; results line ${res.limits && res.limits.text ? "shown" : "NOT shown"}${said.length ? `; says: ${said.join(" | ")}` : res.lineups.length < n ? "; fewer lineups with NO note about the limits" : ""}`);
  if (over.length) bad++; return res; }

(async () => {
  for (const sl of dk.slates) {
    const slate = slateOf(sl), key = slate.key || `${slate.site}:${slate.type}`, rl = DFS.rules(key), pool = DFS.buildPool(slate, proj, { props });
    const names = Object.fromEntries(pool.players.map((p) => [p.id, p.name])), contest = { kind: "tournament", field: 20000, fee: 5, prizes: 85000, maxPerUser: 20 };
    const base0 = { rules: rl, contest, locks: [], cptLock: undefined, exclude: {}, existing: [], sims: 1500, useOwnership: pool.hasOwnership, single: rl.single ? { oneRb: true, noDstVsQb: false } : undefined };
    const mix = (n) => Array.from({ length: n }, (_, i) => (i % 5 === 4 ? "balanced" : "aggressive"));
    console.log(`\n${sl.label} (${key}, ${pool.players.filter((p) => p.proj !== null && !p.out).length} players with a projection)`);
    // a plain build first: who the builder uses most, so the limits below bite
    const plain = await DFS.generate(pool, model, { ...base0, plan: mix(10), risk: 0.5, valueEmphasis: 0.5 }); if (plain.error) { console.log("  plain build failed:", plain.error); bad++; continue; }
    const pc = count(plain.lineups), byUse = Object.entries(pc.e).sort((a, b) => b[1] - a[1]).map((x) => x[0]), byCap = Object.entries(pc.c).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    console.log(`  no limits, 10 lineups: most-used player ${names[byUse[0]]} in ${pc.e[byUse[0]]}${rl.single ? `, most-used captain ${names[byCap[0]]} ${pc.c[byCap[0]]} times` : ""}`);
    const lim = rl.single ? { pct: 0.4, cpt: 2, players: { [byCap[0]]: { cpt: 0 }, [byUse[1]]: { pct: 0 }, [byUse[2]]: { cpt: 1 } } } : { pct: 0.4, players: { [byUse[0]]: { pct: 0.2 }, [byUse[1]]: { pct: 0 } } };
    console.log(`  limits used below, of 10: ${DFS.limitsText(DFS.limitsFor(lim, 10), names)}`);
    const base = { ...base0, limits: lim };
    audit("set it yourself (10)", await DFS.generate(pool, model, { ...base, plan: mix(10), risk: 0.5, valueEmphasis: 0.5 }), 10, lim, names);
    audit("set it yourself (20)", await DFS.generate(pool, model, { ...base, plan: mix(20), risk: 0.5, valueEmphasis: 0.5 }), 20, lim, names);
    const sty = DFS.styleSpecs(DFS.styleMix(10), 10, {});
    audit("build styles, the mix (10)", await DFS.generate(pool, model, { ...base, specs: sty.specs, risk: sty.risk, valueEmphasis: 0.5 }), 10, lim, names);
    audit("automatic (10)", await DFS.autoBuild(pool, model, base, 10), 10, lim, names);
    const game = (pool.players.find((p) => p.game) || {}).game;
    if (rl.single && game) {
      audit("game scripts, one of each (5)", await DFS.scriptBuild(pool, model, base, 5, { spread: game }), 5, lim, names);
      audit(`game scripts, all ${DFS.SCRIPT_IDS[0]} (5)`, await DFS.scriptBuild(pool, model, base, 5, { scripts: { [game]: DFS.SCRIPT_IDS[0] } }), 5, lim, names); }
    const C = [1960, 2745, 9512].map((f, i) => ({ id: "c" + i, siteId: "c" + i, name: "F" + f, field: f, fee: 10, prizes: f * 8, maxPerUser: 1, kind: "tournament" }));
    // three contests: a share of 3 lineups. 70% is 2 of 3; the 40% above would be 1 of 3 (every player once), which no slate here can fill
    const lim3 = { pct: 0.7, players: rl.single ? { [byUse[0]]: { pct: 0.34 }, [byCap[0]]: { cpt: 0 }, [byUse[1]]: { pct: 0 } } : { [byUse[0]]: { pct: 0.34 }, [byUse[1]]: { pct: 0 } } };
    console.log(`  limits used for 3 contests: ${DFS.limitsText(DFS.limitsFor(lim3, 3), names)}`);
    audit("one lineup for each of 3 contests", await DFS.buildForContests(pool, model, { ...base, limits: lim3, contest: undefined, existing: [], keepApart: [] }, C), 3, lim3, names);
    const none = await DFS.buildForContests(pool, model, { ...base, contest: undefined, existing: [], keepApart: [] }, C); runs++;
    console.log(`  one lineup for each of 3 contests, every player in 1 of 3 at most: ${none.error ? `no lineups, and it says: ${none.error}` : `${none.lineups.length} lineups`}`);
    if (none.error ? !/player limits/.test(none.error) : count(none.lineups).e && Math.max(...Object.values(count(none.lineups).e)) > 1) { console.log("  BROKEN: a limit nothing can meet was loosened, or the reason is not given"); bad++; }
    // Your contests tonight: single-entry contests as one set, and each multi-entry contest's script plan
    const night = { rules: rl, locks: [], cptLock: undefined, exclude: {}, limits: lim, sims: 1500, useOwnership: pool.hasOwnership, single: base0.single };
    audit("tonight, 3 single-entry contests", await DFS.buildForContests(pool, model, { ...night, limits: lim3, contest: undefined, existing: [], allowOne: true, keepApart: [] }, C), 3, lim3, names);
    if (rl.single) { const T = DFS.gppTemplates(pool, {}), chalk = DFS.chalkCaptains(pool, 2);
      for (const n of [10, 20]) { const o = { n, scripts: T.map((t) => t.id), avoid: chalk }, plainG = await DFS.gppBuild(pool, model, { ...night, limits: undefined }, { ...contest, maxPerUser: n }, o);
        console.log(`  tonight, a ${n}-entry contest, no limits: ${plainG.error ? plainG.error : `${plainG.lineups.length} of ${n} lineups; most-used player in ${Math.max(...Object.values(count(plainG.lineups).e))}`}`);
        audit(`tonight, a ${n}-entry contest`, await DFS.gppBuild(pool, model, night, { ...contest, maxPerUser: n }, o), n, lim, names); } }
    // a locked player is not held to the limits, and a note says so
    const lk = byUse[0], r = audit(`set it yourself (10), ${names[lk]} locked`, await DFS.generate(pool, model, { ...base, locks: [lk], plan: mix(10), risk: 0.5, valueEmphasis: 0.5 }), 10, lim, names, { [lk]: 1 });
    if (r && !r.error && !(r.warnings || []).some((w) => /locked into every lineup/.test(w))) { console.log("  BROKEN: no note about the locked player"); bad++; }
    // limits nothing can meet: fewer lineups, with a note, never a looser limit
    audit("set it yourself (20), nobody in more than 10%", await DFS.generate(pool, model, { ...base0, limits: { pct: 0.1 }, plan: mix(20), risk: 0.5, valueEmphasis: 0.5 }), 20, { pct: 0.1 }, names);
  }
  console.log(`\n${runs} builds checked; ${bad ? bad + " with a broken limit or a failed build" : "no limit was exceeded in any of them"}.`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
