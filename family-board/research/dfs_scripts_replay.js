// Game-script builds on real single-game slates (owner's priority item A; research, nothing in the app uses it).
// For each archived Showdown slate whose game is graded:
//   - the default set: five lineups as the app builds them today (3 aggressive + 2 balanced);
//   - the script set: one lineup for each script (home controls, away controls, shootout, low-scoring), built from
//     projections multiplied by the lifts measured in research/game_scripts.py for that script, plus the app's single
//     best aggressive lineup. Each is labeled with its script.
// Everything is scored with the real DraftKings points from the graded archive.
//   node research/dfs_scripts_replay.js <dfs_archive.json>        env: SEEDS=11,23
const fs = require("fs"), path = require("path");
const D = require("../artifact/dfs.js");
const model = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "refresh", "dfs_model.json"), "utf8")), M = { dist: model.dist, corr: model.corr };
const LIFT = JSON.parse(fs.readFileSync(path.join(__dirname, "game_scripts_results.json"), "utf8")).lift;
const arc = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), SEEDS = (process.env.SEEDS || "11,23").split(",").map(Number);
const q = (v) => `"${String(v).replace(/"/g, '""')}"`, mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null), r1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);
const SCRIPTS = ["home controls", "away controls", "shootout", "low-scoring"];
const realized = (away, home) => (home - away >= 10 ? "home controls" : away - home >= 10 ? "away controls" : away + home >= 51 ? "shootout" : away + home <= 37 ? "low-scoring" : "close");
const games = [];
Object.keys(arc.weeks).forEach((wk) => Object.keys(arc.weeks[wk].games).forEach((id) => { const g = arc.weeks[wk].games[id], m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(g.kickoff_et || ""); if (!m) return;
  const h = +m[4], t = D.parseGame(`${g.away}@${g.home} ${m[2]}/${m[3]}/${m[1]} ${String(h % 12 || 12).padStart(2, "0")}:${m[5]}${h >= 12 ? "PM" : "AM"} ET`); games.push({ id, wk, away: t.away, home: t.home, ms: t.startMs, score: g.score || null, late: !!g.late }); }));

// The true best single-game lineup for given player values: every captain in turn, then an exact search over salary
// for the five other spots (salaries are whole hundreds), with at least one player from each team.
function exactShowdown(P, val, cap) { const U = 100, W = Math.floor(cap / U), teams = [...new Set(P.map((p) => p.team))]; let best = { v: -Infinity };
  P.forEach((c, ci) => { const cs = Math.round((c.cptSalary || c.salary * 1.5) / U); if (cs > W) return; const cm = 1 << teams.indexOf(c.team), others = P.filter((_, i) => i !== ci), n = others.length;
    const dp = new Float64Array(6 * (W + 1) * 4).fill(-Infinity), at = (k, w, m) => (k * (W + 1) + w) * 4 + m, take = []; dp[at(0, cs, cm)] = 1.5 * val[ci];
    others.forEach((p, oi) => { const sp = Math.round(p.salary / U), v = val[P.indexOf(p)], bit = 1 << teams.indexOf(p.team), tk = new Uint8Array(6 * (W + 1) * 4); take.push(tk);
      for (let k = 4; k >= 0; k--) for (let w = W - sp; w >= 0; w--) for (let m = 0; m < 4; m++) { const cur = dp[at(k, w, m)]; if (cur === -Infinity) continue; const j = at(k + 1, w + sp, m | bit); if (cur + v > dp[j]) { dp[j] = cur + v; tk[j] = m + 1; } } });      // remembers which team mix it came from
    const need = teams.length > 1 ? 3 : cm; let bw = -1, bv = -Infinity; for (let w = 0; w <= W; w++) if (dp[at(5, w, need)] > bv) { bv = dp[at(5, w, need)]; bw = w; }
    if (bv > best.v) { const names = []; let k = 5, w = bw, m = need;      // walk back through the items to name the five
      for (let oi = n - 1; oi >= 0 && k > 0; oi--) { const t = take[oi][at(k, w, m)]; if (!t) continue; const p = others[oi]; names.push(p.name); k--; w -= Math.round(p.salary / U); m = t - 1; }
      best = { v: bv, lineup: "CPT " + c.name + ", " + names.reverse().join(", ") }; } });
  return best; }

