// Queue entry "line-moves" (Dec 7 2026), a question raised at the merge: the line-move adjustment multiplies a
// projection that, for players with prop lines, is already half sportsbook props (PROPS.w). Props are today's market,
// so they already carry today's game line. How big is the overlap?
// For one slate and one typed line this prints, per adjusted player: the app-only number, the number the page shows
// (props blend, then the line multiplier: "as written"), and the number from moving only the app's own components
// and then blending with the props ("app share only"). It measures a difference in arithmetic. It does not say which
// is closer to real results: no test of that exists (research/line_moves/line_moves.py tests the model with no props).
//   DATA=<folder with dfs.json, dfs_dk.json, bets.json, odds_feed.json> [SLATE="DAL @ SEA"] [TOTAL=47.5] [SPREAD=]
//   node research/experiments/line_moves_props_overlap.js
const fs = require("fs"), path = require("path");
const DFS = require("../../artifact/dfs.js"), LINES = require("../../artifact/line_moves.js");
const DATA = process.env.DATA, J = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const proj = J("dfs.json"), dk = J("dfs_dk.json"), bets = J("bets.json"), feed = J("odds_feed.json");
const want = process.env.SLATE || "DAL @ SEA", sl = dk.slates.find((s) => s.label.includes(want) && /Showdown/i.test(s.label)) || dk.slates.find((s) => s.label.includes(want));
if (!sl) { console.error("no slate matching", want, "in", dk.slates.map((s) => s.label)); process.exit(1); }
// the page's own conversion of an imported slate (ui/src/dfs.jsx slateFromDk)
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const text = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
const slate = DFS.readSalaryFile(text), site = slate.site || "dk";
const props = { index: DFS.propsIndex(+bets.week === +proj.week ? bets.props : [], feed && +feed.week === +proj.week ? feed.rows : []), week: proj.week };
const base = LINES.baseLines(proj), gid = Object.keys(base).find((g) => want.replace(/\s/g, "") === `${base[g].away}@${base[g].home}`);
if (!gid) { console.error("no projection game for", want); process.exit(1); }
const num = (v) => (v === undefined || v === "" ? null : +v), b = base[gid];
const typed = { total: num(process.env.TOTAL === undefined ? "47.5" : process.env.TOTAL), spread: num(process.env.SPREAD) === null ? null : -num(process.env.SPREAD), src: "you" };
const to = { total: typed.total === null ? b.total : typed.total, spread: typed.spread === null ? b.spread : typed.spread, src: "you" };
const adj = LINES.makeAdj(proj, { [gid]: to });
const model = proj.model || {}, cv = (model.dist || {}).yard_cv || model.yard_cv || {};   // the same scoring inputs buildPool uses
const off = DFS.buildPool(slate, proj, { props }), on = DFS.buildPool(slate, proj, { props, lineAdj: adj });
console.log(`${sl.label}: projections used ${LINES.fmtLine(b.total, b.spread, b.home, b.away)}; typed ${LINES.fmtLine(to.total, to.spread, b.home, b.away)}`);
const seen = new Set(), rows = [];
on.players.forEach((p) => { if (!p.lineMove || p.cpt || seen.has(p.name + p.pos)) return; seen.add(p.name + p.pos);
  const p0 = off.players.find((x) => x.name === p.name && x.pos === p.pos && !x.cpt), keep = p.lineMove.keep, row = { name: p.name, pos: p.pos, keep, before: p.preLine, written: p.preLine * keep, props: (p.propsUsed || []).length };
  if (row.props && p.gsis && proj.players[p.gsis]) { const a = proj.players[p.gsis], scaled = {}; Object.keys(a.c).forEach((k) => { scaled[k] = a.c[k] * keep; });
    // move the app's own components, then blend with the same props at the same weight
    row.appShare = DFS.points(DFS.propBlend(scaled, props.index[p.gsis], a.p || p.pos).c, site, cv); row.appOnly = DFS.points(a.c, site, cv); }
  if (row.appShare !== undefined) row.base = DFS.points(DFS.propBlend(proj.players[p.gsis].c, props.index[p.gsis], proj.players[p.gsis].p || p.pos).c, site, cv);
  rows.push(row); if (p0 && Math.abs(p0.proj - p.preLine) > 0.05 && !p.windCut && !p.wxBoost && !p.qCut) row.note = "check"; });
rows.sort((x, y) => y.before - x.before);
const f = (v) => (v === undefined ? "    -" : v.toFixed(2).padStart(6)), pc = (v) => `${v >= 0 ? "+" : ""}${(100 * v).toFixed(1)}%`;
console.log("player                    pos  props  before  as written (change)   app share only (change)   gap in points");
rows.forEach((r) => console.log(`${r.name.padEnd(24)}  ${r.pos.padEnd(3)}  ${String(r.props).padStart(4)}  ${f(r.before)}  ${f(r.written)} (${pc(r.written / r.before - 1)})${r.appShare === undefined ? "" : `      ${f(r.appShare)} (${pc(r.appShare / r.before - 1)})          ${(r.written - r.appShare).toFixed(2)}`}`));
const off1 = rows.filter((r) => r.base !== undefined && Math.abs(r.base - r.before) > 0.011);
console.log(off1.length ? `SELF-CHECK FAILED for ${off1.map((r) => `${r.name} (${r.base.toFixed(2)} vs ${r.before.toFixed(2)})`).join(", ")}: these also carry another adjustment (questionable) or the recomputation is off` : "Self-check: the recomputed blend with no move equals the page's number before the line adjustment for every player with props.");
const withP = rows.filter((r) => r.appShare !== undefined), gaps = withP.map((r) => Math.abs(r.written - r.appShare));
console.log(`\n${rows.length} players adjusted; ${withP.length} of them have prop lines in their projection.`);
if (withP.length) console.log(`For those ${withP.length}: the page moves them ${pc(withP.reduce((s, r) => s + (r.written / r.before - 1), 0) / withP.length)} on average; moving only the app's share would be ${pc(withP.reduce((s, r) => s + (r.appShare / r.before - 1), 0) / withP.length)}. Gap: ${(gaps.reduce((s, v) => s + v, 0) / gaps.length).toFixed(2)} points on average, ${Math.max(...gaps).toFixed(2)} at most.`);
