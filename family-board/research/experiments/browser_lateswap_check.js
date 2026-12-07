// Queue entry "late-swap" (Dec 7 2026): the "Late swap for all your lineups" box on DFS > My lineups, in the browser,
// in the four-page layout, on the live Mon-Thu Classic slate of Dec 7 (DAL @ SEA Monday, MIN @ NE Thursday).
// The entries file and the projections are the entry's made-up test files (tests/fixtures/late_swap/); the salary file
// is the real one. The page's clock is set by this script: 3 PM ET Monday (nothing started) and 8:30 PM ET Monday
// (DAL @ SEA started, MIN @ NE not). Every swap the page shows is checked against the salary file here, not by the
// builder: a started player never moves, a player coming in has not started, fits the spot and the salary cap, and no
// two lineups are the same. It checks what the page does, not whether a swap scores more (research/late_swap/).
//   ROOT=<test root> DIR=<built page + the live data of Dec 7> OUT=<folder for screenshots>
//   node research/experiments/browser_lateswap_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, DIR = process.env.DIR || "livenow", OUT = process.env.OUT || ".", FIX = path.join(__dirname, "..", "..", "tests", "fixtures", "late_swap");
const TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript" };
const BEFORE = "2026-12-07T20:00:00Z", AFTER = "2026-12-08T01:30:00Z", CAP = 50000;
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 520) : "")); };
const one = (s) => (s || "").replace(/\s+/g, " ").trim();
const txt = async (p, sel) => one(await p.textContent(sel).catch(() => ""));
const sub = async (p, name) => { await p.click(`nav[aria-label='DFS pages'] a:has-text('${name}')`); await p.waitForTimeout(400); };
const sideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const pickSlate = async (p, text) => { await p.evaluate(() => scrollTo(0, 0)); await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.locator("[role=option]", { hasText: text }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); };
const sel = async (p, testid, option) => { await p.locator(`[data-testid=${testid}]`).locator("xpath=..").click(); const o = typeof option === "string" ? p.locator(`li[role=option][data-value="${option}"]`) : p.getByRole("option", { name: option }).first(); await o.click(); await p.waitForTimeout(300); };
const options = async (p, testid) => { await p.locator(`[data-testid=${testid}]`).locator("xpath=..").click(); const t = await p.$$eval("li[role=option]", (os) => os.map((o) => o.textContent)); await p.keyboard.press("Escape"); await p.waitForTimeout(200); return t; };
const build = async (p) => { await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-go]", { state: "detached", timeout: 5000 }).catch(() => {});
  await p.waitForSelector("[data-testid=dfs-go]", { timeout: 900000 }); await p.waitForSelector("[data-testid=dfs-set], [data-testid=dfs-error]", { timeout: 60000 }); await p.waitForTimeout(300); };
// the page's clock: Date.now() is what the page reads to tell which games have started
const clock = (iso) => `(() => { const real = Date.now.bind(Date); let off = Date.parse("${iso}") - real(); Date.now = () => real() + off; window.__setNow = (t) => { off = Date.parse(t) - real(); }; })();`;
// a stand-in for the claude.ai page runtime: one signed-in person, an empty database that records every write, and
// file downloads kept in the page so this script can read them
const runtime = () => { const docs = {}; window.__docs = docs; window.__writes = []; window.__files = [];
  const docApi = (pth) => ({ get: async () => ({ exists: !!docs[pth], data: () => docs[pth] }), set: async (d) => { docs[pth] = JSON.parse(JSON.stringify(d)); window.__writes.push(pth); },
    onSnapshot: (cb) => { setTimeout(() => cb({ exists: !!docs[pth], data: () => docs[pth] }), 10); return () => {}; } });
  const db = { collection: (c) => ({ onSnapshot: (cb) => { setTimeout(() => cb({ docs: [], metadata: { fromCache: false } }), 10); return () => {}; }, doc: (id) => docApi(c + "/" + id) }), doc: docApi };
  const user = { id: async () => "u_test", canEdit: async () => false, isOwner: async () => false, can: async () => true };
  const downloads = { save: async ({ filename, data }) => { window.__files.push({ filename, text: await data.text() }); } };
  window.claude = { use: async (k) => ({ db, user, downloads }[k] || null) }; };
const open = async (b, at, o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ...o }); await serve(ctx); const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(clock(at)); await p.addInitScript(runtime);
  await p.goto(`http://app.local/${DIR}/index.html#dfs`); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); return { ctx, p, errs }; };
