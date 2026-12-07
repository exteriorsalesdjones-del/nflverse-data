/* Results tracker (Dec 7 2026, new file on top of Version 232 + the queued line-moves, exposure and late-swap entries).
   Derek's "results tracker": every DFS lineup saved in the app is graded with real points and, where his DraftKings
   contest history is read in, with what each entry paid. Each saved lineup also records the build settings that were on
   when it was saved, so the tracker can show, setting by setting, how the lineups built with it did against the ones
   built without it. Pure functions only (no page code), so they run in node tests. Nothing is sent anywhere. */
(function (root) {
  "use strict";

  // ------------------------------------------------------------------ small helpers
  var num = function (v) { if (v === null || v === undefined) return null; var s = String(v).replace(/[$,\s]/g, ""); if (s === "" || s === "-") return null; var x = +s; return isFinite(x) ? x : null; };
  var r2 = function (x) { return x === null || x === undefined ? null : Math.round(x * 100) / 100; };
  var TEAM = { LAR: "LA", JAC: "JAX", WSH: "WAS", WFT: "WAS" };
  var team = function (t) { t = String(t || "").toUpperCase(); return TEAM[t] || t; };
  var SMALL = 20;   // fewer lineups than this on either side of a comparison: shown, marked small

  // CSV with quoted fields (DraftKings writes quotes around names with commas)
  function csvRows(text) {
    var rows = [], row = [], f = "", q = false, s = String(text || "").replace(/^﻿/, "");
    for (var i = 0; i < s.length; i++) { var c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(f); f = ""; if (row.some(function (x) { return x.trim() !== ""; })) rows.push(row); row = []; }
      else f += c; }
    row.push(f); if (row.some(function (x) { return x.trim() !== ""; })) rows.push(row);
    return rows;
  }

  /* ------------------------------------------------------------------ reading the DraftKings contest history file
     DraftKings: My Contests, History, Download (a CSV, one row per entry). The columns read are the ones that file has:
     Sport, Game_Type, Entry_Key, Entry, Contest_Key, Contest_Date_EST, Place, Points, Winnings_Non_Ticket,
     Winnings_Ticket, Contest_Entries, Entry_Fee, Prize_Pool, Places_Paid. Spaces or underscores and capital letters do
     not matter, and a few other spellings are taken. Only NFL rows are kept. */
  var COLS = { sport: ["sport"], type: ["game_type", "gametype", "contest_type"], entry: ["entry_key", "entry_id", "entryid"], contestName: ["entry", "contest_name", "contest"],
    contestKey: ["contest_key", "contest_id", "contestid"], date: ["contest_date_est", "contest_date", "date"], place: ["place", "rank", "finish"], points: ["points", "pts", "score"],
    won: ["winnings_non_ticket", "winnings", "prize", "amount_won"], ticket: ["winnings_ticket"], field: ["contest_entries", "entries", "field_size"], fee: ["entry_fee", "fee", "buy_in"],
    pool: ["prize_pool"], paid: ["places_paid"] };
  function readHistory(text) {
    var rows = csvRows(text), out = { rows: [], problems: [], skipped: 0 };
    if (!rows.length) { out.problems.push("The file is empty."); return out; }
    var head = rows[0].map(function (h) { return String(h).trim().toLowerCase().replace(/[\s\-]+/g, "_"); }), at = {};
    Object.keys(COLS).forEach(function (k) { for (var i = 0; i < COLS[k].length; i++) { var j = head.indexOf(COLS[k][i]); if (j >= 0) { at[k] = j; break; } } });
    var need = ["contestKey", "fee", "won"].filter(function (k) { return at[k] === undefined; });
    if (need.length) { out.problems.push("This does not look like the DraftKings contest history file: no " + need.map(function (k) { return { contestKey: "Contest_Key", fee: "Entry_Fee", won: "Winnings_Non_Ticket" }[k]; }).join(", ") + " column."); return out; }
    var get = function (r, k) { return at[k] === undefined ? "" : String(r[at[k]] === undefined ? "" : r[at[k]]).trim(); };
    rows.slice(1).forEach(function (r) {
      var sport = get(r, "sport"); if (sport && sport.toUpperCase() !== "NFL") { out.skipped++; return; }
      var key = get(r, "contestKey"); if (!key) { out.skipped++; return; }
      var dt = get(r, "date"), ms = dt ? Date.parse(dt.replace(" ", "T")) : NaN, ticket = num(get(r, "ticket"));
      out.rows.push({ entry: get(r, "entry") || null, contestKey: key, contest: get(r, "contestName") || null, type: get(r, "type") || null,
        date: isFinite(ms) ? new Date(ms).toISOString() : null, place: num(get(r, "place")), points: num(get(r, "points")), fee: num(get(r, "fee")) || 0,
        won: r2((num(get(r, "won")) || 0) + (ticket || 0)), field: num(get(r, "field")), paid: num(get(r, "paid")) }); });
    if (!out.rows.length) out.problems.push("No NFL contests were found in that file.");
    return out;
  }
  // a later file replaces the earlier rows of the same entries and keeps the rest
  function mergeHistory(old, add) {
    var key = function (r) { return r.entry ? "e" + r.entry : "c" + r.contestKey + "|" + r.points + "|" + r.place; }, by = {};
    (old || []).forEach(function (r) { by[key(r)] = r; }); (add || []).forEach(function (r) { by[key(r)] = r; });
    return Object.keys(by).map(function (k) { return by[k]; });
  }

  // ------------------------------------------------------------------ which week a lineup or contest belongs to
  // games: [{ week, away, home, kickoff_ms }]. A lineup's week is the week of the game its first player plays in.
  function weekFor(saved, games, savedAt) {
    var sl = (saved && saved.slots) || [], t0 = savedAt ? Date.parse(savedAt) : null;
    for (var i = 0; i < sl.length; i++) { var a = team(sl[i].team), b = team(sl[i].opp), t = sl[i].startMs || t0; if (!a) continue;
      var best = null, gap = Infinity;
      (games || []).forEach(function (g) { var ga = team(g.away), gh = team(g.home); if (!((ga === a && (!b || gh === b)) || (gh === a && (!b || ga === b)))) return;
        var d = t && g.kickoff_ms ? Math.abs(g.kickoff_ms - t) : 0; if (d < gap) { gap = d; best = g; } });
      if (best && gap <= 5 * 864e5) return best.week; }
    return t0 ? weekOfDate(t0, games) : null;
  }
  function weekOfDate(ms, games) { var best = null, gap = Infinity;
    (games || []).forEach(function (g) { if (!g.kickoff_ms) return; var d = Math.abs(g.kickoff_ms - ms); if (d < gap) { gap = d; best = g; } });
    return best && gap <= 4 * 864e5 ? best.week : null; }

  /* ------------------------------------------------------------------ the settings each saved lineup records
     stamp(): what the page passes when a lineup is saved. A setting a lineup has no record of (saved before Dec 7) is
     left out of that setting's comparison rather than counted as off. */
  function stamp(o) { o = o || {};
    var b = function (v) { return v === undefined || v === null ? null : !!v; };
    return { v: 1, mode: o.mode || null, style: o.style || null, weather: b(o.weather), props: b(o.props), questionable: b(o.questionable), missed: b(o.missed),
      lines: b(o.lines), limits: b(o.limits), top3: b(o.top3), ownLimit: b(o.ownLimit), rivals: b(o.rivals), oneRb: b(o.oneRb), n: o.n || null }; }
  var SETTINGS = [
    { id: "weather", label: "Weather changes" },
    { id: "props", label: "Prop lines in projections" },
    { id: "questionable", label: "Questionable players counted down" },
    { id: "missed", label: "Players who missed 2+ games left out" },
    { id: "lines", label: "Adjusted for a moved game line" },
    { id: "limits", label: "Player limits set" },
    { id: "top3", label: "Stacks only from the 3 highest-total games" },
    { id: "ownLimit", label: "Popular players limited" },
    { id: "rivals", label: "Rival lineups from an ownership file" },
    { id: "oneRb", label: "At most one running back per team (Showdown)" },
    { id: "changed", label: "Changed after saving (late swap or by hand)" }];
  var settingOf = function (rec, id) { if (id === "changed") return !!rec.changedAt; var c = rec.cfg; if (!c || c[id] === undefined) return null; return c[id]; };
  var STYLE = { safe: "Safe", upside: "Upside", allin: "All in" }, TYPE = { aggressive: "Aggressive", balanced: "Balanced", ceiling: "Highest ceiling", script: "Built for a script" };
  function buildOf(rec) { var c = rec.cfg || {}, s = rec.saved || {};
    if (c.style && STYLE[c.style]) return STYLE[c.style];
    if (s.script) return "Game script";
    if (s.type && TYPE[s.type]) return TYPE[s.type];
    if (c.mode === "manual") return "Built by hand";
    return "Not recorded"; }

  /* ------------------------------------------------------------------ money: history entries matched to saved lineups
     A contest in the history file is matched to a contest saved in the app by its DraftKings contest number. Within a
     contest, each entry is matched to the saved lineup whose real points equal the entry's points (to 0.5), one to
     one. Entries that match no saved lineup still count in the money totals ("not built in the app"). For a contest
     with no history row, the amount typed in by hand is used for the contest, and spread evenly over its lineups. */
  function attach(lus, contests, history, typed) {
    var byKey = {}; (history || []).forEach(function (h) { (byKey[h.contestKey] = byKey[h.contestKey] || []).push(h); });
    var used = {}, cs = [];
    Object.keys(contests || {}).forEach(function (cid) { var c = contests[cid], mine = lus.filter(function (l) { return l.cid === cid; }); if (!mine.length) return;
      var hs = c.siteId && byKey[String(c.siteId)] ? byKey[String(c.siteId)] : null, row = { cid: cid, name: c.name || "Contest", week: null, single: !!c.single, saved: mine.length, entries: 0, fee: 0, won: 0, source: null, matched: 0 };
      mine.forEach(function (l) { if (l.week !== null && (row.week === null || l.week < row.week)) row.week = l.week; });
      if (hs) { used[String(c.siteId)] = 1; row.source = "history"; row.entries = hs.length; row.fee = r2(hs.reduce(function (s, h) { return s + h.fee; }, 0)); row.won = r2(hs.reduce(function (s, h) { return s + h.won; }, 0));
        var free = hs.slice();
        mine.filter(function (l) { return l.complete; }).sort(function (a, b) { return b.pts - a.pts; }).forEach(function (l) {
          var j = -1, gap = 0.51; free.forEach(function (h, k) { if (h.points === null) return; var d = Math.abs(h.points - l.pts); if (d < gap) { gap = d; j = k; } });
          if (j >= 0) { var h = free.splice(j, 1)[0]; l.fee = h.fee; l.won = h.won; l.place = h.place; l.field = h.field; l.money = "entry"; row.matched++; } });
        row.unmatched = free.length; }
      else if (typed && typed[cid] !== undefined && typed[cid] !== null && typed[cid] !== "") { row.source = "typed"; var ent = mine.filter(function (l) { return l.entered; }); if (!ent.length) ent = mine;
        row.entries = ent.length; row.fee = r2((+c.fee || 0) * ent.length); row.won = r2(+typed[cid] || 0);
        ent.forEach(function (l) { l.fee = +c.fee || 0; l.won = r2(row.won / ent.length); l.money = "split"; }); }
      row.net = row.source ? r2(row.won - row.fee) : null; cs.push(row); });
    var other = { contests: 0, entries: 0, fee: 0, won: 0, rows: [] };
    Object.keys(byKey).forEach(function (k) { if (used[k]) return; var hs = byKey[k]; other.contests++; other.entries += hs.length;
      other.fee += hs.reduce(function (s, h) { return s + h.fee; }, 0); other.won += hs.reduce(function (s, h) { return s + h.won; }, 0); other.rows = other.rows.concat(hs); });
    other.fee = r2(other.fee); other.won = r2(other.won); other.net = r2(other.won - other.fee);
    return { contests: cs, other: other };
  }

  // ------------------------------------------------------------------ adding up a group of lineups
  function agg(ls) {
    var g = ls.filter(function (l) { return l.complete; }), m = ls.filter(function (l) { return l.money; }), sum = function (xs, k) { return xs.reduce(function (s, l) { return s + (l[k] || 0); }, 0); };
    var withProj = g.filter(function (l) { return l.proj !== null; });
    var o = { n: ls.length, graded: g.length, avgPts: g.length ? r2(sum(g, "pts") / g.length) : null, avgDiff: withProj.length ? r2(withProj.reduce(function (s, l) { return s + l.pts - l.proj; }, 0) / withProj.length) : null,
      beatRate: withProj.length ? withProj.filter(function (l) { return l.pts >= l.proj; }).length / withProj.length : null, best: g.length ? Math.max.apply(null, g.map(function (l) { return l.pts; })) : null,
      withMoney: m.length, cashed: m.filter(function (l) { return l.won > 0; }).length, fee: r2(sum(m, "fee")), won: r2(sum(m, "won")) };
    o.net = m.length ? r2(o.won - o.fee) : null; o.roi = m.length && o.fee > 0 ? (o.won - o.fee) / o.fee : null; o.cashRate = m.length ? o.cashed / m.length : null;
    o.small = g.length < SMALL; return o; }

  /* ------------------------------------------------------------------ the whole tracker
     input: { lineups: [{ id, cid, saved, savedAt, changedAt, entered, cfg }], contests: { cid: { name, fee, siteId, single } },
              grades: { id: gradeLineup result }, weeks: { id: week }, history: [readHistory rows], typed: { cid: dollars } } */
  function track(input) {
    var I = input || {}, G = I.grades || {}, W = I.weeks || {}, contests = I.contests || {};
    var lus = (I.lineups || []).map(function (l) { var g = G[l.id] || null, c = contests[l.cid] || {};
      return { id: l.id, cid: l.cid, contest: c.name || "Contest", single: !!c.single, entered: !!l.entered, saved: l.saved, cfg: l.cfg || null, changedAt: l.changedAt || null, savedAt: l.savedAt || null,
        week: W[l.id] === undefined ? null : W[l.id], proj: l.saved && typeof l.saved.proj === "number" ? r2(l.saved.proj) : null, complete: !!(g && g.complete), pending: g ? g.pending : null,
        pts: g && g.complete ? g.total : null, build: buildOf(l), fee: null, won: null, money: null, place: null, field: null }; });
    var a = attach(lus, contests, I.history || [], I.typed || {});
    var withMoney = lus.filter(function (l) { return l.money; }), tracked = a.contests.filter(function (c) { return c.source; });
    var money = { contests: tracked.length + a.other.contests, entries: tracked.reduce(function (s, c) { return s + c.entries; }, 0) + a.other.entries,
      fee: r2(tracked.reduce(function (s, c) { return s + c.fee; }, 0) + a.other.fee), won: r2(tracked.reduce(function (s, c) { return s + c.won; }, 0) + a.other.won) };
    money.net = r2(money.won - money.fee); money.roi = money.fee > 0 ? (money.won - money.fee) / money.fee : null;
    var hist = (I.history || []); money.cashRate = hist.length ? hist.filter(function (h) { return h.won > 0; }).length / hist.length : null;
    // weeks: money from every contest (in the app or not), points from saved lineups
    var weeks = {}, wk = function (w) { var k = w === null || w === undefined ? "?" : String(w); return (weeks[k] = weeks[k] || { week: w === undefined ? null : w, contests: 0, entries: 0, fee: 0, won: 0, ls: [] }); };
    tracked.forEach(function (c) { var x = wk(c.week); x.contests++; x.entries += c.entries; x.fee += c.fee; x.won += c.won; });
    var byC = {}; a.other.rows.forEach(function (h) { (byC[h.contestKey] = byC[h.contestKey] || []).push(h); });
    Object.keys(byC).forEach(function (k) { var hs = byC[k], ms = hs[0].date ? Date.parse(hs[0].date) : null, x = wk(ms ? weekOfDate(ms, I.games) : null);
      x.contests++; x.entries += hs.length; hs.forEach(function (h) { x.fee += h.fee; x.won += h.won; }); });
    lus.forEach(function (l) { wk(l.week).ls.push(l); });
    var weekRows = Object.keys(weeks).map(function (k) { var x = weeks[k], s = agg(x.ls);
      return { week: x.week, contests: x.contests, entries: x.entries, fee: r2(x.fee), won: r2(x.won), net: x.contests ? r2(x.won - x.fee) : null, lineups: x.ls.length, graded: s.graded, avgPts: s.avgPts, avgDiff: s.avgDiff }; })
      .sort(function (p, q) { return (q.week === null ? -1 : q.week) - (p.week === null ? -1 : p.week); });
    var groupBy = function (f) { var m = {}; lus.forEach(function (l) { var k = f(l); (m[k] = m[k] || []).push(l); }); return Object.keys(m).map(function (k) { return Object.assign({ key: k }, agg(m[k])); }).sort(function (p, q) { return q.n - p.n; }); };
    var settings = SETTINGS.map(function (s) { var on = [], off = [];
      lus.forEach(function (l) { var v = settingOf(l, s.id); if (v === true) on.push(l); else if (v === false) off.push(l); });
      return { id: s.id, label: s.label, on: agg(on), off: agg(off), unknown: lus.length - on.length - off.length }; }).filter(function (s) { return s.on.n > 0 && s.off.n > 0; });
    return { lineups: lus, contests: a.contests, other: a.other, money: money, weeks: weekRows, all: agg(lus), matched: withMoney.length,
      build: groupBy(function (l) { return l.build; }), kind: groupBy(function (l) { return l.single ? "Showdown" : "Classic"; }),
      settings: settings, small: SMALL };
  }

  // one line per setting, in words; null when either side has no graded lineup
  function settingLine(s) { var a = s.on, b = s.off; if (!a.graded || !b.graded) return null;
    var f = function (x) { return (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(1); };
    var side = function (x) { return x.graded + (x.graded === 1 ? " lineup, " : " lineups, ") + (x.avgDiff === null ? "" : f(x.avgDiff) + " points against " + (x.graded === 1 ? "its" : "their") + " projection") +
      (x.withMoney ? ", " + (x.net >= 0 ? "+$" : "−$") + Math.abs(x.net).toFixed(2) + " on " + x.withMoney + (x.withMoney === 1 ? " entry" : " entries") : ""); };
    var t = "With it: " + side(a) + ". Without it: " + side(b) + ".";
    if (a.small || b.small) t += " Too few lineups to read much into yet.";
    return t; }

  function csvOut(t) {
    var q = function (v) { v = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var head = ["week", "contest", "lineup_id", "build", "projected", "points", "vs_projection", "entry_fee", "won", "place", "field", "money_from"].concat(SETTINGS.map(function (s) { return s.id; }));
    return [head.join(",")].concat(t.lineups.map(function (l) { return [l.week, l.contest, l.id, l.build, l.proj, l.pts, l.pts !== null && l.proj !== null ? r2(l.pts - l.proj) : "", l.fee, l.won, l.place, l.field, l.money || ""]
      .concat(SETTINGS.map(function (s) { var v = settingOf(l, s.id); return v === null ? "" : v ? "on" : "off"; })).map(q).join(","); })).join("\n");
  }

  var api = { readHistory: readHistory, mergeHistory: mergeHistory, weekFor: weekFor, weekOfDate: weekOfDate, stamp: stamp, SETTINGS: SETTINGS, settingOf: settingOf, buildOf: buildOf,
    attach: attach, agg: agg, track: track, settingLine: settingLine, csvOut: csvOut, csvRows: csvRows, SMALL: SMALL };
  if (typeof module !== "undefined") module.exports = api; else root.TRACK = api;
})(this);
