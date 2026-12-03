// Run 11: does the app's simulation weaken the ties between players before it draws a game?
// simulate() in artifact/dfs.js builds one tie matrix per game from model.corr and, if that matrix is not usable,
// multiplies every tie by 0.85 until it is. This repeats that loop on a real player pool and reports the factor each
// game ended on, and the tie the simulation then actually produced between each quarterback and his top receiver.
//   node tie_weakening.js <projections.json> <slates.json> <slate label>
const fs = require("fs"), path = require("path"), D = require(path.join(__dirname, "..", "..", "artifact", "dfs.js"));
const proj = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), dk = JSON.parse(fs.readFileSync(process.argv[3], "utf8")), src = dk.slates.find((s) => s.label === process.argv[4]);
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = (sl) => ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
function chol(C, n) { const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = C[i * n + j]; for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
    if (i === j) { if (s <= 1e-9) return null; L[i * n + i] = Math.sqrt(s); } else L[i * n + j] = s / L[j * n + j]; }
  return L; }
const sl = D.readSalaryFile(text(src)), pool = D.buildPool(sl, proj, {}).players, corr = proj.model.corr;
const P = pool.filter((p) => p.proj !== null && p.curve && !p.out), games = {}, top = {};
P.forEach((p) => { (games[p.game || p.team] = games[p.game || p.team] || []).push(p); if (p.pos === "WR" && (!top[p.team] || p.proj > top[p.team].proj)) top[p.team] = p; });
const role = (p) => (p.pos === "WR" && top[p.team] === p ? "WR1" : p.pos), look = (a, b, same) => { const x = role(a), y = role(b), t = same ? corr.same : corr.opp; let v = t[x + "|" + y]; if (v === undefined) v = t[y + "|" + x]; return v || 0; };
const fsAll = [];
Object.keys(games).forEach((g) => { const a = games[g], m = a.length, C = new Float64Array(m * m); let L = null, f = 1, used = 1, tries = 0;
  while (!L && tries++ < 30) { for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) C[i * m + j] = i === j ? 1 : f * look(a[i], a[j], a[i].team === a[j].team); L = chol(C, m); used = f; f *= 0.85; }
  fsAll.push(L ? used : 0); console.log(`${src.label} | ${g} | ${m} players in the draw | ties multiplied by ${L ? used.toFixed(3) : "0 (never usable: drawn untied)"}`); });
// what the simulation then produces: tie between each quarterback's and his top receiver's simulated scores (rank tie)
const sim = D.simulate(pool, proj.model, 6000, 77), n = sim.n, rank = (v) => { const o = Array.from(v.keys()).sort((a, b) => v[a] - v[b]), r = new Float64Array(v.length); o.forEach((k, i) => { r[k] = i; }); return r; };
const cor = (x, y) => { let mx = 0, my = 0; for (let i = 0; i < x.length; i++) { mx += x[i]; my += y[i]; } mx /= x.length; my /= x.length; let a = 0, b = 0, c = 0; for (let i = 0; i < x.length; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; } return a / Math.sqrt(b * c); };
const vec = (p) => sim.sims.subarray(p._i * n, p._i * n + n), out = [];
sim.players.filter((p) => p.pos === "QB" && p.proj >= 12).forEach((qb) => { const w = top[qb.team]; if (!w || w._i === undefined) return; out.push(cor(rank(vec(qb)), rank(vec(w)))); });
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
console.log(`${src.label} | games ${fsAll.length}, weakened in ${fsAll.filter((f) => f < 0.999).length}, average factor ${mean(fsAll).toFixed(3)}, smallest ${Math.min(...fsAll).toFixed(3)} | table tie quarterback-top receiver ${corr.same["QB|WR1"]} | simulated rank tie, average over ${out.length} quarterbacks ${mean(out).toFixed(3)} (range ${Math.min(...out).toFixed(2)} to ${Math.max(...out).toFixed(2)})`);
