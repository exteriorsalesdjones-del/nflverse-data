// Queue entry "results-tracker" (Dec 7 2026): the Results tracker on DFS > Results and the short box on Pick Hub >
// Results, in the browser, in the four-page layout, on the live data of Dec 7.
// The saved lineups are made here from real Week 12 games in the app's results file (five lineups, real points) plus
// one for tonight's DAL @ SEA; the DraftKings history file is made up here in the column layout the entry's notes
// describe. NO REAL DRAFTKINGS HISTORY FILE WAS USED: this checks the page's arithmetic against this script's own,
// not that the reader matches a real download. Every number the page shows (points, money, weeks, settings) is worked
// out here from the results file and the history rows, not by the tracker.
//   ROOT=<test root> DIR=<built page + the live data of Dec 7> OUT=<folder for screenshots>
//   node research/experiments/browser_tracker_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, DIR = process.env.DIR || "livenow", OUT = process.env.OUT || ".";
const TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 560) : "")); };
const one = (s) => (s || "").replace(/\s+/g, " ").trim();
const txt = async (p, sel) => one(await p.textContent(sel).catch(() => ""));
const sub = async (p, name) => { await p.click(`nav[aria-label='DFS pages'] a:has-text('${name}')`); await p.waitForTimeout(400); };
const sideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const pickSlate = async (p, text) => { await p.evaluate(() => scrollTo(0, 0)); await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.locator("[role=option]", { hasText: text }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); };
const sel = async (p, testid, option) => { await p.locator(`[data-testid=${testid}]`).locator("xpath=..").click(); const o = typeof option === "string" ? p.locator(`li[role=option][data-value="${option}"]`) : p.getByRole("option", { name: option }).first(); await o.click(); await p.waitForTimeout(300); };
const build = async (p) => { await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-go]", { state: "detached", timeout: 5000 }).catch(() => {});
  await p.waitForSelector("[data-testid=dfs-go]", { timeout: 900000 }); await p.waitForSelector("[data-testid=dfs-set], [data-testid=dfs-error]", { timeout: 60000 }); await p.waitForTimeout(300); };
// a stand-in for the claude.ai page runtime: one signed-in person, a database that starts with the given documents
// and records every write, and file downloads kept in the page
const runtime = (seed) => { const docs = JSON.parse(JSON.stringify(seed || {})); window.__docs = docs; window.__writes = []; window.__files = [];
  const docApi = (pth) => ({ get: async () => ({ exists: !!docs[pth], data: () => docs[pth] }), set: async (d) => { docs[pth] = JSON.parse(JSON.stringify(d)); window.__writes.push(pth); },
    onSnapshot: (cb) => { setTimeout(() => cb({ exists: !!docs[pth], data: () => docs[pth] }), 10); return () => {}; } });
  const db = { collection: (c) => ({ onSnapshot: (cb) => { setTimeout(() => cb({ docs: [], metadata: { fromCache: false } }), 10); return () => {}; }, doc: (id) => docApi(c + "/" + id) }), doc: docApi };
  const user = { id: async () => "u_test", canEdit: async () => false, isOwner: async () => false, can: async () => true };
  const downloads = { save: async ({ filename, data }) => { window.__files.push({ filename, text: await data.text() }); } };
  window.claude = { use: async (k) => ({ db, user, downloads }[k] || null) }; };
const DOC = "data/users/u_test/dfs";
const open = async (b, seed, hash, o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ...o }); await serve(ctx); const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(runtime, seed); await p.goto(`http://app.local/${DIR}/index.html#${hash}`); await p.waitForTimeout(1800); return { ctx, p, errs }; };
const doc = (p) => p.evaluate((k) => window.__docs[k], DOC), writes = (p) => p.evaluate(() => window.__writes.slice());
const toastText = (p) => p.evaluate(() => [...document.querySelectorAll(".MuiSnackbar-root, [role=alert]")].map((x) => x.textContent).join(" | "));
const giveFile = (p, testid, name, text) => p.setInputFiles(`[data-testid=${testid}] input`, { name, mimeType: "text/csv", buffer: Buffer.from(text) });

