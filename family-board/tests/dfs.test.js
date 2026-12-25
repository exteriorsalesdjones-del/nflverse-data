// DFS lineup engine (artifact/dfs.js). Run: node --test tests/dfs.test.js
// The two DraftKings files in tests/fixtures are real salary exports (Week 12 2026 main slate and LV @ CLE Showdown).
// FanDuel files here are hand-made in FanDuel's documented layout: FanDuel is blocked from this app's servers.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const D = require("../artifact/dfs.js");

const read = (f) => fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8");
const model = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "refresh", "dfs_model.json"), "utf8"));
const M = { dist: model.dist, corr: model.corr };
const main = D.readSalaryFile(read("dk_main.csv")), sd = D.readSalaryFile(read("dk_showdown.csv"));
// projections for the tests: each player's season average from the salary file, sent in as an "uploaded" file
const upOf = (sl) => ({ rows: sl.players.map((p) => ({ id: p.id, name: p.name, team: p.team, pos: p.pos, proj: p.avg > 0 ? p.avg : null, floor: null, ceil: null, own: null })) });
const poolOf = (sl, extra) => D.buildPool(sl, Object.assign({ model: M, players: {}, dst: {}, k: {} }, extra || {}), { source: "upload", uploaded: upOf(sl) });
const P = (pool, name) => pool.players.find((p) => p.name === name);

test("platform rules: caps, slots, captain and team limits", () => {
  const dk = D.rules("dk:classic"), sh = D.rules("dk:showdown"), fd = D.rules("fd:classic"), fs1 = D.rules("fd:single");
  assert.strictEqual(dk.cap, 50000); assert.deepStrictEqual(dk.slots.map((s) => s[0]), ["QB", "RB", "RB", "WR", "WR", "WR", "TE", "FLEX", "DST"]);
  assert.strictEqual(sh.cap, 50000); assert.strictEqual(sh.slots.length, 6); assert.deepStrictEqual(sh.slots[0].slice(2), [1.5, 1.5]); assert.strictEqual(sh.bothTeams, true);
  assert.strictEqual(fd.cap, 60000); assert.strictEqual(fd.maxPerTeam, 4); assert.strictEqual(fd.lateSwap, null, "FanDuel late swap is a per-contest setting, not assumed");
  assert.strictEqual(fs1.cap, 60000); assert.strictEqual(fs1.slots[0][0], "MVP");
  assert.strictEqual(D.rules("fd:single", { cap: 55000 }).cap, 55000, "a rule can be corrected by hand");
});

test("scoring: DraftKings full point per catch, FanDuel half; yardage bonus counted as a chance", () => {
  const line = { pass_yds: 250, pass_td: 2, ints: 1, rush_yds: 20, rush_td: 0, rec: 0, rec_yds: 0, rec_td: 0, fum: 0, two: 0 };
  assert.ok(Math.abs(D.points(line, "dk") - (10 + 8 - 1 + 2)) < 1e-9);
  const wr = { rec: 6, rec_yds: 80, rec_td: 0.5, fum: 0.1 };
  assert.ok(Math.abs(D.points(wr, "dk") - (6 + 8 + 3 - 0.1)) < 1e-9); assert.ok(Math.abs(D.points(wr, "fd") - (3 + 8 + 3 - 0.2)) < 1e-9);
  const withBonus = D.points(wr, "dk", { rec_yds: 0.714 }); assert.ok(withBonus > D.points(wr, "dk") && withBonus < D.points(wr, "dk") + 3);
  assert.ok(D.pOver(80, 100, 0.714) > 0.2 && D.pOver(80, 100, 0.714) < 0.4); assert.ok(D.pOver(20, 100, 0.714) < 0.01);
});

test("DraftKings classic salary file: players, IDs, games and kickoff times", () => {
  assert.strictEqual(main.site, "dk"); assert.strictEqual(main.key, "dk:classic"); assert.strictEqual(main.players.length, 480); assert.strictEqual(main.games.length, 9); assert.deepStrictEqual(main.problems, []);
  const jc = main.players.find((p) => p.name === "Ja'Marr Chase");
  assert.deepStrictEqual([jc.id, jc.pos, jc.salary, jc.team, jc.opp, jc.game], ["45061758", "WR", 8900, "CIN", "NO", "NO@CIN"]);
  assert.strictEqual(new Date(jc.startMs).toISOString(), "2026-11-29T18:00:00.000Z", "1:00 PM Eastern in late November is 18:00 UTC");
  const dst = main.players.find((p) => p.pos === "DST" && p.team === "JAX"); assert.strictEqual(dst.name, "Jaguars");
  assert.ok(main.players.some((p) => p.status === "OUT") && main.players.some((p) => p.status === "Q"));
});

test("DraftKings Showdown file: one player, two listings; the captain has his own ID and 1.5x salary", () => {
  assert.strictEqual(sd.key, "dk:showdown"); assert.strictEqual(sd.players.length, 50); assert.strictEqual(sd.games.length, 1);
  const w = sd.players.find((p) => p.name === "Deshaun Watson");
  assert.deepStrictEqual([w.id, w.salary, w.cptId, w.cptSalary], ["45112237", 10400, "45112287", 15600]);
  assert.ok(sd.players.some((p) => p.pos === "K") && sd.players.some((p) => p.pos === "DST"));
});

const FD_LIST = ['Id,Position,First Name,Nickname,Last Name,FPPG,Played,Salary,Game,Team,Opponent,Injury Indicator,Injury Details,Tier,,Roster Position',
  '99-1,QB,Joe,Joe Burrow,Burrow,22.1,10,8800,NO@CIN,CIN,NO,,,,,QB', '99-2,RB,Chase,Chase Brown,Brown,14.2,10,7200,NO@CIN,CIN,NO,Q,Ankle,,,RB/FLEX', '99-3,WR,Ja\'Marr,Ja\'Marr Chase,Chase,19.9,10,9400,NO@CIN,CIN,NO,,,,,WR/FLEX',
  '99-4,D,Jacksonville,Jacksonville Jaguars,Jaguars,7.5,10,4300,TEN@JAC,JAC,TEN,,,,,DEF', '99-5,TE,Mike,Mike Gesicki,Gesicki,8.1,10,5200,NO@CIN,CIN,NO,O,Knee,,,TE/FLEX'].join("\n");
test("FanDuel player list: IDs, D becomes the defense slot, team codes normalised, injury tags kept", () => {
  const f = D.readSalaryFile(FD_LIST); assert.strictEqual(f.site, "fd"); assert.strictEqual(f.key, "fd:classic"); assert.strictEqual(f.players.length, 5);
  const d = f.players.find((p) => p.pos === "DST"); assert.deepStrictEqual([d.id, d.team, d.opp, d.game], ["99-4", "JAX", "TEN", "TEN@JAX"]);
  assert.strictEqual(f.players.find((p) => p.name === "Mike Gesicki").status, "O");
  const withTimes = D.readSalaryFile(FD_LIST, { kickoffs: { "NO@CIN": 123 } }); assert.strictEqual(withTimes.players[0].startMs, 123, "FanDuel files carry no kickoff time: it comes from the app's schedule");
  assert.match(D.readSalaryFile("a,b\n1,2").problems[0], /not a DraftKings salary file or a FanDuel player list/);
});

test("player identity: matched by name and team, suffixes ignored, shared names and strangers left unmatched", () => {
  const sl = { site: "dk", players: [
    { id: "1", name: "Marvin Harrison Jr.", pos: "WR", team: "ARI", opp: "WAS", game: "WAS@ARI", salary: 6000, status: "" }, { id: "2", name: "Josh Allen", pos: "QB", team: "BUF", opp: "MIA", game: "BUF@MIA", salary: 8000, status: "" },
    { id: "3", name: "Nobody Special", pos: "WR", team: "BUF", opp: "MIA", game: "BUF@MIA", salary: 3000, status: "" }, { id: "4", name: "Bills", pos: "DST", team: "BUF", opp: "MIA", game: "BUF@MIA", salary: 3000, status: "" },
    { id: "5", name: "Mike Williams", pos: "WR", team: "LAC", opp: "NE", game: "NE@LAC", salary: 3000, status: "" }, { id: "6", name: "Backup Guy", pos: "QB", team: "BUF", opp: "MIA", game: "BUF@MIA", salary: 4000, status: "" }] };
  const proj = { model: M, players: { "00-1": { n: "Marvin Harrison", t: "ARI", p: "WR", c: { rec: 5, rec_yds: 60, rec_td: 0.4 }, u: {}, opp: { tgt: 8 } }, "00-2": { n: "Josh Allen", t: "BUF", p: "QB", c: { pass_yds: 240, pass_td: 1.8, ints: 0.6, rush_yds: 30, rush_td: 0.4 }, u: {}, opp: {} },
      "00-8": { n: "Josh Allen", t: "JAX", p: "LB", c: {}, u: {}, opp: {} }, "00-5": { n: "Mike Williams", t: "LAC", p: "WR", c: { rec: 2 }, u: {}, opp: {} }, "00-6": { n: "Mike Williams", t: "LAC", p: "WR", c: { rec: 3 }, u: {}, opp: {} } },
    dst: { BUF: { mean: 7.5, opp_implied: 17 } }, k: {}, no_projection: [{ n: "Backup Guy", t: "BUF", p: "QB", why: "backup quarterback" }] };
  const pool = D.buildPool(sl, proj, {});
  assert.strictEqual(P(pool, "Marvin Harrison Jr.").gsis, "00-1"); assert.strictEqual(P(pool, "Josh Allen").gsis, "00-2", "the Buffalo quarterback, not the Jacksonville linebacker");
  assert.strictEqual(P(pool, "Bills").proj, 7.5); assert.strictEqual(P(pool, "Nobody Special").proj, null); assert.match(P(pool, "Nobody Special").why, /not in the app/);
  assert.strictEqual(P(pool, "Mike Williams").proj, null); assert.match(P(pool, "Mike Williams").why, /share this name/); assert.strictEqual(pool.stats.ambiguous, 1);
  assert.match(P(pool, "Backup Guy").why, /backup quarterback/);
  assert.strictEqual(pool.hasOwnership, false); assert.strictEqual(P(pool, "Josh Allen").own, null, "ownership is never invented");
  assert.ok(P(pool, "Josh Allen").floor < P(pool, "Josh Allen").proj && P(pool, "Josh Allen").ceil > P(pool, "Josh Allen").proj, "floor and ceiling bracket the projection");
});

test("kickers: only the team's kicker this week is projected; a backup or inactive kicker shows why and is never picked", async () => {
  const k = (id, name, team, sal) => ({ id, name, pos: "K", team, opp: team === "KC" ? "LAR" : "KC", game: "KC@LAR", salary: sal, status: "" });
  const sl = { site: "dk", players: [k("1", "Justin Tucker", "KC", 4000), k("2", "Harrison Butker", "KC", 3000), k("3", "Brandon McManus", "LAR", 4000), k("4", "Joshua Karty", "LAR", 3000)] };
  const proj = { model: M, players: {}, dst: {}, k: { a: { n: "Justin Tucker", t: "KC", mean: 8.0, new: true }, b: { n: "Brandon McManus", t: "LA", mean: 9.0 } },
    no_projection: [{ n: "Harrison Butker", t: "KC", p: "K", why: "not the kicker this week (depth chart)" }, { n: "Joshua Karty", t: "LA", p: "K", why: "not the kicker this week (depth chart)" }] };
  const pool = D.buildPool(sl, proj, {});
  assert.strictEqual(P(pool, "Justin Tucker").proj, 8); assert.ok(P(pool, "Justin Tucker").flags.some((f) => /new to the team/.test(f)));
  assert.strictEqual(P(pool, "Harrison Butker").proj, null); assert.match(P(pool, "Harrison Butker").why, /not the kicker this week/);
  assert.strictEqual(P(pool, "Joshua Karty").proj, null); assert.match(P(pool, "Joshua Karty").why, /not the kicker this week/);
});
test("uploaded projections: replace or sit beside the app's; ownership read as a share; unmatched rows counted", () => {
  const sl = { site: "dk", players: [{ id: "2", name: "Josh Allen", pos: "QB", team: "BUF", opp: "MIA", game: "BUF@MIA", salary: 8000, status: "" }] };
  const proj = { model: M, players: { "00-2": { n: "Josh Allen", t: "BUF", p: "QB", c: { pass_yds: 250, pass_td: 2 }, u: {}, opp: {} } }, dst: {}, k: {} };
  const up = D.readProjectionFile("Player,Team,Proj,Own%,Ceiling,Floor\nJosh Allen,BUF,24.5,18%,33,14\nGhost Player,BUF,9,2%,,");
  assert.deepStrictEqual(up.rows[0], { name: "Josh Allen", id: "", team: "BUF", pos: "", proj: 24.5, floor: 14, ceil: 33, own: 18 });
  const app = D.buildPool(sl, proj, { source: "app", uploaded: up }).players[0], mine = D.buildPool(sl, proj, { source: "upload", uploaded: up });
  assert.strictEqual(app.src, "app"); assert.ok(app.proj > 18 && app.proj < 19.5, "250 yards and 2 TDs = 18 points plus the chance of the 300-yard bonus"); assert.strictEqual(app.up, 24.5, "the uploaded number is kept beside the app's for comparison"); assert.strictEqual(app.own, 0.18);
  assert.strictEqual(mine.players[0].src, "your file"); assert.strictEqual(mine.players[0].proj, 24.5); assert.deepStrictEqual([mine.players[0].floor, mine.players[0].ceil], [14, 33]);
  assert.strictEqual(mine.stats.uploadUnmatched, 1); assert.strictEqual(mine.hasOwnership, true);
  assert.match(D.readProjectionFile("a,b\n1,2").problems[0], /No player column/);
});

test("his sheets' formats: per-site percentile export, Flr/Med/Roof, a defense by full team name, a DK standings file", () => {
  const perc = "name,pos,tm,dk_perc_20,dk_perc_50,dk_perc_85,dk_ownership,fd_perc_50,fd_ownership\nJosh Allen,QB,BUF,15,22.5,31,0.21,20.1,0.15\nArizona Cardinals,DST,ARI,2,6.5,12,0.04,6,0.03";
  const dk = D.readProjectionFile(perc, "dk"), fd = D.readProjectionFile(perc, "fd");
  assert.deepStrictEqual([dk.rows[0].proj, dk.rows[0].floor, dk.rows[0].ceil, dk.rows[0].own], [22.5, 15, 31, 0.21]);
  assert.deepStrictEqual([fd.rows[0].proj, fd.rows[0].own], [20.1, 0.15], "FanDuel slates read the fd_ columns");
  const sl = { site: "dk", players: [{ id: "2", name: "Josh Allen", pos: "QB", team: "BUF", opp: "ARI", game: "ARI@BUF", salary: 8000, status: "" }, { id: "9", name: "Cardinals", pos: "DST", team: "ARI", opp: "BUF", game: "ARI@BUF", salary: 3000, status: "" }] };
  const pool = D.buildPool(sl, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: dk });
  assert.strictEqual(P(pool, "Cardinals").proj, 6.5, "an uploaded defense row named by its full team name finds the slate's defense");
  const fm = D.readProjectionFile("Player,Team,Flr,Med,Roof\nJosh Allen,BUF,14,22,30");
  assert.deepStrictEqual([fm.rows[0].floor, fm.rows[0].proj, fm.rows[0].ceil], [14, 22, 30]);
  const stand = D.readProjectionFile("Rank,EntryId,EntryName,TimeRemaining,Points,Lineup,,Player,Roster Position,%Drafted,FPTS\n1,11,someone,0,180,QB Josh Allen,,Josh Allen,CPT,12.5%,30\n2,12,other,0,170,x,,Josh Allen,FLEX,20%,20\n3,13,x,0,160,x,,Cardinals,DST,4%,9");
  assert.strictEqual(stand.kind, "standings");
  const ja = stand.rows.filter((r) => r.name === "Josh Allen")[0];
  assert.strictEqual(ja.own, 0.325, "a captain's and flex share are added"); assert.strictEqual(ja.proj, null, "FPTS is what happened, never read as a projection");
  assert.ok(!JSON.stringify(stand).includes("someone"), "other entrants' names are never kept");
});

test("value flag needs a real role and a ceiling for the price: a low salary alone never qualifies", () => {
  const mk = (id, name, salary, c, tgt) => [{ id, name, pos: "WR", team: "T" + id, opp: "X", game: "g" + id, salary, status: "" }, { n: name, t: "T" + id, p: "WR", c, u: {}, opp: { tgt } }];
  const rows = [mk("1", "Star", 8500, { rec: 7, rec_yds: 95, rec_td: 0.7 }, 10), mk("2", "Cheap Busy", 3600, { rec: 4.5, rec_yds: 52, rec_td: 0.3 }, 7), mk("3", "Cheap Idle", 3000, { rec: 0.6, rec_yds: 7, rec_td: 0.02 }, 1.1),
    mk("4", "Mid", 5500, { rec: 4, rec_yds: 50, rec_td: 0.3 }, 6), mk("5", "Mid Two", 6200, { rec: 4.6, rec_yds: 58, rec_td: 0.35 }, 7), mk("6", "Cheap Meh", 3400, { rec: 1.5, rec_yds: 16, rec_td: 0.05 }, 2.5)];
  const pool = D.buildPool({ site: "dk", players: rows.map((r) => r[0]) }, { model: M, players: Object.fromEntries(rows.map((r, i) => ["id" + i, r[1]])), dst: {}, k: {} }, {});
  assert.strictEqual(P(pool, "Cheap Busy").value, true); assert.strictEqual(P(pool, "Cheap Idle").value, false, "cheapest player, almost no targets"); assert.strictEqual(P(pool, "Star").value, false);
});

test("optimizer: a valid DraftKings classic lineup under the cap; locks and exclusions respected; impossible locks explained", () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), sim = D.simulate(pool.players, M, 50, 1), Pl = sim.players; Pl.forEach((p, i) => { p._v = i; });
  const val = Float64Array.from(Pl.map((p) => p.proj)), r = D.solve(Pl, val, rl, {}), lu = D.mkLineup(r, rl);
  assert.deepStrictEqual(D.validateLineup(lu, rl), []); assert.ok(lu.salary <= 50000 && lu.salary >= 49000, "uses the cap: $" + lu.salary); assert.strictEqual(new Set(lu.slots.map((x) => x.player.id)).size, 9);
  const chase = P(pool, "Ja'Marr Chase"), burrow = P(pool, "Joe Burrow"), best = lu.slots[1].player;
  const r2 = D.solve(Pl, val, rl, { locked: [chase, burrow], exclude: { [best.id]: 1 } }), l2 = D.mkLineup(r2, rl), ids = l2.slots.map((x) => x.player.id);
  assert.ok(ids.includes(chase.id) && ids.includes(burrow.id) && !ids.includes(best.id)); assert.deepStrictEqual(D.validateLineup(l2, rl), []);
  const qbs = Pl.filter((p) => p.pos === "QB").slice(0, 2); assert.match(D.solve(Pl, val, rl, { locked: qbs }).error, /Too many locked players at QB/);
  const dear = Pl.slice().sort((a, b) => b.salary - a.salary).filter((p) => p.pos === "WR").slice(0, 3).concat(Pl.filter((p) => p.pos === "RB").sort((a, b) => b.salary - a.salary).slice(0, 3), Pl.filter((p) => p.pos === "QB").sort((a, b) => b.salary - a.salary).slice(0, 1), Pl.filter((p) => p.pos === "TE").sort((a, b) => b.salary - a.salary).slice(0, 1));
  assert.match(D.solve(Pl, val, rl, { locked: dear }).error, /over the \$50,000 cap|No lineup fits under the salary cap/);
  const fdRl = D.rules("fd:classic", { cap: 50000 }), stack = Float64Array.from(Pl.map((p) => p.proj + (p.team === "CIN" ? 30 : 0))), fdLu = D.mkLineup(D.solve(Pl, stack, fdRl, {}), fdRl);
  assert.ok(fdLu.slots.filter((x) => x.player.team === "CIN").length <= 4, "FanDuel's four-per-team limit holds even when one team is far the best"); assert.deepStrictEqual(D.validateLineup(fdLu, fdRl), []);
});

test("validation catches every rule break", () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), sim = D.simulate(pool.players, M, 20, 1); sim.players.forEach((p, i) => { p._v = i; });
  const lu = D.mkLineup(D.solve(sim.players, Float64Array.from(sim.players.map((p) => p.proj)), rl, {}), rl), clone = () => ({ ...lu, slots: lu.slots.map((x) => ({ ...x })) });
  let b = clone(); b.slots[0].player = b.slots[1].player; assert.match(D.validateLineup(b, rl).join(" | "), /used twice/); assert.match(D.validateLineup(b, rl).join(" | "), /cannot fill QB/);
  b = clone(); b.slots[3].player = { ...b.slots[3].player, salary: 30000 }; assert.match(D.validateLineup(b, rl).join(" | "), /over the \$50,000 cap/);
  b = clone(); b.slots[8].player = null; assert.match(D.validateLineup(b, rl).join(" | "), /Empty spot: DST/);
  b = clone(); b.slots.forEach((x) => { x.player = { ...x.player, game: "A@B" }; }); assert.match(D.validateLineup(b, rl).join(" | "), /at least 2 games/);
  b = clone(); b.slots.forEach((x) => { x.player = { ...x.player, team: "CIN" }; }); assert.match(D.validateLineup(b, D.rules("fd:classic")).join(" | "), /9 players from CIN; the limit is 4/);
  assert.match(D.validateLineup(lu, rl, {}).join(" | "), /is not in this slate/);
});

