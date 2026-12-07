// Late swap for a whole set of lineups (artifact/dfs.js lateSwapSet, Dec 7 2026). Run: node --test tests/late_swap_set.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const D = require("../artifact/dfs.js");

const read = (f) => fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8");
const model = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "refresh", "dfs_model.json"), "utf8"));
const M = { dist: model.dist, corr: model.corr };
const main = D.readSalaryFile(read("dk_main.csv"));
const upOf = (sl) => ({ rows: sl.players.map((p) => ({ id: p.id, name: p.name, team: p.team, pos: p.pos, proj: p.avg > 0 ? p.avg : null, floor: null, ceil: null, own: null })) });
const poolOf = (sl) => D.buildPool(sl, { model: M, players: {}, dst: {}, k: {} }, { source: "upload", uploaded: upOf(sl) });
const rl = D.rules("dk:classic"), early = Date.parse("2026-11-29T18:00:00Z"), mid = early + 60000;

// a set of different lineups: each one leaves out the best player of the one before
function setOf(pool, n) { const lus = [], ex = {}, P = pool.players.filter((p) => p.proj !== null && !p.out); P.forEach((p, i) => { p._v = i; });
  const val = Float64Array.from(P.map((p) => p.proj));
  for (let i = 0; i < n; i++) { const r = D.solve(P, val, rl, { exclude: Object.assign({}, ex) }); const lu = D.mkLineup(r, rl); lu.type = "balanced"; lu.key = D.lineupKey(lu); lus.push(lu);
    const top = r.players.slice().sort((a, b) => b.proj - a.proj)[i % 3]; ex[top.id] = 1; }
  return lus; }
const lockedSame = (a, b) => a.slots.forEach((x, i) => { if (x.player.startMs <= mid) assert.strictEqual(b.slots[i].player.id, x.player.id, "a started player never changes"); });

test("fix: every lineup with a player who is out gets a legal replacement, nothing else moves", () => {
  const pool = poolOf(main), lus = setOf(pool, 6);
  const late = {}; lus.forEach((lu) => lu.slots.forEach((x) => { if (x.player.startMs > mid) late[x.player.id] = (late[x.player.id] || 0) + 1; }));
  const hurtId = Object.keys(late).sort((a, b) => late[b] - late[a])[0], hurt = pool.players.find((p) => p.id === hurtId); hurt.out = true; hurt.status = "O";
  const r = D.lateSwapSet(lus, pool, rl, { now: mid, lateSwap: true, mode: "fix" });
  assert.strictEqual(r.lineups.length, 6); assert.strictEqual(r.changed, late[hurtId]);
  r.lineups.forEach(({ res }, i) => { const had = lus[i].slots.some((x) => x.player.id === hurtId);
    if (!had) { assert.strictEqual(res.changes.length, 0); return; }
    assert.strictEqual(res.changes.length, 1); assert.strictEqual(res.changes[0].out.id, hurtId); assert.ok(res.changes[0].in.startMs > mid); assert.ok(!res.changes[0].in.out);
    assert.deepStrictEqual(D.validateLineup(res.lineup, rl), []); lockedSame(lus[i], res.lineup); });
  assert.strictEqual(new Set(r.lineups.map((x, i) => (x.res.lineup || lus[i]).key || D.lineupKey(x.res.lineup || lus[i]))).size, 6, "no two lineups the same");
});