// ---- the saved lineups: real Week 12 players and points from the app's results file
const R = JSON.parse(fs.readFileSync(path.join(ROOT, DIR, "data", "dfs_results.json"), "utf8")), w12 = R.weeks.find((w) => w.week === 12);
const gids = Object.keys(w12.games).filter((g) => w12.games[g].score && w12.players.filter((r) => r[3] === g && r[4] != null && r[2] !== "DST").length >= 14).slice(0, 2);
const etMs = (s) => Date.parse(s + ":00-05:00"), r2 = (x) => Math.round(x * 100) / 100;
function lineup(id, cid, gid, picks, cfg, extra) { const g = w12.games[gid], ms = etMs(g.kickoff_et), all = w12.players.filter((r) => r[3] === gid && r[4] != null && r[2] !== "DST").sort((a, b) => b[4] - a[4]);
  const slots = picks.map((i, k) => { const r = all[i]; return { slot: k ? "FLEX" : "CPT", id: "p" + id + k, name: r[0], pos: r[2], team: r[1], opp: r[1] === g.away ? g.home : g.away, startMs: ms, proj: Math.round((r[6] == null ? r[4] * 0.8 : r[6]) * 10) / 10, captain: !k, real: r[4] }; });
  const proj = r2(slots.reduce((s, x) => s + (x.captain ? 1.5 : 1) * x.proj, 0)), pts = r2(slots.reduce((s, x) => s + r2((x.captain ? 1.5 : 1) * x.real), 0));
  return { rec: Object.assign({ id, cid, saved: { type: "aggressive", proj, slots: slots.map(({ real, ...x }) => x) }, savedAt: new Date(ms - 6 * 3600e3).toISOString(), entered: false }, cfg ? { cfg: Object.assign({ v: 1 }, cfg) } : {}, extra || {}), pts, proj }; }
const g1 = w12.games[gids[0]], g2 = w12.games[gids[1]], tag = (g) => `(${g.away} @ ${g.home})`;
const contests = { c1: { id: "c1", name: `NFL Showdown $25K Huddle [Single Entry] ${tag(g1)}`, fee: 5, siteId: "700001", slateKey: "dk:showdown", slateLabel: "DraftKings Showdown" },
  c2: { id: "c2", name: `NFL Showdown $20K Play-Action [20 Entry Max] ${tag(g1)}`, fee: 3, siteId: "700002", slateKey: "dk:showdown", slateLabel: "DraftKings Showdown" },
  c3: { id: "c3", name: `NFL Showdown $10K Pylon [Single Entry] ${tag(g2)}`, fee: 3, slateKey: "dk:showdown", slateLabel: "DraftKings Showdown" },
  c4: { id: "c4", name: "NFL Showdown $5K Daily Dollar (DAL @ SEA)", fee: 1, slateKey: "dk:showdown", slateLabel: "DraftKings Showdown" } };
const L = [lineup("L1", "c1", gids[0], [0, 2, 3, 5, 7, 9], { style: "upside", weather: true, lines: true }), lineup("L2", "c2", gids[0], [1, 0, 4, 6, 8, 10], { style: "safe", weather: false, lines: true }),
  lineup("L3", "c2", gids[0], [2, 1, 3, 4, 11, 12], { style: "allin", weather: true, lines: false }), lineup("L4", "c3", gids[1], [0, 1, 2, 3, 4, 5], { style: "upside", weather: false, lines: true }, { entered: true }),
  lineup("L5", "c3", gids[1], [3, 4, 6, 7, 8, 9], null)];   // L5: saved before the entry, no settings on record
