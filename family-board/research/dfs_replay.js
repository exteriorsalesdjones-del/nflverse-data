// Replay the lineup builder on archived slates and score the lineups with what the players really scored (research;
// nothing in the app uses it). Input: data/dfs_archive.json (salaries as last seen before lock, the projection each
// player carried into his game, and the graded results). For every slate whose games are all graded:
//   - the builder runs exactly as on the page, fed the archived projections, for three goals;
//   - each lineup is scored with the real DraftKings points (a player with no stat line scores 0);
//   - the same is done for the builder's assumed field (other lineups built from the same projections, each with its
//     own opinions), for the highest-projection lineup, and for the best lineup the solver finds when handed the real scores (hindsight).
// What it can say: whether our lineups out-scored projection-based lineups on real results, and how far any of them
// were from the best possible. What it cannot say: whether an entry would have cashed (no real field, no ownership).
//
//   node research/dfs_replay.js <dfs_archive.json> [slate label filter]      env: SEEDS=11,23  SIMS=1000
const fs = require("fs"), path = require("path");
const D = require(process.env.DFS_ENGINE || "../artifact/dfs.js");      // DFS_ENGINE: a trial copy of the engine; GEN: extra generator settings as JSON
const GEN = process.env.GEN ? JSON.parse(process.env.GEN) : {};
const ROOT = path.join(__dirname, "..");
const model = JSON.parse(fs.readFileSync(path.join(ROOT, "refresh", "dfs_model.json"), "utf8")), M = { dist: model.dist, corr: model.corr };
const arc = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), only = process.argv[3] || null;
const SEEDS = (process.env.SEEDS || "11,23").split(",").map(Number), SIMS = +(process.env.SIMS || 1000);
const PLANS = { "3 aggressive + 2 balanced": ["aggressive", "aggressive", "aggressive", "balanced", "balanced"], "5 highest ceiling": Array(5).fill("ceiling"), "5 balanced": Array(5).fill("balanced") };
const q = (v) => `"${String(v).replace(/"/g, '""')}"`, mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null), r1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);
const quant = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }, beat = (a, v) => a.filter((x) => x < v).length / a.length;

// every archived game, with its kickoff as a moment in time
const games = [];
Object.keys(arc.weeks).forEach((wk) => Object.keys(arc.weeks[wk].games).forEach((id) => { const g = arc.weeks[wk].games[id], m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(g.kickoff_et || ""); if (!m) return;
  const h = +m[4], t = D.parseGame(`${g.away}@${g.home} ${m[2]}/${m[3]}/${m[1]} ${String(h % 12 || 12).padStart(2, "0")}:${m[5]}${h >= 12 ? "PM" : "AM"} ET`);
  games.push({ id, wk, away: t.away, home: t.home, ms: t.startMs, graded: !!g.score, late: !!g.late }); }));
const index = {};      // week -> lookups by "name|team"
const ix = (wk) => index[wk] || (index[wk] = (() => { const W = arc.weeks[wk], o = { proj: {}, res: {} };
  Object.keys(W.players).forEach((k) => { const v = W.players[k]; o.proj[v[2] === "DST" ? "DST|" + v[1] : D.normName(v[0]) + "|" + v[1]] = v; });
  Object.keys(W.results || {}).forEach((k) => { const v = W.results[k]; o.res[v[2] === "DST" ? "DST|" + v[1] : D.normName(v[0]) + "|" + v[1]] = v; }); return o; })());

