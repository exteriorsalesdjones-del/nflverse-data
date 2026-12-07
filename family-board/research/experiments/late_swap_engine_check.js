// Queue entry "late-swap" (Dec 7 2026), checked at the merge. The entry changed lateSwap itself (a one-player-at-a-time
// climb after the first answer), and the two buttons on every saved lineup ("Check swaps for news", "Re-optimize open
// spots") use it. Two questions, on the three finished Classic slates of the entry's replay, 20 lineups each, swapped
// one minute before the first Sunday afternoon kickoff with the same stand-in news as the replay:
//  1. One lineup at a time: is the changed lateSwap ever worse than the one in the live app, by the number it aims at
//     (the lineup's own mix of projection and ceiling)? Does a swap ever lower that number for a lineup with nobody
//     out? And is every answer still a legal lineup?
//  2. The whole set (lateSwapSet): is every lineup legal, does every started player stay, has every player who comes in
//     not started, and are no two lineups the same?
// It says nothing about real points (research/late_swap/ covers that).
//   node research/experiments/late_swap_engine_check.js <folder with the live app's artifact/dfs.js> <family-board> <archive.json>
const fs = require("fs"), path = require("path");
const OLD = require(path.resolve(process.argv[2], "artifact", "dfs.js")), NEW = require(path.resolve(process.argv[3], "artifact", "dfs.js"));
const model = JSON.parse(fs.readFileSync(path.resolve(process.argv[3], "refresh", "dfs_model.json"), "utf8")), M = { dist: model.dist, corr: model.corr };
const arc = JSON.parse(fs.readFileSync(process.argv[4], "utf8")), q = (v) => `"${String(v).replace(/"/g, '""')}"`;
// the slate as the entry's replay builds it (research/late_swap/late_swap_replay.js)
function load(D, sid) { const sl = arc.slates[sid], wk = sl.start_et < "2026-12-02" ? "2026-12" : "2026-13", W = arc.weeks[wk], pj = {}, has = {};
  const key = (name, pos, team) => (pos === "DST" ? "DST|" + team : D.normName(name) + "|" + team);
  Object.values(W.players).forEach((v) => { pj[key(v[0], v[2], v[1])] = v; }); Object.values(W.results).forEach((v) => { has[key(v[0], v[2], v[1])] = 1; });
  const lines = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"], up = [], played = {};
  sl.players.forEach((r, i) => { const [name, pos, team, salary, gi] = r, id = String(100000 + i), k = key(name, pos, team), p = pj[k];
    lines.push([pos, q(`${name} (${id})`), q(name), id, pos === "QB" ? "QB" : pos === "DST" ? "DST" : pos + "/FLEX", salary, q(sl.games[gi]), team, 0, r[5] || ""].join(",")); played[id] = !!has[k];
    if (p && p[4] !== null) up.push({ id, name, team, pos, proj: p[4], floor: p[5], ceil: p[6], own: null }); });
  const pool = D.buildPool(D.readSalaryFile(lines.join("\n")), { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: { rows: up } });
  const starts = [...new Set(pool.players.map((p) => p.startMs).filter(Boolean))].sort((a, b) => a - b), late = starts.find((t) => { const d = new Date(t); return d.getUTCDay() === 0 && d.getUTCHours() >= 21; });
  const news = pool.players.filter((p) => p.startMs >= late && p.proj !== null && p.proj >= 8 && !played[p.id] && p.pos !== "DST");
  return { label: `${sl.label} (${wk.replace("2026-", "Week ")})`, pool, now: late - 60000, news }; }
const aim = (lu, p) => (lu.type === "ceiling" ? (p.ceil || p.proj) : lu.type === "aggressive" ? 0.6 * p.proj + 0.4 * (p.ceil || p.proj) : p.proj) || 0;
const total = (type, lu) => lu.slots.reduce((t, x) => t + aim(type, x.player), 0);
let bad = 0; const fail = (m) => { bad++; console.log("  BROKEN: " + m); };
// started players stay; nobody comes in after his kickoff; the lineup passes the builder's own rules check
function legal(D, rl, before, after, now, tag) { const probs = D.validateLineup(after, rl); if (probs.length) fail(`${tag}: ${probs[0]}`);
  const had = {}; before.slots.forEach((x) => { had[x.player.id] = 1; });
  before.slots.forEach((x, k) => { if (x.player.startMs <= now && after.slots[k].player.id !== x.player.id) fail(`${tag}: ${x.player.name} had started and was moved`); });
  after.slots.forEach((x) => { if (!had[x.player.id] && x.player.startMs <= now) fail(`${tag}: ${x.player.name} came in after his kickoff`); if (!had[x.player.id] && x.player.out) fail(`${tag}: ${x.player.name} came in while out`); }); }

