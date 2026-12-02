// Single-game rules and script sets tested on every game 2021-2026 (owner's priority items B and A; research only).
// Input: the slates written by research/showdown_history.py (real results, the app's projections from earlier games,
// stand-in salaries). Every lineup here is the TRUE best under its objective (exact search over salary), so the
// comparisons are about the rule, not about a search that missed.
//
//   B1  no defense in a lineup whose captain is the opposing quarterback
//   B2  no two running backs from the same team
//   B3  captain chosen by ceiling, not by projection
//   A   a five-lineup set spread over the four scripts against a five-lineup set spread over the five best captains
//
//   node research/showdown_rules.js <showdown_games.json>
const fs = require("fs"), path = require("path");
const DATA = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), LIFT = JSON.parse(fs.readFileSync(path.join(__dirname, "game_scripts_results.json"), "utf8")).lift;
const CPT_BY = process.env.SCRIPT_CPT || "ceil";      // how a script lineup picks its captain: by script-adjusted ceiling (default) or projection
const CAP = 50000, U = 100, W = CAP / U, SZ = 6 * (W + 1) * 4, at = (k, w, m) => (k * (W + 1) + w) * 4 + m;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null), se = (a) => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) / a.length); };
const r2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100), pm = (a) => `${mean(a) >= 0 ? "+" : ""}${r2(mean(a))} ± ${r2(se(a))} (n ${a.length})`;

// best five other players for one captain; `banned[i]` players may not be used
function withCaptain(G, ci, fv, cvi, banned) { const P = G.P, c = P[ci], cs = Math.round(c.salary * 1.5 / U); if (cs > W) return null; const cm = 1 << c.t, dp = new Float64Array(SZ).fill(-Infinity), take = [], idx = [];
  dp[at(0, cs, cm)] = cvi;
  for (let i = 0; i < P.length; i++) { if (i === ci || (banned && banned[i])) continue; const p = P[i], sp = Math.round(p.salary / U), v = fv[i], bit = 1 << p.t, tk = new Uint8Array(SZ); take.push(tk); idx.push(i);
    for (let k = 4; k >= 0; k--) for (let w = W - sp; w >= 0; w--) for (let m = 0; m < 4; m++) { const cur = dp[at(k, w, m)]; if (cur === -Infinity) continue; const j = at(k + 1, w + sp, m | bit); if (cur + v > dp[j]) { dp[j] = cur + v; tk[j] = m + 1; } } }
  let bw = -1, bv = -Infinity; for (let w = 0; w <= W; w++) if (dp[at(5, w, 3)] > bv) { bv = dp[at(5, w, 3)]; bw = w; }
  if (bw < 0) return null; const flex = []; let k = 5, w = bw, m = 3;
  for (let oi = idx.length - 1; oi >= 0 && k > 0; oi--) { const t = take[oi][at(k, w, m)]; if (!t) continue; flex.push(idx[oi]); k--; w -= Math.round(P[idx[oi]].salary / U); m = t - 1; }
  return { v: bv, cpt: ci, flex }; }
// at most one running back per team: try each way of keeping a single back from each team beside this captain
function withCaptainOneRb(G, ci, fv, cvi, banned0) { const P = G.P, c = P[ci], opts = [0, 1].map((t) => { if (c.pos === "RB" && c.t === t) return [-1]; const r = P.map((p, i) => i).filter((i) => i !== ci && P[i].pos === "RB" && P[i].t === t); return r.length ? r : [-1]; }); let best = null;
  for (const a of opts[0]) for (const b of opts[1]) { const ban = banned0 ? banned0.slice() : new Array(P.length).fill(false); P.forEach((p, i) => { if (p.pos === "RB" && i !== ci && i !== a && i !== b) ban[i] = true; }); const r = withCaptain(G, ci, fv, cvi, ban); if (r && (!best || r.v > best.v)) best = r; }
  return best; }