const tonight = { id: "L6", cid: "c4", saved: { type: "balanced", proj: 80, slots: [{ slot: "CPT", id: "x1", name: "Jaxon Smith-Njigba", pos: "WR", team: "SEA", opp: "DAL", startMs: Date.parse("2026-12-08T01:15:00Z"), proj: 18, captain: true }, { slot: "FLEX", id: "x2", name: "CeeDee Lamb", pos: "WR", team: "DAL", opp: "SEA", startMs: Date.parse("2026-12-08T01:15:00Z"), proj: 17, captain: false }] }, savedAt: "2026-12-07T15:00:00Z", entered: false, cfg: { v: 1, style: "upside", weather: true } };
const seed = { [DOC]: { contests, lineups: L.map((x) => x.rec).concat([tonight]), learn: null } };
const HEAD = "Sport,Game_Type,Entry_Key,Entry,Contest_Key,Contest_Date_EST,Place,Points,Winnings_Non_Ticket,Winnings_Ticket,Contest_Entries,Entry_Fee,Prize_Pool,Places_Paid";
const day = g1.kickoff_et.replace("T", " ") + ":00";
const HIST = [HEAD,
  `NFL,Showdown Captain Mode,5001,"NFL Showdown $25K Huddle [Single Entry]",700001,${day},40,${(L[0].pts + 0.2).toFixed(2)},$30.00,$0.00,5000,$5.00,"$22,500.00",1100`,
  `NFL,Showdown Captain Mode,5002,"NFL Showdown $20K Play-Action [20 Entry Max]",700002,${day},3000,${L[1].pts.toFixed(2)},$0.00,$0.00,8000,$3.00,"$21,600.00",1800`,
  `NFL,Showdown Captain Mode,5003,"NFL Showdown $20K Play-Action [20 Entry Max]",700002,${day},900,${(L[2].pts - 0.3).toFixed(2)},$5.00,$0.00,8000,$3.00,"$21,600.00",1800`,
  `NFL,Showdown Captain Mode,5006,"NFL Showdown $20K Play-Action [20 Entry Max]",700002,${day},7000,${(L[2].pts - 40).toFixed(2)},$0.00,$0.00,8000,$3.00,"$21,600.00",1800`,   // an entry not saved in the app
  `NFL,Classic,5004,"NFL $20 Milly Maker",700009,${day},90000,121.4,$0.00,$0.00,200000,$20.00,"$1,000,000.00",40000`,
  `NBA,Classic,5005,"NBA $5 Something",700010,${day},1,300,$100.00,$0.00,10,$5.00,$45.00,2`].join("\n") + "\n";
// what the page should say, worked out here
const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1), sg = (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1), mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const avgPts = mean(L.map((x) => x.pts)), avgDiff = mean(L.map((x) => r2(x.pts - x.proj))), beat = Math.round(100 * L.filter((x) => x.pts >= x.proj).length / L.length);
const near = (text, want, tol = 0.11) => (text.match(/[+−-]?\d+\.\d/g) || []).some((t) => Math.abs(parseFloat(t.replace("−", "-")) - want) <= tol);
const diffOf = (ids) => mean(ids.map((i) => r2(L[i].pts - L[i].proj)));

