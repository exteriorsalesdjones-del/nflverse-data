// Late swap on past Classic slates (Dec 7 2026, on top of Version 232). For each slate: build lineups with the app's
// pregame projections (archive) the app's default way (automatic, tournament); at the first afternoon kickoff the early
// games are over, so their players are locked with their real points. Then each way of swapping is applied and every
// lineup is scored with real DraftKings points. A second check draws the games from the app's own model many times
// (early games first, then the late ones) and does the same.
// usage: ROOT=<src> node late_swap_replay.js <archive.json> <slateId> <out.json> [n] [seeds] [sims]
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, D = require(path.join(ROOT, "artifact", "dfs.js"));
const model = JSON.parse(fs.readFileSync(path.join(ROOT, "refresh", "dfs_model.json"), "utf8")), M = { dist: model.dist, corr: model.corr };
const arc = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), sid = process.argv[3], OUT = process.argv[4];
const N = +(process.argv[5] || 20), SEEDS = (process.argv[6] || "11,23").split(",").map(Number), NS = +(process.argv[7] || 300);
const sl = arc.slates[sid], wk = sl.start_et < "2026-12-02" ? "2026-12" : "2026-13", W = arc.weeks[wk];
const pj = {}, act = {};
Object.entries(W.players).forEach(([id, v]) => { pj[v[2] === "DST" ? "DST|" + v[1] : D.normName(v[0]) + "|" + v[1]] = v; });
Object.entries(W.results).forEach(([id, v]) => { act[v[2] === "DST" ? "DST|" + v[1] : D.normName(v[0]) + "|" + v[1]] = v[4]; });
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const lines = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"], up = [], A = {}, HAS = {};
sl.players.forEach((r, i) => { const [name, pos, team, salary, gi] = r, st = r[5] || "", id = String(100000 + i), k = pos === "DST" ? "DST|" + team : D.normName(name) + "|" + team, p = pj[k];
  lines.push([pos, q(`${name} (${id})`), q(name), id, pos === "QB" ? "QB" : pos === "DST" ? "DST" : pos + "/FLEX", salary, q(sl.games[gi]), team, 0, st].join(","));
  A[id] = k in act ? act[k] : 0; HAS[id] = k in act;
  if (p && p[4] !== null) up.push({ id, name, team, pos, proj: p[4], floor: p[5], ceil: p[6], own: null }); });
const slate = D.readSalaryFile(lines.join("\n")), rl = D.rules("dk:classic");
const pool = D.buildPool(slate, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: { rows: up } });
// the swap moment: one minute before the first Sunday afternoon kickoff (4:05 or 4:25 PM ET)
const starts = [...new Set(pool.players.map((p) => p.startMs).filter(Boolean))].sort((a, b) => a - b);
const late = starts.find((t) => { const d = new Date(t); return d.getUTCDay() === 0 && d.getUTCHours() >= 21; }), NOW = late - 60000;
// news known by then: a late-game starter (projected 8+) with no stat line at all did not play (inactives are out ~90 minutes before kickoff)
const news = pool.players.filter((p) => p.startMs >= late && p.proj !== null && p.proj >= 8 && !HAS[p.id] && p.pos !== "DST");
const P = pool.players.filter((p) => !p.out), val = new Float64Array(P.length); P.forEach((p, j) => { p._v = j; val[j] = A[p.id] || 0; });
const opt = D.solve(P, val, rl, { locked: [], exclude: {} }), best = opt.error ? null : (opt.players || []).reduce((t, p) => t + (A[p.id] || 0), 0);
const score = (lu, S) => lu.slots.reduce((t, x) => t + ((S || A)[x.player.id] || 0), 0);
const scoresAt = (S) => { const o = {}; pool.players.forEach((p) => { if (p.startMs && p.startMs <= NOW) o[p.id] = S[p.id] || 0; }); return o; };
const lockedAt = (lus) => lus.map((lu) => lu.slots.filter((x) => x.player.startMs <= NOW).length);
// the ways: none = keep; fix = only players who are out; one = each lineup on its own (the app's current button, no set rules);
// reopt = whole set, best projection; chase = whole set, aiming by how the started players did
function arms(lus, S) { const sc = scoresAt(S), o = {};
  o.none = lus;
  o.fix = D.lateSwapSet(lus, pool, rl, { now: NOW, lateSwap: true, mode: "fix" }).lineups.map((r, i) => r.res.lineup || lus[i]);
  o.one = lus.map((lu) => { const r = D.lateSwap(lu, pool, rl, { now: NOW, lateSwap: true, mode: "reoptimize" }); return r.lineup || lu; });
  o.reopt = D.lateSwapSet(lus, pool, rl, { now: NOW, lateSwap: true, mode: "reoptimize", scores: sc }).lineups.map((r, i) => r.res.lineup || lus[i]);
  o.chase = D.lateSwapSet(lus, pool, rl, { now: NOW, lateSwap: true, mode: "chase", scores: sc }).lineups.map((r, i) => r.res.lineup || lus[i]);
  o.ceiling = D.lateSwapSet(lus, pool, rl, { now: NOW, lateSwap: true, mode: "chase", aim: 1 }).lineups.map((r, i) => r.res.lineup || lus[i]);
  return o; }