test("Showdown: captain pays his own 1.5x salary and scores 1.5x; both teams; captain lock", () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), sim = D.simulate(pool.players, M, 50, 2), Pl = sim.players; Pl.forEach((p, i) => { p._v = i; });
  const val = Float64Array.from(Pl.map((p) => p.proj)), lu = D.mkLineup(D.solve(Pl, val, rl, {}), rl);
  assert.deepStrictEqual(D.validateLineup(lu, rl), []); assert.strictEqual(lu.slots[0].slot, "CPT"); assert.strictEqual(lu.slots.length, 6);
  const c = lu.slots[0].player, flexSum = lu.slots.slice(1).reduce((s, x) => s + x.player.salary, 0);
  assert.strictEqual(lu.salary, c.cptSalary + flexSum); assert.ok(lu.salary <= 50000); assert.ok(Math.abs(lu.proj - (1.5 * c.proj + lu.slots.slice(1).reduce((s, x) => s + x.player.proj, 0))) < 1e-6);
  const k = P(pool, "Andre Szmyt"), locked = D.mkLineup(D.solve(Pl, val, rl, { lockedCpt: k }), rl); assert.strictEqual(locked.slots[0].player.id, k.id);
  const oneTeam = Float64Array.from(Pl.map((p) => (p.team === "LV" ? p.proj + 50 : p.proj * 0.01))), both = D.mkLineup(D.solve(Pl, oneTeam, rl, {}), rl);
  assert.strictEqual(new Set(both.slots.map((x) => x.player.team)).size, 2, "a lineup of six Raiders is repaired to include a Brown");
  const csv = D.exportUpload([lu], rl).trim().split("\r\n"); assert.strictEqual(csv[0], "CPT,FLEX,FLEX,FLEX,FLEX,FLEX"); assert.strictEqual(csv[1].split(",")[0], c.cptId, "the captain column carries the captain listing's ID");
  assert.match(D.validateLineup({ ...lu, slots: lu.slots.map((x, i) => (i ? x : { ...x, player: { ...x.player, pos: "DST" } })) }, D.rules("fd:single")).join(" | "), /Defenses are not allowed/);
});

test("generating a set: five different valid lineups, three aggressive and two balanced, with honest counts", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic");
  const res = await D.generate(pool, M, { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20, maxPerUser: 150 }, plan: ["aggressive", "aggressive", "aggressive", "balanced", "balanced"], sims: 400, candidates: 200, seed: 5 });
  assert.deepStrictEqual({ rule: res.diversity.rule, maxShared: res.diversity.maxShared, maxExposure: res.diversity.maxExposure, maxCorr: res.diversity.maxCorr }, { rule: "limits", maxShared: 6, maxExposure: 4, maxCorr: null }, "the default is still the two fixed limits");
  assert.strictEqual(res.error, undefined); assert.strictEqual(res.lineups.length, 5); assert.deepStrictEqual(res.lineups.map((l) => l.type), ["aggressive", "aggressive", "aggressive", "balanced", "balanced"]);
  assert.strictEqual(new Set(res.lineups.map((l) => l.key)).size, 5, "no duplicate lineups"); res.lineups.forEach((l) => assert.deepStrictEqual(D.validateLineup(l, rl), []));
  const ov = D.overlap(res.lineups); for (let i = 0; i < 5; i++) { assert.strictEqual(ov[i][i], 9); for (let j = 0; j < 5; j++) if (i !== j) assert.ok(ov[i][j] <= 6 && ov[i][j] === ov[j][i]); }
  const ex = D.exposure(res.lineups); assert.strictEqual(ex.reduce((s, e) => s + e.count, 0), 45); assert.ok(ex[0].count <= 4); assert.strictEqual(ex[0].pct, ex[0].count / 5);
  assert.strictEqual(D.teamExposure(res.lineups).reduce((s, t) => s + t.players, 0), 45);
  const avg = (t, k) => { const a = res.lineups.filter((l) => l.type === t); return a.reduce((s, l) => s + l.sim[k], 0) / a.length; };
  assert.ok(avg("balanced", "cash") >= avg("aggressive", "cash") - 0.03, "balanced lineups beat the cash line about as often or more");
  assert.ok(res.set.anyTop >= Math.max(...res.lineups.map((l) => l.sim.top1)) - 1e-9 && res.set.anyCash >= Math.max(...res.lineups.map((l) => l.sim.cash)) - 1e-9, "set-level rates are at least the best single lineup's");
  res.lineups.forEach((l) => { assert.ok(l.sim.p15 < l.sim.p50 && l.sim.p50 < l.sim.p85); assert.strictEqual(l.sim.roi, undefined, "no money figure is shown from an assumed field"); });
  assert.match(res.fieldNote, /assumption/); const e = D.explain(res.lineups[0], rl); assert.ok(e.notes.length >= 1);
  // lineups you already entered are not suggested again
  const again = await D.generate(pool, M, { rules: rl, plan: ["aggressive"], sims: 400, candidates: 200, seed: 5, existing: [res.lineups[0].key] }); assert.notStrictEqual(again.lineups[0].key, res.lineups[0].key);
  // locks carry into every lineup
  const lock = P(pool, "Joe Burrow"), lk = await D.generate(pool, M, { rules: rl, plan: ["aggressive", "balanced"], sims: 300, candidates: 120, locks: [lock.id] }); lk.lineups.forEach((l) => assert.ok(l.slots.some((x) => x.player.id === lock.id)));
});

test("impossible requests are explained, not papered over", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown");
  const tiny = { ...pool, players: pool.players.filter((p) => p.proj !== null).slice(0, 7) };
  const res = await D.generate(tiny, M, { rules: rl, plan: ["aggressive", "aggressive", "aggressive", "balanced", "balanced"], sims: 200, candidates: 60, maxShared: 2 });
  if (res.error) assert.match(res.error, /roster|salary cap|team/); else { assert.ok(res.lineups.length >= 1 && res.lineups.length <= 5); assert.ok(res.lineups.length === new Set(res.lineups.map((l) => l.key)).size);
    assert.ok(res.warnings.some((w) => /loosened|could be built/.test(w)), res.warnings.join(" | ")); }
  const none = await D.generate({ ...pool, players: pool.players.slice(0, 3) }, M, { rules: rl, plan: ["aggressive"] }); assert.match(none.error, /players have a projection; the roster needs 6/);
  const dear = pool.players.filter((p) => p.proj !== null).sort((a, b) => b.salary - a.salary);
  const over = await D.generate(pool, M, { rules: rl, plan: ["aggressive"], sims: 100, candidates: 30, cptLock: dear[0].id, locks: dear.slice(1, 6).map((p) => p.id) }); assert.match(over.error, /salary cap/);
});

test("contest entry limits count the entries you already have", () => {
  assert.deepStrictEqual(D.entryRoom({ maxPerUser: 3 }, 2, 1).ok, true); const r = D.entryRoom({ maxPerUser: 3 }, 2, 3);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.left, 1); assert.match(r.message, /allows 3 entries per person and you already have 2: only 1 more/);
  assert.match(D.entryRoom({}, 0, 5).message, /Entry limit not set/); assert.strictEqual(D.entryRoom({ maxPerUser: 1 }, 1, 1).ok, false);
});

test("payout shape: pasted tables and the paid share of the field", () => {
  assert.deepStrictEqual(D.parsePayoutTable("1st: $1,000,000\n2nd: $200,000\n3 - 5: $50,000\n6-10 20000"), [[1, 1, 1000000], [2, 2, 200000], [3, 5, 50000], [6, 10, 20000]]);
  assert.strictEqual(D.paidShare({ kind: "double_up" }), 0.45); assert.strictEqual(D.paidShare({ kind: "tournament" }), 0.22); assert.strictEqual(D.paidShare({ field: 100, table: [[1, 1, 50], [2, 20, 5]] }), 0.2);
  const pay = D.payoutCurve({ kind: "double_up" }); assert.strictEqual(pay(0.3), 2); assert.strictEqual(pay(0.6), 0);
});

test("late swap: started games stay locked, replacements must not have started, fit the salary left and the slot", () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), sim = D.simulate(pool.players, M, 20, 1); sim.players.forEach((p, i) => { p._v = i; });
  const lu = D.mkLineup(D.solve(sim.players, Float64Array.from(sim.players.map((p) => p.proj)), rl, {}), rl); lu.type = "balanced";
  const early = Date.parse("2026-11-29T18:00:00Z"), mid = early + 60000;       // one minute after the 1:00 PM games kick off
  assert.match(D.lateSwap(lu, pool, rl, { now: mid, lateSwap: false }).reason, /does not allow late swap/);
  assert.match(D.lateSwap(lu, pool, D.rules("dk:showdown"), { now: mid, lateSwap: false }).reason, /Single-game contests lock/);
  const lateSlot = lu.slots.find((x) => x.player.startMs > mid), calm = D.lateSwap(lu, pool, rl, { now: mid, lateSwap: true, mode: "fix" });
  assert.ok(lateSlot, "the test lineup has a late-game player"); assert.strictEqual(calm.changes.length, 0); assert.match(calm.reason, /No open spot has a player who is out/);
  const hurt = P(pool, lateSlot.player.name); hurt.out = true; hurt.status = "O";
  const fix = D.lateSwap(lu, pool, rl, { now: mid, lateSwap: true, mode: "fix" });
  assert.strictEqual(fix.changes.length, 1); assert.strictEqual(fix.changes[0].out.id, hurt.id); assert.ok(fix.changes[0].in.startMs > mid, "the replacement's game has not started"); assert.ok(!fix.changes[0].in.out);
  assert.ok(rl.slots[lu.slots.indexOf(lateSlot)][1].includes(fix.changes[0].in.pos), "the replacement fits the slot"); assert.ok(fix.lineup.salary <= 50000); assert.deepStrictEqual(D.validateLineup(fix.lineup, rl), []);
  lu.slots.forEach((x, i) => { if (x.player.startMs <= mid) assert.strictEqual(fix.lineup.slots[i].player.id, x.player.id, "locked spots never change"); });
  const re = D.lateSwap(lu, pool, rl, { now: mid, lateSwap: true, mode: "reoptimize" }); re.changes.forEach((c) => assert.ok(c.in.startMs > mid)); assert.deepStrictEqual(D.validateLineup(re.lineup, rl), []);
  assert.match(D.lateSwap(lu, pool, rl, { now: Date.parse("2026-12-01T12:00:00Z"), lateSwap: true }).reason, /Every player's game has started/);
  // no affordable replacement: everyone still to play costs more than the salary left
  pool.players.forEach((p) => { if (p.startMs > mid && p.id !== hurt.id) p.salary = 60000; });
  assert.match(D.lateSwap(lu, pool, rl, { now: mid, lateSwap: true, mode: "fix" }).reason, /No valid replacement/);
  const noTimes = { ...pool, players: pool.players.map((p) => ({ ...p, startMs: null })) }; assert.match(D.lateSwap(lu, noTimes, rl, { now: mid, lateSwap: true }).reason, /Kickoff times are missing/);
});

test("alerts on a saved lineup: out, newly questionable, salary change, player gone", () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), sim = D.simulate(pool.players, M, 20, 1); sim.players.forEach((p, i) => { p._v = i; });
  const lu = D.mkLineup(D.solve(sim.players, Float64Array.from(sim.players.map((p) => p.proj)), rl, {}), rl), saved = D.pack(lu);
  assert.deepStrictEqual(D.alerts(saved, pool).filter((x) => x.level !== "low"), [], "a fresh lineup has nothing worse than a questionable tag");
  const a = P(pool, saved.slots[1].name), b = P(pool, saved.slots[3].name), c = P(pool, saved.slots[4].name); a.out = true; a.status = "O"; b.status = "Q"; c.salary += 300;
  const gone = { ...pool, players: pool.players.filter((p) => p.id !== saved.slots[6].id) }, al = D.alerts(saved, gone).map((x) => x.level + ": " + x.text).join(" | ");
  assert.match(al, /high: .* is listed O\./); assert.match(al, /medium: .* is now listed Q\./); assert.match(al, /salary changed from/); assert.match(al, /no longer in this slate/);
  const back = D.unpack(saved, pool, rl); assert.strictEqual(back.key, lu.key); assert.strictEqual(back.slots.length, 9);
});

const DK_ENTRIES = ['Entry ID,Contest Name,Contest ID,Entry Fee,QB,RB,RB,WR,WR,WR,TE,FLEX,DST,,Instructions',
  '4812345001,NFL $500K Play-Action [20 Entry Max],198107821,$3,Joe Burrow (45061478),,,,,,,,,,1. Column A lists all of your contest entries for this draftgroup',
  '4812345002,NFL $500K Play-Action [20 Entry Max],198107821,$3,,,,,,,,,,,2. Your current lineup is listed next to each entry',
  '4812345003,"NFL $2.5M Fantasy Football Millionaire [$1M to 1st]",198107824,$20,,,,,,,,,,,',
  ',,,,,,,,,,,,,,', ',,,,,,,,,,,,,,Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame',
  ',,,,,,,,,,,,,,QB,Joe Burrow (45061478),Joe Burrow,45061478,QB,7700,NO@CIN 11/29/2026 01:00PM ET,CIN,27.1'].join("\n");
test("DraftKings entries file: your entries, contest IDs and fees; the embedded player list is found too", () => {
  const e = D.readEntriesFile(DK_ENTRIES); assert.strictEqual(e.site, "dk"); assert.strictEqual(e.entries.length, 3); assert.deepStrictEqual(e.slots, ["QB", "RB", "RB", "WR", "WR", "WR", "TE", "FLEX", "DST"]);
  assert.deepStrictEqual([e.entries[2].entryId, e.entries[2].contestId, e.entries[2].fee, e.entries[2].contestName], ["4812345003", "198107824", 20, "NFL $2.5M Fantasy Football Millionaire [$1M to 1st]"]);
  assert.strictEqual(D.cellId(e.entries[0].cells[0]), "45061478"); assert.strictEqual(D.cellId("128874-83964:Josh Allen"), "128874-83964"); assert.strictEqual(D.cellId(""), null);
  const inner = D.readSalaryFile(DK_ENTRIES); assert.strictEqual(inner.site, "dk"); assert.strictEqual(inner.players.length, 1); assert.strictEqual(inner.players[0].id, "45061478");
  assert.match(D.readEntriesFile("a,b\n1,2").problems[0], /not an entries file/);
});

test("export: an upload file in the site's column order, and an entries file where only the chosen entries change", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), res = await D.generate(pool, M, { rules: rl, plan: ["aggressive", "balanced"], sims: 200, candidates: 80 });
  const up = D.exportUpload(res.lineups, rl).trim().split("\r\n"); assert.strictEqual(up[0], "QB,RB,RB,WR,WR,WR,TE,FLEX,DST"); assert.strictEqual(up.length, 3);
  up.slice(1).forEach((row, i) => { const ids = row.split(","); assert.strictEqual(ids.length, 9); ids.forEach((id, j) => { assert.match(id, /^\d+$/); assert.strictEqual(id, res.lineups[i].slots[j].player.id); }); });
  const ef = D.readEntriesFile(DK_ENTRIES), out = D.exportEntries(ef, { "4812345002": res.lineups[0], "4812345003": res.lineups[1] }, rl), rows = D.parseCsv(out.text);
  assert.strictEqual(out.changed, 2); assert.deepStrictEqual(rows[0], ["Entry ID", "Contest Name", "Contest ID", "Entry Fee", "QB", "RB", "RB", "WR", "WR", "WR", "TE", "FLEX", "DST"]);
  assert.deepStrictEqual(rows[1].slice(0, 5), ["4812345001", "NFL $500K Play-Action [20 Entry Max]", "198107821", "$3", "Joe Burrow (45061478)"], "an entry you did not assign is written back untouched");
  assert.deepStrictEqual(rows[2].slice(4), res.lineups[0].slots.map((x) => x.player.id)); assert.strictEqual(rows[3][1], "NFL $2.5M Fantasy Football Millionaire [$1M to 1st]"); assert.strictEqual(rows[3][0], "4812345003");
  const round = D.entryLineup(D.readEntriesFile(out.text).entries[1], pool, rl); assert.strictEqual(round.complete, true); assert.strictEqual(round.key, res.lineups[0].key, "what was exported reads back as the same lineup");
  assert.strictEqual(D.entryLineup(ef.entries[0], pool, rl).complete, false);
  // FanDuel: the template's own header order is written back, with FanDuel IDs
  const fdRl = D.rules("fd:classic"), fdCsv = D.exportUpload([res.lineups[0]], fdRl, ["QB", "RB", "RB", "WR", "WR", "WR", "TE", "FLEX", "DEF"]).split("\r\n")[0]; assert.strictEqual(fdCsv, "QB,RB,RB,WR,WR,WR,TE,FLEX,DEF");
});

test("simulation: players in one game move together the way the model measured", () => {
  const pool = poolOf(main), sim = D.simulate(pool.players, M, 3000, 11), n = sim.n, idx = (name) => sim.players.findIndex((p) => p.name === name);
  const corr = (a, b) => { let ma = 0, mb = 0, sa = 0, sb = 0, sab = 0; for (let s = 0; s < n; s++) { ma += sim.sims[a * n + s]; mb += sim.sims[b * n + s]; } ma /= n; mb /= n;
    for (let s = 0; s < n; s++) { const x = sim.sims[a * n + s] - ma, y = sim.sims[b * n + s] - mb; sa += x * x; sb += y * y; sab += x * y; } return sab / Math.sqrt(sa * sb); };
  const qb = idx("Joe Burrow"), wr = idx("Ja'Marr Chase"), other = idx("Jaxon Smith-Njigba"), oppDst = sim.players.findIndex((p) => p.pos === "DST" && p.team === "NO");
  assert.ok(corr(qb, wr) > 0.2, "quarterback and his top receiver rise together: " + corr(qb, wr).toFixed(2)); assert.ok(Math.abs(corr(qb, other)) < 0.08, "players in different games are independent");
  assert.ok(corr(qb, oppDst) < -0.2, "a quarterback and the defense he faces move opposite: " + corr(qb, oppDst).toFixed(2));
  let m = 0; for (let s = 0; s < n; s++) m += sim.sims[qb * n + s]; assert.ok(Math.abs(m / n - sim.players[qb].proj) < 2.5, "simulated average stays near the projection");
});

