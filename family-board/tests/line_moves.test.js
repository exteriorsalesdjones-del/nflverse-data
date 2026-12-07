// Game line moves (artifact/line_moves.js), Dec 7 2026
const test = require("node:test"), assert = require("node:assert");
const L = require("../artifact/line_moves.js"), D = require("../artifact/dfs.js");
const proj = { week: 13, generated_at: "2026-12-07T05:00:00Z", model: {}, games: [{ g: "2026_13_DAL_SEA", away: "DAL", home: "SEA", spread: 6.5, total: 51.5 }],
  players: { a: { n: "Seattle Back", t: "SEA", p: "RB", g: "2026_13_DAL_SEA", c: { rush_yds: 70, rush_td: 0.6, rec: 2, rec_yds: 15 }, u: {}, opp: {} },
             b: { n: "Dallas Receiver", t: "DAL", p: "WR", g: "2026_13_DAL_SEA", c: { rec: 6, rec_yds: 75, rec_td: 0.5 }, u: {}, opp: {} } },
  dst: { SEA: { mean: 7, o: "DAL", g: "2026_13_DAL_SEA" } }, k: {} };
const slate = { site: "dk", players: [{ id: "1", name: "Seattle Back", pos: "RB", team: "SEA", opp: "DAL", game: "DAL@SEA", salary: 6000 }, { id: "2", name: "Dallas Receiver", pos: "WR", team: "DAL", opp: "SEA", game: "DAL@SEA", salary: 6000 }, { id: "3", name: "Seahawks", pos: "DST", team: "SEA", opp: "DAL", game: "DAL@SEA", salary: 3000 }] };
const P = (pool, n) => pool.players.find((p) => p.name === n);

test("line shift: total and spread move each side the right way; nothing when unchanged", () => {
  const b = L.baseLines(proj)["2026_13_DAL_SEA"];
  assert.strictEqual(L.lineShift(b, { total: 51.5, spread: 6.5 }, "SEA", "RB"), null);
  const up = L.lineShift(b, { total: 53.5, spread: 6.5 }, "DAL", "WR"); assert.ok(Math.abs(up.pct - 2 * L.LINE_SENS.WR.t) < 0.06);
  const fav = L.lineShift(b, { total: 51.5, spread: 8.5 }, "SEA", "DST"), dog = L.lineShift(b, { total: 51.5, spread: 8.5 }, "DAL", "RB");
  assert.ok(fav.keep > 1 && dog.keep < 1, "home favored by more: home defense up, away back down");
  assert.ok(L.lineShift(b, { total: 200, spread: 6.5 }, "SEA", "QB").keep <= 1.25, "capped");
  assert.strictEqual(up.from, "total 51.5, SEA by 6.5"); assert.strictEqual(up.to, "total 53.5, SEA by 6.5");
});

test("feed lines: only newer than the projections and different, DraftKings first", () => {
  const feed = { week: 13, game_lines: [{ game_id: "2026_13_DAL_SEA", book: "FanDuel", total: { line: 50.5 }, spread: { home_line: -7 }, captured_at: "2026-12-07T12:00:00Z" },
    { game_id: "2026_13_DAL_SEA", book: "DraftKings", total: { line: 49.5 }, spread: { home_line: -7 }, captured_at: "2026-12-07T12:00:00Z" }] };
  const f = L.feedLines(proj, feed)["2026_13_DAL_SEA"]; assert.strictEqual(f.total, 49.5); assert.strictEqual(f.spread, 7); assert.strictEqual(f.book, "DraftKings");
  assert.deepStrictEqual(L.feedLines(proj, { ...feed, game_lines: feed.game_lines.map((m) => ({ ...m, captured_at: "2026-12-06T12:00:00Z" })) }), {}, "older than the projections: ignored");
  assert.deepStrictEqual(L.feedLines(proj, { ...feed, week: 12 }), {}, "another week: ignored");
});

test("buildPool with a moved line: that game's players change and say why; without it nothing changes", () => {
  const off = D.buildPool(slate, proj, {}), on = D.buildPool(slate, proj, { lineAdj: L.makeAdj(proj, { "2026_13_DAL_SEA": { total: 47.5, spread: 6.5, src: "feed" } }) });
  const r0 = P(off, "Dallas Receiver"), r1 = P(on, "Dallas Receiver");
  assert.strictEqual(r0.lineMove, undefined); assert.ok(r1.proj < r0.proj); assert.ok(Math.abs(r1.proj / r0.proj - (1 - 4 * L.LINE_SENS.WR.t / 100)) < 0.001);
  assert.ok(r1.flags[0].startsWith("Line moved (total 51.5, SEA by 6.5 to total 47.5, SEA by 6.5)"));
  assert.ok(P(on, "Seahawks").proj > P(off, "Seahawks").proj, "lower total: defense up"); assert.strictEqual(on.stats.lineMoved, 3);
  assert.strictEqual(L.makeAdj(proj, {}), null);
});