const upload = (p, testid, file) => p.setInputFiles(`[data-testid=${testid}] input`, path.join(FIX, file));
// the Classic slate with the test projections, then the My lineups page
const classic = async (p) => { await pickSlate(p, "Classic"); await sub(p, "Players"); await p.waitForSelector("[data-testid=dfs-upload-proj]"); await upload(p, "dfs-upload-proj", "proj.csv"); await p.waitForTimeout(1500); };
const go = async (p, mode) => { await sel(p, "dfs-ls-mode", mode); await p.click("[data-testid=dfs-ls-go]"); await p.waitForSelector("[data-testid=dfs-ls-result]"); await p.waitForTimeout(300);
  return { summary: await txt(p, "[data-testid=dfs-ls-summary]"), rows: await p.$$eval("[data-testid=dfs-ls-row]", (rs) => rs.map((r) => r.textContent.replace(/\s+/g, " "))) }; };
const lastFile = (p) => p.evaluate(() => window.__files[window.__files.length - 1]);

// the real salary file: every player of the Classic slate by id
const dk = JSON.parse(fs.readFileSync(path.join(ROOT, DIR, "data", "dfs_dk.json"), "utf8")), slate = dk.slates.find((s) => new Set(s.players.map((r) => r[6])).size > 1), P = {};
slate.players.forEach((r) => { const m = /(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)(AM|PM) ET/.exec(r[6]), h = (+m[4] % 12) + (m[6] === "PM" ? 12 : 0);
  P[r[0]] = { id: r[0], name: r[1], pos: r[2], salary: r[4], team: r[5], start: Date.UTC(+m[3], +m[1] - 1, +m[2], h + 5, +m[5]) }; });   // ET is UTC-5 in December
const FITS = { QB: ["QB"], RB: ["RB"], WR: ["WR"], TE: ["TE"], FLEX: ["RB", "WR", "TE"], DST: ["DST"] };
const csv = (t) => t.split(/\r?\n/).filter((l) => l.length).map((l) => { const o = []; let c = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { o.push(c); c = ""; } else c += ch; } o.push(c); return o; });
const idOf = (cell) => { const m = /\((\d+)\)\s*$/.exec(cell) || /^(\d+)$/.exec(cell.trim()); return m ? m[1] : null; };
const entriesIn = csv(fs.readFileSync(path.join(FIX, "entries.csv"), "utf8"));
// one swapped lineup against the one it came from: returns the problems found (none is a pass)
function audit(before, after, hdr, now) { const bad = [], seen = {}; let sal = 0;
  after.forEach((id, k) => { const a = P[id], b = P[before[k]]; if (!a) { bad.push(`unknown player ${id}`); return; }
    if (seen[id]) bad.push(`${a.name} twice`); seen[id] = 1; sal += a.salary;
    if (!(FITS[hdr[k]] || []).includes(a.pos)) bad.push(`${a.name} (${a.pos}) in a ${hdr[k]} spot`);
    if (b && b.start <= now && id !== before[k]) bad.push(`${b.name} had started and was moved`);
    if (id !== before[k] && !before.includes(id) && a.start <= now) bad.push(`${a.name} came in after his game started`); });
  if (sal > CAP) bad.push(`salary ${sal}`); return { bad, sal }; }