test("quarterbacks: the site's salaries decide who starts; a cheaper teammate the app projected as the starter is withdrawn", () => {
  // the real case (Week 12 2026): Kirk Cousins $5,800 starts for Minnesota, Kyler Murray $4,000 is the backup
  const sl = { site: "dk", players: [
    { id: "1", name: "Kirk Cousins", pos: "QB", team: "MIN", opp: "ATL", game: "ATL@MIN", salary: 5800, status: "" }, { id: "2", name: "Kyler Murray", pos: "QB", team: "MIN", opp: "ATL", game: "ATL@MIN", salary: 4000, status: "" },
    { id: "3", name: "Carson Wentz", pos: "QB", team: "MIN", opp: "ATL", game: "ATL@MIN", salary: 4000, status: "OUT" },
    { id: "4", name: "Drake Maye", pos: "QB", team: "NE", opp: "LAC", game: "NE@LAC", salary: 4000, status: "OUT" }, { id: "5", name: "Tommy DeVito", pos: "QB", team: "NE", opp: "LAC", game: "NE@LAC", salary: 4600, status: "" },
    { id: "6", name: "Joe Burrow", pos: "QB", team: "CIN", opp: "NO", game: "NO@CIN", salary: 7700, status: "" }, { id: "7", name: "Jake Browning", pos: "QB", team: "CIN", opp: "NO", game: "NO@CIN", salary: 4000, status: "" }] };
  const qb = (n, t) => ({ n, t, p: "QB", c: { pass_yds: 230, pass_td: 1.5, ints: 0.7, rush_yds: 15 }, u: {}, opp: { att: 31 } });
  const stale = { model: M, players: { a: qb("Kyler Murray", "MIN"), b: qb("Drake Maye", "NE"), c: qb("Joe Burrow", "CIN") }, dst: {}, k: {} }, pool = D.buildPool(sl, stale, {});
  const murray = P(pool, "Kyler Murray"); assert.strictEqual(murray.proj, null); assert.strictEqual(murray.value, false); assert.match(murray.why, /DraftKings prices Kirk Cousins as MIN's starter/);
  assert.ok(pool.warnings.some((w) => /MIN: the app's data had Kyler Murray as the starting quarterback, but the salaries say Kirk Cousins starts/.test(w)), pool.warnings.join(" | "));
  assert.ok(pool.warnings.some((w) => /MIN: no projection for Kirk Cousins/.test(w)) && pool.warnings.some((w) => /NE: no projection for Tommy DeVito/.test(w)));
  assert.ok(P(pool, "Joe Burrow").proj > 10 && !pool.warnings.some((w) => /CIN/.test(w)), "a team whose projected starter is the dearest quarterback is left alone");
  assert.strictEqual(P(pool, "Drake Maye").out, true);
  // with correct data nothing is withdrawn and nothing is warned about
  const good = D.buildPool(sl, { model: M, players: { a: qb("Kirk Cousins", "MIN"), b: qb("Tommy DeVito", "NE"), c: qb("Joe Burrow", "CIN") }, dst: {}, k: {} }, {});
  assert.deepStrictEqual(good.warnings, []); assert.ok(P(good, "Kirk Cousins").proj > 10 && P(good, "Kyler Murray").proj === null);
  // a projection from your own file is yours to keep, even for a cheap quarterback
  const up = D.buildPool(sl, stale, { source: "upload", uploaded: { rows: [{ id: "2", name: "Kyler Murray", team: "MIN", pos: "QB", proj: 15, floor: null, ceil: null, own: null }] } });
  assert.strictEqual(P(up, "Kyler Murray").proj, 15);
});

test("highest-ceiling option: five different valid lineups picked on the lineup's simulated ceiling alone", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), base = { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, sims: 500, candidates: 220, seed: 9 };
  const hi = await D.generate(pool, M, { ...base, plan: ["ceiling", "ceiling", "ceiling", "ceiling", "ceiling"] }), mix = await D.generate(pool, M, { ...base, plan: ["aggressive", "aggressive", "aggressive", "balanced", "balanced"] });
  assert.strictEqual(hi.lineups.length, 5); assert.ok(hi.lineups.every((l) => l.type === "ceiling")); assert.strictEqual(new Set(hi.lineups.map((l) => l.key)).size, 5);
  hi.lineups.forEach((l) => { assert.deepStrictEqual(D.validateLineup(l, rl), []); assert.ok(l.salary <= 50000); assert.ok(Math.abs(l.ceil - l.sim.p85) < 1e-9, "the ceiling shown is the lineup's simulated 85th percentile"); });
  const avg = (r) => r.lineups.reduce((s, l) => s + l.sim.p85, 0) / r.lineups.length;
  assert.ok(avg(hi) >= avg(mix) - 1.5, `the ceiling set's average ceiling (${avg(hi).toFixed(1)}) is at least about the aggressive/balanced set's (${avg(mix).toFixed(1)}); measured gain on fresh slates is small (see docs/DFS_RESEARCH_LOG.md)`);
  assert.ok(hi.lineups[0].simChosenOn.p85 >= hi.reference.sim.p85 - 3, "its first pick was chosen for a ceiling at least about as high as the highest-projection lineup's");
  assert.ok(hi.lineups[0].simChosenOn.p85 >= Math.max(...hi.lineups.map((l) => l.simChosenOn.p85)) - 1.5, "the first pick, made before any overlap limit applies, had (about) the highest ceiling on the slates used for choosing");
  const ov = D.overlap(hi.lineups); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j) assert.ok(ov[i][j] <= 6, "still five genuinely different lineups");
  assert.match(D.explain(hi.lineups[0], rl).notes[0], /highest ceiling/);
  // with the overlap and exposure limits opened right up, it is the literal top five by ceiling
  const open = await D.generate(pool, M, { ...base, plan: ["ceiling", "ceiling", "ceiling", "ceiling", "ceiling"], maxShared: 8, maxExposure: 5 });
  assert.ok(avg(open) >= avg(hi) - 1.5, `opening the limits does not lower the ceilings (${avg(open).toFixed(1)} vs ${avg(hi).toFixed(1)})`); assert.strictEqual(new Set(open.lineups.map((l) => l.key)).size, 5);
});

test("honest numbers: lineups are built, chosen and reported on three separate sets of simulated slates", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic");
  const r = await D.generate(pool, M, { rules: rl, contest: { kind: "tournament", field: 100000 }, plan: ["aggressive", "aggressive", "balanced"], genSims: 300, sims: 500, reportSims: 800, seed: 3 });
  assert.strictEqual(r.reportSims, 800); assert.strictEqual(r.sims, 1600); assert.match(r.fieldNote, /NOT used to build or choose/);
  r.lineups.forEach((l) => { assert.ok(l.simChosenOn && l.sim !== l.simChosenOn, "the numbers it was chosen on are kept apart from the numbers shown"); assert.strictEqual(l.ceil, l.sim.p85); assert.strictEqual(l.floor, l.sim.p15); });
  assert.ok(r.set.anyCash >= Math.max(...r.lineups.map((l) => l.sim.cash)) - 1e-9 && r.set.anyCash <= 1, "the set beats the cash line at least as often as its best lineup");
  assert.ok(r.set.anyTop >= Math.max(...r.lineups.map((l) => l.sim.top1)) - 1e-9); assert.ok(r.reference.sim.p85 > r.reference.sim.p15);
});

test("the overlap and exposure limits are kept, by strong lineups built for each later spot, not loosened", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), plan = ["aggressive", "aggressive", "aggressive", "balanced", "balanced"];
  for (const [maxShared, maxExposure] of [[6, 4], [4, 2], [5, 3]]) {
    const r = await D.generate(pool, M, { rules: rl, plan, genSims: 300, sims: 500, reportSims: 500, seed: 11, maxShared, maxExposure });
    assert.strictEqual(r.lineups.length, 5); assert.ok(!r.warnings.some((w) => /loosened/.test(w)), `limits ${maxShared}/${maxExposure}: ` + r.warnings.join(" | "));
    const ov = D.overlap(r.lineups); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j) assert.ok(ov[i][j] <= maxShared, `two lineups share ${ov[i][j]}, limit ${maxShared}`);
    assert.ok(D.exposure(r.lineups)[0].count <= maxExposure, `a player is in ${D.exposure(r.lineups)[0].count} lineups, limit ${maxExposure}`); r.lineups.forEach((l) => assert.deepStrictEqual(D.validateLineup(l, rl), []));
  }
  const dflt = await D.generate(pool, M, { rules: rl, plan, genSims: 300, sims: 500, reportSims: 500, seed: 11 }), o = D.overlap(dflt.lineups);
  assert.ok(Math.max(...o.flatMap((row, i) => row.filter((_, j) => j !== i))) <= 6 && D.exposure(dflt.lineups)[0].count <= 4, "defaults: share at most 6 of 9, a player in at most 4 of 5");
});

test("the assumed field is spread out like a real one and ignores your locks", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), lock = P(pool, "Joe Burrow");
  const r = await D.generate(pool, M, { rules: rl, plan: ["aggressive"], genSims: 200, sims: 300, reportSims: 300, seed: 2, locks: [lock.id], debugField: true }), f = r.fieldLineups, cnt = {};
  f.forEach((l) => l.slots.forEach((x) => { cnt[x.player.id] = (cnt[x.player.id] || 0) + 1; })); const top = Math.max(...Object.values(cnt)) / f.length;
  assert.ok(f.length >= 100, f.length + " field lineups"); assert.ok(top < 0.6, `the most popular player is in ${(100 * top).toFixed(0)}% of the field, not in every lineup`); assert.ok(Object.keys(cnt).length >= 60, "many different players are used");
  assert.ok((cnt[lock.id] || 0) / f.length < 0.9, "your lock is not forced on the field"); f.forEach((l) => assert.deepStrictEqual(D.validateLineup(l, rl), [])); assert.ok(r.lineups[0].slots.some((x) => x.player.id === lock.id));
});

test("a locked player who is listed out stays in the lineup, with a warning", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), p = P(pool, "Mike Evans"); p.out = true; p.status = "O";
  const r = await D.generate(pool, M, { rules: rl, plan: ["balanced"], genSims: 200, sims: 300, reportSims: 300, locks: [p.id] });
  assert.strictEqual(r.error, undefined); assert.ok(r.lineups[0].slots.some((x) => x.player.id === p.id)); assert.ok(r.warnings.some((w) => /Mike Evans is locked but listed O/.test(w)));
  const free = await D.generate(pool, M, { rules: rl, plan: ["balanced"], genSims: 200, sims: 300, reportSims: 300 }); assert.ok(!free.lineups[0].slots.some((x) => x.player.id === p.id), "without the lock an out player is never used");
});

test("top 3 game totals: only those games' quarterbacks lead stacks (manual rule and All in style); nothing changes without a line", async () => {
  const gm = {}; main.players.forEach((p) => { if (p.game) gm[p.game] = p; });
  const keys = Object.keys(gm), games = keys.map((k, i) => { const [a, h] = k.split("@"); return { g: "x" + i, away: a, home: h, total: 40 + i }; });
  const pool = poolOf(main, { games }), rl = D.rules("dk:classic"), base = { rules: rl, genSims: 300, sims: 500, reportSims: 500, seed: 4 };
  const top = D.topTotalGames(pool, 3); assert.deepStrictEqual(top.slice().sort(), keys.slice(-3).sort(), "the three highest totals");
  assert.strictEqual(P(pool, main.players[0].name).gameTotal !== null, true);
  assert.deepStrictEqual(D.topTotalGames(poolOf(main), 3), [], "no betting lines: no games");
  const r = await D.generate(pool, M, { ...base, plan: ["aggressive", "aggressive", "ceiling", "balanced"], stackGames: top });
  r.lineups.filter((l) => l.type !== "balanced").forEach((l) => { const st = D.stackOf(l); assert.ok(st.qb && top.indexOf(st.qb.game) >= 0 && st.pass.length >= 1, st.label); });
  const sp = D.styleSpecs("allin", 2), a = await D.generate(pool, M, { ...base, specs: sp.specs, risk: sp.risk, stackGames: top });
  a.lineups.forEach((l) => { const st = D.stackOf(l); assert.ok(st.qb && top.indexOf(st.qb.game) >= 0 && st.pass.length >= 2, "All in: " + st.label); });
});

test("stack rule: aggressive and highest-ceiling lineups are built around the stack asked for; balanced ones and single games are left alone", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), base = { rules: rl, genSims: 300, sims: 500, reportSims: 500, seed: 4 };
  const r = await D.generate(pool, M, { ...base, plan: ["aggressive", "aggressive", "ceiling", "balanced"], stack: { min: 2, bringBack: true } });
  assert.strictEqual(r.lineups.length, 4); assert.ok(!r.warnings.some((w) => /loosened/.test(w)), r.warnings.join(" | "));
  r.lineups.filter((l) => l.type !== "balanced").forEach((l) => { const st = D.stackOf(l); assert.ok(st.qb && st.pass.length >= 2, "quarterback with two of his pass catchers: " + st.label);
    assert.ok(st.pass.every((p) => p.team === st.qb.team && (p.pos === "WR" || p.pos === "TE"))); assert.ok(st.back.length >= 1 && st.back.every((p) => p.team === st.qb.opp), "and a player from the other team"); assert.deepStrictEqual(D.validateLineup(l, rl), []); });
  const one = await D.generate(pool, M, { ...base, plan: ["aggressive", "aggressive"], stack: { min: 1 } }); one.lineups.forEach((l) => assert.ok(D.stackOf(l).pass.length >= 1));
  const sdPool = poolOf(sd), sdRl = D.rules("dk:showdown"), s1 = await D.generate(sdPool, M, { ...base, rules: sdRl, plan: ["aggressive"], stack: { min: 2, bringBack: true } }); assert.strictEqual(s1.lineups.length, 1); assert.deepStrictEqual(D.validateLineup(s1.lineups[0], sdRl), []);
  const lock = P(pool, "C.J. Stroud") || pool.players.filter((p) => p.pos === "QB" && p.proj !== null)[3], lk = await D.generate(pool, M, { ...base, plan: ["aggressive"], stack: { min: 1 }, locks: [lock.id] });
  assert.strictEqual(D.stackOf(lk.lineups[0]).qb.id, lock.id, "a quarterback you lock is the one the stack is built around"); assert.ok(D.stackOf(lk.lineups[0]).pass.length >= 1);
});

// ---- after the games: what a saved lineup scored (the refresh's graded results, data/dfs_results.json)
const RES = { generated_at: "2026-12-01T12:00:00+00:00", weeks: [{ season: 2026, week: 12, complete: false,
  games: { "2026_12_AAA_BBB": { away: "AAA", home: "BBB", kickoff_et: "2026-11-29T13:00", late: false, score: [20, 17] }, "2026_12_CCC_LAR": { away: "CCC", home: "LA", kickoff_et: "2026-11-30T20:15", late: false },
           "2026_12_DDD_EEE": { away: "DDD", home: "EEE", kickoff_et: "2026-11-26T13:00", late: true, score: [3, 30] } },
  cols: ["name", "team", "pos", "game", "dk", "fd", "dk_proj", "fd_proj"],
  players: [["Quinn Back Jr.", "AAA", "QB", "2026_12_AAA_BBB", 24.5, 23.5, 18, 17.5], ["Rex Runner", "BBB", "RB", "2026_12_AAA_BBB", 12.3, 10.8, 14, 12], ["AAA", "AAA", "DST", "2026_12_AAA_BBB", 7, 7, 6, 6],
            ["Kip Kicker", "BBB", "K", "2026_12_AAA_BBB", 9, 9, 8, 8], ["Wes Wideout", "EEE", "WR", "2026_12_DDD_EEE", 31.4, 27.9, 15, 13]] }] };
const at = (iso) => Date.parse(iso), slot = (slot, name, pos, team, startMs, extra) => Object.assign({ slot, name, pos, team, startMs, proj: 10, captain: false }, extra || {});
test("results: a saved lineup is scored from graded games with the site's own points; unfinished games wait", () => {
  const saved = { slots: [slot("QB", "Quinn Back", "QB", "AAA", at("2026-11-29T18:00:00Z")), slot("RB", "Rex Runner", "RB", "BBB", at("2026-11-29T18:00:00Z")), slot("DST", "Aardvarks", "DST", "AAA", at("2026-11-29T18:00:00Z")),
    slot("WR", "Late Starter", "WR", "LAR", at("2026-12-01T01:15:00Z")), slot("WR", "Wes Wideout", "WR", "EEE", at("2026-11-26T18:00:00Z"))] };
  const dk = D.gradeLineup(saved, RES, "dk", 1), fd = D.gradeLineup(saved, RES, "fd", 1);
  assert.deepStrictEqual(dk.rows.map((r) => [r.state, r.pts]), [["final", 24.5], ["final", 12.3], ["final", 7], ["pending", null], ["final", 31.4]]);   // "Jr." and the site's team code (LAR) still match
  assert.strictEqual(dk.total, 75.2); assert.strictEqual(dk.counted, 4); assert.strictEqual(dk.pending, 1); assert.strictEqual(dk.complete, false); assert.strictEqual(dk.late, 1);
  assert.strictEqual(fd.total, 69.2, "FanDuel's points, not DraftKings'");
});
test("results: no stat line in a graded game is zero; the captain's points are multiplied; nothing is invented", () => {
  const t = at("2026-11-29T18:00:00Z"), sd = { slots: [slot("CPT", "Quinn Back Jr.", "QB", "AAA", t, { captain: true }), slot("FLEX", "Rex Runner", "RB", "BBB", t), slot("FLEX", "Kip Kicker", "K", "BBB", t), slot("FLEX", "Inactive Ian", "WR", "BBB", t)] };
  const g = D.gradeLineup(sd, RES, "dk", 1.5);
  assert.deepStrictEqual(g.rows.map((r) => [r.state, r.pts]), [["final", 36.75], ["final", 12.3], ["final", 9], ["nostat", 0]]); assert.strictEqual(g.total, 58.05); assert.strictEqual(g.complete, true); assert.strictEqual(g.noStat, 1);
  // a lineup from another week (same team, kickoff a week later) is not scored with this week's game
  const other = D.gradeLineup({ slots: [slot("QB", "Quinn Back", "QB", "AAA", at("2026-12-06T18:00:00Z"))] }, RES, "dk", 1);
  assert.deepStrictEqual([other.counted, other.unknown, other.total, other.complete], [0, 1, 0, false]);
  // no game time in the salary file: the lineup's save time places it
  const noTime = D.gradeLineup({ slots: [slot("QB", "Quinn Back", "QB", "AAA", null)] }, RES, "dk", 1, { savedAt: "2026-11-28T15:00:00Z" }); assert.strictEqual(noTime.total, 24.5);
  assert.strictEqual(D.gradeLineup({ slots: [slot("QB", "Quinn Back", "QB", "AAA", null)] }, RES, "dk", 1).unknown, 1);
  assert.deepStrictEqual(D.gradeLineup({ slots: [slot("QB", "Quinn Back", "QB", "AAA", t)] }, null, "dk", 1).counted, 0, "no results file: nothing is scored");
});

test("choosing a contest: house cut, fee filter, payouts scaled to the real prize pool, and a ranking for built lineups", async () => {
  assert.ok(Math.abs(D.houseCut({ fee: 20, field: 100, prizes: 1700 }) - 0.15) < 1e-9); assert.strictEqual(D.houseCut({ fee: 0, field: 100, prizes: 10 }), null);
  assert.ok(D.feeIn({ fee: 5 }, 0, 5) && !D.feeIn({ fee: 5.5 }, 0, 5) && D.feeIn({ fee: 600 }, 500.01, null) && D.feeIn({ fee: 3 }, null, null));
  assert.ok(D.isCash({ kind: "double_up" }) && !D.isCash({ kind: "tournament" }));
  // a random entrant gets back what the contest pays out; better finishes pay more
  const gpp = { kind: "tournament", fee: 20, field: 100000, prizes: 1700000 }, bp = D.bandPayouts(gpp, 150);
  const mean = bp.band.reduce((t, x) => t + x, 0) / bp.band.length; assert.ok(Math.abs(mean - 0.85) < 1e-6, String(mean)); assert.ok(bp.band[0] > bp.band[5] && bp.band[5] >= bp.band[100]);
  assert.strictEqual(bp.band[150], 0, "the bottom of the field is not paid");
  const du = D.bandPayouts({ kind: "double_up", fee: 10, field: 100, prizes: 900 }, 150); assert.ok(Math.abs(du.band[0] - 2) < 1e-6 && du.band[150] === 0);
  const pool = poolOf(main), rl = D.rules("dk:classic");
  const res = await D.generate(pool, M, { rules: rl, contest: { kind: "tournament", field: 10000 }, plan: ["aggressive", "aggressive", "balanced"], genSims: 200, sims: 300, reportSims: 400, candidates: 80, seed: 9 });
  assert.strictEqual(res.report.vecs.length, 3); assert.strictEqual(res.report.fsort.length, 400); assert.strictEqual(res.report.sims, 400);
  const list = [
    { id: 1, name: "Big GPP", fee: 20, field: 100000, max_per_user: 150, prizes: 1700000, kind: "tournament" },
    { id: 2, name: "Single entry", fee: 20, field: 500, max_per_user: 1, prizes: 8500, kind: "tournament" },
    { id: 3, name: "Double up", fee: 5, field: 200, max_per_user: 1, prizes: 900, kind: "double_up" },
    { id: 4, name: "Full already", fee: 5, field: 200, max_per_user: 2, prizes: 900, kind: "double_up" }];
  const fit = D.contestFit(res, list, { have: { 4: 2 } }), by = Object.fromEntries(fit.map((r) => [r.contest.id, r]));
  assert.strictEqual(by[1].entries, 3); assert.strictEqual(by[2].entries, 1, "a single-entry contest takes one lineup"); assert.ok(by[4].full, "no room left where you already have the maximum");
  assert.strictEqual(fit[fit.length - 1].contest.id, 4, "a full contest ranks last");
  fit.filter((r) => !r.full).forEach((r) => { assert.ok(r.back > 0 && r.anyCash >= 0 && r.anyCash <= 1 && r.anyTop <= r.anyCash + 1e-9, JSON.stringify(r)); assert.strictEqual(r.lineups.length, r.entries); });
  assert.ok(by[3].cashEach > by[1].cashEach, "a double-up's cash line is easier to reach than a big tournament's");
  for (let i = 1; i < fit.length - 1; i++) assert.ok(fit[i - 1].back >= fit[i].back, "sorted by prize money back per $1");
  assert.deepStrictEqual(D.contestFit({}, list), [], "no built lineups, no ranking");
});

test("the builder decides: setups that suit the contest, judged on shared fresh slates, best prize money back kept", async () => {
  const gppS = D.autoSetups({ kind: "tournament", field: 100000 }, 5), cashS = D.autoSetups({ kind: "double_up", field: 100 }, 3), one = D.autoSetups({ kind: "tournament", field: 100000 }, 1);
  assert.ok(gppS.every((s) => s.plan.length === 5) && gppS.some((s) => s.plan.every((t) => t === "aggressive")), "a big tournament tries lineups that chase first place");
  assert.ok(!gppS.some((s) => s.plan.every((t) => t === "balanced")), "a big top-heavy tournament does not try all-steady sets");
  assert.ok(cashS.every((s) => s.plan.filter((t) => t === "balanced").length >= 1) && cashS[0].plan.every((t) => t === "balanced"), "a double-up tries steady lineups");
  assert.strictEqual(new Set(one.map((s) => s.plan.join() + s.risk + s.value)).size, one.length, "no setup is tried twice");
  assert.ok(D.autoSetups({ kind: "tournament", field: 200 }, 3).some((s) => s.plan.every((t) => t === "balanced")), "a small tournament also tries steady lineups");
  const pool = poolOf(main), rl = D.rules("dk:classic"), contest = { kind: "tournament", fee: 20, field: 50000, prizes: 850000 };
  const res = await D.autoBuild(pool, M, { rules: rl, contest, genSims: 150, sims: 200, reportSims: 200, judgeSims: 300, candidates: 50, seed: 4 }, 3);
  assert.ok(!res.error, res.error); assert.strictEqual(res.lineups.length, 3); assert.ok(res.report && res.report.vecs.length === 3, "the kept set still ranks contests");
  const a = res.auto; assert.ok(a && a.tried.length >= 3 && a.tried.filter((t) => t.picked).length === 1);
  assert.ok(a.tried[0].picked && a.back === a.tried[0].back, "the kept setup is the one with the most prize money back");
  for (let i = 1; i < a.tried.length; i++) assert.ok(a.tried[i - 1].back >= a.tried[i].back);
  assert.deepStrictEqual(res.lineups.map((l) => l.type), a.picked.plan.map((t) => t), "the lineups are the kept setup's");
  assert.strictEqual(res.fieldLineups, undefined, "the assumed field is not kept on the result");
});

