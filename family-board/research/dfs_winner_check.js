// Check a published real winning lineup against our own numbers (research; nothing in the app uses it).
// Given an archived slate and the players of a lineup a site published, it reports for each player: salary, the
// projection and ceiling the app had kept, the points our grading gives him, and how often the builder's assumed field
// used him. Then the lineup as a whole: our graded total (to compare with the published score: a check of our scoring
// against the site's own), our projected total, and the assumed field's combined ownership (to compare with a
// published one).
//
//   node research/dfs_winner_check.js <dfs_archive.json> <slate label> <published total> "Name 1;Name 2;...;TEAM DST"
const fs = require("fs"), path = require("path");
const D = require("../artifact/dfs.js");
const model = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "refresh", "dfs_model.json"), "utf8")), M = { dist: model.dist, corr: model.corr };
const arc = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), label = process.argv[3], published = +process.argv[4], names = String(process.argv[5] || "").split(";").map((s) => s.trim()).filter(Boolean);
const q = (v) => `"${String(v).replace(/"/g, '""')}"`, r1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10), r2 = (v) => Math.round(v * 100) / 100;
const games = [];
Object.keys(arc.weeks).forEach((wk) => Object.keys(arc.weeks[wk].games).forEach((id) => { const g = arc.weeks[wk].games[id], m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(g.kickoff_et || ""); if (!m) return;
  const h = +m[4], t = D.parseGame(`${g.away}@${g.home} ${m[2]}/${m[3]}/${m[1]} ${String(h % 12 || 12).padStart(2, "0")}:${m[5]}${h >= 12 ? "PM" : "AM"} ET`); games.push({ id, wk, away: t.away, home: t.home, ms: t.startMs }); }));
const key = Object.keys(arc.slates).find((k) => arc.slates[k].label === label && arc.slates[k].format === "classic"), sl = arc.slates[key];
if (!sl) { console.error("no classic slate labelled", label); process.exit(1); }
const gmap = sl.games.map((s) => { const t = D.parseGame(s); return games.find((g) => g.away === t.away && g.home === t.home && Math.abs(g.ms - t.startMs) < 36 * 3600000); });
const lines = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"], up = [], act = {}, info = {};
sl.players.forEach((r, i) => { const [name, pos, team, salary, gi] = r, id = String(100000 + i), W = arc.weeks[gmap[gi].wk], find = (o) => Object.keys(o || {}).map((k) => o[k]).find((v) => (pos === "DST" ? v[2] === "DST" && v[1] === team : v[2] !== "DST" && D.normName(v[0]) === D.normName(name) && v[1] === team));
  const p = find(W.players), a = find(W.results);
  lines.push([pos, q(`${name} (${id})`), q(name), id, pos === "QB" ? "QB" : pos === "DST" ? "DST" : pos + "/FLEX", salary, q(sl.games[gi]), team, 0, r[5] || ""].join(","));
  act[id] = a ? a[4] : 0; info[id] = { name, pos, team, salary, proj: p ? p[4] : null, ceil: p ? p[6] : null, graded: !!a, status: r[5] || "" };
  if (p && p[4] !== null) up.push({ id, name, team, pos, proj: p[4], floor: p[5], ceil: p[6], own: null }); });
const slate = D.readSalaryFile(lines.join("\n")), rl = D.rules("dk:classic"), pool = D.buildPool(slate, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: { rows: up } });
const pick = (n) => { const dst = /^([A-Z]{2,3}) DST$/.exec(n); if (dst) return slate.players.find((p) => p.pos === "DST" && p.team === D.normTeam(dst[1]));
  const exact = slate.players.filter((p) => D.normName(p.name) === D.normName(n)); if (exact.length === 1) return exact[0];
  const last = slate.players.filter((p) => p.pos !== "DST" && D.normName(p.name).endsWith(D.normName(n))).sort((a, b) => b.salary - a.salary); return last[0] || null; };      // a bare surname: the dearest player with it

(async () => { const own = {}; let nField = 0; const mine = {}; let nMine = 0;
  for (const seed of [11, 23]) for (const plan of [["aggressive", "aggressive", "aggressive", "balanced", "balanced"], Array(5).fill("ceiling"), Array(5).fill("balanced")]) {
    const res = await D.generate(pool, M, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20, maxPerUser: 150 }, plan, sims: 1000, seed, debugField: plan[0] === "aggressive" });
    (res.fieldLineups || []).forEach((l) => { nField++; l.slots.forEach((x) => { own[x.player.id] = (own[x.player.id] || 0) + 1; }); });
    res.lineups.forEach((l) => { nMine++; l.slots.forEach((x) => { mine[x.player.id] = (mine[x.player.id] || 0) + 1; }); }); }
  const pct = (id) => 100 * (own[id] || 0) / nField; let sal = 0, proj = 0, pts = 0, ownSum = 0, noProj = 0; const rows = [];
  names.forEach((n) => { const p = pick(n); if (!p) { rows.push({ asked: n, found: false }); return; } const i = info[p.id];
    sal += i.salary; pts += act[p.id]; ownSum += pct(p.id); if (i.proj === null) noProj++; else proj += i.proj;
    rows.push({ asked: n, name: i.name, pos: i.pos, team: i.team, salary: i.salary, projected: i.proj, ceiling: i.ceil, scored: act[p.id], above_ceiling: i.ceil !== null && act[p.id] > i.ceil, assumed_field_pct: r1(pct(p.id)), in_our_30_lineups: mine[p.id] || 0, status: i.status }); });
  const top = Object.keys(own).sort((a, b) => own[b] - own[a]).slice(0, 8).map((id) => `${info[id].name} ${r1(pct(id))}%`);
  const out = { slate: label, published_total: published, our_graded_total: r2(pts), gap: r2(pts - published), salary: sal, our_projected_total: r1(proj), players_without_a_projection: noProj, assumed_field_combined_pct: r1(ownSum), assumed_field_lineups: nField,
                assumed_field_most_used: top, players: rows };
  console.log(JSON.stringify(out, null, 1)); fs.writeFileSync(path.join(__dirname, "dfs_winner_check_results.json"), JSON.stringify(out, null, 1));
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