function best(G, fv, cv, o) { o = o || {}; let b = null; const per = [];
  for (let ci = 0; ci < G.P.length; ci++) { if (cv[ci] === null || (o.captains && !o.captains.includes(ci))) continue; const ban = o.ban ? o.ban(ci) : null, r = o.oneRb ? withCaptainOneRb(G, ci, fv, cv[ci], ban) : withCaptain(G, ci, fv, cv[ci], ban); if (!r) continue; per.push(r); if (!b || r.v > b.v) b = r; }
  return { best: b, per: per.sort((x, y) => y.v - x.v) }; }
const real = (G, L) => 1.5 * G.P[L.cpt].act + L.flex.reduce((s, i) => s + G.P[i].act, 0), key = (L) => L.cpt + "|" + L.flex.slice().sort((a, b) => a - b).join(",");
const hasB1 = (G, L) => { const c = G.P[L.cpt]; return c.pos === "QB" && L.flex.some((i) => G.P[i].pos === "DST" && G.P[i].t !== c.t); };
const hasB1any = (G, L) => { const all = [L.cpt].concat(L.flex); return all.some((i) => G.P[i].pos === "QB" && all.some((j) => G.P[j].pos === "DST" && G.P[j].t !== G.P[i].t)); };
const hasB2 = (G, L) => { const n = [0, 0]; [L.cpt].concat(L.flex).forEach((i) => { if (G.P[i].pos === "RB") n[G.P[i].t]++; }); return n[0] > 1 || n[1] > 1; };

let seed = 20261201; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ROLES = ["QB1", "RB1", "RB2", "WR1", "WR2", "WR3", "TE1", "DST", "K"], NEAR = 0.8;
const R = { games: 0, tail: { b1: [0, 0, 0], b2: [0, 0, 0], b3: [0, 0, 0], sets: [0, 0, 0, 0] }, ctrl: { best: [], avg: [] }, b1boom: [], hind: { b1_cpt: 0, b1_any: 0, b2: 0, cpt: {}, cpt_side: { winner: 0, loser: 0 } }, b1: { cases: 0, of: 0, real: [], proj: [] }, b2: { cases: 0, of: 0, real: [], proj: [] },
  b3: { real: [], cpt_real: [], top_proj: 0, top_ceil: 0, same: 0, n: 0 }, sets: { all: { best: [], avg: [], cap_best: [], scr_best: [] }, y2026: { best: [], avg: [] }, earlier: { best: [], avg: [] }, by_script: {}, matched: [], distinct: [] } };
