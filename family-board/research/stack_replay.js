// Stack rules on real results: rebuild past Classic slates with the app's pregame projections (archive), the app's
// default way of building (automatic, tournament), with each stack rule against none; score with real DraftKings points.
// usage: ROOT=<src> node stack_test.js <archive.json> <slateId> <out.json> [n] [seeds]
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, D = require(path.join(ROOT, "artifact", "dfs.js"));
const model = JSON.parse(fs.readFileSync(path.join(ROOT, "refresh", "dfs_model.json"), "utf8")), M = { dist: model.dist, corr: model.corr };
const arc = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), sid = process.argv[3], OUT = process.argv[4];
const N = +(process.argv[5] || 20), SEEDS = (process.argv[6] || "11,23").split(",").map(Number);
const sl = arc.slates[sid], wk = sl.start_et < "2026-12-02" ? "2026-12" : "2026-13", W = arc.weeks[wk];
const pj = {}, act = {};
Object.entries(W.players).forEach(([id, v]) => { pj[v[2] === "DST" ? "DST|" + v[1] : D.normName(v[0]) + "|" + v[1]] = v; });
Object.entries(W.results).forEach(([id, v]) => { act[v[2] === "DST" ? "DST|" + v[1] : D.normName(v[0]) + "|" + v[1]] = v[4]; });
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const lines = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"], up = [], A = {}, nm = {};
let noAct = 0;
sl.players.forEach((r, i) => { const [name, pos, team, salary, gi] = r, st = r[5] || "", id = String(100000 + i), k = pos === "DST" ? "DST|" + team : D.normName(name) + "|" + team, p = pj[k];
  lines.push([pos, q(`${name} (${id})`), q(name), id, pos === "QB" ? "QB" : pos === "DST" ? "DST" : pos + "/FLEX", salary, q(sl.games[gi]), team, 0, st].join(","));
  nm[id] = name + " " + team; A[id] = k in act ? act[k] : 0; if (!(k in act)) noAct++;
  if (p && p[4] !== null) up.push({ id, name, team, pos, proj: p[4], floor: p[5], ceil: p[6], own: null }); });
const slate = D.readSalaryFile(lines.join("\n")), rl = D.rules("dk:classic");
const pool = D.buildPool(slate, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: { rows: up } });
// best possible lineup in hindsight
const P = pool.players.filter((p) => !p.out), val = new Float64Array(P.length); P.forEach((p, j) => { p._v = j; val[j] = A[p.id] || 0; });
const opt = D.solve(P, val, rl, { locked: [], exclude: {} }); const best = opt.error ? null : (opt.players || []).reduce((t, p) => t + (A[p.id] || 0), 0);
const ARMS = { none: null, qb1: { min: 1 }, qb2: { min: 2 }, qb1b: { min: 1, bringBack: true }, qb2b: { min: 2, bringBack: true } };
const score = (lu) => lu.slots.reduce((t, x) => t + (A[x.player.id] || 0), 0);
(async () => { const out = { sid, label: sl.label, week: wk, games: sl.games.length, players: sl.players.length, noAct, best, arms: {} };
  for (const [arm, stack] of Object.entries(ARMS)) { const rows = [];
    for (const seed of SEEDS) { const t0 = Date.now();
      const base = { rules: rl, contest: { kind: "tournament", field: 100000, fee: 5, maxPerUser: 150 }, sims: 1000, seed, ...(stack ? { stack } : {}) };
      const res = await D.autoBuild(pool, M, base, N);
      if (res.error) { console.log(sid, arm, seed, res.error); continue; }
      res.lineups.forEach((l) => rows.push({ seed, s: Math.round(score(l) * 100) / 100, proj: l.proj, type: l.type, stack: l.stack ? l.stack.label : null }));
      console.log(sl.label, arm, seed, res.lineups.length, "lineups", ((Date.now() - t0) / 1000).toFixed(0) + "s", res.auto && res.auto.picked ? res.auto.picked.label : ""); }
    out.arms[arm] = rows; }
  fs.writeFileSync(OUT, JSON.stringify(out)); })().catch((e) => { console.error(e); process.exit(1); });
