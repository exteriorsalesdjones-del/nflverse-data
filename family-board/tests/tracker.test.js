// Results tracker (artifact/tracker.js, Dec 7 2026). Run: node --test tests/tracker.test.js
const test = require("node:test");
const assert = require("node:assert");
const T = require("../artifact/tracker.js");

const HIST = [
  "Sport,Game_Type,Entry_Key,Entry,Contest_Key,Contest_Date_EST,Place,Points,Winnings_Non_Ticket,Winnings_Ticket,Contest_Entries,Entry_Fee,Prize_Pool,Places_Paid",
  'NFL,Showdown Captain Mode,9001,"NFL Showdown $5 Huddle [Single Entry]",111,2026-11-30 20:15:00,12,101.5,$25.00,$0.00,500,$5.00,"$2,250.00",100',
  'NFL,Showdown Captain Mode,9002,"NFL Showdown $3 Play-Action [20 Entry Max]",222,2026-11-30 20:15:00,400,88.2,$0.00,$0.00,1000,$3.00,"$2,700.00",200',
  'NFL,Showdown Captain Mode,9003,"NFL Showdown $3 Play-Action [20 Entry Max]",222,2026-11-30 20:15:00,90,97.0,$6.00,$0.00,1000,$3.00,"$2,700.00",200',
  'NFL,Classic,9004,"NFL $20 Milly Maker",333,2026-11-29 13:00:00,90000,120.1,$0.00,$0.00,200000,$20.00,"$1,000,000.00",40000',
  'NBA,Classic,9005,"NBA $5 Something",444,2026-11-29 19:00:00,1,300,$100.00,$0.00,10,$5.00,$45.00,2',
].join("\n");
const GAMES = [{ week: 13, away: "DAL", home: "SEA", kickoff_ms: Date.parse("2026-12-01T01:15:00Z") }, { week: 13, away: "KC", home: "LA", kickoff_ms: Date.parse("2026-11-29T18:00:00Z") },
  { week: 14, away: "DAL", home: "SEA", kickoff_ms: Date.parse("2026-12-08T01:15:00Z") }];
const lu = (id, cid, team, opp, proj, cfg, extra) => Object.assign({ id, cid, saved: { proj, slots: [{ team, opp, startMs: Date.parse("2026-12-01T01:15:00Z") }] }, savedAt: "2026-11-30T15:00:00Z", cfg: cfg ? T.stamp(cfg) : undefined }, extra || {});

test("reads the DraftKings history file: NFL only, money as numbers, tickets added", () => {
  const h = T.readHistory(HIST);
  assert.deepStrictEqual(h.problems, []);
  assert.strictEqual(h.rows.length, 4); assert.strictEqual(h.skipped, 1);
  assert.deepStrictEqual([h.rows[0].contestKey, h.rows[0].fee, h.rows[0].won, h.rows[0].points, h.rows[0].place, h.rows[0].field], ["111", 5, 25, 101.5, 12, 500]);
  const bad = T.readHistory("Name,Salary\nA,1");
  assert.ok(bad.problems[0].includes("contest history"));
  const alt = T.readHistory("contest id,entry fee,winnings,points\n55,3,10,99");
  assert.strictEqual(alt.rows[0].won, 10);
});

test("a later file replaces the same entries and keeps the rest", () => {
  const a = T.readHistory(HIST).rows, b = [Object.assign({}, a[1], { won: 50 })];
  const m = T.mergeHistory(a, b); assert.strictEqual(m.length, 4); assert.strictEqual(m.find((r) => r.entry === "9002").won, 50);
});

test("finds the week of a lineup from its game", () => {
  assert.strictEqual(T.weekFor({ slots: [{ team: "SEA", opp: "DAL", startMs: Date.parse("2026-12-08T01:15:00Z") }] }, GAMES), 14);
  assert.strictEqual(T.weekFor({ slots: [{ team: "LAR", opp: "KC", startMs: Date.parse("2026-11-29T18:00:00Z") }] }, GAMES), 13);
  assert.strictEqual(T.weekFor({ slots: [] }, GAMES, "2026-11-29T12:00:00Z"), 13);
});

test("matches entries to saved lineups by points, counts the rest, splits typed winnings", () => {
  const contests = { c1: { name: "Huddle", siteId: "111", fee: 5, single: true }, c2: { name: "Play-Action", siteId: "222", fee: 3, single: true }, c3: { name: "Pylon", fee: 10, single: true } };
  const lineups = [lu("a", "c1", "SEA", "DAL", 90, { weather: true }), lu("b", "c2", "SEA", "DAL", 80, { weather: false }), lu("c", "c2", "SEA", "DAL", 85, { weather: true }),
    lu("d", "c3", "SEA", "DAL", 70, { weather: false }, { entered: true }), lu("e", "c3", "SEA", "DAL", 70, null)];
  const grades = { a: { complete: true, total: 101.5 }, b: { complete: true, total: 88.0 }, c: { complete: true, total: 97.2 }, d: { complete: true, total: 60 }, e: { complete: false, total: 0, pending: 6 } };
  const weeks = { a: 13, b: 13, c: 13, d: 13, e: 13 };
  const t = T.track({ lineups, contests, grades, weeks, history: T.readHistory(HIST).rows, typed: { c3: 15 }, games: GAMES });
  const by = Object.fromEntries(t.lineups.map((l) => [l.id, l]));
  assert.deepStrictEqual([by.a.won, by.a.fee, by.a.money], [25, 5, "entry"]);
  assert.deepStrictEqual([by.b.won, by.c.won], [0, 6]);          // 88.0 ~ 88.2, 97.2 ~ 97.0
  assert.deepStrictEqual([by.d.fee, by.d.won, by.d.money], [10, 15, "split"]);   // only the lineup marked entered
  assert.strictEqual(by.e.money, null);
  // money: 3 history contests in the app's record + typed one; Milly Maker is "not built in the app"
  assert.strictEqual(t.other.contests, 1); assert.strictEqual(t.other.fee, 20);
  assert.deepStrictEqual([t.money.fee, t.money.won, t.money.net], [5 + 6 + 10 + 20, 25 + 6 + 15, 25 + 6 + 15 - 41]);
  // settings: weather on = a, c; off = b, d; e has no record and is left out
  const w = t.settings.find((s) => s.id === "weather");
  assert.deepStrictEqual([w.on.n, w.off.n, w.unknown], [2, 2, 1]);
  assert.strictEqual(w.on.avgDiff, Math.round(((101.5 - 90) + (97.2 - 85)) / 2 * 100) / 100);
  assert.deepStrictEqual([w.on.won, w.on.fee, w.on.net], [31, 8, 23]);
  assert.ok(w.on.small);
  assert.ok(T.settingLine(w).startsWith("With it: 2 lineups"));
  // weeks: week 13 has all four contests in the app's record and the Milly Maker (dated Nov 29)
  const w13 = t.weeks.find((x) => x.week === 13); assert.strictEqual(w13.contests, 4); assert.strictEqual(w13.fee, 41);
  assert.ok(T.csvOut(t).split("\n")[0].startsWith("week,contest,lineup_id"));
});

test("build of each lineup and changed-after-saving", () => {
  assert.strictEqual(T.buildOf({ cfg: T.stamp({ style: "upside" }), saved: {} }), "Upside");
  assert.strictEqual(T.buildOf({ saved: { script: "DAL shootout" } }), "Game script");
  assert.strictEqual(T.buildOf({ saved: { type: "balanced" } }), "Balanced");
  assert.strictEqual(T.settingOf({ changedAt: "x" }, "changed"), true);
  assert.strictEqual(T.settingOf({}, "weather"), null);
});