test("build around players: the builder decides the setup with the players you pick in every lineup and the ones you leave out in none", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), contest = { kind: "tournament", fee: 20, field: 50000, prizes: 850000 };
  const P = pool.players.filter((p) => p.proj !== null && !p.out).sort((a, b) => b.proj - a.proj);
  const qb = P.find((p) => p.pos === "QB"), wr = P.find((p) => p.pos === "WR" && p.team === qb.team) || P.find((p) => p.pos === "WR"), out = P.find((p) => p.pos === "RB");
  const res = await D.autoBuild(pool, M, { rules: rl, contest, locks: [qb.id, wr.id], exclude: { [out.id]: 1 }, genSims: 150, sims: 200, reportSims: 200, judgeSims: 300, candidates: 50, seed: 4 }, 3);
  assert.ok(!res.error, res.error); assert.strictEqual(res.lineups.length, 3);
  res.lineups.forEach((l) => { const ids = l.slots.map((x) => x.player.id);
    assert.ok(ids.includes(qb.id) && ids.includes(wr.id), "each picked player is in every lineup");
    assert.ok(!ids.includes(out.id), "a player left out is in none");
    assert.ok(l.salary <= rl.cap, "the rest is filled within the cap"); });
  assert.ok(res.auto && res.auto.tried.length >= 3, "the builder still tries setups for the contest");
  const dear = P.filter((p) => p.pos !== "DST").sort((a, b) => b.salary - a.salary).slice(0, 7);
  const bad = await D.autoBuild(pool, M, { rules: rl, contest, locks: dear.map((p) => p.id), genSims: 60, sims: 60, reportSims: 60, judgeSims: 60, candidates: 10, seed: 4 }, 2);
  assert.ok(bad.error, "locks over the cap give a plain error, not a lineup");
});

const twoBacks = (l) => { const c = {}; l.slots.forEach((x) => { if (x.player.pos === "RB") c[x.player.team] = (c[x.player.team] || 0) + 1; }); return Object.values(c).some((v) => v > 1); };
const defVsQbCaptain = (l) => l.slots[0].player.pos === "QB" && l.slots.some((x) => x.player.pos === "DST" && x.player.team !== l.slots[0].player.team);

test("single-game rules: one running back per team unless switched off; the defense rule only when asked; locks win; the assumed field ignores both", async () => {
  const rl = D.rules("dk:showdown"), pool = poolOf(sd), Pl = pool.players.filter((p) => p.proj !== null && !p.out); Pl.forEach((p, i) => { p._v = i; });
  const rbs = Pl.filter((p) => p.pos === "RB"), team = Object.keys(rbs.reduce((m, p) => { m[p.team] = (m[p.team] || 0) + 1; return m; }, {})).find((t) => rbs.filter((p) => p.team === t).length >= 2);
  assert.ok(team, "the fixture has a team with two projected running backs");
  const [a, b] = rbs.filter((p) => p.team === team).sort((x, y) => x.salary - y.salary), val = Float64Array.from(Pl.map((p) => (p === a || p === b ? 60 : p.proj)));
  const free = D.mkLineup(D.solve(Pl, val, rl, {}), rl), ruled = D.mkLineup(D.solve(Pl, val, rl, { sg: { oneRb: true } }), rl);
  assert.ok(twoBacks(free), "without the rule the two most valuable backs of one team are both used");
  assert.ok(!twoBacks(ruled) && D.validateLineup(ruled, rl).length === 0, "with the rule only one of them is, and the lineup is still legal");
  const both = D.mkLineup(D.solve(Pl, val, rl, { sg: { oneRb: true }, locked: [a, b] }), rl);
  assert.ok(both.slots.some((x) => x.player === a) && both.slots.some((x) => x.player === b), "locked players are never dropped for the rule");
  // a quarterback worth the captain spot and the other team's defense worth a spot
  const qb = Pl.filter((p) => p.pos === "QB").sort((x, y) => y.proj - x.proj)[0], dst = Pl.find((p) => p.pos === "DST" && p.team !== qb.team), v2 = Float64Array.from(Pl.map((p) => (p === qb ? 80 : p === dst ? 40 : p.proj)));
  assert.ok(defVsQbCaptain(D.mkLineup(D.solve(Pl, v2, rl, {}), rl)), "without the rule the pairing is used when the values say so");
  const nd = D.mkLineup(D.solve(Pl, v2, rl, { sg: { noDstVsQb: true } }), rl);
  assert.ok(!defVsQbCaptain(nd) && D.validateLineup(nd, rl).length === 0, "with the rule it is not");
  // the builder: the one-back rule is the default for single games, the defense rule is not
  const plan = ["aggressive", "aggressive", "aggressive", "balanced", "balanced"], base = { rules: rl, contest: { kind: "tournament", field: 10000 }, plan, sims: 400, genSims: 300, reportSims: 400, candidates: 120, debugField: true };
  const def = await D.generate(poolOf(sd), M, base);
  assert.deepStrictEqual(def.single, { oneRb: true, noDstVsQb: false }); assert.strictEqual(def.lineups.length, 5);
  assert.ok(def.lineups.every((l) => !twoBacks(l)), "no built lineup has two backs from one team");
  assert.ok(def.fieldLineups.some(twoBacks), "the assumed field (other people's lineups) is not held to your rule");
  const off = await D.generate(poolOf(sd), M, { ...base, single: { oneRb: false } }); assert.deepStrictEqual(off.single, { oneRb: false, noDstVsQb: false });
  const strict = await D.generate(poolOf(sd), M, { ...base, single: { oneRb: true, noDstVsQb: true } }); assert.ok(strict.lineups.every((l) => !twoBacks(l) && !defVsQbCaptain(l)));
  const lk = await D.generate(poolOf(sd), M, { ...base, locks: [a.id, b.id] });
  assert.ok(lk.lineups.every(twoBacks) && lk.warnings.some((w) => /one-back-per-team rule is not applied/.test(w)), "two locked backs from one team are kept, and the page is told");
  assert.strictEqual((await D.generate(poolOf(main), M, { rules: D.rules("dk:classic"), plan: ["aggressive"], sims: 300, genSims: 200, reportSims: 300, candidates: 60 })).single, null, "multi-game slates have no such rule");
});

test("game scripts: the lifts are the measured ones; roles by projection rank; a scripted copy of the pool leaves the original alone", () => {
  const meas = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "research", "game_scripts_results.json"), "utf8"));
  ["controls", "controlled", "shootout", "low"].forEach((k) => assert.deepStrictEqual(D.SCRIPT_LIFT[k], meas.lift[k], "lift table for " + k + " equals research/game_scripts_results.json"));
  assert.deepStrictEqual(D.SCRIPT_LINE.fav7, [meas.line["favoured by 7+"].controls, meas.line["favoured by 7+"].controlled]);
  assert.deepStrictEqual(D.SCRIPT_LINE.fav3, [meas.line["favoured by 3 to 6.5"].controls, meas.line["favoured by 3 to 6.5"].controlled]);
  assert.deepStrictEqual(D.SCRIPT_LINE.even, [meas.line["within 2.5 either way"].controls, meas.line["within 2.5 either way"].controlled]);
  assert.deepStrictEqual([D.SCRIPT_LINE.total48, D.SCRIPT_LINE.totalMid, D.SCRIPT_LINE.totalLow], ["total 48+", "total 42.5 to 47.5", "total under 42.5"].map((k) => [meas.line[k].shootout, meas.line[k].low]));
  // the line: home favoured by 6.5 with a low total
  const o = D.scriptOdds({ away: "LV", home: "CLE", total: 41.5, implied: { LV: 17.5, CLE: 24 } });
  assert.deepStrictEqual(o, { home: 0.315, away: 0.1, shootout: 0.121, low: 0.251 }); assert.strictEqual(D.scriptOdds({ away: "LV", home: "CLE" }), null, "no line, no ranking");
  assert.deepStrictEqual(D.scriptOdds({ away: "A", home: "B", total: 50, implied: { A: 29, B: 21 } }), { home: 0.059, away: 0.499, shootout: 0.307, low: 0.115 });
  assert.strictEqual(D.scriptSide("home", "CLE", "LV@CLE"), "controls"); assert.strictEqual(D.scriptSide("home", "LV", "LV@CLE"), "controlled"); assert.strictEqual(D.scriptSide("away", "LV", "LV@CLE"), "controls"); assert.strictEqual(D.scriptSide("shootout", "LV", "LV@CLE"), "shootout");
  assert.strictEqual(D.scriptLabel("away", "LV@CLE"), "LV controls"); assert.strictEqual(D.scriptLabel("low", "LV@CLE", true), "LV @ CLE: low-scoring");
  const pool = poolOf(sd), before = JSON.stringify(pool.players.map((p) => [p.id, p.proj, p.floor, p.ceil])), role = D.scriptRoles(pool.players), g = pool.players[0].game, home = g.split("@")[1];
  const wr = pool.players.filter((p) => p.pos === "WR" && p.team === home && p.proj !== null).sort((x, y) => y.proj - x.proj);
  assert.deepStrictEqual(wr.slice(0, 4).map((p) => role[p.id]), ["WR1", "WR2", "WR3", "WR3"].slice(0, Math.min(4, wr.length)), "receivers ranked by projection; the fourth takes the third's lift");
  const sp = D.applyScripts(pool, M, { [g]: "home" }), by = Object.fromEntries(sp.players.map((p) => [p.id, p]));
  assert.strictEqual(JSON.stringify(pool.players.map((p) => [p.id, p.proj, p.floor, p.ceil])), before, "the pool handed in is unchanged");
  pool.players.filter((p) => p.proj !== null).forEach((p) => { const f = D.SCRIPT_LIFT[p.team === home ? "controls" : "controlled"][role[p.id]]; const q = by[p.id];
    assert.ok(Math.abs(q.proj - p.proj * f) < 1e-9 && q.lift === f && q.baseProj === p.proj, p.name + " is multiplied by his role's lift");
    if (p.proj > 1 && f !== 1) assert.ok(f > 1 ? q.ceil > p.ceil && q.floor >= p.floor : q.ceil < p.ceil && q.floor <= p.floor, p.name + ": floor and ceiling move with the projection"); });
  const hd = pool.players.find((p) => p.pos === "DST" && p.team === home), ad = pool.players.find((p) => p.pos === "DST" && p.team !== home);
  assert.ok(by[hd.id].proj > hd.proj * 1.6 && by[ad.id].proj < ad.proj * 0.34, "the defense of the team in control gains most; the other loses most");
  // a game that is not scripted is untouched
  const mp = poolOf(main), g1 = mp.players[0].game, ms = D.applyScripts(mp, M, { [g1]: "shootout" });
  ms.players.forEach((q, i) => { const p = mp.players[i]; if (p.game !== g1) assert.ok(q.proj === p.proj && q.lift === 1); });
  assert.ok(ms.players.some((q) => q.game === g1 && q.lift > 1.2));
});

test("script sets: one labeled lineup per script after the builder's own best, measured the ordinary way; one script for every lineup; saved with its label", async () => {
  const rl = D.rules("dk:showdown"), pool = poolOf(sd), g = pool.players[0].game, [away, home] = g.split("@"), base = { rules: rl, contest: { kind: "tournament", field: 10000 }, sims: 400, genSims: 300, reportSims: 500, candidates: 120 };
  assert.match((await D.scriptBuild(pool, M, base, 5, {})).error, /Pick a script/);
  const odds = { [g]: D.scriptOdds({ away, home, total: 41.5, implied: { [away]: 17.5, [home]: 24 } }) }, res = await D.scriptBuild(pool, M, base, 5, { spread: g, odds });
  assert.strictEqual(res.error, undefined); assert.strictEqual(res.lineups.length, 5); assert.strictEqual(new Set(res.lineups.map((l) => l.key)).size, 5, "five different lineups");
  assert.strictEqual(res.lineups[0].script, null); assert.strictEqual(res.lineups[0].type, "aggressive");
  assert.deepStrictEqual(res.script.order, ["home", "low", "shootout", "away"], "most likely script first, by the line");
  assert.deepStrictEqual(res.lineups.slice(1).map((l) => l.script[0].label), [home + " controls", "low-scoring", "shootout", away + " controls"]);
  const byId = Object.fromEntries(pool.players.map((p) => [p.id, p]));
  res.lineups.forEach((l, i) => { assert.deepStrictEqual(D.validateLineup(l, rl, byId), [], "lineup " + (i + 1) + " is legal"); assert.ok(!twoBacks(l), "the one-back rule holds in script lineups too");
    l.slots.forEach((x) => assert.strictEqual(x.player, byId[x.player.id], "lineups hold the slate's own players, not the scripted copies"));
    const plain = l.slots.reduce((s, x) => s + (x.captain ? 1.5 : 1) * x.player.proj, 0); assert.ok(Math.abs(l.proj - plain) < 1e-6, "the projection shown is the ordinary one");
    assert.ok(l.sim && l.sim.p15 <= l.sim.p50 && l.sim.p50 <= l.sim.p85 && l.floor === l.sim.p15 && l.ceil === l.sim.p85); });
  res.lineups.slice(1).forEach((l) => { assert.strictEqual(l.type, "script"); const sp = D.applyScripts(pool, M, { [g]: l.script[0].id }), q = Object.fromEntries(sp.players.map((p) => [p.id, p]));
    const adj = l.slots.reduce((s, x) => s + (x.captain ? 1.5 : 1) * q[x.player.id].proj, 0); assert.ok(Math.abs(l.scriptProj - adj) < 1e-6, "scriptProj is the projection with that script's lifts"); });
  const sh = res.lineups.find((l) => l.script && l.script[0].id === "shootout"), lo = res.lineups.find((l) => l.script && l.script[0].id === "low");
  assert.ok(sh.scriptProj > sh.proj && lo.scriptProj < lo.proj, "a shootout lifts the lineup built for it; a low-scoring game lowers even its own lineup");
  assert.ok(res.set.anyTop >= Math.max(...res.lineups.map((l) => l.sim.top1)) - 1e-9 && res.report.vecs.length === 5 && res.reference.sim, "set-level numbers and the contest ranking data are there");
  assert.match(res.fieldNote, /ordinary projections \(no script\)/);
  // three lineups: the builder's best and the two most likely scripts; no line: the fixed order
  const three = await D.scriptBuild(poolOf(sd), M, base, 3, { spread: g, odds }); assert.deepStrictEqual(three.lineups.map((l) => (l.script ? l.script[0].id : null)), [null, "home", "low"]);
  const noLine = await D.scriptBuild(poolOf(sd), M, base, 3, { spread: g }); assert.deepStrictEqual(noLine.lineups.map((l) => (l.script ? l.script[0].id : null)), [null, "home", "away"]);
  // one script for every lineup
  const fx = await D.scriptBuild(poolOf(sd), M, base, 3, { scripts: { [g]: "away" } });
  assert.strictEqual(fx.lineups.length, 3); assert.ok(fx.lineups.every((l) => l.script[0].label === away + " controls" && l.type === "aggressive" && l.scriptProj !== null));
  // a locked captain and an excluded player are respected by every script lineup
  const cap = pool.players.filter((p) => p.proj !== null && p.pos === "WR").sort((x, y) => y.proj - x.proj)[0], out = pool.players.filter((p) => p.proj !== null && p.pos === "QB").sort((x, y) => y.proj - x.proj)[0];
  const lk = await D.scriptBuild(poolOf(sd), M, { ...base, cptLock: cap.id, exclude: { [out.id]: 1 } }, 5, { spread: g });
  assert.ok(lk.lineups.length >= 3 && lk.lineups.every((l) => l.slots[0].player.id === cap.id && !l.slots.some((x) => x.player.id === out.id)));
  // saved and read back with its label
  const packed = D.pack(res.lineups[1]); assert.strictEqual(packed.script, home + " controls"); assert.ok(Math.abs(packed.scriptProj - res.lineups[1].scriptProj) < 1e-9);
  const back = D.unpack(packed, pool, rl); assert.strictEqual(back.script, home + " controls"); assert.strictEqual(D.pack(back).script, home + " controls"); assert.strictEqual(D.pack(res.lineups[0]).script, null);
  // a multi-game slate: one game's scripts, labeled with the game
  const mp = poolOf(main), g1 = mp.players[0].game, cl = await D.scriptBuild(mp, M, { rules: D.rules("dk:classic"), contest: { kind: "tournament", field: 10000 }, sims: 300, genSims: 200, reportSims: 300, candidates: 60 }, 3, { spread: g1 });
  assert.strictEqual(cl.lineups.length, 3); assert.ok(cl.lineups[1].script[0].label.startsWith(g1.replace("@", " @ ") + ": ")); cl.lineups.forEach((l) => assert.deepStrictEqual(D.validateLineup(l, D.rules("dk:classic")), []));
});

// ---- learning from results (owner's item C): a made-up record of the real LV @ CLE slate, with invented scores
const fakeArchive = (weeks) => { const arc = { version: 1, weeks: {}, slates: {} };
  (weeks || ["2026-12"]).forEach((wk, wi) => { const players = {}, results = {};
    sd.players.forEach((p, i) => { const row = [p.pos === "DST" ? p.team + " defense" : p.name, p.team === "LV" ? "LV" : "CLE", p.pos, "g" + wi, p.avg > 0 ? p.avg : null, p.avg > 0 ? p.avg * 0.4 : null, p.avg > 0 ? p.avg * 1.8 : null];
      players["p" + i] = row; if (p.avg > 0) results["p" + i] = [row[0], row[1], p.pos, "g" + wi, Math.round((p.avg * (0.4 + ((i * 7 + wi * 3) % 11) / 6)) * 100) / 100, 0]; });
    arc.weeks[wk] = { season: 2026, week: +wk.split("-")[1], games: { ["g" + wi]: { away: "LV", home: "CLE", kickoff_et: "2026-11-29T20:20", score: wi === 0 ? [16, 13] : null } }, players, results: wi === 0 ? results : {} };
    arc.slates["s" + wi] = { site: "dk", format: "showdown", label: "LV @ CLE", start_et: "2026-11-29T20:20", games: [wi === 0 ? "LV@CLE 11/29/2026 08:20PM ET" : "LV@CLE 12/06/2026 08:20PM ET"], players: sd.players.map((p) => [p.name, p.pos, p.team, p.salary, 0, p.status || ""]) };
    if (wi > 0) arc.weeks[wk].games["g" + wi].kickoff_et = "2026-12-06T20:20"; });
  arc.slates.dup = Object.assign({}, arc.slates.s0); arc.slates.classic = { site: "dk", format: "classic", label: "Main", games: ["LV@CLE 11/29/2026 08:20PM ET", "NYG@IND 11/29/2026 01:00PM ET"], players: [] };
  return arc; };

test("learning: an archived single-game slate is rebuilt as the page reads it, with the real points; unfinished games wait", () => {
  const arc = fakeArchive(["2026-12", "2026-13"]), list = D.archiveList(arc), a = list[0];
  assert.strictEqual(list.length, 2, "one entry per game: the duplicate slate and the multi-game slate are left out");
  assert.deepStrictEqual(D.learnWeeks(arc), [{ week: "2026-12", slates: 1, final: 1 }, { week: "2026-13", slates: 1, final: 0 }]);
  assert.strictEqual(a.slate.key, "dk:showdown"); assert.strictEqual(a.slate.players.length, sd.players.length); assert.strictEqual(a.final, true); assert.strictEqual(list[1].final, false);
  a.slate.players.forEach((p, i) => { const o = sd.players[i]; assert.strictEqual(p.name, o.name); assert.strictEqual(p.salary, o.salary); assert.strictEqual(p.cptSalary, Math.round(o.salary * 1.5)); });
  const w = a.slate.players.find((p) => p.name === "Deshaun Watson"); assert.ok(a.act[w.id] > 0, "a player who played has his real points");
  assert.ok(a.slate.players.filter((p) => !(sd.players.find((o) => o.name === p.name && o.pos === p.pos).avg > 0)).every((p) => a.act[p.id] === 0), "no stat line is zero, never invented");
  assert.strictEqual(a.rows.length, sd.players.filter((p) => p.avg > 0).length, "only players who carried a projection get one");
  assert.deepStrictEqual(["home", "away", "shootout", "low", "close", null], [[10, 20], [27, 17], [27, 24], [16, 13], [23, 20], null].map(D.realizedScript), "scripts as measured: 10+ margin, 51+ points, 37 or fewer");
});

