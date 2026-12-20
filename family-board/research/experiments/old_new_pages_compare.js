// Old build against new build, page by page (written for queue entry game-sim, Dec 20 2026; usable for any change
// that should leave the other pages alone).
// Both pages are opened on the same data files with the clock stopped at the same moment, on every page of the app at
// two widths, with an empty slip and with a slip of single legs from two different games. The words on each page must
// be the same in both builds; page errors, sideways scroll and database writes are reported for the new build.
// It says nothing about whether either build is right, only that the change did not alter these pages.
//   OLD=<old built page> NEW=<new built page> DATA=<folder with data/*.json> node research/experiments/old_new_pages_compare.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const OLD = process.env.OLD, NEW = process.env.NEW, DATA = process.env.DATA, NOW = process.env.NOW || "2026-12-20T15:00:00Z";
const ROUTES = ["home", "week", "parlays", "slip", "props", "uploads", "lines", "defense", "touchdowns", "board", "picks", "admin", "analysis", "research", "gamelines", "dfs", "dfs-players", "dfs-mine", "dfs-results"];
const slate = JSON.parse(fs.readFileSync(path.join(DATA, "slate.json"), "utf8"));
const open = slate.games.filter((g) => g.status !== "final" && Date.parse(g.kickoff_et + "-05:00") > Date.parse(NOW));
const td = (c) => ({ gsis_id: c.gsis_id, player: c.full_name || c.player, team: c.team, pos: c.pos, game_id: c.game_id, p: c.p, p_matchup: null, matchup_pct: null });
const twoGames = [td(open[0].teams[0].candidates[0]), td(open[1].teams[0].candidates[0])];
const runtime = () => { window.__writes = [];
  const docApi = (pth) => ({ get: async () => ({ exists: false, data: () => undefined }), set: async () => { window.__writes.push(pth); }, update: async () => { window.__writes.push(pth); }, delete: async () => { window.__writes.push(pth); }, onSnapshot: (cb) => { setTimeout(() => cb({ exists: false, data: () => undefined }), 10); return () => {}; } });
  const db = { collection: (c) => ({ onSnapshot: (cb) => { setTimeout(() => cb({ docs: [], metadata: { fromCache: false } }), 10); return () => {}; }, doc: (id) => docApi(c + "/" + id) }), doc: docApi };
  const user = { id: async () => "u_test", canEdit: async () => false, isOwner: async () => false, can: async () => true };
  window.claude = { use: async (k) => ({ db, user }[k] || null) }; };
const one = (s) => (s || "").replace(/\s+/g, " ").trim();
async function read(b, html, route, width, draft) {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 }); const pg = await ctx.newPage(); const errs = [];
  pg.on("pageerror", (e) => errs.push("pageerror " + e.message)); pg.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push("console " + m.text().slice(0, 160)); });
  await pg.addInitScript(`Date.now = () => ${Date.parse(NOW)};`); await pg.addInitScript(runtime);
  if (draft) await pg.addInitScript((d) => { localStorage.setItem("fb_parlay_draft", d); }, JSON.stringify(draft));
  await pg.route("**/*", async (r) => { const u = new URL(r.request().url()); if (u.hostname !== "app.local") return r.abort();
    if (u.pathname === "/" || u.pathname === "/index.html") return r.fulfill({ body: fs.readFileSync(html), contentType: "text/html; charset=utf-8" });
    if (u.pathname.startsWith("/data/")) { const f = path.join(DATA, path.basename(u.pathname)); if (fs.existsSync(f)) return r.fulfill({ body: fs.readFileSync(f), contentType: "application/json" }); }
    return r.fulfill({ status: 404, body: "" }); });
  await pg.goto("http://app.local/index.html#" + route); await pg.waitForTimeout(2500);
  const out = await pg.evaluate(() => ({ text: document.body.innerText, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, writes: window.__writes.length }));
  await ctx.close(); return { text: one(out.text), sw: out.sw, cw: out.cw, writes: out.writes, errs };
}
(async () => {
  const b = await chromium.launch(); let bad = 0, n = 0;
  for (const [label, draft] of [["empty slip", null], ["slip with single legs from two games", twoGames]]) for (const width of [390, 1280]) for (const route of (draft ? ["home", "slip", "parlays", "week"] : ROUTES)) {
    const o = await read(b, OLD, route, width, draft), w = await read(b, NEW, route, width, draft); n++;
    const same = o.text === w.text, clean = !w.errs.length && w.sw <= w.cw && w.writes === 0, okLen = w.text.length > 100;   // the admin page is 131 characters for someone who is not an admin
    let at = -1; if (!same) { at = 0; while (at < o.text.length && o.text[at] === w.text[at]) at++; }
    if (!same || !clean || !okLen) bad++;
    console.log(`${same && clean && okLen ? "PASS" : "FAIL"} ${label} · ${route} · ${width}: ${w.text.length} characters${same ? ", same words in both builds" : `, DIFFERENT from character ${at}: old "${o.text.slice(at, at + 90)}" new "${w.text.slice(at, at + 90)}"`}${clean ? "" : " · " + JSON.stringify({ errs: w.errs, sw: w.sw, cw: w.cw, writes: w.writes })}`);
  }
  await b.close(); console.log(`${n - bad} of ${n} pages the same and clean`); process.exit(bad ? 1 : 0);
})();