test("re-optimize the set: legal, started players kept, no two lineups the same, late players spread out", () => {
  const pool = poolOf(main), lus = setOf(pool, 8);
  const one = lus.map((lu) => D.lateSwap(lu, pool, rl, { now: mid, lateSwap: true, mode: "reoptimize" }).lineup || lu);
  const set = D.lateSwapSet(lus, pool, rl, { now: mid, lateSwap: true, mode: "reoptimize" }), out = set.lineups.map((x, i) => x.res.lineup || lus[i]);
  out.forEach((lu, i) => { assert.deepStrictEqual(D.validateLineup(lu, rl), []); lockedSame(lus[i], lu); lu.slots.forEach((x, k) => { if (x.player.id !== lus[i].slots[k].player.id) assert.ok(x.player.startMs > mid, "a swapped-in player has not started"); }); });
  assert.strictEqual(new Set(out.map((l) => D.lineupKey(l))).size, 8, "no two lineups the same after the swap");
  let ins = 0; set.lineups.forEach((x, i) => { if (!x.net) { assert.strictEqual(D.lineupKey(x.res.lineup || lus[i]), lus[i].key); return; }
    assert.strictEqual(x.net.ins.length, x.net.outs.length); assert.ok(x.net.ins.length > 0); ins += x.net.ins.length;
    const before = new Set(lus[i].slots.map((s) => s.player.id)), after = new Set(x.res.lineup.slots.map((s) => s.player.id));
    x.net.ins.forEach((p) => { assert.ok(!before.has(p.id) && after.has(p.id)); }); x.net.outs.forEach((p) => { assert.ok(before.has(p.id) && !after.has(p.id)); }); });
  assert.strictEqual(set.swaps, ins, "a player who only moved to another slot is not a swap"); assert.ok(set.changed > 0);
  const top = (ls) => { const c = {}; ls.forEach((l, i) => l.slots.forEach((x, k) => { if (x.player.id !== lus[i].slots[k].player.id) c[x.player.id] = (c[x.player.id] || 0) + 1; })); return Math.max(0, ...Object.values(c)); };
  assert.ok(top(out) <= top(one), "the set rule never piles more lineups onto one swapped-in player than swapping one by one");
  const none = D.lateSwapSet(lus, pool, rl, { now: mid, lateSwap: true, mode: "reoptimize", spread: 0 }).lineups.map((x, i) => x.res.lineup || lus[i]);
  assert.strictEqual(new Set(none.map((l) => D.lineupKey(l))).size, 8, "still no duplicates with spread off");
});

test("chase: a lineup behind on its started players aims at the ceiling, one ahead at the projection", () => {
  const pool = poolOf(main), [lu] = setOf(pool, 1), started = lu.slots.filter((x) => x.player.startMs <= mid);
  assert.ok(started.length > 0 && started.length < 9);
  const low = {}, high = {}; started.forEach((x) => { low[x.player.id] = 0; high[x.player.id] = 3 * (x.player.proj || 0) + 10; });
  const b = D.chaseMix(lu, low, mid), a = D.chaseMix(lu, high, mid), n = D.chaseMix(lu, {}, mid);
  assert.ok(b.z < 0 && b.k > 0.5, "behind: more ceiling"); assert.ok(a.z > 0 && a.k < 0.5, "ahead: closer to the projection"); assert.strictEqual(n.z, 0); assert.strictEqual(n.k, 0.5); assert.strictEqual(n.known, 0);
  assert.ok(b.k <= 1 && a.k >= 0);
  const r = D.lateSwapSet([lu], pool, rl, { now: mid, lateSwap: true, mode: "chase", scores: low });
  assert.ok(r.lineups[0].mix.k > 0.5); const lu2 = r.lineups[0].res.lineup || lu; assert.deepStrictEqual(D.validateLineup(lu2, rl), []); lockedSame(lu, lu2);
  r.lineups[0].res.changes.forEach((c) => assert.match(c.why, /ceiling/));
  const fixed = D.lateSwapSet([lu], pool, rl, { now: mid, lateSwap: true, mode: "chase", aim: 1 }); assert.strictEqual(fixed.lineups[0].mix.k, 1);
});

test("refusals pass through: no late swap in the contest, every game started", () => {
  const pool = poolOf(main), lus = setOf(pool, 2);
  const r = D.lateSwapSet(lus, pool, rl, { now: mid, lateSwap: false, mode: "reoptimize" }); r.lineups.forEach((x) => { assert.strictEqual(x.res.available, false); assert.match(x.res.reason, /does not allow late swap/); }); assert.strictEqual(r.changed, 0);
  const all = D.lateSwapSet(lus, pool, rl, { now: Date.parse("2026-12-01T12:00:00Z"), lateSwap: true, mode: "reoptimize" }); all.lineups.forEach((x) => assert.match(x.res.reason, /Every player's game has started/));
});

test("points so far come from final graded games only", () => {
  const g = { rows: [{ id: "a", state: "final", pts: 12.5 }, { id: "b", state: "nostat", pts: 0 }, { id: "c", state: "pending", pts: null }, { id: "d", state: "unknown", pts: null }] };
  assert.deepStrictEqual(D.scoresSoFar([g, null]), { a: 12.5, b: 0 });
});