const PER = [], t0 = Date.now();
for (const g of DATA.games) { const P = g.players.map((p) => ({ name: p[0], team: p[1], pos: p[2], role: p[3], proj: p[4], ceil: p[5] === null ? p[4] : p[5], act: p[6], salary: p[7], t: p[1] === g.home ? 1 : 0 })), G = { P };
  if (P.filter((p) => p.t === 0).length < 5 || P.filter((p) => p.t === 1).length < 5) continue; R.games++; const rec = { id: g.id, season: g.season, week: g.week, b1: [], b2: [] }; PER.push(rec);
  const proj = P.map((p) => p.proj), act = P.map((p) => p.act), c15 = (a) => a.map((v) => 1.5 * v), margin = g.home_score - g.away_score, total = g.home_score + g.away_score;
  const realized = margin >= 10 ? "home controls" : margin <= -10 ? "away controls" : total >= 51 ? "shootout" : total <= 37 ? "low-scoring" : "close";
  // what the best possible lineup looked like
  const H = best(G, act, c15(act)).best, hc = P[H.cpt], hv = H.v; if (hasB1(G, H)) R.hind.b1_cpt++; if (hasB1any(G, H)) R.hind.b1_any++; if (hasB2(G, H)) R.hind.b2++;
  R.hind.cpt[hc.role] = (R.hind.cpt[hc.role] || 0) + 1; if (margin !== 0) R.hind.cpt_side[(hc.t === 1) === (margin > 0) ? "winner" : "loser"]++;
  // the projection's own best lineup, and each captain's best
  const B = best(G, proj, c15(proj)), L0 = B.best;
  // B1: quarterback captains whose best lineup takes the other team's defense, against the best lineup without it
  P.forEach((p, ci) => { if (p.pos !== "QB") return; const a = B.per.find((x) => x.cpt === ci); if (!a) return; R.b1.of++; if (!hasB1(G, a)) return;
    const b = withCaptain(G, ci, proj, 1.5 * proj[ci], P.map((q) => q.pos === "DST" && q.t !== p.t)); if (!b) return; R.b1.cases++; R.b1.real.push(real(G, b) - real(G, a)); R.b1.proj.push(b.v - a.v); rec.b1.push(real(G, b) - real(G, a));
    R.tail.b1[0]++; if (real(G, a) >= NEAR * hv) R.tail.b1[1]++; if (real(G, b) >= NEAR * hv) R.tail.b1[2]++; if (p.act > p.ceil) R.b1boom.push(real(G, b) - real(G, a)); });
  // B2: among the five best captains, lineups with two backs from one team against the best lineup with one
  B.per.slice(0, 5).forEach((a) => { R.b2.of++; if (!hasB2(G, a)) return; const b = withCaptainOneRb(G, a.cpt, proj, 1.5 * proj[a.cpt], null); if (!b) return; R.b2.cases++; R.b2.real.push(real(G, b) - real(G, a)); R.b2.proj.push(b.v - a.v); rec.b2.push(real(G, b) - real(G, a));
    R.tail.b2[0]++; if (real(G, a) >= NEAR * hv) R.tail.b2[1]++; if (real(G, b) >= NEAR * hv) R.tail.b2[2]++; });
  // B3: captain by ceiling (1.5 x his ceiling + the others' projections) against captain by projection
  const C = best(G, proj, P.map((p) => 1.5 * p.ceil)).best, top = act.indexOf(Math.max(...act)); R.b3.n++; R.b3.real.push(real(G, C) - real(G, L0)); rec.b3 = real(G, C) - real(G, L0); R.b3.cpt_real.push(P[C.cpt].act - P[L0.cpt].act);
  if (L0.cpt === top) R.b3.top_proj++; if (C.cpt === top) R.b3.top_ceil++; if (C.cpt === L0.cpt) R.b3.same++;
  R.tail.b3[0]++; if (real(G, L0) >= NEAR * hv) R.tail.b3[1]++; if (real(G, C) >= NEAR * hv) R.tail.b3[2]++;
  // A: five lineups spread over scripts against five spread over the best captains
  const capSet = B.per.slice(0, 5), scr = {}, lists = [L0];
  for (const s of ["home controls", "away controls", "shootout", "low-scoring"]) { const f = P.map((p) => { const k = s === "shootout" ? "shootout" : s === "low-scoring" ? "low" : (s === "home controls") === (p.t === 1) ? "controls" : "controlled"; return (LIFT[k] || {})[p.role] || 1; });
    const L = best(G, P.map((p, i) => p.proj * f[i]), P.map((p, i) => 1.5 * (CPT_BY === "proj" ? p.proj : p.ceil) * f[i])).best; scr[s] = L; if (L) lists.push(L); }
  const seen = {}, scrSet = []; lists.concat(capSet).forEach((L) => { if (scrSet.length < 5 && !seen[key(L)]) { seen[key(L)] = 1; scrSet.push(L); } });
  const cb = capSet.map((L) => real(G, L)), sb = scrSet.map((L) => real(G, L)), dBest = Math.max(...sb) - Math.max(...cb), dAvg = mean(sb) - mean(cb), grp = g.season === 2026 ? "y2026" : "earlier";
  R.sets.all.best.push(dBest); R.sets.all.avg.push(dAvg); R.sets.all.cap_best.push(Math.max(...cb)); R.sets.all.scr_best.push(Math.max(...sb)); R.sets[grp].best.push(dBest); R.sets[grp].avg.push(dAvg);
  rec.set = dBest; rec.realized = realized; rec.best = hv; rec.our_best = Math.max(...sb); rec.win = { two_backs: hasB2(G, H), qb_cpt_vs_dst: hasB1(G, H), cpt_role: hc.role, cpt_from_winner: margin === 0 ? null : (hc.t === 1) === (margin > 0), away_players: [H.cpt].concat(H.flex).filter((i) => P[i].t === 0).length };
  (R.sets.by_script[realized] = R.sets.by_script[realized] || []).push(dBest); R.sets.distinct.push(new Set(lists.map(key)).size);
  if (scr[realized]) R.sets.matched.push(real(G, scr[realized]) - real(G, L0));
  // control: the same construction with each script's lifts dealt out to the roles at random (spread without the structure)
  const cl = [L0]; for (const s of ["controls", "controlled", "shootout", "low"]) { const sh = ROLES.map((r) => (LIFT[s] || {})[r] || 1); for (let i = sh.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [sh[i], sh[j]] = [sh[j], sh[i]]; }
    const sh2 = ROLES.map((r) => (LIFT[s === "controls" ? "controlled" : s] || {})[r] || 1); for (let i = sh2.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [sh2[i], sh2[j]] = [sh2[j], sh2[i]]; }
    const f = P.map((p) => (p.t === 1 ? sh : sh2)[ROLES.indexOf(p.role)] || 1), L = best(G, P.map((p, i) => p.proj * f[i]), P.map((p, i) => 1.5 * p.ceil * f[i])).best; if (L) cl.push(L); }
  const seen2 = {}, ctl = []; cl.concat(capSet).forEach((L) => { if (ctl.length < 5 && !seen2[key(L)]) { seen2[key(L)] = 1; ctl.push(L); } }); const xb = ctl.map((L) => real(G, L));
  R.ctrl.best.push(Math.max(...sb) - Math.max(...xb)); R.ctrl.avg.push(mean(sb) - mean(xb));
  R.tail.sets[0]++; if (Math.max(...cb) >= NEAR * hv) R.tail.sets[1]++; if (Math.max(...sb) >= NEAR * hv) R.tail.sets[2]++; if (Math.max(...xb) >= NEAR * hv) R.tail.sets[3]++; }

