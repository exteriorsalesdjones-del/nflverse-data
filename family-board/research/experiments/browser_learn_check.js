// Run 13: the "Learning from results" section in a real browser at phone size. No web server: requests are answered
// from the test folder. The page's database is replaced by an in-memory stand-in kept on the Node side, so a reload
// sees what was saved and the test can read exactly which documents were written.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, URL = "http://app.local/dfs1/index.html", TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new (require("url").URL)(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "not found" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 320) : "")); };
const DOCS = {}, WRITES = [];
const stub = () => { const snap = (v) => ({ exists: v !== null && v !== undefined, data: () => v, id: "x", metadata: { fromCache: false } });
  const doc = (p) => ({ get: async () => snap(JSON.parse(await window.__dbGet(p))), set: async (d) => { await window.__dbSet(p, JSON.stringify(d)); }, update: async () => {}, delete: async () => {}, onSnapshot: (cb) => { setTimeout(() => cb(snap(null)), 0); return () => {}; }, collection: (c) => coll(p + "/" + c) });
  const coll = (p) => { const q = { doc: (id) => doc(p + "/" + id), onSnapshot: (cb) => { setTimeout(() => cb({ docs: [], metadata: { fromCache: false } }), 0); return () => {}; }, get: async () => ({ docs: [], empty: true }), where: () => q, orderBy: () => q, limit: () => q }; return q; };
  const db = { doc, collection: coll }, user = { id: async () => "u1", canEdit: async () => true, isOwner: async () => true, can: async () => true, me: async () => ({ id: "u1", name: "Owner" }), profiles: async () => ({}), search: async () => [] };
  window.claude = { use: async (n) => (n === "db" ? db : n === "user" ? user : null) }; };