test("learning: the exact single-game search finds the true best lineup", () => {
  const a = D.archiveList(fakeArchive())[0], Pp = a.slate.players.filter((p) => a.act[p.id] > 0).filter((p, i) => i % 3 === 0), val = Pp.map((p) => a.act[p.id]), cap = 30000; let brute = -Infinity, over = 0;
  const rec = (start, picked, sal, pts, teams) => { if (picked === 5) { if (sal > cap) over++; if (sal <= cap && teams.size > 1 && pts > brute) brute = pts; return; }
    for (let i = start; i < Pp.length; i++) { if (Pp[i]._c) continue; const t = new Set(teams); t.add(Pp[i].team); rec(i + 1, picked + 1, sal + Pp[i].salary, pts + val[i], t); } };
  Pp.forEach((c, ci) => { c._c = true; rec(0, 0, c.cptSalary, 1.5 * val[ci], new Set([c.team])); c._c = false; });
  assert.ok(Pp.length === 11 && brute > 0 && over > 1000, `the cap binds: ${over} combinations cost too much`);
  assert.ok(Math.abs(D.bestShowdown(Pp, val, cap) - brute) < 1e-9, `exact ${D.bestShowdown(Pp, val, cap)} against every combination ${brute}`);
  assert.strictEqual(D.bestShowdown(Pp, val, 9000), null, "no legal lineup under an impossible cap");
});

test("learning: the rule proposes only on 5 of the last 6 weeks better with the pooled range above zero", () => {
  const good = [2, 3, 1.5, 2.5], bad = [-2, -1, -3, -2.5], v = (w) => D.learnVerdict(w);
  assert.strictEqual(v([good, good, good, good, good]).propose, false, "five weeks are not enough, however good");
  assert.strictEqual(v([good, good, good, good, good]).weeks, 5);
  assert.strictEqual(v([good, good, good, good, good, good]).propose, true);
  assert.strictEqual(v([good, bad.map((x) => x / 10), good, good, good, good]).propose, true, "5 of 6 better and the range above zero");
  assert.strictEqual(v([good, bad, bad, good, good, good]).propose, false, "4 of 6 is not enough");
  const noisy = v([[0.2], [0.1], [0.3], [0.2], [0.1], [-30, 0.1, 0.2]]); assert.strictEqual(noisy.better, 5); assert.strictEqual(noisy.agree, true); assert.strictEqual(noisy.above, false); assert.strictEqual(noisy.propose, false, "5 of 6 better but the range reaches below zero");
  assert.strictEqual(v([[1], [1.2], [0.9], [1.1], [1], [1.3]]).propose, false, "fewer than 8 slates in the six weeks");
  assert.strictEqual(v([bad, bad, bad, good, good, good, good, good, good]).propose, true, "only the last six weeks count");
  assert.strictEqual(v([good, good, good, good, good, good, bad, bad]).propose, false, "and a setting that stops working stops being proposed");
  assert.strictEqual(v([good, good, good, [], good, good]).propose, true, "a week with no finished slate is not a better week, but 5 of 6 still holds");
  assert.strictEqual(v([]).propose, false); assert.strictEqual(v([]).mean, null);
  const one = v([[1, -1, 3]]); assert.ok(Math.abs(one.mean - 1) < 1e-9 && Math.abs(one.hi - one.lo - 2 * 1.645 * 2 / Math.sqrt(3)) < 1e-9, "the range is the 90% range of the mean");
  const res = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "research", "learning_loop_results.json"), "utf8"));
  assert.strictEqual(D.LEARN.share, Math.round(res.winner_vs_ours.our_best_of_five_share_of_the_best_possible * 1000) / 1000); assert.strictEqual(D.LEARN.games, res.games);
  assert.strictEqual(D.LEARN.twoBacks, res.naive_from_winners.winner_had_two_backs_one_team); assert.strictEqual(D.LEARN.rbCaptain, res.naive_from_winners.winner_captain_was_a_running_back);
  assert.strictEqual(D.LEARN.dropRule, res.naive_from_winners["would_drop_the_one_back_rule (winner had two backs in 2+ of the last 4 contests)"]);
  assert.strictEqual(res.every_game["script set (truly good)"]["5 of 6 weeks better AND the 6-week range above zero"] >= 0.9, true, "the page's sentence about the rule: 90% for the real improvement");
  ["no defense vs quarterback captain (truly bad)", "captain by ceiling (truly bad)"].forEach((k) => assert.strictEqual(res.every_game[k]["5 of 6 weeks better AND the 6-week range above zero"], 0, "and never for a setting that hurt"));
});

test("learning: the weekly check replays today's settings and each candidate on real points, the same way every time", async () => {
  const arc = fakeArchive(["2026-12", "2026-13"]), opts = { seeds: [11], sims: 300 }, seen = [];
  const wk = await D.weeklyCheck(arc, M, "2026-12", opts, (f, l) => seen.push(f)), again = await D.weeklyCheck(arc, M, "2026-12", opts);
  assert.deepStrictEqual(wk, again, "same record, same answer"); assert.strictEqual(wk.n, 1); assert.strictEqual(wk.skipped, 0); assert.strictEqual(wk.v, D.LEARN.version); assert.strictEqual(seen[seen.length - 1], 1);
  const s = wk.slates[0]; assert.deepStrictEqual(Object.keys(s.c), D.LEARN.candidates.map((c) => c.id)); assert.strictEqual(s.ours, undefined, "lineups are not kept in the weekly record");
  assert.ok(s.top > 0 && s.b[0] <= s.top + 1e-9 && s.b[1] <= s.b[0], "the usual five never beat the best possible"); Object.values(s.c).forEach((c) => assert.ok(c[0] <= s.top + 1e-9 && c[1] <= c[0]));
  assert.strictEqual((await D.weeklyCheck(arc, M, "2026-13", opts)).n, 0, "a week with no finished game has nothing to check");
  const sum = D.learnSummary({ weeks: { "2026-12": wk } }); assert.strictEqual(sum.length, 3);
  sum.forEach((c) => { assert.strictEqual(c.verdict.propose, false, "one week can never propose a change"); assert.strictEqual(c.verdict.weeks, 1); assert.ok(Math.abs(c.weeks[0].best - (s.c[c.id][0] - s.b[0])) < 1e-9); assert.ok(Math.abs(c.average.mean - (s.c[c.id][1] - s.b[1])) < 1e-9); });
  const six = {}; ["2026-09", "2026-10", "2026-11", "2026-12", "2026-13", "2026-14"].forEach((k) => { six[k] = { slates: [0, 1].map(() => ({ b: [100, 80], c: { twoBacks: [103, 80], noDstVsQb: [98, 81], scriptSet: [100, 85] } })) }; });
  const s6 = D.learnSummary({ weeks: six }); assert.deepStrictEqual(s6.map((c) => c.verdict.propose), [true, false, false], "the decision is made on the best lineup of five"); assert.strictEqual(s6[2].average.propose, true);
  assert.deepStrictEqual(D.learnSummary({ weeks: { "2026-9": six["2026-09"], "2026-10": six["2026-10"] } })[0].weeks.map((w) => w.week), ["2026-9", "2026-10"], "weeks are read in order of week number");
});

test("learning: a recorded winner is checked and measured against the best possible and the usual five", async () => {
  const a = D.archiveList(fakeArchive())[0], by = (n) => a.slate.players.find((p) => p.name === n), ok = a.slate.players.filter((p) => a.act[p.id] > 0).sort((x, y) => x.salary - y.salary);
  const lv = ok.filter((p) => p.team === "LV"), cle = ok.filter((p) => p.team === "CLE"), six = [lv[0], lv[1], lv[2], cle[0], cle[1], cle[2]], picks = six.map((p, i) => ({ id: p.id, captain: i === 0 }));
  assert.deepStrictEqual(D.winnerCompare(a, picks.slice(1), null).problems, ["Pick the captain."]); assert.deepStrictEqual(D.winnerCompare(a, picks.slice(0, 4), null).problems, ["A single-game lineup is a captain and 5 more players."]);
  assert.ok(/twice/.test(D.winnerCompare(a, picks.slice(0, 5).concat([{ id: six[1].id, captain: false }]), null).problems.join(" ")));
  const rich = a.slate.players.slice().sort((x, y) => y.salary - x.salary).slice(0, 6); assert.ok(/over the \$50,000 cap/.test(D.winnerCompare(a, rich.map((p, i) => ({ id: p.id, captain: i === 0 })), null).problems.join(" ")));
  assert.ok(/from each team/.test(D.winnerCompare(a, lv.slice(0, 6).map((p, i) => ({ id: p.id, captain: i === 0 })), null).problems.join(" ")));
  const r = await D.replaySlate(a, M, { seeds: [11], sims: 300, candidates: [] }); assert.strictEqual(r.ours.length, 5); assert.ok(r.ours.every((o) => o.names.length === 6 && /^C: /.test(o.names[0])));
  const c = D.winnerCompare(a, picks, r.ours), want = 1.5 * a.act[six[0].id] + six.slice(1).reduce((s, p) => s + a.act[p.id], 0);
  assert.strictEqual(c.ok, true); assert.ok(Math.abs(c.score - want) < 0.01); assert.ok(c.score <= c.best + 1e-9 && Math.abs(c.shareOfBest - want / c.best) < 1e-3); assert.strictEqual(c.best, r.top);
  assert.strictEqual(c.split, "3-3"); assert.strictEqual(c.salary, six[0].cptSalary + six.slice(1).reduce((s, p) => s + p.salary, 0)); assert.strictEqual(c.left, 50000 - c.salary); assert.strictEqual(c.script, "low"); assert.deepStrictEqual(c.final, [16, 13]);
  assert.strictEqual(c.twoBacks, ["LV", "CLE"].some((t) => six.filter((p) => p.team === t && p.pos === "RB").length > 1)); assert.strictEqual(c.rbCaptain, six[0].pos === "RB");
  assert.ok(Math.abs(c.ours.best - Math.max(...r.ours.map((o) => o.score))) < 1e-9 && Math.abs(c.ours.shareOfBest - c.ours.best / c.best) < 1e-3 && c.ours.shareOfBest <= 1 + 1e-9);
  const qb = by("Deshaun Watson"), dst = a.slate.players.find((p) => p.pos === "DST" && p.team === "LV"), cheap = ok.filter((p) => p !== qb && p !== dst).slice(0, 4), flag = D.winnerCompare(a, [qb, dst].concat(cheap).map((p, i) => ({ id: p.id, captain: i === 0 })), null);
  assert.strictEqual(flag.ok, true, (flag.problems || []).join(" ")); assert.strictEqual(flag.dstVsQbCaptain, true); assert.strictEqual(flag.ours, null);
});

