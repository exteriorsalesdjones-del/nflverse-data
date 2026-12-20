/* Game simulation tests: node --test tests/game_sim.test.js */
const test = require("node:test"), assert = require("node:assert");
const G = require("../artifact/game_sim.js"), P = require("../artifact/game_sim_params.json");

const team = (t, pre) => ({ team: t, players: [
  { id: pre + "qb", pos: "QB", carry: 0.1, pass: 1 }, { id: pre + "rb", pos: "RB", carry: 0.6, target: 0.12, i5: 0.65, ez: 0.05 },
  { id: pre + "wr", pos: "WR", target: 0.28, ez: 0.3 }, { id: pre + "te", pos: "TE", target: 0.16, ez: 0.22 }] });

test("an even game scores like the league and the market", () => {
  const g = { home: team("H", "h"), away: team("A", "a") };
  G.tune(P, g, 0, 45, { n: 2000 });
  const r = G.simulate(P, g, 6000, 1), m = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(Math.abs(m(r.home.pts) - 22.5) < 1.2, "home points " + m(r.home.pts));
  assert.ok(Math.abs(m(r.away.pts) - 22.5) < 1.2, "away points " + m(r.away.pts));
  assert.ok(r.plays > 55 && r.plays < 68, "plays per team " + r.plays);
});

test("the favourite scores more and wins more often", () => {
  const g = { home: team("H", "h"), away: team("A", "a") };
  G.tune(P, g, 7, 47, { n: 2000 });
  const r = G.simulate(P, g, 6000, 2), c = G.combo(r, [{ kind: "ml", team: "home" }]);
  assert.ok(c.each[0] > 0.65 && c.each[0] < 0.85, "home win " + c.each[0]);
});

test("same path: a receiver's touchdown is his QB's passing touchdown", () => {
  const g = { home: team("H", "h"), away: team("A", "a") };
  const r = G.simulate(P, g, 3000, 3), s = r.stats;
  let rec = 0, pass = 0;
  for (let i = 0; i < r.n; i++) { rec += s.hrb.recTd[i] + s.hwr.recTd[i] + s.hte.recTd[i]; pass += s.hqb.passTd[i]; }
  assert.ok(pass >= rec, "QB passing TDs cover the tracked receivers' TDs");
});

test("a scorer goes with the over, teammates compete a little", () => {
  const g = { home: team("H", "h"), away: team("A", "a") };
  G.tune(P, g, 0, 45, { n: 2000 });
  const r = G.simulate(P, g, 10000, 4);
  assert.ok(G.combo(r, [{ kind: "td", id: "hrb" }, { kind: "total", side: "over", line: 44.5 }]).ratio > 1.1);
  assert.ok(G.combo(r, [{ kind: "td", id: "hrb" }, { kind: "total", side: "under", line: 44.5 }]).ratio < 0.9);
  assert.ok(G.combo(r, [{ kind: "td", id: "hrb" }, { kind: "td", id: "hwr" }]).ratio < 1);
});

test("joint chance stays inside what any joint chance can be", () => {
  assert.strictEqual(G.jointFromRatio([0.3, 0.5], 1), 0.15);
  assert.strictEqual(G.jointFromRatio([0.3, 0.5], 9), 0.3);
  assert.ok(Math.abs(G.jointFromRatio([0.9, 0.95], 0.1) - 0.85) < 1e-12);
});

test("only the tested same-game shapes use the simulation", () => {
  const g = { home: "H", away: "A" };
  const td = (id, t) => ({ gsis_id: id, team: t, game_id: "x", p: 0.3 });
  const ln = (market, side, line) => ({ kind: "line", market, side, line, game_id: "x", p: 0.5 });
  assert.strictEqual(G.testedShape([td("a", "H"), ln("total", "over", 44.5)], g), "td+line");
  assert.strictEqual(G.testedShape([td("a", "H"), ln("ml", "away")], g), "td+line");
  assert.strictEqual(G.testedShape([td("a", "H"), td("b", "H"), ln("total", "under", 44.5)], g), "two teammates' TDs+total");
  assert.strictEqual(G.testedShape([td("a", "H"), ln("spread", "home", -3.5), ln("total", "over", 44.5)], g), "td+own spread+total");
  assert.strictEqual(G.testedShape([td("a", "H"), ln("spread", "away", 3.5), ln("total", "over", 44.5)], g), null);
  assert.strictEqual(G.testedShape([td("a", "H"), td("b", "H")], g), null);
  assert.strictEqual(G.testedShape([td("a", "H"), td("b", "A"), ln("total", "over", 44.5)], g), null);
  assert.strictEqual(G.testedShape([ln("spread", "home", -3.5), ln("total", "over", 44.5)], g), null);
  assert.strictEqual(G.testedShape([td("a", "H"), { kind: "prop", stat: "rec_yds", side: "over", line: 50.5, game_id: "x", p: 0.5 }], g), null);
  assert.strictEqual(G.testedShape([{ ...td("a", "H"), market: "2plus_td" }, ln("total", "over", 44.5)], g), null);
});

test("slip: tested group changes the headline, untested stays multiplied with a research figure", () => {
  const slate = { game_id: "x", home: "H", away: "A", spread_line: 3, total_line: 46,
    teams: [["H", "h"], ["A", "a"]].map(([t, pre]) => ({ team: t, candidates: team(t, pre).players.map((p) => ({ gsis_id: p.id, pos: p.pos, carry_share: p.carry, target_share: p.target, i5_share: p.i5, ez_share: p.ez, quality: "ok" })) })) };
  const games = { x: slate };
  const td = (id, t) => ({ gsis_id: id, team: t, game_id: "x", p: 0.4 });
  const a = G.slipChance(P, [td("hrb", "H"), { kind: "line", market: "total", side: "over", line: 46, game_id: "x", p: 0.5 }], games, 6000);
  assert.ok(a.used && a.p > a.p_plain, JSON.stringify(a));
  const b = G.slipChance(P, [td("hrb", "H"), td("hwr", "H")], games, 6000);
  assert.ok(!b.used && Math.abs(b.p - b.p_plain) < 1e-12 && b.research < b.p_plain, JSON.stringify(b));
  const c = G.slipChance(P, [td("hrb", "H"), { gsis_id: "awr", team: "A", game_id: "y", p: 0.3 }], games, 6000);
  assert.ok(!c.used && Math.abs(c.p - 0.12) < 1e-12);
  const d = G.slipChance(P, [td("hrb", "H"), { kind: "line", market: "total", side: "over", line: 46, game_id: "x", p: null }], games, 6000);
  assert.strictEqual(d.p, null);
});

test("an unavailable player is left out of his team's shares", () => {
  const slate = { home: "H", away: "A", spread_line: 0, total_line: 44, teams: [
    { team: "H", candidates: [{ gsis_id: "x1", pos: "RB", carry_share: 0.6, quality: "unavailable" }, { gsis_id: "x2", pos: "RB", carry_share: 0.3, quality: "ok" }] },
    { team: "A", candidates: [] }] };
  const inp = G.gameFromSlate(slate);
  assert.deepStrictEqual(inp.home.players.map((p) => p.id), ["x2"]);
});