const lateShare = (lus) => { const c = {}; lus.forEach((lu) => lu.slots.forEach((x) => { if (x.player.startMs > NOW) c[x.player.id] = (c[x.player.id] || 0) + 1; })); return Math.max(0, ...Object.values(c)) / lus.length; };
const dupes = (lus) => lus.length - new Set(lus.map((l) => D.lineupKey(l))).size;
(async () => { const out = { sid, label: sl.label, week: wk, games: sl.games.length, now: new Date(NOW).toISOString(), lateGames: [...new Set(pool.players.filter((p) => p.startMs > NOW).map((p) => p.game))].length,
    news: news.map((p) => p.name + " " + p.team), best, real: {}, sim: {} };
  news.forEach((p) => { p.out = true; p.status = "O"; });
  for (const seed of SEEDS) { const t0 = Date.now();
    news.forEach((p) => { p.out = false; p.status = ""; });       // the build was made before the news
    const res = await D.autoBuild(pool, M, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 5, maxPerUser: 150 }, sims: 1000, seed }, N);
    news.forEach((p) => { p.out = true; p.status = "O"; });
    if (res.error) { console.log(sid, seed, res.error); continue; }
    const lus = res.lineups; lus.forEach((l) => { l.key = D.lineupKey(l); });
    const o = arms(lus, A);
    Object.entries(o).forEach(([arm, ls]) => { const s = ls.map((l) => score(l)), r = out.real[arm] = out.real[arm] || [];
      r.push({ seed, bestLineup: Math.max(...s), avg: s.reduce((a, b) => a + b, 0) / s.length, scores: s, changed: ls.filter((l, i) => D.lineupKey(l) !== lus[i].key).length, topLate: lateShare(ls), dupes: dupes(ls), newsLeft: ls.filter((l) => l.slots.some((x) => x.player.out)).length }); });
    // model check: draw the slate NS times; early-game points decide the chase, all points score the lineups
    const sim = D.simulate(pool.players.map((p) => Object.assign({}, p, { out: false })), M, NS, seed + 7), ix = {}; sim.players.forEach((p, j) => { ix[p.id] = j; });
    const acc = {};
    for (let s = 0; s < NS; s++) { const S = {}; pool.players.forEach((p) => { const j = ix[p.id]; S[p.id] = j === undefined ? 0 : sim.sims[j * NS + s]; });
      news.forEach((p) => { S[p.id] = 0; });
      const Pv = P.filter((p) => !p.out); Pv.forEach((p, j) => { p._v = j; }); const v2 = Float64Array.from(Pv.map((p) => S[p.id] || 0)), o2 = D.solve(Pv, v2, rl, { locked: [], exclude: {} });
      const bestS = o2.error ? null : o2.players.reduce((t, p) => t + (S[p.id] || 0), 0);
      Object.entries(arms(lus, S)).forEach(([arm, ls]) => { const sc = ls.map((l) => score(l, S)), a = acc[arm] = acc[arm] || { best: 0, avg: 0, r80: 0, r85: 0, n: 0, bests: [] }, b = Math.max(...sc); a.bests.push(Math.round(b * 10) / 10);
        a.best += b; a.avg += sc.reduce((x, y) => x + y, 0) / sc.length; a.n++; if (bestS) { if (b >= 0.8 * bestS) a.r80++; if (b >= 0.85 * bestS) a.r85++; } }); }
    Object.entries(acc).forEach(([arm, a]) => { (out.sim[arm] = out.sim[arm] || []).push({ seed, best: a.best / a.n, avg: a.avg / a.n, r80: a.r80 / a.n, r85: a.r85 / a.n, n: a.n, bests: a.bests }); });
    console.log(sl.label, sid, seed, lus.length, "lineups", ((Date.now() - t0) / 1000).toFixed(0) + "s"); }
  fs.writeFileSync(OUT, JSON.stringify(out)); })().catch((e) => { console.error(e); process.exit(1); });