// ---- the injury report and the quarterback check (run 10's findings, built Dec 3)
test("quarterbacks: any dearer teammate is the starter, even by a small gap (Seattle, Week 12: $5,500 against $5,000)", () => {
  const sl = { site: "dk", players: [
    { id: "1", name: "Sam Darnold", pos: "QB", team: "SEA", opp: "SF", game: "SEA@SF", salary: 5500, status: "" }, { id: "2", name: "Drew Lock", pos: "QB", team: "SEA", opp: "SF", game: "SEA@SF", salary: 5000, status: "" },
    { id: "3", name: "Qb Even", pos: "QB", team: "SF", opp: "SEA", game: "SEA@SF", salary: 5000, status: "" }, { id: "4", name: "Qb Level", pos: "QB", team: "SF", opp: "SEA", game: "SEA@SF", salary: 5000, status: "" }] };
  const qb = (n, t) => ({ n, t, p: "QB", c: { pass_yds: 230, pass_td: 1.5, ints: 0.7, rush_yds: 15 }, u: {}, opp: { att: 31 } });
  const pool = D.buildPool(sl, { model: M, players: { a: qb("Drew Lock", "SEA"), b: qb("Qb Level", "SF") }, dst: {}, k: {} }, {});
  assert.strictEqual(P(pool, "Drew Lock").proj, null, "a 10% gap is enough now"); assert.match(P(pool, "Drew Lock").why, /DraftKings prices Sam Darnold as SEA's starter/);
  assert.ok(pool.warnings.some((w) => /SEA: the app's data had Drew Lock/.test(w)) && pool.warnings.some((w) => /SEA: no projection for Sam Darnold/.test(w)));
  assert.ok(P(pool, "Qb Level").proj > 10 && !pool.warnings.some((w) => /Qb Level's projection was withdrawn/.test(w)), "equal salaries name no starter, so nothing is withdrawn");
});

test("injury report: this week's Out and Doubtful leave the pool whatever the salary file says; last week's report changes nothing and says its week", async () => {
  const pl = (n, t, p, inj) => ({ n, t, p, c: p === "QB" ? { pass_yds: 230, pass_td: 1.5, ints: 0.7, rush_yds: 15 } : { rush_yds: 40, rec: 4, rec_yds: 45, rush_td: 0.3, rec_td: 0.25 }, u: {}, opp: { att: 31, car: 10, tgt: 6 }, inj: inj || null });
  const names = sd.players.filter((p) => ["RB", "WR", "TE"].includes(p.pos) && p.avg > 5).slice(0, 6), qbs = sd.players.filter((p) => p.pos === "QB").slice(0, 2), others = sd.players.filter((p) => !names.includes(p) && !qbs.includes(p) && p.pos !== "DST" && p.pos !== "K");
  const [out, doubt, quest, questOff, clean, inact] = names, tag = new Map([[out, "Out"], [doubt, "Doubtful"], [quest, "Questionable"], [questOff, "Questionable"], [inact, "Inactive"], [qbs[0], "Questionable"]]);
  const players = {}; names.concat(qbs, others).forEach((p, i) => { players["p" + i] = pl(p.name, p.team, p.pos, tag.get(p)); });
  const bare = Object.assign({}, sd, { players: sd.players.map((p) => Object.assign({}, p, { status: "" })) });   // the salary file carries no tags here
  const mk = (week, injWeek, opts) => D.buildPool(bare, Object.assign({ model: M, players, dst: {}, k: {}, week }, injWeek === undefined ? {} : { inj_week: injWeek }), opts || {});
  const fresh = mk(13, 13), stale = mk(13, 12), old = mk(13, undefined), by = (pool, p) => pool.players.find((x) => x.id === p.id);
  // this week's report
  assert.deepStrictEqual(fresh.injuries, { week: 13, slateWeek: 13, fresh: true, cut: 0.7, on: true });
  [out, doubt].forEach((p) => { const e = by(fresh, p); assert.strictEqual(e.out, true); assert.strictEqual(e.outBy, "report"); assert.strictEqual(e.status, "", "DraftKings had no tag on him"); assert.ok(e.flags.some((f) => /on this week's injury report: left out/.test(f))); });
  assert.strictEqual(fresh.stats.reportOut, 2); assert.strictEqual(by(fresh, clean).out, undefined); assert.strictEqual(by(fresh, inact).out, undefined, "inactive on a roster list is a note, not a removal"); assert.ok(by(fresh, inact).flags.includes("inactive on the latest roster list"));
  const res = await D.generate(fresh, M, { rules: D.rules("dk:showdown"), contest: { kind: "tournament", field: 1000, fee: 5, maxPerUser: 20 }, sims: 300, seed: 5, plan: ["aggressive", "balanced", "balanced"] });
  assert.ok(!res.error && res.lineups.length === 3 && res.lineups.every((l) => l.slots.every((x) => x.player.id !== out.id && x.player.id !== doubt.id)), "no built lineup uses them");
  // Questionable: 70% for backs, receivers and tight ends, with the full number kept and a switch; never for quarterbacks
  const q = by(fresh, quest), full = by(stale, quest).proj; assert.ok(Math.abs(q.proj - 0.7 * full) < 1e-9 && q.fullProj === full && q.qCut === 0.7); assert.ok(q.ceil < by(stale, quest).ceil && q.floor <= by(stale, quest).floor);
  assert.ok(q.flags.some((f) => /^Questionable this week: counted at 70% \(\d+\.\d before\)$/.test(f)), q.flags.join(" | ")); assert.strictEqual(fresh.stats.questionable, 2);
  const qb = by(fresh, qbs[0]); assert.strictEqual(qb.proj, by(stale, qbs[0]).proj); assert.ok(qb.flags.some((f) => /questionable quarterbacks played about half the time; no number applied/.test(f)));
  const off = mk(13, 13, { injuries: { questionable: false } }); assert.strictEqual(by(off, quest).proj, full); assert.strictEqual(off.stats.questionable, 0); assert.strictEqual(off.injuries.on, false); assert.ok(by(off, quest).flags.includes("Questionable this week (not discounted: the switch is off)")); assert.strictEqual(by(off, out).out, true, "the switch is only for Questionable");
  const mine = mk(13, 13, { source: "upload", uploaded: { rows: [{ id: quest.id, name: quest.name, team: quest.team, pos: quest.pos, proj: 12, floor: null, ceil: null, own: null }, { id: out.id, name: out.name, team: out.team, pos: out.pos, proj: 9, floor: null, ceil: null, own: null }] } });
  assert.strictEqual(by(mine, quest).proj, 12, "a number from your own file is not discounted"); assert.ok(by(mine, quest).flags.includes("Questionable this week (your file's number is used as it is)")); assert.strictEqual(by(mine, out).out, true, "but Out is Out");
  // last week's report: shown with its week, nothing removed or discounted
  assert.deepStrictEqual([stale.injuries.week, stale.injuries.fresh, stale.stats.reportOut, stale.stats.questionable, stale.stats.stale], [12, false, 0, 0, 5]);
  assert.strictEqual(by(stale, out).out, undefined); assert.ok(by(stale, out).proj > 0); assert.ok(by(stale, out).flags.includes("listed Out in Week 12; no report yet for Week 13")); assert.ok(by(stale, quest).flags.includes("listed Questionable in Week 12; no report yet for Week 13"));
  // a data file from before the week was recorded keeps the old wording and removes nobody
  assert.strictEqual(old.injuries.week, null); assert.strictEqual(by(old, out).out, undefined); assert.ok(by(old, out).flags.includes("injury report: Out")); assert.strictEqual(by(old, quest).proj, full);
  // the salary file's own tag still removes a player, and a saved lineup's alert names the right source
  const saved = { slots: [{ id: out.id, name: out.name, salary: out.salary, status: "" }] }, al = D.alerts(saved, fresh); assert.ok(al.some((a) => a.level === "high" && a.text === `${out.name} is Out on this week's injury report.`), JSON.stringify(al));
});

test("your own lineups: pasted text read into lineups, problems named, scored beside the builder's", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown");
  // name matching: site ID, full name, initial and last name, team as defense, ambiguous and unknown names
  const deshaun = P(pool, "Deshaun Watson");
  assert.strictEqual(D.findPlayer(`Deshaun Watson (${deshaun.cptId})`, pool.players).player, deshaun); assert.strictEqual(D.findPlayer(`Deshaun Watson (${deshaun.cptId})`, pool.players).cpt, true);
  assert.strictEqual(D.findPlayer("A. Jeanty", pool.players).player.name, "Ashton Jeanty"); assert.strictEqual(D.findPlayer("Raiders DST", pool.players).player.pos, "DST"); assert.strictEqual(D.findPlayer("CLE", pool.players).player.name, "Browns");
  assert.strictEqual(D.findPlayer("Bowers", pool.players).player.name, "Brock Bowers"); assert.ok(D.findPlayer("Nobody Here", pool.players).none);
  const twins = [{ name: "Jaylen Smith", pos: "WR", team: "A" }, { name: "Jordan Smith", pos: "WR", team: "B" }]; assert.strictEqual(D.findPlayer("J. Smith", twins).many.length, 2);
  const text = ["Entry ID,Contest Name,CPT,FLEX,FLEX,FLEX,FLEX,FLEX", "CPT Deshaun Watson, Bowers, A. Jeanty, Tre Tucker, Kansei Matsuzawa, Raiders DST", "",
    "Brock Bowers (C)", "Quinshon Judkins", "Harold Fannin Jr.", "Tre Tucker", "Andre Szmyt", "Browns", "", "CPT Fernando Mendoza, Nobody Here, Tre Tucker", "", "CPT Mendoza, Bowers, Jeanty, Judkins, Watson, Browns"].join("\n");
  const read = D.readLineups(text, pool, rl);
  assert.strictEqual(read.lineups.length, 4); assert.strictEqual(read.skipped, 1, "the header line is skipped");
  const [a, b, c, d] = read.lineups;
  assert.ok(a.lu && a.lu.slots[0].player === deshaun && a.lu.slots[0].captain && a.lu.salary === 48600, JSON.stringify(a.problems)); assert.deepStrictEqual(a.noProj, ["Kansei Matsuzawa"]);
  assert.ok(b.lu && b.lu.slots[0].player.name === "Brock Bowers", "the (C) marker makes the captain, across several lines");
  assert.ok(!c.lu && c.problems.some((p) => /“Nobody Here” is not a player/.test(p)));
  assert.ok(!d.lu && d.problems.some((p) => /salary|cap/i.test(p)), "a lineup over the cap is named: " + d.problems.join(" "));
  // notes: a player with no projection, two backs from one team, the captain
  const notes = D.lineupNotes(a.lu, rl, pool).map((n) => n.text).join(" | ");
  assert.ok(/Kansei Matsuzawa has no projection in the app, so it counts as 0/.test(notes) && /Captain Deshaun Watson \(QB\)/.test(notes), notes);
  // scored with the builder's machinery; players with no projection are put back afterwards; the builder's lineups are not changed
  const built = await D.generate(pool, M, { rules: rl, contest: { kind: "tournament", field: 1000, fee: 5, maxPerUser: 20 }, sims: 300, seed: 5, plan: ["balanced", "aggressive"] });
  const before = JSON.stringify(built.lineups.map((l) => l.sim));
  const chk = await D.checkLineups(pool, M, [a.lu, b.lu], { rules: rl, contest: { kind: "tournament", field: 1000 }, compare: built.lineups, sims: 400 });
  assert.ok(!chk.error, chk.error); assert.strictEqual(chk.lineups.length, 2); assert.strictEqual(chk.compare.length, 2);
  chk.lineups.forEach((x) => { const s = x.lu.sim; assert.ok(s && s.p15 <= s.p50 && s.p50 <= s.p85 && s.cash >= 0 && s.cash <= 1); });
  assert.ok(chk.best && chk.best.proj >= Math.max(a.lu.proj, b.lu.proj) - 1e-9, "the highest-projected lineup is at least as high as yours");
  assert.ok(chk.set.anyCash >= Math.max(a.lu.sim.cash, b.lu.sim.cash) - 1e-9 && chk.compareSet.n === 2);
  assert.strictEqual(chk.maxShared, D.overlap([a.lu, b.lu])[0][1]);
  assert.strictEqual(P(pool, "Kansei Matsuzawa").proj, null, "the stand-in 0 is removed again");
  assert.strictEqual(JSON.stringify(built.lineups.map((l) => l.sim)), before, "the builder's own numbers are left as they were");
  assert.ok((await D.checkLineups(pool, M, [], { rules: rl })).error);
});

// ---- run 14 (Dec 3): the score rule for sets of five, the measured stack numbers, players back from missed games
test("score rule: a choice, off by default, and offered only for five tournament lineups on a multi-game slate with at least three aggressive", () => {
  const cl = D.rules("dk:classic"), sh = D.rules("dk:showdown"), t = { kind: "tournament", field: 10000, fee: 5 }, A = (n, k) => Array.from({ length: n }, (_, i) => (i < k ? "aggressive" : "balanced")), on = { scoreRule: true };
  assert.deepStrictEqual(D.DIVERSITY, { corr: 0.65, lineups: 5, step: 0.05, minAggressive: 3, auto: false });
  assert.strictEqual(D.scoreRuleFits(cl, A(5, 5), t), true); assert.strictEqual(D.scoreRuleFits(cl, A(5, 3), t), true); assert.strictEqual(D.scoreRuleFits(cl, A(5, 5)), true, "no contest named counts as a tournament");
  assert.strictEqual(D.scoreRuleFits(cl, A(5, 2), t), false, "mostly balanced plans were not tested"); assert.strictEqual(D.scoreRuleFits(cl, Array(5).fill("ceiling"), t), false, "highest-ceiling plans were not tested");
  assert.strictEqual(D.scoreRuleFits(cl, A(4, 4), t), false, "sets of two to four keep the fixed limits"); assert.strictEqual(D.scoreRuleFits(cl, A(6, 6), t), false);
  assert.strictEqual(D.scoreRuleFits(sh, A(5, 5), t), false, "single games keep the fixed limits: the rule lost there"); assert.strictEqual(D.scoreRuleFits(null, A(5, 5), t), false);
  const cash = ["double_up", "fifty_fifty", "5050", "h2h", "cash"].find((k) => D.isCash({ kind: k })); assert.ok(cash, "a cash kind exists"); assert.strictEqual(D.scoreRuleFits(cl, A(5, 5), { kind: cash, field: 100, fee: 5 }), false, "cash games were not tested");
  // in force only when asked for, where it fits, and with no fixed limit or other cap given
  assert.strictEqual(D.scoreRuleOn(cl, A(5, 5), t), false, "off unless asked for"); assert.strictEqual(D.scoreRuleOn(cl, A(5, 5), t, {}), false); assert.strictEqual(D.scoreRuleOn(cl, A(5, 5), t, on), true); assert.strictEqual(D.scoreRuleOn(cl, A(5, 3), t, on), true);
  assert.strictEqual(D.scoreRuleOn(cl, A(4, 4), t, on), false); assert.strictEqual(D.scoreRuleOn(sh, A(5, 5), t, on), false); assert.strictEqual(D.scoreRuleOn(cl, A(5, 2), t, on), false);
  assert.strictEqual(D.scoreRuleOn(cl, A(5, 5), t, { scoreRule: true, maxShared: 6 }), false); assert.strictEqual(D.scoreRuleOn(cl, A(5, 5), t, { scoreRule: true, maxExposure: 4 }), false); assert.strictEqual(D.scoreRuleOn(cl, A(5, 5), t, { scoreRule: true, maxCorr: 0.5 }), false, "a number given by the caller is used as given");
  assert.strictEqual(D.scoreRuleOn(cl, A(5, 5), t, { scoreRule: true, locks: ["1"] }), false, "not with players locked into every lineup"); assert.strictEqual(D.scoreRuleOn(cl, A(5, 5), t, { scoreRule: true, locks: [] }), true); assert.strictEqual(D.scoreRuleOn(cl, A(5, 5), t, { scoreRule: true, cptLock: "1" }), false);
});

test("score rule: when chosen, the set of five is built under it and equals the tested setting; the default, smaller sets and single games stay on the fixed limits", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), base = { rules: rl, contest: { kind: "tournament", field: 100000, fee: 20 }, sims: 400, candidates: 200, seed: 5 }, five = ["aggressive", "aggressive", "aggressive", "balanced", "balanced"], keys = (r) => r.lineups.map((l) => l.key);
  const def = await D.generate(pool, M, { ...base, plan: five }), lim = await D.generate(pool, M, { ...base, plan: five, maxShared: 6, maxExposure: 4 });
  assert.strictEqual(def.diversity.rule, "limits"); assert.strictEqual(def.diversity.auto, false); assert.deepStrictEqual(keys(def), keys(lim), "the default is the fixed limits, as before"); assert.ok(D.exposure(def.lineups)[0].count <= 4);
  assert.ok(typeof def.diversity.corr === "number" && def.diversity.corr > -1 && def.diversity.corr < 1 && def.diversity.shared <= 6, "the result says how alike its lineups are");
  const on = await D.generate(pool, M, { ...base, plan: five, scoreRule: true });
  assert.strictEqual(on.error, undefined); assert.strictEqual(on.lineups.length, 5); assert.strictEqual(new Set(keys(on)).size, 5); on.lineups.forEach((l) => { assert.deepStrictEqual(D.validateLineup(l, rl), []); assert.strictEqual(l._sv, undefined, "working data is not left on the lineups"); });
  assert.deepStrictEqual({ rule: on.diversity.rule, auto: on.diversity.auto, maxCorr: on.diversity.maxCorr, maxShared: on.diversity.maxShared, maxExposure: on.diversity.maxExposure }, { rule: "corr", auto: true, maxCorr: 0.65, maxShared: 8, maxExposure: 5 });
  assert.ok(on.diversity.corr <= 0.65 + (on.diversity.loosened ? 0.45 : 1e-9), "the average pair is within the rule: " + on.diversity.corr);
  const spelled = await D.generate(pool, M, { ...base, plan: five, maxShared: 8, maxExposure: 5, maxCorr: 0.65 }); assert.deepStrictEqual(keys(spelled), keys(on), "choosing it gives exactly the tested setting"); assert.strictEqual(spelled.diversity.auto, false);
  // a tighter cap pulls the lineups further apart; no cap at all lets them sit closer
  const tight = await D.generate(pool, M, { ...base, plan: five, maxShared: 8, maxExposure: 5, maxCorr: 0.3 }), free = await D.generate(pool, M, { ...base, plan: five, maxShared: 8, maxExposure: 5 });
  assert.strictEqual(free.diversity.rule, "limits"); assert.strictEqual(free.diversity.maxCorr, null); assert.ok(tight.diversity.corr < free.diversity.corr, `cap 0.3 gives ${tight.diversity.corr}, no cap ${free.diversity.corr}`); assert.ok(tight.diversity.loosened || tight.diversity.corr <= 0.3 + 1e-9);
  // asked for where it does not fit: ignored, the fixed limits apply
  const four = five.slice(0, 4), d4 = await D.generate(pool, M, { ...base, plan: four, scoreRule: true }), o4 = await D.generate(pool, M, { ...base, plan: four });
  assert.strictEqual(d4.diversity.rule, "limits"); assert.strictEqual(d4.diversity.maxShared, 6); assert.strictEqual(d4.diversity.maxExposure, 4); assert.deepStrictEqual(keys(d4), keys(o4));
  const hi = await D.generate(pool, M, { ...base, plan: Array(5).fill("ceiling"), scoreRule: true }); assert.strictEqual(hi.diversity.rule, "limits"); assert.strictEqual(hi.diversity.maxExposure, 4);
  const sp = poolOf(sd), srl = D.rules("dk:showdown"), s5 = await D.generate(sp, M, { rules: srl, contest: base.contest, plan: five, sims: 300, candidates: 120, seed: 5, scoreRule: true });
  assert.strictEqual(s5.diversity.rule, "limits"); assert.strictEqual(s5.diversity.maxShared, 4); assert.strictEqual(s5.diversity.maxCorr, null);
});

test("stack numbers shown beside the stack option are the measured ones (research log, run 11)", () => {
  const m = D.STACK_MEASURED; assert.strictEqual(m.weeks, 101); assert.deepStrictEqual(m.top1, { none: 0.0075, "1": 0.0093, "2": 0.0119, "1b": 0.0102, "2b": 0.0132 });
  assert.ok(m.top1.none < m.top1["1"] && m.top1["1"] < m.top1["1b"] && m.top1["1b"] < m.top1["2"] && m.top1["2"] < m.top1["2b"]); assert.deepStrictEqual(m.cost, { "1": [0.4, 0.95], "2": [1.1, 3.7] });
});

test("back from missed games: the player is flagged with the week he last played, and his projection is not touched", () => {
  const sl = { site: "dk", players: [{ id: "1", name: "Back Runner", pos: "RB", team: "GB", opp: "CHI", game: "GB@CHI", salary: 6000, status: "" }, { id: "2", name: "Steady Runner", pos: "RB", team: "CHI", opp: "GB", game: "GB@CHI", salary: 6000, status: "" }] };
  const rb = (n, t, miss) => Object.assign({ n, t, p: "RB", c: { rush_yds: 70, rush_td: 0.5, rec: 2, rec_yds: 15 }, u: {}, opp: { car: 16 } }, miss ? { miss } : {});
  const mk = (miss) => D.buildPool(sl, { model: M, week: 13, players: { a: rb("Back Runner", "GB", miss), b: rb("Steady Runner", "CHI") }, dst: {}, k: {} }, {});
  const pool = mk({ n: 2, last: 9, avg: 11.3 }), plain = mk(null), a = P(pool, "Back Runner"), b = P(pool, "Steady Runner");
  assert.deepStrictEqual(a.miss, { n: 2, last: 9, avg: 11.3 }); assert.ok(a.flags.includes("has not played since Week 9 (missed his team's last 2 games); no number applied")); assert.strictEqual(pool.stats.back, 1);
  assert.strictEqual(a.proj, P(plain, "Back Runner").proj, "a flag only"); assert.strictEqual(a.out, undefined); assert.strictEqual(b.miss, undefined); assert.ok(!b.flags.some((f) => /has not played/.test(f))); assert.strictEqual(plain.stats.back, 0);
  assert.ok(P(mk({ n: 1, last: 11, avg: 9 }), "Back Runner").flags.includes("has not played since Week 11 (missed his team's last game); no number applied"));
  assert.deepStrictEqual(D.BACK, { lo: 0.72, hi: 0.78, rest: 0.9, n: 354, minAvg: 8 });
});

test("up to 20 lineups: every lineup distinct within the limits; spread captains and quarterbacks may lead 2 lineups past 10 and 8", async () => {
  assert.strictEqual(D.MAX_LINEUPS, 150);
  assert.deepStrictEqual([D.spreadLimit(5, true), D.spreadLimit(10, true), D.spreadLimit(11, true), D.spreadLimit(20, true)], [1, 1, 2, 2]);
  assert.deepStrictEqual([D.spreadLimit(8, false), D.spreadLimit(9, false), D.spreadLimit(20, false), D.spreadLimit(0, false)], [1, 2, 3, 1]);
  const fast = { sims: 300, genSims: 300, reportSims: 300, candidates: 160, extra: 12 };
  // Showdown, 20 All in: each captain leads at most 2 lineups, no two lineups share more than 4 of 6, no kicker or defense captain
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), all = D.styleSpecs("allin", 20);
  const r1 = await D.generate(pool, M, Object.assign({ rules: rl, specs: all.specs, risk: all.risk }, fast));
  assert.ok(!r1.error, r1.error); const L = r1.lineups; assert.ok(L.length >= 12, "made " + L.length);
  assert.strictEqual(new Set(L.map((l) => l.key)).size, L.length, "no lineup twice");
  const cc = {}; L.forEach((l) => { cc[l.slots[0].player.id] = (cc[l.slots[0].player.id] || 0) + 1; assert.ok(["K", "DST"].indexOf(l.slots[0].player.pos) < 0); });
  if (!r1.warnings.some((w) => /loosened|uses the captain/.test(w))) { Object.values(cc).forEach((n) => assert.ok(n <= 2, "captain in " + n));
    const ov = D.overlap(L); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) assert.ok(ov[i][j] <= 4, ov[i][j]); }
  // Classic, 20 lineups mixed: 20 different lineups, two share at most 6 of 9 unless a warning says the limits were loosened
  const mp = poolOf(main), rc = D.rules("dk:classic"), mix = D.styleSpecs(D.styleMix(20), 20);
  assert.deepStrictEqual(D.styleMix(20).filter((x) => x === "allin").length, 4);
  const r2 = await D.generate(mp, M, Object.assign({ rules: rc, specs: mix.specs, risk: mix.risk }, fast));
  assert.ok(!r2.error, r2.error); assert.strictEqual(r2.lineups.length, 20); assert.strictEqual(new Set(r2.lineups.map((l) => l.key)).size, 20);
  if (!r2.warnings.some((w) => /loosened/.test(w))) { const ov = D.overlap(r2.lineups); for (let i = 0; i < 20; i++) for (let j = i + 1; j < 20; j++) assert.ok(ov[i][j] <= 6, ov[i][j]); }
  const qb = {}; r2.lineups.forEach((l, i) => { if (mix.specs[i].spread && l.stack.qb) qb[l.stack.qb.id] = (qb[l.stack.qb.id] || 0) + 1; });
  if (!r2.warnings.some((w) => /quarterback/.test(w))) Object.values(qb).forEach((n) => assert.ok(n <= D.spreadLimit(12, false), "quarterback in " + n + " spread lineups"));
});

test("build styles: Safe, Upside and All in set the switches; a mix gives each lineup its own; switches can be adjusted", async () => {
  assert.deepStrictEqual(D.styleMix(5), ["safe", "safe", "upside", "upside", "allin"]); assert.deepStrictEqual(D.styleMix(1), ["upside"]); assert.deepStrictEqual(D.styleMix(3), ["safe", "upside", "allin"]);
  const s = D.styleSpecs("safe", 2).specs[0], u = D.styleSpecs("upside", 1).specs[0], a = D.styleSpecs("allin", 1).specs[0];
  assert.deepStrictEqual([s.type, s.ceiling, s.spread, s.cstack], ["balanced", false, false, false]);
  assert.deepStrictEqual([u.type, u.ceiling, u.spread, u.cstack], ["ceiling", true, true, false]);
  assert.deepStrictEqual([a.type, a.ceiling, a.spread, a.cstack], ["ceiling", true, true, true]);
  const adj = D.styleSpecs(["upside", "allin"], 2, { allin: { ceiling: false } });
  assert.deepStrictEqual(adj.specs.map((x) => [x.label, x.type]), [["Upside", "ceiling"], ["All in (adjusted)", "aggressive"]]); assert.strictEqual(adj.risk, 0.9);

  const fast = { sims: 300, genSims: 300, reportSims: 300, candidates: 120, extra: 12 };
  // Showdown, All in: a different captain in each lineup, a receiver or tight end with his own quarterback in the flex
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), all = D.styleSpecs("allin", 3);
  const r1 = await D.generate(pool, M, Object.assign({ rules: rl, specs: all.specs, risk: all.risk }, fast));
  assert.ok(!r1.error, r1.error); assert.strictEqual(r1.lineups.length, 3);
  const caps = r1.lineups.map((l) => l.slots[0].player);
  assert.strictEqual(new Set(caps.map((p) => p.id)).size, 3, "a different captain in each lineup");
  r1.lineups.forEach((l) => { const c = l.slots[0].player; assert.ok(c.pos === "WR" || c.pos === "TE", c.pos);
    assert.ok(l.slots.slice(1).some((x) => x.player.pos === "QB" && x.player.team === c.team), "his own quarterback is in the lineup"); assert.strictEqual(l.style, "allin"); });
  // Showdown, Upside: different captains, never a kicker or defense as captain
  const up = D.styleSpecs("upside", 4), r2 = await D.generate(pool, M, Object.assign({ rules: rl, specs: up.specs, risk: up.risk }, fast));
  assert.strictEqual(new Set(r2.lineups.map((l) => l.slots[0].player.id)).size, r2.lineups.length); r2.lineups.forEach((l) => assert.ok(["K", "DST"].indexOf(l.slots[0].player.pos) < 0));
  // Classic, All in: a different quarterback in each lineup, each with 2 of his pass catchers
  const mp = poolOf(main), rc = D.rules("dk:classic"), r3 = await D.generate(mp, M, Object.assign({ rules: rc, specs: all.specs, risk: all.risk }, fast));
  assert.ok(!r3.error, r3.error); assert.strictEqual(new Set(r3.lineups.map((l) => l.stack.qb.id)).size, 3);
  r3.lineups.forEach((l) => assert.ok(l.stack.pass.length >= 2, l.stack.label));

  // Why each player is in the lineup: projection and ceiling (captain at 1.5x) and a role; no ownership without a file
  const w = D.lineupWhy(r1.lineups[0], rl, pool), c0 = r1.lineups[0].slots[0].player;
  assert.strictEqual(w.players.length, 6); assert.ok(/^All in: /.test(w.head) && /own quarterback/.test(w.head));
  assert.ok(Math.abs(w.players[0].proj - 1.5 * c0.proj) < 1e-9 && w.players[0].captain); assert.ok(/^Captain: scores 1\.5x/.test(w.players[0].role) && /Stacked with his quarterback/.test(w.players[0].role));
  w.players.forEach((p) => { assert.ok(p.role.length > 5); assert.ok(!/% of lineups/.test(p.role), "no ownership without a file"); });
  const wc = D.lineupWhy(r3.lineups[0], rc, mp); assert.strictEqual(wc.players.length, 9); assert.ok(wc.players.some((p) => /^Catches passes from /.test(p.role)));
  // a lineup built without styles has no style line
  assert.strictEqual(D.lineupWhy(Object.assign({}, r3.lineups[0], { spec: undefined }), rc, mp).head, null);
});

test("rain and snow: 70%+ or moderate/heavy forecast cuts to 85%, wind and wet to 75%, running backs up 10%", () => {
  const c = { pass_yds: 250, pass_td: 2, ints: 1, rush_yds: 10, rush_td: 0, rec: 0, rec_yds: 0, rec_td: 0, fum: 0, two: 0 }, ru = { rush_yds: 70, rush_td: 0.5 };
  const g = (id, mph, pct, sky, roof) => ({ g: id, away: id + "A", home: id + "H", roof: roof || "outdoors", weather: { roof: roof || "outdoor", wind_mph: mph, precip_pct: pct, sky } });
  const proj = { model: {}, week: 13, inj_week: 13, dst: {}, k: {}, games: [g("RN", 5, 88, "Rain"), g("BT", 16.8, 99, "Light Rain Likely"), g("SN", 4, 40, "Heavy Snow"), g("LT", 3, 53, "Chance Light Snow"), g("DM", 20, 95, "Rain", "dome")],
    players: { a: { n: "Qb Rain", t: "RNH", p: "QB", g: "RN", c }, b: { n: "Qb Both", t: "BTH", p: "QB", g: "BT", c }, c2: { n: "Qb Snow", t: "SNH", p: "QB", g: "SN", c }, d: { n: "Qb Light", t: "LTH", p: "QB", g: "LT", c },
      e: { n: "Qb Dome", t: "DMH", p: "QB", g: "DM", c }, f: { n: "Rb Rain", t: "RNH", p: "RB", g: "RN", c: ru }, h: { n: "Rb Dome", t: "DMH", p: "RB", g: "DM", c: ru } } };
  const sl = { site: "dk", players: Object.values(proj.players).map((p, i) => ({ id: String(i + 1), name: p.n, pos: p.p, team: p.t, salary: 5000 })) };
  const on = D.buildPool(sl, proj, {}), off = D.buildPool(sl, proj, { weather: { wind: false } }), P2 = (pool, n) => pool.players.find((p) => p.name === n), r = (n) => P2(on, n).proj / P2(off, n).proj;
  assert.ok(Math.abs(r("Qb Rain") - 0.85) < 1e-9); assert.ok(Math.abs(r("Qb Both") - 0.75) < 1e-9); assert.ok(Math.abs(r("Qb Snow") - 0.85) < 1e-9);
  assert.ok(Math.abs(r("Rb Rain") - 1.1) < 1e-9); [ "Qb Light", "Qb Dome", "Rb Dome"].forEach((n) => assert.strictEqual(r(n), 1, n));
  assert.strictEqual(P2(on, "Qb Rain").flags[0], "Rain (88% chance) forecast at kickoff: counted at 85% (" + P2(off, "Qb Rain").proj.toFixed(1) + " before)");
  assert.ok(/^High wind \(16\.8 mph\) and rain \(99% chance\) forecast at kickoff: counted at 75%/.test(P2(on, "Qb Both").flags[0]));
  assert.ok(/^Snow \(40% chance\) forecast at kickoff: counted at 85%/.test(P2(on, "Qb Snow").flags[0]));
  assert.ok(/not changed \(the switch is off\)/.test(P2(off, "Rb Rain").flags[0]));
  assert.deepStrictEqual(on.wind.games.map((x) => [x.g, x.kind, x.keep]), [["RN", "rain", 0.85], ["BT", "wind and rain", 0.75], ["SN", "snow", 0.85]]);
});

test("high wind: QB, WR, TE and K in an open-air game with 15+ mph forecast wind are counted at 85%", () => {
  const c = { pass_yds: 250, pass_td: 2, ints: 1, rush_yds: 10, rush_td: 0, rec: 0, rec_yds: 0, rec_td: 0, fum: 0, two: 0 }, r = { rec: 5, rec_yds: 60, rec_td: 0.4 }, ru = { rush_yds: 70, rush_td: 0.5 };
  const wx = (mph, roof) => ({ roof: roof === "outdoors" ? "outdoor" : roof, wind_mph: mph });
  const proj = { model: {}, week: 13, inj_week: 13, dst: { CLE: { mean: 7, g: "W" } }, k: { k1: { n: "Kick One", t: "CLE", mean: 8, g: "W" }, k2: { n: "Kick Two", t: "LV", mean: 8, g: "C" } },
    games: [{ g: "W", away: "CIN", home: "CLE", roof: "outdoors", weather: wx(18.2, "outdoors") }, { g: "C", away: "LV", home: "DEN", roof: "outdoors", weather: wx(14.9, "outdoors") },
      { g: "R", away: "DET", home: "ATL", roof: null, weather: wx(22, "retractable") }],
    players: { q1: { n: "Qb Windy", t: "CLE", p: "QB", g: "W", c }, w1: { n: "Wr Windy", t: "CIN", p: "WR", g: "W", c: r }, t1: { n: "Te Windy", t: "CIN", p: "TE", g: "W", c: r }, r1: { n: "Rb Windy", t: "CLE", p: "RB", g: "W", c: ru },
      q2: { n: "Qb Calm", t: "LV", p: "QB", g: "C", c }, q3: { n: "Qb Roof", t: "ATL", p: "QB", g: "R", c } } };
  const sl = { site: "dk", players: [["Qb Windy", "QB", "CLE"], ["Wr Windy", "WR", "CIN"], ["Te Windy", "TE", "CIN"], ["Rb Windy", "RB", "CLE"], ["Qb Calm", "QB", "LV"], ["Qb Roof", "QB", "ATL"], ["Kick One", "K", "CLE"], ["Kick Two", "K", "LV"], ["Browns", "DST", "CLE"]]
    .map((x, i) => ({ id: String(i + 1), name: x[0], pos: x[1], team: x[2], salary: 5000 })) };
  const on = D.buildPool(sl, proj, {}), off = D.buildPool(sl, proj, { weather: { wind: false } }), P2 = (pool, n) => pool.players.find((p) => p.name === n);
  ["Qb Windy", "Wr Windy", "Te Windy", "Kick One"].forEach((n) => { const a = P2(on, n), b = P2(off, n);
    assert.ok(Math.abs(a.proj - 0.85 * b.proj) < 1e-9, n); assert.strictEqual(a.windMph, 18.2); assert.ok(/^High wind \(18\.2 mph forecast at kickoff\): counted at 85% \(\d+\.\d before\)$/.test(a.flags[0]), a.flags[0]);
    assert.ok(/not changed \(the switch is off\)/.test(b.flags[0])); });
  ["Qb Calm", "Qb Roof", "Kick Two"].forEach((n) => { assert.strictEqual(P2(on, n).proj, P2(off, n).proj, n); assert.ok(!P2(on, n).windCut, n); });
  assert.ok(Math.abs(P2(on, "Browns").proj - 1.05 * P2(off, "Browns").proj) < 1e-9); assert.strictEqual(on.stats.dstBoost, 1);
  assert.ok(/^High wind \(18\.2 mph forecast at kickoff\): defenses counted at 105%/.test(P2(on, "Browns").flags[0]), P2(on, "Browns").flags[0]);
  assert.ok(Math.abs(P2(on, "Rb Windy").proj - 1.1 * P2(off, "Rb Windy").proj) < 1e-9); assert.strictEqual(P2(on, "Rb Windy").wxBoost, 1.1);
  assert.ok(/^High wind \(18\.2 mph forecast at kickoff\): running backs counted at 110%/.test(P2(on, "Rb Windy").flags[0]), P2(on, "Rb Windy").flags[0]);
  assert.strictEqual(on.stats.wind, 4); assert.strictEqual(on.stats.rbBoost, 1); assert.strictEqual(off.stats.wind, 0); assert.strictEqual(on.wind.on, true); assert.strictEqual(off.wind.on, false);
  assert.deepStrictEqual(on.wind.games, [{ g: "W", away: "CIN", home: "CLE", mph: 18.2, pct: null, kind: "wind", keep: 0.85 }]);
  // your own projections file is used as it is
  const up = D.buildPool(sl, proj, { source: "upload", uploaded: { rows: [{ id: "1", name: "Qb Windy", team: "CLE", pos: "QB", proj: 20, floor: null, ceil: null, own: null }] } });
  assert.strictEqual(P2(up, "Qb Windy").proj, 20); assert.ok(!P2(up, "Qb Windy").windCut);
});

test("ownership limit (Medium): at most 1 player over 20% owned and a total under the field's, from the file's ownership only", async () => {
  const up = upOf(main), ranked = up.rows.filter((r) => r.proj).sort((a, b) => b.proj - a.proj);
  ranked.forEach((r, i) => { r.own = i < 14 ? 0.22 + 0.01 * i : 0.04; });
  const pool = D.buildPool(main, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: up }), rl = D.rules("dk:classic"), base = { rules: rl, genSims: 300, sims: 500, reportSims: 500, seed: 6 };
  const info = D.ownLimitInfo(pool); assert.strictEqual(info.highAt, 0.2); assert.strictEqual(info.maxHigh, 1);
  const f = pool.players.reduce((t, p) => t + (p.own || 0) * (p.own || 0), 0); assert.ok(Math.abs(info.fieldTotal - f) < 1e-3, "the field's usual total is the sum of ownership squared");
  const plan = ["aggressive", "aggressive", "aggressive", "ceiling", "balanced"], off = await D.generate(pool, M, { ...base, plan });
  assert.ok(off.lineups.some((l) => D.lineupOwn(l, info).high > 1), "without the limit the builder uses several popular players");
  const on = await D.generate(pool, M, { ...base, plan, ownLimit: true });
  assert.strictEqual(on.lineups.length, 5); assert.ok(on.ownLimit && on.ownLimit.fieldTotal === info.fieldTotal);
  on.lineups.forEach((l) => { const o = D.lineupOwn(l, info); assert.ok(o.high <= 1, "over 20%: " + o.high); assert.ok(o.total < info.fieldTotal, "total " + o.total); assert.deepStrictEqual(l.ownInfo, o); });
  assert.ok(!on.warnings.some((w) => /ownership limit/.test(w)));
  const none = await D.generate(poolOf(main), M, { ...base, plan: ["aggressive", "balanced"], ownLimit: true });
  assert.strictEqual(none.lineups.length, 2); assert.strictEqual(none.ownLimit, null); assert.ok(none.warnings.some((w) => /no projection file with an ownership column/.test(w)), "no ownership: built as before, and it says so");
  assert.strictEqual(D.ownLimitInfo(poolOf(main)), null, "ownership is never invented");
});

test("editing a built lineup: any spot swapped for an eligible player; cap, positions and team limits checked; numbers redone", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), base = { rules: rl, genSims: 300, sims: 500, reportSims: 500, seed: 8 };
  const r = await D.generate(pool, M, { ...base, plan: ["aggressive", "balanced"] }), lu = r.lineups[0];
  const rbAt = lu.slots.findIndex((x) => x.slot === "RB"), opts = D.swapOptions(lu, rbAt, rl, pool);
  assert.ok(opts.length > 5 && opts.every((o) => o.player.pos === "RB" && !lu.slots.some((x) => x.player.id === o.player.id) && !o.player.out), "only running backs not already in it");
  const cheap = opts.filter((o) => o.fits).sort((a, b) => a.salary - b.salary)[0], nl = D.swapPlayer(lu, rbAt, cheap.player, rl, pool);
  assert.ok(!nl.error, nl.error); assert.strictEqual(nl.slots[rbAt].player.id, cheap.player.id); assert.deepStrictEqual(D.validateLineup(nl, rl), []);
  assert.strictEqual(nl.salary, lu.salary - lu.slots[rbAt].player.salary + cheap.player.salary);
  assert.ok(Math.abs(nl.proj - (lu.proj - lu.slots[rbAt].player.proj + cheap.player.proj)) < 1e-6, "projection redone");
  assert.strictEqual(nl.sim, null, "the build's simulated numbers no longer apply"); assert.strictEqual(nl.edited, 1); assert.strictEqual(lu.slots[rbAt].player.id !== cheap.player.id, true, "the original is left alone");
  const over = opts.find((o) => !o.fits); if (over) assert.match(D.swapPlayer(lu, rbAt, over.player, rl, pool).error, /over the .* cap/);
  const qb = pool.players.find((p) => p.pos === "QB" && !p.out && !lu.slots.some((x) => x.player.id === p.id));
  assert.match(D.swapPlayer(lu, rbAt, qb, rl, pool).error, /cannot fill RB/, "a quarterback cannot take a running back's spot");
  const rescored = await D.checkLineups(pool, M, [nl, r.lineups[1]], { rules: rl, sims: 300 });
  assert.ok(nl.sim && nl.sim.p85 > 0 && rescored.set, "an edited set can be scored again");
  const sp = poolOf(sd), rs = D.rules("dk:showdown"), g = await D.generate(sp, M, { rules: rs, genSims: 200, sims: 300, reportSims: 300, seed: 3, plan: ["aggressive"] });
  const c = g.lineups[0], co = D.swapOptions(c, 0, rs, sp).filter((o) => o.fits)[0], cn = D.swapPlayer(c, 0, co.player, rs, sp);
  assert.ok(!cn.error, cn.error); assert.strictEqual(cn.slots[0].captain, true); assert.strictEqual(co.salary, co.player.cptSalary || Math.round(co.player.salary * 1.5), "a new captain pays the captain's salary");
});