const n = R.games, pc = (x, d) => Math.round(1000 * x / d) / 10 + "%";
console.log(`${n} games, ${Math.round((Date.now() - t0) / 1000)} s`);
console.log(`\nThe best possible lineup, in hindsight:\n  captain is a quarterback AND the other team's defense is in it: ${pc(R.hind.b1_cpt, n)}\n  a quarterback and the other team's defense anywhere in it: ${pc(R.hind.b1_any, n)}\n  two running backs from the same team: ${pc(R.hind.b2, n)}\n  captain from the winning team: ${pc(R.hind.cpt_side.winner, R.hind.cpt_side.winner + R.hind.cpt_side.loser)}\n  captain's role: ${Object.entries(R.hind.cpt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v, n)}`).join(", ")}`);
console.log(`\nB1  quarterback captains whose projection-best lineup takes the other team's defense: ${R.b1.cases} of ${R.b1.of} (${pc(R.b1.cases, R.b1.of)})\n    dropping that defense: real points ${pm(R.b1.real)}, projection ${pm(R.b1.proj)}`);
console.log(`    reached 80% of the game's best possible score: with that defense ${pc(R.tail.b1[1], R.tail.b1[0])}, without ${pc(R.tail.b1[2], R.tail.b1[0])} | when that quarterback beat his ceiling: dropping the defense ${pm(R.b1boom)}`);
console.log(`B2  top-five-captain lineups with two backs from one team: ${R.b2.cases} of ${R.b2.of} (${pc(R.b2.cases, R.b2.of)})\n    keeping one: real points ${pm(R.b2.real)}, projection ${pm(R.b2.proj)}`);
console.log(`    reached 80% of the best possible: two backs ${pc(R.tail.b2[1], R.tail.b2[0])}, one back ${pc(R.tail.b2[2], R.tail.b2[0])}`);
console.log(`B3  captain by ceiling instead of projection: same captain in ${pc(R.b3.same, R.b3.n)} of games; lineup real points ${pm(R.b3.real)}; captain's own points ${pm(R.b3.cpt_real)}\n    captain was the game's top scorer: by projection ${pc(R.b3.top_proj, R.b3.n)}, by ceiling ${pc(R.b3.top_ceil, R.b3.n)}`);
console.log(`    reached 80% of the best possible: captain by projection ${pc(R.tail.b3[1], R.tail.b3[0])}, by ceiling ${pc(R.tail.b3[2], R.tail.b3[0])}`);
console.log(`A   script set minus captain set, best of five: all ${pm(R.sets.all.best)} | 2026 ${pm(R.sets.y2026.best)} | 2021-2025 ${pm(R.sets.earlier.best)}\n    average lineup: all ${pm(R.sets.all.avg)} | best of five levels: captain set ${r2(mean(R.sets.all.cap_best))}, script set ${r2(mean(R.sets.all.scr_best))}\n    by what happened: ${Object.entries(R.sets.by_script).map(([k, v]) => `${k} ${pm(v)}`).join(" | ")}\n    the lineup built for what happened minus the projection's best lineup: ${pm(R.sets.matched)}\n    distinct lineups among the projection's best and the four scripts: ${r2(mean(R.sets.distinct))} of 5`);
console.log(`    control (the same lifts dealt to roles at random): script set minus control, best of five ${pm(R.ctrl.best)}, average ${pm(R.ctrl.avg)}\n    a lineup within 80% of the best possible: captain set ${pc(R.tail.sets[1], R.tail.sets[0])}, script set ${pc(R.tail.sets[2], R.tail.sets[0])}, control ${pc(R.tail.sets[3], R.tail.sets[0])}`);
if (process.env.PER_GAME) fs.writeFileSync(process.env.PER_GAME, JSON.stringify(PER));
const S = (a) => ({ mean: r2(mean(a)), se: r2(se(a)), n: a.length });
if (CPT_BY === "ceil") fs.writeFileSync(path.join(__dirname, "showdown_rules_results.json"), JSON.stringify({ games: n, salaries: "stand-ins fitted on Week 12 2026 real prices (research/showdown_history.py)", price_fit: DATA.price_fit,
  hindsight_best: { qb_captain_with_other_defense: R.hind.b1_cpt / n, qb_with_other_defense_anywhere: R.hind.b1_any / n, two_backs_one_team: R.hind.b2 / n, captain_from_winner: R.hind.cpt_side.winner / (R.hind.cpt_side.winner + R.hind.cpt_side.loser), captain_role: R.hind.cpt },
  b1: { cases: R.b1.cases, of: R.b1.of, real: S(R.b1.real), proj: S(R.b1.proj) }, b2: { cases: R.b2.cases, of: R.b2.of, real: S(R.b2.real), proj: S(R.b2.proj) },
  b3: { same_captain: R.b3.same / R.b3.n, real: S(R.b3.real), captain_points: S(R.b3.cpt_real), captain_is_top_scorer: { projection: R.b3.top_proj / R.b3.n, ceiling: R.b3.top_ceil / R.b3.n } },
  sets: { best_of_five: { all: S(R.sets.all.best), y2026: S(R.sets.y2026.best), y2021_2025: S(R.sets.earlier.best) }, average: S(R.sets.all.avg), levels: { captain_set: r2(mean(R.sets.all.cap_best)), script_set: r2(mean(R.sets.all.scr_best)) },
    by_realized_script: Object.fromEntries(Object.entries(R.sets.by_script).map(([k, v]) => [k, S(v)])), matched_minus_projection_best: S(R.sets.matched), distinct_lineups: r2(mean(R.sets.distinct)), script_minus_shuffled_control: { best_of_five: S(R.ctrl.best), average: S(R.ctrl.avg) } },
  reached_80pct_of_best_possible: { b1: { cases: R.tail.b1[0], with_defense: R.tail.b1[1] / R.tail.b1[0], without: R.tail.b1[2] / R.tail.b1[0], when_qb_beat_ceiling: S(R.b1boom) }, b2: { cases: R.tail.b2[0], two_backs: R.tail.b2[1] / R.tail.b2[0], one_back: R.tail.b2[2] / R.tail.b2[0] },
    b3: { by_projection: R.tail.b3[1] / R.tail.b3[0], by_ceiling: R.tail.b3[2] / R.tail.b3[0] }, sets: { captain_set: R.tail.sets[1] / R.tail.sets[0], script_set: R.tail.sets[2] / R.tail.sets[0], control: R.tail.sets[3] / R.tail.sets[0] } } }, null, 1));
