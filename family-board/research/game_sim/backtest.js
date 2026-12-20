/* Backtest same-game combos on finished 2026 games (held out: the play tables come from 2023-2025 only, usage shares
   from earlier games only, market lines from the closing numbers in nflverse's schedule file).
   For every combo it writes the outcome and three chances, all built from the same leg chances (the app's pregame
   touchdown chance; the market's no-margin chance for spread, total and moneyline):
     indep  = legs multiplied (what the app's slip shows today)
     trim   = the app's 2025 same-team touchdown trim (same-team TD pairs only; the app shows it as a second figure)
     sim    = legs multiplied, times the simulation's dependence ratio for that exact combo in that exact game
   and the simulation's own raw joint chance (its own leg chances) for reference.
   Run: node backtest.js params.json inputs_2026.json out_rows.jsonl [paths per game, default 20000] */
var fs = require("fs"), G = require("../../artifact/game_sim.js");
var P = JSON.parse(fs.readFileSync(process.argv[2])), games = JSON.parse(fs.readFileSync(process.argv[3]));
var OUT = process.argv[4], N = +(process.argv[5] || 20000);
var TRIM = { qb: 0.85, rb_rb: 0.77, rb_rec: 0.82, rec_rec: 0.78 };
function pairFactor(a, b) {
  if (a.pos === "QB" || b.pos === "QB") return TRIM.qb;
  if (a.pos === "RB" && b.pos === "RB") return TRIM.rb_rb;
  if (a.pos === "RB" || b.pos === "RB") return TRIM.rb_rec;
  return TRIM.rec_rec;
}
var out = fs.openSync(OUT, "w"), t0 = Date.now();
games.forEach(function (g, gi) {
  function side(s) { return { team: g[s].team, players: g[s].players.map(function (p) { return { id: p.id, pos: p.pos, carry: p.carry, target: p.target, i5: p.i5, ez: p.ez, pass: p.pass }; }) }; }
  var game = { home: side("home"), away: side("away") };
  G.tune(P, game, g.spread_line, g.total_line, { n: 3000 });
  var res = G.simulate(P, game, N, 777 + gi);
  var H = g.home_score, A = g.away_score, tot = H + A;
  var pOver = g.p_over || 0.5, pHC = g.p_home_cover || 0.5, pHW = g.p_home_win;
  var lines = [];
  if (tot !== g.total_line) {
    lines.push({ leg: { kind: "total", side: "over", line: g.total_line }, p: pOver, y: tot > g.total_line ? 1 : 0, name: "over" });
    lines.push({ leg: { kind: "total", side: "under", line: g.total_line }, p: 1 - pOver, y: tot < g.total_line ? 1 : 0, name: "under" });
  }
  var hc = { home: null, away: null };
  if (H - A !== g.spread_line) {
    hc.home = { leg: { kind: "spread", team: "home", line: -g.spread_line }, p: pHC, y: H - A > g.spread_line ? 1 : 0 };
    hc.away = { leg: { kind: "spread", team: "away", line: g.spread_line }, p: 1 - pHC, y: H - A < g.spread_line ? 1 : 0 };
  }
  var ml = { home: null, away: null };
  if (pHW != null && H !== A) { ml.home = { leg: { kind: "ml", team: "home" }, p: pHW, y: H > A ? 1 : 0 }; ml.away = { leg: { kind: "ml", team: "away" }, p: 1 - pHW, y: A > H ? 1 : 0 }; }
  var tdp = [];
  ["home", "away"].forEach(function (s) { g[s].players.forEach(function (p) { if (p.p_app >= 0.08 && p.td != null && p.pos !== "QB" || (p.pos === "QB" && p.p_app >= 0.08 && p.td != null)) tdp.push({ s: s, p: p }); }); });
  function emit(cat, legs, ps, y, extra) {
    var c = G.combo(res, legs); if (!c) return;
    var indep = ps.reduce(function (a, b) { return a * b; }, 1);
    var row = { game_id: g.game_id, week: g.week, cat: cat, y: y, indep: indep, sim: G.jointFromRatio(ps, c.ratio), ratio: c.ratio, sim_raw: c.joint, sim_each: c.each, ps: ps };
    if (extra) for (var k in extra) row[k] = extra[k];
    fs.writeSync(out, JSON.stringify(row) + "\n");
  }
  // touchdown pairs
  for (var i = 0; i < tdp.length; i++) for (var j = i + 1; j < tdp.length; j++) {
    var a = tdp[i], b = tdp[j], same = a.s === b.s;
    var kind = !same ? "opp" : (a.p.pos === "QB" || b.p.pos === "QB") ? "qb" : (a.p.pos === "RB" && b.p.pos === "RB") ? "rb_rb" : (a.p.pos === "RB" || b.p.pos === "RB") ? "rb_rec" : "rec_rec";
    emit(same ? "td_pair_same" : "td_pair_opp", [{ kind: "td", id: a.p.id }, { kind: "td", id: b.p.id }], [a.p.p_app, b.p.p_app], a.p.td && b.p.td ? 1 : 0,
         { kind: kind, trim: same ? a.p.p_app * b.p.p_app * pairFactor(a.p, b.p) : null });
  }
  // same-team touchdown triples
  ["home", "away"].forEach(function (s) {
    var tp = tdp.filter(function (x) { return x.s === s; });
    for (var i = 0; i < tp.length; i++) for (var j = i + 1; j < tp.length; j++) for (var k = j + 1; k < tp.length; k++) {
      var L = [tp[i].p, tp[j].p, tp[k].p], f = (pairFactor(L[0], L[1]) + pairFactor(L[0], L[2]) + pairFactor(L[1], L[2])) / 3;
      emit("td_triple_same", L.map(function (p) { return { kind: "td", id: p.id }; }), L.map(function (p) { return p.p_app; }), L.every(function (p) { return p.td; }) ? 1 : 0,
           { trim: L[0].p_app * L[1].p_app * L[2].p_app * f * f });
    }
  });
  // touchdown with a game line
  tdp.forEach(function (x) {
    var tl = { kind: "td", id: x.p.id }, other = x.s === "home" ? "away" : "home";
    lines.forEach(function (l) { emit("td_" + l.name, [tl, l.leg], [x.p.p_app, l.p], x.p.td && l.y ? 1 : 0); });
    if (hc[x.s]) emit("td_own_cover", [tl, hc[x.s].leg], [x.p.p_app, hc[x.s].p], x.p.td && hc[x.s].y ? 1 : 0);
    if (hc[other]) emit("td_opp_cover", [tl, hc[other].leg], [x.p.p_app, hc[other].p], x.p.td && hc[other].y ? 1 : 0);
    if (ml[x.s]) emit("td_own_win", [tl, ml[x.s].leg], [x.p.p_app, ml[x.s].p], x.p.td && ml[x.s].y ? 1 : 0);
    if (ml[other]) emit("td_own_loss", [tl, ml[other].leg], [x.p.p_app, ml[other].p], x.p.td && ml[other].y ? 1 : 0);
  });
  // two teammates' touchdowns with the total, and a touchdown with his team's spread and the total (three legs)
  tdp.forEach(function (x, i) { tdp.forEach(function (z, j) {
    if (j <= i || z.s !== x.s) return;
    lines.forEach(function (l) { emit("td_pair_same_" + l.name, [{ kind: "td", id: x.p.id }, { kind: "td", id: z.p.id }, l.leg], [x.p.p_app, z.p.p_app, l.p], x.p.td && z.p.td && l.y ? 1 : 0); });
  }); });
  tdp.forEach(function (x) { var h = hc[x.s]; if (!h) return; lines.forEach(function (l) { emit("td_own_cover_" + l.name, [{ kind: "td", id: x.p.id }, h.leg, l.leg], [x.p.p_app, h.p, l.p], x.p.td && h.y && l.y ? 1 : 0); }); });
  // spread with total
  ["home", "away"].forEach(function (s) { if (!hc[s]) return; lines.forEach(function (l) { emit("cover_" + l.name, [hc[s].leg, l.leg], [hc[s].p, l.p], hc[s].y && l.y ? 1 : 0, { fav: (s === "home") === (g.spread_line > 0) }); }); });
  ["home", "away"].forEach(function (s) { if (!ml[s]) return; lines.forEach(function (l) { emit("win_" + l.name, [ml[s].leg, l.leg], [ml[s].p, l.p], ml[s].y && l.y ? 1 : 0, { fav: (s === "home") === (g.spread_line > 0) }); }); });
  if ((gi + 1) % 20 === 0) console.log(gi + 1, "games", ((Date.now() - t0) / 1000).toFixed(0) + "s");
});
fs.closeSync(out); console.log("done", games.length, "games", ((Date.now() - t0) / 1000).toFixed(0) + "s");