async function one(key) { const sl = arc.slates[key], t = D.parseGame(sl.games[0]), g = games.find((x) => x.away === t.away && x.home === t.home && Math.abs(x.ms - t.startMs) < 36 * 3600000);
  if (!g || !g.score) return null; const W = arc.weeks[g.wk], find = (o, name, pos, team) => Object.keys(o || {}).map((k) => o[k]).find((v) => (pos === "DST" ? v[2] === "DST" && v[1] === team : v[2] !== "DST" && D.normName(v[0]) === D.normName(name) && v[1] === team));
  const lines = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"], base = [], act = {};
  sl.players.forEach((r, i) => { const [name, pos, team, salary] = r, st = r[5] || "", id = String(100000 + i), p = find(W.players, name, pos, team), a = find(W.results, name, pos, team);
    [["CPT", String(200000 + i), Math.round(salary * 1.5)], ["FLEX", id, salary]].forEach(([rp, rid, sal]) => lines.push([pos, q(`${name} (${rid})`), q(name), rid, rp, sal, q(sl.games[0]), team, 0, st].join(",")));
    act[id] = a ? a[4] : 0; if (p && p[4] !== null) base.push({ id, name, team, pos, proj: p[4], floor: p[5], ceil: p[6], own: null }); });
  // roles from the projections kept before the game: QB1, RB1-2, WR1-3, TE1, DST, K (deeper players take the last role's lift)
  const role = {}; [g.away, g.home].forEach((tm) => ["QB", "RB", "WR", "TE", "DST", "K"].forEach((pos) => base.filter((p) => D.normTeam(p.team) === tm && p.pos === pos).sort((a, b) => b.proj - a.proj).forEach((p, i) => {
    role[p.id] = pos === "DST" || pos === "K" ? pos : pos + Math.min(i + 1, { QB: 1, RB: 2, WR: 3, TE: 1 }[pos]); })));
  const lift = (p, script) => { const home = D.normTeam(p.team) === g.home, k = script === "shootout" ? "shootout" : script === "low-scoring" ? "low" : (script === "home controls") === home ? "controls" : "controlled"; return (LIFT[k] || {})[role[p.id]] || 1; };
  const slate = D.readSalaryFile(lines.join("\n")), rl = D.rules("dk:showdown"), poolOf = (rows) => D.buildPool(slate, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: { rows } });
  const score = (lu) => lu.slots.reduce((s, x) => s + (x.captain ? lu.capPtsMult : 1) * (act[x.player.id] || 0), 0), names = (lu) => lu.slots.map((x) => (x.captain ? "CPT " : "") + x.player.name).join(", ");
  const out = { label: sl.label, score: g.score, realized: realized(g.score[0], g.score[1]), kept_before_kickoff: !g.late, default: { best: [], avg: [] }, scripts: { best: [], avg: [], matched: [] }, by_script: {}, lineups: {} };
  const hp = poolOf(slate.players.map((p) => ({ id: p.id, name: p.name, team: p.team, pos: p.pos, proj: Math.max(act[p.id] || 0, 0.01), floor: null, ceil: null, own: null }))).players; hp.forEach((p, i) => { p._v = i; });
  const hind = D.solve(hp, Float64Array.from(hp.map((p) => act[p.id] || 0)), rl, {}); out.solver_hindsight = hind.error ? null : r1(score(D.mkLineup(hind, rl)));
  const ex = exactShowdown(slate.players, slate.players.map((p) => act[p.id] || 0), rl.cap); out.hindsight = r1(ex.v); out.hindsight_lineup = ex.lineup;
  // the same comparison on the projections: does the app's solver find the true highest-projection lineup?
  const bp = poolOf(base).players.filter((p) => p.proj !== null && !p.out); bp.forEach((p, i) => { p._v = i; }); const hs = D.solve(bp, Float64Array.from(bp.map((p) => p.proj)), rl, {}), es = exactShowdown(bp, bp.map((p) => p.proj), rl.cap);
  out.proj_solver = hs.error ? null : r1(D.mkLineup(hs, rl).proj); out.proj_exact = r1(es.v);
  for (const seed of SEEDS) { const contest = { kind: "tournament", field: 10000, fee: 5, maxPerUser: 20 };
    const d = await D.generate(poolOf(base), M, { rules: rl, contest, plan: ["aggressive", "aggressive", "aggressive", "balanced", "balanced"], sims: 1000, seed }); const ds = d.lineups.map(score); out.default.best.push(Math.max(...ds)); out.default.avg.push(mean(ds));
    const set = [score(d.lineups[0])]; if (seed === SEEDS[0]) out.lineups["app's best aggressive"] = `${r1(set[0])}: ${names(d.lineups[0])}`;
    for (const s of SCRIPTS) { const rows = base.map((p) => { const f = lift(p, s); return { ...p, proj: p.proj * f, floor: p.floor === null ? null : p.floor * f, ceil: p.ceil === null ? null : p.ceil * f }; });
      const r = await D.generate(poolOf(rows), M, { rules: rl, contest, plan: ["aggressive"], sims: 1000, seed }); if (r.error) continue; const v = score(r.lineups[0]); set.push(v); (out.by_script[s] = out.by_script[s] || []).push(v);
      if (s === out.realized) out.scripts.matched.push(v); if (seed === SEEDS[0]) out.lineups[s] = `${r1(v)}: ${names(r.lineups[0])}`; }
    out.scripts.best.push(Math.max(...set)); out.scripts.avg.push(mean(set)); }
  ["default", "scripts"].forEach((k) => Object.keys(out[k]).forEach((m) => { out[k][m] = out[k][m].length ? r1(mean(out[k][m])) : null; })); Object.keys(out.by_script).forEach((s) => { out.by_script[s] = r1(mean(out.by_script[s])); });
  return out; }