(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b, BEFORE);

  // 1. where the box is
  await pickSlate(p, "Showdown"); await sub(p, "My lineups");
  check("Showdown slate: no late swap box (a single game locks at kickoff)", !(await p.$("[data-testid=dfs-lateswap]")));
  await sub(p, "Build"); await classic(p); await sub(p, "My lineups"); await p.waitForSelector("[data-testid=dfs-lateswap]");
  const boxText = await txt(p, "[data-testid=dfs-lateswap]");
  check("Classic slate: the box is on My lineups with a plain heading", /Late swap for all your lineups/.test(boxText), boxText.slice(0, 200));
  check("with no lineups it says where to get the entries file", /My Contests/.test(await txt(p, "[data-testid=dfs-ls-none]")), await txt(p, "[data-testid=dfs-ls-none]"));
  check("no button to check swaps before there are lineups", !(await p.$("[data-testid=dfs-ls-go]")));
  check("no sideways scroll at 390 px (empty box)", !(await sideScroll(p)));

  // 2. the entries file, before any game has started
  await upload(p, "dfs-ls-file", "entries.csv"); await p.waitForTimeout(800);
  const count0 = await txt(p, "[data-testid=dfs-ls-count]");
  check("reads the 3 filled entries (the empty fourth row is left alone)", /^3 lineups from your entries file, no game started yet\.$/.test(count0), count0);
  const modes = await options(p, "dfs-ls-mode");
  check("two ways to swap, fixing players who are out first", modes.length === 2 && /Only fix players who are out/.test(modes[0]) && /Best projection for every open spot/.test(modes[1]), modes.join(" | "));
  check("the way that did no better in the replay (aim by points so far) is not offered", !modes.some((m) => /points so far|chase|ceiling/i.test(m)));
  const hdr = entriesIn[0].slice(4, 13), mine = entriesIn.slice(1, 4).map((r) => r.slice(4, 13).map(idOf));
  const now0 = Date.parse(BEFORE), now1 = Date.parse(AFTER);
  const fileCheck = async (label, now, wantChanged) => { const f = await lastFile(p), rows = csv(f.text), out = rows.slice(1, 4).map((r) => r.slice(4, 13).map(idOf));
    check(`${label}: the file keeps the header, every entry ID and the empty fourth entry`, rows[0].slice(0, 13).join(",") === entriesIn[0].slice(0, 13).join(",") && rows.slice(1, 5).every((r, i) => r[0] === entriesIn[i + 1][0] && r[2] === entriesIn[i + 1][2]) && rows[4].slice(4, 13).every((c) => !c), f.filename + " · " + rows.length + " rows");
    const a = out.map((l, i) => audit(mine[i], l, hdr, now)), changed = out.filter((l, i) => l.join() !== mine[i].join()).length;
    check(`${label}: every lineup in the file is legal (spots, salary, no started player moved, nobody in after kickoff)`, a.every((x) => !x.bad.length), a.map((x, i) => `entry ${i + 1}: ${x.bad.join("; ") || "ok, $" + x.sal}`).join(" | "));
    check(`${label}: no two lineups the same`, new Set(out.map((l) => l.slice().sort().join())).size === 3);
    check(`${label}: the file changes as many entries as the page said (${wantChanged})`, changed === wantChanged, `${changed} changed in the file`);
    return out; };
  let r = await go(p, "fix");
  // on the live slate Drake Maye (NE, Thursday) is listed OUT by DraftKings and Emanuel Wilson (SEA, Monday) is left out by the app's own rule
  check("fix, nothing started: the 2 lineups with a player who is out change, the third stays", /^2 of 3 lineups would change \(2 swaps\)\.$/.test(r.summary) && r.rows.length === 2 && /entry 490000001\)Out: Drake Maye \(/.test(r.rows[0]) && /entry 490000003\)Out: Emanuel Wilson \(/.test(r.rows[1]), r.summary + " || " + r.rows.join(" || "));
  check("each reason is a whole sentence (a player the app leaves out has no site status)", r.rows.every((x) => /\((?:[^()]*(?:is listed [A-Z]+|injury report))\)\.In:/.test(x)), r.rows.map((x) => (/\(([^()]*)\)\.In:/.exec(x) || [0, "?"])[1]).join(" | "));
  check("each changed lineup says who comes in, with position, team and salary, and the change in projection and ceiling", r.rows.every((x) => /In: .+\((QB|RB|WR|TE|DST) [A-Z]{2,3}, \$[\d,]+\)\./.test(x) && /projected, .+ ceiling for the lineup · \$[\d,]+ of \$50,000/.test(x)), r.rows[0]);
  check("nothing is written to the database by checking swaps", (await p.evaluate(() => window.__writes.length)) === 0);
  await p.click("[data-testid=dfs-ls-export]"); await p.waitForTimeout(500);
  const fixOut = await fileCheck("fix, nothing started", now0, 2);
  const spots = fixOut.map((l, i) => l.filter((id, k) => id !== mine[i][k]).length);
  check("fix changes one spot in each of those two lineups and nothing else", spots.join() === "1,0,1", spots.join());
  check("a note says to upload the file on DraftKings yourself", /Upload it on DraftKings/.test(await txt(p, "[data-testid=dfs-ls-result]")));
  await p.locator("[data-testid=dfs-lateswap]").screenshot({ path: path.join(OUT, "lateswap_fix_390.png") });
  check("no sideways scroll at 390 px (with results)", !(await sideScroll(p)));
  r = await go(p, "reoptimize");
  const n0 = +(/^(\d) of 3/.exec(r.summary) || [0, 0])[1];
  check("re-pick, nothing started: a result for the set", /of 3 lineups would change/.test(r.summary), r.summary);
  await p.click("[data-testid=dfs-ls-export]"); await p.waitForTimeout(500); await fileCheck("re-pick, nothing started", now0, n0);
  await p.click("[data-testid=dfs-ls-new]"); await p.waitForTimeout(500);
  const nf = await lastFile(p); check("\"Download the N new lineups\" gives one row for each changed lineup", csv(nf.text).length === n0 + 1, nf.filename + " · " + csv(nf.text).length + " rows");
  check("no page errors (before kickoff)", !errs.length, errs.join(" | ")); await ctx.close();

  // 3. after DAL @ SEA has kicked off
  ({ ctx, p, errs } = await open(b, AFTER)); await classic(p); await sub(p, "My lineups"); await upload(p, "dfs-ls-file", "entries.csv"); await p.waitForTimeout(800);
  const started = mine[0].filter((id) => P[id].start <= now1).length, count1 = await txt(p, "[data-testid=dfs-ls-count]");
  check(`8:30 PM ET Monday: it counts the started spots of the first lineup (${started} of 9)`, count1.includes(`${started} of 9 spots in the first one already started`), count1);
  r = await go(p, "fix");
  check("fix, Monday game started: only the lineup whose out player plays Thursday changes", /^1 of 3 lineups would change \(1 swap\)\.$/.test(r.summary) && r.rows.length === 1 && /Out: Drake Maye \(/.test(r.rows[0]), r.summary + " || " + r.rows.join(" || "));
  await p.click("[data-testid=dfs-ls-export]"); await p.waitForTimeout(500); const fix1 = await fileCheck("fix, Monday game started", now1, 1);
  check("the out player whose game has started (Emanuel Wilson) stays in his lineup", fix1[2].join() === mine[2].join() && fix1[2].includes("45241588"));
  r = await go(p, "reoptimize"); const n1 = +(/^(\d) of 3/.exec(r.summary) || [0, 0])[1];
  check("re-pick, Monday game started: lineups change", n1 >= 1, r.summary + " || " + r.rows.join(" || "));
  await p.click("[data-testid=dfs-ls-export]"); await p.waitForTimeout(500); const reOut = await fileCheck("re-pick, Monday game started", now1, n1);
  const named = (row, id) => row.includes(P[id].name);
  check("the Out and In names on the page are the players that change in the file", reOut.every((l, i) => { const row = r.rows.find((x) => x.includes(`entry ${entriesIn[i + 1][0]}`)), outs = mine[i].filter((id) => !l.includes(id)), ins = l.filter((id) => !mine[i].includes(id));
    return row ? outs.length > 0 && outs.every((id) => named(row.split("In:")[0], id)) && ins.every((id) => named(row.split("In:")[1], id)) : !outs.length; }));
  check("every player who comes in plays Thursday", reOut.every((l, i) => l.filter((id) => !mine[i].includes(id)).every((id) => P[id].start > now1)));
  await p.locator("[data-testid=dfs-lateswap]").screenshot({ path: path.join(OUT, "lateswap_repick_390.png") });
  const why = p.locator("[data-testid=dfs-ls-why]"); await why.locator("button, [role=button]").first().click().catch(() => {}); await p.waitForTimeout(400);
  const whyText = await txt(p, "[data-testid=dfs-lateswap]");
  check("the past-slates note says it was three slates and that re-picking did not raise the best lineup", /Three slates is a small test/.test(whyText) && /left the best lineup where it was/.test(whyText));
  check("no page errors (after kickoff, entries file)", !errs.length, errs.join(" | ")); await ctx.close();

  // 4. lineups saved in the app: build before kickoff, swap after
  ({ ctx, p, errs } = await open(b, BEFORE)); await classic(p); await sub(p, "Build"); await sel(p, "dfs-n", "3"); await build(p);
  const built = await p.$$eval("[data-testid=dfs-lineup]", (c) => c.length);
  await p.click("[data-testid=dfs-save]"); await p.waitForTimeout(800);
  const docPath = "data/users/u_test/dfs", saved0 = await p.evaluate((k) => window.__docs[k], docPath);
  check("3 Classic lineups built and saved in the app", built === 3 && saved0 && saved0.lineups.length === 3, `${built} built, ${saved0 ? saved0.lineups.length : 0} saved`);
  await p.evaluate((t) => window.__setNow(t), AFTER); await sub(p, "My lineups"); await p.waitForSelector("[data-testid=dfs-lateswap]");
  const count2 = await txt(p, "[data-testid=dfs-ls-count]");
  check("saved lineups are picked up without a file", /^3 lineups saved in the app, \d of 9 spots in the first one already started\.$/.test(count2), count2);
  const w0 = await p.evaluate(() => window.__writes.length);
  r = await go(p, "reoptimize"); const n2 = +(/^(\d) of 3/.exec(r.summary) || [0, 0])[1];
  check("re-pick on saved lineups gives a result, and it says they are not entered on the site", /lineups would change|No swap to make/.test(r.summary) && /saved in the app, not entered on the site/.test(await txt(p, "[data-testid=dfs-ls-result]")), r.summary);
  check("checking swaps still writes nothing", (await p.evaluate(() => window.__writes.length)) === w0);
  const ids = (d) => d.lineups.map((l) => l.saved.slots.map((x) => x.id));
  if (n2 > 0) { await p.click("[data-testid=dfs-ls-apply]"); await p.waitForTimeout(800);
    const saved1 = await p.evaluate((k) => window.__docs[k], docPath), wr = await p.evaluate((n) => window.__writes.slice(n), w0), A = ids(saved0), B = ids(saved1);
    check("\"Apply to the saved lineups\" writes once, to this person's own lineups only", wr.length === 1 && wr[0] === docPath, wr.join(", "));
    const hdrS = saved1.lineups[0].saved.slots.map((x) => x.slot), au = B.map((l, i) => audit(A[i], l, hdrS, now1));
    check("the saved lineups after applying are legal, and no started player moved", au.every((x) => !x.bad.length) && new Set(B.map((l) => l.slice().sort().join())).size === 3, au.map((x, i) => `lineup ${i + 1}: ${x.bad.join("; ") || "ok, $" + x.sal}`).join(" | "));
    check("as many saved lineups changed as the page said, each marked as changed", B.filter((l, i) => l.join() !== A[i].join()).length === n2 && saved1.lineups.filter((l) => l.changedAt).length === n2, `${n2} said`);
    check("the changed lineups show \"Changed here ...: update it on the site\"", (await p.$$eval("[data-testid=dfs-saved-lineup]", (cs) => cs.filter((c) => /Changed here/.test(c.textContent)).length)) === n2);
    check("nothing but the lineup and the changed time is different in a saved lineup", saved1.lineups.every((l, i) => { const o = saved0.lineups[i]; return Object.keys(l).filter((k) => k !== "saved" && k !== "changedAt").every((k) => JSON.stringify(l[k]) === JSON.stringify(o[k])) && Object.keys(saved1).filter((k) => k !== "lineups" && k !== "updated_at").every((k) => JSON.stringify(saved1[k]) === JSON.stringify(saved0[k])); }));
  } else check("re-pick on saved lineups found a swap to apply", false, r.summary);
  // the buttons on each saved lineup use the same engine, which this entry changed
  const card = p.locator("[data-testid=dfs-saved-lineup]").first(); await card.getByRole("button", { name: "Re-optimize open spots" }).click(); await p.waitForTimeout(400);
  const one1 = one(await card.locator("[data-testid=dfs-swap]").textContent().catch(() => ""));
  check("the single-lineup \"Re-optimize open spots\" button still answers", one1.length > 0, one1.slice(0, 260));
  await card.getByRole("button", { name: "Check swaps for news" }).click(); await p.waitForTimeout(400);
  check("the single-lineup \"Check swaps for news\" button still answers", /No open spot has a player who is out|→/.test(one(await card.locator("[data-testid=dfs-swap]").textContent().catch(() => ""))));
  check("no sideways scroll at 390 px (saved lineups)", !(await sideScroll(p)));
  check("no page errors (saved lineups)", !errs.length, errs.join(" | ")); await ctx.close();

  // 5. the contest's late swap switch, and a wide screen
  ({ ctx, p, errs } = await open(b, AFTER, { viewport: { width: 1280, height: 900 } })); await classic(p); await sub(p, "My lineups"); await upload(p, "dfs-ls-file", "entries.csv"); await p.waitForTimeout(800);
  r = await go(p, "reoptimize");
  check("1280 px: the box works and there is no sideways scroll", /lineups would change/.test(r.summary) && !(await sideScroll(p)), r.summary);
  await p.locator("[data-testid=dfs-lateswap]").screenshot({ path: path.join(OUT, "lateswap_1280.png") });
  check("no page errors (1280 px)", !errs.length, errs.join(" | ")); await ctx.close();

  await b.close();
  const pass = res.filter(Boolean).length; console.log(`\n${pass} of ${res.length} checks passed`); process.exit(pass === res.length ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