const openDfs = async (ctx) => { const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(URL + "#home"); await p.waitForSelector("#main-nav button"); await p.click("#main-nav button:has-text('DFS')"); await p.waitForSelector("[data-testid=dfs-slate]"); return { p, errs }; };
const pickSingle = async (p) => { await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.waitForSelector("[role=option]"); const opts = await p.$$eval("[role=option]", (els) => els.map((e) => e.textContent)); await p.getByRole("option", { name: opts.find((o) => /Showdown/.test(o)) }).first().click(); await p.waitForSelector("[data-testid=dfs-single-rules]"); };
const choose = async (p, loc, name) => { await loc.locator("xpath=..").click(); await p.getByRole("option", { name }).first().click(); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await serve(ctx);
  await ctx.exposeFunction("__dbGet", (p) => JSON.stringify(DOCS[p] === undefined ? null : DOCS[p])); await ctx.exposeFunction("__dbSet", (p, d) => { DOCS[p] = JSON.parse(d); WRITES.push(p); }); await ctx.addInitScript(stub);
  let { p, errs } = await openDfs(ctx);
  check("the section is closed until opened, and the record of past slates is not fetched before that", (await p.$("[data-testid=dfs-learn-body]")) === null && (await p.$("[data-testid=dfs-learn-toggle]")) !== null);
  await p.click("[data-testid=dfs-learn-toggle]"); await p.waitForSelector("[data-testid=dfs-learn-body]");
  const wk0 = await p.textContent("[data-testid=dfs-learn-weeks]"), btn = await p.textContent("[data-testid=dfs-learn-check]");
  check("before any check: nothing on record, Week 12 offered, Week 13 shown as not finished", /No week has been checked yet/.test(wk0) && /Week 13: 0 of 1 single-game slates on file have finished/.test(wk0) && /Check Week 12 \(11 finished single-game slates/.test(btn) && (await p.$$("[data-testid=dfs-learn-check]")).length === 1, wk0 + " | " + btn);
  check("no candidate numbers are shown before a check", (await p.$$("[data-testid=dfs-learn-cand]")).length === 0);
  const t0 = Date.now(); await p.click("[data-testid=dfs-learn-check]"); await p.waitForSelector("[data-testid=dfs-learn-busy]");
  await p.waitForFunction(() => document.querySelectorAll("[data-testid=dfs-learn-cand]").length === 3 && !document.querySelector("[data-testid=dfs-learn-busy]"), null, { timeout: 600000 }); const ms = Date.now() - t0;
  const cands = await p.$$eval("[data-testid=dfs-learn-cand]", (els) => els.map((e) => e.textContent)), chips = await p.$$eval("[data-testid=dfs-learn-state]", (els) => els.map((e) => e.textContent));
  check("Week 12 checked: three candidates, each with its difference, range and week count", cands.length === 3 && cands.every((c) => /Best lineup of five: [+−]\d+\.\d points a slate/.test(c) && /likely range [+−]\d+\.\d to [+−]\d+\.\d; 11 slates in 1 week\)/.test(c) && /Weeks it was better: [01] of 1 on record/.test(c)), `${(ms / 1000).toFixed(0)} s; ${cands[0].slice(0, 200)}`);
  check("one week can never propose: every candidate says 1 of 6 weeks, and there is no apply button", chips.every((c) => c === "No proposal: 1 of 6 weeks on record") && (await p.$("[data-testid=dfs-learn-apply]")) === null && cands.every((c) => /nothing can be proposed for 5 more weeks/.test(c)), chips.join(" | "));
  const wk1 = await p.textContent("[data-testid=dfs-learn-weeks]"); check("the week is on record and no longer offered", /On record: Week 12 \(11 slates\)\. Every finished week is checked\./.test(wk1) && (await p.$("[data-testid=dfs-learn-check]")) === null, wk1);
  const mine = DOCS["data/users/u1/dfs"]; check("saved in the person's own private space only", mine && mine.learn && mine.learn.weeks["2026-12"].n === 11 && mine.learn.weeks["2026-12"].slates.length === 11 && new Set(WRITES).size === 1 && WRITES[0] === "data/users/u1/dfs", [...new Set(WRITES)].join(", ") + "; " + JSON.stringify(mine.learn.weeks["2026-12"]).length + " bytes");
  // a winner
  await choose(p, p.locator("[data-testid=dfs-win-slate]"), /CAR @ TB/); await p.waitForSelector("[data-testid=dfs-win-form]");
  check("the save button waits for six players", await p.isDisabled("[data-testid=dfs-win-save]"));
  const pick = async (names) => { for (let i = 0; i < names.length; i++) await choose(p, p.locator("[data-testid=dfs-win-pick]").nth(i), names[i]); };
  for (let i = 0; i < 6; i++) { await p.locator("[data-testid=dfs-win-pick]").nth(i).locator("xpath=..").click(); await p.getByRole("option").nth(i).click(); }   // the six highest-priced players
  await p.click("[data-testid=dfs-win-save]"); await p.waitForSelector("[data-testid=dfs-learn-error]");
  const e1 = await p.textContent("[data-testid=dfs-learn-error]"); check("a lineup that could not have been entered is refused with the reason", /over the \$50,000 cap/.test(e1) && (await p.$("[data-testid=dfs-win-card]")) === null, e1);
  await pick([/Chuba Hubbard/, /Bryce Young/, /Jalen Coker/, /^Panthers/, /Bucky Irving/, /Mitchell Evans/]);
  await p.getByLabel("Contest name (optional)").fill("Monday test contest"); await p.getByLabel("Entries (optional)").fill("4700"); await p.getByLabel("Score shown (optional)").fill("179.46");
  await p.click("[data-testid=dfs-win-save]"); await p.waitForSelector("[data-testid=dfs-win-card]", { timeout: 120000 });
  const card = await p.textContent("[data-testid=dfs-win-card]"), tally = await p.textContent("[data-testid=dfs-win-tally]");
  check("the winner is measured against the best possible: 179.5, 100%", /Winner: 179\.5 points by our grading\. The best possible lineup scored 179\.5, so the winner reached 100% of it\. The site showed 179\.46\./.test(card), card.slice(0, 420));
  check("and against the usual five, with the long-run level beside it", /The usual five for this slate: best \d+\.\d \(\d+% of the winner, \d+% of the best possible\), average \d+\.\d\. In the 2021–2026 replay a set of five reached 81%/.test(card), (card.match(/The usual five[^.]*\.[^.]*\./) || [""])[0]);
  check("the game and the build are described", /Final: CAR 38, TB 20 \(CAR controlled the game\)/.test(card) && /Build: RB at captain; 5-1 split; \$[\d,]+ used; two running backs from one team: no; defense beside the opposing quarterback at captain: no; quarterback with one of his catchers: yes/.test(card) && /Monday test contest \(4,700 entries\)/.test(card), card.slice(-330));
  check("the tally stands beside how often each pattern happens anyway", /Across your 1 recorded winner: two running backs from one team in 0; a running back at captain in 1\. For scale, .* 16% of 1,538 past single-game slates and a running back at captain in 28%/.test(tally), tally);
  check("the winner is in the private record with its comparison, and nothing else was written", DOCS["data/users/u1/dfs"].learn.winners.length === 1 && DOCS["data/users/u1/dfs"].learn.winners[0].cmp.score === 179.46 && new Set(WRITES).size === 1);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); check("no sideways scroll at phone width", !wide);
  await p.locator("[data-testid=dfs-learn-body]").scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.OUT + "/learn_phone.png", fullPage: false });
  await p.locator("[data-testid=dfs-win-card]").scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.OUT + "/learn_winner_phone.png", fullPage: false });
  check("no page errors", errs.length === 0, errs.join(" | ")); await p.close();
  // reload: what was saved comes back
  ({ p, errs } = await openDfs(ctx)); await p.click("[data-testid=dfs-learn-toggle]"); await p.waitForSelector("[data-testid=dfs-learn-cand]");
  check("after a reload the week and the winner are still there", (await p.$$("[data-testid=dfs-learn-cand]")).length === 3 && (await p.$$("[data-testid=dfs-win-card]")).length === 1 && (await p.$("[data-testid=dfs-learn-check]")) === null);
  await p.click("[data-testid=dfs-win-delete]"); await p.waitForFunction(() => !document.querySelector("[data-testid=dfs-win-card]")); check("a recorded winner can be removed", DOCS["data/users/u1/dfs"].learn.winners.length === 0); await p.close();
  // six weeks on record in which one candidate meets the rule (made-up numbers, to exercise the proposal path)
  const weeks = {}; ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].forEach((k, wi) => { weeks[k] = { v: 1, week: k, n: 11, skipped: 0, at: "2026-12-01T00:00:00Z", slates: Array.from({ length: 11 }, (_, i) => ({ k: "x" + i, l: "A @ B", s: [20, 17], top: 130, b: [100, 80], c: { twoBacks: [102 + ((i + wi) % 3), 80], noDstVsQb: [98, 81], scriptSet: [100 + (i % 2 ? 6 : -6), 85] } })) }; });
  DOCS["data/users/u1/dfs"] = { contests: {}, lineups: [], learn: { weeks, winners: [], applied: {} } }; WRITES.length = 0;
  ({ p, errs } = await openDfs(ctx)); await pickSingle(p); check("before applying: the one-back switch is on", await p.isChecked("[data-testid=dfs-onerb]"));
  await p.click("[data-testid=dfs-learn-toggle]"); await p.waitForSelector("[data-testid=dfs-learn-cand]");
  const chips6 = await p.$$eval("[data-testid=dfs-learn-state]", (els) => els.map((e) => e.textContent));
  check("six weeks: only the candidate that meets the rule is proposed", chips6[0] === "Proposed" && chips6[1] === "No change: the rule is not met" && chips6[2] === "No change: the rule is not met" && (await p.$$("[data-testid=dfs-learn-apply]")).length === 1, chips6.join(" | "));
  check("nothing changed by itself", WRITES.length === 0 && (await p.isChecked("[data-testid=dfs-onerb]")));
  await p.click("[data-testid=dfs-learn-apply]"); await p.waitForSelector("[data-testid=dfs-learn-undo]");
  check("applying it: saved as applied, and the single-game switch follows", !!DOCS["data/users/u1/dfs"].learn.applied.twoBacks && !(await p.isChecked("[data-testid=dfs-onerb]")) && (await p.$$eval("[data-testid=dfs-learn-state]", (els) => els[0].textContent)) === "Applied");
  await p.close(); ({ p, errs } = await openDfs(ctx)); await pickSingle(p); check("after a reload the applied default is in force", !(await p.isChecked("[data-testid=dfs-onerb]")) && !(await p.isChecked("[data-testid=dfs-nodstqb]")));
  await p.click("[data-testid=dfs-learn-toggle]"); await p.waitForSelector("[data-testid=dfs-learn-undo]"); await p.click("[data-testid=dfs-learn-undo]"); await p.waitForSelector("[data-testid=dfs-learn-apply]");
  check("undo puts today's setting back", !DOCS["data/users/u1/dfs"].learn.applied.twoBacks && (await p.isChecked("[data-testid=dfs-onerb]")));
  check("no page errors on the proposal path", errs.length === 0, errs.join(" | "));
  console.log(`${res.filter(Boolean).length} of ${res.length} checks passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