async function replay(key) { const sl = arc.slates[key], gmap = sl.games.map((s) => { const t = D.parseGame(s); return t && games.find((g) => g.away === t.away && g.home === t.home && Math.abs(g.ms - t.startMs) < 36 * 3600000); });
  if (gmap.some((g) => !g || !g.graded)) return { label: sl.label, format: sl.format, skipped: gmap.some((g) => !g) ? "a game is not in the archive" : "a game is not graded yet" };
  const lines = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"], up = [], act = {}; let projected = 0;
  sl.players.forEach((r, i) => { const [name, pos, team, salary, gi] = r, st = r[5] || "", id = String(100000 + i), g = gmap[gi], I = ix(g.wk), k = pos === "DST" ? "DST|" + team : D.normName(name) + "|" + team, p = I.proj[k], a = I.res[k];
    const row = (rp, rid, sal) => lines.push([pos, q(`${name} (${rid})`), q(name), rid, rp, sal, q(sl.games[gi]), team, 0, st].join(","));
    if (sl.format === "showdown") { row("CPT", String(200000 + i), Math.round(salary * 1.5)); row("FLEX", id, salary); } else row(pos === "QB" ? "QB" : pos === "DST" ? "DST" : pos + "/FLEX", id, salary);
    act[id] = a ? a[4] : 0; if (p && p[4] !== null) { up.push({ id, name, team, pos, proj: p[4], floor: p[5], ceil: p[6], own: null }); projected++; } });
  const slate = D.readSalaryFile(lines.join("\n")), rl = D.rules("dk:" + slate.format), pool = D.buildPool(slate, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: { rows: up } });
  const score = (lu) => lu.slots.reduce((s, x) => s + (x.captain ? lu.capPtsMult : 1) * (act[x.player.id] || 0), 0);
  const out = { label: sl.label, format: sl.format, games: sl.games.length, players: sl.players.length, projected, late: gmap.some((g) => g.late), plans: {}, field: null };
  // the best lineup the same solver finds when it is handed the real scores (every player eligible, listed out or not)
  const hp = D.buildPool(slate, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: { rows: slate.players.map((p) => ({ id: p.id, name: p.name, team: p.team, pos: p.pos, proj: Math.max(act[p.id] || 0, 0.01), floor: null, ceil: null, own: null })) } }).players;
  hp.forEach((p, i) => { p._v = i; }); const hind = D.solve(hp, Float64Array.from(hp.map((p) => act[p.id] || 0)), rl, {}); out.hindsight = hind.error ? null : r1(score(D.mkLineup(hind, rl)));
  const field = [], refs = [];
  for (const name of Object.keys(PLANS)) { const sc = [], pj = [], best = [];
    for (const seed of SEEDS) { const res = await D.generate(pool, M, { rules: rl, contest: { kind: "tournament", field: 10000, fee: 5, maxPerUser: 20 }, plan: PLANS[name], sims: SIMS, seed, debugField: field.length < SEEDS.length * 400, ...GEN });
      if (res.error) { out.plans[name] = { error: res.error }; break; }
      const s = res.lineups.map(score); sc.push(...s); pj.push(...res.lineups.map((l) => l.proj)); best.push(Math.max(...s));
      if (name === Object.keys(PLANS)[0]) { (res.fieldLineups || []).forEach((l) => field.push(score(l))); refs.push(score(res.reference)); } }
    if (!out.plans[name]) out.plans[name] = { lineups: sc.length, projected: r1(mean(pj)), scored: r1(mean(sc)), best_of_5: r1(mean(best)), all: sc.map(r1) }; }
  if (field.length) { out.field = { lineups: field.length, mean: r1(mean(field)), p50: r1(quant(field, 0.5)), p80: r1(quant(field, 0.8)), p90: r1(quant(field, 0.9)), p99: r1(quant(field, 0.99)), max: r1(Math.max(...field)) }; out.top_projection = r1(mean(refs));
    Object.values(out.plans).forEach((p) => { if (p.all) { p.field_beaten_avg = Math.round(100 * mean(p.all.map((v) => beat(field, v)))); p.field_beaten_best = Math.round(100 * beat(field, p.best_of_5)); } }); }
  return out; }

(async () => { const res = [];
  for (const key of Object.keys(arc.slates)) { if (only && !arc.slates[key].label.includes(only)) continue; const t0 = Date.now(), r = await replay(key); r.id = key; r.seconds = Math.round((Date.now() - t0) / 1000); res.push(r);
    if (r.skipped) { console.log(`${r.label} (${r.format}): skipped, ${r.skipped}`); continue; }
    console.log(`\n${r.label} (${r.format}, ${r.games} game${r.games > 1 ? "s" : ""}, ${r.projected} of ${r.players} players projected${r.late ? ", projections kept after kickoff" : ", projections kept BEFORE kickoff"}) [${r.seconds}s]`);
    console.log(`  assumed field (${r.field.lineups} lineups): average ${r.field.mean}, top fifth from ${r.field.p80}, top tenth from ${r.field.p90}, best ${r.field.max} | highest-projection lineup ${r.top_projection} | best possible in hindsight ${r.hindsight}`);
    Object.keys(r.plans).forEach((n) => { const p = r.plans[n]; console.log(p.error ? `  ${n}: ${p.error}` : `  ${n}: projected ${p.projected}, scored ${p.scored} on average (beat ${p.field_beaten_avg}% of the field), best of five ${p.best_of_5} (beat ${p.field_beaten_best}%)`); }); }
  const done = res.filter((r) => !r.skipped && r.field); const agg = (fmt) => { const rs = done.filter((r) => r.format === fmt); if (!rs.length) return null; const o = { slates: rs.length, field_mean: r1(mean(rs.map((r) => r.field.mean))), top_projection: r1(mean(rs.map((r) => r.top_projection))), hindsight: r1(mean(rs.map((r) => r.hindsight))), plans: {} };
    Object.keys(PLANS).forEach((n) => { const ps = rs.map((r) => r.plans[n]).filter((p) => p && !p.error); o.plans[n] = { scored: r1(mean(ps.map((p) => p.scored))), best_of_5: r1(mean(ps.map((p) => p.best_of_5))), projected: r1(mean(ps.map((p) => p.projected))), field_beaten_avg: Math.round(mean(ps.map((p) => p.field_beaten_avg))), field_beaten_best: Math.round(mean(ps.map((p) => p.field_beaten_best))) }; }); return o; };
  const summary = { classic: agg("classic"), showdown: agg("showdown") }; console.log("\nSUMMARY", JSON.stringify(summary, null, 1));
  if (!only && !process.env.DFS_ENGINE && !process.env.GEN) fs.writeFileSync(path.join(__dirname, "dfs_replay_results.json"), JSON.stringify({ archive_updated_at: arc.updated_at, seeds: SEEDS, sims: SIMS, note: "Scores are real DraftKings points from the graded archive; the field is the builder's own assumed field, not a real contest.", summary, slates: res }, null, 1));
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
