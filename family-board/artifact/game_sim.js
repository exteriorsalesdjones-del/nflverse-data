/* Play-by-play NFL game simulation (research, Dec 2026).
   Plays a whole game snap by snap many times: pass or run from down, distance, field position, score and clock;
   who gets the ball from the team's usage shares (goal-line and end-zone shares near the goal line); yards from
   league play tables fitted on nflverse play-by-play (fit_params.py); fourth downs, field goals, punts, kickoffs,
   turnovers, clock and overtime. Each team gets one strength number, tuned so its average points match the market's
   implied team total (from the spread and total). Every player stat in a path comes from the same snaps, so a
   same-game combo's chance is the share of paths where every leg hits.

   Works in node (require) and in the page (window.GameSim). No dependencies. */
(function (root) {
  "use strict";

  function rng(seed) { // mulberry32
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function sig(z) { return 1 / (1 + Math.exp(-z)); }
  function logit(p) { p = Math.min(Math.max(p, 1e-6), 1 - 1e-6); return Math.log(p / (1 - p)); }
  // sample from 50 quantiles (1st..99th percentile) with a power shift u^(1/(1+b)) and an exponential upper tail
  function qsamp(q, u, b, tail) {
    if (b) u = b > 0 ? Math.pow(u, 1 / (1 + b)) : 1 - Math.pow(1 - u, 1 / (1 - b));
    var n = q.length; if (!n) return 0;
    if (u >= 0.99) return q[n - 1] + (tail ? -tail * Math.log(Math.max(1e-9, (1 - u) / 0.01)) : 0);
    if (u <= 0.01) return q[0];
    var x = (u - 0.01) / 0.98 * (n - 1), i = Math.floor(x), f = x - i;
    return i >= n - 1 ? q[n - 1] : q[i] + (q[i + 1] - q[i]) * f;
  }
  function zoneOf(yl) { return yl <= 2 ? "z1_2" : yl <= 5 ? "z3_5" : yl <= 10 ? "z6_10" : yl <= 15 ? "z11_15" : yl <= 20 ? "z16_20" : "open"; }

  /* team: {team, players:[{id, pos, carry, target, i5, ez}]}. Shares are of the team's carries / targets; whatever
     they leave goes to an untracked "other" player. Returns allocation tables. */
  function prepTeam(t) {
    var ps = (t.players || []).filter(function (p) { return p && p.id; });
    function norm(key, floorOther) {
      var w = ps.map(function (p) { return Math.max(0, +p[key] || 0); }), s = w.reduce(function (a, b) { return a + b; }, 0);
      var room = 1 - floorOther; if (s > room && s > 0) w = w.map(function (x) { return x * room / s; });
      var cum = [], c = 0; w.forEach(function (x) { c += x; cum.push(c); }); return cum; // remainder (1 - c) = other
    }
    var carry = norm("carry", 0.03), target = norm("target", 0.04);
    var gl = ps.map(function (p) { return 0.6 * (+p.i5 || 0) + 0.4 * (+p.carry || 0); });
    var ez = ps.map(function (p) { return 0.5 * (+p.ez || 0) + 0.5 * (+p.target || 0); });
    function cumOf(w, floorOther) { var s = w.reduce(function (a, b) { return a + b; }, 0), room = 1 - floorOther; if (s > room && s > 0) w = w.map(function (x) { return x * room / s; }); var c = 0; return w.map(function (x) { c += x; return c; }); }
    var qb = -1, best = -1; ps.forEach(function (p, i) { if (p.pos === "QB") { var v = (+p.pass || 0) + 1; if (v > best) { best = v; qb = i; } } });
    return { players: ps, carry: carry, target: target, gl: cumOf(gl, 0.03), ez: cumOf(ez, 0.04), qb: qb,
             pos: ps.map(function (p) { return p.pos === "FB" ? "RB" : p.pos; }) };
  }
  function pick(cum, u) { for (var i = 0; i < cum.length; i++) if (u < cum[i]) return i; return -1; }

  /* Simulate n paths. game: {home:{team, players, b}, away:{...}}. b = offence strength (0 = league average).
     Returns {n, home:{pts}, away:{pts}, stats:{playerId:{rushTd, recTd, rushYds, recYds, rec, rushAtt, targets, passYds, passTd}}}
     with one Float32Array/Int16Array entry per path. */
  function simulate(P, game, n, seed) {
    var R = rng(seed || 12345), T = [prepTeam(game.home), prepTeam(game.away)], B = [+game.home.b || 0, +game.away.b || 0];
    var pts = [new Int16Array(n), new Int16Array(n)], S = [[], []];
    for (var t = 0; t < 2; t++) T[t].players.forEach(function () {
      S[t].push({ rushTd: new Int8Array(n), recTd: new Int8Array(n), rushYds: new Int16Array(n), recYds: new Int16Array(n), rec: new Int8Array(n),
                  rushAtt: new Int8Array(n), targets: new Int8Array(n), passYds: new Int16Array(n), passTd: new Int8Array(n) });
    });
    var pl = P.pass_logit, sec = P.seconds, fgl = P.fg_logit;
    function secs(cls, two) { var v = sec[cls + (two ? "_2min" : "")]; return v == null ? sec[cls] : v; }
    var plays = 0, sdT = game.sd_team != null ? +game.sd_team : (P.shock ? P.shock.team : 0), sdC = game.sd_common != null ? +game.sd_common : (P.shock ? P.shock.common : 0);
    var B0 = B.slice();
    function gauss() { var u = R() || 1e-9, v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    for (var k = 0; k < n; k++) {
      // each path draws how well each offence plays today around its market level (one shared part, one per team)
      var zc = sdC ? gauss() * sdC : 0; B[0] = B0[0] + zc + (sdT ? gauss() * sdT : 0); B[1] = B0[1] + zc + (sdT ? gauss() * sdT : 0);
      var score = [0, 0], clock = 3600, first = R() < 0.5 ? 0 : 1, pos = first, yl = 0, down = 1, togo = 10, half = 1;
      var ot = false, otPoss = [0, 0];
      function kickoffTo(team) { pos = team; down = 1; togo = 10; if (R() < P.kick_return_td) { score[team] += 7; kickoffTo(1 - team); return; } yl = Math.round(qsamp(P.kick_start_q, R(), 0, 0)); }
      function turnover(spotYl) { pos = 1 - pos; yl = Math.min(99, Math.max(1, 100 - spotYl)); down = 1; togo = Math.min(10, yl); if (ot) otPoss[pos]++; }
      function score6(team) { score[team] += 6; if (R() < P.xp_rate) score[team] += 1; }
      kickoffTo(first); if (ot) otPoss[pos]++;
      var guard = 0;
      while (guard++ < 400) {
        // half and game end
        if (half === 1 && clock <= 1800) { half = 2; clock = 1800; kickoffTo(1 - first); continue; }
        if (clock <= 0) {
          if (!ot && score[0] === score[1]) { ot = true; clock = 600; var rcv = R() < 0.5 ? 0 : 1; otPoss = [0, 0]; kickoffTo(rcv); otPoss[rcv] = 1; continue; }
          break;
        }
        if (ot && otPoss[0] >= 1 && otPoss[1] >= 1 && score[0] !== score[1]) break;
        var tm = T[pos], b = B[pos], diff = score[pos] - score[1 - pos];
        var halfLeft = half === 1 ? clock - 1800 : clock, two = halfLeft <= 120;
        // leader runs out the clock
        if (half === 2 && !ot && diff > 0 && clock <= 40 * (5 - down)) break;
        // end of half field goal try
        var kickNow = false;
        if (halfLeft <= 8 && yl <= 40) kickNow = true;
        if (down === 4 && !kickNow) {
          var act = "go";
          if (half === 2 && clock <= 300 && diff < 0) act = (diff >= -3 && yl <= 37) ? (clock <= 60 || togo > 3 ? "fg" : "go") : "go";
          else {
            var key = Math.floor((Math.min(99, Math.max(1, yl)) - 1) / 5) + "_" + (togo <= 1 ? 0 : togo <= 3 ? 1 : togo <= 6 ? 2 : 3);
            var pr = P.fourth[key] || [0.1, 0.2, 0.7], u4 = R() * (pr[0] + pr[1] + pr[2]);
            act = u4 < pr[0] ? "go" : u4 < pr[0] + pr[1] ? "fg" : "punt";
            if (act === "fg" && yl > 45) act = "punt";
            if (half === 2 && clock <= 300 && diff > 0 && act === "go" && yl > 40) act = "punt";
          }
          if (act === "fg") kickNow = true;
          else if (act === "punt") {
            clock -= 8;
            if (R() < P.punt_return_td) { score[1 - pos] += 7; kickoffTo(pos); continue; }
            var pq = P.punt_start_q[String(Math.min(9, Math.floor((Math.min(99, Math.max(1, yl)) - 1) / 10)))] || P.punt_start_q["6"];
            pos = 1 - pos; yl = Math.min(99, Math.max(1, Math.round(qsamp(pq, R(), 0, 0)))); down = 1; togo = 10; if (ot) otPoss[pos]++;
            continue;
          }
        }
        if (kickNow) {
          clock -= 5; var dist = yl + 18;
          if (R() < sig(fgl[0] + fgl[1] * (dist - 40) / 10)) { score[pos] += 3; kickoffTo(1 - pos); if (ot) otPoss[pos]++; }
          else { turnover(Math.max(20, yl + 8) > 80 ? 80 : yl + 8); if (yl + 8 > 80) { yl = 20; } }
          continue;
        }
        plays++;
        // pass or run
        var dc = Math.max(-3, Math.min(3, diff / 7)), late = clock < 900 && half === 2 ? 1 : 0;
        var z = pl[0] + pl[1] * (down === 2) + pl[2] * (down === 3) + pl[3] * (down === 4) + pl[4] * Math.log(Math.max(1, Math.min(30, togo))) +
          pl[5] * yl / 100 + pl[6] * (yl <= 10) + pl[7] * dc + pl[8] * dc * late + pl[9] * two + pl[10] * two * dc;
        var isPass = R() < sig(z), gain = 0, td = false, cls = "run", zn = zoneOf(yl), ri;
        var st = S[pos];
        if (isPass) {
          var qb = tm.qb, ur = R();
          if (ur < P.sack_rate * Math.exp(-0.4 * b)) { cls = "sack"; gain = Math.round(qsamp(P.sack_yards_q, R(), 0, 0)); }
          else if (ur < P.sack_rate * Math.exp(-0.4 * b) + P.scramble_rate) {
            cls = "scramble";
            if (zn === "open") { gain = Math.round(qsamp(P.scramble_open_q, R(), b, 8)); td = gain >= yl; }
            else { var szo = P.scramble_zone[zn]; if (R() < sig(logit(szo.td) + b)) td = true; else gain = Math.round(qsamp(szo.frac_q, R(), b, 0) * yl); }
            if (qb >= 0) { st[qb].rushAtt[k]++; if (td) st[qb].rushTd[k]++; }
            if (td) gain = yl;
            if (qb >= 0) st[qb].rushYds[k] += gain;
          } else {
            if (R() < (P.int_rate[zn] || 0.022) * Math.exp(-0.5 * b)) {
              cls = "int"; clock -= secs(cls, two);
              if (R() < P.pick_six) { score6(1 - pos); kickoffTo(pos); continue; }
              var spot = yl - 12; if (spot <= 0) { turnover(20); continue; } turnover(Math.min(99, spot + 8)); continue;
            }
            ri = pick(yl <= 10 ? tm.ez : tm.target, R());
            var rpos = ri >= 0 ? tm.pos[ri] : "WR"; if (rpos !== "RB" && rpos !== "TE") rpos = "WR";
            var cr = P.catch_rate[rpos][zn] || 0.62;
            if (ri >= 0) st[ri].targets[k]++;
            if (R() < sig(logit(cr) + 0.35 * b)) {
              cls = "complete";
              if (zn === "open") { gain = Math.round(qsamp(P.rec_open_q[rpos], R(), b, 14)); td = gain >= yl; }
              else { var rz = P.rec_zone[rpos][zn]; if (R() < Math.min(0.97, rz.td / Math.max(0.05, cr) * cr * Math.exp(0.5 * b))) td = true; else gain = Math.round(qsamp(rz.frac_q, R(), b, 0) * yl); }
              if (td) gain = yl;
              if (ri >= 0) { st[ri].rec[k]++; st[ri].recYds[k] += gain; if (td) st[ri].recTd[k]++; }
              if (qb >= 0) { st[qb].passYds[k] += gain; if (td) st[qb].passTd[k]++; }
              if (!td && R() < P.fumble_lost_rate.catch) { clock -= secs("complete", two); if (R() < P.fumble_td) { score6(1 - pos); kickoffTo(pos); continue; } turnover(yl - gain); continue; }
            } else cls = "incomplete";
          }
        } else {
          ri = pick(yl <= 5 ? tm.gl : tm.carry, R());
          var cpos = ri >= 0 ? tm.pos[ri] : "RB"; if (cpos !== "QB" && cpos !== "WR") cpos = cpos === "TE" ? "WR" : "RB";
          if (zn === "open") { gain = Math.round(qsamp(P.rush_open_q[cpos], R(), b, 12)); td = gain >= yl; }
          else { var rzo = P.rush_zone[cpos][zn] || P.rush_zone.RB[zn]; if (R() < sig(logit(rzo.td) + b)) td = true; else gain = Math.round(qsamp(rzo.frac_q, R(), b, 0) * yl); }
          if (td) gain = yl;
          if (ri >= 0) { st[ri].rushAtt[k]++; st[ri].rushYds[k] += gain; if (td) st[ri].rushTd[k]++; }
          if (!td && R() < P.fumble_lost_rate.carry) { clock -= secs("run", two); if (R() < P.fumble_td) { score6(1 - pos); kickoffTo(pos); continue; } turnover(yl - gain); continue; }
        }
        clock -= secs(cls, two);
        if (td) { score6(pos); kickoffTo(1 - pos); if (ot) otPoss[pos]++; continue; }
        yl -= gain;
        if (yl >= 100) { score[1 - pos] += 2; pos = 1 - pos; yl = 60; down = 1; togo = 10; continue; } // safety, free kick
        if (gain >= togo) { down = 1; togo = Math.min(10, yl); }
        else { togo -= gain; down++; if (down > 4) { turnover(yl); } }
      }
      pts[0][k] = score[0]; pts[1][k] = score[1];
    }
    var stats = {};
    for (var tt = 0; tt < 2; tt++) T[tt].players.forEach(function (p, i) { stats[p.id] = S[tt][i]; });
    return { n: n, home: { pts: pts[0] }, away: { pts: pts[1] }, stats: stats, plays: plays / n / 2 };
  }

  function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }

  /* Tune each team's strength so its average points match the market's implied team total.
     spread: home spread as nflverse writes it (positive = home favoured). */
  function tune(P, game, spread, total, opts) {
    opts = opts || {}; var it = opts.iters || 3, m = opts.n || 2500, slope = 9.0;
    var tH = total / 2 + spread / 2, tA = total / 2 - spread / 2;
    var bH = (tH - 22.5) / 18, bA = (tA - 22.5) / 18;
    for (var i = 0; i < it; i++) {
      game.home.b = bH; game.away.b = bA;
      var r = simulate(P, game, m, 1000 + i);
      var mh = mean(r.home.pts), ma = mean(r.away.pts);
      bH += (tH - mh) / (slope * 2.2); bA += (tA - ma) / (slope * 2.2);
    }
    game.home.b = bH; game.away.b = bA; return game;
  }

  /* legs: [{kind:"td", id} | {kind:"stat", id, stat:"recYds"|..., side:"over"|"under", line} |
            {kind:"total", side, line} | {kind:"spread", team:"home"|"away", line (that team's spread, e.g. -3.5)} |
            {kind:"ml", team} | {kind:"team_total", team, side, line}]
     Returns per-path 0/1 arrays (1 = leg wins; pushes count as not winning). */
  function legHits(res, leg) {
    var n = res.n, out = new Uint8Array(n), H = res.home.pts, A = res.away.pts, i, s;
    if (leg.kind === "td") { s = res.stats[leg.id]; if (!s) return null; for (i = 0; i < n; i++) out[i] = (s.rushTd[i] + s.recTd[i]) > 0 ? 1 : 0; return out; }
    if (leg.kind === "td2") { s = res.stats[leg.id]; if (!s) return null; for (i = 0; i < n; i++) out[i] = (s.rushTd[i] + s.recTd[i]) > 1 ? 1 : 0; return out; }
    if (leg.kind === "stat") {
      s = res.stats[leg.id]; if (!s || !s[leg.stat]) return null; var a = s[leg.stat];
      for (i = 0; i < n; i++) out[i] = leg.side === "over" ? (a[i] > leg.line ? 1 : 0) : (a[i] < leg.line ? 1 : 0); return out;
    }
    for (i = 0; i < n; i++) {
      var h = H[i], aw = A[i], mine = leg.team === "away" ? aw : h, theirs = leg.team === "away" ? h : aw;
      if (leg.kind === "total") out[i] = leg.side === "over" ? (h + aw > leg.line ? 1 : 0) : (h + aw < leg.line ? 1 : 0);
      else if (leg.kind === "spread") out[i] = mine + leg.line > theirs ? 1 : 0;
      else if (leg.kind === "ml") out[i] = mine > theirs ? 1 : 0;
      else if (leg.kind === "team_total") out[i] = leg.side === "over" ? (mine > leg.line ? 1 : 0) : (mine < leg.line ? 1 : 0);
    }
    return out;
  }
  /* Chance each leg wins, the chance all win, and the ratio of the joint chance to the product of the legs' own
     simulated chances (1 = independent; under 1 = they hit together less often than multiplying says). */
  function combo(res, legs) {
    var hs = legs.map(function (l) { return legHits(res, l); });
    if (hs.some(function (h) { return !h; })) return null;
    var n = res.n, all = 0, each = legs.map(function () { return 0; });
    for (var i = 0; i < n; i++) { var ok = 1; for (var j = 0; j < hs.length; j++) { if (hs[j][i]) each[j]++; else ok = 0; } all += ok; }
    var pe = each.map(function (c) { return c / n; }), prod = pe.reduce(function (a, b) { return a * b; }, 1);
    // smoothed ratio so rare combos don't swing on a handful of paths
    var k = 20, ratio = prod > 0 ? (all + k * prod) / (n * prod + k * prod) : 1;
    return { each: pe, joint: all / n, product: prod, ratio: ratio, n: n };
  }
  /* Joint chance from the app's own leg chances (ps) and the simulation's dependence ratio, kept inside the
     bounds any joint chance must respect (no higher than the smallest leg, no lower than sum - (k - 1)). */
  function jointFromRatio(ps, ratio) {
    var prod = ps.reduce(function (a, b) { return a * b; }, 1), lo = Math.max(0, ps.reduce(function (a, b) { return a + b; }, 0) - (ps.length - 1)), hi = Math.min.apply(null, ps);
    return Math.min(hi, Math.max(lo, prod * ratio));
  }

  /* ---------- the app's bet slip ----------
     A slate game (data/slate.json games[]) -> simulation input: each team's listed players with their usage shares.
     Players marked unavailable are left out, so their share goes to the rest of the team. */
  function gameFromSlate(g) {
    function side(t) {
      return { team: t.team, players: (t.candidates || []).filter(function (c) { return c.quality !== "unavailable"; }).map(function (c) {
        return { id: c.gsis_id, pos: c.pos, carry: c.carry_share || 0, target: c.target_share || 0, i5: c.i5_share || 0, ez: c.ez_share || 0, pass: c.pos === "QB" ? 1 : 0 };
      }) };
    }
    var home = (g.teams || []).filter(function (t) { return t.team === g.home; })[0], away = (g.teams || []).filter(function (t) { return t.team === g.away; })[0];
    if (!home || !away || !isFinite(g.spread_line) || !isFinite(g.total_line)) return null;
    return { home: side(home), away: side(away) };
  }
  var PROP_STAT = { rec: "rec", rec_yds: "recYds", rush_yds: "rushYds", rush_att: "rushAtt", pass_yds: "passYds", pass_td: "passTd" };
  /* An app slip leg -> a simulation leg (null when the simulation can't settle it). */
  function simLeg(l) {
    var k = (l && l.kind) || "td";
    if (k === "td") return { kind: l.market === "2plus_td" ? "td2" : "td", id: l.gsis_id };
    if (k === "line") {
      if (l.market === "total" && isFinite(l.line)) return { kind: "total", side: l.side, line: +l.line };
      if (l.market === "spread" && isFinite(l.line)) return { kind: "spread", team: l.side, line: +l.line };
      if (l.market === "ml") return { kind: "ml", team: l.side };
      return null;
    }
    if (k === "prop" && PROP_STAT[l.stat] && isFinite(l.line)) return { kind: "stat", id: l.gsis_id, stat: PROP_STAT[l.stat], side: l.side, line: +l.line };
    return null;
  }
  /* The same-game shapes that beat multiplying in the 2026 backtest (Weeks 1-15, 210 games, see NOTES.md):
     one anytime TD with one game line (total, either team's spread, either team's moneyline); two teammates' anytime
     TDs with the total; one anytime TD with the scorer's own team's spread and the total. Everything else stays research. */
  function testedShape(legs, g) {
    var td = [], ln = [];
    for (var i = 0; i < legs.length; i++) {
      var l = legs[i], k = (l.kind) || "td";
      if (k === "td" && l.market !== "2plus_td") td.push(l); else if (k === "line" && (l.market === "total" || l.market === "spread" || l.market === "ml")) ln.push(l); else return null;
    }
    if (td.length === 1 && ln.length === 1) return "td+line";
    if (td.length === 2 && ln.length === 1 && ln[0].market === "total" && td[0].team && td[0].team === td[1].team) return "two teammates' TDs+total";
    if (td.length === 1 && ln.length === 2) {
      var side = td[0].team === g.home ? "home" : td[0].team === g.away ? "away" : null;
      var sp = ln.filter(function (x) { return x.market === "spread"; })[0], tot = ln.filter(function (x) { return x.market === "total"; })[0];
      if (side && sp && tot && sp.side === side) return "td+own spread+total";
    }
    return null;
  }
  var CACHE = {};
  /* Run (or reuse) one game's simulation. key changes when the game's lines or the players' availability change. */
  function gameRun(P, g, n) {
    var inp = gameFromSlate(g); if (!inp) return null;
    var key = g.game_id + "|" + g.spread_line + "|" + g.total_line + "|" + inp.home.players.concat(inp.away.players).map(function (p) { return p.id; }).join(",") + "|" + (n || 10000);
    if (CACHE[key]) return CACHE[key];
    tune(P, inp, g.spread_line, g.total_line, { n: 2000, iters: 3 });
    var res = simulate(P, inp, n || 10000, 4242);
    CACHE[key] = res; return res;
  }
  /* The slip: legs grouped by game. For each game with 2+ legs the simulation gives the dependence ratio for those
     exact legs; tested shapes use it in the headline chance (the app's own leg chances, times the ratio), the rest
     keep plain multiplying and get the simulated figure as a labelled research number.
     Returns {p (headline), p_plain, groups:[{game_id, tested, shape, ratio, joint, plain}], research (product with every
     same-game group simulated), used (any tested group)}. games: {game_id: slate game}. */
  function slipChance(P, legs, games, n) {
    var by = {}, order = [];
    (legs || []).forEach(function (l) { if (!by[l.game_id]) { by[l.game_id] = []; order.push(l.game_id); } by[l.game_id].push(l); });
    var p = 1, plainAll = 1, research = 1, ok = true, used = false, groups = [];
    order.forEach(function (gid) {
      var ls = by[gid], ps = ls.map(function (l) { return l.p; });
      if (ps.some(function (x) { return !(x > 0 && x < 1); })) { ok = false; return; }
      var plain = ps.reduce(function (a, b) { return a * b; }, 1); plainAll *= plain;
      if (ls.length < 2) { p *= plain; research *= plain; return; }
      var g = games[gid], res = g ? gameRun(P, g, n) : null, sl = ls.map(simLeg);
      var c = res && sl.every(Boolean) ? combo(res, sl) : null;
      if (!c) { p *= plain; research *= plain; groups.push({ game_id: gid, tested: false, shape: null, ratio: null, joint: null, plain: plain, why: "can't simulate these legs" }); return; }
      var joint = jointFromRatio(ps, c.ratio), shape = g ? testedShape(ls, g) : null;
      groups.push({ game_id: gid, tested: !!shape, shape: shape, ratio: c.ratio, joint: joint, plain: plain });
      research *= joint; if (shape) { p *= joint; used = true; } else p *= plain;
    });
    if (!ok || !(legs || []).length) return { p: null, p_plain: null, groups: groups, research: null, used: false };
    return { p: p, p_plain: plainAll, groups: groups, research: research, used: used };
  }

  var api = { simulate: simulate, tune: tune, combo: combo, legHits: legHits, jointFromRatio: jointFromRatio, prepTeam: prepTeam, gameFromSlate: gameFromSlate, simLeg: simLeg, testedShape: testedShape, slipChance: slipChance, version: "game-sim-v1" };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GameSim = api;
})(typeof window !== "undefined" ? window : this);