(async () => {
  const b = await chromium.launch();
  console.log(`Seed: 5 lineups from ${tag(g1)} and ${tag(g2)}, Week 12; real points ${L.map((x) => x.pts).join(", ")}; projected ${L.map((x) => x.proj).join(", ")}; one lineup for DAL @ SEA tonight.`);

  // 1. Pick Hub > Results: the short box
  let { ctx, p, errs } = await open(b, seed, "board");
  await p.getByRole("button", { name: "Results", exact: true }).click(); await p.waitForSelector("[data-testid=trk-glance]"); await p.waitForTimeout(1500);
  const gd = await txt(p, "[data-testid=trk-glance-dfs]"), gv = await txt(p, "[data-testid=trk-glance-value]");
  check("Pick Hub > Results: the box counts the saved lineups and the final ones", /^Your DFS lineups: 6 saved, 5 final, /.test(gd) && near(gd, avgDiff) && /no money on record yet\.$/.test(gd), gd);
  check("it gives the value-tag record in one line", /^The app's value tags/.test(gv) && /(tagged|none tagged yet)/.test(gv), gv);
  check("the box sits above the scoreboard and there is no sideways scroll at 390 px", (await p.evaluate(() => { const a = document.querySelector("[data-testid=trk-glance]"), all = [...document.querySelectorAll("h2, h3, h6")].find((h) => /scoreboard|TD picks in detail/i.test(h.textContent)); return !all || a.getBoundingClientRect().top < all.getBoundingClientRect().top; })) && !(await sideScroll(p)));
  check("opening that box writes nothing", (await writes(p)).length === 0);
  await p.screenshot({ path: path.join(OUT, "tracker_glance_390.png") });
  await p.click("[data-testid=trk-glance-lines-go]"); await p.waitForTimeout(600);
  check("\"Value tags in full\" opens the Lines tab", (await p.evaluate(() => location.hash)) === "#gamelines" && !!(await p.$("nav[aria-label='Lines pages']")));
  await p.goBack(); await p.waitForTimeout(600); await p.getByRole("button", { name: "Results", exact: true }).click().catch(() => {}); await p.waitForSelector("[data-testid=trk-glance]");
  await p.click("[data-testid=trk-glance-dfs-go]"); await p.waitForSelector("[data-testid=trk]"); await p.waitForTimeout(800);
  check("\"DFS results in full\" opens DFS > Results with the tracker", (await p.evaluate(() => location.hash)) === "#dfs-results");

  // 2. DFS > Results before any money
  const order = await p.evaluate(() => { const t = document.querySelector("[data-testid=dfs-tracker]"), r = document.querySelector("[data-testid=dfs-report]"); return !!t && (!r || t.getBoundingClientRect().top < r.getBoundingClientRect().top); });
  check("the tracker is its own section above the projection report card", order);
  let money = await txt(p, "[data-testid=trk-money]"), pts = await txt(p, "[data-testid=trk-points]");
  check("no money yet: it says how to add it", /^No money on record yet/.test(money), money);
  check("lineups line: 6 saved, 5 final, the average points, the gap to projection and the share that beat it, as worked out here", /^Lineups: 6 saved, 5 final: average /.test(pts) && pts.includes(`average ${f1(avgPts)} points`) && pts.includes(`${sg(avgDiff)} against`) && pts.includes(`${beat}% beat their projection`), `${pts} || here: ${f1(avgPts)}, ${sg(avgDiff)}, ${beat}%`);
  let weeks = await p.$$eval("[data-testid=trk-weeks] tbody tr", (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
  check("week by week: Week 13 (tonight, 0 of 1 final) and Week 12 (5 of 5 final)", weeks.length === 2 && weeks[0][0] === "Week 13" && weeks[0][5] === "0 of 1" && weeks[1][0] === "Week 12" && weeks[1][5] === "5 of 5" && weeks[1][6] === f1(avgPts), JSON.stringify(weeks));
  const sets = await p.$$eval("[data-testid=trk-setting]", (xs) => xs.map((x) => x.textContent.replace(/\s+/g, " ")));
  const wx = sets.find((s) => /^Weather changes/.test(s)) || "", ln = sets.find((s) => /^Adjusted for a moved game line/.test(s)) || "";
  check("setting by setting, weather: 2 final lineups with it and 2 without, each side's gap to projection as worked out here, marked as too few", /With it: 2 lineups, /.test(wx) && /Without it: 2 lineups, /.test(wx) && wx.includes(`${sg(diffOf([0, 2]))} points against their projection`) && wx.includes(`${sg(diffOf([1, 3]))} points against their projection`) && /Too few lineups to read much into yet\.$/.test(wx), `${wx} || here: with ${sg(diffOf([0, 2]))}, without ${sg(diffOf([1, 3]))}`);
  check("setting by setting, moved line: 3 with it, 1 without", /With it: 3 lineups, /.test(ln) && /Without it: 1 lineup, /.test(ln) && ln.includes(`${sg(diffOf([0, 1, 3]))} points against their projection`) && ln.includes(`${sg(diffOf([2]))} points against its projection`), ln);
  check("the lineup saved without a settings record (and tonight's unfinished one) is in neither side", !sets.some((s) => /With it: [45] lineups|Without it: [45] lineups/.test(s)), `${sets.length} settings shown`);
  check("a setting recorded on one side only is not shown as a comparison", !sets.some((s) => /^(Prop lines|Player limits|Popular players)/.test(s)), sets.map((s) => s.slice(0, 30)).join(" | "));
  const bt = await p.$$eval("[data-testid=trk-build] tbody tr", (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
  const up = bt.find((r) => r[0] === "Upside");
  check("by how it was built: Upside holds 2 final of 3 (tonight's is not final), with the average as worked out here", !!up && up[1] === "2 of 3" && Math.abs(+up[2] - mean([L[0].pts, L[3].pts])) <= 0.06 && !!bt.find((r) => r[0] === "Safe" && r[1] === "1 of 1") && !!bt.find((r) => r[0] === "All in" && r[1] === "1 of 1") && !!bt.find((r) => r[0] === "Aggressive" && r[1] === "1 of 1"), JSON.stringify(bt));
  check("nothing written by opening the page", (await writes(p)).length === 0);
  check("no sideways scroll at 390 px (no money yet)", !(await sideScroll(p)));

  // 3. the history file
  const before = await doc(p);
  await giveFile(p, "trk-file", "draftkings-contest-history.csv", HIST); await p.waitForTimeout(900);
  const t1 = await toastText(p); money = await txt(p, "[data-testid=trk-money]"); pts = await txt(p, "[data-testid=trk-points]");
  check("reading the history file: 5 NFL entries read, the NBA row skipped", /5 NFL entries read \(1 other rows skipped\)/.test(t1), t1.slice(0, 200));
  // here: c1 one entry $5 in $30 back; c2 three entries $9 in $5 back; the Milly Maker $20 in $0 back => 5 entries, 3 contests, $34 in, $35 back, +$1
  check("money line: 5 entries in 3 contests, $34.00 in, $35.00 back, +$1.00 (+3%), 40% of entries won something", money === "Money: 5 entries in 3 contests, $34.00 in, $35.00 back, +$1.00 (+3% of what you put in). 40% of entries won something.", money);
  check("3 lineups matched to their entries by points (0.2 and 0.3 off still match; 40 off does not)", /3 matched to an entry in the history file\.$/.test(pts), pts);
  const other = await txt(p, "[data-testid=trk-other]");
  check("the contest not built in the app is counted and named apart", /1 contest not built in the app \(1 entry, −\$20\.00\)/.test(other), other);
  const cs = await p.$$eval("[data-testid=trk-contest]", (xs) => xs.map((x) => x.textContent.replace(/\s+/g, " ")));
  check("each contest: the single entry +$25.00, the 3-entry contest −$4.00, the other two with no money on record", cs.length === 4 && cs.some((c) => /Huddle.*Week 12 · 1 saved · 1 entry, \$5\.00 in, \$30\.00 back, \+\$25\.00/.test(c)) && cs.some((c) => /Play-Action.*Week 12 · 2 saved · 3 entries, \$9\.00 in, \$5\.00 back, −\$4\.00/.test(c)) && cs.filter((c) => /no money on record/.test(c)).length === 2, cs.join(" || "));
  weeks = await p.$$eval("[data-testid=trk-weeks] tbody tr", (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
  const w12row = weeks.find((w) => w[0] === "Week 12") || [];
  check("week by week: Week 12 now holds all 3 contests, $34.00 in, $35.00 back, +$1.00", w12row[1] === "3" && w12row[2] === "$34.00" && w12row[3] === "$35.00" && w12row[4] === "+$1.00", JSON.stringify(weeks));
  const wx2 = (await p.$$eval("[data-testid=trk-setting]", (xs) => xs.map((x) => x.textContent.replace(/\s+/g, " ")))).find((s) => /^Weather changes/.test(s)) || "";
  // weather on: L1 (+$25) and L3 (+$2) = +$27.00 on 2 entries; off: L2 (−$3) on 1 entry (L4 has no money yet)
  check("setting by setting now carries the money of the matched entries: +$27.00 on 2 with weather, −$3.00 on 1 without", /\+\$27\.00 on 2 entries/.test(wx2) && /−\$3\.00 on 1 entry/.test(wx2), wx2);
  let after = await doc(p), wr = await writes(p);
  check("one write, to this person's own lineups document, and the saved lineups and contests in it are untouched", wr.length === 1 && wr[0] === DOC && JSON.stringify(after.lineups) === JSON.stringify(before.lineups) && JSON.stringify(after.contests) === JSON.stringify(before.contests), wr.join(", "));
  check("the history is kept under \"track\" in that document: 5 rows, the time it was read", after.track && after.track.history.length === 5 && !!after.track.historyAt && Object.keys(after).sort().join() === "contests,learn,lineups,track,updated_at", Object.keys(after).join(", ") + " · " + JSON.stringify(after.track.history[0]));
  await p.locator("[data-testid=dfs-tracker]").screenshot({ path: path.join(OUT, "tracker_money_390.png") });
  check("no sideways scroll at 390 px (with money)", !(await sideScroll(p)));
  await giveFile(p, "trk-file", "draftkings-contest-history.csv", HIST); await p.waitForTimeout(900);
  check("reading the same file again does not double the entries", (await doc(p)).track.history.length === 5 && (await txt(p, "[data-testid=trk-money]")) === money);

  // 4. typed winnings, a file that is not a history file, removing the history
  await p.fill("[data-testid=trk-won-c3]", "12"); await p.click("[data-testid=trk-won-save-c3]"); await p.waitForTimeout(800);
  money = await txt(p, "[data-testid=trk-money]");
  // c3: fee $3 x the 1 lineup marked entered = $3 in, $12 back => 6 entries, 4 contests, $37 in, $47 back, +$10 (+27%)
  check("typing $12 for a contest counts its fee for the 1 lineup marked entered: 6 entries in 4 contests, $37.00 in, $47.00 back, +$10.00 (+27%)", money.startsWith("Money: 6 entries in 4 contests, $37.00 in, $47.00 back, +$10.00 (+27% of what you put in)."), money);
  check("the typed contest is marked as typed", (await p.$$eval("[data-testid=trk-contest]", (xs) => xs.map((x) => x.textContent))).some((c) => /Pylon.*1 entry, \$3\.00 in, \$12\.00 back, \+\$9\.00 \(typed\)/.test(c.replace(/\s+/g, " "))));
  const w0 = (await writes(p)).length;
  await giveFile(p, "trk-file", "salaries.csv", "Position,Name,Salary\nQB,A,5000\n"); await p.waitForTimeout(700);
  check("a file that is not a contest history is refused in plain words, and nothing is written", /does not look like the DraftKings contest history file/.test(await toastText(p)) && (await writes(p)).length === w0, (await toastText(p)).slice(0, 160));
  const big = [HEAD].concat(Array.from({ length: 1500 }, (_, i) => `NFL,Showdown Captain Mode,${900000 + i},"NFL Showdown $200K Play-Action [20 Entry Max] (DAL @ SEA)",${800000 + (i >> 2)},${day},${1000 + i},88.5,$0.00,$0.00,79270,$3.00,"$200,000.00",18000`)).join("\n");
  await giveFile(p, "trk-file", "big-history.csv", big); await p.waitForTimeout(900);
  check("a history file too big for the document (1,500 entries) is refused whole, nothing is written, and the record stays as it was", /more than the app can keep with your saved lineups\. Nothing was changed\./.test(await toastText(p)) && (await writes(p)).length === w0 && (await txt(p, "[data-testid=trk-money]")) === money, (await toastText(p)).slice(0, 200));
  await p.click("[data-testid=trk-csv]"); await p.waitForTimeout(500);
  const file = await p.evaluate(() => window.__files[window.__files.length - 1]), rows = file.text.split("\n").map((l) => l.split(","));
  const col = (name) => rows[0].indexOf(name), rowOf = (id) => rows.find((r) => r[col("lineup_id")] === id) || [];
  check("\"Export every lineup (CSV)\": one row for each of the 6 lineups, with points, money and each setting on or off", file.filename === "dfs-results-tracker.csv" && rows.length === 7 && +rowOf("L1")[col("points")] === L[0].pts && rowOf("L1")[col("won")] === "30" && rowOf("L1")[col("weather")] === "on" && rowOf("L2")[col("weather")] === "off" && rowOf("L5")[col("weather")] === "" && rowOf("L6")[col("points")] === "", rows[0].join(",") + " || " + rowOf("L1").join(","));
  await p.click("[data-testid=trk-clear]"); await p.waitForTimeout(800); money = await txt(p, "[data-testid=trk-money]"); after = await doc(p);
  check("\"Remove it\" clears the history file and keeps the typed amount: 1 entry in 1 contest, $3.00 in, $12.00 back, +$9.00", money.startsWith("Money: 1 entry in 1 contest, $3.00 in, $12.00 back, +$9.00 (+300% of what you put in)") && after.track.history.length === 0 && after.track.won.c3 === 12 && JSON.stringify(after.lineups) === JSON.stringify(before.lineups), money);
  check("every write of this run went to the one document", (await writes(p)).every((w) => w === DOC), [...new Set(await writes(p))].join(", "));
  check("no page errors (tracker)", !errs.length, errs.join(" | ")); await ctx.close();

  // 5. the settings record on newly saved lineups: Build page, then Your contests tonight
  ({ ctx, p, errs } = await open(b, {}, "dfs")); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await pickSlate(p, "Showdown");
  await sel(p, "dfs-n", "3"); await build(p); await p.click("[data-testid=dfs-save]"); await p.waitForTimeout(800);
  let d = await doc(p); const c0 = d && d.lineups[0] && d.lineups[0].cfg;
  check("a lineup saved from the Build page records its settings", d && d.lineups.length === 3 && d.lineups.every((l) => l.cfg && l.cfg.v === 1) && c0.mode === "auto" && c0.limits === false && c0.missed === true && c0.props === true && c0.oneRb === true && c0.top3 === null && c0.n === 3, JSON.stringify(c0));
  check("a setting with nothing to act on in this slate is recorded as not applying (no ownership file: popular-player limit and rival lineups)", c0 && c0.ownLimit === null && c0.rivals === null);
  check("nothing else about a saved lineup changed: the same fields as before plus the settings record", d && d.lineups.every((l) => Object.keys(l).sort().join() === "cfg,cid,entered,id,saved,savedAt"), d ? Object.keys(d.lineups[0]).join(", ") : "");
  await p.locator("[data-testid=dfs-limits-toggle]").click(); await p.waitForTimeout(400); await sel(p, "dfs-limit-pct", "0.7"); await build(p); await p.click("[data-testid=dfs-save]"); await p.waitForTimeout(800);
  d = await doc(p); const added = d.lineups.slice(3);
  check("lineups built with a player limit are recorded as built with limits", added.length > 0 && added.every((l) => l.cfg.limits === true) && d.lineups.slice(0, 3).every((l) => l.cfg.limits === false), `${added.length} more saved`);
  await sel(p, "dfs-limit-pct", "0");   // limit off again: 70% of two single-entry lineups is 1 of 2, which tonight's plan cannot fill
  await p.evaluate(() => scrollTo(0, 0)); await p.click("[data-testid=dfs-night-pick]"); await p.waitForSelector("[data-testid=dfs-night-list]");
  const labels = await p.$$eval("[data-testid=dfs-night-list] label", (ls) => ls.map((l) => l.textContent)), singles = labels.map((t, i) => [t, i]).filter(([t]) => /Single Entry/i.test(t));
  for (const [, i] of [singles[0], singles[singles.length - 1]]) await p.locator("[data-testid=dfs-night-list] label").nth(i).click();
  await p.click("[data-testid=dfs-night-pick]"); await p.waitForTimeout(300); await p.click("[data-testid=dfs-night-go]"); await p.waitForSelector("[data-testid=dfs-night-card], [data-testid=dfs-night-error]", { timeout: 900000 });
  const nightErr = await txt(p, "[data-testid=dfs-night-error]"); if (nightErr) console.log("  tonight's plan said: " + nightErr);
  const n0 = d.lineups.length; await p.click("[data-testid=dfs-night-save]", { timeout: 5000 }); await p.waitForTimeout(900); d = await doc(p);
  check("\"Save all in the app\" on tonight's plan records the settings too, marked as built there", d.lineups.length > n0 && d.lineups.slice(n0).every((l) => l.cfg && l.cfg.mode === "tonight" && l.cfg.limits === false), `${d.lineups.length - n0} saved, ${JSON.stringify(d.lineups[d.lineups.length - 1].cfg)}`);
  await sub(p, "Results"); await p.waitForSelector("[data-testid=trk]"); pts = await txt(p, "[data-testid=trk-points]");
  const lim = (await p.$$eval("[data-testid=trk-setting]", (xs) => xs.map((x) => x.textContent.replace(/\s+/g, " ")))).find((s) => /^Player limits set/.test(s)) || "";
  check("tonight's lineups are saved and not final, and the limits comparison waits for the game", new RegExp(`^Lineups: ${d.lineups.length} saved, 0 final\\.`).test(pts) && /waiting for the games to finish/.test(lim), `${pts} || ${lim}`);
  check("no sideways scroll at 390 px (new lineups)", !(await sideScroll(p)));
  check("no page errors (saving with the settings record)", !errs.length, errs.join(" | ")); await ctx.close();

  // 6. a wide screen, and nobody signed in
  ({ ctx, p, errs } = await open(b, { [DOC]: { ...seed[DOC], track: { history: [], historyAt: null, won: { c3: 12 } } } }, "dfs-results", { viewport: { width: 1280, height: 900 } })); await p.waitForSelector("[data-testid=trk]"); await p.waitForTimeout(800);
  check("1280 px: the tracker shows the kept record and there is no sideways scroll", (await txt(p, "[data-testid=trk-money]")).startsWith("Money: 1 entry in 1 contest, $3.00 in, $12.00 back, +$9.00") && !(await sideScroll(p)));
  await p.locator("[data-testid=dfs-tracker]").screenshot({ path: path.join(OUT, "tracker_1280.png") });
  check("no page errors (1280 px)", !errs.length, errs.join(" | ")); await ctx.close();
  { const c2 = await b.newContext({ viewport: { width: 390, height: 844 } }); await serve(c2); const q = await c2.newPage(), e2 = []; q.on("pageerror", (e) => e2.push(String(e)));
    await q.goto(`http://app.local/${DIR}/index.html#dfs-results`); await q.waitForTimeout(2500);
    const t = await txt(q, "[data-testid=trk]");
    check("with no sign-in the tracker says there is nothing saved, and the page does not break", /No saved lineups yet\./.test(t) && /No money on record yet/.test(t) && !e2.length, t.slice(0, 160) + e2.join(" | "));
    await q.goto(`http://app.local/${DIR}/index.html#board`); await q.waitForTimeout(1500); await q.getByRole("button", { name: "Results", exact: true }).click(); await q.waitForTimeout(1500);
    check("with no sign-in the Pick Hub box says none saved", /none saved in the app yet\./.test(await txt(q, "[data-testid=trk-glance-dfs]")) && !e2.length, await txt(q, "[data-testid=trk-glance-dfs]")); await c2.close(); }

  await b.close();
  const pass = res.filter(Boolean).length; console.log(`\n${pass} of ${res.length} checks passed`); process.exit(pass === res.length ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