(async () => { const res = [];
  for (const key of Object.keys(arc.slates)) { if (arc.slates[key].format !== "showdown") continue; const r = await one(key); if (!r) continue; res.push(r);
    console.log(`\n${r.label}  ${r.score[0]}-${r.score[1]}  (${r.realized}${r.kept_before_kickoff ? "; projections kept before kickoff" : ""})  best possible ${r.hindsight} [${r.hindsight_lineup}] | the app's solver handed the real scores found ${r.solver_hindsight} | highest projection: solver ${r.proj_solver}, exact ${r.proj_exact}`);
    console.log(`  default five: best ${r.default.best}, average ${r.default.avg} | script five: best ${r.scripts.best}, average ${r.scripts.avg}` + (r.scripts.matched !== null ? ` | the lineup built for what happened: ${r.scripts.matched}` : " | no script lineup was built for a close game"));
    console.log("  by script: " + SCRIPTS.map((s) => `${s} ${r.by_script[s]}`).join(", ")); }
  const m = (f) => r1(mean(res.map(f).filter((v) => v !== null && v !== undefined))), fit = res.filter((r) => r.scripts.matched !== null);
  const summary = { games: res.length, default_best: m((r) => r.default.best), script_best: m((r) => r.scripts.best), default_avg: m((r) => r.default.avg), script_avg: m((r) => r.scripts.avg), hindsight: m((r) => r.hindsight), solver_hindsight: m((r) => r.solver_hindsight), solver_short_of_best_in: res.filter((r) => r.solver_hindsight < r.hindsight - 0.05).length,
    proj_solver: m((r) => r.proj_solver), proj_exact: m((r) => r.proj_exact), solver_short_on_projection_in: res.filter((r) => r.proj_solver < r.proj_exact - 0.05).length,
    script_set_best_is_higher_in: res.filter((r) => r.scripts.best > r.default.best).length, games_with_a_named_script: fit.length, matched_lineup_avg: r1(mean(fit.map((r) => r.scripts.matched))), default_avg_same_games: r1(mean(fit.map((r) => r.default.avg))), default_best_same_games: r1(mean(fit.map((r) => r.default.best))),
    matched_beats_default_best_in: fit.filter((r) => r.scripts.matched > r.default.best).length, realized: res.reduce((o, r) => { o[r.realized] = (o[r.realized] || 0) + 1; return o; }, {}) };
  console.log("\nSUMMARY", JSON.stringify(summary, null, 1)); fs.writeFileSync(path.join(__dirname, "dfs_scripts_replay_results.json"), JSON.stringify({ archive_updated_at: arc.updated_at, seeds: SEEDS, summary, games: res }, null, 1));
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
