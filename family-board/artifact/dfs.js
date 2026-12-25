/* DFS lineup engine. Pure functions shared by the page and the Node tests (tests/dfs.test.js).
   Nothing here talks to DraftKings or FanDuel: slates come from the sites' own files, lineups go back as files.
   Every estimate (projection, floor, ceiling, simulated finish) is an estimate. Nothing here is a chance of winning
   that has been tested against real contests. */
(function (root) {
  "use strict";
  var PROBS = [0.01, 0.05, 0.10, 0.15, 0.25, 0.35, 0.50, 0.65, 0.75, 0.85, 0.90, 0.95, 0.99];
  var FLEX_POS = ["RB", "WR", "TE"], ANY = ["QB", "RB", "WR", "TE", "K", "DST"];

  /* ------------------------------------------------------------------------------------------------ platform rules
     "checked" says where each rule was confirmed. Rules a site can change per contest (late swap, entry limits) are
     contest settings, not constants. */
  var RULES = {
    "dk:classic": { key: "dk:classic", site: "dk", format: "classic", name: "DraftKings Classic", cap: 50000, minGames: 2, lateSwap: true,
      slots: [["QB", ["QB"]], ["RB", ["RB"]], ["RB", ["RB"]], ["WR", ["WR"]], ["WR", ["WR"]], ["WR", ["WR"]], ["TE", ["TE"]], ["FLEX", FLEX_POS], ["DST", ["DST"]]],
      checked: ["9 players under a $50,000 cap: DraftKings lobby data, Nov 29 2026", "Slots QB, RB/FLEX, WR/FLEX, TE/FLEX, DST: DraftKings salary file, Nov 29 2026",
        "Players from at least 2 games: DraftKings guides (not in the file)", "Late swap until each player's game starts: DFS guides; confirm in the contest"] },
    "dk:showdown": { key: "dk:showdown", site: "dk", format: "showdown", name: "DraftKings Showdown (Captain)", cap: 50000, bothTeams: true, lateSwap: false, single: true,
      slots: [["CPT", ANY, 1.5, 1.5], ["FLEX", ANY], ["FLEX", ANY], ["FLEX", ANY], ["FLEX", ANY], ["FLEX", ANY]],
      checked: ["One game under a $50,000 cap: DraftKings lobby data, Nov 29 2026", "Captain costs 1.5x salary (own player ID) and scores 1.5x: DraftKings salary file, Nov 29 2026",
        "Kickers and defenses are in the pool: DraftKings salary file", "1 captain + 5 FLEX, at least one player from each team: DraftKings guides"] },
    "fd:classic": { key: "fd:classic", site: "fd", format: "classic", name: "FanDuel Full Roster", cap: 60000, maxPerTeam: 4, lateSwap: null,
      slots: [["QB", ["QB"]], ["RB", ["RB"]], ["RB", ["RB"]], ["WR", ["WR"]], ["WR", ["WR"]], ["WR", ["WR"]], ["TE", ["TE"]], ["FLEX", FLEX_POS], ["DEF", ["DST"]]],
      checked: ["$60,000 cap, at most 4 players from one team, half point per catch: FanDuel pages (read through search; FanDuel is blocked from this app's servers)",
        "Slots are read from your FanDuel upload template when you load one", "Late swap depends on the contest on FanDuel: set it per contest"] },
    "fd:single": { key: "fd:single", site: "fd", format: "showdown", name: "FanDuel Single Game", cap: 60000, bothTeams: true, lateSwap: false, single: true, noDst: true,
      slots: [["MVP", ANY, 1.5, 1.5], ["AnyFLEX", ANY], ["AnyFLEX", ANY], ["AnyFLEX", ANY], ["AnyFLEX", ANY], ["AnyFLEX", ANY]],
      checked: ["$60,000 cap; MVP scores 1.5x and (since 2025) costs 1.5x; five other spots; kickers allowed: FanDuel Research articles (read through search). CONFIRM in your contest: this format has changed before",
        "Slots are read from your FanDuel upload template when you load one"] }
  };
  var SCORING = {
    dk: { pass_yds: 0.04, pass_td: 4, ints: -1, rush_yds: 0.1, rush_td: 6, rec: 1, rec_yds: 0.1, rec_td: 6, fum: -1, two: 2, bonus: { pass_yds: [300, 3], rush_yds: [100, 3], rec_yds: [100, 3] } },
    fd: { pass_yds: 0.04, pass_td: 4, ints: -1, rush_yds: 0.1, rush_td: 6, rec: 0.5, rec_yds: 0.1, rec_td: 6, fum: -2, two: 2, bonus: { pass_yds: [300, 3], rush_yds: [100, 3], rec_yds: [100, 3] } }
  };
  var COMPONENTS = ["pass_yds", "pass_td", "ints", "rush_yds", "rush_td", "rec", "rec_yds", "rec_td", "fum", "two"];
  var TEAM_ALIAS = { JAC: "JAX", LAR: "LA", WSH: "WAS", OAK: "LV", LVR: "LV", SD: "LAC", STL: "LA", GNB: "GB", KAN: "KC", NWE: "NE", NOR: "NO", SFO: "SF", TAM: "TB", HST: "HOU", BLT: "BAL", CLV: "CLE", ARZ: "ARI" };
  var TEAM_NAMES = { cardinals: "ARI", falcons: "ATL", ravens: "BAL", bills: "BUF", panthers: "CAR", bears: "CHI", bengals: "CIN", browns: "CLE", cowboys: "DAL", broncos: "DEN", lions: "DET", packers: "GB",
    texans: "HOU", colts: "IND", jaguars: "JAX", chiefs: "KC", rams: "LA", chargers: "LAC", raiders: "LV", dolphins: "MIA", vikings: "MIN", patriots: "NE", saints: "NO", giants: "NYG", jets: "NYJ",
    eagles: "PHI", steelers: "PIT", seahawks: "SEA", "49ers": "SF", buccaneers: "TB", titans: "TEN", commanders: "WAS" };

  function normTeam(t) { var u = String(t || "").trim().toUpperCase(); return TEAM_ALIAS[u] || u; }
  function normName(s) { return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "").replace(/[^a-z0-9]/g, ""); }
  function normPos(p) { var u = String(p || "").trim().toUpperCase(); return u === "D" || u === "DEF" || u === "D/ST" ? "DST" : u; }
  function rules(key, over) { var r = RULES[key]; if (!r) return null; r = JSON.parse(JSON.stringify(r)); if (over) Object.keys(over).forEach(function (k) { if (over[k] !== undefined && over[k] !== null) r[k] = over[k]; }); return r; }

  /* ---------------------------------------------------------------------------------------------------------- maths */
  function erf(x) { var s = x < 0 ? -1 : 1; x = Math.abs(x); var t = 1 / (1 + 0.3275911 * x);
    return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }
  function phi(z) { return 0.5 * (1 + erf(z / Math.SQRT2)); }
  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function gauss(r) { var u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  /* chance a yardage total reaches a bonus threshold (gamma with the fitted spread; same formula as research/dfs_model.py) */
  function pOver(mean, th, cv) { mean = Math.max(mean, 0.1); var k = 1 / (cv * cv); return 0.5 * (1 - erf((Math.pow(th / mean, 1 / 3) - (1 - 1 / (9 * k))) / Math.sqrt(1 / (9 * k)) / Math.SQRT2)); }
  function points(c, site, yardCv, scoring) { var s = scoring || SCORING[site], p = 0;
    COMPONENTS.forEach(function (k) { p += s[k] * (c[k] || 0); });
    Object.keys(s.bonus || {}).forEach(function (k) { if (c[k] > 0 && yardCv && yardCv[k]) p += s.bonus[k][1] * pOver(c[k], s.bonus[k][0], yardCv[k]); });
    return p; }
  /* ---- sportsbook prop lines in the projection (his "Actually 1", Dec 7 2026; off by default)
     A line is a near 50/50 point, not an average, so each line becomes the average that gives the market's chance of
     the Over: yardage as a gamma curve with the model's spread, catches and passing TDs as counts (Poisson). The chance
     is the sharp books' no-margin chance at that line, else the two prices with the margin removed. Several lines or
     books for one stat are averaged. Touchdowns: expected TDs = -ln(1 - no-margin anytime TD chance), split between
     rushing and receiving as the app splits them (not for quarterbacks). The app's own number keeps every stat with no
     line. Blend: PROPS.w of the market, the rest the app's own, tested on Weeks 12-13 (research/props_blend.py). */
  var PROPS = { w: 0.5, cv: { rec_yds: 0.714, rush_yds: 0.645, pass_yds: 0.305 }, comp: { rec: "rec", rec_yds: "rec_yds", rush_yds: "rush_yds", pass_yds: "pass_yds", pass_td: "pass_td" } };
  function americanP(a) { a = +a; return a > 0 ? 100 / (a + 100) : -a / (-a + 100); }
  function devigOver(o, u) { var a = americanP(o), b = americanP(u), lo = 1, hi = 4, k = 1, i; for (i = 0; i < 60; i++) { k = (lo + hi) / 2; if (Math.pow(a, k) + Math.pow(b, k) > 1) lo = k; else hi = k; } return Math.pow(a, k); }
  function pOverPoisson(m, line) { var need = Math.floor(line) + 1, c = 0, t = Math.exp(-m), i; for (i = 0; i < need; i++) { c += t; t *= m / (i + 1); } return 1 - c; }
  function meanFromLine(stat, line, p) { var f = stat === "rec" || stat === "pass_td" ? function (m) { return pOverPoisson(m, line); } : function (m) { return pOver(m, line, PROPS.cv[stat]); },
      lo = 0.01, hi = Math.max(line * 4, 10), i, mid; for (i = 0; i < 60; i++) { mid = (lo + hi) / 2; if (f(mid) < p) lo = mid; else hi = mid; } return (lo + hi) / 2; }
  // bets.json "props" rows + odds_feed.json rows -> { gsis id: { stat: market average, td: expected TDs, n: lines used } }
  function propsIndex(lines, tdRows) { var out = {};
    (lines || []).forEach(function (r) { var p = null; if (!r || !r.id || !(r.s in PROPS.comp) || !(+r.l >= 0)) return;
      if (r.f !== null && r.f !== undefined) p = +r.f; else if (r.over && r.under && r.over.a !== undefined && r.under.a !== undefined) p = devigOver(r.over.a, r.under.a); else return;
      if (!(p > 0.03 && p < 0.97)) return; var x = (out[r.id] = out[r.id] || { n: 0 }); (x["_" + r.s] = x["_" + r.s] || []).push(meanFromLine(r.s, +r.l, p)); x.n++; });
    (tdRows || []).forEach(function (r) { if (!r || r.market !== "anytime_td" || !r.gsis_id || !(r.american || r.fair_p)) return; var p = r.fair_p ? +r.fair_p : americanP(r.american) * 0.92, x = (out[r.gsis_id] = out[r.gsis_id] || { n: 0 });
      (x._td = x._td || []).push(-Math.log(1 - Math.min(p, 0.95))); x.n++; });
    Object.keys(out).forEach(function (id) { var x = out[id]; Object.keys(x).forEach(function (k) { if (k.charAt(0) === "_") { x[k.slice(1)] = x[k].reduce(function (s, v) { return s + v; }, 0) / x[k].length; delete x[k]; } }); });
    return out; }
  // the app's stat line with the market blended in: -> { c, used: [stats] }
  function propBlend(c, x, pos, w) { var o = {}, used = [], k, tot, nw; w = w === undefined ? PROPS.w : w; for (k in c) o[k] = c[k]; if (!x) return { c: o, used: used };
    Object.keys(PROPS.comp).forEach(function (s) { if (x[s] !== undefined) { o[PROPS.comp[s]] = (1 - w) * (+o[PROPS.comp[s]] || 0) + w * x[s]; used.push(s); } });
    if (x.td !== undefined && pos !== "QB") { tot = (+o.rush_td || 0) + (+o.rec_td || 0); if (tot > 0) { nw = (1 - w) * tot + w * x.td; o.rush_td = (+o.rush_td || 0) * nw / tot; o.rec_td = (+o.rec_td || 0) * nw / tot; used.push("td"); } }
    return { c: o, used: used }; }
  /* Outcome at each of PROBS for a player projected at mu: what past players projected in the same range scored,
     interpolated between ranges and scaled beyond the ends (same rule as research/dfs_model.py curve()). */
  function outcomeCurve(tab, mu) { var m = tab.m, q = tab.q, n = m.length, scale = tab.scale !== false, i = 0, w;
    if (mu <= m[0]) return q[0].map(function (v) { return scale ? (m[0] > 0 ? v * mu / m[0] : v) : v + (mu - m[0]); });
    if (mu >= m[n - 1]) return q[n - 1].map(function (v) { return scale ? v * mu / m[n - 1] : v + (mu - m[n - 1]); });
    while (i < n - 2 && mu > m[i + 1]) i++; w = (mu - m[i]) / (m[i + 1] - m[i]);
    return q[i].map(function (v, j) { return v * (1 - w) + q[i + 1][j] * w; }); }
  /* Fuller percentiles for one player from his outcome curve (Dec 7 2026). PCT_CHECK: how often players really scored
     under each one in Weeks 12-13 (613 players; research/percentiles_check.js + .py). */
  var PCT_CHECK = { n: 613, under: { p25: 0.23, p50: 0.48, p75: 0.74, p90: 0.89, p95: 0.95 }, mid: { wk12: 0.54, wk13: 0.55 }, wide: { wk12: 0.83, wk13: 0.83 } };
  function pctiles(p) { var c = p && p.curve; if (!c || c.length !== PROBS.length) return null;
    return { p10: c[2], p15: c[3], p25: c[4], p50: c[6], p75: c[8], p85: c[9], p90: c[10], p95: c[11], p99: c[12] }; }
  function atProb(curve, u) { var n = PROBS.length, i = 0;
    if (u <= PROBS[0]) return curve[0];
    if (u >= PROBS[n - 1]) return curve[n - 1] + (u - PROBS[n - 1]) / (1 - PROBS[n - 1]) * (curve[n - 1] - curve[n - 2]);
    while (u > PROBS[i + 1]) i++; return curve[i] + (u - PROBS[i]) / (PROBS[i + 1] - PROBS[i]) * (curve[i + 1] - curve[i]); }

  /* ------------------------------------------------------------------------------------------------------- CSV in */
  function parseCsv(text) { var rows = [], row = [], cell = "", q = false, i, ch; text = String(text || "").replace(/^﻿/, "");
    for (i = 0; i < text.length; i++) { ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true; else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); cell = ""; rows.push(row); row = []; }
      else cell += ch; }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ""; }); }); }
  function etToUtcMs(y, mo, d, h, mi) { var guess = Date.UTC(y, mo - 1, d, h, mi), f, parts = {}, off;
    try { f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
      f.formatToParts(new Date(guess)).forEach(function (p) { parts[p.type] = +p.value; });
      off = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute) - guess; return guess - off; } catch (e) { return guess + 5 * 3600000; } }
  /* "SEA@SF 11/29/2026 04:25PM ET" (DraftKings) or "SEA@SF" (FanDuel) */
  function parseGame(s) { var m = /([A-Za-z]{2,4})\s*@\s*([A-Za-z]{2,4})(?:\s+(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*([AP]M))?/.exec(String(s || "")), o;
    if (!m) return null; o = { away: normTeam(m[1]), home: normTeam(m[2]), key: normTeam(m[1]) + "@" + normTeam(m[2]), startMs: null };
    if (m[3]) { var h = +m[6] % 12 + (m[8].toUpperCase() === "PM" ? 12 : 0); o.startMs = etToUtcMs(+m[5], +m[3], +m[4], h, +m[7]); }
    return o; }
  function findHeader(rows, need) { var r, c, ok; for (r = 0; r < rows.length; r++) for (c = 0; c < rows[r].length; c++) if (String(rows[r][c]).trim().toLowerCase() === need[0]) {
      ok = need.every(function (n) { return rows[r].slice(c).some(function (x) { return String(x).trim().toLowerCase() === n; }); }); if (ok) return { row: r, col: c }; }
    return null; }
  function colMap(hdr) { var m = {}; hdr.forEach(function (h, i) { var k = String(h).trim().toLowerCase(); if (k && !(k in m)) m[k] = i; }); return m; }

  /* A DraftKings or FanDuel salary / player-list file (also when it sits inside an entries or upload template) ->
     { site, format, players, games, problems }. Player: { id, name, pos, salary, team, opp, game, startMs, status, avg,
     cptId, cptSalary } (the last two on DraftKings Showdown, where the captain is a separate, dearer listing). */
  function readSalaryFile(text, opts) { var rows = parseCsv(text), at, hdr, m, out = { site: null, format: null, players: [], games: [], problems: [] }, by = {}, games = {}, i, r, g, p, id;
    opts = opts || {};
    at = findHeader(rows, ["position", "name + id", "roster position", "salary", "teamabbrev"]);
    if (at) { out.site = "dk"; hdr = rows[at.row].slice(at.col); m = colMap(hdr);
      for (i = at.row + 1; i < rows.length; i++) { r = rows[i].slice(at.col); id = String(r[m.id] || "").trim(); if (!id || !/^\d+$/.test(id)) continue;
        g = parseGame(r[m["game info"]]) || {}; var team = normTeam(r[m.teamabbrev]), pos = normPos(r[m.position]), name = String(r[m.name] || "").trim(), rp = String(r[m["roster position"]] || "").trim().toUpperCase();
        var key = normName(name) + "|" + team + "|" + pos, sal = Math.round(+r[m.salary]);
        if (!(sal > 0)) { out.problems.push("No salary for " + name); continue; }
        p = by[key]; if (!p) { p = by[key] = { id: null, name: name, pos: pos, salary: null, team: team, opp: g.away === team ? g.home : g.away, game: g.key || null, startMs: g.startMs || null,
          status: String(r[m.status] || "").trim().toUpperCase(), avg: +r[m.avgpointspergame] || 0 }; out.players.push(p); }
        if (rp === "CPT") { p.cptId = id; p.cptSalary = sal; out.format = "showdown"; } else { p.id = id; p.salary = sal; p.roster = rp; }
        if (g.key) games[g.key] = g; }
      out.format = out.format || "classic"; out.players = out.players.filter(function (x) { if (x.id) return true; out.problems.push(x.name + " has a captain listing but no FLEX listing"); return false; }); }
    else { at = findHeader(rows, ["id", "position", "nickname", "salary", "team"]);
      if (!at) { out.problems.push("This is not a DraftKings salary file or a FanDuel player list (no 'Name + ID' or 'Nickname' column found)."); return out; }
      out.site = "fd"; hdr = rows[at.row].slice(at.col); m = colMap(hdr);
      for (i = at.row + 1; i < rows.length; i++) { r = rows[i].slice(at.col); id = String(r[m.id] || "").trim(); if (!id || !/\d/.test(id)) continue;
        var fteam = normTeam(r[m.team]), fpos = normPos(r[m.position]), fsal = Math.round(+String(r[m.salary] || "").replace(/[$,]/g, "")); g = parseGame(r[m.game]) || {};
        if (!(fsal > 0)) { out.problems.push("No salary for " + r[m.nickname]); continue; }
        out.players.push({ id: id, name: String(r[m.nickname] || ((r[m["first name"]] || "") + " " + (r[m["last name"]] || ""))).trim(), pos: fpos, salary: fsal, team: fteam, opp: normTeam(r[m.opponent]) || (g.away === fteam ? g.home : g.away),
          game: g.key || null, startMs: null, status: String(r[m["injury indicator"]] || "").trim().toUpperCase(), avg: +r[m.fppg] || 0, roster: String(r[m["roster position"]] || "").trim().toUpperCase() });
        if (g.key) games[g.key] = g; }
      out.format = Object.keys(games).length === 1 && out.players.some(function (x) { return x.pos === "K"; }) ? "showdown" : "classic"; }
    out.games = Object.keys(games).map(function (k) { return games[k]; });
    if (opts.kickoffs) out.players.forEach(function (x) { if (!x.startMs && x.game && opts.kickoffs[x.game]) x.startMs = opts.kickoffs[x.game]; });
    if (!out.players.length) out.problems.push("No players found in the file.");
    out.key = out.site + ":" + (out.format === "showdown" && out.site === "fd" ? "single" : out.format);
    return out; }

  /* An entries file (DraftKings "DKEntries.csv" or FanDuel's entries upload template): the entries you already have,
     the slot columns in the site's own order, and (when present) the lineup each entry holds now. */
  function readEntriesFile(text) { var rows = parseCsv(text), out = { site: null, entries: [], slots: [], header: [], problems: [] }, r, hdr, m, i, c, idC, cnC, ciC, feeC, slotCols = [];
    for (r = 0; r < Math.min(rows.length, 12); r++) { hdr = rows[r].map(function (x) { return String(x).trim(); }); m = hdr.map(function (x) { return x.toLowerCase().replace(/[^a-z0-9]/g, ""); });
      idC = m.indexOf("entryid"); ciC = m.indexOf("contestid"); if (idC >= 0 && ciC >= 0) break; idC = -1; }
    if (idC < 0) { out.problems.push("No 'Entry ID' and 'Contest ID' columns found: this is not an entries file."); return out; }
    cnC = m.indexOf("contestname"); feeC = m.indexOf("entryfee");
    for (c = Math.max(idC, ciC, cnC, feeC) + 1; c < hdr.length; c++) { if (!hdr[c]) break; slotCols.push(c); }
    out.site = /entry id/i.test(hdr[idC]) ? "dk" : "fd"; out.slots = slotCols.map(function (x) { return hdr[x]; }); out.header = hdr.slice(0, slotCols.length ? slotCols[slotCols.length - 1] + 1 : hdr.length);
    for (i = r + 1; i < rows.length; i++) { var id = String(rows[i][idC] || "").trim(); if (!/^\d+$/.test(id)) continue;
      out.entries.push({ entryId: id, contestId: String(rows[i][ciC] || "").trim(), contestName: cnC >= 0 ? String(rows[i][cnC] || "").trim() : "", fee: feeC >= 0 ? +String(rows[i][feeC] || "").replace(/[$,]/g, "") || 0 : null,
        cells: slotCols.map(function (x) { return String(rows[i][x] || "").trim(); }), raw: rows[i].slice(0, out.header.length) }); }
    if (!out.entries.length) out.problems.push("The file has no entries in it.");
    return out; }
  /* the player ID inside an entries-file cell: "Name (12345)", "12345", "128874-83964:Name" or "128874-83964" */
  function cellId(cell) { var s = String(cell || "").trim(), m = /\((\d+)\)\s*(?:\(LOCKED\))?\s*$/i.exec(s); if (m) return m[1]; m = /^(\d[\d-]*)\s*(?::|$)/.exec(s); return m ? m[1] : null; }

  /* A projections file from anywhere: columns are found by name. Returns rows { name, id, team, pos, proj, floor, ceil, own }.
     Also reads (Dec 6 2026, from Derek's sheets): percentile exports with one column per site (name, pos, tm, dk_perc_20 ..
     dk_perc_90, dk_ownership, fd_perc_.., fd_ownership; the site's columns are used), sheets with Flr / Med / Roof, and a
     DraftKings contest standings file (Rank, EntryId, ..., Player, Roster Position, %Drafted, FPTS): from that file ONLY the
     ownership is taken (FPTS and Points are what happened, never a projection), a Showdown player's captain and flex shares
     are added together, and kind is "standings". site: "dk" (default) or "fd". */
  function readProjectionFile(text, site) { var rows = parseCsv(text), out = { rows: [], problems: [], columns: {}, kind: "projections" }, r, m, hdr, find, i, C, fd = site === "fd",
      S = function (a) { var b = []; a.forEach(function (x) { if (x.indexOf("dk_") === 0) { if (fd) b.push("fd_" + x.slice(3)); else b.push(x); } else b.push(x); }); return b; };
    find = function (m, names) { for (var k = 0; k < names.length; k++) for (var h in m) if (h === names[k] || h.replace(/[^a-z0-9]/g, "") === names[k].replace(/[^a-z0-9]/g, "")) return m[h]; return -1; };
    for (r = 0; r < Math.min(rows.length, 8); r++) { m = colMap(rows[r]);
      if (find(m, ["%drafted", "% drafted"]) >= 0 && find(m, ["player"]) >= 0) {      // DraftKings contest standings
        C = { name: find(m, ["player"]), id: -1, team: -1, pos: -1, proj: -1, floor: -1, ceil: -1, own: find(m, ["%drafted", "% drafted"]), slot: find(m, ["roster position"]) }; out.kind = "standings"; break; }
      C = { name: find(m, ["name", "player", "player name", "nickname"]), id: find(m, ["id", "player id", "playerid", "dfs id"]), team: find(m, ["team", "teamabbrev", "tm"]),
        pos: find(m, ["pos", "position"]), proj: find(m, S(["proj", "projection", "projected points", "fpts", "points", "fantasy points", "median", "med", "fp", "dk_perc_50", "dk_median", "dk_proj", "dk_points", "ows 50th"])),
        floor: find(m, S(["floor", "flr", "dk_perc_20", "dk_perc_15", "dk_floor", "ows 20th"])), ceil: find(m, S(["ceiling", "ceil", "roof", "dk_perc_85", "dk_perc_80", "dk_perc_90", "dk_ceiling", "ows roof"])),
        own: find(m, S(["ownership", "own", "own%", "projected ownership", "pown", "proj own", "dk_ownership", "dk_own", "dk own%"])) }; if ((C.name >= 0 || C.id >= 0) && (C.proj >= 0 || C.own >= 0)) break; C = null; }
    if (!C) { out.problems.push("No player column with a projection or ownership column was found."); return out; }
    hdr = rows[r]; ["name", "id", "team", "pos", "proj", "floor", "ceil", "own"].forEach(function (k) { if (C[k] >= 0) out.columns[k] = String(hdr[C[k]]).trim(); });
    var num = function (v) { var x = parseFloat(String(v === undefined ? "" : v).replace(/[%$,]/g, "")); return isFinite(x) ? x : null; };
    if (out.kind === "standings") { var by = {}, order = [], pct = /%/.test(rows.slice(r + 1).map(function (x) { return String(x[C.own] || ""); }).join(""));
      for (i = r + 1; i < rows.length; i++) { var nm = String(rows[i][C.name] || "").trim(), v = num(rows[i][C.own]); if (!nm || v === null) continue; if (pct) v = v / 100;
        if (!(nm in by)) { by[nm] = 0; order.push(nm); } by[nm] += v; }
      order.forEach(function (nm) { out.rows.push({ name: nm, id: "", team: "", pos: "", proj: null, floor: null, ceil: null, own: Math.min(1, Math.round(by[nm] * 10000) / 10000) }); });
      if (!out.rows.length) out.problems.push("The standings file has no players with a %Drafted value.");
      return out; }
    for (i = r + 1; i < rows.length; i++) { var row = rows[i], o = { name: C.name >= 0 ? String(row[C.name] || "").trim() : "", id: C.id >= 0 ? String(row[C.id] || "").trim() : "", team: C.team >= 0 ? normTeam(row[C.team]) : "", pos: C.pos >= 0 ? normPos(row[C.pos]) : "",
        proj: C.proj >= 0 ? num(row[C.proj]) : null, floor: C.floor >= 0 ? num(row[C.floor]) : null, ceil: C.ceil >= 0 ? num(row[C.ceil]) : null, own: C.own >= 0 ? num(row[C.own]) : null };
      if (o.name || o.id) out.rows.push(o); }
    return out; }

  /* -------------------------------------------------------------------------------------- pool: salaries + estimates
     Joins the slate's players to the app's projections (dfs.json) by name, team and position, then to an uploaded
     projections file when one is given. Nothing is invented: a player with no projection has proj === null and is
     left out of generated lineups (he can still be locked in by hand). */
  /* The injury report (measured on 2021-2026, research log run 10): of usable backs, receivers and tight ends listed
     Out or Doubtful on the week's own report 0.3% played; Questionable ones played 77% of the time and scored 0.69 of
     what an unflagged player with the same average did (checked on 2025-2026: error down 15.6%). Both rules apply
     only when the report on hand is for the slate's own week: a status from last week's report is shown with its
     week and changes nothing (41% of players listed Out the week before played the next game). Questionable
     quarterbacks played 53% of the time (85 cases): flagged, no number. */
  var INJ = { questionable: 0.7, positions: { RB: 1, WR: 1, TE: 1 } };
  /* Bad weather (Derek's rules, Dec 6 2026). An open-air game is flagged when its kickoff forecast has wind of 15 mph or more,
     or steady rain or snow (a 70%+ chance, or a forecast of moderate or heavy rain or snow). Quarterbacks, receivers, tight ends
     and kickers there are counted at 85%, or 75% when it is both windy and wet. Running backs there are counted at 110% (his
     call: teams run more in bad weather), and defenses at 105% (Dec 6 test: defenses in these games scored about 7% over
     their projection in 2023-2026, nearly all of it in 2023; 10% made the typical miss bigger). Domes and retractable roofs
     are left alone (whether the roof is open is not known ahead). Backtest 2023-2026 with the actual weather (15+ mph wind or rain): QBs scored about 8% and WRs
     about 10% under their projection, and running backs about 3% under theirs. */
  var WIND = { mph: 15, wetPct: 70, keep: 0.85, both: 0.75, rb: 1.1, dst: 1.05, positions: { QB: 1, WR: 1, TE: 1, K: 1 } };
  function weatherOf(g) { var w = g && g.weather; if (!w || !/^outdoor/.test(String(g.roof || w.roof || ""))) return null;
    var sky = String(w.sky || ""), mph = w.wind_mph, pct = w.precip_pct, windy = mph !== null && mph !== undefined && isFinite(mph) && mph >= WIND.mph,
      wet = (pct !== null && pct !== undefined && isFinite(pct) && pct >= WIND.wetPct) || (/heavy|moderate/i.test(sky) && /rain|snow|shower|sleet/i.test(sky)),
      snow = wet && /snow|sleet|flurr|wintry/i.test(sky);
    if (!windy && !wet) return null;
    var what = snow ? "snow" : "rain", chance = pct !== null && pct !== undefined && isFinite(pct) ? Math.round(pct) + "% chance" : "heavy";
    return { mph: windy ? mph : null, pct: wet ? pct : null, windy: windy, wet: wet, snow: snow, kind: windy && wet ? "wind and " + what : windy ? "wind" : what,
      keep: windy && wet ? WIND.both : WIND.keep,
      label: windy && wet ? "High wind (" + fmt1(mph) + " mph) and " + what + " (" + chance + ") forecast at kickoff" : windy ? "High wind (" + fmt1(mph) + " mph forecast at kickoff)" : (snow ? "Snow" : "Rain") + " (" + chance + ") forecast at kickoff" }; }
  /* Back from missed games (research log, run 10; real results 2021-2026). Running backs, receivers and tight ends who averaged 8+ points,
     missed 1, 2 or 3+ of their team's games and came back with no injury flag (208, 68 and 78 player-weeks) scored 78%, 72% and 77% of
     their usual points, against 90% for players who had not missed. Small samples, so the page flags them and applies no number. */
  var BACK = { lo: 0.72, hi: 0.78, rest: 0.9, n: 354, minAvg: 8 };
  /* Missed games and not on the week's injury report (Dec 7 2026, Derek's "Fix both"; research/missed_games/miss.py and flagged.py). Running backs,
     receivers and tight ends who averaged 8+ points, had missed their team's last game or more and were not on that week's
     report at all (no Out, Doubtful or Questionable): 93 player-weeks in Weeks 1-13 of 2026. They played 27% of the time and
     scored 3.2 points on average against a usual 10.0; counting them at 0 instead of their usual points cut the projection
     miss from 9.1 to 3.2 points per player. 2021-2025 (no injury report kept) agree: 13% to 39% played. Questionable players
     are not covered: 61% to 77% of them played, and the Questionable discount applies. Turned off with a switch. */
  /* Narrowed for the merge (Dec 7, coordinator note): the Dec 3 rule was "flag only: no projection is reduced". Only players
     with no snaps in their team's last 2+ games are left out; one missed game is flagged and nothing is applied, so a star
     with a single absence stays in. Split of the 93 (research/missed_games/split.py): missed 1 game, 32 player-weeks, 41%
     played; missed 2+, 61 player-weeks, 20% played (counting them at 0 cut the miss from 10.1 to 2.4 points). */
  var MISSED = { flagAvg: 8, n: 93, played: 0.27, scored: 3.2, usual: 10.0, missKeep: 9.1, missZero: 3.2, minMissed: 2, one: { n: 32, played: 0.41 }, twoPlus: { n: 61, played: 0.2, missKeep: 10.1, missZero: 2.4 } };
  function buildPool(slate, proj, opts) { opts = opts || {}; var injWeek = proj && proj.inj_week !== undefined ? proj.inj_week : null, injFresh = injWeek !== null && proj.week !== undefined && +injWeek === +proj.week, qOn = !(opts.injuries && opts.injuries.questionable === false), mOn = !(opts.injuries && opts.injuries.missed === false), wOn = !(opts.weather && opts.weather.wind === false), windG = {};
    var site = slate.site, siteName = site === "dk" ? "DraftKings" : "FanDuel", model = (proj && proj.model) || {}, dist = (model.dist || {})[site] || {}, cv = (model.dist || {}).yard_cv || model.yard_cv || {};
    var byKey = {}, byName = {}, dstBy = {}, kBy = {}, upId = {}, upName = {}, upDst = {}, totT = {}, src = opts.source || "app", pool = [], stats = { matched: 0, noProjection: 0, ambiguous: 0, uploaded: 0, uploadUnmatched: 0, reportOut: 0, questionable: 0, stale: 0, back: 0, missOut: 0, wind: 0, rbBoost: 0, dstBoost: 0, props: 0 }, usedUp = {}, PI = opts.props && opts.props.index && (opts.props.week === undefined || proj.week === undefined || +opts.props.week === +proj.week) ? opts.props.index : null;
    ((proj && proj.games) || []).forEach(function (g) { var x = weatherOf(g); if (x && g.g) windG[g.g] = x; if (isFinite(+g.total) && g.total !== null) { totT[normTeam(g.away)] = +g.total; totT[normTeam(g.home)] = +g.total; } });
    Object.keys((proj && proj.players) || {}).forEach(function (id) { var p = proj.players[id], k = normName(p.n) + "|" + normTeam(p.t); byKey[k] = byKey[k] === undefined ? id : null; (byName[normName(p.n)] = byName[normName(p.n)] || []).push(id); });
    Object.keys((proj && proj.dst) || {}).forEach(function (t) { dstBy[normTeam(t)] = proj.dst[t]; });
    Object.keys((proj && proj.k) || {}).forEach(function (id) { var k = proj.k[id]; kBy[normName(k.n)] = k; });
    ((opts.uploaded && opts.uploaded.rows) || []).forEach(function (r, i) { if (r.id) upId[r.id] = i; if (r.name) { var k = normName(r.name) + "|" + (r.team || ""); upName[k] = i; if (!(normName(r.name) in upName)) upName[normName(r.name)] = i; }
      // a defense row: matched by team, so "Arizona Cardinals" or "ARI" in a file finds the slate's "Cardinals" (Dec 6 2026)
      var rp = String(r.pos || "").toUpperCase().replace(/[^A-Z]/g, ""), w = String(r.name || "").trim().toLowerCase().split(/\s+/), dt = null;
      if (rp === "DST" || rp === "DEF" || rp === "D" || rp === "DEFENSE") dt = (r.team && normTeam(r.team)) || TEAM_NAMES[w[w.length - 1]] || TEAM_NAMES[normName(r.name)] || null;
      else if (!rp && w.length <= 3 && TEAM_NAMES[w[w.length - 1]]) dt = TEAM_NAMES[w[w.length - 1]];
      if (dt && !(dt in upDst)) upDst[dt] = i; });
    slate.players.forEach(function (sp) { var e = { id: sp.id, name: sp.name, pos: sp.pos, team: sp.team, opp: sp.opp, game: sp.game, startMs: sp.startMs, salary: sp.salary, cptId: sp.cptId || null, cptSalary: sp.cptSalary || null,
        status: sp.status || "", avg: sp.avg, gsis: null, app: null, proj: null, floor: null, ceil: null, curve: null, own: null, src: null, why: null, usage: null, flags: [], comp: null }, a = null, ids, u, ui;
      if (sp.pos === "DST") { var teamKey = sp.team || TEAM_NAMES[normName(sp.name)] || TEAM_NAMES[String(sp.name).trim().toLowerCase().split(" ").pop()]; a = dstBy[teamKey]; if (a) { e.app = a.mean; e.gsis = "DST:" + teamKey; e.usage = { opp_implied: a.opp_implied, sacks: a.sacks, tk: a.tk }; } else e.why = "no defense estimate for " + (teamKey || sp.name); }
      else if (sp.pos === "K") { a = kBy[normName(sp.name)]; if (a) { e.app = a.mean; e.gsis = "K:" + normName(sp.name); e.flags.push("kicker estimates are team-level and weak"); if (a.new) e.flags.push("new to the team: the team's recent kicking is used"); }
        else { var npk = ((proj && proj.no_projection) || []).filter(function (x) { return x.p === "K" && normName(x.n) === normName(sp.name); })[0]; e.why = npk ? npk.why : "no kicker estimate"; } }
      else { var id = byKey[normName(sp.name) + "|" + sp.team]; ids = byName[normName(sp.name)] || [];
        if (!id && ids.length === 1 && (proj.players[ids[0]].p === sp.pos)) id = ids[0];
        if (id === null && ids.length > 1) { e.why = "two players share this name"; stats.ambiguous++; }
        if (id) { a = proj.players[id]; e.gsis = id; e.comp = a.c; e.app = points(a.c, site, cv, opts.scoring);
          if (PI && PI[id]) { var pb = propBlend(a.c, PI[id], a.p || sp.pos, opts.props.w); if (pb.used.length) { e.appOwn = e.app; e.comp = pb.c; e.app = points(pb.c, site, cv, opts.scoring); e.propsUsed = pb.used; stats.props++;
            e.flags.push("prop lines: " + fmt1(e.app) + " with " + Math.round(100 * (opts.props.w === undefined ? PROPS.w : opts.props.w)) + "% of the market (" + fmt1(e.appOwn) + " app only)"); } } e.usage = Object.assign({}, a.u, { proj_tgt: a.opp && a.opp.tgt, proj_car: a.opp && a.opp.car, proj_att: a.opp && a.opp.att, vac: a.vac });
          if (a.inj) { var ist = String(a.inj).toLowerCase(), gone = /^(out|doubt)/.test(ist); e.inj = a.inj;
            if (ist === "inactive") e.flags.push("inactive on the latest roster list");
            else if (injWeek === null) e.flags.push("injury report: " + a.inj);                       // an older data file: the report's week was not recorded
            else if (!injFresh) { e.injStale = true; stats.stale++; e.flags.push("listed " + a.inj + " in Week " + injWeek + "; no report yet for Week " + proj.week); }
            else if (gone) { e.out = true; e.outBy = "report"; stats.reportOut++; e.flags.push(a.inj + " on this week's injury report: left out"); }
            else if (ist === "questionable") e.q = true;
            else e.flags.push("injury report: " + a.inj); }
          if (a.miss && a.miss.n >= 1 && a.miss.last) { e.miss = { n: +a.miss.n, last: +a.miss.last, avg: a.miss.avg === undefined ? null : a.miss.avg }; stats.back++;
            var sat = "has not played since Week " + e.miss.last + " (missed his team's last " + (e.miss.n === 1 ? "game" : e.miss.n + " games") + ")";
            // not on this week's injury report at all: most of these players sit again (MISSED), so he is left out unless the switch is off
            if (injFresh && !a.inj && mOn && !e.out && e.miss.n >= MISSED.minMissed && !/^(Q|QUESTIONABLE)$/.test(e.status)) { e.out = true; e.outBy = "missed"; stats.missOut++; e.flags.push(sat + " and is not on this week's injury report: left out"); }
            else e.flags.push(sat + (injFresh && !a.inj && !mOn ? " and is not on this week's injury report (not left out: the switch is off)" : "; no number applied")); }
          if (a.thin) e.flags.push("thin history"); if (a.new_team) e.flags.push("new team"); if (a.role === "up") e.flags.push("role growing"); if (a.role === "down") e.flags.push("role shrinking");
          if (a.t && normTeam(a.t) !== sp.team) e.flags.push("the app has him on " + a.t); }
        else if (!e.why) { var np = ((proj && proj.no_projection) || []).filter(function (x) { return normName(x.n) === normName(sp.name); })[0]; e.why = np ? np.why : "not in the app's player data"; } }
      ui = sp.id in upId ? upId[sp.id] : (sp.cptId && sp.cptId in upId ? upId[sp.cptId] : (normName(sp.name) + "|" + sp.team) in upName ? upName[normName(sp.name) + "|" + sp.team] : upName[normName(sp.name)]);
      if (ui === undefined && sp.pos === "DST") ui = upDst[sp.team || TEAM_NAMES[normName(sp.name)] || TEAM_NAMES[String(sp.name).trim().toLowerCase().split(" ").pop()]];
      u = ui === undefined ? null : opts.uploaded.rows[ui]; if (u) { usedUp[ui] = 1; e.up = u.proj; if (u.own !== null && u.own !== undefined) e.own = u.own > 1 ? u.own / 100 : u.own; }
      var mean = (src === "upload" && u && u.proj !== null) ? u.proj : e.app; e.src = mean === null || mean === undefined ? null : (src === "upload" && u && u.proj !== null ? "your file" : "app");
      if (e.q) { if (!INJ.positions[sp.pos]) e.flags.unshift("Questionable this week (questionable quarterbacks played about half the time; no number applied)");
        else if (e.src !== "app" || mean === null || mean === undefined) e.flags.unshift("Questionable this week" + (e.src === "your file" ? " (your file's number is used as it is)" : ""));
        else if (!qOn) e.flags.unshift("Questionable this week (not discounted: the switch is off)");
        else { e.fullProj = Math.max(mean, 0); mean = mean * INJ.questionable; e.qCut = INJ.questionable; stats.questionable++; e.flags.unshift("Questionable this week: counted at " + Math.round(100 * INJ.questionable) + "% (" + fmt1(e.fullProj) + " before)"); } }
      // a game's line moved since the projections were made, or you typed one in (artifact/line_moves.js, Dec 7)
      if (e.src === "app" && mean !== null && mean !== undefined && isFinite(mean) && typeof opts.lineAdj === "function") { var lm = opts.lineAdj(a, sp);
        if (lm && lm.keep !== 1) { e.preLine = Math.max(mean, 0); mean = mean * lm.keep; e.lineMove = lm; stats.lineMoved = (stats.lineMoved || 0) + 1;
          e.flags.unshift("Line moved (" + lm.from + " to " + lm.to + (lm.src === "you" ? ", yours" : "") + "): counted at " + Math.round(100 * lm.keep) + "% (" + fmt1(e.preLine) + " before)"); } }
      if (e.src === "app" && mean !== null && mean !== undefined && isFinite(mean) && (WIND.positions[sp.pos] || sp.pos === "RB" || sp.pos === "DST") && a && a.g && windG[a.g] !== undefined) {
        var wx = windG[a.g], wk = WIND.positions[sp.pos] ? wx.keep : sp.pos === "DST" ? WIND.dst : WIND.rb; e.windMph = wx.mph; e.wx = wx.kind;
        if (wOn) { e.preWind = Math.max(mean, 0); mean = mean * wk; if (wk < 1) { e.windCut = wk; stats.wind++; } else { e.wxBoost = wk; if (sp.pos === "DST") stats.dstBoost++; else stats.rbBoost++; }
          e.flags.unshift(wx.label + ": " + (wk < 1 ? "" : sp.pos === "DST" ? "defenses " : "running backs ") + "counted at " + Math.round(100 * wk) + "% (" + fmt1(e.preWind) + " before)"); }
        else e.flags.unshift(wx.label + ": not changed (the switch is off)"); }
      if (mean !== null && mean !== undefined && isFinite(mean)) { e.proj = Math.max(mean, 0); var tab = dist[sp.pos]; if (tab) { e.curve = outcomeCurve(tab, Math.max(e.proj, 0.01)); e.floor = e.curve[3]; e.ceil = e.curve[9]; }
        if (e.src === "your file" && u.floor !== null && u.ceil !== null) { e.floor = u.floor; e.ceil = u.ceil; e.fcSrc = "your file"; } stats.matched++; if (e.src === "your file") stats.uploaded++; }
      else stats.noProjection++;
      if (/^(O|OUT|IR|D|DOUBTFUL|NA|PUP|SUSP)$/.test(e.status)) { e.out = true; e.outBy = e.outBy || "site"; } if (e.status === "Q" || e.status === "QUESTIONABLE") e.flags.push("questionable");
      e.gameTotal = sp.team in totT ? totT[sp.team] : null;
      pool.push(e); });
    stats.uploadUnmatched = ((opts.uploaded && opts.uploaded.rows) || []).filter(function (r, i) { return !usedUp[i] && (r.proj || r.own); }).length;
    pool.siteName = siteName; var qbWarn = checkQuarterbacks(pool, stats);
    markValue(pool);
    return { players: pool, stats: stats, hasOwnership: pool.some(function (p) { return p.own !== null; }), site: site, warnings: qbWarn,
      injuries: { week: injWeek, slateWeek: proj && proj.week !== undefined ? proj.week : null, fresh: injFresh, cut: INJ.questionable, on: qOn },
      wind: { mph: WIND.mph, wetPct: WIND.wetPct, keep: WIND.keep, both: WIND.both, rb: WIND.rb, dst: WIND.dst, on: wOn, games: ((proj && proj.games) || []).filter(function (g) { return windG[g.g] !== undefined; }).map(function (g) { var x = windG[g.g]; return { g: g.g, away: g.away, home: g.home, mph: x.mph, pct: x.pct, kind: x.kind, keep: x.keep }; }) } }; }
  /* The site's salaries are the freshest word on who starts at quarterback. On each team: the dearest quarterback who
     is not out is the site's starter. An app projection (which assumes its man starts) on any cheaper teammate is
     withdrawn (until Dec 3 2026 only when the starter cost 12% more: Seattle's 10% gap in Week 12 slipped through), and a site starter the app has no projection for is called out. Projections from your own file are left alone. */
  function checkQuarterbacks(pool, stats) { var byTeam = {}, warn = [];
    pool.forEach(function (p) { if (p.pos === "QB") (byTeam[p.team] = byTeam[p.team] || []).push(p); });
    Object.keys(byTeam).forEach(function (t) { var qs = byTeam[t].filter(function (p) { return !p.out; }).sort(function (a, b) { return b.salary - a.salary; }), top = qs[0]; if (!top) return;
      byTeam[t].forEach(function (p) { if (p === top || p.proj === null || p.src !== "app" || p.out) return;
        if (top.salary > p.salary) { p.proj = null; p.floor = null; p.ceil = null; p.curve = null; p.src = null; p.app = null; p.value = false; p.why = "backup: " + (pool.siteName || "the site") + " prices " + top.name + " as " + t + "'s starter";
          stats.matched--; stats.noProjection++; warn.push(t + ": the app's data had " + p.name + " as the starting quarterback, but the salaries say " + top.name + " starts. " + p.name + "'s projection was withdrawn."); } });
      if (top.proj === null && qs.length > 1 || (top.proj === null && byTeam[t].some(function (p) { return p.out; }))) warn.push(t + ": no projection for " + top.name + ", the quarterback the salaries say starts (" + (top.why || "not in the app's data") + "). Upload a projection for him or leave " + t + "'s quarterback out."); });
    return warn; }

  /* "Value" = affordable AND a real role AND a ceiling that is high for the price. Low salary alone never qualifies. */
  function markValue(pool) { var byPos = {};
    pool.forEach(function (p) { if (p.proj !== null && !p.out) (byPos[p.pos] = byPos[p.pos] || []).push(p); });
    Object.keys(byPos).forEach(function (pos) { var a = byPos[pos], sal = a.map(function (p) { return p.salary; }).sort(function (x, y) { return x - y; }), cheap = sal[Math.floor(sal.length * 0.45)],
        cpk = a.filter(function (p) { return p.ceil !== null; }).map(function (p) { return p.ceil / p.salary * 1000; }).sort(function (x, y) { return y - x; }), bar = cpk[Math.floor(cpk.length * 0.33)] || Infinity;
      a.forEach(function (p) { var u = p.usage || {}, known = u.proj_car !== undefined || u.proj_tgt !== undefined,
          role = pos === "QB" || pos === "DST" || pos === "K" ? true : !known ? p.proj >= 7 : pos === "RB" ? ((u.proj_car || 0) + (u.proj_tgt || 0)) >= 8 : (u.proj_tgt || 0) >= 4;
        if (!known && FLEX_POS.indexOf(pos) >= 0 && p.flags.indexOf("role not checked against the app's usage data") < 0) p.flags.push("role not checked against the app's usage data");
        p.ptsPerK = p.proj / p.salary * 1000; p.ceilPerK = p.ceil === null ? null : p.ceil / p.salary * 1000;
        p.value = p.salary <= cheap && role && p.ceilPerK !== null && p.ceilPerK >= bar && pos !== "K"; p.role = role; p.roleKnown = known; }); }); }

  /* ----------------------------------------------------------------------------------------------------- simulation
     Each simulated slate draws every player's score from his outcome curve; players in one game move together the
     way they did in past seasons (model.corr: quarterback with his receivers, a defense against the other offense). */
  function chol(C, n) { var L = new Float64Array(n * n), i, j, k, s;
    for (i = 0; i < n; i++) for (j = 0; j <= i; j++) { s = C[i * n + j]; for (k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
      if (i === j) { if (s <= 1e-9) return null; L[i * n + i] = Math.sqrt(s); } else L[i * n + j] = s / L[j * n + j]; }
    return L; }
  function simulate(pool, model, nSims, seed, keep) { var P = pool.filter(function (p) { return p.proj !== null && p.curve && (!p.out || (keep && keep[p.id])); }), n = P.length, sims = new Float32Array(n * nSims), r = rng(seed || 1), corr = (model && model.corr) || { same: {}, opp: {} }, games = {}, top = {};
    P.forEach(function (p, i) { p._i = i; (games[p.game || p.team] = games[p.game || p.team] || []).push(p); if (p.pos === "WR" && (!top[p.team] || p.proj > top[p.team].proj)) top[p.team] = p; });
    var role = function (p) { return p.pos === "WR" && top[p.team] === p ? "WR1" : p.pos; }, look = function (a, b, same) { var x = role(a), y = role(b), t = same ? corr.same : corr.opp, v = t[x + "|" + y]; if (v === undefined) v = t[y + "|" + x]; return v || 0; };
    Object.keys(games).forEach(function (g) { var a = games[g], m = a.length, C = new Float64Array(m * m), L = null, f = 1, i, j, k, s, z = new Float64Array(m), tries = 0;
      while (!L && tries++ < 30) { for (i = 0; i < m; i++) for (j = 0; j < m; j++) C[i * m + j] = i === j ? 1 : f * look(a[i], a[j], a[i].team === a[j].team); L = chol(C, m); f *= 0.85; }
      for (s = 0; s < nSims; s++) { for (i = 0; i < m; i++) z[i] = gauss(r);
        for (i = 0; i < m; i++) { var v = 0; if (L) for (k = 0; k <= i; k++) v += L[i * m + k] * z[k]; else v = z[i]; sims[a[i]._i * nSims + s] = Math.max(atProb(a[i].curve, phi(v)), a[i].pos === "DST" ? -4 : 0); } } });
    return { players: P, sims: sims, n: nSims }; }

  /* ------------------------------------------------------------------------------------------------------ optimizer
     Best lineup for a set of player values under the salary cap and roster rules. Method: a price on salary is raised
     until the best-value roster fits the cap (Lagrangian), then leftover salary is spent on single upgrades. Fast enough
     to solve hundreds of simulated slates on a phone; it is a very good lineup for the values, not a proof of the best. */
  function slotNeeds(rl) { var need = {}, flex = 0; rl.slots.forEach(function (s) { if (s[1].length > 1) flex++; else need[s[1][0]] = (need[s[1][0]] || 0) + 1; }); return { need: need, flex: flex }; }
  function solveClassic(P, val, rl, st) { var sn = slotNeeds(rl), need = Object.assign({}, sn.need), flex = sn.flex, locked = st.locked || [], ban = {}, baseSal = 0, i, p, lk = {};
    for (i = 0; i < locked.length; i++) { p = locked[i]; lk[p.id] = 1; if (need[p.pos] > 0) need[p.pos]--; else if (flex > 0 && FLEX_POS.indexOf(p.pos) >= 0) flex--; else return { error: "Too many locked players at " + p.pos + " for this roster." };
      baseSal += p.salary; }
    if (baseSal > rl.cap) return { error: "Locked players cost $" + baseSal.toLocaleString() + ", over the $" + rl.cap.toLocaleString() + " cap." };
    var cand = P.filter(function (x) { return !lk[x.id] && !(st.exclude && st.exclude[x.id]) && val[x._v] !== undefined; });
    var lockCnt = {}; locked.forEach(function (x) { lockCnt[x.team] = (lockCnt[x.team] || 0) + 1; });
    var mx = rl.maxPerTeam || 0;
    var fill = function (lam) { var k, pos, chosen = [], cnt = Object.assign({}, lockCnt), arr, j, q, a, pools = {}, fl = [], took = {}, n;
      for (j = 0; j < cand.length; j++) { q = cand[j]; if (ban[q.id]) continue; a = val[q._v] - lam * q.salary / 1000; (pools[q.pos] = pools[q.pos] || []).push([a, q]); }
      for (pos in pools) pools[pos].sort(function (x, y) { return y[0] - x[0]; });
      for (pos in need) { arr = pools[pos] || []; n = 0; for (k = 0; k < arr.length && n < need[pos]; k++) { q = arr[k][1]; if (mx && (cnt[q.team] || 0) >= mx) continue; chosen.push(q); took[q.id] = 1; cnt[q.team] = (cnt[q.team] || 0) + 1; n++; } if (n < need[pos]) return null; }
      if (flex > 0) { FLEX_POS.forEach(function (fp) { (pools[fp] || []).forEach(function (e) { if (!took[e[1].id]) fl.push(e); }); }); fl.sort(function (x, y) { return y[0] - x[0]; }); n = 0;
        for (k = 0; k < fl.length && n < flex; k++) { q = fl[k][1]; if (mx && (cnt[q.team] || 0) >= mx) continue; chosen.push(q); cnt[q.team] = (cnt[q.team] || 0) + 1; n++; } if (n < flex) return null; }
      return chosen; };
    var total = function (ch) { var s = baseSal; for (var j = 0; j < ch.length; j++) s += ch[j].salary; return s; };
    var best = null, guard = 0;
    while (guard++ < 8) { var lo = 0, hi = 0.05, ch = fill(0), it; if (!ch) return { error: "Not enough eligible players to fill the roster." };
      if (total(ch) > rl.cap) { hi = 1; while (hi < 4000 && (!(ch = fill(hi)) || total(ch) > rl.cap)) hi *= 2; if (!ch || total(ch) > rl.cap) return { error: "No lineup fits under the salary cap with these locks and exclusions." };
        for (it = 0; it < 22; it++) { var mid = (lo + hi) / 2, c2 = fill(mid); if (c2 && total(c2) <= rl.cap) { hi = mid; ch = c2; } else lo = mid; } }
      // spend what is left: best single upgrade, repeated
      var left = rl.cap - total(ch), improved = true, inl, rounds = 0;
      while (improved && rounds++ < 12) { improved = false; inl = {}; var tc = Object.assign({}, lockCnt); ch.forEach(function (x) { inl[x.id] = 1; tc[x.team] = (tc[x.team] || 0) + 1; }); var bg = 1e-9, bi = -1, bq = null;
        for (i = 0; i < ch.length; i++) { var cur = ch[i]; for (var j2 = 0; j2 < cand.length; j2++) { var q2 = cand[j2]; if (inl[q2.id] || ban[q2.id]) continue;
            if (mx && q2.team !== cur.team && (tc[q2.team] || 0) >= mx) continue;
            if (q2.pos !== cur.pos && !(FLEX_POS.indexOf(q2.pos) >= 0 && FLEX_POS.indexOf(cur.pos) >= 0 && flexSwapOk(ch, cur, q2, sn))) continue;
            if (q2.salary - cur.salary > left) continue; var gain = val[q2._v] - val[cur._v]; if (gain > bg) { bg = gain; bi = i; bq = q2; } } }
        if (bq) { left -= bq.salary - ch[bi].salary; ch[bi] = bq; improved = true; } }
      var all = locked.concat(ch), over = null, tc2 = {}; all.forEach(function (x) { tc2[x.team] = (tc2[x.team] || 0) + 1; });
      if (mx) for (var t in tc2) if (tc2[t] > mx) return { error: "Your locked players put more than " + mx + " from " + t + " in one lineup." };
      if (rl.minGames) { var gs = {}; all.forEach(function (x) { gs[x.game || x.team] = 1; }); if (Object.keys(gs).length < rl.minGames) over = all[0].game || all[0].team; }
      if (!over) { best = all; break; }
      var worst = null; ch.forEach(function (x) { if ((x.game || x.team) === over && (!worst || val[x._v] < val[worst._v])) worst = x; }); if (!worst) return { error: "Locked players all come from one game; the lineup needs " + rl.minGames + " games." }; ban[worst.id] = 1; }
    if (!best) return { error: "Could not satisfy the team and game rules with these players." };
    return { players: best }; }
  function flexSwapOk(ch, cur, q, sn) { var cnt = {}; ch.forEach(function (x) { cnt[x.pos] = (cnt[x.pos] || 0) + 1; }); cnt[cur.pos]--; cnt[q.pos] = (cnt[q.pos] || 0) + 1; var extra = 0;
    for (var i = 0; i < FLEX_POS.length; i++) { var p = FLEX_POS[i], c = cnt[p] || 0, n = sn.need[p] || 0; if (c < n) return false; extra += c - n; } return extra <= sn.flex; }
  /* st.sg: single-game rules that are the user's choice, not the site's. oneRb = at most one running back from each
     team; noDstVsQb = no defense in a lineup whose captain is the other team's quarterback. Locked players are never
     dropped for them. */
  function solveShowdown(P, val, rl, st) { var cs = rl.slots[0], pm = cs[2] || 1.5, sm = cs[3] || 1, nFlex = rl.slots.length - 1, locked = st.locked || [], lockCpt = st.lockedCpt || null, lk = {}, i, sg = st.sg || {}, ruled = !!(sg.oneRb || sg.noDstVsQb);
    locked.forEach(function (p) { lk[p.id] = 1; }); if (lockCpt) lk[lockCpt.id] = 1;
    // may q join a lineup whose captain is c and whose other players are `others`?
    var fits = function (c, others, q) { if (lk[q.id]) return true; if (sg.noDstVsQb && c.pos === "QB" && q.pos === "DST" && q.team !== c.team) return false;
      if (sg.oneRb && q.pos === "RB") { if (c.pos === "RB" && c.team === q.team) return false; for (var j = 0; j < others.length; j++) if (others[j].pos === "RB" && others[j].team === q.team) return false; } return true; };
    var capOk = function (c) { if (!ruled || c === lockCpt) return true; return !locked.some(function (x) { return (sg.noDstVsQb && c.pos === "QB" && x.pos === "DST" && x.team !== c.team) || (sg.oneRb && c.pos === "RB" && x.pos === "RB" && x.team === c.team); }); };
    if (locked.length > nFlex) return { error: "More locked players than open spots." };
    var cand = P.filter(function (x) { return !(st.exclude && st.exclude[x.id]) && val[x._v] !== undefined && !(rl.noDst && x.pos === "DST"); });
    var csal = function (p) { return p.cptSalary || Math.round(p.salary * sm); };
    var fill = function (lam) { var arr = cand.filter(function (q) { return !lk[q.id]; }).map(function (q) { return [val[q._v] - lam * q.salary / 1000, q]; }).sort(function (x, y) { return y[0] - x[0]; }), best = null, bestV = -Infinity,
        caps = lockCpt ? [lockCpt] : cand.filter(function (q) { return !lk[q.id] && !(st.noCpt && st.noCpt[q.id]); }), need = nFlex - locked.length, lockV = 0;
      locked.forEach(function (p) { lockV += val[p._v] - lam * p.salary / 1000; });
      caps.forEach(function (c) { if (!capOk(c)) return; var v = pm * val[c._v] - lam * csal(c) / 1000 + lockV, fl = [], k = 0, rb = null, noD = sg.noDstVsQb && c.pos === "QB" ? c.team : null, q;
        if (sg.oneRb) { rb = {}; if (c.pos === "RB") rb[c.team] = 1; locked.forEach(function (x) { if (x.pos === "RB") rb[x.team] = 1; }); }
        while (fl.length < need && k < arr.length) { q = arr[k][1]; k++; if (q === c || (noD && q.pos === "DST" && q.team !== noD)) continue; if (rb && q.pos === "RB") { if (rb[q.team]) continue; rb[q.team] = 1; } fl.push(q); v += arr[k - 1][0]; }
        if (fl.length < need) return; if (v > bestV) { bestV = v; best = { cpt: c, flex: locked.concat(fl) }; } });
      return best; };
    var total = function (b) { var s = csal(b.cpt); b.flex.forEach(function (x) { s += x.salary; }); return s; }, b = fill(0), lo = 0, hi = 1, it;
    if (!b) return { error: "Not enough eligible players to fill the roster." };
    if (total(b) > rl.cap) { while (hi < 4000 && (!(b = fill(hi)) || total(b) > rl.cap)) hi *= 2; if (!b || total(b) > rl.cap) return { error: "No lineup fits under the salary cap with these locks and exclusions." };
      for (it = 0; it < 22; it++) { var mid = (lo + hi) / 2, c2 = fill(mid); if (c2 && total(c2) <= rl.cap) { hi = mid; b = c2; } else lo = mid; } }
    var left = rl.cap - total(b), improved = true, rounds = 0;
    while (improved && rounds++ < 10) { improved = false; var inl = {}; inl[b.cpt.id] = 1; b.flex.forEach(function (x) { inl[x.id] = 1; }); var bg = 1e-9, bi = -1, bq = null;
      for (i = 0; i < b.flex.length; i++) { if (lk[b.flex[i].id]) continue; cand.forEach(function (q) { if (inl[q.id] || q.salary - b.flex[i].salary > left) return; var g = val[q._v] - val[b.flex[i]._v]; if (g > bg && (!ruled || fits(b.cpt, b.flex.filter(function (x, j) { return j !== i; }), q))) { bg = g; bi = i; bq = q; } }); }
      if (bq) { left -= bq.salary - b.flex[bi].salary; b.flex[bi] = bq; improved = true; } }
    if (rl.bothTeams) { var teams = {}; [b.cpt].concat(b.flex).forEach(function (x) { teams[x.team] = 1; });
      if (Object.keys(teams).length < 2) { var only = b.cpt.team, wi = -1, rep = null; b.flex.forEach(function (x, j) { if (!lk[x.id] && (wi < 0 || val[x._v] < val[b.flex[wi]._v])) wi = j; });
        if (wi < 0) return { error: "Locked players are all from one team; the lineup needs both teams." };
        cand.forEach(function (q) { if (q.team !== only && q.id !== b.cpt.id && q.salary - b.flex[wi].salary <= left && (!rep || val[q._v] > val[rep._v]) && (!ruled || fits(b.cpt, b.flex.filter(function (x, j) { return j !== wi; }), q))) rep = q; });
        if (!rep) return { error: "No affordable player from the other team to satisfy the both-teams rule." }; b.flex[wi] = rep; } }
    return { cpt: b.cpt, players: b.flex }; }
  /* ---- Hidden value list (his spec section 5, "Now build 2", Dec 7 2026)
     For each simulated slate the best lineup under the cap is found (solve); a player's "optimal share" is the part of
     those best lineups he is in (as captain or not). Per player also: average, median and 90th-percentile simulated
     points, the chance of 2x-6x salary value (points >= k x salary / $1,000, flex salary), file ownership and leverage
     (optimal share minus ownership, in points) when a file is loaded. Players under the top tier's share are put in
     tiers (HIDDEN.tiers, changeable) and ranked by a Hidden Value Score. Players with no clear role, out, or with
     under HIDDEN.minP4 chance of 4x are left off: a low share from a small role is not hidden value. The score's
     parts and weights were chosen on past Showdowns (research/hidden_value.js): see HIDDEN.w. */
  var HIDDEN = { tiers: [[0.02, "Deep Sleeper"], [0.05, "High-Risk Sleeper"], [0.10, "Contrarian Value"], [0.15, "Underutilized Value"]], minP4: 0.05, w: { p4: 0, ceilK: 1, share: 0.5, own: 0 }, test: { top: "1.40", base: "1.13", zero: "about half" } };
  function hiddenTier(share, tiers) { tiers = tiers || HIDDEN.tiers; for (var i = 0; i < tiers.length; i++) if (share < tiers[i][0]) return tiers[i][1]; return null; }
  async function hiddenValue(poolObj, model, rl, opts, tick) { opts = opts || {}; tick = tick || function () { return Promise.resolve(); };
    var nS = opts.sims || 1000, sim = simulate(poolObj.players, model, nS, opts.seed || 4242), P = sim.players, n = P.length, k, i, s, cnt = new Float64Array(n), half = new Float64Array(n), done = 0;
    if (n < rl.slots.length) return { error: "Only " + n + " players have a projection; the roster needs " + rl.slots.length + "." };
    var ex = {}; P.forEach(function (p, j) { p._v = j; if (p.out) ex[p.id] = 1; }); var val = new Float64Array(n), sg = rl.single ? { oneRb: !(opts.single && opts.single.oneRb === false), noDstVsQb: false } : null;
    for (s = 0; s < nS; s++) { for (i = 0; i < n; i++) val[i] = sim.sims[i * nS + s];
      var b = solve(P, val, rl, { exclude: ex, sg: sg }); if (b.error) continue; done++;
      [b.cpt].concat(b.players).forEach(function (p) { if (p) { cnt[p._v]++; if (s < nS / 2) half[p._v]++; } });
      if (s % 50 === 49) await tick(s + 1, nS); }
    if (!done) return { error: "No lineup fits under the salary cap." };
    var doneHalf = Math.ceil(Math.min(done, nS / 2)), drift = 0, rows = P.map(function (p, j) { var a = Array.prototype.slice.call(sim.sims.subarray(j * nS, (j + 1) * nS)).sort(function (x, y) { return x - y; }), sum = 0, hit = [0, 0, 0, 0, 0], sal = p.salary / 1000;
      a.forEach(function (v) { sum += v; for (k = 2; k <= 6; k++) if (v >= k * sal) hit[k - 2]++; });
      var share = cnt[j] / done, sh2 = half[j] / doneHalf; drift = Math.max(drift, Math.abs(share - sh2));
      return { id: p.id, name: p.name, team: p.team, pos: p.pos, salary: p.salary, proj: p.proj, avg: sum / nS, median: a[Math.floor(nS / 2)], p90: a[Math.floor(nS * 0.9)], ceilK: a[Math.floor(nS * 0.9)] / sal,
        x: hit.map(function (h) { return h / nS; }), share: share, own: p.own === null || p.own === undefined ? null : p.own, lev: p.own === null || p.own === undefined ? null : share - p.own, role: p.roleKnown ? p.role !== false : true, out: !!p.out, q: !!p.q, src: p.src }; });
    var top = (opts.tiers || HIDDEN.tiers), cut = top[top.length - 1][0], w = Object.assign({}, HIDDEN.w, opts.w || {}), minP4 = opts.minP4 === undefined ? HIDDEN.minP4 : opts.minP4;
    var cand = rows.filter(function (r) { return r.share < cut && !r.out && r.role && r.pos !== "K" && r.x[2] >= minP4; }), z = function (key, f) { var v = cand.map(f), m = avgOf(v) || 0, sd = Math.sqrt(avgOf(v.map(function (x) { return (x - m) * (x - m); })) || 0) || 1; cand.forEach(function (r, j) { r["_z" + key] = (v[j] - m) / sd; }); };
    z("p4", function (r) { return r.x[2]; }); z("ceilK", function (r) { return r.ceilK; }); z("share", function (r) { return r.share; });
    var withOwn = cand.some(function (r) { return r.own !== null; }); if (withOwn) z("own", function (r) { return r.own === null ? 0 : -r.own; });
    cand.forEach(function (r) { r.score = w.p4 * r._zp4 + w.ceilK * r._zceilK + w.share * r._zshare + (withOwn ? w.own * r._zown : 0); r.tier = hiddenTier(r.share, top); ["p4", "ceilK", "share", "own"].forEach(function (q) { delete r["_z" + q]; }); });
    cand.sort(function (a, c) { return c.score - a.score; });
    return { sims: nS, solved: done, drift: drift, rows: rows.sort(function (a, c) { return c.share - a.share; }), hidden: cand, tiers: top, withOwnership: withOwn, left: rows.filter(function (r) { return r.share < cut && cand.indexOf(r) < 0 && !r.out && r.pos !== "K"; }).length }; }
  function solve(P, val, rl, st) { return rl.single ? solveShowdown(P, val, rl, st || {}) : solveClassic(P, val, rl, st || {}); }

  /* Put a classic lineup into the site's slots. The FLEX gets the eligible player who kicks off latest, which keeps
     the most options open for a late swap. Returns [{slot, player}] in the site's column order. */
  function toSlots(players, rl, cpt) { var out = [], left = players.slice(), i, s, j;
    if (rl.single) { out.push({ slot: rl.slots[0][0], player: cpt, captain: true }); players.forEach(function (p, k) { out.push({ slot: rl.slots[k + 1] ? rl.slots[k + 1][0] : "FLEX", player: p }); }); return out; }
    var sn = slotNeeds(rl), flexPick = null, cnt = {}; left.forEach(function (p) { cnt[p.pos] = (cnt[p.pos] || 0) + 1; });
    var extra = left.filter(function (p) { return FLEX_POS.indexOf(p.pos) >= 0 && cnt[p.pos] > (sn.need[p.pos] || 0); });
    extra.sort(function (a, b) { return (b.startMs || 0) - (a.startMs || 0) || a.salary - b.salary; }); flexPick = extra[0] || null;
    for (i = 0; i < rl.slots.length; i++) { s = rl.slots[i]; if (s[1].length > 1) { out.push({ slot: s[0], player: flexPick }); continue; }
      j = -1; left.forEach(function (p, k) { if (j < 0 && p.pos === s[1][0] && p !== flexPick) j = k; }); out.push({ slot: s[0], player: j >= 0 ? left.splice(j, 1)[0] : null }); }
    return out; }
  function lineupSalary(lu) { var s = 0; lu.slots.forEach(function (x) { if (x.player) s += x.captain ? (x.player.cptSalary || Math.round(x.player.salary * (lu.capSalMult || 1.5))) : x.player.salary; }); return s; }
  function lineupKey(lu) { return lu.slots.map(function (x) { return (x.captain ? "C:" : "") + (x.player ? x.player.id : "-"); }).sort().join(","); }

  /* Is this lineup legal for the format? Returns a list of problems (empty = valid). */
  function validateLineup(lu, rl, poolById) { var probs = [], seen = {}, teams = {}, games = {}, sal = 0, i, x, p;
    if (lu.slots.length !== rl.slots.length) probs.push("The lineup has " + lu.slots.length + " spots; this format has " + rl.slots.length + ".");
    for (i = 0; i < lu.slots.length; i++) { x = lu.slots[i]; p = x.player; if (!p) { probs.push("Empty spot: " + x.slot + "."); continue; }
      if (poolById && !poolById[p.id]) probs.push(p.name + " is not in this slate.");
      if (seen[p.id]) probs.push(p.name + " is used twice."); seen[p.id] = 1;
      var sl = rl.slots[i]; if (sl && sl[1].indexOf(p.pos) < 0) probs.push(p.name + " (" + p.pos + ") cannot fill " + sl[0] + ".");
      if (rl.noDst && p.pos === "DST") probs.push("Defenses are not allowed in this format.");
      teams[p.team] = (teams[p.team] || 0) + 1; games[p.game || p.team] = 1; sal += i === 0 && rl.single ? (p.cptSalary || Math.round(p.salary * (rl.slots[0][3] || 1))) : p.salary; }
    if (sal > rl.cap) probs.push("Salary $" + sal.toLocaleString() + " is over the $" + rl.cap.toLocaleString() + " cap.");
    if (rl.maxPerTeam) Object.keys(teams).forEach(function (t) { if (teams[t] > rl.maxPerTeam) probs.push(teams[t] + " players from " + t + "; the limit is " + rl.maxPerTeam + "."); });
    if (rl.minGames && Object.keys(games).length < rl.minGames) probs.push("Players must come from at least " + rl.minGames + " games.");
    if (rl.bothTeams && Object.keys(teams).length < 2 && lu.slots.every(function (s) { return s.player; })) probs.push("The lineup needs at least one player from each team.");
    return probs; }

  /* --------------------------------------------------------------------------------------------- payout and the field */
  /* payout(pct) for a finish at the top `pct` share of the field (0 = first place), in multiples of the entry fee */
  function payoutCurve(contest) { var k = contest.kind || "tournament", N = Math.max(+contest.field || 1000, 2), paid, minCash, first, table = contest.table;
    if (table && table.length) { return function (pct) { var rank = Math.max(1, Math.ceil(pct * N)); for (var i = 0; i < table.length; i++) if (rank >= table[i][0] && rank <= table[i][1]) return table[i][2] / (contest.fee || 1); return 0; }; }
    if (k === "double_up") { paid = contest.paidPct || 0.45; return function (pct) { return pct <= paid ? 2 : 0; }; }
    if (k === "fifty_fifty") { paid = contest.paidPct || 0.5; return function (pct) { return pct <= paid ? 1.8 : 0; }; }
    if (k === "h2h") return function (pct) { return pct <= 0.5 ? 1.8 : 0; };
    if (k === "winner_take_all") return function (pct) { return pct <= 1 / N ? 0.9 * N : 0; };
    paid = contest.paidPct || 0.22; minCash = contest.minCash || 1.6; first = contest.firstMult || Math.max(20, 0.12 * 0.85 * N);
    var np = Math.max(2, Math.round(paid * N)), alpha = Math.log(first / minCash) / Math.log(np);
    return function (pct) { if (pct > paid) return 0; var rank = Math.max(1, pct * N); return minCash * Math.pow(np / rank, alpha); }; }
  function paidShare(contest) { var k = contest.kind || "tournament", N = Math.max(+contest.field || 1000, 2); if (contest.table && contest.table.length) return Math.min(1, contest.table[contest.table.length - 1][1] / N);
    return contest.paidPct || (k === "double_up" ? 0.45 : k === "fifty_fifty" || k === "h2h" ? 0.5 : k === "winner_take_all" ? 1 / N : 0.22); }
  /* "1: 100000", "2-5: 20000", "6 - 10  $5,000" -> [[from, to, prize]] */
  function parsePayoutTable(text) { var out = []; String(text || "").split(/[\n;]+/).forEach(function (line) { var m = /^\s*(\d[\d,]*)(?:\s*(?:-|to|–)\s*(\d[\d,]*))?(?:st|nd|rd|th)?\s*[:=\t ]\s*\$?\s*([\d,]+(?:\.\d+)?)/i.exec(line.replace(/(\d)(st|nd|rd|th)\b/gi, "$1"));
      if (m) out.push([+m[1].replace(/,/g, ""), +(m[2] || m[1]).replace(/,/g, ""), +m[3].replace(/,/g, "")]); }); return out.sort(function (a, b) { return a[0] - b[0]; }); }

  /* ---------------------------------------------------------------------------------------------------- generation */
  function scoreVec(lu, sim) { var n = sim.n, v = new Float32Array(n), mult = lu.capPtsMult || 1.5; lu.slots.forEach(function (x) { var p = x.player, o = p._i * n, m = x.captain ? mult : 1; for (var s = 0; s < n; s++) v[s] += m * sim.sims[o + s]; }); return v; }
  function mkLineup(res, rl) { var slots = toSlots(res.players, rl, res.cpt), lu = { slots: slots, capPtsMult: rl.single ? rl.slots[0][2] || 1.5 : 1, capSalMult: rl.single ? rl.slots[0][3] || 1 : 1 };
    lu.salary = lineupSalary(lu); lu.key = lineupKey(lu); lu.proj = 0; lu.ceil = 0; lu.floor = 0;
    slots.forEach(function (x) { var m = x.captain ? lu.capPtsMult : 1; lu.proj += m * x.player.proj; lu.ceilSum = (lu.ceilSum || 0) + m * (x.player.ceil || x.player.proj); }); return lu; }
  function stackOf(lu) { var qb = null, mates = [], back = [], byTeam = {}; lu.slots.forEach(function (x) { if (x.player.pos === "QB" && (!qb || x.captain)) qb = x.player; byTeam[x.player.team] = (byTeam[x.player.team] || 0) + 1; });
    if (qb) lu.slots.forEach(function (x) { var p = x.player; if (p === qb) return; if (p.team === qb.team && (p.pos === "WR" || p.pos === "TE" || p.pos === "RB")) mates.push(p); else if (p.team === qb.opp && p.pos !== "DST" && p.pos !== "K") back.push(p); });
    var passM = mates.filter(function (p) { return p.pos !== "RB"; });
    return { qb: qb, mates: mates, pass: passM, back: back, label: !qb ? "No quarterback" : (qb.name + (passM.length ? " + " + passM.map(function (p) { return p.name; }).join(", ") : " (no stack)") + (back.length ? "; bring-back " + back.map(function (p) { return p.name; }).join(", ") : "")),
      key: qb ? qb.team + ":" + passM.length + ":" + (back.length ? 1 : 0) : "none", teamMax: Math.max.apply(null, Object.keys(byTeam).map(function (t) { return byTeam[t]; })) }; }

  /* Each lineup against the assumed field on one set of simulated slates: its own score spread, how often it beats the
     field's cash line and reaches its top slice, and on which slates (for judging lineups as a set). */
  function evaluate(lineups, field, sim, paid, tail, cache) { var n = sim.n, F = field.length, fsort = cache && cache.fsort, s, i, out = [], hits = [], cashes = [];
    if (!fsort) { var fs = field.map(function (l) { return scoreVec(l, sim); }); fsort = new Array(n);
      for (s = 0; s < n; s++) { var col = new Float32Array(F); for (i = 0; i < F; i++) col[i] = fs[i][s]; fsort[s] = col.sort(); } if (cache) cache.fsort = fsort; }
    lineups.forEach(function (lu) { var v = scoreVec(lu, sim); if (cache && cache.keep) (cache.vecs = cache.vecs || []).push(v); var cash = 0, top1 = 0, top10 = 0, sum = 0, hit = new Uint8Array(n), ch = new Uint8Array(n);
      for (s = 0; s < n; s++) { var c2 = fsort[s], lo = 0, hi = F, x = v[s]; while (lo < hi) { var md = (lo + hi) >> 1; if (c2[md] <= x) lo = md + 1; else hi = md; }
        var pct = (F - lo) / F; if (pct < paid) { cash++; ch[s] = 1; } if (pct < tail) { top1++; hit[s] = 1; } if (pct < 0.1) top10++; sum += x; }
      var sorted = Array.prototype.slice.call(v).sort(function (a, b) { return a - b; });
      out.push({ mean: sum / n, p15: sorted[Math.floor(n * 0.15)], p25: sorted[Math.floor(n * 0.25)], p50: sorted[Math.floor(n * 0.5)], p75: sorted[Math.floor(n * 0.75)], p85: sorted[Math.floor(n * 0.85)], p90: sorted[Math.floor(n * 0.9)], p95: sorted[Math.floor(n * 0.95)], cash: cash / n, top1: top1 / n, top10: top10 / n, tail: tail, paid: paid });
      hits.push(hit); cashes.push(ch); });
    return { metrics: out, hits: hits, cashes: cashes }; }

  /* the top slice of a contest that the "aggressive" goal aims at: the top 1/sqrt(field), never deeper than the top 1% or wider than 15% */
  function topSlice(contest) { return Math.min(0.15, Math.max(0.01, 1 / Math.sqrt(Math.max(+(contest && contest.field) || 1000, 2)))); }
  /* How different the lineups of a set must be. The default is two fixed limits (two lineups share at most 6 of 9 players, or 4 of 6 in a
     single game; on a multi-game slate no player is in every lineup of a set of five). A second rule can be CHOSEN for five tournament
     lineups on a multi-game slate: the simulated scores of any two lineups may correlate at most 0.65, in place of both limits.
     Tested on simulated slates only (research log, runs 5, 9 and 14): the chance that at least one of five reaches the top 1% was ahead
     in 8 of 8 comparisons on Week 12 (+0.5 to +1.4 points on about 14-24%), and on Week 13 level on the main slate (-0.07 and -0.15,
     each within its error) and ahead on the Thursday-to-Monday slate (+0.45 and +0.74); cash coverage level throughout. Level on the
     main slate is why it is a choice and not the default (DIVERSITY.auto). It lost on single games and did nothing for sets of 2 to 4,
     so it is offered only where it was tested: tournaments, plans of aggressive and balanced lineups with at least three aggressive. */
  var DIVERSITY = { corr: 0.65, lineups: 5, step: 0.05, minAggressive: 3, auto: false };
  function scoreRuleFits(rl, plan, contest) { if (!rl || rl.single || !plan || plan.length !== DIVERSITY.lineups || isCash(contest || {})) return false;
    var a = 0; for (var i = 0; i < plan.length; i++) { if (plan[i] === "aggressive") a++; else if (plan[i] !== "balanced") return false; } return a >= DIVERSITY.minAggressive; }
  // in force for this build? Only where it fits, when asked for (settings.scoreRule), with no fixed limit or other cap given, and with
  // no player locked into every lineup (locked players were not part of the tests, and they push every pair's correlation up)
  function scoreRuleOn(rl, plan, contest, settings) { settings = settings || {}; if (settings.maxShared || settings.maxExposure || settings.maxCorr !== undefined || (settings.locks && settings.locks.length) || settings.cptLock || (settings.specs && settings.specs.length)) return false;
    return (settings.scoreRule === undefined ? DIVERSITY.auto : !!settings.scoreRule) && scoreRuleFits(rl, plan, contest); }
  /* The n games with the highest over/under total on this slate (Dec 6 2026, from the owner's sheets). [] when the app has
     no betting line for the slate's games. Ties at the cut are kept. */
  function topTotalGames(poolObj, n) { var tot = {}; ((poolObj && poolObj.players) || poolObj || []).forEach(function (p) { if (p.game && p.gameTotal !== null && p.gameTotal !== undefined) tot[p.game] = p.gameTotal; });
    var ks = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; }); if (!ks.length) return [];
    var cut = tot[ks[Math.min(n, ks.length) - 1]]; return ks.filter(function (k) { return tot[k] >= cut; }); }
  /* Ownership limit (Dec 6 2026, his "Medium" pick): Classic lineups with at most maxHigh players above highAt projected
     ownership AND a total ownership below the field's usual total. Ownership comes only from an uploaded projection
     file's ownership column (the app has no pregame ownership of its own); with none, the limit is off. The field's
     usual total is what a random field lineup holds on average: the sum over players of ownership squared (a player
     in x% of lineups adds x to the total of each of those x% of lineups). Players with no ownership in the file count 0. */
  var OWN_LIMIT = { highAt: 0.20, maxHigh: 1 };
  function ownLimitInfo(poolObj, o) { var ps = (poolObj && poolObj.players) || poolObj || [], f = 0, k = 0; o = o === true || !o ? {} : o;
    ps.forEach(function (p) { if (p.own !== null && p.own !== undefined) { f += p.own * p.own; k++; } });
    if (!k) return null; return { highAt: o.highAt === undefined ? OWN_LIMIT.highAt : o.highAt, maxHigh: o.maxHigh === undefined ? OWN_LIMIT.maxHigh : o.maxHigh, fieldTotal: Math.round(f * 10000) / 10000, players: k }; }
  function lineupOwn(l, lim) { var t = 0, h = 0, known = 0; l.slots.forEach(function (x) { var o = x.player.own; if (o !== null && o !== undefined) { t += o; known++; if (lim && o > lim.highAt) h++; } }); return { total: Math.round(t * 10000) / 10000, high: h, known: known }; }
  /* Stacks only from those games, on real results (research/top_totals.py, 101 weeks of Sunday-afternoon games 2021-2026):
     the week's best quarterback + 2 pass catchers came from one of the 3 highest totals 48% of weeks, while those games
     held 26% of the stacks. See TOP3 below for what forcing it did on our archived slates. */
  /* What stacks did on real results (research log, run 11): 101 weeks of Sunday-afternoon games, 3,000 lineups a week, each built in
     versions that differ only in the stack (all project 125.3 on average). top1 = share that reached the top 1% of the week's matched
     lineups: a place among those lineups, not in a real contest. cost = points of the set's average projection a forced rule took on
     four slates with real salaries. Shown beside the stack option; not used by the builder. */
  /* Stack rules on real results (Dec 7 2026, Derek's "Build stacking rules"; research/stack_replay.js): 7 past Classic slates
     (Weeks 12-13: two Main, two Early Only, Sun-Mon, two Afternoon Only) rebuilt with the app's pregame projections, the
     automatic build, 20 lineups x 3 seeds per rule, scored with real DraftKings points. avg = average lineup, best = best of 20
     as a share of the best possible lineup, near = share of lineups at 65%+ of the best possible. The builder alone already
     pairs its quarterback with 1+ pass catcher in 67% of lineups (2+ in 15%) and adds a bring-back in 60%. */
  var STACK_REPLAY = { slates: 7, lineups: 420, own: { one: 0.67, two: 0.15, bring: 0.60 },
    none: { avg: 120.9, best: 0.668, near: 0.093 }, "1": { avg: 119.7, best: 0.655, near: 0.098 }, "2": { avg: 118.0, best: 0.662, near: 0.110 },
    "1b": { avg: 118.9, best: 0.651, near: 0.093 }, "2b": { avg: 118.7, best: 0.660, near: 0.098 }, showdown: { slates: 24, avgOff: 0.673, avgOn: 0.660, nearOff: 0.146, nearOn: 0.129 } };
  var STACK_MEASURED = { weeks: 101, seasons: "2021-2026", top1: { none: 0.0075, "1": 0.0093, "2": 0.0119, "1b": 0.0102, "2b": 0.0132 }, cost: { "1": [0.4, 0.95], "2": [1.1, 3.7] } };

  /* Builds the candidate lineups, scores them on simulated slates against an ASSUMED field, and picks the set.
     settings: { rules, contest, plan: ["aggressive"|"balanced", ...], risk 0-1, valueEmphasis 0-1, maxShared, maxExposure (lineups), scoreRule (true: the score rule in place of both, where it fits; see DIVERSITY),
                 locks: [id], cptLock: id, exclude: {id:1}, existing: [lineup keys], sims, candidates, seed, useOwnership,
                 single: { oneRb (default true), noDstVsQb (default false) } for single-game slates }
     Runs in slices (await tick()) so a phone stays responsive; `progress(fraction, text)` is optional. */
  /* The assumed field (other people's lineups), shared by the builder and by checking your own lineups. P: players in
     the solver's order (p._v set), val: a Float64Array as long as P to work in, r: the random stream. */
  /* Rival lineups from ownership (Dec 7 2026, Derek's "Test rival lineups"). When settings.ownField is on and the
     uploaded projection file has an ownership column, the assumed field is built to match that ownership: each rival
     lineup is a best lineup for the projections with noise plus a weight per player, and after every 25 lineups each
     weight moves toward the player's ownership (more if the field holds him less often than the file says, less if
     more often). The first 100 lineups only tune the weights and are thrown away. Players with no ownership in the file
     keep weight 0. Classic fields hold no two identical lineups; a Showdown field keeps duplicates (real Showdown
     contests are full of them) and is larger, so it can estimate how often a lineup is duplicated. */
  async function ownedField(poolObj, P, rl, settings, r, val, tick) { var field = [], fKeys = {}, n = P.length, i, nF = settings.fieldSize || (rl.single ? 400 : 150), fNoise = 0.3,
      fSkip = rl.single ? 0.1 : 0.3, outEx = {}, ft = 0, lastTick = Date.now(), w = new Float64Array(n), cnt = new Float64Array(n), tgt = [], scale = 0, sc = 0, warm = 100, built = 0, B = 25;
    poolObj.players.forEach(function (p) { if (p.out) outEx[p.id] = 1; });
    for (i = 0; i < n; i++) { var o = P[i].own; tgt.push(o === null || o === undefined || P[i].out ? null : Math.max(0, Math.min(1, o))); if (P[i].proj > 0) { scale += P[i].proj; sc++; } }
    scale = sc ? scale / sc : 10;
    var fitCnt = new Float64Array(n), fitN = 0;
    while (field.length < nF && ft++ < (nF + warm) * 4) { var ex = Object.assign({}, outEx); for (i = 0; i < n; i++) { if (tgt[i] === null && r() < fSkip) ex[P[i].id] = 1; val[i] = Math.max(0, P[i].proj) * (1 - fNoise + 2 * fNoise * r()) + w[i]; }
      var fr = solve(P, val, rl, { locked: [], exclude: ex }); if (fr.error) continue; var fl = mkLineup(fr, rl); if (validateLineup(fl, rl).length) continue;
      built++; fl.slots.forEach(function (x) { cnt[x.player._v] += 1; });
      if (built > warm) { if (rl.single || !fKeys[fl.key]) { fKeys[fl.key] = (fKeys[fl.key] || 0) + 1; field.push(fl); fl.slots.forEach(function (x) { fitCnt[x.player._v] += 1; }); fitN++; } }
      if (built % B === 0) { var eta = built <= warm ? 1.2 : 0.5; for (i = 0; i < n; i++) { if (tgt[i] !== null) w[i] += eta * (tgt[i] - cnt[i] / B) * scale; cnt[i] = 0; } }
      if (Date.now() - lastTick > 40) { await tick(); lastTick = Date.now(); } }
    var err = 0, ek = 0; for (i = 0; i < n; i++) if (tgt[i] !== null && fitN) { err += Math.abs(fitCnt[i] / fitN - tgt[i]); ek++; }
    field.ownFit = { players: ek, avgMiss: ek ? Math.round(1000 * err / ek) / 1000 : null, lineups: field.length, dupes: rl.single };
    field.keyCount = fKeys; field.share = {}; for (i = 0; i < n; i++) if (fitN) field.share[P[i].id] = Math.round(10000 * fitCnt[i] / fitN) / 10000;
    return field; }
  /* Leverage: for each player in the set who has ownership in the file, the share of your lineups he is in minus his
     ownership. Positive = you are heavier on him than the field; negative = lighter. Biggest gaps first. */
  function leverageOf(lineups, fieldShare) { var ex2 = {}, pl2 = {}, n = lineups.length; if (!n) return [];
    lineups.forEach(function (l) { l.slots.forEach(function (x) { var p = x.player; if (!p || p.own === null || p.own === undefined) return; ex2[p.id] = (ex2[p.id] || 0) + 1; pl2[p.id] = p; }); });
    return Object.keys(ex2).map(function (id) { var p = pl2[id], sh = ex2[id] / n, ow = Math.min(1, Math.max(0, p.own)); return { id: id, name: p.name, team: p.team, pos: p.pos, lineups: ex2[id], share: Math.round(1000 * sh) / 1000, own: Math.round(1000 * ow) / 1000, fieldShare: fieldShare && fieldShare[id] !== undefined ? fieldShare[id] : null, lev: Math.round(1000 * (sh - ow)) / 1000 }; })
      .sort(function (a, b) { return Math.abs(b.lev) - Math.abs(a.lev); }); }
  async function assumedField(poolObj, P, rl, settings, r, val, tick) { if (settings.ownField && poolObj.hasOwnership) return ownedField(poolObj, P, rl, settings, r, val, tick); var field = [], fKeys = {}, n = P.length, i, nF = settings.fieldSize || (rl.single ? 120 : 150), fNoise = settings.fieldNoise === undefined ? 0.3 : settings.fieldNoise,
      fSkip = settings.fieldSkip === undefined ? (rl.single ? 0.25 : 0.6) : settings.fieldSkip, outEx = {}, ft = 0, lastTick = Date.now();
    poolObj.players.forEach(function (p) { if (p.out) outEx[p.id] = 1; });
    while (field.length < nF && ft++ < nF * 4) { var ex = Object.assign({}, outEx); for (i = 0; i < n; i++) { if (r() < fSkip) ex[P[i].id] = 1; val[i] = P[i].proj * (1 - fNoise + 2 * fNoise * r()); }
      var fr = solve(P, val, rl, { locked: [], exclude: ex }); if (fr.error) continue; var fl = mkLineup(fr, rl); if (validateLineup(fl, rl).length || fKeys[fl.key]) continue; fKeys[fl.key] = 1; field.push(fl);
      if (Date.now() - lastTick > 40) { await tick(); lastTick = Date.now(); } }
    return field; }

  /* Player limits (Dec 7 2026, Derek's "exposure controls for multi-entry"). settings.limits = { pct: share 0-1 of the
     lineups any one player may be in, cpt: most lineups with the same captain (Showdown), players: { id: { pct, cpt } } }.
     A share becomes a count of lineups, rounded down (40% of 5 = 2), never below 1; a player's own share of 0 leaves him
     out and a captain limit of 0 means never captain. Unlike the automatic limits these are never loosened: when no
     lineup fits them the builder makes fewer lineups and says so. Players you lock are not held to them. */
  function limitsFor(lim, n) { var out = { max: Infinity, cpt: Infinity, by: {}, any: false, n: n }; if (!lim) return out;
    var cnt = function (pct) { return pct === null || pct === undefined || !isFinite(+pct) ? Infinity : +pct <= 0 ? 0 : Math.max(1, Math.floor(+pct * n + 1e-9)); };
    out.max = cnt(lim.pct); if (out.max === 0) out.max = Infinity; out.cpt = lim.cpt === null || lim.cpt === undefined || !isFinite(+lim.cpt) || +lim.cpt < 1 ? Infinity : Math.floor(+lim.cpt);
    Object.keys(lim.players || {}).forEach(function (id) { var x = lim.players[id] || {}, m = cnt(x.pct), c = x.cpt === null || x.cpt === undefined || !isFinite(+x.cpt) ? Infinity : Math.max(0, Math.floor(+x.cpt));
      if (m < Infinity || c < Infinity) out.by[id] = { max: m, cpt: c }; });
    out.any = out.max < Infinity || out.cpt < Infinity || Object.keys(out.by).length > 0; return out; }
  // only "leave him out" (share 0) and "never captain" (0), for building candidates that are picked from later
  function zeroLimits(lim) { if (!lim || !lim.players) return undefined; var pl = {}, any = false; Object.keys(lim.players).forEach(function (id) { var x = lim.players[id] || {};
      if (+x.pct === 0 && x.pct !== null && x.pct !== undefined && x.pct !== "") { pl[id] = { pct: 0 }; any = true; } else if (+x.cpt === 0 && x.cpt !== null && x.cpt !== undefined && x.cpt !== "") { pl[id] = { cpt: 0 }; any = true; } });
    return any ? { players: pl } : undefined; }
  function limitOf(L, id) { var b = L.by[id]; return Math.min(L.max, b ? b.max : Infinity); }
  function cptLimitOf(L, id) { var b = L.by[id]; return Math.min(L.cpt, b ? b.cpt : Infinity); }
  function limitsText(L, names) { if (!L || !L.any) return ""; var parts = [];
    if (L.max < Infinity) parts.push("any one player in at most " + L.max + " of " + L.n);
    if (L.cpt < Infinity) parts.push("the same captain in at most " + L.cpt);
    Object.keys(L.by).forEach(function (id) { var b = L.by[id], nm = (names && names[id]) || id;
      if (b.max === 0) parts.push(nm + " left out"); else if (b.max < Infinity) parts.push(nm + " in at most " + b.max);
      if (b.cpt === 0 && b.max !== 0) parts.push(nm + " never captain"); else if (b.cpt < Infinity && b.max !== 0) parts.push(nm + " captain at most " + b.cpt); });
    return parts.join(", "); }

  /* A big set can give a note for dozens of lineups ("Lineup 124 (All in) uses the captain ..."): past 3 such notes, the first 2 are
     kept and the rest counted in one line, so 150 lineups do not bury the other notes (Dec 21 2026). */
  function squashWarnings(w) { var per = w.filter(function (x) { return /^Lineup \d+/.test(x); }); if (per.length <= 3) return w;
    var keep = per.slice(0, 2), out = w.filter(function (x) { return !/^Lineup \d+/.test(x) || keep.indexOf(x) >= 0; });
    out.push((per.length - 2) + " more lineups have a note like the two above: the limits left too few different " + "choices for them, so they repeat a captain or quarterback, or miss a stack."); return out; }
  async function generate(poolObj, model, settings, progress, tick) { var rl = settings.rules, warn = [], t0 = Date.now(); progress = progress || function () {}; tick = tick || function () { return Promise.resolve(); };
    var byId = {}; poolObj.players.forEach(function (p) { byId[p.id] = p; });
    var locks = (settings.locks || []).map(function (id) { return byId[id]; }).filter(Boolean), cptLock = settings.cptLock ? byId[settings.cptLock] : null, exclude = Object.assign({}, settings.exclude || {});
    locks.concat(cptLock ? [cptLock] : []).forEach(function (p) { if (p.proj === null) { p.proj = 0; p.curve = p.curve || PROBS.map(function () { return 0; }); p.floor = 0; p.ceil = 0; warn.push(p.name + " is locked but has no projection: counted as 0 points."); } if (p.out) warn.push(p.name + " is locked but listed " + p.status + "."); });
    poolObj.players.forEach(function (p) { if (p.out && locks.indexOf(p) < 0 && p !== cptLock) exclude[p.id] = 1; });
    // Three separate sets of simulated slates, so no number is judged on the slates that produced it: one set to build
    // candidates, one to choose among them, and a fresh one to report on. (A lineup picked because it scored well on
    // some slates always looks better on those slates than it really is.)
    var keep = {}; locks.forEach(function (p) { keep[p.id] = 1; }); if (cptLock) keep[cptLock.id] = 1;
    var seed = settings.seed || 20261129, nG = settings.genSims || 600, nS = settings.sims || 1000, nR = settings.reportSims || 1500, simG = simulate(poolObj.players, model, nG, seed, keep), P = simG.players;
    if (P.length < rl.slots.length) return { error: "Only " + P.length + " players have a projection; the roster needs " + rl.slots.length + ".", warnings: warn };
    P.forEach(function (p, i) { p._v = i; });
    // single games: at most one running back per team unless switched off (979 past lineups with two backs from one team:
    // the one-back version scored 1.15 more real points); the defense rule only when asked for (it cost 1.4 points)
    var sgl = rl.single ? { oneRb: !(settings.single && settings.single.oneRb === false), noDstVsQb: !!(settings.single && settings.single.noDstVsQb) } : null;
    if (sgl && sgl.oneRb) { var rbT = {}; locks.concat(cptLock && locks.indexOf(cptLock) < 0 ? [cptLock] : []).forEach(function (p) { if (p.pos === "RB") rbT[p.team] = (rbT[p.team] || 0) + 1; });
      Object.keys(rbT).forEach(function (t) { if (rbT[t] > 1) warn.push("You locked " + rbT[t] + " running backs from " + t + ", so the one-back-per-team rule is not applied to them."); }); }
    var noCpt = {}, LIM0 = limitsFor(settings.limits, 1); Object.keys(LIM0.by).forEach(function (id) { var b = LIM0.by[id], lk0 = locks.some(function (p) { return p.id === id; }) || (cptLock && cptLock.id === id);
      if (b.max === 0 && !lk0) exclude[id] = 1; if (rl.single && b.cpt === 0 && !(cptLock && cptLock.id === id)) noCpt[id] = 1; });
    var st = { locked: locks.filter(function (p) { return p !== cptLock; }), lockedCpt: cptLock, exclude: exclude, sg: sgl, noCpt: noCpt }, n = P.length, mean = new Float64Array(n), val = new Float64Array(n), r = rng((settings.seed || 7) + 99), cands = {}, order = [], i, s;
    // Build styles (Safe / Upside / All in, see styleSpecs): one spec per lineup, each with its own goal and switches.
    var specs = settings.specs && settings.specs.length ? settings.specs : null, planIn = specs ? specs.map(function (x) { return x.type; }) : (settings.plan || ["aggressive"]);
    var csRule = specs && !rl.single && specs.some(function (x) { return x.cstack; }) ? { min: 2, bringBack: false, games: null } : null;
    var spreadLim = spreadLimit(specs ? specs.filter(function (x) { return x.spread; }).length : 0, rl.single);   // each captain (Showdown) or quarterback (Classic) in at most this many spread lineups
    var risk = settings.risk === undefined ? 0.6 : settings.risk, ve = settings.valueEmphasis === undefined ? 0.5 : settings.valueEmphasis, useOwn = settings.useOwnership && poolObj.hasOwnership;
    var ownLim = settings.ownLimit && !rl.single && poolObj.hasOwnership ? ownLimitInfo(poolObj, settings.ownLimit) : null, ownLockHigh = 0;
    if (settings.ownLimit && !ownLim) warn.push(rl.single ? "The ownership limit is for Classic lineups, so this Showdown build ignores it." : "The ownership limit is on, but no projection file with an ownership column is loaded, so lineups were built without it.");
    if (ownLim) { locks.forEach(function (p) { if (p.own !== null && p.own !== undefined && p.own > ownLim.highAt) ownLockHigh++; });
      if (ownLockHigh > ownLim.maxHigh) warn.push("You locked " + ownLockHigh + " players over " + Math.round(ownLim.highAt * 100) + "% ownership, so lineups may hold that many of them."); }
    var ownMaxHigh = ownLim ? Math.max(ownLim.maxHigh, ownLockHigh) : 0;
    var ownOk = function (l) { var o = lineupOwn(l, ownLim); return o.high <= ownMaxHigh && o.total < ownLim.fieldTotal; };
    // candidates built inside the limit: every popular player is left out but (at random) as many as the limit allows
    var ownEx = function (base) { var ex = Object.assign({}, base || exclude), hi = P.filter(function (p) { return p.own !== null && p.own !== undefined && p.own > ownLim.highAt && !ex[p.id] && locks.indexOf(p) < 0; }), keepN = Math.max(0, ownLim.maxHigh - ownLockHigh);
      for (var j = hi.length - 1; j > 0; j--) { var t = Math.floor(r() * (j + 1)), y = hi[j]; hi[j] = hi[t]; hi[t] = y; } hi.slice(keepN).forEach(function (p) { ex[p.id] = 1; }); return ex; };
    P.forEach(function (p, i) { mean[i] = p.proj + (p.value ? ve * 0.35 * Math.max((p.ceil || p.proj) - p.proj, 0) : 0); });
    var first = solve(P, mean, rl, st); if (first.error) return { error: first.error, warnings: warn };
    var add = function (res, tag) { if (res.error) return; var lu = mkLineup(res, rl); if (validateLineup(lu, rl).length) return; if (!cands[lu.key]) { lu.tag = tag; cands[lu.key] = lu; order.push(lu); } };
    add(first, "projection");
    var want = settings.candidates || (rl.single ? 260 : 420), tries = 0, maxTries = want * 3, blends = [0.25, 0.45, 0.65, 0.85], lastTick = Date.now();
    // stackGames (Dec 6 2026): quarterback stacks only from these games (the slate's highest totals: topTotalGames). Applies to
    // the stack rule and to the All in style's stack; with no stack rule set it asks for a quarterback and 1 pass catcher.
    var stackGames = !rl.single && settings.stackGames && settings.stackGames.length ? settings.stackGames.reduce(function (o, g) { o[g] = 1; return o; }, {}) : null;
    var stackRule = !rl.single && !specs && ((settings.stack && (settings.stack.min > 0 || settings.stack.bringBack)) || stackGames) ? { min: Math.max((settings.stack && settings.stack.min) || 0, stackGames ? 1 : 0), bringBack: !!(settings.stack && settings.stack.bringBack), games: stackGames } : null;
    if (csRule) csRule.games = stackGames;
    // With a stack rule, most candidates are built around a stack: for these player values, the quarterback whose
    // stack (himself, his best pass catchers, the best opposing skill player if a bring-back is wanted) is worth the
    // most after its salary is locked in, and the rest of the roster is optimised around it.
    var stackLocks = function (ex, rule) { rule = rule || stackRule; var best = null, bv = -Infinity, userQb = st.locked.filter(function (q) { return q.pos === "QB"; })[0];
      P.forEach(function (q) { if (q.pos !== "QB" || (userQb && q !== userQb) || exclude[q.id] || (ex && ex[q.id]) || (rule.games && !rule.games[q.game])) return;
        var ok3 = function (x) { return !exclude[x.id] && !(ex && ex[x.id]); }, net = function (x) { return val[x._v] - 2.6 * x.salary / 1000; };
        var m = P.filter(function (x) { return x.team === q.team && (x.pos === "WR" || x.pos === "TE") && ok3(x); }).sort(function (a, b) { return net(b) - net(a); }).slice(0, rule.min); if (m.length < rule.min) return;
        var bb = rule.bringBack ? P.filter(function (x) { return x.team === q.opp && (x.pos === "WR" || x.pos === "TE" || x.pos === "RB") && ok3(x); }).sort(function (a, b) { return net(b) - net(a); })[0] : null; if (rule.bringBack && !bb) return;
        var v = net(q) + m.reduce(function (t, x) { return t + net(x); }, 0) + (bb ? net(bb) : 0); if (v > bv) { bv = v; best = [q].concat(m, bb ? [bb] : []); } });
      if (!best) return null; var seen = {}; st.locked.forEach(function (x) { seen[x.id] = 1; }); return st.locked.concat(best.filter(function (x) { return !seen[x.id]; })); };
    var solveStacked = function (ex, rule) { rule = rule || stackRule; if (rule) { var lk = stackLocks(ex, rule); if (lk) { var rs = solve(P, val, rl, { locked: lk, lockedCpt: st.lockedCpt, exclude: ex || exclude, noCpt: noCpt }); if (!rs.error) return rs; } } return solve(P, val, rl, ex ? { locked: st.locked, lockedCpt: st.lockedCpt, exclude: ex, sg: sgl, noCpt: noCpt } : st); };
    var wantCeil = planIn.indexOf("ceiling") >= 0, cl = function (p) { return p.ceil === null || p.ceil === undefined ? p.proj : p.ceil; };
    if (wantCeil) { for (i = 0; i < n; i++) val[i] = cl(P[i]); add(solve(P, val, rl, st), "sim"); }
    // Showdown styles. Captain options by ceiling (kickers and defenses are never forced in as captain); a captain
    // receiver or tight end with his own team's quarterback (the best-projected one not left out) in the flex.
    var capOrder = function (ex) { return P.filter(function (p) { return !exclude[p.id] && !(ex && ex[p.id]) && !noCpt[p.id] && p.pos !== "K" && p.pos !== "DST"; }).sort(function (a, b) { return cl(b) - cl(a); }); };
    var qbOf = function (team, ex) { return P.filter(function (q) { return q.pos === "QB" && q.team === team && !exclude[q.id] && !(ex && ex[q.id]); }).sort(function (a, b) { return b.proj - a.proj; })[0] || null; };
    var csPairs = function (ex) { var out = []; capOrder(ex).forEach(function (c) { if (c.pos !== "WR" && c.pos !== "TE") return; var q = qbOf(c.team, ex); if (q) out.push([c, q]); }); return out; };
    var csOk = function (l) { var c = l.slots[0].player; return (c.pos === "WR" || c.pos === "TE") && l.slots.slice(1).some(function (x) { return x.player.pos === "QB" && x.player.team === c.team; }); };
    var solveCpt = function (c, extra, ex) { var lk = st.locked.filter(function (x) { return x !== c; }); (extra || []).forEach(function (x) { if (lk.indexOf(x) < 0 && x !== c) lk.push(x); });
      return solve(P, val, rl, { locked: lk, lockedCpt: c, exclude: ex || exclude, sg: sgl, noCpt: noCpt }); };
    if (specs && rl.single && !st.lockedCpt) { for (i = 0; i < n; i++) val[i] = wantCeil ? cl(P[i]) : mean[i];
      if (specs.some(function (x) { return x.spread; })) capOrder(null).slice(0, 12).forEach(function (c) { add(solveCpt(c, null, null), "cpt"); });
      if (specs.some(function (x) { return x.cstack; })) csPairs(null).slice(0, 10).forEach(function (pr) { add(solveCpt(pr[0], [pr[1]], null), "cstack"); }); }
    while (order.length < want && tries < maxTries) { s = Math.floor(r() * nG); var a = Math.min(0.95, Math.max(0.1, blends[tries % 4] * (0.5 + risk))), fieldLike = tries % 5 === 4;
      for (i = 0; i < n; i++) { var x = (1 - a) * mean[i] + a * simG.sims[i * nG + s]; if (useOwn && !fieldLike && P[i].own !== null) x -= risk * 4 * P[i].own * (P[i].proj > 0 ? 1 : 0); val[i] = x; }
      if (fieldLike) for (i = 0; i < n; i++) val[i] = P[i].proj * (0.9 + 0.2 * r());
      else if (wantCeil && tries % 5 === 2) for (i = 0; i < n; i++) val[i] = cl(P[i]) * (0.8 + 0.4 * r());
      else if (wantCeil && tries % 5 === 0) for (i = 0; i < n; i++) val[i] = 0.5 * cl(P[i]) + 0.5 * simG.sims[i * nG + s];
      var exO = ownLim && !fieldLike && tries % 2 === 1 ? ownEx(null) : null;
      add(fieldLike || tries % 3 === 1 ? solve(P, val, rl, exO ? { locked: st.locked, lockedCpt: st.lockedCpt, exclude: exO, sg: sgl, noCpt: noCpt } : st) : solveStacked(exO, csRule && tries % 3 === 2 ? csRule : null), fieldLike ? "proj" : "sim"); tries++;
      if (Date.now() - lastTick > 40) { progress(0.1 + 0.6 * Math.min(1, order.length / want), "Building candidate lineups (" + order.length + ")"); await tick(); lastTick = Date.now(); } }
    // ---- score every candidate on slates it was not built from
    progress(0.72, "Simulating " + (nS + nR) + " more slates"); await tick();
    // The assumed field: other people's lineups. Each one is built from the projections as seen by a different
    // entrant: his own opinion of every player (noise) and his own short list (he simply does not consider a random
    // share of the players). The share is set so the most popular player lands in roughly a third of lineups on a
    // multi-game slate, as in real large contests, instead of in every lineup. It ignores your locks and exclusions.
    var C = order.length, field = await assumedField(poolObj, P, rl, settings, r, val, tick);
    if (field.length < 30) field = field.concat(order.filter(function (l) { return l.tag !== "sim"; }).slice(0, 60));
    var contest = settings.contest || { kind: "tournament", field: 10000 }, paid = paidShare(contest), tail = topSlice(contest);
    var simS = simulate(poolObj.players, model, nS, seed + 1, keep), fcS = {}, evS = evaluate(order, field, simS, paid, tail, fcS);
    for (i = 0; i < C; i++) { order[i]._k = i; order[i].sim = evS.metrics[i]; order[i].floor = order[i].sim.p15; order[i].ceil = order[i].sim.p85; order[i].stack = stackOf(order[i]); }
    progress(0.9, "Choosing the set"); await tick();
    // ---- choose the set jointly: best lineup for its job that still differs enough from the ones already chosen
    var plan = planIn, nL = plan.length, corrAuto = scoreRuleOn(rl, plan, settings.contest, settings), maxCorr = corrAuto ? DIVERSITY.corr : settings.maxCorr || null,
      maxShared = settings.maxShared || (corrAuto ? rl.slots.length - 1 : rl.single ? 4 : 6), maxExp = settings.maxExposure || (corrAuto ? nL : Math.max(1, Math.ceil(nL * (rl.single ? 1 : 0.8)))), chosen = [], expo = {}, stackUse = {}, existing = {};
    var nameOf = {}; P.forEach(function (p) { nameOf[p.id] = p.name; });
    var LIM = limitsFor(settings.limits, nL), capOf = function (id) { return limitOf(LIM, id); }, cptOf = function (id) { return cptLimitOf(LIM, id); }, limStop = false;
    (settings.existing || []).forEach(function (k) { existing[k] = 1; });
    var lockIds = {}; locks.forEach(function (p) { lockIds[p.id] = 1; }); if (cptLock) lockIds[cptLock.id] = 1;
    if (LIM.any) Object.keys(lockIds).forEach(function (id) { if (capOf(id) < nL || (cptLock && cptLock.id === id && cptOf(id) < nL)) warn.push((byId[id] ? byId[id].name : id) + " is locked into every lineup, so your limit for him does not apply."); });
    var nLock = Object.keys(lockIds).length; if (maxShared < nLock) { warn.push("You locked " + nLock + " players, so lineups must share at least that many; the overlap limit was raised to " + Math.min(rl.slots.length - 1, nLock + 2) + "."); maxShared = Math.min(rl.slots.length - 1, nLock + 2); }
    var norm = function (key) { var lo = Infinity, hi = -Infinity; order.forEach(function (l) { lo = Math.min(lo, l.sim[key]); hi = Math.max(hi, l.sim[key]); }); return function (l) { return hi > lo ? (l.sim[key] - lo) / (hi - lo) : 0; }; };
    var tLo = Infinity, tHi = -Infinity; order.forEach(function (l) { tLo = Math.min(tLo, l.sim.top1); tHi = Math.max(tHi, l.sim.top1); });
    var coverage = settings.coverage !== false, covered = new Uint8Array(nS), nCov = 0;
    var uncOf = function (l) { var h = evS.hits[l._k], c = 0; for (var q = 0; q < nS; q++) if (h[q] && !covered[q]) c++; return c; };
    var added = function (l) { if (!nCov) return l.sim.top1; if (l._unc === undefined || l._unc === null) l._unc = uncOf(l); return l._unc / nS; };
    // Kept up to date as lineups are chosen (Dec 21 2026, for sets of up to 150): each candidate's most and total players shared
    // with the chosen lineups, and its count of top-slice slates no chosen lineup covers yet. The same numbers as counting afresh, in far fewer steps.
    var idSet = function (l) { if (!l._ids) { var o = {}; l.slots.forEach(function (x) { o[x.player.id] = 1; }); l._ids = o; } return l._ids; };
    var sharedWith = function (l, c) { var o = idSet(c), k = 0; for (var q = 0; q < l.slots.length; q++) if (o[l.slots[q].player.id]) k++; return k; };
    var track = function (l) { l._mx = 0; l._sum = 0; for (var q = 0; q < chosen.length; q++) { var v = sharedWith(l, chosen[q]); l._sum += v; if (v > l._mx) l._mx = v; } l._unc = nCov ? uncOf(l) : null; };
    order.forEach(function (l) { l._mx = 0; l._sum = 0; l._unc = null; });
    var nTop, nCash, nT10, nMean, nP95, nP85, renorm = function () { tLo = Infinity; tHi = -Infinity; order.forEach(function (l) { tLo = Math.min(tLo, l.sim.top1); tHi = Math.max(tHi, l.sim.top1); });
      nTop = norm("top1"); nCash = norm("cash"); nT10 = norm("top10"); nMean = norm("mean"); nP95 = norm("p95"); nP85 = norm("p85"); }; renorm();
    var top = contest.kind === "tournament" || contest.kind === "winner_take_all" || !contest.kind;
    var tgtShared = settings.targetShared === undefined ? (rl.single ? 2.5 : 3.5) : settings.targetShared;
    // aggressive: how often it lands in the top slice of the assumed field (the slice that holds most of a top-heavy
    // prize pool), with the 95th-percentile score and the projection as tie-breakers. balanced: how often it beats the
    // assumed field's cash line, then the projection.
    // ceiling: the lineup's own ceiling, i.e. the 85th percentile of its total on the simulated slates (players who
    // score together count; simply adding up nine player ceilings would overstate it). Nothing else is weighed.
    var score = function (l, type) { return type === "ceiling" ? 0.9 * nP85(l) + 0.1 * nP95(l) : type === "aggressive" ? (top ? 0.5 * nTop(l) + 0.2 * nT10(l) : 0.3 * nTop(l) + 0.4 * nT10(l)) + 0.15 * nP95(l) + 0.15 * nMean(l) : 0.55 * nCash(l) + 0.3 * nMean(l) + 0.15 * nT10(l); };
    // An aggressive pick is judged on what it adds: the share of slates where it reaches the top slice and no lineup
    // already chosen does. Five lineups that all need the same game to go off add little to each other.
    var scoreIn = function (l, type) { if (type !== "aggressive" || !coverage || !nCov) return score(l, type); var m = tHi > tLo ? (added(l) - tLo) / (tHi - tLo) : 0;
      return (top ? 0.5 * m + 0.2 * nT10(l) : 0.3 * m + 0.4 * nT10(l)) + 0.15 * nP95(l) + 0.15 * nMean(l); };
    var shared = function (a, b) { var ids = {}, c = 0; a.slots.forEach(function (x) { ids[x.player.id] = 1; }); b.slots.forEach(function (x) { if (ids[x.player.id]) c++; }); return c; };
    // pick in turns (aggressive, balanced, aggressive, ...) so neither kind is left with the scraps; shown in plan order
    var turn = [], ai = [], bi2 = []; plan.forEach(function (t, k) { (t === "balanced" ? bi2 : ai).push(k); }); while (ai.length || bi2.length) { if (ai.length) turn.push(ai.shift()); if (bi2.length) turn.push(bi2.shift()); }
    var slotOf = [], loosened = false;
    // After the first pick, more candidates are built FOR the next spot: the best lineups that respect your overlap
    // and exposure limits against what is already chosen (players at their exposure limit are left out, and a random
    // part of each chosen lineup is left out). The limits are then met by strong lineups, not by whatever is left over.
    // extra candidates built for each spot: 36, or on Classic sets over 20 lineups fewer per spot (720 / lineups, at least 8; Dec 21 2026):
    // on the Week 15 main slate at 150 lineups that took a build from 19 s to about 6 s here and moved the set's numbers by under a point
    var extraN = settings.extra !== undefined ? settings.extra : !rl.single && nL > 20 ? Math.max(8, Math.round(720 / nL)) : 36;
    var grow = function (type, spec) { var ex0 = Object.assign({}, exclude), made = [], t2 = 0, wantN = extraN, pDrop = Math.min(0.9, 1 - maxShared / rl.slots.length + 0.12);
      Object.keys(expo).forEach(function (id) { if ((expo[id] >= maxExp || expo[id] >= capOf(id)) && !lockIds[id]) ex0[id] = 1; });
      while (made.length < wantN && t2++ < wantN * 3) { var ex = Object.assign({}, ex0), sG = Math.floor(r() * nG), q3;
        chosen.forEach(function (c) { c.slots.forEach(function (x) { if (!lockIds[x.player.id] && r() < pDrop) ex[x.player.id] = 1; }); });
        if (ownLim && t2 % 3 !== 0) ex = ownEx(ex);
        // a different quarterback stack in each lineup (Classic): the quarterbacks already used are left out
        if (spec && spec.spread && !rl.single) Object.keys(stackUse).forEach(function (id) { if (id.charAt(0) !== "C" && !lockIds[id] && stackUse[id] >= spreadLim) ex[id] = 1; });
        for (q3 = 0; q3 < n; q3++) val[q3] = type === "ceiling" ? cl(P[q3]) * (0.85 + 0.3 * r()) : type === "balanced" ? mean[q3] * (0.93 + 0.14 * r()) : 0.5 * mean[q3] + 0.5 * simG.sims[q3 * nG + sG];
        var r2 = null;
        // Showdown: build FOR a captain no chosen lineup has (spread) and/or a receiver captain with his quarterback (stack)
        if (spec && rl.single && (spec.spread || spec.cstack) && !st.lockedCpt) { var opts2 = (spec.cstack ? csPairs(ex) : capOrder(ex).map(function (c) { return [c, null]; })).filter(function (pr) { return !(spec.spread && (stackUse["C" + pr[0].id] || 0) >= spreadLim); }).slice(0, 8);
          if (opts2.length) { var pr2 = opts2[t2 % opts2.length]; r2 = solveCpt(pr2[0], pr2[1] ? [pr2[1]] : null, ex); } }
        if (!r2) r2 = type === "balanced" && !(spec && spec.cstack && csRule) ? solve(P, val, rl, { locked: st.locked, lockedCpt: st.lockedCpt, exclude: ex, sg: sgl, noCpt: noCpt }) : solveStacked(ex, spec && spec.cstack ? csRule : null); if (r2.error) continue; var l2 = mkLineup(r2, rl); if (validateLineup(l2, rl).length || cands[l2.key]) continue; l2.tag = "sim"; cands[l2.key] = l2; made.push(l2); }
      if (!made.length) return; var e2 = evaluate(made, field, simS, paid, tail, fcS);
      made.forEach(function (l, j) { l._k = order.length; order.push(l); evS.metrics.push(e2.metrics[j]); evS.hits.push(e2.hits[j]); evS.cashes.push(e2.cashes[j]); l.sim = e2.metrics[j]; l.floor = l.sim.p15; l.ceil = l.sim.p85; l.stack = stackOf(l); track(l); }); renorm(); };
    // how alike two lineups are, as the correlation of their scores over the choosing slates (centred once per lineup, kept only while picking)
    var svOf = function (l) { if (l._sv) return l._sv; var v = scoreVec(l, simS), m = 0, q, sd = 0; for (q = 0; q < nS; q++) m += v[q]; m /= nS; for (q = 0; q < nS; q++) { v[q] -= m; sd += v[q] * v[q]; } return (l._sv = { c: v, sd: Math.sqrt(sd) || 1 }); };
    var corrOf = function (a, b) { var x = svOf(a), y = svOf(b), t = 0; for (var q = 0; q < nS; q++) t += x.c[q] * y.c[q]; return t / (x.sd * y.sd); };
    for (var k = 0; k < nL; k++) { var type = plan[turn[k]], spec = specs ? specs[turn[k]] : null, relax = 0, pick = null, lim = spec && spec.spread ? spreadLim : Math.max(1, Math.ceil(nL / 2));
      var needSt = spec ? (spec.cstack && !rl.single ? csRule : null) : (stackRule && type !== "balanced" ? stackRule : null);
      if (chosen.length && settings.extra !== 0) { grow(type, spec); if (Date.now() - lastTick > 40) { await tick(); lastTick = Date.now(); } }
      while (relax <= rl.slots.length) { var bestS = -Infinity; pick = null;
        order.forEach(function (l) { if (l.picked || existing[l.key]) return; var ok = true, j;
          if (needSt && relax < 2 && (l.stack.pass.length < needSt.min || (needSt.bringBack && !l.stack.back.length) || (needSt.games && !(l.stack.qb && needSt.games[l.stack.qb.game])))) ok = false;
          if (ok && spec && spec.cstack && rl.single && relax < 2 && !csOk(l)) ok = false;
          if (ok && ownLim && relax < 2 && !ownOk(l)) ok = false;
          if (ok && spec && spec.spread && rl.single && relax < 2 && !cptLock && (l.slots[0].player.pos === "K" || l.slots[0].player.pos === "DST")) ok = false;   // spread captains: skill players, not a kicker or defense
          if (ok && chosen.length && l._mx > maxShared + relax) ok = false;
          if (ok) l.slots.forEach(function (x) { if (!lockIds[x.player.id] && ((expo[x.player.id] || 0) >= maxExp + relax || (expo[x.player.id] || 0) >= capOf(x.player.id))) ok = false; });
          if (ok && rl.single && !cptLock && (stackUse["C" + l.slots[0].player.id] || 0) >= cptOf(l.slots[0].player.id)) ok = false;
          if (ok && !rl.single && l.stack.qb && (stackUse[l.stack.qb.id] || 0) >= lim + relax && !lockIds[l.stack.qb.id]) ok = false;
          if (ok && rl.single && (stackUse["C" + l.slots[0].player.id] || 0) >= lim + relax && !(cptLock)) ok = false;
          if (ok && maxCorr) for (j = 0; j < chosen.length && ok; j++) if (corrOf(l, chosen[j]) > maxCorr + DIVERSITY.step * relax) ok = false;
          if (!ok) return; var sc2 = scoreIn(l, type);
          if (chosen.length && type !== "ceiling" && !(coverage && type === "aggressive")) { var avg = l._sum; sc2 -= 0.07 * Math.abs(avg / chosen.length - tgtShared); }   // share the strong plays, vary the rest
          if (sc2 > bestS) { bestS = sc2; pick = l; } });
        if (pick) break;
        relax++; }   // only when nothing at all fits the limits are they loosened, one step at a time
      if (!pick) { limStop = LIM.any; warn.push("Only " + chosen.length + " different lineup" + (chosen.length === 1 ? "" : "s") + " could be built from this slate with these locks and exclusions" + (LIM.any ? " and your player limits (" + limitsText(LIM, nameOf) + ")" : "") + "."); break; }
      if (relax > 0) loosened = true;
      pick.picked = true; pick.type = type; if (spec) { pick.spec = spec; pick.style = spec.style;
        if (spec.cstack && !(rl.single ? csOk(pick) : pick.stack.pass.length >= 2)) warn.push("Lineup " + (turn[k] + 1) + " (" + spec.label + "): no lineup with " + (rl.single ? "a receiver or tight end captain and his own quarterback" : "a quarterback and 2 of his pass catchers") + " fit your locks and other limits, so it was built without that stack.");
        if (spec.spread && !(rl.single ? cptLock : pick.stack.qb && lockIds[pick.stack.qb.id]) && (rl.single ? (stackUse["C" + pick.slots[0].player.id] || 0) : pick.stack.qb ? (stackUse[pick.stack.qb.id] || 0) : 0) >= spreadLim) warn.push("Lineup " + (turn[k] + 1) + " (" + spec.label + ") " + (spreadLim === 1 ? "repeats " : "uses ") + (rl.single ? "the captain " + pick.slots[0].player.name : "the quarterback " + pick.stack.qb.name) + (spreadLim === 1 ? ": no lineup with a new one fit your locks and other limits." : " in more than " + spreadLim + " lineups: no lineup with another one fit your locks and other limits.")); }
      if (ownLim) { pick.ownInfo = lineupOwn(pick, ownLim); if (!ownOk(pick)) warn.push("Lineup " + (turn[k] + 1) + ": no lineup inside the ownership limit fit your locks and other limits, so it was built without it."); }
      chosen.push(pick); slotOf.push(turn[k]); var hk = evS.hits[pick._k], newly = []; for (var q2 = 0; q2 < nS; q2++) if (hk[q2] && !covered[q2]) { covered[q2] = 1; newly.push(q2); } nCov++; pick.slots.forEach(function (x) { expo[x.player.id] = (expo[x.player.id] || 0) + 1; });
      order.forEach(function (l) { if (l.picked) return; var v = sharedWith(l, pick); l._sum += v; if (v > l._mx) l._mx = v;
        if (l._unc === null || l._unc === undefined) l._unc = uncOf(l); else if (newly.length) { var h3 = evS.hits[l._k]; for (var q4 = 0; q4 < newly.length; q4++) if (h3[newly[q4]]) l._unc--; } });
      if (pick.stack.qb) stackUse[pick.stack.qb.id] = (stackUse[pick.stack.qb.id] || 0) + 1; if (rl.single) { var cId = pick.slots[0].player.id; stackUse["C" + cId] = (stackUse["C" + cId] || 0) + 1; if (stackUse["C" + cId] >= cptOf(cId) && !cptLock) noCpt[cId] = 1; } }
    var pc0 = 0, ps0 = 0, np0 = 0; for (var a1 = 0; a1 < chosen.length; a1++) for (var b1 = a1 + 1; b1 < chosen.length; b1++) { pc0 += corrOf(chosen[a1], chosen[b1]); ps0 += shared(chosen[a1], chosen[b1]); np0++; }
    var limits = LIM.any ? { text: limitsText(LIM, nameOf), max: LIM.max < Infinity ? LIM.max : null, cpt: LIM.cpt < Infinity ? LIM.cpt : null, players: Object.keys(LIM.by).length, short: limStop } : null;
    var diversity = { rule: maxCorr ? "corr" : "limits", auto: corrAuto, maxCorr: maxCorr, maxShared: maxShared, maxExposure: maxExp, corr: np0 ? Math.round(1000 * pc0 / np0) / 1000 : null, shared: np0 ? Math.round(100 * ps0 / np0) / 100 : null, loosened: loosened };
    order.forEach(function (l) { delete l.picked; delete l._sv; delete l._ids; delete l._mx; delete l._sum; delete l._unc; });
    if (loosened) warn.push("The overlap or exposure limits were loosened for at least one lineup: with this slate" + (nLock ? " and your locks" : "") + " no lineup fits them as set.");
    chosen = chosen.map(function (l, i) { return [slotOf[i], l]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
    // ---- rival lineups from ownership: how often each chosen Showdown lineup turns up in the field, and leverage
    var ownFit = field.ownFit || null, leverage = null;
    if (ownFit && rl.single) { var cN = Math.max(+contest.field || 0, 2); chosen.forEach(function (l) { var k2 = (field.keyCount && field.keyCount[l.key]) || 0; l.dup = { seen: k2, of: field.length, expected: Math.round(10 * k2 / field.length * (cN - 1)) / 10, under: k2 ? null : Math.round(10 * (cN - 1) / field.length) / 10 }; }); }
    if (poolObj.hasOwnership && chosen.length) leverage = leverageOf(chosen, field.share);
    // ---- report on fresh slates: the numbers shown were not used to build or choose anything
    var rpc = { keep: 1 }, rp = evaluate(chosen.concat([order[0]]), field, simulate(poolObj.players, model, nR, seed + 2, keep), paid, tail, rpc), anyTop = 0, anyCash = 0;
    chosen.forEach(function (l, j) { l.simChosenOn = l.sim; l.sim = rp.metrics[j]; l.floor = l.sim.p15; l.ceil = l.sim.p85; });
    for (s = 0; s < nR; s++) { var t1 = 0, c1 = 0; for (i = 0; i < chosen.length; i++) { if (rp.hits[i][s]) t1 = 1; if (rp.cashes[i][s]) c1 = 1; } anyTop += t1; anyCash += c1; }
    var reference = Object.assign({}, order[0], { sim: rp.metrics[chosen.length] }); reference.ceil = reference.sim.p85; reference.floor = reference.sim.p15;
    progress(1, "Done");
    return { lineups: chosen, warnings: squashWarnings(warn), candidates: order.length, sims: nG + nS + nR, reportSims: nR, ms: Date.now() - t0, diversity: diversity, limits: limits, set: { anyTop: anyTop / nR, anyCash: anyCash / nR, tail: tail, paid: paid },
      fieldNote: "Finish rates, floors and ceilings are measured on " + nR + " simulated slates that were NOT used to build or choose the lineups, against an assumed field of " + field.length + " other lineups " + (ownFit ? "built to match your file's ownership (each player's share of the field is off from the file by " + Math.round(100 * ownFit.avgMiss * 10) / 10 + " points on average). That field is still an assumption" : "built from the same projections with their own opinions and short lists. That field is an assumption" + (useOwn ? " (your ownership file steers lineups away from popular players but does not build the field)" : " (no ownership data)")) + ", so treat them as a way to rank lineups, not as real odds.",
      reference: reference, fieldLineups: settings.debugField ? field : undefined, single: sgl, ownLimit: ownLim, ownField: ownFit, leverage: leverage,
      // kept for ranking contests (contestFit): each chosen lineup's score on the report slates and the field's sorted scores
      report: { vecs: (rpc.vecs || []).slice(0, chosen.length), fsort: rpc.fsort, field: field.length, sims: nR } }; }

  /* ------------------------------------------------------------------------------------ choosing a contest */
  /* The house's cut: share of the entry money that is not paid back as prizes. Null when fee, field or prizes are unknown. */
  function houseCut(c) { var f = +c.fee || 0, N = +c.field || 0, p = +c.prizes || 0; return f > 0 && N > 0 && p > 0 ? Math.max(0, 1 - p / (f * N)) : null; }
  var CASH_KINDS = { double_up: 1, fifty_fifty: 1, h2h: 1 };
  function isCash(c) { return !!CASH_KINDS[c.kind]; }
  /* Entry fee filter: lo and hi in dollars, either may be null (no limit). */
  function feeIn(c, lo, hi) { var f = +c.fee || 0; return (lo === null || lo === undefined || f >= lo) && (hi === null || hi === undefined || f <= hi); }
  /* Prize money per entry, in multiples of the fee, for a finish whose share of the field lies in each of F+1 equal bands
     (band j = beaten by j of the F assumed field lineups). The payout shape is the contest's table, or the typical shape
     for its structure, scaled so a random entrant gets back what the contest really pays out (prize pool / entry money). */
  function bandPayouts(contest, F) { var f = payoutCurve(contest), N = Math.max(+contest.field || 1000, 2), out = new Float64Array(F + 1), j, m, k, a, b, sum, mean = 0, ret;
    for (j = 0; j <= F; j++) { a = j / (F + 1); b = (j + 1) / (F + 1); m = Math.max(20, Math.min(j < 3 ? 3000 : 600, Math.ceil((b - a) * N))); sum = 0;
      for (k = 0; k < m; k++) sum += f(a + (k + 0.5) * (b - a) / m); out[j] = sum / m; mean += out[j] / (F + 1); }
    ret = contest.table && contest.table.length ? null : houseCut(contest); ret = ret === null ? null : 1 - ret;
    if (ret !== null && mean > 0) for (j = 0; j <= F; j++) out[j] *= ret / mean;
    return { band: out, payback: ret !== null ? ret : mean }; }
  /* Ranks contests for a built set of lineups. For each contest: how many of the lineups it takes (entry limit minus the
     entries you already have there), which of them to enter (the best ones for that contest), how often at least one of
     them reaches its paid places and its top slice on the report slates, and the prize money per $1 of entry fees they
     would get back against the ASSUMED field. That last number is what the list is sorted by; it compares contests for
     these lineups and is not a real expected return (a real field is stronger than the assumed one).
     opts: { have: {contestId: entries you already have}, n: lineups you want to enter (default all) } */
  function contestFit(res, contests, opts) { opts = opts || {}; var R = res && res.report; if (!R || !R.fsort || !R.vecs || !R.vecs.length) return [];
    var F = R.field, nS = R.sims, L = R.vecs.length, want = Math.min(opts.n || L, L), beat = [], i, s, out = [];
    // band index on every report slate for each lineup = how many field lineups scored above it there
    for (i = 0; i < L; i++) { var v = R.vecs[i], bi = new Uint16Array(nS); for (s = 0; s < nS; s++) { var c2 = R.fsort[s], lo = 0, hi = F, x = v[s]; while (lo < hi) { var md = (lo + hi) >> 1; if (c2[md] <= x) lo = md + 1; else hi = md; } bi[s] = F - lo; } beat.push(bi); }
    (contests || []).forEach(function (c) { var max = c.max_per_user ? +c.max_per_user : c.maxPerUser ? +c.maxPerUser : null, have = (opts.have && opts.have[String(c.id)]) || 0,
        k = max === null ? want : Math.max(0, Math.min(want, max - have)), N = Math.max(+c.field || 1000, 2), paid = paidShare(c), tail = Math.min(0.15, Math.max(0.01, 1 / Math.sqrt(N))),
        bp = bandPayouts(c, F), row = { contest: c, entries: k, limit: max, have: have, paid: paid, tail: tail, cut: houseCut(c), payback: bp.payback, cash: isCash(c) };
      if (!k) { row.full = true; out.push(row); return; }
      var ev = [];
      for (i = 0; i < L; i++) { var t = 0, b = beat[i]; for (s = 0; s < nS; s++) t += bp.band[b[s]]; ev.push([t / nS, i]); }
      ev.sort(function (x, y) { return y[0] - x[0]; }); var use = ev.slice(0, k).map(function (e) { return e[1]; });
      var anyCash = 0, anyTop = 0, cashOne = 0, cashCut = paid * (F + 1) - 0.5, topCut = tail * (F + 1) - 0.5;
      for (s = 0; s < nS; s++) { var mn = F + 1; use.forEach(function (u) { if (beat[u][s] < mn) mn = beat[u][s]; }); if (mn < cashCut) anyCash++; if (mn < topCut) anyTop++; }
      use.forEach(function (u) { for (s = 0; s < nS; s++) if (beat[u][s] < cashCut) cashOne++; });
      row.lineups = use; row.back = ev.slice(0, k).reduce(function (t, e) { return t + e[0]; }, 0) / k; row.anyCash = anyCash / nS; row.anyTop = anyTop / nS; row.cashEach = cashOne / (nS * k);
      out.push(row); });
    return out.sort(function (a, b) { return (b.back || -1) - (a.back || -1); }); }

  /* ------------------------------------------------------------------------------------------ the builder decides
     For people who do not want to set a goal, value emphasis or risk: tries a few setups that suit the contest's
     structure and keeps the set that gets the most prize money back per $1 of entry fees IN THAT CONTEST, judged on
     one shared set of fresh simulated slates and one shared assumed field (so the setups are compared fairly, and not
     on the slates that built or chose them). Same caveat as everywhere: the field is an assumption, so this ranks
     setups for this contest and is not a real expected return.
     base: the generate() settings without plan / risk / valueEmphasis; n: lineups wanted. */
  function autoSetups(contest, n, rl) { var cash = isCash(contest || {}), N = +(contest && contest.field) || 10000, paid = paidShare(contest || {}),
      A = function (t) { var a = []; for (var i = 0; i < n; i++) a.push(t); return a; }, mix = function () { var k = Math.max(1, Math.ceil(n * 0.6)), a = []; for (var i = 0; i < n; i++) a.push(i < k ? "aggressive" : "balanced"); return a; },
      out = [], seen = {}, add = function (label, plan, risk, value) { var key = plan.join() + "|" + risk + "|" + value; if (seen[key]) return; seen[key] = 1; out.push({ label: label, plan: plan, risk: risk, value: value }); };
    if (cash) { add("Steady lineups, low risk", A("balanced"), 0.2, 0.3); add("Steady lineups, some upside", A("balanced"), 0.5, 0.5); add("Mostly steady, one with upside", mix().reverse(), 0.5, 0.5); return out; }
    add("Chase first place", A("aggressive"), 0.6, 0.5); add("Chase first place, bolder", A("aggressive"), 0.9, 0.7);
    if (n > 1) add("Mostly chase first place, some steady", mix(), 0.6, 0.5);
    add("Highest ceilings", A("ceiling"), 0.7, 0.5);
    if (N <= 500 || paid >= 0.3) add("Steady lineups", A("balanced"), 0.4, 0.5);
    return out; }
  var AUTO_TRIAL = 20;
  async function autoBuild(poolObj, model, base, n, progress, tick) { progress = progress || function () {}; tick = tick || function () { return Promise.resolve(); };
    // Over AUTO_TRIAL lineups (Dec 21 2026), each setup is tried at AUTO_TRIAL lineups and only the winner is built at full size:
    // a 150-lineup set then takes one full build, not one per setup
    var contest = base.contest || { kind: "tournament", field: 10000 }, nT = Math.min(n, AUTO_TRIAL), setups = autoSetups(contest, nT, base.rules), runs = [], field = null, i, s, t0 = Date.now();
    for (i = 0; i < setups.length; i++) { var su = setups[i], lo = i / (setups.length + 0.5), hi = (i + 1) / (setups.length + 0.5);
      var res = await generate(poolObj, model, Object.assign({}, base, { plan: su.plan, risk: su.risk, valueEmphasis: su.value, debugField: i === 0 }), function (f, t) { progress(lo + f * (hi - lo), "Trying setup " + (i + 1) + " of " + setups.length + ": " + t); }, tick);
      if (res.error) { if (!runs.length && i === setups.length - 1) return res; continue; }
      if (!field && res.fieldLineups) field = res.fieldLineups; runs.push({ setup: su, res: res }); }
    if (!runs.length) return { error: "No setup could be built for this slate." };
    progress(setups.length / (setups.length + 0.5), "Comparing the setups for this contest"); await tick();
    if (!field || field.length < 20) field = runs[0].res.lineups.concat(runs[0].res.reference ? [runs[0].res.reference] : []);
    var keep = {}; (base.locks || []).forEach(function (id) { keep[id] = 1; }); if (base.cptLock) keep[base.cptLock] = 1;
    var nJ = base.judgeSims || 1500, simJ = simulate(poolObj.players, model, nJ, (base.seed || 20261129) + 5, keep), all = [], owner = [];
    runs.forEach(function (r, k) { r.res.lineups.forEach(function (l) { all.push(l); owner.push(k); }); });
    var cache = { keep: 1 }; evaluate(all, field, simJ, paidShare(contest), 0.05, cache);
    var F = field.length, bp = bandPayouts(contest, F), sums = runs.map(function () { return 0; }), cnt = runs.map(function () { return 0; });
    for (i = 0; i < all.length; i++) { var v = cache.vecs[i], t = 0; for (s = 0; s < nJ; s++) { var c2 = cache.fsort[s], lo2 = 0, hi2 = F, x = v[s]; while (lo2 < hi2) { var md = (lo2 + hi2) >> 1; if (c2[md] <= x) lo2 = md + 1; else hi2 = md; } t += bp.band[F - lo2]; }
      sums[owner[i]] += t / nJ; cnt[owner[i]]++; }
    runs.forEach(function (r, k) { r.back = cnt[k] ? sums[k] / cnt[k] : 0; });
    var best = runs.slice().sort(function (a, b) { return b.back - a.back; })[0], out = best.res;
    delete out.fieldLineups; runs.forEach(function (r) { delete r.res.fieldLineups; });
    var pickedSetup = best.setup;
    if (n > nT) { var big = autoSetups(contest, n, base.rules)[setups.indexOf(best.setup)];
      if (big) { progress(setups.length / (setups.length + 0.25), "Building all " + n + " lineups: " + big.label); await tick();
        var full = await generate(poolObj, model, Object.assign({}, base, { plan: big.plan, risk: big.risk, valueEmphasis: big.value }), function (f, t) { progress(setups.length / (setups.length + 0.25) + f * 0.25 / (setups.length + 0.25), "Building all " + n + " lineups: " + t); }, tick);
        if (!full.error) { delete full.fieldLineups; full.candidates += runs.reduce(function (t, r) { return t + (r.res.candidates || 0); }, 0); out = full; pickedSetup = big; } } }
    out.auto = { picked: pickedSetup, back: best.back, payback: bp.payback, trial: n > nT ? nT : null, tried: runs.map(function (r) { return { label: r.setup.label, plan: r.setup.plan, risk: r.setup.risk, value: r.setup.value, back: r.back, picked: r === best }; }).sort(function (a, b) { return b.back - a.back; }), sims: nJ, field: F, ms: Date.now() - t0 };
    progress(1, "Done"); return out; }

  /* One lineup for each of several single-entry contests on one slate (Dec 7 2026, Derek's "Fix both"). Building each
     contest on its own gave all three of his DAL @ SEA contests the same lineup. Here a set of candidates is built once
     (a mix of the three goals, each with its own captain or quarterback), every candidate is judged against each
     contest's field size and prize table on simulated slates it was not built from, and each contest gets the
     candidate that pays back the most in it, with a different captain (Showdown) and at most MULTI.shared players in
     common with any other contest's lineup. Bigger fields pay more for a top finish, so they get the bolder lineups. */
  var MULTI = { max: 6, cand: 3, shared: { single: 3, classic: 5 }, judgeSims: 2000 };
  /* Build all, by each contest's chip (Dec 8 2026, Derek's "Build it"): a Safer contest's score is RISK_MIX.safer of its
     cash rate plus the rest of its prize money back, a Bold contest's RISK_MIX.bold of its top-1% rate plus the rest of its
     prize money back (research/multi_contest/risk_replay.js). */
  var RISK_MIX = { safer: 0.6, bold: 0.6 };
  /* The favourite's lead back at captain with that team's kicker and defense, built on the "favourite controls the game"
     script (gppTemplates), then put back on the plain projections. Showdown only. */
  async function leadBackLineup(poolObj, model, base, contest) { var rl = base.rules; if (!rl || !rl.single) return null;
    var T = gppTemplates(poolObj, { odds: base.odds }), tp = T[2]; if (!tp) return { error: "no game found" };
    var fav = tp.id.slice(4), role = scriptRoles(poolObj.players), byId = {}, rb = null, kk = null, dst = null; poolObj.players.forEach(function (p) { byId[p.id] = p; });
    poolObj.players.forEach(function (p) { if (p.team !== fav || p.out || p.proj === null || p.proj === undefined || (base.exclude || {})[p.id]) return; var r = role[p.id];
      if (r === "RB1" && (!rb || p.proj > rb.proj)) rb = p; if (r === "K" && (!kk || p.proj > kk.proj)) kk = p; if (p.pos === "DST" && (!dst || p.proj > dst.proj)) dst = p; });
    if (!rb) return { error: "no lead back for " + fav };
    var locks = [rb.id].concat(kk ? [kk.id] : [], dst ? [dst.id] : []), ex = Object.assign({}, base.exclude || {}); tp.exclude.forEach(function (id) { if (locks.indexOf(id) < 0) ex[id] = 1; });
    var sp = applyScripts(poolObj, model, { [tp.game]: tp.script });
    var r = await generate(sp, model, Object.assign({}, base, { contest: contest, locks: locks, cptLock: rb.id, exclude: ex, existing: [], sims: 600, seed: 41, specs: [{ type: "balanced" }], plan: undefined, maxShared: 6, keepApart: undefined }));
    if (r.error) return { error: r.error }; var l0 = (r.lineups || []).filter(function (l) { return l.slots[0].player.id === rb.id; })[0]; if (!l0) return { error: "no lineup with " + rb.name + " at captain" };
    var l = ownLineup(l0.slots.slice(1).map(function (x) { return byId[x.player.id]; }), byId[rb.id], rl); if (validateLineup(l, rl).length) return { error: validateLineup(l, rl)[0] };
    l.type = "script"; l.script = [{ game: tp.game, id: tp.script, label: tp.label }]; l.scriptId = tp.id; l.leadBack = true; return l; }
  /* A close, low-scoring game: a kicker or defense at captain with both defenses, built on the "low" script (gppTemplates),
     then put back on the plain projections. Each kicker and defense is tried at captain; the one that projects best if the
     script happens is kept. Showdown only (research/multi_contest/low_replay.js). LOW.qb: leave out both starting
     quarterbacks as the template does; off, because on 26 past Showdowns keeping them in play did better (low_replay.js: lowqb). */
  var LOW = { qb: false, bothDst: true, sims: 400 };
  async function lowScoreLineup(poolObj, model, base, contest, opts) { var rl = base.rules; if (!rl || !rl.single) return null; opts = Object.assign({}, LOW, opts || {});
    var T = gppTemplates(poolObj, { odds: base.odds }), tp = T.filter(function (x) { return x.id === "low"; })[0]; if (!tp) return { error: "no game found" };
    var byId = {}; poolObj.players.forEach(function (p) { byId[p.id] = p; }); var ex0 = base.exclude || {};
    var dsts = poolObj.players.filter(function (p) { return p.pos === "DST" && !p.out && p.proj !== null && p.proj !== undefined && !ex0[p.id]; }).map(function (p) { return p.id; });
    var caps = tp.cpt.filter(function (id) { return byId[id] && !ex0[id]; }); if (!caps.length) return { error: "no kicker or defense to put at captain" };
    var ex = Object.assign({}, ex0); if (opts.qb) tp.exclude.forEach(function (id) { ex[id] = 1; });
    var sp = applyScripts(poolObj, model, { [tp.game]: tp.script }), best = null;
    for (var c = 0; c < caps.length; c++) { var cid = caps[c], locks = [cid].concat((opts.bothDst ? dsts : tp.locks).filter(function (id) { return id !== cid; }));
      var r = await generate(sp, model, Object.assign({}, base, { contest: contest, locks: locks, cptLock: cid, exclude: ex, existing: [], sims: opts.sims, seed: 43 + c, specs: [{ type: "balanced" }], plan: undefined, maxShared: 6, keepApart: undefined }));
      if (r.error) continue; var l0 = (r.lineups || []).filter(function (l) { return l.slots[0].player.id === cid; })[0]; if (!l0) continue;
      if (!best || l0.proj > best.proj) best = l0; }
    if (!best) return { error: "no lineup with a kicker or defense at captain" };
    var l = ownLineup(best.slots.slice(1).map(function (x) { return byId[x.player.id]; }), byId[best.slots[0].player.id], rl); if (validateLineup(l, rl).length) return { error: validateLineup(l, rl)[0] };
    l.type = "script"; l.scriptProj = best.proj; l.script = [{ game: tp.game, id: tp.script, label: tp.label }]; l.scriptId = tp.id; l.lowScore = true; return l; }
  async function buildForContests(poolObj, model, base, contests, progress, tick) { progress = progress || function () {}; tick = tick || function () { return Promise.resolve(); };
    var rl = base.rules, list = (contests || []).filter(function (c) { return c && !isCash(c); }).slice().sort(function (a, b) { return (+a.field || 0) - (+b.field || 0); }), k = list.length, t0 = Date.now(), i, j, s;
    if (k < (base.allowOne ? 1 : 2)) return { error: base.allowOne ? "Pick a tournament first." : "Pick two or more tournaments to build one lineup for each." };
    if (k > MULTI.max) return { error: "Pick " + MULTI.max + " contests at most." };
    var apart = (base.keepApart || []).filter(function (l) { return l && l.slots; }), nC = Math.min(MAX_LINEUPS, k * MULTI.cand + 2 * apart.length), types = ["aggressive", "ceiling", "balanced"], specs = [];
    for (i = 0; i < nC; i++) specs.push({ type: types[i % 3], spread: true, label: "", style: null });
    var LIMk = limitsFor(base.limits, k), lockK = {}; (base.locks || []).forEach(function (id) { lockK[id] = 1; }); if (base.cptLock) lockK[base.cptLock] = 1;
    var res = await generate(poolObj, model, Object.assign({}, base, { limits: base.limits, contest: list[k - 1], specs: specs, plan: undefined, risk: 0.7, valueEmphasis: 0.5, maxShared: rl.single ? 4 : 6, debugField: true }), function (f, t) { progress(0.85 * f, t); }, tick);
    if (res.error) return res; if (LIMk.any && res.warnings) res.warnings = res.warnings.filter(function (w) { return w.indexOf("different lineup") < 0; });
    var cands = res.lineups, field = res.fieldLineups || []; if (field.length < 20) field = field.concat(cands);
    // Each contest's Safer / Balanced / Bold chip (contestRisk) sets what its lineup is picked for (base.byRisk, on unless false).
    var risks = list.map(contestRisk), byRisk = base.byRisk !== false, warnPre = [];
    if (byRisk) list.forEach(function (c, j) { if (risks[j].src !== "table") warnPre.push("No payout read for " + (c.name || "contest " + (j + 1)) + ": built as " + risks[j].label + " from its field size; read its payout screenshot for a better pick."); });
    // base.leadBack: one lineup is always the favourite's lead back at captain with that team's kicker and defense (Showdown, two or more contests)
    var anchor = null; if (base.leadBack && rl.single && k >= 2) { progress(0.86, "Building the favourite's lead-back lineup"); await tick(); anchor = await leadBackLineup(poolObj, model, base, list[k - 1]);
      if (anchor && !anchor.error) { anchor.leadBack = true; cands = cands.filter(function (l) { return l.key !== anchor.key; }).concat([anchor]); } else { warnPre.push("The favourite's lead-back lineup could not be built" + (anchor && anchor.error ? ": " + anchor.error : ".")); anchor = null; } }
    // base.lowScore: one lineup is always built for a close, low-scoring game: a kicker or defense at captain with both defenses (Showdown, three or more contests)
    var lowA = null; if (base.lowScore && rl.single && k >= 3) { progress(0.87, "Building the low-scoring lineup"); await tick(); lowA = await lowScoreLineup(poolObj, model, base, list[k - 1], base.lowOpts);
      if (lowA && !lowA.error) { var lk = lowA.slots.map(function (x) { return x.player.id; }).join(","), dupe = cands.filter(function (l) { return l.slots.map(function (x) { return x.player.id; }).join(",") === lk; })[0];
        if (dupe) { dupe.lowScore = true; dupe.script = lowA.script; dupe.scriptProj = lowA.scriptProj; lowA = dupe; } else cands = cands.concat([lowA]); } else { warnPre.push("The low-scoring lineup could not be built" + (lowA && lowA.error ? ": " + lowA.error : ".")); lowA = null; } }
    // keepApart: lineups he already has on this slate. A new lineup may not use one of their captains (or quarterbacks) and shares at most the
    // same number of players with each as the new lineups share with each other; the limit loosens one player at a time if too few are left.
    var apartDrop = 0; if (apart.length) { var lim0 = rl.single ? MULTI.shared.single : MULTI.shared.classic, ldA = function (l) { return rl.single ? l.slots[0].player.id : (l.stack && l.stack.qb ? l.stack.qb.id : null); };
      var sh0 = function (a, b) { var ids = {}, c = 0; a.slots.forEach(function (x) { ids[x.player.id] = 1; }); b.slots.forEach(function (x) { if (ids[x.player.id]) c++; }); return c; };
      for (var lx = lim0; lx <= rl.slots.length; lx++) { var kept = cands.filter(function (l) { return apart.every(function (h) { return !(ldA(l) && ldA(l) === ldA(h)) && sh0(l, h) <= lx; }); });
        if (kept.length >= k || lx === rl.slots.length) { apartDrop = cands.length - kept.length; if (lx > lim0) (res.warnings = res.warnings || []).push("To stay apart from the lineups you already have, up to " + lx + " shared players were allowed."); cands = kept; break; } }
      if (cands.length < k) return { error: "Not enough lineups left that differ from the ones you already have." }; }
    progress(0.88, "Judging each lineup in each contest"); await tick();
    var keep = {}; (base.locks || []).forEach(function (id) { keep[id] = 1; }); if (base.cptLock) keep[base.cptLock] = 1;
    var nJ = base.judgeSims || MULTI.judgeSims, simJ = simulate(poolObj.players, model, nJ, (base.seed || 20261129) + 7, keep), cache = { keep: 1 };
    evaluate(cands, field, simJ, paidShare(list[k - 1]), 0.05, cache);
    var F = field.length, back = cands.map(function () { return new Float64Array(k); }), top = cands.map(function () { return new Float64Array(k); }), cash = cands.map(function () { return new Float64Array(k); });
    for (j = 0; j < k; j++) { var bp = bandPayouts(list[j], F), cut = Math.max(1, Math.ceil(0.01 * (+list[j].field || F))), pdS = paidShare(list[j]);
      for (i = 0; i < cands.length; i++) { var v = cache.vecs[i], t = 0, h = 0, cs = 0; for (s = 0; s < nJ; s++) { var c2 = cache.fsort[s], lo = 0, hi = F, x = v[s]; while (lo < hi) { var md = (lo + hi) >> 1; if (c2[md] <= x) lo = md + 1; else hi = md; }
          t += bp.band[F - lo]; if ((F - lo) / F * (+list[j].field || F) < cut) h++; if ((F - lo) / F < pdS) cs++; }
        back[i][j] = t / nJ; top[i][j] = h / nJ; cash[i][j] = cs / nJ; } }
    // what the walk adds up: Safer = mostly how often it cashes, Bold = mostly how often it reaches the top 1%, Balanced = prize money back;
    // each is scaled by the best candidate for that contest so every contest counts the same (byRisk off: prize money back, as before)
    var score = cands.map(function () { return new Float64Array(k); });
    for (j = 0; j < k; j++) { var mB = 0, mT = 0, mC = 0; for (i = 0; i < cands.length; i++) { mB = Math.max(mB, back[i][j]); mT = Math.max(mT, top[i][j]); mC = Math.max(mC, cash[i][j]); }
      for (i = 0; i < cands.length; i++) { var nb = mB ? back[i][j] / mB : 0, nt = mT ? top[i][j] / mT : 0, nc = mC ? cash[i][j] / mC : 0, lv = risks[j].level;
        score[i][j] = !byRisk ? back[i][j] : lv === "safer" ? RISK_MIX.safer * nc + (1 - RISK_MIX.safer) * nb : lv === "bold" ? RISK_MIX.bold * nt + (1 - RISK_MIX.bold) * nb : nb; } }
    var forced = [anchor, lowA].filter(Boolean).map(function (x) { return cands.indexOf(x); }).filter(function (i) { return i >= 0; });
    var shared = function (a, b) { var ids = {}, c = 0; a.slots.forEach(function (x) { ids[x.player.id] = 1; }); b.slots.forEach(function (x) { if (ids[x.player.id]) c++; }); return c; };
    var lead = function (l) { return rl.single ? l.slots[0].player.id : (l.stack && l.stack.qb ? l.stack.qb.id : null); };
    var best = null, bestV = -Infinity, lim = rl.single ? MULTI.shared.single : MULTI.shared.classic, relax = 0;
    var walk = function (j, used, v) { if (j === k) { if (v > bestV && forced.every(function (f) { return used.indexOf(f) >= 0; })) { bestV = v; best = used.slice(); } return; }
      for (var a = 0; a < cands.length; a++) { if (used.indexOf(a) >= 0) continue; var ok = true;
        for (var b = 0; b < used.length && ok; b++) { var A = cands[a], B = cands[used[b]]; if (shared(A, B) > lim + relax) ok = false; else if (relax < 2 && lead(A) && lead(A) === lead(B)) ok = false; }
        if (ok && LIMk.any) cands[a].slots.forEach(function (x, si) { var id = x.player.id; if (lockK[id] || !ok) return; var cN = 1, cC = rl.single && si === 0 ? 1 : 0;
          used.forEach(function (u) { cands[u].slots.forEach(function (y, sj) { if (y.player.id === id) { cN++; if (rl.single && sj === 0 && si === 0) cC++; } }); });
          if (cN > limitOf(LIMk, id) || (rl.single && si === 0 && cC > cptLimitOf(LIMk, id))) ok = false; });
        if (!ok) continue; used.push(a); walk(j + 1, used, v + score[a][j]); used.pop(); } };
    // a forced lineup that does not fit by the second loosening is let go: the low-scoring one first, then the lead back
    var anchorDrop = false, lowDrop = false; while (!best && relax <= rl.slots.length) { walk(0, [], 0); if (!best) { if (forced.length && relax >= 2) { var gone = forced.pop(); if (lowA && gone === cands.indexOf(lowA)) lowDrop = true; else anchorDrop = true; relax = 0; } else relax++; } }
    if (!best) return { error: "Could not build different lineups for these contests from this slate" + (LIMk.any ? " within your player limits." : ".") };
    var warn = (res.warnings || []).slice().concat(warnPre); if (anchorDrop) warn.push("The favourite's lead-back lineup did not fit with different captains in each contest, so it was left out."); if (lowDrop) warn.push("The low-scoring lineup did not fit with different captains in each contest, so it was left out.");
    if (relax) warn.push("No set of lineups kept to " + lim + " shared players with a different " + (rl.single ? "captain" : "quarterback") + " in each; the limit was loosened.");
    var chosen = best.map(function (a, j) { var l = Object.assign({}, cands[a]); var ty = l.type || (l.spec && l.spec.type); delete l.spec; delete l.style; l.type = ty;
      l.forContest = { name: list[j].name || "", field: +list[j].field || null, fee: +list[j].fee || 0, back: back[a][j], top1: top[a][j], cash: cash[a][j], risk: byRisk ? risks[j].level : null, payoutRead: risks[j].src === "table", siteId: list[j].siteId || null, id: list[j].id || null }; return l; });
    var sh = 0, np = 0; for (i = 0; i < chosen.length; i++) for (j = i + 1; j < chosen.length; j++) { sh += shared(chosen[i], chosen[j]); np++; }
    var namesK = {}; poolObj.players.forEach(function (p) { namesK[p.id] = p.name; });
    var out = Object.assign({}, res, { lineups: chosen, warnings: warn, report: null, set: null, diversity: null, limits: LIMk.any ? { text: limitsText(LIMk, namesK) } : null, multi: { avgShared: np ? Math.round(100 * sh / np) / 100 : null, contests: list.map(function (c) { return { name: c.name, field: +c.field || null, fee: +c.fee || 0 }; }), byRisk: byRisk, leadBack: !!anchor && best.indexOf(cands.indexOf(anchor)) >= 0, lowScore: !!lowA && best.indexOf(cands.indexOf(lowA)) >= 0, shared: lim + relax, apart: apart.length, apartDrop: apartDrop, candidates: cands.length, judgeSims: nJ, ms: Date.now() - t0 } });
    // kept for Bolder / Safer (shiftPick): every candidate, its payback and top-1% rate in each contest, its 15th and 85th percentile
    var q = function (v, f) { var arr = Array.prototype.slice.call(v).sort(function (x, y) { return x - y; }); return arr[Math.min(arr.length - 1, Math.floor(f * arr.length))]; };
    Object.defineProperty(out.multi, "alt", { enumerable: false, value: { cands: cands, back: back, top: top, idx: best.slice(), lim: lim + relax, p15: cands.map(function (l, i) { return q(cache.vecs[i], 0.15); }), p85: cands.map(function (l, i) { return q(cache.vecs[i], 0.85); }) } });
    delete out.fieldLineups; progress(1, "Done"); return out; }

  /* ------------------------------------------------------------------------------------------------ game scripts
     How a game goes changes who scores. SCRIPT_LIFT = points scored / points the app projected, by role, measured on
     every regular-season game 2021-2026 (research/game_scripts.py: 3,076 team-games, 520 to 690 per cell). A script is
     seen from each team's side: "controls" = won by 10 or more, "controlled" = lost by 10 or more, "shootout" = closer
     than 10 with 51+ points, "low" = closer than 10 with 37 or fewer. Nobody knows the script before the game: a script
     lineup is the best lineup IF that script happens. SCRIPT_LINE = how often each happened by the pre-game line. */
  var SCRIPT_LIFT = {
    controls: { QB1: 1.103, RB1: 1.268, RB2: 1.155, WR1: 1.117, WR2: 1.035, WR3: 1.017, TE1: 1.06, DST: 1.632, K: 1.2 },
    controlled: { QB1: 0.784, RB1: 0.818, RB2: 0.822, WR1: 0.872, WR2: 0.884, WR3: 0.97, TE1: 0.986, DST: 0.331, K: 0.633 },
    shootout: { QB1: 1.309, RB1: 1.214, RB2: 1.048, WR1: 1.267, WR2: 1.208, WR3: 1.177, TE1: 1.211, DST: 0.732, K: 1.137 },
    low: { QB1: 0.77, RB1: 0.885, RB2: 0.827, WR1: 0.875, WR2: 0.835, WR3: 0.887, TE1: 0.869, DST: 1.153, K: 0.95 } };
  var SCRIPT_LINE = { fav7: [0.499, 0.059], fav3: [0.315, 0.1], even: [0.193, 0.193], total48: [0.307, 0.115], totalMid: [0.18, 0.16], totalLow: [0.121, 0.251] };   // [favourite controls, underdog controls] and [shootout, low]
  var SCRIPT_IDS = ["home", "away", "shootout", "low"], SCRIPT_ROLE_CAP = { QB: 1, RB: 2, WR: 3, TE: 1 };
  /* role by projection rank on his team: QB1, RB1-2, WR1-3, TE1, DST, K (deeper players take the last role's lift) */
  function scriptRoles(players) { var by = {}, role = {};
    players.forEach(function (p) { if (p.proj !== null && p.proj !== undefined) (by[p.team + "|" + p.pos] = by[p.team + "|" + p.pos] || []).push(p); });
    Object.keys(by).forEach(function (k) { by[k].sort(function (a, b) { return b.proj - a.proj; }).forEach(function (p, i) { role[p.id] = SCRIPT_ROLE_CAP[p.pos] ? p.pos + Math.min(i + 1, SCRIPT_ROLE_CAP[p.pos]) : p.pos; }); });
    return role; }
  function scriptSide(script, team, game) { var home = String(game || "").split("@")[1]; return script === "shootout" || script === "low" ? script : (script === "home") === (team === home) ? "controls" : "controlled"; }
  function scriptLabel(script, game, withGame) { var t = String(game || "").split("@"), w = script === "home" ? (t[1] || "home team") + " controls" : script === "away" ? (t[0] || "away team") + " controls" : script === "shootout" ? "shootout" : "low-scoring";
    return withGame ? t.join(" @ ") + ": " + w : w; }
  /* How often each script happened in past games with a similar line. g: { away, home, total, implied: {team: points} }. Null without a line. */
  function scriptOdds(g) { if (!g || !g.implied || !isFinite(+g.total)) return null; var m = g.implied[g.home] - g.implied[g.away]; if (!isFinite(m)) return null;
    var a = Math.abs(m), row = a >= 7 ? SCRIPT_LINE.fav7 : a >= 3 ? SCRIPT_LINE.fav3 : SCRIPT_LINE.even, t = +g.total >= 48 ? SCRIPT_LINE.total48 : +g.total >= 42.5 ? SCRIPT_LINE.totalMid : SCRIPT_LINE.totalLow;
    return { home: m >= 0 ? row[0] : row[1], away: m >= 0 ? row[1] : row[0], shootout: t[0], low: t[1] }; }
  /* A copy of the pool with every projection in the scripted games multiplied by its role's lift (outcome curve, floor
     and ceiling follow). scripts: { "<AWAY@HOME>": "home" | "away" | "shootout" | "low" }. The pool handed in is not changed. */
  function applyScripts(poolObj, model, scripts) { var dist = ((model && model.dist) || {})[poolObj.site] || {}, lift = (model && model.scripts && model.scripts.lift) || SCRIPT_LIFT, role = scriptRoles(poolObj.players);
    var players = poolObj.players.map(function (p) { var q = Object.assign({}, p), sc = scripts[p.game], f = 1; q.flags = (p.flags || []).slice(); q.baseProj = p.proj;
      if (sc && p.proj !== null && role[p.id]) f = (lift[scriptSide(sc, p.team, p.game)] || {})[role[p.id]] || 1;
      q.lift = f; q.scriptRole = role[p.id] || null;
      if (f !== 1) { q.proj = p.proj * f; var tab = dist[p.pos];
        if (p.fcSrc === "your file" || !tab) { if (p.curve) q.curve = p.curve.map(function (v) { return v * f; }); q.floor = p.floor === null ? null : p.floor * f; q.ceil = p.ceil === null ? null : p.ceil * f; }
        else { q.curve = outcomeCurve(tab, Math.max(q.proj, 0.01)); q.floor = q.curve[3]; q.ceil = q.curve[9]; } }
      return q; });
    players.siteName = poolObj.players.siteName; markValue(players);
    return { players: players, stats: poolObj.stats, hasOwnership: poolObj.hasOwnership, site: poolObj.site, warnings: poolObj.warnings, scripts: scripts }; }
  /* Lineups built for game scripts (the user's choice).
     opts.scripts: { game: script } applied to every lineup.
     opts.spread: a game key. The set is spread over that game's scripts instead: the first lineup is built the usual
       way with no script for that game; each of the others is the highest-projected lineup IF one script happens, the
       most likely script first when opts.odds[game] (see scriptOdds) is given. Tested on single-game slates only
       (1,538 past games, stand-in salaries: the best of five such lineups beat the best of five built around the five
       best captains by 3.4 points; about two thirds of that was variety of any kind).
     base: the generate() settings (plan optional: "aggressive" for every lineup when left out).
     Every number reported is measured the ordinary way, on fresh simulated slates from the UNADJUSTED projections
     against the assumed field, so script lineups and ordinary ones can be compared. scriptProj is what the lineup
     projects if its script happens. */
  async function scriptBuild(poolObj, model, base, n, opts, progress, tick) { opts = opts || {}; progress = progress || function () {}; tick = tick || function () { return Promise.resolve(); };
    var rl = base.rules, t0 = Date.now(), warn = [], byId = {}, gamesIn = {}, fixed = {}, spread = opts.spread || null, i;
    poolObj.players.forEach(function (p) { byId[p.id] = p; if (p.game) gamesIn[p.game] = 1; });
    var many = Object.keys(gamesIn).length > 1; if (spread && !gamesIn[spread]) spread = null;
    Object.keys(opts.scripts || {}).forEach(function (g) { if (gamesIn[g] && g !== spread && SCRIPT_IDS.indexOf(opts.scripts[g]) >= 0) fixed[g] = opts.scripts[g]; });
    if (!spread && !Object.keys(fixed).length) return { error: "Pick a script for a game first.", warnings: warn };
    var tagOf = function (map, first) { return Object.keys(map).sort(function (a, b) { return (b === first) - (a === first); }).map(function (g) { return { game: g, id: map[g], label: scriptLabel(map[g], g, many) }; }); };
    var plan = (base.plan && base.plan.length ? base.plan : []).slice(0, n); while (plan.length < n) plan.push("aggressive");
    var sub = function (lo, hi, pre) { return function (f, t) { progress(lo + f * (hi - lo), pre + t); }; }, hasFixed = Object.keys(fixed).length > 0;
    // the unadjusted build: its assumed field and highest-projection lineup are the yardstick for everything below
    var res0 = await generate(poolObj, model, Object.assign({}, base, { plan: [plan[0]], debugField: true }), sub(0, spread && !hasFixed ? 0.6 : 0.35, "No script: "), tick);
    if (res0.error) return res0;
    var field = res0.fieldLineups, single = res0.single, lineups = [], cands = res0.candidates, simCount = res0.sims;
    var rebase = function (l, tag) { var b = mkLineup({ players: l.slots.filter(function (x) { return !x.captain; }).map(function (x) { return byId[x.player.id]; }), cpt: rl.single ? byId[l.slots[0].player.id] : null }, rl);
      b.type = l.type || "script"; b.script = tag && tag.length ? tag : null; b.scriptProj = tag && tag.length ? l.proj : null; return b; };
    var keep = {}, lockIds = {}; (base.locks || []).forEach(function (id) { keep[id] = 1; lockIds[id] = 1; }); if (base.cptLock) { keep[base.cptLock] = 1; lockIds[base.cptLock] = 1; }
    if (!spread || hasFixed) { var pf = applyScripts(poolObj, model, fixed), resF = await generate(pf, model, Object.assign({}, base, { plan: spread ? [plan[0]] : plan }), sub(0.35, spread ? 0.6 : 0.9, "With the script: "), tick);
      if (resF.error) return resF; (resF.warnings || []).forEach(function (w) { warn.push(w); }); cands += resF.candidates; simCount += resF.sims;
      resF.lineups.forEach(function (l) { lineups.push(rebase(l, tagOf(fixed))); }); }
    else { (res0.warnings || []).forEach(function (w) { warn.push(w); }); lineups.push(rebase(res0.lineups[0], null)); }
    var order = [], odds = spread && opts.odds ? opts.odds[spread] || null : null;
    if (spread) { order = SCRIPT_IDS.slice(); if (odds) order.sort(function (a, b) { return (odds[b] || 0) - (odds[a] || 0); }); order = order.slice(0, Math.max(0, n - 1));
      var used = {}; (base.existing || []).forEach(function (k) { used[k] = 1; }); lineups.forEach(function (l) { used[l.key] = 1; });
      // your player limits across the set (never loosened): players at their limit are left out, captains at theirs are not captain again
      var LIMs = limitsFor(base.limits, n), inN = {}, cpN = {}, tally = function (l) { l.slots.forEach(function (x, si) { inN[x.player.id] = (inN[x.player.id] || 0) + 1; if (rl.single && si === 0) cpN[x.player.id] = (cpN[x.player.id] || 0) + 1; }); };
      lineups.forEach(tally);
      for (i = 0; i < order.length; i++) { var map = Object.assign({}, fixed); map[spread] = order[i]; progress(0.6 + 0.3 * i / order.length, "Building for: " + scriptLabel(order[i], spread, many));
        var pk = applyScripts(poolObj, model, map), Pk = pk.players.filter(function (p) { return p.proj !== null && p.curve && (!p.out || keep[p.id]); }), by = {}, ex = Object.assign({}, base.exclude || {}), val = new Float64Array(Pk.length);
        Pk.forEach(function (p, j) { p._v = j; val[j] = p.proj; by[p.id] = p; }); pk.players.forEach(function (p) { if (p.out && !keep[p.id]) ex[p.id] = 1; });
        var noC = {}; if (LIMs.any) Pk.forEach(function (p) { if (lockIds[p.id]) return; if ((inN[p.id] || 0) >= limitOf(LIMs, p.id)) ex[p.id] = 1; if (rl.single && (cpN[p.id] || 0) >= cptLimitOf(LIMs, p.id)) noC[p.id] = 1; });
        var stK = { locked: (base.locks || []).filter(function (id) { return id !== base.cptLock; }).map(function (id) { return by[id]; }).filter(Boolean), lockedCpt: base.cptLock ? by[base.cptLock] || null : null, exclude: ex, sg: single, noCpt: noC };
        var first = solve(Pk, val, rl, stK), pick = null;
        if (!first.error) { var l1 = mkLineup(first, rl); if (!validateLineup(l1, rl).length && !used[l1.key]) pick = l1;
          // already in the set: the best lineup for this script that differs by at least one player
          else (first.cpt ? [first.cpt] : []).concat(first.players).forEach(function (p) { if (lockIds[p.id]) return; var e2 = Object.assign({}, ex); e2[p.id] = 1; var r2 = solve(Pk, val, rl, { locked: stK.locked, lockedCpt: stK.lockedCpt, exclude: e2, sg: single, noCpt: noC }); if (r2.error) return;
            var l2 = mkLineup(r2, rl); if (!validateLineup(l2, rl).length && !used[l2.key] && (!pick || l2.proj > pick.proj)) pick = l2; }); }
        if (!pick) { warn.push("No different lineup could be built for " + scriptLabel(order[i], spread, many) + (LIMs.any ? " within your player limits" : "") + "."); continue; }
        used[pick.key] = 1; tally(pick); cands++; pick.type = "script"; lineups.push(rebase(pick, tagOf(map, spread))); await tick(); } }
    if (!lineups.length) return { error: "No lineup could be built.", warnings: warn };
    // ---- report: fresh slates from the unadjusted projections, one assumed field, for every lineup in the set
    progress(0.92, "Measuring the set"); await tick();
    var contest = base.contest || { kind: "tournament", field: 10000 }, paid = paidShare(contest), tail = topSlice(contest), nR = base.reportSims || 1500;
    var rpc = { keep: 1 }, rp = evaluate(lineups.concat([res0.reference]), field, simulate(poolObj.players, model, nR, (base.seed || 20261129) + 9, keep), paid, tail, rpc), anyTop = 0, anyCash = 0, s;
    lineups.forEach(function (l, j) { l.sim = rp.metrics[j]; l.floor = l.sim.p15; l.ceil = l.sim.p85; l.stack = stackOf(l); });
    for (s = 0; s < nR; s++) { var t1 = 0, c1 = 0; for (i = 0; i < lineups.length; i++) { if (rp.hits[i][s]) t1 = 1; if (rp.cashes[i][s]) c1 = 1; } anyTop += t1; anyCash += c1; }
    var reference = Object.assign({}, res0.reference, { sim: rp.metrics[lineups.length] }); reference.ceil = reference.sim.p85; reference.floor = reference.sim.p15;
    progress(1, "Done");
    // added at the merge (Dec 7 2026): the results line for your player limits, as every other build returns it
    var LIMr = limitsFor(base.limits, n), namesR = {}; poolObj.players.forEach(function (p) { namesR[p.id] = p.name; });
    return { lineups: lineups, warnings: warn, candidates: cands, sims: simCount + nR, reportSims: nR, ms: Date.now() - t0, limits: LIMr.any ? { text: limitsText(LIMr, namesR) } : null, set: { anyTop: anyTop / nR, anyCash: anyCash / nR, tail: tail, paid: paid }, single: single,
      fieldNote: "Finish rates, floors and ceilings are measured on " + nR + " simulated slates drawn from the ordinary projections (no script), against an assumed field of " + field.length + " other lineups built from those projections. A script lineup therefore shows how it does when nobody knows the script; \"if it happens\" is its projection with the script's lifts applied. The field is an assumption" + (base.useOwnership && poolObj.hasOwnership ? " (your ownership file steers the no-script build but does not build the field)" : " (no ownership data)") + ", so treat the rates as a way to rank lineups, not as real odds.",
      reference: reference, report: { vecs: (rpc.vecs || []).slice(0, lineups.length), fsort: rpc.fsort, field: field.length, sims: nR },
      script: { spread: spread, fixed: tagOf(fixed), order: order, odds: odds } }; }

  /* ------------------------------------------------------------------------------------------ the set as a whole */
  function exposure(lineups) { var m = {}, n = lineups.length; lineups.forEach(function (l, i) { l.slots.forEach(function (x) { var p = x.player, e = m[p.id] = m[p.id] || { id: p.id, name: p.name, pos: p.pos, team: p.team, count: 0, captain: 0, lineups: [] }; e.count++; if (x.captain) e.captain++; e.lineups.push(i + 1); }); });
    return Object.keys(m).map(function (k) { m[k].pct = m[k].count / n; return m[k]; }).sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name); }); }
  function overlap(lineups) { return lineups.map(function (a) { return lineups.map(function (b) { var ids = {}, c = 0; a.slots.forEach(function (x) { ids[x.player.id] = 1; }); b.slots.forEach(function (x) { if (ids[x.player.id]) c++; }); return c; }); }); }
  function teamExposure(lineups) { var m = {}; lineups.forEach(function (l) { var seen = {}; l.slots.forEach(function (x) { var t = x.player.team; m[t] = m[t] || { team: t, players: 0, lineups: 0 }; m[t].players++; if (!seen[t]) { seen[t] = 1; m[t].lineups++; } }); });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.players - a.players; }); }
  /* How many more entries a contest allows, given what you already have there. */
  function entryRoom(contest, haveInContest, adding) { var max = contest && contest.maxPerUser ? +contest.maxPerUser : null, left = max === null ? null : Math.max(0, max - (haveInContest || 0));
    return { max: max, have: haveInContest || 0, left: left, ok: left === null || adding <= left, message: max === null ? "Entry limit not set for this contest: check it on the site." : adding > left ? "This contest allows " + max + " entr" + (max === 1 ? "y" : "ies") + " per person and you already have " + (haveInContest || 0) + ": only " + left + " more can be entered." : null }; }
  /* Plain-language notes for one lineup: why it was built this way, its value plays and their risks. */
  function explain(lu, rl) { var st = lu.stack || stackOf(lu), vals = lu.slots.map(function (x) { return x.player; }).filter(function (p) { return p.value; }).sort(function (a, b) { return (b.ceilPerK || 0) - (a.ceilPerK || 0); }), notes = [];
    notes.push(lu.type === "ceiling" ? "Built for the highest ceiling: of the lineups allowed by your overlap and exposure limits, this one had the highest 85th-percentile total on simulated slates. Nothing else (projection, cash line) was weighed." : lu.type === "aggressive" ? "Built for the top of a tournament: it ranked best on simulated slates for finishing near first, where players who score together matter most." : "Built to finish in the paid places more often: it ranked best for beating the assumed field's cash line while keeping some upside.");
    if (rl.single) notes.push((rl.slots[0][0] === "MVP" ? "MVP " : "Captain ") + lu.slots[0].player.name + " (" + lu.slots[0].player.pos + ") scores 1.5x."); else notes.push(st.qb ? (st.pass.length ? "Stack: " + st.label + "." : "No pass-catcher with " + st.qb.name + ": the quarterback's points are not doubled up.") : "");
    return { notes: notes.filter(Boolean), value: vals.map(function (p) { var u = p.usage || {}, up = [], risk = p.flags.slice();
      if (p.pos === "RB") up.push(fmt1(u.proj_car) + " carries and " + fmt1(u.proj_tgt) + " targets projected"); else if (p.pos === "WR" || p.pos === "TE") up.push(fmt1(u.proj_tgt) + " targets projected" + (u.tshare ? " (" + Math.round(u.tshare * 100) + "% of his team's lately)" : ""));
      else if (p.pos === "DST") up.push("opponent implied for " + (u.opp_implied === undefined ? "?" : u.opp_implied) + " points");
      if (u.vac && (u.vac.tgt > 0.1 || u.vac.car > 0.15)) up.push("teammates who are out held " + Math.round(Math.max(u.vac.tgt, u.vac.car) * 100) + "% of the " + (u.vac.car > u.vac.tgt ? "carries" : "targets"));
      up.push("ceiling " + fmt1(p.ceil) + " at $" + p.salary.toLocaleString() + " (" + fmt1(p.ceilPerK) + " per $1,000)");
      if (!risk.length) risk.push(p.pos === "RB" ? "workload can swing with game script" : p.pos === "DST" ? "defense scoring is mostly luck week to week" : "targets vary a lot week to week");
      if (p.floor !== null && p.floor < 3) risk.push("floor " + fmt1(p.floor));
      return { id: p.id, name: p.name, pos: p.pos, salary: p.salary, upside: up.join("; "), risk: risk.join("; ") }; }) }; }
  function fmt1(v) { return v === null || v === undefined || !isFinite(v) ? "?" : (Math.round(v * 10) / 10).toFixed(1); }

  /* ------------------------------------------------------------------------------------------------------ late swap
     Which spots are still open, and the best legal replacement plan. A spot is locked once its player's game has
     started. mode "fix": only replace players who are out or have no game left to play; "reoptimize": improve every
     open spot. Never proposes a player whose game has started. Returns { available, reason, changes, lineup }. */
  function lateSwap(lu, poolObj, rl, opts) { opts = opts || {}; var now = opts.now || Date.now(), byId = {}, mode = opts.mode || "fix", i;
    poolObj.players.forEach(function (p) { byId[p.id] = p; });
    if (!opts.lateSwap) return { available: false, reason: rl.single ? "Single-game contests lock when the game kicks off: no late swap." : "This contest does not allow late swap (FanDuel decides this per contest): the lineup locked at the first kickoff.", changes: [] };
    var cur = lu.slots.map(function (x) { var p = byId[x.player.id] || x.player; return { slot: x.slot, player: p, captain: x.captain, locked: !!(p.startMs && p.startMs <= now) }; });
    var missingTime = cur.filter(function (x) { return !x.player.startMs; });
    if (missingTime.length) return { available: false, reason: "Kickoff times are missing for " + missingTime.map(function (x) { return x.player.name; }).join(", ") + ", so the app cannot tell which spots are locked.", changes: [] };
    var open = cur.filter(function (x) { return !x.locked; }); if (!open.length) return { available: false, reason: "Every player's game has started: nothing can be swapped.", changes: [] };
    var need = open.filter(function (x) { return x.player.out || x.player.proj === null; });
    if (mode === "fix" && !need.length) return { available: true, reason: "No open spot has a player who is out.", changes: [], lineup: lu };
    var lockedSal = 0; cur.forEach(function (x) { if (x.locked) lockedSal += x.player.salary; });
    // re-optimizing also starts from the lineup as it is (with only the needed fixes) and keeps whichever is better
    var alt = null; if (mode !== "fix" && !opts._inner) { var fx = lateSwap(lu, poolObj, rl, Object.assign({}, opts, { mode: "fix", _inner: true })); if (fx.lineup) alt = fx.lineup; }
    var elig = poolObj.players.filter(function (p) { return p.proj !== null && !p.out && p.startMs && p.startMs > now && !(opts.exclude && opts.exclude[p.id]) && !cur.some(function (x) { return x.locked && x.player.id === p.id; }); });
    elig.forEach(function (p, k) { p._v = k; }); var val = new Float64Array(elig.length); elig.forEach(function (p, k) { val[k] = opts.valOf ? opts.valOf(p) : lu.type === "ceiling" ? (p.ceil || p.proj) : lu.type === "aggressive" ? 0.6 * p.proj + 0.4 * (p.ceil || p.proj) : p.proj; });
    // spots that stay: locked ones always; in "fix" mode also every healthy open one
    var keep = cur.filter(function (x) { return x.locked || (mode === "fix" && need.indexOf(x) < 0); }), sub = { slots: [], cap: rl.cap, maxPerTeam: rl.maxPerTeam, minGames: null, key: rl.key }, keepSal = 0, teamKeep = {};
    keep.forEach(function (x) { keepSal += x.player.salary; teamKeep[x.player.team] = (teamKeep[x.player.team] || 0) + 1; });
    cur.forEach(function (x, k) { if (keep.indexOf(x) < 0) sub.slots.push(rl.slots[k]); });
    sub.cap = rl.cap - keepSal; var keepIds = {}; keep.forEach(function (x) { keepIds[x.player.id] = 1; });
    var pick = elig.filter(function (p) { return !keepIds[p.id]; }), res = solveOpen(pick, val, sub, teamKeep, rl), inPick = {}; pick.forEach(function (p) { inPick[p.id] = 1; });
    var tot = function (a) { return a.reduce(function (t, p) { return t + val[p._v]; }, 0); };
    if (!res.error) res.players = climbOpen(res.players, pick, val, sub, teamKeep, rl);
    if (alt) { var start = []; cur.forEach(function (x, k) { if (keep.indexOf(x) < 0) start.push(alt.slots[k].player); });
      if (start.every(function (p) { return inPick[p.id]; })) { start = climbOpen(start, pick, val, sub, teamKeep, rl); if (res.error || tot(start) > tot(res.players) + 1e-9) res = { players: start }; } }
    if (res.error) return { available: true, reason: "No valid replacement: " + res.error, changes: [], impossible: true };
    var changes = [], out = cur.map(function (x) { return { slot: x.slot, player: x.player, captain: x.captain }; }), ri = 0;
    cur.forEach(function (x, k) { if (keep.indexOf(x) >= 0) return; var np = res.players[ri++]; if (np.id !== x.player.id) changes.push({ slot: x.slot, out: x.player, in: np, why: x.player.out ? outWhy(x.player) : x.player.proj === null ? x.player.name + " has no projection" : opts.whyOf ? opts.whyOf(np, x.player) : "+" + fmt1(np.proj - (x.player.proj || 0)) + " projected points" }); out[k].player = np; });
    var nl = { slots: out, type: lu.type, capPtsMult: lu.capPtsMult, capSalMult: lu.capSalMult }; nl.salary = lineupSalary(nl); nl.key = lineupKey(nl); nl.proj = 0; nl.slots.forEach(function (x) { nl.proj += (x.player.proj || 0); });
    var probs = validateLineup(nl, rl); if (probs.length) return { available: true, reason: "No valid replacement: " + probs[0], changes: [], impossible: true };
    return { available: true, reason: changes.length ? null : "The open spots already hold the best available players.", changes: changes, lineup: nl, lockedCount: cur.length - open.length }; }
  /* why a player counts as out, in the words the saved-lineup alerts use (added at the merge, Dec 7 2026: a player the
     app leaves out by its own rules has no site status, and the line used to read "is listed" with nothing after it) */
  function outWhy(p) { return p.outBy === "report" ? p.name + " is " + p.inj + " on this week's injury report" : p.outBy === "missed" && p.miss ? p.name + " has not played since Week " + p.miss.last + " and is not on this week's injury report" : p.status ? p.name + " is listed " + p.status : p.name + " is marked out"; }
  /* then one player at a time: the best single change that fits the cap and the team limit, until none helps */
  function climbOpen(cur, elig, val, sub, teamKeep, rl) { cur = cur.slice(); var m = cur.length, used = {}, cnt = Object.assign({}, teamKeep), sal = 0, it, i, j, q, best, bi, bq;
    cur.forEach(function (p) { used[p.id] = 1; cnt[p.team] = (cnt[p.team] || 0) + 1; sal += p.salary; });
    for (it = 0; it < 40; it++) { best = 1e-9; bi = -1; bq = null;
      for (i = 0; i < m; i++) { var p = cur[i], sl = sub.slots[i];
        for (j = 0; j < elig.length; j++) { q = elig[j]; if (used[q.id] || sl[1].indexOf(q.pos) < 0 || sal - p.salary + q.salary > sub.cap) continue;
          if (rl.maxPerTeam && q.team !== p.team && (cnt[q.team] || 0) >= rl.maxPerTeam) continue;
          if (val[q._v] - val[p._v] > best) { best = val[q._v] - val[p._v]; bi = i; bq = q; } } }
      if (bi < 0) break; var o = cur[bi]; delete used[o.id]; cnt[o.team]--; sal += bq.salary - o.salary; cur[bi] = bq; used[bq.id] = 1; cnt[bq.team] = (cnt[bq.team] || 0) + 1; }
    return cur; }
  /* fill specific open slots (each with its own eligible positions) under the remaining cap: slot-by-slot Lagrangian */
  function solveOpen(elig, val, sub, teamKeep, rl) { var m = sub.slots.length; if (!m) return { players: [] };
    var fill = function (lam) { var used = {}, cnt = Object.assign({}, teamKeep), out = [], order = sub.slots.map(function (s, i) { return i; }).sort(function (a, b) { return sub.slots[a][1].length - sub.slots[b][1].length; }), res = new Array(m);
      for (var oi = 0; oi < order.length; oi++) { var si = order[oi], s = sub.slots[si], best = null, bv = -Infinity; for (var j = 0; j < elig.length; j++) { var q = elig[j]; if (used[q.id] || s[1].indexOf(q.pos) < 0) continue; if (rl.maxPerTeam && (cnt[q.team] || 0) >= rl.maxPerTeam) continue;
          var a = val[q._v] - lam * q.salary / 1000; if (a > bv) { bv = a; best = q; } } if (!best) return null; used[best.id] = 1; cnt[best.team] = (cnt[best.team] || 0) + 1; res[si] = best; }
      return res; }, total = function (r) { return r.reduce(function (s, p) { return s + p.salary; }, 0); }, r0 = fill(0), lo = 0, hi = 1, it;
    if (!r0) return { error: "no eligible player is left for an open spot" };
    if (total(r0) > sub.cap) { while (hi < 4000 && (!(r0 = fill(hi)) || total(r0) > sub.cap)) hi *= 2; if (!r0 || total(r0) > sub.cap) return { error: "nothing fits the $" + Math.max(sub.cap, 0).toLocaleString() + " left under the cap" };
      for (it = 0; it < 22; it++) { var mid = (lo + hi) / 2, c = fill(mid); if (c && total(c) <= sub.cap) { hi = mid; r0 = c; } else lo = mid; } }
    return { players: r0 }; }

  /* Late swap for a whole set of saved lineups at once (Dec 7 2026, on top of Version 232). Each lineup follows
     lateSwap's rules: started games stay as they are, a replacement's game must not have started, and it must fit the
     slot and the salary left. Three ways:
       "fix": replace only players who are out or have no projection.
       "reoptimize": the best open spots for the lineup's own style (as lateSwap does).
       "chase": the open spots aim by how the lineup's started players are doing. A lineup behind its projection reaches
         for more ceiling; one ahead plays closer to the projection. Points so far come from opts.scores ({id: points},
         from graded results); a started player with no score yet counts as his projection. opts.aim (0 to 1) sets one
         aim for every lineup instead: 0 is the projection, 1 the ceiling.
     Across the set no two lineups end up the same, and a player swapped in counts for a little less in each later
     lineup (opts.spread, default 0.3), so the set does not pile onto one late player. Players a lineup already has are
     never marked down. Returns { lineups: [{ res, mix, net }], changed, swaps, mode }; net lists who leaves and who comes in. */
  function chaseMix(lu, scores, now) { var have = 0, proj = 0, v = 0, known = 0, started = 0;
    lu.slots.forEach(function (x) { var p = x.player; if (!(p.startMs && p.startMs <= now)) return; started++; var pr = p.proj || 0, sd = Math.max(1, ((p.ceil || pr) - pr) / 1.2816);
      proj += pr; v += sd * sd; if (scores && scores[p.id] !== undefined && scores[p.id] !== null) { have += +scores[p.id]; known++; } else have += pr; });
    if (!started) return { k: 0.5, z: 0, have: 0, proj: 0, known: 0, started: 0 };
    var z = (have - proj) / Math.sqrt(v || 1); return { k: Math.max(0, Math.min(1, 0.5 - 0.25 * z)), z: z, have: have, proj: proj, known: known, started: started }; }
  function lateSwapSet(lus, poolObj, rl, opts) { opts = opts || {}; var mode = opts.mode || "fix", n = lus.length, spread = opts.spread === undefined ? 0.3 : +opts.spread, now = opts.now || Date.now();
    var added = {}, out = [], changed = 0, swaps = 0, finalKeys = lus.map(function (lu) { return lu.key || lineupKey(lu); });
    var own = function (lu, p) { return lu.type === "ceiling" ? (p.ceil || p.proj) : lu.type === "aggressive" ? 0.6 * p.proj + 0.4 * (p.ceil || p.proj) : p.proj; };
    lus.forEach(function (lu, i) { var mix = mode === "chase" ? (opts.aim !== undefined && opts.aim !== null ? { k: Math.max(0, Math.min(1, +opts.aim)), fixed: true } : chaseMix(lu, opts.scores, now)) : null, mine = {}; lu.slots.forEach(function (x) { if (x.player) mine[x.player.id] = 1; });
      var o = { now: now, lateSwap: opts.lateSwap, mode: mode === "fix" ? "fix" : "reoptimize" };
      o.valOf = function (p) { var v = mix ? p.proj + mix.k * ((p.ceil || p.proj) - p.proj) : own(lu, p), c = mine[p.id] ? 0 : added[p.id] || 0; return v * (1 - spread * Math.min(1, c / Math.max(1, n))); };
      if (mix) o.whyOf = function (np, old) { return "ceiling " + fmt1(np.ceil) + " vs " + fmt1(old.ceil) + ", projected " + fmt1(np.proj) + " vs " + fmt1(old.proj); };
      var taken = function (key) { return finalKeys.some(function (k, j) { return j !== i && k === key; }); };
      var res = lateSwap(lu, poolObj, rl, o);
      if (res.lineup && res.changes.length && taken(res.lineup.key)) { var alt = null;
        res.changes.forEach(function (c) { if (alt) return; var ex = {}; ex[c.in.id] = 1; var r2 = lateSwap(lu, poolObj, rl, Object.assign({}, o, { exclude: ex })); if (r2.lineup && !taken(r2.lineup.key)) alt = r2; });
        res = alt || { available: true, reason: "Every better swap would make this lineup the same as another one of yours, so it stays as it is.", changes: [], lineup: lu }; }
      var net = null; if (res.lineup && res.changes.length) { net = netSwap(lu, res.lineup, res.changes);
        if (!net.ins.length) { res = { available: true, reason: "The open spots already hold the best picks.", changes: [], lineup: lu }; net = null; } }
      if (net) { changed++; swaps += net.ins.length; finalKeys[i] = res.lineup.key; net.ins.forEach(function (p) { added[p.id] = (added[p.id] || 0) + 1; }); }
      out.push({ res: res, mix: mix, net: net }); });
    return { lineups: out, changed: changed, swaps: swaps, mode: mode }; }
  /* who actually leaves and who comes in (a re-solve can move a kept player to another slot, which is not a swap) */
  function netSwap(a, b, changes) { var ia = {}, ib = {}; a.slots.forEach(function (x) { ia[x.player.id] = x.player; }); b.slots.forEach(function (x) { ib[x.player.id] = x.player; });
    var outs = Object.keys(ia).filter(function (id) { return !ib[id]; }).map(function (id) { return ia[id]; }), ins = Object.keys(ib).filter(function (id) { return !ia[id]; }).map(function (id) { return ib[id]; });
    var sum = function (l, k) { return l.reduce(function (t, p) { return t + (k === "ceil" ? (p.ceil || p.proj || 0) : (p.proj || 0)); }, 0); }, why = {};
    (changes || []).forEach(function (c) { if (ia[c.out.id] && !ib[c.out.id] && /listed|injury report|marked out|no projection/.test(c.why)) why[c.out.id] = c.why; });
    return { outs: outs, ins: ins, dProj: sum(ins) - sum(outs), dCeil: sum(ins, "ceil") - sum(outs, "ceil"), why: outs.map(function (p) { return why[p.id] || null; }).filter(Boolean) }; }
  /* points so far for started players of saved lineups, from graded results (gradeLineup rows): final games only */
  function scoresSoFar(grades) { var s = {}; (grades || []).forEach(function (g) { if (!g) return; g.rows.forEach(function (r) { if (r.id && (r.state === "final" || r.state === "nostat")) s[r.id] = r.state === "nostat" ? 0 : r.pts; }); }); return s; }

  /* Things worth a warning on a saved lineup: a player now out / doubtful / questionable, a status that changed since
     the lineup was built, a player who left the slate, or a salary that changed. */
  function alerts(saved, poolObj) { var byId = {}, out = []; poolObj.players.forEach(function (p) { byId[p.id] = p; });
    saved.slots.forEach(function (x) { var p = byId[x.id]; if (!p) { out.push({ level: "high", id: x.id, text: x.name + " is no longer in this slate's player list." }); return; }
      if (p.out) out.push({ level: "high", id: p.id, text: p.outBy === "report" ? p.name + " is " + p.inj + " on this week's injury report." : p.outBy === "missed" ? p.name + " has not played since Week " + p.miss.last + " and is not on this week's injury report." : p.name + " is listed " + p.status + "." });
      else if ((p.status || "") !== (x.status || "") && p.status) out.push({ level: p.status === "Q" ? "medium" : "high", id: p.id, text: p.name + " is now listed " + p.status + (x.status ? " (was " + x.status + ")" : "") + "." });
      else if (p.status === "Q") out.push({ level: "low", id: p.id, text: p.name + " is questionable." });
      if (p.salary !== x.salary && !x.captain) out.push({ level: "medium", id: p.id, text: p.name + "'s salary changed from $" + x.salary + " to $" + p.salary + "." });
      if (p.proj === null) out.push({ level: "medium", id: p.id, text: p.name + " has no projection now (" + (p.why || "unknown") + ")." }); });
    return out; }

  /* ----------------------------------------------------------------------------------------------------- CSV out */
  function csvCell(v) { v = v === null || v === undefined ? "" : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function playerCell(x, site, fmtName) { var id = x.captain && x.player.cptId ? x.player.cptId : x.player.id; return site === "dk" && fmtName ? x.player.name + " (" + id + ")" : id; }
  /* New lineups for the site's "upload lineups" page: the site's slot names as the header, one row of player IDs each. */
  function exportUpload(lineups, rl, header) { var hdr = header && header.length === rl.slots.length ? header : rl.slots.map(function (s) { return s[0]; });
    return [hdr.map(csvCell).join(",")].concat(lineups.map(function (l) { return l.slots.map(function (x) { return csvCell(playerCell(x, rl.site)); }).join(","); })).join("\r\n") + "\r\n"; }
  /* Your entries file with new lineups written into chosen entries. assign: { entryId: lineup }. Every other column and
     every entry you did not assign is written back exactly as it was. */
  function exportEntries(entriesFile, assign, rl) { var hdr = entriesFile.header, nFixed = hdr.length - entriesFile.slots.length, rows = [hdr.map(csvCell).join(",")], done = 0;
    entriesFile.entries.forEach(function (e) { var l = assign[e.entryId], cells = e.raw.slice(0, nFixed); while (cells.length < nFixed) cells.push("");
      if (l) { done++; cells = cells.concat(l.slots.map(function (x) { return playerCell(x, rl.site); })); } else cells = cells.concat(e.cells);
      rows.push(cells.map(csvCell).join(",")); });
    return { text: rows.join("\r\n") + "\r\n", changed: done }; }
  /* the lineup an entries-file row holds now, as slots of pool players (null when a cell is empty or unknown) */
  function entryLineup(entry, poolObj, rl) { var byId = {}; poolObj.players.forEach(function (p) { byId[p.id] = p; if (p.cptId) byId[p.cptId] = p; });
    var slots = entry.cells.map(function (c, i) { var id = cellId(c), p = id ? byId[id] : null; return { slot: rl.slots[i] ? rl.slots[i][0] : "?", player: p || null, captain: !!(rl.single && i === 0), unknown: id && !p ? id : null }; });
    if (slots.some(function (s) { return !s.player; })) return { slots: slots, complete: false };
    var lu = { slots: slots, complete: true, capPtsMult: rl.single ? rl.slots[0][2] || 1.5 : 1, capSalMult: rl.single ? rl.slots[0][3] || 1 : 1 }; lu.salary = lineupSalary(lu); lu.key = lineupKey(lu); return lu; }
  /* a lineup as small plain data for saving (ids and what was true when it was built) and back again */
  /* ------------------------------------------------------------------------------------ after the games: what it scored */
  /* The refresh grades finished games (data/dfs_results.json: every player's fantasy points under each site's rules).
     gradeLineup() adds them up for a saved lineup. A spot counts once its game is graded; a player with no stat line
     in a graded game scored nothing. This is the app's own count of points: it is never a contest result. */
  var RIX = { doc: null, ix: null };
  function resultIndex(results) { if (RIX.doc === results) return RIX.ix; var ix = { games: [], by: {}, name: {} };
    ((results && results.weeks) || []).forEach(function (w) {
      Object.keys(w.games || {}).forEach(function (g) { var v = w.games[g], m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v.kickoff_et || "");
        ix.games.push({ id: g, season: w.season, week: w.week, away: normTeam(v.away), home: normTeam(v.home), ms: m ? etToUtcMs(+m[1], +m[2], +m[3], +m[4], +m[5]) : null, graded: !!v.score, late: !!v.late }); });
      (w.players || []).forEach(function (r) { var n = normName(r[0]), t = normTeam(r[1]); ix.by[r[3] + "|" + (r[2] === "DST" ? "DST" : n) + "|" + t] = r;
        if (r[2] !== "DST") ix.name[r[3] + "|" + n] = (r[3] + "|" + n) in ix.name ? null : r; }); });
    RIX.doc = results; RIX.ix = ix; return ix; }
  /* the graded-results game a saved spot belongs to: his team, and a kickoff within a day and a half of the one the
     salary file gave (or, when the file had no time, the first such game in the eight days after the lineup was saved) */
  function resultGame(x, ix, savedMs) { var t = normTeam(x.team), best = null, gap = Infinity;
    ix.games.forEach(function (g) { if (g.ms === null || (g.away !== t && g.home !== t)) return; var d;
      if (x.startMs) { d = Math.abs(g.ms - x.startMs); if (d > 36 * 3600000) return; }
      else if (savedMs) { d = g.ms - savedMs; if (d < -24 * 3600000 || d > 8 * 86400000) return; d = Math.abs(d); }
      else return;
      if (d < gap) { gap = d; best = g; } });
    return best; }
  function gradeLineup(saved, results, site, capMult, opts) { opts = opts || {}; var ix = resultIndex(results), col = site === "fd" ? 5 : 4, savedMs = opts.savedAt ? Date.parse(opts.savedAt) : null,
      out = { rows: [], total: 0, counted: 0, pending: 0, unknown: 0, noStat: 0, late: 0, complete: false };
    (saved.slots || []).forEach(function (x) { var mult = x.captain ? (capMult || 1.5) : 1, g = resultGame(x, ix, savedMs), n = normName(x.name), r = null,
        row = { slot: x.slot, id: x.id, name: x.name, pos: x.pos, team: x.team, captain: !!x.captain, mult: mult, proj: x.proj === null || x.proj === undefined ? null : mult * x.proj, pts: null, state: "unknown" };
      if (g && !g.graded) row.state = "pending";
      else if (g) { r = ix.by[g.id + "|" + (x.pos === "DST" ? "DST" : n) + "|" + normTeam(x.team)] || (x.pos === "DST" ? null : ix.name[g.id + "|" + n]) || null;
        row.state = r ? "final" : "nostat"; row.pts = Math.round(mult * (r ? r[col] : 0) * 100) / 100; if (g.late) out.late++; }
      if (row.pts !== null) { out.total += row.pts; out.counted++; if (row.state === "nostat") out.noStat++; } else if (row.state === "pending") out.pending++; else out.unknown++;
      out.rows.push(row); });
    out.total = Math.round(out.total * 100) / 100; out.complete = out.counted > 0 && out.counted === out.rows.length; return out; }

  /* ---------------------------------------------------------------------------------------- learning from results
     Owner's item C. Three pieces; the rule was tested on 2021-2026 single-game history (research/learning_loop.py):
       1. the weekly check replays a few candidate settings on every archived single-game slate whose game is final,
          against the builder's own defaults, and scores every lineup with the real points;
       2. a change is PROPOSED only when it was better in 5 of the last 6 weeks AND the 90% range of those weeks pooled
          is above zero. In the test that rule took up the one large real improvement at 90% of weeks and the two
          harmful settings at 0%. The app never changes a setting by itself: the owner applies a proposal;
       3. a recorded winning lineup is a yardstick (its score against the best possible and against ours), never a
          source of settings: reading settings off recent winners was tested and would have made the builder worse.
     share / twoBacks / rbCaptain / dropRule are the measured levels in research/learning_loop_results.json. */
  var LEARN = { version: 1, weeks: 6, agree: 5, minObs: 8, z: 1.645, seeds: [11, 23, 37, 41], sims: 800, plan: ["aggressive", "aggressive", "aggressive", "balanced", "balanced"],
    contest: { kind: "tournament", field: 10000, fee: 5, maxPerUser: 20 }, games: 1538, share: 0.813, twoBacks: 0.158, rbCaptain: 0.285, dropRule: 0.123,
    candidates: [{ id: "twoBacks", label: "Allow two running backs from one team", now: "at most one running back per team", single: { oneRb: false } },
      { id: "noDstVsQb", label: "No defense beside the opposing quarterback at captain", now: "that pairing is allowed", single: { oneRb: true, noDstVsQb: true } },
      { id: "scriptSet", label: "A game-script set in place of the usual five", now: "the usual five (three aggressive, two balanced)", script: true }] };
  function r2(v) { return v === null || v === undefined || !isFinite(v) ? null : Math.round(v * 100) / 100; }
  function avgOf(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; }
  function weekSort(a, b) { var x = String(a).split("-"), y = String(b).split("-"); return (+x[0] - +y[0]) || (+x[1] - +y[1]); }
  // every game in the archive, with normalized team names and its final score once graded
  function archiveGames(arc) { var out = []; Object.keys((arc && arc.weeks) || {}).forEach(function (wk) { var G = arc.weeks[wk].games || {}; Object.keys(G).forEach(function (id) {
      var g = G[id], m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(g.kickoff_et || ""), h, t; if (!m) return;
      h = +m[4]; t = parseGame(g.away + "@" + g.home + " " + m[2] + "/" + m[3] + "/" + m[1] + " " + (h % 12 || 12) + ":" + m[5] + (h >= 12 ? "PM" : "AM") + " ET"); if (!t) return;
      out.push({ id: id, week: wk, away: t.away, home: t.home, key: t.key, ms: t.startMs, score: g.score && g.score.length === 2 ? g.score : null, late: !!g.late }); }); }); return out; }
  function archiveIndex(o) { var ix = {}; Object.keys(o || {}).forEach(function (k) { var v = o[k], key = (v[2] === "DST" ? "DST" : normName(v[0])) + "|" + normTeam(v[1]); if (!ix[key]) ix[key] = v; }); return ix; }
  /* One archived DraftKings single-game slate, rebuilt exactly as the page would read its salary file: the slate, the
     projection every player carried into the game, and what everyone then scored. null when it is not a single-game
     slate or its game is not in the archive. */
  function archiveSlate(arc, key, games) { var sl = arc && arc.slates && arc.slates[key], q = function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; };
    if (!sl || sl.site !== "dk" || sl.format !== "showdown" || !sl.games || sl.games.length !== 1 || !sl.players) return null;
    var t = parseGame(sl.games[0]), g = null, W, pix, rix, lines, rows = [], act = {}, played = 0; if (!t) return null;
    (games || archiveGames(arc)).forEach(function (x) { if (!g && x.away === t.away && x.home === t.home && Math.abs(x.ms - t.startMs) < 36 * 3600000) g = x; });
    if (!g) return null; W = arc.weeks[g.week]; pix = archiveIndex(W.players); rix = archiveIndex(W.results);
    lines = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"];
    sl.players.forEach(function (r, i) { var name = r[0], pos = r[1], team = r[2], id = String(100000 + i), k = (pos === "DST" ? "DST" : normName(name)) + "|" + normTeam(team), p = pix[k], a = rix[k];
      [["CPT", String(200000 + i), Math.round(r[3] * 1.5)], ["FLEX", id, r[3]]].forEach(function (x) { lines.push([pos, q(name + " (" + x[1] + ")"), q(name), x[1], x[0], x[2], q(sl.games[0]), team, 0, r[5] || ""].join(",")); });
      act[id] = a ? +a[4] || 0 : 0; if (a) played++; if (p && p[4] !== null && p[4] !== undefined) rows.push({ id: id, name: name, team: team, pos: pos, proj: p[4], floor: p[5], ceil: p[6], own: null }); });
    return { key: key, label: sl.label, week: g.week, start: sl.start_et || null, gameKey: t.key, away: t.away, home: t.home, score: g.score, final: !!g.score && played > 0, late: !!g.late,
      slate: readSalaryFile(lines.join("\n")), rows: rows, act: act }; }
  // every archived single-game slate (one per game), oldest first
  function archiveList(arc) { var games = archiveGames(arc), seen = {}, out = []; Object.keys((arc && arc.slates) || {}).forEach(function (k) { var a = archiveSlate(arc, k, games), id; if (!a) return; id = a.week + "|" + a.gameKey; if (seen[id]) return; seen[id] = 1; out.push(a); });
    return out.sort(function (a, b) { return (a.start || "") < (b.start || "") ? -1 : (a.start || "") > (b.start || "") ? 1 : 0; }); }
  function learnWeeks(arc) { var by = {}; archiveList(arc).forEach(function (a) { var w = (by[a.week] = by[a.week] || { week: a.week, slates: 0, final: 0 }); w.slates++; if (a.final) w.final++; }); return Object.keys(by).sort(weekSort).map(function (k) { return by[k]; }); }
  function realScore(lu, act) { return lu.slots.reduce(function (s, x) { return s + (x.captain ? lu.capPtsMult : 1) * (x.player ? act[x.player.id] || 0 : 0); }, 0); }
  function realizedScript(score) { if (!score) return null; var a = +score[0], h = +score[1]; return h - a >= 10 ? "home" : a - h >= 10 ? "away" : a + h >= 51 ? "shootout" : a + h <= 37 ? "low" : "close"; }
  /* The true best single-game lineup for given player values: every captain, and for each an exact search over the
     other five spots by salary in $100 steps (DraftKings salaries are multiples of $100). Value only. */
  function bestShowdown(P, val, cap, mult) { var U = 100, W = Math.floor(cap / U), teams = [], best = -Infinity; mult = mult || 1.5;
    P.forEach(function (p) { if (teams.indexOf(p.team) < 0) teams.push(p.team); });
    P.forEach(function (c, ci) { var cs = Math.round((c.cptSalary || c.salary * 1.5) / U); if (cs > W) return;
      var cm = 1 << Math.min(teams.indexOf(c.team), 1), dp = new Float64Array(6 * (W + 1) * 4).fill(-Infinity), at = function (k, w, m) { return (k * (W + 1) + w) * 4 + m; }, pi, p, sp, v, bit, k, w, m, cur, j, need;
      dp[at(0, cs, cm)] = mult * val[ci];
      for (pi = 0; pi < P.length; pi++) { if (pi === ci) continue; p = P[pi]; sp = Math.round(p.salary / U); v = val[pi]; bit = 1 << Math.min(teams.indexOf(p.team), 1);
        for (k = 4; k >= 0; k--) for (w = W - sp; w >= 0; w--) for (m = 1; m < 4; m++) { cur = dp[at(k, w, m)]; if (cur === -Infinity) continue; j = at(k + 1, w + sp, m | bit); if (cur + v > dp[j]) dp[j] = cur + v; } }
      need = teams.length > 1 ? 3 : cm; for (w = 0; w <= W; w++) if (dp[at(5, w, need)] > best) best = dp[at(5, w, need)]; });
    return best === -Infinity ? null : best; }
  /* One archived slate replayed: the usual five against each candidate, per seed, scored with the real points.
     -> { k, l, s: final score, top: best possible, b: [best of five, average lineup], c: { id: [best, average] },
          ours: the usual five of the first seed }   (averages over the seeds)  or null when it cannot be built. */
  async function replaySlate(as, model, opts, tick) { opts = opts || {}; tick = tick || function () { return Promise.resolve(); };
    var rl = rules("dk:showdown"), M = { dist: (model || {}).dist, corr: (model || {}).corr }, seeds = opts.seeds || LEARN.seeds, cands = opts.candidates || LEARN.candidates, si, ci, r, c, b,
      mk = function () { return buildPool(as.slate, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: { rows: as.rows } }); },
      sc = function (L) { var v = L.map(function (l) { return realScore(l, as.act); }); return [Math.max.apply(null, v), avgOf(v)]; },
      out = { k: as.key, l: as.label, s: as.score, top: null, b: [0, 0], c: {}, ours: null }, add = function (t, x) { t[0] += x[0] / seeds.length; t[1] += x[1] / seeds.length; };
    cands.forEach(function (x) { out.c[x.id] = [0, 0]; });
    for (si = 0; si < seeds.length; si++) { b = { rules: rl, contest: LEARN.contest, sims: opts.sims || LEARN.sims, seed: seeds[si] };
      r = await generate(mk(), M, Object.assign({}, b, { plan: LEARN.plan })); if (!r || r.error || !r.lineups || !r.lineups.length) return null; add(out.b, sc(r.lineups));
      if (si === 0) out.ours = r.lineups.map(function (l) { return { score: r2(realScore(l, as.act)), names: l.slots.map(function (x) { return (x.captain ? "C: " : "") + x.player.name; }) }; });
      await tick();
      for (ci = 0; ci < cands.length; ci++) { c = cands[ci];
        r = c.script ? await scriptBuild(mk(), M, b, LEARN.plan.length, { spread: as.slate.players[0].game }) : await generate(mk(), M, Object.assign({}, b, { plan: LEARN.plan, single: c.single }));
        if (!r || r.error || !r.lineups || !r.lineups.length) return null; add(out.c[c.id], sc(r.lineups)); await tick(); } }
    out.top = r2(bestShowdown(as.slate.players, as.slate.players.map(function (p) { return as.act[p.id] || 0; }), rl.cap, rl.slots[0][2] || 1.5));
    out.b = out.b.map(r2); Object.keys(out.c).forEach(function (k) { out.c[k] = out.c[k].map(r2); }); return out; }
  // the weekly check for one archive week: every finished single-game slate replayed
  async function weeklyCheck(arc, model, week, opts, progress, tick) { progress = progress || function () {}; tick = tick || function () { return Promise.resolve(); };
    var list = archiveList(arc).filter(function (a) { return a.week === week && a.final; }), out = { v: LEARN.version, week: week, n: 0, skipped: 0, slates: [] }, i, r;
    for (i = 0; i < list.length; i++) { progress(i / list.length, list[i].label); await tick(); r = await replaySlate(list[i], model, opts, tick); if (r) { delete r.ours; out.slates.push(r); } else out.skipped++; }
    out.n = out.slates.length; progress(1, ""); return out; }
  /* The rule. weeks: oldest first, each a list of per-slate differences (candidate minus today's setting).
     propose only when at least 6 weeks are on record, 5 of the last 6 were better on average, and the pooled 90% range
     of those 6 weeks (8 or more slates) is above zero. */
  function learnVerdict(weeks) { var last = weeks.slice(-LEARN.weeks), means = last.map(avgOf), better = means.filter(function (m) { return m !== null && m > 0; }).length, pool = [].concat.apply([], last), n = pool.length,
      mean = avgOf(pool), sd = n > 1 ? Math.sqrt(pool.reduce(function (s, x) { return s + (x - mean) * (x - mean); }, 0) / (n - 1)) : null, half = sd === null ? null : LEARN.z * sd / Math.sqrt(n),
      enough = weeks.length >= LEARN.weeks, agree = enough && better >= LEARN.agree, above = enough && n >= LEARN.minObs && half !== null && mean - half > 0;
    return { weeks: last.length, need: LEARN.weeks, better: better, agree: agree, n: n, mean: mean, lo: half === null ? null : mean - half, hi: half === null ? null : mean + half, above: above, propose: agree && above }; }
  // every candidate against the weeks on record ({ weeks: { "2026-12": weeklyCheck() result } }); the decision uses the best lineup of five
  function learnSummary(store) { var W = (store && store.weeks) || {}, keys = Object.keys(W).sort(weekSort);
    return LEARN.candidates.map(function (c) { var d = function (j) { return keys.map(function (k) { return (W[k].slates || []).filter(function (s) { return s.c && s.c[c.id] && s.b; }).map(function (s) { return s.c[c.id][j] - s.b[j]; }); }); }, best = d(0), avg = d(1);
      return { id: c.id, label: c.label, now: c.now, weeks: keys.map(function (k, i) { return { week: k, n: best[i].length, best: avgOf(best[i]), avg: avgOf(avg[i]) }; }), verdict: learnVerdict(best), average: learnVerdict(avg) }; }); }
  /* A recorded winning lineup against the best possible and against ours. picks: [{ id, captain }] with ids from the
     archived slate. ours: replaySlate().ours or null. Never used to set anything. */
  function winnerCompare(as, picks, ours) { var rl = rules("dk:showdown"), by = {}, cpt = null, flex = [], ids = {}, problems = [], mult = rl.slots[0][2] || 1.5, all, salary, score, teams = {}, rb = {}, top, os;
    as.slate.players.forEach(function (p) { by[p.id] = p; });
    (picks || []).forEach(function (x) { var p = by[x.id]; if (!p) { problems.push("A player is not on this slate."); return; } if (ids[p.id]) { problems.push(p.name + " is in the lineup twice."); return; } ids[p.id] = 1;
      if (x.captain) { if (cpt) problems.push("Only one captain."); else cpt = p; } else flex.push(p); });
    if (!cpt) problems.push("Pick the captain."); if (flex.length !== rl.slots.length - 1) problems.push("A single-game lineup is a captain and " + (rl.slots.length - 1) + " more players.");
    if (problems.length) return { ok: false, problems: problems };
    all = [cpt].concat(flex); salary = (cpt.cptSalary || Math.round(cpt.salary * 1.5)) + flex.reduce(function (s, p) { return s + p.salary; }, 0);
    all.forEach(function (p) { teams[p.team] = (teams[p.team] || 0) + 1; if (p.pos === "RB") rb[p.team] = (rb[p.team] || 0) + 1; });
    if (salary > rl.cap) problems.push("This lineup costs $" + salary.toLocaleString() + ", over the $" + rl.cap.toLocaleString() + " cap. Check the players.");
    if (Object.keys(teams).length < 2) problems.push("A single-game lineup needs a player from each team. Check the players.");
    if (problems.length) return { ok: false, problems: problems };
    score = mult * (as.act[cpt.id] || 0) + flex.reduce(function (s, p) { return s + (as.act[p.id] || 0); }, 0);
    top = bestShowdown(as.slate.players, as.slate.players.map(function (p) { return as.act[p.id] || 0; }), rl.cap, mult); os = (ours || []).map(function (o) { return o.score; });
    return { ok: true, score: r2(score), best: r2(top), shareOfBest: top > 0 ? score / top : null, salary: salary, left: rl.cap - salary, final: as.score, script: realizedScript(as.score),
      captain: { name: cpt.name, pos: cpt.pos, team: cpt.team }, split: teams[cpt.team] + "-" + (all.length - teams[cpt.team]),
      twoBacks: Object.keys(rb).some(function (t) { return rb[t] > 1; }), rbCaptain: cpt.pos === "RB", dstVsQbCaptain: cpt.pos === "QB" && flex.some(function (p) { return p.pos === "DST" && p.team !== cpt.team; }),
      qbWithCatcher: all.some(function (p) { return p.pos === "QB" && all.some(function (o) { return o.team === p.team && (o.pos === "WR" || o.pos === "TE"); }); }),
      ours: os.length ? { best: Math.max.apply(null, os), avg: r2(avgOf(os)), shareOfWinner: score > 0 ? Math.max.apply(null, os) / score : null, shareOfBest: top > 0 ? Math.max.apply(null, os) / top : null } : null }; }

  function pack(lu) { return { type: lu.type || null, salary: lu.salary, proj: lu.proj, floor: lu.floor, ceil: lu.ceil, sim: lu.sim || null, key: lu.key, stack: lu.stack ? lu.stack.label : null, script: lu.script ? (typeof lu.script === "string" ? lu.script : lu.script.map(function (x) { return x.label; }).join("; ")) : null, scriptProj: lu.scriptProj === undefined ? null : lu.scriptProj,
    slots: lu.slots.map(function (x) { var p = x.player; return { slot: x.slot, id: p.id, cptId: p.cptId || null, name: p.name, pos: p.pos, team: p.team, opp: p.opp, game: p.game, startMs: p.startMs || null, salary: x.captain ? (p.cptSalary || Math.round(p.salary * (lu.capSalMult || 1))) : p.salary, proj: p.proj, ceil: p.ceil, status: p.status || "", captain: !!x.captain, value: !!p.value }; }) }; }
  function unpack(saved, poolObj, rl) { var byId = {}; poolObj.players.forEach(function (p) { byId[p.id] = p; });
    var lu = { type: saved.type, capPtsMult: rl.single ? rl.slots[0][2] || 1.5 : 1, capSalMult: rl.single ? rl.slots[0][3] || 1 : 1, slots: saved.slots.map(function (x) { return { slot: x.slot, captain: x.captain, player: byId[x.id] || Object.assign({ gone: true, flags: [], proj: x.proj, ceil: x.ceil }, x) }; }), sim: saved.sim };
    lu.salary = lineupSalary(lu); lu.key = lineupKey(lu); lu.proj = 0; lu.slots.forEach(function (x) { lu.proj += (x.captain ? lu.capPtsMult : 1) * (x.player.proj || 0); }); lu.floor = saved.floor; lu.ceil = saved.ceil; lu.stack = stackOf(lu); if (saved.script) { lu.script = saved.script; lu.scriptProj = saved.scriptProj === undefined ? null : saved.scriptProj; } return lu; }


  /* Editing a built lineup by hand (Dec 7 2026, his ask). swapOptions: every player who could take spot i (right position,
     not already in the lineup, not listed out), with the salary left after the swap and whether it breaks a rule.
     swapPlayer: the lineup with that one player changed, or { error } naming every rule it breaks (cap, positions,
     team limit, games). The projection, salary, stack and ownership are worked out again; the simulated numbers from
     the build no longer apply, so they are dropped until the set is scored again (checkLineups). */
  function swapPlayer(lu, i, p, rl, poolObj) { if (!lu || !lu.slots[i] || !p) return { error: "Pick a spot and a player." };
    if (p.out) return { error: p.name + " is listed out." };
    var slots = lu.slots.map(function (x, k) { return k === i ? { slot: x.slot, captain: x.captain, player: p } : { slot: x.slot, captain: x.captain, player: x.player }; });
    var nl = { slots: slots, capPtsMult: lu.capPtsMult || (rl.single ? rl.slots[0][2] || 1.5 : 1), capSalMult: lu.capSalMult || (rl.single ? rl.slots[0][3] || 1 : 1), type: lu.type, tag: lu.tag };
    var probs = validateLineup(nl, rl); if (probs.length) return { error: probs.join(" ") };
    nl.salary = lineupSalary(nl); nl.key = lineupKey(nl); nl.proj = 0; nl.ceilSum = 0;
    slots.forEach(function (x) { var m = x.captain ? nl.capPtsMult : 1; nl.proj += m * (x.player.proj || 0); nl.ceilSum += m * (x.player.ceil === null || x.player.ceil === undefined ? (x.player.proj || 0) : x.player.ceil); });
    nl.stack = stackOf(nl); nl.sim = null; nl.floor = null; nl.ceil = null;
    nl.edited = (lu.edited || 0) + 1; nl.builtAs = lu.builtAs || (lu.spec ? lu.spec.label : lu.type || null); nl.swaps = (lu.swaps || []).concat([{ out: lu.slots[i].player.name, in: p.name, slot: lu.slots[i].slot }]);
    if (poolObj && poolObj.hasOwnership) nl.ownInfo = lineupOwn(nl, OWN_LIMIT);
    return nl; }
  function swapOptions(lu, i, rl, poolObj) { var x = lu.slots[i]; if (!x) return []; var inIt = {}, sal = lineupSalary(lu), cur = x.player, curSal = x.captain ? (cur.cptSalary || Math.round(cur.salary * (lu.capSalMult || 1))) : cur.salary, allow = rl.slots[i] ? rl.slots[i][1] : [];
    lu.slots.forEach(function (y) { inIt[y.player.id] = 1; });
    return poolObj.players.filter(function (p) { return !inIt[p.id] && !p.out && allow.indexOf(p.pos) >= 0; }).map(function (p) { var ps = x.captain ? (p.cptSalary || Math.round(p.salary * (lu.capSalMult || 1))) : p.salary, left = rl.cap - (sal - curSal + ps);
      return { player: p, salary: ps, left: left, fits: left >= 0, proj: p.proj === null || p.proj === undefined ? null : (x.captain ? lu.capPtsMult || 1.5 : 1) * p.proj }; })
      .sort(function (a, b) { return (b.fits - a.fits) || ((b.proj || 0) - (a.proj || 0)); }); }

  /* ------------------------------------------------------------------------------------------- your own lineups */
  /* Your own lineups as text: one per line ("Mahomes, Kelce, ..."), or DraftKings' own layout ("CPT Rams FLEX B. Corum ...",
     on one line or spread over several). Names may be full, "K. Walker III", a last name, a team name for its defense,
     or a site ID. On a single-game slate the captain is the name after CPT (or MVP), or else the first name.
     Returns { lineups: [{ text, players, cpt, lu, problems, noProj }], skipped } where lu is set only for a legal lineup. */
  function findPlayer(raw, players) { var s = String(raw || "").trim(), id = cellId(s), hit;
    if (id) { hit = players.filter(function (p) { return p.id === id || p.cptId === id; }); if (hit.length) return { player: hit[0], cpt: hit[0].cptId === id && hit[0].id !== id }; }
    s = s.replace(/\([^)]*\)/g, " ").replace(/\s+-\s+.*$/, "").replace(/[*]/g, "").trim(); if (!s) return { none: true };
    var n = normName(s), team = normTeam(s.replace(/\s*(dst|d\/st|def|defense|defence)$/i, "")), base = function (p) { return normName(p.name.replace(/\s*(dst|d\/st|def|defense)$/i, "")); };
    var dst = players.filter(function (p) { return p.pos === "DST" && (base(p) === normName(s.replace(/\s*(dst|d\/st|def|defense|defence)$/i, "")) || p.team === team || normName(p.name) === n); });
    if (dst.length === 1) return { player: dst[0] };
    var exact = players.filter(function (p) { return p.pos !== "DST" && normName(p.name) === n; }); if (exact.length === 1) return { player: exact[0] }; if (exact.length > 1) return { many: exact };
    var words = s.replace(/\./g, ". ").split(/\s+/).filter(Boolean), init = /^[a-z]\.?$/i.test(words[0]) ? words[0][0].toLowerCase() : null, rest = normName((init ? words.slice(1) : words).join(" ")), last = function (p) { return normName(p.name.split(/\s+/).slice(1).join(" ")); };
    var byLast = players.filter(function (p) { return p.pos !== "DST" && rest && (last(p) === rest || (!init && normName(p.name.split(/\s+/).slice(-1)[0]) === rest)); });
    if (init) byLast = byLast.filter(function (p) { return p.name[0].toLowerCase() === init; });
    if (byLast.length === 1) return { player: byLast[0] }; if (byLast.length > 1) return { many: byLast };
    var part = n.length >= 4 ? players.filter(function (p) { return normName(p.name).indexOf(n) >= 0; }) : [];
    if (part.length === 1) return { player: part[0] }; if (part.length > 1) return { many: part };
    return { none: true }; }
  var LABEL_RE = /(^|[\s,;|\t])(CPT|CAPTAIN|MVP|FLEX|UTIL|SUPERFLEX|QB|RB\d?|WR\d?|TE|DST|DEF|D\/ST|K)(?=[\s:]|$)/gi;
  function lineParts(line) { var out = [], pos = 0, label = null, m, push = function (txt, lab) { String(txt).split(/\s*[,;|\t]\s*|\s+\/\s+/).forEach(function (t, k) { t = t.replace(/^[\s:.-]+|[\s:-]+$/g, ""); if (t) out.push({ name: t, cpt: k === 0 && /^(CPT|CAPTAIN|MVP)$/i.test(lab || "") }); }); };
    LABEL_RE.lastIndex = 0; while ((m = LABEL_RE.exec(line))) { var at = m.index + m[1].length; push(line.slice(pos, at), label); label = m[2]; pos = at + m[2].length; }
    push(line.slice(pos), label); out.forEach(function (x) { var c = /^(?:\(c\)|c:|cpt:?)\s*(.+)$/i.exec(x.name) || /^(.+?)\s*\((?:c|cpt|captain)\)$/i.exec(x.name); if (c) { x.name = c[1]; x.cpt = true; } }); return out; }
  function readLineups(text, poolObj, rl) { var players = poolObj.players, size = rl.slots.length, out = { lineups: [], skipped: 0 }, cur = null;
    var close = function () { if (cur && cur.items.length) out.lineups.push(cur); cur = null; };
    String(text || "").split(/\r?\n/).forEach(function (line) { if (!line.trim()) { close(); return; }
      var parts = lineParts(line), items = [], bad = [];
      parts.forEach(function (x) { var f = findPlayer(x.name, players); if (f.player) items.push({ player: f.player, cpt: x.cpt || !!f.cpt, name: x.name }); else bad.push({ name: x.name, many: f.many || null }); });
      if (!items.length) { if (cur && cur.items.length) close(); out.skipped++; return; }
      if (cur && (cur.items.length + items.length > size || (items.some(function (x) { return x.cpt; }) && cur.items.some(function (x) { return x.cpt; })))) close();
      cur = cur || { lines: [], items: [], bad: [] }; cur.lines.push(line.trim()); cur.items = cur.items.concat(items); cur.bad = cur.bad.concat(bad);
      if (cur.items.length >= size && !cur.bad.length) close(); });
    close();
    out.lineups = out.lineups.map(function (b) { var problems = [], seen = {}, cpt = null, rest = [];
      b.bad.forEach(function (x) { problems.push(x.many ? "“" + x.name + "” could be " + x.many.slice(0, 3).map(function (p) { return p.name + " (" + p.pos + " " + p.team + ")"; }).join(" or ") + ": write more of the name." : "“" + x.name + "” is not a player in this slate."); });
      if (rl.single) { var c = b.items.filter(function (x) { return x.cpt; }); if (c.length > 1) problems.push("More than one captain."); cpt = (c[0] || b.items[0]).player; var used = false; b.items.forEach(function (x) { if (!used && x.player === cpt && (x.cpt || !c.length)) { used = true; return; } rest.push(x.player); }); }
      else rest = b.items.map(function (x) { return x.player; });
      rest.concat(cpt ? [cpt] : []).forEach(function (p) { if (seen[p.id] && !(rl.single && p === cpt && rest.indexOf(p) < 0)) problems.push(p.name + " is in the lineup twice."); seen[p.id] = 1; });
      var have = rest.length + (cpt ? 1 : 0); if (have !== size && !b.bad.length) problems.push("It has " + have + " player" + (have === 1 ? "" : "s") + "; this format needs " + size + ".");
      var lu = null; if (!problems.length) { lu = ownLineup(rest, cpt, rl); validateLineup(lu, rl).forEach(function (q) { problems.push(q); }); if (problems.length) lu = null; }
      var noProj = rest.concat(cpt ? [cpt] : []).filter(function (p) { return p.proj === null || p.proj === undefined; }).map(function (p) { return p.name; });
      return { text: b.lines.join(" "), players: rest, cpt: cpt, lu: lu, problems: problems, noProj: noProj }; });
    return out; }
  /* a lineup you made, in the builder's shape (players without a projection count as 0) */
  function ownLineup(players, cpt, rl) { var slots = toSlots(players, rl, cpt), lu = { slots: slots, capPtsMult: rl.single ? rl.slots[0][2] || 1.5 : 1, capSalMult: rl.single ? rl.slots[0][3] || 1 : 1, own: true };
    if (slots.some(function (x) { return !x.player; })) return lu;
    lu.salary = lineupSalary(lu); lu.key = lineupKey(lu); lu.proj = 0; slots.forEach(function (x) { lu.proj += (x.captain ? lu.capPtsMult : 1) * (x.player.proj || 0); }); return lu; }
  /* ------------------------------------------------------------------------------------------------ build styles
     Named starting points, each a set of three switches (the owner's choice, Dec 4 2026):
       ceiling: rank players by their best realistic game (85th percentile), not their average;
       spread:  a different captain (Showdown) or quarterback (Classic) in each lineup of the set;
       cstack:  Showdown: a receiver or tight end captain with his own quarterback in the flex; Classic: a quarterback
                with 2 of his pass catchers.
     With ceiling off, Safe aims at the cash line ("balanced"), the others at first place ("aggressive"). Nothing here
     uses ownership: the app has none unless a file with it is uploaded. */
  var STYLES = {
    safe: { label: "Safe", ceiling: false, spread: false, cstack: false, risk: 0.3, off: "balanced" },
    upside: { label: "Upside", ceiling: true, spread: true, cstack: false, risk: 0.6, off: "aggressive" },
    allin: { label: "All in", ceiling: true, spread: true, cstack: true, risk: 0.9, off: "aggressive" } };
  var STYLE_IDS = ["safe", "upside", "allin"], SWITCHES = ["ceiling", "spread", "cstack"];
  /* One spec per lineup. styles: a style id, or an array with one per lineup. adjust: { styleId: { ceiling, spread, cstack } }
     overrides a style's switches (only the ones given). Returns { specs, risk } for generate(). */
  function styleSpecs(styles, n, adjust) { adjust = adjust || {}; var list = [], i;
    for (i = 0; i < n; i++) list.push(Array.isArray(styles) ? styles[i] || styles[styles.length - 1] : styles);
    var specs = list.map(function (id) { var d = STYLES[id] ? id : "upside", base = STYLES[d], a = adjust[d] || {}, o = { style: d }, changed = false;
      SWITCHES.forEach(function (k) { o[k] = a[k] === undefined || a[k] === null ? base[k] : !!a[k]; if (o[k] !== base[k]) changed = true; });
      o.type = o.ceiling ? "ceiling" : base.off; o.label = base.label + (changed ? " (adjusted)" : ""); o.changed = changed; return o; });
    return { specs: specs, risk: Math.max.apply(null, specs.map(function (x) { return STYLES[x.style].risk; })) }; }
  /* Most lineups (1 to MAX_LINEUPS, Dec 6 2026) one build makes. Spread lineups give each one a different captain (Showdown) or
     quarterback (Classic), but only about SPREAD_POOL of them are worth building around on a slate, so past that many spread
     lineups each one may be used in a few: 1 for up to 10 (Showdown) or 8 (Classic), 2 for up to 20 or 16, and so on. */
  var MAX_LINEUPS = 150, SPREAD_POOL = { single: 10, classic: 8 };
  /* Up to 150 (Dec 21 2026, Derek's "build the max amount of lineups"; 150 is DraftKings' most entries per person in a contest).
     The choices offered for how many, and the most a contest allows: its own entry limit when it has one, else MAX_LINEUPS. */
  var LINEUP_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 125, 150];
  function maxLineups(contest) { var m = contest && +contest.maxPerUser; return m > 0 ? Math.min(MAX_LINEUPS, Math.floor(m)) : MAX_LINEUPS; }
  function spreadLimit(nSpread, single) { return Math.max(1, Math.ceil((nSpread || 0) / (single ? SPREAD_POOL.single : SPREAD_POOL.classic))); }
  /* The default mix for n lineups: about 2 in 5 Safe, 2 in 5 Upside, the rest All in (5 lineups: 2, 2, 1). */
  function styleMix(n) { var a = Math.round(n * 0.4), b = Math.round(n * 0.4), out = [], i; if (n === 1) return ["upside"]; if (n === 2) return ["safe", "upside"]; if (a + b >= n) b = Math.max(0, n - a - 1);
    for (i = 0; i < n; i++) out.push(i < a ? "safe" : i < a + b ? "upside" : "allin"); return out; }
  /* Why each player is in a lineup: his projection and ceiling (captain's at 1.5x) and his role in it. Plain facts from
     the lineup and the app's data; ownership only when it came from your file. */
  function lineupWhy(lu, rl, poolObj) { var spec = lu.spec || null, single = !!rl.single, ps = lu.slots.map(function (x) { return x.player; }), st = lu.stack || stackOf(lu), mult = lu.capPtsMult || 1.5;
    var elig = ((poolObj && poolObj.players) || ps).filter(function (p) { return p.proj !== null && p.proj !== undefined && !p.out; }), cl = function (p) { return p.ceil === null || p.ceil === undefined ? p.proj : p.ceil; };
    var rankOf = function (p, f) { var v = f(p), k = 1; elig.forEach(function (q) { if (q !== p && f(q) > v) k++; }); return k; }, ord = function (k) { return k + (k % 100 >= 11 && k % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][k % 10] || "th"); };
    var qbs = {}; ps.forEach(function (p) { if (p.pos === "QB") qbs[p.team] = p; });
    var rows = lu.slots.map(function (x, k) { var p = x.player, m = x.captain ? mult : 1, role = [], u = p.usage || {}, q = qbs[p.team], mates = ps.filter(function (y) { return y !== p && y.team === p.team && (y.pos === "WR" || y.pos === "TE"); });
      if (x.captain) { var by = spec && spec.ceiling ? "ceiling" : "projection", rk = rankOf(p, by === "ceiling" ? cl : function (z) { return z.proj; });
        role.push((rl.slots[0][0] === "MVP" ? "MVP" : "Captain") + ": scores 1.5x. " + (rk === 1 ? "Highest " : ord(rk) + "-highest ") + by + " of the " + elig.length + " players in this game" + (spec && spec.spread ? ", and no other lineup in this set has him as captain" : "") + ".");
        var cs = function (z) { return z.cptSalary || Math.round(z.salary * (lu.capSalMult || 1.5)); }, csal = elig.map(cs).sort(function (a, b) { return a - b; });
        if (rk > 5 && cs(p) <= csal[Math.floor(csal.length / 2)]) role.push("Cheap for a captain at $" + cs(p).toLocaleString() + ", which leaves room for the expensive players.");
        if ((p.pos === "WR" || p.pos === "TE") && q) role.push("Stacked with his quarterback " + q.name + ": a touchdown between them counts for both."); }
      else if (p.pos === "QB") { if (mates.length) role.push("Quarterback throwing to " + mates.map(function (y) { return y.name; }).join(" and ") + " in this lineup: their points rise and fall together.");
        else role.push("Quarterback with none of his own receivers in this lineup."); }
      else if ((p.pos === "WR" || p.pos === "TE") && q) role.push("Catches passes from " + q.name + ", who is also in this lineup.");
      else if (!single && st.qb && st.back.indexOf(p) >= 0) role.push("From the team facing " + st.qb.name + ": if that game turns into a shootout, both sides of this lineup score.");
      if (p.pos === "RB" && (u.proj_car !== undefined || u.proj_tgt !== undefined)) role.push("Running back: " + fmt1(u.proj_car) + " carries and " + fmt1(u.proj_tgt) + " targets projected.");
      else if ((p.pos === "WR" || p.pos === "TE") && u.proj_tgt !== undefined && !x.captain) role.push(fmt1(u.proj_tgt) + " targets projected.");
      if (p.pos === "DST") role.push("Defense" + (u.opp_implied !== undefined ? ": the other team is implied for " + u.opp_implied + " points." : "."));
      if (p.pos === "K") role.push("Kicker for " + p.team + ".");
      if (p.value) role.push("Value: ceiling " + fmt1(p.ceil) + " for $" + p.salary.toLocaleString() + ", which leaves salary for the rest.");
      if (!role.length) role.push("Fills the spot: " + fmt1((p.proj || 0) / (p.salary || 1) * 1000) + " projected points per $1,000.");
      if (p.own !== null && p.own !== undefined) role.push("In about " + Math.round(p.own * 100) + "% of lineups (your file).");
      if (p.status && /^q/i.test(p.status)) role.push("Questionable.");
      return { id: p.id, name: p.name, pos: p.pos, team: p.team, captain: !!x.captain, salary: x.captain ? p.cptSalary || Math.round(p.salary * (lu.capSalMult || 1.5)) : p.salary,
        proj: p.proj === null || p.proj === undefined ? null : p.proj * m, ceil: cl(p) === null || cl(p) === undefined ? null : cl(p) * m, role: role.join(" ") }; });
    var head = !spec ? null : spec.label + ": " + [spec.ceiling ? "players ranked by their best realistic game (ceiling), not their average" : spec.type === "balanced" ? "players ranked by their average, aiming to beat the cash line" : "players ranked by their average, aiming at first place",
      spec.spread ? (single ? "a captain no other lineup here uses" : "a quarterback no other lineup here uses") : null,
      spec.cstack ? (single ? "a receiver or tight end captain with his own quarterback" : "a quarterback with 2 of his pass catchers") : null].filter(Boolean).join("; ") + ".";
    return { head: head, players: rows }; }
  /* Plain notes on a lineup of yours: captain, running backs, stacks, players who are out or have no projection. */
  function lineupNotes(lu, rl, poolObj) { var notes = [], ps = lu.slots.map(function (x) { return x.player; }), teams = {}, sal = lu.salary || lineupSalary(lu);
    ps.forEach(function (p) { teams[p.team] = (teams[p.team] || 0) + 1; });
    ps.forEach(function (p) { if (p.out) notes.push({ tone: "bad", text: p.name + " is listed " + (p.status || "out") + "." }); else if (p.status && /^q/i.test(p.status)) notes.push({ tone: "warn", text: p.name + " is questionable." }); if (p.proj === null || p.proj === undefined) notes.push({ tone: "warn", text: p.name + " has no projection in the app, so it counts as 0 here." }); });
    if (rl.single) { var c = lu.slots[0].player, mult = lu.capPtsMult, best = null;
      lu.slots.slice(1).forEach(function (x) { var q = x.player, cs = function (p) { return p.cptSalary || Math.round(p.salary * (lu.capSalMult || 1.5)); }, ns = sal - cs(c) + c.salary - q.salary + cs(q), gain = (mult - 1) * ((q.proj || 0) - (c.proj || 0));
        if (ns <= rl.cap && gain > 0.5 && (!best || gain > best.gain)) best = { p: q, gain: gain, sal: ns }; });
      notes.push({ tone: "info", text: "Captain " + c.name + " (" + c.pos + ") projects " + fmt1((c.proj || 0) * mult) + " with the 1.5x." });
      if (best) notes.push({ tone: "warn", text: "Making " + best.p.name + " captain instead adds " + fmt1(best.gain) + " projected points and still fits ($" + best.sal.toLocaleString() + ")." });
      var rb = {}; ps.forEach(function (p) { if (p.pos === "RB") (rb[p.team] = rb[p.team] || []).push(p.name); });
      Object.keys(rb).forEach(function (t) { if (rb[t].length > 1) notes.push({ tone: "warn", text: "Two running backs from " + t + " (" + rb[t].join(", ") + ") share the same carries. In 979 past single-game lineups with two, the one-back version scored 1.2 more real points on average." }); });
      if (!ps.some(function (p) { return p.pos === "QB"; })) notes.push({ tone: "info", text: "No quarterback." });
      notes.push({ tone: "info", text: Object.keys(teams).map(function (t) { return teams[t] + " " + t; }).join(", ") + "." }); }
    else { var st = stackOf(lu); notes.push({ tone: st.qb && !st.pass.length ? "warn" : "info", text: st.qb ? (st.pass.length ? "Stack: " + st.label + "." : "No pass catcher with " + st.qb.name + ": the quarterback's points are not doubled up.") : "No quarterback." }); }
    if (rl.cap - sal >= 1500) notes.push({ tone: "info", text: "$" + (rl.cap - sal).toLocaleString() + " of salary left unused." });
    return notes; }
  /* Score your own lineups the way the builder scores its own: the same simulated slates, the same assumed field,
     next to the highest-projected lineup and (if given) the builder's lineups. Numbers are estimates for ranking. */
  async function checkLineups(poolObj, model, lus, settings, progress, tick) { settings = settings || {}; progress = progress || function () {}; tick = tick || function () { return Promise.resolve(); };
    var rl = settings.rules, contest = settings.contest || { kind: "tournament", field: 10000 }, compare = (settings.compare || []).filter(function (l) { return l && l.slots; }).map(function (l) { return Object.assign({}, l); }), seed = settings.seed || 20261203, nR = settings.sims || 1500, t0 = Date.now();
    if (!lus.length) return { error: "No complete lineup to check." };
    var temp = [], keep = {}; lus.concat(compare).forEach(function (l) { l.slots.forEach(function (x) { var p = x.player; keep[p.id] = 1; if ((p.proj === null || p.proj === undefined || !p.curve) && temp.indexOf(p) < 0) temp.push(p); }); });
    var saved = temp.map(function (p) { return [p.proj, p.curve, p.floor, p.ceil]; }); temp.forEach(function (p) { p.proj = 0; p.curve = PROBS.map(function () { return 0; }); p.floor = 0; p.ceil = 0; });
    try {
      progress(0.1, "Building the assumed field"); await tick();
      var P = poolObj.players.filter(function (p) { return p.proj !== null && p.curve && !p.out && p.proj > 0; }); P.forEach(function (p, i) { p._v = i; });
      var val = new Float64Array(P.length), r = rng(seed + 99), field = await assumedField(poolObj, P, rl, settings, r, val, tick);
      for (var i = 0; i < P.length; i++) val[i] = P[i].proj;
      var outEx = {}; poolObj.players.forEach(function (p) { if (p.out) outEx[p.id] = 1; });
      var bestRes = solve(P, val, rl, { locked: [], exclude: outEx, sg: rl.single ? { oneRb: true } : null }), best = bestRes.error ? null : mkLineup(bestRes, rl);
      if (field.length < 30 && best) field.push(best);
      progress(0.5, "Simulating " + nR + " slates"); await tick();
      var all = lus.concat(compare).concat(best ? [best] : []), paid = paidShare(contest), tail = topSlice(contest), ev = evaluate(all, field, simulate(poolObj.players, model, nR, seed + 2, keep), paid, tail, {});
      all.forEach(function (l, j) { l.sim = ev.metrics[j]; l.floor = l.sim.p15; l.ceil = l.sim.p85; l.stack = stackOf(l); });
      var setOf = function (from, to) { var top = 0, cash = 0, s, k; if (to <= from) return null; for (s = 0; s < nR; s++) { var t1 = 0, c1 = 0; for (k = from; k < to; k++) { if (ev.hits[k][s]) t1 = 1; if (ev.cashes[k][s]) c1 = 1; } top += t1; cash += c1; } return { anyTop: top / nR, anyCash: cash / nR, proj: avgOf(all.slice(from, to).map(function (l) { return l.proj; })), n: to - from }; };
      var ov = overlap(lus), pairs = [], a, b; for (a = 0; a < lus.length; a++) for (b = a + 1; b < lus.length; b++) pairs.push(ov[a][b]);
      progress(1, "Done");
      return { lineups: lus.map(function (l) { return { lu: l, notes: lineupNotes(l, rl, poolObj) }; }), best: best, compare: compare, set: setOf(0, lus.length), compareSet: setOf(lus.length, lus.length + compare.length),
        exposure: exposure(lus), overlap: ov, avgShared: pairs.length ? avgOf(pairs) : null, maxShared: pairs.length ? Math.max.apply(null, pairs) : null, tail: tail, paid: paid, field: field.length, sims: nR, ms: Date.now() - t0 };
    } finally { temp.forEach(function (p, k) { p.proj = saved[k][0]; p.curve = saved[k][1]; p.floor = saved[k][2]; p.ceil = saved[k][3]; }); } }


  /* ------------------------------------------------------------------------------------- tonight: all your contests
     (Dec 7 2026, Derek's "All five"). What was done by hand in chat that day, as one plan: his contests on one slate,
     a risk level per contest from its field and payout shape, one lineup per single-entry contest (buildForContests),
     several game-script lineups for a multi-entry contest (gppBuild), a checklist of players to confirm before lock. */

  /* How bold a contest's lineup should be, from its field size and how top-heavy its prizes are. Uses the payout table
     when one was read; otherwise "$20K to 1st" in the name over the prize pool; otherwise the field size alone. */
  function contestRisk(c) { c = c || {}; var N = +c.field || 0, pool = +c.prizes || 0, first = null, src = "none", paid = paidShare(c), m;
    if (c.table && c.table.length) { var tot = 0; c.table.forEach(function (r) { tot += (r[1] - r[0] + 1) * r[2]; }); first = c.table[0][2]; pool = pool || tot; src = "table"; }
    else if ((m = /\$\s*([\d.,]+)\s*(K|M)?\s*to\s*1st/i.exec(String(c.name || "")))) { first = +m[1].replace(/,/g, "") * (/k/i.test(m[2] || "") ? 1000 : /m/i.test(m[2] || "") ? 1e6 : 1); src = "name"; }
    var share = first && pool ? first / pool : null, lvl, why = [];
    if (isCash(c)) { lvl = "safer"; why.push("a cash game: about half the field is paid"); }
    else if (share !== null && share <= 0.11) { lvl = "safer"; why.push("first place is only " + Math.round(100 * share) + "% of the prizes, so the payout is flat"); }
    else if (N >= 20000 || (share !== null && share >= 0.2 && N >= 1000)) { lvl = "bold"; why.push(share !== null ? "first place is " + Math.round(100 * share) + "% of the prizes" : "a very big field"); }
    else if (share === null && N < 3000) { lvl = "balanced"; }
    else lvl = share !== null && share >= 0.15 ? "bold" : "balanced";
    if (N) why.unshift(N.toLocaleString("en-US") + " entries");
    if (src === "table") why.push("top " + Math.max(1, Math.round(100 * paid)) + "% paid");
    else if (share === null && !isCash(c)) why.push("payout not read, so a typical tournament payout is assumed");
    return { level: lvl, label: lvl === "safer" ? "Safer" : lvl === "bold" ? "Bold" : "Balanced", why: why.join(", "), firstShare: share, src: src }; }

  /* The story lineups for one Showdown game, from each team's roles (scriptRoles): who can be captain, who is locked in,
     who is left out, and which script lifts are applied. fav = the team the line (or the projections) favour. */
  function gppTemplates(poolObj, opts) { opts = opts || {}; var role = scriptRoles(poolObj.players), games = {}, by = {};
    poolObj.players.forEach(function (p) { if (p.game) games[p.game] = 1; if (role[p.id] && p.proj !== null && !p.out) by[p.team + ":" + role[p.id]] = by[p.team + ":" + role[p.id]] || p; });
    var g = Object.keys(games)[0]; if (!g || Object.keys(games).length > 1) return [];
    var t = g.split("@"), away = t[0], home = t[1], odds = opts.odds || null, fav;
    if (odds && isFinite(odds.home) && isFinite(odds.away) && odds.home !== odds.away) fav = odds.home > odds.away ? home : away;
    else { var sum = {}; poolObj.players.forEach(function (p) { if (p.proj) sum[p.team] = (sum[p.team] || 0) + p.proj; }); fav = (sum[home] || 0) >= (sum[away] || 0) ? home : away; }
    var dog = fav === home ? away : home, R = function (T, r) { return by[T + ":" + r] || null; }, ids = function (a) { return a.filter(Boolean).map(function (p) { return p.id; }); };
    var catchers = function (T) { return ids([R(T, "QB1"), R(T, "WR1"), R(T, "WR2"), R(T, "WR3"), R(T, "TE1")]); };
    var pass = function (T, O) { return { id: "pass" + T, label: T + " passing shootout", script: "shootout", game: g, cpt: ids([R(T, "WR1"), R(T, "WR2"), R(T, "TE1"), R(T, "WR3"), R(T, "QB1")]), locks: ids([R(T, "QB1")]),
      exclude: ids([R(home, "DST"), R(away, "DST"), R(home, "K"), R(away, "K")]), need: catchers(O), needLabel: "a " + O + " passer or pass catcher" }; };
    var ctrl = function (T, O) { return { id: "ctrl" + T, label: T + " controls the game", script: T === home ? "home" : "away", game: g, cpt: ids([R(T, "RB1"), R(T, "WR1"), R(T, "QB1"), R(T, "DST"), R(T, "WR2")]), locks: ids([R(T, "DST")]),
      exclude: ids([R(O, "DST"), R(O, "QB1")]), need: [], needLabel: "" }; };
    var low = { id: "low", label: "Close, low-scoring game", script: "low", game: g, cpt: ids([R(fav, "K"), R(dog, "K"), R(fav, "DST"), R(dog, "DST")]), locks: ids([R(fav, "DST")]), exclude: ids([R(home, "QB1"), R(away, "QB1")]), need: [], needLabel: "" };
    return [pass(fav, dog), pass(dog, fav), ctrl(fav, dog), ctrl(dog, fav), low].map(function (x) { x.cpt = x.cpt.filter(function (id, i, a) { return a.indexOf(id) === i; }); return x; }); }

  /* The most-picked captains, without an ownership file: the highest projections (on 24 past Showdowns, the two most
     popular captains were among the three highest projections in most games). With ownership, the highest captain ownership. */
  function chalkCaptains(poolObj, n) { var P = poolObj.players.filter(function (p) { return p.proj !== null && !p.out; });
    var own = poolObj.hasOwnership ? function (p) { return +(p.cptOwn || p.own || 0); } : function (p) { return p.proj; };
    return P.sort(function (a, b) { return own(b) - own(a); }).slice(0, n || 2).map(function (p) { return p.id; }); }

  /* Several lineups for one multi-entry tournament, each built for one game script with its own captain.
     opts: { n, scripts: [template ids], avoid: [captain ids], leave: salary left unused, maxShared, maxExp, odds } */
  var GPP = { n: 5, leave: 500, shared: 3, expShare: 0.6, perCpt: 2, keep: 12, beam: 300, sims: 600, judge: 4000 };
  async function gppBuild(poolObj, model, base, contest, opts, progress, tick) { opts = opts || {}; progress = progress || function () {}; tick = tick || function () { return Promise.resolve(); };
    var rl = base.rules, t0 = Date.now(), warn = []; if (!rl || !rl.single) return { error: "Game-script plans are for single-game (Showdown) slates." };
    var T = gppTemplates(poolObj, { odds: opts.odds }); if (!T.length) return { error: "No game found on this slate." };
    var want = opts.scripts && opts.scripts.length ? T.filter(function (x) { return opts.scripts.indexOf(x.id) >= 0; }) : T; if (!want.length) return { error: "Pick at least one game script." };
    var n = Math.max(1, Math.min(+opts.n || GPP.n, MAX_LINEUPS, +contest.maxPerUser || MAX_LINEUPS)), avoid = {}, leave = Math.max(0, +opts.leave || 0), lim = opts.maxShared || GPP.shared;
    var maxExp = opts.maxExp || Math.max(2, Math.ceil(GPP.expShare * n)); (opts.avoid || []).forEach(function (id) { avoid[id] = 1; });
    var LIMg = limitsFor(opts.limits || base.limits, n), capG = function (id) { return limitOf(LIMg, id); }, baseX = Object.assign({}, base.exclude || {});
    Object.keys(LIMg.by).forEach(function (id) { if (LIMg.by[id].cpt === 0 || LIMg.by[id].max === 0) avoid[id] = 1; if (LIMg.by[id].max === 0) baseX[id] = 1; });
    var limIn = LIMg.max < n ? { pct: LIMg.max / n } : undefined, keepN = LIMg.any ? 2 * GPP.keep : GPP.keep;
    base = Object.assign({}, base, { limits: limIn, exclude: baseX });
    var rlB = Object.assign({}, rl, { cap: rl.cap - leave }), byId = {}; poolObj.players.forEach(function (p) { byId[p.id] = p; });
    var slots = []; for (var i = 0; i < n; i++) slots.push(want[i % want.length]);
    var per = {}, done = 0, steps = want.reduce(function (s, x) { return s + Math.min(x.cpt.filter(function (id) { return !avoid[id]; }).length, Math.ceil(n / want.length) + 2); }, 0) || 1;
    for (var w = 0; w < want.length; w++) { var tp = want[w], sp = applyScripts(poolObj, model, { [tp.game]: tp.script }), C = [], seen = {}, need = Math.ceil(n / want.length) + 2;
      var caps = tp.cpt.filter(function (id) { return !avoid[id] && byId[id] && !byId[id].out; }).slice(0, need);
      for (var ci = 0; ci < caps.length; ci++) { var cp = caps[ci], ex = Object.assign({}, base.exclude || {}); tp.exclude.forEach(function (id) { if (id !== cp) ex[id] = 1; });
        progress(0.85 * done / steps, "Building: " + tp.label + ", " + byId[cp].name + " captain"); done++; await tick();
        for (var sd = 0; sd < GPP.perCpt; sd++) { var r = await generate(sp, model, Object.assign({}, base, { rules: rlB, contest: contest, locks: [cp].concat(tp.locks.filter(function (id) { return id !== cp; })), cptLock: cp, exclude: ex, existing: [], sims: GPP.sims, seed: 3 + 14 * sd + 31 * w, specs: [{ type: "aggressive" }, { type: "ceiling" }, { type: "aggressive" }], plan: undefined, maxShared: 4 }));
          if (r.error) continue;
          r.lineups.forEach(function (l) { if (l.slots[0].player.id !== cp || seen[l.key]) return; var pl = l.slots.map(function (x) { return x.player.id; });
            if (tp.need.length && !tp.need.some(function (id) { return pl.indexOf(id) >= 0; })) return; seen[l.key] = 1;
            C.push({ l: l, ids: pl, cpt: cp, sp: l.proj, tp: tp }); }); } }
      per[tp.id] = C.sort(function (a, b) { return b.sp - a.sp; }).slice(0, keepN);
      if (!per[tp.id].length) warn.push("No lineup fit " + tp.label + (tp.needLabel ? " with " + tp.needLabel : "") + "."); }
    progress(0.87, "Picking lineups that differ"); await tick();
    // beam search over the slots: distinct captains, at most lim shared players, nobody in more than maxExp lineups, best scripted projections
    var shared = function (a, b) { var c = 0; for (var k = 0; k < a.length; k++) if (b.indexOf(a[k]) >= 0) c++; return c; };
    var search = function (lim, maxExp) { var beam = [{ pick: [], v: 0, exp: {} }];
    for (var s = 0; s < slots.length; s++) { var opt = per[slots[s].id] || [], next = [];
      beam.forEach(function (b) { var any = false; opt.forEach(function (o) { if (b.pick.some(function (q) { return q.cpt === o.cpt || q.l.key === o.l.key || shared(q.ids, o.ids) > lim; })) return;
          if (o.ids.some(function (id) { return (b.exp[id] || 0) >= maxExp || (b.exp[id] || 0) >= capG(id); })) return; var e = Object.assign({}, b.exp); o.ids.forEach(function (id) { e[id] = (e[id] || 0) + 1; }); any = true;
          next.push({ pick: b.pick.concat([o]), v: b.v + o.sp, exp: e }); });
        if (!any) next.push({ pick: b.pick, v: b.v - 1000, exp: b.exp, miss: (b.miss || 0) + 1 }); });
      beam = next.sort(function (a, b) { return b.v - a.v; }).slice(0, GPP.beam); }
      return beam[0]; };
    // too few: loosen the shared-player limit (and the most lineups one player is in) by one before settling for fewer
    var best = search(lim, maxExp), loose = false; if (best && best.pick.length < n) { var b2 = search(lim + 1, maxExp + 1); if (b2 && b2.pick.length > best.pick.length) { best = b2; loose = true; } }
    if (!best || !best.pick.length) return { error: "No set of different lineups could be built for these scripts" + (LIMg.any ? " within your player limits." : "."), warnings: warn };
    if (loose) warn.push("To get " + best.pick.length + " different lineups, up to " + (lim + 1) + " shared players were allowed.");
    if (best.pick.length < n) warn.push("Only " + best.pick.length + " of " + n + " lineups could be built with different captains and at most " + (loose ? lim + 1 : lim) + " shared players" + (LIMg.any ? " within your player limits" : "") + ".");
    var L = best.pick.map(function (o) { var l = ownLineup(o.l.slots.slice(1).map(function (x) { return byId[x.player.id]; }), byId[o.cpt], rl); l.type = "script"; l.script = [{ game: o.tp.game, id: o.tp.script, label: o.tp.label }]; l.scriptId = o.tp.id; l.scriptProj = o.sp; l.leftOver = rl.cap - l.salary; return l; })
      .filter(function (l) { var v = validateLineup(l, rl); if (v.length) warn.push("A lineup was dropped: " + v[0]); return !v.length; });
    progress(0.9, "Testing the set on simulated slates"); await tick();
    var chk = await checkLineups(poolObj, model, L, { rules: rl, contest: contest, sims: opts.judgeSims || GPP.judge, seed: 31, useOwnership: poolObj.hasOwnership }, function () {}, tick);
    if (chk.error) return chk;
    progress(1, "Done");
    return { lineups: L, set: chk.set, warnings: warn, avoid: Object.keys(avoid), leave: leave, maxShared: chk.maxShared, maxExp: maxExp, limits: LIMg.any ? { text: limitsText(LIMg, Object.keys(byId).reduce(function (o, id) { o[id] = byId[id].name; return o; }, {})) } : null, exposure: chk.exposure, templates: want.map(function (x) { return { id: x.id, label: x.label }; }), sims: chk.sims, ms: Date.now() - t0 }; }

  /* Bolder or safer for one contest's lineup in a buildForContests result: the candidate with the next higher ceiling
     (bolder) or floor (safer) that still keeps a different captain and the shared limit with the other contests' lineups. */
  function shiftPick(res, j, dir, rl) { var A = res && res.multi && res.multi.alt; if (!A) return { error: "Rebuild to change this lineup." };
    var cur = A.idx[j], shared = function (a, b) { var ids = {}, c = 0; a.slots.forEach(function (x) { ids[x.player.id] = 1; }); b.slots.forEach(function (x) { if (ids[x.player.id]) c++; }); return c; };
    var lead = function (l) { return rl.single ? l.slots[0].player.id : (l.stack && l.stack.qb ? l.stack.qb.id : null); }, best = -1, bv = -Infinity, used = A.lim, most = A.lim + (rl.single ? 2 : 3);
    // a different captain (quarterback) from his other lineups always; the shared-player limit loosens one player at a time, up to two (three) past the plan's
    for (var lim = A.lim; lim <= most && best < 0; lim++) { used = lim;
      for (var a = 0; a < A.cands.length; a++) { if (A.idx.indexOf(a) >= 0) continue; var L = A.cands[a], ok = true;
        for (var k = 0; k < A.idx.length && ok; k++) { if (k === j) continue; var B = A.cands[A.idx[k]]; if (shared(L, B) > lim || (lead(L) && lead(L) === lead(B))) ok = false; }
        if (!ok) continue;
        if (dir === "bold" ? !(A.p85[a] > A.p85[cur]) : !(A.p15[a] > A.p15[cur])) continue;
        var v = dir === "bold" ? A.top[a][j] : A.back[a][j]; if (v > bv) { bv = v; best = a; } } }
    if (best < 0) return { error: dir === "bold" ? "No bolder lineup left that stays apart from your other contests." : "No safer lineup left that stays apart from your other contests." };
    A.idx[j] = best; var l = Object.assign({}, A.cands[best]); var ty = l.type || (l.spec && l.spec.type); delete l.spec; delete l.style; l.type = ty;
    l.forContest = Object.assign({}, res.lineups[j].forContest, { back: A.back[best][j], top1: A.top[best][j] }); l.shifted = dir; return { lineup: l, shared: used > A.lim ? used : null }; }

  /* Players in tonight's lineups to confirm before lock: questionable or doubtful, back from missed games, or flagged.
     NFL teams name their inactive players 90 minutes before kickoff. */
  function checkList(lineups, poolObj) { var seen = {}, out = [], byId = {}; poolObj.players.forEach(function (p) { byId[p.id] = p; });
    lineups.forEach(function (l, li) { l.slots.forEach(function (x) { var p = byId[x.player.id] || x.player, why = [];
      if (/^(Q|QUESTIONABLE|D|DOUBTFUL|GTD)$/i.test(String(p.status || "")) || p.q) why.push("questionable");
      if (p.miss && !p.out) why.push("back from " + p.miss.n + " missed game" + (p.miss.n > 1 ? "s" : ""));
      (p.flags || []).forEach(function (f) { if (/limited|injur|did not practice|DNP|hamstring|ankle|knee|hip|concussion/i.test(f) && why.indexOf("injury note") < 0) why.push("injury note"); if (/role shrinking/i.test(f)) why.push("role shrinking"); });
      if (p.proj !== null && p.proj !== undefined && p.proj < 4 && p.pos !== "DST" && p.pos !== "K") why.push("cheap backup whose role can vanish");
      if (!why.length) return; if (!seen[p.id]) { seen[p.id] = { id: p.id, name: p.name, team: p.team, why: why.join(", "), lineups: [], startMs: p.startMs || null }; out.push(seen[p.id]); }
      if (seen[p.id].lineups.indexOf(li) < 0) seen[p.id].lineups.push(li); }); });
    // left out by the missed-games rule (20% of these players played anyway, Emanuel Wilson on Dec 7 among them): check the inactive list
    poolObj.players.forEach(function (p) { if (seen[p.id] || p.outBy !== "missed" || !p.miss) return; var usual = p.miss.avg !== null && p.miss.avg !== undefined ? +p.miss.avg : +p.proj || 0;
      if (usual < MISSED.flagAvg) return; seen[p.id] = { id: p.id, name: p.name, team: p.team, why: "left out: hasn't played since Week " + p.miss.last + " and isn't on the injury report; if he's not on the inactive list, add him back", lineups: [], startMs: p.startMs || null, leftOut: true }; out.push(seen[p.id]); });
    var start = null; poolObj.players.forEach(function (p) { if (p.startMs && (!start || p.startMs < start)) start = p.startMs; });
    return { players: out, confirmAt: start ? start - 90 * 60000 : null, lockAt: start }; }

  /* Contest rows read from a screenshot or an entries file, matched to the imported lobby list by fee and name. */
  function matchContests(rows, list) { var words = function (s) { return String(s || "").toLowerCase().replace(/\(.*?\)|\[.*?\]|nfl|showdown|\$/g, " ").split(/[^a-z0-9.]+/).filter(function (w) { return w.length > 1; }); };
    return rows.map(function (r) { if (r.id) { var hit = list.find(function (c) { return String(c.id) === String(r.id); }); if (hit) return { row: r, contest: hit }; }
      var w = words(r.name), best = null, bv = 0; list.forEach(function (c) { if (r.fee != null && Math.abs((+c.fee || 0) - (+r.fee || 0)) > 0.01) return; var cw = words(c.name), sc = 0;
        w.forEach(function (x) { if (cw.indexOf(x) >= 0) sc++; }); if (r.field && c.field && Math.abs(c.field - r.field) / c.field < 0.02) sc += 2; if (sc > bv) { bv = sc; best = c; } });
      return { row: r, contest: bv >= 2 ? best : null }; }); }

  var api = { RULES: RULES, SCORING: SCORING, PROBS: PROBS, rules: rules, normName: normName, normTeam: normTeam, points: points, pOver: pOver, PROPS: PROPS, HIDDEN: HIDDEN, hiddenValue: hiddenValue, hiddenTier: hiddenTier, propsIndex: propsIndex, propBlend: propBlend, meanFromLine: meanFromLine, devigOver: devigOver, outcomeCurve: outcomeCurve, atProb: atProb, pctiles: pctiles, PCT_CHECK: PCT_CHECK, parseCsv: parseCsv, parseGame: parseGame,
    readSalaryFile: readSalaryFile, readEntriesFile: readEntriesFile, readProjectionFile: readProjectionFile, cellId: cellId, buildPool: buildPool, simulate: simulate, solve: solve, toSlots: toSlots, validateLineup: validateLineup,
    payoutCurve: payoutCurve, paidShare: paidShare, houseCut: houseCut, isCash: isCash, feeIn: feeIn, bandPayouts: bandPayouts, contestFit: contestFit, MISSED: MISSED, autoSetups: autoSetups, autoBuild: autoBuild, buildForContests: buildForContests, lowScoreLineup: lowScoreLineup, LOW: LOW, MULTI: MULTI, contestRisk: contestRisk, gppTemplates: gppTemplates, chalkCaptains: chalkCaptains, GPP: GPP, gppBuild: gppBuild, shiftPick: shiftPick, checkList: checkList, matchContests: matchContests, STACK_REPLAY: STACK_REPLAY, BACK: BACK, DIVERSITY: DIVERSITY, scoreRuleOn: scoreRuleOn, scoreRuleFits: scoreRuleFits, STACK_MEASURED: STACK_MEASURED, topTotalGames: topTotalGames, OWN_LIMIT: OWN_LIMIT, leverageOf: leverageOf, ownLimitInfo: ownLimitInfo, lineupOwn: lineupOwn, swapPlayer: swapPlayer, swapOptions: swapOptions, SCRIPT_LIFT: SCRIPT_LIFT, SCRIPT_LINE: SCRIPT_LINE, SCRIPT_IDS: SCRIPT_IDS, scriptRoles: scriptRoles, scriptSide: scriptSide, scriptLabel: scriptLabel, scriptOdds: scriptOdds, applyScripts: applyScripts, scriptBuild: scriptBuild, topSlice: topSlice, INJ: INJ, WIND: WIND, LEARN: LEARN, archiveGames: archiveGames, archiveSlate: archiveSlate, archiveList: archiveList, learnWeeks: learnWeeks, realScore: realScore, realizedScript: realizedScript, bestShowdown: bestShowdown, replaySlate: replaySlate, weeklyCheck: weeklyCheck, learnVerdict: learnVerdict, learnSummary: learnSummary, winnerCompare: winnerCompare, parsePayoutTable: parsePayoutTable, generate: generate, exposure: exposure, overlap: overlap, teamExposure: teamExposure, entryRoom: entryRoom, explain: explain, stackOf: stackOf,
    lateSwap: lateSwap, limitsFor: limitsFor, limitOf: limitOf, cptLimitOf: cptLimitOf, limitsText: limitsText, zeroLimits: zeroLimits, alerts: alerts, exportUpload: exportUpload, exportEntries: exportEntries, entryLineup: entryLineup, findPlayer: findPlayer, readLineups: readLineups, ownLineup: ownLineup, lineupNotes: lineupNotes, lineupWhy: lineupWhy, STYLES: STYLES, STYLE_IDS: STYLE_IDS, styleSpecs: styleSpecs, styleMix: styleMix, spreadLimit: spreadLimit, MAX_LINEUPS: MAX_LINEUPS, SPREAD_POOL: SPREAD_POOL, LINEUP_COUNTS: LINEUP_COUNTS, maxLineups: maxLineups, squashWarnings: squashWarnings, checkLineups: checkLineups, gradeLineup: gradeLineup, pack: pack, unpack: unpack, lineupSalary: lineupSalary, lineupKey: lineupKey, mkLineup: mkLineup, phi: phi };
  if (typeof module !== "undefined") module.exports = api; else root.DFS = api;
  Object.assign(api, { lateSwapSet: lateSwapSet, chaseMix: chaseMix, scoresSoFar: scoresSoFar, AUTO_TRIAL: AUTO_TRIAL });   // late swap for a whole set (Dec 7 2026)
})(this);