test("rival lineups from ownership: the field matches the file's ownership; leverage per player; Showdown duplicate estimates", async () => {
  const up = upOf(main), ranked = up.rows.filter((r) => r.proj).sort((a, b) => b.proj - a.proj);
  ranked.forEach((r, i) => { r.own = i < 6 ? 0.45 - 0.04 * i : i < 40 ? 0.12 : 0.01; });
  const pool = D.buildPool(main, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: up }), rl = D.rules("dk:classic"), base = { rules: rl, genSims: 300, sims: 500, reportSims: 500, seed: 9 };
  const on = await D.generate(pool, M, { ...base, plan: ["aggressive", "balanced", "aggressive"], ownField: true, debugField: true });
  assert.strictEqual(on.lineups.length, 3); assert.ok(on.ownField && on.ownField.lineups === 150, "a 150-lineup field");
  assert.ok(on.ownField.avgMiss < 0.05, "field shares within 5 points of the file on average: " + on.ownField.avgMiss);
  assert.strictEqual(new Set(on.fieldLineups.map((l) => l.key)).size, on.fieldLineups.length, "Classic field: no two the same");
  assert.match(on.fieldNote, /built to match your file's ownership/);
  assert.ok(on.leverage.length > 0 && on.leverage.every((x) => Math.abs(x.lev - (x.share - x.own)) < 2e-3 && x.lineups >= 1));
  assert.ok(on.lineups.every((l) => !l.dup), "no duplicate estimate in Classic");
  const off = await D.generate(pool, M, { ...base, plan: ["aggressive"] });
  assert.strictEqual(off.ownField, null); assert.ok(off.leverage && off.leverage.length, "leverage shows whenever the file has ownership");
  const none = await D.generate(poolOf(main), M, { ...base, plan: ["aggressive"], ownField: true });
  assert.strictEqual(none.ownField, null); assert.strictEqual(none.leverage, null, "no ownership: built as before, no leverage");
  // Showdown: a bigger field that keeps duplicates, and a duplicate estimate per lineup
  const sUp = upOf(sd), sRank = sUp.rows.filter((r) => r.proj).sort((a, b) => b.proj - a.proj);
  sRank.forEach((r, i) => { r.own = i < 4 ? 0.7 - 0.1 * i : i < 12 ? 0.25 : 0.03; });
  const sPool = D.buildPool(sd, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: sUp }), srl = D.rules("dk:showdown");
  const s = await D.generate(sPool, M, { rules: srl, genSims: 300, sims: 500, reportSims: 500, seed: 4, plan: ["aggressive", "balanced"], ownField: true, contest: { kind: "tournament", field: 5000 } });
  assert.ok(s.ownField && s.ownField.lineups === 400 && s.ownField.dupes, "a 400-lineup Showdown field");
  s.lineups.forEach((l) => { assert.ok(l.dup && l.dup.of === 400 && l.dup.seen >= 0); if (l.dup.seen) assert.ok(Math.abs(l.dup.expected - l.dup.seen / 400 * 4999) < 0.1); else assert.ok(l.dup.under > 0); });
});

test("prop lines in projections: line -> average, margin removed, half blend, TDs split, off by default, week must match", () => {
  assert.ok(Math.abs(D.devigOver(-110, -110) - 0.5) < 1e-9);
  const m = D.meanFromLine("rec_yds", 45.5, 0.5); assert.ok(m > 45.5 && m < 60, "a yardage line's average sits above the line: " + m);
  assert.ok(Math.abs(D.meanFromLine("rec", 3.5, 0.5) - 3.67) < 0.02, "catches as counts");
  const ix = D.propsIndex([{ id: "A", s: "rec_yds", l: 45.5, f: 0.5 }, { id: "A", s: "rec_yds", l: 47.5, over: { a: -110 }, under: { a: -110 } }, { id: "A", s: "rush_att", l: 3.5, f: 0.5 }, { id: "B", s: "rec", l: 2.5, f: 0.99 }],
    [{ market: "anytime_td", gsis_id: "A", fair_p: 0.4 }, { market: "2plus_td", gsis_id: "A", fair_p: 0.1 }]);
  assert.ok(ix.A.rec_yds > 46 && ix.A.rush_att === undefined && ix.A.n === 3, "two lines averaged; no stat the projection doesn't use");
  assert.ok(Math.abs(ix.A.td - -Math.log(0.6)) < 1e-9 && !ix.B, "anytime TD only; a one-sided 99% line is skipped");
  const c = { rec: 4, rec_yds: 40, rec_td: 0.3, rush_yds: 2, rush_td: 0.1 }, b = D.propBlend(c, ix.A, "WR");
  assert.ok(Math.abs(b.c.rec_yds - (20 + ix.A.rec_yds / 2)) < 1e-9 && b.c.rec === 4 && b.used.join() === "rec_yds,td");
  assert.ok(Math.abs(b.c.rec_td + b.c.rush_td - (0.2 + ix.A.td / 2)) < 1e-9 && Math.abs(b.c.rec_td / b.c.rush_td - 3) < 1e-9, "TDs split as the app splits them");
  assert.strictEqual(D.propBlend(c, ix.A, "QB").used.indexOf("td"), -1, "no anytime TD for quarterbacks");
  const sp = { site: "dk", players: [{ id: "1", name: "Pat Example", pos: "WR", team: "KC", opp: "LV", game: "KC@LV", salary: 5000 }] };
  const proj = { week: 14, model: { dist: M.dist, yard_cv: { rec_yds: 0.715 } }, players: { A: { n: "Pat Example", t: "KC", p: "WR", c: c } }, dst: {}, k: {} };
  const off = D.buildPool(sp, proj, {}).players[0], on = D.buildPool(sp, proj, { props: { index: ix, week: 14 } }).players[0], wrong = D.buildPool(sp, proj, { props: { index: ix, week: 13 } }).players[0];
  assert.ok(!off.propsUsed && on.propsUsed && on.app > off.app && Math.abs(on.appOwn - off.app) < 1e-9, "on: the blend; off: as before");
  assert.ok(/prop lines/.test(on.flags.join()), "the player's reasons say so"); assert.ok(!wrong.propsUsed, "another week's lines are not used");
});

test("hidden value picks: share of best simulated lineups, value chances, four tiers, upside filter, stability check", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown");
  const h = await D.hiddenValue(pool, M, rl, { sims: 400, seed: 3 });
  assert.ok(!h.error && h.solved === 400, "every simulated slate solved");
  const tot = h.rows.reduce((a, r) => a + r.share, 0); assert.ok(Math.abs(tot - rl.slots.length) < 1e-6, "shares add up to the roster size: " + tot);
  h.rows.forEach((r) => { for (let k = 1; k < 5; k++) assert.ok(r.x[k] <= r.x[k - 1] + 1e-12, "6x never likelier than 5x"); assert.ok(r.median <= r.p90 + 1e-9); });
  assert.ok(h.drift >= 0 && h.drift < 0.2, "first half vs all: " + h.drift);
  assert.ok(h.hidden.length > 0 && h.hidden.every((r) => r.share < 0.15 && r.x[2] >= D.HIDDEN.minP4 && r.pos !== "K" && !r.out), "only low-share players with a 5%+ chance of 4x");
  h.hidden.forEach((r) => assert.strictEqual(r.tier, D.hiddenTier(r.share, h.tiers)));
  for (let i = 1; i < h.hidden.length; i++) assert.ok(h.hidden[i - 1].score >= h.hidden[i].score, "ranked by score");
  assert.strictEqual(D.hiddenTier(0.01, D.HIDDEN.tiers), "Deep Sleeper"); assert.strictEqual(D.hiddenTier(0.12, D.HIDDEN.tiers), "Underutilized Value"); assert.strictEqual(D.hiddenTier(0.2, D.HIDDEN.tiers), null);
  assert.ok(!h.withOwnership && h.rows.every((r) => r.own == null && r.lev == null), "no ownership file: none made up");
  const t = await D.hiddenValue(pool, M, rl, { sims: 400, seed: 3, tiers: [[0.01, "Deep Sleeper"], [0.03, "High-Risk Sleeper"], [0.06, "Contrarian Value"], [0.08, "Underutilized Value"]] });
  assert.ok(t.hidden.every((r) => r.share < 0.08), "his own tier limits are used");
  const pick = pool.players.find((p) => p.id === h.hidden[0].id); pick.roleKnown = true; pick.role = false;
  const r2 = await D.hiddenValue(pool, M, rl, { sims: 400, seed: 3 }); assert.ok(!r2.hidden.some((r) => r.id === pick.id), "a small role in the usage data keeps a player off");
});

test("fuller percentiles: each player's median, middle half, 90th and 95th from his outcome curve; lineups get them too", async () => {
  const pool = poolOf(sd), p = pool.players.filter((x) => x.proj !== null).sort((a, b) => b.proj - a.proj)[0], t = D.pctiles(p);
  assert.ok(t && t.p15 === p.floor && t.p85 === p.ceil, "floor and ceiling are the same 15th and 85th as before");
  const order = ["p10", "p15", "p25", "p50", "p75", "p85", "p90", "p95", "p99"]; for (let i = 1; i < order.length; i++) assert.ok(t[order[i]] >= t[order[i - 1]], order[i] + " >= " + order[i - 1]);
  assert.strictEqual(D.pctiles({ curve: null }), null, "no curve, no percentiles");
  const u = D.PCT_CHECK.under; assert.ok(u.p25 < u.p50 && u.p50 < u.p75 && u.p75 < u.p90 && u.p90 < u.p95);
  const r = await D.generate(pool, M, { rules: D.rules("dk:showdown"), genSims: 200, sims: 300, reportSims: 300, seed: 2, plan: ["aggressive"] });
  const s = r.lineups[0].sim; assert.ok(s.p15 <= s.p25 && s.p25 <= s.p50 && s.p50 <= s.p75 && s.p75 <= s.p85 && s.p85 <= s.p90 && s.p90 <= s.p95, "lineup percentiles in order");
});

