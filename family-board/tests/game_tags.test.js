// Game tags on the page (artifact/lib.js): division games and must-win games.   Run: node --test tests/game_tags.test.js
// The division fixture is every 2026 game with the public schedule file's own division flag (tests/fixtures/race/).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path");
const FB = require("../artifact/lib.js");
const DIV26 = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "race", "div_games_2026.json"), "utf8")).games;

test("every 2026 game: the page's division map agrees with the schedule file", () => {
  assert.strictEqual(DIV26.length, 272);
  let n = 0;
  for (const [away, home, flag] of DIV26) { const d = FB.divisionOf(away, home); assert.strictEqual(d !== null, !!flag, `${away} at ${home}`); if (d) n++; }
  assert.strictEqual(n, 96);                                    // 32 teams x 6 division games / 2
});

test("division names, either order, and other codes for the same clubs", () => {
  assert.strictEqual(FB.divisionOf("NE", "MIA"), "AFC East");
  assert.strictEqual(FB.divisionOf("MIA", "NE"), "AFC East");
  assert.strictEqual(FB.divisionOf("LA", "SF"), "NFC West");
  assert.strictEqual(FB.divisionOf("LAR", "SF"), "NFC West");    // a sportsbook's code for the Rams
  assert.strictEqual(FB.divisionOf("ne", "mia"), "AFC East");
  assert.strictEqual(FB.divisionOf("NE", "SEA"), null);
  assert.strictEqual(FB.divisionOf("NE", "NYG"), null);          // same city region, different conference
  assert.strictEqual(FB.divisionOf("", "NE"), null);
  assert.strictEqual(FB.divisionOf(undefined, undefined), null);
  assert.strictEqual(Object.keys(FB.DIVISIONS).length, 8);
  assert.ok(Object.values(FB.DIVISIONS).every((t) => t.length === 4));
  assert.strictEqual(new Set(Object.values(FB.DIVISIONS).flat()).size, 32);
});

test("the page's divisions are the refresh's divisions (refresh/race.py)", () => {
  const py = fs.readFileSync(path.join(__dirname, "..", "refresh", "race.py"), "utf8");
  for (const [name, teams] of Object.entries(FB.DIVISIONS)) {
    const m = new RegExp(`"${name}": \\[([^\\]]+)\\]`).exec(py); assert.ok(m, name);
    assert.deepStrictEqual(m[1].split(",").map((s) => s.trim().replace(/"/g, "")), teams, name);
  }
});

test("a game's tags: division from the teams, must win from the week's data", () => {
  const g = { game_id: "2026_14_LA_SF", away: "LA", home: "SF", must_win: [{ team: "LA", p_win: 0.571, p_loss: 0.031 }] };
  const t = FB.gameTags(g);
  assert.strictEqual(t.division, "NFC West");
  assert.strictEqual(t.mustWin.length, 1);
  assert.deepStrictEqual([t.mustWin[0].team, t.mustWin[0].p_win, t.mustWin[0].p_loss], ["LA", 0.571, 0.031]);
  assert.strictEqual(t.mustWin[0].text, "LA made the playoffs in 57% of the season run-throughs where it won this game and 3% where it lost.");
  // a schedule row has no must_win of its own: it comes from the same game in the week's slate
  const row = { game_id: "2026_14_LA_SF", away: "LA", home: "SF" };
  assert.deepStrictEqual(FB.gameTags(row).mustWin, []);
  assert.strictEqual(FB.gameTags(row, g).mustWin[0].team, "LA");
  // both teams can be tagged
  const both = FB.gameTags({ away: "BAL", home: "PIT", must_win: [{ team: "BAL", p_win: 1, p_loss: 0 }, { team: "PIT", p_win: 1, p_loss: 0 }] });
  assert.deepStrictEqual(both.mustWin.map((m) => m.team), ["BAL", "PIT"]);
  assert.strictEqual(both.division, "AFC North");
  assert.match(both.mustWin[0].text, /over 99% of the season run-throughs where it won this game and under 1% where it lost/);
});

test("no tags without data, and bad rows are left out", () => {
  assert.deepStrictEqual(FB.gameTags(null), { division: null, mustWin: [] });
  assert.deepStrictEqual(FB.gameTags({ away: "NE", home: "SEA" }), { division: null, mustWin: [] });       // data from before the tags
  assert.deepStrictEqual(FB.gameTags({ away: "NE", home: "SEA", must_win: [] }), { division: null, mustWin: [] });
  assert.deepStrictEqual(FB.gameTags({ away: "NE", home: "SEA", must_win: "yes" }).mustWin, []);
  const t = FB.gameTags({ away: "NE", home: "SEA", must_win: [{ team: "KC", p_win: 0.5, p_loss: 0 }, { team: "NE" }, null, { team: "SEA", p_win: "0.4", p_loss: 0 }, { team: "NE", p_win: 0.2, p_loss: 0.01 }] });
  assert.deepStrictEqual(t.mustWin.map((m) => m.team), ["NE"]);      // a team not in the game, a row with no numbers and a text number are dropped
});

test("shares in words", () => {
  assert.strictEqual(FB.sharePct(0), "under 1%");
  assert.strictEqual(FB.sharePct(0.0049), "under 1%");
  assert.strictEqual(FB.sharePct(0.005), "1%");
  assert.strictEqual(FB.sharePct(0.342), "34%");
  assert.strictEqual(FB.sharePct(0.9949), "99%");
  assert.strictEqual(FB.sharePct(0.995), "over 99%");
  assert.strictEqual(FB.sharePct(1), "over 99%");
});