(async () => {
  for (const sid of ["157066", "157068", "157298"]) {
    const o = load(OLD, sid), n = load(NEW, sid), rl = NEW.rules("dk:classic"), rlO = OLD.rules("dk:classic");
    const res = await NEW.autoBuild(n.pool, M, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 5, maxPerUser: 150 }, sims: 1000, seed: 11 }, 20);
    if (res.error) { fail(`${n.label}: no lineups (${res.error})`); continue; }
    const lus = res.lineups; lus.forEach((l) => { l.key = NEW.lineupKey(l); });
    [o, n].forEach((s) => s.news.forEach((p) => { p.out = true; p.status = "O"; }));
    console.log(`\n${n.label}: 20 lineups, swap at ${new Date(n.now).toISOString()}, out by then: ${n.news.map((p) => p.name).join(", ") || "nobody"}`);
    for (const mode of ["fix", "reoptimize"]) { let same = 0, better = 0, worse = 0, gain = 0, changedOld = 0, changedNew = 0, oldDown = 0, newDown = 0;
      lus.forEach((lu, i) => { const a = OLD.lateSwap(lu, o.pool, rlO, { now: o.now, lateSwap: true, mode }), b = NEW.lateSwap(lu, n.pool, rl, { now: n.now, lateSwap: true, mode });
        const la = a.lineup || lu, lb = b.lineup || lu, ta = total(lu, la), tb = total(lu, lb), t0 = total(lu, lu), healthy = !lu.slots.some((x) => x.player.out);
        if (healthy && ta < t0 - 1e-6) oldDown++; if (healthy && tb < t0 - 1e-6) { newDown++; fail(`${mode}, lineup ${i + 1}: the swap lowers the number the lineup aims at`); }
        if (a.lineup && a.changes.length) changedOld++; if (b.lineup && b.changes.length) { changedNew++; legal(NEW, rl, lu, b.lineup, n.now, `${mode}, lineup ${i + 1}`); }
        if (!!a.impossible !== !!b.impossible) fail(`${mode}, lineup ${i + 1}: the live app ${a.impossible ? "found no" : "found a"} legal answer and the changed one ${b.impossible ? "found none" : "found one"}`);
        if (Math.abs(ta - tb) < 1e-6) same++; else if (tb > ta) { better++; gain += tb - ta; } else { worse++; fail(`${mode}, lineup ${i + 1}: ${tb.toFixed(2)} with the change, ${ta.toFixed(2)} in the live app`); } });
      console.log(`  one lineup at a time, ${mode}: live app changed ${changedOld}, changed engine ${changedNew}; aimed-at number the same in ${same}, higher in ${better}${better ? ` (by ${(gain / better).toFixed(2)} on average)` : ""}, lower in ${worse}${mode === "reoptimize" ? `; a swap that lowers a healthy lineup's own number: live app ${oldDown}, changed engine ${newDown}` : ""}`); }
    for (const mode of ["fix", "reoptimize"]) { const set = NEW.lateSwapSet(lus, n.pool, rl, { now: n.now, lateSwap: true, mode }), out = set.lineups.map((x, i) => x.res.lineup || lus[i]);
      out.forEach((lu, i) => legal(NEW, rl, lus[i], lu, n.now, `set ${mode}, lineup ${i + 1}`));
      const dup = out.length - new Set(out.map((l) => NEW.lineupKey(l))).size; if (dup) fail(`set ${mode}: ${dup} lineups the same as another`);
      const left = out.filter((l) => l.slots.some((x) => x.player.out && x.player.startMs > n.now)).length; if (left) fail(`set ${mode}: ${left} lineups still hold an out player whose game has not started`);
      const ins = {}; set.lineups.forEach((x) => { if (x.net) x.net.ins.forEach((p) => { ins[p.name] = (ins[p.name] || 0) + 1; }); }); const top = Object.entries(ins).sort((a, b) => b[1] - a[1])[0];
      console.log(`  the whole set, ${mode}: ${set.changed} of 20 lineups change (${set.swaps} swaps); all legal, started players kept, ${dup} the same${top ? `; most-added player ${top[0]} in ${top[1]}` : ""}`); }
    [o, n].forEach((s) => s.news.forEach((p) => { p.out = false; p.status = ""; }));
  }
  console.log(`\n${bad ? bad + " problems found" : "No problem found: the changed engine was never lower than the live app's by the number it aims at, and every swap was legal."}`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
