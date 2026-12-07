/* Game line moves (Dec 7 2026, new file on top of live Version 232). When a game's total or spread differs from the line the
   projections were made with (a newer line in the odds feed, or one you type in), that game's players are adjusted by
   how much the app's own projection model moves per point of line (research/line_moves/line_moves.py, 2023-2026,
   walk-forward). Pure functions; used by artifact/dfs.js buildPool through opts.lineAdj and by ui/src/linemoves.jsx. */
(function (root) {
  // % change in DraftKings points per +1 point of game total, and per +1 point of the player's own team's spread
  // (his team favored by one more point). From the model, 2023-2026 player-games (n per position below).
  var LINE_SENS = { QB: { t: 1.57, s: 0.96 }, RB: { t: 0.78, s: 1.10 }, WR: { t: 0.96, s: 0.63 }, TE: { t: 1.05, s: 0.60 }, DST: { t: -1.77, s: 2.57 }, K: { t: 0.06, s: 1.03 } };
  var LINE_TEST = { n: { QB: 1939, RB: 5009, WR: 7941, TE: 3801, DST: 1992, K: 1970 },
    // actual / projected points by the team's implied total (2023-2026 skill players): the model, if anything, moves too little
    reality: [["17 or less", 0.97], ["17-20", 1.01], ["20-23", 1.021], ["23-26", 1.005], ["26-29", 1.058], ["over 29", 1.054]],
    // where opening lines were saved (2026 Weeks 11-12, DraftKings): 22 games moved a point or more, 456 player-games
    direct: { games: 22, playerGames: 456, missOpen: 4.86, missClose: 4.84 } };
  var ALIAS = { JAC: "JAX", WSH: "WAS", LAR: "LA", LVR: "LV" };
  function nt(t) { var u = String(t || "").trim().toUpperCase(); return ALIAS[u] || u; }
  function num(v) { return v === null || v === undefined || v === "" || !isFinite(+v) ? null : +v; }
  function fmtLine(total, spread, home, away) {
    var s = spread === null ? "" : spread === 0 ? ", even" : spread > 0 ? ", " + home + " by " + Math.abs(spread) : ", " + away + " by " + Math.abs(spread);
    return (total === null ? "total ?" : "total " + total) + s; }
  // proj.games -> { game id: { total, spread (home margin, positive = home favored), home, away } }
  function baseLines(proj) { var out = {};
    ((proj && proj.games) || []).forEach(function (g) { if (g && g.g) out[g.g] = { total: num(g.total), spread: num(g.spread), home: nt(g.home), away: nt(g.away), kickoff: g.kickoff_et || null }; });
    return out; }
  // the odds feed's newest line per game (DraftKings book first), when it differs from the projections' line and was
  // captured after the projections were made. Returns { game id: { total, spread, at, book, src: "feed" } }.
  function feedLines(proj, feed) { var base = baseLines(proj), out = {}, made = Date.parse((proj && proj.generated_at) || "") || 0;
    if (!feed || !proj || +feed.week !== +proj.week) return out;
    var by = {}; (feed.game_lines || []).forEach(function (m) { if (!m || !m.game_id || !base[m.game_id]) return; var cur = by[m.game_id];
      if (!cur || (m.book === "DraftKings" && cur.book !== "DraftKings")) by[m.game_id] = m; });
    Object.keys(by).forEach(function (gid) { var m = by[gid], b = base[gid], at = m.changed_at || m.captured_at || feed.pulled_at || null, t = num(m.total && m.total.line), hl = num(m.spread && m.spread.home_line), sp = hl === null ? null : -hl;
      if (at && made && Date.parse(at) <= made) return;
      if ((t === null || t === b.total) && (sp === null || sp === b.spread)) return;
      out[gid] = { total: t === null ? b.total : t, spread: sp === null ? b.spread : sp, at: at, book: m.book || null, src: "feed" }; });
    return out; }
  // how one player's projection moves: base and new line of his game, his team and position -> { keep, pct, label } or null
  function lineShift(base, to, team, pos) { var S = LINE_SENS[pos]; if (!base || !to || !S) return null;
    var t0 = base.total, s0 = base.spread, t1 = num(to.total), s1 = num(to.spread); if (t1 === null) t1 = t0; if (s1 === null) s1 = s0;
    var dT = (t0 === null || t1 === null) ? 0 : t1 - t0, dH = (s0 === null || s1 === null) ? 0 : s1 - s0; if (!dT && !dH) return null;
    var home = nt(team) === base.home, dS = home ? dH : -dH, pct = S.t * dT + S.s * dS, keep = Math.max(0.75, Math.min(1.25, 1 + pct / 100));
    return { keep: keep, pct: Math.round(pct * 10) / 10, dT: dT, dS: dS, from: fmtLine(t0, s0, base.home, base.away), to: fmtLine(t1, s1, base.home, base.away), src: to.src || "you" }; }
  // a function for buildPool: (projection row a, slate player sp) -> lineShift result
  function makeAdj(proj, lines) { var base = baseLines(proj), L = lines || {}; if (!Object.keys(L).length) return null;
    return function (a, sp) { var g = a && a.g; if (!g || !L[g] || !base[g]) return null; return lineShift(base[g], L[g], sp.team || a.t, sp.pos); }; }
  var api = { LINE_SENS: LINE_SENS, LINE_TEST: LINE_TEST, baseLines: baseLines, feedLines: feedLines, lineShift: lineShift, makeAdj: makeAdj, fmtLine: fmtLine };
  if (typeof module !== "undefined") module.exports = api; else root.LINES = api;
})(this);
