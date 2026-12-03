// Run 12 (build day): the game-script set as the app now builds it (D.scriptBuild) on the archived real single-game
// slates, scored with the real DraftKings points. Also the two single-game rules as built into the app's builder.
//   node script_sets_app.js <dfs_archive.json>          env: SEEDS=11,23,37,41
// Sets of five per slate and seed:
//   old default      3 aggressive + 2 balanced, no single-game rule (the builder before today)
//   default          the same with "at most one running back per team" (today's default)
//   with defense rule  the same plus "no defense beside the opposing quarterback at captain" (off by default)
//   script set       the builder's best lineup with no script + one lineup for each of the four scripts
// "near-best" = a lineup of the set reached 80% of the best lineup that was possible in that game (exact search).
const fs = require("fs"), path = require("path"), D = require(path.join(__dirname, "..", "..", "artifact", "dfs.js"));
const model = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "refresh", "dfs_model.json"), "utf8")), M = { dist: model.dist, corr: model.corr };
const arc = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), SEEDS = (process.env.SEEDS || "11,23,37,41").split(",").map(Number);
const q = (v) => `"${String(v).replace(/"/g, '""')}"`, mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null), r1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / Math.max(1, a.length - 1)); }, pm = (a) => `${mean(a) >= 0 ? "+" : ""}${mean(a).toFixed(2)} ± ${(1.645 * sd(a) / Math.sqrt(a.length)).toFixed(2)}`;
const realized = (away, home) => (home - away >= 10 ? "home" : away - home >= 10 ? "away" : away + home >= 51 ? "shootout" : away + home <= 37 ? "low" : "close");
const games = [];
Object.keys(arc.weeks).forEach((wk) => Object.keys(arc.weeks[wk].games).forEach((id) => { const g = arc.weeks[wk].games[id], m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(g.kickoff_et || ""); if (!m) return;
  const h = +m[4], t = D.parseGame(`${g.away}@${g.home} ${m[2]}/${m[3]}/${m[1]} ${String(h % 12 || 12).padStart(2, "0")}:${m[5]}${h >= 12 ? "PM" : "AM"} ET`); games.push({ id, wk, away: t.away, home: t.home, ms: t.startMs, score: g.score || null, late: !!g.late }); }));
// the true best single-game lineup for given player values (as in research/dfs_scripts_replay.js)
function exactShowdown(P, val, cap) { const U = 100, W = Math.floor(cap / U), teams = [...new Set(P.map((p) => p.team))]; let best = -Infinity;
  P.forEach((c, ci) => { const cs = Math.round((c.cptSalary || c.salary * 1.5) / U); if (cs > W) return; const cm = 1 << teams.indexOf(c.team), dp = new Float64Array(6 * (W + 1) * 4).fill(-Infinity), at = (k, w, m) => (k * (W + 1) + w) * 4 + m; dp[at(0, cs, cm)] = 1.5 * val[ci];
    P.forEach((p, pi) => { if (pi === ci) return; const sp = Math.round(p.salary / U), v = val[pi], bit = 1 << teams.indexOf(p.team);
      for (let k = 4; k >= 0; k--) for (let w = W - sp; w >= 0; w--) for (let m = 0; m < 4; m++) { const cur = dp[at(k, w, m)]; if (cur === -Infinity) continue; const j = at(k + 1, w + sp, m | bit); if (cur + v > dp[j]) dp[j] = cur + v; } });
    const need = teams.length > 1 ? 3 : cm; for (let w = 0; w <= W; w++) if (dp[at(5, w, need)] > best) best = dp[at(5, w, need)]; });
  return best; }

