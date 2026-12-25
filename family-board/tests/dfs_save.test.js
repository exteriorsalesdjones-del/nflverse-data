/* Saved DFS lineups kept in parts (queue entry dfs-150-easy, with the changes made at its merge, Dec 25 2026).
   One database document holds 256 KB and 150 saved lineups take 330 to 440 KB, so store.js splits them over several
   documents. These tests run the page's own store code (bundled here with the page's esbuild) against a stand-in
   database that keeps documents in memory, refuses any document over the limit, and can be told to fail a write.
   "Reload" means a fresh copy of the store code reading the same stand-in database, as a page reload would.
   Run: node --test tests/dfs_save.test.js   (needs `npm ci` in ui/ first, like building the page) */
const test = require("node:test"), assert = require("node:assert"), path = require("path"), fs = require("fs"), os = require("os");
const esbuild = require(path.join(__dirname, "../ui/node_modules/esbuild"));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fb-store-")), bundle = path.join(dir, "store.cjs");
// FB_STORE_FILE=<another copy of store.js> tests that copy instead, read as if it sat in ui/src (used to show these tests fail on the entry as delivered)
const SRC = process.env.FB_STORE_FILE, common = { bundle: true, platform: "node", format: "cjs", outfile: bundle, logLevel: "silent" };
esbuild.buildSync(SRC ? { ...common, stdin: { contents: fs.readFileSync(SRC, "utf8"), resolveDir: path.join(__dirname, "../ui/src"), loader: "js" } } : { ...common, entryPoints: [path.join(__dirname, "../ui/src/store.js")] });
const LIMIT = 256000;   // bytes one document may hold (the stricter reading of "256 KB")

function world() {
  const docs = {}, writes = []; let fail = null, delay = null;
  const db = { doc: (p) => ({ get: async () => ({ exists: p in docs, data: () => JSON.parse(docs[p]) }),
    set: async (v) => { const s = JSON.stringify(v), id = p.split("/").pop(); if (delay) await new Promise((r) => setTimeout(r, delay(id)));
      if (fail && fail(id)) throw new Error("network dropped"); if (Buffer.byteLength(s) > LIMIT) throw new Error("document too large");
      docs[p] = s; writes.push([id, Buffer.byteLength(s)]); } }) };
  const open = () => { delete require.cache[require.resolve(bundle)]; const St = require(bundle); St.state.db = db; St.state.uid = "u1"; return St; };
  return { docs, writes, open, failOn: (f) => { fail = f; }, delayBy: (f) => { delay = f; }, ids: () => Object.keys(docs).map((p) => p.split("/").pop()).sort(),
    count: (id) => JSON.parse(docs["data/users/u1/" + id]).lineups.length };
}
const lu = (i) => ({ id: "l" + (1797000000000 + i), cid: "dk198824627", saved: { key: "k" + i, pad: "x".repeat(2600) }, savedAt: "2026-12-21T00:00:00Z", entered: false, cfg: { a: 1 } });
const set = (from, n) => Array.from({ length: n }, (_, i) => lu(from + i));
const idsOf = (d) => d.lineups.map((l) => l.id), same = (d, L) => assert.deepStrictEqual(idsOf(d), L.map((l) => l.id));

test("splitLineups: every lineup once, in order, each part within its budget", () => {
  const St = world().open(), L = set(0, 300), parts = St.splitLineups(L);
  assert.ok(parts.length >= 4, parts.length + " parts"); assert.deepStrictEqual(parts.flat().map((l) => l.id), L.map((l) => l.id));
  parts.forEach((p) => assert.ok(JSON.stringify(p).length <= St.DFS_PART_BYTES + 2, "part of " + JSON.stringify(p).length));
  assert.deepStrictEqual(St.splitLineups([]), [[]]); assert.deepStrictEqual(St.splitLineups(null), [[]]);
});

test("150 lineups: saved over several documents, each under the limit, and read back whole after a reload", async () => {
  const w = world(), A = set(0, 150), doc = { contests: { c1: { name: "x" } }, track: { history: [{ a: 1 }] }, lineups: A };
  assert.strictEqual(await w.open().saveDfsDoc("dfs", doc), true);
  assert.ok(w.writes.length >= 3, "documents written: " + w.writes.map((x) => x[0])); w.writes.forEach((x) => assert.ok(x[1] <= LIMIT, x[0] + " is " + x[1] + " bytes"));
  assert.strictEqual(w.writes[w.writes.length - 1][0], "dfs", "the first document is written last");
  const d = await w.open().loadDfsDoc("dfs"); same(d, A);
  assert.deepStrictEqual(d.contests, doc.contests); assert.deepStrictEqual(d.track, doc.track); assert.ok(!("parts" in d) && !("gen" in d), "layout fields are not handed to the page");
});

