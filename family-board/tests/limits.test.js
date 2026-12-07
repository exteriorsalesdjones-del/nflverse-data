// Player limits (exposure controls) in artifact/dfs.js, Dec 7 2026. Run: node --test tests/limits.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const D = require("../artifact/dfs.js");

const read = (f) => fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8");
const model = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "refresh", "dfs_model.json"), "utf8"));
const M = { dist: model.dist, corr: model.corr };
const main = D.readSalaryFile(read("dk_main.csv")), sd = D.readSalaryFile(read("dk_showdown.csv"));
const upOf = (sl) => ({ rows: sl.players.map((p) => ({ id: p.id, name: p.name, team: p.team, pos: p.pos, proj: p.avg > 0 ? p.avg : null, floor: null, ceil: null, own: null })) });
const poolOf = (sl) => D.buildPool(sl, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: upOf(sl) });
const count = (L) => { const e = {}, c = {}; L.forEach((l) => l.slots.forEach((x, i) => { e[x.player.id] = (e[x.player.id] || 0) + 1; if (!i) c[x.player.id] = (c[x.player.id] || 0) + 1; })); return { e, c }; };
const base = (rl) => ({ rules: rl, contest: { kind: "tournament", field: 20000, fee: 5, maxPerUser: 20 }, locks: [], exclude: {}, existing: [], sims: 300, reportSims: 300, genSims: 200, single: rl.single ? { oneRb: true, noDstVsQb: false } : undefined });
const plan = (n) => Array.from({ length: n }, (_, i) => (i % 2 ? "balanced" : "aggressive"));

test("limitsFor: a share becomes lineups rounded down, never below 1; 0 leaves out; captain 0 is never captain", () => {
  const L = D.limitsFor({ pct: 0.4, cpt: 2, players: { a: { pct: 0 }, b: { cpt: 0 }, c: { pct: 0.1 } } }, 5);
  assert.strictEqual(L.max, 2); assert.strictEqual(L.cpt, 2); assert.strictEqual(L.by.a.max, 0); assert.strictEqual(L.by.b.cpt, 0); assert.strictEqual(L.by.c.max, 1);
  assert.strictEqual(D.limitOf(L, "x"), 2); assert.strictEqual(D.limitOf(L, "c"), 1); assert.strictEqual(D.cptLimitOf(L, "b"), 0);
  assert.strictEqual(D.limitsFor(undefined, 5).any, false); assert.strictEqual(D.limitsFor({ pct: 0.5 }, 20).max, 10);
  assert.match(D.limitsText(L, { a: "Ann", b: "Bo", c: "Cy" }), /any one player in at most 2 of 5, the same captain in at most 2, Ann left out, Bo never captain, Cy in at most 1/);
  assert.deepStrictEqual(D.zeroLimits({ pct: 0.4, players: { a: { pct: 0 }, b: { cpt: 0 }, c: { pct: 0.3 } } }), { players: { a: { pct: 0 }, b: { cpt: 0 } } });
});

test("Showdown: share and captain limits hold in every lineup, never loosened", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), b = base(rl);
  const plain = await D.generate(pool, M, { ...b, plan: plan(8) }), top = Object.entries(count(plain.lineups).e).sort((x, y) => y[1] - x[1])[0][0];
  const r = await D.generate(pool, M, { ...b, plan: plan(8), limits: { pct: 0.5, cpt: 2, players: { [top]: { cpt: 0 } } } });
  assert.ok(!r.error, r.error); const { e, c } = count(r.lineups);
  Object.values(e).forEach((v) => assert.ok(v <= 4, "nobody in more than 4 of 8"));
  Object.values(c).forEach((v) => assert.ok(v <= 2, "same captain at most twice"));
  assert.ok(!c[top], "never captain"); assert.ok(r.limits && /never captain/.test(r.limits.text));
});

test("Showdown: a player left out is in no lineup; a locked player is not held to a limit and a note says so", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), b = base(rl), ids = pool.players.filter((p) => p.proj).sort((x, y) => y.proj - x.proj).map((p) => p.id);
  const r = await D.generate(pool, M, { ...b, plan: plan(5), limits: { players: { [ids[0]]: { pct: 0 } } } });
  assert.ok(!r.error); assert.ok(r.lineups.every((l) => l.slots.every((x) => x.player.id !== ids[0])));
  const r2 = await D.generate(pool, M, { ...b, plan: plan(5), locks: [ids[1]], limits: { pct: 0.4 } });
  assert.ok(r2.lineups.every((l) => l.slots.some((x) => x.player.id === ids[1])), "the lock wins");
  assert.ok(r2.warnings.some((w) => /locked into every lineup/.test(w)));
});

test("Showdown: limits nothing can meet give fewer lineups and say why", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), b = base(rl);
  const r = await D.generate(pool, M, { ...b, plan: plan(20), limits: { pct: 0.1 } });   // each player in 2 of 20 at most
  assert.ok(!r.error); const { e } = count(r.lineups); Object.values(e).forEach((v) => assert.ok(v <= 2));
  if (r.lineups.length < 20) assert.ok(r.warnings.some((w) => /your player limits/.test(w)));
});

test("Classic: share limit and a single player's limit hold", async () => {
  const pool = poolOf(main), rl = D.rules("dk:classic"), b = base(rl);
  const plain = await D.generate(pool, M, { ...b, plan: plan(6), candidates: 200 }), top = Object.entries(count(plain.lineups).e).sort((x, y) => y[1] - x[1])[0][0];
  const r = await D.generate(pool, M, { ...b, plan: plan(6), candidates: 200, limits: { pct: 0.5, players: { [top]: { pct: 0.2 } } } });
  assert.ok(!r.error, r.error); const { e } = count(r.lineups);
  Object.values(e).forEach((v) => assert.ok(v <= 3)); assert.ok((e[top] || 0) <= 1);
});

test("game-script plan and several contests keep the limits", async () => {
  const pool = poolOf(sd), rl = D.rules("dk:showdown"), b = base(rl), c = b.contest;
  const g = await D.gppBuild(pool, M, b, c, { n: 5, judgeSims: 300, limits: { pct: 0.4 } });
  if (!g.error) { const { e } = count(g.lineups); Object.values(e).forEach((v) => assert.ok(v <= 2)); assert.ok(g.limits); }
  const C = [1960, 2745, 9512].map((f, i) => ({ id: "c" + i, siteId: "c" + i, name: "F" + f, field: f, fee: 10, prizes: f * 8, maxPerUser: 1, kind: "tournament" }));
  const ids = pool.players.filter((p) => p.proj).sort((x, y) => y.proj - x.proj).map((p) => p.id);
  const m = await D.buildForContests(pool, M, { ...b, limits: { players: { [ids[0]]: { pct: 0.34 } } } }, C);
  assert.ok(!m.error, m.error); assert.ok(m.lineups.filter((l) => l.slots.some((x) => x.player.id === ids[0])).length <= 1);
});