async function one(key) { const sl = arc.slates[key], t = D.parseGame(sl.games[0]), g = games.find((x) => x.away === t.away && x.home === t.home && Math.abs(x.ms - t.startMs) < 36 * 3600000);
  if (!g || !g.score) return null; const W = arc.weeks[g.wk], find = (o, name, pos, team) => Object.keys(o || {}).map((k) => o[k]).find((v) => (pos === "DST" ? v[2] === "DST" && v[1] === team : v[2] !== "DST" && D.normName(v[0]) === D.normName(name) && v[1] === team));
  const lines = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"], base = [], act = {};
  sl.players.forEach((r, i) => { const [name, pos, team, salary] = r, st = r[5] || "", id = String(100000 + i), p = find(W.players, name, pos, team), a = find(W.results, name, pos, team);
    [["CPT", String(200000 + i), Math.round(salary * 1.5)], ["FLEX", id, salary]].forEach(([rp, rid, sal]) => lines.push([pos, q(`${name} (${rid})`), q(name), rid, rp, sal, q(sl.games[0]), team, 0, st].join(",")));
    act[id] = a ? a[4] : 0; if (p && p[4] !== null) base.push({ id, name, team, pos, proj: p[4], floor: p[5], ceil: p[6], own: null }); });
  const slate = D.readSalaryFile(lines.join("\n")), rl = D.rules("dk:showdown"), pool = () => D.buildPool(slate, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: { rows: base } });
  const score = (lu) => lu.slots.reduce((s, x) => s + (x.captain ? lu.capPtsMult : 1) * (act[x.player.id] || 0), 0), gameKey = slate.players[0].game;
  const best = exactShowdown(slate.players, slate.players.map((p) => act[p.id] || 0), rl.cap), out = { label: sl.label, score: g.score, realized: realized(g.score[0], g.score[1]), best: r1(best), sets: {}, matched: [], twoBacks: 0, defQb: 0 };
  const put = (name, L) => { const v = L.map(score), o = (out.sets[name] = out.sets[name] || { best: [], avg: [], near: [] }); o.best.push(Math.max(...v)); o.avg.push(mean(v)); o.near.push(Math.max(...v) >= 0.8 * best ? 1 : 0); };
  for (const seed of SEEDS) { const contest = { kind: "tournament", field: 10000, fee: 5, maxPerUser: 20 }, plan = ["aggressive", "aggressive", "aggressive", "balanced", "balanced"], b = { rules: rl, contest, sims: 1000, seed };
    const old = await D.generate(pool(), M, { ...b, plan, single: { oneRb: false } }); put("old default", old.lineups);
    out.twoBacks += old.lineups.filter((l) => { const c = {}; l.slots.forEach((x) => { if (x.player.pos === "RB") c[x.player.team] = (c[x.player.team] || 0) + 1; }); return Object.values(c).some((v) => v > 1); }).length;
    out.defQb += old.lineups.filter((l) => l.slots[0].player.pos === "QB" && l.slots.some((x) => x.player.pos === "DST" && x.player.team !== l.slots[0].player.team)).length;
    put("default", (await D.generate(pool(), M, { ...b, plan })).lineups);
    put("with defense rule", (await D.generate(pool(), M, { ...b, plan, single: { oneRb: true, noDstVsQb: true } })).lineups);
    const s = await D.scriptBuild(pool(), M, b, 5, { spread: gameKey }); if (s.error) throw new Error(s.error); put("script set", s.lineups);
    const hit = s.lineups.find((l) => l.script && l.script[0].id === out.realized); if (hit) out.matched.push(score(hit)); }
  Object.keys(out.sets).forEach((k) => Object.keys(out.sets[k]).forEach((m) => { out.sets[k][m] = mean(out.sets[k][m]); })); out.matched = out.matched.length ? mean(out.matched) : null;
  return out; }

(async () => { const res = [];
  for (const key of Object.keys(arc.slates)) { if (arc.slates[key].format !== "showdown") continue; const r = await one(key); if (!r) continue; res.push(r);
    console.log(`${r.label} ${r.score[0]}-${r.score[1]} (${r.realized}) best possible ${r.best} | ` + Object.keys(r.sets).map((k) => `${k}: best ${r1(r.sets[k].best)}, avg ${r1(r.sets[k].avg)}`).join(" | ") + (r.matched !== null ? ` | lineup for what happened ${r1(r.matched)}` : "")); }
  const names = Object.keys(res[0].sets), col = (k, m) => res.map((r) => r.sets[k][m]);
  console.log(`\n${res.length} graded single-game slates, ${SEEDS.length} seeds each (per-slate averages; ± is a 90% range over slates)`);
  names.forEach((k) => console.log(`${k}: best of five ${r1(mean(col(k, "best")))}, average lineup ${r1(mean(col(k, "avg")))}, a lineup near-best ${(100 * mean(col(k, "near"))).toFixed(0)}%`));
  const d = (a, b, m) => res.map((r) => r.sets[a][m] - r.sets[b][m]);
  console.log(`one back per team (default minus old default): best of five ${pm(d("default", "old default", "best"))}, average lineup ${pm(d("default", "old default", "avg"))}; old-default lineups with two backs from one team: ${res.reduce((s, r) => s + r.twoBacks, 0)} of ${res.length * SEEDS.length * 5}`);
  console.log(`defense rule on top (minus default): best of five ${pm(d("with defense rule", "default", "best"))}, average lineup ${pm(d("with defense rule", "default", "avg"))}; old-default lineups with a quarterback captain and the other defense: ${res.reduce((s, r) => s + r.defQb, 0)}`);
  console.log(`script set minus default: best of five ${pm(d("script set", "default", "best"))}, average lineup ${pm(d("script set", "default", "avg"))}; script set's best was higher on ${res.filter((r) => r.sets["script set"].best > r.sets.default.best).length} of ${res.length} slates`);
  const fit = res.filter((r) => r.matched !== null); console.log(`games that ended in a named script: ${fit.length}; the lineup built for it ${r1(mean(fit.map((r) => r.matched)))} against the default set's average lineup ${r1(mean(fit.map((r) => r.sets.default.avg)))} and best ${r1(mean(fit.map((r) => r.sets.default.best)))}`);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