test("stack rule in the automatic build: every non-balanced lineup gets its quarterback + 2; default untouched; replay numbers kept", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), base = { rules: rl, contest: { kind: "tournament", field: 100000, fee: 5 }, sims: 300, judgeSims: 300, candidates: 160, seed: 7 };
  const on = await D.autoBuild(pool, M, { ...base, stack: { min: 2 } }, 5);
  assert.strictEqual(on.error, undefined); assert.strictEqual(on.lineups.length, 5);
  on.lineups.forEach((l) => { assert.deepStrictEqual(D.validateLineup(l, rl), []);
    if (l.type === "balanced") return; const qb = l.slots.map((x) => x.player).find((p) => p.pos === "QB");
    assert.ok(l.slots.filter((x) => x.player.team === qb.team && (x.player.pos === "WR" || x.player.pos === "TE")).length >= 2, "quarterback + 2 in a " + l.type + " lineup"); });
  const off = await D.autoBuild(pool, M, base, 5), off2 = await D.autoBuild(pool, M, { ...base }, 5);
  assert.deepStrictEqual(off.lineups.map((l) => l.key), off2.lineups.map((l) => l.key), "no rule: the build is as before");
  const r = D.STACK_REPLAY; assert.strictEqual(r.slates, 7); assert.strictEqual(r.lineups, 420);
  ["1", "2", "1b", "2b"].forEach((k) => assert.ok(r[k].avg < r.none.avg, "no rule scored more on average than letting the builder decide"));
  assert.ok(r.showdown.avgOn < r.showdown.avgOff);
});

test("missed recent games and not on this week's injury report: left out by default; switch, a Questionable tag or an old report keeps him", () => {
  const sl = (st) => ({ site: "dk", players: [{ id: "1", name: "Back Runner", pos: "RB", team: "GB", opp: "CHI", game: "GB@CHI", salary: 6000, status: st || "" }, { id: "2", name: "Steady Runner", pos: "RB", team: "CHI", opp: "GB", game: "GB@CHI", salary: 6000, status: "" }] });
  const rb = (n, t, miss, inj) => Object.assign({ n, t, p: "RB", c: { rush_yds: 70, rush_td: 0.5, rec: 2, rec_yds: 15 }, u: {}, opp: { car: 16 }, inj: inj || null }, miss ? { miss } : {});
  const mk = (opts, injWeek, st, inj) => D.buildPool(sl(st), { model: M, week: 13, inj_week: injWeek, players: { a: rb("Back Runner", "GB", { n: 4, last: 7, avg: 10 }, inj), b: rb("Steady Runner", "CHI") }, dst: {}, k: {} }, opts || {});
  const on = mk({}, 13), a = P(on, "Back Runner");
  assert.strictEqual(a.out, true); assert.strictEqual(a.outBy, "missed"); assert.strictEqual(on.stats.missOut, 1); assert.strictEqual(P(on, "Steady Runner").out, undefined);
  assert.ok(a.flags.includes("has not played since Week 7 (missed his team's last 4 games) and is not on this week's injury report: left out"));
  const off = P(mk({ injuries: { missed: false } }, 13), "Back Runner"); assert.strictEqual(off.out, undefined); assert.ok(off.flags.some((f) => /\(not left out: the switch is off\)/.test(f)));
  assert.strictEqual(P(mk({}, 13, "Q"), "Back Runner").out, undefined, "a Questionable tag means he may play: kept");
  assert.strictEqual(P(mk({}, 12), "Back Runner").out, undefined, "last week's report can't say he is off it this week");
  assert.notStrictEqual(P(mk({}, 13, "", "Questionable"), "Back Runner").outBy, "missed", "on the report: the report decides");
  assert.strictEqual(D.MISSED.minMissed, 2); assert.strictEqual(D.MISSED.n, 93);
  const one = (n) => D.buildPool(sl(), { model: M, week: 13, inj_week: 13, players: { a: rb("Back Runner", "GB", { n, last: 12, avg: 18 }), b: rb("Steady Runner", "CHI") }, dst: {}, k: {} }, {});
  const o1 = P(one(1), "Back Runner"); assert.strictEqual(o1.out, undefined, "one missed game: a star stays in (Dec 3 rule: flag only)"); assert.ok(o1.flags.some((f) => /missed his team's last game\)/.test(f)));
  assert.strictEqual(P(one(2), "Back Runner").outBy, "missed", "no snaps in the last 2 games: left out");
});

test("one lineup for each of several contests: smallest field first, a different captain each, few shared players, judged per contest; kept apart from saved lineups", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), C = [{ id: "a", siteId: "1", name: "Big", kind: "tournament", fee: 1, field: 6000, prizes: 5000 }, { id: "b", siteId: "2", name: "Small", kind: "tournament", fee: 15, field: 2000, prizes: 25000 }, { id: "c", siteId: "3", name: "Mid", kind: "tournament", fee: 5, field: 2400, prizes: 10000 }];
  const base = { rules: rl, genSims: 150, sims: 200, judgeSims: 300, seed: 4, single: { oneRb: true } };
  const ids = (l) => l.slots.map((x) => x.player.id), shared = (x, y) => ids(y).filter((i) => ids(x).includes(i)).length;
  const res = await D.buildForContests(pool, M, base, C);
  assert.ok(!res.error, res.error); assert.strictEqual(res.lineups.length, 3);
  assert.deepStrictEqual(res.lineups.map((l) => l.forContest.name), ["Small", "Mid", "Big"]);
  assert.strictEqual(new Set(res.lineups.map((l) => l.slots[0].player.id)).size, 3, "a different captain in each");
  res.lineups.forEach((l) => { assert.deepStrictEqual(D.validateLineup(l, rl), []); assert.ok(l.forContest.back >= 0 && l.forContest.top1 >= 0 && l.forContest.top1 <= 1); });
  const lim = res.multi.shared; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(shared(res.lineups[i], res.lineups[j]) <= lim);
  assert.ok(res.reference, "the best-possible reference stays for the results view"); assert.strictEqual(res.fieldLineups, undefined);
  assert.match((await D.buildForContests(pool, M, base, [C[0]])).error, /two or more/);
  assert.match((await D.buildForContests(pool, M, base, [C[0], { kind: "double_up", fee: 5, field: 100, prizes: 450 }])).error, /two or more/, "cash games are left out");
  const mine = res.lineups[0], apart = await D.buildForContests(pool, M, { ...base, keepApart: [mine] }, C.slice(1));
  assert.ok(!apart.error, apart.error); assert.ok(apart.lineups.every((l) => l.slots[0].player.id !== mine.slots[0].player.id), "never his captain");
  const lx = apart.multi.shared + (apart.warnings.some((w) => /To stay apart/.test(w)) ? 3 : 0);
  assert.ok(apart.lineups.every((l) => shared(l, mine) <= Math.max(lx, D.MULTI.shared.single))); assert.strictEqual(apart.multi.apart, 1);
  assert.deepStrictEqual(D.MULTI, { max: 6, cand: 3, shared: { single: 3, classic: 5 }, judgeSims: 2000 });
});

test("contest risk: flat payouts are safer, big fields and top-heavy payouts bolder, unread payouts said so", () => {
  const flat = D.contestRisk({ name: "$40K Huddle", fee: 5, field: 9512, prizes: 40000, kind: "tournament", table: [[1, 1, 4000], [2, 2, 2000], [3, 1995, 15]] });
  assert.strictEqual(flat.level, "safer"); assert.match(flat.why, /10% of the prizes/);
  const heavy = D.contestRisk({ name: "$35K Bubble Screen [$10K to 1st]", fee: 15, field: 2745, prizes: 35000, kind: "tournament" });
  assert.strictEqual(heavy.level, "bold"); assert.match(heavy.why, /29%/);
  assert.strictEqual(D.contestRisk({ name: "Play-Action", fee: 3, field: 79270, prizes: 200000, kind: "tournament" }).level, "bold");
  const unread = D.contestRisk({ name: "$10K Pylon", fee: 3, field: 3963, prizes: 10000, kind: "tournament" });
  assert.strictEqual(unread.level, "balanced"); assert.match(unread.why, /payout not read/);
});

test("game-script plan for a multi-entry Showdown: five scripts, a different captain each, few shared players, salary left unused", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), T = D.gppTemplates(pool);
  assert.strictEqual(T.length, 5); assert.ok(T.every((t) => t.cpt.length && t.label));
  const chalk = D.chalkCaptains(pool, 2); assert.strictEqual(chalk.length, 2);
  const c = { name: "Play-Action", kind: "tournament", fee: 3, field: 79270, prizes: 200000, maxPerUser: 20 };
  const r = await D.gppBuild(pool, M, { rules: rl, exclude: {}, single: { oneRb: true }, genSims: 120, sims: 150, seed: 5 }, c, { n: 5, avoid: chalk, leave: 500 });
  assert.ok(!r.error, r.error); const n = r.lineups.length; assert.ok(n >= 4 && n <= 5);
  if (n < 5) assert.ok(r.warnings.some((w) => /Only 4 of 5/.test(w)), "says when fewer were built");
  const ids = (l) => l.slots.map((x) => x.player.id);
  assert.strictEqual(new Set(r.lineups.map((l) => l.slots[0].player.id)).size, n, "a different captain each");
  assert.ok(r.lineups.every((l) => !chalk.includes(l.slots[0].player.id)), "avoided captains stay off the captain spot");
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(ids(r.lineups[j]).filter((x) => ids(r.lineups[i]).includes(x)).length <= r.maxShared);
  r.lineups.forEach((l) => { assert.deepStrictEqual(D.validateLineup(l, rl), []); assert.ok(l.salary <= rl.cap - 500, "leaves the unused salary"); assert.ok(l.script && l.script[0].label); });
  assert.ok(r.set && r.set.anyTop >= 0 && r.set.anyTop <= 1);
});

test("Bolder / Safer swap a contest's lineup for another candidate, keeping a different captain from the other lineups", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown");
  const C = [{ id: "a", siteId: "1", name: "Big", kind: "tournament", fee: 1, field: 6000, prizes: 5000 }, { id: "b", siteId: "2", name: "Small", kind: "tournament", fee: 1, field: 200, prizes: 180 }];
  const res = await D.buildForContests(pool, M, { rules: rl, genSims: 150, sims: 200, judgeSims: 300, seed: 4, single: { oneRb: true } }, C);
  assert.ok(!res.error, res.error); assert.ok(res.multi.alt, "candidates kept for Bolder / Safer");
  for (const dir of ["bold", "safe"]) { const s = D.shiftPick(res, 0, dir, rl);
    if (s.error) { assert.match(s.error, /No (bolder|safer) lineup/); continue; }
    assert.notStrictEqual(s.lineup.slots[0].player.id, res.lineups[1].slots[0].player.id); assert.deepStrictEqual(D.validateLineup(s.lineup, rl), []); assert.strictEqual(s.lineup.shifted, dir); }
  assert.match(D.shiftPick({ multi: {} }, 0, "bold", rl).error, /Rebuild/);
  const one = await D.buildForContests(pool, M, { rules: rl, genSims: 150, sims: 200, judgeSims: 300, seed: 4, single: { oneRb: true }, allowOne: true }, [C[0]]);
  assert.ok(!one.error, one.error); assert.strictEqual(one.lineups.length, 1, "one contest alone builds when allowed");
});

test("tonight's checklist and matching an entries file to the lobby list", () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), cheap = pool.players.filter((p) => p.proj !== null && p.proj < 4 && p.pos !== "DST" && p.pos !== "K")[0];
  const lu = { slots: [{ player: pool.players.find((p) => p.proj > 10) }, { player: cheap }].filter((x) => x.player), forContest: { name: "X" } };
  const cl = D.checkList([lu], pool); assert.ok(cl.players.some((p) => p.id === cheap.id && /backup/.test(p.why)), "cheap backups are flagged");
  const list = [{ id: 11, name: "NFL Showdown $25K Bubble Screen", fee: 15, field: 1960 }, { id: 12, name: "NFL Showdown $40K Huddle", fee: 5, field: 9512 }];
  const m = D.matchContests([{ id: "12", name: "NFL Showdown $40K Huddle", fee: 5, n: 1 }, { id: "999", name: "NFL Showdown $25K Bubble Screen (DAL vs SEA)", fee: 15, n: 1 }, { id: "77", name: "Something else", fee: 2, n: 1 }], list);
  assert.strictEqual(m.length, 3); assert.strictEqual(m[0].contest.id, 12); assert.strictEqual(m[1].contest.id, 11); assert.ok(!m[2].contest);
});

test("Build all follows each contest's chip, warns when a payout is missing and can always include the favourite's lead back", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown");
  const C = [{ id: "a", siteId: "1", name: "Flat", kind: "tournament", fee: 5, field: 3000, prizes: 12000, table: [[1, 1, 1200], [2, 2, 600], [3, 600, 15]] },
    { id: "b", siteId: "2", name: "Top heavy", kind: "tournament", fee: 15, field: 2000, prizes: 25000, table: [[1, 1, 6000], [2, 2, 2000], [3, 400, 40]] },
    { id: "c", siteId: "3", name: "Unread", kind: "tournament", fee: 3, field: 2500, prizes: 6000 }];
  const base = { rules: rl, genSims: 150, sims: 200, judgeSims: 300, seed: 4, single: { oneRb: true } };
  const res = await D.buildForContests(pool, M, base, C); assert.ok(!res.error, res.error);
  const by = (r, id) => r.lineups.find((l) => l.forContest.siteId === id).forContest;
  assert.strictEqual(by(res, "1").risk, "safer"); assert.strictEqual(by(res, "2").risk, "bold"); assert.strictEqual(by(res, "3").risk, "balanced");
  assert.ok(by(res, "1").cash >= 0 && by(res, "1").cash <= 1, "cash rate kept for the card");
  assert.ok(res.warnings.some((w) => /No payout read for Unread/.test(w)), "names the contest with no payout");
  assert.ok(!res.warnings.some((w) => /No payout read for (Flat|Top heavy)/.test(w)));
  const A = res.multi.alt, j1 = res.multi.contests.findIndex((c) => c.name === "Flat"); assert.ok(j1 >= 0 && A);
  const old = await D.buildForContests(pool, M, { ...base, byRisk: false }, C); assert.ok(!old.error); assert.strictEqual(by(old, "1").risk, null, "off: as before");
  const lb = await D.buildForContests(pool, M, { ...base, leadBack: true }, C); assert.ok(!lb.error, lb.error);
  const anchor = lb.lineups.find((l) => l.leadBack); assert.ok(anchor, "the lead-back lineup is one of the picks");
  const cpt = anchor.slots[0].player; assert.strictEqual(cpt.pos, "RB"); assert.deepStrictEqual(D.validateLineup(anchor, rl), []);
  const tm = anchor.slots.map((x) => x.player).filter((p) => p.team === cpt.team);
  assert.ok(tm.some((p) => p.pos === "DST"), "with his team's defense"); if (pool.players.some((p) => p.team === cpt.team && p.pos === "K" && !p.out)) assert.ok(tm.some((p) => p.pos === "K"), "and kicker");
  assert.strictEqual(new Set(lb.lineups.map((l) => l.slots[0].player.id)).size, lb.lineups.length, "still a different captain each");
  assert.ok(lb.multi.leadBack);
  const one = await D.buildForContests(pool, M, { ...base, leadBack: true, allowOne: true }, [C[0]]); assert.ok(!one.error); assert.ok(!one.lineups[0].leadBack, "one contest: not forced");
});

test("Build all can always include a lineup for a close, low-scoring game: a kicker or defense at captain with both defenses", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown");
  const C = [{ id: "a", siteId: "1", name: "Flat", kind: "tournament", fee: 5, field: 3000, prizes: 12000, table: [[1, 1, 1200], [2, 2, 600], [3, 600, 15]] },
    { id: "b", siteId: "2", name: "Top heavy", kind: "tournament", fee: 15, field: 2000, prizes: 25000, table: [[1, 1, 6000], [2, 2, 2000], [3, 400, 40]] },
    { id: "c", siteId: "3", name: "Unread", kind: "tournament", fee: 3, field: 2500, prizes: 6000 }];
  const base = { rules: rl, genSims: 150, sims: 200, judgeSims: 300, seed: 4, single: { oneRb: true } };
  const r = await D.buildForContests(pool, M, { ...base, leadBack: true, lowScore: true }, C); assert.ok(!r.error, r.error);
  const low = r.lineups.find((l) => l.lowScore); assert.ok(low, "the low-scoring lineup is one of the picks"); assert.ok(r.multi.lowScore);
  assert.ok(["K", "DST"].includes(low.slots[0].player.pos), "kicker or defense at captain"); assert.deepStrictEqual(D.validateLineup(low, rl), []);
  const dst = pool.players.filter((p) => p.pos === "DST" && !p.out).map((p) => p.id); dst.forEach((id) => assert.ok(low.slots.some((x) => x.player.id === id), "both defenses"));
  assert.ok(r.lineups.some((l) => l.leadBack), "the lead-back lineup is still there");
  assert.strictEqual(new Set(r.lineups.map((l) => l.slots[0].player.id)).size, r.lineups.length, "still a different captain each");
  const two = await D.buildForContests(pool, M, { ...base, lowScore: true }, C.slice(0, 2)); assert.ok(!two.error); assert.ok(!two.lineups.some((l) => l.lowScore), "two contests: not forced");
  const off = await D.buildForContests(pool, M, base, C); assert.ok(!off.error); assert.ok(!off.multi.lowScore, "off unless asked");
});

test("the checklist names regulars left out by the missed-games rule, so he can add them back if they are active", () => {
  const pool = poolOf(sd), p = pool.players.find((x) => x.pos === "RB" && x.proj > 8), q = pool.players.find((x) => x.pos === "WR" && x.proj > 0 && x.proj < 5);
  const P = { ...pool, players: pool.players.map((x) => x === p ? { ...x, out: true, outBy: "missed", miss: { n: 3, last: 7, avg: 11.2 } } : x === q ? { ...x, out: true, outBy: "missed", miss: { n: 2, last: 9, avg: 3 } } : x) };
  const lu = { slots: [{ player: pool.players.find((x) => x.proj > 10 && x !== p) }] };
  const cl = D.checkList([lu], P), row = cl.players.find((x) => x.id === p.id);
  assert.ok(row && row.leftOut && /Week 7/.test(row.why) && /inactive list/.test(row.why), "a regular left out is listed");
  assert.ok(!cl.players.some((x) => x.id === q.id), "a backup averaging under 8 is not");
});

test("up to 150 lineups (Dec 21 2026): the contest's own entry limit caps it; a 150 Showdown set is distinct, within limits, and quick", async () => {
  assert.strictEqual(D.MAX_LINEUPS, 150); assert.strictEqual(D.LINEUP_COUNTS[D.LINEUP_COUNTS.length - 1], 150);
  assert.deepStrictEqual([D.maxLineups({ maxPerUser: 20 }), D.maxLineups({ maxPerUser: 1 }), D.maxLineups({ maxPerUser: null }), D.maxLineups({ maxPerUser: 500 }), D.maxLineups(null)], [20, 1, 150, 150, 150]);
  const w = D.squashWarnings(["other", "Lineup 1 a", "Lineup 2 b", "Lineup 3 c", "Lineup 4 d"]);
  assert.strictEqual(w.length, 4); assert.ok(/^2 more lineups/.test(w[3])); assert.deepStrictEqual(D.squashWarnings(["Lineup 1 a", "x"]), ["Lineup 1 a", "x"]);
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), sty = D.styleSpecs(D.styleMix(150), 150), byName = (n) => pool.players.find((p) => p.name === n);
  const lk = pool.players.filter((p) => p.proj > 0 && !p.out).sort((a, b) => b.proj - a.proj), lock = lk[0], cap = lk[1], t0 = Date.now();
  const r = await D.generate(pool, M, { rules: rl, specs: sty.specs, risk: sty.risk, sims: 400, genSims: 300, reportSims: 300, locks: [lock.id], limits: { pct: 0.5, players: { [cap.id]: { pct: 0.2 } } } });
  assert.ok(!r.error, r.error); const L = r.lineups;
  assert.ok(L.length >= 100, "made " + L.length); assert.strictEqual(new Set(L.map((l) => l.key)).size, L.length, "all different");
  L.forEach((l) => assert.deepStrictEqual(D.validateLineup(l, rl), []));
  assert.ok(L.every((l) => l.slots.some((x) => x.player.id === lock.id)), "locked player in every lineup");
  const ex = D.exposure(L), cnt = (id) => (ex.find((e) => e.id === id) || { count: 0 }).count;
  assert.ok(cnt(cap.id) <= Math.floor(0.2 * L.length + 1e-9) || cnt(cap.id) <= Math.floor(0.2 * 150), "capped player " + cnt(cap.id));
  ex.filter((e) => e.id !== lock.id).forEach((e) => assert.ok(e.count <= 75, e.name + " in " + e.count));
  assert.ok(r.warnings.filter((x) => /^Lineup \d+/.test(x)).length <= 2, "per-lineup notes squashed");
  assert.ok(Date.now() - t0 < 60000, "took " + (Date.now() - t0) + " ms");
});