test("a save from before the change (one document, no parts) loads unchanged, and a small save still writes one document", async () => {
  const w = world(), L = set(0, 20); w.docs["data/users/u1/dfs"] = JSON.stringify({ contests: {}, lineups: L, updated_at: "2026-12-13T00:00:00Z" });
  const St = w.open(), d = await St.loadDfsDoc("dfs"); same(d, L);
  assert.strictEqual(await St.saveDfsDoc("dfs", { ...d, lineups: L.slice(1) }), true); assert.deepStrictEqual(w.writes.map((x) => x[0]), ["dfs"]); assert.deepStrictEqual(w.ids(), ["dfs"]);
  same(await w.open().loadDfsDoc("dfs"), L.slice(1));
});

test("a save that fails partway leaves the previous save whole (on either set of part documents, at any write)", async () => {
  const w = world(), A = set(0, 150), B = A.slice(5), C = B.slice(0, 100).concat(set(500, 60));
  let St = w.open(); assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: A }), true);
  // the last write (the first document) fails
  w.failOn((id) => id === "dfs"); assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: B }), false); w.failOn(null);
  same(await w.open().loadDfsDoc("dfs"), A);
  // the same page tries again and it lands
  assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: B }), true); same(await w.open().loadDfsDoc("dfs"), B);
  // after a reload, on the other set of part documents: a part write fails, then the last write fails
  St = w.open(); await St.loadDfsDoc("dfs");
  let n = 0; w.failOn((id) => id !== "dfs" && ++n === 1); assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: C }), false); w.failOn(null);
  same(await w.open().loadDfsDoc("dfs"), B);
  w.failOn((id) => id === "dfs"); assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: C }), false); w.failOn(null);
  same(await w.open().loadDfsDoc("dfs"), B);
  assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: C }), true); same(await w.open().loadDfsDoc("dfs"), C);
  // and once more, back on the first set
  St = w.open(); await St.loadDfsDoc("dfs"); w.failOn((id) => id === "dfs"); assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: A }), false); w.failOn(null);
  same(await w.open().loadDfsDoc("dfs"), C);
});

test("two saves started together run one after the other: the later one is what a reload reads, whole", async () => {
  const w = world(), A = set(0, 150), B = A.slice(0, 149).map((l, i) => (i === 3 ? { ...l, entered: true } : l)), C = B.filter((l, i) => i !== 80);
  const St = w.open(); assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: A }), true);
  let k = 0; w.delayBy(() => [9, 1, 6, 2, 8, 1, 5][k++ % 7]);   // uneven write times, so unqueued saves would interleave
  const r = await Promise.all([St.saveDfsDoc("dfs", { contests: {}, lineups: B }), St.saveDfsDoc("dfs", { contests: {}, lineups: C })]); w.delayBy(null);
  assert.deepStrictEqual(r, [true, true]); const d = await w.open().loadDfsDoc("dfs"); same(d, C); assert.strictEqual(d.lineups[3].entered, true);
});

test("going back under one document: one write lands it, the old parts are emptied, and failing to empty them does not fail the save", async () => {
  const w = world(), A = set(0, 150), few = A.slice(0, 10);
  let St = w.open(); await St.saveDfsDoc("dfs", { contests: {}, lineups: A }); assert.ok(w.ids().length >= 3);
  assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: few }), true);
  w.ids().filter((id) => id !== "dfs").forEach((id) => assert.strictEqual(w.count(id), 0, id + " emptied")); same(await w.open().loadDfsDoc("dfs"), few);
  St = w.open(); await St.loadDfsDoc("dfs"); await St.saveDfsDoc("dfs", { contests: {}, lineups: A });
  w.failOn((id) => id !== "dfs"); assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: few }), true); w.failOn(null);
  same(await w.open().loadDfsDoc("dfs"), few);
});

test("the size check the results tracker uses: history beside 150 saved lineups is kept; what the check accepts always saves", async () => {
  const St0 = world().open(), rows = (kb) => ({ history: Array.from({ length: kb * 4 }, (_, i) => ({ id: i, pad: "y".repeat(232) })) });   // about 250 bytes a row
  const cases = [["150 lineups and 100 KB of history", set(0, 150), 100, true], ["150 lineups and 160 KB of history", set(0, 150), 160, false],
    ["10 lineups and 170 KB of history (fits one document, as before)", set(0, 10), 170, true], ["no lineups and 210 KB of history", [], 210, false], ["150 lineups, no history", set(0, 150), 0, true]];
  for (const [name, L, kb, want] of cases) { const doc = { contests: {}, track: rows(kb), lineups: L };
    assert.strictEqual(St0.dfsDocFits(doc), want, name);
    if (want) { const w = world(); assert.strictEqual(await w.open().saveDfsDoc("dfs", doc), true, name + " saves"); w.writes.forEach((x) => assert.ok(x[1] <= LIMIT, name + ": " + x[0] + " is " + x[1])); same(await w.open().loadDfsDoc("dfs"), L); } }
});

test("more lineups than 12 documents hold: refused before anything is written", async () => {
  const w = world(), St = w.open(); assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: set(0, 1000) }), false); assert.deepStrictEqual(w.writes, []);
  assert.strictEqual(await St.saveDfsDoc("dfs", { contests: {}, lineups: set(0, 800) }), true); same(await w.open().loadDfsDoc("dfs"), set(0, 800));
});
